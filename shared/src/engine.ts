import { buildShoe, cardBaseValue, SUIT_IS_RED, type Card } from "./cards";
import type { GameConfig } from "./config";
import { handValue, isBlackjack, isBust } from "./hand";
import type {
  PairTier,
  PlayerResult,
  RoomPhase,
  SideBetOutcomes,
  SideBetStakes,
} from "./types";

/** Générateur aléatoire injectable : retourne un flottant dans [0, 1). */
export type Rng = () => number;

/**
 * Niveau d'une paire formée par deux cartes (pari annexe « Paire ») :
 * même rang requis ; même enseigne = parfaite, même couleur = couleur,
 * sinon simple. Null si les rangs diffèrent.
 */
export function pairTier(a: Card, b: Card): PairTier | null {
  if (a.rank !== b.rank) return null;
  if (a.suit === b.suit) return "parfaite";
  if (SUIT_IS_RED[a.suit] === SUIT_IS_RED[b.suit]) return "couleur";
  return "simple";
}

/** Mélange de Fisher-Yates sur place, piloté par le RNG fourni. */
export function shuffleInPlace<T>(items: T[], rng: Rng): void {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = items[i]!;
    items[i] = items[j]!;
    items[j] = tmp;
  }
}

export interface EnginePlayerInput {
  id: string;
  name: string;
  chips: number;
}

export interface EnginePlayer extends EnginePlayerInput {
  bet: number;
  cards: Card[];
  stood: boolean;
  doubled: boolean;
  sittingOut: boolean;
  result: PlayerResult | null;
  /** Delta net de jetons pour la manche. */
  payout: number;
  /** Paris annexes en jeu. */
  sideBets: SideBetStakes;
  /** Résultats des paris annexes. */
  sideOutcomes: SideBetOutcomes;
  /** Gain net total des paris annexes pour la manche. */
  sidePayout: number;
}

export type EnginePhase = Exclude<RoomPhase, "betting">;

/**
 * Moteur d'une manche de blackjack, pur et déterministe (RNG injecté).
 * Le serveur l'utilise avec un RNG cryptographique ; les tests avec un RNG seedé.
 *
 * Cycle de vie :
 *   startRound(bets) -> phase "playing" (ou "settlement" si blackjack du croupier)
 *   hit/stand/double du joueur actif -> advance()
 *   plus personne ne joue -> phase "dealer" (carte cachée révélée)
 *   dealerStep() appelé par la room à chaque battement -> tire ou settle()
 *   -> phase "settlement"
 */
export class BlackjackEngine {
  readonly config: GameConfig;
  private readonly rng: Rng;

  shoe: Card[] = [];
  dealerCards: Card[] = [];
  dealerHoleHidden = true;
  players: EnginePlayer[];
  phase: EnginePhase = "playing";
  activePlayerId: string | null = null;
  round = 0;

  constructor(
    config: GameConfig,
    players: EnginePlayerInput[],
    rng: Rng,
    options: { shoe?: Card[] } = {},
  ) {
    this.config = config;
    this.rng = rng;
    this.players = players.map((p) => ({
      ...p,
      bet: 0,
      cards: [],
      stood: false,
      doubled: false,
      sittingOut: true,
      result: null,
      payout: 0,
      sideBets: { pair: 0, dealerBust: 0 },
      sideOutcomes: { pair: "", dealerBust: "" },
      sidePayout: 0,
    }));
    if (options.shoe) this.shoe = [...options.shoe];
  }

  private totalCards(): number {
    return this.config.decks * 52;
  }

  /** Remélange un sabot neuf quand il reste moins que le seuil configuré. */
  private ensureShoe(): void {
    if (this.shoe.length < this.totalCards() * this.config.reshuffleThreshold) {
      this.shoe = buildShoe(this.config.decks);
      shuffleInPlace(this.shoe, this.rng);
    }
  }

  private draw(): Card {
    const card = this.shoe.pop();
    if (!card) throw new Error("Sabot vide");
    return card;
  }

  /**
   * Distribue une manche. Les mises sont débitées immédiatement du solde.
   * `bets` et `sideBets` ne doivent contenir que des mises validées par le serveur.
   */
  startRound(
    bets: ReadonlyMap<string, number>,
    sideBets: ReadonlyMap<string, SideBetStakes> = new Map(),
  ): void {
    this.ensureShoe();
    this.round += 1;
    this.dealerCards = [];
    this.dealerHoleHidden = true;
    this.activePlayerId = null;

    for (const p of this.players) {
      p.cards = [];
      p.stood = false;
      p.doubled = false;
      p.result = null;
      p.payout = 0;
      const bet = bets.get(p.id) ?? 0;
      p.sittingOut = bet <= 0;
      p.bet = p.sittingOut ? 0 : Math.min(Math.floor(bet), p.chips);
      if (!p.sittingOut) p.chips -= p.bet;

      // Paris annexes : débités immédiatement, plafonnés au solde restant.
      // Un joueur hors manche (sans mise principale) n'a aucun pari annexe.
      const stakes = p.sittingOut
        ? { pair: 0, dealerBust: 0 }
        : (sideBets.get(p.id) ?? { pair: 0, dealerBust: 0 });
      const pair = Math.max(0, Math.min(Math.floor(stakes.pair), p.chips));
      const dealerBust = Math.max(
        0,
        Math.min(Math.floor(stakes.dealerBust), p.chips - pair),
      );
      p.sideBets = { pair, dealerBust };
      p.chips -= pair + dealerBust;
      p.sideOutcomes = { pair: "", dealerBust: "" };
      p.sidePayout = 0;
    }

    const active = this.players.filter((p) => !p.sittingOut);
    if (active.length === 0) {
      this.phase = "settlement";
      return;
    }

    // Deux passes : une carte par joueur puis une au croupier.
    // Le croupier reçoit sa carte visible en premier, la cachée en second.
    for (let pass = 0; pass < 2; pass++) {
      for (const p of active) p.cards.push(this.draw());
      this.dealerCards.push(this.draw());
    }

    // Le croupier vérifie son blackjack avant que les joueurs ne jouent,
    // quand sa carte visible est un as ou vaut 10.
    const upCard = this.dealerCards[0]!;
    if (upCard.rank === "A" || cardBaseValue(upCard.rank) === 10) {
      if (isBlackjack(this.dealerCards)) {
        this.dealerHoleHidden = false;
        this.settle();
        return;
      }
    }

    // Un blackjack joueur ne joue pas : il est servi d'office.
    for (const p of active) {
      if (isBlackjack(p.cards)) p.stood = true;
    }

    this.phase = "playing";
    this.advance();
  }

  private advance(): void {
    const active = this.players.filter((p) => !p.sittingOut);
    const currentIndex = active.findIndex((p) => p.id === this.activePlayerId);
    for (let i = currentIndex + 1; i < active.length; i++) {
      const p = active[i]!;
      if (!p.stood && !isBust(p.cards)) {
        this.activePlayerId = p.id;
        return;
      }
    }
    this.activePlayerId = null;
    this.beginDealer();
  }

  private beginDealer(): void {
    this.phase = "dealer";
    this.dealerHoleHidden = false;
  }

  private requireActive(id: string): EnginePlayer {
    if (this.phase !== "playing" || this.activePlayerId !== id) {
      throw new Error("Action non autorisée : ce n'est pas le tour de ce joueur");
    }
    const player = this.players.find((p) => p.id === id);
    if (!player) throw new Error("Joueur inconnu");
    return player;
  }

  hit(id: string): void {
    const p = this.requireActive(id);
    p.cards.push(this.draw());
    // 21 ou dépassement : la main est servie automatiquement.
    if (isBust(p.cards) || handValue(p.cards).total === 21) {
      p.stood = true;
      this.advance();
    }
  }

  stand(id: string): void {
    const p = this.requireActive(id);
    p.stood = true;
    this.advance();
  }

  double(id: string): void {
    const p = this.requireActive(id);
    if (p.cards.length !== 2) {
      throw new Error("Doubler uniquement sur les deux premières cartes");
    }
    if (p.chips < p.bet) {
      throw new Error("Solde insuffisant pour doubler");
    }
    p.chips -= p.bet;
    p.bet *= 2;
    p.doubled = true;
    p.cards.push(this.draw());
    p.stood = true;
    this.advance();
  }

  /**
   * Un battement du tour du croupier : tire une carte si nécessaire,
   * sinon règle la manche. La room appelle cette méthode à intervalle
   * régulier pour animer le tirage carte par carte.
   */
  dealerStep(): "hit" | "done" {
    if (this.phase !== "dealer") return "done";
    const value = handValue(this.dealerCards);
    const mustHit =
      value.total < 17 ||
      (value.soft && value.total === 17 && !this.config.dealerStandsOnSoft17);
    if (mustHit) {
      this.dealerCards.push(this.draw());
      return "hit";
    }
    this.settle();
    return "done";
  }

  /** Multiplicateur de profit du pari « Paire » selon le niveau. */
  private pairMultiplier(tier: PairTier): number {
    switch (tier) {
      case "parfaite":
        return this.config.pairPayoutParfaite;
      case "couleur":
        return this.config.pairPayoutCouleur;
      case "simple":
        return this.config.pairPayoutSimple;
    }
  }

  /** Règlements : blackjack 3:2, victoire 1:1, égalité remboursée. */
  private settle(): void {
    this.phase = "settlement";
    this.activePlayerId = null;
    this.dealerHoleHidden = false;

    const dealer = handValue(this.dealerCards);
    const dealerBlackjack = isBlackjack(this.dealerCards);
    const dealerBust = dealer.total > 21;

    for (const p of this.players) {
      if (p.sittingOut) {
        p.result = "sitting_out";
        p.payout = 0;
        continue;
      }
      const value = handValue(p.cards);
      const playerBlackjack = isBlackjack(p.cards);

      let result: PlayerResult;
      let profit: number;
      if (value.total > 21) {
        result = "bust";
        profit = -p.bet;
      } else if (dealerBlackjack && !playerBlackjack) {
        result = "dealer_blackjack";
        profit = -p.bet;
      } else if (playerBlackjack && !dealerBlackjack) {
        result = "blackjack";
        profit = Math.round(p.bet * this.config.blackjackPayout);
      } else if (playerBlackjack && dealerBlackjack) {
        result = "push";
        profit = 0;
      } else if (dealerBust) {
        result = "win";
        profit = p.bet;
      } else if (value.total > dealer.total) {
        result = "win";
        profit = p.bet;
      } else if (value.total === dealer.total) {
        result = "push";
        profit = 0;
      } else {
        result = "lose";
        profit = -p.bet;
      }

      p.result = result;
      p.payout = profit;
      // La mise a été débitée au départ : on la rend + le gain (ou on la perd).
      p.chips += p.bet + profit;

      // Paris annexes : la « Paire » se juge sur les deux premières cartes
      // (même si le joueur dépasse ensuite), le « Bust croupier » sur le
      // total final du croupier.
      let sideProfit = 0;
      const [first, second] = p.cards;
      if (p.sideBets.pair > 0 && first && second) {
        const tier = pairTier(first, second);
        if (tier) {
          p.sideOutcomes.pair = tier;
          sideProfit += p.sideBets.pair * this.pairMultiplier(tier);
        } else {
          p.sideOutcomes.pair = "lose";
          sideProfit -= p.sideBets.pair;
        }
      }
      if (p.sideBets.dealerBust > 0) {
        if (dealerBust) {
          p.sideOutcomes.dealerBust = "win";
          sideProfit += p.sideBets.dealerBust * this.config.dealerBustPayout;
        } else {
          p.sideOutcomes.dealerBust = "lose";
          sideProfit -= p.sideBets.dealerBust;
        }
      }
      p.sidePayout = sideProfit;
      // Mises annexes débitées au départ : on les rend + le gain (ou on les perd).
      p.chips += p.sideBets.pair + p.sideBets.dealerBust + sideProfit;
    }
  }
}

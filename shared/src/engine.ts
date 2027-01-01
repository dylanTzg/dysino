import { buildShoe, cardBaseValue, SUIT_IS_RED, type Card } from "./cards";
import type { GameConfig } from "./config";
import { handValue, isBlackjack, isBust } from "./hand";
import type {
  ClientPlayer,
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

export interface EngineHand {
  bet: number;
  cards: Card[];
  stood: boolean;
  doubled: boolean;
  result: PlayerResult | null;
  /** Delta net de jetons pour cette main. */
  payout: number;
  fromSplit: boolean;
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
  follow?: ClientPlayer["follow"];
  /** Présent après un split ; les champs historiques décrivent la première main. */
  hands?: EngineHand[];
  activeHand?: number;
  /** Cartes initiales conservées pour juger le pari annexe « Paire ». */
  initialCards?: Card[];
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
    if(players.length>config.maxPlayers)throw Error("Table complète");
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
    if (!this.shoe.length || this.shoe.length < this.totalCards() * this.config.reshuffleThreshold) {
      this.shoe = buildShoe(this.config.decks);
      shuffleInPlace(this.shoe, this.rng);
    }
  }

  private draw(): Card {
    // En cours de manche, finir le sabot avant d'en mélanger un neuf.
    // Cela préserve notamment la première pioche d'un split à cheval sur deux sabots.
    if (!this.shoe.length) this.ensureShoe();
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
    follows: ReadonlyMap<string, { target: string; amount: number }> = new Map(),
  ): void {
    this.ensureShoe();
    this.round += 1;
    this.dealerCards = [];
    this.dealerHoleHidden = true;
    this.activePlayerId = null;

    for (const p of this.players) {
      p.hands = undefined;
      p.activeHand = 0;
      p.initialCards = [];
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

    // Un suivi ne distribue pas de cartes et ne donne aucun droit de jeu.
    for (const p of this.players) {
      p.follow = undefined;
      const stake = follows.get(p.id);
      if (!stake || !Number.isSafeInteger(stake.amount) ||
          stake.amount < this.config.minBet || stake.amount > p.chips) continue;
      const owner = this.players.find(other => other.id === stake.target);
      if (!owner || owner === p || owner.sittingOut) continue;
      p.follow = { target: owner.id, name: owner.name, amount: stake.amount, payout: 0 };
      p.chips -= stake.amount;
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

    for (const p of this.players) p.initialCards = [...p.cards];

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

  /** Retourne les mains splittées ou une vue de la main historique unique. */
  private views(p: EnginePlayer): EngineHand[] {
    return p.hands ?? [{
      bet: p.bet,
      cards: p.cards,
      stood: p.stood,
      doubled: p.doubled,
      result: p.result,
      payout: p.payout,
      fromSplit: false,
    }];
  }

  private currentHand(p: EnginePlayer): EngineHand {
    const hands = this.views(p);
    return hands[p.activeHand ?? 0] ?? hands[0]!;
  }

  /** Synchronise les champs historiques sans perdre le gain agrégé du split. */
  private commitHand(p: EnginePlayer, hand: EngineHand): void {
    if (p.hands) {
      const first = p.hands[0]!;
      p.bet = first.bet;
      p.cards = first.cards;
      p.stood = first.stood;
      p.doubled = first.doubled;
      p.result = first.result;
      p.payout = p.hands.reduce((total, current) => total + current.payout, 0);
      return;
    }
    p.bet = hand.bet;
    p.cards = hand.cards;
    p.stood = hand.stood;
    p.doubled = hand.doubled;
    p.result = hand.result;
    p.payout = hand.payout;
  }

  private playable(hand: EngineHand): boolean {
    return !hand.stood && !isBust(hand.cards);
  }

  private advance(): void {
    const active = this.players.filter((p) => !p.sittingOut);
    const currentIndex = active.findIndex((p) => p.id === this.activePlayerId);

    if (currentIndex >= 0) {
      const p = active[currentIndex]!;
      const hands = this.views(p);
      for (let i = (p.activeHand ?? 0) + 1; i < hands.length; i++) {
        if (this.playable(hands[i]!)) {
          p.activeHand = i;
          this.activePlayerId = p.id;
          this.commitHand(p, hands[i]!);
          return;
        }
      }
    }

    for (let i = currentIndex + 1; i < active.length; i++) {
      const p = active[i]!;
      const hands = this.views(p);
      for (let handIndex = 0; handIndex < hands.length; handIndex++) {
        if (this.playable(hands[handIndex]!)) {
          p.activeHand = handIndex;
          this.activePlayerId = p.id;
          this.commitHand(p, hands[handIndex]!);
          return;
        }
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
    const hand = this.currentHand(p);
    hand.cards.push(this.draw());
    const done = isBust(hand.cards) || handValue(hand.cards).total === 21;
    if (done) hand.stood = true;
    this.commitHand(p, hand);
    if (done) this.advance();
  }

  stand(id: string): void {
    const p = this.requireActive(id);
    const hand = this.currentHand(p);
    hand.stood = true;
    this.commitHand(p, hand);
    this.advance();
  }

  double(id: string): void {
    const p = this.requireActive(id);
    const hand = this.currentHand(p);
    if (hand.cards.length !== 2) {
      throw new Error("Doubler uniquement sur les deux premières cartes");
    }
    if (p.chips < hand.bet) {
      throw new Error("Solde insuffisant pour doubler");
    }
    const card = this.draw();
    p.chips -= hand.bet;
    hand.bet *= 2;
    hand.doubled = true;
    hand.cards.push(card);
    hand.stood = true;
    this.commitHand(p, hand);
    this.advance();
  }

  /** Sépare une paire de même rang en deux mains, sans re-split. */
  split(id: string): void {
    const p = this.requireActive(id);
    if (p.hands && p.hands.length > 1) {
      throw new Error("Une seule séparation est autorisée par main initiale");
    }
    const hand = this.currentHand(p);
    if (
      hand.cards.length !== 2 ||
      hand.cards[0]!.rank !== hand.cards[1]!.rank
    ) {
      throw new Error("Split uniquement sur une paire de même rang");
    }
    if (p.chips < hand.bet) {
      throw new Error("Solde insuffisant pour séparer");
    }

    const firstCard = hand.cards[0]!;
    const secondCard = hand.cards[1]!;
    const bet = hand.bet;
    const firstDraw = this.draw();
    const secondDraw = this.draw();
    p.chips -= bet;

    const first: EngineHand = {
      bet,
      cards: [firstCard, firstDraw],
      stood: false,
      doubled: false,
      result: null,
      payout: 0,
      fromSplit: true,
    };
    const second: EngineHand = {
      bet,
      cards: [secondCard, secondDraw],
      stood: false,
      doubled: false,
      result: null,
      payout: 0,
      fromSplit: true,
    };
    p.hands = [first, second];
    p.activeHand = 0;
    for (const current of p.hands) {
      if (firstCard.rank==="A" || isBust(current.cards) || handValue(current.cards).total === 21) {
        current.stood = true;
      }
    }
    this.commitHand(p, first);
    if (first.stood) this.advance();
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
      const hands = this.views(p);
      if (p.sittingOut) {
        for (const hand of hands) {
          hand.result = "sitting_out";
          hand.payout = 0;
        }
        this.commitHand(p, hands[0]!);
        continue;
      }

      for (const hand of hands) {
        const value = handValue(hand.cards);
        // Un 21 obtenu après un split n'est pas un blackjack naturel.
        const playerBlackjack = !hand.fromSplit && isBlackjack(hand.cards);

        let result: PlayerResult;
        let profit: number;
        if (value.total > 21) {
          result = "bust";
          profit = -hand.bet;
        } else if (dealerBlackjack && !playerBlackjack) {
          result = "dealer_blackjack";
          profit = -hand.bet;
        } else if (playerBlackjack && !dealerBlackjack) {
          result = "blackjack";
          profit = Math.round(hand.bet * this.config.blackjackPayout);
        } else if (playerBlackjack && dealerBlackjack) {
          result = "push";
          profit = 0;
        } else if (dealerBust) {
          result = "win";
          profit = hand.bet;
        } else if (value.total > dealer.total) {
          result = "win";
          profit = hand.bet;
        } else if (value.total === dealer.total) {
          result = "push";
          profit = 0;
        } else {
          result = "lose";
          profit = -hand.bet;
        }

        hand.result = result;
        hand.payout = profit;
        // Chaque mise a été débitée : on la rend avec son gain ou on la perd.
        p.chips += hand.bet + profit;
      }
      this.commitHand(p, hands[0]!);

      // Paris annexes : ils sont réglés une seule fois, sur les deux cartes
      // initiales, même après un split ou si une main dépasse ensuite.
      let sideProfit = 0;
      const initialCards = p.initialCards ?? hands[0]!.cards;
      const [first, second] = initialCards;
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

    // Après les règlements, result correspond à M1 même après un split.
    // Un double ne change jamais la mise d'un autre joueur.
    for (const p of this.players) {
      const stake = p.follow;
      if (!stake) continue;
      const result = this.players.find(owner => owner.id === stake.target)?.result;
      switch (result) {
        case "blackjack": stake.payout = Math.round(stake.amount * this.config.blackjackPayout); break;
        case "win": stake.payout = stake.amount; break;
        case "push": stake.payout = 0; break;
        default: stake.payout = -stake.amount;
      }
      p.chips += stake.amount + stake.payout;
    }
  }
}

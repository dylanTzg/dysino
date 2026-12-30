import { wallets } from "../game/wallet";
import { Room, type Client } from "colyseus";
import { ArraySchema, MapSchema } from "@colyseus/schema";
import {
  BlackjackEngine,
  DEFAULT_CONFIG,
  type Card,
  type GameConfig,
  type PlayerAction,
  type SideBetKind,
  type SideBetStakes,
} from "@blackjack/shared";
import { cryptoRng } from "../game/cryptoRng";
import { BlackjackState, CardState, PlayerState } from "./schema";

interface RosterEntry {
  skin?: string; extra?:string;
  wallet: string;
  refillAt: number;
  id: string;
  name: string;
  chips: number;
  connected: boolean;
}

interface TimerHandle {
  clear: () => void;
}

/**
 * Room de blackjack autoritaire.
 *
 * - Le serveur est la seule autorité : mélange (Fisher-Yates + crypto.randomInt),
 *   distribution, validation des actions, gains et soldes.
 * - Les clients n'envoient que des intentions ("bet", "action") ; chaque message
 *   est vérifié : bon joueur, bonne phase, solde suffisant.
 * - La carte cachée et l'ordre du sabot ne quittent jamais le serveur avant révélation.
 * - Reconnexion : la place est conservée 60 s (allowReconnection) ; pendant ce
 *   temps le joueur absent est automatiquement servi à son tour.
 */
export class BlackjackRoom extends Room<{ state: BlackjackState }> {
  maxClients = DEFAULT_CONFIG.maxPlayers;

  private config: GameConfig = DEFAULT_CONFIG;
  /** Joueurs présents à la table, avec leur solde persistant entre les manches. */
  private roster = new Map<string, RosterEntry>();
  /** Mises en cours pendant la phase de mises. */
  private bets = new Map<string, number>();
  /** Paris annexes en cours pendant la phase de mises. */
  private sideBets = new Map<string, SideBetStakes>();
  /** Moteur de la manche en cours (null pendant les mises). */
  private engine: BlackjackEngine | null = null;
  /** Compteur de manches persistant (le moteur est recréé à chaque manche). */
  private roundCount = 0;
  private timers: TimerHandle[] = [];

  onCreate() {
    this.clock.setInterval(() => this.refreshBalances(), 1000);
    this.maxClients = this.config.maxPlayers;

    const state = new BlackjackState();
    state.dealerCards = new ArraySchema<CardState>();
    state.players = new MapSchema<PlayerState>();
    state.phase = "betting";
    state.round = 0;
    state.activePlayerId = "";
    state.phaseEndsAt = 0;
    state.dealerHoleHidden = true;
    state.shoeRemaining = this.config.decks * 52;
    this.setState(state);
    this.setPatchRate(50);

    this.onMessage("bet", (client, message: { amount?: number }) => {
      this.handleBet(client, message);
    });
    this.onMessage("sidebet", (client, message: { kind?: SideBetKind; amount?: number }) => {
      this.handleSideBet(client, message);
    });
    this.onMessage("action", (client, message: { action?: PlayerAction }) => {
      this.handleAction(client, message);
    });

    this.startBettingPhase();
  }

  onJoin(client: Client, options: { name?: string; wallet: string }) {
    const name = (options?.name ?? "Joueur").trim().slice(0, 20) || "Joueur";
    const existing = this.roster.get(client.sessionId);
    if (existing) {
      existing.connected = true;
      existing.name = name;
    } else {
      const balance = wallets.enter(options.wallet);
      this.roster.set(client.sessionId, {
        id: client.sessionId,
        name,
        wallet: options.wallet,
        ...balance,
        connected: true,
      });
    }
    // Si une manche est en cours, le nouveau joueur n'est pas dans le moteur :
    // il attend la prochaine manche (règle "arrivée en cours de manche").
    this.syncState();
  }

  /** Connexion perdue sans consentement : on conserve la place 60 s. */
  onDrop(client: Client, _code?: number) {
    const entry = this.roster.get(client.sessionId);
    if (!entry) return;
    entry.connected = false;
    this.syncState();

    this.allowReconnection(client, this.config.reconnectDurationMs / 1000);

    // Le joueur absent reste automatiquement à son tour.
    if (this.engine?.phase === "playing" && this.engine.activePlayerId === client.sessionId) {
      this.later(() => {
        const current = this.roster.get(client.sessionId);
        if (
          current &&
          !current.connected &&
          this.engine?.phase === "playing" &&
          this.engine.activePlayerId === client.sessionId
        ) {
          try {
            this.engine.stand(client.sessionId);
          } catch {
            // Plus son tour entre-temps : ignoré.
          }
          this.progress();
        }
      }, 5000);
    }
  }

  onReconnect(client: Client) {
    const entry = this.roster.get(client.sessionId);
    if (entry) {
      entry.connected = true;
      this.syncState();
    }
  }

  /** Départ effectif (volontaire, ou timeout de reconnexion écoulé). */
  onLeave(client: Client, _code?: number) {
    const leaving = this.roster.get(client.sessionId);
    if (!leaving) return;
    wallets.release(leaving.wallet);
    this.roster.delete(client.sessionId);
    this.bets.delete(client.sessionId);
    this.sideBets.delete(client.sessionId);
    this.state.players.delete(client.sessionId);

    // Ne pas bloquer la manche si c'était son tour.
    if (this.engine?.phase === "playing" && this.engine.activePlayerId === client.sessionId) {
      try {
        this.engine.stand(client.sessionId);
      } catch {
        // Ignoré.
      }
      this.progress();
    } else {
      this.syncState();
    }
  }

  // -------------------------------------------------------------------------
  // Messages clients (intentions validées côté serveur)
  // -------------------------------------------------------------------------

  private handleBet(client: Client, message: { amount?: number }) {
    if (this.state.phase !== "betting") return; // bonne phase
    const entry = this.roster.get(client.sessionId);
    if (!entry || !entry.connected) return; // bon joueur

    const amount = Math.floor(Number(message?.amount));
    if (!Number.isFinite(amount) || amount < 0) return;

    if (amount === 0) {
      this.bets.delete(client.sessionId);
    } else {
      if (amount < this.config.minBet || amount > this.config.maxBet) return;
      // Solde suffisant en comptant les paris annexes déjà placés.
      const sides = this.sideBets.get(client.sessionId);
      const sideTotal = (sides?.pair ?? 0) + (sides?.dealerBust ?? 0);
      if (amount + sideTotal > entry.chips) return;
      this.bets.set(client.sessionId, amount);
    }
    this.syncState();
  }

  /** Pari annexe (intention validée : phase, joueur, montant, solde). */
  private handleSideBet(client: Client, message: { kind?: SideBetKind; amount?: number }) {
    if (this.state.phase !== "betting") return; // bonne phase
    const entry = this.roster.get(client.sessionId);
    if (!entry || !entry.connected) return; // bon joueur

    const kind = message?.kind;
    if (kind !== "pair" && kind !== "dealerBust") return;
    const amount = Math.floor(Number(message?.amount));
    if (!Number.isFinite(amount) || amount < 0) return;

    const current = this.sideBets.get(client.sessionId) ?? { pair: 0, dealerBust: 0 };
    if (amount === 0) {
      this.sideBets.set(client.sessionId, { ...current, [kind]: 0 });
    } else {
      if (amount < this.config.sideBetMin || amount > this.config.sideBetMax) return;
      // Solde suffisant : mise principale + autre annexe + ce pari.
      const mainBet = this.bets.get(client.sessionId) ?? 0;
      const other = kind === "pair" ? current.dealerBust : current.pair;
      if (mainBet + other + amount > entry.chips) return;
      this.sideBets.set(client.sessionId, { ...current, [kind]: amount });
    }
    this.syncState();
  }

  private handleAction(client: Client, message: { action?: PlayerAction }) {
    const engine = this.engine;
    if (!engine || engine.phase !== "playing") return; // bonne phase
    if (engine.activePlayerId !== client.sessionId) return; // bon joueur
    const entry = this.roster.get(client.sessionId);
    if (!entry?.connected) return;

    try {
      switch (message?.action) {
        case "hit":
          engine.hit(client.sessionId);
          break;
        case "stand":
          engine.stand(client.sessionId);
          break;
        case "double": {
          const player = engine.players.find((p) => p.id === client.sessionId);
          if (!player || player.cards.length !== 2 || player.chips < player.bet) return;
          engine.double(client.sessionId);
          break;
        }
        default:
          return;
      }
    } catch {
      return; // action invalide : ignorée
    }
    this.progress();
  }

  // -------------------------------------------------------------------------
  // Déroulé de la manche
  // -------------------------------------------------------------------------

  private startBettingPhase() {
    this.clearTimers();
    this.engine = null;
    this.bets.clear();
    this.sideBets.clear();
    this.state.phase = "betting";
    this.state.activePlayerId = "";
    this.state.dealerHoleHidden = true;
    this.state.phaseEndsAt = Date.now() + this.config.bettingDurationMs;
    this.syncCards(
      () => this.state.dealerCards,
      (v) => (this.state.dealerCards = v),
      [],
    );
    this.syncState();
    this.later(() => this.startRound(), this.config.bettingDurationMs);
  }

  private startRound() {
    this.clearTimers();

    const participants = [...this.roster.values()].map((r) => ({
      id: r.id,
      name: r.name,
      chips: r.chips,
    }));

    // Seules les mises valides de joueurs connectés participent.
    const validBets = new Map<string, number>();
    for (const [id, amount] of this.bets) {
      const entry = this.roster.get(id);
      if (!entry || !entry.connected) continue;
      if (amount >= this.config.minBet && amount <= this.config.maxBet && amount <= entry.chips) {
        validBets.set(id, amount);
      }
    }

    if (participants.length === 0 || validBets.size === 0) {
      // Personne n'a misé : on rouvre une fenêtre de mises.
      this.startBettingPhase();
      return;
    }

    // Paris annexes : uniquement pour les joueurs avec une mise principale
    // valide, dans la limite du solde et du plafond configuré.
    const validSideBets = new Map<string, SideBetStakes>();
    for (const [id, stakes] of this.sideBets) {
      const mainBet = validBets.get(id);
      const entry = this.roster.get(id);
      if (!mainBet || !entry) continue;
      const pair = Math.max(0, Math.min(Math.floor(stakes.pair), this.config.sideBetMax));
      const dealerBust = Math.max(0, Math.min(Math.floor(stakes.dealerBust), this.config.sideBetMax));
      if (pair <= 0 && dealerBust <= 0) continue;
      if (mainBet + pair + dealerBust > entry.chips) continue; // solde insuffisant
      validSideBets.set(id, { pair, dealerBust });
    }

    this.roundCount += 1;
    this.engine = new BlackjackEngine(this.config, participants, cryptoRng);
    this.engine.startRound(validBets, validSideBets);
    this.bets.clear();
    this.sideBets.clear();
    this.progress();
  }

  /** Point central : synchronise l'état puis planifie la suite selon la phase. */
  private progress() {
    this.clearTimers();
    const engine = this.engine;
    if (!engine) return;

    switch (engine.phase) {
      case "playing": {
        const activeId = engine.activePlayerId;
        this.state.phaseEndsAt = activeId ? Date.now() + this.config.decisionDurationMs : 0;
        if (activeId) {
          // 30 s par décision, puis "rester" automatique.
          this.later(() => {
            if (this.engine?.phase === "playing" && this.engine.activePlayerId === activeId) {
              try {
                this.engine.stand(activeId);
              } catch {
                // Ignoré.
              }
              this.progress();
            }
          }, this.config.decisionDurationMs);
        }
        break;
      }
      case "dealer": {
        this.state.phaseEndsAt = 0;
        this.later(() => this.dealerTick(), 1550);
        break;
      }
      case "settlement": {
        this.state.phaseEndsAt = Date.now() + this.config.resultsDurationMs;
        this.later(() => this.startBettingPhase(), this.config.resultsDurationMs);
        break;
      }
    }

    this.persistChips();
    this.syncState();
  }

  /** Un battement du tour du croupier : révèle puis tire carte par carte. */
  private dealerTick() {
    const engine = this.engine;
    if (!engine || engine.phase !== "dealer") return;
    const result = engine.dealerStep();
    this.syncState();
    if (result === "hit") {
      this.later(() => this.dealerTick(), 1450);
    } else {
      this.progress();
    }
  }

  // -------------------------------------------------------------------------
  // Synchronisation de l'état public
  // -------------------------------------------------------------------------

  private syncState() {
    const state = this.state;
    const engine = this.engine;

    if (engine) {
      state.phase = engine.phase;
      state.round = this.roundCount;
      state.activePlayerId = engine.activePlayerId ?? "";
      state.dealerHoleHidden = engine.dealerHoleHidden;
      // Tant que la carte cachée n'est pas révélée, seule la carte visible
      // est copiée dans l'état public : elle n'est jamais envoyée aux clients.
      const visible = engine.dealerHoleHidden ? engine.dealerCards.slice(0, 1) : engine.dealerCards;
      this.syncCards(
        () => state.dealerCards,
        (v) => (state.dealerCards = v),
        visible,
      );
      state.shoeRemaining = engine.shoe.length;
    }

    for (const [id, entry] of this.roster) {
      let player = state.players.get(id);
      if (!player) {
        player = new PlayerState();
        player.id = id;
        player.cards = new ArraySchema<CardState>();
        state.players.set(id, player);
      }
      player.name = entry.name;
      player.skin=entry.skin??"";player.extra=entry.extra??"";player.refillAt = entry.refillAt;
      player.connected = entry.connected;

      const enginePlayer = engine?.players.find((p) => p.id === id);
      if (enginePlayer) {
        player.chips = enginePlayer.chips;
        player.bet = enginePlayer.bet;
        player.stood = enginePlayer.stood;
        player.doubled = enginePlayer.doubled;
        player.sittingOut = enginePlayer.sittingOut;
        player.result = enginePlayer.result ?? "";
        player.payout = enginePlayer.payout;
        player.sidePair = enginePlayer.sideBets.pair;
        player.sideDealerBust = enginePlayer.sideBets.dealerBust;
        player.sidePayout = enginePlayer.sidePayout;
        player.sidePairResult = enginePlayer.sideOutcomes.pair;
        player.sideDealerBustResult = enginePlayer.sideOutcomes.dealerBust;
        this.syncCards(
          () => player.cards,
          (v) => (player.cards = v),
          enginePlayer.cards,
        );
      } else {
        player.chips = entry.chips;
        player.bet = state.phase === "betting" ? (this.bets.get(id) ?? 0) : 0;
        player.stood = false;
        player.doubled = false;
        player.sittingOut = engine !== null;
        player.result = "";
        player.payout = 0;
        const sides =
          state.phase === "betting"
            ? (this.sideBets.get(id) ?? { pair: 0, dealerBust: 0 })
            : { pair: 0, dealerBust: 0 };
        player.sidePair = sides.pair;
        player.sideDealerBust = sides.dealerBust;
        player.sidePayout = 0;
        player.sidePairResult = "";
        player.sideDealerBustResult = "";
        this.syncCards(
          () => player.cards,
          (v) => (player.cards = v),
          [],
        );
      }
    }
  }

  /**
   * Synchronise un tableau de cartes en le remplaçant par une NOUVELLE instance
   * uniquement quand le contenu change. Évite le churn d'opérations pop/push
   * (qui désynchronise les clients reconnectés) : l'affectation d'une collection
   * est une opération atomique côté encodeur.
   */
  private syncCards(
    get: () => ArraySchema<CardState>,
    set: (value: ArraySchema<CardState>) => void,
    cards: Card[],
  ): void {
    const current = get();
    const unchanged =
      current.length === cards.length &&
      cards.every((card, i) => {
        const existing = current[i];
        return existing !== undefined && existing.rank === card.rank && existing.suit === card.suit;
      });
    if (unchanged) return;

    const next = new ArraySchema<CardState>();
    for (const card of cards) {
      const cardState = new CardState();
      cardState.rank = card.rank;
      cardState.suit = card.suit;
      next.push(cardState);
    }
    set(next);
  }

  private refreshBalances() {
    const now = Date.now();
    let changed = false;
    for (const entry of this.roster.values()) {
      if (!entry.refillAt || entry.refillAt > now) continue;
      Object.assign(entry, wallets.change(entry.wallet, 0, now));
      const player = this.engine?.players.find((p) => p.id === entry.id);
      if (player) player.chips = entry.chips;
      changed = true;
    }
    if (changed) this.syncState();
  }
  onDispose() {
    for (const p of this.roster.values()) wallets.release(p.wallet);
  }

  /** Recopie les soldes du moteur dans le roster (persistance entre manches). */
  private persistChips() {
    if (!this.engine) return;
    for (const p of this.engine.players) {
      const entry = this.roster.get(p.id);
      if (entry) {
        Object.assign(entry, wallets.change(entry.wallet, p.chips - entry.chips));
        p.chips = entry.chips;
      }
    }
  }

  // -------------------------------------------------------------------------
  // Utilitaires de minuterie
  // -------------------------------------------------------------------------

  private later(fn: () => void, ms: number) {
    this.timers.push(this.clock.setTimeout(fn, ms));
  }

  private clearTimers() {
    for (const timer of this.timers) timer.clear();
    this.timers = [];
  }
}



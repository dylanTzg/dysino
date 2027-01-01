import {authorizeSeat,admit,forget,privateRoom} from "../access";
import {installEmotes} from "./emotes";
import { wallets } from "../game/wallet";
import { Room, type Client } from "colyseus";
import { ArraySchema, MapSchema } from "@colyseus/schema";
import {
  BlackjackEngine,
  DEALER_BEAT_MS, DEALER_REVEAL_MS, handValue,
  DEFAULT_CONFIG,
  VIP_BLACKJACK_MIN,
  type Card,
  type EngineHand,
  type GameConfig,
  type PlayerAction,
  type SideBetKind,
  type SideBetStakes,
} from "@blackjack/shared";
import { cryptoRng } from "../game/cryptoRng";
import { BlackjackState, CardState, HandState, PlayerState } from "./schema";

interface RosterEntry {
  skin?: string; extra?:string;
  wallet: string;
  refillAt: number;
  id: string;
  name: string;
  seat: number;
  chips: number;
  connected: boolean;
  follow?: { target: string; name: string; amount: number; payout: number };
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
  static onAuth = authorizeSeat;
  maxMessagesPerSecond = 40;


  private config: GameConfig = DEFAULT_CONFIG;
  /** Joueurs présents à la table, avec leur solde persistant entre les manches. */
  private roster = new Map<string, RosterEntry>();
  /** Mises en cours pendant la phase de mises. */
  private pendingDepartures = new Map<string, RosterEntry>();
  private bets = new Map<string, number>();
  /** Paris annexes en cours pendant la phase de mises. */
  private sideBets = new Map<string, SideBetStakes>();
  /** Moteur de la manche en cours (null pendant les mises). */
  private engine: BlackjackEngine | null = null;
  /** Compteur de manches persistant (le moteur est recréé à chaque manche). */
  private roundCount = 0;
  private settledRound = 0;
  private shoe:BlackjackEngine["shoe"]=[];
  private timers: TimerHandle[] = [];

  onCreate(options:{internal?:string;number?:number}){
    privateRoom(options);
    if(options.number===2)this.config={...DEFAULT_CONFIG,minBet:VIP_BLACKJACK_MIN};
  installEmotes(this);
    this.clock.setInterval(() => this.refreshBalances(), 1000);


    const state = new BlackjackState();
    state.minBet = this.config.minBet;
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
    this.onMessage("follow", (client, message) => this.handleFollow(client, message));
    this.onMessage("sidebet", (client, message: { kind?: SideBetKind; amount?: number }) => {
      this.handleSideBet(client, message);
    });
    this.onMessage("action", (client, message: { action?: PlayerAction }) => {
      this.handleAction(client, message);
    });

    this.startBettingPhase();
  }

  private nextSeat(): number {
    let seat = 0;
    while ([...this.roster.values()].some((entry) => entry.seat === seat)) seat++;
    return seat;
  }

  onJoin(client: Client, payload: {ticket?:string}) {
    const options=admit(this.roomId,client,payload);
    if(options.watch)return;
    const name = (options?.name ?? "Joueur").trim().slice(0, 20) || "Joueur";
    const existing = this.roster.get(client.sessionId);
    if (existing) {
      existing.connected = true;
      existing.name = name;
    } else {
      if(this.roster.size>=this.config.maxPlayers){
        forget(client);
        throw Error("Table complète. Choisis l’autre table ou regarde la partie.");
      }
      const seat = this.nextSeat();
      const balance = wallets.enter(options.wallet);
      this.roster.set(client.sessionId, {
        id: client.sessionId,
        name,
        seat,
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
    if (!this.engine) this.cancelFollowers(entry.id);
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
          this.standAllHands(client.sessionId);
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
    forget(client);
    const leaving = this.roster.get(client.sessionId);
    if (!leaving) return;
    const current = this.engine?.players.find(p => p.id === leaving.id);
    if(current?.bet && !current.follow && this.engine?.phase!=="settlement")wallets.change(leaving.wallet,0,Date.now(),-1);
    if (current?.follow && this.engine?.phase !== "settlement") {
      this.pendingDepartures.set(leaving.id, leaving);
    }
    wallets.release(leaving.wallet);
    if (!this.engine) this.cancelFollowers(leaving.id);
    this.roster.delete(client.sessionId);
    this.bets.delete(client.sessionId);
    this.sideBets.delete(client.sessionId);
    this.state.players.delete(client.sessionId);

    // Ne pas bloquer la manche si c'était son tour.
    if (this.engine?.phase === "playing" && this.engine.activePlayerId === client.sessionId) {
      this.standAllHands(client.sessionId);
      this.progress();
    } else {
      this.syncState();
    }
  }

  // -------------------------------------------------------------------------
  // Messages clients (intentions validées côté serveur)
  // -------------------------------------------------------------------------

  private cancelFollowers(target: string) {
    for (const entry of this.roster.values()) {
      if (entry.follow?.target === target) entry.follow = undefined;
    }
  }

  private handleFollow(client: Client, message: { target?: string; amount?: number }) {
    const entry = this.roster.get(client.sessionId);
    if (this.state.phase !== "betting" || !entry?.connected) return;
    const amount = message?.amount;
    if (typeof amount !== "number" || !Number.isSafeInteger(amount)) return;
    if (amount === 0) {
      entry.follow = undefined;
    } else {
      const owner = typeof message.target === "string" && this.roster.get(message.target);
      // La réservation peut précéder la mise du titulaire. Seules les
      // mains effectivement mises en jeu sont débitées dans startRound.
      if (!owner || !owner.connected || owner === entry) return;
      const sides = this.sideBets.get(entry.id);
      const used = (this.bets.get(entry.id) ?? 0) + (sides?.pair ?? 0) + (sides?.dealerBust ?? 0);
      if (amount < this.config.minBet || amount > entry.chips - used) return;
      entry.follow = { target: owner.id, name: owner.name, amount, payout: 0 };
    }
    this.syncState();
  }

  private handleBet(client: Client, message: { amount?: number }) {
    if (this.state.phase !== "betting") return; // bonne phase
    const entry = this.roster.get(client.sessionId);
    if (!entry || !entry.connected) return; // bon joueur

    const amount = Math.floor(Number(message?.amount));
    if (!Number.isFinite(amount) || amount < 0) return;

    if (amount === 0) {
      if (this.bets.delete(client.sessionId)) this.cancelFollowers(client.sessionId);
      this.sideBets.delete(client.sessionId);
    } else {
      if (amount < this.config.minBet) return;
      // Solde suffisant en comptant les paris annexes déjà placés.
      const sides = this.sideBets.get(client.sessionId);
      const sideTotal = (sides?.pair ?? 0) + (sides?.dealerBust ?? 0);
      if (amount + sideTotal + (entry.follow?.amount ?? 0) > entry.chips) return;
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
      if (!mainBet || mainBet + other + amount + (entry.follow?.amount ?? 0) > entry.chips) return;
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
        case "double":
          engine.double(client.sessionId);
          break;
        case "split":
          engine.split(client.sessionId);
          break;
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
    for (const entry of this.roster.values()) entry.follow = undefined;
    this.bets.clear();
    this.sideBets.clear();
    this.state.phase = "betting";
    this.state.dealerBeat = 0;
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
      if (amount >= this.config.minBet && amount <= entry.chips) {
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
    this.engine = new BlackjackEngine(this.config, participants, cryptoRng,{shoe:this.shoe});
    const follows = new Map<string, { target: string; amount: number }>();
    for (const entry of this.roster.values()) {
      if (entry.connected && entry.follow && validBets.has(entry.follow.target)) {
        follows.set(entry.id, entry.follow);
      }
    }
    this.engine.startRound(validBets, validSideBets, follows);
    this.shoe=this.engine.shoe;
    this.bets.clear();
    this.sideBets.clear();
    this.progress();
  }

  /** Sert toutes les mains actives d'un joueur absent ou parti. */
  private standAllHands(id: string): void {
    const engine = this.engine;
    if (!engine) return;
    while (engine.phase === "playing" && engine.activePlayerId === id) {
      engine.stand(id);
    }
  }

  /** Point central : synchronise l'état puis planifie la suite selon la phase. */
  private progress() {
    this.clearTimers();
    const engine = this.engine;
    if (!engine) return;

    // Le joueur a pu quitter la table avant son tour. Ne pas ouvrir un
    // minuteur de décision pour lui, même si plusieurs absents se suivent.
    while (engine.phase === "playing" && engine.activePlayerId &&
           !this.roster.get(engine.activePlayerId)?.connected) {
      this.standAllHands(engine.activePlayerId);
    }

    switch (engine.phase) {
      case "playing": {
        const activeId = engine.activePlayerId;
        this.state.phaseEndsAt = activeId ? Date.now() + this.config.decisionDurationMs : 0;
        if (activeId) {
          // 30 s par décision, puis "rester" automatique. Un joueur absent
          // est servi sur toutes ses mains pour ne pas bloquer la table.
          this.later(() => {
            if (this.engine?.phase === "playing" && this.engine.activePlayerId === activeId) {
              if (!this.roster.get(activeId)?.connected) {
                this.standAllHands(activeId);
              } else {
                try {
                  this.engine.stand(activeId);
                } catch {
                  // Ignoré.
                }
              }
              this.progress();
            }
          }, this.config.decisionDurationMs);
        }
        break;
      }
      case "dealer": {
        this.state.phaseEndsAt = 0;
        const live = engine.players.some(p => !p.sittingOut &&
          (p.hands ?? [p]).some(h => handValue(h.cards).total < 21));
        if (live) {
          this.state.dealerBeat = 2;
          this.state.dealerHoleHidden = true;
          this.later(() => {
            this.state.dealerHoleHidden = false;
            this.syncState();
          }, DEALER_REVEAL_MS);
        }
        this.later(() => this.dealerTick(), live ? DEALER_BEAT_MS : 2200);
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
    // La tension dépend uniquement des deux cartes déjà révélées.
    if (this.state.dealerBeat === 2) {
      const prior = handValue(engine.dealerCards);
      if (!prior.soft && prior.total >= 12 && prior.total < 17) {
        this.state.dealerBeat = 3;
        this.later(() => this.dealerTick(), DEALER_REVEAL_MS);
        return;
      }
    }
    const result = engine.dealerStep();
    this.syncState();
    if (result === "hit") {
      const dramatic = this.state.dealerBeat === 3 && engine.dealerCards.length === 3;
      this.later(() => this.dealerTick(), dramatic ? DEALER_BEAT_MS - DEALER_REVEAL_MS : 2200);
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
      const waiting = engine.phase === "dealer" && state.dealerBeat === 2 && state.dealerHoleHidden;
      state.dealerHoleHidden = engine.dealerHoleHidden || waiting;
      // Tant que la carte cachée n'est pas révélée, seule la carte visible
      // est copiée dans l'état public : elle n'est jamais envoyée aux clients.
      const visible = state.dealerHoleHidden ? engine.dealerCards.slice(0, 1) : engine.dealerCards;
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
        player.hands = new ArraySchema<HandState>();
        player.activeHand = 0;
        state.players.set(id, player);
      }
      player.name = entry.name;
      player.seat = entry.seat;
      player.skin=entry.skin??"";player.extra=entry.extra??"";player.refillAt = entry.refillAt;
      player.connected = entry.connected;

      const enginePlayer = engine?.players.find((p) => p.id === id);
      const follow = engine ? enginePlayer?.follow : entry.follow;
      player.followTarget = follow?.target ?? "";
      player.followName = follow?.name ?? "";
      player.followAmount = follow?.amount ?? 0;
      player.followPayout = follow?.payout ?? 0;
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
        player.activeHand = enginePlayer.activeHand ?? 0;
        this.syncHands(player, enginePlayer.hands ?? [{
          bet: enginePlayer.bet,
          cards: enginePlayer.cards,
          stood: enginePlayer.stood,
          doubled: enginePlayer.doubled,
          result: enginePlayer.result,
          payout: enginePlayer.payout,
          fromSplit: false,
        }]);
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
        player.activeHand = 0;
        this.syncHands(player, [{
          bet: player.bet,
          cards: [],
          stood: false,
          doubled: false,
          result: null,
          payout: 0,
          fromSplit: false,
        }]);
      }
    }
  }

  /** Synchronise toutes les mains sans recréer la collection si rien ne change. */
  private syncHands(player: PlayerState, hands: EngineHand[]): void {
    const current = player.hands;
    const unchanged =
      current.length === hands.length &&
      hands.every((hand, index) => {
        const existing = current[index];
        return existing !== undefined &&
          existing.bet === hand.bet &&
          existing.stood === hand.stood &&
          existing.doubled === hand.doubled &&
          existing.result === (hand.result ?? "") &&
          existing.payout === hand.payout &&
          existing.fromSplit === hand.fromSplit &&
          existing.cards.length === hand.cards.length &&
          hand.cards.every((card, cardIndex) => {
            const existingCard = existing.cards[cardIndex];
            return existingCard !== undefined &&
              existingCard.rank === card.rank &&
              existingCard.suit === card.suit;
          });
      });
    if (unchanged) return;

    const next = new ArraySchema<HandState>();
    for (const hand of hands) {
      const handState = new HandState();
      handState.bet = hand.bet;
      handState.cards = new ArraySchema<CardState>();
      handState.stood = hand.stood;
      handState.doubled = hand.doubled;
      handState.result = hand.result ?? "";
      handState.payout = hand.payout;
      handState.fromSplit = hand.fromSplit;
      this.syncCards(
        () => handState.cards,
        (value) => (handState.cards = value),
        hand.cards,
      );
      next.push(handState);
    }
    player.hands = next;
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
      if ((!entry.refillAt || entry.refillAt > now) && wallets.read(entry.wallet,now).chips===entry.chips) continue;
      Object.assign(entry, wallets.change(entry.wallet, 0, now));
      const player = this.engine?.players.find((p) => p.id === entry.id);
      if (player) player.chips = entry.chips;
      changed = true;
    }
    if (changed) this.syncState();
  }
  onDispose() {
    // Si la dernière personne sort, les minuteurs ne tourneront plus.
    const engine = this.engine;
    if (engine && this.pendingDepartures.size) {
      while (engine.phase === "playing" && engine.activePlayerId) this.standAllHands(engine.activePlayerId);
      while (engine.phase === "dealer") engine.dealerStep();
      this.persistChips();
    }
    for (const p of this.roster.values()) wallets.release(p.wallet);
  }

  /** Recopie les soldes du moteur dans le roster (persistance entre manches). */
  private persistChips() {
    if (!this.engine) return;
    const settled=this.engine.phase==="settlement" && this.settledRound!==this.roundCount;
    if(settled)this.settledRound=this.roundCount;
    for (const p of this.engine.players) {
      const departed = this.engine.phase === "settlement" && this.pendingDepartures.get(p.id);
      const net=p.payout+p.sidePayout+(p.follow?.payout??0);
      if(departed){
        wallets.settleAway(departed.wallet,p.chips-departed.chips,net);
        this.pendingDepartures.delete(p.id);
        continue;
      }
      const entry=this.roster.get(p.id);
      if(entry){
        Object.assign(entry,wallets.change(entry.wallet,p.chips-entry.chips,Date.now(),settled&&(p.bet>0||!!p.follow)?net:false));
        p.chips=entry.chips;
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

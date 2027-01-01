import type { Card } from "./cards";

/** Phases d'une table, telles qu'exposées aux clients. */
export type RoomPhase = "betting" | "playing" | "dealer" | "settlement";

export type PlayerResult =
  | "blackjack"
  | "win"
  | "push"
  | "lose"
  | "bust"
  | "dealer_blackjack"
  | "sitting_out";

/** Vue publique d'une main, notamment après un split. */
export interface ClientHand {
  bet: number;
  cards: Card[];
  stood: boolean;
  doubled: boolean;
  result: PlayerResult | "";
  /** Delta net de jetons pour cette main. */
  payout: number;
  /** Un 21 sur une main splittée n'est pas un blackjack naturel. */
  fromSplit: boolean;
}

/** Vue publique d'un joueur (jamais de carte cachée côté client). */
export interface ClientPlayer {
  id: string;
  name: string;
  /** Place serveur stable, utilisée pour le portrait et la couleur publics. */
  seat: number;
  skin?:string;extra?:string;
  chips: number;
  refillAt: number;
  bet: number;
  cards: Card[];
  stood: boolean;
  doubled: boolean;
  /** Mains jouées ; les champs historiques ci-dessus décrivent la première. */
  hands: ClientHand[];
  activeHand: number;
  sittingOut: boolean;
  connected: boolean;
  result: PlayerResult | "";
  /** Delta net de jetons pour la manche (positif = gain). */
  payout: number;
  /** Paris annexes en jeu (0 = aucun). */
  sideBets: SideBetStakes;
  /** Résultats des paris annexes ("" pendant la manche). */
  sideOutcomes: SideBetOutcomes;
  /** Gain net total des paris annexes pour la manche. */
  sidePayout: number;
  follow?: { target: string; name: string; amount: number; payout: number };
}

/** Instantané d'état sérialisé côté client. */
export interface ClientState {
  minBet?: number;
  phase: RoomPhase;
  round: number;
  activePlayerId: string;
  /** Timestamp serveur (ms) de fin de phase, 0 si pas de minuteur. */
  phaseEndsAt: number;
  dealerHoleHidden: boolean;
  dealerBeat?: number;
  /** Carte visible du croupier uniquement tant que la carte cachée n'est pas révélée. */
  dealerCards: Card[];
  shoeRemaining: number;
  players: Record<string, ClientPlayer>;
}

export type PlayerAction = "hit" | "stand" | "double" | "split";

/** Paris annexes (side bets) proposés en plus de la mise principale. */
export type SideBetKind = "pair" | "dealerBust";

/** Niveau d'une paire gagnante sur les deux premières cartes. */
export type PairTier = "simple" | "couleur" | "parfaite";

/** Mises annexes placées par un joueur (0 = pas de pari sur ce type). */
export interface SideBetStakes {
  pair: number;
  dealerBust: number;
}

/** Résultat d'un pari annexe : "" tant que la manche n'est pas réglée. */
export interface SideBetOutcomes {
  pair: "" | "lose" | PairTier;
  dealerBust: "" | "win" | "lose";
}

export const SIDE_BET_LABELS: Record<SideBetKind, string> = {
  pair: "Paire",
  dealerBust: "Bust croupier",
};

export const PAIR_TIER_LABELS: Record<PairTier, string> = {
  simple: "Paire",
  couleur: "Paire couleur",
  parfaite: "Paire parfaite",
};

/** Messages client -> serveur (intentions uniquement, le serveur valide tout). */
export type ClientMessage =
  | { type: "bet"; amount: number }
  | { type: "sidebet"; kind: SideBetKind; amount: number }
  | { type: "action"; action: PlayerAction };

export const PHASE_LABELS: Record<RoomPhase, string> = {
  betting: "Mises ouvertes",
  playing: "Tour des joueurs",
  dealer: "Tour du croupier",
  settlement: "Résultats",
};

export const RESULT_LABELS: Record<PlayerResult, string> = {
  blackjack: "Blackjack !",
  win: "Gagné",
  push: "Égalité",
  lose: "Perdu",
  bust: "Dépassement",
  dealer_blackjack: "Blackjack du croupier",
  sitting_out: "Hors manche",
};

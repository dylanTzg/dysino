/**
 * Configuration des règles du jeu.
 * Toutes les valeurs citées dans le cahier des charges sont modifiables ici
 * (ou surchargées à la création de la room côté serveur).
 */
export interface GameConfig {
  /** Nombre de joueurs max contre le croupier. */
  maxPlayers: number;
  /** Nombre de jeux dans le sabot. */
  decks: number;
  /** Fraction de cartes restante sous laquelle le sabot est remélangé (0.25 = 25 %). */
  reshuffleThreshold: number;
  /** Jetons de départ par joueur. */
  startingChips: number;
  /** Mise minimale. */
  minBet: number;
  /** Mise maximale. */
  maxBet: number;
  /** Durée de la phase de mises (ms). */
  bettingDurationMs: number;
  /** Durée max d'une décision de joueur (ms), puis "rester" automatique. */
  decisionDurationMs: number;
  /** Durée de conservation de la place après déconnexion (ms). */
  reconnectDurationMs: number;
  /** Durée d'affichage des résultats avant le retour aux mises (ms). */
  resultsDurationMs: number;
  /** Gain d'un blackjack : 1.5 = payé 3:2. */
  blackjackPayout: number;
  /** Le croupier reste sur tout 17, y compris 17 souple (as compté 11). */
  dealerStandsOnSoft17: boolean;
  /** Mise minimale d'un pari annexe (side bet). */
  sideBetMin: number;
  /** Mise maximale d'un pari annexe. */
  sideBetMax: number;
  /** Pari « Paire » : multiplicateur de profit, paire simple (même rang). */
  pairPayoutSimple: number;
  /** Pari « Paire » : multiplicateur, paire couleur (même rang + même couleur). */
  pairPayoutCouleur: number;
  /** Pari « Paire » : multiplicateur, paire parfaite (même rang + même enseigne). */
  pairPayoutParfaite: number;
  /** Pari « Bust croupier » : multiplicateur de profit si le croupier dépasse 21. */
  dealerBustPayout: number;
}

export const DEFAULT_CONFIG: GameConfig = {
  maxPlayers: 5,
  decks: 6,
  reshuffleThreshold: 0.25,
  startingChips: 600,
  minBet: 10,
  maxBet: 500,
  bettingDurationMs: 20_000,
  decisionDurationMs: 30_000,
  reconnectDurationMs: 60_000,
  resultsDurationMs: 6_000,
  blackjackPayout: 1.5,
  dealerStandsOnSoft17: true,
  sideBetMin: 5,
  sideBetMax: 100,
  pairPayoutSimple: 5,
  pairPayoutCouleur: 10,
  pairPayoutParfaite: 25,
  dealerBustPayout: 2,
};

export const REFILL_AMOUNT = 20;
export const REFILL_MS = 180_000;

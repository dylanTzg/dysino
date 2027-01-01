import { schema, t, type SchemaType } from "@colyseus/schema";

/**
 * État synchronisé de la table (schema v5, style `schema()`).
 * La carte cachée du croupier n'est jamais présente dans dealerCards
 * tant qu'elle n'est pas révélée : le serveur ne l'envoie qu'au révélation.
 */
export const CardState = schema(
  {
    rank: t.string(),
    suit: t.string(),
  },
  "CardState",
);
export type CardState = SchemaType<typeof CardState>;

export const HandState = schema(
  {
    bet: t.number(),
    cards: t.array(CardState),
    stood: t.boolean(),
    doubled: t.boolean(),
    result: t.string(),
    payout: t.number(),
    fromSplit: t.boolean(),
  },
  "HandState",
);
export type HandState = SchemaType<typeof HandState>;

export const PlayerState = schema(
  {
    id: t.string(),
    name: t.string(),
    seat: t.number(),
    skin:t.string(),extra:t.string(),
    chips: t.number(),
    refillAt: t.number(),
    bet: t.number(),
    cards: t.array(CardState),
    hands: t.array(HandState),
    activeHand: t.number(),
    stood: t.boolean(),
    doubled: t.boolean(),
    sittingOut: t.boolean(),
    connected: t.boolean(),
    result: t.string(),
    payout: t.number(),
    /** Paris annexes : mises et résultats ("" pendant la manche). */
    followTarget: t.string(),
    followName: t.string(),
    followAmount: t.number(),
    followPayout: t.number(),
    sidePair: t.number(),
    sideDealerBust: t.number(),
    sidePayout: t.number(),
    sidePairResult: t.string(),
    sideDealerBustResult: t.string(),
  },
  "PlayerState",
);
export type PlayerState = SchemaType<typeof PlayerState>;

export const BlackjackState = schema(
  {
    minBet: t.number(),
    phase: t.string(),
    round: t.number(),
    activePlayerId: t.string(),
    phaseEndsAt: t.number(),
    dealerHoleHidden: t.boolean(),
    dealerBeat: t.number(),
    dealerCards: t.array(CardState),
    shoeRemaining: t.number(),
    players: t.map(PlayerState),
  },
  "BlackjackState",
);
export type BlackjackState = SchemaType<typeof BlackjackState>;

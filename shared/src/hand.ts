import { cardBaseValue, type Card } from "./cards";

export interface HandValue {
  /** Meilleur total possible (<= 21 si possible, sinon le plus petit total). */
  total: number;
  /** Vrai si un as est encore compté 11 dans ce total. */
  soft: boolean;
}

/**
 * Calcule la valeur d'une main : l'as vaut 11 tant que le total ne dépasse
 * pas 21, puis 1. Gère les as multiples.
 */
export function handValue(cards: Card[]): HandValue {
  let total = 0;
  let aces = 0;
  for (const card of cards) {
    if (card.rank === "A") {
      aces += 1;
      total += 11;
    } else {
      total += cardBaseValue(card.rank);
    }
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  return { total, soft: aces > 0 };
}

/** Blackjack : 21 avec les deux premières cartes. */
export function isBlackjack(cards: Card[]): boolean {
  return cards.length === 2 && handValue(cards).total === 21;
}

export function isBust(cards: Card[]): boolean {
  return handValue(cards).total > 21;
}

/** 17 souple : total 17 avec un as compté 11 (ex. A+6, A+A+5). */
export function isSoft17(cards: Card[]): boolean {
  const value = handValue(cards);
  return value.total === 17 && value.soft;
}

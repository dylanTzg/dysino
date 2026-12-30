import { describe, expect, it } from "vitest";
import type { Card, Rank, Suit } from "../src/cards";
import { handValue, isBlackjack, isBust, isSoft17 } from "../src/hand";

const c = (rank: Rank, suit: Suit = "spades"): Card => ({ rank, suit });

describe("handValue", () => {
  it("compte les as multiples au mieux", () => {
    // A + A + 9 = 21 souple (un as à 11, l'autre à 1)
    expect(handValue([c("A"), c("A", "hearts"), c("9")])).toEqual({ total: 21, soft: true });
    // A + A + A = 13 (11 + 1 + 1)
    expect(handValue([c("A"), c("A", "hearts"), c("A", "diamonds")])).toEqual({ total: 13, soft: true });
    // A + A + 9 + K = 21 dur (les deux as à 1)
    expect(handValue([c("A"), c("A", "hearts"), c("9"), c("K")])).toEqual({ total: 21, soft: false });
    // A + 6 = 17 souple
    expect(handValue([c("A"), c("6")])).toEqual({ total: 17, soft: true });
  });

  it("vaut 10 pour les figures", () => {
    expect(handValue([c("K"), c("Q")]).total).toBe(20);
    expect(handValue([c("J"), c("10")]).total).toBe(20);
  });

  it("dépassement : plus petit total possible", () => {
    expect(handValue([c("K"), c("Q"), c("5")]).total).toBe(25);
    expect(handValue([c("A"), c("K"), c("5")]).total).toBe(16); // as réduit à 1
  });
});

describe("isBlackjack / isBust / isSoft17", () => {
  it("détecte le blackjack (21 en deux cartes uniquement)", () => {
    expect(isBlackjack([c("A"), c("K")])).toBe(true);
    expect(isBlackjack([c("A"), c("K"), c("5")])).toBe(false);
    expect(isBlackjack([c("10"), c("A", "hearts")])).toBe(true);
    expect(isBlackjack([c("9"), c("A"), c("A", "hearts")])).toBe(false); // 21 en 3 cartes
  });

  it("détecte le dépassement", () => {
    expect(isBust([c("K"), c("Q"), c("5")])).toBe(true);
    expect(isBust([c("K"), c("Q")])).toBe(false);
    expect(isBust([c("A"), c("A", "hearts"), c("9"), c("K")])).toBe(false); // 21
  });

  it("détecte un 17 souple", () => {
    expect(isSoft17([c("A"), c("6")])).toBe(true);
    expect(isSoft17([c("A"), c("A", "hearts"), c("5")])).toBe(true);
    expect(isSoft17([c("10"), c("7")])).toBe(false);
    expect(isSoft17([c("A"), c("6"), c("K")])).toBe(false); // 17 dur
  });
});

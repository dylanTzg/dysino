import { describe, expect, it } from "vitest";
import { buildShoe, cardBaseValue, cardKey } from "../src/cards";

describe("buildShoe", () => {
  it("construit un sabot de 6 jeux (312 cartes)", () => {
    const shoe = buildShoe(6);
    expect(shoe).toHaveLength(312);
    expect(shoe.filter((card) => card.rank === "A")).toHaveLength(24);
    expect(shoe.filter((card) => card.suit === "hearts")).toHaveLength(78);
    expect(new Set(shoe.map(cardKey)).size).toBe(52);
  });

  it("construit un sabot d'un jeu (52 cartes)", () => {
    expect(buildShoe(1)).toHaveLength(52);
  });
});

describe("cardBaseValue", () => {
  it("as = 11, figures = 10, nombres = valeur faciale", () => {
    expect(cardBaseValue("A")).toBe(11);
    expect(cardBaseValue("J")).toBe(10);
    expect(cardBaseValue("Q")).toBe(10);
    expect(cardBaseValue("K")).toBe(10);
    expect(cardBaseValue("7")).toBe(7);
    expect(cardBaseValue("10")).toBe(10);
  });
});

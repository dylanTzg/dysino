import { describe, expect, it } from "vitest";
import { buildShoe, cardKey, shuffleInPlace } from "@blackjack/shared";
import { cryptoRng } from "../src/game/cryptoRng";

describe("cryptoRng", () => {
  it("fournit des valeurs dans [0, 1)", () => {
    for (let i = 0; i < 2000; i++) {
      const value = cryptoRng();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it("n'est pas constant (sanity check de distribution)", () => {
    const values = new Set(Array.from({ length: 200 }, () => cryptoRng()));
    expect(values.size).toBeGreaterThan(150);
  });
});

describe("mélange Fisher-Yates cryptographique", () => {
  it("produit une permutation complète du sabot de 6 jeux", () => {
    const shoe = buildShoe(6);
    const original = shoe.map(cardKey).sort();
    shuffleInPlace(shoe, cryptoRng);
    expect(shoe).toHaveLength(312);
    expect(shoe.map(cardKey).sort()).toEqual(original);
  });
});

import { describe, it, expect } from "vitest";
import {
  wheel,
  pocketColor,
  totalStake,
  rouletteProfit,
  multiplier,
  validWager,
  outsideBets,
} from "../src/roulette";

describe("Roulette européenne", () => {
  it("contient tous les numéros une seule fois et les bonnes couleurs", () => {
    expect([...wheel].sort((a, b) => a - b)).toEqual(Array.from({ length: 37 }, (_, i) => i));
    expect(wheel.filter((n) => pocketColor(n) === "red").sort((a, b) => a - b)).toEqual([
      1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
    ]);
    expect(pocketColor(0)).toBe("green");
  });
  it("ne paie que le plein zéro quand le zéro sort", () => {
    for (const id of Object.keys(outsideBets)) expect(multiplier(id, 0)).toBe(0);
    expect(rouletteProfit([{ spot: "0", amount: 10 }], 0)).toBe(350);
  });
  it("couvre les douzaines et colonnes aux limites", () => {
    expect(multiplier("d1", 12)).toBe(3);
    expect(multiplier("d2", 13)).toBe(3);
    expect(multiplier("d2", 24)).toBe(3);
    expect(multiplier("d3", 25)).toBe(3);
    expect(multiplier("c1", 34)).toBe(3);
    expect(multiplier("c2", 35)).toBe(3);
    expect(multiplier("c3", 36)).toBe(3);
    expect(multiplier("low", 18)).toBe(2);
    expect(multiplier("high", 19)).toBe(2);
  });
  it("calcule le résultat net de plusieurs mises simultanées", () => {
    const bets = [
      { spot: "red", amount: 10 },
      { spot: "d1", amount: 10 },
      { spot: "red", amount: 5 },
    ];
    expect(totalStake(bets)).toBe(25);
    expect(rouletteProfit(bets, 1)).toBe(35);
    expect(rouletteProfit(bets, 19)).toBe(5);
    expect(rouletteProfit(bets, 20)).toBe(-25);
  });
  it("vérifie chaque pari sur les 37 issues", () => {
    for (const spot of [...wheel.map(String), ...Object.keys(outsideBets)]) {
      expect(validWager({ spot, amount: 5 })).toBe(true);
      expect(wheel.reduce((sum, n) => sum + multiplier(spot, n), 0)).toBe(36);
    }
  });
  it("accepte un tapis au-delà de 10 000 jetons", () => {
    expect(validWager({ spot: "red", amount: 1 })).toBe(true);
    expect(validWager({ spot: "red", amount: 12_345 })).toBe(true);
  });
  it("rejette les cases inconnues et les jetons non autorisés", () => {
    for (const spot of ["37", "00", "-1", "1.5", "toString", "", null, 2])
      expect(validWager({ spot, amount: 10 })).toBe(false);
    for (const amount of [0, -5, 1.5, NaN, Infinity, "5", Number.MAX_SAFE_INTEGER + 1])
      expect(validWager({ spot: "red", amount })).toBe(false);
    expect(validWager(null)).toBe(false);
  });
});

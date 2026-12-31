import { describe, expect, it } from "vitest";
import {
  lounge,
  sofaPosition,
  sofaSeats,
  approach,
  rankOf,
  nearestStation,
  stations,
  walkable,
} from "../src/hall";

describe("Interactions dans le salon", () => {
  it.each(stations)("reste disponible sur plusieurs points voisins de $title", (s) => {
    for (const dx of [-0.5, 0, 0.5]) {
      const p = approach(s, dx, s.front + 0.25);
      expect(walkable(p.x, p.z)).toBe(true);
      expect(nearestStation(p)).toBe(s);
    }
  });

  it("garde les cinq sièges accessibles le long du mur", () => {
    for (const i of sofaSeats.keys()) {
      const seat = sofaPosition(i);
      expect(walkable(seat.x, seat.z)).toBe(false);
      const aisle = { x: lounge.x + 1.8, z: seat.z };
      expect(walkable(aisle.x, aisle.z)).toBe(true);
      expect(nearestStation(aisle)).toBe(lounge);
    }
  });

  it("laisse le passage libre devant les jeux et au centre", () => {
    for (let i = -16; i <= 16; i++) expect(walkable(i * 0.5, 4.5)).toBe(true);
    for (let i = -8; i <= 12; i++) expect(walkable(0, i * 0.5)).toBe(true);
  });

  it("choisit la table la plus proche dans la zone commune", () => {
    expect(nearestStation({ x: -0.03, z: 0 })?.id).toBe("blackjack");
    expect(nearestStation({ x: 0.03, z: 0 })?.id).toBe("roulette");
  });

  it("ne propose rien à l'entrée du salon", () => {
    expect(nearestStation({ x: 0, z: 5.5 })).toBeUndefined();
  });
});

it("calcule la réputation sur le total des jetons et espèces", () => {
  const rank = (chips: number, cash = 0) => rankOf({ chips, cash, refillAt: 0 });
  expect(rank(99)).toBe("Broke");
  expect(rank(100)).toBe("");
  expect(rank(99, 1)).toBe("");
  expect(rank(1000)).toBe("");
  expect(rank(2999)).toBe("");
  expect(rank(3000)).toBe("Fame");
  expect(rank(50, 2950)).toBe("Fame");
});

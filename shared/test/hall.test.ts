import { describe, expect, it } from "vitest";
import {
  hallBounds, hallSpawn,
  lounge,
  sofaPosition,
  sofaSeats,
  approach,
  rankOf,
  nearestStation,
  stations,
  tableStations,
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
    for (const z of [-7.5,-1,6.25]) {
      for(let x=-12;x<=12;x+=.25)expect(walkable(x,z)).toBe(true);
    }
    for(let z=-9;z<=hallBounds.entrance;z+=.25){
      for(const x of [-1,0,1])expect(walkable(x,z)).toBe(true);
    }
  });

  it("sépare les zones des jeux et garde le centre libre", () => {
    for(let x=-1.25;x<=1.25;x+=.25)expect(nearestStation({x,z:3})).toBeUndefined();
    for(const a of stations)for(const b of stations){
      if(a!==b)expect(Math.hypot(a.x-b.x,a.z-b.z)).toBeGreaterThan(a.front+b.front+2.2);
    }
    for(let seat=0;seat<21;seat++){
      const p=hallSpawn(seat);
      expect(walkable(p.x,p.z)).toBe(true);
      expect(nearestStation(p)).toBeUndefined();
    }
  });

  it("laisse une allée entre les tables standard et VIP", () => {
    for (const a of tableStations) {
      for (const b of tableStations) {
        if (a === b) continue;
        const distance = Math.hypot(a.x - b.x, a.z - b.z);
        expect(distance).toBeGreaterThan(a.front + b.front);
        expect(walkable((a.x + b.x) / 2, (a.z + b.z) / 2)).toBe(true);
      }
    }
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

import { describe, expect, it } from "vitest";
import type { Card, Rank, Suit } from "../src/cards";
import { DEFAULT_CONFIG, type GameConfig } from "../src/config";
import { BlackjackEngine, pairTier, type Rng } from "../src/engine";
import type { SideBetStakes } from "../src/types";

const c = (rank: Rank, suit: Suit = "spades"): Card => ({ rank, suit });

/** RNG déterministe (LCG) pour des tests reproductibles. */
function seededRng(seed: number): Rng {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const testConfig: GameConfig = { ...DEFAULT_CONFIG, reshuffleThreshold: 0 };

/** Empile le sabot pour que draw() (pop en fin de tableau) distribue
 *  les cartes dans l'ordre de distribution réel de la manche.
 *  Pour 1 joueur : [carte1 joueur, visible croupier, carte2 joueur, cachée croupier, ...] */
function stackedShoe(cardsInDealOrder: Card[]): Card[] {
  return [...cardsInDealOrder].reverse();
}

function makeEngine(dealOrder: Card[], chips = 1000): BlackjackEngine {
  return new BlackjackEngine(
    testConfig,
    [{ id: "p1", name: "p1", chips }],
    seededRng(42),
    { shoe: stackedShoe(dealOrder) },
  );
}

/** Joue une manche simple : le joueur reste, le croupier tire jusqu'à s'arrêter. */
function playOut(engine: BlackjackEngine): void {
  if (engine.phase === "playing") engine.stand("p1");
  while (engine.dealerStep() === "hit") {
    // le croupier tire
  }
}

const noSide = new Map<string, SideBetStakes>();

describe("pairTier", () => {
  it("détecte une paire simple (même rang, couleurs différentes)", () => {
    expect(pairTier(c("7", "spades"), c("7", "hearts"))).toBe("simple");
  });
  it("détecte une paire couleur (même rang, même couleur)", () => {
    expect(pairTier(c("7", "spades"), c("7", "clubs"))).toBe("couleur");
    expect(pairTier(c("7", "hearts"), c("7", "diamonds"))).toBe("couleur");
  });
  it("détecte une paire parfaite (même rang, même enseigne)", () => {
    expect(pairTier(c("7", "spades"), c("7", "spades"))).toBe("parfaite");
  });
  it("refuse des rangs différents", () => {
    expect(pairTier(c("7", "spades"), c("8", "spades"))).toBeNull();
  });
});

describe("Pari annexe « Paire »", () => {
  it("paie une paire simple 5:1", () => {
    // Joueur : 7♠ + 7♥ (paire simple, 14). Croupier : 10 + 8 = 18.
    const engine = makeEngine([c("7"), c("10", "hearts"), c("7", "hearts"), c("8", "clubs")]);
    engine.startRound(new Map([["p1", 100]]), new Map([["p1", { pair: 20, dealerBust: 0 }]]));
    expect(engine.players[0]!.chips).toBe(880); // 100 + 20 débités
    playOut(engine);

    const p = engine.players[0]!;
    expect(p.sideOutcomes.pair).toBe("simple");
    expect(p.sidePayout).toBe(100); // 20 × 5
    // Main perdue (14 < 18) : -100 ; pari annexe : +100 net.
    expect(p.chips).toBe(1000);
  });

  it("paie une paire couleur 10:1", () => {
    // Joueur : 7♠ + 7♣ (paire couleur). Croupier : 10 + 8 = 18.
    const engine = makeEngine([c("7"), c("10", "hearts"), c("7", "clubs"), c("8", "clubs")]);
    engine.startRound(new Map([["p1", 100]]), new Map([["p1", { pair: 10, dealerBust: 0 }]]));
    playOut(engine);

    const p = engine.players[0]!;
    expect(p.sideOutcomes.pair).toBe("couleur");
    expect(p.sidePayout).toBe(100); // 10 × 10
  });

  it("paie une paire parfaite 25:1", () => {
    // Joueur : 7♠ + 7♠ (paire parfaite). Croupier : 10 + 8 = 18.
    const engine = makeEngine([c("7"), c("10", "hearts"), c("7"), c("8", "clubs")]);
    engine.startRound(new Map([["p1", 100]]), new Map([["p1", { pair: 10, dealerBust: 0 }]]));
    playOut(engine);

    const p = engine.players[0]!;
    expect(p.sideOutcomes.pair).toBe("parfaite");
    expect(p.sidePayout).toBe(250); // 10 × 25
    // Main perdue (-100) ; pari gagné : mise de 10 rendue + 250 de profit.
    expect(p.chips).toBe(1000 - 100 + 250);
  });

  it("perd la mise annexe quand les rangs diffèrent", () => {
    // Joueur : 7♠ + 8♥. Croupier : 10 + 8 = 18.
    const engine = makeEngine([c("7"), c("10", "hearts"), c("8", "hearts"), c("8", "clubs")]);
    engine.startRound(new Map([["p1", 100]]), new Map([["p1", { pair: 20, dealerBust: 0 }]]));
    playOut(engine);

    const p = engine.players[0]!;
    expect(p.sideOutcomes.pair).toBe("lose");
    expect(p.sidePayout).toBe(-20);
  });

  it("juge la paire sur les deux premières cartes même si le joueur dépasse", () => {
    // Joueur : 10♠ + 10♥ (paire simple, 20) puis tire K → 30, bust.
    // Croupier : 9 + 7 = 16, tire 5 → 21.
    const engine = makeEngine([
      c("10"),
      c("9", "hearts"),
      c("10", "hearts"),
      c("7", "clubs"),
      c("K", "diamonds"),
      c("5", "diamonds"),
    ]);
    engine.startRound(new Map([["p1", 100]]), new Map([["p1", { pair: 10, dealerBust: 0 }]]));
    engine.hit("p1"); // bust
    playOut(engine);

    const p = engine.players[0]!;
    expect(p.result).toBe("bust");
    expect(p.sideOutcomes.pair).toBe("simple");
    expect(p.sidePayout).toBe(50); // 10 × 5
  });
});

describe("Pari annexe « Bust croupier »", () => {
  it("paie 2:1 quand le croupier dépasse 21", () => {
    // Joueur : 10 + 8 = 18. Croupier : 10 + 6 = 16, tire K → 26.
    const engine = makeEngine([
      c("10"),
      c("10", "hearts"),
      c("8", "clubs"),
      c("6", "diamonds"),
      c("K"),
    ]);
    engine.startRound(new Map([["p1", 100]]), new Map([["p1", { pair: 0, dealerBust: 50 }]]));
    playOut(engine);

    const p = engine.players[0]!;
    expect(p.sideOutcomes.dealerBust).toBe("win");
    expect(p.sidePayout).toBe(100); // 50 × 2
    expect(p.result).toBe("win"); // main gagnante aussi (croupier bust)
    expect(p.chips).toBe(1000 + 100 + 100); // main +100, pari +100
  });

  it("perd la mise annexe quand le croupier ne dépasse pas", () => {
    // Joueur : 10 + 8 = 18. Croupier : 10 + 7 = 17, reste.
    const engine = makeEngine([c("10"), c("10", "hearts"), c("8", "clubs"), c("7", "diamonds")]);
    engine.startRound(new Map([["p1", 100]]), new Map([["p1", { pair: 0, dealerBust: 50 }]]));
    playOut(engine);

    const p = engine.players[0]!;
    expect(p.sideOutcomes.dealerBust).toBe("lose");
    expect(p.sidePayout).toBe(-50);
  });
});

describe("Paris annexes - règles générales", () => {
  it("ignore les paris annexes d'un joueur hors manche", () => {
    const engine = makeEngine([c("10"), c("10", "hearts"), c("8", "clubs"), c("7", "diamonds")]);
    // Mise principale absente : le joueur est hors manche.
    engine.startRound(new Map(), new Map([["p1", { pair: 50, dealerBust: 50 }]]));

    const p = engine.players[0]!;
    expect(p.sittingOut).toBe(true);
    expect(p.sideBets).toEqual({ pair: 0, dealerBust: 0 });
    expect(p.chips).toBe(1000); // rien débité
  });

  it("plafonne les paris annexes au solde disponible", () => {
    const engine = makeEngine(
      [c("10"), c("10", "hearts"), c("8", "clubs"), c("7", "diamonds")],
      120,
    );
    // Mise 100 + annexes 50 + 50 = 200 > 120 : les annexes sont plafonnées.
    engine.startRound(new Map([["p1", 100]]), new Map([["p1", { pair: 50, dealerBust: 50 }]]));

    const p = engine.players[0]!;
    expect(p.chips).toBe(0); // 120 - 100 - 20 (paire plafonnée à 20, bust à 0)
    expect(p.sideBets.pair).toBe(20);
    expect(p.sideBets.dealerBust).toBe(0);
  });

  it("cumule les deux paris annexes sur la même manche", () => {
    // Joueur : 7♠ + 7♥ (paire simple). Croupier : 10 + 6 puis K → bust.
    const engine = makeEngine([
      c("7"),
      c("10", "hearts"),
      c("7", "hearts"),
      c("6", "diamonds"),
      c("K"),
    ]);
    engine.startRound(
      new Map([["p1", 100]]),
      new Map([["p1", { pair: 10, dealerBust: 20 }]]),
    );
    playOut(engine);

    const p = engine.players[0]!;
    expect(p.sideOutcomes).toEqual({ pair: "simple", dealerBust: "win" });
    expect(p.sidePayout).toBe(10 * 5 + 20 * 2); // 50 + 40 = 90
  });

  it("ne change rien sans paris annexes (rétrocompatibilité)", () => {
    const engine = makeEngine([c("10"), c("9", "hearts"), c("8"), c("9", "clubs")]);
    engine.startRound(new Map([["p1", 100]]), noSide);
    playOut(engine);

    const p = engine.players[0]!;
    expect(p.sidePayout).toBe(0);
    expect(p.sideOutcomes).toEqual({ pair: "", dealerBust: "" });
  });
});

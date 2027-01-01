import { describe, expect, it } from "vitest";
import type { Card, Rank, Suit } from "../src/cards";
import { DEFAULT_CONFIG, type GameConfig } from "../src/config";
import { BlackjackEngine, type Rng } from "../src/engine";

const c = (rank: Rank, suit: Suit = "spades"): Card => ({ rank, suit });

function seededRng(seed: number): Rng {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const testConfig: GameConfig = { ...DEFAULT_CONFIG, reshuffleThreshold: 0 };

/** draw() retire la dernière carte : on inverse l'ordre de distribution voulu. */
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

function finishRound(engine: BlackjackEngine): void {
  while (engine.phase === "playing") engine.stand("p1");
  while (engine.phase === "dealer") engine.dealerStep();
}

describe("BlackjackEngine - split", () => {
  it("limite les as séparés à une seule carte par main et paie 21 à égalité de mise",()=>{
    const engine=makeEngine([c("A"),c("10"),c("A"),c("7"),c("K"),c("3")]);
    engine.startRound(new Map([["p1",100]]));
    engine.split("p1");
    expect(engine.phase).toBe("dealer");
    expect(engine.players[0]!.hands!.every(h=>h.stood&&h.cards.length===2)).toBe(true);
    engine.dealerStep();
    expect(engine.players[0]!.hands!.map(h=>h.payout)).toEqual([100,-100]);
  });
  it("crée deux mains, débite la seconde mise et distribue une carte à chacune", () => {
    const engine = makeEngine([
      c("8"),
      c("10", "hearts"),
      c("8", "hearts"),
      c("7", "clubs"),
      c("3", "clubs"),
      c("2", "diamonds"),
    ]);
    engine.startRound(new Map([["p1", 100]]));
    engine.split("p1");

    const p = engine.players[0]!;
    expect(p.chips).toBe(800);
    expect(p.hands).toHaveLength(2);
    expect(p.activeHand).toBe(0);
    expect(engine.activePlayerId).toBe("p1");
    expect(p.hands![0]!.cards.map((card) => card.rank)).toEqual(["8", "3"]);
    expect(p.hands![1]!.cards.map((card) => card.rank)).toEqual(["8", "2"]);
    expect(p.hands!.map((hand) => hand.bet)).toEqual([100, 100]);
    expect(p.hands!.every((hand) => hand.fromSplit)).toBe(true);
  });

  it("refuse des rangs différents même si leur valeur vaut 10", () => {
    const engine = makeEngine([
      c("10"),
      c("9", "hearts"),
      c("K", "hearts"),
      c("7", "clubs"),
    ]);
    engine.startRound(new Map([["p1", 100]]));

    expect(() => engine.split("p1")).toThrow(/même rang/);
    expect(engine.players[0]!.hands).toBeUndefined();
    expect(engine.players[0]!.chips).toBe(900);
  });

  it("refuse un split sans solde suffisant", () => {
    const engine = makeEngine(
      [c("8"), c("9", "hearts"), c("8", "hearts"), c("7", "clubs")],
      150,
    );
    engine.startRound(new Map([["p1", 100]]));

    expect(() => engine.split("p1")).toThrow(/Solde insuffisant/);
    expect(engine.players[0]!.hands).toBeUndefined();
    expect(engine.players[0]!.chips).toBe(50);
  });

  it("interdit le re-split", () => {
    const engine = makeEngine([
      c("8"),
      c("9", "hearts"),
      c("8", "hearts"),
      c("7", "clubs"),
      c("8", "clubs"),
      c("2", "diamonds"),
    ]);
    engine.startRound(new Map([["p1", 100]]));
    engine.split("p1");

    expect(() => engine.split("p1")).toThrow(/seule séparation/);
    expect(engine.players[0]!.hands).toHaveLength(2);
    expect(engine.players[0]!.chips).toBe(800);
  });

  it("joue la première main puis la seconde et cible les actions sur la main active", () => {
    const engine = makeEngine([
      c("8"),
      c("10", "hearts"),
      c("8", "hearts"),
      c("7", "clubs"),
      c("3", "clubs"),
      c("2", "diamonds"),
      c("K", "diamonds"),
    ]);
    engine.startRound(new Map([["p1", 100]]));
    engine.split("p1");
    engine.stand("p1");

    const p = engine.players[0]!;
    expect(p.activeHand).toBe(1);
    expect(engine.activePlayerId).toBe("p1");
    expect(engine.phase).toBe("playing");
    expect(p.hands![0]!.stood).toBe(true);
    expect(p.hands![1]!.stood).toBe(false);

    engine.hit("p1");
    expect(p.hands![0]!.cards).toHaveLength(2);
    expect(p.hands![1]!.cards).toHaveLength(3);
    expect(p.activeHand).toBe(1);

    engine.stand("p1");
    expect(engine.phase).toBe("dealer");
  });

  it("autorise le double sur une main splittée et agrège les règlements", () => {
    const engine = makeEngine([
      c("5"),
      c("10", "hearts"),
      c("5", "hearts"),
      c("7", "clubs"),
      c("6", "clubs"),
      c("2", "diamonds"),
      c("10", "diamonds"),
    ]);
    engine.startRound(new Map([["p1", 100]]));
    engine.split("p1");
    engine.double("p1");

    const p = engine.players[0]!;
    expect(p.chips).toBe(700);
    expect(p.hands![0]!.bet).toBe(200);
    expect(p.hands![0]!.doubled).toBe(true);
    expect(p.hands![0]!.stood).toBe(true);
    expect(p.activeHand).toBe(1);

    finishRound(engine);
    expect(p.hands!.map((hand) => hand.result)).toEqual(["win", "lose"]);
    expect(p.hands!.map((hand) => hand.payout)).toEqual([200, -100]);
    expect(p.payout).toBe(100);
    expect(p.chips).toBe(1100);
  });

  it("paie un 21 après split comme une victoire simple, pas comme un blackjack", () => {
    const engine = makeEngine([
      c("K"),
      c("9", "hearts"),
      c("K", "hearts"),
      c("8", "clubs"),
      c("A", "diamonds"),
      c("9", "diamonds"),
    ]);
    engine.startRound(new Map([["p1", 100]]));
    engine.split("p1");

    const p = engine.players[0]!;
    expect(p.hands![0]!.stood).toBe(true);
    expect(p.activeHand).toBe(1);

    finishRound(engine);
    expect(p.hands!.map((hand) => hand.result)).toEqual(["win", "win"]);
    expect(p.hands!.map((hand) => hand.payout)).toEqual([100, 100]);
    expect(p.payout).toBe(200);
    expect(p.chips).toBe(1200);
  });

  it("ne compte le pari Paire qu'une fois sur les cartes initiales", () => {
    const engine = makeEngine([
      c("7"),
      c("10", "hearts"),
      c("7", "hearts"),
      c("8", "clubs"),
      c("2", "clubs"),
      c("3", "diamonds"),
    ]);
    engine.startRound(
      new Map([["p1", 100]]),
      new Map([["p1", { pair: 10, dealerBust: 0 }]]),
    );
    engine.split("p1");
    finishRound(engine);

    const p = engine.players[0]!;
    expect(p.sideOutcomes.pair).toBe("simple");
    expect(p.sidePayout).toBe(50);
    expect(p.payout).toBe(-200);
    expect(p.chips).toBe(850);
  });
});


describe("Fin de sabot pendant une manche", () => {
  it("termine le split avec la dernière carte puis un sabot neuf, sans double débit", () => {
    const engine = makeEngine([c("6"),c("10"),c("6"),c("7"),c("3")]);
    engine.startRound(new Map([["p1", 100]]));
    engine.split("p1");
    const player = engine.players[0]!;
    expect(player.hands![0]!.cards[1]).toEqual(c("3"));
    expect(player.hands![1]!.cards).toHaveLength(2);
    expect(player.chips).toBe(800);
    expect(engine.shoe).toHaveLength(testConfig.decks*52-1);
  });

  it("double et termine la manche quand le sabot est vide", () => {
    const engine = makeEngine([c("5"),c("10"),c("6"),c("7")]);
    engine.startRound(new Map([["p1", 100]]));
    engine.double("p1");
    const player = engine.players[0]!;
    expect(player.chips).toBe(800);
    expect(player.cards).toHaveLength(3);
    finishRound(engine);
    expect(player.chips).toBe(1000 + player.payout);
  });

  it("le croupier peut piocher après la dernière carte", () => {
    const engine = makeEngine([c("10"),c("8"),c("8"),c("7")]);
    engine.startRound(new Map([["p1", 100]]));
    finishRound(engine);
    expect(engine.phase).toBe("settlement");
    expect(engine.dealerCards.length).toBeGreaterThanOrEqual(3);
  });
});

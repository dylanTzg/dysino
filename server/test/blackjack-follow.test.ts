import { BlackjackRoom } from "../src/rooms/BlackjackRoom";
import { wallets } from "../src/game/wallet";
import { expect, it, vi } from "vitest";
import { BlackjackEngine, DEFAULT_CONFIG, type Rank } from "@blackjack/shared";

function deal(ranks: Rank[], own = 0) {
  const engine = new BlackjackEngine(
    { ...DEFAULT_CONFIG, reshuffleThreshold: 0 },
    ["amy", "bob", "lou"].map((id) => ({ id, name: id, chips: 100 })),
    () => 0.5,
    { shoe: ranks.map((rank) => ({ rank, suit: "clubs" as const })).reverse() },
  );
  engine.startRound(
    new Map([
      ["lou", 10],
      ["amy", own],
    ]),
    new Map(),
    new Map([
      ["amy", { target: "lou", amount: 5 }],
      ["bob", { target: "lou", amount: 30 }],
    ]),
  );
  return engine;
}

it.each([
  { cards: ["A", "9", "K", "8"], profit: [8, 45] },
  { cards: ["8", "10", "9", "7"], profit: [0, 0] },
  { cards: ["9", "A", "9", "K"], profit: [-5, -30] },
  { cards: ["9", "10", "10", "7"], profit: [5, 30] },
] as const)("règle deux suivis indépendamment sur $cards", ({ cards, profit }) => {
  const game = deal([...cards]);
  if (game.phase === "playing") game.stand("lou");
  while (game.phase === "dealer") game.dealerStep();
  expect(game.phase).toBe("settlement");
  for (const [i, net] of profit.entries()) {
    const p = game.players[i]!;
    expect(p.cards).toHaveLength(0);
    expect(p.follow?.payout).toBe(net);
    expect(p.chips).toBe(100 + net);
  }
});

it("suit uniquement M1 sans doubler les jetons des suiveurs", () => {
  const game = deal(["5", "10", "5", "7", "6", "2", "10", "9"]);
  expect(game.players.map((p) => p.chips)).toEqual([95, 70, 90]);
  expect(() => game.hit("amy")).toThrow();
  game.split("lou");
  game.double("lou");
  game.double("lou");
  while (game.phase === "dealer") game.dealerStep();
  expect(game.players[2]?.hands?.map((h) => h.payout)).toEqual([20, -20]);
  expect(game.players.map((p) => p.chips)).toEqual([105, 130, 100]);
});

it("réserve la mise suivie avant les décisions sur sa propre main", () => {
  const game = deal(["8", "7", "10", "8", "9", "7"], 50);
  expect(game.players[0]?.chips).toBe(45);
  expect(() => game.double("amy")).toThrow();
  expect(() => game.split("amy")).toThrow();
  game.stand("amy");
  game.stand("lou");
  while (game.phase === "dealer") game.dealerStep();
  expect(game.players[0]?.chips).toBe(45);
});
it("termine la main et paie le suivi une seule fois si la table se vide", () => {
  const game = deal(["9", "10", "10", "7"]);
  const room = Object.create(BlackjackRoom.prototype);
  const bob = { id: "bob", wallet: "test", chips: 70, connected: true };
  Object.assign(room, {
    engine: game,
    roundCount: 1,
    settledRound: 0,
    roster: new Map([["bob", bob]]),
    pendingDepartures: new Map(),
    bets: new Map(),
    sideBets: new Map(),
    syncState: () => {},
  });
  Object.defineProperty(room, "state", { value: { players: new Map() } });
  const release = vi.spyOn(wallets, "release").mockImplementation(() => {});
  const change = vi
    .spyOn(wallets, "settleAway")
    .mockImplementation((_key, delta) => ({ refillAt: 0, chips: 70 + delta }));
  try {
    room.onLeave({ sessionId: "bob" });
    expect(release).toHaveBeenCalledTimes(1);
    room.onDispose();
    expect(game.phase).toBe("settlement");
    expect(change).toHaveBeenCalledWith("test", 60, 30);
    expect(change).toHaveBeenCalledTimes(1);
    expect(release).toHaveBeenCalledTimes(1);
    expect(room.pendingDepartures.size).toBe(0);
  } finally {
    vi.restoreAllMocks();
  }
});

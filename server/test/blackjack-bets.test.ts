import { describe, expect, it } from "vitest";
import {
  DEFAULT_CONFIG,
  type BlackjackEngine,
  type GameConfig,
  type SideBetStakes,
} from "@blackjack/shared";
import { BlackjackRoom } from "../src/rooms/BlackjackRoom";

interface RoomHarness {
  config: GameConfig;
  state: { phase: string };
  roster: Map<
    string,
    {
      id: string;
      name: string;
      chips: number;
      connected: boolean;
      follow?: { target: string; amount: number };
    }
  >;
  bets: Map<string, number>;
  sideBets: Map<string, SideBetStakes>;
  engine: BlackjackEngine | null;
  roundCount: number;
  reopened: boolean;
  syncState: () => void;
  clearTimers: () => void;
  progress: () => void;
  startBettingPhase: () => void;
  handleBet: (client: { sessionId: string }, message: { amount?: number }) => void;
  handleFollow: (client: { sessionId: string }, message: { target: string; amount: number }) => void;
  handleSideBet: (client: { sessionId: string }, message: { kind: "pair"; amount: number }) => void;
  startRound: () => void;
}

function createRoom(chips = 600): RoomHarness {
  const room = Object.create(BlackjackRoom.prototype) as RoomHarness;
  room.config = DEFAULT_CONFIG;
  Object.defineProperty(room, "state", { value: { phase: "betting" }, writable: true });
  room.roster = new Map([["p1", { id: "p1", name: "Joueur", chips, connected: true }]]);
  room.bets = new Map();
  room.sideBets = new Map();
  room.engine = null;
  room.roundCount = 0;
  room.reopened = false;
  room.syncState = () => {};
  room.clearTimers = () => {};
  room.progress = () => {};
  room.startBettingPhase = () => {
    room.reopened = true;
  };
  return room;
}

describe("Limites de mise au blackjack", () => {
  it("annule les suivis au retrait et contrôle toutes les mises ensemble", () => {
    const room = createRoom(100);
    const alice = { sessionId: "p1" };
    const bob = { sessionId: "p2" };
    room.roster.set("p2", { id: "p2", name: "Bob", chips: 100, connected: true });
    const follow = (target: string, amount: number) => room.handleFollow(alice, { target, amount });
    room.handleBet(alice, { amount: 40 });
    follow("p1", 10);
    follow("absent", 10);
    const player = room.roster.get("p1")!;
    expect(player.follow).toBeUndefined();
    room.handleBet(bob, { amount: 5 });
    room.handleSideBet(alice, { kind: "pair", amount: 5 });
    for (const n of [4, 5.5, 56, NaN, Infinity]) follow("p2", n);
    expect(player.follow).toBeUndefined();
    follow("p2", 55);
    expect(player.follow?.amount).toBe(55);
    room.handleBet(alice, { amount: 41 });
    room.handleSideBet(alice, { kind: "pair", amount: 10 });
    expect(room.bets.get("p1")).toBe(40);
    expect(room.sideBets.get("p1")?.pair).toBe(5);
    room.handleBet(bob, { amount: 0 });
    expect(player.follow).toBeUndefined();
    room.handleBet(bob, { amount: 5 });
    follow("p2", 10);
    room.startRound();
    expect(room.engine?.players[0]?.follow?.amount).toBe(10);
    room.state.phase = "playing";
    follow("p2", 0);
    expect(player.follow?.amount).toBe(10);
  });

  it("réserve le suivi avant la mise du titulaire et le valide à la distribution", () => {
    const room = createRoom(100);
    room.roster.set("p2", { id: "p2", name: "Bob", chips: 100, connected: true });
    const alice = { sessionId: "p1" };
    room.handleFollow(alice, { target: "p2", amount: 35 });
    expect(room.roster.get("p1")?.follow?.amount).toBe(35);
    room.handleBet(alice, { amount: 70 });
    expect(room.bets.has("p1")).toBe(false);
    room.handleBet({ sessionId: "p2" }, { amount: 10 });
    room.startRound();
    expect(room.engine?.players[0]?.follow).toMatchObject({ target: "p2", amount: 35 });
    expect(room.engine?.players[0]?.cards).toHaveLength(0);
  });

  it("ne débite rien si la main suivie ne joue pas", () => {
    const room = createRoom(100);
    room.roster.set("p2", { id: "p2", name: "Bob", chips: 100, connected: true });
    room.roster.set("p3", { id: "p3", name: "Lou", chips: 100, connected: true });
    room.handleFollow({ sessionId: "p1" }, { target: "p2", amount: 35 });
    room.handleBet({ sessionId: "p3" }, { amount: 10 });
    room.startRound();
    expect(room.engine?.players[0]?.follow).toBeUndefined();
    expect(room.engine?.players[0]?.chips).toBe(100);
  });

  it("accepte 5 et les mises au-delà de 500 dans la limite du solde", () => {
    const room = createRoom();
    const client = { sessionId: "p1" };

    room.handleBet(client, { amount: 5 });
    expect(room.bets.get("p1")).toBe(5);

    room.handleBet(client, { amount: 4 });
    expect(room.bets.get("p1")).toBe(5);

    room.handleBet(client, { amount: 550 });
    expect(room.bets.get("p1")).toBe(550);

    room.handleBet(client, { amount: 601 });
    expect(room.bets.get("p1")).toBe(550);
  });

  it("conserve une mise de 550 au démarrage et écarte une mise de 4", () => {
    const accepted = createRoom();
    accepted.bets.set("p1", 550);
    accepted.startRound();

    expect(accepted.reopened).toBe(false);
    expect(accepted.roundCount).toBe(1);
    expect(accepted.engine?.players[0]?.bet).toBe(550);

    const rejected = createRoom();
    rejected.bets.set("p1", 4);
    rejected.startRound();

    expect(rejected.reopened).toBe(true);
    expect(rejected.engine).toBeNull();
  });
});

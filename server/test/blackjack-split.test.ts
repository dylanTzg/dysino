import { ArraySchema, MapSchema } from "@colyseus/schema";
import { describe, expect, it } from "vitest";
import {
  BlackjackEngine,
  DEFAULT_CONFIG,
  DEALER_REVEAL_MS,
  DEALER_BEAT_MS,
  type Card,
  type GameConfig,
  type PlayerAction,
  type Rank,
  type Suit,
} from "@blackjack/shared";
import { BlackjackRoom } from "../src/rooms/BlackjackRoom";
import {
  BlackjackState,
  CardState,
  PlayerState,
} from "../src/rooms/schema";

const c = (rank: Rank, suit: Suit = "spades"): Card => ({ rank, suit });
const testConfig: GameConfig = { ...DEFAULT_CONFIG, reshuffleThreshold: 0 };

interface RosterEntry {
  id: string;
  name: string;
  seat: number;
  wallet: string;
  refillAt: number;
  chips: number;
  connected: boolean;
  skin?: string;
  extra?: string;
}

interface RoomHarness {
  config: GameConfig;
  state: BlackjackState;
  roster: Map<string, RosterEntry>;
  engine: BlackjackEngine | null;
  roundCount: number;
  progress: () => void;
  handleAction: (
    client: { sessionId: string },
    message: { action?: PlayerAction },
  ) => void;
  syncState: () => void;
  standAllHands: (id: string) => void;
}

function makeEngine(dealOrder: Card[]): BlackjackEngine {
  const engine = new BlackjackEngine(
    testConfig,
    [{ id: "p1", name: "Joueur", chips: 1000 }],
    () => 0.5,
    { shoe: [...dealOrder].reverse() },
  );
  engine.startRound(new Map([["p1", 100]]));
  return engine;
}

function createRoom(engine: BlackjackEngine): RoomHarness {
  const room = Object.create(BlackjackRoom.prototype) as RoomHarness;
  room.config = testConfig;
  const state = new BlackjackState();
  state.dealerCards = new ArraySchema<CardState>();
  state.players = new MapSchema<PlayerState>();
  Object.defineProperty(room, "state", { value: state, writable: true });
  room.roster = new Map([["p1", {
    id: "p1",
    name: "Joueur",
    seat: 0,
    wallet: "wallet-test-split",
    refillAt: 0,
    chips: 1000,
    connected: true,
  }]]);
  room.engine = engine;
  room.roundCount = 1;
  room.progress = () => {};
  return room;
}

const pairFiveThenDoubles = (): BlackjackEngine => makeEngine([
  c("5"),
  c("10", "hearts"),
  c("5", "hearts"),
  c("7", "clubs"),
  c("6", "clubs"),
  c("2", "diamonds"),
  c("10", "diamonds"),
  c("9", "diamonds"),
]);

const pairEight = (): BlackjackEngine => makeEngine([
  c("8"),
  c("9", "hearts"),
  c("8", "hearts"),
  c("7", "clubs"),
  c("3", "clubs"),
  c("2", "diamonds"),
]);

describe("BlackjackRoom - split", () => {
  it("délègue le split et le double de la main active au moteur", () => {
    const engine = pairFiveThenDoubles();
    const room = createRoom(engine);
    const client = { sessionId: "p1" };

    room.handleAction(client, { action: "split" });
    expect(engine.players[0]!.hands).toHaveLength(2);
    expect(engine.players[0]!.chips).toBe(800);

    room.handleAction(client, { action: "double" });
    expect(engine.players[0]!.activeHand).toBe(1);
    expect(engine.players[0]!.cards).toHaveLength(3);

    // Les champs historiques décrivent la première main à trois cartes ;
    // le second double doit néanmoins être validé sur la main active.
    room.handleAction(client, { action: "double" });
    expect(engine.players[0]!.hands![1]!.bet).toBe(200);
    expect(engine.players[0]!.chips).toBe(600);
    expect(engine.phase).toBe("dealer");
  });

  it("synchronise une main de repli puis les deux mains et la main active", () => {
    const engine = pairEight();
    const room = createRoom(engine);
    const client = { sessionId: "p1" };

    room.syncState();
    let player = room.state.players.get("p1")!;
    expect(player.hands).toHaveLength(1);
    expect(player.hands[0]!.fromSplit).toBe(false);
    expect(player.activeHand).toBe(0);

    room.handleAction(client, { action: "split" });
    room.syncState();
    player = room.state.players.get("p1")!;
    expect(player.hands).toHaveLength(2);
    expect(player.hands[0]!.cards.map((card) => card.rank)).toEqual(["8", "3"]);
    expect(player.hands[1]!.cards.map((card) => card.rank)).toEqual(["8", "2"]);

    room.handleAction(client, { action: "stand" });
    room.syncState();
    expect(player.activeHand).toBe(1);
    expect(player.hands[0]!.stood).toBe(true);
    expect(player.hands[1]!.stood).toBe(false);
    expect(room.state.activePlayerId).toBe("p1");
  });

  it("sert toutes les mains d'un joueur absent", () => {
    const engine = pairEight();
    const room = createRoom(engine);
    room.handleAction({ sessionId: "p1" }, { action: "split" });

    room.standAllHands("p1");

    expect(engine.players[0]!.hands!.every((hand) => hand.stood)).toBe(true);
    expect(engine.activePlayerId).toBeNull();
    expect(engine.phase).toBe("dealer");
  });
});


describe("Départs avant le tour", () => {
  it("garde la carte masquée puis attend le second impact avant le tirage risqué", () => {
    const engine = makeEngine([c("10"), c("9"), c("8"), c("7"), c("9")]);
    engine.stand("p1");
    const room = createRoom(engine);
    const queue: { run: () => void; delay: number }[] = [];
    Object.assign(room, {
      clearTimers: () => {},
      persistChips: () => {},
      later: (run: () => void, delay: number) => queue.push({ run, delay }),
    });
    const tick = (delay: number) => {
      const job = queue.shift()!;
      expect(job.delay).toBe(delay);
      job.run();
    };
    (BlackjackRoom.prototype as unknown as RoomHarness).progress.call(room);
    expect(room.state.dealerBeat).toBe(2);
    expect(room.state.dealerHoleHidden).toBe(true);
    room.roster.set("new", { ...room.roster.get("p1")!, id: "new", seat: 1 });
    room.syncState();
    expect(room.state.dealerCards.length).toBe(1);
    tick(DEALER_REVEAL_MS);
    expect(room.state.dealerCards.length).toBe(2);
    expect(room.state.dealerHoleHidden).toBe(false);
    tick(DEALER_BEAT_MS);
    expect(room.state.dealerBeat).toBe(3);
    expect(engine.dealerCards.length).toBe(2);
    tick(DEALER_REVEAL_MS);
    expect(room.state.dealerCards.length).toBe(3);
    tick(DEALER_BEAT_MS - DEALER_REVEAL_MS);
    expect(room.state.phase).toBe("settlement");
    expect(engine.players[0]!.payout).toBe(100);
  });

  it("saute plusieurs absents puis laisse le joueur suivant décider", () => {
    const engine = new BlackjackEngine(testConfig,
      ["p1","p2","p3","p4"].map(id=>({id,name:id,chips:1000})), () => 0.5,
      {shoe:Array.from({length:10},()=>c("7"))});
    engine.startRound(new Map(engine.players.map(p=>[p.id,100])));
    const room=createRoom(engine);
    const first=room.roster.get("p1")!;
    // p2 a quitté et p3 a perdu sa connexion.
    room.roster.set("p3",{...first,id:"p3",connected:false});
    room.roster.set("p4",{...first,id:"p4"});
    const delays:number[]=[];
    Object.assign(room,{clearTimers:()=>{},persistChips:()=>{},later:(_:unknown,ms:number)=>delays.push(ms)});
    engine.stand("p1");
    const original = BlackjackRoom.prototype as unknown as RoomHarness;
    original.progress.call(room);
    expect(engine.activePlayerId).toBe("p4");
    expect(engine.players.map(p=>p.stood)).toEqual([true,true,true,false]);
    expect(delays).toEqual([testConfig.decisionDurationMs]);
  });
});

import {authorizeSeat,admit,forget,privateRoom} from "../access";
import {installEmotes} from "./emotes";
import { wallets } from "../game/wallet";
import { randomInt } from "node:crypto";
import { Room, type Client } from "colyseus";
import { ArraySchema, MapSchema, schema, t, type SchemaType } from "@colyseus/schema";
import {
  DEFAULT_CONFIG,
  VIP_ROULETTE_MIN,
  rouletteProfit,
  spinMs,
  totalStake,
  validWager,
  wheel,
} from "@blackjack/shared";

const Stake = schema({ spot: t.string(), amount: t.number() }, "RouletteStake");
const Player = schema(
  {
    name: t.string(),
    seat: t.number(),
    skin:t.string(),extra:t.string(),
    chips: t.number(),
    refillAt: t.number(),
    connected: t.boolean(),
    payout: t.number(),
    wagers: t.array(Stake),
  },
  "RoulettePlayer",
);
const Table = schema(
  {
    game: t.string(),
    minBet: t.number(),
    round: t.number(),
    phase: t.string(),
    phaseEndsAt: t.number(),
    result: t.number(),
    history: t.array("number"),
    players: t.map(Player),
  },
  "RouletteTable",
);

export class RouletteRoom extends Room<{ state: SchemaType<typeof Table> }> {
  static onAuth = authorizeSeat;
  maxMessagesPerSecond = 50;

  private keys = new Map<string, string>();
  onCreate(options:{internal?:string;number?:number}){
    privateRoom(options);
  installEmotes(this);
    const table = new Table();
    table.players = new MapSchema<SchemaType<typeof Player>>();
    table.history = new ArraySchema<number>();
    table.game = "roulette";
    table.minBet = options.number===2 ? VIP_ROULETTE_MIN : 1;
    table.round = 0;
    this.setState(table);
    this.onMessage("roulette", (client, data: unknown) => {
      const player = table.players.get(client.sessionId);
      if (!player?.connected || table.phase !== "betting" || Date.now() >= table.phaseEndsAt) return;
      if (data === "clear") player.wagers.clear();
      else if (data === "undo") {
        if (player.wagers.length) player.wagers.pop();
      } else if (validWager(data) && data.amount >= table.minBet) {
        const stake = totalStake([...player.wagers]) + data.amount;
        if (stake > player.chips) return;
        const entry = new Stake();
        entry.spot = data.spot;
        entry.amount = data.amount;
        player.wagers.push(entry);
      }
    });
    this.clock.setInterval(() => {
      const now = Date.now();
      table.players.forEach((p, id) => {
        const key=this.keys.get(id)!;
        if ((p.refillAt && p.refillAt <= now)||wallets.read(key,now).chips!==p.chips)
          Object.assign(p, wallets.change(key, 0, now));
      });
    }, 1000);
    this.openBets();
  }
  onJoin(client: Client, payload: {ticket?:string}) {
    const options=admit(this.roomId,client,payload);
    if(options.watch)return;
    const player = new Player();
    const occupied = new Set([...this.state.players.values()].map((p) => p.seat));
    let seat = 0;
    while (occupied.has(seat)) seat++;

    player.seat = seat;
    player.name =
      typeof options?.name === "string" && options.name.trim()
        ? options.name.trim().slice(0, 20)
        : "Joueur";
    Object.assign(player, wallets.enter(options.wallet));
    this.keys.set(client.sessionId, options.wallet);
    player.connected = true;
    player.payout = 0;
    player.wagers = new ArraySchema<SchemaType<typeof Stake>>();
    this.state.players.set(client.sessionId, player);
  }
  onDrop(client: Client) {
    const player = this.state.players.get(client.sessionId);
    if (!player) return;
    player.connected = false;
    this.allowReconnection(client, DEFAULT_CONFIG.reconnectDurationMs / 1000);
  }
  onReconnect(client: Client) {
    const player = this.state.players.get(client.sessionId);
    if (player) player.connected = true;
  }
  onLeave(client: Client) {
    forget(client);
    const id = client.sessionId;
    const key = this.keys.get(id);
    if (!key) return;
    const p = this.state.players.get(id);
    if (p && this.state.phase === "spinning")
      wallets.change(key, rouletteProfit([...p.wagers], this.state.result),Date.now(),p.wagers.length>0);
    wallets.release(key);
    this.keys.delete(id);
    this.state.players.delete(id);
  }
  onDispose() {
    for (const key of this.keys.values()) wallets.release(key);
  }

  private phase(phase: string, ms: number, next: () => void) {
    this.state.phase = phase;
    this.state.phaseEndsAt = Date.now() + ms;
    this.clock.setTimeout(next, ms);
  }
  private openBets() {
    this.state.round++;
    this.state.result = -1;
    this.state.players.forEach((p) => {
      p.wagers.clear();
      p.payout = 0;
    });
    this.phase("betting", DEFAULT_CONFIG.bettingDurationMs, () => {
      this.state.result = randomInt(wheel.length);
      this.phase("spinning", spinMs, () => this.settle());
    });
  }
  private settle() {
    const { result, players, history } = this.state;
    players.forEach((p, id) => {
      p.payout = rouletteProfit([...p.wagers], result);
      Object.assign(p, wallets.change(this.keys.get(id)!, p.payout,Date.now(),p.wagers.length>0));
    });
    history.push(result);
    if (history.length > 10) history.shift();
    this.phase("settlement", DEFAULT_CONFIG.resultsDurationMs, () => this.openBets());
  }
}

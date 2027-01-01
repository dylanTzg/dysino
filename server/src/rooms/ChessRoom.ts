import {authorizeSeat,admit,forget,privateRoom} from "../access";
import type { Hall } from "./Hall";
import { Room, matchMaker, type Client } from "colyseus";
import { MapSchema, schema, t, type SchemaType } from "@colyseus/schema";
import {
  initialState,
  makeMove,
  chessStakes,
  serializeBoard,
  type ChessState,
} from "@blackjack/shared";

import { wallets } from "../game/wallet";

const Player = schema(
  {
    offer: t.number(),
    name: t.string(),
    visitor: t.string(),
    color: t.string(), // "w" | "b" | ""
  },
  "ChessPlayer",
);
const Game = schema(
  {
    phase: t.string(),
    stake: t.number(),
    drawBy: t.string(),
    board: t.string(), // sérialisé 64 cases
    turn: t.string(),
    status: t.string(),
    winner: t.string(),
    lastFrom: t.number(),
    lastTo: t.number(),
    moveCount: t.number(),
    players: t.map(Player),
  },
  "ChessGame",
);

/**
 * Room d'échecs pour exactement 2 joueurs. Le premier arrivé joue les blancs.
 * Les coups sont validés par le moteur partagé (makeMove) : le serveur est
 * l'autorité, le client n'envoie que from/to.
 */
export class ChessRoom extends Room<{ state: SchemaType<typeof Game> }> {
  static onAuth = authorizeSeat;
  maxMessagesPerSecond = 30;
  maxClients = 2;
  private engine: ChessState = initialState();

  private keys = new Map<string,string>();

  private balance(client:Client){
    const key=this.keys.get(client.sessionId);
    if(key) client.send("balance",wallets.read(key).chips);
  }

  private finish(winner:string, status:string){
    const g=this.state;
    if(g.phase!=="active")return;
    const [a,b]=[...this.keys.keys()];
    if(!a || !b)throw Error("Deux joueurs requis");
    const first=g.players.get(a)!;
    wallets.settleChess(this.keys.get(a)!,this.keys.get(b)!,winner ? (first.color===winner?g.stake:-g.stake) : 0);
    g.phase="finished";
    g.status=status;
    g.winner=winner;
    g.drawBy="";
    const hall=matchMaker.getLocalRoomById(this.metadata.hall) as Hall | undefined;
    for(const player of g.players.values()) hall?.syncChess(player.visitor);
    for(const client of this.clients)this.balance(client);
  }

  private reset(swap:boolean){
    const g=this.state;
    this.engine=initialState();
    for(const player of g.players.values()){
      player.offer=0;
      if(swap)player.color=player.color==="w"?"b":"w";
    }
    g.board=serializeBoard(this.engine.board);
    g.turn="w";
    g.status="playing";
    g.winner=g.drawBy="";
    g.lastFrom=g.lastTo=-1;
    g.moveCount=g.stake=0;
    g.phase="waiting";
    this.showInHall();
  }

  private showInHall() {
    const { hall, station } = this.metadata;
    if (!hall || !station) return;
    const room = matchMaker.getLocalRoomById(hall) as Hall | undefined;
    const { board, lastFrom, lastTo, players } = this.state;
    for (const p of players.values()) {
      room?.updateChess?.(station, p.visitor, p.color==="w", board, lastFrom, lastTo);
    }
  }

  onCreate(options: { internal?:string; station?: string; hall?: string }) {
    privateRoom(options);
    // Métadonnées de matchmaking : le salon les utilise dans matchMaker.query
    // pour retrouver la room de la bonne station, dans le bon salon.
    this.metadata = { station: options?.station ?? "", hall: options?.hall ?? "" };
    const g = new Game();
    g.players = new MapSchema();
    this.setState(g);
    this.reset(false);
    this.setPatchRate(50);
    this.onMessage("balance",client=>this.balance(client));
    this.onMessage("decline",(client, amount:unknown)=>{
      if(g.phase==="active" || !g.players.has(client.sessionId))return;
      for(const [id,p] of g.players.entries()){
        if(id!==client.sessionId && p.offer===amount)p.offer=0;
      }
    });
    this.onMessage("stake",(client, amount:unknown)=>{
      const player=g.players.get(client.sessionId);
      if(!player || g.phase==="active" || g.players.size!==2)return;
      if(amount===0){ player.offer=0; return; }
      if(typeof amount!=="number" || !chessStakes.some(n=>n===amount))return;
      const other=[...g.players.values()].find(p=>p!==player)!;
      if(other.offer && other.offer!==amount)return;
      if(wallets.read(this.keys.get(client.sessionId)!).chips<amount){
        this.balance(client);
        return;
      }
      player.offer=amount;
      if(!other.offer)return;
      // Aucun débit concurrent possible depuis enter(). Les deux mises sont réservées.
      this.reset(g.phase==="finished");
      g.stake=amount;
      g.phase="active";
    });
    this.onMessage("draw",(client,action:unknown)=>{
      const player=g.players.get(client.sessionId);
      if(!player || g.phase!=="active")return;
      if(action==="accept" && g.drawBy && g.drawBy!==player.color)this.finish("","draw");
      if(action==="offer" && !g.drawBy)g.drawBy=player.color;
      if(action==="withdraw" && g.drawBy===player.color)g.drawBy="";
    });

    this.onMessage("move", (client, data: { from?: number; to?: number }) => {
      const player = g.players.get(client.sessionId);
      if (g.players.size !== 2 || !player || player.color !== g.turn) return;
      if (g.phase !== "active") return;
      const from = data?.from, to = data?.to;
      if (typeof from !== "number" || typeof to !== "number") return;
      const next = makeMove(this.engine, from, to);
      if (!next) return;
      if(next.status==="checkmate" || next.status==="stalemate")this.finish(next.winner??"",next.status);
      else {
        const material=next.board.filter(p=>p && p.type!=="k");
        if(!material.length || (material.length===1 && ["n","b"].includes(material[0]!.type)))this.finish("","draw");
      }
      if(g.drawBy!==player.color)g.drawBy="";
      this.engine = next;
      g.board = serializeBoard(next.board);
      g.turn = next.turn;
      if(g.phase==='active')g.status = next.status;
      g.winner = next.winner ?? "";
      g.lastFrom = next.lastMove?.[0] ?? -1;
      g.lastTo = next.lastMove?.[1] ?? -1;
      g.moveCount = next.moveCount;
      this.showInHall();
    });

  }

  onJoin(client: Client, payload: { ticket?:string }) {
    const options=admit(this.roomId,client,payload);
    const g = this.state;
    try { wallets.enter(options.wallet); }
    catch(error){ forget(client); throw error; }
    this.keys.set(client.sessionId,options.wallet);
    if(g.phase==="finished")this.reset(false);
    const name = (options?.name ?? "Joueur").trim().slice(0, 20) || "Joueur";
    // Premier joueur = blancs, deuxième = noirs.
    const hasW = [...g.players.values()].some((p) => p.color === "w");
    const hasB = [...g.players.values()].some((p) => p.color === "b");
    const color = !hasW ? "w" : !hasB ? "b" : "";
    const p = new Player();
    p.offer=0;
    p.name = name;
    p.visitor = typeof options.visitor === "string" ? options.visitor.slice(0,64) : "";
    p.color = color;
    g.players.set(client.sessionId, p);
    this.showInHall();
  }

  onLeave(client: Client) {
    forget(client);
    const id=client.sessionId;
    const key=this.keys.get(id);
    if(!key)return;
    const g=this.state;
    const other=[...g.players.entries()].find(([sid])=>sid!==id)?.[1];
    if(other){
      other.offer=0;
      if(g.phase==="active")this.finish(other.color,"forfeit");
    }
    g.players.delete(id);
    this.keys.delete(id);
    wallets.release(key);
  }
}

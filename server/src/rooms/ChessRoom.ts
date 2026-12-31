import type { Hall } from "./Hall";
import { Room, matchMaker, type Client } from "colyseus";
import { ArraySchema, MapSchema, schema, t, type SchemaType } from "@colyseus/schema";
import {
  initialState,
  makeMove,
  legalMoves,
  squareName,
  deserializeBoard,
  serializeBoard,
  type ChessState,
} from "@blackjack/shared";

const Player = schema(
  {
    name: t.string(),
    visitor: t.string(),
    color: t.string(), // "w" | "b" | ""
  },
  "ChessPlayer",
);
const Game = schema(
  {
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
  maxClients = 2;
  private engine: ChessState = initialState();

  private showInHall() {
    const { hall, station } = this.metadata;
    if (!hall || !station) return;
    const room = matchMaker.getLocalRoomById(hall) as Hall | undefined;
    const { board, lastFrom, lastTo, players } = this.state;
    for (const p of players.values()) {
      room?.updateChess?.(station, p.visitor, p.color==="w", board, lastFrom, lastTo);
    }
  }

  onCreate(options: { station?: string; hall?: string }) {
    // Métadonnées de matchmaking : le salon les utilise dans matchMaker.query
    // pour retrouver la room de la bonne station, dans le bon salon.
    this.metadata = { station: options?.station ?? "", hall: options?.hall ?? "" };
    const g = new Game();
    g.board = serializeBoard(this.engine.board);
    g.turn = this.engine.turn;
    g.status = this.engine.status;
    g.winner = "";
    g.lastFrom = -1;
    g.lastTo = -1;
    g.moveCount = 0;
    g.players = new MapSchema();
    this.setState(g);
    this.setPatchRate(50);

    this.onMessage("move", (client, data: { from?: number; to?: number }) => {
      const player = g.players.get(client.sessionId);
      if (g.players.size !== 2 || !player || player.color !== g.turn) return;
      if (g.status === "checkmate" || g.status === "stalemate") return;
      const from = data?.from, to = data?.to;
      if (typeof from !== "number" || typeof to !== "number") return;
      const next = makeMove(this.engine, from, to);
      if (!next) return;
      this.engine = next;
      g.board = serializeBoard(next.board);
      g.turn = next.turn;
      g.status = next.status;
      g.winner = next.winner ?? "";
      g.lastFrom = next.lastMove?.[0] ?? -1;
      g.lastTo = next.lastMove?.[1] ?? -1;
      g.moveCount = next.moveCount;
      this.showInHall();
    });

    this.onMessage("reset", (client) => {
      // N'importe quel joueur peut relancer une partie.
      if (!g.players.get(client.sessionId)) return;
      this.engine = initialState();
      // Alterne les couleurs à chaque reset.
      const players = [...g.players.entries()];
      if (players.length === 2) {
        const [first, second] = players;
        const tmp = first![1].color;
        first![1].color = second![1].color;
        second![1].color = tmp;
      }
      g.board = serializeBoard(this.engine.board);
      g.turn = "w";
      g.status = "playing";
      g.winner = "";
      g.lastFrom = -1;
      g.lastTo = -1;
      g.moveCount = 0;
      this.showInHall();
    });
  }

  onJoin(client: Client, options: { name?: string; visitor?: string }) {
    const g = this.state;
    const name = (options?.name ?? "Joueur").trim().slice(0, 20) || "Joueur";
    // Premier joueur = blancs, deuxième = noirs.
    const hasW = [...g.players.values()].some((p) => p.color === "w");
    const hasB = [...g.players.values()].some((p) => p.color === "b");
    const color = !hasW ? "w" : !hasB ? "b" : "";
    const p = new Player();
    p.name = name;
    p.visitor = typeof options.visitor === "string" ? options.visitor.slice(0,64) : "";
    p.color = color;
    g.players.set(client.sessionId, p);
    this.showInHall();
    // Si c'est le deuxième joueur, la partie démarre vraiment.
    if (g.players.size === 2 && g.status === "playing" && g.moveCount === 0) {
      this.engine = initialState();
      g.board = serializeBoard(this.engine.board);
      g.turn = "w";
    }
  }

  onLeave(client: Client) {
    const g = this.state;
    g.players.delete(client.sessionId);
    // Si un joueur part, l'autre reste mais la partie est terminée.
    if (g.moveCount > 0 && (g.status === "playing" || g.status === "check")) {
      g.status = "checkmate";
      g.winner = [...g.players.values()][0]?.color ?? "";
    }
  }
}

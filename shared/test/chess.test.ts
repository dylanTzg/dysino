import { describe, expect, it } from "vitest";
import {
  initialState,
  makeMove,
  serializeBoard,
  deserializeBoard,
  squareName,
  type ChessState,
} from "../src/chess";

// idx(file, rank) avec rank 0 = rangée 1 : e2 = 52, e4 = 36, etc.
const sq = (name: string) => {
  const files = "abcdefgh";
  const f = files.indexOf(name[0]!);
  const r = Number(name[1]) - 1;
  return (7 - r) * 8 + f;
};

function play(state: ChessState, moves: [string, string][]): ChessState {
  let s = state;
  for (const [from, to] of moves) {
    const next = makeMove(s, sq(from), sq(to));
    if (!next) throw new Error(`Coup illégal : ${from}${to}`);
    s = next;
  }
  return s;
}

describe("Sérialisation du plateau", () => {
  it("utilise 2 caractères par case, 128 au total", () => {
    const data = serializeBoard(initialState().board);
    expect(data.length).toBe(128);
    expect(data.slice(0, 2)).toBe("br"); // a8 : tour noire
    expect(data.slice(64, 66)).toBe(".."); // a4 : case vide
  });

  it("fait un round-trip fidèle sur la position initiale", () => {
    const state = initialState();
    expect(deserializeBoard(serializeBoard(state.board))).toEqual(state.board);
  });

  it("fait un round-trip fidèle après plusieurs coups", () => {
    const state = play(initialState(), [["e2", "e4"], ["e7", "e5"], ["g1", "f3"]]);
    expect(deserializeBoard(serializeBoard(state.board))).toEqual(state.board);
  });
});

describe("Moteur de jeu", () => {
  it("accepte un coup légal et passe la main", () => {
    const next = makeMove(initialState(), sq("e2"), sq("e4"));
    expect(next).not.toBeNull();
    expect(next!.turn).toBe("b");
    expect(next!.board[sq("e4")]).toEqual({ type: "p", color: "w" });
    expect(next!.board[sq("e2")]).toBeNull();
    expect(next!.lastMove).toEqual([sq("e2"), sq("e4")]);
  });

  it("refuse un coup illégal ou hors tour", () => {
    const state = initialState();
    expect(makeMove(state, sq("e2"), sq("e5"))).toBeNull(); // pion ne saute pas 3 cases
    expect(makeMove(state, sq("e7"), sq("e5"))).toBeNull(); // aux noirs de jouer après e4… ici c'est aux blancs
    const afterE4 = makeMove(state, sq("e2"), sq("e4"))!;
    expect(makeMove(afterE4, sq("e2"), sq("e3"))).toBeNull(); // plus le tour des blancs
  });

  it("détecte le mat du couloir (fool's mate)", () => {
    const state = play(initialState(), [
      ["f2", "f3"],
      ["e7", "e5"],
      ["g2", "g4"],
      ["d8", "h4"],
    ]);
    expect(state.status).toBe("checkmate");
    expect(state.winner).toBe("b");
  });

  it("nomme les cases en notation algébrique", () => {
    expect(squareName(sq("a8"))).toBe("a8");
    expect(squareName(sq("h1"))).toBe("h1");
    expect(squareName(sq("e4"))).toBe("e4");
  });
});

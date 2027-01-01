/**
 * Moteur d'échecs simplifié mais fonctionnel : coups légaux, échec, échec et mat,
 * pat (optionnel), promotion dame automatique. Pas de roque, pas de prise en
 * passant (v1) — suffisant pour une partie fun entre amis.
 *
 * Représentation : board[64], index 0 = a8 (coin supérieur gauche vu des blancs),
 * index 63 = h1. Les blancs jouent en premier (index croissant = vers le bas).
 */

export const chessStakes = [5, 25, 50, 100, 250] as const;
export type PieceType = "p" | "n" | "b" | "r" | "q" | "k";
export type PieceColor = "w" | "b";
export interface Piece {
  type: PieceType;
  color: PieceColor;
}
export type Square = Piece | null;
export type Board = Square[];

export interface ChessState {
  board: Board;
  turn: PieceColor;
  /** "playing" | "check" | "checkmate" | "stalemate" */
  status: "playing" | "check" | "checkmate" | "stalemate";
  /** Couleur gagnante si checkmate. */
  winner: PieceColor | null;
  /** Derniers coups joués (pour surlignage). */
  lastMove: [number, number] | null;
  /** Coups légaux mis en cache (liste de from). */
  moveCount: number;
}

const FILES = "abcdefgh";

export function initialBoard(): Board {
  const b: Board = new Array(64).fill(null);
  const back = ["r", "n", "b", "q", "k", "b", "n", "r"] as PieceType[];
  for (let f = 0; f < 8; f++) {
    b[f] = { type: back[f]!, color: "b" }; // rangée 8 (haut, noirs)
    b[8 + f] = { type: "p", color: "b" };
    b[48 + f] = { type: "p", color: "w" };
    b[56 + f] = { type: back[f]!, color: "w" }; // rangée 1 (bas, blancs)
  }
  return b;
}

export function initialState(): ChessState {
  return {
    board: initialBoard(),
    turn: "w",
    status: "playing",
    winner: null,
    lastMove: null,
    moveCount: 0,
  };
}

export function idx(file: number, rank: number): number {
  // file 0..7 (a..h), rank 0..7 (1..8) ; rank 0 = rangée du bas (blancs)
  return (7 - rank) * 8 + file;
}
export function fileOf(i: number): number {
  return i % 8;
}
export function chessRankOf(i: number): number {
  return 7 - Math.floor(i / 8);
}
export function squareName(i: number): string {
  return FILES[fileOf(i)] + (chessRankOf(i) + 1);
}
export function parseSquare(name: string): number | null {
  if (name.length !== 2) return null;
  const f = FILES.indexOf(name[0]!);
  const r = Number(name[1]) - 1;
  if (f < 0 || r < 0 || r > 7) return null;
  return idx(f, r);
}

function inBounds(f: number, r: number): boolean {
  return f >= 0 && f < 8 && r >= 0 && r < 8;
}

/** Génère tous les coups pseudo-légaux pour une couleur (ignore l'échec au roi). */
function pseudoMoves(state: ChessState, color: PieceColor): [number, number][] {
  const moves: [number, number][] = [];
  for (let i = 0; i < 64; i++) {
    const p = state.board[i];
    if (!p || p.color !== color) continue;
    const f = fileOf(i), r = chessRankOf(i);
    const dir = color === "w" ? 1 : -1;
    const add = (tf: number, tr: number) => {
      if (inBounds(tf, tr)) moves.push([i, idx(tf, tr)]);
    };
    switch (p.type) {
      case "p": {
        const one = r + dir;
        if (inBounds(f, one) && !state.board[idx(f, one)]) {
          add(f, one);
          const start = color === "w" ? 1 : 6;
          const two = r + 2 * dir;
          if (r === start && !state.board[idx(f, two)]) add(f, two);
        }
        for (const df of [-1, 1]) {
          const tf = f + df, tr = r + dir;
          if (inBounds(tf, tr)) {
            const target = state.board[idx(tf, tr)];
            if (target && target.color !== color) add(tf, tr);
          }
        }
        break;
      }
      case "n": {
        for (const [df, dr] of [[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]] as const) {
          const tf = f + df, tr = r + dr;
          if (inBounds(tf, tr)) {
            const target = state.board[idx(tf, tr)];
            if (!target || target.color !== color) add(tf, tr);
          }
        }
        break;
      }
      case "b": {
        for (const [df, dr] of [[1,1],[1,-1],[-1,1],[-1,-1]] as const) {
          let tf = f + df, tr = r + dr;
          while (inBounds(tf, tr)) {
            const target = state.board[idx(tf, tr)];
            if (!target) add(tf, tr);
            else { if (target.color !== color) add(tf, tr); break; }
            tf += df; tr += dr;
          }
        }
        break;
      }
      case "r": {
        for (const [df, dr] of [[1,0],[-1,0],[0,1],[0,-1]] as const) {
          let tf = f + df, tr = r + dr;
          while (inBounds(tf, tr)) {
            const target = state.board[idx(tf, tr)];
            if (!target) add(tf, tr);
            else { if (target.color !== color) add(tf, tr); break; }
            tf += df; tr += dr;
          }
        }
        break;
      }
      case "q": {
        for (const [df, dr] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]] as const) {
          let tf = f + df, tr = r + dr;
          while (inBounds(tf, tr)) {
            const target = state.board[idx(tf, tr)];
            if (!target) add(tf, tr);
            else { if (target.color !== color) add(tf, tr); break; }
            tf += df; tr += dr;
          }
        }
        break;
      }
      case "k": {
        for (let df = -1; df <= 1; df++) {
          for (let dr = -1; dr <= 1; dr++) {
            if (!df && !dr) continue;
            const tf = f + df, tr = r + dr;
            if (inBounds(tf, tr)) {
              const target = state.board[idx(tf, tr)];
              if (!target || target.color !== color) add(tf, tr);
            }
          }
        }
        break;
      }
    }
  }
  return moves;
}

function findKing(board: Board, color: PieceColor): number {
  for (let i = 0; i < 64; i++) {
    const p = board[i];
    if (p && p.type === "k" && p.color === color) return i;
  }
  return -1;
}

/** Vrai si le roi de `color` est en échec dans la position donnée. */
export function isInCheck(board: Board, color: PieceColor): boolean {
  const king = findKing(board, color);
  if (king < 0) return false;
  const kf = fileOf(king), kr = chessRankOf(king);
  const enemy = color === "w" ? "b" : "w";
  // Pièces ennemies qui attaquent la case du roi.
  for (let i = 0; i < 64; i++) {
    const p = board[i];
    if (!p || p.color !== enemy) continue;
    const f = fileOf(i), r = chessRankOf(i);
    const df = kf - f, dr = kr - r;
    switch (p.type) {
      case "p": {
        const dir = enemy === "w" ? 1 : -1;
        if (df === 1 || df === -1) {
          if (dr === dir) return true;
        }
        break;
      }
      case "n": {
        if ((Math.abs(df) === 1 && Math.abs(dr) === 2) || (Math.abs(df) === 2 && Math.abs(dr) === 1)) return true;
        break;
      }
      case "k": {
        if (Math.abs(df) <= 1 && Math.abs(dr) <= 1) return true;
        break;
      }
      case "b": {
        if (Math.abs(df) === Math.abs(dr) && df !== 0) {
          const sf = Math.sign(df), sr = Math.sign(dr);
          let tf = f + sf, tr = r + sr;
          while (tf !== kf && tr !== kr) {
            if (board[idx(tf, tr)]) break;
            tf += sf; tr += sr;
          }
          if (tf === kf && tr === kr) return true;
        }
        break;
      }
      case "r": {
        if ((df === 0 || dr === 0) && !(df === 0 && dr === 0)) {
          const sf = Math.sign(df), sr = Math.sign(dr);
          let tf = f + sf, tr = r + sr;
          while (tf !== kf || tr !== kr) {
            if (inBounds(tf, tr) && board[idx(tf, tr)]) break;
            tf += sf; tr += sr;
          }
          if (tf === kf && tr === kr) return true;
        }
        break;
      }
      case "q": {
        if (Math.abs(df) === Math.abs(dr) && df !== 0) {
          const sf = Math.sign(df), sr = Math.sign(dr);
          let tf = f + sf, tr = r + sr;
          while (tf !== kf && tr !== kr) {
            if (board[idx(tf, tr)]) break;
            tf += sf; tr += sr;
          }
          if (tf === kf && tr === kr) return true;
        } else if (df === 0 || dr === 0) {
          const sf = Math.sign(df), sr = Math.sign(dr);
          let tf = f + sf, tr = r + sr;
          while (tf !== kf || tr !== kr) {
            if (inBounds(tf, tr) && board[idx(tf, tr)]) break;
            tf += sf; tr += sr;
          }
          if (tf === kf && tr === kr) return true;
        }
        break;
      }
    }
  }
  return false;
}

/** Coups légaux pour la couleur dont c'est le tour (filtre ceux qui laissent le roi en échec). */
export function legalMoves(state: ChessState): [number, number][] {
  const pseudo = pseudoMoves(state, state.turn);
  const legal: [number, number][] = [];
  for (const [from, to] of pseudo) {
    const next = applyMoveRaw(state.board, from, to);
    if (!isInCheck(next, state.turn)) legal.push([from, to]);
  }
  return legal;
}

function applyMoveRaw(board: Board, from: number, to: number): Board {
  const next = [...board] as Board;
  const p = next[from];
  next[to] = p ?? null;
  next[from] = null;
  // Promotion automatique en dame.
  if (p && p.type === "p") {
    const r = chessRankOf(to);
    if (r === 7 || r === 0) next[to] = { type: "q", color: p.color };
  }
  return next;
}

/** Applique un coup si légal. Retourne le nouvel état ou null si illégal. */
export function makeMove(state: ChessState, from: number, to: number): ChessState | null {
  const legal = legalMoves(state);
  const found = legal.find(([f, t]) => f === from && t === to);
  if (!found) return null;
  const board = applyMoveRaw(state.board, from, to);
  const nextTurn: PieceColor = state.turn === "w" ? "b" : "w";
  const inCheck = isInCheck(board, nextTurn);
  const nextLegal = pseudoMoves({ ...state, board, turn: nextTurn }, nextTurn).filter(([f, t]) =>
    !isInCheck(applyMoveRaw(board, f, t), nextTurn),
  );
  let status: ChessState["status"] = "playing";
  let winner: PieceColor | null = null;
  if (nextLegal.length === 0) {
    if (inCheck) {
      status = "checkmate";
      winner = state.turn;
    } else {
      status = "stalemate";
    }
  } else if (inCheck) {
    status = "check";
  }
  return {
    board,
    turn: nextTurn,
    status,
    winner,
    lastMove: [from, to],
    moveCount: state.moveCount + 1,
  };
}

/** Serialize l'état pour le réseau : 2 caractères par case (".." si vide), 128 au total. */
export function serializeBoard(board: Board): string {
  return board.map((s) => (s ? s.color + s.type : "..")).join("");
}
export function deserializeBoard(data: string): Board {
  const b: Board = new Array(64).fill(null);
  for (let i = 0; i + 1 < data.length && i / 2 < 64; i += 2) {
    const c = data[i]!, t = data[i + 1]!;
    if (c === "." || !t) continue;
    b[i / 2] = { color: c as PieceColor, type: t as PieceType };
  }
  return b;
}

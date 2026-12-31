import { useEffect, useMemo, useState } from "react";
import { Room } from "@colyseus/sdk";
import { gameClient } from "../net/client";
import {
  deserializeBoard,
  legalMoves,
  squareName,
  type Board,
  type Visitor,
  type ChessState,
  initialState,
} from "@blackjack/shared";
import "./chess.css";

import { ChessBoard } from "../scene/ChessTable";
import { createPortal } from "react-dom";

const labels = {p:"Pion",r:"Tour",n:"Cavalier",b:"Fou",q:"Dame",k:"Roi"};

interface Props {
  roomId: string;
  selfName: string;
  visitor:string;
  people:Visitor[];
  onClose: () => void;
}

export default function ChessGame({ roomId, selfName, visitor, people, onClose }: Props) {
  const [room, setRoom] = useState<Room | null>(null);
  const [board, setBoard] = useState<Board>(() => initialState().board);
  const [turn, setTurn] = useState<"w" | "b">("w");
  const [status, setStatus] = useState("playing");
  const [winner, setWinner] = useState("");
  const [myColor, setMyColor] = useState("");
  const [players, setPlayers] = useState<{ id: string; visitor:string; name: string; color: string }[]>([]);
  const [focus,setFocus]=useState(false);
  const [lastMove, setLastMove] = useState<[number, number] | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [legal, setLegal] = useState<[number, number][]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    let r: Room | null = null;
    const join = window.setTimeout(async () => {
      try {
        r = await gameClient.joinById(roomId, { name: selfName, visitor });
        if (cancelled) { void r.leave(); return; }
        setRoom(r);
        r.onStateChange((s: any) => {
          const b = deserializeBoard(s.board);
          setBoard(b);
          setSelected(null);
          setTurn(s.turn);
          setStatus(s.status);
          setWinner(s.winner);
          setLastMove(s.lastFrom >= 0 ? [s.lastFrom, s.lastTo] : null);
          const ps = [...s.players.entries()].map(([id, p]: any) => ({ id, visitor:p.visitor, name: p.name, color: p.color }));
          setPlayers(ps);
          const me = s.players.get(r!.sessionId);
          if (me) setMyColor(me.color);
        });
      } catch (e) {
        setError(e instanceof Error ? e.message : "Connexion impossible");
      }
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(join);
      if (r) void r.leave();
      setRoom(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId]);

  // Coups légaux pour la pièce sélectionnée.
  useEffect(() => {
    if (selected === null) { setLegal([]); return; }
    const state: ChessState = { board, turn, status: status as any, winner: winner as any, lastMove, moveCount: 0 };
    const all = legalMoves(state).filter(([f]) => f === selected);
    setLegal(all);
  }, [selected, board, turn, status, winner, lastMove]);

  function onSquareClick(i: number) {
    if (!room || myColor !== turn || status === "checkmate" || status === "stalemate") return;
    const p = board[i];
    if (selected === null) {
      if (p && p.color === myColor) setSelected(i);
      return;
    }
    if (selected === i) { setSelected(null); return; }
    if (p && p.color === myColor) { setSelected(i); return; }
    if (players.length < 2 || !legal.some(([,to]) => to === i)) return;
    room.send("move", { from: selected, to: i });
    setSelected(null);
  }

  const statusText = useMemo(() => {
    if (status === "checkmate" && players.length < 2) return "Ton adversaire est parti.";
    if (status === "checkmate") return winner === myColor ? "Échec et mat — tu as gagné !" : "Échec et mat — perdu.";
    if (status === "stalemate") return "Pat — partie nulle.";
    if (status === "check") return turn === myColor ? "Échec ! À toi de défendre." : "Échec !";
    if (players.length < 2) return "En attente d'un adversaire…";
    return turn === myColor ? "À toi de jouer" : "Tour de l'adversaire";
  }, [status, winner, turn, myColor, players.length]);

  const seats = [myColor, myColor==="b"?"w":"b"].map((color,index)=>{
    const player=players.find(p=>p.color===color);
    if(!player)return undefined;
    const profile=people.find(p=>p.id===player.visitor);
    return {name:player.name,seat:profile?.seat??index,skin:profile?.skin,extra:profile?.extra,color};
  });
  return createPortal(
    <div className="chess-overlay" onClick={onClose}>
      <section className="chess-panel" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <button className="chess-close" onClick={onClose} aria-label="Fermer">×</button>
        <h2>♞ Échecs</h2>
        <div className="chess-status" data-status={status}>
          {statusText}
          {selected!==null && board[selected] ? <span className="chess-color">{labels[board[selected].type]} · {squareName(selected)}</span> : myColor && <span className="chess-color">Tu joues les {myColor === "w" ? "blancs" : "noirs"}</span>}
        </div>
        {error && <p className="chess-error">{error}</p>}
        <div className="chess-board">
          <ChessBoard seats={seats} focus={focus} board={board} flipped={myColor === "b"} selected={selected}
            legal={legal} lastMove={lastMove} play={onSquareClick}/>
          <div className="chess-keys">
            {board.map((_,j)=>{
              const i=myColor==="b"?63-j:j;
              return <button key={i} aria-label={board[i] ? labels[board[i].type]+" "+(board[i].color==="w"?"(blancs)":"(noirs)")+" "+squareName(i) : squareName(i)} aria-pressed={selected===i} onClick={()=>onSquareClick(i)}>{squareName(i)}</button>
            })}
          </div>
        </div>
        <div className="chess-players">
          {seats.map((p,i)=><span key={i} className="chess-player" data-active={!!p && p.color===turn && players.length===2}>
            {p ? (p.color==="w"?"♔ ":"♚ ")+p.name+(i?"":" (toi)") : "Place libre"}
          </span>)}
          <button className="chess-view" onClick={()=>setFocus(f=>!f)}>{focus?"Vue de table":"Vue rapprochée"}</button>
        </div>
        {players.length===2 && (status === "checkmate" || status === "stalemate") ? (
          <button className="chess-reset" onClick={() => room?.send("reset")}>Rejouer</button>
        ) : null}
      </section>
    </div>, document.body
  );
}

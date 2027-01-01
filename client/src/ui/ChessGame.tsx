import { tr, useLanguage } from "../i18n";
import { useEffect, useMemo, useState } from "react";
import { Room } from "@colyseus/sdk";
import { gameClient } from "../net/client";
import {
  chessStakes,
  deserializeBoard,
  legalMoves,
  squareName,
  type Board,
  type Visitor,
  initialState,
} from "@blackjack/shared";
import { icons } from "../scene/chessSymbols";
import "./chess.css";

import { ChessBoard } from "../scene/ChessTable";
import { createPortal } from "react-dom";

const labels = {p:"Pion",r:"Tour",n:"Cavalier",b:"Fou",q:"Dame",k:"Roi"};

interface Props {
  roomId: import("../net/client").Access;
  people:Visitor[];
  onClose: () => void;
}

export default function ChessGame({ roomId, people, onClose }: Props) {
  const [room, setRoom] = useState<Room | null>(null);
  const [board, setBoard] = useState<Board>(() => initialState().board);
  const [turn, setTurn] = useState<"w" | "b">("w");
  const [status, setStatus] = useState("playing");
  const [winner, setWinner] = useState("");
  const [myColor, setMyColor] = useState("");
  const [players, setPlayers] = useState<{ id: string; visitor:string; name: string; offer:number; color: string }[]>([]);
  const [table,setTable]=useState(false);
  const [phase,setPhase]=useState("waiting");
  const [stake,setStake]=useState(0);
  const [choice,setChoice]=useState<number>(25);
  const [balance,setBalance]=useState(0);
  const [drawBy,setDrawBy]=useState("");
  const [lastMove, setLastMove] = useState<[number, number] | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    let r: Room | null = null;
    const join = window.setTimeout(async () => {
      try {
        r = await gameClient.joinById(roomId.id, {ticket:roomId.ticket});
        if (cancelled) { void r.leave(); return; }
        setRoom(r);
        r.onMessage("balance",setBalance);
        r.send("balance");
        r.onLeave(()=>{if(!cancelled)setError(tr("Connexion interrompue"));});
        r.onStateChange((s: any) => {
          const b = deserializeBoard(s.board);
          setBoard(b);
          setPhase(s.phase);
          setDrawBy(s.drawBy);
          setStake(s.stake);
          setSelected(null);
          setTurn(s.turn);
          setStatus(s.status);
          setWinner(s.winner);
          setLastMove(s.lastFrom >= 0 ? [s.lastFrom, s.lastTo] : null);
          const ps = [...s.players.entries()].map(([id, p]: any) => ({ id, offer:p.offer, visitor:p.visitor, name: p.name, color: p.color }));
          setPlayers(ps);
          const me = s.players.get(r!.sessionId);
          if (me) setMyColor(me.color);
        });
      } catch (e) {
        setError(e instanceof Error ? e.message : tr("Connexion impossible"));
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

  useEffect(()=>{
    if(!room || error)return;
    const timer=window.setInterval(()=>room.send("balance"),15000);
    return ()=>window.clearInterval(timer);
  },[room,error]);
  const active=phase==="active" && !error;
  const finished=phase==="finished";
  const mine=active && turn===myColor;
  const me=players.find(p=>p.color===myColor);
  const opponent=players.find(p=>p.color!==myColor);
  const amount=me?.offer || opponent?.offer || choice;
  const flipped=myColor==="b";
  const legal=useMemo(()=>{
    if(!mine || selected===null)return [];
    return legalMoves({board,turn,status:status==="check"?"check":"playing",winner:null,lastMove,moveCount:0})
      .filter(([from])=>from===selected);
  },[selected,board,mine,turn,status,lastMove]);

  function onSquareClick(i: number) {
    if (!room || !mine) return;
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

  useLanguage();
  function leave(){
    if(!active || window.confirm(tr("Quitter la partie ? Tu perdras ta mise.") ))onClose();
  }
  useEffect(()=>{
    const escape=(event:KeyboardEvent)=>{
      if(event.key==="Escape" && !event.repeat)leave();
    };
    window.addEventListener("keydown",escape);
    return ()=>window.removeEventListener("keydown",escape);
  });
  const result=!winner ? tr("Partie nulle") : winner===myColor ? tr("Victoire") : tr("Défaite");
  const headline=error || (finished ? result : active ?
    (mine ? tr("À toi de jouer") : tr("Tour de l'adversaire")) :
    !opponent ? tr("En attente d'un adversaire…") : me?.offer ? tr("En attente de confirmation") :
    opponent.offer ? tr("Mise proposée") : tr("Choisis ta mise"));
  const reason=status==="forfeit"?tr("Abandon"):status==="checkmate"?tr("Échec et mat"):status==="stalemate"?tr("Pat"):tr("Partie nulle");
  const detail=error ? "" : finished ? (status==="draw"?"":reason+" · ")+(!winner ? tr("Mise rendue") : winner===myColor ? "+"+stake*2+" "+tr("jetons reçus") : "−"+stake+" "+tr("jetons")) :
    active ? (status==="check"?tr("Échec !")+" · ":"")+(selected!==null && board[selected] ?
      tr(labels[board[selected].type])+" · "+squareName(selected) : lastMove ? lastMove.map(squareName).join(" → ") : tr("Les blancs commencent")) :
    tr("Le gagnant remporte les deux mises.");
  const seats=[myColor,flipped?"w":"b"].map((color,index)=>{
    const player=players.find(p=>p.color===color);
    if(!player)return undefined;
    const profile=people.find(p=>p.id===player.visitor);
    return {name:player.name,seat:profile?.seat??index,skin:profile?.skin,extra:profile?.extra,color};
  });
  const position=(i:number)=>flipped?63-i:i;
  return createPortal(
    <div className="chess-overlay">
      <section className="chess-panel" role="dialog" aria-modal="true" aria-label={tr("Échecs")}>
        <header>
          <h2>{tr("♞ Échecs")}</h2>
          <button onClick={()=>setTable(!table)}>{table?tr("Échiquier"):tr("Table 3D")}</button>
          <button onClick={leave}>{active?tr("Abandonner"):tr("Quitter")}</button>
        </header>
        <div className="chess-stage">
          {table ? <ChessBoard seats={seats} board={board} flipped={flipped} selected={selected}
            legal={legal} lastMove={lastMove} play={onSquareClick}/> :
          <div className="chess-grid">
            {board.map((_,j)=>{
              const i=position(j), p=board[i], name=squareName(i);
              const target=legal.some(([,to])=>to===i);
              const from=lastMove?.[1]===i?position(lastMove[0]):j;
              const checked=p?.type==="k" && p.color===turn && (status==="check"||status==="checkmate");
              return <button key={i} data-dark={(j%8+Math.floor(j/8))%2===1} data-last={lastMove?.includes(i)}
                data-check={checked} data-play={mine && (target||p?.color===myColor)}
                aria-label={p ? tr(labels[p.type])+" "+(p.color==="w"?tr("(blancs)"):tr("(noirs)"))+" "+name : name}
                aria-pressed={selected===i} onClick={()=>onSquareClick(i)}>
                {j%8===0 && <small>{name[1]}</small>}{j>=56 && <small className="file">{name[0]}</small>}
                {p && <svg key={from} viewBox="0 0 64 64" className={p.color} aria-hidden="true"
                  style={{"--dx":(from%8-j%8)*100+"%","--dy":(Math.floor(from/8)-Math.floor(j/8))*100+"%"} as React.CSSProperties}>
                  <path d={icons[p.type]} fillRule="evenodd"/>
                  {p.type==="q" && [[12,21],[22,14],[42,14],[52,21]].map(([x,y])=><circle key={x} cx={x} cy={y} r={3.3}/>)}
                </svg>}
                {target && <i className={p?"capture":""}/>}
              </button>
            })}
          </div>}
        </div>
        <aside>
          <div className="chess-status" role="status" data-alert={status==="check"||!!error}>
            <strong>{headline}</strong><span>{detail}</span>
          </div>
          <div className="chess-players">
            {seats.map((p,i)=><span key={i} data-active={active && p?.color===turn}>
              <b className={p?.color}/>{p ? p.name+(i?"":tr(" (toi)")) : tr("Place libre")}
            </span>)}
          </div>
          <div className="chess-pot">
            <span>{active?tr("Pot"):tr("Pot prévu")} <strong>{2*(active?stake:amount)}</strong></span>
            <span>{tr("Solde")} <strong>{Math.max(0,balance-(active?stake:0))}</strong></span>
          </div>
          {!error && (active ?
            <button className="chess-action" onClick={()=>room?.send("draw",!drawBy?"offer":drawBy===myColor?"withdraw":"accept")}>
              {drawBy ? drawBy===myColor?tr("Retirer la proposition de nulle"):tr("Accepter la nulle"):tr("Proposer la nulle")}
            </button> :
            <>
              <div className="chess-stakes">
                {chessStakes.map(n=><button key={n} aria-pressed={amount===n}
                  disabled={!!me?.offer||!!opponent?.offer||balance<n} onClick={()=>setChoice(n)}>{n}</button>)}
              </div>
              <div className="chess-confirm">
              {!!opponent?.offer && <button onClick={()=>room?.send("decline",opponent.offer)}>{tr("Refuser la mise")}</button>}
              <button className="chess-action" disabled={!opponent||balance<amount}
                onClick={()=>room?.send("stake",me?.offer?0:amount)}>
                {me?.offer?tr("Annuler ma mise"):balance<amount?tr("Solde insuffisant"):
                  (finished?tr("Rejouer"):tr("Miser"))+" · "+amount+" "+tr("jetons")}
              </button>
              </div>
            </>)}
        </aside>
      </section>
    </div>, document.body
  );
}

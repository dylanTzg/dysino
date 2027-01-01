import { tr } from "../i18n";
import { formatChips } from "../formatChips";
import SlotLever from "./SlotLever";
import "./slots.css";
import { useEffect, useState, useRef } from "react";
import { slotStakes, symbols, triples, type Spin } from "@blackjack/shared";
import type { Room } from "@colyseus/sdk";
import { sfx } from "../net/sfx";

function Reel({ face, spinning, index }: { face: number; spinning: boolean; index: number }) {
  const [value, set] = useState(face);
  useEffect(() => {
    if (!spinning) return;
    set(face);
    const timer = setInterval(() => set((n) => (n + 1) % symbols.length), 68 + index * 10);
    return () => clearInterval(timer);
  }, [spinning, index]);
  return (
    <div className="reel" data-roll={spinning}>
      <span key={spinning ? value : "stop"}>{symbols[spinning ? value : face]}</span>
    </div>
  );
}
export function Slots({ room, chips, close }: { room: Room; chips: number; close: () => void }) {
  const [stake, bet] = useState<number>(5),
    [spin, result] = useState<Spin>(),
    [rolling, roll] = useState(0),
    [error, tell] = useState("");
  const locked = useRef(false);
  const disabled = !!rolling || chips < stake;
  function launch() {
    if (locked.current || disabled) return;
    locked.current = true;
    tell("");
    roll(3);
    sfx.thump();
    room.send("spin", stake);
  }
  useEffect(() => {
    const timers: number[] = [];
    const off = room.onMessage("spin", (data: Spin) => {
      timers.length = 0;
      result(data);
      [670, 1180, 1940].forEach((ms, i) =>
        timers.push(
          window.setTimeout(() => {
            roll(2 - i);
            sfx.chip();
            if (i === 2) {
              locked.current = false;
              if (data.paid > data.stake) sfx.win();
              else if (!data.paid) sfx.thump();
            }
          }, ms),
        ),
      );
    });
    const fail = room.onMessage("slotError", (text: string) => {
      locked.current = false;
      roll(0);
      tell(text);
    });
    return () => {
      off();
      fail();
      timers.forEach(clearTimeout);
    };
  }, [room]);
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (e.code === "Escape" && !rolling) close();
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [close, rolling]);
  const net = spin ? spin.paid - spin.stake : 0;
  const message = rolling
    ? tr("Le poulet retient son souffle…")
    : error ||
      (!spin
        ? tr("Tire la poignée rouge vers le bas ↓")
        : net > 0
          ? tr("Cocorico ! +") + formatChips(net) + tr(" jetons")
          : net === 0
            ? tr("Deux identiques · mise rendue")
            : tr("Plumé ! −") + spin.stake + tr(" jetons"));
  return (
    <div className="hall-scrim">
      <section className="slot-box" role="dialog" aria-label="Jackpot">
        {!rolling && net > 0 && (
          <div className="coin-rain" aria-hidden>
            {Array.from({ length: 28 }, (_, i) => (
              <i key={i} style={{ left: ((i * 37) % 100) + "%", animationDelay: (i % 9) * 0.1 + "s" }}>
                ◉
              </i>
            ))}
          </div>
        )}
        <button className="slot-close" disabled={!!rolling} onClick={close}> {tr("Fermer ×")} </button>
        <small>THE DYSINO · 777</small>
        <h2>{tr("Coq en cash")}</h2>
        <div className="slot-bird" data-win={!rolling && net > 0}>
          {rolling ? "🐣" : net > 0 ? "🏆🐔🏆" : net < 0 ? "🪶🐔" : "🐔"}
        </div>
        <div className="slot-drive">
          <div className="reels">
            {[0, 1, 2].map((i) => (
              <Reel
                key={i}
                index={i}
                face={spin?.reels[i] ?? [0, 2, 5][i]}
                spinning={rolling > 2 - i}
              />
            ))}
          </div>
          <SlotLever stake={stake} rolling={!!rolling} disabled={disabled} launch={launch} />
        </div>
        <p role="status">{message}</p>
        <div className="paytable">
          {symbols.map((a, i) => (
            <span key={a}>
              {a} ×{triples[i]}
            </span>
          ))}
        </div>
        <small> {tr("3 identiques · multiplicateur affiché, mise incluse")} <br />{tr("2 identiques · mise rendue · sinon perte de la mise")} </small>
        <div className="slot-stakes">
          {slotStakes.map((n) => (
            <button key={n} aria-pressed={stake === n} disabled={!!rolling} onClick={() => bet(n)}>
              ◉ {n}
            </button>
          ))}
        </div>
        <button className="arc-gold" disabled={disabled} onClick={launch}>
          {rolling
            ? tr("Ça tourne…")
            : chips < stake
              ? tr("Solde insuffisant")
              : tr("Lancer · ") + stake + tr(" jetons")}
        </button>
        <p>{!rolling && tr("Solde · ") + formatChips(chips) + tr(" jetons fictifs")}</p>
      </section>
    </div>
  );
}

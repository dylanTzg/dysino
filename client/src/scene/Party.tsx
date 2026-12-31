import { useEffect, useRef, useState, type PointerEvent } from "react";
import { modes, colors, fruits, series, type Mode, type PartyState } from "@blackjack/shared";
import type { Room } from "@colyseus/sdk";
import { Arena } from "./Arena";
import { sfx } from "../net/sfx";

function Pad({
  room,
  action,
  cool,
  grab,
  held,
}: {
  room: Room;
  action: string;
  cool: number;
  grab: string;
  held: boolean;
}) {
  const keys = useRef(new Set<string>()),
    stick = useRef({ x: 0, z: 0 }),
    knob = useRef<HTMLSpanElement>(null);
  function send(button?: string) {
    const key = (...codes: string[]) => Number(codes.some((c) => keys.current.has(c)));
    room.send("party", {
      type: "input",
      x: stick.current.x || key("ArrowRight", "KeyD") - key("ArrowLeft", "KeyA", "KeyQ"),
      z: stick.current.z || key("ArrowDown", "KeyS") - key("ArrowUp", "KeyW", "KeyZ"),
      grab: button === "KeyF",
      jump: button === "Space",
      action: button === "KeyE",
    });
  }
  function clear() {
    keys.current.clear();
    stick.current = { x: 0, z: 0 };
    if (knob.current) knob.current.style.transform = "";
    send();
  }
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === "Space") e.preventDefault();
      keys.current.add(e.code);
      send(e.code);
    };
    const up = (e: KeyboardEvent) => {
      keys.current.delete(e.code);
      send();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", clear);
    const repeat = setInterval(() => send(), 170);
    return () => {
      clearInterval(repeat);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
    };
  }, [room]);
  function drag(e: PointerEvent<HTMLDivElement>) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const r = e.currentTarget.getBoundingClientRect(),
      x = e.clientX - r.left - r.width / 2,
      z = e.clientY - r.top - r.height / 2;
    const len = Math.max(26, Math.hypot(x, z));
    stick.current = { x: x / len, z: z / len };
    knob.current!.style.transform = "translate(" + (25 * x) / len + "px," + (25 * z) / len + "px)";
    send();
  }
  return (
    <div className="arc-pad">
      <div
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag(e);
        }}
        onPointerMove={drag}
        onLostPointerCapture={clear}
      >
        <span ref={knob} />
      </div>
      <small>ZQSD / WASD / flèches</small>
      {grab && !held && (
        <button
          className={grab === "Lancer" ? "arc-gold" : ""}
          disabled={cool > 0}
          onPointerDown={() => send("KeyF")}
        >
          {grab} <kbd>F</kbd>
        </button>
      )}
      <button className={held ? "arc-gold" : ""} onPointerDown={() => send("Space")}>
        {held ? "Se dégager" : "Saut"} <kbd>Espace</kbd>
      </button>
      {!held && grab !== "Lancer" && (
        <button className="arc-gold" disabled={cool > 0} onPointerDown={() => send("KeyE")}>
          {cool > 0 ? (Math.ceil(10 * cool) / 10).toFixed(1) + " s" : action} <kbd>E</kbd>
        </button>
      )}
    </div>
  );
}
export default function Party({ s, room, notice }: { s: PartyState; room: Room; notice: string }) {
  const id = room.sessionId,
    me = s.players.find((p) => p.id === id)!,
    host = s.players[0] === me;
  const send = (type: string, data = {}) => room.send("party", { type, ...data });
  const [line, edit] = useState("");
  const social = s.game === "spy" || s.game === "court",
    menu = s.phase === "lobby",
    end = s.phase === "done" || s.phase === "break";
  const g = s.game,
    round = s.mode === "party" ? " · " + (s.round + 1) + "/5" : "";
  const ranks = [...s.players].sort((a, b) => b.points - a.points);
  const podium = g !== "court" && g !== "bar" && !s.label.startsWith("Partie interrompue");
  const min = ["spy", "court"].includes(s.mode) ? 3 : 1;
  const order = s.game === "bar" ? fruits[s.order] + " → 🍹 · " + s.served + "/" + s.goal : "";
  const count = Math.ceil(s.remaining);
  const status =
    s.signal ||
    order ||
    (g === "bird"
      ? "🐔 " + Math.floor(me.score) + " / 30 s"
      : g === "race"
        ? "🏁 " + me.score + "/8"
        : g === "fight"
          ? "⌀ " + (s.radius * 2).toFixed(1) + " m"
          : "");
  const action = g === "race" ? "Turbo" : g === "bar" ? "Servir" : g === "sun" ? "Sprint" : "Pousser";
  useEffect(() => {
    if (s.phase === "ready") edit("");
    if (s.phase === "done" && !s.label.startsWith("Partie interrompue")) sfx.win();
    if (s.phase === "play") sfx.flip();
  }, [s.phase]);
  useEffect(() => {
    if (s.phase === "ready" || (s.phase === "play" && count <= 5)) sfx.tick();
  }, [s.phase, count]);
  useEffect(() => {
    if (
      s.signal === "BOUM !" ||
      s.signal === "STOP" ||
      s.signal === "Rouge" ||
      s.signal === "Ça brûle !"
    )
      sfx.thump();
  }, [s.signal]);
  useEffect(() => {
    if (s.game !== "chairs" || s.signal !== "Danse" || s.phase !== "play") return;
    const beat = setInterval(() => {
      sfx.thump();
      sfx.tick();
    }, 470);
    return () => clearInterval(beat);
  }, [s.game, s.signal, s.phase]);
  return (
    <div className="arcade">
      <header>
        <b>{menu ? "✦ Dysino Party" : modes[g][0] + " " + modes[g][1] + round}</b>
        {!menu && s.phase !== "done" && <strong>{count} s</strong>}
        <button onClick={() => send("leave")}>Quitter ×</button>
      </header>
      {notice && <div className="arc-notice">{notice}</div>}
      {menu ? (
        <section className="arc-menu">
          <div className="arc-roster">
            {s.players.map((p, i) => (
              <span key={p.id} style={{ color: colors[p.seat] }}>
                {!i && "♛ "}
                {p.name}
              </span>
            ))}{" "}
            · {s.players.length}/5
          </div>
          <p>
            {host
              ? "Tes amis te rejoignent via Party dans le salon."
              : "C’est " + s.players[0].name + " qui lance la partie."}
          </p>
          <div className="mode-grid">
            {(Object.keys(modes) as Mode[]).map((k) => (
              <button
                key={k}
                aria-pressed={s.mode === k}
                disabled={!host}
                onClick={() => send("mode", { mode: k })}
              >
                <span>{modes[k][0]}</span>
                {modes[k][1]}
              </button>
            ))}
          </div>
          <div className="arc-launch">
            <b>{modes[s.mode][1]}</b>
            <p>{modes[s.mode][2]}</p>
            {s.mode === "party" && (
              <p>
                {series.map((k) => modes[k][0]).join(" → ")}
                <br />
                Podium à plusieurs · 200 / 100 / 50 jetons si tout le monde termine.
              </p>
            )}
            {host ? (
              <button
                className="arc-gold"
                disabled={s.players.length < min}
                onClick={() => send("start")}
              >
                {s.players.length < min
                  ? "3 joueurs minimum"
                  : s.players.length === 1 && s.mode !== "bar"
                    ? "S’entraîner contre 2 robots"
                    : "Lancer la partie"}
              </button>
            ) : (
              <p>En attente du départ…</p>
            )}
          </div>
        </section>
      ) : end ? (
        <section className="arc-menu podium">
          <small>
            {s.phase === "break" ? "PROCHAINE MANCHE · " + modes[series[s.round + 1]][1] : "RÉSULTAT"}
          </small>
          <h2>{s.label}</h2>
          {ranks.map((p) => {
            const rank = ranks.findIndex((q) => q.points === p.points);
            return (
              <div key={p.id}>
                <span>
                  {podium && (["🥇", "🥈", "🥉"][rank] ?? rank + 1)} {p.name}
                </span>
                <b>
                  {g === "bar"
                    ? p.score + " livrés"
                    : podium
                      ? p.points + (p.points === 1 ? " pt" : " pts")
                      : ""}{" "}
                  {p.award > 0 && " · +" + p.award + " ◉"}
                </b>
              </div>
            );
          })}
          {s.phase === "done" && host && (
            <button className="arc-gold" onClick={() => send("reset")}>
              Rejouer
            </button>
          )}
        </section>
      ) : social ? (
        <section className="arc-menu debate">
          <small>TON RÔLE SECRET</small>
          <h2>{s.role}</h2>
          <p>{s.label}</p>
          {s.players.map((p) => (
            <div key={p.id}>
              <b style={{ color: colors[p.seat] }}>{p.name}</b> {p.line || "…"}
              {s.phase === "vote" && g === "spy" && p !== me && !s.voted && (
                <button onClick={() => send("vote", { value: p.id })}>Accuser</button>
              )}
            </div>
          ))}
          {s.phase === "play" && !me.line && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                send("line", { text: line });
              }}
            >
              <input
                maxLength={150}
                value={line}
                onChange={(e) => edit(e.target.value)}
                placeholder={g === "spy" ? "Ton indice…" : "Ta plaidoirie…"}
              />
              <button className="arc-gold" disabled={!line.trim()}>
                Envoyer
              </button>
            </form>
          )}
          {s.phase === "vote" &&
            (s.voted
              ? "Vote enregistré"
              : g === "court"
                ? ["Coupable", "Innocent"].map((value) => (
                    <button key={value} onClick={() => send("vote", { value })}>
                      {value}
                    </button>
                  ))
                : "Qui est l’imposteur ?")}
        </section>
      ) : (
        <>
          <div className="arc-info">
            <strong data-signal={s.signal}>
              {me.heldBy
                ? "Saute pour te libérer !"
                : me.carry >= 0 && g === "fight"
                  ? "Vise et lance avec F !"
                  : status}
            </strong>
            <p>{modes[g][2]}</p>
          </div>
          <div className="arena-view">
            <Arena s={s} id={id} />
          </div>
          {s.phase === "finish" ? (
            <div className="arc-count">✦</div>
          ) : s.phase === "ready" ? (
            <div className="arc-count" key={count}>
              {count}
            </div>
          ) : me.out ? (
            <p className="watch">Éliminé · Regarde la suite !</p>
          ) : (
            <Pad
              room={room}
              action={action}
              cool={me.cool}
              held={!!me.heldBy}
              grab={g === "fight" ? (me.carry >= 0 ? "Lancer" : "Saisir") : ""}
            />
          )}
        </>
      )}
    </div>
  );
}

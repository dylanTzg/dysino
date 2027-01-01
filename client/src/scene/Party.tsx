import { tr } from "../i18n";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { modes, colors, partyCapacity, stationsBar, fruits, series, type Mode, type PartyState } from "@blackjack/shared";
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
  const pointer=useRef<number|null>(null);
  function send(button?: string) {
    const key = (...codes: string[]) => Number(codes.some((c) => keys.current.has(c)));
    room.send("party", {
      type: "input",
      x: pointer.current!==null ? stick.current.x : key("ArrowRight", "KeyD") - key("ArrowLeft", "KeyA", "KeyQ"),
      z: pointer.current!==null ? stick.current.z : key("ArrowDown", "KeyS") - key("ArrowUp", "KeyW", "KeyZ"),
      grab: button === "KeyF",
      jump: button === "Space",
      action: button === "KeyE",
    });
  }
  function clear() {
    pointer.current=null;
    keys.current.clear();
    stick.current = { x: 0, z: 0 };
    if (knob.current) knob.current.style.transform = "";
    send();
  }
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if(e.ctrlKey||e.altKey||e.metaKey||!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","KeyD","KeyA","KeyQ","KeyW","KeyS","KeyZ","Space","KeyE","KeyF"].includes(e.code))return;
      e.preventDefault();
      if(keys.current.has(e.code))return;
      keys.current.add(e.code);
      send(e.code);
    };
    const up = (e: KeyboardEvent) => {
      if(!keys.current.delete(e.code))return;
      send();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", clear);
    const repeat = setInterval(() => {if(keys.current.size||pointer.current!==null)send()}, 100);
    return () => {
      clearInterval(repeat);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
    };
  }, [room]);
  function release(e: PointerEvent<HTMLDivElement>){
    if(pointer.current!==e.pointerId)return;
    pointer.current=null;stick.current={x:0,z:0};
    if(knob.current)knob.current.style.transform="";
    send();
  }
  function drag(e: PointerEvent<HTMLDivElement>) {
    if (pointer.current!==e.pointerId) return;
    const r = e.currentTarget.getBoundingClientRect(),
      x = e.clientX - r.left - r.width / 2,
      z = e.clientY - r.top - r.height / 2;
    const len = Math.max(26, Math.hypot(x, z));
    stick.current = Math.hypot(x,z)<5?{x:0,z:0}:{ x: x / len, z: z / len };
    knob.current!.style.transform = "translate(" + (25 * x) / len + "px," + (25 * z) / len + "px)";
    send();
  }
  return (
    <div className="arc-pad">
      <div
        onPointerDown={(e) => {
          if(pointer.current!==null)return;
          pointer.current=e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag(e);
        }}
        onPointerMove={drag}
        onPointerUp={release} onPointerCancel={release}
        onLostPointerCapture={release}
      >
        <span ref={knob} />
      </div>
      <small>{tr("ZQSD / WASD / flèches")}</small>
      {grab && !held && (
        <button
          className={grab === tr("Lancer un objet") ? "arc-gold" : ""}
          disabled={cool > 0}
          onPointerDown={() => send("KeyF")}
        >
          {grab} <kbd>F</kbd>
        </button>
      )}
      <button className={held ? "arc-gold" : ""} onPointerDown={() => send("Space")}>
        {held ? tr("Se dégager") : tr("Saut")} <kbd>{tr("Espace")}</kbd>
      </button>
      {!held && grab !== tr("Lancer un objet") && (
        <button className="arc-gold" disabled={cool > 0} onPointerDown={() => send("KeyE")}>
          {cool > 0 ? (Math.ceil(10 * cool) / 10).toFixed(1) + " s" : action} <kbd>E</kbd>
        </button>
      )}
    </div>
  );
}
// Les annonces du serveur contiennent parfois un pseudo. Seul le texte du jeu change.
function partyMessage(label: string) {
  if (document.documentElement.lang !== "en") return label;
  const charge = label.match(/^(.+) (a (?:vendu|mis|remplacé|parié) .+)$/);
  if (charge) return charge[1] + " " + tr(charge[2]!);
  const result = label.match(/^(Démasqué !|Bien bluffé !) (.+) était l’imposteur · (.+)$/);
  if (result) return (result[1] === "Démasqué !" ? "Caught! " : "Nice bluff! ") +
    result[2] + " was the impostor · " + tr(result[3]!);
  const verdict = label.match(/^(.+) (condamné à nettoyer les WC !|acquitté !) \((\d+) contre (\d+)\)$/);
  if (verdict) return verdict[1] + (verdict[2] === "acquitté !" ? " acquitted!" : " sentenced to clean the toilets!") +
    " (" + verdict[3] + " to " + verdict[4] + ")";
  const score = label.match(/^(.+?) · (.+) en tête$/);
  if (score) return tr(score[1]!) + " · Leading: " + score[2];
  if (label.endsWith(" · Égalité")) return tr(label.slice(0, -10)) + " · Tie";
  return tr(label);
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
  const count = Math.max(0,Math.ceil(s.remaining));
  const status =
    tr(s.signal) ||
    order ||
    (g === "bird"
      ? "🐔 " + Math.floor(me.score) + " / 30 s"
      : g === "race"
        ? "🏁 " + me.score + "/8"
        : g === "fight"
          ? "⌀ " + (s.radius * 2).toFixed(1) + " m"
          : "");
  const counter=stationsBar.findIndex(b=>Math.hypot(b.x-me.x,b.z-me.z)<1.42);
  const action=g==="race"?"Turbo":g==="sun"?"Sprint":g==="bar"?(counter===3?tr("Livrer"):counter>=0?tr("Prendre ")+fruits[counter]:tr("Prendre")):tr("Pousser");
  const tip=g==="bar" ? (me.stun>0?tr("Attention à la glissade !"):me.carry===s.order?tr("Va au comptoir 🍹 et livre avec E."):tr("Prends ")+fruits[s.order]+tr(" dans le cercle vert avec E.")) :
    g==="chairs" && me.carry>=0?tr("Place assurée !"):g==="bomb"&&s.carrier===id?tr("Tu as la bombe ! Touche un adversaire."):tr(modes[g][2]);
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
        <b>{menu ? "✦ Dysino Party" : modes[g][0] + " " + tr(modes[g][1]) + round}</b>
        {!menu && s.phase !== "done" && <strong>{count} s</strong>}
        <button onClick={() => send("leave")}>{tr("Quitter ×")}</button>
      </header>
      {notice && <div className="arc-notice">{tr(notice)}</div>}
      {menu ? (
        <section className="arc-menu">
          <div className="arc-roster">
            {s.players.map((p, i) => (
              <span key={p.id} style={{ color: colors[p.seat] }}>
                {!i && "♛ "}
                {p.name}
              </span>
            ))}{" "}
            · {s.players.length}/{partyCapacity}
          </div>
          <p>
            {host
              ? tr("Tes amis te rejoignent via Party dans le salon.")
              : tr("C’est ") + s.players[0].name + tr(" qui lance la partie.")}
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
                {tr(modes[k][1])}
              </button>
            ))}
          </div>
          <div className="arc-launch">
            <b>{tr(modes[s.mode][1])}</b>
            <p>{tr(modes[s.mode][2])}</p>
            {s.mode === "party" && (
              <p>
                {series.map((k) => modes[k][0]).join(" → ")}
                <br /> {tr("Podium à plusieurs · 200 / 100 / 50 jetons si tout le monde termine.")} </p>
            )}
            {host ? (
              <button
                className="arc-gold"
                disabled={s.players.length < min}
                onClick={() => send("start")}
              >
                {s.players.length < min
                  ? tr("3 joueurs minimum")
                  : s.players.length === 1 && s.mode !== "bar"
                    ? tr("S’entraîner contre 2 robots")
                    : tr("Lancer la partie")}
              </button>
            ) : (
              <p>{tr("En attente du départ…")}</p>
            )}
          </div>
        </section>
      ) : end ? (
        <section className="arc-menu podium">
          <small>
            {s.phase === "break" ? tr("PROCHAINE MANCHE · ") + tr(modes[series[s.round + 1]][1]) : tr("RÉSULTAT")}
          </small>
          <h2>{partyMessage(s.label)}</h2>
          {ranks.map((p) => {
            const rank = ranks.findIndex((q) => q.points === p.points);
            return (
              <div key={p.id}>
                <span>
                  {podium && (["🥇", "🥈", "🥉"][rank] ?? rank + 1)} {p.name}
                </span>
                <b>
                  {g === "bar"
                    ? p.score + tr(" livrés")
                    : podium
                      ? p.points + (p.points === 1 ? " pt" : " pts")
                      : ""}{" "}
                  {p.award > 0 && " · +" + p.award + " ◉"}
                </b>
              </div>
            );
          })}
          {s.phase === "done" && host && (
            <button className="arc-gold" onClick={() => send("reset")}> {tr("Rejouer")} </button>
          )}
        </section>
      ) : social ? (
        <section className="arc-menu debate">
          <small>{tr("TON RÔLE SECRET")}</small>
          <h2>{tr(s.role ?? "")}</h2>
          <p>{partyMessage(s.label)}</p>
          {s.players.map((p) => (
            <div key={p.id}>
              <b style={{ color: colors[p.seat] }}>{p.name}</b> {p.line || "…"}
              {s.phase === "vote" && g === "spy" && p !== me && !s.voted && (
                <button onClick={() => send("vote", { value: p.id })}>{tr("Accuser")}</button>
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
                placeholder={g === "spy" ? tr("Ton indice…") : tr("Ta plaidoirie…")}
              />
              <button className="arc-gold" disabled={!line.trim()}> {tr("Envoyer")} </button>
            </form>
          )}
          {s.phase === "vote" &&
            (s.voted
              ? tr("Vote enregistré")
              : g === "court"
                ? ["Coupable", "Innocent"].map((value) => (
                    <button key={value} onClick={() => send("vote", { value })}>
                      {tr(value)}
                    </button>
                  ))
                : tr("Qui est l’imposteur ?"))}
        </section>
      ) : (
        <>
          <div className="arc-info">
            <strong data-signal={s.signal}>
              {me.heldBy
                ? tr("Saute pour te libérer !")
                : me.carry >= 0 && g === "fight"
                  ? tr("Vise et lance avec F !")
                  : status}
              {s.phase==="play"&&s.countdown!==undefined&&<span className="arc-clock" data-urgent={s.countdown<=2}> {s.countdown.toFixed(1)} s</span>}
            </strong>
            <p>{tip}</p>
          </div>
          <div className="arena-view">
            <Arena s={s} id={id} />
          </div>
          {s.phase==="ready"&&<div className="arc-count" key={count}>{count}</div>}
          {s.phase === "finish" ? (
            <div className="arc-count">✦</div>
          ) : g==="chairs"&&me.carry>=0 ? (
            <p className="watch">{tr("Place assurée · Attends le prochain tour")}</p>
          ) : me.out ? (
            <p className="watch">{tr("Éliminé · Regarde la suite !")}</p>
          ) : (
            <Pad
              room={room}
              action={action}
              cool={me.cool}
              held={!!me.heldBy}
              grab={g === "fight" ? (me.carry >= 0 ? tr("Lancer un objet") : tr("Saisir")) : ""}
            />
          )}
        </>
      )}
    </div>
  );
}

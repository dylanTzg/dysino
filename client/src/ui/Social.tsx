import { tr } from "../i18n";
import type { Appearance } from "../scene/ReactionPortrait";
import { lazy, Suspense, createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Room } from "@colyseus/sdk";
import { emotes, type Emote } from "@blackjack/shared";
import "./social.css";

const Portrait = lazy(() => import("../scene/ReactionPortrait"));
const comboTitles: Record<Emote["id"], string> = {
  wave: "Coucou collectif",
  laugh: "Fou rire général",
  dance: "Dancefloor",
  oops: "Double malaise",
  love: "Coup de foudre",
  shrug: "Même pas mal",
  clap: "Standing ovation",
  shock: "Tous sous le choc",
  rage: "Ça chauffe",
  cry: "Déluge de larmes",
  flex: "Club des costauds",
  dab: "Dab en équipe",
};
const Gestures = createContext<Record<string, Emote>>({});
export function useGesture(id: string) {
  return useContext(Gestures)[id];
}

function Combo({ gesture, count }: { gesture: Emote; count: number }) {
  return (
    <div className="emote-combo" role="status">
      <span>
        {gesture.icon} {tr(comboTitles[gesture.id])} <b>×{count}</b>
      </span>
      {Array.from({ length: 16 }, (_, i) => (
        <i aria-hidden key={i} style={{ transform: "rotate(" + i * 22.5 + "deg)" }}>
          <b>{gesture.id === "love" ? "♥" : gesture.id === "dance" ? "♫" : "✦"}</b>
        </i>
      ))}
    </div>
  );
}

export default function Social({
  room,
  player,
  children,
}: {
  player?: Appearance;
  room?: Room<any, any>;
  children: ReactNode;
}) {
  const [preview, setPreview] = useState(false);
  const [active, setActive] = useState<Record<string, Emote>>({});
  const [open, toggle] = useState(false);
  const [cooldown, lock] = useState(false);
  useEffect(() => {
    setPreview(false);
    setActive({});
    toggle(false);
    if (!room) return;
    const timers = new Map<string, number>();
    const off = room.onMessage("emote", ({ sender, id }: { sender: string; id: string }) => {
      const item = emotes.find((e) => e.id === id);
      if (!item) return;
      if (sender === room.sessionId) setPreview(true);
      setActive((old) => ({ ...old, [sender]: { ...item } }));
      clearTimeout(timers.get(sender));
      timers.set(
        sender,
        window.setTimeout(() => {
          setActive((old) => {
            const next = { ...old };
            delete next[sender];
            return next;
          });
          timers.delete(sender);
        }, 3100),
      );
    });
    return () => {
      off();
      timers.forEach((t) => clearTimeout(t));
    };
  }, [room]);
  useEffect(() => {
    if (!cooldown) return;
    const timer = setTimeout(() => lock(false), 1300);
    return () => clearTimeout(timer);
  }, [cooldown]);
  function play(e: Emote) {
    if (!room || cooldown) return;
    room.send("emote", e.id);
    lock(true);
    toggle(false);
  }
  useEffect(() => {
    if (!room) return;
    function key(e: KeyboardEvent) {
      if (
        e.repeat ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        e.target instanceof HTMLInputElement ||
        document.querySelector(".hall-scrim,.arcade")
      )
        return;
      if (e.code === "KeyG") toggle((v) => !v);
      if (e.key === "Escape") toggle(false);
      const digit = /^(Digit|Numpad)(\d)$/.exec(e.code);
      const shortcut = digit?.[2] ?? (e.code === "Minus" ? "-" : e.code === "Equal" ? "=" : e.key);
      const emote = emotes["1234567890-=".indexOf(shortcut)];
      if (open && emote) play(emote);
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [room, open, cooldown]);
  const own = room && active[room.sessionId];
  const combo = emotes
    .map((gesture) => ({
      gesture,
      count: Object.values(active).filter((e) => e.id === gesture.id).length,
    }))
    .sort((a, b) => b.count - a.count)[0];
  return (
    <Gestures.Provider value={active}>
      {children}
      {room && (
        <div className="emote-tray">
          {combo && combo.count >= 2 && <Combo key={combo.gesture.id + combo.count} {...combo} />}
          <button
            className="emote-button"
            aria-label="Emotes"
            aria-expanded={open}
            onClick={() => toggle(!open)}
            title="Emotes (G)"
          >
            {own?.icon ?? "☺"}
            <kbd>G</kbd>
          </button>
          {player && preview && (
            <Suspense fallback={null}>
              <Portrait player={player} gesture={own} hidden={open || !own} />
            </Suspense>
          )}
          {open && (
            <div className="emote-menu" role="group" aria-label="Expressions">
              <strong>Expressions</strong>
              <span className="combo-tip">{tr("Même emote entre amis = combo !")}</span>
              {emotes.map((e, i) => (
                <button key={e.id} disabled={cooldown} onClick={() => play(e)}>
                  <b>{e.icon}</b>
                  {tr(e.label)}
                  <small>{"1234567890-="[i]}</small>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </Gestures.Provider>
  );
}

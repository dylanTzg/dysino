import {tr} from "../i18n";
import { useEffect, useState } from "react";
import { sfx } from "../net/sfx";
import "./scene-cut.css";

const places = {
  hall: ["Le salon", "♠"],
  blackjack: ["Blackjack", "21"],
  roulette: ["Roulette", "♦"],
  chess: ["Échecs", "♞"],
  party: ["Party", "★"],
  club: ["Cabaret", "♥"],
} as const;

// Le composant est remonté uniquement à l'arrivée dans une nouvelle salle.
export default function SceneCut({ place }: { place: keyof typeof places }) {
  const [visible, setVisible] = useState(() => !matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    if (!visible) return;
    const strike = window.setTimeout(() => sfx.thump(), 115);
    const end = window.setTimeout(() => setVisible(false), 960);
    return () => { clearTimeout(strike); clearTimeout(end); };
  }, [visible]);
  if (!visible) return null;
  const [title, symbol] = places[place];
  return <div className="scene-cut" aria-hidden="true">
    <div className="ink-page" /><div className="ink-page lower" />
    <div className="cut-type">
      <i>{symbol}</i>
      <span>THE DYSINO <b>★</b> PARIS</span>
      <strong>{tr(title)}</strong>
    </div>
    <div className="cut-flare" />
  </div>;
}
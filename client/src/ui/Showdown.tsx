import { tr } from "../i18n";
import { useEffect, useState } from "react";
import {
  DEALER_REVEAL_MS,
  cardBaseValue,
  handValue,
  totalStake,
  type ClientState,
  type RouletteSnapshot,
} from "@blackjack/shared";
import { formatChips } from "../formatChips";
import { sfx } from "../net/sfx";
import "./showdown.css";

type Cue = { title: string; caption: string; style: "danger" | "gold" | "ice"; delay?: number };

function blackjackCue(table: ClientState, self: string): Cue | undefined {
  const me = table.players[self];
  if (!me) return;
  const stake = me.hands.reduce((sum, h) => sum + h.bet, me.follow?.amount ?? 0);
  if (!stake) return;
  const net = me.payout + me.sidePayout + (me.follow?.payout ?? 0);
  const profit = (net > 0 ? "+" : "") + formatChips(net) + tr(" JETONS");
  const hand = me.hands[me.activeHand];
  if (table.phase === "playing" && table.activePlayerId === self && hand) {
    const { total, soft } = handValue(hand.cards);
    const up = table.dealerCards[0];
    if (!soft && total >= 15 && total <= 16 && up && cardBaseValue(up.rank) >= 7) {
      return { title: tr("DILEMME"), caption: total + tr(" CONTRE ") + up.rank, style: "danger", delay: 500 };
    }
    if (me.chips === 0)
      return { title: tr("TAPIS !"), caption: tr("TOUT EST EN JEU"), style: "danger", delay: 500 };
  }
  if (table.phase === "dealer") {
    const followed = me.follow && table.players[me.follow.target]?.hands[0];
    const live =
      me.hands.some((h) => h.cards.length && handValue(h.cards).total < 21) ||
      (followed && handValue(followed.cards).total < 21);
    if (!live) return;
    // Ne jamais lire la carte en cours de retournement pour choisir un effet.
    if (table.dealerBeat === 2 || (!table.dealerBeat && table.dealerCards.length === 2))
      return { title: tr("FACE-À-FACE"), caption: tr("LE CROUPIER RÉVÈLE"), style: "ice" };
    const prior = handValue(table.dealerCards.slice(0, 2));
    if (table.dealerBeat === 3 && table.dealerCards.length <= 3)
      return { title: tr("ÇA PASSE ?"), caption: tr("CROUPIER · ") + prior.total, style: "danger" };
  }
  if (table.phase !== "settlement") return;
  if (net > 0) {
    const natural =
      me.result === "blackjack" ||
      (me.follow && table.players[me.follow.target]?.result === "blackjack" && me.follow.payout > 0);
    if (natural) return { title: "BLACKJACK !", caption: profit, style: "gold" };
    if (me.hands.some((h) => h.payout > 0 && handValue(h.cards).total === 21))
      return { title: tr("PILE 21 !"), caption: profit, style: "gold" };
    if (handValue(table.dealerCards).total > 21)
      return { title: "K.O. !", caption: tr("CROUPIER HORS JEU · ") + profit, style: "gold" };
    if (me.hands.length === 2 && me.hands.every((h) => h.payout > 0))
      return { title: tr("DOUBLÉ !"), caption: profit, style: "gold" };
    return { title: tr("VICTOIRE"), caption: profit, style: "gold" };
  }
  if (net < 0 && me.chips === 0) return { title: "K.O. !", caption: tr("TAPIS PERDU"), style: "danger" };
}

function rouletteCue(table: RouletteSnapshot, self: string, left: number): Cue | undefined {
  const p = table.players[self];
  if (!p || !totalStake(p.wagers)) return;
  if (table.phase === "spinning" && left > 0 && left <= 3950) {
    return { title: "SUSPENSE", caption: tr("LA BILLE RALENTIT"), style: "ice" };
  }
  if (table.phase !== "settlement") return;
  const caption = tr("N° ") + table.result + "   /   +" + formatChips(p.payout) + tr(" JETONS");
  if (p.payout > 0) {
    if (p.wagers.some((w) => w.spot === String(table.result)))
      return { title: tr("PLEIN !"), caption, style: "gold" };
    if (p.payout >= 100) return { title: tr("GROS COUP"), caption, style: "gold" };
    return { title: tr("GAGNÉ !"), caption, style: "gold" };
  } else if (p.payout < 0 && table.result === 0) {
    return { title: tr("ZÉRO !"), caption: tr("LA MAISON FRAPPE"), style: "danger" };
  }
}

// Une seule entrée par événement, même pendant les mises à jour du chronomètre.
export function BlackjackShowdown({
  table,
  self,
  urgent,
}: {
  table: ClientState;
  self: string;
  urgent: boolean;
}) {
  const cue = blackjackCue(table, self);
  const index =
    table.phase === "dealer"
      ? table.dealerBeat || table.dealerCards.length
      : table.players[self]?.activeHand;
  return (
    <Showdown
      key={table.round + "-" + table.phase + "-" + index}
      cue={cue}
      closeUp={cue?.style === "gold"}
      duration={table.phase === "dealer" ? Math.min(DEALER_REVEAL_MS,1850) : cue?.style === "gold" ? 3000 : 1550}
      pressure={urgent}
    />
  );
}
export function RouletteShowdown({
  table,
  self,
  left,
}: {
  table: RouletteSnapshot;
  self: string;
  left: number;
}) {
  const cue = rouletteCue(table, self, left);
  return (
    <Showdown
      key={table.round + "-" + table.phase}
      cue={cue}
      duration={table.phase === "spinning" ? 1750 : 2200}
      pressure={!!cue && table.phase === "spinning"}
    />
  );
}

// Faisceaux irréguliers en pointes, avec un centre dégagé pour lire la table.
function inkLines(seed:number) {
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  return Array.from({length:132},(_,i)=>{
    const a = (i+rand())*Math.PI/66;
    const dx=Math.cos(a),dy=Math.sin(a);
    const tip = 33+rand()*29, base=76, w=.06+rand()**3*1.6;
    const point=(r:number,k:number)=>(50+dx*r-dy*k).toFixed(2)+","+(50+dy*r+dx*k).toFixed(2);
    return "M"+point(base,w)+"L"+point(tip,0)+" "+point(base,-w)+"Z";
  }).join("");
}
const rays=inkLines(371);
const streaks=inkLines(7312);

function Showdown({ cue, pressure, duration, closeUp }: { cue?: Cue; pressure: boolean; duration: number; closeUp?: boolean }) {
  const [shown, setShown] = useState(false);
  const delay = cue?.delay ?? 0;
  const title = cue?.title;
  useEffect(() => {
    if (!title) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = window.setTimeout(() => {
      setShown(true);
      if (!reduced) sfx.rumble();
    }, delay);
    const strike = window.setTimeout(
      () => {
        if (!reduced) sfx.impact();
      },
      delay + (closeUp ? 650 : duration * .29),
    );
    const end = window.setTimeout(() => setShown(false), delay + duration);
    return () => {
      clearTimeout(start);
      clearTimeout(strike);
      clearTimeout(end);
    };
  }, [title, delay, duration, closeUp]);
  if (!pressure && !(cue && shown)) return null;
  return (
    <div
      style={{ "--beat": duration + "ms" } as React.CSSProperties}
      className="duel-fx"
      data-portrait={!!closeUp}
      data-tone={cue?.style ?? "danger"}
      aria-hidden="true"
    >
      {pressure && <div className="duel-pulse" />}
      {cue && shown && (
        <>
          <div className="duel-aura" />
          <svg className="duel-speed" viewBox="0 0 100 100" preserveAspectRatio="none">
            <path fill="#130922" d={rays}/>
            <path fill="currentColor" d={streaks}/>
          </svg>
          {closeUp && <>
            <div className="ink-shutter" />
            <div className="ink-shutter return" />
            <div className="victory-type">
              <small>★ THE DYSINO ★</small>
              <strong>{cue.title}</strong>
              <span>{cue.caption}</span>
            </div>
          </>}
          {[-1, 1].map((side) => (
            <div key={side} className="duel-rumble" data-side={side}>
              {[0, 1, 2].map((n) => (
                <svg key={n} viewBox="0 0 100 100">
                  <path d="M8 28 79 16 72 91 56 94 57 86 5 96 10 76 60 68 64 37 4 48Z M66 5 76 2 82 15 74 17Z M81 4 91 1 98 15 90 18Z" />
                </svg>
              ))}
            </div>
          ))}
          {cue.style === "gold" && (
            <div className="duel-shock">
              {Array.from({ length: 18 }, (_, i) => (
                <i key={i} style={{ transform: "rotate(" + i * 20 + "deg)" }}>
                  <b />
                </i>
              ))}
            </div>
          )}
          {!closeUp && <div className="duel-frame">
            <svg viewBox="0 0 640 144" className="duel-art">
              <defs>
                <pattern
                  id="duel-dots"
                  width="6"
                  height="6"
                  patternUnits="userSpaceOnUse"
                  patternTransform="rotate(22)"
                >
                  <circle cx="3" cy="3" r="1.7" fill="currentColor" />
                </pattern>
              </defs>
              <path
                fill="currentColor"
                d="M5 40L281 9 228 22 623 3 569 19 638 16 585 55 634 48 552 120 86 143 129 130 14 142 47 108 2 112 72 52Z"
              />
              <path
                fill="#0c0819"
                d="M22 48L164 29 136 37 611 11 574 32 620 27 551 89 588 81 549 114 65 139 103 124 19 134 79 72 37 83 92 44Z"
              />
              <path fill="currentColor" d="M11 70L138 35 299 26 236 114 39 134 89 75Z" />
              <path d="M291 34 588 14 552 109 249 127Z" fill="#301243" />
              <path d="M291 34 588 14 552 109 249 127Z" fill="url(#duel-dots)" opacity=".18" />
              <path d="M27 109 102 39 252 25 176 114Z" fill="url(#duel-dots)" opacity=".7" />
              <g className="duel-eye">
                <path
                  fill="#180e25"
                  d="M46 118L114 63 77 65 161 30 134 53 273 36 246 100 203 120 81 128 120 105Z"
                />
                <path
                  fill="#f3a268"
                  d="M100 92L137 53 125 71 181 35 164 57 253 41 218 112 110 121 132 102Z"
                />
                <path fill="#160d23" d="M102 57Q180 61 235 95L211 94 231 102Q134 120 102 57Z" />
                <path fill="#fff7df" d="M125 71Q161 76 215 99Q154 117 125 71Z" />
                <g className="duel-iris">
                  <circle cx="171" cy="87" r="20" fill="#180d23" />
                  <circle cx="171" cy="87" r="15" fill="currentColor" />
                  <circle cx="171" cy="85" r="9" fill="#0b0814" />
                  <path
                    fill="white"
                    className="duel-star"
                    d="M175 49L180 77 207 81 181 85 176 111 173 86 145 82 172 78Z"
                  />
                  <circle cx="178" cy="81" r="4.6" fill="white" />
                  <circle cx="164" cy="95" r="2" fill="white" />
                </g>
                <path fill="#120b21" d="M111 51L215 71 245 60 223 87 166 66 137 44 131 57 119 35Z" />
                <path
                  fill="none"
                  stroke="#35142c"
                  strokeWidth="2"
                  d="M140 98Q164 116 200 107M150 109L135 117M159 111L150 117M174 112L166 117M219 91L251 72"
                />
              </g>
              <path
                d="M89 122 128 110 110 121 152 114 116 130Z M229 46 248 28 261 23 244 47Z"
                fill="#692860"
              />
              <path fill="currentColor" d="M208 137L283 9 267 55 304 23Z" />
              <path fill="#fff6d3" d="M217 125L286 4 251 78 268 61Z" />
              <g className="duel-words" transform="translate(-10 -6) rotate(-3 410 81) skewX(-11)">
                <text
                  x="298"
                  y="52"
                  fill="currentColor"
                  fontSize="27"
                  fontWeight="900"
                  letterSpacing="3"
                  textLength={Math.min(320, cue.caption.length * 18)}
                  lengthAdjust="spacingAndGlyphs"
                >
                  {cue.caption}
                </text>
                <text
                  x="284"
                  y="118"
                  fill="#fff8e6"
                  fontSize="82"
                  fontWeight="900"
                  letterSpacing="3"
                  textLength={Math.min(330, cue.title.length * 58)}
                  lengthAdjust="spacingAndGlyphs"
                >
                  {cue.title}
                </text>
              </g>
              <path className="duel-cut" fill="white" d="M0 128L640 88 574 97 82 128Z" />
              <path fill="currentColor" d="M5 95L108 65 28 93M489 133L639 81 575 110Z" />
            </svg>
          </div>}
        </>
      )}
    </div>
  );
}

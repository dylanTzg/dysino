import { formatChips } from "../formatChips";
import { RouletteShowdown } from "./Showdown";
import { invitation, shareLink } from "../net/client";
import { SoundButton, ReactionLine, useSuspenseSound } from "./Showtime";
import { Refill } from "./Wallet";
import {
  Component,
  lazy,
  Suspense,
  useState,
  useEffect,
  useRef,
  useCallback,
  type ReactNode,
} from "react";
import {
  DEFAULT_CONFIG,
  outsideBets,
  pocketColor,
  totalStake,
  multiplier,
  spinMs,
  type RouletteSnapshot,
  type Wager,
} from "@blackjack/shared";
import { chipValues } from "../chipValues";
import { sfx } from "../net/sfx";
import { Wheel } from "./Wheel";
import { AVATAR_SHIRT_COLORS } from "../scene/layout";
import "./roulette.css";

const copyText = shareLink ? "Copier le lien" : "Copier le code";

const RouletteCanvas = lazy(() => import("../scene/RouletteCanvas"));

class SceneFallback extends Component<{ children: ReactNode; onError: () => void }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

interface Props {
  table: RouletteSnapshot;
  selfId: string;
  code: string;
  leave: () => void;
  send: (action: Wager | "clear" | "undo") => void;
}

const labels: Record<string, string> = outsideBets;
const chips = [...chipValues].reverse();
const colors = { green: "Vert", red: "Rouge", black: "Noir" };

export default function Roulette({ table, selfId, code, leave, send }: Props) {
  const [simple, setSimple] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [selected, setSelected] = useState(10);
  const [now, setNow] = useState(Date.now);
  const [copy, setCopy] = useState(copyText);
  const rules = useRef<HTMLDialogElement>(null);
  const { phase, result, players, history } = table;
  useSuspenseSound(phase, table.phaseEndsAt);
  const me = players[selfId];
  const wagers = me?.wagers ?? [];
  const total = totalStake(wagers);
  const remaining = Math.max(0, table.phaseEndsAt - now);
  const seconds = Math.ceil(remaining / 1000);
  const open = phase === "betting" && remaining > 0;
  const paid = phase === "settlement";
  const spinning = phase === "spinning";
  const duration = paid
    ? DEFAULT_CONFIG.resultsDurationMs
    : spinning
      ? spinMs
      : DEFAULT_CONFIG.bettingDurationMs;
  const available = (me?.chips ?? 0) - total;
  const lastCount = useRef(wagers.length);
  const lastPhase = useRef(phase);

  useEffect(() => {
    window.scrollTo(0, 0);
    const interval = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(interval);
  }, []);
  useEffect(() => {
    if (spinning) {
      setExpanded(false);
      if (!rules.current?.open) window.scrollTo(0, 0);
    }
  }, [spinning]);
  useEffect(() => {
    if (wagers.length > lastCount.current) sfx.chip();
    if (phase !== lastPhase.current && paid && total && me) {
      if (me.payout > 0) sfx.win();
      else if (me.payout < 0) sfx.lose();
      else sfx.push();
    }
    lastCount.current = wagers.length;
    lastPhase.current = phase;
  }, [wagers.length, phase, paid, total, me]);

  const [allInRound, setAllInRound] = useState<number | null>(null);
  const allIn = allInRound === table.round && open;
  const amount = allIn ? available : selected;
  const place = useCallback((spot: string) => {
    send({ spot, amount });
    setAllInRound(null);
  }, [amount, send]);
  if (!me) return <div role="status">Synchronisation de la roulette…</div>;
  const canBet = open && amount >= 5 && amount <= available;
  const hint = paid
    ? total
      ? `Bilan du tour  ${me.payout > 0 ? "+" : ""}${formatChips(me.payout)} jetons`
      : "Aucune mise ce tour"
    : spinning
      ? "Rien ne va plus"
      : me.chips < 5
        ? "Solde insuffisant pour miser"
        : available < 5
          ? "Solde restant insuffisant"
          : allIn
            ? "Tapis · Choisissez une case pour miser " + formatChips(available) + " jetons"
            : available < selected
            ? "Choisissez un jeton plus petit"
            : total
              ? "Mise enregistrée · Vous pouvez encore miser"
              : "Choisissez un jeton puis une case";
  function spot(id: string) {
    const value = Number(id);
    const color = Number.isInteger(value)
      ? pocketColor(value)
      : ["red", "black"].includes(id)
        ? id
        : "outside";
    const stake = wagers.reduce((n, w) => n + (w.spot === id ? w.amount : 0), 0);
    const name = labels[id] ?? id;
    const wins = paid && multiplier(id, result) > 0;
    return (
      <button
        key={id}
        className={`square ${color} ${wins ? "winner" : ""}`}
        data-spot={id}
        disabled={!canBet}
        aria-label={`${name}, mise ${stake}`}
        title={name}
        onClick={() => place(id)}
      >
        {id.startsWith("c") ? "2:1" : name}
        {stake > 0 && <span>{stake}</span>}
      </button>
    );
  }
  return (
    <div
      className={simple ? "roulette" : "roulette immersive"}
      onContextMenu={event=>event.preventDefault()}
      data-phase={phase}
      data-expanded={expanded && phase === "betting"}
    >
      <RouletteShowdown table={table} self={selfId} left={remaining}/>
      {!simple && (
        <div className="roulette-scene">
          <SceneFallback onError={() => setSimple(true)}>
            <Suspense fallback={<div className="scene-loading">Installation de la table 3D…</div>}>
              <RouletteCanvas table={table} selfId={selfId} onPlace={canBet ? place : undefined} />
            </Suspense>
          </SceneFallback>
        </div>
      )}
      <header>
        <button
          className="room-key"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(invitation(code));
              setCopy(shareLink ? "Lien copié" : "Code copié");
            } catch {
              if (shareLink) return void window.prompt("Copie ce lien pour tes amis", invitation(code));
              setCopy("Copie manuelle");
              window.getSelection()?.selectAllChildren(document.getElementById("roulette-code")!);
            }
            setTimeout(() => setCopy(copyText), 2000);
          }}
        >
          <span className="font-mono select-all" id="roulette-code">
            {code}
          </span>
          <span>{copy}</span>
        </button>
        <div className="phase-box" data-urgent={open && seconds <= 5}>
          <div className="phase-info">
            <strong>{paid ? "Résultats" : spinning ? "Tirage" : "Mises ouvertes"}</strong>
            <span>Tour {table.round}</span>
          </div>
          <time role="timer">00:{String(seconds).padStart(2, "0")}</time>
          <div className="time-track">
            <div style={{ transform: `scaleX(${Math.min(1, remaining / duration)})` }} />
          </div>
        </div>
        <div className="roulette-actions">
          <SoundButton />
          <button aria-label="Règles" onClick={() => rules.current?.showModal()}>
            ?
          </button>
          <button onClick={leave}>Quitter</button>
        </div>
      </header>
      <main>
        <section className="wheel-side">
          <div className="wheel-title">
            <div className="casino-tag">THE DYSINO</div>
            <h1>Roulette</h1>
            <div className="result-number" aria-live="polite">
              {paid ? (
                <>
                  <b className={pocketColor(result)}>{result}</b> {colors[pocketColor(result)]}
                </>
              ) : spinning ? (
                "La roue tourne…"
              ) : (
                "Européenne · Zéro simple"
              )}
            </div>
          </div>
          {simple && (
            <Wheel
              previous={history.at(paid ? -2 : -1)}
              result={result}
              spinEnd={spinning ? table.phaseEndsAt : 0}
            />
          )}
          <div className="past" aria-label="Derniers numéros">
            {history.length
              ? [...history].reverse().map((n, i) => (
                  <b key={i} className={pocketColor(n)}>
                    {n}
                  </b>
                ))
              : simple
                ? "Les derniers tirages apparaîtront ici"
                : null}
          </div>
        </section>
        <section className="betting-table">
          {!simple && phase === "betting" && (
            <button
              className="expand-bets"
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? "Voir la scène" : "Agrandir le tapis"}
            </button>
          )}
          <div className="roulette-stats">
            <span>
              Votre mise<strong>{formatChips(total)}</strong>
            </span>
            <div className="round-hint">
              <p role="status">{hint}</p>
              {paid && total > 0 && <ReactionLine net={me.payout} round={table.round} />}
            </div>
            <span>
              Solde<strong>{formatChips(me.chips)}</strong>
              <Refill at={me.refillAt} chips={me.chips} />
            </span>
          </div>
          <div className="roulette-grid" role="group" aria-label="Tapis de roulette">
            {spot("0")}
            {[3, 2, 1].map((row) => (
              <div key={row} className="number-row">
                {Array.from({ length: 12 }, (_, i) => spot(String(row + 3 * i)))}
                {spot("c" + row)}
              </div>
            ))}
            <div className="dozens">{["d1", "d2", "d3"].map(spot)}</div>
            <div className="even-bets">{["low", "even", "red", "black", "odd", "high"].map(spot)}</div>
          </div>
          <div className="roulette-tools">
            <div className="chip-row" role="group" aria-label="Valeur du jeton">
              {chips.map(({ value, color }) => (
                <button
                  key={value}
                  className="token"
                  style={{ backgroundColor: color }}
                  aria-pressed={!allIn && selected === value}
                  disabled={!open || value > available}
                  onClick={() => { setAllInRound(null); setSelected(value); }}
                >
                  <span>{value}</span>
                </button>
              ))}
            </div>
            <div className="bet-shortcuts">
              <button disabled={!open || available < 5} aria-pressed={allIn}
                onClick={() => setAllInRound(allIn ? null : table.round)}>
                {allIn ? "✓ Tapis" : "Tapis"}
              </button>
              <button disabled={!total || !open} onClick={() => { setAllInRound(null); send("undo"); }}>
                Annuler
              </button>
              <button disabled={!total || !open} onClick={() => { setAllInRound(null); send("clear"); }}>
                Effacer
              </button>
            </div>
          </div>
          <div className="roulette-players">
            {Object.entries(players).map(([id, p]) => (
              <div key={id} data-self={id === selfId}>
                <i aria-hidden="true" style={{ backgroundColor: AVATAR_SHIRT_COLORS[p.seat] }} />
                <span>
                  {p.name}
                  {id === selfId ? " (vous)" : ""}
                </span>
                <b>
                  {!p.connected
                    ? "Absent"
                    : paid
                      ? `${p.payout > 0 ? "+" : ""}${formatChips(p.payout)}`
                      : `${formatChips(totalStake(p.wagers))} misés`}
                </b>
              </div>
            ))}
          </div>
        </section>
      </main>
      <dialog ref={rules}>
        <h2>Roulette européenne</h2>
        <p>
          En 3D, cliquez sur le tapis ou ouvrez la grille agrandie. Les jetons sur le feutre indiquent
          le total de la table par case. Un anneau doré signale vos paris. La grille affiche uniquement
          vos mises.
        </p>
        <p>
          Choisissez un jeton puis touchez une case pour miser. Chaque clic ajoute un jeton. Vous avez
          20 secondes et pouvez miser jusqu’à la totalité de votre solde par tour.
        </p>
        <p>
          Un numéro gagnant rapporte 35 fois la mise. Une douzaine ou une colonne (2:1) rapporte 2 fois
          la mise. Rouge, noir, pair, impair et les deux moitiés rapportent 1 fois la mise. Vous
          récupérez aussi la mise gagnante.
        </p>
        <p>
          Le zéro est vert. Seule une mise directe sur le zéro gagne s’il sort. Les jetons sont fictifs.
        </p>
        <button
          onClick={() => {
            setSimple(!simple);
            rules.current?.close();
          }}
        >
          {simple ? "Voir la table 3D" : "Passer en vue 2D"}
        </button>{" "}
        <button onClick={() => rules.current?.close()}>Fermer</button>
      </dialog>
    </div>
  );
}

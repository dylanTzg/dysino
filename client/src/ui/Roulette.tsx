import { tr } from "../i18n";
import { formatChips } from "../formatChips";
import { RouletteShowdown } from "./Showdown";
import { invitation } from "../net/client";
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
  VIP_ROULETTE_MIN,
  outsideBets,
  pocketColor,
  totalStake,
  multiplier,
  spinMs,
  type RouletteSnapshot,
  type Wager,
} from "@blackjack/shared";
import { chipValues, vipChips } from "../chipValues";
import { sfx } from "../net/sfx";
import { Wheel } from "./Wheel";
import { AVATAR_SHIRT_COLORS } from "../scene/layout";
import "./roulette.css";

const copyText = "Copier le lien";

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
const chips = [{value:1,color:"#346956"},...[...chipValues].reverse()];
const colors = { green: "Vert", red: "Rouge", black: "Noir" };

export default function Roulette({ table, selfId, code, leave, send }: Props) {
  const [sceneFailed, setSceneFailed] = useState(false);
  const handleSceneLost = useCallback(()=>setSceneFailed(true),[]);
  const [expanded, setExpanded] = useState(false);
  const minBet = table.minBet ?? 1;
  const vip = minBet === VIP_ROULETTE_MIN;
  const [selected, setSelected] = useState(()=>Math.max(10,minBet));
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
  if (!me) return <div role="status">{tr("Synchronisation de la roulette…")}</div>;
  const canBet = open && Number.isSafeInteger(amount) && amount >= minBet && amount <= available;
  const availableChips = vip ? vipChips : chips;
  const hint = paid
    ? total
      ? `${tr("Bilan du tour")}  ${me.payout > 0 ? "+" : ""}${formatChips(me.payout)} ${tr("jetons")}`
      : tr("Aucune mise ce tour")
    : spinning
      ? tr("Rien ne va plus")
      : me.chips < minBet
        ? tr("Solde insuffisant pour miser")
        : available < minBet
          ? tr("Solde restant insuffisant")
          : allIn
            ? tr("Tapis · Choisissez une case pour miser ") + formatChips(available) + tr(" jetons")
            : selected < minBet
            ? `${tr("Mise minimale de")} ${minBet} ${tr("jetons par case")}`
            : available < selected
            ? tr("Choisissez un jeton plus petit")
            : total
              ? tr("Mise enregistrée · Vous pouvez encore miser")
              : tr("Choisissez un jeton puis une case");
  function spot(id: string) {
    const value = Number(id);
    const color = Number.isInteger(value)
      ? pocketColor(value)
      : ["red", "black"].includes(id)
        ? id
        : "outside";
    const stake = wagers.reduce((n, w) => n + (w.spot === id ? w.amount : 0), 0);
    const name = tr(labels[id] ?? id);
    const wins = paid && multiplier(id, result) > 0;
    return (
      <button
        key={id}
        className={`square ${color} ${wins ? "winner" : ""}`}
        data-spot={id}
        disabled={!canBet}
        aria-label={`${name}${tr(", mise")} ${stake}`}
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
      className={sceneFailed ? "roulette" : "roulette immersive"}
      data-vip={vip}
      onContextMenu={event=>event.preventDefault()}
      data-phase={phase}
      data-expanded={expanded && phase === "betting"}
    >
      <RouletteShowdown table={table} self={selfId} left={remaining}/>
      {!sceneFailed && (
        <div className="roulette-scene">
          <SceneFallback onError={handleSceneLost}>
            <Suspense fallback={<div className="scene-loading">{tr("Installation de la table 3D…")}</div>}>
              <RouletteCanvas table={table} selfId={selfId} onPlace={canBet ? place : undefined} onSceneLost={handleSceneLost} />
            </Suspense>
          </SceneFallback>
        </div>
      )}
      <header>
        <button
          className="room-key"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(invitation());
              setCopy(tr("Lien copié"));
            } catch {
              return void window.prompt(tr("Copie ce lien pour tes amis"), invitation());
            }
            setTimeout(() => setCopy(copyText), 2000);
          }}
        >
          <span className="font-mono select-all" id="roulette-code">
            {code}
          </span>
          <span>{tr(copy)}</span>
        </button>
        <div className="phase-box" data-urgent={open && seconds <= 5}>
          <div className="phase-info">
            <strong>{paid ? tr("Résultats") : spinning ? tr("Tirage") : tr("Mises ouvertes")}</strong>
            <span>{tr("Manche")} {table.round}</span>
          </div>
          <time role="timer">00:{String(seconds).padStart(2, "0")}</time>
          <div className="time-track">
            <div style={{ transform: `scaleX(${Math.min(1, remaining / duration)})` }} />
          </div>
        </div>
        <div className="roulette-actions">
          <SoundButton />
          <button aria-label={tr("Règles")} onClick={() => rules.current?.showModal()}>
            ?
          </button>
          <button onClick={leave}>{tr("Quitter")}</button>
        </div>
      </header>
      <main>
        <section className="wheel-side">
          <div className="wheel-title">
            <div className="casino-tag">THE DYSINO</div>
            <h1>{vip?tr("Roulette VIP"):"Roulette"}</h1>
            <div className="result-number" aria-live="polite">
              {paid ? (
                <>
                  <b className={pocketColor(result)}>{result}</b> {tr(colors[pocketColor(result)])}
                </>
              ) : spinning ? (
                tr("La roue tourne…")
              ) : (
                vip?`${minBet} ${tr("jetons minimum par case")}`:tr("Européenne · Zéro simple")
              )}
            </div>
          </div>
          {sceneFailed && (<>
            <p role="status">{tr("La scène 3D a été interrompue.")}</p>
            <button onClick={()=>setSceneFailed(false)}>{tr("Relancer la 3D")}</button>
            <Wheel
              previous={history.at(paid ? -2 : -1)}
              result={result}
              spinEnd={spinning ? table.phaseEndsAt : 0}
            />
          </>)}
          <div className="past" aria-label={tr("Derniers numéros")}>
            {history.length
              ? [...history].reverse().map((n, i) => (
                  <b key={i} className={pocketColor(n)}>
                    {n}
                  </b>
                ))
              : sceneFailed
                ? tr("Les derniers tirages apparaîtront ici")
                : null}
          </div>
        </section>
        <section className="betting-table">
          {!sceneFailed && phase === "betting" && (
            <button
              className="expand-bets"
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? tr("Voir la scène") : tr("Agrandir le tapis")}
            </button>
          )}
          <div className="roulette-stats">
            <span> {tr("Votre mise")}<strong>{formatChips(total)}</strong>
            </span>
            <div className="round-hint">
              <p role="status">{hint}</p>
              {paid && total > 0 && <ReactionLine net={me.payout} round={table.round} />}
            </div>
            <span> {tr("Solde")}<strong>{formatChips(me.chips)}</strong>
              <Refill at={me.refillAt} chips={me.chips} />
            </span>
          </div>
          <div className="roulette-grid" role="group" aria-label={tr("Tapis de roulette")}>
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
            <div className="chip-row" role="group" aria-label={tr("Valeur du jeton")}>
              {availableChips.map(({ value, color }) => (
                <button
                  key={value}
                  className="token"
                  style={{ backgroundColor: color }}
                  aria-pressed={!allIn && selected === value}
                  disabled={!open || value > available}
                  onClick={() => { setAllInRound(null); setSelected(value); }}
                >
                  <span className={value >= 1000 ? "four-digit" : undefined}>{value}</span>
                </button>
              ))}
            </div>
            <div className="bet-shortcuts">
              <input aria-label={tr("Mise libre")} type="number" min={minBet} step="1" inputMode="numeric"
                value={allIn?available:selected||""} placeholder={tr("Mise")} disabled={!open} style={{minWidth:0,background:"#151426",border:"1px solid #d5ac6766",borderRadius:8,textAlign:"center",color:"#ffdc93"}}
                onChange={e=>{setAllInRound(null);setSelected(Math.trunc(Number(e.target.value)))}}/>
              <button disabled={!open || available < minBet} aria-pressed={allIn}
                onClick={() => setAllInRound(allIn ? null : table.round)}>
                {allIn ? tr("✓ Tapis") : tr("Tapis")}
              </button>
              <button disabled={!total || !open} onClick={() => { setAllInRound(null); send("undo"); }}> {tr("Annuler")} </button>
              <button disabled={!total || !open} onClick={() => { setAllInRound(null); send("clear"); }}> {tr("Effacer")} </button>
            </div>
          </div>
          <div className="roulette-players">
            {Object.entries(players).map(([id, p]) => (
              <div key={id} data-self={id === selfId}>
                <i aria-hidden="true" style={{ backgroundColor: AVATAR_SHIRT_COLORS[p.seat%AVATAR_SHIRT_COLORS.length] }} />
                <span>
                  {p.name}
                  {id === selfId ? tr(" (vous)") : ""}
                </span>
                <b>
                  {!p.connected
                    ? tr("Absent")
                    : paid
                      ? `${p.payout > 0 ? "+" : ""}${formatChips(p.payout)}`
                      : `${formatChips(totalStake(p.wagers))} ${tr("misés")}`}
                </b>
              </div>
            ))}
          </div>
        </section>
      </main>
      <dialog ref={rules}>
        <h2>{tr("Roulette européenne")}</h2>
        <p> {tr("En 3D, cliquez sur le tapis ou ouvrez la grille agrandie. Les jetons sur le feutre indiquent le total de la table par case. Un anneau doré signale vos paris. La grille affiche uniquement vos mises.")} </p>
        <p> {tr("Choisissez un jeton ou saisissez un montant, puis touchez une case. Vous avez")} {DEFAULT_CONFIG.bettingDurationMs/1000} {tr("secondes pour miser de")} {minBet} {minBet===1?tr("jeton"):tr("jetons")} {tr("jusqu’à la totalité de votre solde.")} </p>
        <p> {tr("Un numéro gagnant rapporte 35 fois la mise. Une douzaine ou une colonne (2:1) rapporte 2 fois la mise. Rouge, noir, pair, impair et les deux moitiés rapportent 1 fois la mise. Vous récupérez aussi la mise gagnante.")} </p>
        <p> {tr("Le zéro est vert. Seule une mise directe sur le zéro gagne s’il sort. Les jetons sont fictifs.")} </p>
        <button onClick={() => rules.current?.close()}>{tr("Fermer")}</button>
      </dialog>
    </div>
  );
}

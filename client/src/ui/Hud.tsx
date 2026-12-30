import { invitation, shareLink } from "../net/client";
import { useDealerHand } from "./useDealerHand";
import { SoundButton, ReactionLine, useSuspenseSound } from "./Showtime";
import { Refill } from "./Wallet";
import "./hud.css";
import { chipValues } from "../chipValues";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  DEFAULT_CONFIG,
  PAIR_TIER_LABELS,
  PHASE_LABELS,
  RESULT_LABELS,
  handValue,
  type ClientPlayer,
  type ClientState,
  type PlayerAction,
  type PlayerResult,
  type SideBetKind,
} from "@blackjack/shared";
import { AVATAR_SHIRT_COLORS, assignSeats } from "../scene/layout";

const copyText = shareLink ? "Copier le lien" : "Copier le code";

interface Props {
  snapshot: ClientState;
  selfId: string;
  tableCode: string;
  onBet: (amount: number) => void;
  onSideBet: (kind: SideBetKind, amount: number) => void;
  onAction: (action: PlayerAction) => void;
  onLeave: () => void;
}

/** Horloge locale rafraîchie tant qu'un minuteur de phase est actif. */
function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

/** Petite icône de jeton (SVG) pour le solde et les mises. */
function ChipIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" aria-hidden>
      <circle cx="12" cy="12" r="9" strokeWidth="2.5" />
      <circle cx="12" cy="12" r="4.5" strokeWidth="2" />
      <path d="M12 3v3.5M12 17.5V21M3 12h3.5M17.5 12H21" strokeWidth="2.5" />
    </svg>
  );
}

function formatTime(seconds: number) {
  return [Math.floor(seconds / 60), seconds % 60].map((n) => String(n).padStart(2, "0")).join(":");
}

/** Badge circulaire du total de la main du joueur local. */
function HandBadge({ total, soft }: { total: number; soft: boolean }) {
  const bust = total > 21;
  return (
    <span
      title={soft ? "Main souple (as compté 11)" : "Total de la main"}
      className={`flex h-11 min-w-11 flex-col items-center justify-center rounded-full border-2 px-2 transition-colors duration-300 ${
        bust
          ? "border-red-500 text-red-400"
          : total === 21
            ? "border-amber-400 text-amber-300"
            : "border-neutral-500 text-neutral-100"
      }`}
    >
      <span className="text-base font-bold leading-none tabular-nums">{total}</span>
      {soft && total <= 21 && (
        <span className="text-[8px] uppercase leading-tight text-neutral-400">souple</span>
      )}
    </span>
  );
}

type ButtonVariant = "amber" | "emerald" | "violet";

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  amber: "bg-amber-500 text-black hover:bg-amber-400",
  emerald: "bg-emerald-600 text-white hover:bg-emerald-500",
  violet: "bg-violet-600 text-white hover:bg-violet-500",
};

function ActionButton({
  children,
  onClick,
  disabled,
  variant = "amber",
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  variant?: ButtonVariant;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`flex-1 rounded-xl py-3 font-semibold shadow-lg transition hover:brightness-110 active:scale-95 disabled:cursor-not-allowed disabled:bg-neutral-700 disabled:text-neutral-400 disabled:shadow-none ${VARIANT_CLASSES[variant]}`}
    >
      {children}
    </button>
  );
}

const BET_CHIPS = chipValues.filter((chip) => chip.value >= DEFAULT_CONFIG.minBet).reverse();
const number = new Intl.NumberFormat("fr-FR");
function Balance({
  title,
  amount,
  refillAt = 0,
}: {
  title: string;
  amount: number;
  refillAt?: number;
}) {
  return (
    <div className="chip-balance">
      <span>{title}</span>
      <strong>
        <ChipIcon className="balance-icon" />
        {number.format(amount)}
      </strong>
      <Refill at={refillAt} chips={amount} />
    </div>
  );
}

function BetControls({ me, onBet }: { me: ClientPlayer; onBet: (amount: number) => void }) {
  const sideTotal = me.sideBets.pair + me.sideBets.dealerBust;
  const cap = Math.max(0, Math.min(DEFAULT_CONFIG.maxBet, me.chips - sideTotal));
  const bet = me.bet;

  if (me.chips < DEFAULT_CONFIG.minBet) {
    return (
      <p className="text-center text-sm text-red-300">
        Solde de {me.chips} jetons · Mise minimale {DEFAULT_CONFIG.minBet}{" "}
        <Refill at={me.refillAt} chips={me.chips} />
      </p>
    );
  }

  return (
    <div className="wager">
      <Balance title="Votre mise" amount={bet} />
      <Balance title="Solde" amount={me.chips} refillAt={me.refillAt} />
      <div className="chip-row" role="group" aria-label="Ajouter à la mise">
        {BET_CHIPS.map(({ value, color }) => (
          <button
            key={value}
            className="token"
            style={{ backgroundColor: color }}
            onClick={() => onBet(bet + value)}
            disabled={bet + value > cap}
            title={`Ajouter ${value} jetons`}
            aria-label={`Ajouter ${value} jetons`}
          >
            <span>{value}</span>
          </button>
        ))}
      </div>
      <div className="bet-shortcuts">
        <button onClick={() => onBet(0)} disabled={bet === 0}>
          Effacer
        </button>
        <button
          onClick={() => onBet(cap)}
          disabled={bet >= cap || cap < DEFAULT_CONFIG.minBet}
          title={`Miser ${cap} jetons`}
        >
          Max
        </button>
      </div>
      <p className="bet-feedback" role="status">
        {bet > 0 ? (
          <>
            <span aria-hidden="true">✓ </span>
            {bet === cap ? "Mise maximale" : "Mise enregistrée"}
            <span className="sr-only"> de {bet} jetons</span>
          </>
        ) : (
          <>
            Mise de {DEFAULT_CONFIG.minBet} à {cap} jetons
          </>
        )}
      </p>
    </div>
  );
}

function resultColor(result: PlayerResult | "", payout: number): string {
  if (payout > 0) return "text-emerald-400";
  if (payout < 0) return "text-red-400";
  if (result === "push") return "text-neutral-300";
  return "text-neutral-400";
}

/** Paris annexes repliables (optionnels), avec explication en langage clair. */
function SideBetControls({
  me,
  onSideBet,
}: {
  me: ClientPlayer;
  onSideBet: (kind: SideBetKind, amount: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const total = me.sideBets.pair + me.sideBets.dealerBust;
  const disabled = me.bet <= 0;

  const rows: { kind: SideBetKind; title: string; desc: string; pays: string }[] = [
    {
      kind: "pair",
      title: "Paire",
      desc: "Vos 2 premières cartes ont le même rang (ex. deux 8).",
      pays: "rapporte 5:1 à 25:1",
    },
    {
      kind: "dealerBust",
      title: "Bust croupier",
      desc: "Le croupier dépasse 21 à la fin de la manche.",
      pays: "rapporte 2:1",
    },
  ];

  return (
    <div className="side-bets">
      <button
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between text-xs text-neutral-400 transition hover:text-amber-300"
      >
        <span>
          Paris annexes
          {total > 0 && (
            <span className="ml-1 font-semibold text-amber-300">
              {total}
              <span className="hidden sm:inline"> jetons</span>
            </span>
          )}
        </span>
        <span className="text-sm">{open ? "−" : "+"}</span>
      </button>

      {open && (
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {disabled && (
            <p className="text-xs text-neutral-300 sm:col-span-2">
              Placez d'abord une mise principale pour activer les paris annexes.
            </p>
          )}
          {rows.map(({ kind, title, desc, pays }) => {
            const stake = kind === "pair" ? me.sideBets.pair : me.sideBets.dealerBust;
            const other = kind === "pair" ? me.sideBets.dealerBust : me.sideBets.pair;
            const cap = Math.max(0, Math.min(DEFAULT_CONFIG.sideBetMax, me.chips - me.bet - other));
            return (
              <div key={kind} className="rounded-xl border border-neutral-800 bg-black/40 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-neutral-100">{title}</span>
                  <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-300">
                    {pays}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-neutral-400">{desc}</p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-neutral-300">Mise :</span>
                  <span
                    className={`w-8 text-right text-xs font-bold tabular-nums ${
                      stake > 0 ? "text-amber-300" : "text-neutral-600"
                    }`}
                  >
                    {stake}
                  </span>
                  {[5, 10, 25].map((v) => (
                    <button
                      key={v}
                      disabled={disabled || stake + v > cap}
                      onClick={() => onSideBet(kind, stake + v)}
                      className="rounded-md border border-neutral-700 px-2 py-1 text-[11px] text-neutral-300 transition hover:border-amber-500 hover:text-amber-300 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      +{v}
                    </button>
                  ))}
                  {stake > 0 && (
                    <button
                      onClick={() => onSideBet(kind, 0)}
                      className="rounded-md border border-neutral-700 px-2 py-1 text-[11px] text-neutral-400 transition hover:border-red-700 hover:text-red-300"
                    >
                      Retirer
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function Hud({
  snapshot,
  selfId,
  tableCode,
  onBet,
  onSideBet,
  onAction,
  onLeave,
}: Props) {
  const me = snapshot.players[selfId];
  const players = useMemo(() => Object.values(snapshot.players), [snapshot.players]);
  const seats = useMemo(
    () =>
      assignSeats(
        players.map((p) => p.id),
        selfId,
      ),
    [players, selfId],
  );
  const seatColor = (id: string): string => {
    const seat = seats.get(id) ?? 0;
    return AVATAR_SHIRT_COLORS[seat % AVATAR_SHIRT_COLORS.length]!;
  };

  const myTurn =
    snapshot.phase === "playing" &&
    snapshot.activePlayerId === selfId &&
    !!me &&
    !me.stood &&
    !me.sittingOut;
  useSuspenseSound(snapshot.phase, snapshot.phaseEndsAt);
  const now = useNow(snapshot.phaseEndsAt > 0);
  const remainingMs = Math.max(0, snapshot.phaseEndsAt - now);
  const totalMs =
    snapshot.phase === "betting"
      ? DEFAULT_CONFIG.bettingDurationMs
      : snapshot.phase === "playing"
        ? DEFAULT_CONFIG.decisionDurationMs
        : DEFAULT_CONFIG.resultsDurationMs;
  const timerPct = snapshot.phaseEndsAt > 0 ? (remainingMs / totalMs) * 100 : 0;
  const secondsLeft = Math.ceil(remainingMs / 1000);
  const timed = snapshot.phaseEndsAt > 0;
  const urgent = timed && secondsLeft <= 5 && (myTurn || snapshot.phase === "betting");

  const [showPlayers, setShowPlayers] = useState(false);
  const [copyLabel, setCopyLabel] = useState(copyText);
  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(invitation(tableCode));
      setCopyLabel(shareLink ? "Lien copié" : "Code copié");
    } catch {
      if (shareLink) return void window.prompt("Copie ce lien pour tes amis", invitation(tableCode));
      setCopyLabel("Copie manuelle");
      const code = document.getElementById("room-code");
      if (code) window.getSelection()?.selectAllChildren(code);
    }
    setTimeout(() => setCopyLabel(copyText), 2200);
  };

  const net = me ? me.payout + me.sidePayout : 0;
  const myCards = me?.cards ?? [];
  const myHand = handValue(myCards);
  const dealerHand = useDealerHand(snapshot);
  const canDouble = myTurn && myCards.length === 2 && (me?.chips ?? 0) >= (me?.bet ?? 0);
  const activePlayer = snapshot.players[snapshot.activePlayerId];

  const phaseSubtitle =
    snapshot.phase === "betting"
      ? me?.bet
        ? "Distribution dans"
        : "Choisissez vos jetons"
      : snapshot.phase === "playing"
        ? activePlayer
          ? `Tour de ${activePlayer.name}`
          : "Distribution…"
        : snapshot.phase === "dealer"
          ? "Le croupier joue"
          : "Paiement des gains";

  return (
    <div
      data-full={players.length === DEFAULT_CONFIG.maxPlayers}
      className="game-hud z-40 pointer-events-none absolute inset-0 flex flex-col justify-between p-3 sm:p-4"
    >
      {/* Barre haute */}
      <div className="hud-top">
        <button onClick={copyCode} className="room-key" aria-label={`${copyText} ${tableCode}`}>
          <span id="room-code" className="font-mono select-all">
            {tableCode}
          </span>
          <span aria-live="polite">{copyLabel}</span>
        </button>
        <div className="phase-box" data-urgent={urgent}>
          <div className="phase-info">
            <strong>{myTurn ? "À vous de jouer" : PHASE_LABELS[snapshot.phase]}</strong>
            <span>{myTurn ? "Choisissez une action" : phaseSubtitle}</span>
          </div>
          {timed && (
            <>
              <time role="timer" aria-label={`${secondsLeft} secondes restantes`}>
                {formatTime(secondsLeft)}
              </time>
              <div className="time-track" aria-hidden="true">
                <div style={{ transform: `scaleX(${Math.min(1, timerPct / 100)})` }} />
              </div>
            </>
          )}
        </div>

        <div className="play-actions">
          <SoundButton />
          <button
            onClick={() => {
              if (
                (snapshot.phase === "playing" || snapshot.phase === "dealer") &&
                me?.bet &&
                !window.confirm("Quitter maintenant abandonne les jetons engagés. Quitter la table ?")
              )
                return;
              onLeave();
            }}
            className="leave"
          >
            Quitter
          </button>
        </div>
        <button
          className="roster-toggle"
          aria-expanded={showPlayers}
          onClick={() => setShowPlayers(!showPlayers)}
        >
          {showPlayers ? "Masquer" : `Joueurs (${players.length})`}
        </button>
      </div>

      <div className={`roster ${showPlayers ? "expanded" : ""}`}>
        <p className="text-center text-xs text-neutral-300">
          Manche {snapshot.round + (snapshot.phase === "betting" ? 1 : 0)} · Sabot de{" "}
          {snapshot.shoeRemaining} cartes
        </p>
        {/* Total du croupier : carte visible seule tant que la cachée est secrète */}
        {snapshot.dealerCards.length > 0 && (
          <div className="rounded-xl border border-neutral-700 bg-black/50 px-3 py-2 backdrop-blur">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-neutral-100">Croupier</span>
              <span
                className={`font-bold tabular-nums ${
                  dealerHand.total > 21
                    ? "text-red-400"
                    : dealerHand.total === 21
                      ? "text-amber-300"
                      : "text-neutral-200"
                }`}
              >
                {dealerHand.total}
                {dealerHand.soft && dealerHand.total <= 21 && (
                  <span className="ml-1 text-[9px] font-normal text-neutral-400">souple</span>
                )}
              </span>
            </div>
            <div className="mt-0.5 text-[10px] text-neutral-400">
              {snapshot.dealerHoleHidden ? "carte visible uniquement" : "main complète révélée"}
            </div>
          </div>
        )}
        {players.map((p) => {
          const hand = p.cards.length > 0 ? handValue(p.cards) : null;
          const isActive = p.id === snapshot.activePlayerId;
          return (
            <div
              key={p.id}
              className={`rounded-xl border px-3 py-2 backdrop-blur transition-all duration-300 ${
                isActive
                  ? "scale-[1.03] border-amber-400 bg-amber-500/10 shadow-[0_0_16px_rgba(251,191,36,0.25)]"
                  : "border-neutral-800 bg-black/50"
              } ${!p.connected ? "opacity-50" : ""}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ background: seatColor(p.id) }}
                  />
                  <span className="truncate text-sm font-medium text-neutral-100">
                    {p.name}
                    {p.id === selfId ? " (vous)" : ""}
                  </span>
                </span>
                {isActive && (
                  <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-amber-300" />
                )}
                {!p.connected && <span className="shrink-0 text-[10px] text-red-400">absent</span>}
              </div>
              <div className="mt-1 flex items-center justify-between text-xs text-neutral-400">
                <span className="tabular-nums">{p.chips} jetons</span>
                {hand && (
                  <span
                    title={hand.soft ? "Main souple" : "Total de la main"}
                    className={`font-bold tabular-nums ${
                      hand.total > 21
                        ? "text-red-400"
                        : hand.total === 21
                          ? "text-amber-300"
                          : "text-neutral-200"
                    }`}
                  >
                    {hand.total}
                    {hand.soft && hand.total <= 21 && (
                      <span className="ml-1 hidden text-[9px] font-normal text-neutral-400 sm:inline">
                        souple
                      </span>
                    )}
                  </span>
                )}
              </div>
              <div className="mt-0.5 flex items-center justify-between gap-2 text-xs">
                {p.bet > 0 ? (
                  <span className="flex items-center gap-1 text-amber-300">
                    <ChipIcon className="h-3 w-3" />
                    <span className="tabular-nums">{p.bet}</span>
                  </span>
                ) : (
                  <span />
                )}
                {p.result && p.result !== "sitting_out" && (
                  <span className={`font-semibold ${resultColor(p.result, p.payout)}`}>
                    {RESULT_LABELS[p.result as PlayerResult]}
                    {p.payout !== 0 && ` (${p.payout > 0 ? "+" : ""}${p.payout})`}
                  </span>
                )}
              </div>
              {/* Résultats des paris annexes */}
              {(p.sideOutcomes.pair !== "" || p.sideOutcomes.dealerBust !== "") && (
                <div className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-[11px]">
                  {p.sideOutcomes.pair !== "" && (
                    <span
                      className={p.sideOutcomes.pair === "lose" ? "text-red-400" : "text-emerald-400"}
                    >
                      {p.sideOutcomes.pair === "lose"
                        ? "Paire perdue"
                        : PAIR_TIER_LABELS[p.sideOutcomes.pair]}
                    </span>
                  )}
                  {p.sideOutcomes.dealerBust !== "" && (
                    <span
                      className={
                        p.sideOutcomes.dealerBust === "win" ? "text-emerald-400" : "text-red-400"
                      }
                    >
                      Bust croupier {p.sideOutcomes.dealerBust === "win" ? "gagné" : "perdu"}
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Bandeau de résultat local */}
      {snapshot.phase === "settlement" && me && me.result && me.result !== "sitting_out" && (
        <div className="round-card absolute left-1/2 top-[46%] w-max max-w-full -translate-x-1/2">
          <div
            className="hud-pop rounded-2xl border border-amber-900/50 bg-black/85 px-5 py-2 text-center backdrop-blur"
            role="status"
          >
            <ReactionLine net={net} round={snapshot.round} />
            <div className="flex items-center justify-center gap-3">
              <strong className="text-lg">
                {me.sidePayout !== 0 ? "Bilan net" : RESULT_LABELS[me.result as PlayerResult]}
              </strong>
              <strong className={`text-xl ${resultColor(me.result, net)}`}>
                {net > 0 ? "+" : ""}
                {net} jetons
              </strong>
            </div>
            {me.sidePayout !== 0 && (
              <div className="text-xs text-neutral-300">
                Main {me.payout > 0 ? "+" : ""}
                {me.payout} · Paris annexes {me.sidePayout > 0 ? "+" : ""}
                {me.sidePayout}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Barre basse : actions du joueur local */}
      <div
        data-betting={snapshot.phase === "betting"}
        className={`controls pointer-events-auto mx-auto w-full max-w-2xl rounded-2xl border bg-black/70 px-4 py-3 backdrop-blur transition-all duration-300 ${
          myTurn ? "border-amber-400 shadow-[0_0_30px_rgba(251,191,36,0.25)]" : "border-amber-900/40"
        }`}
      >
        {me ? (
          <>
            <div
              className={
                snapshot.phase === "betting"
                  ? "hidden"
                  : "mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2"
              }
            >
              {/* Identité */}
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full" style={{ background: seatColor(selfId) }} />
                <span className="max-w-36 truncate text-sm font-medium text-neutral-100">
                  {me.name}
                </span>
                {myTurn && (
                  <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                    À vous
                  </span>
                )}
              </div>

              <div className="round-stats">
                <Balance title="Solde" amount={me.chips} refillAt={me.refillAt} />
                {me.bet > 0 && <Balance title="Mise" amount={me.bet} />}
                {myCards.length > 0 && <HandBadge total={myHand.total} soft={myHand.soft} />}
              </div>
            </div>

            {snapshot.phase === "betting" && (
              <>
                <BetControls me={me} onBet={onBet} />
                <SideBetControls me={me} onSideBet={onSideBet} />
              </>
            )}

            {snapshot.phase === "playing" &&
              (myTurn ? (
                <div className="flex gap-2">
                  <ActionButton onClick={() => onAction("hit")} variant="amber">
                    Tirer
                  </ActionButton>
                  <ActionButton onClick={() => onAction("stand")} variant="emerald">
                    Rester
                  </ActionButton>
                  <ActionButton
                    onClick={() => onAction("double")}
                    variant="violet"
                    disabled={!canDouble}
                  >
                    Doubler
                  </ActionButton>
                </div>
              ) : (
                <p className="text-center text-sm text-neutral-400">
                  {me.sittingOut
                    ? "Vous êtes hors de cette manche."
                    : activePlayer
                      ? `Tour de ${activePlayer.name}…`
                      : "Distribution…"}
                </p>
              ))}

            {(snapshot.phase === "dealer" || snapshot.phase === "settlement") && (
              <p className="text-center text-sm text-neutral-400">
                {snapshot.phase === "dealer"
                  ? "Le croupier révèle et tire…"
                  : "Manche terminée — retour aux mises dans un instant."}
              </p>
            )}
          </>
        ) : (
          <p className="text-center text-sm text-neutral-400">Connexion à la table…</p>
        )}
      </div>
    </div>
  );
}





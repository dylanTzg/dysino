import { tr } from "../i18n";
import { formatChips } from "../formatChips";
import { BlackjackShowdown } from "./Showdown";
import { invitation } from "../net/client";
import { useDealerHand } from "./useDealerHand";
import { SoundButton, ReactionLine, useSuspenseSound } from "./Showtime";
import { Refill } from "./Wallet";
import "./hud.css";
import { chipValues, vipChips } from "../chipValues";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  DEFAULT_CONFIG,
  avatarColor,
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
import { assignSeats } from "../scene/layout";

const copyText = "Copier le lien";

interface Props {
  snapshot: ClientState;
  selfId: string;
  tableCode: string;
  onFollow: (target: string, amount: number) => void;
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
      title={soft ? tr("Main souple (as compté 11)") : tr("Total de la main")}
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
        <span className="text-[8px] uppercase leading-tight text-neutral-400">{tr("souple")}</span>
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
      className={`min-w-28 flex-1 rounded-xl py-3 font-semibold shadow-lg transition hover:brightness-110 active:scale-95 disabled:cursor-not-allowed disabled:bg-neutral-700 disabled:text-neutral-400 disabled:shadow-none ${VARIANT_CLASSES[variant]}`}
    >
      {children}
    </button>
  );
}

const BET_CHIPS = chipValues.filter((chip) => chip.value >= DEFAULT_CONFIG.minBet).reverse();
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
        {formatChips(amount)}
      </strong>
      <Refill at={refillAt} chips={amount} />
    </div>
  );
}

function BetControls({ me, players, minBet, onBet: onMain, onFollow }: Pick<Props, "onBet" | "onFollow"> & {
  me: ClientPlayer;
  players: ClientPlayer[];
  minBet: number;
}) {
  const [selected, select] = useState(me.follow?.target ?? "");
  const others = players.filter(p => p.id !== me.id && p.connected);
  const owner = others.find(p => p.id === selected);
  const cancelled = !!selected && !owner;
  const sideTotal = me.sideBets.pair + me.sideBets.dealerBust;
  const reserved = selected ? me.bet : (me.follow?.amount ?? 0);
  const cap = cancelled ? 0 : Math.max(0, me.chips - sideTotal - reserved);
  const bet = selected ? (me.follow?.amount ?? 0) : me.bet;
  const chips = minBet > DEFAULT_CONFIG.minBet ? vipChips : BET_CHIPS;
  const onBet = (amount: number) => {
    if (!selected) onMain(amount);
    else if (owner) onFollow(owner.id, amount);
  };
  const followers = others.filter(p => p.follow?.target === me.id);

  if (me.chips < minBet) {
    return (
      <p className="text-center text-sm text-red-300"> {tr("Solde de")} {formatChips(me.chips)} {tr("jetons · Mise minimale")} {minBet}{" "}
        <Refill at={me.refillAt} chips={me.chips} />
      </p>
    );
  }

  return (
    <>
    {(others.length > 0 || selected) && (
      <div className="follow-bet">
        <div className="hand-options" role="group" aria-label={tr("Choisir la main")}>
          <button type="button" aria-pressed={!selected} onClick={() => select("")}> {tr("Ma main ·")} {formatChips(me.bet)} ◉
          </button>
          {others.map(p => (
            <button type="button" key={p.id} aria-pressed={selected === p.id}
              disabled={!!me.follow && me.follow.target !== p.id}
              onClick={() => select(p.id)}> {tr("Avec")} {p.name} · {p.bet ? formatChips(p.bet) + " ◉" : tr("en attente")}
            </button>
          ))}
        </div>
        <span role="status">
          {cancelled ? tr("Joueur absent. Choisissez une autre main.")
            : owner && !owner.bet ? tr("En attente de sa mise. Sans mise de sa part, aucun débit.")
            : owner ? tr("Votre ami joue la main. Après un split, vous suivez la première.")
            : followers.length && !me.bet ? tr("Misez sur Ma main pour jouer ensemble.")
            : tr("Choisissez un ami pour miser sur sa main.")}
          {followers.length > 0 && <b> · {followers.map(p=>p.name).join(", ")} {tr("sur votre main")}</b>}
        </span>
        {me.follow && <button onClick={() => { onFollow(me.follow!.target, 0); select(""); }} aria-label={tr("Annuler le suivi")}>
          {me.follow.name} · {formatChips(me.follow.amount)} ◉ ×
        </button>}
      </div>
    )}
    <div className="wager">
      <Balance title={selected ? tr("Sur sa main") : tr("Votre mise")} amount={bet} />
      <Balance title={tr("Votre solde")} amount={me.chips} refillAt={me.refillAt} />
      <div className="chip-row" role="group" aria-label={tr("Ajouter à la mise")}>
        {chips.map(({ value, color }) => (
          <button
            key={value}
            className="token"
            style={{ backgroundColor: color }}
            onClick={() => onBet(bet + value)}
            disabled={bet + value > cap || bet + value < minBet}
            title={`${tr("Ajouter")} ${value} ${tr("jetons")}`}
            aria-label={`${tr("Ajouter")} ${value} ${tr("jetons")}`}
          >
            <span className={value >= 1000 ? "four-digit" : undefined}>{value}</span>
          </button>
        ))}
      </div>
      <div className="bet-shortcuts">
        <button onClick={() => onBet(0)} disabled={bet === 0}> {tr("Effacer")} </button>
        <button
          onClick={() => onBet(cap)}
          disabled={bet >= cap || cap < minBet}
          title={`${tr("Miser")} ${formatChips(cap)} ${tr("jetons")}`}
        >
          Max
        </button>
      </div>
      <p className="bet-feedback" role="status">
        {bet > 0 ? (
          <>
            <span aria-hidden="true">✓ </span>
            {owner ? (owner.bet ? tr("Mise sur la main de ") : tr("Mise réservée pour ")) + owner.name : bet === cap ? tr("Mise de tout le solde disponible") : tr("Mise enregistrée")}
            <span className="sr-only"> {tr("de")} {bet} {tr("jetons")}</span>
          </>
        ) : (
          <> {tr("Mise minimale de")} {minBet} {tr("jetons ·")} {formatChips(cap)} {tr("jetons disponibles")} </>
        )}
      </p>
    </div>
    </>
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
      title: tr("Paire"),
      desc: tr("Vos 2 premières cartes ont le même rang (ex. deux 8)."),
      pays: tr("rapporte 5:1 à 25:1"),
    },
    {
      kind: "dealerBust",
      title: tr("Bust croupier"),
      desc: tr("Le croupier dépasse 21 à la fin de la manche."),
      pays: tr("rapporte 2:1"),
    },
  ];

  return (
    <div className="side-bets">
      <button
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between text-xs text-neutral-400 transition hover:text-amber-300"
      >
        <span> {tr("Paris annexes")} {total > 0 && (
            <span className="ml-1 font-semibold text-amber-300">
              {total}
              <span className="hidden sm:inline"> {tr("jetons")}</span>
            </span>
          )}
        </span>
        <span className="text-sm">{open ? "−" : "+"}</span>
      </button>

      {open && (
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {disabled && (
            <p className="text-xs text-neutral-300 sm:col-span-2"> {tr("Placez d'abord une mise principale pour activer les paris annexes.")} </p>
          )}
          {rows.map(({ kind, title, desc, pays }) => {
            const stake = kind === "pair" ? me.sideBets.pair : me.sideBets.dealerBust;
            const other = kind === "pair" ? me.sideBets.dealerBust : me.sideBets.pair;
            const cap = Math.max(0, Math.min(DEFAULT_CONFIG.sideBetMax, me.chips - me.bet - other - (me.follow?.amount ?? 0)));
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
                  <span className="text-xs text-neutral-300">{tr("Mise :")}</span>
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
                    > {tr("Retirer")} </button>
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
  onFollow,
  onSideBet,
  onAction,
  onLeave,
}: Props) {
  const me = snapshot.players[selfId];
  const players = useMemo(() => {
    const others = Object.values(snapshot.players).filter(p => p.id !== selfId);
    return me ? [me, ...others] : others;
  }, [snapshot.players, selfId, me]);
  const seats = useMemo(
    () =>
      assignSeats(
        players.map((p) => p.id),
        selfId,
      ),
    [players, selfId],
  );
  const seatColor = (id: string): string => {
    const appearanceSeat = snapshot.players[id]?.seat ?? seats.get(id) ?? 0;
    return avatarColor(appearanceSeat);
  };

  const myActiveHand = me
    ? me.hands[me.activeHand] ?? me.hands[0]
    : undefined;
  const myCards = myActiveHand?.cards ?? [];
  const myTotalBet = me?.hands.reduce((total, hand) => total + hand.bet, 0) ?? 0;
  const myTurn =
    snapshot.phase === "playing" &&
    snapshot.activePlayerId === selfId &&
    !!me &&
    !!myActiveHand &&
    !myActiveHand.stood &&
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
      await navigator.clipboard.writeText(invitation());
      setCopyLabel(tr("Lien copié"));
    } catch {
      return void window.prompt(tr("Copie ce lien pour tes amis"), invitation());
    }
    setTimeout(() => setCopyLabel(copyText), 2200);
  };

  const net = me ? me.payout + me.sidePayout + (me.follow?.payout ?? 0) : 0;
  const dealerHand = useDealerHand(snapshot);
  const canDouble =
    myTurn &&
    !!myActiveHand &&
    myCards.length === 2 &&
    (me?.chips ?? 0) >= myActiveHand.bet;
  const hasPair =
    myTurn &&
    !!me &&
    !!myActiveHand &&
    me.hands.length === 1 &&
    myCards.length === 2 &&
    myCards[0]!.rank === myCards[1]!.rank;
  const canSplit=hasPair && me.chips>=myActiveHand.bet;
  const activePlayer = snapshot.players[snapshot.activePlayerId];
  const followedHand = me?.follow && snapshot.players[me.follow.target]?.hands[0];

  const phaseSubtitle =
    snapshot.phase === "betting"
      ? me?.bet || me?.follow
        ? tr("Distribution dans")
        : tr("Choisissez vos jetons")
      : snapshot.phase === "playing"
        ? activePlayer
          ? `${tr("Tour de")} ${activePlayer.name}${activePlayer.hands.length > 1 ? ` ${tr("(main")} ${activePlayer.activeHand + 1})` : ""}`
          : tr("Distribution…")
        : snapshot.phase === "dealer"
          ? tr("Le croupier joue")
          : tr("Paiement des gains");

  return (
    <div
      data-full={players.length === DEFAULT_CONFIG.maxPlayers}
      className="game-hud z-40 pointer-events-none absolute inset-0 flex flex-col justify-between p-3 sm:p-4"
    >
      <BlackjackShowdown table={snapshot} self={selfId} urgent={myTurn && urgent}/>
      {/* Barre haute */}
      <div className="hud-top">
        <button onClick={copyCode} className="room-key" aria-label={`${tr(copyText)} ${tableCode}`}>
          <span id="room-code" className="font-mono select-all">
            {tableCode}
          </span>
          <span aria-live="polite">{tr(copyLabel)}</span>
        </button>
        <div className="phase-box" data-urgent={urgent}>
          <div className="phase-info">
            <strong>{myTurn ? (me.hands.length > 1 ? `${tr("À vous · M")}${me.activeHand + 1}` : tr("À vous de jouer")) : tr(PHASE_LABELS[snapshot.phase])}</strong>
            <span>{myTurn ? tr("Choisissez une action") : phaseSubtitle}</span>
          </div>
          {timed && (
            <>
              <time role="timer" aria-label={`${secondsLeft} ${tr("secondes restantes")}`}>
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
                (myTotalBet > 0 || me?.follow) &&
                !window.confirm(me?.follow
                  ? tr("Vos mises seront réglées à la fin de la manche. Votre solde restant est disponible immédiatement. Quitter la table ?")
                  : tr("Quitter maintenant abandonne les jetons engagés. Quitter la table ?"))
              )
                return;
              onLeave();
            }}
            className="leave"
          > {tr("Quitter")} </button>
        </div>
        <button
          className="roster-toggle"
          aria-expanded={showPlayers}
          onClick={() => setShowPlayers(!showPlayers)}
        >
          {showPlayers ? tr("Masquer") : `${tr("Joueurs (")}${players.length})`}
        </button>
      </div>

      <div className={`roster ${showPlayers ? "expanded" : ""}`}>
        <p className="text-center text-xs text-neutral-300"> {tr("Manche")} {snapshot.round + (snapshot.phase === "betting" ? 1 : 0)} {tr("· Sabot de")}{" "}
          {snapshot.shoeRemaining} {tr("cartes")} </p>
        {/* Total du croupier : carte visible seule tant que la cachée est secrète */}
        {snapshot.dealerCards.length > 0 && (
          <div className="rounded-xl border border-neutral-700 bg-black/50 px-3 py-2 backdrop-blur">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-neutral-100">{tr("Croupier")}</span>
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
                  <span className="ml-1 text-[9px] font-normal text-neutral-400">{tr("souple")}</span>
                )}
              </span>
            </div>
            <div className="mt-0.5 text-[10px] text-neutral-400">
              {snapshot.dealerHoleHidden ? tr("carte visible uniquement") : tr("main complète révélée")}
            </div>
          </div>
        )}
        {players.map((p) => {
          const hand = p.hands.length === 1 && p.hands[0]!.cards.length > 0
            ? handValue(p.hands[0]!.cards)
            : null;
          const isActive = p.id === snapshot.activePlayerId;
          return (
            <div
              key={p.id}
              data-self={p.id === selfId}
              aria-current={isActive ? "true" : undefined}
              className={`rounded-xl border px-3 py-2 backdrop-blur transition-all duration-300 ${
                isActive
                  ? "scale-[1.03] border-amber-300 bg-amber-500/20 ring-2 ring-amber-300/70 shadow-[0_0_24px_rgba(251,191,36,0.4)]"
                  : "border-neutral-800 bg-black/50"
              } ${!p.connected ? "opacity-50" : ""}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ background: seatColor(p.id) }}
                  />
                  {p.id === selfId && <strong className="self-tag">{tr("Vous")}</strong>}
                  <span className="truncate text-sm font-medium text-neutral-100">{p.name}</span>
                </span>
                {isActive && (
                  <span className="shrink-0 rounded bg-amber-300 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-black"> {tr("À JOUER")}{p.hands.length > 1 ? ` ${tr("· M")}${p.activeHand + 1}` : ""}
                  </span>
                )}
                {!p.connected && <span className="shrink-0 text-[10px] text-red-400">{tr("absent")}</span>}
              </div>
              {p.follow && <div className="truncate text-xs text-amber-200">↗ {formatChips(p.follow.amount)} {tr("◉ sur")} {p.follow.name}</div>}
              <div className="mt-1 flex items-center justify-between text-xs text-neutral-400">
                <span className="roster-balance tabular-nums">
                  {p.id === selfId ? tr("Votre solde") : tr("Solde")} · {formatChips(p.chips)} {tr("jetons")} </span>
                {hand && (
                  <span
                    title={hand.soft ? tr("Main souple") : tr("Total de la main")}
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
                      <span className="ml-1 hidden text-[9px] font-normal text-neutral-400 sm:inline"> {tr("souple")} </span>
                    )}
                  </span>
                )}
              </div>
              <div className="mt-1 grid gap-1">
                {p.hands.map((currentHand, handIndex) => {
                  const value = handValue(currentHand.cards);
                  const handActive =
                    isActive && p.hands.length > 1 && p.activeHand === handIndex;
                  if (
                    currentHand.result === "sitting_out" ||
                    (currentHand.bet <= 0 && currentHand.cards.length === 0 && !currentHand.result)
                  ) {
                    return null;
                  }
                  return (
                    <div
                      key={handIndex}
                      className={`flex items-center justify-between gap-2 rounded px-1 py-0.5 text-xs ${
                        handActive ? "bg-amber-500/15 text-amber-200" : "text-neutral-400"
                      }`}
                    >
                      <span className="flex items-center gap-1 text-amber-300">
                        {p.hands.length > 1 && (
                          <span className="text-[9px] font-bold text-neutral-400">
                            M{handIndex + 1}
                          </span>
                        )}
                        <ChipIcon className="h-3 w-3" />
                        <span className="tabular-nums">{formatChips(currentHand.bet)}</span>
                        {p.hands.length > 1 && currentHand.cards.length > 0 && (
                          <span
                            className={`ml-1 font-bold tabular-nums ${
                              value.total > 21
                                ? "text-red-400"
                                : value.total === 21
                                  ? "text-amber-300"
                                  : "text-neutral-200"
                            }`}
                          >
                            {value.total}
                          </span>
                        )}
                      </span>
                      {currentHand.result && (
                        <span
                          className={`text-right font-semibold ${resultColor(currentHand.result, currentHand.payout)}`}
                        >
                          {tr(RESULT_LABELS[currentHand.result as PlayerResult])}
                          {currentHand.payout !== 0 &&
                            ` (${currentHand.payout > 0 ? "+" : ""}${currentHand.payout})`}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
              {/* Résultats des paris annexes */}
              {(p.sideOutcomes.pair !== "" || p.sideOutcomes.dealerBust !== "") && (
                <div className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-[11px]">
                  {p.sideOutcomes.pair !== "" && (
                    <span
                      className={p.sideOutcomes.pair === "lose" ? "text-red-400" : "text-emerald-400"}
                    >
                      {p.sideOutcomes.pair === "lose"
                        ? tr("Paire perdue")
                        : tr(PAIR_TIER_LABELS[p.sideOutcomes.pair])}
                    </span>
                  )}
                  {p.sideOutcomes.dealerBust !== "" && (
                    <span
                      className={
                        p.sideOutcomes.dealerBust === "win" ? "text-emerald-400" : "text-red-400"
                      }
                    > {tr("Bust croupier")} {p.sideOutcomes.dealerBust === "win" ? tr("gagné") : tr("perdu")}
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Barre basse : actions du joueur local */}
      <div
        data-split={!!me && me.hands.length > 1}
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
                  <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300"> {tr("À vous")} </span>
                )}
              </div>

              <div className="round-stats flex-wrap">
                <Balance title={tr("Votre solde")} amount={me.chips} refillAt={me.refillAt} />
                {myTotalBet > 0 && (
                  <Balance title={me.hands.length > 1 ? tr("Mises") : tr("Mise")} amount={myTotalBet} />
                )}
                {me.hands.map((hand, index) => {
                  if (hand.cards.length === 0) return null;
                  const value = handValue(hand.cards);
                  const active = myTurn && me.activeHand === index;
                  return (
                    <div
                      key={index}
                      className={`flex items-center gap-1 rounded-full ${
                        active ? "p-0.5 ring-2 ring-amber-300" : ""
                      }`}
                    >
                      {me.hands.length > 1 && (
                        <span className="text-[10px] font-bold text-neutral-400">M{index + 1}</span>
                      )}
                      <HandBadge total={value.total} soft={value.soft} />
                    </div>
                  );
                })}
              </div>
            </div>

            {me.follow && snapshot.phase !== "betting" && snapshot.phase !== "settlement" && (
              <div className="follow-live">↗ {formatChips(me.follow.amount)} {tr("◉ sur")} {me.follow.name} {tr("· Main 1")} {followedHand?.cards.map((card,i) => <b key={i}>{card.rank}</b>)}
                {followedHand && <strong>Total {handValue(followedHand.cards).total}</strong>}
              </div>
            )}
            {snapshot.phase === "betting" && (
              <>
                <BetControls me={me} players={players} minBet={snapshot.minBet??DEFAULT_CONFIG.minBet} onBet={onBet} onFollow={onFollow} />
                <SideBetControls me={me} onSideBet={onSideBet} />
              </>
            )}

            {snapshot.phase === "playing" &&
              (myTurn ? (
                <div className="turn-actions flex flex-wrap gap-2" data-pair={hasPair} data-ready={canSplit}>
                  <ActionButton onClick={() => onAction("hit")} variant="amber"> {tr("Tirer")} </ActionButton>
                  <ActionButton onClick={() => onAction("stand")} variant="emerald"> {tr("Rester")} </ActionButton>
                  <ActionButton
                    onClick={() => onAction("double")}
                    variant="violet"
                    disabled={!canDouble}
                  > {tr("Doubler")} </ActionButton>
                  <ActionButton
                    onClick={() => onAction("split")}
                    variant="violet"
                    disabled={!canSplit}
                  >
                    {hasPair ? <span className="split-offer">Split<small>{canSplit?"+ "+myActiveHand.bet+" ◉":tr("Manque ")+(myActiveHand.bet-me.chips)+" ◉"}</small></span>:"Split"}
                  </ActionButton>
                </div>
              ) : (
                <p className="text-center text-sm text-neutral-400">
                  {me.sittingOut && !me.follow
                    ? tr("Vous êtes hors de cette manche.")
                    : activePlayer
                      ? `${tr("Tour de")} ${activePlayer.name}${activePlayer.hands.length > 1 ? ` ${tr("(main")} ${activePlayer.activeHand + 1})` : ""}…`
                      : tr("Distribution…")}
                </p>
              ))}

            {/* Bandeau de résultat local */}
            {snapshot.phase === "settlement" && me && me.result && (me.result !== "sitting_out" || me.follow) && (
              <div className="round-card">
                <div
                  className="hud-pop text-center"
                  role="status"
                >
                  <ReactionLine net={net} round={snapshot.round} />
                  <div className="flex items-center justify-center gap-3">
                    <strong className="text-lg">
                      {me.follow || me.sidePayout !== 0 || me.hands.length > 1
                        ? tr("Bilan net")
                        : tr(RESULT_LABELS[me.result as PlayerResult])}
                    </strong>
                    <strong className={`text-xl ${resultColor(me.result, net)}`}>
                      {net > 0 ? "+" : ""}
                      {net} {tr("jetons")} </strong>
                  </div>
                  {me.hands.length > 1 && (
                    <div className="mt-1 flex flex-wrap justify-center gap-x-3 gap-y-1 text-xs">
                      {me.hands.map((hand, index) => (
                        <span key={index} className={resultColor(hand.result, hand.payout)}> {tr("Main")} {index + 1} · {hand.result ? tr(RESULT_LABELS[hand.result]) : tr("En attente")}
                          {hand.payout !== 0 && ` (${hand.payout > 0 ? "+" : ""}${hand.payout})`}
                        </span>
                      ))}
                    </div>
                  )}
                  {me.follow && <div className="text-xs text-amber-200">
                    {me.follow.name} {tr("· M1 ·")} {formatChips(me.follow.amount)} {tr("misés ·")} {me.follow.payout > 0 ? "+" : ""}{me.follow.payout} net
                    {!me.sittingOut && !me.sidePayout && <span> {tr("· Vos mains")} {me.payout > 0 ? "+" : ""}{me.payout}</span>}
                  </div>}
                  {me.sidePayout !== 0 && (
                    <div className="text-xs text-neutral-300">
                      {me.hands.length > 1 ? tr("Mains") : tr("Main")} {me.payout > 0 ? "+" : ""}
                      {me.payout} {tr("· Paris annexes")} {me.sidePayout > 0 ? "+" : ""}
                      {me.sidePayout}
                    </div>
                  )}
                </div>
              </div>
            )}

            {(snapshot.phase === "dealer" || (snapshot.phase === "settlement" && me.sittingOut && !me.follow)) && (
              <p className="text-center text-sm text-neutral-400">
                {snapshot.phase === "dealer"
                  ? tr("Le croupier révèle et tire…")
                  : tr("Manche terminée — retour aux mises dans un instant.")}
              </p>
            )}
          </>
        ) : (
          <p className="text-center text-sm text-neutral-400">{tr("Connexion à la table…")}</p>
        )}
      </div>
    </div>
  );
}

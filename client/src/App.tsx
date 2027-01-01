import { tr, useLanguage } from "./i18n";
import { Component, lazy, Suspense, useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { useGameRoom } from "./net/useGameRoom";
import { createPortal } from "react-dom";
import { setMusicScene, sfx, unlockAudio, type MusicScene } from "./net/sfx";
import HomeScreen from "./ui/HomeScreen";
import Roulette from "./ui/Roulette";
import SceneCut from "./ui/SceneCut";
import Hud from "./ui/Hud";
import Social from "./ui/Social";
import { MusicControls } from "./ui/Showtime";

import {useHall} from "./net/useHall";
const CasinoHall=lazy(()=>import("./scene/CasinoHall"));
const RouletteCanvas=lazy(()=>import("./scene/RouletteCanvas"));
const GameCanvas = lazy(() => import("./scene/GameCanvas"));

/**
 * Filet de sécurité : si la scène 3D plante, on affiche l'erreur au lieu
 * d'un écran noir (et un bouton pour recharger).
 */
class SceneErrorBoundary extends Component<{ children: ReactNode }, { error: string | null }> {
  state: { error: string | null } = { error: null };

  static getDerivedStateFromError(err: unknown) {
    return { error: err instanceof Error ? `${err.message}\n${err.stack ?? ""}` : String(err) };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex h-full flex-col items-center justify-center gap-3 overflow-auto bg-[#05050a] p-6 text-center">
          <p className="font-semibold text-red-400">{tr("La scène 3D a rencontré une erreur")}</p>
          <pre className="max-w-2xl overflow-auto rounded-lg bg-black/60 p-3 text-left text-xs whitespace-pre-wrap text-neutral-300">
            {this.state.error}
          </pre>
          <button
            onClick={() => window.location.reload()}
            className="rounded-lg bg-amber-500 px-4 py-2 font-semibold text-black transition hover:bg-amber-400"
          > {tr("Recharger")} </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <>
      <MusicControls />
      <AppContent />
    </>
  );
}

function AppContent() {
  useLanguage();
  const game = useGameRoom();
  const hall=useHall(game);
  const invitationCode=game.tableCode;
  const prevRef = useRef<{ phase: string; cards: number; bet: number; hidden: boolean } | null>(null);
  const musicScene: MusicScene =
    game.status === "joined"
      ? game.roulette
        ? "roulette"
        : "blackjack"
      : hall.room
        ? "hall"
        : "lobby";
  const musicPhase = game.roulette?.phase ?? game.snapshot?.phase ?? "";

  // Change de progression et d'intensité selon l'écran et la phase de jeu.
  useEffect(() => {
    setMusicScene(musicScene, musicPhase);
  }, [musicScene, musicPhase]);

  // Débloque les effets et la musique au premier geste utilisateur.
  useEffect(() => {
    const onFirstGesture = () => {
      unlockAudio();
      window.removeEventListener("pointerdown", onFirstGesture);
      window.removeEventListener("keydown", onFirstGesture);
    };
    window.addEventListener("pointerdown", onFirstGesture);
    window.addEventListener("keydown", onFirstGesture);
    return () => {
      window.removeEventListener("pointerdown", onFirstGesture);
      window.removeEventListener("keydown", onFirstGesture);
    };
  }, []);

  // Sons pilotés par les changements d'état serveur.
  useEffect(() => {
    const snap = game.snapshot;
    if (!snap) return;
    const self = snap.players[game.selfId];
    const totalCards =
      Object.values(snap.players).reduce(
        (count, player) => count + player.hands.reduce((n, hand) => n + hand.cards.length, 0),
        0,
      ) + snap.dealerCards.length;
    const selfBet = self?.hands.reduce((total, hand) => total + hand.bet, self.follow?.amount ?? 0) ?? 0;
    const prev = prevRef.current;
    if (prev) {
      if (snap.phase === "dealer" && prev.hidden && !snap.dealerHoleHidden) sfx.flip();
      else {
        const cardsDealt = Math.min(4, totalCards - prev.cards);
        for (let index = 0; index < cardsDealt; index++) sfx.card(index * 0.075);
      }
      if (selfBet > prev.bet) sfx.chip();
      if (snap.phase === "settlement" && prev.phase !== "settlement" && self) {
        if (self.payout + self.sidePayout + (self.follow?.payout ?? 0) > 0) sfx.win();
        else if (self.payout + self.sidePayout + (self.follow?.payout ?? 0) < 0) sfx.lose();
        else if (selfBet > 0) sfx.push();
      }
    }
    prevRef.current = { phase: snap.phase, cards: totalCards, bet: selfBet, hidden: snap.dealerHoleHidden };
  }, [game.snapshot, game.selfId]);

  const table = game.roulette ?? game.snapshot;
  const player = table?.players[game.selfId];
  const place = game.status === "joined"
    ? player && (game.roulette ? "roulette" : "blackjack")
    : hall.chessRoomId ? "chess" : hall.party ? "party" : hall.me?.club ? "club"
    : hall.me && hall.profile && "hall";
  return <>
    <Social room={game.room ?? hall.room} player={player}>
      <Screen game={game} hall={hall} invitationCode={invitationCode}/>
    </Social>
    {place && <SceneCut key={place} place={place}/>}
  </>
}
function Screen({game,hall,invitationCode}:{game:ReturnType<typeof useGameRoom>;hall:ReturnType<typeof useHall>;invitationCode:string}){
  if (game.status !== "joined") {
    if(hall.room)return <SceneErrorBoundary><Suspense fallback={<div className="grid h-full place-items-center text-amber-100">{tr("Entrée dans le casino…")}</div>}><CasinoHall hall={hall} connecting={game.status==="connecting"}/></Suspense></SceneErrorBoundary>
    return (
      <HomeScreen status={hall.busy?"connecting":game.status} error={hall.error??game.error} onEnter={hall.enter} />
    );
  }

  // Spectateur = aucune place assise à la table. Le drapeau `watching` ne suffit
  // pas : une session reconnectée ou transitoire peut le laisser à false, ce qui
  // laissait l'utilisateur devant la table 3D sans aucun moyen de revenir au salon.
  const table = game.roulette ?? game.snapshot;
  const seated = !!table?.players?.[game.selfId];
  if (game.watching || (table && !seated)) {
    return <SpectatorView game={game} table={table} />;
  }
  if (game.roulette) {
    return (
      <Roulette
        table={game.roulette}
        code={invitationCode}
        selfId={game.selfId}
        leave={game.leave}
        send={game.sendRoulette}
      />
    );
  }

  if (!game.snapshot) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 bg-black text-neutral-400">
        <p>{tr("Synchronisation de la table…")}</p>
        <LeaveButton onClick={game.leave} label={tr("Retour au salon")} />
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-black" onContextMenu={event=>event.preventDefault()}>
      <SceneErrorBoundary>
        <Suspense
          fallback={
            <div role="status" className="grid h-full place-items-center bg-[#041513] text-amber-100"> {tr("Chargement de la table 3D…")} </div>
          }
        >
          <GameCanvas snapshot={game.snapshot} selfId={game.selfId} />
        </Suspense>
      </SceneErrorBoundary>
      <Hud
        snapshot={game.snapshot}
        selfId={game.selfId}
        tableCode={invitationCode}
        onBet={game.sendBet}
        onFollow={game.sendFollow}
        onSideBet={game.sendSideBet}
        onAction={game.sendAction}
        onLeave={game.leave}
      />
    </div>
  );
}

/** Styles en ligne : le bouton de sortie reste visible même si une feuille de style manque. */
const leaveButtonStyle: CSSProperties = {
  pointerEvents: "auto",
  background: "rgba(0,0,0,.92)",
  color: "#fcd34d",
  border: "1px solid rgba(252,211,77,.45)",
  borderRadius: 12,
  padding: "12px 20px",
  fontWeight: 600,
  fontSize: 15,
  cursor: "pointer",
};

function LeaveButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button onClick={onClick} style={leaveButtonStyle}>
      {label}
    </button>
  );
}

type GameTable = ReturnType<typeof useGameRoom>["roulette"] | ReturnType<typeof useGameRoom>["snapshot"];

/** Écran spectateur : la table 3D plus une issue toujours visible vers le salon. */
function SpectatorView({ game, table }: { game: ReturnType<typeof useGameRoom>; table: GameTable }) {
  const leave = game.leave;
  // Échap quitte aussi : filet de sécurité si le bouton n'est pas visible.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") leave();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [leave]);
  const count = table?.players ? Object.keys(table.players).length : 0;
  return (
    <div className="relative h-full w-full">
      <SceneErrorBoundary>
        <Suspense fallback={null}>
          {game.roulette ? (
            <RouletteCanvas table={game.roulette} selfId={game.selfId} />
          ) : (
            game.snapshot && <GameCanvas snapshot={game.snapshot} selfId={game.selfId} />
          )}
        </Suspense>
      </SceneErrorBoundary>
      {createPortal(
        <div
          style={{
            position: "fixed",
            top: "calc(env(safe-area-inset-top, 0px) + 12px)",
            right: "calc(env(safe-area-inset-right, 0px) + 12px)",
            display: "flex",
            alignItems: "center",
            gap: 8,
            zIndex: 2000,
            pointerEvents: "none",
          }}
        >
          <span className="rounded-full bg-black/80 px-3 py-2 text-xs text-amber-100"> {tr("Spectateur ·")} {count} {tr("joueur")}{count === 1 ? "" : "s"}
          </span>
          <LeaveButton onClick={leave} label={tr("Quitter")} />
        </div>,
        document.body
      )}
    </div>
  );
}

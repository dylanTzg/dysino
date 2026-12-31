import { Component, lazy, Suspense, useEffect, useRef, type ReactNode } from "react";
import { useGameRoom } from "./net/useGameRoom";
import { setMusicScene, sfx, unlockAudio, type MusicScene } from "./net/sfx";
import HomeScreen from "./ui/HomeScreen";
import Roulette from "./ui/Roulette";
import SceneCut from "./ui/SceneCut";
import Hud from "./ui/Hud";
import Social from "./ui/Social";
import { MusicControls } from "./ui/Showtime";

import {useHall} from "./net/useHall";
const CasinoHall=lazy(()=>import("./scene/CasinoHall"));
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
          <p className="font-semibold text-red-400">La scène 3D a rencontré une erreur</p>
          <pre className="max-w-2xl overflow-auto rounded-lg bg-black/60 p-3 text-left text-xs whitespace-pre-wrap text-neutral-300">
            {this.state.error}
          </pre>
          <button
            onClick={() => window.location.reload()}
            className="rounded-lg bg-amber-500 px-4 py-2 font-semibold text-black transition hover:bg-amber-400"
          >
            Recharger
          </button>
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
  const game = useGameRoom();
  const hall=useHall(game);
  const invitationCode=hall.room?.roomId??game.tableCode;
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
      if (totalCards > prev.cards) sfx.card();
      if (snap.phase === "dealer" && prev.hidden && !snap.dealerHoleHidden) sfx.flip();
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
    if(hall.room)return <SceneErrorBoundary><Suspense fallback={<div className="grid h-full place-items-center text-amber-100">Entrée dans le casino…</div>}><CasinoHall hall={hall} connecting={game.status==="connecting"}/></Suspense></SceneErrorBoundary>
    return (
      <HomeScreen status={hall.busy?"connecting":game.status} error={hall.error??game.error} onCreate={name=>void hall.enter(name)} onJoin={(code,name)=>void hall.enter(name,code)} />
    );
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
      <div className="flex h-full items-center justify-center bg-black text-neutral-400">
        Synchronisation de la table…
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-black" onContextMenu={event=>event.preventDefault()}>
      <SceneErrorBoundary>
        <Suspense
          fallback={
            <div role="status" className="grid h-full place-items-center bg-[#041513] text-amber-100">
              Chargement de la table 3D…
            </div>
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

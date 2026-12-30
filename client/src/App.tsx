import { Component, lazy, Suspense, useEffect, useRef, type ReactNode } from "react";
import { useGameRoom } from "./net/useGameRoom";
import { sfx, unlockAudio } from "./net/sfx";
import HomeScreen from "./ui/HomeScreen";
import Roulette from "./ui/Roulette";
import Hud from "./ui/Hud";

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
  const game = useGameRoom();
  const hall=useHall(game);
  const invitationCode=hall.room?.roomId??game.tableCode;
  const prevRef = useRef<{ phase: string; cards: number; bet: number } | null>(null);

  // Débloque l'audio au premier geste utilisateur.
  useEffect(() => {
    const onFirstPointer = () => unlockAudio();
    window.addEventListener("pointerdown", onFirstPointer, { once: true });
    return () => window.removeEventListener("pointerdown", onFirstPointer);
  }, []);

  // Sons pilotés par les changements d'état serveur.
  useEffect(() => {
    const snap = game.snapshot;
    if (!snap) return;
    const self = snap.players[game.selfId];
    const totalCards =
      Object.values(snap.players).reduce((n, p) => n + p.cards.length, 0) + snap.dealerCards.length;
    const prev = prevRef.current;
    if (prev) {
      if (totalCards > prev.cards) sfx.card();
      if (snap.phase === "dealer" && prev.phase !== "dealer") sfx.flip();
      if ((self?.bet ?? 0) > prev.bet) sfx.chip();
      if (snap.phase === "settlement" && prev.phase !== "settlement" && self) {
        if (self.payout + self.sidePayout > 0) sfx.win();
        else if (self.payout + self.sidePayout < 0) sfx.lose();
        else if (self.bet > 0) sfx.push();
      }
    }
    prevRef.current = { phase: snap.phase, cards: totalCards, bet: self?.bet ?? 0 };
  }, [game.snapshot, game.selfId]);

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
    <div className="relative h-full w-full overflow-hidden bg-black">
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
        onSideBet={game.sendSideBet}
        onAction={game.sendAction}
        onLeave={game.leave}
      />
    </div>
  );
}



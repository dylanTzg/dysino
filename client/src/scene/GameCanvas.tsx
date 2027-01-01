import { tr } from "../i18n";
import {Studio} from "./Studio";
import { useDealerHand } from "../ui/useDealerHand";
import { reactionFor } from "./Character";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useThree } from "@react-three/fiber";
import { ContactShadows, OrbitControls, PerformanceMonitor } from "@react-three/drei";
import type { ClientState } from "@blackjack/shared";
import { handValue, VIP_BLACKJACK_MIN } from "@blackjack/shared";
import Table from "./Table";
import TableDetails from "./TableDetails";
import Ambiance from "./Ambiance";
import Dealer from "./Dealer";
import DealerZone from "./DealerZone";
import PlayerSeat from "./PlayerSeat";
import PlayerAvatar from "./PlayerAvatar";
import { WinBurst } from "./Particles";
import Effects from "./Effects";
import RightClickGuard from "./RightClickGuard";
import VictoryCamera from "./VictoryCamera";
import { assignSeats } from "./layout";

interface Props {
  snapshot: ClientState;
  selfId: string;
}


/**
 * Caméra adaptative : en portrait (mobile, fenêtre étroite), le champ
 * horizontal rétrécit et la table débordait de l'écran — on recule et on
 * ouvre le FOV pour que tout tienne dans le cadre.
 */
function ResponsiveCamera() {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const aspect = size.width / size.height;
    if (aspect < 1.1) {
      cam.fov = THREE.MathUtils.clamp(2 * Math.atan(0.292 / aspect) * 180 / Math.PI, 58, 76);
      cam.position.set(0, 10.5, 14.5);
    } else {
      cam.fov = 40;
      cam.position.set(0, 7.2, 9.8);
    }
    cam.updateProjectionMatrix();
  }, [camera, size]);
  return null;
}

export default function GameCanvas({ snapshot, selfId }: Props) {
  const [degraded, setDegraded] = useState(false);
  const vip = snapshot.minBet === VIP_BLACKJACK_MIN;

  const players = useMemo(() => Object.values(snapshot.players), [snapshot.players]);
  const seats = useMemo(
    () =>
      assignSeats(
        players.map((p) => p.id),
        selfId,
      ),
    [players, selfId],
  );
  const me = snapshot.players[selfId];
  const dealerHand = useDealerHand(snapshot);

  // Gerbe de particules dorées sur un gain local.
  const [burst, setBurst] = useState(0);
  const lastResultRef = useRef("");
  useEffect(() => {
    if (!me?.result) return;
    const key = `${snapshot.round}-${me.result}`;
    if (me.payout + me.sidePayout + (me.follow?.payout ?? 0) > 0 && lastResultRef.current !== key) {
      setBurst((b) => b + 1);
    }
    lastResultRef.current = key;
  }, [me?.result, me?.payout, me?.sidePayout, me?.follow?.payout, snapshot.round]);

  const burstPosition: [number, number, number] = [0, 1.08, 1.6];

  /** Réaction du croupier, dérivée de l'état public de la table. */
  const dealerMessage = useMemo(() => {
    switch (snapshot.phase) {
      case "betting":
        return tr("Placez vos mises !");
      case "playing": {
        const active = snapshot.players[snapshot.activePlayerId];
        return active ? `${tr("À toi,")} ${active.name} !` : tr("Distribution…");
      }
      case "dealer":
        return tr("Même ma moustache tremble…");
      default: {
        const dealerTotal = handValue(snapshot.dealerCards).total;
        if (snapshot.dealerCards.length === 2 && dealerTotal === 21) {
          return tr("Blackjack pour la maison !");
        }
        if (dealerTotal > 21) return tr("J’ai glissé sur le 21 !");
        const anyBlackjack = Object.values(snapshot.players).some((p) =>
          p.hands.some((hand) => hand.result === "blackjack"),
        );
        if (anyBlackjack) return tr("21 ! Chapeau bas !");
        const mine = snapshot.players[selfId];
        const mineBet = mine?.hands.reduce((total, hand) => total + hand.bet, 0) ?? 0;
        if (!mine || (!mineBet && !mine.follow)) return tr("Les jeux sont faits !");
        const net = mine.payout + mine.sidePayout + (mine.follow?.payout ?? 0);
        if (net > 0) return tr("Bien joué !");
        if (net < 0) return tr("La maison gagne.");
        if (mine.follow || mine.sidePayout || mine.hands.length > 1) return tr("Pile à l’équilibre !");
        return tr("Égalité, mise remboursée.");
      }
    }
  }, [snapshot, selfId]);

  return (
    <Canvas
      shadows="percentage"
      flat
      dpr={degraded ? 1 : [1, 1.75]}
      camera={{ position: [0, 7.2, 9.8], fov: 40, near: 0.1, far: 60 }}
      gl={{ powerPreference: "high-performance", antialias: true }}
      onCreated={(state) => {
        state.camera.lookAt(0, 1.0, -1.0);
        state.gl.toneMappingExposure = 1.05;
      }}
    >
      <RightClickGuard />
      <color attach="background" args={["#140e24"]} />
      <fog attach="fog" args={["#1a1230", 24, 55]} />

      {/*
       * Éclairage « cartoon » : beaucoup de lumière d'appoint plate pour que
       * tout le décor soit lisible, pas seulement le centre de la table.
       */}
      <ambientLight intensity={0.3} />
      <hemisphereLight args={["#ffe8c0", "#2a1f3d", 0.4]} />
      <spotLight
        position={[0, 7.8, 1.6]}
        angle={0.55}
        penumbra={0.45}
        intensity={320}
        distance={22}
        decay={2}
        color="#ffe3b3"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
      />
      {/* Lampes de salle chaudes aux quatre coins */}
      <pointLight position={[-7, 4.5, 2]} intensity={30} color="#ffcf9e" distance={22} decay={2} />
      <pointLight position={[7, 4.5, 2]} intensity={30} color="#ffcf9e" distance={22} decay={2} />
      <pointLight position={[-7, 4.5, -6]} intensity={25} color="#ffcf9e" distance={22} decay={2} />
      <pointLight position={[7, 4.5, -6]} intensity={25} color="#ffcf9e" distance={22} decay={2} />
      {/* Appoints colorés façon néon */}
      <pointLight position={[-5, 3.5, -6]} intensity={25} color="#ff4fd8" distance={14} decay={2} />
      <pointLight position={[5, 3.5, -6]} intensity={20} color="#4fd8ff" distance={14} decay={2} />

      <Studio power={.23}/>

      {/* Décor */}
      <Ambiance title={vip?"BLACKJACK VIP":undefined}/>
      <Table vip={vip}/>
      <TableDetails />

      {/* Croupier personnage + ses cartes et son sabot */}
      <Dealer
        reaction={
          snapshot.phase === "settlement"
            ? reactionFor(-players.reduce((sum, p) => sum + p.payout + p.sidePayout + (p.follow?.payout ?? 0), 0))
            : undefined
        }
        cardCount={snapshot.dealerCards.length}
        phase={snapshot.phase}
        message={dealerMessage}
        total={dealerHand.total}
        soft={dealerHand.soft}
        showTotal={snapshot.dealerCards.length > 0}
      />
      <DealerZone hidden={snapshot.dealerHoleHidden} cards={snapshot.dealerCards} />

      {/* Joueurs : place sur le tapis + avatar assis */}
      {players.map((p) => {
        const seat = seats.get(p.id);
        if (seat === undefined) return null;
        const isActive = snapshot.activePlayerId === p.id;
        const totalBet = p.hands.reduce((total, hand) => total + hand.bet, 0);
        return (
          <group key={p.id}>
            <PlayerSeat
              player={p}
              vip={vip}
              seatIndex={seat}
              selfId={selfId}
              isActive={isActive}
              followers={players.filter(other => other.follow?.target === p.id && other.follow.amount > 0)
                .sort((a, b) => a.seat - b.seat)}
            />
            <PlayerAvatar playerId={p.id} outfit={p.skin} extra={p.extra}
              reaction={
                !totalBet && !p.follow
                  ? undefined
                  : snapshot.phase === "settlement"
                    ? reactionFor(p.payout + p.sidePayout + (p.follow?.payout ?? 0))
                    : snapshot.phase === "dealer"
                      ? "wait"
                      : undefined
              }
              seatIndex={seat}
              appearanceSeat={p.seat}
              showName={p.id !== selfId}
              isActive={isActive}
              turnMarker
              connected={p.connected}
              name={p.name}
            />
          </group>
        );
      })}

      {/* Gerbe de particules dorées sur un gain local */}
      <WinBurst trigger={burst} position={burstPosition} />

      {/* Ombres de contact douces sous la table */}
      <ContactShadows
        position={[0, 0.02, 0]}
        opacity={0.4}
        scale={14}
        blur={2.6}
        far={3.2}
        resolution={256}
        color="#000000"
      />

      {/* Plan rapproché cinématique sur les gagnants pendant le règlement */}
      <VictoryCamera snapshot={snapshot} selfId={selfId} seats={seats} />

      <ResponsiveCamera />
      {/*
       * Caméra fixe par défaut ; orbite limitée en azimut et en hauteur pour
       * conserver un cadrage présentable (pas de vue dans le noir derrière le décor).
       */}
      <OrbitControls
        makeDefault
        mouseButtons={{ LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: undefined }}
        enablePan={false}
        minDistance={7}
        maxDistance={15}
        minPolarAngle={0.8}
        maxPolarAngle={1.18}
        minAzimuthAngle={-0.55}
        maxAzimuthAngle={0.55}
        target={[0, 1.0, -1.0]}
      />

      <Effects degraded={degraded} />
      {/* Dégradation automatique (mobile / GPU faible) : dpr, SSAO, réflexion, verre */}
      <PerformanceMonitor onDecline={() => setDegraded(true)} flipflops={3} />
    </Canvas>
  );
}

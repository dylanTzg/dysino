import { useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { avatarColor } from "@blackjack/shared";
import { avatarTransform } from "./layout";
import Character, { type Reaction } from "./Character";
import {useGesture} from "../ui/Social";
import { NameLabel } from "./SceneBadges";

interface Props {
  playerId:string;
  outfit?: string;
  extra?: string;
  seatIndex: number;
  appearanceSeat?: number;
  reaction?: Reaction;
  isActive: boolean;
  /** Réservé au joueur dont c'est le tour au blackjack. */
  turnMarker?: boolean;
  connected: boolean;
  name: string;
  placement?: ReturnType<typeof avatarTransform>;
  showName?: boolean;
}

export default function PlayerAvatar({playerId,
  outfit,
  extra,
  seatIndex,
  appearanceSeat,
  isActive,
  turnMarker = false,
  connected,
  name,
  placement,
  showName = true,
  reaction,
}: Props) {
  const gesture=useGesture(playerId);
  const torso = useRef<THREE.Group>(null);
  const ring = useRef<THREE.Mesh>(null);
  const activeRing = useRef<THREE.Mesh>(null);
  const marker = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const reduced = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const { position, rotationY } = placement ?? avatarTransform(seatIndex);
  const shirt = avatarColor(appearanceSeat ?? seatIndex);
  const showTurnMarker = isActive && turnMarker;
  const shortScreen = useThree(({size}) => size.height <= 580);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime + seatIndex;
    const blend = Math.min(1, delta * 4);
    if (torso.current) {
      const lean = connected ? (isActive ? 0.18 : 0.035) : 0.24;
      torso.current.rotation.x += (lean - torso.current.rotation.x) * blend;
      torso.current.scale.y = 1 + Math.sin(t * 1.6) * 0.012;
    }
    if (head.current) {
      const gaze = isActive ? 0 : Math.sin(t * 0.75) * 0.24;
      head.current.rotation.y += (gaze - head.current.rotation.y) * blend;
      head.current.rotation.x = connected ? 0.05 + Math.sin(t * 2) * 0.037 : 0.39;
    }
    if (ring.current) {
      const material = ring.current.material as THREE.MeshStandardMaterial;
      material.emissiveIntensity = isActive && !reduced ? 1.4 + Math.sin(t * 5) * 0.5 : isActive ? 1.2 : 0.05;
      material.opacity = isActive ? 0.95 : 0.3;
    }
    if (activeRing.current) {
      const pulse = reduced ? 1 : 1 + Math.sin(t * 6) * 0.09;
      activeRing.current.scale.setScalar(pulse);
      const material = activeRing.current.material as THREE.MeshBasicMaterial;
      material.opacity = reduced ? 0.9 : 0.7 + Math.sin(t * 6) * 0.2;
    }
    if (marker.current) {
      marker.current.position.y = 2.85 + (reduced ? 0 : Math.sin(t * 4) * 0.08);
    }
  });

  return (
    <group position={position} rotation-y={rotationY}>
      <mesh ref={ring} position={[0, 0.02, 0]} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.34, 0.42, 32]} />
        <meshStandardMaterial
          color={isActive ? "#d4af37" : "#6b5b36"}
          emissive={isActive ? "#d4af37" : "#000000"}
          emissiveIntensity={0.05}
          transparent
          opacity={0.3}
          side={THREE.DoubleSide}
        />
      </mesh>

      {showTurnMarker && (
        <>
          <mesh ref={activeRing} position={[0, 0.025, 0]} rotation-x={-Math.PI / 2}>
            <ringGeometry args={[0.5, 0.6, 48]} />
            <meshBasicMaterial
              color="#d4af37"
              transparent
              opacity={0.85}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
          <group ref={marker} position={[0, 2.85, 0]}>
            <mesh rotation-z={Math.PI}>
              <coneGeometry args={[0.15, 0.32, 4]} />
              <meshBasicMaterial color="#d4af37" />
            </mesh>
          </group>
          <pointLight position={[0, 2.4, 0]} color="#d4af37" intensity={18} distance={4} decay={2} />
        </>
      )}

      <group>
        <mesh position={[0, 0.02, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.2, 0.24, 0.04, 20]} />
          <meshStandardMaterial color="#3a3a44" metalness={0.6} roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.24, 0]} castShadow>
          <cylinderGeometry args={[0.046, 0.046, 0.49, 12]} />
          <meshStandardMaterial color="#5a5a66" metalness={0.7} roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.535, 0]} castShadow>
          <cylinderGeometry args={[0.31, 0.29, 0.115, 20]} />
          <meshStandardMaterial color="#8e2f3c" roughness={0.6} />
        </mesh>
      </group>
      <Character
        gesture={gesture}
        outfit={outfit}
        extra={extra}
        reaction={reaction}
        seat={seatIndex}
        profileSeat={appearanceSeat}
        leanRef={torso}
        headRef={head}
      />
      {showName && !(turnMarker && seatIndex === 0 && shortScreen) && (
        <NameLabel
          position={[0, 2.49, 0]}
          name={name}
          active={isActive}
          connected={connected}
          color={shirt}
        />
      )}
    </group>
  );
}

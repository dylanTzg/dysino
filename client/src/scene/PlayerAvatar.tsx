import { useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { AVATAR_SHIRT_COLORS, avatarTransform } from "./layout";
import Character, { type Reaction } from "./Character";
import { NameLabel } from "./SceneBadges";

interface Props {
 outfit?:string;extra?:string;
  seatIndex: number;
  reaction?: Reaction;
  isActive: boolean;

  connected: boolean;
  name: string;
  placement?: ReturnType<typeof avatarTransform>;
  showName?: boolean;
}

export default function PlayerAvatar({outfit,extra,
  seatIndex,
  isActive,
  connected,
  name,
  placement,
  showName = true,
  reaction,
}: Props) {
  const torso = useRef<THREE.Group>(null);
  const ring = useRef<THREE.Mesh>(null);
  const { position, rotationY } = placement ?? avatarTransform(seatIndex);

  const shirt = AVATAR_SHIRT_COLORS[seatIndex % AVATAR_SHIRT_COLORS.length]!;
  const head = useRef<THREE.Group>(null);
  useFrame((state, delta) => {
    const t = state.clock.elapsedTime + seatIndex;
    const blend = Math.min(1, delta * 4);
    if (torso.current) {
      const lean = connected ? (isActive ? 0.135 : 0.035) : 0.24;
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
      material.emissiveIntensity = isActive ? 1.2 + Math.sin(t * 5) * 0.5 : 0.15;
    }
  });

  return (
    <group position={position} rotation-y={rotationY}>
      {/* Anneau d'activité au sol */}
      <mesh ref={ring} position={[0, 0.02, 0]} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.34, 0.42, 32]} />
        <meshStandardMaterial
          color="#d4af37"
          emissive="#d4af37"
          emissiveIntensity={0.15}
          transparent
          opacity={0.95}
          side={THREE.DoubleSide}
        />
      </mesh>

      <group>
        {/* Tabouret */}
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
      <Character outfit={outfit} extra={extra} reaction={reaction} seat={seatIndex} leanRef={torso} headRef={head} />
      {showName && (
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



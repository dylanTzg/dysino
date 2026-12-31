import { Canvas } from "@react-three/fiber";
import { useRef } from "react";
import type { Group } from "three";
import type { Emote } from "@blackjack/shared";
import Character from "./Character";

export interface Appearance {
  seat: number;
  skin?: string;
  extra?: string;
}

export default function ReactionPortrait({
  player,
  gesture,
  hidden,
}: {
  player: Appearance;
  gesture?: Emote;
  hidden: boolean;
}) {
  const head = useRef<Group>(null),
    body = useRef<Group>(null);
  return (
    <div className="reaction-portrait" aria-hidden="true" data-hidden={hidden}>
      <Canvas
        frameloop={hidden ? "demand" : "always"}
        dpr={[1, 1.5]}
        camera={{ position: [0, 1.41, 3.35], rotation: [0, 0, 0], fov: 30 }}
      >
        <hemisphereLight intensity={2} groundColor="#f9ae89" />
        <directionalLight position={[2, 4, 4]} intensity={2.2} />
        <directionalLight position={[-2, 2, -3]} intensity={3} color="#ffc06a" />
        <Character
          headRef={head}
          leanRef={body}
          seat={player.seat}
          outfit={player.skin}
          extra={player.extra}
          gesture={gesture}
          portrait
        />
      </Canvas>
    </div>
  );
}

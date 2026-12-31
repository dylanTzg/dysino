import { useLayoutEffect, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import type { ClientState } from "@blackjack/shared";
import { avatarTransform } from "./layout";

interface Props {
  snapshot: ClientState;
  selfId: string;
  seats: Map<string, number>;
}

const { smoothstep, lerp } = THREE.MathUtils;

// Coupe franche sous le volet d'encre, puis petit travelling en contre-plongée.
// La caméra d'orbite retrouve sa position exacte même si la manche est interrompue.
export default function VictoryCamera({ snapshot, selfId, seats }: Props) {
  const cam = useThree(s => s.camera) as THREE.PerspectiveCamera;
  const controls = useThree(s => s.controls) as { enabled: boolean } | null;
  const size = useThree(s => s.size);
  const shot = useRef<((elapsed: number) => void) | null>(null);
  const me = snapshot.players[selfId];
  const won = snapshot.phase === "settlement" && !!me &&
    me.payout + me.sidePayout + (me.follow?.payout ?? 0) > 0;
  const seat = seats.get(selfId);
  const round = snapshot.round;
  const played = useRef<number | null>(null);

  useLayoutEffect(() => {
    if (!won || !controls || seat === undefined || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (played.current === round) return;
    const origin = cam.position.clone();
    const rotation = cam.quaternion.clone();
    const fov = cam.fov;
    const enabled = controls.enabled;
    const avatar = new THREE.Vector3(...avatarTransform(seat).position);
    const forward = avatar.clone().negate().normalize();
    const side = new THREE.Vector3(-forward.z, 0, forward.x);
    const target = avatar.clone();
    const portrait = size.width < size.height;
    const start = performance.now();
    controls.enabled = false;
    const restore = () => {
      if (!shot.current) return;
      shot.current = null;
      cam.position.copy(origin);
      cam.quaternion.copy(rotation);
      cam.fov = fov;
      cam.updateProjectionMatrix();
      controls.enabled = enabled;
      document.body.classList.remove("victory-shot");
    };
    shot.current = now => {
      const t = (now - start) / 1000;
      if (t >= 2.64) {
        played.current = round;
        restore();
        return;
      }
      if (t < .45) {
        cam.fov = fov - 3 * smoothstep(t, .12, .45);
      } else {
        document.body.classList.add("victory-shot");
        const punch = 1 - Math.pow(1 - smoothstep(t, .45, .81), 2);
        const drift = smoothstep(t, .83, 2.64);
        cam.position.copy(avatar)
          .addScaledVector(forward, (portrait ? 3.65 : 3.1) - .36 * punch)
          .addScaledVector(side, .76 - drift * .55);
        cam.position.y = 1.33 + .23 * punch - .11 * drift;
        target.copy(avatar).addScaledVector(side, portrait ? .23 : .54);
        target.y = portrait ? 1.5 : 1.64;
        cam.lookAt(target);
        cam.rotateZ(lerp(-.15, -.045, drift) + .09 * (1 - punch));
        cam.fov = (portrait ? 57 : 43) - 5 * punch - 2 * drift;
      }
      cam.updateProjectionMatrix();
    };
    return restore;
  }, [cam, controls, seat, round, won, size.width, size.height]);

  // Après les contrôles d'orbite, avant la projection des étiquettes.
  useFrame(() => shot.current?.(performance.now()), -.5);
  return null;
}

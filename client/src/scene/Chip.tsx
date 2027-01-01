import { useMemo, useEffect } from "react";
import { chipTextures } from "./chipTextures";

interface Props {
  color: string;
  label: string;
  position?: [number, number, number];
  rotationY?: number;
}

/** Jeton de casino : tranche rayée + dessus à pastilles et valeur centrale. */
export default function Chip({ color, label, position = [0, 0, 0], rotationY = 0 }: Props) {
  const { top, side, reusable } = useMemo(() => chipTextures(color, label), [color, label]);
  useEffect(() => () => {
    if (!reusable) {
      top.dispose();
      side.dispose();
    }
  }, [top, side, reusable]);
  return (
    <mesh position={position} rotation-y={rotationY} castShadow receiveShadow>
      <cylinderGeometry args={[0.14, 0.14, 0.032, 32]} />
      <meshStandardMaterial attach="material-0" map={side} roughness={0.4} metalness={0.05} />
      <meshBasicMaterial attach="material-1" map={top} toneMapped={false} />
      <meshStandardMaterial attach="material-2" map={top} roughness={0.35} metalness={0.05} />
    </mesh>
  );
}

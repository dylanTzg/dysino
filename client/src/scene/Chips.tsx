import { useLayoutEffect, useRef } from "react";
import * as THREE from "three";
import gsap from "gsap";
import Chip from "./Chip";

import { chipValues } from "../chipValues";

function breakdown(amount: number): { color: string; label: string }[] {
  const chips: { color: string; label: string }[] = [];
  let rest = amount;
  for (const d of chipValues) {
    while (rest >= d.value && chips.length < 8) {
      chips.push({ color: d.color, label: String(d.value) });
      rest -= d.value;
    }
  }
  if (chips.length === 0 && amount > 0) {
    const d = chipValues[chipValues.length - 1]!;
    chips.push({ color: d.color, label: String(d.value) });
  }
  return chips;
}

interface Props {
  amount: number;
  position: [number, number, number];
}

/** Pile de jetons représentant la mise, avec chute en rebond (GSAP). */
export default function BetChips({ amount, position }: Props) {
  const group = useRef<THREE.Group>(null);
  const chips = breakdown(amount);
  const count = chips.length;

  useLayoutEffect(() => {
    const g = group.current;
    if (!g || count === 0) return;
    const tweens = g.children.map((chip, i) =>
      gsap.fromTo(
        chip.position,
        { y: 0.018 + i * 0.034 + 0.4 },
        { y: 0.018 + i * 0.034, duration: 0.45, delay: i * 0.06, ease: "bounce.out" },
      ),
    );
    return () => tweens.forEach((t) => t.kill());
  }, [count]);

  if (count === 0) return null;

  return (
    <group ref={group} position={position} scale={1.42}>
      {chips.map((chip, i) => (
        <Chip
          key={i}
          color={chip.color}
          label={chip.label}
          position={[0, 0.018 + i * 0.034, 0]}
          rotationY={Math.PI / 2}
        />
      ))}
    </group>
  );
}

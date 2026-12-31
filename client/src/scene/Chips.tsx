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
  const previous = useRef<string[]>([]);
  useLayoutEffect(() => () => { previous.current = []; }, []);

  useLayoutEffect(() => {
    const g = group.current;
    const old = previous.current;
    previous.current = chips.map(chip => chip.label);
    if (!g || !count || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const tl = gsap.timeline();
    let added = 0;
    g.children.forEach((chip,i) => {
      const y = .018 + i * .034;
      if (old[i] === chips[i]!.label) {
        chip.position.set(0,y,0);
        chip.rotation.set(0,Math.PI/2,0);
        return;
      }
      const at = added++ * .037;
      tl.fromTo(chip.position, { x:.17, y:y+.34, z:.23 },
        {x:0, z:0, duration:.23, ease:"power2.out"}, at)
        .to(chip.position,{y,duration:.23,ease:"power2.in"},at)
        .fromTo(chip.rotation,{x:.38,y:.1,z:-.15},
          {x:0,y:Math.PI/2,z:0,duration:.24,ease:"power1.out"},at)
        .to(chip.position,{y:y+.021,duration:.06,yoyo:true,repeat:1,ease:"sine.out"},at+.23);
    });
    return () => { tl.kill(); };
  }, [amount]);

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

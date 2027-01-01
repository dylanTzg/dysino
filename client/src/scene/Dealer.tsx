import { tr } from "../i18n";
﻿import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import ProjectedLabel from "./ProjectedLabel";
import Character, { type Reaction } from "./Character";
import gsap from "gsap";
import { DEALER_POS } from "./layout";
import { HandTotalLabel } from "./SceneBadges";

interface Props {
  reaction?: Reaction;
  /** Nombre de cartes du croupier : une hausse déclenche le geste de distribution. */
  cardCount: number;
  phase: string;
  /** Réaction affichée dans une bulle au-dessus du croupier. */
  message: string;
  /** Total de sa main visible, affiché au-dessus de sa tête. */
  total: number;
  soft: boolean;
  showTotal: boolean;
}

export default function Dealer({ reaction, cardCount, phase, message, total, soft, showTotal }: Props) {
  const torso = useRef<THREE.Group>(null);
  const wide = useThree(({ size }) => size.width >= 1.1 * size.height);
  const head = useRef<THREE.Group>(null);
  const armLeft = useRef<THREE.Group>(null);
  const prevCards = useRef(cardCount);
  const lean = useRef(0);
  const bubble = useRef<HTMLDivElement>(null);
  const [bubbleVisible, setBubbleVisible] = useState(false);

  // Bulle de réaction : apparition animée à chaque nouveau message,
  // disparition automatique après quelques secondes.
  useEffect(() => {
    if (!message) return;
    setBubbleVisible(true);
    if (bubble.current) {
      gsap.fromTo(
        bubble.current,
        { scale: 0.6, opacity: 0 },
        { scale: 1, opacity: 1, duration: 0.3, ease: "back.out(2)" },
      );
    }
    const id = setTimeout(() => setBubbleVisible(false), 3500);
    return () => clearTimeout(id);
  }, [message]);

  // Geste de distribution à chaque nouvelle carte — ample et théâtral.
  useEffect(() => {
    if (cardCount > prevCards.current && armLeft.current) {
      gsap
        .timeline()
        .fromTo(
          armLeft.current.rotation,
          { x: 0, z: 0 },
          { x: -1.35, z: 0.35, duration: 0.4, ease: "power2.out" },
        )
        .to(armLeft.current.rotation, {
          x: -0.4, z: -0.2, duration: 0.35, yoyo: true, repeat: 1, ease: "power2.inOut",
        })
        .to(armLeft.current.rotation, { x: 0, z: 0, duration: 0.3, ease: "power2.out" });
    }
    prevCards.current = cardCount;
  }, [cardCount]);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    // Respiration.
    if (torso.current) torso.current.scale.y = 1 + Math.sin(t * 1.6) * 0.012;
    // Tête : balancement lent, et hochement quand il joue.
    if (head.current) {
      const target = phase === "dealer" ? Math.sin(t * 3) * 0.12 : Math.sin(t * 0.5) * 0.18;
      head.current.rotation.y += (target - head.current.rotation.y) * Math.min(1, delta * 4);
    }
    // Penché vers la table pendant son tour.
    const targetLean = phase === "dealer" ? 0.18 : 0;
    lean.current += (targetLean - lean.current) * Math.min(1, delta * 3);
    if (torso.current) torso.current.rotation.x = lean.current;
    // Bras au repos : léger balancement.
    if (armLeft.current && phase !== "dealer") {
      armLeft.current.rotation.z = Math.sin(t * 1.2) * 0.04;
    }
  });

  return (
    <group position={DEALER_POS} scale={1.12}>
      {/* Total de sa main au-dessus de la tête (carte visible seule tant que
          la cachée n'est pas révélée côté serveur) */}
      {showTotal && (
        <HandTotalLabel
          position={[0, wide ? 2.73 : 2.88, 0]}
          total={total}
          soft={soft}
          label={tr("Croupier")}
        />
      )}

      {/* En paysage, le minuteur occupe la place au-dessus du total. */}
      {bubbleVisible && (
        <ProjectedLabel
          position={showTotal && wide ? [-2.1, 2.68, 0] : [0, showTotal ? 3.86 : 2.8, 0]}
          layer={30}
        >
          <div
            ref={bubble}
            className="dealer-bubble relative whitespace-nowrap rounded-2xl border border-amber-900/50 bg-black/85 px-4 py-2 text-sm font-medium text-amber-200 shadow-xl backdrop-blur"
          >
            {message}
            <div className="absolute -bottom-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border-b border-r border-amber-900/50 bg-black/85" />
          </div>
        </ProjectedLabel>
      )}
      <Character reaction={reaction} leanRef={torso} headRef={head} armRef={armLeft} />
    </group>
  );
}

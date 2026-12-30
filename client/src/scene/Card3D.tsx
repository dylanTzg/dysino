import { useLayoutEffect, useRef } from "react";
import * as THREE from "three";
import gsap from "gsap";
import type { Card } from "@blackjack/shared";
import { cardBackTexture, cardFaceTexture } from "./cardTextures";
import { SHOE_POS } from "./layout";

interface Props {
  card: Card | null;
  faceUp: boolean;
  position: [number, number, number];
  rotationY?: number;
  dealDelay?: number;
  scale?: number;
}

/**
 * Une carte 3D animée au GSAP :
 * - distribution : glisse depuis le sabot jusqu'à sa place ;
 * - retournement : pivote sur elle-même quand faceUp change ;
 * - réorganisation : glisse si sa position cible change (nouvelle carte dans la main).
 *
 * Géométrie locale : la face est sur +z ; rotation.x = -PI/2 la pose à plat
 * face visible, +PI/2 face cachée.
 */
export default function Card3D({
  card,
  faceUp,
  position,
  rotationY = 0,
  dealDelay = 0,
  scale = 1,
}: Props) {
  const outer = useRef<THREE.Group>(null);
  const inner = useRef<THREE.Group>(null);
  const skipFirstMove = useRef(true);
  const firstFlip = useRef(true);

  const face = card ? cardFaceTexture(card) : cardBackTexture();
  const back = cardBackTexture();

  // Distribution depuis le sabot (montage uniquement).
  useLayoutEffect(() => {
    const group = outer.current;
    if (!group) return;
    group.position.set(SHOE_POS[0], SHOE_POS[1] + 0.35, SHOE_POS[2]);
    group.rotation.y = rotationY;
    const tween = gsap.to(group.position, {
      x: position[0],
      y: position[1],
      z: position[2],
      duration: 0.45,
      delay: dealDelay,
      ease: "power2.out",
    });
    return () => {
      tween.kill();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Déplacement vers une nouvelle position cible (hors montage initial).
  useLayoutEffect(() => {
    if (skipFirstMove.current) {
      skipFirstMove.current = false;
      return;
    }
    const group = outer.current;
    if (!group) return;
    const move = gsap.to(group.position, {
      x: position[0],
      y: position[1],
      z: position[2],
      duration: 0.35,
      ease: "power2.inOut",
      overwrite: "auto",
    });
    const rotate = gsap.to(group.rotation, {
      y: rotationY,
      duration: 0.35,
      ease: "power2.inOut",
      overwrite: "auto",
    });
    return () => {
      move.kill();
      rotate.kill();
    };
  }, [position[0], position[1], position[2], rotationY]);

  // Retournement de la carte.
  useLayoutEffect(() => {
    const flip = inner.current;
    if (!flip) return;
    const target = faceUp ? -Math.PI / 2 : Math.PI / 2;
    if (firstFlip.current) {
      firstFlip.current = false;
      flip.rotation.x = Math.PI / 2; // distribuée face cachée
      const tween = gsap.to(flip.rotation, {
        x: target,
        duration: 0.4,
        delay: dealDelay + 0.4,
        ease: "power2.inOut",
      });
      return () => {
        tween.kill();
      };
    }
    const tween = gsap
      .timeline()
      .to(flip.rotation, {
        x: target,
        duration: 0.72,
        ease: "power2.inOut",
        overwrite: "auto",
      })
      .to(flip.position, { y: 0.45, repeat: 1, yoyo: true, duration: 0.36, ease: "sine.out" }, 0);
    return () => {
      tween.kill();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [faceUp]);

  return (
    <group ref={outer} scale={scale}>
      <group ref={inner}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[0.6, 0.84, 0.012]} />
          {/* Tranche crème légèrement ombrée pour détacher la carte du tapis. */}
          <meshStandardMaterial attach="material-0" color="#cfc7b4" roughness={0.6} />
          <meshStandardMaterial attach="material-1" color="#cfc7b4" roughness={0.6} />
          <meshStandardMaterial attach="material-2" color="#cfc7b4" roughness={0.6} />
          <meshStandardMaterial attach="material-3" color="#cfc7b4" roughness={0.6} />
          {/* Face et dos non éclairés (meshBasicMaterial) : les cartes restent
              parfaitement lisibles quelle que soit la lumière et ne bavent
              plus dans le bloom (une surface blanche éclairée dépassait le
              seuil HDR et devenait une tache). */}
          <meshBasicMaterial attach="material-4" map={face} />
          <meshBasicMaterial attach="material-5" map={back} />
        </mesh>
      </group>
    </group>
  );
}

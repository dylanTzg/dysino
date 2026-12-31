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
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mounted = useRef(false);


  const face = card ? cardFaceTexture(card) : cardBackTexture();
  const back = cardBackTexture();

  // Une seule trajectoire par carte, y compris si un split décale la main.
  useLayoutEffect(() => {
    const group = outer.current;
    if (!group) return;
    const first = !mounted.current;
    if (reduced) {
      group.position.set(...position);
      group.rotation.y = rotationY;
      return;
    }
    const tl = gsap.timeline({ delay: first ? dealDelay : 0 });
    if (first) {
      group.position.set(SHOE_POS[0], SHOE_POS[1] + .23, SHOE_POS[2]);
      group.rotation.y = rotationY - .52;
      tl.to(group.position, { x:position[0], z:position[2], duration:.52, ease:"power2.out" },0)
        .to(group.position, { y:position[1]+.24, duration:.38, ease:"power1.in" },0)
        .to(group.position, { y:position[1], duration:.18, ease:"power2.in" },.38)
        .to(group.rotation, { y:rotationY+.04, duration:.44, ease:"power2.out" },0)
        .to(group.rotation, { y:rotationY, duration:.13, ease:"sine.out" },.44);
    } else {
      tl.to(group.position,{x:position[0],y:position[1],z:position[2],duration:.32,ease:"power2.inOut"},0)
        .to(group.rotation,{y:rotationY,duration:.32,ease:"power2.inOut"},0);
    }
    return () => { tl.kill(); };
  },[position[0],position[1],position[2],rotationY,reduced]);

  useLayoutEffect(() => {
    const flip = inner.current;
    if(!flip) return;
    const reveal = mounted.current;

    flip.rotation.x = Math.PI/2;
    flip.position.y = 0;
    if(!faceUp) return;
    if(reduced) {
      flip.rotation.x = -Math.PI/2;
      return;
    }
    const half = reveal ? .38 : .21;
    const tl = gsap.timeline({delay:reveal ? 0 : dealDelay+.13});
    tl.to(flip.position,{y:reveal ? .62 : .46,duration:half,ease:"sine.out"},0)
      .to(flip.rotation,{x:-Math.PI/2,duration:half*2,ease:"power1.inOut"},0)
      .to(flip.position,{y:0,duration:half,ease:"sine.in"},half);
    return () => { tl.kill(); };
  },[faceUp,reduced]);

  useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  },[]);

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

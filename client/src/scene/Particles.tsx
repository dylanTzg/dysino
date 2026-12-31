import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { Sparkles } from "@react-three/drei";

/** Poussière en suspension dans le faisceau lumineux (particules ambitieuses). */
export function DustParticles() {
  return (
    <Sparkles
      count={70}
      scale={[5, 3.5, 5]}
      position={[0, 2.6, 0]}
      size={2.2}
      speed={0.25}
      opacity={0.5}
      color="#ffe9c4"
      noise={0.4}
    />
  );
}

interface BurstProps {
  /** Incrémenté à chaque gain local pour déclencher une gerbe. */
  trigger: number;
  position: [number, number, number];
}

/** Gerbe de particules dorées avec gravité et fondu, déclenchée sur un gain. */
export function WinBurst({ trigger, position }: BurstProps) {
  const points = useRef<THREE.Points>(null);
  const velocities = useRef<THREE.Vector3[]>([]);
  const life = useRef(0);

  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(120 * 3), 3));
    return g;
  }, []);

  const material = useMemo(
    () =>
      new THREE.PointsMaterial({
        color: "#ffd76a",
        size: 0.09,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    [],
  );

  useEffect(() => {
    if (trigger <= 0 || !points.current) return;
    points.current.visible = true;
    life.current = 2.6;
    const pos = geometry.getAttribute("position") as THREE.BufferAttribute;
    velocities.current = [];
    for (let i = 0; i < pos.count; i++) {
      pos.setXYZ(i, 0, 0, 0);
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.6 + Math.random() * 3.0;
      velocities.current.push(
        new THREE.Vector3(
          Math.cos(angle) * speed * 0.7,
          3.0 + Math.random() * 3.2,
          Math.sin(angle) * speed * 0.7,
        ),
      );
    }
    pos.needsUpdate = true;
    material.opacity = 1;
  }, [trigger, geometry, material]);

  useFrame((_, delta) => {
    if (life.current <= 0 || !points.current) return;
    life.current -= delta;
    const pos = geometry.getAttribute("position") as THREE.BufferAttribute;
    velocities.current.forEach((v, i) => {
      v.y -= 4.5 * delta; // gravité
      pos.setXYZ(i, pos.getX(i) + v.x * delta, pos.getY(i) + v.y * delta, pos.getZ(i) + v.z * delta);
    });
    pos.needsUpdate = true;
    material.opacity = Math.max(0, life.current / 2.6);
    if (life.current <= 0) points.current.visible = false;
  });

  return <points ref={points} geometry={geometry} material={material} position={position} visible={false} />;
}

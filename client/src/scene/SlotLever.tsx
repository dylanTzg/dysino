import { tr } from "../i18n";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useRef, useState, useEffect, type PointerEvent } from "react";
import type { Group } from "three";
import { Studio } from "./Studio";
import { sfx } from "../net/sfx";

function Mechanism({ pull }: { pull: number }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => invalidate(), [invalidate, pull]);
  const arm = useRef<Group>(null);
  const progress = useRef(0),
    speed = useRef(0);
  useFrame((_, delta) => {
    // Le manche pivote autour de son axe. La boule avance vers le joueur à mi-course.
    const dt = Math.min(0.032, delta);
    if (pull > 0 || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      progress.current = pull;
      speed.current = 0;
    } else {
      speed.current += (-260 * progress.current - 23 * speed.current) * dt;
      progress.current += speed.current * dt;
      if (Math.abs(progress.current) + Math.abs(speed.current) > 0.002) invalidate();
      else progress.current = speed.current = 0;
    }
    arm.current!.rotation.x = Math.acos((1 - 2 * progress.current) * 0.9);
  });
  return (
    <>
      <Studio power={0.88} />
      <hemisphereLight args={["#fff6dd", "#74344c", 1.3]} />
      <directionalLight position={[-3, 5, 4]} intensity={3.5} />
      <pointLight position={[2, -1, 2]} color="#ff9461" intensity={6} />
      <group rotation-z={Math.PI / 2}>
        <mesh>
          <cylinderGeometry args={[0.45, 0.45, 1.56, 48]} />
          <meshStandardMaterial metalness={0.75} roughness={0.25} color="#ce8c3d" />
        </mesh>
        {[-1, 1].map((n) => (
          <mesh key={n} position-y={n * 0.53}>
            <cylinderGeometry args={[0.49, 0.49, 0.09, 48]} />
            <meshStandardMaterial metalness={0.7} roughness={0.22} color="#fff4ba" />
          </mesh>
        ))}
      </group>
      <group ref={arm} rotation-x={Math.acos(0.9)}>
        <mesh position-y={0.99}>
          <cylinderGeometry args={[0.111, 0.153, 1.59, 32]} />
          <meshStandardMaterial color="#eaf3ff" metalness={0.86} roughness={0.18} />
        </mesh>
        {[0.44, 1.3].map((y) => (
          <mesh key={y} position-y={y}>
            <cylinderGeometry args={[0.196, 0.22, 0.155, 32]} />
            <meshStandardMaterial color="#ffcc6a" metalness={0.76} roughness={0.2} />
          </mesh>
        ))}
        <mesh position-y={1.78}>
          <sphereGeometry args={[0.515, 40, 28]} />
          <meshPhysicalMaterial
            color="#e31536"
            roughness={0.21}
            clearcoat={1}
            clearcoatRoughness={0.085}
          />
        </mesh>
      </group>
    </>
  );
}

type Props = { rolling: boolean; disabled: boolean; stake: number; launch: () => void };
export default function SlotLever({ rolling, disabled, stake, launch }: Props) {
  const [pull, setPull] = useState(0);
  const [down, latch] = useState(false);
  useEffect(() => cancel(), [stake]);
  useEffect(() => {
    if (!rolling) {
      latch(false);
      return;
    }
    cancel();
    latch(true);
    const id = setTimeout(() => latch(false), 330);
    return () => clearTimeout(id);
  }, [rolling]);
  const drag = useRef<{ id: number; start: number; travel: number; notch: number } | null>(null);
  function cancel() {
    drag.current = null;
    setPull(0);
  }
  function move(e: PointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    if (disabled) {
      cancel();
      return;
    }
    const value = Math.min(1, Math.max(0, (e.clientY - d.start) / d.travel));
    const notch = Math.floor(value * 4);
    if (notch > d.notch && notch < 4) {
      sfx.tick();
      d.notch = notch;
    }
    setPull(value);
    if (value >= 1) {
      cancel();
      launch();
    }
  }
  return (
    <div className="slot-lever" data-locked={disabled} data-moving={pull > 0}>
      <div className="lever-track" />
      <span className="lever-arrows" aria-hidden>
        ❯❯
      </span>
      <div className="lever-model" aria-hidden>
        <Canvas
          frameloop="demand"
          dpr={[1, 1.5]}
          camera={{ position: [0, 0, 10], fov: 29 }}
          gl={{ alpha: true, antialias: true }}
        >
          <Mechanism pull={down ? 1 : pull} />
        </Canvas>
      </div>
      <button
        type="button"
        className="lever-grip"
        aria-label={tr("Abaisser le levier pour miser ") + stake + tr(" jetons")}
        disabled={disabled}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0 || drag.current || disabled) return;
          const button = e.currentTarget;
          button.setPointerCapture(e.pointerId);
          drag.current = {
            id: e.pointerId,
            start: e.clientY,
            travel: button.parentElement!.clientHeight * 0.63,
            notch: 0,
          };
        }}
        onPointerMove={move}
        onPointerUp={(e) => {
          if (drag.current?.id === e.pointerId) {
            move(e);
            cancel();
          }
        }}
        onPointerCancel={cancel}
        onLostPointerCapture={cancel}
        onClick={(e) => {
          if (e.detail === 0 && !disabled) launch();
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && !e.repeat) {
            e.preventDefault();
            launch();
          }
        }}
      />
    </div>
  );
}

import { Heart, KissTrail, perform, usePerformance } from "./Fame";
import type { Emote } from "@blackjack/shared";
import { useRef, memo } from "react";
import { useFrame } from "@react-three/fiber";
import { Sparkles } from "@react-three/drei";
import type { Group } from "three";
import { cabaret, type Visitor } from "@blackjack/shared";

type XYZ = [number, number, number];
const gold = "#ffd47a";
function Gem({ at, size, color, tilt = 0 }: { at: XYZ; size: XYZ; color: string; tilt?: number }) {
  return (
    <mesh position={at} scale={size} rotation-z={tilt}>
      <sphereGeometry args={[1, 16, 12]} />
      <meshStandardMaterial color={color} roughness={0.42} />
    </mesh>
  );
}
function Drum({
  y,
  r,
  h,
  color,
  base = r,
  lit = false,
}: {
  y: number;
  r: number;
  h: number;
  color: string;
  base?: number;
  lit?: boolean;
}) {
  return (
    <mesh position-y={y}>
      <cylinderGeometry args={[r, base, h, 32]} />
      {lit ? <meshBasicMaterial color={color} /> : <meshStandardMaterial color={color} />}
    </mesh>
  );
}
type ArtistProps = {
  gesture?: Emote;
  moving?: { current: boolean };
  side: number;
  stage?: boolean;
  stride?: { current: number };
  cheer?: boolean;
};
export const Artist = memo(function Artist({
  side,
  stage = false,
  stride,
  cheer,
  gesture,
  moving,
}: ArtistProps) {
  const face = useRef<Group>(null);
  const animate = usePerformance(side, gesture);
  const pose = useRef<ReturnType<typeof animate> | null>(null);
  const root = useRef<Group>(null),
    torso = useRef<Group>(null),
    cape = useRef<Group>(null);
  const dark = side < 0,
    skin = dark ? "#a75f44" : "#ffd0a5",
    hair = dark ? "#271326" : "#ac4829";
  const dress = stage ? (dark ? "#cc1756" : "#8026cf") : dark ? "#008c88" : "#dd1943";
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime,
      beat = t * 3.1 + side * 0.8,
      step = stride?.current ?? 0;
    const g = root.current!,
      b = torso.current!;
    g.position.y = stage ? 0.08 * Math.abs(Math.sin(beat)) : 0.055 * Math.abs(step);
    g.rotation.y = stage
      ? Math.sin(beat * 0.5) * 0.64 + Math.PI * 2 * Math.min(1, Math.max(0, ((t + side + 2) % 10) - 8))
      : -side * 0.32;
    b.rotation.z = (stage ? 0.16 : 0.035) * Math.sin(beat);
    b.rotation.x = cheer ? 0.42 * Math.sin(t * 5) : 0.025 * Math.cos(beat);
    for (const limb of g.children) {
      const n = limb.userData.leg;
      if (n) limb.rotation.x = n * (stage ? 0.34 * Math.sin(beat) : step * 0.48);
    }
    for (const arm of b.children) {
      const n = arm.userData.arm;
      if (n) {
        arm.rotation.z =
          n *
          (cheer ? 2.75 : stage ? 1.52 + 1.14 * Math.sin(beat + n) : 0.27 + 0.11 * Math.cos(beat + n));
        arm.rotation.x = n * step * 0.45;
      }
    }
    if (!stage && face.current) {
      pose.current = animate(dt, !!moving?.current);
      perform(pose.current, side, g, b, face.current, t);
    }
    if (cape.current) {
      const reveal = (1 - Math.cos(t * 0.8)) * 0.5;
      cape.current.position.y = -0.38 - 0.63 * reveal;
      cape.current.scale.y = 1 - 0.985 * reveal;
      cape.current.rotation.y = t * 1.7;
      cape.current.visible = reveal < 0.94;
    }
  });
  return (
    <>
      <group ref={root}>
        {[-1, 1].map((n) => (
          <group key={n} position={[n * 0.13, 0.99, 0]} userData={{ leg: n }}>
            <Gem at={[0, -0.45, 0]} size={[0.103, 0.51, 0.112]} color={stage ? "#341730" : skin} />
            <Gem at={[0, -0.91, 0.055]} size={[0.108, 0.085, 0.185]} color={dress} />
          </group>
        ))}
        <group position-y={1} ref={torso}>
          <Drum y={0.1} r={0.185} base={0.32} h={0.36} color={dress} />
          <Drum y={0.435} r={0.33} base={0.18} h={0.36} color={dress} />
          <Drum y={0.259} r={0.207} h={0.045} color={gold} />
          <Gem at={[0, 0.59, 0]} size={[0.36, 0.095, 0.173]} color={skin} />
          <Drum y={0.71} r={0.105} h={0.23} color={skin} />
          <Drum y={0.706} r={0.116} h={0.047} color={gold} />
          {stage ? (
            <group ref={cape}>
              <Drum y={0} r={0.25} base={0.64} h={1.04} color={dress} />
              <Drum y={-0.49} r={0.63} base={0.66} h={0.06} color={gold} />
              {Array.from({ length: 12 }, (_, i) => (
                <group key={i} rotation-y={(i * Math.PI) / 6}>
                  <group rotation-x={-0.36}>
                    <Gem at={[0, -0.16, 0.43]} size={[0.026, 0.34, 0.026]} color={gold} />
                  </group>
                </group>
              ))}
            </group>
          ) : (
            <Drum y={-0.44} r={0.306} base={0.41} h={0.95} color={dress} />
          )}
          <group ref={face} position-y={0.992}>
            <group position-y={-0.992}>
              <Gem at={[0, 1.02, -0.104]} size={[0.375, 0.397, 0.304]} color={hair} />
              <Gem at={[0, 0.992, 0.05]} size={[0.302, 0.316, 0.291]} color={skin} />
              <Gem at={[-0.11, 1.25, 0.17]} size={[0.247, 0.105, 0.17]} tilt={0.32} color={hair} />
              <Gem at={[0, 1.36, -0.105]} size={[0.201, 0.19, 0.205]} color={hair} />
            </group>
            <group userData={{ mouth: true }} position={[0, -0.112, 0.323]}>
              <Gem at={[0, 0, 0]} size={[0.072, 0.022, 0.017]} color="#ba0d49" />
              {[-1, 1].map((n) => (
                <Gem
                  key={n}
                  at={[n * 0.057, 0.011, -0.005]}
                  size={[0.028, 0.013, 0.012]}
                  tilt={n * 0.42}
                  color="#ba0d49"
                />
              ))}
            </group>
            {[-1, 1].map((n) => (
              <group
                key={n}
                userData={{ cheek: true }}
                position={[n * 0.167, -0.055, 0.282]}
                rotation-y={n * 0.49}
              >
                <Gem at={[0, 0, 0]} size={[0.051, 0.023, 0.014]} color={dark ? "#cd5355" : "#ff8a84"} />
              </group>
            ))}
            {[-1, 1].map((n) => (
              <group key={n} userData={{ eye: n }} position={[n * 0.12, 0.031, 0.318]}>
                <Gem at={[0, 0, 0]} size={[0.048, 0.053, 0.022]} color="#241025" />
                <Gem at={[0, 0.017, 0.021]} size={[0.013, 0.014, 0.006]} color="white" />
                <Gem
                  at={[n * 0.041, 0.031, 0]}
                  size={[0.026, 0.009, 0.009]}
                  tilt={n * 0.6}
                  color="#241025"
                />
              </group>
            ))}
            {!stage &&
              [-1, 1].map((n) => (
                <group
                  key={n}
                  userData={{ hearts: true }}
                  visible={false}
                  position={[n * 0.12, 0.031, 0.331]}
                >
                  <Heart />
                </group>
              ))}
            <group position-y={-0.992}>
              {[-1, 1].map((n) => (
                <group key={n}>
                  <Gem
                    at={[n * 0.145, 1.097, 0.293]}
                    size={[0.076, 0.016, 0.028]}
                    tilt={n * 0.15}
                    color={hair}
                  />
                  <Gem at={[n * 0.3, 0.882, 0.12]} size={[0.038, 0.086, 0.038]} color={gold} />
                  {stage && (
                    <Gem
                      at={[n * 0.17, 1.54, 0]}
                      size={[0.102, 0.35, 0.058]}
                      color={dress}
                      tilt={-n * 0.46}
                    />
                  )}
                </group>
              ))}
            </group>
          </group>
          {[-1, 1].map((n) => (
            <group key={n} position={[n * 0.31, 0.565, 0]} userData={{ arm: n }}>
              <Gem at={[0, -0.17, 0]} size={[0.083, 0.237, 0.086]} color={skin} />
              <group position-y={-0.34}>
                <Gem
                  at={[0, -0.18, 0.04]}
                  size={[0.077, 0.23, 0.082]}
                  color={stage ? "#271227" : skin}
                />
                <Drum y={-0.285} r={0.083} h={0.042} color={gold} />
                <Gem at={[0, -0.38, 0.075]} size={[0.08, 0.114, 0.08]} color={skin} />
              </group>
            </group>
          ))}
        </group>
      </group>
      {!stage && <KissTrail source={face} pose={pose} side={side} />}
    </>
  );
});

export function Door() {
  return (
    <group position={[cabaret.x, 0, cabaret.z]} rotation-y={-Math.PI / 2}>
      <mesh position-y={1.43}>
        <boxGeometry args={[2.8, 2.86, 0.42]} />
        <meshStandardMaterial color="#310b2e" />
      </mesh>
      {[-1, 1].map((n) => (
        <group key={n}>
          {Array.from({ length: 6 }, (_, i) => (
            <mesh key={i} position={[n * (0.14 + i * 0.21), 1.35, 0.2]}>
              <cylinderGeometry args={[0.15, 0.12, 2.7, 12]} />
              <meshStandardMaterial color={i % 2 ? "#9c1144" : "#ce1752"} />
            </mesh>
          ))}
          <mesh position={[n * 1.35, 1.45, 0.24]}>
            <boxGeometry args={[0.065, 2.88, 0.08]} />
            <meshBasicMaterial color={gold} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 2.83, 0.24]}>
        <boxGeometry args={[2.75, 0.066, 0.08]} />
        <meshBasicMaterial color="#ff5884" />
      </mesh>
      <Gem at={[0, 2.74, 0.35]} size={[0.27, 0.27, 0.11]} color={gold} />
    </group>
  );
}
function Shower({ amount }: { amount: number }) {
  const ref = useRef<Group>(null),
    age = useRef(0);
  useFrame((_, dt) => {
    age.current += dt;
    ref.current!.children.forEach((g, i) => {
      const u = (age.current - i * 0.038) / 1.5;
      g.visible = u >= 0 && u <= 1;
      g.position.set(
        Math.sin(i * 17) * u * 2.7,
        0.1 + u * 0.36 + 4 * u * (1 - u) * (1.9 + (i % 4) * 0.48),
        3.7 - u * (3 + (i % 5) * 0.32),
      );
      g.rotation.set(u * 9, i + u * 5, u * 4);
    });
  });
  return (
    <group ref={ref}>
      {Array.from({ length: amount === 50 ? 24 : amount === 20 ? 14 : 7 }, (_, i) => (
        <mesh key={i}>
          <cylinderGeometry args={[0.096, 0.096, 0.035, 14]} />
          <meshBasicMaterial color={i % 2 ? gold : "#ff4d92"} />
        </mesh>
      ))}
    </group>
  );
}
export function Cabaret({ guests, now }: { guests: Visitor[]; now: number }) {
  useFrame(({ camera, size }) => {
    camera.position.set(0, 2.32, Math.max(5.25, (4.75 * size.height) / size.width));
    camera.lookAt(0, 1.67, 0);
  });
  const tips = guests.filter((g) => g.tip && now - g.tip.at < 3100);
  return (
    <>
      <color attach="background" args={["#160721"]} />
      <ambientLight intensity={1.5} />
      <directionalLight position={[2, 6, 6]} intensity={2.25} />
      <pointLight position={[-3, 3, 1]} color="#ff317e" intensity={19} />
      <pointLight position={[3, 4, 0]} color="#986aff" intensity={24} />
      {Array.from({ length: 45 }, (_, i) => (
        <mesh key={i} position={[(i - 22) * 0.39, 2, -2.8]}>
          <cylinderGeometry args={[0.31, 0.26, 9, 12]} />
          <meshStandardMaterial color={i % 2 ? "#42092c" : "#710f42"} />
        </mesh>
      ))}
      {[2.25, 2.38, 2.51].map((r, i) => (
        <mesh key={r} position={[0, 1.5, -2.44]}>
          <torusGeometry args={[r, 0.024, 6, 80]} />
          <meshBasicMaterial color={i === 1 ? gold : "#ff338c"} />
        </mesh>
      ))}
      <Drum y={-0.25} r={3.32} h={1.2} color="#240c30" />
      <Drum y={0.31} r={3.33} h={0.048} color="#ff3898" lit />
      <Drum y={0.14} r={3.33} h={0.025} color={gold} lit />
      <Sparkles count={130} scale={[7, 4, 2]} position={[0, 2, -1]} size={4} color={gold} />
      {[-1, 1].map((n) => (
        <group key={n} position={[n * 1.05, 0.36, 0]}>
          <Artist side={n} stage cheer={tips.length > 0} />
        </group>
      ))}
      {tips.map((g) => (
        <Shower key={g.id + g.tip!.at} amount={g.tip!.amount} />
      ))}
    </>
  );
}

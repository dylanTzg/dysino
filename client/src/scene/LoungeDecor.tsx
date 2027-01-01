import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import * as T from "three";
import { stations,barStation,tableStations,shopStation } from "@blackjack/shared";
import { Glow, Shadow,Surface,falloff } from "./Studio";
import { Glass, drinks } from "./Cocktails";

function Sofa() {
  const s = stations.find((s) => s.id === "sofa")!;
  return (
    <group position={[s.x, 0, s.z]} rotation-y={Math.PI/2}>
      <Shadow size={8.6} depth={3.5} opacity={.9}/>
      <RoundedBox args={[5.24, 0.39, 1.35]} radius={0.13} position-y={0.25}>
        <meshStandardMaterial color="#48182c" />
      </RoundedBox>
      <RoundedBox args={[5.22, 0.058, 1.36]} radius={0.025} position-y={0.193}>
        <meshStandardMaterial color="#ffbe58" />
      </RoundedBox>
      {[-2, -1, 0, 1, 2].map((n) => (
        <group key={n} position-x={n * 0.94}>
          <RoundedBox args={[0.935, 0.25, 1.07]} radius={0.095} position={[0, 0.453, 0.1]}>
            <Surface type="velvet" color="#b21e52"/>
          </RoundedBox>
          {[-1, 0, 1].map((j) => (
            <RoundedBox
              key={j}
              args={[0.325, 1.32, 0.37]}
              radius={0.145}
              position={[j * 0.313, 0.919, -0.431]}
              rotation-x={-0.105}
            >
              <Surface type="velvet" color="#bc215d" />
            </RoundedBox>
          ))}
          <mesh position={[0, 1.02, -0.24]}>
            <sphereGeometry args={[0.044, 12, 8]} />
            <meshStandardMaterial color="#ffce73" />
          </mesh>
        </group>
      ))}
      {[-1, 1].map((sign) => (
        <group key={sign} position-x={sign * 2.49}>
          <RoundedBox args={[0.35, 0.95, 1.3]} position-y={0.64} radius={0.16}>
            <Surface type="velvet" color="#951744"/>
          </RoundedBox>
          <mesh position-y={1.21}>
            <cylinderGeometry args={[0.118, 0.126, 0.22, 20]} />
            <meshStandardMaterial color="#412535" />
          </mesh>
          <group position-y={1.47}>
            <Glass id={sign < 0 ? "lagoon" : "sun"} />
          </group>
        </group>
      ))}
      <mesh position={[0, 1.56, -0.52]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.037, 0.037, 4.76, 10]} />
        <meshBasicMaterial color="#ffbc66" />
      </mesh>
      <pointLight position={[0, 2.1, -0.7]} color="#ff4f99" intensity={6} distance={5} />
    </group>
  );
}
function Dust() {
  const points = useRef<T.Points>(null);
  const coords = useMemo(
    () => Float32Array.from({ length: 390 }, (_, i) => Math.sin(i * 37.27 + i*i*1.721) * (i % 3 === 1 ? 2.7 : 9)),
    [],
  );
  useFrame(({ clock }) => {
    if (points.current && !matchMedia("(prefers-reduced-motion: reduce)").matches)
      points.current.rotation.y = clock.elapsedTime * 0.027;
  });
  return (
    <points ref={points} position={[0, 3, -2]}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[coords, 3]} />
      </bufferGeometry>
      <pointsMaterial map={falloff()} color="#ffe7ad" transparent opacity={0.65} size={0.052} depthWrite={false} blending={T.AdditiveBlending} />
    </points>
  );
}
function Pendants() {
  return (
    <>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 4.1, 4.6, shopStation.z-1.5]}>
          {[0, 1, 2].map((i) => (
            <group key={i} position={[s * i * 0.49, -0.48 * (i % 2), -0.18 * i]}>
              <Glow size={1.75} color="#ffb562" opacity={.56}/>
              <mesh position-y={1.88}>
                <cylinderGeometry args={[0.016, 0.016, 3.8, 8]} />
                <meshStandardMaterial color="#dc9d48" />
              </mesh>
              <mesh>
                <sphereGeometry args={[0.181, 16, 12]} />
                <meshBasicMaterial color="#fff4bc" />
              </mesh>
              <mesh rotation-y={0.45}>
                <torusGeometry args={[0.354, 0.025, 8, 36]} />
                <meshStandardMaterial color="#ffc675" />
              </mesh>
            </group>
          ))}
          <pointLight color="#ffaf56" intensity={13} distance={6} />
        </group>
      ))}
    </>
  );
}
export function LoungeDecor() {
  return (
    <>
      <Sofa />
      <Dust />
      <Pendants />
      {drinks.map((d, i) => (
        <group key={d.id} position={[barStation.x-1.28 + i * 0.48, 1.28, barStation.z-.75 + (i - 3) * 0.17]}>
          <Glass id={d.id} />
        </group>
      ))}
      <pointLight position={[barStation.x-.1, 1.88, barStation.z-.13]} color="#56cfff" intensity={4} distance={3} />
      {tableStations.filter(t=>t.number===1).map((t) => (
        <group key={t.id} position={[t.x, 0.055, t.z]}>
          <mesh rotation-x={Math.PI / 2}>
            <torusGeometry args={[2.14, 0.022, 8, 72]} />
            <meshBasicMaterial color={t.game==="blackjack" ? "#57f2c8" : "#ff777a"} />
          </mesh>
          <pointLight
            position={[0, 0.65, 1.85]}
            color={t.game==="blackjack" ? "#18efb9" : "#ff3055"}
            intensity={1.3}
            distance={2.25}
          />
        </group>
      ))}
    </>
  );
}

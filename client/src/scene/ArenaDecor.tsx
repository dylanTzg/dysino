import { memo, useMemo, useRef, useEffect } from "react";
import { useFrame } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import * as T from "three";

// La piste flotte au-dessus des toits. Une texture unique pour toutes les fenêtres.
function rooftops() {
  const tile = document.createElement("canvas");
  tile.width = tile.height = 1536;
  const c = tile.getContext("2d")!;
  c.fillStyle = "#100f22";
  c.fillRect(0, 0, 1536, 1536);
  let seed = 5;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let y = 0; y < 1536; y += 115)
    for (let x = 0; x < 1536; x += 100) {
      const w = 48 + rnd() * 40,
        h = 32 + rnd() * 44,
        depth = 25 + rnd() * 75;
      c.fillStyle = "#1d1636";
      c.fillRect(x, y, w, h + depth);
      for (let j = 0; j < depth - 4; j += 8)
        for (let i = 3; i < w - 6; i += 7) {
          c.fillStyle =
            rnd() > 0.72 ? ["#df936f", "#8e5fd8", "#68b5c8"][Math.floor(rnd() * 3)] : "#32224c";
          c.fillRect(x + i, y + h + j, 4, 4);
        }
      c.fillStyle = "#38284a";
      c.fillRect(x, y, w, h);
      c.fillStyle = "#1c1c38";
      c.fillRect(x + 4, y + 4, w - 8, h - 8);
      c.fillStyle = "#312643";
      c.fillRect(x + 7, y + 6, w / 3, h / 2);
      if (rnd() > 0.6) {
        c.fillStyle = "#e25d9b";
        c.fillRect(x + 2, y, 4, 4);
      }
    }
  const texture = new T.CanvasTexture(tile);
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.repeat.set(2, 2);
  return texture;
}
export const Skyline = memo(function Skyline({ color }: { color: string }) {
  const map = useMemo(rooftops, []);
  useEffect(() => () => map.dispose(), [map]);
  return (
    <>
      <mesh position-y={-5.5} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[56, 56]} />
        <meshBasicMaterial map={map} color="#a49ac4" />
      </mesh>
      <gridHelper
        position-y={-3.5}
        args={[52, 26, color, "#544878"]}
        material-transparent
        material-opacity={0.12}
      />
      {[-1, 1].map((n) => (
        <group key={n}>
          {[-1, 1].map((a) => (
            <group key={a} position={[n * 6.38, 0, a * 5.25]}>
              <mesh position-y={-0.85}>
                <cylinderGeometry args={[0.21, 0.32, 2.9, 8]} />
                <meshStandardMaterial color="#24172e" />
              </mesh>
              <mesh position-y={0.53}>
                <cylinderGeometry args={[0.23, 0.23, 0.26, 12]} />
                <meshBasicMaterial color={color} />
              </mesh>
            </group>
          ))}
        </group>
      ))}
    </>
  );
});
export function Mascot({ bomb = false, hot = false }: { bomb?: boolean; hot?: boolean }) {
  const ref = useRef<T.Group>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const g = ref.current!;
    g.position.y = 0.48 + 0.09 * Math.sin(t * 9);
    g.rotation.y = Math.sin(t * 4) * 0.68;
    g.rotation.z = Math.sin(t * 12) * 0.15;
    g.scale.setScalar(hot ? 1.12 + 0.14 * Math.sin(t * 18) : 1);
  });
  return (
    <group ref={ref}>
      <mesh>
        <sphereGeometry args={[0.37, 20, 16]} />
        <meshStandardMaterial
          color={bomb ? (hot ? "#ff2b37" : "#171529") : "#ffdf95"}
          roughness={0.3}
        />
      </mesh>
      {[-1, 1].map((n) => (
        <group key={n}>
          <mesh position={[n * 0.141, 0.053, 0.346]}>
            <sphereGeometry args={[0.061, 10, 8]} />
            <meshBasicMaterial color={bomb ? "#ff9b52" : "#251525"} />
          </mesh>
          {!bomb && (
            <mesh position={[n * 0.32, 0, -0.05]} scale={[0.09, 0.18, 0.24]}>
              <sphereGeometry args={[1, 12, 8]} />
              <meshStandardMaterial color="#fff4e0" />
            </mesh>
          )}
        </group>
      ))}
      {bomb ? (
        <>
          <mesh position-y={0.43}>
            <cylinderGeometry args={[0.046, 0.078, 0.23, 10]} />
            <meshStandardMaterial color="#e1ae62" />
          </mesh>
          <mesh position-y={0.58}>
            <octahedronGeometry args={[0.145]} />
            <meshBasicMaterial color="#ff6035" />
          </mesh>
        </>
      ) : (
        <>
          <mesh position={[0, -0.035, 0.39]} rotation-x={Math.PI / 2}>
            <coneGeometry args={[0.1, 0.19, 8]} />
            <meshStandardMaterial color="#ff8324" />
          </mesh>
          {[-1, 0, 1].map((n) => (
            <mesh key={n} position={[0, 0.36, n * 0.13]} scale={[0.064, 0.134, 0.09]}>
              <sphereGeometry args={[1, 10, 8]} />
              <meshStandardMaterial color="#ed254a" />
            </mesh>
          ))}
        </>
      )}
    </group>
  );
}
export function TableTop({ danger }: { danger: boolean }) {
  return (
    <>
      <mesh position-y={0.3}>
        <cylinderGeometry args={[0.23, 0.48, 0.6, 28]} />
        <meshStandardMaterial color="#a06d42" />
      </mesh>
      <mesh position-y={0.55}>
        <cylinderGeometry args={[1.11, 1.04, 0.18, 28]} />
        <meshStandardMaterial color="#e0b372" />
      </mesh>
      <mesh position-y={0.65}>
        <cylinderGeometry args={[1.09, 1, 0.1, 28]} />
        <meshStandardMaterial color={danger ? "#ff3164" : "#188365"} />
      </mesh>
      <mesh position-y={0.71} rotation-x={Math.PI / 2}>
        <torusGeometry args={[0.91, 0.012, 6, 40]} />
        <meshBasicMaterial color="#ffdb9a" />
      </mesh>
    </>
  );
}
export function Counter({ bar }: { bar: boolean }) {
  return (
    <group>
      <RoundedBox args={[bar ? 1.95 : 1.22, 0.72, 0.92]} radius={0.08} position-y={0.34}>
        <meshStandardMaterial color="#773947" />
      </RoundedBox>
      <RoundedBox args={[bar ? 2 : 1.27, 0.09, 1]} radius={0.036} position-y={0.72}>
        <meshStandardMaterial color="#edbd79" />
      </RoundedBox>
      {bar &&
        [-1, 1].map((n) => (
          <mesh key={n} position={[0.68 * n, 1, 0]}>
            <cylinderGeometry args={[0.08, 0.12, 0.43]} />
            <meshStandardMaterial color={n === 1 ? "#ff4e90" : "#39deca"} />
          </mesh>
        ))}
    </group>
  );
}

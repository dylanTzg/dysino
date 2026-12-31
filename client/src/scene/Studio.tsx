import { useLayoutEffect } from "react";
import { useThree } from "@react-three/fiber";
import * as T from "three";

// Carte de réflexion panoramique générée en mémoire, sans requête réseau.
function panorama() {
  const w = 256,
    h = 128,
    data = new Uint16Array(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const u = x / w,
        v = y / h;
      const strip = Math.abs(Math.sin(u * 8 * Math.PI)) < 0.145 && v > 0.44 && v < 0.74;
      const key = Math.abs(u - 0.69) < 0.085 && Math.abs(v - 0.74) < 0.06;
      const rim = Math.abs(u - 0.16) < 0.055 && Math.abs(v - 0.58) < 0.18;
      const skylight = Math.abs(v - 0.88) < 0.026;
      const tone = key
        ? [8, 6.7, 4.7]
        : strip
          ? [6, 3.8, 1.8]
          : rim
            ? [1.4, 4.7, 6]
            : skylight
              ? [4, 3.3, 3]
              : v > 0.5
                ? [0.23, 0.18, 0.27]
                : [0.072, 0.035, 0.075];
      for (let i = 0; i < 4; i++) data[4 * (y * w + x) + i] = T.DataUtils.toHalfFloat(tone[i] ?? 1);
    }
  const t = new T.DataTexture(data, w, h, T.RGBAFormat, T.HalfFloatType);
  t.mapping = T.EquirectangularReflectionMapping;
  t.needsUpdate = true;
  return t;
}
export function Studio({ power = 0.32 }: { power?: number }) {
  const scene = useThree((s) => s.scene);
  useLayoutEffect(() => {
    const old = scene.environment,
      level = scene.environmentIntensity,
      map = panorama();
    scene.environment = map;
    scene.environmentIntensity = power;
    return () => {
      scene.environment = old;
      scene.environmentIntensity = level;
      map.dispose();
    };
  }, [scene, power]);
  return null;
}

type Finish = "walnut" | "hide" | "velvet" | "brass";
function grain(type: Finish) {
  const tile = document.createElement("canvas");
  const w = (tile.width = 512),
    h = (tile.height = 256);
  const c = tile.getContext("2d")!,
    a = c.createImageData(w, h);
  let seed = 2982;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
  for (let y = 0; y < h; y++) {
    const brush = rand();
    for (let x = 0; x < w; x++) {
      const u = (2 * Math.PI * x) / w,
        v = (2 * Math.PI * y) / h;
      const vein = v * 14 + Math.sin(u * 3 + Math.sin(v * 2)) * 1.6 + Math.sin(7 * u + v * 5) * 0.24;
      const n = rand() - 0.5;
      const shade =
        type === "walnut"
          ? 198 + 24 * Math.sin(vein) + 13 * Math.cos(vein * 4) + 13 * n
          : type === "brass"
            ? 212 + 29 * brush + 9 * n
            : type === "velvet"
              ? 209 + 13 * Math.cos(u * 8 + v) + 34 * n + 12 * ((x + y) % 2)
              : 186 + 59 * n + 18 * Math.sin(x * 0.33 + Math.sin(y * 0.2)) * Math.cos(y * 0.25);
      const i = (y * w + x) * 4;
      a.data[i] = a.data[i + 1] = a.data[i + 2] = shade;
      a.data[i + 3] = 255;
    }
  }
  c.putImageData(a, 0, 0);
  if (type === "hide") {
    c.strokeStyle = "#ffe6aa";
    c.lineWidth = 2;
    c.setLineDash([6, 10]);
    for (const y of [42, 86]) {
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(w, y);
      c.stroke();
    }
  }
  const t = new T.CanvasTexture(tile);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.repeat.set(type === "hide" ? 6 : type === "walnut" ? 4 : 2, 1);
  t.anisotropy = 4;
  return t;
}
const grains = new Map<Finish, T.CanvasTexture>();
function fabric(type: Finish) {
  if (!grains.has(type)) grains.set(type, grain(type));
  return grains.get(type)!;
}
export function Surface({
  type,
  color,
  back = false,
}: {
  type: Finish;
  color: string;
  back?: boolean;
}) {
  const t = fabric(type);
  const metal = type === "brass";
  return (
    <meshStandardMaterial
      map={t}
      color={color}
      bumpMap={t}
      bumpScale={metal ? 0.001 : type === "hide" ? 0.017 : 0.009}
      metalness={metal ? 0.78 : 0.055}
      roughness={metal ? 0.245 : type === "velvet" ? 0.84 : type === "walnut" ? 0.34 : 0.53}
      side={back ? T.DoubleSide : T.FrontSide}
    />
  );
}
let soft: T.Texture | undefined;
export function falloff() {
  if (soft) return soft;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d")!,
    r = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, "#fff");
  r.addColorStop(0.38, "#ffffffac");
  r.addColorStop(0.7, "#ffffff38");
  r.addColorStop(1, "#ffffff00");
  ctx.fillStyle = r;
  ctx.fillRect(0, 0, 128, 128);
  return (soft = new T.CanvasTexture(c));
}
export function Shadow({
  size = 1.6,
  depth = size * 0.75,
  opacity = 0.71,
  y = 0.027,
}: {
  size?: number;
  depth?: number;
  opacity?: number;
  y?: number;
}) {
  return (
    <mesh position-y={y} rotation-x={-Math.PI / 2}>
      <planeGeometry args={[size, depth]} />
      <meshBasicMaterial
        map={falloff()}
        transparent
        opacity={opacity}
        depthWrite={false}
        color="#080310"
      />
    </mesh>
  );
}
export function Glow({
  color,
  size,
  opacity = 0.38,
}: {
  color: string;
  size: number;
  opacity?: number;
}) {
  return (
    <sprite scale={[size, size, 1]}>
      <spriteMaterial
        map={falloff()}
        color={color}
        opacity={opacity}
        depthWrite={false}
        blending={T.AdditiveBlending}
        transparent
      />
    </sprite>
  );
}

import { useMemo } from "react";
import * as THREE from "three";
import { TABLE_Y } from "./layout";

/**
 * Matériau du tapis de jeu : bruit procédural (value noise + fbm) injecté
 * dans la couleur ET la rugosité via onBeforeCompile. Donne un feutre
 * irrégulier qui accroche la lumière différemment selon les zones.
 */
function useFeltMaterial(): THREE.MeshStandardMaterial {
  return useMemo(() => {
    const material = new THREE.MeshStandardMaterial({
      color: "#055247",
      roughness: 0.95,
      metalness: 0.0,
    });
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vNoisePos;")
        .replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nvNoisePos = (modelMatrix * vec4(transformed, 1.0)).xyz;",
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
varying vec3 vNoisePos;
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    v += amp * valueNoise(p);
    p *= 2.03;
    amp *= 0.5;
  }
  return v;
}`,
        )
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
float feltNoise = fbm(vNoisePos.xz * 24.0);
float fiber = valueNoise(vNoisePos.xz * 420.0);
float edge = smoothstep(1.0, 4.28, length(vNoisePos.xz));
diffuseColor.rgb *= (0.90 + 0.16 * feltNoise) * (1.0 - 0.52 * edge);
diffuseColor.rgb += (fiber - 0.5) * 0.015;`,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          `#include <roughnessmap_fragment>
roughnessFactor = clamp(roughnessFactor - 0.15 * feltNoise + 0.08 * fiber, 0.45, 1.0);`,
        );
    };
    material.customProgramCacheKey = () => "blackjack-felt-v1";
    return material;
  }, []);
}

/** Texture du tapis rond sous la table : feutre bordeaux, motif de
 *  losanges discret, double bordure dorée et médaillon central. */
function useRugTexture(): THREE.CanvasTexture {
  return useMemo(() => {
    const size = 512;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d")!;
    const c = size / 2;
    ctx.fillStyle = "#3a1020";
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = "rgba(201, 162, 39, 0.12)";
    ctx.lineWidth = 2;
    for (let i = -size; i < size * 2; i += 42) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(i + size, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
    }
    ctx.strokeStyle = "#c9a227";
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(c, c, size * 0.46, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(c, c, size * 0.4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#4a1528";
    ctx.beginPath();
    ctx.arc(c, c, size * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#c9a227";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(c, c, size * 0.16, 0, Math.PI * 2);
    ctx.stroke();
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }, []);
}

/** Sol et tapis communs aux deux tables du casino. */
export function CasinoFloor() {
  const floor = useMemo(() => {
    const tile = document.createElement("canvas");
    tile.width = tile.height = 256;
    const ctx = tile.getContext("2d")!;
    ctx.fillStyle = "#382943";
    ctx.fillRect(0, 0, 256, 256);
    ctx.translate(128, 128);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = "#795461";
    ctx.lineWidth = 3;
    ctx.strokeRect(-90.51, -90.51, 181.02, 181.02);
    ctx.strokeRect(-82, -82, 164, 164);
    ctx.fillStyle = "#b17b50";
    ctx.fillRect(-10, -10, 20, 20);
    const texture = new THREE.CanvasTexture(tile);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(28, 28);
    texture.anisotropy = 4;
    return texture;
  }, []);

  const rug = useRugTexture();

  return (
    <group>
      {/* Sol : matériau standard métallique, les reflets viennent du HDRI. */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, 0]} receiveShadow>
        <circleGeometry args={[16, 64]} />
        <meshStandardMaterial map={floor} roughness={0.47} metalness={0.25} />
      </mesh>

      {/* Tapis rond sous la table */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.012, 0]} receiveShadow>
        <circleGeometry args={[6.4, 48]} />
        <meshStandardMaterial map={rug} roughness={0.95} />
      </mesh>
    </group>
  );
}

export default function Table({floor=true}:{floor?:boolean}) {
  const felt = useFeltMaterial();
  return (
    <group>
      {floor&&<CasinoFloor />}
      {/* Piètement */}
      <mesh position={[0, TABLE_Y / 2 - 0.06, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[4.1, 3.6, TABLE_Y - 0.12, 48]} />
        <meshStandardMaterial color="#2a1a12" roughness={0.55} metalness={0.15} />
      </mesh>

      {/* Tapis (bruit procédural + rugosité variable) */}
      <mesh position={[0, TABLE_Y - 0.03, 0]} receiveShadow castShadow material={felt}>
        <cylinderGeometry args={[4.25, 4.25, 0.06, 64]} />
      </mesh>

      {/* Bourrelet rembourré */}
      <mesh position={[0, TABLE_Y + 0.02, 0]} rotation-x={Math.PI / 2} castShadow receiveShadow>
        <torusGeometry args={[4.32, 0.16, 16, 64]} />
        <meshStandardMaterial color="#331621" roughness={0.54} />
      </mesh>

      {/* Passepoil en laiton et coutures du rail en cuir */}
      {[4.22, 4.43].map((r) => (
        <mesh key={r} position={[0, TABLE_Y + 0.142, 0]} rotation-x={Math.PI / 2}>
          <torusGeometry args={[r, 0.014, 8, 144]} />
          <meshStandardMaterial color="#edba62" metalness={0.42} roughness={0.35} />
        </mesh>
      ))}
    </group>
  );
}



import { useMemo } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";

interface Props {
  position?: [number, number, number];
  height?: number;
  radiusTop?: number;
  radiusBottom?: number;
  color?: string;
  intensity?: number;
}

/**
 * Lumière volumétrique factice : cône ouvert en blending additif dont
 * l'alpha suit un terme de Fresnel (bords doux) et un dégradé vertical,
 * avec un léger scintillement temporel. À placer sous le spot lumineux.
 */
export default function VolumetricLight({
  position = [0, 3.6, 0.9],
  height = 5.4,
  radiusTop = 0.22,
  radiusBottom = 2.9,
  color = "#ffd9a0",
  intensity = 0.5,
}: Props) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: {
          uColor: { value: new THREE.Color(color) },
          uIntensity: { value: intensity },
          uTime: { value: 0 },
        },
        vertexShader: /* glsl */ `
          varying vec3 vWorldPos;
          varying vec3 vNormalW;
          varying vec2 vUv;
          void main() {
            vUv = uv;
            vec4 world = modelMatrix * vec4(position, 1.0);
            vWorldPos = world.xyz;
            vNormalW = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * world;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor;
          uniform float uIntensity;
          uniform float uTime;
          varying vec3 vWorldPos;
          varying vec3 vNormalW;
          varying vec2 vUv;
          void main() {
            vec3 viewDir = normalize(cameraPosition - vWorldPos);
            float fresnel = pow(1.0 - abs(dot(normalize(vNormalW), viewDir)), 1.6);
            float vertical = smoothstep(0.0, 0.15, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
            float shimmer = 0.92 + 0.08 * sin(uTime * 1.7 + vWorldPos.x * 3.0 + vWorldPos.z * 2.0);
            float alpha = fresnel * vertical * uIntensity * shimmer;
            gl_FragColor = vec4(uColor * alpha, alpha);
          }
        `,
      }),
    [color, intensity],
  );

  useFrame((state) => {
    material.uniforms.uTime!.value = state.clock.elapsedTime;
  });

  return (
    <mesh position={position} material={material} renderOrder={2}>
      <cylinderGeometry args={[radiusTop, radiusBottom, height, 40, 1, true]} />
    </mesh>
  );
}

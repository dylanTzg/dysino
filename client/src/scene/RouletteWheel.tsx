import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {Surface} from "./Studio";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { wheel, pocketColor, spinMs } from "@blackjack/shared";
import { sfx } from "../net/sfx";

const turn = Math.PI * 2;
const step = turn / wheel.length;
const brass = "#edb856";
const wood = "#722c19";
const colors = { green: "#03845d", black: "#101923", red: "#bf1d37" };

// Le haut de la texture correspond à -Z. Les numéros suivent la roue européenne.
function numberRing() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1536;
  const ctx = canvas.getContext("2d")!;
  ctx.translate(768, 768);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "bold 70px Georgia, serif";
  for (const n of wheel) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 770, -Math.PI / 2 - step / 2, -Math.PI / 2 + step / 2);
    ctx.closePath();
    ctx.fillStyle = colors[pocketColor(n)];
    ctx.fill();
    ctx.strokeStyle = "#f5cf83";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = "#fff9ee";
    ctx.fillText(String(n), 0, -698);
    ctx.rotate(step);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function Trim({ r, y, t = 0.025 }: { r: number; y: number; t?: number }) {
  return (
    <mesh position-y={y} rotation-x={Math.PI / 2}>
      <torusGeometry args={[r, t, 10, 128]} />
      <meshStandardMaterial color={brass} roughness={0.24} metalness={0.44} />
    </mesh>
  );
}

type Props = { result: number; previous: number; spinEnd: number; reduced: boolean; vip?: boolean };
export default function RouletteWheel({ result, previous, spinEnd, reduced, vip = false }: Props) {
  const rotor = useRef<THREE.Group>(null);
  const ball = useRef<THREE.Mesh>(null);
  const lastContact = useRef({ spinEnd: 0, bounce: 0 });
  const texture = useMemo(numberRing, []);
  useEffect(() => () => texture.dispose(), [texture]);
  const separators = useMemo(
    () =>
      mergeGeometries(
        wheel.map((_, i) =>
          new THREE.BoxGeometry(0.016, 0.073, 0.245)
            .translate(0, 0.163, -1.153)
            .rotateY(-(i + 0.5) * step),
        ),
      ),
    [],
  );
  const bowl = useMemo(
    () =>
      [
        [1.525, 0.16],
        [1.56, 0.19],
        [1.66, 0.25],
        [1.73, 0.34],
        [1.76, 0.46],
        [1.81, 0.49],
        [1.88, 0.47],
        [1.92, 0.41],
        [1.92, 0.03],
        [1.88, 0],
      ].map(([x, y]) => new THREE.Vector2(x, y)),
    [],
  );
  const start = previous < 0 ? 0 : wheel.indexOf(previous) * step;
  const stop = result < 0 ? start : wheel.indexOf(result) * step;
  useFrame(() => {
    if (!rotor.current) return;
    const progress = spinEnd ? THREE.MathUtils.clamp(1 - (spinEnd - Date.now()) / spinMs, 0, 1) : 0;
    const t = spinEnd && !reduced ? progress : 1;
    const remaining = (1 - t) ** 3;
    rotor.current.rotation.y = stop + (start - stop + 3 * turn) * remaining;
    if (!ball.current) return;
    // La bille roule à contre-sens, quitte la piste puis se cale entre les séparateurs.
    const drop = THREE.MathUtils.smoothstep(t, 0.52, 0.86);
    if (spinEnd) {
      const soundDrop = THREE.MathUtils.smoothstep(progress, 0.52, 0.86);
      const contacts = Math.floor(soundDrop * 4);
      const last = lastContact.current;
      if (last.spinEnd === spinEnd && contacts > last.bounce && progress < 1) {
        sfx.rouletteContact(contacts === 4 ? 1 : 0.88 - contacts * 0.12);
      }
      if (last.spinEnd !== spinEnd || last.bounce !== contacts) {
        lastContact.current = { spinEnd, bounce: contacts };
      }
    }
    const bounce = Math.abs(Math.sin(drop * Math.PI * 4)) * (1 - drop);
    const r = 1.69 - 0.54 * drop + 0.055 * bounce;
    const a =
      turn * 6 * (1 - t) ** 2 * (1 - THREE.MathUtils.smoothstep(t, 0.66, 0.9)) -
      (1 - t) ** 3 * (start - stop + 3 * turn) * drop;
    ball.current.position.set(Math.sin(a) * r, 0.374 - 0.171 * drop + 0.14 * bounce, -Math.cos(a) * r);
    ball.current.rotation.x = -a * 22;
  });
  return (
    <group>
      <mesh castShadow>
        <cylinderGeometry args={[1.91, 1.87, 0.13, 128]} />
        <meshStandardMaterial color={vip?"#3b244e":"#321811"} />
      </mesh>
      <mesh>
        <latheGeometry args={[bowl, 128]} />
        <Surface type="walnut" color={vip?"#593267":wood} back/>
      </mesh>
      <Trim r={1.9} y={0.07} />
      <Trim r={1.91} y={0.394} />
      <Trim r={1.8} y={0.483} t={0.029} />
      <Trim r={1.73} y={0.336} t={0.012} />
      {vip&&<Trim r={1.92} y={0.435} t={0.054}/>}
      <group ref={rotor}>
        <mesh position-y={0.132} rotation-x={-Math.PI / 2}>
          <circleGeometry args={[1.54, 148]} />
          <meshBasicMaterial map={texture} />
        </mesh>
        <mesh geometry={separators}>
          <meshStandardMaterial color="#ffce76" metalness={0.35} />
        </mesh>
        <Trim r={1.535} y={0.167} />
        <Trim r={1.278} y={0.166} t={0.016} />
        <Trim r={1.027} y={0.183} />
        <mesh position-y={0.217}>
          <cylinderGeometry args={[0.53, 1.024, 0.16, 96]} />
          <Surface type="walnut" color="#ad5436"/>
        </mesh>
        <Trim r={0.92} y={0.173} t={0.01} />
        <Trim r={0.56} y={0.291} t={0.018} />
        <mesh position-y={0.326}>
          <cylinderGeometry args={[0.31, 0.53, 0.07, 64]} />
          <meshStandardMaterial color="#152d29" />
        </mesh>
        <Trim r={0.31} y={0.37} />
        <mesh position-y={0.455}>
          <cylinderGeometry args={[0.085, 0.18, 0.24, 32]} />
          <meshStandardMaterial color={brass} metalness={0.5} />
        </mesh>
        {[0, 1, 2, 3].map((i) => (
          <group key={i} rotation-y={(i * Math.PI) / 2}>
            <mesh position={[0.32, 0.56, 0]} rotation-z={Math.PI / 2}>
              <cylinderGeometry args={[0.036, 0.047, 0.65, 16]} />
              <meshStandardMaterial color={brass} metalness={0.5} />
            </mesh>
            <mesh position={[0.64, 0.56, 0]}>
              <sphereGeometry args={[0.074, 20, 12]} />
              <meshStandardMaterial color={brass} />
            </mesh>
          </group>
        ))}
        <mesh position-y={0.618}>
          <sphereGeometry args={[0.14, 32, 20]} />
          <meshStandardMaterial color={brass} metalness={0.4} roughness={0.22} />
        </mesh>
      </group>
      {result >= 0 && (
        <mesh ref={ball} castShadow>
          <sphereGeometry args={[0.071, 32, 20]} />
          <meshStandardMaterial color="#ffffff" emissive="#736e5e" roughness={0.18} />
        </mesh>
      )}
    </group>
  );
}

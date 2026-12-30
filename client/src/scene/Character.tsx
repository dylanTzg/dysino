import { useMemo, useRef, type Ref } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {items} from "@blackjack/shared";
import { AVATAR_SHIRT_COLORS } from "./layout";

const ink = "#18182a",
  gold = "#ffc658",
  ivory = "#fff6df",
  wine = "#a51940";
const profiles = [
  { skin: "#edaf7d", hair: "#332331", style: "phones" },
  { skin: "#ab6646", hair: "#2b1c28", style: "curls" },
  { skin: "#f6b990", hair: "#d68b37", style: "bun" },
  { skin: "#c27b50", hair: "#2b2234", style: "cap" },
  { skin: "#f8c599", hair: "#943e28", style: "bob" },
];
const host = { skin: "#f1ae7c", hair: "#282132", style: "dealer" };
type Point = [number, number, number];

// Les pièces rigides sont fusionnées séparément pour garder les articulations mobiles.
function sculpt(seat: number | undefined, outfit?:string, walking=false) {
  const dealer = seat === undefined;
  const { skin, hair, style } = seat === undefined ? host : profiles[seat]!;
  const jacket = seat === undefined ? wine : items.find(i=>i.id===outfit)?.color??AVATAR_SHIRT_COLORS[seat]!;
  const parts: THREE.BufferGeometry[] = [];
  function add(shape: THREE.BufferGeometry, color: string, at: Point) {
    const geometry = shape.index ? shape.toNonIndexed() : shape;
    geometry.translate(...at);
    const tint = new THREE.Color(color);
    const rgb = new Float32Array(geometry.getAttribute("position").count * 3);
    for (let i = 0; i < rgb.length; i += 3) tint.toArray(rgb, i);
    geometry.setAttribute("color", new THREE.BufferAttribute(rgb, 3));
    parts.push(geometry);
  }
  function oval(color: string, at: Point, size: Point, tilt = 0) {
    add(new THREE.SphereGeometry(1, 16, 12).scale(...size).rotateZ(tilt), color, at);
  }
  function link(color: string, a: Point, b: Point, r: number, end = r) {
    const start = new THREE.Vector3(...a);
    const axis = new THREE.Vector3(...b).sub(start);
    const shape = new THREE.CylinderGeometry(end, r, axis.length(), 12);
    shape.applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize()),
    );
    add(shape, color, start.lerp(new THREE.Vector3(...b), 0.5).toArray());
  }
  function finish() {
    const geometry = mergeGeometries(parts)!;
    parts.splice(0).forEach((part) => part.dispose());
    return geometry;
  }

  // Visage et cheveux, origine au centre de la tête.
  oval(skin, [0, 0, 0], [0.318, 0.335, 0.298]);
  oval(skin, [0, -0.116, 0.038], [0.284, 0.214, 0.256]);
  oval(hair, [0, 0.072, -0.084], [0.344, 0.33, 0.278]);
  oval(hair, [0, 0.233, -0.005], [0.339, 0.18, 0.3]);
  for (const s of [-1, 1]) {
    oval(skin, [s * 0.311, -0.046, 0], [0.065, 0.095, 0.064]);
    oval("#d2785e", [s * 0.343, -0.046, 0.041], [0.023, 0.051, 0.022]);
    oval(hair, [s * 0.279, 0.107, 0.04], [0.06, 0.165, 0.135], s * 0.18);
    oval(dealer ? "#c8c0b7" : hair, [s * 0.284, 0.07, 0.111], [0.039, 0.102, 0.056], s * 0.18);
    oval(hair, [s * 0.121, 0.085, 0.273], [0.082, 0.022, 0.021], s * 0.13);
    if (dealer) oval(hair, [s * 0.059, -0.14, 0.287], [0.076, 0.034, 0.029], -s * 0.24);
    if (style === "bun" || style === "bob")
      oval(gold, [s * 0.335, -0.143, 0.025], [0.031, 0.045, 0.031]);
  }
  oval(skin, [0, -0.074, 0.304], [0.051, 0.045, 0.051]);
  const smile = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.085, -0.165, 0.254),
    new THREE.Vector3(0, -0.233, 0.276),
    new THREE.Vector3(0.085, -0.165, 0.254),
  );
  add(new THREE.TubeGeometry(smile, 12, 0.013, 6, false), "#772f35", [0, 0, 0]);

  if (style === "curls") {
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      oval(
        hair,
        [Math.cos(a) * 0.265, 0.23 + 0.035 * Math.cos(3 * a), Math.sin(a) * 0.22],
        [0.126, 0.133, 0.125],
      );
    }
    oval(hair, [0, 0.32, 0], [0.29, 0.17, 0.265]);
    for (const s of [-1, 1])
      add(new THREE.TorusGeometry(0.098, 0.014, 6, 24), gold, [s * 0.123, -0.01, 0.305]);
    link(gold, [-0.032, 0, 0.309], [0.032, 0, 0.309], 0.012);
  } else if (style === "cap") {
    oval(jacket, [0, 0.236, -0.01], [0.362, 0.22, 0.337]);
    oval(ink, [0, 0.162, 0.245], [0.34, 0.04, 0.274]);
    oval(ink, [0, 0.452, 0], [0.046, 0.025, 0.046]);
    oval(ivory, [0, 0.282, 0.312], [0.064, 0.068, 0.015]);
  } else {
    oval(hair, [-0.057, 0.267, 0.164], [0.293, 0.115, 0.159], 0.27);
    oval(hair, [0.21, 0.227, 0.137], [0.126, 0.092, 0.15], -0.57);
    if (dealer) oval("#564151", [-0.034, 0.323, 0.224], [0.202, 0.034, 0.061], 0.26);
    if (style === "bun") {
      oval(gold, [0, 0.344, -0.166], [0.159, 0.062, 0.157]);
      oval(hair, [0, 0.47, -0.188], [0.187, 0.176, 0.171]);
    }
    if (style === "bob") {
      oval(hair, [0, -0.085, -0.155], [0.359, 0.296, 0.236]);
      for (const s of [-1, 1]) oval(hair, [s * 0.301, -0.05, 0.055], [0.085, 0.276, 0.139], s * 0.09);
    }
    if (style === "phones") {
      add(new THREE.TorusGeometry(0.378, 0.038, 8, 32, Math.PI).scale(1, 1.14, 1), ink, [0, 0, 0]);
      for (const s of [-1, 1]) {
        oval(ink, [s * 0.35, 0, 0], [0.079, 0.157, 0.143]);
        oval(jacket, [s * 0.407, 0, 0], [0.043, 0.113, 0.11]);
        oval(gold, [s * 0.445, 0, 0], [0.01, 0.051, 0.051]);
      }
    }
  }
  const face = finish();
  for (const s of [-1, 1]) {
    oval(ivory, [s * 0.119, 0, 0.271], [0.062, 0.07, 0.031]);
    oval("#291b28", [s * 0.115, -0.004, 0.296], [0.043, 0.056, 0.022]);
    oval("#ffffff", [s * 0.115 - 0.01, 0.017, 0.317], [0.014, 0.016, 0.006]);
  }
  const eyes = finish();

  // Le bassin sert de pivot pour l'inclinaison du haut du corps.
  const standing=dealer||walking;
  const hip = standing ? 0.81 : 0.69;
  oval(ink, [0, hip, 0], [0.25, 0.148, 0.179]);
  const waist=finish();const feet=[];
  for (const s of [-1, 1]) {
    const x = s * 0.135;
    const knee: Point = [x, standing ? 0.447 : 0.622, standing ? 0.024 : 0.405];
    const heel: Point = [x, 0.121, standing ? 0 : 0.328];
    link(ink, [x, hip, 0], knee, 0.123, 0.105);
    oval(ink, knee, [0.105, 0.105, 0.106]);
    link(ink, knee, heel, 0.102, 0.082);
    oval("#201929", [x, 0.093, heel[2] + 0.057], [0.115, 0.096, 0.187]);
    oval(dealer ? "#54383a" : ivory, [x, 0.045, heel[2] + 0.057], [0.117, 0.03, 0.19]);
    feet.push(finish().translate(0,-hip,0));
  }
  link(jacket, [0, 0, 0], [0, 0.5, 0], 0.245, 0.315);
  oval(jacket, [0, 0.486, 0], [0.337, 0.151, 0.302]);
  link(skin, [0, 0.56, 0], [0, 0.76, 0], 0.139);
  link(ink, [0, 0, 0], [0, 0.07, 0], 0.252);
  link(ivory, [0, 0.59, 0], [0, 0.672, 0], 0.204, 0.183);
  for (const s of [-1, 1]) {
    if (dealer) {
      oval(ivory, [s * 0.06, 0.51, 0.299], [0.069, 0.168, 0.026], -s * 0.39);
      oval(ink, [s * 0.073, 0.607, 0.332], [0.071, 0.058, 0.042], s * 0.18);
      link(gold, [s * 0.185, 0.542, 0.25], [0, 0.296, 0.297], 0.009);
    } else {
      link(ivory, [s * 0.14, 0.491, 0.289], [0, 0.315, 0.302], 0.021);
      link(ivory, [s * 0.137, 0.468, -0.289], [0, 0.33, -0.301], 0.021);
    }
  }
  if (dealer) {
    oval(ink, [0, 0.602, 0.358], [0.039, 0.044, 0.035]);
    for (const y of [0.13, 0.224, 0.316]) oval(gold, [0, y, 0.251 + 0.14 * y], [0.023, 0.023, 0.02]);
    add(new THREE.BoxGeometry(0.111, 0.046, 0.026).rotateY(0.55), gold, [0.174, 0.408, 0.252]);
  } else {
    oval(jacket, [0, 0.538, -0.21], [0.284, 0.128, 0.166]);
    oval(ink, [0, 0.571, -0.228], [0.222, 0.103, 0.119]);
    link(ivory, [0, 0.079, 0], [0, 0.11, 0], 0.264);
  }
  const chest = finish();

  function arm(s: number) {
    const sleeve = dealer ? ivory : jacket;
    const elbow: Point = [s * 0.066, -0.298, 0.062];
    const cuff: Point = [s * 0.035, dealer ? -0.387 : -0.222, 0.358];
    oval(sleeve, [0, 0, 0], [0.123, 0.133, 0.123]);
    link(sleeve, [0, 0, 0], elbow, 0.121, 0.092);
    oval(sleeve, elbow, [0.097, 0.097, 0.097]);
    link(sleeve, elbow, cuff, 0.098, 0.077);
    link(ink, [s * 0.04, cuff[1], 0.304], cuff, 0.085, 0.085);
    link(gold, [s * 0.04, cuff[1], 0.328], [s * 0.038, cuff[1], 0.345], 0.087);
    oval(skin, [s * 0.024, cuff[1], 0.436], [0.092, 0.07, 0.108]);
    oval(skin, [-s * 0.044, cuff[1] + 0.025, 0.425], [0.044, 0.045, 0.065]);
    return finish();
  }
  return { hip, face, eyes, waist,feet, chest, left: arm(-1), right: arm(1) };
}

function VictoryShades({ reduced }: { reduced: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const elapsed = useRef(0);
  useFrame((_, delta) => {
    if (!ref.current) return;
    elapsed.current += delta;
    const t = reduced ? 1 : Math.min(1, elapsed.current / 0.64);
    ref.current.position.y =
      0.54 * (1 - t * t) + Math.abs(Math.sin(t * Math.PI * 3)) * 0.055 * (1 - t) - 0.009;
    ref.current.rotation.z = 0.42 * (1 - t);
  });
  return (
    <group ref={ref} position-z={0.342}>
      <mesh position-y={0.038}>
        <boxGeometry args={[0.56, 0.032, 0.039]} />
        <meshStandardMaterial color="#e8b944" />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side} position-x={side * 0.133}>
          <mesh scale={[0.129, 0.098, 0.032]}>
            <sphereGeometry args={[1, 16, 10]} />
            <meshStandardMaterial color="#0b1424" roughness={0.3} />
          </mesh>
          <mesh position={[-0.026, 0.004, 0.033]} rotation-z={-0.68}>
            <boxGeometry args={[0.024, 0.115, 0.008]} />
            <meshBasicMaterial color="#a6eaff" />
          </mesh>
          <mesh position={[side * 0.135, 0.038, -0.145]} rotation-y={-side * 0.25}>
            <boxGeometry args={[0.027, 0.029, 0.31]} />
            <meshStandardMaterial color="#291c22" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export type Reaction = "win" | "lose" | "push" | "wait";
export const reactionFor = (net: number): Reaction => (net > 0 ? "win" : net < 0 ? "lose" : "push");

interface CharacterProps {
  outfit?:string;extra?:string;stride?:{current:number};drink?:string;
  reaction?: Reaction;
  seat?: number;
  leanRef: Ref<THREE.Group>;
  headRef: Ref<THREE.Group>;
  armRef?: Ref<THREE.Group>;
}

function Part({ geometry }: { geometry: THREE.BufferGeometry }) {
  return (
    <mesh geometry={geometry} castShadow>
      <meshStandardMaterial vertexColors roughness={0.69} emissive={[0.024, 0.016, 0.021]} />
    </mesh>
  );
}

export default function Character({ outfit,extra,stride,drink,seat, leanRef, headRef, armRef, reaction }: CharacterProps) {
  const model = useMemo(() => sculpt(seat,outfit,!!stride), [seat,outfit,stride]);
 const feet=useRef<Array<THREE.Group|null>>([]);
  const sway = useRef<THREE.Group>(null);
  const nod = useRef<THREE.Group>(null);
  const left = useRef<THREE.Group>(null);
  const right = useRef<THREE.Group>(null);
  const reduced = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const eyes = useRef<THREE.Group>(null);
  useFrame(({ clock }, delta) => {
    const body = sway.current,
      head = nod.current,
      a = left.current,
      b = right.current;
    if (body && head && a && b && !reduced) {
      const time = clock.elapsedTime + (seat ?? 0) * 0.62;
      const beat = Math.sin(time * 8);
      const win = reaction === "win",
        loss = reaction === "lose",
        tie = reaction === "push",
        wait = reaction === "wait";
      const move = (v: number, target: number) => THREE.MathUtils.damp(v, target, 10, delta);
      body.rotation.z = move(body.rotation.z, win ? 0.23 * beat : loss ? -0.09 : 0);
      body.rotation.x = move(body.rotation.x, loss ? 0.28 : wait ? 0.14 : win ? -0.12 : 0);
      body.position.y = move(
        body.position.y,
        win ? 0.092 * Math.abs(beat) : tie ? 0.055 * (1 + Math.sin(time * 5)) : 0,
      );
      head.rotation.z = move(head.rotation.z, tie ? 0.32 : win ? -0.18 * beat : 0);
      head.rotation.x = move(head.rotation.x, loss ? 0.36 : win ? -0.12 : wait ? 0.07 * beat : 0);
      head.rotation.y = move(head.rotation.y, loss ? 0.24 * Math.sin(time * 6) : 0);
      // Bras levés en rythme, main sur le front ou paumes ouvertes.
      for (const [arm, sign] of [
        [a, -1],
        [b, 1],
      ] as const) {
        const facePalm = loss && sign === 1;
        arm.rotation.x = move(
          arm.rotation.x,
          win ? -1.63 + 0.32 * beat * sign : facePalm ? -1.92 : tie ? -0.55 : wait ? -0.24 : 0,
        );
        arm.rotation.z = move(
          arm.rotation.z,
          win ? sign * (0.61 + 0.28 * beat) : facePalm ? 0.48 : tie ? sign * 1.35 : 0,
        );
        arm.rotation.y = move(arm.rotation.y, facePalm ? -0.62 : tie ? sign * 0.65 : 0);
      }
    }
    if(stride){
       const step=stride.current;
       feet.current.forEach((g,i)=>{if(g)g.rotation.x=step*(i?1:-1)*.52});
       if(a&&b&&body&&reaction!=="win"){
        a.rotation.x=.58-step*.37;b.rotation.x=drink?-.2:.58+step*.37;
        body.position.y=Math.abs(step)*.055;
       }
    }
    const t = (clock.elapsedTime + (seat ?? 5) * 0.81) % 4.7;
    if (eyes.current) eyes.current.scale.y = Math.min(1, 0.06 + Math.abs(t - 0.09) * 12);
  });
  return (
    <>
      <Part geometry={model.waist} />
{model.feet.map((part,i)=><group position-y={model.hip} key={i} ref={g=>{feet.current[i]=g}}><Part geometry={part}/></group>)}
      <group ref={leanRef} position-y={model.hip}>
        <group ref={sway}>
          <Part geometry={model.chest} />
          <group
            ref={headRef}
            position={[0, 0.975, 0.036]}
            rotation-x={seat === undefined ? -0.13 : 0.09}
          >
            <group ref={nod}>
              <Part geometry={model.face} />
{extra==="hat"&&<group position-y={.45}>{[.44,.29,.298].map((r,i)=><mesh key={i} position-y={[0,.18,.072][i]}><cylinderGeometry args={[r,r,[.052,.36,.078][i],24]}/><meshStandardMaterial color={i===2?"#b66aff":"#19132c"}/></mesh>)}</group>}
{extra==="crown"&&<group position-y={.41}><mesh><cylinderGeometry args={[.365,.34,.15,24]}/><meshStandardMaterial color="#ffca42"/></mesh>{Array.from({length:8},(_,i)=><group key={i} rotation-y={i*Math.PI/4}><mesh position={[0,.138,.31]}><coneGeometry args={[.11,.22,6]}/><meshStandardMaterial color="#ffbf31"/></mesh><mesh position={[0,0,.355]}><octahedronGeometry args={[.054]}/><meshBasicMaterial color="#fc2451"/></mesh></group>)}</group>}
              {reaction === "win" && <VictoryShades reduced={reduced} />}
              <group ref={eyes} position-y={-0.012}>
                <Part geometry={model.eyes} />
              </group>
            </group>
          </group>
          <group ref={armRef} position={[-0.319, 0.474, 0]}>
            <group ref={left}>
              <Part geometry={model.left} />
            </group>
          </group>
          <group position={[0.319, 0.474, 0]}>
            <group ref={right}>
              <Part geometry={model.right} />
{drink&&<group position={[.03,-.103,.46]}><mesh><cylinderGeometry args={[.1,.07,.224,16]}/><meshStandardMaterial color={drink} emissive={drink} emissiveIntensity={.42}/></mesh><mesh position={[.055,.16,0]} rotation-z={-.25}><cylinderGeometry args={[.012,.012,.16,6]}/><meshBasicMaterial color="white"/></mesh></group>}
            </group>
          </group>
        </group>
      </group>
    </>
  );
}



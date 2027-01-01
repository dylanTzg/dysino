import { tr } from "../i18n";
import {Studio,Shadow,Surface} from "./Studio";
import { useEffect, useRef, useState, useMemo, type PointerEvent } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { items } from "@blackjack/shared";
import * as T from "three";
import Character from "./Character";
import Chip from "./Chip";
import { cardFaceTexture } from "./cardTextures";
import { Glass } from "./Cocktails";

const outfits = items.filter((i) => i.type === "skin");
function Model({
  id,
  seat,
  angle,
  hero,
  skin, extra,
}: {
  id: string;
  seat: number;
  angle: { current: number };
  hero: boolean;
  skin?: string; extra?: string;
}) {
  const base = useRef<T.Group>(null),
    arm = useRef<T.Group>(null),
    head = useRef<T.Group>(null);
  const stride = useRef(0);
  const reduced = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const item = items.find((i) => i.id === id)!;
  const glass = item.type === "bar";
  useFrame(({ clock }, dt) => {
    const t = reduced ? 0 : clock.elapsedTime;
    if (base.current)
      base.current.rotation.y = T.MathUtils.damp(
        base.current.rotation.y,
        angle.current + Math.sin(t * 0.86) * 0.22,
        10,
        dt,
      );
    if (head.current) {
      head.current.rotation.y = 0.27 * Math.sin(t * 1.17);
      head.current.rotation.z = 0.065 * Math.sin(t * 2.7);
    }
    if (arm.current) {
      arm.current.position.y = 0.811 + Math.sin(t * 3) * 0.016;
      arm.current.rotation.z = 0.041 * Math.sin(t * 3);
    }
  });
  return (
    <group ref={base} rotation-y={-0.32}>
      {glass ? (
        <group scale={4.8} position-y={1.12}>
          <Glass id={id} />
        </group>
      ) : (
        <Character
          seat={seat}
          outfit={item.type === "skin" ? id : skin}
          extra={item.type === "extra" ? id : extra}
          stride={stride}
          leanRef={arm}
          headRef={head}
        />
      )}
      <Shadow size={1.42} depth={.89} y={.012} opacity={.88}/>
      <mesh position-y={-.124} rotation-x={Math.PI/2}><torusGeometry args={[hero?.948:.733,.019,8,90]}/><Surface type="brass" color="#ffcb64"/></mesh>
      <mesh position-y={-0.065}>
        <cylinderGeometry args={[hero ? 0.843 : 0.68, hero ? 0.96 : 0.74, 0.15, 64]} />
        <Surface type="walnut" color="#3f2330" />
      </mesh>
      <mesh position-y={-0.014} rotation-x={Math.PI / 2}>
        <torusGeometry args={[hero ? 0.85 : 0.69, 0.017, 8, 64]} />
        <meshBasicMaterial color="#ffd488" />
      </mesh>
    </group>
  );
}
function Orbit() {
  const group = useRef<T.Group>(null);
  useFrame(({ clock }) => {
    if (!group.current || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    group.current.children.forEach((g, i) => {
      g.position.y =
        1.14 + ((i % 3) - 1) * 0.84 + Math.sin(i * 1.047 + clock.elapsedTime * 1.1) * 0.105;
      g.position.x =
        (i < 3 ? -1 : 1) *
        ((i % 3 === 1 ? 1.32 : 0.93) + Math.sin(i * 1.047 + clock.elapsedTime) * 0.1);
      g.rotation.z = Math.sin(i + clock.elapsedTime) * 0.32;
      g.rotation.y = Math.sin(i + clock.elapsedTime) * 0.42;
    });
  });
  return (
    <group ref={group}>
      {Array.from({ length: 6 }, (_, i) => (
        <group
          position={[
            (i < 3 ? -1 : 1) * (i % 3 === 1 ? 1.32 : 0.93),
            1.14 + ((i % 3) - 1) * 0.84,
            -0.41,
          ]}
          key={i}
        >
          {i % 2 ? (
            <group scale={1.24} rotation-x={1.21}>
              <Chip
                color={["#da406b", "#5a76ed", "#189479"][(i - 1) / 2]}
                label={["25", "50", "100"][(i - 1) / 2]}
              />
            </group>
          ) : (
            <mesh>
              <planeGeometry args={[0.365, 0.51]} />
              <meshBasicMaterial
                map={cardFaceTexture({
                  rank: i === 0 ? "A" : i === 2 ? "K" : "Q",
                  suit: i === 0 ? "spades" : i === 2 ? "hearts" : "diamonds",
                })}
              />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
}
export function Preview({ id, seat = 0, hero = false, skin, extra }: { skin?:string; extra?:string; id: string; seat?: number; hero?: boolean }) {
  const angle = useRef(-0.23),
    last = useRef(0);
  useEffect(() => {angle.current = ["katana","chest","anchor"].includes(id)?2.84:-.23},[id]);
  function turn(e: PointerEvent<HTMLDivElement>) {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      angle.current += (e.clientX - last.current) * 0.021;
      last.current = e.clientX;
    }
  }
  return (
    <div
      className="try-model"
      onPointerDown={(e) => {
        last.current = e.clientX;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={turn}
    >
      <Canvas
        gl={{ alpha: true, antialias: true }}
        camera={{ position: [0, 1.56, 4.87], fov: 35 }}
        dpr={[1, 1.65]}
        onCreated={(s) => s.camera.lookAt(0, hero ? 1.13 : 1.22, 0)}
      >
        <Studio power={.48}/><hemisphereLight args={["#ffedd2", "#ac82bf", 1.02]} />
        <directionalLight position={[-3, 4, 4]} color="#fff4e3" intensity={2.25} />
        <pointLight position={[-1.42, 1.36, -0.6]} color="#65e5ff" intensity={6} />
        <pointLight position={[1.18, 1.58, -0.54]} color="#ff80ba" intensity={4} />
        <Model skin={skin} extra={extra} id={id} seat={seat} angle={angle} hero={hero} />
        {hero && <Orbit />}
      </Canvas>
    </div>
  );
}
export default function Runway() {
  const [index, show] = useState(0);
  const item = outfits[index];
  return (
    <div className="runway">
      <div className="runway-ring" />
      <div className="runway-stars">✦</div>
      <Preview id={item.id} hero />
      <div className="runway-picker">
        <button
          aria-label={tr("Tenue précédente")}
          onClick={() => show((index + outfits.length - 1) % outfits.length)}
        >
          ‹
        </button>
        <div>
          <small>
            COLLECTION &nbsp; / &nbsp; {String(index+1).padStart(2,"0")} — {String(outfits.length).padStart(2,"0")}
          </small>
          <strong>{tr(item.name)}</strong>
        </div>
        <button aria-label={tr("Tenue suivante")} onClick={() => show((index + 1) % outfits.length)}>
          ›
        </button>
      </div>
    </div>
  );
}

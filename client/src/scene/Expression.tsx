import { useMemo, useRef, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import type { Emote } from "@blackjack/shared";
import type { Reaction } from "./Character";

export type Acting = { t: number; amount: number; gesture?: Emote; reaction?: Reaction; sip: number };
const sides = [-1, 1];
const slices = 24;
function lips() {
  const mesh = new T.BufferGeometry();
  const indices: number[] = [],
    colors: number[] = [];
  // Cinq bandes jointives, sans surfaces superposées sur les lèvres.
  for (const shade of ["#29111f", "#fff6d8", "#29111f", "#ed6476", "#692037"]) {
    const c = new T.Color(shade);
    const from = colors.length / 3;
    for (let i = 0; i <= slices; i++) {
      colors.push(c.r, c.g, c.b, c.r, c.g, c.b);
      const n = from + i * 2;
      if (i < slices) indices.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    }
  }
  mesh.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  mesh.setAttribute(
    "position",
    new T.BufferAttribute(new Float32Array(colors.length), 3).setUsage(T.DynamicDrawUsage),
  );
  mesh.setIndex(indices);
  return mesh;
}
function mouth(
  mesh: T.BufferGeometry,
  width: number,
  open: number,
  smile: number,
  teeth: number,
  flush: number,
  dealer: boolean,
) {
  const pos = mesh.getAttribute("position");
  for (let i = 0; i <= slices; i++) {
    const k = (i / slices) * 2 - 1;
    const x = k * width;
    const arc = Math.sqrt(1 - k * k);
    const mid = (dealer ? -0.201 : -0.181) + smile * (k * k - 0.44);
    const half = arc * (0.011 + open);
    const top = mid + half,
      bottom = mid - half;
    const bite = top - Math.max(0, half - 0.011) * teeth;
    const tongue = bottom + Math.max(0, half - 0.017) * 0.52 * arc * (1 - Math.min(teeth, 1));
    const vertex = (band: number, edge: number, y: number) => {
      const jaw = y / 0.341;
      const z =
        0.298 * Math.sqrt(Math.max(0.05, 1 - (x / 0.317) ** 2 - jaw * jaw)) +
        0.042 * jaw * jaw +
        0.007 +
        flush * arc;
      pos.setXYZ(2 * (band * (slices + 1) + i) + edge, x, y, z);
    };
    vertex(0, 0, top);
    vertex(0, 1, top - 0.004 * arc);
    vertex(1, 0, top - 0.004 * arc);
    vertex(1, 1, bite - 0.004 * arc);
    vertex(2, 0, bite - 0.004 * arc);
    vertex(2, 1, tongue);
    vertex(3, 0, tongue);
    vertex(3, 1, bottom);
    vertex(4, 0, bottom);
    vertex(4, 1, bottom - 0.006 * arc);
  }
  pos.needsUpdate = true;
}
export function Expression({
  acting,
  seat,
  white,
  iris,
  brow,
  reduced,
}: {
  acting: Acting;
  seat?: number;
  white: ReactNode;
  iris: ReactNode;
  brow: ReactNode;
  reduced: boolean;
}) {
  const ref = useRef<T.Group>(null),
    shape = useMemo(lips, []);
  const state = useRef({ open: 0, width: 0.086, smile: 0.032, teeth: 0, pout: 0 });
  useFrame(({ clock }, dt) => {
    const t = acting.t,
      phase = clock.elapsedTime + (seat ?? 7) * 1.71;
    const emote = acting.gesture?.id;
    const id = emote ?? acting.reaction;
    const laugh = id === "laugh",
      sad = id === "cry" || id === "lose",
      rage = id === "rage",
      wow = id === "shock",
      kiss = id === "love",
      joy = id === "win" || id === "clap" || id === "dance" || id === "wave";
    const wink = id === "flex" || kiss,
      awkward = id === "shrug" || id === "push",
      tense = id === "wait";
    const e = emote ? acting.amount : 1;
    const smooth = (x: number, y: number) =>
      reduced ? y : T.MathUtils.damp(x, y, 21, Math.min(dt, 0.1));
    const pulse = reduced ? 0.6 : Math.abs(Math.sin(t * 7.7));
    const blink = reduced
      ? 1
      : Math.min(
          1,
          0.035 + Math.abs((phase % 4.17) - 0.14) * 11,
          0.04 + Math.abs((phase % 9.7) - 2.85) * 13,
        );
    const look = reduced ? 0 : Math.tanh(4 * Math.sin(phase * 1.14)) * 0.012;
    for (let i = 0; i < 2; i++) {
      const eye = ref.current!.children[i],
        [socket, arch, tear] = eye.children;
      const s = sides[i];
      const shut = laugh || id === "dab" || id === "oops" || (wink && s === 1 && t < 1.38);
      const half = awkward && s === -1;
      const aperture = shut
        ? 0.08
        : wow
          ? 1.38
          : rage
            ? 0.54
            : half
              ? 0.58
              : sad
                ? 0.68
                : joy
                  ? 0.82
                  : 1;
      socket.scale.y = smooth(socket.scale.y, Math.min(blink * 1.45, 1 + (aperture - 1) * e));
      socket.rotation.z = smooth(
        socket.rotation.z,
        s * e * (rage ? 0.34 : sad ? -0.28 : shut ? 0.09 : 0),
      );
      socket.children[1].position.x = smooth(
        socket.children[1].position.x,
        wow ? 0 : half ? 0.014 : look,
      );
      socket.children[1].position.y = smooth(
        socket.children[1].position.y,
        tense ? -0.012 : sad ? -0.009 : awkward ? 0.008 : 0,
      );
      const pupil = smooth(socket.children[1].scale.x, wow ? 0.58 : 1);
      socket.children[1].scale.set(pupil, pupil, 1);
      arch.position.y = smooth(
        arch.position.y,
        0.099 + e * (wow ? 0.046 : rage ? -0.033 : sad ? 0.01 : awkward ? s * 0.036 : joy ? 0.016 : 0),
      );
      arch.rotation.z = smooth(
        arch.rotation.z,
        s * (0.09 + e * (rage ? 0.43 : sad ? -0.52 : awkward ? 0.15 : 0)),
      );
      arch.position.z = 0.006 - (arch.position.y - 0.099) * 0.29;
      const drop = reduced ? 0.35 : (t * 1.63 + i * 0.43) % 1;
      tear.visible = !!(id === "cry" || laugh) && e > 0.17;
      tear.position.set(s * (0.037 + 0.032 * drop), -0.047 - drop * 0.185, 0.017 - 0.052 * drop * drop);
      tear.scale.setScalar((laugh ? 0.68 : 1) * Math.sin(drop * Math.PI) * e);
    }
    const v = state.current;
    const pout = Math.max(acting.sip, kiss ? e : 0);
    v.pout = smooth(v.pout, pout * 0.024);
    v.width = smooth(
      v.width,
      T.MathUtils.lerp(
        0.09,
        wow ? 0.046 : joy || laugh ? 0.133 : sad ? 0.081 : rage ? 0.11 : tense ? 0.063 : 0.091,
        e,
      ) *
        (1 - 0.58 * pout),
    );
    v.smile = smooth(
      v.smile,
      T.MathUtils.lerp(
        0.029,
        wow || kiss || rage || tense
          ? 0
          : sad || id === "oops"
            ? -0.042
            : laugh || joy
              ? 0.06
              : awkward
                ? 0.007
                : 0.034,
        e,
      ),
    );
    v.teeth = smooth(v.teeth, rage ? 1.66 : joy || laugh ? 0.63 : 0);
    v.open = smooth(
      v.open,
      e *
        (laugh
          ? 0.032 + 0.042 * pulse
          : wow
            ? 0.062
            : id === "cry"
              ? 0.038 + 0.019 * pulse
              : joy
                ? 0.032
                : rage
                  ? 0.026
                  : kiss
                    ? 0.012
                    : 0),
    );
    mouth(shape, v.width, v.open, v.smile, v.teeth, v.pout, seat === undefined);
  });
  return (
    <group ref={ref}>
      {sides.map((s) => (
        <group key={s} position={[s * 0.119, -0.012, 0.271]}>
          <group>
            {white}
            <group>{iris}</group>
          </group>
          <group>{brow}</group>
          <group visible={false}>
            <mesh scale={[0.021, 0.038, 0.023]}>
              <sphereGeometry args={[1, 10, 8]} />
              <meshStandardMaterial color="#79dfff" emissive="#2289bc" roughness={0.15} />
            </mesh>
          </group>
        </group>
      ))}
      <mesh geometry={shape} frustumCulled={false}>
        <meshBasicMaterial vertexColors side={T.DoubleSide} />
      </mesh>
    </group>
  );
}

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { ExtrudeGeometry, Group, MathUtils, Shape, Vector3 } from "three";
import type { Emote } from "@blackjack/shared";

const { smoothstep, lerp } = MathUtils;
const path = new Shape();
path.moveTo(0, -0.52);
path.bezierCurveTo(-0.13, -0.36, -0.57, -0.09, -0.51, 0.22);
path.bezierCurveTo(-0.47, 0.5, -0.17, 0.54, 0, 0.3);
path.bezierCurveTo(0.17, 0.54, 0.47, 0.5, 0.51, 0.22);
path.bezierCurveTo(0.57, -0.09, 0.13, -0.36, 0, -0.52);
const heart = new ExtrudeGeometry(path, {
  depth: 0.07,
  bevelSegments: 2,
  bevelSize: 0.038,
  bevelThickness: 0.045,
  curveSegments: 8,
});

export function Heart({ color = "#ff2368" }: { color?: string }) {
  return (
    <mesh geometry={heart}>
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.42} roughness={0.24} />
    </mesh>
  );
}

export function usePerformance(side: number, gesture?: Emote) {
  const act = useRef({ gesture, age: 0, walk: 0 });
  const reduced = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  return (dt: number, moving: boolean) => {
    const a = act.current;
    if (gesture !== a.gesture) {
      a.gesture = gesture;
      // Après une emote, laisser une pause avant la prochaine attention spontanée.
      a.age = gesture ? 0 : 4;
    }
    a.age += dt;
    a.walk = MathUtils.damp(a.walk, +moving, 9, dt);
    const t = a.age - (side > 0 ? 0.36 : 0);
    const id = gesture?.id;
    const idle = (t + (side > 0 ? 8 : 16)) % 16;
    const time = gesture ? t : idle;
    const envelope = smoothstep(time, 0, 0.35) * (1 - smoothstep(time, 2.1, 2.63));
    const weight = reduced ? 0 : envelope * (1 - a.walk);
    const kiss = !id || id === "love";
    const dance = id === "dance" || id === "dab";
    const cheer = id === "flex" || id === "clap" || id === "wave";
    const gasp = id === "shock" || id === "rage" || id === "oops";
    const giggle = id === "laugh" || id === "shrug";
    const comfort = id === "cry";
    const blow = kiss ? smoothstep(time, 0.75, 1.22) : 0;
    return { weight, time, dance, cheer, gasp, giggle, comfort, blow, kiss, walk: a.walk, reduced };
  };
}
type Pose = ReturnType<ReturnType<typeof usePerformance>>;

export function perform(p: Pose, side: number, root: Group, body: Group, face: Group, clock: number) {
  const { weight: w, time: t, dance, cheer, gasp, giggle, comfort, blow, kiss, walk, reduced } = p;
  const wave = Math.sin(t * 7),
    pulse = Math.sin(t * 13);
  const idle = reduced ? 0 : Math.sin(clock * 2.7 + side);
  const lean = kiss
    ? 0.13 + 0.12 * blow
    : comfort
      ? 0.33
      : gasp
        ? -0.28
        : giggle
          ? 0.22 + 0.12 * pulse
          : 0.04;
  root.rotation.y = -side * (0.32 * walk + w * (dance ? 0.04 : 0.15));
  root.position.y +=
    w *
    (cheer
      ? 0.15 * Math.abs(wave)
      : dance
        ? 0.11 * Math.abs(wave)
        : gasp
          ? 0.12 * Math.max(0, 1 - t * 1.6)
          : giggle
            ? 0.048 * Math.abs(pulse)
            : 0);
  body.rotation.set(
    0.025 * idle + w * lean,
    dance ? w * 0.47 * wave : 0,
    0.034 * idle + w * (dance ? 0.23 * wave : side * 0.09),
  );
  face.rotation.set(
    0.09 + 0.04 * idle + w * (giggle ? -0.26 : kiss ? -0.17 : 0.04 * wave),
    -side * (0.32 * (1 - walk) + 0.06 * idle) * (1 - w),
    side * (0.065 * idle + w * (dance ? 0.27 * wave : kiss ? 0.26 : 0.14)),
  );
  for (const part of face.children) {
    const { eye, hearts, cheek, mouth } = part.userData;
    if (eye) {
      const blink = reduced ? 1 : Math.min(1, 0.065 + 12 * Math.abs(((clock + side + 6) % 4.5) - 0.12));
      part.scale.y = Math.min(
        blink * 1.5,
        1 - w * (giggle || (kiss && eye === -side && t > 1.3) ? 0.93 : gasp ? -0.4 : 0),
      );
      part.visible = !(kiss && w > 0.48 && t < 1.38);
    }
    if (hearts) {
      part.visible = kiss && w > 0.48 && t < 1.38;
      part.scale.setScalar(0.132 + 0.014 * wave);
    }
    if (cheek) part.scale.setScalar(0.45 + w * 0.85);
    if (mouth)
      part.scale.set(
        1 + w * (kiss || gasp ? -0.45 : 0.24),
        1 + w * (gasp || giggle ? 1.85 : kiss ? 0.54 : 0.17),
        1,
      );
  }
  for (const arm of body.children) {
    const n = arm.userData.arm;
    if (!n) continue;
    const lower = arm.children[1];
    const inner = n === -side;
    const lifted = (kiss && inner) || gasp || (giggle && inner);
    const spread = dance
      ? 1.65 + n * wave
      : cheer
        ? 2.45 + 0.32 * pulse
        : comfort && inner
          ? 1.32
          : lifted
            ? 0.43
            : 0.24;
    arm.rotation.z = lerp(arm.rotation.z, n * spread, w);
    arm.rotation.x = lerp(
      arm.rotation.x,
      lifted ? -0.98 - 0.6 * blow : dance ? -0.53 : comfort ? -0.97 : -0.21,
      w,
    );
    lower.rotation.x =
      w * (lifted ? -1.85 + 0.88 * blow : cheer ? -0.72 : dance ? -0.62 + 0.4 * pulse : -0.44);
    lower.rotation.z = w * (lifted ? -n * 0.83 : n * 0.13);
  }
}

// Les cœurs partent de la bouche et rejoignent la position réelle du joueur,
// même si un meuble a déplacé l'une des accompagnatrices.
export function KissTrail({
  source,
  pose,
  side,
}: {
  source: { current: Group | null };
  pose: { current: Pose | null };
  side: number;
}) {
  const ref = useRef<Group>(null);
  const [from, to] = useMemo(() => [new Vector3(), new Vector3()], []);
  useFrame(({ camera }) => {
    const g = ref.current!,
      p = pose.current;
    if (!p || !source.current || !p.kiss || p.weight < 0.03) {
      g.visible = false;
      return;
    }
    g.visible = true;
    const duo = g.parent!.parent!;
    source.current.localToWorld(from.set(0, -0.12, 0.39));
    duo.localToWorld(to.set(0, 2.16, 0.06));
    g.worldToLocal(from);
    g.worldToLocal(to);
    g.children.forEach((heart, i) => {
      const u = (p.time - 0.86 - i * 0.23) / 1.07;
      heart.visible = u > 0 && u < 1;
      if (!heart.visible) return;
      const arc = Math.sin(Math.PI * u);
      heart.position.lerpVectors(from, to, u);
      heart.position.y += arc * (0.54 + i * 0.19);
      heart.position.z += 0.14 * arc;
      heart.lookAt(camera.position);
      heart.rotateZ(side * 0.23 * Math.sin(u * 6));
      heart.scale.setScalar(arc * (i === 0 ? 0.285 : 0.19) * p.weight);
    });
  });
  return (
    <group ref={ref}>
      {["#ff1855", "#ffa3c5", "#fc387c"].map((color) => (
        <group key={color}>
          <Heart color={color} />
        </group>
      ))}
    </group>
  );
}

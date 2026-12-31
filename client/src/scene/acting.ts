import * as T from "three";
import type { Acting } from "./Expression";

const { smoothstep, lerp, clamp } = T.MathUtils;

// Cibles des mains dans le repère du buste, origine à hauteur des épaules.
export function makeArm(side: number) {
  const upper = new T.Vector3(side * 0.066, -0.298, 0.062);
  const lower = new T.Vector3(-side * 0.042, 0.076, 0.374);
  const a = upper.length(),
    b = lower.length();
  upper.normalize();
  lower.normalize();
  const dir = new T.Vector3(),
    joint = new T.Vector3(),
    pole = new T.Vector3();
  const q = new T.Quaternion(),
    r = new T.Quaternion();
  return (arm: T.Group, fore: T.Group, x: number, y: number, z: number, mix: number) => {
    dir.set(x - side * 0.319, y, z);
    const d = clamp(dir.length(), 0.14, a + b - 0.001);
    dir.normalize();
    const along = (a * a - b * b + d * d) / (2 * d);
    pole.set(side * 0.78, -1, 0.1);
    pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    joint
      .copy(dir)
      .multiplyScalar(along)
      .addScaledVector(pole, Math.sqrt(Math.max(0, a * a - along * along)));
    r.setFromUnitVectors(lower, dir.multiplyScalar(d).sub(joint).normalize());
    q.setFromUnitVectors(upper, joint.normalize());
    arm.quaternion.slerp(q, mix);
    fore.quaternion.identity().slerp(q.invert().multiply(r), mix);
  };
}

export function animateGesture(
  state: Acting,
  body: T.Group,
  head: T.Group,
  reach: (side: number, x: number, y: number, z: number) => void,
) {
  const { t, amount: m } = state;
  const pulse = Math.sin(t * 12),
    rock = Math.sin(t * 6),
    bounce = Math.abs(pulse);
  const both = (x: number, y: number, z: number) => {
    reach(-1, -x, y, z);
    reach(1, x, y, z);
  };
  let lean = 0,
    tilt = 0,
    turn = 0,
    nod = 0,
    roll = 0,
    yaw = 0,
    rise = 0;
  switch (state.gesture?.id) {
    case "wave":
      reach(1, 0.51 + 0.19 * pulse, 0.51 + 0.06 * Math.cos(t * 12), 0.23);
      tilt = 0.1;
      roll = -0.22;
      nod = 0.08 * rock;
      break;
    case "laugh":
      both(0.12, -0.14 + 0.034 * pulse, 0.391);
      lean = 0.16 + 0.18 * rock;
      nod = -0.31 + 0.14 * pulse;
      rise = 0.043 * bounce;
      roll = 0.12 * rock;
      break;
    case "dance":
      for (const s of [-1, 1])
        reach(s, s * (0.52 + 0.16 * Math.cos(t * 6)), 0.14 + s * 0.48 * rock, 0.21);
      tilt = 0.25 * rock;
      turn = 0.32 * Math.cos(t * 6);
      rise = 0.115 * Math.abs(rock);
      roll = -0.31 * rock;
      nod = 0.17 * pulse;
      break;
    case "oops": {
      const drop = smoothstep(t, 0.43, 0.85);
      reach(1, 0.026, 0.55 - 0.08 * drop, 0.385);
      nod = 0.23 * drop;
      lean = 0.27 * drop;
      yaw = drop * 0.22 * rock;
      break;
    }
    case "love": {
      const blow = smoothstep(t, 0.75, 1.3);
      reach(1, 0.05 + 0.25 * blow, 0.31 - 0.12 * blow, 0.35 + 0.32 * blow);
      reach(-1, -0.12, 0.025, 0.366);
      lean = 0.18 * blow;
      nod = -0.17 * blow;
      roll = 0.19;
      break;
    }
    case "shrug":
      both(0.82, 0.14 + 0.058 * rock, 0.32);
      rise = 0.071 + 0.035 * rock;
      roll = 0.34;
      nod = -0.13;
      break;
    case "clap":
      both(0.083 + 0.25 * Math.abs(Math.sin(t * 9)), 0.08 + 0.053 * rock, 0.48);
      nod = 0.13 * Math.sin(t * 18);
      rise = 0.052 * Math.abs(rock);
      break;
    case "shock":
      both(0.252, 0.35 + 0.015 * pulse, 0.232);
      lean = -0.19;
      nod = 0.11;
      rise = 0.13 * Math.exp(-3 * t) * Math.sin(t * 10);
      break;
    case "rage":
      for (const s of [-1, 1]) reach(s, s * 0.34, 0.08 + 0.14 * s * pulse, 0.41);
      lean = 0.21;
      nod = 0.1 * pulse;
      yaw = 0.084 * Math.sin(t * 24);
      rise = 0.064 * bounce;
      break;
    case "cry":
      for (const s of [-1, 1])
        reach(s, s * (0.155 + 0.087 * Math.sin(t * 8)), 0.43 + 0.021 * pulse, 0.353);
      lean = 0.18;
      roll = 0.11 * rock;
      rise = 0.029 * bounce;
      break;
    case "flex":
      both(0.53, 0.32 + 0.054 * rock, 0.14);
      lean = -0.1;
      turn = 0.28 * rock;
      yaw = -turn;
      nod = -0.16;
      break;
    case "dab":
      reach(1, -0.064, 0.394, 0.364);
      reach(-1, -0.914, 0.286, 0.126);
      tilt = 0.27;
      nod = 0.34;
      yaw = 0.5;
      roll = -0.27;
      rise = 0.04 * rock;
      break;
  }
  body.rotation.set(lerp(body.rotation.x, lean, m), turn * m, lerp(body.rotation.z, tilt, m));
  body.position.y = lerp(body.position.y, rise, m);
  head.rotation.set(
    lerp(head.rotation.x, nod, m),
    lerp(head.rotation.y, yaw, m),
    lerp(head.rotation.z, roll, m),
  );
}

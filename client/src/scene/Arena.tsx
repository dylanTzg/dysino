import { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { RoundedBox, Sparkles } from "@react-three/drei";
import * as T from "three";
import {
  colors,
  emotes,
  seats,
  spills,
  peels,
  stools,
  gates,
  stationsBar,
  fruits,
  type PartyState,
  type Runner,
} from "@blackjack/shared";
import { Skyline, Mascot, Counter, TableTop } from "./ArenaDecor";
import { Studio, Shadow } from "./Studio";
import Character from "./Character";
import ProjectedLabel from "./ProjectedLabel";
import { useGesture } from "../ui/Social";

function wood(game: string) {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 768;
  const g = c.getContext("2d")!;
  let seed = 72;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.fillStyle = "#130f23";
  g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 16; i++)
    for (let j = -1; j < 4; j++) {
      const x = j * 277 + (i % 3) * 81,
        y = i * 48;
      g.fillStyle = ["#4b3442", "#543442", "#523745", "#483244"][Math.floor(rnd() * 4)];
      g.fillRect(x, y, 276, 47);
      for (let n = 0; n < 80; n++) {
        g.fillStyle = n % 2 ? "#0000001c" : "#ffd39411";
        g.fillRect(x + rnd() * 181, y + rnd() * 46, rnd() * 90, 0.8);
      }
    }
  g.strokeStyle = "#f1b878";
  g.lineWidth = 3;
  g.strokeRect(21, 21, 982, 726);
  g.strokeRect(28, 28, 968, 712);
  g.beginPath();
  g.arc(512, 384, 146, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = "#f1b87855";
  g.font = "180px Georgia";
  g.textAlign = "center";
  g.fillText("♠", 512, 442);
  if (game === "fight") {
    g.save();
    g.translate(512, 384);
    g.scale(1, 0.75);
    for (const r of [333, 346, 405, 455, 474]) {
      g.strokeStyle = r === 405 ? "#8b294d" : "#dfa765";
      g.lineWidth = r === 405 ? 101 : 4;
      g.beginPath();
      g.arc(0, 0, r, 0, Math.PI * 2);
      g.stroke();
    }
    for (let i = 0; i < 32; i++) {
      g.rotate(Math.PI / 16);
      g.fillStyle = "#ffcc7b";
      g.font = "bold 44px Georgia";
      g.fillText(i % 4 === 0 ? "★" : "◆", 0, -392);
    }
    g.restore();
  }
  if (game === "bird" || game === "bar") {
    g.fillStyle = game === "bird" ? "#06695992" : "#7516456e";
    g.fillRect(0, 0, 1024, 768);
    for (let i = 0; i < 4; i++) {
      g.save();
      g.translate(i % 2 ? 954 : 70, i < 2 ? 70 : 698);
      g.rotate((i * Math.PI) / 2);
      g.fillStyle = "#f1ca8959";
      g.font = "65px Georgia";
      g.fillText(["♠", "♣", "♥", "♦"][i], 0, 18);
      g.restore();
    }
  }
  if (game === "bomb") {
    g.save();
    g.translate(512, 384);
    for (let i = 0; i < 4; i++) {
      const length = i % 2 ? 344 : 478,
        offset = i % 2 ? 473 : 348;
      g.fillStyle = "#db994daa";
      for (let x = -length + 10; x < length - 25; x += 36) {
        g.beginPath();
        g.moveTo(x, offset);
        g.lineTo(x + 17, offset);
        g.lineTo(x + 29, offset - 18);
        g.lineTo(x + 12, offset - 18);
        g.fill();
      }
      g.rotate(Math.PI / 2);
    }
    g.restore();
  }
  if (game === "race") {
    g.fillStyle = "#353349";
    g.fillRect(0, 0, 1024, 768);
    for (let i = 0; i < 32000; i++) {
      g.fillStyle = i % 2 ? "#0000001a" : "#ffffff10";
      g.fillRect(rnd() * 1024, rnd() * 768, 2, 2);
    }
    g.beginPath();
    g.roundRect(16, 16, 992, 736, 155);
    g.strokeStyle = "#f2bc62";
    g.lineWidth = 7;
    g.stroke();
    g.setLineDash([35, 28]);
    g.beginPath();
    g.roundRect(137, 137, 750, 494, 99);
    g.strokeStyle = "white";
    g.lineWidth = 5;
    g.stroke();
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 12; j++) {
        g.fillStyle = (i + j) % 2 ? "#121224" : "#fff";
        g.fillRect(183 + i * 14, 570 + j * 14, 14, 14);
      }
  }
  if (game === "sun") {
    for (let i = 1; i <= 5; i++) {
      g.fillStyle = "#ffedc986";
      g.fillRect(i * 171, 0, 3, 768);
    }
  }
  if (game === "chairs") {
    for (let i = 0; i < 12; i++)
      for (let j = 0; j < 10; j++) {
        g.fillStyle = ["#f5428f45", "#2fffc535", "#bea3ff47", "#ffc15842"][Math.floor(rnd() * 4)];
        g.fillRect(i * 85 + 2, j * 77 + 2, 81, 73);
      }
  }
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function Label({ text, y = 1 }: { text: string; y?: number }) {
  return (
    <ProjectedLabel local position={[0, y, 0]} distanceFactor={17}>
      <span className="arc-icon">{text}</span>
    </ProjectedLabel>
  );
}
function Disk({ r, color, y = 0.02 }: { r: number; color: string; y?: number }) {
  return (
    <mesh position-y={y} rotation-x={-Math.PI / 2}>
      <circleGeometry args={[r, 48]} />
      <meshStandardMaterial color={color} />
    </mesh>
  );
}
function WC() {
  return (
    <group>
      <mesh position-y={0.29}>
        <cylinderGeometry args={[0.45, 0.29, 0.45, 24]} />
        <meshStandardMaterial color="ivory" />
      </mesh>
      <RoundedBox args={[0.86, 0.8, 0.33]} radius={0.08} position={[0, 0.66, -0.42]}>
        <meshStandardMaterial color="#dbebff" />
      </RoundedBox>
      <mesh rotation-x={Math.PI / 2} position-y={0.54}>
        <torusGeometry args={[0.39, 0.075, 8, 32]} />
        <meshStandardMaterial color="#83ecf6" />
      </mesh>
      {[-1, 1].flatMap((a) =>
        [-1, 1].map((b) => (
          <mesh key={a + ":" + b} position={[a * 0.38, 0.17, b * 0.32]} rotation-z={Math.PI / 2}>
            <cylinderGeometry args={[0.175, 0.175, 0.13, 12]} />
            <meshStandardMaterial color="#100c1e" />
          </mesh>
        )),
      )}
    </group>
  );
}
function Pawn({ p, s, me }: { p: Runner; s: PartyState; me: boolean }) {
  const ref = useRef<T.Group>(null),
    model = useRef<T.Group>(null),
    lean = useRef<T.Group>(null),
    head = useRef<T.Group>(null),
    stride = useRef(0);
  const gesture = useGesture(p.id);
  const racing = s.game === "race",
    sat = s.game === "chairs" && p.carry >= 0;
  useFrame(({ clock }, dt) => {
    const o = ref.current!,
      g = model.current!,
      t = clock.elapsedTime;
    const speed = Math.hypot(p.vx, p.vz);
    o.position.x = T.MathUtils.damp(o.position.x, p.x, 21, dt);
    o.position.z = T.MathUtils.damp(o.position.z, p.z, 21, dt);
    g.position.y = T.MathUtils.damp(g.position.y, p.y, 25, dt);
    g.rotation.z = p.heldBy ? 1.49 : p.out ? t * 9 : p.stun > 0 ? Math.sin(22 * t) * 0.58 : 0;
    g.position.x = T.MathUtils.damp(g.position.x, p.heldBy ? 0.82 : 0, 26, dt);
    if (p.heldBy) g.rotation.y = 0;
    else if (speed > 0.2 || sat) {
      const yaw = sat ? 0 : Math.atan2(p.vx, p.vz);
      g.rotation.y +=
        Math.atan2(Math.sin(yaw - g.rotation.y), Math.cos(yaw - g.rotation.y)) *
        (1 - Math.exp(-15 * dt));
    }
    stride.current = Math.min(1, speed * 0.3) * Math.sin(t * 14);
    if (lean.current) lean.current.rotation.x = p.out ? t * 8 : Math.min(0.33, speed * 0.035);
  });
  const crown =
    s.carrier === p.id
      ? s.game === "bomb"
        ? "💣"
        : "🐔"
      : p.stun > 0
        ? "💫"
        : s.game === "bar" && p.carry >= 0
          ? fruits[p.carry]
          : "";
  const color = colors[p.seat];
  return (
    <group ref={ref} visible={!p.out || p.y > -3}>
      {!p.out && !p.heldBy && (
        <>
          <Shadow size={1.75} depth={1.23} y={0.051} opacity={Math.max(0.15, 0.83 - p.y * 0.31)} />
          <mesh position-y={0.061} rotation-x={Math.PI / 2}>
            <torusGeometry args={[0.48, me ? 0.056 : 0.023, 6, 36]} />
            <meshBasicMaterial color={s.carrier === p.id ? "#ff3e53" : color} />
          </mesh>
        </>
      )}
      <group ref={model}>
        {s.carrier === p.id && !p.out && (
          <group position={[0.46, 1.43, 0]} scale={0.81}>
            <Mascot bomb={s.game === "bomb"} hot={s.signal === "Ça brûle !"} />
          </group>
        )}
        {racing && <WC />}
        <group position-y={racing ? 0.16 : 0} scale={racing ? 0.64 : 0.78}>
          <Character portrait
            seat={p.seat}
            stride={sat || racing ? undefined : stride}
            outfit={p.skin}
            extra={p.extra}
            headRef={head}
            leanRef={lean}
            gesture={gesture ?? (s.signal === "Danse" ? emotes[2] : undefined)}
            reaction={p.out ? "lose" : sat || (s.game === "fight" && p.carry >= 0) ? "win" : undefined}
          />
        </group>
      </group>
      {!p.out && !p.heldBy && (
        <ProjectedLabel local
          position={[
            0,
            (s.carrier === p.id || (s.game === "fight" && p.carry >= 0) ? 2.9 : 2.1) + p.y,
            0,
          ]}
          distanceFactor={18}
        >
          <span className="arc-tag" data-me={me} style={{ borderColor: color }}>
            {crown}
            {me ? "TOI" : p.name}{racing?" · "+p.score+"/8":s.game==="bird"?" · "+Math.floor(p.score)+"s":""}
          </span>
        </ProjectedLabel>
      )}
    </group>
  );
}
function Molten() {
  const uniforms = useMemo(() => ({ time: { value: 0 } }), []);
  const still = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  useFrame(({ clock }) => {
    if (!still) uniforms.time.value = clock.elapsedTime * 0.42;
  });
  return (
    <shaderMaterial
      uniforms={uniforms}
      vertexShader={`varying vec2 tile;void main(){tile=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`}
      fragmentShader={`varying vec2 tile;
 uniform float time;
 void main(){
   vec2 p=tile*vec2(12.,10.);
   p+=.22*sin(p.yx*2.7+time)+.05*sin(p.yx*8.-time);
   float d1=9.,d2=9.;
   for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
     vec2 o=vec2(float(i),float(j));
     vec2 b=floor(p)+o;
     vec2 r=fract(sin(vec2(dot(b,vec2(14.,86.)),dot(b,vec2(121.,43.))))*7683.);
     float d=length(o+.5+.36*sin(time+6.28*r)-fract(p));
     d2=min(d2,max(d,d1));d1=min(d,d1);
   }
   float glow=exp(-6.*(d2-d1));
   vec3 base=mix(vec3(.085,.006,.015),vec3(.69,.038,.006),glow);
   gl_FragColor=vec4(base+pow(glow,3.)*vec3(.6,.4,.065),1.);
   #include <colorspace_fragment>
 }`}
    />
  );
}
function Stage({ s, id }: { s: PartyState; id: string }) {
  const { size, camera } = useThree();
  useEffect(() => {
    camera.position.set(0, 15, 10);
    camera.lookAt(0, 1, 0);
    camera.zoom = Math.min(size.width / 13, size.height / 11.1);
    camera.updateProjectionMatrix();
  }, [size, camera]);
  const map = useMemo(() => wood(s.game), [s.game]);
  useEffect(() => () => map.dispose(), [map]);
  const g = s.game,
    focus = s.players.find((q) => q.id === id)!;
  const lava = g === "lava" && s.elapsed >= 5;
  const lit =
    g === "sun"
      ? s.signal === "Vert"
        ? "#4dfaab"
        : s.signal === "Orange"
          ? "orange"
          : "#f63252"
      : g === "chairs" && s.signal === "STOP"
        ? "#ff3e80"
        : "#a281ff";
  return (
    <>
      <Skyline color={lit} />
      <Studio power={0.34} />
      <hemisphereLight args={["#fff2de", "#6e557d", 1.17]} />
      <directionalLight position={[5, 12, 6]} intensity={2.2} />
      <pointLight position={[-4, 4, -3]} intensity={26} color="#8f68ff" />
      <pointLight position={[4, 3, 3]} intensity={20} color="#ff5088" />
      <Sparkles count={64} scale={[16, 4, 12]} color="#ffcb77" size={3} />
      {g === "fight" ? (
        <>
          <group scale={[s.radius,1,s.radius]}>
          <mesh position-y={-0.32}>
            <cylinderGeometry args={[1, .96, 0.61, 64]} />
            <meshStandardMaterial color="#742644" />
          </mesh>
          <mesh rotation-x={-Math.PI / 2}>
            <circleGeometry args={[1, 72]} />
            <meshStandardMaterial map={map} />
          </mesh>
          <mesh rotation-x={Math.PI / 2}>
            <torusGeometry args={[1, 0.02, 8, 72]} />
            <meshBasicMaterial color="#ff4276" />
          </mesh>
          </group>
        </>
      ) : (
        <>
          <RoundedBox args={[12, 0.52, 10]} radius={0.09} position-y={-0.27}>
            <meshStandardMaterial color="#321a49" />
          </RoundedBox>
          <mesh rotation-x={-Math.PI / 2}>
            <planeGeometry args={[12, 10]} />
            {lava ? <Molten /> : <meshStandardMaterial map={map} roughness={0.69} />}
          </mesh>
          {[-1, 1].map((n) => (
            <group key={n}>
              <mesh position={[0, 0.04, n * 5]}>
                <boxGeometry args={[12, 0.09, 0.07]} />
                <meshBasicMaterial color={lit} />
              </mesh>
              <mesh position={[n * 6, 0.04, 0]}>
                <boxGeometry args={[0.07, 0.09, 10]} />
                <meshBasicMaterial color={lit} />
              </mesh>
            </group>
          ))}
        </>
      )}
      {g === "chairs" &&
        seats(s.objects.length).map((a, i) => (
          <group position={[a.x, 0, a.z]} key={i}>
            {s.signal==="STOP" && s.objects[i]<0 && <Disk r={.81} color="#48ffc1" y={.04}/>}
            <mesh position-y={0.28}>
              <cylinderGeometry args={[0.42, 0.28, 0.56, 22]} />
              <meshStandardMaterial color="#ffce76" />
            </mesh>
            <RoundedBox args={[0.91, 0.24, 0.87]} radius={0.11} position-y={0.56}>
              <meshStandardMaterial color="#bb2858" />
            </RoundedBox>
            <RoundedBox args={[0.86, 0.83, 0.17]} radius={0.08} position={[0, 0.89, -0.39]}>
              <meshStandardMaterial color="#ef427c" />
            </RoundedBox>
          </group>
        ))}
      {g === "bird" && !s.carrier && (
        <group position={[s.bird.x, 0, s.bird.z]}>
          <Disk color="#ffc34e" r={0.5} />
          <Mascot />
        </group>
      )}
      {g === "lava" &&
        s.objects.map((i, j) => (
          <group position={[stools[i].x, 0, stools[i].z]} key={i}>
            <TableTop danger={j === 0 && s.objects.length > 1 && lava} />
          </group>
        ))}
      {g === "race" && (
        <>
          <group position-y={0.88}>
            <Label text="🚽  TURBO CUP" y={0.05} />
          </group>
          <RoundedBox args={[5, 0.72, 3]} radius={0.22} position-y={0.36}>
            <meshStandardMaterial color="#352252" />
          </RoundedBox>
          {gates.map((a, i) => (
            <group key={i} position={[a.x, 0.02, a.z]}>
              <Disk r={1.14} color={focus.score % 4 === i ? "#45dd9a" : "#442758"} />
              <Label text={focus.score % 4 === i ? "🏁" : String(i + 1)} y={0.15} />
            </group>
          ))}
        </>
      )}
      {(g === "race" || g === "bar") &&
        (g === "bar" ? spills : peels).map((a, i) => (
          <group key={i} position={[a.x, 0, a.z]}>
            <Disk r={0.43} color={g === "bar" ? "#36b5f0" : "#efbd43"} />
            {g === "race" && <Label text="🍌" y={0.1} />}
          </group>
        ))}
      {g === "bar" &&
        stationsBar.map((a, i) => (
          <group key={i} position={[a.x, 0, a.z]}>
            {i===(focus.carry===s.order?3:s.order)&&<Disk r={1.42} color="#62ffd5" y={.011}/>}
            <Disk r={1.12} color={i === 3 ? "#197357" : "#a73f64"} />
            <Counter bar={i === 3} />
            <Label text={fruits[i] ?? "🍹"} y={1.13} />
          </group>
        ))}
      {g === "sun" && (
        <group position={[0, 0.06, -4]}>
          <mesh>
            <boxGeometry args={[11, 0.06, 0.18]} />
            <meshBasicMaterial color={lit} />
          </mesh>
          <Label text={s.signal === "Rouge" ? "🥊" : "🏁"} />
        </group>
      )}
      {s.players.map((p) => (
        <Pawn key={p.id} p={p} me={id === p.id} s={s} />
      ))}
    </>
  );
}
export function Arena({ s, id }: { s: PartyState; id: string }) {
  return (
    <Canvas orthographic dpr={[1, 1.4]} camera={{ position: [0, 15, 10], near: 0.1, far: 60 }}>
      <Stage s={s} id={id} />
    </Canvas>
  );
}

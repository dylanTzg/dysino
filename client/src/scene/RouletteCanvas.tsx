import { tr } from "../i18n";
import { reactionFor } from "./Character";
import { WinBurst } from "./Particles";
import { memo, useMemo, useEffect } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { spinMs, VIP_ROULETTE_MIN, type RouletteSnapshot } from "@blackjack/shared";
import Ambiance from "./Ambiance";
import { CasinoFloor } from "./Table";
import Dealer from "./Dealer";
import { AVATAR_SHIRT_COLORS } from "./layout";
import Chip from "./Chip";
import { chipValues } from "../chipValues";
import PlayerAvatar from "./PlayerAvatar";
import RouletteWheel from "./RouletteWheel";
import RouletteFelt from "./RouletteFelt";
import {Studio,Surface} from "./Studio";
import RightClickGuard from "./RightClickGuard";

interface Props {
  table: RouletteSnapshot;
  selfId: string;
  onPlace?: (id: string) => void;
  onSceneLost?: () => void;
}
const wheelX = -2.79;
const seats: [number, number][] = [
  [-3.97, -3.04],
  [3.58, -3.04],
  [-5.66, 0.35],
  [5.66, 0.35],
  [-0.62, 3.06],
];

function Camera({ table, reduced }: { table: RouletteSnapshot; reduced: boolean }) {
  useFrame(({ camera, size }) => {
    const cam = camera as THREE.PerspectiveCamera;
    const aspect = size.width / size.height;
    const spin = table.phase === "spinning";
    const left = table.phaseEndsAt - Date.now();
    const focus = reduced
      ? 0
      : spin
        ? THREE.MathUtils.smoothstep(spinMs - left, 0, 1200)
        : table.phase === "settlement"
          ? THREE.MathUtils.smoothstep(left, 3700, 4800)
          : 0;
    // Entrée en diagonale puis resserrement sur la bille en fin de course.
    const sweep = Math.sin(focus * Math.PI);
    const tension = spin && !reduced ? THREE.MathUtils.smoothstep(spinMs-left, spinMs-2600, spinMs)
      : table.phase === "settlement" && !reduced ? THREE.MathUtils.smoothstep(left, 5050, 5980) : 0;
    const x = wheelX * focus * 0.8;
    const span = THREE.MathUtils.lerp(
      Math.max(8.15, 13.7 / aspect),
      Math.max(6.6, 8.5 / aspect) * (1 - tension * .065),
      focus,
    );
    const dist = span / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)));
    const pitch = THREE.MathUtils.lerp(0.702, 1.035, focus);
    const y = 1.28 + focus * 0.09;
    const z = THREE.MathUtils.lerp(-0.4, -0.65, focus);
    cam.position.set(x + sweep * dist * .085, y + dist * Math.sin(pitch), z + dist * Math.cos(pitch));
    cam.lookAt(x, y, z);
    cam.rotateZ(.09*sweep - .045*tension);
  });
  return null;
}

function SeatTag({ text, x, z, color }: { text: string; x: number; z: number; color: string }) {
  const tag = useMemo(() => {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d")!;
    ctx.font = "600 36px system-ui";
    const width = Math.min(480, Math.ceil(ctx.measureText(text).width) + 100);
    canvas.width = width;
    canvas.height = 78;
    ctx.fillStyle = "#041b1bef";
    ctx.strokeStyle = "#e9c384";
    ctx.lineWidth = 2;
    ctx.beginPath();
    if(typeof ctx.roundRect==="function")ctx.roundRect(2, 2, width - 4, 74, 37);
    else ctx.rect(2, 2, width - 4, 74);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.fillStyle = color;
    ctx.arc(38, 39, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = "600 36px system-ui";
    ctx.fillStyle = "#fff6e2";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 67, 38, width - 92);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
  }, [text, color]);
  useEffect(() => () => tag.dispose(), [tag]);
  return (
    <sprite position={[x, 2.52, z]} scale={[tag.image.width / 214, 0.365, 1]}>
      <spriteMaterial map={tag} transparent depthTest={false} depthWrite={false} />
    </sprite>
  );
}

function Furniture({vip}:{vip:boolean}) {
  return (
    <>
      <CasinoFloor />
      <Ambiance title={vip?"ROULETTE VIP":"THE DYSINO"} />
      <RoundedBox args={[9.87, 0.84, 4.52]} radius={0.3} position-y={0.45}>
        <Surface type="walnut" color={vip?"#30213d":"#713227"}/>
      </RoundedBox>
      <RoundedBox args={[10.2, 0.36, 4.87]} radius={0.17} position-y={0.9} castShadow>
        <Surface type="hide" color={vip?"#4a2d68":"#421c27"}/>
      </RoundedBox>
      <RoundedBox args={[10.21, 0.055, 4.88]} radius={0.025} position-y={0.89}>
        <Surface type="brass" color="#ffd178"/>
      </RoundedBox>
      <RoundedBox args={[9.92, 0.1, 4.55]} radius={0.048} position-y={1.04}>
        <meshStandardMaterial color="#d3a255" />
      </RoundedBox>
      <RoundedBox args={[9.83, 0.08, 4.45]} radius={0.038} position-y={1.06} receiveShadow>
        <Surface type="velvet" color={vip?"#52326d":"#07614c"}/>
      </RoundedBox>
      <RoundedBox args={[9.91, 0.067, 4.56]} radius={0.03} position-y={0.36}>
        <meshStandardMaterial color="#bc8035" metalness={0.3} />
      </RoundedBox>
      {vip&&[.25,.48,.66].map(height=><RoundedBox key={height} args={[9.92,.045,4.57]} radius={.018} position-y={height}>
        <Surface type="brass" color="#ffcc72"/>
      </RoundedBox>)}
      <group position={[-0.16, 1.14, -1.89]} scale={0.83}>
        <RoundedBox args={[1.96, 0.122, 0.45]} radius={0.045}>
          <meshStandardMaterial color="#271626" />
        </RoundedBox>
        {chipValues.map(({ color, value }, i) => (
          <group key={value} position-x={(i - 2.5) * 0.315}>
            {[0, 1, 2].map((n) => (
              <Chip
                key={n}
                position={[0, 0.078 + n * 0.034, 0]}
                color={color}
                label={String(value)}
                rotationY={Math.PI / 2}
              />
            ))}
          </group>
        ))}
      </group>
      {[-1, 1].map((s) => (
        <group key={s} position={[1.97, 1.106, 1.877 * s]}>
          <mesh rotation-x={-Math.PI / 2}>
            <planeGeometry args={[4.72, 0.016]} />
            <meshBasicMaterial color="#c6a463" />
          </mesh>
          {[-1, 0, 1].map((i) => (
            <mesh key={i} position-x={2.36 * i} rotation={[-Math.PI / 2, 0, Math.PI / 4]}>
              <planeGeometry args={[0.099, 0.099]} />
              <meshBasicMaterial color="#eac783" />
            </mesh>
          ))}
        </group>
      ))}
    </>
  );
}
const RoomDecor = memo(Furniture);

function Scene({ table, selfId, onPlace, onSceneLost }: Props) {
  const small = useThree((state) => state.size.width < 780);
  const canvas = useThree((state) => state.gl.domElement);
  useEffect(()=>{
    if(!onSceneLost)return;
    canvas.addEventListener("webglcontextlost",onSceneLost);
    return ()=>canvas.removeEventListener("webglcontextlost",onSceneLost);
  },[canvas,onSceneLost]);
  const reduced = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const spinning = table.phase === "spinning";
  const paid = table.phase === "settlement";
  const vip = table.minBet === VIP_ROULETTE_MIN;
  const { history } = table;
  return (
    <>
      <Camera table={table} reduced={reduced} />
      <color attach="background" args={["#160c20"]} />
      <hemisphereLight args={["#fff1d2", "#643346", 1.33]} />
      <directionalLight
        position={[3, 8, 4]}
        intensity={1.55}
        color="#ffeddb"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-7}
        shadow-camera-right={7}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
        shadow-normalBias={0.012}
      />
      <pointLight position={[-4, 4, -4]} color="#ff8f7a" intensity={20} />
      <pointLight position={[5, 4, -6]} color="#6fcaff" intensity={30} />
      <RoomDecor vip={vip}/>
      <group position={[wheelX, 1.105, 0]}>
        <RouletteWheel
          result={table.result}
          previous={history.at(paid ? -2 : -1) ?? -1}
          spinEnd={spinning ? table.phaseEndsAt : 0}
          reduced={reduced}
          vip={vip}
        />
      </group>
      <RouletteFelt table={table} selfId={selfId} onPlace={onPlace} />
      <group position={[1.92, 0, -2.72]}>
        <Dealer
          reaction={
            paid
              ? reactionFor(-Object.values(table.players).reduce((sum, p) => sum + p.payout, 0))
              : undefined
          }
          phase={spinning ? "dealer" : "betting"}
          cardCount={spinning ? 1 : 0}
          total={0}
          soft={false}
          showTotal={false}
          message=""
        />
      </group>
      {Object.entries(table.players).map(([id, p]) => {
        const i = p.seat;
        const extra=i-seats.length;
        const angle=(extra%14)*Math.PI*2/14;
        const radius=Math.floor(extra/14)*1.5;
        const [x,z]=seats[i]??[Math.sin(angle)*(7+radius),Math.cos(angle)*(4.7+radius)];
        return (
          <group key={id}>
            <PlayerAvatar playerId={id} outfit={p.skin} extra={p.extra}
              reaction={
                p.wagers.length
                  ? paid
                    ? reactionFor(p.payout)
                    : spinning
                      ? "wait"
                      : undefined
                  : undefined
              }
              seatIndex={i}
              placement={{ position: [x, 0, z], rotationY: Math.atan2(-x, -z) }}
              isActive={paid ? p.payout > 0 : p.wagers.length > 0}
              connected={p.connected}
              name={id === selfId ? p.name + tr(" (vous)") : p.name}
              showName={false}
            />
            {paid && p.payout > 0 && !reduced && (
              <WinBurst trigger={table.round} position={[x, 2.1, z]} />
            )}
            {!small && !spinning && !paid && i !== 4 && (
              <SeatTag
                text={id === selfId ? p.name + tr(" (vous)") : p.name}
                x={x}
                z={z}
                color={AVATAR_SHIRT_COLORS[i%AVATAR_SHIRT_COLORS.length]}
              />
            )}
          </group>
        );
      })}
    </>
  );
}

export default memo(function RouletteCanvas(props: Props) {
  return (
    <Canvas
      shadows="percentage"
      flat
      dpr={[1, 1.5]}
      camera={{ position: [0, 8, 9], fov: 39, near: 0.1, far: 90 }}
      gl={{ antialias: true, powerPreference: "high-performance" }}
    >
      <RightClickGuard />
      <Studio power={.3}/>
      <Scene {...props} />
    </Canvas>
  );
});

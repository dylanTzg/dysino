import {tr, useLanguage} from "../i18n";
import { useEffect, useMemo, useState } from "react";
import { type ThreeEvent } from "@react-three/fiber";
import { useCursor } from "@react-three/drei";
import * as THREE from "three";
import { multiplier, outsideBets, pocketColor, type RouletteSnapshot } from "@blackjack/shared";
import { chipValues, vipStack } from "../chipValues";
import { VIP_ROULETTE_MIN } from "@blackjack/shared";
import Chip from "./Chip";

const cells = [{ id: "0", x: 0, y: 0, w: 1, h: 3 }];
for (let y = 0; y < 3; y++) {
  for (let x = 1; x <= 12; x++) cells.push({ id: String(x * 3 - y), x, y, w: 1, h: 1 });
  cells.push({ id: "c" + (3 - y), x: 13, y, w: 1, h: 1 });
}
["d1", "d2", "d3"].forEach((id, i) => cells.push({ id, x: 1 + i * 4, y: 3, w: 4, h: 1 }));
["low", "even", "red", "black", "odd", "high"].forEach((id, i) =>
  cells.push({ id, x: 1 + i * 2, y: 4, w: 2, h: 1 }),
);

const width = 5.28,
  depth = 3.12;
const labels: Record<string, string> = outsideBets;
const colors: Record<string, string> = { red: "#ba263c", black: "#142027", green: "#067f58" };
function drawFelt(result: number) {
  const canvas = document.createElement("canvas");
  canvas.width = 1680;
  canvas.height = 1000;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#095344";
  ctx.fillRect(0, 0, 1680, 1000);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const { id, x, y, w, h } of cells) {
    const color = Number.isInteger(+id) ? pocketColor(+id) : id;
    const wins = result >= 0 && multiplier(id, result) > 0;
    ctx.fillStyle = colors[color] ?? "#0b5645";
    ctx.fillRect(x * 120, y * 200, w * 120, h * 200);
    const light=ctx.createLinearGradient(0,y*200,0,(y+h)*200);
    light.addColorStop(0,"#fff4d119");light.addColorStop(.33,"#ffffff04");light.addColorStop(1,"#040e1680");
    ctx.fillStyle=light;
    ctx.fillRect(x*120,y*200,w*120,h*200);
    ctx.strokeStyle = wins ? "#ffdb68" : "#f2dfad";
    ctx.lineWidth = wins ? 16 : 4;
    ctx.strokeRect(x * 120 + 3, y * 200 + 3, w * 120 - 6, h * 200 - 6);
    ctx.strokeStyle="#ffe5a355";
    ctx.lineWidth=2;
    ctx.strokeRect(x*120+10,y*200+10,w*120-20,h*200-20);
    ctx.fillStyle = "#fff6e3";
    ctx.font = Number.isInteger(+id) ? "bold 78px Georgia" : "bold 54px Arial";
    ctx.fillText(
      id.startsWith("c") ? "2:1" : tr(labels[id] ?? id),
      (x + w / 2) * 120,
      (y + h / 2) * 200 - 33,
      w * 120 - 12,
    );
  }
  const grain=document.createElement("canvas");
  grain.width=grain.height=128;
  const g=grain.getContext("2d")!,image=g.createImageData(128,128);
  let seed=23;
  for(let i=0;i<image.data.length;i+=4){
    seed=Math.imul(seed,1664525)+1013904223|0;
    image.data[i]=image.data[i+1]=image.data[i+2]=seed>>>24;
    image.data[i+3]=28;
  }
  g.putImageData(image,0,0);
  ctx.globalCompositeOperation="overlay";
  ctx.fillStyle=ctx.createPattern(grain,"repeat")!;
  ctx.fillRect(0,0,1680,1000);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
function locate(event: ThreeEvent<PointerEvent | MouseEvent>) {
  if (!event.uv) return;
  const x = event.uv.x * 14,
    y = (1 - event.uv.y) * 5;
  return cells.find((c) => x >= c.x && x < c.x + c.w && y >= c.y && y < c.y + c.h);
}

interface Props {
  table: RouletteSnapshot;
  selfId: string;
  onPlace?: (id: string) => void;
}
export default function RouletteFelt({ table, selfId, onPlace }: Props) {
  const [hover, setHover] = useState<(typeof cells)[number]>();
  const result = table.phase === "settlement" ? table.result : -1;
  const language = useLanguage();
  const texture = useMemo(() => drawFelt(result), [result, language]);
  useEffect(() => () => texture.dispose(), [texture]);
  const piles = useMemo(() => {
    const totals = new Map<string, number>();
    for (const player of Object.values(table.players)) {
      for (const { spot, amount } of player.wagers) totals.set(spot, (totals.get(spot) ?? 0) + amount);
    }
    const mine = table.players[selfId]?.wagers ?? [];
    return cells
      .filter((c) => totals.has(c.id))
      .map((c) => {
        const personal = mine.reduce((sum, w) => w.spot === c.id ? sum + w.amount : sum, 0);
        const own = personal > 0;
        const amount = own ? personal : totals.get(c.id)!;
        const values = table.minBet === VIP_ROULETTE_MIN ? vipStack : chipValues;
        const color = values.find((v) => v.value <= amount)?.color ?? "#b52633";
        return { c, amount, own, color };
      });
  }, [table.players, table.minBet, selfId]);
  useCursor(Boolean(hover && onPlace));
  return (
    <group position={[1.97, 1.105, 0]}>
      <mesh
        rotation-x={-Math.PI / 2}
        onPointerMove={(event) => setHover(locate(event))}
        onPointerOut={() => setHover(undefined)}
        onClick={(event) => {
          const cell = locate(event);
          if (cell && event.delta < 6) onPlace?.(cell.id);
        }}
      >
        <planeGeometry args={[width, depth]} />
        <meshBasicMaterial map={texture} />
      </mesh>
      {hover && onPlace && (
        <mesh
          rotation-x={-Math.PI / 2}
          position={[
            ((hover.x + hover.w / 2 - 7) * width) / 14,
            0.006,
            ((hover.y + hover.h / 2 - 2.5) * depth) / 5,
          ]}
        >
          <planeGeometry args={[(hover.w * width) / 14, (hover.h * depth) / 5]} />
          <meshBasicMaterial color="#ffe898" transparent opacity={0.35} depthWrite={false} />
        </mesh>
      )}
      {piles.map(({ c, amount, own, color }) => (
        <group
          key={c.id}
          position={[
            ((c.x + c.w / 2 - 7) * width) / 14,
            0.023,
            ((c.y + c.h / 2 - 2.5) * depth) / 5 + 0.139,
          ]}
          scale={1}
        >
          {own && (
            <mesh rotation-x={-Math.PI / 2} position-y={-0.012}>
              <ringGeometry args={[0.14, 0.171, 32]} />
              <meshBasicMaterial color="#ffe089" />
            </mesh>
          )}
          <Chip color={color} label={String(amount)} rotationY={Math.PI / 2} />
        </group>
      ))}
    </group>
  );
}

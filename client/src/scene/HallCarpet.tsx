import { useEffect, useMemo } from "react";
import * as T from "three";
import { lounge, cabaret, tableStations, shopStation, chessStations, hallBounds } from "@blackjack/shared";

const extent=2*(hallBounds.halfWidth+2);
function weave() {
  const tile = document.createElement("canvas");
  tile.width = tile.height = 2048;
  const c = tile.getContext("2d")!;
  c.translate(1024, 1024);
  c.scale(tile.width/extent, tile.height/extent);
  const gold = "#ca9658";
  function line(points: number[][], color = gold, width = 0.024) {
    c.beginPath();
    for (const [x, y] of points) c.lineTo(x!, y!);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
  function diamond(x: number, y: number, r: number, color = gold) {
    c.beginPath();
    c.moveTo(x, y - r);
    c.lineTo(x + r * 0.68, y);
    c.lineTo(x, y + r);
    c.lineTo(x - r * 0.68, y);
    c.fillStyle = color;
    c.fill();
  }
  function rug(x: number, y: number, w: number, h: number, color: string) {
    c.fillStyle = color;
    for (const d of [0, 0.07, 0.17]) {
      c.beginPath();
      c.roundRect(x - w / 2 + d, y - h / 2 + d, w - 2 * d, h - 2 * d, 0.34 - d);
      if (!d) c.fill();
      c.strokeStyle = d === 0.07 ? "#97623d" : gold;
      c.lineWidth = d === 0.07 ? 0.04 : 0.02;
      c.stroke();
    }
    for (const a of [-1, 1])
      for (const b of [-1, 1]) diamond(x + a * (w / 2 - 0.31), y + b * (h / 2 - 0.31), 0.103);
  }
  rug(0, 1, 2.45, 22, "#541832");
  for (let i = -9; i < 12; i++) diamond(0, i + 0.28, 0.08, "#93503b");
  rug(shopStation.x, shopStation.z+.45, 5.25, 2.88, "#261b34");
  for(const s of chessStations)rug(s.x,s.z,3.8,4.6,"#153435");
  rug(lounge.x + 0.97, lounge.z, 3.54, 6.6, "#381834");
  rug(cabaret.x - 1.08, cabaret.z, 3.14, 4.27, "#621636");
  for (const station of tableStations) {
    if (station.number !== 1) continue;
    c.save();
    c.translate(station.x, station.z);
    const shade = c.createRadialGradient(0, 0, 0.7, 0, 0, 2.64);
    shade.addColorStop(0, "#140e1d");
    shade.addColorStop(1, station.game === "blackjack" ? "#153a3b" : "#55192b");
    c.fillStyle = shade;
    for (const r of [2.64, 2.55, 2.24, 2.18]) {
      c.beginPath();
      c.arc(0, 0, r, 0, Math.PI * 2);
      if (r === 2.64) c.fill();
      c.strokeStyle = gold;
      c.lineWidth = r === 2.55 ? 0.045 : 0.02;
      c.stroke();
    }
    for (let i = 0; i < 48; i++) {
      c.rotate(Math.PI / 24);
      if (i % 3 === 0) diamond(0, 2.39, 0.113);
      else
        line(
          [
            [-0.08, 2.33],
            [0, 2.44],
            [0.08, 2.33],
          ],
          "#b37d55",
        );
    }
    c.restore();
  }
  // Rosace à l’entrée
  c.translate(0, 8.5);
  for (const r of [1.32, 1.23, 0.99]) {
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.fillStyle = "#3a142c";
    c.fill();
    c.strokeStyle = gold;
    c.lineWidth = 0.028;
    c.stroke();
  }
  for (let i = 0; i < 32; i++) {
    c.rotate(Math.PI / 16);
    diamond(0, 1.11, 0.062);
    if (i % 4 === 0)
      line(
        [
          [0, -0.52],
          [0, -0.92],
        ],
        gold,
        0.03,
      );
  }
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = "#efbd79";
  c.scale(0.01, 0.01);
  c.font = "125px Georgia";
  c.fillText("♠", 0, 6);
  // Fibres du velours et alternance du sens du tissage, intégrées aux niveaux de détail.
  const pixels = c.getImageData(0, 0, tile.width, tile.height);
  const bytes = pixels.data;
  let seed = 193;
  for (let i = 0; i < bytes.length; i += 4) {
    if (!bytes[i + 3]) continue;
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    const value = (seed >>> 24) / 255 - 0.5;
    const thread = ((i >> 2) ^ (i >> 13)) & 1;
    const grain = 1 + value * 0.24 + (thread ? 0.045 : -0.045);
    for (let k = i; k < i + 3; k++) bytes[k] = bytes[k] * grain;
  }
  c.putImageData(pixels, 0, 0);
  const map = new T.CanvasTexture(tile);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
export default function HallCarpet() {
  const map = useMemo(weave, []);
  useEffect(() => () => map.dispose(), [map]);
  return (
    <mesh position-y={0.012} rotation-x={-Math.PI / 2}>
      <planeGeometry args={[extent, extent]} />
      <meshStandardMaterial map={map} roughness={0.96} alphaTest={0.5} />
    </mesh>
  );
}

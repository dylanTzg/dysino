import type { PieceType } from "@blackjack/shared";
import { CanvasTexture, SRGBColorSpace } from "three";

// Silhouettes dessinées dans un carré de 64 unités, sans police système.
const icons: Record<PieceType, string> = {
  p: "M26 30 A11 11 0 1 1 38 30 Q38 39 46 44 L46 49 H18 V44 Q26 39 26 30Z",
  r: "M14 15H22V22H28V15H36V22H42V15H50V26L44 31H20L14 26Z M21 34H43L45 44H19Z M16 47H48V52H16Z",
  n: "M15 51V46 Q16 39 30 33 L32 28 L19 35 L12 30 L23 15 L22 9 L32 14 Q51 15 49 51Z M24 22 A2.7 2.7 0 1 0 29.4 22 A2.7 2.7 0 1 0 24 22Z",
  b: "M32 8 Q39 14 41 18 L30 31 L34 34 L44 22 Q51 33 41 41 H23 Q9 31 32 8Z M22 44H42L48 51H16Z",
  q: "M12 23L24 31L23 17L32 29L41 17L40 31L52 23L44 44H20Z M19 47H45L47 52H17Z",
  k: "M29 7H35V13H42V19H35V26H29V19H22V13H29Z M32 32 Q19 21 14 30 Q11 36 21 44H43 Q53 36 50 30 Q45 21 32 32Z M19 47H45V52H19Z",
};

const textures = new Map<string, CanvasTexture>();
export function chessSymbol(type: PieceType, white: boolean) {
  const key = type + white;
  const cached = textures.get(key);
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const g = canvas.getContext("2d")!;
  g.scale(4,4);
  const ink = "#16152a", ivory = "#fff7dd";
  const fill = g.createLinearGradient(0,0,20,64);
  fill.addColorStop(0,white?"#ffffff":"#383653");
  fill.addColorStop(1,white?"#ffeac2":"#09091a");
  g.fillStyle = white ? ink : "#edbf72";
  g.fillRect(0,0,64,64);
  g.fillStyle = fill;
  g.beginPath();
  g.arc(32,32,29.8,0,2*Math.PI);
  g.fill();
  g.fillStyle = white ? ink : ivory;
  g.fill(new Path2D(icons[type]),"evenodd");
  if (type==="q") {
    for(const [x,y] of [[12,21],[22,14],[42,14],[52,21]] as const) {
      g.beginPath();
      g.arc(x,y,3.3,0,2*Math.PI);
      g.fill();
    }
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  textures.set(key,map);
  return map;
}
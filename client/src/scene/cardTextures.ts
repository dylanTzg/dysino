import * as THREE from "three";
import { SUIT_IS_RED, SUIT_SYMBOL, type Card } from "@blackjack/shared";

/**
 * Textures de cartes générées procéduralement sur canvas :
 * aucun asset externe nécessaire (remplacable plus tard par des .glb Blender).
 */

const FACE_RED = "#b3282d";
const FACE_BLACK = "#1c1c28";
const FACE_BG = "#f5f0e6";

const faceCache = new Map<string, THREE.CanvasTexture>();

export function cardFaceTexture(card: Card): THREE.CanvasTexture {
  const key = `${card.rank}-${card.suit}`;
  const cached = faceCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 358;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = FACE_BG;
  ctx.fillRect(0, 0, 256, 358);
  ctx.strokeStyle = "#c9bfa8";
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 250, 352);

  const color = SUIT_IS_RED[card.suit] ? FACE_RED : FACE_BLACK;
  const symbol = SUIT_SYMBOL[card.suit];
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // Coin haut-gauche.
  ctx.font = "bold 68px Georgia, 'Times New Roman', serif";
  ctx.fillText(card.rank, 46, 54);
  ctx.font = "52px Georgia, 'Times New Roman', serif";
  ctx.fillText(symbol, 46, 114);

  // Coin bas-droit, tête bêche.
  ctx.save();
  ctx.translate(210, 304);
  ctx.rotate(Math.PI);
  ctx.font = "bold 68px Georgia, 'Times New Roman', serif";
  ctx.fillText(card.rank, 0, 0);
  ctx.font = "52px Georgia, 'Times New Roman', serif";
  ctx.fillText(symbol, 0, 58);
  ctx.restore();

  // Symbole central.
  ctx.font = "160px Georgia, 'Times New Roman', serif";
  ctx.fillText(symbol, 128, 192);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  faceCache.set(key, texture);
  return texture;
}

let backTexture: THREE.CanvasTexture | null = null;

export function cardBackTexture(): THREE.CanvasTexture {
  if (backTexture) return backTexture;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 358;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#7a1f2b";
  ctx.fillRect(0, 0, 256, 358);
  ctx.strokeStyle = FACE_BG;
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 236, 338);

  // Motif de losanges croisés.
  ctx.strokeStyle = "rgba(245, 240, 230, 0.30)";
  ctx.lineWidth = 2;
  for (let i = -358; i < 256; i += 22) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 358, 358);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + 358, 0);
    ctx.lineTo(i, 358);
    ctx.stroke();
  }

  backTexture = new THREE.CanvasTexture(canvas);
  backTexture.colorSpace = THREE.SRGBColorSpace;
  backTexture.anisotropy = 4;
  return backTexture;
}

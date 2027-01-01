import { chipValues } from "../chipValues";
import * as THREE from "three";

/**
 * Textures de jeton de casino générées sur canvas : dessus à pastilles de
 * bord + valeur centrale, tranche rayée. Cache par couleur + valeur.
 */

interface ChipTextures {
  top: THREE.CanvasTexture;
  side: THREE.CanvasTexture;
  reusable: boolean;
}

const cache = new Map<string, ChipTextures>();

export function chipTextures(color: string, label: string): ChipTextures {
  const key = `${color}-${label}`;
  const cached = cache.get(key);
  if (cached) return cached;

  // Dessus : disque coloré, 6 pastilles crème sur le bord, anneau intérieur
  // et pastille centrale avec la valeur.
  const top = document.createElement("canvas");
  top.width = 128;
  top.height = 128;
  const t = top.getContext("2d")!;
  t.fillStyle = color;
  t.beginPath();
  t.arc(64, 64, 64, 0, Math.PI * 2);
  t.fill();
  t.fillStyle = "#f5f0e6";
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    t.save();
    t.translate(64 + Math.cos(a) * 47, 64 + Math.sin(a) * 47);
    t.rotate(a);
    t.fillRect(-6, -9, 12, 18);
    t.restore();
  }
  t.strokeStyle = "rgba(245, 240, 230, 0.9)";
  t.lineWidth = 3;
  t.beginPath();
  t.arc(64, 64, 37, 0, Math.PI * 2);
  t.stroke();
  t.fillStyle = "#f5f0e6";
  t.beginPath();
  t.arc(64, 64, 31, 0, Math.PI * 2);
  t.fill();
  t.fillStyle = "#101822";
  t.font = "900 35px Arial, sans-serif";
  t.textAlign = "center";
  t.textBaseline = "middle";
  t.fillText(label, 64, 66, 56);

  // Tranche : rayures crème verticales (les pastilles vues de côté) avec un
  // léger ombrage haut/bas pour le volume.
  const side = document.createElement("canvas");
  side.width = 256;
  side.height = 64;
  const s = side.getContext("2d")!;
  s.fillStyle = color;
  s.fillRect(0, 0, 256, 64);
  s.fillStyle = "#f5f0e6";
  for (let x = 0; x < 256; x += 32) s.fillRect(x + 10, 0, 12, 64);
  const grad = s.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0, "rgba(0, 0, 0, 0.25)");
  grad.addColorStop(0.5, "rgba(255, 255, 255, 0.12)");
  grad.addColorStop(1, "rgba(0, 0, 0, 0.25)");
  s.fillStyle = grad;
  s.fillRect(0, 0, 256, 64);

  const topTexture = new THREE.CanvasTexture(top);
  topTexture.colorSpace = THREE.SRGBColorSpace;
  topTexture.anisotropy = 4;
  const sideTexture = new THREE.CanvasTexture(side);
  sideTexture.colorSpace = THREE.SRGBColorSpace;
  sideTexture.anisotropy = 4;
  const reusable = chipValues.some(d => d.color === color && String(d.value) === label);
  const result = { top: topTexture, side: sideTexture, reusable };
  if (reusable) cache.set(key, result);
  return result;
}

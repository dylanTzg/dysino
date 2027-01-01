import { tr, useLanguage } from "../i18n";
﻿import { useMemo } from "react";
import * as THREE from "three";
import { RoundedBox } from "@react-three/drei";
import { SHOE_POS, TABLE_RADIUS, TABLE_Y } from "./layout";
import Chip from "./Chip";

/** Dessine du texte le long d'un arc de cercle (enseigne de tapis).
 *  `inward` oriente les lettres vers le centre (arc côté joueurs, lisible
 *  depuis la caméra) ; sinon elles pointent vers l'extérieur (arc croupier). */
function drawArcText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  radius: number,
  centerAngle: number,
  font: string,
  color: string,
  inward = false,
): void {
  ctx.save();
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const chars = [...text];
  const widths = chars.map((ch) => ctx.measureText(ch).width + 2);
  const total = widths.reduce((a, b) => a + b, 0);
  // Sens de lecture : sur l'arc côté joueurs (inward), les caractères sont
  // posés en angles décroissants pour se lire de gauche à droite à l'écran
  // (sinon le texte apparaît en miroir).
  const dir = inward ? -1 : 1;
  let angle = centerAngle - (dir * total) / 2 / radius;
  chars.forEach((ch, i) => {
    const charAngle = angle + (dir * widths[i]!) / 2 / radius;
    ctx.save();
    ctx.translate(cx + Math.cos(charAngle) * radius, cy + Math.sin(charAngle) * radius);
    ctx.rotate(charAngle + (inward ? -Math.PI / 2 : Math.PI / 2));
    ctx.fillText(ch, 0, 0);
    ctx.restore();
    angle += (dir * widths[i]!) / radius;
  });
  ctx.restore();
}

/** Dorure sérigraphiée sur le feutre, en laissant les zones de cartes libres. */
function useFeltPrintTexture(): THREE.CanvasTexture {
  const language = useLanguage();
  return useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 2048;
    const ctx = canvas.getContext("2d")!;
    ctx.scale(2, 2);
    ctx.translate(512, 512);
    const gold = "#ffda8d";
    const brass = "#c69a54";
    const cream = "#fff2cc";
    function arc(r: number, w: number, color: string, start = 0, end = Math.PI * 2) {
      ctx.beginPath();
      ctx.arc(0, 0, r, start, end);
      ctx.lineWidth = w;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
    function diamond(x: number, y: number, size: number) {
      ctx.beginPath();
      ctx.moveTo(x, y - size);
      ctx.lineTo(x + size * 0.58, y);
      ctx.lineTo(x, y + size);
      ctx.lineTo(x - size * 0.58, y);
      ctx.closePath();
      ctx.fillStyle = gold;
      ctx.fill();
    }
    // Frise de losanges en bordure, inspirée du laiton de la roulette.
    arc(495, 4, gold);
    arc(470, 1.7, brass);
    arc(463, 1, brass);
    for (let i = 0; i < 120; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 60);
      diamond(0, -482, i % 5 === 0 ? 10 : 4);
      ctx.restore();
    }
    ctx.save();
    ctx.globalAlpha = 0.12;
    ctx.fillStyle = "#a9edd3";
    ctx.font = "20px Georgia, serif";
    ctx.textAlign = "center";
    for (let row = -10; row <= 10; row++) {
      for (let col = -9; col <= 9; col++) {
        const x = col * 48 + 24 * (row % 2),
          y = row * 40;
        if (Math.hypot(x, y) > 186 && Math.hypot(x, y) < 448)
          ctx.fillText("♠♥♣♦"[(row + col + 24) % 4], x, y);
      }
    }
    ctx.restore();
    const top = -Math.PI / 2;
    arc(231, 2, brass, top - 0.78, top + 0.78);
    arc(224, 1, gold, top - 0.78, top + 0.78);
    drawArcText(ctx, tr("BLACKJACK PAIE 3:2"), 0, 0, 264, top, "bold 25px Georgia, serif", cream);
    drawArcText(
      ctx,
      tr("LE CROUPIER RESTE SUR 17"),
      0,
      0,
      359,
      Math.PI / 2,
      "bold 20px Georgia, serif",
      gold,
      true,
    );
    arc(389, 2, brass, 0.91, 2.23);
    // Monogramme et éventail central.
    ctx.save();
    ctx.scale(1, 1.25);
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.scale(s, 1);
      for (let j = 0; j < 3; j++) {
        ctx.beginPath();
        ctx.moveTo(63 + 7 * j, -29 + j * 10);
        ctx.lineTo(163 - 15 * j, -29 + j * 10);
        ctx.strokeStyle = brass;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      diamond(177, -29, 8);
      diamond(65, 68, 5);
      ctx.restore();
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = gold;
    ctx.font = "105px Georgia, serif";
    ctx.fillText("♠", 0, -36);
    ctx.fillStyle = "#073a35";
    ctx.font = "bold 34px Georgia, serif";
    ctx.fillText("D", 0, -34);
    ctx.fillStyle = cream;
    ctx.font = "bold 43px Georgia, serif";
    ctx.fillText("THE DYSINO", 0, 25);
    ctx.font = "bold 16px Georgia, serif";
    ctx.fillStyle = gold;
    ctx.fillText("BLACKJACK", 0, 68);
    ctx.restore();
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return texture;
  }, [language]);
}

/** Détails de la table : tapis imprimé, plateau à jetons du croupier, cocktails, carte de coupe. */
export default function TableDetails() {
  const print = useFeltPrintTexture();

  return (
    <group>
      {/* Tapis imprimé (décalque au-dessus du feutre). Matériau non éclairé :
          l'impression reste nette et ne produit pas de halo de bloom. */}
      <mesh position={[0, TABLE_Y + 0.012, 0]} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[TABLE_RADIUS - 0.05, 64]} />
        <meshBasicMaterial
          map={print}
          transparent
          opacity={0.9}
          polygonOffset
          polygonOffsetFactor={-2}
          depthWrite={false}
        />
      </mesh>

      {/* Plateau à jetons du croupier */}
      <group position={[0.9, TABLE_Y + 0.02, -3.5]} rotation-y={0.15}>
        <RoundedBox args={[1.5, 0.1, 0.42]} radius={0.03} castShadow receiveShadow>
          <meshStandardMaterial color="#3a2418" roughness={0.5} />
        </RoundedBox>
        {/* Piles de jetons du croupier, par coupure. */}
        {[
          { color: "#7d3c98", label: "500" },
          { color: "#26262e", label: "100" },
          { color: "#1e8449", label: "25" },
          { color: "#2e86c1", label: "10" },
          { color: "#b03a2e", label: "5" },
        ].map((d, row) => (
          <group key={d.label} position={[-0.6 + row * 0.3, 0, 0]}>
            {Array.from({ length: 4 }, (_, i) => (
              <Chip
                key={i}
                color={d.color}
                label={d.label}
                position={[0, 0.07 + i * 0.034, 0]}
                rotationY={i * 0.5}
              />
            ))}
          </group>
        ))}
      </group>

      {/* Carte de coupe jaune près du sabot */}
      <mesh
        position={[SHOE_POS[0] + 0.55, TABLE_Y + 0.012, SHOE_POS[2] + 0.1]}
        rotation-y={0.4}
        castShadow
      >
        <boxGeometry args={[0.16, 0.008, 0.24]} />
        <meshStandardMaterial
          color="#f1c40f"
          roughness={0.5}
          emissive="#7a5c00"
          emissiveIntensity={0.25}
        />
      </mesh>

      {/* Vide-poches à défausse, à droite du croupier */}
      <mesh position={[1.9, TABLE_Y + 0.04, -3.1]} rotation-y={-0.3} castShadow receiveShadow>
        <boxGeometry args={[0.55, 0.08, 0.4]} />
        <meshStandardMaterial color="#1a1a22" roughness={0.6} />
      </mesh>

      {/* Bouton du donneur (pastille blanche et rouge) */}
      <group position={[-1.15, TABLE_Y + 0.02, -2.1]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.11, 0.11, 0.03, 24]} />
          <meshStandardMaterial color="#f5f0e6" roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.017, 0]}>
          <cylinderGeometry args={[0.07, 0.07, 0.012, 24]} />
          <meshStandardMaterial color="#b03a2e" roughness={0.4} />
        </mesh>
      </group>

      {/* Cocktails cartoon sur le bord de table */}
      <Cocktail position={[-3.3, TABLE_Y + 0.02, 1.9]} liquid="#ff7b54" />
      <Cocktail position={[3.4, TABLE_Y + 0.02, 1.6]} liquid="#4fd8ff" />
      <Cocktail position={[-1.2, TABLE_Y + 0.02, -3.9]} liquid="#ffd76a" />
    </group>
  );
}

/** Verre à cocktail cartoon : verre translucide, liquide coloré, paille. */
function Cocktail({ position, liquid }: { position: [number, number, number]; liquid: string }) {
  return (
    <group position={position}>
      {/* Pied */}
      <mesh position={[0, 0.012, 0]} castShadow>
        <cylinderGeometry args={[0.07, 0.08, 0.024, 16]} />
        <meshPhysicalMaterial color="#cfe8ef" transparent opacity={0.5} roughness={0.1} />
      </mesh>
      <mesh position={[0, 0.09, 0]}>
        <cylinderGeometry args={[0.012, 0.012, 0.16, 8]} />
        <meshPhysicalMaterial color="#cfe8ef" transparent opacity={0.5} roughness={0.1} />
      </mesh>
      {/* Calice conique */}
      <mesh position={[0, 0.24, 0]} castShadow>
        <cylinderGeometry args={[0.11, 0.025, 0.14, 20, 1, true]} />
        <meshPhysicalMaterial
          color="#e8f6fb"
          transparent
          opacity={0.35}
          roughness={0.05}
          metalness={0}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
      {/* Liquide */}
      <mesh position={[0, 0.21, 0]}>
        <cylinderGeometry args={[0.085, 0.03, 0.09, 20]} />
        <meshStandardMaterial
          color={liquid}
          roughness={0.2}
          emissive={liquid}
          emissiveIntensity={0.25}
        />
      </mesh>
      {/* Paille */}
      <mesh position={[0.03, 0.33, 0]} rotation={[0, 0, -0.35]}>
        <cylinderGeometry args={[0.008, 0.008, 0.22, 8]} />
        <meshStandardMaterial color="#e74c3c" roughness={0.5} />
      </mesh>
      {/* Cerise */}
      <mesh position={[-0.04, 0.3, 0.02]} castShadow>
        <sphereGeometry args={[0.022, 12, 10]} />
        <meshStandardMaterial color="#c0392b" roughness={0.3} />
      </mesh>
    </group>
  );
}

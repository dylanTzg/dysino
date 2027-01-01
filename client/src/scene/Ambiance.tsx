import {barStation,atmStation,shopStation} from "@blackjack/shared";
import { useThree } from "@react-three/fiber";
import CasinoLounge from "./CasinoLounge";
import NightView from "./NightView";
import { useMemo } from "react";
import * as THREE from "three";
import { RoundedBox } from "@react-three/drei";

/** Texture du néon « BLACKJACK » dessiné sur canvas (lueur + contour). */
function useNeonTexture(title: string): THREE.CanvasTexture {
  return useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 256;
    const ctx = canvas.getContext("2d")!;
    ctx.clearRect(0, 0, 1024, 256);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold 130px 'Trebuchet MS', 'Arial Rounded MT Bold', sans-serif";
    // Halo externe puis tube lumineux.
    ctx.shadowColor = "#ff4fd8";
    ctx.shadowBlur = 60;
    ctx.fillStyle = "#ff4fd8";
    ctx.fillText(title, 512, 120);
    ctx.shadowBlur = 30;
    ctx.fillStyle = "#ffd6f5";
    ctx.fillText(title, 512, 120);
    ctx.shadowBlur = 0;
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#ffffff";
    ctx.strokeText(title, 512, 120);
    // Petit pique néon à gauche.
    ctx.shadowColor = "#4fd8ff";
    ctx.shadowBlur = 40;
    ctx.fillStyle = "#4fd8ff";
    ctx.font = "110px Georgia, serif";
    ctx.fillText("♠", 110, 125);
    ctx.fillText("♠", 914, 125);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }, [title]);
}

/**
 * Ambiance de casino cartoon autour de la table : mur du fond, néon
 * « BLACKJACK » (repris par le bloom), guirlandes lumineuses, comptoir de bar
 * avec bouteilles, plante verte. Donne de la profondeur et de la vie à la scène.
 */
export default function Ambiance({title = "BLACKJACK",hall=false,open=false}: {title?:string;hall?:boolean;open?:boolean}) {
  const neon = useNeonTexture(title);
  const portrait = useThree(s => open && s.size.width < s.size.height);

  // Guirlande : arc de petites ampoules chaudes au-dessus du bar.
  const bulbs = useMemo(() => {
    const items: { position: [number, number, number]; color: string }[] = [];
    const colors = ["#ffd9a0", "#ff9d5c", "#ff4fd8", "#4fd8ff", "#ffe9c4"];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      const x = -7 + t * 14;
      const y = 4.6 - Math.sin(t * Math.PI) * 1.1;
      items.push({ position: [x, y, -8.2], color: colors[i % colors.length]! });
    }
    return items;
  }, []);

  return (
    <group>
      {!open && <CasinoLounge hall={hall}/>}
      {!open && <NightView />}
      {/* Mur du fond — supprimé en mode rooftop (open) pour laisser voir Paris */}
      {!open && <mesh position={[0, 4, -10.5]} receiveShadow>
        <planeGeometry args={[30, 12]} />
        <meshStandardMaterial color="#342848" roughness={0.95} />
      </mesh>}
      {/* Murs latéraux — supprimés en mode rooftop */}
      {!open && <mesh position={[-11, 4, -4]} rotation-y={Math.PI / 2} receiveShadow>
        <planeGeometry args={[hall?26:16, 12]} />
        <meshStandardMaterial color="#2c2140" roughness={0.95} />
      </mesh>}
      {!open && <mesh position={[11, 4, -4]} rotation-y={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[hall?26:16, 12]} />
        <meshStandardMaterial color="#2c2140" roughness={0.95} />
      </mesh>}

      {/* Néon BLACKJACK (insensible au brouillard, couleur HDR > 1 pour
          déclencher le bloom malgré son seuil élevé) */}
      <mesh position={[portrait ? .8 : 0, 4.12, open?shopStation.z-3.5:-9.9]} scale={portrait ? .75 : 1}>
        <planeGeometry args={[6.1, 1.52]} />
        <meshBasicMaterial
          map={neon}
          transparent
          toneMapped={false}
          fog={false}
          depthWrite={false}
          color={new THREE.Color(1.4, 1.4, 1.4)}
        />
      </mesh>
      {/* Lueur portée par le néon */}
      <pointLight position={[0, 3.9, open?shopStation.z-2.8:-9.2]} intensity={40} color="#ff4fd8" distance={12} decay={2} />

      {/* Guirlande d'ampoules (insensibles au brouillard) */}
      {!open && bulbs.map((bulb, i) => (
        <mesh key={i} position={bulb.position}>
          <sphereGeometry args={[0.06, 10, 8]} />
          <meshBasicMaterial
            color={new THREE.Color(bulb.color).multiplyScalar(2.2)}
            toneMapped={false}
            fog={false}
          />
        </mesh>
      ))}

      {/* Comptoir de bar à droite */}
      <group position={open?[barStation.x,0,barStation.z-.6]:[6.4, 0, -7.6]} rotation-y={-0.35}>
        <RoundedBox args={[3.4, 1.05, 1.1]} position={[0, 0.52, 0]} radius={0.06} castShadow receiveShadow>
          <meshStandardMaterial color="#2c1a12" roughness={0.5} />
        </RoundedBox>
        <RoundedBox args={[3.6, 0.08, 1.3]} position={[0, 1.08, 0]} radius={0.03} castShadow>
          <meshStandardMaterial color="#4a2c1a" roughness={0.35} />
        </RoundedBox>
        {/* Bouteilles colorées */}
        {[
          { x: -1.1, color: "#2ecc71", h: 0.34 },
          { x: -0.6, color: "#e67e22", h: 0.28 },
          { x: -0.1, color: "#3498db", h: 0.38 },
          { x: 0.5, color: "#e74c3c", h: 0.3 },
          { x: 1.1, color: "#9b59b6", h: 0.36 },
        ].map((b) => (
          <group key={b.x} position={[b.x, 1.12, 0]}>
            <mesh position={[0, b.h / 2, 0]} castShadow>
              <cylinderGeometry args={[0.055, 0.065, b.h, 12]} />
              <meshPhysicalMaterial
                color={b.color}
                transparent
                opacity={0.85}
                roughness={0.15}
                transmission={0.4}
                thickness={0.3}
              />
            </mesh>
            <mesh position={[0, b.h + 0.05, 0]}>
              <cylinderGeometry args={[0.022, 0.03, 0.1, 10]} />
              <meshStandardMaterial color={b.color} roughness={0.3} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Plante verte à gauche */}
      <group position={open?[atmStation.x-1.5,0,atmStation.z-1.4]:hall?[-8.75,0,-7.35]:[-4.18, 0, -7.3]}>
        <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.26, 0.2, 0.44, 16]} />
          <meshStandardMaterial color="#b5651d" roughness={0.7} />
        </mesh>
        <mesh position={[0, 0.75, 0]} castShadow>
          <sphereGeometry args={[0.34, 16, 12]} />
          <meshStandardMaterial color="#1e8449" roughness={0.8} />
        </mesh>
        <mesh position={[-0.22, 0.95, 0.08]} castShadow>
          <sphereGeometry args={[0.22, 14, 10]} />
          <meshStandardMaterial color="#27ae60" roughness={0.8} />
        </mesh>
        <mesh position={[0.2, 1.0, -0.06]} castShadow>
          <sphereGeometry args={[0.2, 14, 10]} />
          <meshStandardMaterial color="#145a32" roughness={0.8} />
        </mesh>
        <mesh position={[0.05, 1.18, 0.1]} castShadow>
          <sphereGeometry args={[0.15, 12, 10]} />
          <meshStandardMaterial color="#2ecc71" roughness={0.8} />
        </mesh>
      </group>

      {/* Tabourets de bar devant le comptoir */}
      {[-1.1, 0, 1.1].map((x) => (
        <group key={x} position={open?[barStation.x+x,0,barStation.z+.8]:[6.4 + x, 0, -6.2]}>
          <mesh position={[0, 0.02, 0]}>
            <cylinderGeometry args={[0.18, 0.22, 0.04, 16]} />
            <meshStandardMaterial color="#3a3a44" metalness={0.6} roughness={0.4} />
          </mesh>
          <mesh position={[0, 0.3, 0]} castShadow>
            <cylinderGeometry args={[0.03, 0.03, 0.56, 10]} />
            <meshStandardMaterial color="#5a5a66" metalness={0.7} roughness={0.35} />
          </mesh>
          <mesh position={[0, 0.6, 0]} castShadow>
            <cylinderGeometry args={[0.2, 0.18, 0.08, 16]} />
            <meshStandardMaterial color="#8e2f3c" roughness={0.6} />
          </mesh>
        </group>
      ))}
      {/* Luminaire suspendu au-dessus de la table (matérialise le spot). */}
      <group position={[0, 7.8, 1.6]}>
        <mesh position={[0, 0.9, 0]}>
          <cylinderGeometry args={[0.03, 0.03, 1.8, 8]} />
          <meshStandardMaterial color="#1a1a22" roughness={0.5} metalness={0.6} />
        </mesh>
        <mesh castShadow>
          <cylinderGeometry args={[0.16, 0.52, 0.38, 24, 1, true]} />
          <meshStandardMaterial
            color="#2a1f3d"
            roughness={0.4}
            metalness={0.5}
            side={THREE.DoubleSide}
          />
        </mesh>
        <mesh position={[0, -0.16, 0]}>
          <sphereGeometry args={[0.1, 12, 10]} />
          <meshBasicMaterial color={new THREE.Color(3, 2.6, 1.8)} fog={false} />
        </mesh>
      </group>

      {/* Cadres muraux à motifs de cartes */}
      {!open && <Frame position={[-6.65, 4.4, -10.4]} />}
      {!open && <Frame position={[6.65, 4.4, -10.4]} />}
    </group>
  );
}

/** Petite œuvre murale : les quatre enseignes sur fond nuit. */
function useSuitArtTexture(): THREE.CanvasTexture {
  return useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 192;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#1c1430";
    ctx.fillRect(0, 0, 256, 192);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "90px Georgia, serif";
    ctx.fillStyle = "#e8c96a";
    ctx.fillText("♠", 64, 56);
    ctx.fillStyle = "#b3282d";
    ctx.fillText("♥", 192, 56);
    ctx.fillStyle = "#f0e6c8";
    ctx.fillText("♣", 64, 146);
    ctx.fillStyle = "#b3282d";
    ctx.fillText("♦", 192, 146);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }, []);
}

/** Cadre doré avec son illustration. */
function Frame({ position }: { position: [number, number, number] }) {
  const art = useSuitArtTexture();
  return (
    <group position={position}>
      <mesh castShadow>
        <boxGeometry args={[1.7, 1.3, 0.06]} />
        <meshStandardMaterial color="#c9a227" roughness={0.35} metalness={0.7} />
      </mesh>
      <mesh position={[0, 0, 0.035]}>
        <planeGeometry args={[1.5, 1.1]} />
        <meshStandardMaterial map={art} roughness={0.9} />
      </mesh>
    </group>
  );
}

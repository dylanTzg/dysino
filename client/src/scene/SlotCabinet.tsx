import { tr } from "../i18n";
import { useEffect, useMemo } from "react";
import { RoundedBox } from "@react-three/drei";
import { CanvasTexture, SRGBColorSpace } from "three";
import { stations, type Station } from "@blackjack/shared";
import { Shadow } from "./Studio";

const jackpot = stations.find(s => s.id === "slots")!;

function marquee() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const g = canvas.getContext("2d")!;
  const glow = g.createRadialGradient(256, 200, 15, 256, 220, 330);
  glow.addColorStop(0, "#ec2b68");
  glow.addColorStop(1, "#400f37");
  g.fillStyle = glow;
  g.fillRect(0, 0, 512, 512);
  g.textAlign = "center";
  g.font = "900 82px Arial";
  g.fillStyle = "#ffef9a";
  g.shadowColor = "#ff7c15";
  g.shadowBlur = 18;
  g.fillText("JACKPOT", 256, 120);
  for (let i = 0; i < 3; i++) {
    const x = 53 + i * 139;
    const reel = g.createLinearGradient(0, 160, 0, 361);
    reel.addColorStop(0, "#c18350");
    reel.addColorStop(.4, "#fffceb");
    reel.addColorStop(.74, "#ffefd2");
    reel.addColorStop(1, "#b56847");
    g.fillStyle = reel;
    g.fillRect(x, 160, 128, 201);
    g.font = "italic 1000 178px Georgia";
    g.fillStyle = "#d50d46";
    g.fillText("7", x + 57, 314);
  }
  g.font = "bold 40px Georgia";
  g.fillStyle = "#ffde77";
  g.fillText(tr("★  COQ EN CASH  ★"), 256, 442);
  g.shadowBlur = 0;
  g.fillStyle = "#fff8bf";
  for (let i = 0; i < 14; i++) {
    for (const edge of [20, 492]) {
      for (const swap of [true, false]) {
        const d = 22 + i * 36;
        g.beginPath();
        g.arc(swap ? d : edge, swap ? edge : d, 8, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return map;
}

export default function SlotCabinet({ go }: { go: (station: Station) => void }) {
  const face = useMemo(marquee, []);
  useEffect(() => () => face.dispose(), [face]);
  return <group position={[jackpot.x, 0, jackpot.z]} rotation-y={.18}>
    <Shadow size={2.6} depth={1.8}/>
    <group onClick={e => {
      e.stopPropagation();
      go(jackpot);
    }}>
      <RoundedBox args={[1.42, 2.35, .9]} radius={.09} smoothness={2} position-y={1.18}>
        <meshStandardMaterial color="#811338" roughness={.3}/>
      </RoundedBox>
      <RoundedBox args={[1.53, 1.53, .24]} radius={.08} smoothness={2} position={[0, 1.68, .47]}>
        <meshStandardMaterial color="#ffba53" metalness={.32}/>
      </RoundedBox>
      <mesh position={[0, 1.68, .595]}>
        <planeGeometry args={[1.41, 1.41]}/>
        <meshBasicMaterial map={face} toneMapped={false}/>
      </mesh>
      {[.1, .9].map(y => <mesh position={[0,y,.12]} key={y}>
        <boxGeometry args={[1.51,.1,1.26]}/>
        <meshStandardMaterial color="#ffc169"/>
      </mesh>)}
      <mesh position={[0,.52,.46]}>
        <boxGeometry args={[.82,.17,.08]}/>
        <meshStandardMaterial color="#1e1222"/>
      </mesh>
      {[-1,0,1].map(i => <mesh key={i} position={[i*.32,.98,.656]}>
        <cylinderGeometry args={[.09,.1,.07,16]}/>
        <meshBasicMaterial color={i ? "#ff4870" : "#71ffde"}/>
      </mesh>)}
      <mesh position={[.76,1.18,.18]} rotation-z={Math.PI/2}>
        <cylinderGeometry args={[.15,.15,.37,16]}/>
        <meshStandardMaterial color="#f0b547"/>
      </mesh>
      <mesh position={[.91,1.52,.18]}>
        <cylinderGeometry args={[.04,.04,.68,12]}/>
        <meshStandardMaterial color="#ffe7bc"/>
      </mesh>
      <mesh position={[.91,1.9,.18]}>
        <sphereGeometry args={[.135,20,16]}/>
        <meshStandardMaterial color="#ff1525" emissive="#a40a18" roughness={.2}/>
      </mesh>
    </group>
  </group>;
}

import { useMemo } from "react";
import * as THREE from "three";

function drawView() {
  const canvas = document.createElement("canvas");
  canvas.width = 1536;
  canvas.height = 768;
  const ctx = canvas.getContext("2d")!;
  const sky = ctx.createLinearGradient(0,0,0,768);
  sky.addColorStop(0,"#0f102d");
  sky.addColorStop(.52,"#492453");
  sky.addColorStop(.8,"#ba5465");
  sky.addColorStop(1,"#311338");
  ctx.fillStyle = sky;
  ctx.fillRect(0,0,1536,768);
  let seed = 41;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  ctx.fillStyle = "#ffddad";
  for(let i=0;i<175;i++) ctx.fillRect(random()*1536,random()*490,2,2);
  for(let row=0;row<3;row++){
    for(let x=0;x<1536;){
      const w = 48+Math.floor(random()*72);
      const top = 475+row*90-random()*240;
      ctx.fillStyle = ["#39234e","#211b3c","#101329"][row]!;
      ctx.fillRect(x,top,w,768-top);
      ctx.fillRect(x+w*.16,top-18,w*.68,20);
      ctx.fillRect(x+w*.5,top-54,3,44);
      ctx.fillStyle="#ff5c79";
      ctx.fillRect(x+w*.5,top-55,4,4);
      const light = random()>.5 ? "#ffc37f" : "#71cacc";
      for(let y=top+13;y<768;y+=18){
        for(let col=x+9;col<x+w-9;col+=15){
          ctx.fillStyle = random()>.65 ? light : "#453552";
          ctx.fillRect(col,y,7,9);
        }
      }
      x+=w+5;
    }
  }
  for(const x of [0,256,512,1024,1280,1536]){
    ctx.fillStyle="#100f1f";
    ctx.fillRect(x-13,0,26,768);
    ctx.fillStyle="#da9956";
    ctx.fillRect(x-2,0,4,768);
  }
  ctx.strokeStyle="#d99754";
  ctx.lineWidth=5;
  ctx.strokeRect(4,4,1528,760);
  ctx.strokeRect(14,14,1508,740);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export default function NightView() {
  const view = useMemo(drawView,[]);
  return <mesh position={[0,2.77,-10.42]}>
    <planeGeometry args={[8.22,4.11]}/>
    <meshBasicMaterial map={view} toneMapped={false}/>
  </mesh>;
}

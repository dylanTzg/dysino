import {hallBounds} from "@blackjack/shared";
import { useMemo, useEffect } from "react";
import { useThree } from "@react-three/fiber";
import * as T from "three";

// Panorama cylindrique vu depuis les étages supérieurs. Les toits restent sous l'horizon.
function paris(compact:boolean){
  const c=document.createElement("canvas");
  const w=8192, h=1280;
  // Limite la mémoire vidéo sur les écrans tactiles.
  c.width=compact ? w/2 : w;
  c.height=compact ? 960 : h;
  const g=c.getContext("2d")!;
  g.scale(c.width/w,c.height/h);
  let seed=348;
  const random=()=> (seed=seed*16807%2147483647)/2147483647;
  const sky=g.createLinearGradient(0,0,0,730);
  for(const [y,color] of [[0,"#040619"],[.52,"#101a42"],[.74,"#313565"],[.84,"#73577d"],[.91,"#db8880"],[1,"#302443"]] as const) sky.addColorStop(y,color);
  g.fillStyle=sky;g.fillRect(0,0,w,h);
  function glow(x:number,y:number,r:number,color:string){
    const a=g.createRadialGradient(x,y,0,x,y,r);
    a.addColorStop(0,color);a.addColorStop(1,"transparent");
    g.fillStyle=a;g.fillRect(x-r,y-r,2*r,2*r);
  }
  for(let i=0;i<4800;i++){
    const x=random()*w,y=random()*565,r=random()**3*1.9+.45;
    g.fillStyle="rgba(220,235,255,"+random()+")";g.fillRect(x,y,r,r);
    if(r>2.2)glow(x,y,7,"#dbeaff88");
  }
  glow(4670,436,115,"#b8daff70");
  glow(4670,436,48,"#dbfaffaa");
  g.fillStyle="#eef7ff";g.beginPath();g.arc(4670,436,21,0,Math.PI*2);g.fill();
  for(let i=0;i<180;i++) glow(random()*w,655,40+random()*140,"#f992532d");
  const colors=["#624968","#443756","#302c4a","#232642","#171934","#10132b","#0a0e24"];
  for(let layer=0;layer<colors.length;layer++){
    const size=2+layer*.87;
    for(let x=-8;x<w;){
      const width=size*(3+random()*6),top=644+layer*layer*4+random()*22-size*random()*7;
      g.fillStyle=colors[layer]!;
      g.fillRect(x,top,width+1,h-top);
      g.fillRect(x+width*.11,top-size*.9,width*.78,size);
      g.fillRect(x+width*.19,top-size*1.62,size*.47,size);
      g.fillStyle="#ffa5645c";g.fillRect(x,top,width,1);
      for(let f=0;f<7;f++) for(let a=1;a<width/size-.4;a++){
        if(random()<.54)continue;
        const u=x+a*size,v=top+size*(f*1.22+.6);
        g.fillStyle=random()<.17?"#b3d5ff":random()<.47?"#ffbb6c":"#ffe9b2";
        g.globalAlpha=random()*.76+.22;
        g.fillRect(u,v,size*.38,size*.55);
        if(random()<.16)glow(u,v,size*1.8,"#ffa63ba0");
        g.globalAlpha=1;
      }
      x+=width;
    }
  }
  // Étages, arcs et croisillons éclairés de la tour.
  g.translate(w/2-512,389);
  glow(0,191,180,"#ff9b273b");
  function line(x:number,y:number,u:number,v:number,t:number,color="#ffbd50"){
    g.strokeStyle=color;g.lineWidth=t;g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke();
  }
  g.shadowColor="#ff9200";g.shadowBlur=7;
  line(0,0,0,36,2,"#fff6ac");
  const levels=[[30,3,0],[90,7,0],[147,14,2],[199,24,7],[246,40,18],[292,65,41]];
  for(const sign of [-1,1]){
    for(let j=1;j<levels.length;j++){
      const [y,a,b]=levels[j-1]!,[v,d,e]=levels[j]!;
      const n=6;
      line(sign*a,y,sign*d,v,3);line(sign*b,y,sign*e,v,3);
      for(let k=0;k<n;k++){
        const f=k/n,l=(k+1)/n;
        const mix=(x:number,z:number,r:number)=>sign*(x+(z-x)*r);
        const yy=y+(v-y)*f, vv=y+(v-y)*l;
        line(mix(a,d,f),yy,mix(b,e,l),vv,1.25,"#ffe384");
        line(mix(b,e,f),yy,mix(a,d,l),vv,1.25);
        line(mix(a,d,f),yy,mix(b,e,f),yy,1,"#ffda74");
      }
    }
  }
  g.beginPath();g.moveTo(-44,290);g.bezierCurveTo(-31,243,31,243,44,290);g.lineWidth=4;g.stroke();
  for(const [y,r] of [[32,7],[197,29],[247,46]]){
    line(-r,y,r,y,9,"#bc5d13");line(-r,y-4,r,y-4,2,"#ffef9d");line(-r,y+4,r,y+4,2);
    for(let i=2-r;i<r;i+=4)line(i,y-2,i,y+2,1.7,"#fffcd3");
  }
  g.shadowBlur=0;glow(0,0,19,"#fff7b2");glow(0,0,8,"#ffffff");
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;
  map.repeat.x=-1;map.offset.x=1;
  return map;
}

function glass(){
  const c=document.createElement("canvas");c.width=512;c.height=512;
  const g=c.getContext("2d")!;
  const shine=g.createLinearGradient(0,0,490,196);
  for(const [x,color] of [[0,"#a4bdff33"],[.16,"#96ccff05"],[.35,"#c7e9ff0a"],[.351,"#c7e9ff20"],[.41,"#d8f4ff11"],[.412,"#c7e9ff00"],[.43,"#c7e9ff00"],[.431,"#c7e9ff17"],[.45,"#c7e9ff05"],[1,"#9ebdff18"]] as const)shine.addColorStop(x,color);
  g.fillStyle=shine;g.fillRect(0,0,512,512);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  return map;
}

const bays=22, step=Math.PI*2/bays, radius=hallBounds.radius-.01;
export default function ParisRooftop(){
  const compact=useThree(s=>s.gl.capabilities.maxTextureSize<8192 || matchMedia("(pointer: coarse)").matches);
  const city=useMemo(()=>paris(compact),[compact]),pane=useMemo(glass,[]);
  useEffect(()=>()=>{city.dispose();pane.dispose()},[city,pane]);
  const narrow=useThree(s=>s.size.width<s.size.height);
  return <>
    <color attach="background" args={["#05081a"]}/>
    <hemisphereLight args={["#657ab6","#372449",.48]}/>
    <mesh position-y={narrow ? -9.1 : -5.17} rotation-y={narrow ? -.267 : 0}>
      <cylinderGeometry args={[100,100,1280*200*Math.PI/8192,192,1,true]}/>
      <meshBasicMaterial side={T.BackSide} map={city} toneMapped={false}/>
    </mesh>
    {Array.from({length:bays},(_,i)=>
      <group key={i} rotation-y={step*i}>
        <mesh position={[0,5,-radius]}>
          <boxGeometry args={[.145,10,.21]}/><meshStandardMaterial color="#171427" metalness={.5}/>
        </mesh>
        <mesh position={[0,5,-radius+.11]}>
          <boxGeometry args={[.024,10,.02]}/><meshBasicMaterial color="#bf965e"/>
        </mesh>
        <group rotation-y={step/2}>
          <mesh position={[0,5,-radius*Math.cos(step/2)]}>
            <planeGeometry args={[2*radius*Math.sin(step/2),10]}/>
            <meshBasicMaterial transparent map={pane} depthWrite={false} toneMapped={false}/>
          </mesh>
          {[.18,.38,9.75].map(y=><mesh key={y} position={[0,y,-radius*Math.cos(step/2)]}>
            <boxGeometry args={[2*radius*Math.sin(step/2),y===.18?.36:.042,.23]}/>
            <meshBasicMaterial color={y===.18?"#151326":"#ffd28c"}/>
          </mesh>)}
        </group>
      </group>)}
  </>;
}

import {memo,useMemo,useRef} from "react";
import {useFrame} from "@react-three/fiber";
import {RoundedBox} from "@react-three/drei";
import * as T from "three";
import {stations,items,walkable,nearby,type Visitor,type Station} from "@blackjack/shared";
import Character from "./Character";
import Ambiance from "./Ambiance";
import Table,{CasinoFloor} from "./Table";
import TableDetails from "./TableDetails";
import RouletteWheel from "./RouletteWheel";
import ProjectedLabel from "./ProjectedLabel";
import {clearLine,type Controls} from "./walk";

function Host({x,z,seat,outfit}:{x:number;z:number;seat?:number;outfit?:string}){
 const lean=useRef<T.Group>(null), head=useRef<T.Group>(null);
 const stride=useMemo(()=>({current:0}),[]);
 useFrame(({clock})=>{if(head.current)head.current.rotation.y=.35*Math.sin(clock.elapsedTime+x)});
 return <group position={[x,0,z]}><Character outfit={outfit} seat={seat} stride={stride} leanRef={lean} headRef={head}/></group>
}

const gold="#e9b55e";
function Block({at,size,color,lit=false}:{at:[number,number,number];size:[number,number,number];color:string;lit?:boolean}){
 return <RoundedBox position={at} args={size} radius={.045} smoothness={2}>{lit?<meshBasicMaterial color={color}/>:<meshStandardMaterial color={color} metalness={.28}/>}</RoundedBox>
}
function Shop(){
 return <>
 <group position={[-7.6,0,-5.5]} >
  <Block at={[0,1.14,0]} size={[1.58,2.3,.93]} color="#17273c"/>
  <Block at={[0,1.68,.46]} size={[1.4,1,.1]} color={gold}/>
  <Block at={[0,1.68,.525]} size={[1.28,.88,.06]} color="#194756"/>
  <Block at={[0,.92,.52]} size={[1.46,.18,.67]} color="#71859d"/>
  <Block at={[0,.54,.48]} size={[.98,.11,.08]} color="#70f3c6" lit/>
  {[-1,0,1].map(i=><Block key={i} at={[0,1.68+i*.155,.565]} size={[i===1?.7:.97,.055,.04]} color="#72f5ee" lit/>)}
  <pointLight position={[0,1.9,1]} intensity={3} distance={3} color="#50e4ff"/>
 </group>
 <group position={[0,0,-5.7]}>
  <Block at={[0,.47,0]} size={[3.5,.9,1.25]} color="#451e3a"/>
  {[-.4,.4].map(y=><Block key={y} at={[0,.51+y,0]} size={[3.56,.075,1.31]} color={gold}/>)}
  {["jade","royal","violet"].map((id,i)=><group key={id} position={[(i-1)*1.13,.97,0]} scale={.65}><Host x={0} z={0} seat={[3,2,1][i]} outfit={id}/></group>)}
 </group>
 <Host x={6.7} z={-8.55}/>
 {Array.from({length:7},(_,i)=><group key={i} position={[5.14+i*.4,1.12,-7.65+(i-3)*.14]}>
 <mesh position-y={.115}><cylinderGeometry args={[.018,.04,.22,10]}/><meshStandardMaterial color={gold}/></mesh>
 <mesh position-y={.255}><cylinderGeometry args={[.145,.037,.16,12]}/><meshBasicMaterial color={items[i%3].color}/></mesh>
 <mesh position={[.09,.36,0]}><sphereGeometry args={[.046,10,6]}/><meshBasicMaterial color="#ff4156"/></mesh></group>)}
 </>
}
export const Decor=memo(function Decor(){
 return <>
 <color attach="background" args={["#1b102a"]}/><fog attach="fog" args={["#291233",15,36]}/>
 <hemisphereLight args={["#ffe9e2","#94517e",1.56]}/><directionalLight position={[3,8,7]} intensity={2.2} color="#fff4dd"/>
 <pointLight position={[0,5,2]} color="#ffd67c" intensity={42} distance={14}/>
 <CasinoFloor/><Ambiance title="THE DYSINO" hall/>
 <Shop/>
 <group position={[-3.6,0,0]} scale={[.43,1,.43]}><Table floor={false}/><TableDetails/></group>
 <group position={[3.6,0,0]}><mesh position-y={.45}><cylinderGeometry args={[1.82,1.52,.9,48]}/><meshStandardMaterial color="#5b2431"/></mesh>
 <group position-y={.88} scale={.96}><RouletteWheel previous={17} result={17} spinEnd={0} reduced/></group></group>
 {[-3.6,3.6].map(x=><Host key={x} x={x} z={-2.15}/>)}
 {stations.map(s=><group key={s.id} position={[s.x,.033,s.z]}>
 <mesh rotation-x={-Math.PI/2}><ringGeometry args={[s.front-.12,s.front-.085,72]}/><meshBasicMaterial color={s.color} transparent opacity={.75}/></mesh>
 <ProjectedLabel position={[0,s.id==="atm"?2.73:s.id==="shop"?2.9:s.id==="bar"?2.45:1.75,0]} distanceFactor={10} layer={3}><div className="spot-label" style={{color:s.color}}>{s.icon} {s.title}</div></ProjectedLabel>
 </group>)}
 </>
})

function Sparks({color}:{color:string}){
 const ring=useRef<T.Group>(null);
 useFrame(({clock})=>{if(ring.current){ring.current.rotation.y=clock.elapsedTime*2;ring.current.children.forEach((c,i)=>c.position.y=(i*.217+clock.elapsedTime*.95)%2.8)}});
 return <group ref={ring}>{Array.from({length:15},(_,i)=><mesh key={i} position={[.67*Math.cos(i*2.4),0,.67*Math.sin(i*2.4)]}><octahedronGeometry args={[.055]}/><meshBasicMaterial color={color}/></mesh>)}</group>
}

type Props={p:Visitor;controls?:Controls;send?:(data:object)=>void;zone?:(s?:Station)=>void;now:number};
export function Walker({p,controls:c,send,zone,now}:Props){
 const body=useRef<T.Group>(null),head=useRef<T.Group>(null),lean=useRef<T.Group>(null),stride=useRef(0);
 const last=useRef(-1),moving=useRef(false),step=useRef(0),start=useRef(true);
 const drink=p.until>now?items.find(i=>i.id===p.drink):undefined;
 const view=useMemo(()=>new T.Vector3(),[]);
 useFrame(({camera,clock,size},dt)=>{
  const g=body.current;if(!g)return;
  dt=Math.min(.085,dt);
  const oldX=g.position.x,oldZ=g.position.z;
  if(c){
   const key=(...codes:string[])=>Number(codes.some(code=>c.keys.has(code)));
   let x=key("KeyD","ArrowRight")-key("KeyA","KeyQ","ArrowLeft")+c.stick.x;
   let z=key("KeyS","ArrowDown")-key("KeyZ","KeyW","ArrowUp")+c.stick.z;
   if(c.stopped){x=z=0;c.path=[]}
   if(Math.hypot(x,z)>.05){c.path=[];c.target=null}
   else if(c.path.length){
    while(c.path.length>1&&clearLine(c.position,c.path[1]))c.path.shift();
    x=c.path[0].x-c.position.x;z=c.path[0].z-c.position.z;
    if(Math.hypot(x,z)<.06){c.path.shift();x=z=0}
   }
   const distance=Math.hypot(x,z);
   if(distance>.03){
    const speed=Math.min(distance,dt*(key("ShiftLeft","ShiftRight")?6.7:4.65))/distance;
    const pos=c.position;
    if(walkable(pos.x+x*speed,pos.z))pos.x+=x*speed;
    if(walkable(pos.x,pos.z+z*speed))pos.z+=z*speed;
    c.yaw=Math.atan2(x,z)
   }else if(c.target&&!c.path.length){c.yaw=Math.PI;c.target=null}
   g.position.set(c.position.x,0,c.position.z);
   const area=stations.find(s=>nearby(c.position,s));zone?.(area);
   const walking=distance>.03;
   if((walking&&clock.elapsedTime-last.current>.075)||moving.current!==walking||last.current===-1){
    send?.({...c.position,yaw:c.yaw});last.current=clock.elapsedTime;moving.current=walking
   }
   const narrow=size.width<size.height;
   view.set(g.position.x*.92,narrow?6.35:5.25,g.position.z+(narrow?8.3:6.25));
   camera.position.lerp(view,start.current?1:1-Math.exp(-11*dt));
   camera.lookAt(g.position.x*.94,1.08,g.position.z-(narrow?2.55:2.05));
  }else{
   g.position.lerp(view.set(p.x,0,p.z),start.current?1:1-Math.exp(-15*dt))
  }
  const diff=(c?.yaw??p.yaw)-g.rotation.y;
  g.rotation.y+=Math.atan2(Math.sin(diff),Math.cos(diff))*(start.current?1:1-Math.exp(-18*dt));
  const dist=Math.hypot(oldX-g.position.x,oldZ-g.position.z);
  step.current+=dist*2.55;
  stride.current=dist>.002?Math.sin(step.current):stride.current*Math.exp(-15*dt);start.current=false;
 });
 return <group ref={body}>
 <mesh position-y={.04} rotation-x={-Math.PI/2}><circleGeometry args={[.46,28]}/><meshBasicMaterial color="#170c24" transparent opacity={.48}/></mesh>
 {c&&<mesh position-y={.045} rotation-x={-Math.PI/2}><ringGeometry args={[.485,.516,40]}/><meshBasicMaterial color={gold}/></mesh>}
 <Character leanRef={lean} headRef={head} seat={p.seat} stride={stride} outfit={p.skin} extra={p.extra} drink={drink?.color} reaction={drink?.id==="berry"?"win":undefined}/>
 {drink&&<Sparks color={drink.color}/>}
 {!c&&<ProjectedLabel position={[0,2.8,0]} distanceFactor={9}><span className="spot-label">{p.name}</span></ProjectedLabel>}
 </group>
}

import { tr, useLanguage } from "../i18n";
import {Studio,Shadow,Glow,Surface} from "./Studio";
import {Artist,Door} from "./Cabaret";
import {atmStation,barStation,shopStation,hallBounds,sofaPosition} from "@blackjack/shared";
import {useGesture} from "../ui/Social";
import {LoungeDecor} from "./LoungeDecor";
import {memo,useMemo,useRef} from "react";
import {useFrame} from "@react-three/fiber";
import {RoundedBox} from "@react-three/drei";
import * as T from "three";
import {stations,tableStations,items,walkable,nearby,nearestStation,type Visitor,type Station,type TableStation,type Point} from "@blackjack/shared";
import Character from "./Character";
import Ambiance from "./Ambiance";
import Table,{CasinoFloor} from "./Table";
import TableDetails from "./TableDetails";
import RouletteWheel from "./RouletteWheel";
import ProjectedLabel from "./ProjectedLabel";
import ParisRooftop from "./ParisRooftop";

import {clearLine,type Controls} from "./walk";

function Host({x,z,seat,outfit}:{x:number;z:number;seat?:number;outfit?:string}){
 const lean=useRef<T.Group>(null), head=useRef<T.Group>(null);
 const stride=useMemo(()=>({current:0}),[]);
 useFrame(({clock})=>{if(head.current)head.current.rotation.y=.35*Math.sin(clock.elapsedTime+x)});
 return <group position={[x,0,z]}><Shadow/><Character outfit={outfit} seat={seat} stride={stride} leanRef={lean} headRef={head}/></group>
}

const gold="#e9b55e";
function Block({at,size,color,lit=false}:{at:[number,number,number];size:[number,number,number];color:string;lit?:boolean}){
 return <RoundedBox position={at} args={size} radius={.045} smoothness={2}>{lit?<meshBasicMaterial color={color}/>:<meshStandardMaterial color={color} metalness={.28}/>}</RoundedBox>
}
function Shop(){
 return <>
 <group position={[atmStation.x,0,atmStation.z]} ><Shadow size={3.5} depth={2.6}/>
  <Block at={[0,1.14,0]} size={[1.58,2.3,.93]} color="#17273c"/>
  <Block at={[0,1.68,.46]} size={[1.4,1,.1]} color={gold}/>
  <Block at={[0,1.68,.525]} size={[1.28,.88,.06]} color="#194756"/>
  <Block at={[0,.92,.52]} size={[1.46,.18,.67]} color="#71859d"/>
  <Block at={[0,.54,.48]} size={[.98,.11,.08]} color="#70f3c6" lit/>
  {[-1,0,1].map(i=><Block key={i} at={[0,1.68+i*.155,.565]} size={[i===1?.7:.97,.055,.04]} color="#72f5ee" lit/>)}
  <pointLight position={[0,1.9,1]} intensity={3} distance={3} color="#50e4ff"/>
 </group>
 <group position={[shopStation.x,0,shopStation.z]}><Shadow size={6} depth={2.7}/>
  <Block at={[0,.47,0]} size={[3.5,.9,1.25]} color="#451e3a"/>
  {[-.4,.4].map(y=><Block key={y} at={[0,.51+y,0]} size={[3.56,.075,1.31]} color={gold}/>)}
  {["jade","goldtn","violet"].map((id,i)=><group key={id} position={[(i-1)*1.13,.97,0]} scale={.65}><Host x={0} z={0} seat={[3,2,1][i]} outfit={id}/></group>)}
 </group>
 <Host x={barStation.x+.3} z={barStation.z-1.55}/>
 <LoungeDecor/>
 </>
}
export function ClickFloor({onMove}:{onMove:(point:Point)=>void}){
 return <mesh
  position={[0,.035,0]}
  rotation-x={-Math.PI/2}
  onClick={event=>{
   if(event.nativeEvent.button!==0)return;
   event.stopPropagation();
   onMove({x:event.point.x,z:event.point.z});
  }}
  onContextMenu={event=>event.nativeEvent.preventDefault()}
 >
  <circleGeometry args={[hallBounds.radius,64]}/>
  <meshBasicMaterial transparent opacity={0} depthWrite={false}/>
 </mesh>
}

function HallTable({station, onSelect}:{station:TableStation;onSelect:()=>void}){
 const vip=station.number===2;
 const roulette=station.game==="roulette";
 return <group position={[station.x,0,station.z]}>
  <Shadow size={vip?4.25:5.35} depth={vip?4.25:5.35} opacity={.96}/>
  {vip&&<>
   <mesh position-y={.037} rotation-x={-Math.PI/2}>
    <circleGeometry args={[1.96,64]}/><meshStandardMaterial color="#3a163d" roughness={.95}/>
   </mesh>
   {[1.79,1.93].map(radius=><mesh key={radius} position-y={.042} rotation-x={-Math.PI/2}>
    <ringGeometry args={[radius-.023,radius,64]}/><meshBasicMaterial color="#e2a958"/>
   </mesh>)}
  </>}
  <group scale={vip?[.86,1,.86]:1} onClick={event=>{
   if(event.nativeEvent.button!==0)return;
   event.stopPropagation();
   onSelect();
  }}>
   {roulette?<group>
    <mesh position-y={.45}><cylinderGeometry args={[1.82,1.52,.9,48]}/>
     <Surface type="walnut" color={vip?"#30213d":"#702934"}/>
    </mesh>
    {(vip?[.14,.24,.63,.79]:[.18,.79]).map(y=><mesh key={y} position-y={y} rotation-x={Math.PI/2}>
     <torusGeometry args={[1.53+y/3,vip?.038:.022,8,80]}/><Surface type="brass" color="#ffcb78"/>
    </mesh>)}
    <group position-y={.88} scale={.96}><RouletteWheel previous={17} result={17} spinEnd={0} reduced vip={vip}/></group>
   </group>:<group scale={[.43,1,.43]}><Table floor={false} vip={vip}/><TableDetails/></group>}
  </group>
  <group position={[0,.18,vip?1.32:1.58]}><Glow color={vip?"#ffc45c":roulette?"#ff5036":"#29f8ba"} size={2.1} opacity={.24}/></group>
  <Host x={vip?-.95*Math.sign(station.x):0} z={vip?-1.6:-2.15} outfit={vip?"goldtn":undefined}/>
 </group>
}

function labelPosition(s:Station):[number,number,number]{
 if("game" in s)return [Math.sign(s.x)*(s.number===2?-.7:.55),s.number===2?2.77:2.45,0];
 if(s.id==="sofa")return [1,2.85,0];
 if(s.id==="club")return [-1,3.42,0];
 const height={slots:2.91,atm:2.68,shop:2.9,bar:3.05,chess1:2.2,chess2:2.2};
 return [0,height[s.id],0];
}

export const Decor=memo(function Decor({onTable}:{onTable:(station:TableStation)=>void}){
 useLanguage();
 return <>
 {/* Rooftop parisien de nuit : Tour Eiffel illuminée, skyline, vitres 360° */}
 <ParisRooftop/>
 {/* Éclairage d'appoint chaud pour le salon perché en hauteur */}
 <hemisphereLight args={["#8a7ab0","#1a1428",.5]}/>
 <directionalLight position={[-4,8,4]} intensity={1.4} color="#ffe8c8"/>
 <directionalLight position={[2,4,-7]} intensity={0.7} color="#6ebdff"/>
 <pointLight position={[0,5,2]} color="#ffe2af" intensity={36} distance={21}/>
 {/* Sol du rooftop + enseigne néon flottante, sans murs pour voir Paris 360° */}
 <CasinoFloor hall/><Ambiance title="THE DYSINO" hall open/>
 <Shop/>
 {tableStations.map(station=><HallTable key={station.id} station={station} onSelect={()=>onTable(station)}/>)}
 <Door/>
 {stations.map(s=><group key={s.id} position={[s.x,.033,s.z]}>
 {(s.id==="atm" || s.id==="bar" || s.id==="shop")&&<mesh rotation-x={-Math.PI/2}><ringGeometry args={[s.front-.12,s.front-.085,72]}/><meshBasicMaterial color={s.color} transparent opacity={.55}/></mesh>}
 <ProjectedLabel position={labelPosition(s)} distanceFactor={10} fit layer={3}><div className="spot-label station-label" data-vip={"game" in s&&s.number===2} style={{color:s.color}}>{s.icon} {tr(s.title)}{"game" in s&&s.number===2&&<small>Min. {s.minBet} {tr("jetons")}</small>}</div></ProjectedLabel>
 </group>)}
 </>
})

function Sparks({color,id}:{color:string;id:string}){
 const ring=useRef<T.Group>(null);
 useFrame(({clock})=>{if(ring.current&&!matchMedia("(prefers-reduced-motion: reduce)").matches){ring.current.rotation.y=clock.elapsedTime*2;ring.current.children.forEach((c,i)=>c.position.y=id==="sun"||id==="lagoon"?2.8-(i*.217+clock.elapsedTime*1.35)%2.8:(i*.217+clock.elapsedTime*.95)%2.8)}});
 const heart=useMemo(()=>{const shape=new T.Shape();shape.moveTo(0,-.08);shape.bezierCurveTo(-.22,.09,-.04,.13,0,.045);shape.bezierCurveTo(.04,.13,.22,.09,0,-.08);return shape},[]);
 return <group ref={ring}>{Array.from({length:id==="moon"?3:15},(_,i)=><mesh key={i} rotation-x={id==="moon"?1.5:0} position={id==="moon"?[0,0,0]:[.67*Math.cos(i*2.4),0,.67*Math.sin(i*2.4)]}>{id==="heart"?<shapeGeometry args={[heart]}/>:id==="moon"?<torusGeometry args={[.78,.008,5,40]}/>:id==="mint"?<sphereGeometry args={[.051,8,6]}/>:<octahedronGeometry args={[.055]}/>}<meshBasicMaterial side={T.DoubleSide} color={color} transparent opacity={id==="moon"?.34:.88}/></mesh>)}</group>
}

function Duo({people,p,stride,moving}:{people:Visitor[];p:Visitor;stride:{current:number};moving:{current:boolean}}){
 const gesture=useGesture(p.id);
 const ref=useRef<T.Group>(null);
 useFrame((_,dt)=>{
  const g=ref.current!,body=g.parent!;
  g.rotation.y=-body.rotation.y;
  for(const [i,person] of g.children.entries()){
   const side=i===0?-1:1;
   let dx=side*1.08,dz=.24;
   const space=gesture?.id==="dance"||gesture?.id==="dab"?1.62:1.26;
   for(const [x,z] of [[space,-.14],[1.08,.24],[1.13,-1.02],[1.1,1.08],[2.25,-.45],[.68,-1.5],[.68,1.43]] as const){
    const wx=body.position.x+side*x,wz=body.position.z+z;
    if(!walkable(wx,wz)||people.some(v=>v!==p&&!v.table&&!v.club&&Math.hypot(wx-v.x,wz-v.z)<.96))continue;
    dx=side*x;dz=z;break;
   }
   const ease=person.position.x===0?1:1-Math.exp(-9*dt);
   person.position.x+=(dx-person.position.x)*ease;
   person.position.z+=(dz-person.position.z)*ease;
   const yaw=moving.current?body.rotation.y:gesture?.id==="dance"||gesture?.id==="dab"?0:Math.atan2(-dx,Math.max(1.38,-dz));
   const diff=yaw-person.rotation.y;
   person.rotation.y+=Math.atan2(Math.sin(diff),Math.cos(diff))*ease;
  }
 });
 return <group ref={ref}>{[-1,1].map(side=><group key={side}><Shadow size={1.31} depth={1.15}/><Artist side={side} stride={stride} moving={moving} gesture={gesture}/></group>)}</group>
}
type Props={onPlayer?:()=>void;people:Visitor[];p:Visitor;controls?:Controls;send?:(data:object)=>void;zone?:(s?:Station)=>void;now:number};
export function Walker({onPlayer,people,p,controls:c,send,zone,now}:Props){
 const body=useRef<T.Group>(null),head=useRef<T.Group>(null),lean=useRef<T.Group>(null),stride=useRef(0);
 const last=useRef(-1),moving=useRef(false),step=useRef(0),start=useRef(true);
 const gesture=useGesture(p.id);
 const reduced=useMemo(()=>matchMedia("(prefers-reduced-motion: reduce)").matches,[]);
 const seated=p.sofa!==undefined?sofaPosition(p.sofa):null;
 const drink=p.until>now?items.find(i=>i.id===p.drink):undefined;
 const view=useMemo(()=>new T.Vector3(),[]);
 useFrame(({camera,clock,size},dt)=>{
  const g=body.current;if(!g)return;
  dt=Math.min(.085,dt);
  const oldX=g.position.x,oldZ=g.position.z;
  if(seated){
    g.position.lerp(view.set(seated.x,0,seated.z),start.current?1:1-Math.exp(-11*dt));
    if(c){
      view.set(seated.x+(size.width<size.height?5.65:4.65),2.48,seated.z*.82+.65);
      camera.position.lerp(view,1-Math.exp(-6*dt));
      camera.lookAt(seated.x,.85,seated.z);
    }
  }else if(c){
   const key=(...codes:string[])=>Number(codes.some(code=>c.keys.has(code)));
   let x=key("KeyD","ArrowRight")-key("KeyA","KeyQ","ArrowLeft")+c.stick.x;
   let z=key("KeyS","ArrowDown")-key("KeyZ","KeyW","ArrowUp")+c.stick.z;
   if(c.stopped){x=z=0;c.path=[];c.target=null;c.destination=null;c.interactOnArrival=false}
   if(Math.hypot(x,z)>.05){c.path=[];c.target=null;c.destination=null;c.interactOnArrival=false}
   else if(c.path.length){
    while(c.path.length>1&&clearLine(c.position,c.path[1]))c.path.shift();
    x=c.path[0].x-c.position.x;z=c.path[0].z-c.position.z;
    if(Math.hypot(x,z)<.06){Object.assign(c.position,c.path.shift());x=z=0}
   }
   const distance=Math.hypot(x,z);
   if(distance>.03){
    const speed=Math.min(distance,dt*(key("ShiftLeft","ShiftRight")?8.4:c.path.length?6.6:5.25))/distance;
    const pos=c.position;
    const nx=pos.x+x*speed,nz=pos.z+z*speed;
    if(walkable(nx,nz)){pos.x=nx;pos.z=nz}
    else {
      if(walkable(nx,pos.z))pos.x=nx;
      if(walkable(pos.x,nz))pos.z=nz;
    }
    c.yaw=Math.atan2(x,z)
   }else if((c.target||c.destination)&&!c.path.length){
    if(c.target)c.yaw=Math.atan2(c.target.x-c.position.x,c.target.z-c.position.z);
    if(!c.interactOnArrival || !c.target || !nearby(c.position,c.target)){
      c.target=null;c.destination=null;c.interactOnArrival=false;
    }
   }
   g.position.set(c.position.x,0,c.position.z);
   zone?.(c.target?(nearby(c.position,c.target)?c.target:undefined):nearestStation(c.position));
   const walking=distance>.03;
   if((walking&&clock.elapsedTime-last.current>.075)||moving.current!==walking||last.current===-1){
    send?.({...c.position,yaw:c.yaw});last.current=clock.elapsedTime;moving.current=walking
   }
   const narrow=size.width<size.height;
   const side=Math.sign(g.position.x)*T.MathUtils.smoothstep(Math.abs(g.position.x),hallBounds.halfWidth-5,hallBounds.halfWidth-1)*T.MathUtils.smoothstep(g.position.z,-3.6,-.65);
   const lift=1.65*T.MathUtils.smoothstep(g.position.z,1,7)*(1-Math.abs(side));
   view.set(g.position.x*.92-side*(narrow?4.6:3.55),(narrow?6.5:5.65)+lift,g.position.z+(narrow?9.8:7.85)-Math.abs(side)*1.45);
   camera.position.lerp(view,start.current?1:1-Math.exp(-11*dt));
   camera.lookAt(g.position.x*.94+side*1.35,1.52,g.position.z-(narrow?3.1:2.65)+Math.abs(side)*1.14);
  }else{
   g.position.lerp(view.set(p.x,0,p.z),start.current?1:1-Math.exp(-15*dt))
  }
  const dist=Math.hypot(oldX-g.position.x,oldZ-g.position.z);
  if(!c)moving.current=dist>.002;
  const diff=(seated?Math.PI/2:gesture&&!reduced&&dist<.002?0:c?.yaw??p.yaw)-g.rotation.y;
  g.rotation.y+=Math.atan2(Math.sin(diff),Math.cos(diff))*(start.current?1:1-Math.exp(-18*dt));
  step.current+=dist*2.55;
  stride.current=dist>.002?Math.sin(step.current):stride.current*Math.exp(-15*dt);start.current=false;
 });
 return <group ref={body}>
 <Shadow size={1.95} depth={1.5} opacity={.84}/>
 {c&&!seated&&<mesh position-y={.045} rotation-x={-Math.PI/2}><ringGeometry args={[.485,.516,40]}/><meshBasicMaterial color={gold}/></mesh>}
 <group onClick={onPlayer ? event=>{event.stopPropagation();onPlayer()} : undefined}>
 <Character leanRef={lean} headRef={head} seat={p.seat} gesture={gesture} stride={seated?undefined:stride} outfit={p.skin} extra={p.extra} drink={drink?.id} reaction={drink?.id==="berry"&&p.until-now<9600?"win":undefined}/>
 </group>
 {p.rank==="Fame"&&!p.solo&&!seated&&<Duo people={people} p={p} stride={stride} moving={moving}/>}
 {drink&&<Sparks color={drink.color} id={drink.id}/>}
 {!c&&<ProjectedLabel position={[0,2.8,0]} distanceFactor={9}><button type="button" className="spot-label visitor-name" onClick={onPlayer} data-rank={p.rank}>{p.rank==="Fame"?"♛ Fame":p.rank==="Broke"?"🪫 Broke":""}{p.rank?" · ":""}{p.name}</button></ProjectedLabel>}
 </group>
}

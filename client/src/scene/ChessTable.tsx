import { useEffect, useMemo, useRef, useLayoutEffect, type Ref } from "react";
import { Canvas, useThree, useFrame } from "@react-three/fiber";
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { deserializeBoard, type Visitor, initialBoard, type Board, type PieceType } from "@blackjack/shared";

import {RoundedBox} from "@react-three/drei";
import Character,{type ChessPose} from "./Character";
import {Shadow, Surface, Studio} from "./Studio";
import {chessSymbol} from "./chessSymbols";
import {CasinoFloor} from "./Table";

function model(type: PieceType) {
  const parts: T.BufferGeometry[] = [];
  function turn(...profile: number[][]) {
    parts.push(new T.LatheGeometry(profile.map(([r,y]) => new T.Vector2(r,y)), 32));
  }
  function ball(r:number, y:number, x=0, z=0) {
    parts.push(new T.SphereGeometry(r,20,14).translate(x,y,z));
  }
  function box(w:number,h:number,d:number,y:number,offset=0,angle=0) {
    parts.push(new T.BoxGeometry(w,h,d).translate(0,y,offset).rotateY(angle));
  }
  turn([0,0],[.31,0],[.34,.04],[.34,.09],[.29,.12],[.31,.15],[.28,.19],[.23,.2],[0,.2]);
  if(type==="n"){
    const profile=new T.Shape();
    profile.moveTo(-.25,.2);
    profile.bezierCurveTo(-.32,.52,-.22,.81,.02,.89);
    profile.lineTo(.11,.99); profile.lineTo(.13,.82);
    profile.lineTo(.34,.58); profile.lineTo(.27,.49);
    profile.lineTo(.06,.57); profile.lineTo(.02,.46);
    profile.lineTo(.22,.2); profile.closePath();
    parts.push(new T.ExtrudeGeometry(profile,{depth:.18,bevelThickness:.045,bevelSize:.034,bevelSegments:3}).translate(0,0,-.09));
    for(const z of [-.135,.135]) ball(.031,.731,.112,z);
  } else if(type==="r"){
    turn([.25,.18],[.2,.51],[.29,.57],[.29,.7],[0,.7]);
    for(let i=0;i<6;i++) box(.14,.14,.12,.755,.224,i*Math.PI/3);
  } else {
    const h={p:.44,b:.61,k:.76,q:.71}[type];
    turn([.25,.18],[.18,.25],[.122,h-.12],[.14,h-.04],[.235,h],[.23,h+.045],[.165,h+.08],[0,h+.08]);
    if(type==="p") ball(.208,.665);
    if(type==="b"){
      turn([.1,.66],[.19,.74],[.2,.82],[.14,.94],[.03,1.065],[0,1.08]);
      ball(.06,1.08);
    }
    if(type==="q"){
      turn([.15,.77],[.27,1],[.22,1.02],[0,.92]);
      for(let i=0;i<8;i++) ball(.055,1.04,.23*Math.cos(i*Math.PI/4),.23*Math.sin(i*Math.PI/4));
      ball(.097,1.066);
    }
    if(type==="k"){
      turn([.14,.81],[.22,.91],[.24,1],[.19,1.06],[0,1.1]);
      box(.078,.32,.08,1.208); box(.27,.075,.08,1.25);
    }
  }
  const geo=mergeGeometries(parts.map(p=>p.index?p.toNonIndexed():p))!;
  if(type==="p")geo.scale(.83,.83,.83);
  return geo;
}

const shapes = {p:model("p"),r:model("r"),n:model("n"),b:model("b"),q:model("q"),k:model("k")};
const initial = initialBoard();
interface View {
  board: Board;
  flipped?: boolean;
  selected?: number | null;
  legal?: [number,number][];
  lastMove?: [number,number] | null;
  play?: (i:number)=>void;
}

function surface({board,flipped,selected,legal,lastMove}:View){
  const c=document.createElement("canvas");
  c.width=c.height=1152;
  const g=c.getContext("2d")!;
  g.scale(128,128);
  g.fillStyle="#281a22";g.fillRect(0,0,9,9);
  g.strokeStyle="#dca760";g.lineWidth=.024;
  for(const d of [.075,.45])g.strokeRect(d,d,9-2*d,9-2*d);
  g.textAlign="center";g.textBaseline="middle";g.font="bold .225px Arial";
  g.fillStyle="#ffdda2";
  for(let i=0;i<8;i++){
    const f=flipped?7-i:i;
    for(const edge of [.262,8.738]){
      g.fillText("abcdefgh"[f]!,i+1,edge);
      g.fillText(String(8-f),edge,i+1);
    }
  }
  board.forEach((p,i)=>{
    const j=flipped?63-i:i, x=j%8, z=Math.floor(j/8);
    g.fillStyle=selected===i?"#f5ba4a":lastMove?.includes(i)?"#97b6a1":(x+z)%2?"#705043":"#efdbb6";
    g.fillRect(x+.5,z+.5,1,1);
    if(p){
      const shade=g.createRadialGradient(x+1,z+1,.22,x+1.04,z+.96,.48);
      shade.addColorStop(0,"#16091ada");shade.addColorStop(1,"#17092000");
      g.fillStyle=shade;g.fillRect(x+.5,z+.5,1,1);
    }
    if(legal?.some(([,to])=>to===i)){
      g.beginPath();g.arc(x+1,z+1,p?.435:.146,0,Math.PI*2);
      g.lineWidth=.068;g.strokeStyle=p?"#ff6441":"#075949";g.stroke();
      if(!p){g.fillStyle="#46ffcb";g.fill();}
    }
  });
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return map;
}

const base = new T.CylinderGeometry(.397,.407,.115,48).translate(0,.058,0);
const face = new T.CircleGeometry(.399,48).rotateX(-Math.PI/2).translate(0,.117,0);

function Set3D(props:View & {symbols?:boolean; moving?:Ref<T.Mesh>}){
  const {board,flipped,selected,legal,lastMove,play}=props;
  const map=useMemo(()=>surface({board,flipped,selected,legal,lastMove}),[board,flipped,selected,legal,lastMove]);
  useEffect(()=>()=>map.dispose(),[map]);
  return <>
    <mesh position-y={-.16}><boxGeometry args={[9,.3,9]}/><meshStandardMaterial color="#542e20"/></mesh>
    <mesh position-y={-.09}><boxGeometry args={[9.02,.04,9.02]}/><meshStandardMaterial color="#f0b968"/></mesh>
    <mesh rotation-x={-Math.PI/2} onClick={play?e=>{
      e.stopPropagation();
      const x=Math.floor(e.uv!.x*9-.5), z=Math.floor((1-e.uv!.y)*9-.5);
      if(x>=0&&x<8&&z>=0&&z<8)play(flipped?63-z*8-x:z*8+x);
    }:undefined}>
      <planeGeometry args={[9,9]}/><meshBasicMaterial map={map} toneMapped={false}/>
    </mesh>
    {board.map((p,i)=>{
      if(!p)return null;
      const j=flipped?63-i:i;
      if(props.symbols) return <mesh key={i} geometry={base}
        ref={i===lastMove?.[1]?props.moving:undefined} scale={p.type==="p"?.84:1}
        position={[j%8-3.5,0,Math.floor(j/8)-3.5]}
        onClick={play?e=>{e.stopPropagation();play(i)}:undefined}>
        <meshStandardMaterial color={p.color==="w"?"#af8055":"#151226"}/>
        <mesh geometry={face}>
          <meshBasicMaterial map={chessSymbol(p.type,p.color==="w")} toneMapped={false}/>
        </mesh>
      </mesh>;
      return <mesh key={i} ref={i===lastMove?.[1]?props.moving:undefined} scale-y={.89} geometry={shapes[p.type]} position={[j%8-3.5,0,Math.floor(j/8)-3.5]}
        rotation-y={p.type==="n"?(j%8<4?.45:Math.PI-.45):0}
        onClick={play?e=>{e.stopPropagation();play(i)}:undefined}>
        <meshStandardMaterial color={p.color==="w"?"#fff0ce":"#343452"} roughness={.3} metalness={.16}/>
      </mesh>
    })}
  </>;
}

const distance=.94;
const height=1.025;
const rest=(gaze:number):ChessPose=>({gaze,reach:0,x:0,z:0,lift:0,side:1});
type Seat={seat:number;skin?:string;extra?:string};

function Chair({player,pose}:{player?:Seat;pose:ChessPose}){
  const lean=useRef<T.Group>(null), head=useRef<T.Group>(null);
  return <>
    <Shadow size={1.42}/>
    {[-1,1].map(s=><group key={s} position-x={s*.325}>
      {[-.29,.29].map(z=><mesh key={z} position={[0,.23,z]}>
        <cylinderGeometry args={[.044,.027,.46,10]}/><Surface type="walnut" color="#522534"/>
      </mesh>)}
    </group>)}
    <RoundedBox args={[.88,.085,.8]} radius={.04} position-y={.415}><Surface type="brass" color="#ffca79"/></RoundedBox>
    <RoundedBox args={[.86,.145,.78]} radius={.064} position-y={.5}><Surface type="velvet" color="#87213e"/></RoundedBox>
    <group position={[0,.94,-.385]} rotation-x={-.105}>
      <RoundedBox args={[.9,1.04,.138]} radius={.068}><Surface type="brass" color="#f0bd74"/></RoundedBox>
      <RoundedBox args={[.86,1,.16]} radius={.078}><Surface type="velvet" color="#651630"/></RoundedBox>
      {[-2,-1,0,1,2].map(n=><RoundedBox key={n} position={[n*.155,0,.083]} args={[.155,.91,.131]} radius={.064}><Surface type="velvet" color="#9b2443"/></RoundedBox>)}
    </group>
    {player&&<Character seat={player.seat} outfit={player.skin} extra={player.extra} chess={pose} leanRef={lean} headRef={head}/>}
  </>;
}

function Furniture({seats,poses,focus=false}:{seats:(Seat|undefined)[];poses:ChessPose[];focus?:boolean}){
  return <>
    <Shadow size={2.25} depth={2.25}/>
    <mesh position-y={.43}><cylinderGeometry args={[.14,.21,.86,32]}/><Surface type="walnut" color="#45202a"/></mesh>
    <mesh position-y={.065}><cylinderGeometry args={[.34,.4,.12,32]}/><Surface type="brass" color="#dca25b"/></mesh>
    <mesh position-y={.922}><cylinderGeometry args={[.726,.7,.14,80]}/><Surface type="walnut" color="#773c29"/></mesh>
    <mesh position-y={.993} rotation-x={-Math.PI/2}><circleGeometry args={[.66,80]}/><Surface type="velvet" color="#0b534b"/></mesh>
    {[.655,.714,.72].map((r,i)=><mesh key={r} rotation-x={Math.PI/2} position-y={i===2?.94:.994}>
      <torusGeometry args={[r,i===2?.009:.004,8,80]}/><Surface type="brass" color="#ffcd75"/>
    </mesh>)}
    {[0,1].map(i=><group key={i} position-z={i?-distance:distance} rotation-y={i?0:Math.PI} visible={!focus}>
      <Chair player={seats[i]} pose={poses[i]!}/>
    </group>)}
  </>;
}

const square=(i:number,flipped?:boolean)=>{
  const j=flipped?63-i:i;
  return new T.Vector3(j%8-3.5,0,Math.floor(j/8)-3.5);
};

function Match(props:View & {seats:(Seat|undefined)[];focus:boolean;hall?:boolean}){
  const {size,camera}=useThree();
  const {lastMove,flipped,focus,board,seats}=props;
  const poses=useMemo(()=>[rest(-.32),rest(.32)],[]);
  const piece=useRef<T.Mesh>(null);
  const inset=useRef<T.Group>(null), copy=useRef<T.Mesh>(null);
  const waiting=!props.hall && !seats[1];
  const portrait=!props.hall && !waiting && size.height>size.width*1.25 && !focus;
  const overhead=useRef(Number(waiting));
  const reduced=useMemo(()=>matchMedia("(prefers-reduced-motion: reduce)").matches,[]);
  const blend=useRef(0);
  const elapsed=useRef(2);
  const first=useRef(true);
  const from=lastMove?.[0],to=lastMove?.[1];
  useLayoutEffect(()=>{
    elapsed.current=first.current||reduced||from===undefined?2:0;
    first.current=false;
  },[from,to,reduced]);
  useFrame((_,dt)=>{
    if(props.hall)return;
    const {lerp,damp}=T.MathUtils;
    const k=blend.current=reduced||portrait?Number(focus):damp(blend.current,Number(focus),9,dt);
    const top=overhead.current=reduced||portrait?Number(waiting):damp(overhead.current,Number(waiting),7,dt);
    const yaw=(1-k)*(1-top)*Math.PI/2;
    const pitch=lerp(lerp(.63,Math.PI/2-.001,top),1.12,k);
    const y=lerp(.974,height,Math.max(k,top));
    camera.position.set(6*Math.cos(pitch)*Math.sin(yaw),y+6*Math.sin(pitch),6*Math.cos(pitch)*Math.cos(yaw));
    camera.lookAt(0,y,0);
    const wide=Math.min(size.width/3.08,size.height/2.53);
    const available=Math.max(150,size.height-(size.height<510?116:174));
    // Vue d'attente : garder le plateau entier entre le statut et les commandes.
    const table=Math.min(size.width/1.53,available/1.53);
    camera.zoom=lerp(lerp(wide,table,top),Math.min(size.width/.95,available/.9),k);
    if(portrait && inset.current){
      // Les deux vues partagent la caméra et les événements de pointage.
      const zoom=camera.zoom=Math.min(wide,available/5.24);
      const offset=1.42;
      camera.translateY(-offset);
      inset.current.position.set(0,0,-3.1).applyQuaternion(camera.quaternion).add(camera.position);
      inset.current.quaternion.copy(camera.quaternion);
      inset.current.translateY(-1.04);
      inset.current.rotateX(1.13);
      inset.current.scale.setScalar(Math.min(size.width*.103/zoom,.34));
    }
    camera.updateProjectionMatrix();
  },-2);
  useFrame((_,dt)=>{
    const {smoothstep}=T.MathUtils;
    for(const pose of poses)pose.reach=0;
    if(!piece.current||from===undefined||to===undefined||elapsed.current>=1)return;
    const t=elapsed.current=Math.min(1,elapsed.current+Math.min(.06,dt));
    const a=square(from,flipped), b=square(to,flipped);
    const progress=smoothstep(t,.26,.7);
    const lift=1.32*smoothstep(t,.2,.34)*(1-smoothstep(t,.64,.76));
    const pos=piece.current.position.lerpVectors(a,b,progress);
    pos.y=lift;
    copy.current?.position.copy(pos);
    const mine=board[to]?.color===(flipped?"b":"w");
    const dir=mine?-1:1, pose=poses[mine?0:1]!;
    pose.side=(a.x+b.x)*dir<0?-1:1;
    pose.x=dir*pos.x*.1;
    pose.z=distance+dir*pos.z*.1;
    pose.lift=lift*.1;
    pose.reach=smoothstep(t,0,.21)*(1-smoothstep(t,.76,1));
  },-1);
  return <>
    {!props.hall&&<><Studio/><CasinoFloor hall/></>}
    {portrait&&<group ref={inset}><Set3D {...props} symbols moving={copy}/></group>}
    <Furniture seats={seats} poses={poses} focus={focus}/>
    <group position-y={height} scale={.1}><Set3D {...props} symbols={waiting||focus} moving={piece}/></group>
  </>;
}

export function ChessBoard(props:View & {seats:(Seat|undefined)[];focus:boolean}){
  return <Canvas orthographic dpr={[1,1.75]} gl={{antialias:true}} camera={{position:[5,5,0],near:.1,far:60}}>
    <color attach="background" args={["#160f20"]}/>
    <hemisphereLight args={["#fff6ee","#b6a5bf",1.24]}/>
    <directionalLight position={[3,7,-4]} intensity={2.15} color="#ffe7ce"/>
    <directionalLight position={[-3,4,3]} intensity={2.6} color="#b4cfff"/>
    <pointLight position={[0,2.4,0]} intensity={1.7} distance={3} color="#ffce88"/>
    <Match {...props}/>
  </Canvas>;
}

export default function ChessTable({position,players}:{position:[number,number,number];players:Visitor[]}){
  const {board:encoded,from=-1,to=-1}=players.find(p=>p.chess)?.chess??{};
  const board=useMemo(()=>encoded?deserializeBoard(encoded):initial,[encoded]);
  const lastMove=useMemo<[number,number]|null>(()=>from>=0?[from,to]:null,[from,to]);
  const seats=[true,false].map(white=>players.find(p=>p.chess?.white===white));
  return <group position={position}>
    <Match hall seats={seats} board={board} lastMove={lastMove} focus={false}/>
  </group>;
}

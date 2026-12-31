import {lounge,cabaret} from "@blackjack/shared";
import { useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

// Une seule géométrie par type d'éclairage, même pour les petites garnitures.
function buildLounge(hall:boolean) {
  const solid: THREE.BufferGeometry[] = [];
  const lit: THREE.BufferGeometry[] = [];
  const shadows: THREE.BufferGeometry[] = [];
  const brass = "#dc9d48", wood = "#492131", velvet = "#ae244b", black = "#17152a";
  const amber = "#ffb552", cream = "#ffe4a0";
  let origin = new THREE.Matrix4();
  function place(x: number, z: number, yaw = 0) {
    origin = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 0, z);
  }
  function shadow(x:number,z:number,width:number,depth:number) {
    const plane = new THREE.PlaneGeometry(width,depth).toNonIndexed();
    plane.rotateX(-Math.PI/2).translate(x,.016,z).applyMatrix4(origin);
    shadows.push(plane);
  }
  function add(shape: THREE.BufferGeometry, color: string, x: number, y: number, z: number, glow = false) {
    const g = shape.index ? shape.toNonIndexed() : shape;
    g.translate(x, y, z).applyMatrix4(origin);
    const tint = new THREE.Color(color);
    const colors = new Float32Array(g.getAttribute("position").count * 3);
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    (glow ? lit : solid).push(g);
  }
  function box(x:number,y:number,z:number,w:number,h:number,d:number,c:string,glow=false,r=0) {
    add(r ? new RoundedBoxGeometry(w,h,d,1,r) : new THREE.BoxGeometry(w,h,d),c,x,y,z,glow);
  }
  function drum(x:number,y:number,z:number,r:number,h:number,c:string,top=r,glow=false) {
    add(new THREE.CylinderGeometry(top,r,h,20),c,x,y,z,glow);
  }
  function lamp(x:number,z:number) {
    shadow(x,z,1.56,1.24);
    drum(x,.04,z,.34,.08,black);
    drum(x,.38,z,.055,.68,brass);
    drum(x,.73,z,.52,.09,brass);
    drum(x,.79,z,.51,.04,black);
    drum(x,.84,z,.14,.06,brass);
    drum(x,1,z,.028,.34,brass);
    drum(x,1.26,z,.22,.28,cream,.13,true);
    drum(x,1.12,z,.225,.025,brass);
    drum(x,1.41,z,.135,.025,brass);
    for (const dx of [-.32,.32]) {
      drum(x+dx,.89,z,.057,.16,"#ad4650");
      drum(x+dx,.98,z,.06,.02,amber,.06,true);
    }
  }

  function palm(x:number,z:number){
    shadow(x,z,1.56,1.31);
    drum(x,.32,z,.29,.64,black,.41);
    drum(x,.59,z,.42,.06,brass);
    drum(x,.08,z,.315,.04,brass);
    for(let i=0;i<13;i++){
      const a=i*2.4, angle=.23+.27*(i%4);
      const leaf=new THREE.SphereGeometry(1,8,6).scale(.135,.82,.055).translate(0,.68,0).rotateZ(angle).rotateY(a);
      add(leaf,["#116257","#328171","#17453b"][i%3]!,x,.6,z);
    }
  }
  if(hall){
    for(const s of [lounge,cabaret]){
      const couch=s.id==="sofa",sign=couch?-1:1;
      place(sign*10.54,s.z,-sign*Math.PI/2);
      const half=couch?2.9:2.06;
      box(0,1.96,0,half*2,3.92,.22,black,false,.1);
      box(0,1.98,.14,half*2-.25,3.59,.1,couch?"#39203a":"#580e32");
      for(let i=-6;i<=6;i++){
        const angle=i*(couch?.192:.113);
        add(new THREE.BoxGeometry(.03,3.05,.05).translate(0,1.52,0).rotateZ(angle),brass,0,.77,.23);
      }
      for(const side of [-1,1]){
        for(let j=0;j<3;j++)box(side*(half-.13*j),2,.24,.055,4,.09,brass);
        box(side*(half-.16),2.3,.32,.073,1.7,.1,cream,true);
        if(couch)lamp(side*3.23,.56);
        else palm(side*2.5,.57);
      }
      for(const y of [.14,3.81,3.94])box(0,y,.27,2*half+.15,.07,.08,amber,true);
      if(!couch){
        for(let n=-7;n<=7;n++)add(new THREE.SphereGeometry(.057,8,6),cream,n*.23,3.59,.34,true);
      }
    }
    place(0,-6.62);
    box(0,1.37,0,3.99,2.74,.19,black,false,.08);
    for(const i of [-1,0,1]){
      const x=i*1.18;
      box(x,1.36,.1,1.1,2.62,.08,"#39203b");
      for(const dx of [-.56,.56])box(x+dx,1.42,.19,.03,2.66,.08,brass);
      box(x,2.64,.18,.89,.036,.07,cream,true);
      add(new THREE.TorusGeometry(.481,.016,5,36),amber,x,1.82,.19,true);
    }
    for(const n of [-1,1])palm(n*2.61,-.12);
  }
  place(0,0);
  shadow(hall?-8.75:-4.18,-7.3,1.3,1.1);
  shadow(6.4,-7.6,6.1,3.8);
  for (const sign of [-1,1]) {
    // Banquette en velours côtelé et table de salon.
    if(!hall){place(sign*2.35,-8.55,-sign*.17);
    shadow(0,0,5.6,2.55);
    box(0,.27,0,3.46,.48,1,wood,false,.1);
    box(0,.19,.5,3.4,.046,.04,brass);
    box(0,.52,.05,3.36,.22,1,velvet,false,.09);
    for(let i=-6;i<=6;i++)
      box(i*.25,1,-.38,.25,1.18,.32,velvet,false,.1);
    for(const x of [-1.62,1.62]) box(x,.74,0,.26,.56,1.05,velvet,false,.12);
    lamp(0,1.22); }

    // Montants cannelés et appliques en verre opalin.
    for(const x of [4.45,8.85]) {
      place(x*sign,-10.16);
      box(0,3,0,.76,6,.45,black);
      for(let i=-3;i<=3;i++) box(i*.1,3,.24,.036,6,.05,brass);
      for(const y of [.24,.46,3.65,3.84]) box(0,y,0,.9,.09,.63,brass);
      box(0,2.38,.34,.45,1.5,.25,wood);
      for(const i of [-1,0,1])
        drum(i*.14,2.38,.49,.055,i===0?1.45:1.04,cream,.055,true);
    }

    // Rampes en cordon de velours à l'entrée de la zone de jeu.
    if(!hall){place(5.5*sign,-4.65,-sign*.85);
    for(const x of [-1.45,0,1.45]) {
      shadow(x,0,.94,.87);
      drum(x,.065,0,.186,.13,brass,.085);
      drum(x,.49,0,.04,.86,brass);
      drum(x,.88,0,.078,.06,brass);
      add(new THREE.SphereGeometry(.108,12,8),brass,x,1,0);
    }
    for(const x of [-1.45,0]) {
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(x,.87,0),new THREE.Vector3(x+.725,.26,0),new THREE.Vector3(x+1.45,.87,0));
      add(new THREE.TubeGeometry(curve,16,.043,8,false),"#be1642",0,0,0);
    }
    }
    // Boiseries sur les murs latéraux.
    place(sign*10.91,-3.3,-sign*Math.PI/2);
    box(0,.75,0,hall?24:14.4,1.5,.08,wood);
    for(const y of [.14,1.45,4.7]) box(0,y,.07,hall?24:14.4,.045,.08,brass);
    for(let i=-3;i<=3;i++){
      box(i*2,2.5,.09,.08,5,.12,brass);
      box(i*2,2.85,.22,.15,1.15,.18,amber,true);
    }
    if(!hall)lamp(0,2.4);
  }

  // Étagères rétroéclairées derrière le bar.
  place(6.65,-10);
  box(0,1.72,0,3.51,3.44,.35,wood);
  for(const y of [1.32,2.07,2.82]) {
    box(0,y,.28,3.6,.09,.48,brass);
    box(0,y+.08,.45,3.55,.035,.02,amber,true);
    for(let i=-6;i<=6;i++){
      const c=["#119886","#d76432","#528cdf","#ae3551"][(i+6+Math.round(y*4))%4]!;
      const h=.26+.05*((i+6)%3);
      drum(i*.25,y+.06+h/2,.32,.08,h,c);
      drum(i*.25,y+.12+h,.32,.036,.13,c);
      drum(i*.25,y+.2,.32,.082,.09,"#ead1a2");
    }
  }

  // Machines à sous décoratives avec rouleaux et boutons lumineux.
  for(let i=-1;i<=1;i++) {
    place((hall?-5.7:-6.64)+i*1.14,(hall?-7.7:-8.85)-i*.18,.18);
    shadow(0,0,2.55,2.1);
    const accent = ["#fc537f","#64dadd","#ffac4e"][i+1]!;
    box(0,1.1,0,1.08,2.2,.72,black,false,.075);
    box(0,1.1,.37,.98,2.04,.04,brass);
    box(0,1.1,.4,.91,1.96,.04,wood);
    box(0,1.87,.44,.88,.34,.08,accent,true,.04);
    box(0,1.87,.49,.79,.25,.04,black);
    box(0,1.33,.45,.86,.54,.08,black);
    box(0,.91,.53,1.06,.14,.52,black);
    box(0,.9,.8,1,.028,.02,accent,true);
    box(0,.36,.44,.58,.18,.07,black);
    for(let j=-1;j<=1;j++){
      box(.27*j,1.33,.5,.24,.42,.04,cream,true);
      add(new THREE.OctahedronGeometry(.098).scale(1,1.36,.4),j===i?"#192232":"#e61539",j*.27,1.33,.53);
      add(new THREE.SphereGeometry(.054,10,6),amber,.22*j,1.87,.53,true);
      drum(.21*j,1,.68,.064,.045,accent,.064,true);
    }
    for(const x of [-.46,.46]) box(x,1.56,.46,.025,1.12,.025,accent,true);
  }

  const merge = (parts: THREE.BufferGeometry[]) => {
    const geometry = mergeGeometries(parts)!;
    parts.forEach(part => part.dispose());
    return geometry;
  };
  const mask = document.createElement("canvas");
  mask.width = mask.height = 64;
  const ctx = mask.getContext("2d")!;
  const fade = ctx.createRadialGradient(32,32,8,32,32,32);
  fade.addColorStop(0,"#000b");
  fade.addColorStop(1,"#0000");
  ctx.fillStyle = fade;
  ctx.fillRect(0,0,64,64);
  return [merge(solid),merge(lit),merge(shadows),new THREE.CanvasTexture(mask)] as const;
}

export default function CasinoLounge({hall=false,open=false}:{hall?:boolean;open?:boolean}) {
  // En mode rooftop (open), on ne construit que les éléments centraux
  // (pas de boiseries latérales qui bloqueraient la vue 360°).
  const [solid, lit, shadows, mask] = useMemo(()=>buildLounge(hall&&!open), [hall,open]);
  return <>
    <mesh geometry={shadows}>
      <meshBasicMaterial map={mask} transparent depthWrite={false}/>
    </mesh>
    <mesh geometry={solid} receiveShadow>
      <meshStandardMaterial vertexColors roughness={.68} metalness={.08} emissive={[.028,.013,.024]}/>
    </mesh>
    <mesh geometry={lit}>
      <meshBasicMaterial vertexColors toneMapped={false} color={[1.45,1.28,1.15]}/>
    </mesh>
  </>;
}

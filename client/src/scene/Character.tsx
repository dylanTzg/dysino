import Collectible from "./Collectible";
import {Expression,type Acting} from "./Expression";
import {makeArm,animateGesture} from "./acting";
import ProjectedLabel from "./ProjectedLabel";
import {Glass} from "./Cocktails";
import { useMemo, useRef, type Ref } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {avatarColor, atelier, items, emotes,type Emote} from "@blackjack/shared";

const ink = "#18182a",
  gold = "#ffc658",
  ivory = "#fff6df",
  wine = "#a51940";
const profiles = [
  { skin: "#edaf7d", hair: "#332331", style: "phones" },
  { skin: "#ab6646", hair: "#2b1c28", style: "curls" },
  { skin: "#f6b990", hair: "#d68b37", style: "bun" },
  { skin: "#c27b50", hair: "#2b2234", style: "cap" },
  { skin: "#f8c599", hair: "#943e28", style: "bob" },
  { skin: "#8a5942", hair: "#19182c", style: "phones" },
  { skin: "#d79565", hair: "#46334d", style: "bun" },
];
function profileAt(seat: number) {
  const index = ((seat % profiles.length) + profiles.length) % profiles.length;
  return profiles[index]!;
}
const host = { skin: "#f1ae7c", hair: "#282132", style: "dealer" };
type Point = [number, number, number];

// Les pièces rigides sont fusionnées séparément pour garder les articulations mobiles.
function sculpt(seat: number | undefined, outfit?:string, walking=false, extra?:string) {
  const collection=atelier.find(i=>i.type==="skin"&&i.id===outfit)?.collection;
  const dealer = seat === undefined;
  const { skin, hair, style } = seat === undefined ? host : profileAt(seat);
  const jacket = seat === undefined ? wine : items.find(i=>i.id===outfit)?.color??avatarColor(seat);
  const track=outfit==="goldtn",pilot=outfit==="violet",navy=outfit==="jade",prince=outfit==="royal";
  const black="#151221", neon="#55faff",ruby="#bb143e", honey="#f9b520";
  const parts: THREE.BufferGeometry[] = [];
  function add(shape: THREE.BufferGeometry, color: string, at: Point) {
    const geometry = shape.index ? shape.toNonIndexed() : shape;
    geometry.translate(...at);
    const tint = new THREE.Color(color);
    const rgb = new Float32Array(geometry.getAttribute("position").count * 3);
    for (let i = 0; i < rgb.length; i += 3) tint.toArray(rgb, i);
    geometry.setAttribute("color", new THREE.BufferAttribute(rgb, 3));
    const surface=color===skin?1:color===hair?2:color===gold||color===honey?3:color===jacket||color===ink?4:0;
    geometry.setAttribute("surface",new THREE.BufferAttribute(new Float32Array(rgb.length/3).fill(surface),1));
    parts.push(geometry);
  }
  function oval(color: string, at: Point, size: Point, tilt = 0) {
    add(new THREE.SphereGeometry(1, size[0]>.24?26:14, size[1]>.22?18:10).scale(...size).rotateZ(tilt), color, at);
  }
  function link(color: string, a: Point, b: Point, r: number, end = r) {
    const start = new THREE.Vector3(...a);
    const axis = new THREE.Vector3(...b).sub(start);
    const shape = new THREE.CylinderGeometry(end, r, axis.length(), 12);
    shape.applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize()),
    );
    add(shape, color, start.lerp(new THREE.Vector3(...b), 0.5).toArray());
  }
  function finish() {
    const geometry = mergeGeometries(parts)!;
    parts.splice(0).forEach((part) => part.dispose());
    return geometry;
  }

  // Visage et cheveux, origine au centre de la tête.
  // Surface continue des pommettes au menton pour éviter les coutures d’éclairage.
  const skull=new THREE.SphereGeometry(1,36,26);
  const coords=skull.getAttribute("position");
  for(let i=0;i<coords.count;i++){
    const x=coords.getX(i), y=coords.getY(i), z=coords.getZ(i);
    const jaw=Math.max(0,-y);
    const cheek=Math.exp(-((y+.34)**2)*12);
    coords.setXYZ(i,x*(.318+.012*cheek-.018*jaw*jaw),y*.341,z*.298+.042*jaw*jaw);
  }
  skull.computeVertexNormals();
  add(skull,skin,[0,0,0]);
  oval(hair, [0, 0.072, -0.084], [0.344, 0.33, 0.278]);
  if(style !== "cap" || outfit || extra) oval(hair, [0, 0.233, -0.005], [0.339, 0.18, 0.3]);
  for (const s of [-1, 1]) {
    oval(skin, [s * 0.311, -0.046, 0], [0.065, 0.095, 0.064]);
    oval("#d2785e", [s * 0.343, -0.046, 0.041], [0.023, 0.051, 0.022]);
    oval(hair, [s * 0.279, 0.107, 0.04], [0.06, 0.165, 0.135], s * 0.18);
    oval(dealer ? "#c8c0b7" : hair, [s * 0.284, 0.07, 0.111], [0.039, 0.102, 0.056], s * 0.18);
    if (dealer) oval(hair, [s * 0.059, -0.14, 0.287], [0.076, 0.034, 0.029], -s * 0.24);
    if (style === "bun" || style === "bob")
      oval(gold, [s * 0.335, -0.143, 0.025], [0.031, 0.045, 0.031]);
  }
  oval(skin,[0,-.046,.293],[.034,.073,.028]);
  oval(skin, [0, -0.078, 0.304], [0.045, 0.034, 0.044]);
  for(const s of [-1,1]){
    oval("#984c40",[s*.02,-.096,.333],[.009,.005,.006]);
    for(let i=0;i<5;i++){
      const a=i*.049;
      oval(hair,[s*(.225-a*.68),.217+a*.33,-.184-a*.28],[.09,.135,.064],s*(.43+a));
    }
  }
  if (style === "curls"&&!outfit&&!extra) {
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      oval(
        hair,
        [Math.cos(a) * 0.265, 0.23 + 0.035 * Math.cos(3 * a), Math.sin(a) * 0.22],
        [0.126, 0.133, 0.125],
      );
    }
    oval(hair, [0, 0.32, 0], [0.29, 0.17, 0.265]);
    for (const s of [-1, 1])
      add(new THREE.TorusGeometry(0.098, 0.014, 6, 24), gold, [s * 0.123, -0.01, 0.305]);
    link(gold, [-0.032, 0, 0.309], [0.032, 0, 0.309], 0.012);
  } else if (style === "cap"&&!outfit&&!extra) {
    oval(jacket, [0, 0.236, -0.025], [0.375, 0.22, 0.36]);
    oval(ink, [0, 0.162, 0.245], [0.34, 0.04, 0.274]);
    oval(ink, [0, 0.452, 0], [0.046, 0.025, 0.046]);
    oval(ivory, [0, 0.282, 0.312], [0.064, 0.068, 0.015]);
  } else {
    oval(hair, [-0.057, 0.267, 0.164], [0.293, 0.115, 0.159], 0.27);
    oval(hair, [0.21, 0.227, 0.137], [0.126, 0.092, 0.15], -0.57);
    if (dealer) oval("#564151", [-0.034, 0.323, 0.224], [0.202, 0.034, 0.061], 0.26);
    if (style === "bun"&&!outfit&&!extra) {
      oval(gold, [0, 0.344, -0.166], [0.159, 0.062, 0.157]);
      oval(hair, [0, 0.47, -0.188], [0.187, 0.176, 0.171]);
    }
    if (style === "bob") {
      oval(hair, [0, -0.085, -0.155], [0.359, 0.296, 0.236]);
      for (const s of [-1, 1]) oval(hair, [s * 0.301, -0.05, 0.055], [0.085, 0.276, 0.139], s * 0.09);
    }
    if (style === "phones"&&!outfit&&!extra) {
      add(new THREE.TorusGeometry(0.378, 0.038, 8, 32, Math.PI).scale(1, 1.14, 1), ink, [0, 0, 0]);
      for (const s of [-1, 1]) {
        oval(ink, [s * 0.35, 0, 0], [0.079, 0.157, 0.143]);
        oval(jacket, [s * 0.407, 0, 0], [0.043, 0.113, 0.11]);
        oval(gold, [s * 0.445, 0, 0], [0.01, 0.051, 0.051]);
      }
    }
  }
  function pipe(color:string,points:Point[],r:number){
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p))),14,r,6,false),color,[0,0,0])
  }
  function box(color:string,p:Point,w:number,h:number,d:number,tilt=0){
    add(new THREE.BoxGeometry(w,h,d).rotateZ(tilt),color,p);
  }
  if(track){
    // Casquette structurée et visière bicolore.
    oval(black,[0,.265,-.01],[.386,.244,.381]);
    oval(honey,[0,.21,.265],[.36,.046,.265]);
    oval(black,[0,.222,.28],[.343,.042,.254]);
    oval(gold,[0,.5,-.01],[.041,.03,.041]);
    for(const side of [-1,1]){
      pipe(honey,[[0,.51,0],[side*.206,.465,.05],[side*.357,.356,.09],[side*.372,.26,.1]],.011);
      oval(honey,[side*.138,.005,.329],[.147,.098,.039],side*.1);
      oval(black,[side*.138,.009,.344],[.133,.086,.038],side*.1);
    }
    box(gold,[0,.028,.358],.096,.021,.022);
    box(gold,[0,.354,.354],.125,.065,.028);
  }else if(navy){
    oval(ink,[0,.215,.23],[.382,.05,.255]);
    oval(ivory,[0,.324,0],[.419,.195,.38]);
    oval(ink,[0,.253,.02],[.397,.092,.373]);
    oval(gold,[0,.321,.37],[.08,.089,.028]);
    link(ink,[0,.362,.399],[0,.267,.399],.011);
    pipe(ink,[[-.05,.31,.399],[0,.28,.399],[.05,.31,.399]],.01);
  }else if(pilot){
    oval("#351b68",[0,.105,-.099],[.418,.405,.395]);
    oval(neon,[0,.049,.254],[.372,.159,.124]);
    oval("#28104e",[0,.053,.27],[.362,.14,.123]);
    for(const side of [-1,1]){
      oval(neon,[side*.133,.037,.383],[.054,.02,.014],side*.22);
      oval(jacket,[side*.389,.075,0],[.084,.18,.17]);
      oval(neon,[side*.458,.075,0],[.026,.108,.103]);
      link(ink,[side*.356,.173,0],[side*.422,.529,0],.017);
      oval(neon,[side*.422,.53,0],[.057,.057,.057])
    }
  }else if(prince){
    oval(ruby,[0,.34,0],[.364,.217,.344]);
    oval(ivory,[0,.242,.027],[.403,.093,.376]);
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4;
      pipe(gold,[[.354*Math.cos(a),.31,.35*Math.sin(a)],[.28*Math.cos(a),.485,.28*Math.sin(a)],[0,.56,0]],.023)
    }
    add(new THREE.OctahedronGeometry(.088),gold,[0,.59,0])
  }
  // Mèches en relief suivant le volume du crâne, avec des reflets irréguliers.
  if(!pilot&&style!=="curls"&&style!=="bob"){
    const highlight="#"+new THREE.Color(hair).lerp(new THREE.Color("#db9578"),.047).getHexString();
    for(let i=-6;i<=6;i++){
      const n=i/7, height=Math.sqrt(1-.8*n*n);
      const arc:Point[]=[];
      for(let j=0;j<=5;j++){
        const angle=.27+j*.32;
        arc.push([n*.305+.032*Math.sin(angle*2+n),.079+height*.33*Math.cos(angle),-.086-height*.278*Math.sin(angle)]);
      }
      pipe(i%3?hair:highlight,arc,.006);
    }
  }
  // Les accessoires suivent le pivot du visage, y compris pendant les emotes.
  if(extra==="straw"){
    const straw="#e1a140", flax="#ffdb88";
    const profile=[[0,.56],[.19,.56],[.284,.534],[.338,.48],[.363,.32],[.39,.283],[.62,.242],[.655,.26],[.655,.228],[.39,.251],[0,.25]];
    add(new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),48),straw,[0,0,0]);
    for(let i=0;i<13;i++){
      const brim=i<8;
      const r=brim?.395+i*.036:.358-(i-8)*.005;
      add(new THREE.TorusGeometry(r,.008,5,44).rotateX(Math.PI/2),i%2?flax:"#bd742f",[0,brim?.284-i*.005:.39+(i-8)*.022,0]);
    }
    link("#087e89",[0,.293,0],[0,.386,0],.379,.361);
    for(let i=0;i<24;i++){
      const a=i*Math.PI/12;
      oval(flax,[.649*Math.cos(a),.253,.649*Math.sin(a)],[.016,.016,.016]);
    }
    oval(gold,[.12,.34,.344],[.061,.061,.022]);
    oval(ruby,[.12,.34,.367],[.03,.03,.013]);
  }else if(extra==="fox"){
    for(const s of [-1,1]){
      add(new THREE.ConeGeometry(.137,.32,5).rotateZ(-s*.27),ivory,[s*.231,.365,.095]);
      add(new THREE.ConeGeometry(.084,.188,5).rotateZ(-s*.27),ruby,[s*.235,.373,.161]);
      oval(ivory,[s*.143,.119,.28],[.192,.134,.075],s*.34);
      oval(ink,[s*.143,.092,.35],[.098,.032,.014],s*.31);
      oval(gold,[s*.134,.092,.365],[.022,.028,.009]);
      for(let j=0;j<2;j++)box(ruby,[s*(.214+j*.028),.18+j*.03,.345],.08,.014,.017,s*.58);
    }
    add(new THREE.OctahedronGeometry(.066),ruby,[0,.204,.352]);
  }else if(extra==="crescent"){
    link("#28394f",[0,.208,0],[0,.301,0],.366,.365);
    for(const s of [-1,1]){
      for(let i=0;i<9;i++){
        const point=(j:number):Point=>[s*.29*Math.sin(j*.24),.32+.259*(1-Math.cos(j*.24)),.317];
        link(gold,point(i),point(i+1),.059-i*.006,.053-i*.006);
      }
    }
    add(new THREE.OctahedronGeometry(.107).scale(.7,1,.6),"#2cf3ba",[0,.327,.38]);
  }else if(extra==="glasses"){
    for(const s of [-1,1]){
      oval(gold,[s*.15,0,.32],[.153,.11,.029],s*.18);
      oval("#9b196a",[s*.15,0,.337],[.136,.094,.024],s*.18);
      box("#ff9de1",[s*.15,.038,.36],.116,.01,.006,.42);
      link(gold,[s*.29,0,.316],[s*.361,0,0],.015);
    }
  }else if(extra==="beret"){
    oval("#45113b",[0,.245,0],[.38,.092,.36]);
    oval("#c12c66",[-.05,.34,0],[.432,.159,.372],.19);
    oval(gold,[.072,.489,0],[.044,.039,.043]);
    for(let i=0;i<4;i++)box(gold,[.139,.365,.325],.118,.023,.02,i*Math.PI/4);
  }else if(extra==="flare"){
    oval("#dc7923",[0,.268,0],[.369,.226,.34]);
    for(let i=0;i<19;i++){
      const a=i*2.4, r=i<12?.274:.145;
      add(new THREE.ConeGeometry(.14,.44+(i%3)*.07,6).rotateZ(-r*3*Math.cos(a)).rotateX(r*3*Math.sin(a)),
        i%3?gold:"#ff8d22",[r*Math.cos(a),i<12?.315:.483,r*Math.sin(a)]);
    }
  }else if(extra==="halo"){
    for(const r of [.395,.472])add(new THREE.TorusGeometry(r,.014,8,42).rotateX(1.38),"#74faff",[0,.61,0]);
    for(let i=0;i<7;i++){
      const a=i*2*Math.PI/7;
      add(new THREE.OctahedronGeometry(.047),i%2?gold:ivory,[.472*Math.cos(a),.61+.09*Math.sin(a),.464*Math.sin(a)]);
    }
  }
  const face = finish();
  oval(ivory,[0,0,0],[.062,.056,.031]);
  const white=finish();
  oval(seat===2||seat===4?"#285350":"#673928",[0,-.004,.025],[.039,.044,.022]);
  oval("#170f20",[0,-.005,.04],[.024,.029,.012]);
  oval("#ffffff",[-.01,.012,.053],[.01,.011,.006]);
  const iris=finish();
  oval(hair,[0,0,0],[.075,.016,.02]);
  const brow=finish();

  // Le bassin sert de pivot pour l'inclinaison du haut du corps.
  const standing=dealer||walking;
  const hip = standing ? 0.81 : 0.69;
  oval(ink, [0, hip, 0], [0.25, 0.148, 0.179]);
  const waist=finish();const feet=[];
  for (const s of [-1, 1]) {
    const x = s * 0.135;
    const knee: Point = [x, standing ? 0.447 : 0.622, standing ? 0.024 : 0.405];
    const heel: Point = [x, 0.121, standing ? 0 : 0.328];
    link(ink, [x, hip, 0], knee, 0.123, 0.105);
    oval(ink, knee, [0.105, 0.105, 0.106]);
    link(ink, knee, heel, 0.102, 0.082);
    oval("#201929", [x, 0.093, heel[2] + 0.057], [0.115, 0.096, 0.187]);
    oval(dealer ? "#54383a" : ivory, [x, 0.045, heel[2] + 0.057], [0.117, 0.03, 0.19]);
    if(!track&&!dealer){
      for(let j=0;j<3;j++)box(ivory,[x,.181-j*.008,heel[2]+.086+j*.037],.102,.008,.014);
      oval(jacket,[x,.113,heel[2]-.099],[.085,.033,.036]);
    }
    if(track){
      // Liserés latéraux, semelle à bulles et cage ondulée des sneakers.
      for(const d of [-.032,.032])pipe(honey,[[x+s*.117,hip,d],[x+s*.106,knee[1],knee[2]+d],[x+s*.085,.15,heel[2]+d]],.012);
      const z=heel[2];
      oval(black,[x,.062,z+.068],[.129,.065,.221]);
      oval(honey,[x,.113,z+.069],[.132,.086,.214]);
      oval(black,[x,.09,z+.197],[.123,.041,.092]);
      oval(honey,[x,.134,z+.19],[.11,.034,.081]);
      for(let j=0;j<4;j++){
        const a=z-.057+j*.066;
        oval(ivory,[x+s*.117,.058,a],[.012,.02,.027]);
        pipe(ink,[[x+s*.126,.105,a],[x+s*.101,.146,a+.022],[x+s*.063,.178,a+.006],[x,.196,a+.024]],.01);
      }
      for(let j=0;j<3;j++)box(ivory,[x,.194-j*.008,z+.072+j*.04],.121,.013,.017);
    }
    if(pilot)oval(neon,[x,.067,heel[2]+.057],[.124,.037,.202]);
    if(navy||prince)link(navy?jacket:gold,[x,.13,heel[2]],[x,.218,heel[2]],.106);
    feet.push(finish().translate(0,-hip,0));
  }
  link(jacket, [0, 0, 0], [0, 0.5, 0], 0.245, 0.315);
  oval(jacket, [0, 0.486, 0], [0.337, 0.151, 0.302]);
  link(skin, [0, 0.56, 0], [0, 0.76, 0], 0.139);
  link(ink, [0, 0, 0], [0, 0.07, 0], 0.252);
  if(!dealer&&!outfit){
   // Écusson du club et passepoil sur le sweat de départ.
   link(ink,[0,.115,.26],[0,.52,.313],.008);
   link(gold,[0,.405,.309],[0,.45,.316],.013);
   for(const s of [-1,1]){
    pipe(ink,[[s*.21,.245,.178],[s*.177,.2,.207],[s*.129,.153,.236]],.012);
    pipe(ivory,[[s*.074,.53,.304],[s*.076,.411,.321],[s*.087,.343,.315]],.008);
    oval(gold,[s*.087,.343,.315],[.012,.025,.012]);
    pipe(ink,[[s*.154,.19,-.225],[s*.101,.21,-.255],[0,.126,-.274]],.014);
    pipe(ivory,[[s*.154,.19,-.232],[s*.101,.21,-.264],[0,.126,-.286]],.006);
   }
   for(const x of [-.045,.045])oval(ivory,[x,.294,-.29],[.054,.051,.016]);
   add(new THREE.ConeGeometry(.097,.115,20).scale(1,1,.22),ivory,[0,.356,-.297]);
   link(ivory,[0,.233,-.286],[0,.296,-.293],.036,.01);
  }
  if(!dealer){
    for(const s of [-1,1]){
      pipe(jacket,[[s*.21,.122,-.137],[s*.243,.174,-.11],[s*.217,.185,.15]],.013);
      pipe(ink,[[s*.236,.293,-.168],[s*.246,.39,-.178],[s*.187,.522,-.245]],.006);
      pipe(jacket,[[s*.155,.09,-.21],[s*.12,.105,-.231],[s*.06,.116,-.252]],.011);
    }
  }
  link(ivory, [0, 0.59, 0], [0, 0.672, 0], 0.204, 0.183);
  for (const s of [-1, 1]) {
    if (dealer) {
      oval(ivory, [s * 0.06, 0.51, 0.299], [0.069, 0.168, 0.026], -s * 0.39);
      oval(ink, [s * 0.073, 0.607, 0.332], [0.071, 0.058, 0.042], s * 0.18);
      link(gold, [s * 0.185, 0.542, 0.25], [0, 0.296, 0.297], 0.009);
    } else if(!collection) {
      link(ivory, [s * 0.14, 0.491, 0.289], [0, 0.315, 0.302], 0.021);
      link(ivory, [s * 0.137, 0.468, -0.289], [0, 0.33, -0.301], 0.021);
    }
  }
  if (dealer) {
    oval(ink, [0, 0.602, 0.358], [0.039, 0.044, 0.035]);
    for (const y of [0.13, 0.224, 0.316]) oval(gold, [0, y, 0.251 + 0.14 * y], [0.023, 0.023, 0.02]);
    add(new THREE.BoxGeometry(0.111, 0.046, 0.026).rotateY(0.55), gold, [0.174, 0.408, 0.252]);
  } else {
    oval(jacket, [0, 0.538, -0.21], [0.284, 0.128, 0.166]);
    oval(ink, [0, 0.571, -0.228], [0.222, 0.103, 0.119]);
    link(ivory, [0, 0.079, 0], [0, 0.11, 0], 0.264);
  }
  if(track){
    link(black,[0,.558,0],[0,.68,0],.238,.217);
    link(black,[0,.065,.252],[0,.553,.316],.019);
    link(black,[0,.064,0],[0,.119,0],.269);
    pipe(gold,[[-.196,.595,.201],[-.168,.447,.295],[0,.301,.321],[.168,.447,.295],[.196,.595,.201]],.022);
    add(new THREE.CylinderGeometry(.065,.065,.028,12).rotateX(Math.PI/2),gold,[0,.251,.33]);
    box(ink,[0,.252,.35],.045,.04,.01);
    for(const s of [-1,1]){
      link(black,[0,.359,-.32],[s*.263,.515,-.225],.036);
      link(black,[s*.116,.161,.247],[s*.213,.291,.204],.015)
    }
    // Petit crocodile brodé, avec gueule ouverte et queue recourbée.
    for(const side of [1,-1]){
      const k=side===1?.59:1.55,ox=side===1?-.136:0,oy=side===1?.48:.45,z=side===1?.317:-.389;
      oval("#084832",[ox,oy,z],[.09*k,.029*k,.018]);
      link("#084832",[ox+.04*k,oy,z],[ox+.135*k,oy+.024*k,z],.024*k,.012*k);
      link("#084832",[ox+.04*k,oy,z],[ox+.128*k,oy-.012*k,z],.016*k,.009*k);
      pipe("#084832",[[ox-.05*k,oy,z],[ox-.105*k,oy+.005*k,z],[ox-.134*k,oy+.052*k,z]],.012*k);
      for(const dir of [-1,1])link("#084832",[ox+.049*k*dir,oy,z],[ox+.063*k*dir,oy-.042*k,z],.012*k);
      oval(ivory,[ox+.064*k,oy+.022*k,z+.017*side],[.009*k,.009*k,.008]);
    }
  }else if(navy){
    for(const s of [-1,1]){
      box(ivory,[s*.108,.463,.298],.107,.306,.045,s*-.58);
      for(let j=0;j<3;j++)oval(gold,[s*.111,.177+j*.082,.28],[.024,.024,.021]);
      box(ink,[s*.283,.586,0],.158,.048,.224)
    }
    oval(ruby,[0,.578,.356],[.06,.107,.041]);
    pipe(ivory,[[-.19,.429,-.322],[0,.261,-.302],[.19,.429,-.322]],.026)
  }else if(pilot){
    box(ink,[0,.34,-.337],.458,.461,.243);
    for(const s of [-1,1]){
      link("#613aac",[s*.222,.114,-.411],[s*.222,.607,-.411],.091);
      link(neon,[s*.222,.122,-.411],[s*.222,.164,-.411],.098)
    }
    box(ink,[0,.379,.297],.332,.205,.083);
    for(let i=-1;i<=1;i++)box(i?neon:"#ff62cf",[i*.084,.379,.341],.051,.105,.018);
    link(neon,[0,.086,0],[0,.14,0],.279);
  }else if(prince){
    for(let j=0;j<13;j++){
      const a=1.48+3.32*j/12;
      const edge=j===0||j===12;
      link(edge?gold:j%2?"#a21439":ruby,[.307*Math.sin(a),.502,.307*Math.cos(a)-.04],[.525*Math.sin(a),-.265,.52*Math.cos(a)-.09],.063,.083);
    }
    for(let j=0;j<20;j++){
      const a=j*Math.PI/10;
      oval(ivory,[.316*Math.cos(a),.546,.312*Math.sin(a)],[.105,.107,.104]);
    }
    for(const s of [-1,1]){

      oval(gold,[s*.335,.499,0],[.142,.092,.171]);
    }
    add(new THREE.OctahedronGeometry(.098),ruby,[0,.497,.424]);
    for(let i=0;i<3;i++)oval(ink,[0,.158+i*.09,.284+i*.013],[.025,.025,.02]);
  }
  if(collection){
    const sash=outfit==="dojo"?"#252359":outfit==="tide"?"#ffbb58":outfit==="ember"?"#251326":ink;
    link(sash,[0,.044,0],[0,.137,0],.272,.284);
    link(gold,[0,.059,0],[0,.075,0],.28,.282);
    box(gold,[0,.097,.285],.139,.083,.036);
    box(jacket,[0,.097,.307],.081,.04,.019);
    if(collection==="mist"||outfit==="dojo"){
      // Les pans évasés dessinent la silhouette du haori dans le dos.
      if(collection==="mist"){
        const colors=outfit==="tide"?["#132441","#117b89","#48cabc"]:["#51132b","#e14c22","#ffb33a"];
        for(let i=0;i<16;i++){
          const a=1.36+i*(Math.PI*2-2.72)/15;
          const point=(t:number):Point=>[(.31+t*.127)*Math.sin(a),.535-t*(.76+.06*(i%2)),(.32+t*.16)*Math.cos(a)-.022];
          for(let j=0;j<4;j++)link(i===0||i===15?gold:colors[Math.min(2,Math.floor((j+i%2)*.62))],
            point(j/4),point((j+1)/4),.053+j*.006,.06+j*.006);
        }
      }
      for(const s of [-1,1]){
        link(ink,[s*.18,.55,.245],[-s*.089,.188,.28],.057);
        link(outfit==="dojo"?"#5445a3":ivory,[s*.175,.56,.27],[-s*.09,.182,.302],.035);
        if(outfit==="dojo")box(sash,[s*.068,-.006,.29],.065,.231,.034,s*.48);
        else for(let j=0;j<3;j++)box(j%2?gold:ivory,[s*.19,.22+.08*j,.22+.012*j],.04,.04,.026,.785);
      }
    }else if(collection==="sea"){
      for(const s of [-1,1]){
        pipe(ivory,[[s*.21,.579,.193],[s*.14,.47,.29],[s*.071,.155,.289]],.042);
        for(let i=0;i<4;i++)oval(gold,[s*.053,.193+i*.079,.285+i*.012],[.02,.022,.021]);
        for(let i=0;i<5;i++)link(gold,[s*.29,.49,-.18+i*.068],[s*.381,-.195,-.32+i*.058],.018);
      }
      if(outfit==="admiral")link(ivory,[0,.49,0],[0,.64,0],.316,.28);
      else pipe("#132343",[[-.219,.56,.221],[.014,.327,.349],[.204,.15,.221]],.037);
    }else if(collection==="velvet"){
      link(jacket,[0,.51,0],[0,.689,0],.317,.266);
      link(gold,[0,.674,0],[0,.69,0],.273,.273);
      for(const s of [-1,1]){
        const edge=outfit==="domino"?ivory:"#fb5ad5";
        link(edge,[s*.22,.563,.231],[0,.224,.32],.065,.016);
        for(let i=0;i<4;i++)box(gold,[s*.18,.2+.066*i,.228+i*.016],.036,.036,.027,.785);
      }
      for(let j=0;j<11;j++){
        const a=j*.275;
        add(new THREE.TorusGeometry(.031,.01,6,12).rotateY(j%2?.91:0),gold,
          [.158*Math.cos(a),.512-.142*Math.sin(a),.323+.032*Math.sin(a)]);
      }
      if(outfit==="domino")for(let i=0;i<4;i++)box(gold,[0,.417,-.327],.298,.036,.022,i*.785);
    }else{
      for(let j=0;j<4;j++)oval(j%2?"#b9883e":gold,[0,.176+j*.066,0],[.294,.047,.31]);
      for(const s of [-1,1]){
        oval(ivory,[s*.125,.444,.187],[.196,.145,.164],s*.18);
        link(ivory,[s*.202,.508,-.246],[s*.202,.527,.245],.08);
      }
      add(new THREE.OctahedronGeometry(.098),"#4aecef",[0,.4,.32]);
    }
  }
  if(extra==="katana"||extra==="anchor"||extra==="chest"){
    for(const s of [-1,1])pipe("#502519",[[s*.18,.424,-.311],[s*.219,.59,0],[s*.179,.42,.29],[s*.165,.119,.237]],.029);
  }
  const chest = finish();

  function arm(s: number) {
    const sleeve = dealer ? ivory : jacket;
    const elbow: Point = [s * 0.066, -0.298, 0.062];
    const cuff: Point = [s * 0.035, dealer ? -0.387 : -0.222, 0.358];
    oval(sleeve, [0, 0, 0], [0.123, 0.133, 0.123]);
    link(sleeve, [0, 0, 0], elbow, 0.121, 0.092);
    oval(sleeve, elbow, [0.097, 0.097, 0.097]);
    if(track||navy||pilot||prince){
      const trim=pilot?neon:navy?ivory:prince?gold:black;
      for(const d of [-.035,.035])pipe(trim,[[s*.063,.11,d],[s*.143,-.116,.028+d],[s*.166,-.292,.059+d]],.016)
    }
    if(collection){
      const edge=collection==="mist"?ivory:gold;
      if(collection==="mist"){
        const tide=outfit==="tide";
        const tint=tide?"#41dcd8":"#ffad41";
        for(let i=0;i<3;i++){
          const x=s*(.015+.025*i), y=.054-.096*i;
          if(tide){
            for(let j=-1;j<2;j++)box(j===0?tint:"#123544",[x+j*.056,y,.119+i*.016],.053,.06,.021,.78);
          }else{
            for(let j=-1;j<2;j++)add(new THREE.ConeGeometry(.035,j===0?.146:.083,6).rotateZ(-j*.33),
              j===0?tint:"#fd5d23",[x+j*.05,y,.116+i*.016]);
          }
        }
      }
      link(edge,[s*.045,-.221,.046],[s*.055,-.252,.051],.112,.109);
      if(collection==="sea"||outfit==="cosmos"){
        oval(outfit==="cosmos"?ivory:gold,[s*.046,.055,0],[.167,.092,.183]);
        for(let j=0;j<6;j++){
          const a=j*.48;
          const x=s*(.05+.14*Math.sin(a)),z=.148*Math.cos(a);
          link(gold,[x,.063,z],[x,-.057,z],.015);
        }
      }else if(collection==="velvet"){
        for(let i=0;i<3;i++)box(gold,[s*(.128+i*.011),-.049-i*.054,.048],.028,.05,.05,.78);
      }
    }
    const upper=finish();
    link(sleeve, elbow, cuff, 0.098, 0.077);
    link(ink, [s * 0.04, cuff[1], 0.304], cuff, 0.085, 0.085);
    link(gold, [s * 0.04, cuff[1], 0.328], [s * 0.038, cuff[1], 0.345], 0.087);
    oval(skin, [s * 0.024, cuff[1], 0.436], [0.092, 0.07, 0.108]);
    oval(skin, [-s * 0.044, cuff[1] + 0.025, 0.425], [0.044, 0.045, 0.065]);
    if(track||navy||pilot||prince){
      const trim=pilot?neon:navy?ivory:prince?gold:black;
      for(const d of [-.035,.035]){
        pipe(trim,[[s*.166,-.292,.059+d],[s*.136,-.218,.33+d]],.016)
      }
    }
    return {upper,elbow,lower:finish().translate(-elbow[0],-elbow[1],-elbow[2])};
  }
  return { hip, face, white,iris,brow, waist,feet, chest, left: arm(-1), right: arm(1) };
}

// Rosace imprimée derrière les épaules, dans le repère du personnage.
function VictoryAura() {
  const uniforms = useMemo(() => ({ uTime: {value:0} }), []);
  useFrame((_, dt) => {
    uniforms.uTime.value += dt;
  });
  return (
    <mesh position={[0,1.49,-.55]}>
      <planeGeometry args={[4.8,4.8]}/>
      <shaderMaterial transparent depthWrite={false} uniforms={uniforms}
        vertexShader={`
          varying vec2 vUv;
          void main(){
            vUv=uv;
            gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
          }
        `}
        fragmentShader={`
          varying vec2 vUv;
          uniform float uTime;
          void main(){
            vec2 p=vUv-.5;
            float t=min(uTime,3.);
            float a=atan(p.y,p.x)+.18*t;
            float r=length(p);
            float ray=fract(a*7.63944);
            float k=floor(a*7.63944);
            float lengthFactor=fract(sin(k*41.7)*178.36);
            float wedge=1.-abs(2.*ray-1.);
            float edge=.19+wedge*(.08+.21*lengthFactor);
            float tip=1.-smoothstep(edge-.006,edge,r);
            float spoke=abs(fract(a*.795775)-.5)*2.;
            float star=1.-smoothstep(.135,.139,r-.15*spoke*spoke);
            float dots=1.-smoothstep(.22,.31,length(fract(p*86.)-.5));
            vec3 color=mix(vec3(.23,.05,.47),vec3(.92,.10,.53),wedge);
            color=mix(color,vec3(1.,.72,.16),star);
            color*=1.-dots*.38;
            color=mix(color,vec3(1.,.93,.62),step(.954,wedge));
            float alpha=max(tip,star)*(1.-smoothstep(2.4,3.,uTime));
            if(alpha<.01) discard;
            gl_FragColor=vec4(color,alpha);
          }
        `}
      />
    </mesh>
  );
}

function VictoryShades({ reduced }: { reduced: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const elapsed = useRef(0);
  useFrame((_, delta) => {
    if (!ref.current) return;
    elapsed.current += delta;
    const t = reduced ? 1 : Math.min(1, elapsed.current / 0.64);
    ref.current.position.y =
      0.54 * (1 - t * t) + Math.abs(Math.sin(t * Math.PI * 3)) * 0.055 * (1 - t) - 0.009;
    ref.current.rotation.z = 0.42 * (1 - t);
  });
  return (
    <group ref={ref} position-z={0.342}>
      <mesh position-y={0.038}>
        <boxGeometry args={[0.56, 0.032, 0.039]} />
        <meshStandardMaterial color="#e8b944" />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side} position-x={side * 0.133}>
          <mesh scale={[0.129, 0.098, 0.032]}>
            <sphereGeometry args={[1, 16, 10]} />
            <meshStandardMaterial color="#0b1424" roughness={0.3} />
          </mesh>
          <mesh position={[-0.026, 0.004, 0.033]} rotation-z={-0.68}>
            <boxGeometry args={[0.024, 0.115, 0.008]} />
            <meshBasicMaterial color="#a6eaff" />
          </mesh>
          <mesh position={[side * 0.135, 0.038, -0.145]} rotation-y={-side * 0.25}>
            <boxGeometry args={[0.027, 0.029, 0.31]} />
            <meshStandardMaterial color="#291c22" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export type Reaction = "win" | "lose" | "push" | "wait";
export const reactionFor = (net: number): Reaction => (net > 0 ? "win" : net < 0 ? "lose" : "push");

export type ChessPose = { gaze:number; reach:number; x:number; z:number; lift:number; side:number };
interface CharacterProps {
  chess?: ChessPose;
  outfit?:string;extra?:string;stride?:{current:number};drink?:string;
  gesture?:Emote;
  portrait?:boolean;
  reaction?: Reaction;
  seat?: number;
  /** Place serveur pour le portrait, indépendante de la place caméra locale. */
  profileSeat?: number;
  leanRef: Ref<THREE.Group>;
  headRef: Ref<THREE.Group>;
  armRef?: Ref<THREE.Group>;
}

// Coordonnées locales pour que le grain suive les articulations et reste stable à distance.
function finishSurface(shader:THREE.WebGLProgramParametersWithUniforms){
 const vary="varying float kind; varying vec3 localPos;\n";
 shader.vertexShader="attribute float surface; "+vary+shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nkind=surface;localPos=position;");
 shader.fragmentShader=vary+shader.fragmentShader.replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
  vec2 tex=vec2(localPos.x+localPos.z*.77,localPos.y)*310.;
  float fade=1.-smoothstep(1.,4.,length(fwidth(tex)));
  float thread=sin(tex.x)*cos(tex.y)*fade;
  float sheen=1.-abs(dot(normalize(vViewPosition),normalize(vNormal)));
  if(kind>.5&&kind<1.5){
    diffuseColor.rgb*=vec3(1.,.945,.91)+.13*sheen;
    float cheeks=smoothstep(.03,.13,abs(localPos.x))*(1.-smoothstep(.09,.185,abs(localPos.y+.09)))*smoothstep(.155,.245,localPos.z);
    diffuseColor.rgb*=mix(vec3(1.),vec3(1.05,.82,.83),cheeks);
    roughnessFactor=.53;
  }else if(kind>1.5&&kind<2.5){
    diffuseColor.rgb*=.88+.20*fade*sin(tex.x*.47+sin(tex.y*.04))+sheen*.29;
    roughnessFactor=.46;
  }else if(kind>2.5&&kind<3.5){
    roughnessFactor=.24;
  }else if(kind>3.5){
    diffuseColor.rgb*=.84+.18*thread+.18*sheen+.047*sin(localPos.y*87.+4.*sin(18.*localPos.x));
    roughnessFactor=.83+.1*thread;
  }`).replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nif(kind>2.5&&kind<3.5)metalnessFactor=.52;");
}
function Part({ geometry }: { geometry: THREE.BufferGeometry }) {
  return (
    <mesh geometry={geometry} castShadow>
      <meshStandardMaterial onBeforeCompile={finishSurface} vertexColors roughness={0.69} emissive={[0.024, 0.016, 0.021]} />
    </mesh>
  );
}

export default function Character({ chess,portrait,outfit,extra,stride,drink,gesture,seat,profileSeat, leanRef, headRef, armRef, reaction }: CharacterProps) {
  const modelSeat = profileSeat ?? seat;
  const model = useMemo(() => sculpt(modelSeat,outfit,!!stride,extra), [modelSeat,outfit,stride,extra]);
 const feet=useRef<Array<THREE.Group|null>>([]);
  const sway = useRef<THREE.Group>(null);
  const nod = useRef<THREE.Group>(null);
  const left = useRef<THREE.Group>(null);
  const right = useRef<THREE.Group>(null);
  const reduced = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const glass=useRef<THREE.Group>(null);
  const sip=useRef(0);
  const victoryTime=useRef(0);
  const leftFore=useRef<THREE.Group>(null),rightFore=useRef<THREE.Group>(null);
  const chessInverse=useMemo(()=>new THREE.Matrix4(),[]);
  const chessHand=useMemo(()=>new THREE.Vector3(),[]);
  const arms=useMemo(()=>[makeArm(-1),makeArm(1)],[]);
  const acting=useRef<Acting>({t:0,amount:0,sip:0}).current;
  useFrame(({ clock }, delta) => {
    const body = sway.current,
      head = nod.current,
      a = left.current,
      b = right.current;
    if(acting.gesture!==gesture){acting.gesture=gesture;acting.t=0}
    acting.t+=delta;
    victoryTime.current = reaction === "win" ? victoryTime.current + delta : 0;
    acting.reaction=reaction;
    acting.sip=0;
    const phase=acting.t;
    acting.amount=gesture?(reduced?1:THREE.MathUtils.smoothstep(phase,0,.24)*(gesture===emotes[2]?1:1-THREE.MathUtils.smoothstep(phase,2.7,3.09))):0;
    if(leftFore.current&&rightFore.current){
      leftFore.current.quaternion.identity();rightFore.current.quaternion.identity();
    }
    if (body && head && a && b && !reduced) {
      body.rotation.y=0;
      if(gesture){
        a.rotation.set(0,0,0);b.rotation.set(0,0,0);
        head.rotation.set(0,0,0);body.rotation.set(0,0,0);body.position.y=0;
      }
      const time = clock.elapsedTime + (seat ?? 0) * 0.62;
      const beat = Math.sin(time * 8);
      const win = reaction === "win",
        loss = reaction === "lose",
        tie = reaction === "push",
        wait = reaction === "wait";
      const move = (v: number, target: number) => THREE.MathUtils.damp(v, target, 10, delta);
      // Pose JoJo : corps cambré en arrière, poitrine ouverte, tête levée vers le ciel.
      const winPose = win ? THREE.MathUtils.smoothstep(Math.sin(time * 2.4), -1, 1) : 0;
      body.rotation.z = move(body.rotation.z, win ? 0.16 * beat * (1 + winPose * 0.4) : loss ? -0.09 : 0);
      body.rotation.x = move(body.rotation.x, loss ? 0.28 : wait ? 0.14 : win ? -0.34 - 0.08 * winPose : 0);
      body.position.y = move(
        body.position.y,
        win ? 0.14 * Math.abs(beat) + 0.05 * winPose : tie ? 0.055 * (1 + Math.sin(time * 5)) : 0,
      );
      head.rotation.z = move(head.rotation.z, tie ? 0.32 : win ? -0.28 * beat : 0);
      head.rotation.x = move(head.rotation.x, loss ? 0.36 : win ? -0.42 - 0.1 * winPose : wait ? 0.07 * beat : 0);
      head.rotation.y = move(head.rotation.y, loss ? 0.24 * Math.sin(time * 6) : win ? 0.18 * Math.sin(time * 1.8) : .084*Math.sin(time*1.35));
      // Bras en V très haut, poings serrés — pose de victoire dramatique style anime.
      for (const [arm, sign] of [
        [a, -1],
        [b, 1],
      ] as const) {
        const facePalm = loss && sign === 1;
        arm.rotation.x = move(
          arm.rotation.x,
          win ? -2.55 + 0.22 * beat * sign : facePalm ? -1.92 : tie ? -0.55 : wait ? -0.24 : 0,
        );
        arm.rotation.z = move(
          arm.rotation.z,
          win ? sign * (1.05 + 0.18 * beat + 0.12 * winPose) : facePalm ? 0.48 : tie ? sign * 1.35 : 0,
        );
        arm.rotation.y = move(arm.rotation.y, win ? sign * 0.22 * winPose : facePalm ? -0.62 : tie ? sign * 0.65 : 0);
      }
    }
    if(stride){
       const step=stride.current;
       feet.current.forEach((g,i)=>{if(g)g.rotation.x=step*(i?1:-1)*.52});
       if(a&&b&&body&&reaction!=="win"){
        a.rotation.x=.58-step*.37;b.rotation.x=drink?-.2:.58+step*.37;
        body.position.y=Math.abs(step)*.055;
       }
    }
    if(body&&head&&a&&b&&!reduced){
      body.scale.y=1+.009*Math.sin(clock.elapsedTime*2.7+(seat??0));
      if(gesture&&leftFore.current&&rightFore.current){
        animateGesture(acting,body,head,(s,x,y,z)=>arms[s<0?0:1](s<0?a:b,s<0?leftFore.current!:rightFore.current!,x,y,z,acting.amount));
        if(stride&&gesture.id==="dance")feet.current.forEach((g,i)=>{if(g)g.rotation.x+=acting.amount*.46*Math.max(0,(i?1:-1)*Math.sin(phase*6))})
      }
      // Préparation, pose tenue, puis retour à la célébration normale.
      const t = victoryTime.current;
      if(t>0 && t<3.12 && !gesture && leftFore.current && rightFore.current){
        const { smoothstep, lerp } = THREE.MathUtils;
        const snap = smoothstep(t,.28,.66);
        const mix = smoothstep(t,0,.24) * (1-smoothstep(t,2.52,3.12));
        body.rotation.y=lerp(0,-.42*snap,mix);
        body.rotation.x=lerp(body.rotation.x,.16-.29*snap,mix);
        body.rotation.z=lerp(body.rotation.z,-.12+.32*snap,mix);
        body.position.y=lerp(body.position.y,-.045+.125*snap,mix);
        head.rotation.y=lerp(head.rotation.y,.43*snap,mix);
        head.rotation.x=lerp(head.rotation.x,.22-.04*snap,mix);
        head.rotation.z=lerp(head.rotation.z,-.32*snap,mix);
        arms[0]!(a,leftFore.current,-.13-.27*snap,.04+.42*snap,.33+.04*snap,mix);
        arms[1]!(b,rightFore.current,.18+.18*snap,-.12+.16*snap,.29+.39*snap,mix);
      }
      if(glass.current)glass.current.visible=!gesture;
      if(drink&&!gesture){
        sip.current+=delta;
        const raise=THREE.MathUtils.smoothstep(sip.current,0,.62)*(1-THREE.MathUtils.smoothstep(sip.current,1.35,1.98));
        acting.sip=raise;
        if(raise>0){
         b.rotation.x=-.19-.87*raise;b.rotation.y=-.63*raise;b.rotation.z=.05*raise;
         head.rotation.x=-.18*raise;head.rotation.y=.18*raise;
         if(glass.current)glass.current.rotation.x=.18+.54*raise;
        }
      }else if(!drink)sip.current=0;
    }
    if(chess && body && head && a && b && leftFore.current && rightFore.current){
      const {reach,x,z,lift,side}=chess;
      const lean = Math.max(0,z-.63)*reach;
      body.position.z=lean;
      body.rotation.set(.055+.19*reach,side*.08*reach,0);
      head.rotation.set(.19-.1*reach,chess.gaze*(1-reach)+(reduced?0:Math.sin(clock.elapsedTime*1.7)*.065+x*reach*.55),0);
      body.updateMatrix();
      const target=chessHand.set(x,1.10+lift-model.hip,z).applyMatrix4(chessInverse.copy(body.matrix).invert());
      for(const sign of [-1,1]){
        const m=side===sign?reach:0;
        arms[sign<0?0:1]!(sign<0?a:b,sign<0?leftFore.current:rightFore.current,THREE.MathUtils.lerp(sign*.31,target.x,m),THREE.MathUtils.lerp(-.056,target.y-.474,m),THREE.MathUtils.lerp(.365-lean*.75,target.z,m),1);
      }
    }
  });
  return (
    <>
      {gesture&&!portrait&&<ProjectedLabel position={[0,stride?3.29:2.52,0]} distanceFactor={10} layer={24}><div key={gesture.id} className="emote-pop" data-act={gesture.id}>{gesture.icon}</div></ProjectedLabel>}
      <Part geometry={model.waist} />
{model.feet.map((part,i)=><group position-y={model.hip} key={i} ref={g=>{feet.current[i]=g}}><Part geometry={part}/></group>)}
      {reaction === "win" && !portrait && !reduced && <VictoryAura />}
      <group ref={leanRef} position-y={model.hip}>
        <group ref={sway}>
          <Part geometry={model.chest} />
          <Collectible id={extra} reduced={reduced}/>
          <group
            ref={headRef}
            position={[0, 0.975, 0.036]}
            rotation-x={seat === undefined ? -0.13 : 0.09}
          >
            <group ref={nod} scale={seat===undefined?.93:.89}>
              <Part geometry={model.face} />
{extra==="hat"&&<group position-y={.45}>{[.44,.29,.298].map((r,i)=><mesh key={i} position-y={[0,.18,.072][i]}><cylinderGeometry args={[r,r,[.052,.36,.078][i],24]}/><meshStandardMaterial color={i===2?"#b66aff":"#19132c"}/></mesh>)}</group>}
{extra==="crown"&&<group position-y={.41}><mesh><cylinderGeometry args={[.365,.34,.15,24]}/><meshStandardMaterial color="#ffca42"/></mesh>{Array.from({length:8},(_,i)=><group key={i} rotation-y={i*Math.PI/4}><mesh position={[0,.138,.31]}><coneGeometry args={[.11,.22,6]}/><meshStandardMaterial color="#ffbf31"/></mesh><mesh position={[0,0,.355]}><octahedronGeometry args={[.054]}/><meshBasicMaterial color="#fc2451"/></mesh></group>)}</group>}
              {(reaction === "win"||gesture?.id==="dance") && outfit!=="goldtn" && <VictoryShades reduced={reduced} />}
              <Expression acting={acting} seat={modelSeat} white={<Part geometry={model.white}/>} iris={<Part geometry={model.iris}/>} brow={<Part geometry={model.brow}/>} reduced={reduced}/>
            </group>
          </group>
          <group ref={armRef} position={[-0.319, 0.474, 0]}>
            <group ref={left}>
              <Part geometry={model.left.upper} />
              <group ref={leftFore} position={model.left.elbow}><Part geometry={model.left.lower}/></group>
            </group>
          </group>
          <group position={[0.319, 0.474, 0]}>
            <group ref={right}>
              <Part geometry={model.right.upper} />
              <group ref={rightFore} position={model.right.elbow}><Part geometry={model.right.lower}/></group>
{drink&&<group ref={glass} position={[.026,-.145,.453]} rotation-x={.18}><Glass id={drink}/></group>}
            </group>
          </group>
        </group>
      </group>
    </>
  );
}

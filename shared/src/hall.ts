export const stations = [
 {id:"blackjack", title:"Blackjack", x:-3.6,z:0,front:2.55, color:"#70f3c6",icon:"♠"},
 {id:"roulette", title:"Roulette", x:3.6,z:0,front:2.55,color:"#ff907b",icon:"◉"},
 {id:"atm", title:"Distributeur", x:-7.6,z:-5.5,front:1.55,color:"#73dcff",icon:"$"},
 {id:"shop", title:"Boutique", x:0,z:-5.7,front:1.7,color:"#ffcc74",icon:"♦"},
 {id:"bar", title:"Bar", x:6.4,z:-7,front:2.4,color:"#ff97d4",icon:"✦"}
] as const;
export type Station = typeof stations[number];
export type Place = Station["id"];
export type Point = {x:number; z:number};
export function nearby(p:Point, s:Station) {return Math.hypot(p.x-s.x,p.z-s.z) <= s.front+1.1}
export function walkable(x:number,z:number){
 return Math.abs(x)<=9 && z>=-5.65 && z<=6.5 && stations.every(s=> Math.hypot(x-s.x,z-s.z)>s.front-.4)
}
export const items = [
 {id:"mint",type:"bar",name:"Menthe polaire",cost:10,color:"#66ffd3",note:"Bulles de menthe"},
 {id:"sun",type:"bar",name:"Soleil levant",cost:15,color:"#ff974f",note:"Pluie d’étincelles"},
 {id:"berry",type:"bar",name:"Nuit framboise",cost:20,color:"#ff59b8",note:"Danse disco"},
 {id:"jade",type:"skin",name:"Veste Riviera",cost:70,color:"#10bd91",note:"Satin émeraude"},
 {id:"violet",type:"skin",name:"Veste Cosmos",cost:95,color:"#9952ff",note:"Violet électrique"},
 {id:"royal",type:"skin",name:"Veste Jackpot",cost:150,color:"#ffb023",note:"Or et miel"},
 {id:"hat",type:"extra",name:"Haut-de-forme",cost:85,color:"#b18bff",note:"Feutre noir et ruban violet"},
 {id:"crown",type:"extra",name:"Couronne",cost:180,color:"#ffe39a",note:"Or et rubis"}
] as const;
export type Closet = {cash?:number; owned?:string[]; skin?:string; extra?:string; drinks?:Record<string,number>};
export type Profile = Closet & {chips:number;refillAt:number}
export type Visitor = Point & {id:string; name:string; seat:number; yaw:number; skin:string; extra:string; drink:string; until:number; table:string}


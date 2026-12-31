export const stations = [
 {id:"blackjack", title:"Blackjack", x:-3.6,z:0,front:2.55, color:"#70f3c6",icon:"♠"},
 {id:"roulette", title:"Roulette", x:3.6,z:0,front:2.55,color:"#ff907b",icon:"◉"},
 {id:"atm", title:"Distributeur", x:-7.6,z:-5.5,front:1.55,color:"#73dcff",icon:"$"},
 {id:"shop", title:"Boutique", x:0,z:-5.7,front:1.7,color:"#ffcc74",icon:"♦"},
 {id:"bar", title:"Bar", x:6.4,z:-7,front:2.4,color:"#ff97d4",icon:"✦"},
 {id:"sofa",title:"Lounge",x:-9.85,z:1.25,front:1.55,color:"#efa4ff",icon:"♧"},
 {id:"club",title:"Cabaret",x:10,z:1.25,front:1.55,color:"#ff7196",icon:"♥"},
 {id:"slots",title:"Jackpot",x:-3.67,z:-6.72,front:1.64,color:"#ffcb65",icon:"777"},
 {id:"chess1",title:"Échecs 1",x:-8.4,z:5.3,front:0.9,color:"#e8e4d8",icon:"♞"},
 {id:"chess2",title:"Échecs 2",x:8.4,z:5.3,front:0.9,color:"#e8e4d8",icon:"♞"}
] as const;
export type Station = typeof stations[number];
export type Place = Station["id"];
export type Point = {x:number; z:number};
export const lounge=stations.find(s=>s.id==="sofa")!;
export const cabaret=stations.find(s=>s.id==="club")!;
export function approach(s:Station, offset=0, depth=s.front+.35):Point {
 if(s.id==="sofa")return {x:s.x+depth,z:s.z-offset};
 if(s.id==="club")return {x:s.x-depth,z:s.z+offset};
 return {x:s.x+offset,z:s.z+depth};
}
export function nearby(p:Point, s:Station) {
 if(s.id==="sofa")return Math.abs(p.z-s.z)<=2.65&&p.x-s.x<=2.45;
 return Math.hypot(p.x-s.x,p.z-s.z) <= s.front+1.1}
// Au milieu de l'allée, les deux zones de jeu se chevauchent légèrement.
export function nearestStation(p: Point): Station | undefined {
  let closest: Station | undefined;
  let distance = Infinity;
  for (const s of stations) {
    const d = Math.hypot(p.x - s.x, p.z - s.z);
    if (nearby(p, s) && d < distance) {
      closest = s;
      distance = d;
    }
  }
  return closest;
}
export function walkable(x:number,z:number){
 return !(Math.abs(z-lounge.z)<2.86 && x<lounge.x+1.04) && !(Math.abs(z-cabaret.z)<1.72 && x>cabaret.x-1.08) && !(Math.abs(x)<2.02&&z< -4.74) && Math.abs(x)<=9 && z>=-5.65 && z<=6.5 && stations.every(s=> Math.hypot(x-s.x,z-s.z)>s.front-.4)
}
export const items = [
 {id:"mint",type:"bar",name:"Menthe polaire",cost:10,color:"#66ffd3",note:"Bulles de menthe"},
 {id:"sun",type:"bar",name:"Soleil levant",cost:15,color:"#ff974f",note:"Pluie d’étincelles"},
 {id:"berry",type:"bar",name:"Nuit framboise",cost:20,color:"#ff59b8",note:"Danse disco"},
 {id:"lagoon",type:"bar",name:"Lagon givré",cost:15,color:"#50ceff",note:"Flocons en orbite"},
 {id:"moon",type:"bar",name:"Lune violette",cost:25,color:"#ba92ff",note:"Anneaux cosmiques"},
 {id:"heart",type:"bar",name:"Cupidon",cost:20,color:"#ff395e",note:"Nuage de cœurs"},
 {id:"goldtn",type:"skin",name:"Lacoste TN · Or",cost:240,color:"#eb9b21",note:"Survêt, chaîne et TN dorées"},
 {id:"jade",type:"skin",name:"Capitaine Riviera",cost:70,color:"#10bd91",note:"Casquette marine et caban"},
 {id:"violet",type:"skin",name:"Pilote Cosmos",cost:95,color:"#9952ff",note:"Visière et réacteurs néon"},
 {id:"royal",type:"skin",name:"Prince Jackpot",cost:150,color:"#ffb023",note:"Cape rubis et hermine"},
 {id:"hat",type:"extra",name:"Haut-de-forme",cost:85,color:"#b18bff",note:"Feutre noir et ruban violet"},
 {id:"crown",type:"extra",name:"Couronne",cost:180,color:"#ffe39a",note:"Or et rubis"}
] as const;
export type Closet = {cash?:number; owned?:string[]; skin?:string; extra?:string; drinks?:Record<string,number>};
export type Profile = Closet & {chips:number;refillAt:number}
export type Visitor = Point & {id:string; name:string; seat:number; yaw:number; skin:string; extra:string; drink:string; until:number; table:string;chess?:{white:boolean;board:string;from:number;to:number};sofa?:number; rank?:FameRank; solo?:boolean;party?:boolean; club?:boolean; tip?:{at:number;amount:number}}
export const tipAmounts=[5,20,50] as const;
export const FAME_THRESHOLD = 3_000;
export type FameRank="Fame"|"Broke"|"";
export function rankOf(profile:Profile):FameRank{
 const total=profile.chips+(profile.cash??0);
 return total>=FAME_THRESHOLD?"Fame":total<100?"Broke":"";
}
export const emotes = [
 {id:"wave", label:"Salut !", icon:"👋"},
 {id:"laugh", label:"Mort de rire", icon:"😂"},
 {id:"dance", label:"Disco",icon:"🕺"},
 {id:"oops", label:"La honte",icon:"🤦"},
 {id:"love",label:"Bisous",icon:"💘"},
 {id:"shrug",label:"Même pas mal",icon:"🤷"},
 {id:"clap",label:"Bravo !",icon:"👏"},
 {id:"shock",label:"Choqué",icon:"😱"},
 {id:"rage",label:"En rage",icon:"😤"},
 {id:"cry",label:"En larmes",icon:"😭"},
 {id:"flex",label:"Trop fort",icon:"💪"},
 {id:"dab",label:"Dab",icon:"😎"}
] as const;
export type Emote = typeof emotes[number];
export const sofaSeats = [0,-1,1,-2,2] as const;
export function sofaPosition(index:number){
 return approach(lounge,(sofaSeats[index]??0)*.94,.44);
}

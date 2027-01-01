import { DEFAULT_CONFIG } from "./config";
import type { CasinoGame } from "./roulette";

export const VIP_BLACKJACK_MIN = 300;
export const VIP_ROULETTE_MIN = 300;

export const hallBounds = { halfWidth:14, back:-9.5, entrance:10.5, radius:24 } as const;

export const stations = [
 {id:"blackjack", game:"blackjack", number:1, minBet:DEFAULT_CONFIG.minBet, title:"Blackjack", x:-5,z:3,front:2.55, color:"#70f3c6",icon:"♠"},
 {id:"roulette", game:"roulette", number:1, minBet:1, title:"Roulette", x:5,z:3,front:2.55,color:"#ff907b",icon:"◉"},
 {id:"blackjackVip", game:"blackjack", number:2, minBet:VIP_BLACKJACK_MIN, title:"Blackjack VIP", x:-8,z:-4,front:2.05,color:"#ffd580",icon:"♛"},
 {id:"rouletteVip", game:"roulette", number:2, minBet:VIP_ROULETTE_MIN, title:"Roulette VIP", x:8,z:-4,front:2.05,color:"#ffd580",icon:"♛"},
 {id:"atm", title:"Distributeur", x:-12,z:-10.5,front:1.55,color:"#73dcff",icon:"$"},
 {id:"shop", title:"Boutique", x:0,z:-10.5,front:1.7,color:"#ffcc74",icon:"♦"},
 {id:"bar", title:"Bar", x:9,z:-11,front:2.4,color:"#ff97d4",icon:"✦"},
 {id:"sofa",title:"Lounge",x:-14.6,z:1,front:1.55,color:"#efa4ff",icon:"♧"},
 {id:"club",title:"Cabaret",x:14.6,z:1,front:1.55,color:"#ff7196",icon:"♥"},
 {id:"slots",title:"Jackpot",x:-6,z:-10.5,front:1.64,color:"#ffcb65",icon:"777"},
 {id:"chess1",title:"Échecs 1",x:-11,z:8.25,front:1.55,color:"#e8e4d8",icon:"♞"},
 {id:"chess2",title:"Échecs 2",x:11,z:8.25,front:1.55,color:"#e8e4d8",icon:"♞"}
] as const;
export type Station = typeof stations[number];
export type TableStation = Extract<Station, { game: CasinoGame }>;
export const tableStations = stations.filter((station): station is TableStation => "game" in station);
export type Place = Station["id"];
export type Point = {x:number; z:number};
export const lounge=stations.find(s=>s.id==="sofa")!;
export const cabaret=stations.find(s=>s.id==="club")!;
export const shopStation=stations.find(s=>s.id==="shop")!;
export const barStation=stations.find(s=>s.id==="bar")!;
export const atmStation=stations.find(s=>s.id==="atm")!;
export const chessStations=stations.filter(s=>s.id==="chess1" || s.id==="chess2");

export function hallSpawn(seat:number):Point{
  return {x:[0,-1.4,1.4,-2.8,2.8,-4.2,4.2][seat%7]!,z:[8.5,7.2,9.8][Math.floor(seat/7)%3]!};
}
export function approach(s:Station, offset=0, depth=s.front+.35):Point {
 if(s.id==="sofa")return {x:s.x+depth,z:s.z-offset};
 if(s.id==="club")return {x:s.x-depth,z:s.z+offset};
 return {x:s.x+offset,z:s.z+depth};
}
export function nearby(p:Point, s:Station) {
 if(s.id==="sofa")return Math.abs(p.z-s.z)<=2.65&&p.x-s.x<=2.45;
 if("game" in s && s.number===2 && (p.z<s.z || Math.abs(p.x-s.x)>1.2))return false;
 return Math.hypot(p.x-s.x,p.z-s.z) <= s.front+1.1}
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
 if(Math.abs(x)>hallBounds.halfWidth || z<hallBounds.back || z>hallBounds.entrance)return false;
 if(Math.abs(z-lounge.z)<2.86 && x<lounge.x+1.04)return false;
 if(Math.abs(z-cabaret.z)<1.72 && x>cabaret.x-1.08)return false;
 if(Math.abs(x-shopStation.x)<2.12 && z<shopStation.z+1.1)return false;
 for(const station of stations){
   const dx=x-station.x, dz=z-station.z;
   if(dx*dx+dz*dz<=(station.front-.4)**2)return false;
   if((station.id==="chess1"||station.id==="chess2") && Math.abs(dx)<.77 && Math.abs(dz)<1.65)return false;
   if("game" in station){
     const vip=station.number===2;
     const dealerX=vip?-.95*Math.sign(station.x):0;
     if((dx-dealerX)**2+(dz+(vip?1.6:2.15))**2<.75**2)return false;
   }
 }
 return true;
}
export const atelier = [
 {id:"straw",type:"extra",name:"Canotier des alizés",cost:1550,color:"#edb858",note:"Paille tressée, ruban lagon et broche solaire",collection:"sea"},
 {id:"corsair",type:"skin",name:"Corsaire carmin",cost:3200,color:"#b52d45",note:"Manteau brodé, parements crème et ceinture marine",collection:"sea"},
 {id:"anchor",type:"extra",name:"Ancre de minuit",cost:2450,color:"#80cfdf",note:"Grande ancre portée dans le dos",collection:"sea"},
 {id:"admiral",type:"skin",name:"Amiral de nacre",cost:6800,color:"#254477",note:"Épaulettes à franges et double rang de boutons",collection:"sea"},
 {id:"chest",type:"extra",name:"Trésor des abysses",cost:4200,color:"#ec983a",note:"Coffre marin en sac à dos",collection:"sea"},
 {id:"fox",type:"extra",name:"Renard des lanternes",cost:2100,color:"#ffc6ad",note:"Masque de porcelaine et pointes vermillon",collection:"mist"},
 {id:"tide",type:"skin",name:"Haori des marées",cost:4600,color:"#17636e",note:"Pans indigo, écailles turquoise et obi doré",collection:"mist"},
 {id:"katana",type:"extra",name:"Katana du givre",cost:5600,color:"#97dcff",note:"Lame courbe en bandoulière",collection:"mist"},
 {id:"crescent",type:"extra",name:"Croissant impérial",cost:3100,color:"#efbd56",note:"Diadème de lune et jade",collection:"mist"},
 {id:"ember",type:"skin",name:"Haori du couchant",cost:7900,color:"#922342",note:"Dégradé de braises et col croisé",collection:"mist"},
 {id:"glasses",type:"extra",name:"Lunettes disco",cost:1250,color:"#e984ed",note:"Verres framboise sertis de laiton",collection:"velvet"},
 {id:"neoncoat",type:"skin",name:"Prince électrique",cost:5100,color:"#6e37a8",note:"Col haut, chevrons et chaîne dorée",collection:"velvet"},
 {id:"beret",type:"extra",name:"Béret de minuit",cost:1950,color:"#ff729c",note:"Velours rose et insigne étoilé",collection:"velvet"},
 {id:"domino",type:"skin",name:"Dandy des étoiles",cost:8800,color:"#232237",note:"Revers ivoire et constellations d’or",collection:"velvet"},
 {id:"monk",type:"extra",name:"Gardien solaire",cost:14500,color:"#ffe593",note:"Esprit flottant aux trois médaillons",collection:"velvet"},
 {id:"halo",type:"extra",name:"Orbite polaire",cost:2800,color:"#64edff",note:"Anneaux lumineux et satellites de glace",collection:"nova"},
 {id:"dojo",type:"skin",name:"Disciple du zénith",cost:3800,color:"#d56d23",note:"Tunique safran, baudrier et ceinture nouée",collection:"nova"},
 {id:"flare",type:"extra",name:"Crinière de plasma",cost:6200,color:"#ffcb63",note:"Mèches sculptées dorées et ambrées",collection:"nova"},
 {id:"cosmos",type:"skin",name:"Sentinelle astrale",cost:9900,color:"#263892",note:"Plastron nacré et épaules articulées",collection:"nova"},
 {id:"dragon",type:"extra",name:"Dragon des comètes",cost:18000,color:"#92f0bf",note:"Petit dragon animé qui te suit partout",collection:"nova"}
] as const;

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
 {id:"crown",type:"extra",name:"Couronne",cost:180,color:"#ffe39a",note:"Or et rubis"},
 ...atelier
] as const;
export type Closet = {wins?:number;losses?:number;draws?:number;cash?:number; owned?:string[]; skin?:string; extra?:string; drinks?:Record<string,number>};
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

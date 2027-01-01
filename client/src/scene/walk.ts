import {approach,walkable,type Station,type Point} from "@blackjack/shared";

export type Controls={
 keys:Set<string>;
 stick:Point;
 path:Point[];
 stopped:boolean;
 position:Point;
 yaw:number;
 target:Station|null;
 interactOnArrival?:boolean;
 destination:Point|null;
};

export function clearLine(a:Point,b:Point){
 const n=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)*12);
 for(let i=1;i<=n;i++)if(!walkable(a.x+(b.x-a.x)*i/n,a.z+(b.z-a.z)*i/n))return false;
 return true
}

function grid(point:Point):Point{
 return {x:Math.round(point.x*2)/2,z:Math.round(point.z*2)/2};
}

function findRoute(start:Point,end:Point):Point[]{
 if(!walkable(end.x,end.z))return [];
 const queue=[{p:start,steps:[] as Point[]}];
 const seen=new Set<string>([`${grid(start).x},${grid(start).z}`]);
 for(let i=0;i<queue.length;i++){
  const {p,steps}=queue[i]!;
  if(clearLine(p,end))return [...steps,end];
  for(const dx of [-.5,0,.5])for(const dz of [-.5,0,.5]){
   const q={x:Math.round(p.x*2)/2+dx,z:Math.round(p.z*2)/2+dz};
   const key=q.x+","+q.z;
   if(!seen.has(key)&&clearLine(p,q)){seen.add(key);queue.push({p:q,steps:[...steps,q]})}
  }
 }
 return [];
}

// Grille de 50 cm, puis raccourcis à vue directe entre les points.
export function route(start:Point,s:Station){
 return findRoute(start,grid(approach(s)));
}

/** Convertit un clic au sol en route vers le point praticable le plus proche. */
export function routeTo(start:Point,destination:Point):Point[]{
 const requested=grid(destination);
 const candidates=new Map<string,Point>();
 const add=(point:Point)=>{
  const candidate=grid(point);
  if(walkable(candidate.x,candidate.z))candidates.set(candidate.x+","+candidate.z,candidate);
 };
 add(requested);
 for(let radius=1;radius<=6;radius++){
  for(let dx=-radius;dx<=radius;dx++)for(let dz=-radius;dz<=radius;dz++){
   if(Math.max(Math.abs(dx),Math.abs(dz))!==radius)continue;
   add({x:requested.x+dx*.5,z:requested.z+dz*.5});
  }
 }
 const distance=(a:Point,b:Point)=>(a.x-b.x)**2+(a.z-b.z)**2;
 const nearest=[...candidates.values()].sort((a,b)=>
  distance(a,destination)-distance(b,destination)||
  distance(a,start)-distance(b,start)||a.x-b.x||a.z-b.z
 );
 for(const candidate of nearest){
  const path=findRoute(start,candidate);
  if(path.length)return path;
 }
 return [];
}

import {walkable,type Station,type Point} from "@blackjack/shared";
export type Controls={keys:Set<string>; stick:Point; path:Point[]; stopped:boolean; position:Point; yaw:number; target:Station|null};
export function clearLine(a:Point,b:Point){
 const n=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)*12);
 for(let i=1;i<=n;i++)if(!walkable(a.x+(b.x-a.x)*i/n,a.z+(b.z-a.z)*i/n))return false;
 return true
}
// Grille de 50 cm, puis raccourcis à vue directe entre les points.
export function route(start:Point,s:Station){
 const end={x:Math.round(s.x*2)/2,z:Math.round((s.z+s.front+.35)*2)/2};
 const queue=[{p:start,steps:[] as Point[]}];
 const seen=new Set<string>();
 for(let i=0;i<queue.length;i++){
   const {p,steps}=queue[i];
   if(clearLine(p,end))return [...steps,end];
   for(const dx of [-.5,0,.5])for(const dz of [-.5,0,.5]){
     const q={x:Math.round(p.x*2)/2+dx,z:Math.round(p.z*2)/2+dz};
     const key=q.x+","+q.z;
     if(!seen.has(key)&&clearLine(p,q)){seen.add(key);queue.push({p:q,steps:[...steps,q]})}
   }
 }
 return [];
}

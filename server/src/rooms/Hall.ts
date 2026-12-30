import {Room, matchMaker,type Client} from "colyseus";
import {stations,nearby,walkable,type Visitor,type CasinoGame} from "@blackjack/shared";
import {wallets} from "../game/wallet";

export class Hall extends Room {
 maxClients=5;
 private people=new Map<string,Visitor>();
 private keys=new Map<string,string>();
 private tables=new Map<CasinoGame,Promise<string>>();
 private dirty=false;
 private async table(game:CasinoGame){
   const existing=await this.tables.get(game);
   if(existing && await matchMaker.getRoomById(existing))return existing;
   if(!existing ? !this.tables.has(game) : (await this.tables.get(game))===existing){
     const pending=matchMaker.createRoom(game,{}).then(r=>r.roomId);
     this.tables.set(game,pending);
     pending.catch(()=>{if(this.tables.get(game)===pending)this.tables.delete(game)});
   }
   return this.tables.get(game)!;
 }
 onCreate(){
  this.clock.setInterval(()=>{if(this.dirty){this.broadcast("people",[...this.people.values()]);this.dirty=false}},65);
  this.onMessage("sync",c=>this.sync(c));
  this.onMessage("move",(c,data)=>{
    const p=this.people.get(c.sessionId);
    if(!p||p.table||!data||![data.x,data.z,data.yaw].every(Number.isFinite)||!walkable(data.x,data.z))return;
    Object.assign(p,{x:data.x,z:data.z,yaw:data.yaw});this.dirty=true;
  });
  this.onMessage("visit",async(c,game)=>{
   const p=this.people.get(c.sessionId);
   if(!p||p.table||(game!=="blackjack"&&game!=="roulette")||!stations.some(s=>s.id===game&&nearby(p,s)))return;
   p.table=game;this.dirty=true;
   try{c.send("joinTable",await this.table(game))}catch{p.table="";this.dirty=true;c.send("notice","Table indisponible")}
  });
  this.onMessage("back",c=>{const p=this.people.get(c.sessionId);if(p){p.table="";this.sync(c)}});
  this.onMessage("trade",(c,d)=>{
   const p=this.people.get(c.sessionId);
   if(!p||p.table||!d)return;
   try{
    if(d.action==="drink"&&p.until>Date.now())throw Error("Finis ton verre avant le suivant !");
    const station=stations.find(s=>s.id===d.place&&nearby(p,s));
    const profile=wallets.transact(this.keys.get(c.sessionId)!,station?.id??"",d.action,d.value);
    p.skin=profile.skin??"";p.extra=profile.extra??"";
    if(d.action==="drink"){p.drink=d.value;p.until=Date.now()+12000}
    c.send("profile",profile);c.send("success",d.action);this.dirty=true;
   }catch(e){c.send("notice",e instanceof Error?e.message:"Opération impossible")}
  });
 }
 private sync(c:Client){
   const key=this.keys.get(c.sessionId);
   if(key){c.send("profile",wallets.read(key));this.dirty=true}
 }
 onJoin(c:Client,o:{name:string;wallet:string}){
  if([...this.keys.values()].includes(o.wallet))throw Error("Ce profil est déjà dans ce salon.");
  const profile=wallets.read(o.wallet);
  let seat=0;while([...this.people.values()].some(p=>p.seat===seat))seat++;
  this.keys.set(c.sessionId,o.wallet);
  this.people.set(c.sessionId,{id:c.sessionId,name:String(o.name).trim().slice(0,20)||"Invité",seat,x:[0,-1.2,1.2,-2.4,2.4][seat]!,z:5.5,yaw:Math.PI,skin:profile.skin??"",extra:profile.extra??"",drink:"",until:0,table:""});
  this.dirty=true;
 }
 onLeave(c:Client){this.keys.delete(c.sessionId);this.people.delete(c.sessionId);this.dirty=true}
}

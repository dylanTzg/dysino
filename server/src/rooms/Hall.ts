import {authorizeSeat,admit,forget,privateRoom,internal,issue} from "../access";
import {Party} from "../game/party";
import {installEmotes} from "./emotes";
import {Room, matchMaker,type Client} from "colyseus";
import {DEFAULT_CONFIG,rankOf,hallSpawn,sofaSeats,stations,tableStations,nearby,walkable,type Visitor,type CasinoGame} from "@blackjack/shared";
import {wallets} from "../game/wallet";

export class Hall extends Room {
  static onAuth = authorizeSeat;
  maxMessagesPerSecond = 100;
 autoDispose=false;
 private people=new Map<string,Visitor>();
 private keys=new Map<string,string>();
 private tables=new Map<string,Promise<string>>();
 private pendingVisits=new Map<string,Promise<string>>();
 private dirty=false;
 private spinning=new Map<string,number>();
 private party=new Party((id,amount)=>{
   const key=this.keys.get(id);
   if(!key)return false;
   try{wallets.arcade(key,amount);const c=this.clients.getById(id);if(c)this.sync(c);return true}
   catch{this.clients.getById(id)?.send("notice","Récompense non créditée.");return false}
 });
 syncChess(visitor:string){
   const client=this.clients.getById(visitor);
   if(client)this.sync(client);
 }
 updateChess(station:string,visitor:string,white:boolean,board:string,from:number,to:number){
   const p=this.people.get(visitor);
   if(p && p.table===station && (station==="chess1"||station==="chess2")){
     p.chess={white,board,from,to};
     this.dirty=true;
   }
 }
 private leaveParty(p:Visitor){
   if(!p.party)return;
   this.party.leave(p.id);delete p.party;this.dirty=true;
 }
 private publishParty(){
   for(const p of this.party.humans)this.clients.getById(p.id)?.send("party",this.party.view(p.id))
 }
 private async table(game:CasinoGame|"chess1"|"chess2",number=1){
   const key=game+number;
   const cached=this.tables.get(key);
   if(cached){
     const id=await cached;
     if(await matchMaker.getRoomById(id))return id;
     // Un autre joueur a pu recréer cette table pendant la vérification.
     const replacement=this.tables.get(key);
     if(replacement&&replacement!==cached)return replacement;
   }
   const pending=(game==="chess1"||game==="chess2" ? matchMaker.createRoom("chess",{internal,station:game,hall:this.roomId}) : matchMaker.createRoom(game,{internal,number})).then(r=>r.roomId);
   this.tables.set(key,pending);
   pending.catch(()=>{if(this.tables.get(key)===pending)this.tables.delete(key)});
   return pending;
 }
 onCreate(options:{internal?:string}){
    privateRoom(options);
  installEmotes(this);
  // Deux pas fixes par image réseau. Aucun client ne décide des positions ou gains.
  this.clock.setInterval(()=>{
    if(["lobby","done"].includes(this.party.s.phase))return;
    this.party.tick();this.party.tick();this.publishParty()
  },1000/15);
  this.onMessage("party",(c,d)=>{
   const p=this.people.get(c.sessionId);
   if(!p||p.table||p.club||!d)return;
   if(d.type==="join"&&!p.party){
    if(!this.party.join(p)){c.send("notice",this.party.s.phase==="lobby"?"Party est complet.":"Partie en cours. Attends la prochaine !");return}
    delete p.sofa;p.party=true;this.dirty=true;
   }else if(d.type==="leave"){
    this.leaveParty(p);c.send("party",null)
   }else if(p.party)this.party.command(p.id,d);
   if(d.type!=="input")this.publishParty()
  });
  this.onMessage("spin",(c,value)=>{
    const p=this.people.get(c.sessionId);
    if(!p||p.table||p.party||p.club||p.sofa!==undefined||!nearby(p,stations.find(s=>s.id==="slots")!)){c.send("slotError","Approche-toi de la machine.");return}
    if((this.spinning.get(p.id)??0)>Date.now()){c.send("slotError","Les rouleaux tournent encore.");return}
    try{
     const {result,profile}=wallets.spin(this.keys.get(p.id)!,value);
     this.spinning.set(p.id,Date.now()+1900);
     p.rank=rankOf(profile);this.dirty=true;
     c.send("spin",result);c.send("profile",profile)
    }catch(e){c.send("slotError",e instanceof Error?e.message:"Tirage indisponible.")}
  });
  this.clock.setInterval(()=>{if(this.dirty){this.broadcast("people",[...this.people.values()]);this.dirty=false}},65);
  this.onMessage("sync",c=>this.sync(c));
  this.onMessage("solo",(c,value:unknown)=>{
    const p=this.people.get(c.sessionId);
    if(!p||typeof value!=="boolean")return;
    p.solo=value;this.dirty=true;
  });
  this.onMessage("club",(c,enter:unknown)=>{
    const p=this.people.get(c.sessionId);
    if(!p||p.party||p.table||p.sofa!==undefined||typeof enter!=="boolean")return;
    if(enter&&!nearby(p,stations.find(s=>s.id==="club")!)){c.send("notice","Approche-toi du cabaret.");return}
    p.club=enter;this.dirty=true;
  });
  this.onMessage("sit",(c,sit:unknown)=>{
    const p=this.people.get(c.sessionId);
    if(!p||p.party||p.table||p.club||typeof sit!=="boolean")return;
    if(!sit){delete p.sofa;this.dirty=true;return}
    if(p.sofa!==undefined)return;
    if(!nearby(p,stations.find(s=>s.id==="sofa")!)){c.send("notice","Approche-toi de la banquette.");return}
    const free=sofaSeats.findIndex((_,i)=>![...this.people.values()].some(v=>v.sofa===i));
    if(free<0){c.send("notice","Toutes les places sont prises.");return}
    p.sofa=free;this.dirty=true;
  });
  this.onMessage("move",(c,data)=>{
    const p=this.people.get(c.sessionId);
    if(!p||p.party||p.table||p.club||p.sofa!==undefined||!data||![data.x,data.z,data.yaw].every(Number.isFinite)||!walkable(data.x,data.z))return;
    Object.assign(p,{x:data.x,z:data.z,yaw:data.yaw});this.dirty=true;
  });
  this.onMessage("visit",async(c,data)=>{
   const game=data?.game, number=data?.number===2?2:1, watch=data?.watch===true;
   const p=this.people.get(c.sessionId);
   if(!p||this.pendingVisits.has(c.sessionId))return;
   if(p.party||p.club||p.table||p.sofa!==undefined){
    c.send("visitError","Retour au salon en cours. Réessaie avec E.");
    return;
   }
   const station = game==="chess1"||game==="chess2"
     ? stations.find(s=>s.id===game)
     : tableStations.find(s=>s.game===game&&s.number===number);
   if(!station||!nearby(p,station)){
    c.send("visitError","Approche-toi de la table et réessaie avec E.");
    return;
   }
   // Les tables d'échecs ont leur propre room par station (2 joueurs max).
   if(game==="chess1"||game==="chess2"){
     if([...this.people.values()].filter(v=>v.table===game).length>=2){
       c.send("visitError","Les deux fauteuils sont occupés.");
       return;
     }
     p.table=game;this.dirty=true;
     const request=this.table(game);
     this.pendingVisits.set(c.sessionId,request);
     try{
       const id=await request;
       if(this.pendingVisits.get(c.sessionId)===request)c.send("joinChess",issue(id,{name:p.name,wallet:this.keys.get(c.sessionId)!,visitor:c.sessionId}));
     }catch{
       if(this.pendingVisits.get(c.sessionId)!==request)return;
       p.table="";this.dirty=true;c.send("visitError","Table d’échecs indisponible. Réessaie avec E.");
     }finally{
       if(this.pendingVisits.get(c.sessionId)===request)this.pendingVisits.delete(c.sessionId);
     }
     return;
   }
   if(game==="blackjack"&&!watch&&[...this.people.values()].filter(v=>v.table===game+number).length>=DEFAULT_CONFIG.maxPlayers){
     c.send("visitError","Table complète. Choisis l’autre table ou regarde la partie.");
     return;
   }
   p.table=game+number+(watch?"-watch":"");this.dirty=true;
   const request=this.table(game,number);
   this.pendingVisits.set(c.sessionId,request);
   try{
    const id=await request;
    if(this.pendingVisits.get(c.sessionId)===request)c.send("joinTable",{...issue(id,{name:p.name,wallet:this.keys.get(c.sessionId)!,watch}),watch,number});
   }catch{
    if(this.pendingVisits.get(c.sessionId)!==request)return;
    p.table="";this.dirty=true;c.send("visitError","Table indisponible. Réessaie avec E.");
   }finally{
    if(this.pendingVisits.get(c.sessionId)===request)this.pendingVisits.delete(c.sessionId);
   }
  });
  this.onMessage("back",c=>{
   this.pendingVisits.delete(c.sessionId);
   const p=this.people.get(c.sessionId);if(p){p.table="";delete p.chess;this.sync(c)}
  });
  this.onMessage("trade",(c,d)=>{
   const p=this.people.get(c.sessionId);
   if(!p||p.party||p.table||!d)return;
   try{
    if(p.sofa!==undefined&&d.action!=="drink"&&d.action!=="equip")throw Error("Lève-toi pour acheter.");
    if(d.action==="drink"&&p.until>Date.now())throw Error("Finis ton verre avant le suivant !");
    if(!!p.club!==(d.action==="tip"))throw Error("Entre dans le cabaret pour donner un pourboire.");
    if(d.action==="tip"&&p.tip&&Date.now()-p.tip.at<850)return;
    const station=stations.find(s=>s.id===d.place&&nearby(p,s));
    const profile=wallets.transact(this.keys.get(c.sessionId)!,station?.id??"",d.action,d.value);
    p.rank=rankOf(profile);
    if(d.action==="tip"){
      const tip=p.tip={at:Date.now(),amount:d.value};
      this.clock.setTimeout(()=>{if(p.tip===tip){delete p.tip;this.dirty=true}},3100);
    }
    p.skin=profile.skin??"";p.extra=profile.extra??"";
    if(d.action==="drink"){p.drink=d.value;p.until=Date.now()+12000}
    c.send("profile",profile);c.send("success",d.action);this.dirty=true;
   }catch(e){c.send("notice",e instanceof Error?e.message:"Opération impossible")}
  });
  this.onMessage("transfer",(c,d:unknown)=>{
   const sender=this.people.get(c.sessionId);
   if(!sender||sender.table){c.send("transferError","Quitte la table avant de transférer des jetons.");return}
   if(!d||typeof d!=="object"){c.send("transferError","Transfert invalide.");return}
   const {to,amount}=d as {to?:unknown;amount?:unknown};
   if(typeof to!=="string"||typeof amount!=="number"){c.send("transferError","Transfert invalide.");return}
   const recipient=this.people.get(to);
   const fromKey=this.keys.get(c.sessionId);
   const toKey=this.keys.get(to);
   if(!recipient||!fromKey||!toKey||to===c.sessionId||recipient.table){
    c.send("transferError","Ce destinataire n’est pas disponible dans le salon.");return
   }
   try{
    const result=wallets.transfer(fromKey,toKey,amount);
    sender.rank=rankOf(result.sender);recipient.rank=rankOf(result.recipient);this.dirty=true;
    c.send("profile",result.sender);
    c.send("success","transfer");
    c.send("notice",`${amount} jetons envoyés à ${recipient.name}.`);
    const target=this.clients.getById(to);
    target?.send("profile",result.recipient);
    target?.send("success","transferReceived");
    target?.send("notice",`${sender.name} vous a envoyé ${amount} jetons.`);
   }catch(e){c.send("transferError",e instanceof Error?e.message:"Transfert impossible")}
  });
 }
 private sync(c:Client){
   const key=this.keys.get(c.sessionId);
   if(key){
    const profile=wallets.read(key);
    const p=this.people.get(c.sessionId);
    if(p)p.rank=rankOf(profile);
    c.send("profile",profile);this.dirty=true
   }
 }
 onJoin(c:Client,options:{ticket?:string}){
  const o=admit(this.roomId,c,options);
  if([...this.keys.values()].includes(o.wallet))throw Error("Ce profil est déjà dans ce salon.");
  const profile=wallets.read(o.wallet);
  let seat=0;while([...this.people.values()].some(p=>p.seat===seat))seat++;
  this.keys.set(c.sessionId,o.wallet);
  this.people.set(c.sessionId,{id:c.sessionId,name:String(o.name).trim().slice(0,20)||"Invité",seat,rank:rankOf(profile),...hallSpawn(seat),yaw:Math.PI,skin:profile.skin??"",extra:profile.extra??"",drink:"",until:0,table:""});
  this.dirty=true;
 }
 onLeave(c:Client){
    forget(c);const p=this.people.get(c.sessionId);if(p)this.leaveParty(p);this.spinning.delete(c.sessionId);this.publishParty();this.pendingVisits.delete(c.sessionId);this.keys.delete(c.sessionId);this.people.delete(c.sessionId);this.dirty=true}
}

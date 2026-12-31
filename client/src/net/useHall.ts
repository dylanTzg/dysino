import {useEffect,useRef,useState} from "react";
import type {Room} from "@colyseus/sdk";
import {type PartyState,type Visitor,type Profile,type Station} from "@blackjack/shared";
import {gameClient,guestKey, loadReconnectInfo} from "./client";
import {sfx} from "./sfx";
import type {GameRoom} from "./useGameRoom";

export function useHall(game:GameRoom){
 const [room,setRoom]=useState<Room>();
 const [party,setParty]=useState<PartyState|null>(null);
 const [people,setPeople]=useState<Visitor[]>([]);
 const [profile,setProfile]=useState<Profile>();
 const [busy,setBusy]=useState(false);
 const [busyMessage,setBusyMessage]=useState("Installation à la table…");
 const [error,setError]=useState<string|null>(null);
 const [transferCount,setTransferCount]=useState(0);
 const transferring=useRef(false);
 const [notice,setNotice]=useState("");
 const [chessRoomId,setChessRoomId]=useState<string|null>(null);
 const timer=useRef<number>(0);
 const current=useRef<Room|null>(null);
 const atTable=useRef(false);
 const visitTimer=useRef<number|undefined>(undefined);
 function finishVisit(){
   clearTimeout(visitTimer.current);
   visitTimer.current=undefined;
   setBusy(false);
 }
 function tell(msg:string){setNotice(msg);clearTimeout(timer.current);timer.current=window.setTimeout(()=>setNotice(""),3000)}
 function exit(){
   atTable.current=false;transferring.current=false;finishVisit();
   const old=current.current;current.current=null;
   if(old)void old.leave();
   setRoom(undefined);setParty(null);setPeople([]);setProfile(undefined);setBusy(false);setBusyMessage("Installation à la table…");setNotice("");setChessRoomId(null);
   sessionStorage.removeItem("dysino.hall");
   history.replaceState(null,"",location.pathname);
 }
 async function enter(name:string,code?:string){
   setError(null);setBusyMessage("Installation à la table…");setBusy(true);
   try{
    const options={name,wallet:guestKey};
    const c=code?await gameClient.joinById(code,options):await gameClient.create("hall",options);
    if(c.name!=="hall"){void c.leave();throw Error("Utilise le code du salon.")}
    current.current=c;
    // Les horloges des invités et du serveur peuvent être décalées.
    const tips=new Map<string,{server:number;local:number}>();
    c.onMessage("people",(list:Visitor[])=>{
      for(const v of list){
        if(!v.tip)continue;
        const old=tips.get(v.id);
        const local=old?.server===v.tip.at?old.local:Date.now();
        tips.set(v.id,{server:v.tip.at,local});
        v.tip.at=local;
      }
      setPeople(list);
    });
    c.onMessage("party",(state:PartyState|null)=>{if(current.current===c)setParty(state)});
    c.onMessage("profile",(p:Profile)=>{
      if(current.current===c && !atTable.current)setProfile(p);
    });
    c.onMessage("notice",(t:string)=>{tell(t);if(!visitTimer.current&&!transferring.current)setBusy(false)});
    c.onMessage("visitError",(msg:string)=>{
      if(current.current!==c||!visitTimer.current)return;
      finishVisit();c.send("back");tell(msg);
    });
    c.onMessage("transferError",(msg:string)=>{
      if(current.current!==c)return;
      transferring.current=false;setBusy(false);tell(msg);
    });
    c.onMessage("success",(action:string)=>{
      if(current.current!==c)return;
      if(action==="transfer"){
        transferring.current=false;setTransferCount(n=>n+1);
      }
      sfx.chip();
      if(!visitTimer.current&&!transferring.current)setBusy(false);
      tell(({withdraw:"Retrait effectué",deposit:"Dépôt effectué",buy:"Achat ajouté au sac",equip:"Tenue mise à jour",drink:"Santé !",transfer:"Transfert effectué",transferReceived:"Jetons reçus"} as Record<string,string>)[action]??"")});
    c.onMessage("joinTable",(id:string)=>{
      if(current.current!==c||!visitTimer.current)return;
      // Le prochain solde du salon sera celui renvoyé par le serveur au retour.
      finishVisit();atTable.current=true;setProfile(undefined);game.join(id,name);
    });
    c.onMessage("joinChess",(id:string)=>{
      if(current.current!==c||!visitTimer.current)return;
      finishVisit();setChessRoomId(id);
    });
    c.onLeave(()=>{if(current.current===c){current.current=null;exit();setError("Connexion au salon interrompue.")}});
    c.send("sync");setRoom(c);
    sessionStorage.setItem("dysino.hall",JSON.stringify({name,id:c.roomId}));
   }catch(e){setError(e instanceof Error?e.message:"Salon indisponible")}finally{setBusy(false)}
 }
 useEffect(()=>{
   let cancelled=false;
   queueMicrotask(()=>{
    if(cancelled)return;
    const saved=sessionStorage.getItem("dysino.hall");
    if(saved&&loadReconnectInfo()){
     const {name,id}=JSON.parse(saved);atTable.current=true;void enter(name,id)
    }
   });
   return ()=>{cancelled=true;void current.current?.leave();clearTimeout(timer.current);clearTimeout(visitTimer.current)};
 },[]);
 useEffect(()=>{
   if(room&&atTable.current&&(game.status==="idle"||game.status==="error")){
    room.send("back");atTable.current=false;
    if(game.error)tell(/failed to fetch|network|not found|not exist/i.test(game.error)
      ?"Connexion à la table impossible. Réessaie avec E."
      :game.error);
   }
 },[game.status,room,game.error]);
 useEffect(()=>{
   if(!room||game.status==="joined")return;
   const refresh=()=>room.send("sync");
   const id=setInterval(refresh,5000);
   const alarm=profile?.refillAt?window.setTimeout(refresh,Math.max(500,profile.refillAt-Date.now()+120)):0;
   return ()=>{clearInterval(id);clearTimeout(alarm)};
 },[room,profile?.refillAt,game.status]);
 return {room,party,people,transferCount,me:people.find(p=>p.id===room?.sessionId),busy,busyMessage,error,profile,notice,chessRoomId,setChessRoomId,enter,exit,tell,
 visit:(s:Station)=>{
  if(!room||visitTimer.current||atTable.current)return;
  setNotice("");setBusyMessage("Installation à la table…");setBusy(true);
  visitTimer.current=window.setTimeout(()=>{
    finishVisit();room.send("back");tell("La table ne répond pas. Réessaie avec E.");
  },8000);
  room.send("visit",s.id);
 },
 trade:(place:string,action:string,value:unknown)=>room?.send("trade",{place,action,value}),
 transfer:(to:string,amount:number)=>{
  if(!room||busy||transferring.current)return;
  transferring.current=true;
  setBusyMessage("Transfert en cours…");setBusy(true);room.send("transfer",{to,amount});
 }}
}
export type HallState=ReturnType<typeof useHall>;

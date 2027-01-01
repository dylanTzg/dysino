import { tr } from "../i18n";
import {useEffect,useRef,useState} from "react";
import type {Room} from "@colyseus/sdk";
import {type PartyState,type Visitor,type Profile,type Station} from "@blackjack/shared";
import {gameClient,account, type Login,type Access,clearReconnectInfo, loadReconnectInfo} from "./client";
import {sfx} from "./sfx";
import type {GameRoom} from "./useGameRoom";

export function useHall(game:GameRoom){
 const [room,setRoom]=useState<Room>();
 const [party,setParty]=useState<PartyState|null>(null);
 const [people,setPeople]=useState<Visitor[]>([]);
 const [profile,setProfile]=useState<Profile>();
 const [admin,setAdmin]=useState(false);
 const [busy,setBusy]=useState(false);
 const [busyMessage,setBusyMessage]=useState(tr("Installation à la table…"));
 const [error,setError]=useState<string|null>(null);
 const [transferCount,setTransferCount]=useState(0);
 const transferring=useRef(false);
 const [notice,setNotice]=useState("");
 const [chessRoomId,setChessRoomId]=useState<Access|null>(null);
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
   setRoom(undefined);setParty(null);setPeople([]);setProfile(undefined);setBusy(false);setBusyMessage(tr("Installation à la table…"));setNotice("");setChessRoomId(null);
   sessionStorage.removeItem("dysino.hall");
   history.replaceState(null,"",location.pathname);
 }
 async function logout(){
   try{await account("logout");clearReconnectInfo();exit();setError(null)}catch{tell(tr("Déconnexion impossible"))}
 }
 async function enter(form?:Login){
   setError(null);setBusyMessage(tr("Installation à la table…"));setBusy(true);
   try{
    const {name,id,ticket,admin}=await account(form);
    setAdmin(admin);
    const c=await gameClient.joinById(id,{ticket});
    current.current=c;
    if(!form && loadReconnectInfo()?.name===name){atTable.current=true;game.resume(name)}
    else clearReconnectInfo();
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
      tell(({withdraw:tr("Retrait effectué"),deposit:tr("Dépôt effectué"),buy:tr("Achat ajouté au sac"),equip:tr("Tenue mise à jour"),drink:tr("Santé !"),transfer:tr("Transfert effectué"),transferReceived:tr("Jetons reçus")} as Record<string,string>)[action]??"")});
    c.onMessage("joinTable",(id:Access)=>{
      if(current.current!==c||!visitTimer.current)return;
      // Le prochain solde du salon sera celui renvoyé par le serveur au retour.
      finishVisit();atTable.current=true;setProfile(undefined);game.join(id,name);
    });
    c.onMessage("joinChess",(id:Access)=>{
      if(current.current!==c||!visitTimer.current)return;
      finishVisit();setChessRoomId(id);
    });
    c.onLeave(()=>{if(current.current===c){current.current=null;exit();setError(tr("Connexion au salon interrompue."))}});
    c.send("sync");setRoom(c);
   }catch(e){if(form||!(e instanceof Error && e.message===tr("Connexion requise")))setError(e instanceof Error?e.message:tr("Salon indisponible"))}finally{setBusy(false)}
 }
 useEffect(()=>{
   let cancelled=false;
   queueMicrotask(()=>{
    if(cancelled)return;
    void enter();
   });
   return ()=>{cancelled=true;void current.current?.leave();clearTimeout(timer.current);clearTimeout(visitTimer.current)};
 },[]);
 useEffect(()=>{
   if(room&&atTable.current&&(game.status==="idle"||game.status==="error")){
    room.send("back");atTable.current=false;
    if(game.error)tell(/failed to fetch|network|not found|not exist/i.test(game.error)
      ?tr("Connexion à la table impossible. Réessaie avec E.")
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
 return {room,admin,party,people,transferCount,me:people.find(p=>p.id===room?.sessionId),busy,busyMessage,error,profile,notice,chessRoomId,setChessRoomId,enter,logout,tell,
 visit:(s:Station,watch=false)=>{
  if(!room)return tell(tr("Connexion au salon en cours."));
  if(visitTimer.current)return tell(tr("Installation à la table en cours."));
  if(atTable.current)return tell(tr("Retour au salon en cours. Réessaie avec E."));
  setNotice("");setBusyMessage(tr("Installation à la table…"));setBusy(true);
  visitTimer.current=window.setTimeout(()=>{
    finishVisit();room.send("back");tell(tr("La table ne répond pas. Réessaie avec E."));
  },8000);
  room.send("visit","game" in s ? {game:s.game,number:s.number,watch} : {game:s.id});
 },
 trade:(place:string,action:string,value:unknown)=>room?.send("trade",{place,action,value}),
 transfer:(to:string,amount:number)=>{
  if(!room||busy||transferring.current)return;
  transferring.current=true;
  setBusyMessage(tr("Transfert en cours…"));setBusy(true);room.send("transfer",{to,amount});
 }}
}
export type HallState=ReturnType<typeof useHall>;

import {useEffect,useRef,useState} from "react";
import type {Room} from "@colyseus/sdk";
import {type Visitor,type Profile,type Station} from "@blackjack/shared";
import {gameClient,guestKey, loadReconnectInfo} from "./client";
import {sfx} from "./sfx";
import type {GameRoom} from "./useGameRoom";

export function useHall(game:GameRoom){
 const [room,setRoom]=useState<Room>();
 const [people,setPeople]=useState<Visitor[]>([]);
 const [profile,setProfile]=useState<Profile>();
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState<string|null>(null);
 const [notice,setNotice]=useState("");
 const timer=useRef<number>(0);
 const current=useRef<Room|null>(null);
 const atTable=useRef(false);
 function tell(msg:string){setNotice(msg);clearTimeout(timer.current);timer.current=window.setTimeout(()=>setNotice(""),3000)}
 function exit(){
   const old=current.current;current.current=null;
   if(old)void old.leave();
   setRoom(undefined);setPeople([]);setProfile(undefined);setBusy(false);setNotice("");
   sessionStorage.removeItem("dysino.hall");
   history.replaceState(null,"",location.pathname);
 }
 async function enter(name:string,code?:string){
   setError(null);setBusy(true);
   try{
    const options={name,wallet:guestKey};
    const c=code?await gameClient.joinById(code,options):await gameClient.create("hall",options);
    if(c.name!=="hall"){void c.leave();throw Error("Utilise le code du salon.")}
    current.current=c;
    c.onMessage("people",(list:Visitor[])=>setPeople(list));
    c.onMessage("profile",(p:Profile)=>setProfile(p));
    c.onMessage("notice",(t:string)=>{tell(t);setBusy(false)});
    c.onMessage("success",(action:string)=>{sfx.chip();tell(({withdraw:"Retrait effectué",deposit:"Dépôt effectué",buy:"Achat ajouté au sac",equip:"Tenue mise à jour",drink:"Santé !"} as Record<string,string>)[action]??"")});
    c.onMessage("joinTable",(id:string)=>{atTable.current=true;setBusy(false);game.join(id,name)});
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
   return ()=>{cancelled=true;void current.current?.leave();clearTimeout(timer.current)};
 },[]);
 useEffect(()=>{
   if(room&&atTable.current&&(game.status==="idle"||game.status==="error")){
    room.send("back");atTable.current=false;
    if(game.error)tell(game.error);
   }
 },[game.status,room,game.error]);
 useEffect(()=>{
   if(!room||game.status==="joined")return;
   const refresh=()=>room.send("sync");
   const id=setInterval(refresh,5000);
   const alarm=profile?.refillAt?window.setTimeout(refresh,Math.max(500,profile.refillAt-Date.now()+120)):0;
   return ()=>{clearInterval(id);clearTimeout(alarm)};
 },[room,profile?.refillAt,game.status]);
 return {room,people,me:people.find(p=>p.id===room?.sessionId),busy,error,profile,notice,enter,exit,tell,
 visit:(s:Station)=>{setBusy(true);room?.send("visit",s.id);window.setTimeout(()=>setBusy(false),4000)},
 trade:(place:string,action:string,value:unknown)=>room?.send("trade",{place,action,value})}
}
export type HallState=ReturnType<typeof useHall>;

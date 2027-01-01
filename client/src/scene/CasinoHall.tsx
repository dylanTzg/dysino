import { tr } from "../i18n";
import { formatChips } from "../formatChips";
import {useCallback,useEffect,useRef,useState,type PointerEvent} from "react";
import {Canvas} from "@react-three/fiber";
import {Cabaret} from "./Cabaret";
import {DEFAULT_CONFIG,FAME_THRESHOLD,tipAmounts,items,stations,chessStations,nearby,nearestStation,type Station,type TableStation,type Point} from "@blackjack/shared";
import {invitation} from "../net/client";
import {type HallState} from "../net/useHall";
import {Refill} from "../ui/Wallet";
import AdminPanel from "../ui/AdminPanel";
import TransferPanel from "../ui/TransferPanel";
import {route,routeTo,type Controls} from "./walk";
import {ClickFloor,Decor,Walker} from "./HallWorld";
import RightClickGuard from "./RightClickGuard";
import Boutique from "./Boutique";
import {Preview} from "./Runway";
import "./hall.css";
import Party from "./Party";
import SlotCabinet from "./SlotCabinet";
import {Slots} from "./Slots";
import ChessTable from "./ChessTable";
import ChessGame from "../ui/ChessGame";
import "./arcade.css";
import {PlaceIcon} from "./PlaceIcon";
import "./finish.css";

type Panel="table"|"player"|"slots"|"atm"|"shop"|"bar"|"bag"|"friends";
export default function CasinoHall({hall:h,connecting}:{hall:HallState;connecting:boolean}){
 const {me,room,profile:p}=h;
 const [now,tick]=useState(Date.now);
 const [spot,setSpot]=useState<Station|undefined>(()=>me && nearestStation(me));
 const [playerId,choosePlayer]=useState("");
 const [panel,setPanel]=useState<Panel>();
 const [selectedTable,setSelectedTable]=useState<TableStation>();
 const tablePlayers=selectedTable?h.people.filter(v=>v.table===selectedTable.game+selectedTable.number):[];
 const [preview,show]=useState<string>("goldtn");
 const [amount,change]=useState("100");
 const controls=useRef<Controls|null>(null);
 const knob=useRef<HTMLSpanElement>(null);
 const club=!!me?.club;
 const seated=me?.sofa!==undefined;
 const busy=connecting||h.busy;
 if(me&&!controls.current)controls.current={keys:new Set(),position:{x:me.x,z:me.z},yaw:me.yaw,stick:{x:0,z:0},path:[],stopped:false,target:null,destination:null};
 const c=controls.current;
 if(c)c.stopped=!!panel||busy||club||!!h.party||!!h.chessRoomId;
 function openPlayer(id:string){
   if(!c||busy||panel||h.chessRoomId||me?.id===id)return;
   c.keys.clear();c.path=[];c.target=null;c.destination=null;reset();
   choosePlayer(id);setPanel("player");
 }
 useEffect(()=>{
   if(h.transferCount)setPanel(current=>current==="player"?undefined:current);
 },[h.transferCount]);
 function useStation(station:Station){
   if(!c||!room||busy)return;
   c.keys.clear();reset();c.path=[];c.target=null;c.destination=null;c.interactOnArrival=false;
   // Le dernier déplacement périodique peut encore être hors de la zone.
   room.send("move",{...c.position,yaw:c.yaw});
   if("game" in station){setSelectedTable(station);setPanel("table")}
   else if(station.id==="club"){c.keys.clear();reset();room.send("club",true)}
   else if(station.id==="sofa")room.send("sit",!seated);
   else if(station.id==="chess1"||station.id==="chess2")h.visit(station);
   else {show(station.id==="bar"?"mint":"goldtn");setPanel(station.id)}
 }
 function interact(){
   if(!c||busy||panel||h.chessRoomId)return;
   const intended=c.target??(c.destination&&nearestStation(c.destination));
   if(intended&&!nearby(c.position,intended)){
     c.target=intended;c.destination=null;c.interactOnArrival=true;
     return;
   }
   const station=intended??nearestStation(c.position);
   if(station)useStation(station);
   else h.tell(tr("Approche-toi d’une table ou choisis une destination."));
 }
 function go(s:Station){
   if(!c||busy||h.chessRoomId)return;
   setPanel(undefined);
   if(seated&&s.id!=="sofa")room?.send("sit",false);
   if(nearby(c.position,s)){useStation(s);return}
   c.keys.clear();reset();c.interactOnArrival=false;
   c.path=route(c.position,s);c.destination=null;c.target=c.path.length?s:null;
   if(!c.target)h.tell(tr("Aucun chemin disponible. Rapproche-toi de la table."));
 }
 function moveTo(point:Point){
  if(!c||busy||panel||h.chessRoomId)return;
  if(seated)room?.send("sit",false);
  const path=routeTo(c.position,point);
  if(!path.length){h.tell(tr("Déplacement impossible à cet endroit."));return}
  const destination=path[path.length-1]!;
  if(Math.hypot(destination.x-point.x,destination.z-point.z)>.75)h.tell(tr("Destination ajustée à un point praticable."));
  c.interactOnArrival=false;c.target=null;c.destination=destination;c.path=path;
 }
 const goRef=useRef(go);
 goRef.current=go;
 const openTable=useCallback((station:TableStation)=>goRef.current(station),[]);
 useEffect(()=>{const t=setInterval(()=>tick(Date.now()),500);return ()=>clearInterval(t)},[]);
 useEffect(()=>{
   if(!c)return;
   if(h.party||busy||panel||club||h.chessRoomId){c.keys.clear();reset()}
   if(h.party)return;
   const down=(e:KeyboardEvent)=>{
    if(h.chessRoomId)return;
    if(club){if(!e.repeat&&(e.code==="Escape"||e.code==="KeyE"))room?.send("club",false);return}
    if(e.code==="Escape"&&panel!=="slots")setPanel(undefined);
    if(panel||busy||e.repeat)return;
    if(e.code==="KeyE"||e.key.toLowerCase()==="e")interact();
    else if(e.code==="KeyI")setPanel("bag");
    else {if(seated&&/^(Arrow|Key[WAZQSD])/.test(e.code))room?.send("sit",false);c.keys.add(e.code)}
   };
   const up=(e:KeyboardEvent)=>c.keys.delete(e.code);
   const blur=()=>{c.keys.clear();reset()};
   window.addEventListener("keydown",down);window.addEventListener("keyup",up);window.addEventListener("blur",blur);
   return ()=>{window.removeEventListener("keydown",down);window.removeEventListener("keyup",up);window.removeEventListener("blur",blur)}
 },[c,spot,panel,busy,seated,club,!!h.party,!!h.chessRoomId]);
 function reset(){if(c)c.stick={x:0,z:0};if(knob.current)knob.current.style.transform=""}
 function stick(e:PointerEvent<HTMLDivElement>){
  if(!c||!e.currentTarget.hasPointerCapture(e.pointerId))return;
  const r=e.currentTarget.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,z=e.clientY-r.top-r.height/2;
  const d=Math.max(30,Math.hypot(x,z));c.stick={x:x/d,z:z/d};
  if(knob.current)knob.current.style.transform="translate("+30*x/d+"px,"+30*z/d+"px)";
 }
 if(!me||!room||!p||!c)return <div className="grid h-full place-items-center">{tr("Ouverture du salon…")}</div>
 if(h.party)return <Party s={h.party} room={room} notice={h.notice}/>;
 const code="The Dysino";
 const guests=h.people.filter(v=>v.club);
 const latest=guests.filter(v=>v.tip&&now-v.tip.at<3100).sort((a,b)=>b.tip!.at-a.tip!.at)[0];
 const cash=p.cash??0;
 const list=items.filter(i=>panel==="bag"?p.owned?.includes(i.id)||p.drinks?.[i.id]:panel==="bar"&&i.type==="bar");
 const active=me.until>now;
 return <div className="casino-hall" data-seated={seated} onContextMenu={event=>event.preventDefault()}>
 <Canvas frameloop={panel || h.chessRoomId ? "demand" : "always"} dpr={[1,1.45]} camera={{position:[0,7.5,16],fov:55,near:.1,far:400}} gl={{antialias:true}}>
 <RightClickGuard/>
 {club?<Cabaret guests={guests} now={now}/>:<>
 <Decor onTable={openTable}/>
 {chessStations.map(s=><ChessTable key={s.id} position={[s.x,0,s.z]} players={h.people.filter(v=>v.table===s.id)}/>)}
 <SlotCabinet go={go}/>
 <ClickFloor onMove={moveTo}/>
 {h.people.filter(v=>!v.party&&!v.club&&(!v.table||v.id===me.id)).map(v=><Walker onPlayer={v.id===me.id?undefined:()=>openPlayer(v.id)} people={h.people} key={v.id} p={v} now={now} controls={v.id===me.id?c:undefined} send={data=>room.send("move",data)} zone={s=>{
   if(spot!==s)setSpot(s);
   if(s && c.interactOnArrival && c.target===s && !c.stopped)useStation(s);
 }}/>)}
 </>}
 </Canvas>
 {club?<div className="club-ui">
 <div className="club-title"><small>THE DYSINO · {guests.length} / 5</small><h2>{tr("Velours Rouge")}</h2></div>
 <div className="club-tips">
 <div role="status">{latest?latest.name+tr(" lance ")+latest.tip!.amount+tr(" jetons !"):guests.map(g=>g.name).join(" · ")}</div>
 <p>{tr("Pourboire sans gain · Solde")} <b>◉ {formatChips(p.chips)}</b></p>
 {tipAmounts.map(n=><button key={n} disabled={p.chips<n||!!me.tip&&now-me.tip.at<850} onClick={()=>h.trade("club","tip",n)}>{tr("Lancer")} {n}</button>)}
 <button onClick={()=>room.send("club",false)}>{tr("Sortir")}</button>
 </div></div>:<>
 <header className="hall-head">
 <button className="hall-share" onClick={async()=>{try{await navigator.clipboard.writeText(invitation());h.tell(tr("Lien du salon copié"))}catch{window.prompt(tr("Invitation au salon"),invitation())}}}><b>♠ {code}</b><small>{tr("Copier le lien")}</small></button>
 <button onClick={()=>setPanel("friends")}>{tr("Salon ·")} {h.people.length}</button>
 <div className="hall-cash"><b>◉ {formatChips(p.chips)}</b> <span>$ {formatChips(cash)}</span><Refill chips={p.chips+cash} at={p.refillAt}/></div>
 <button onClick={()=>setPanel("bag")}>{tr("Sac")}</button>
 </header>
 {me.rank==="Fame"&&!seated&&<button className="fame-toggle" onClick={()=>room.send("solo",!me.solo)}>{me.solo?tr("♛ Fame · Rappeler le duo"):tr("♛ Fame · Renvoyer le duo")}</button>}
 {me.rank==="Broke"&&<span className="fame-toggle broke">🪫 Broke</span>}
 <button className="party-link" disabled={busy} onClick={()=>{c.path=[];c.keys.clear();c.target=null;c.destination=null;reset();room.send("party",{type:"join"})}}><PlaceIcon id="party"/> Party {h.people.filter(v=>v.party).length||""}</button>
 <div className="hall-nav">
 <div className="hall-hint">{active?"✦ "+items.find(i=>i.id===me.drink)?.name+" · "+Math.ceil((me.until-now)/1000)+" s":c.target?(c.interactOnArrival?tr("Ouverture à l’arrivée · "):tr("En route · "))+tr(c.target.title):c.destination?tr("En route · destination au clic"):tr("Clique au sol ou choisis une destination")}</div>
 <nav aria-label={tr("Destinations")}>{stations.map(s=><button key={s.id} style={{"--accent":s.color} as React.CSSProperties} data-near={s===spot} data-vip={"game" in s && s.number===2} disabled={busy} onClick={()=>go(s)}><b><PlaceIcon id={"game" in s?s.game:s.id}/></b>{tr(s.title)}</button>)}</nav>
 </div>
 <div className="hall-help">{tr("ZQSD / WASD / ↑ ↓ ← →   ·   Clic gauche au sol   ·   Maj pour courir   ·   I pour le sac")}</div>
 <div className="hall-stick" onPointerDown={e=>{if(seated)room.send("sit",false);e.currentTarget.setPointerCapture(e.pointerId);stick(e)}} onPointerMove={stick} onPointerUp={reset} onPointerCancel={reset} onLostPointerCapture={reset}><span ref={knob}/></div>
 {spot&&!panel&&(!c.target||c.target===spot)&&<button className="hall-action" disabled={busy} onClick={interact}><kbd>E</kbd> {spot.id==="chess1"||spot.id==="chess2"?tr("Jouer aux échecs"):spot.id==="club"?tr("Entrer au cabaret"):spot.id==="sofa"?seated?tr("Se lever"):tr("S’asseoir"):tr(spot.title)}</button>}
 {h.chessRoomId&&me&&<ChessGame roomId={h.chessRoomId} people={h.people} onClose={()=>{h.setChessRoomId(null);room.send("back")}}/>}
 {panel==="slots"?<Slots room={room} chips={p.chips} close={()=>setPanel(undefined)}/>:panel&&<div className="hall-scrim" onClick={()=>setPanel(undefined)}>
 <section role="dialog" aria-modal="true" className="hall-sheet" data-panel={panel} onClick={e=>e.stopPropagation()}>
 <button className="hall-x" aria-label={tr("Fermer")} onClick={()=>setPanel(undefined)}>×</button>
 <small>THE DYSINO &nbsp; / &nbsp; {me.name}</small>
 <h2>{{table:tr(selectedTable?.title??""),player:h.people.find(v=>v.id===playerId)?.name??tr("Joueur indisponible"),atm:tr("Distributeur"),bar:tr("Bar de nuit"),shop:tr("Boutique"),bag:tr("Mon sac"),friends:tr("Mon salon")}[panel]}</h2>
 {panel==="table"&&selectedTable?<>
 <p>{tr("Mise minimale de")} {selectedTable.minBet} {selectedTable.minBet===1?tr("jeton"):tr("jetons")}{selectedTable.game==="roulette"?tr(" par case"):""}</p>
 <strong>{tablePlayers.length}{selectedTable.game==="blackjack"?"/"+DEFAULT_CONFIG.maxPlayers:""} {tr("en jeu")}</strong>
 <p>{tablePlayers.map(v=>v.name).join(" · ")||tr("Table libre")}</p>
 <div className="hall-presets">
  <button disabled={busy||selectedTable.game==="blackjack"&&tablePlayers.length>=DEFAULT_CONFIG.maxPlayers} onClick={()=>{setPanel(undefined);h.visit(selectedTable)}}>{tr("Jouer")}</button>
  <button disabled={busy} onClick={()=>{setPanel(undefined);h.visit(selectedTable,true)}}>{tr("Regarder")}</button>
 </div>
 </>:panel==="player"?<TransferPanel key={playerId} directId={playerId} onCancel={()=>setPanel(undefined)} people={h.people} selfId={me.id} chips={p.chips} busy={busy} onTransfer={h.transfer}/>:panel==="friends"?<>
 <p>{tr("♛ Fame dès")} {formatChips(FAME_THRESHOLD)} {tr("· 🪫 Broke sous 100")}<br/>{tr("Jetons et espèces cumulés. Le duo Fame réagit à tes emotes. Essaie « Bisous » ou « Disco » !")}</p>
 <TransferPanel key={h.transferCount} people={h.people} selfId={me.id} chips={p.chips} busy={busy} onTransfer={h.transfer}/>
 <p>{tr("Blackjack et roulette ·")} {p.wins??0} {tr("victoires ·")} {p.losses??0} {tr("défaites ·")} {p.draws??0} {tr("égalités")}</p>
 {h.admin&&<AdminPanel/>}
 <button onClick={h.logout}>{tr("Se déconnecter")}</button></>:<>
 <div className="hall-total">◉ {formatChips(p.chips)} {tr("jetons")} <b>$ {formatChips(cash)} {tr("en poche")}</b></div>
 {panel==="atm"?<>
 <p>{tr("1 jeton = 1 $ fictif. Retire des espèces pour tes achats ou dépose-les pour jouer. La recharge tient compte des deux soldes.")}</p>
 <label>{tr("Montant")}<input type="number" min="1" step="1" value={amount} onChange={e=>change(e.target.value)}/></label>
 <div className="hall-presets">{[20,50,100,200].map(a=><button key={a} onClick={()=>change(String(a))}>{a}</button>)}</div>
 <div className="hall-presets">{["withdraw","deposit"].map((action,i)=><button key={action} disabled={busy||!Number.isSafeInteger(+amount)||+amount<=0||+amount>(i?cash:p.chips)} onClick={()=>h.trade(panel,action,+amount)}>{i?tr("Déposer"):tr("Retirer")} {amount}</button>)}</div>
 <button onClick={()=>go(stations.find(s=>s.id==="bar")!)}>{tr("Aller au bar →")}</button>
 </>:<>
 {panel==="shop"?<Boutique profile={p} seat={me.seat} onTrade={(action,id)=>h.trade("shop",action,id)}/>:<>
 <p>{panel==="bag"?tr("Utilise une boisson ou change de tenue où tu veux."):tr("Cocktails sans alcool · 12 s d’effets à activer dans le sac. Aucun effet sur les mises.")}</p>
 {panel==="bar"&&<div className="store-preview"><Preview id={preview} seat={me.seat}/><span>{tr("↔ Fais tourner le modèle")}</span></div>}
 {!list.length&&<p>{tr("Ton sac est vide. Passe à la boutique ou au bar !")}</p>}
 {list.map(i=>{
 const owned=p.owned?.includes(i.id),wearing=p.skin===i.id||p.extra===i.id;
 const action=owned?"equip":panel==="bag"?"drink":"buy";
 return <div className="hall-line" key={i.id} data-selected={preview===i.id&&panel!=="bag"}>
 <span style={{color:i.color}}>{i.type==="bar"?"◒":i.type==="skin"?"◆":"♛"}</span>
 <button className="item-preview" aria-label={tr("Voir ")+tr(i.name)} onClick={()=>show(i.id)} disabled={panel==="bag"}><b>{tr(i.name)}{i.type==="bar"&&p.drinks?.[i.id]?" ×"+p.drinks[i.id]:""}</b><small>{tr(i.note)}</small></button>
 <button disabled={(action==="drink"&&active)||(action==="buy"&&cash<i.cost)} onClick={()=>{show(i.id);h.trade(panel,action,i.id);if(action==="drink")setPanel(undefined)}}>{action==="drink"?tr("Boire"):owned?wearing?tr("Retirer"):tr("Porter"):"$ "+i.cost}</button>
 </div>})}
 </>}
 {panel!=="bag"&&<button onClick={()=>go(stations.find(s=>s.id==="atm")!)}>{tr("Retirer des espèces →")}</button>}
 {panel==="bar"&&<button onClick={()=>setPanel("bag")}>{tr("Ouvrir mon sac")}</button>}
 </>}
 </>}
 </section></div>}
 </>}
 {(h.notice||busy)&&<div className="hall-toast" role="status">{busy?h.busyMessage:tr(h.notice)}</div>}
 </div>
}

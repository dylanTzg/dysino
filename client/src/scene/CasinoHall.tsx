import {useEffect,useRef,useState,type PointerEvent} from "react";
import {Canvas} from "@react-three/fiber";
import {items,stations,type Station} from "@blackjack/shared";
import {shareLink,invitation} from "../net/client";
import {type HallState} from "../net/useHall";
import {Refill} from "../ui/Wallet";
import {route,type Controls} from "./walk";
import {Decor,Walker} from "./HallWorld";
import "./hall.css";

type Panel="atm"|"shop"|"bar"|"bag"|"friends";
export default function CasinoHall({hall:h,connecting}:{hall:HallState;connecting:boolean}){
 const {me,room,profile:p}=h;
 const [now,tick]=useState(Date.now);
 const [spot,setSpot]=useState<Station>();
 const [panel,setPanel]=useState<Panel>();
 const [amount,change]=useState("100");
 const controls=useRef<Controls|null>(null);
 const knob=useRef<HTMLSpanElement>(null);
 const area=useRef<Station|undefined>(undefined);
 const busy=connecting||h.busy;
 if(me&&!controls.current)controls.current={keys:new Set(),position:{x:me.x,z:me.z},yaw:me.yaw,stick:{x:0,z:0},path:[],stopped:false,target:null};
 const c=controls.current;
 if(c)c.stopped=!!panel||busy;
 function interact(){
   if(!spot||busy||panel)return;
   if(spot.id==="blackjack"||spot.id==="roulette")h.visit(spot);
   else setPanel(spot.id);
 }
 function go(s:Station){
   if(!c||busy)return;
   setPanel(undefined);
   if(s===spot){setPanel(s.id==="blackjack"||s.id==="roulette"?undefined:s.id);if(s.id==="blackjack"||s.id==="roulette")h.visit(s);return}
   c.target=s;c.path=route(c.position,s);
 }
 useEffect(()=>{const t=setInterval(()=>tick(Date.now()),500);return ()=>clearInterval(t)},[]);
 useEffect(()=>{
   if(!c)return;
   const down=(e:KeyboardEvent)=>{
    if(e.code==="Escape")setPanel(undefined);
    if(panel||e.repeat)return;
    if(e.code==="KeyE")interact();
    else if(e.code==="KeyI")setPanel("bag");
    else c.keys.add(e.code);
   };
   const up=(e:KeyboardEvent)=>c.keys.delete(e.code);
   const blur=()=>{c.keys.clear();reset()};
   window.addEventListener("keydown",down);window.addEventListener("keyup",up);window.addEventListener("blur",blur);
   return ()=>{window.removeEventListener("keydown",down);window.removeEventListener("keyup",up);window.removeEventListener("blur",blur)}
 },[c,spot,panel,busy]);
 function reset(){if(c)c.stick={x:0,z:0};if(knob.current)knob.current.style.transform=""}
 function stick(e:PointerEvent<HTMLDivElement>){
  if(!c||!e.currentTarget.hasPointerCapture(e.pointerId))return;
  const r=e.currentTarget.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,z=e.clientY-r.top-r.height/2;
  const d=Math.max(30,Math.hypot(x,z));c.stick={x:x/d,z:z/d};
  if(knob.current)knob.current.style.transform="translate("+30*x/d+"px,"+30*z/d+"px)";
 }
 if(!me||!room||!p||!c)return <div className="grid h-full place-items-center">Ouverture du salon…</div>
 const code=room.roomId;
 const cash=p.cash??0;
 const list=items.filter(i=>panel==="bag"?p.owned?.includes(i.id)||p.drinks?.[i.id]:panel==="shop"?i.type!=="bar":panel==="bar"&&i.type==="bar");
 const active=me.until>now;
 return <div className="casino-hall">
 <Canvas dpr={[1,1.45]} camera={{position:[0,5,12],fov:53,near:.1,far:55}} gl={{antialias:true}}>
 <Decor/>
 {h.people.filter(v=>!v.table||v.id===me.id).map(v=><Walker key={v.id} p={v} now={now} controls={v.id===me.id?c:undefined} send={data=>room.send("move",data)} zone={s=>{if(area.current!==s){area.current=s;setSpot(s)}}}/>)}
 </Canvas>
 <header className="hall-head">
 <button className="hall-share" onClick={async()=>{try{await navigator.clipboard.writeText(invitation(code));h.tell(shareLink?"Lien du salon copié":"Code copié")}catch{window.prompt("Invitation au salon",invitation(code))}}}><b>♠ {code}</b><small>{shareLink?"Copier le lien":"Copier le code"}</small></button>
 <button onClick={()=>setPanel("friends")}>Salon · {h.people.length}/5</button>
 <div className="hall-cash"><b>◉ {p.chips}</b> <span>$ {cash}</span><Refill chips={p.chips+cash} at={p.refillAt}/></div>
 <button onClick={()=>setPanel("bag")}>Sac</button>
 </header>
 <div className="hall-nav">
 <div className="hall-hint">{active?"✦ "+items.find(i=>i.id===me.drink)?.name+" · "+Math.ceil((me.until-now)/1000)+" s":c.target?"En route · "+c.target.title:"Choisis une destination ou marche librement"}</div>
 <nav>{stations.map(s=><button key={s.id} data-near={s===spot} disabled={busy} onClick={()=>go(s)}><b style={{color:s.color}}>{s.icon}</b>{s.title}</button>)}</nav>
 </div>
 <div className="hall-help">ZQSD / WASD / ↑ ↓ ← → &nbsp; · &nbsp; Maj pour courir &nbsp; · &nbsp; I pour le sac</div>
 <div className="hall-stick" onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);stick(e)}} onPointerMove={stick} onLostPointerCapture={reset}><span ref={knob}/></div>
 {spot&&!panel&&<button className="hall-action" disabled={busy} onClick={interact}><kbd>E</kbd> {spot.id==="blackjack"||spot.id==="roulette"?spot.id==="blackjack"?"Jouer au blackjack":"Jouer à la roulette":spot.title}</button>}
 {panel&&<div className="hall-scrim" onClick={()=>setPanel(undefined)}>
 <section role="dialog" aria-modal="true" className="hall-sheet" onClick={e=>e.stopPropagation()}>
 <button className="hall-x" aria-label="Fermer" onClick={()=>setPanel(undefined)}>×</button>
 <small>THE DYSINO &nbsp; / &nbsp; {me.name}</small>
 <h2>{{atm:"Distributeur",bar:"Bar de nuit",shop:"Boutique",bag:"Mon sac",friends:"Mon salon"}[panel]}</h2>
 {panel==="friends"?<>
 {h.people.map(v=><div className="hall-line" key={v.id}><b>{v.name}</b><span>{v.table||"Dans la salle"}</span></div>)}
 <button onClick={h.exit}>Quitter le salon</button></>:<>
 <div className="hall-total">◉ {p.chips} jetons <b>$ {cash} en poche</b></div>
 {panel==="atm"?<>
 <p>1 jeton = 1 $ fictif. Retire des espèces pour tes achats ou dépose-les pour jouer. La recharge tient compte des deux soldes.</p>
 <label>Montant<input type="number" min="1" step="1" value={amount} onChange={e=>change(e.target.value)}/></label>
 <div className="hall-presets">{[20,50,100,200].map(a=><button key={a} onClick={()=>change(String(a))}>{a}</button>)}</div>
 <div className="hall-presets">{["withdraw","deposit"].map((action,i)=><button key={action} disabled={busy||!Number.isSafeInteger(+amount)||+amount<=0||+amount>(i?cash:p.chips)} onClick={()=>h.trade(panel,action,+amount)}>{i?"Déposer":"Retirer"} {amount}</button>)}</div>
 <button onClick={()=>go(stations.find(s=>s.id==="bar")!)}>Aller au bar →</button>
 </>:<>
 <p>{panel==="bag"?"Utilise une boisson ou change de tenue où tu veux.":panel==="shop"?"Les tenues achetées restent dans ton sac et se portent aussi aux tables.":"Cocktails sans alcool · 12 s d’effets à activer dans le sac. Aucun effet sur les mises."}</p>
 {!list.length&&<p>Ton sac est vide. Passe à la boutique ou au bar !</p>}
 {list.map(i=>{
 const owned=p.owned?.includes(i.id),wearing=p.skin===i.id||p.extra===i.id;
 const action=owned?"equip":panel==="bag"?"drink":"buy";
 return <div className="hall-line" key={i.id}>
 <span style={{color:i.color}}>{i.type==="bar"?"◒":i.type==="skin"?"◆":"♛"}</span>
 <div><b>{i.name}{i.type==="bar"&&p.drinks?.[i.id]?" ×"+p.drinks[i.id]:""}</b><small>{i.note}</small></div>
 <button disabled={(action==="drink"&&active)||(action==="buy"&&cash<i.cost)} onClick={()=>h.trade(panel,action,i.id)}>{action==="drink"?"Boire":owned?wearing?"Retirer":"Porter":"$ "+i.cost}</button>
 </div>})}
 {panel!=="bag"&&<button onClick={()=>go(stations.find(s=>s.id==="atm")!)}>Retirer des espèces →</button>}
 {panel==="bar"&&<button onClick={()=>setPanel("bag")}>Ouvrir mon sac</button>}
 </>}
 </>}
 </section></div>}
 {(h.notice||busy)&&<div className="hall-toast" role="status">{busy?"Installation à la table…":h.notice}</div>}
 </div>
}



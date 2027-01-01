import {Client} from '@colyseus/sdk';
import {approach,hallSpawn,nearestStation,stations,tableStations} from '@blackjack/shared';
import assert from 'node:assert/strict';
import {spawn} from "node:child_process";
import {createServer} from "node:net";
import {once} from "node:events";
import {mkdtempSync,rmSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {randomBytes} from "node:crypto";
import {fileURLToPath} from "node:url";
import {breakdown, vipChips} from "./src/chipValues.ts";

import {route,clearLine} from "./src/scene/walk.ts";
for(const start of [hallSpawn(0),...stations.map(s=>approach(s))]){
 for(const destination of stations){
   const path=route(start,destination);
   assert.ok(path.length,destination.id);
   assert.equal(nearestStation(path.at(-1)),destination);
   for(const [index,point] of path.entries())assert.ok(clearLine(path[index-1]??start,point));
 }
}
console.log("Hall paths and destinations ok");
assert.deepEqual(vipChips.map(chip => chip.value), [300, 500, 800, 1000, 1600, 3000]);
for (const {value, color} of vipChips) {
 assert.deepEqual(breakdown(value, true), [{label: String(value), color}]);
}

for (const amount of [0, 1, 4, 5, 37, 499, 4000, 4005, 9700, 1000000]) {
 const stack = breakdown(amount);
 assert.ok(stack.length <= 8);
 assert.equal(stack.reduce((sum, chip) => sum + Number(chip.label), 0), amount);
}

const probe=createServer().listen(0,"127.0.0.1");
await once(probe,"listening");
const port=String(probe.address().port);
probe.close();
const url='http://127.0.0.1:'+port, sdk=new Client(url);
const dir=mkdtempSync(join(tmpdir(),"dysino-isolated-"));
const secret=randomBytes(32).toString("hex");
let child;
async function start(){
 child=spawn(process.execPath,["--import","tsx","src/index.ts"],{
   cwd:fileURLToPath(new URL("../server/",import.meta.url)),stdio:["ignore","ignore","inherit"],
   env:{...process.env,PORT:port,DYSINO_DIRECT:"1",DYSINO_DB:join(dir,"accounts"),DYSINO_WALLETS:join(dir,"wallets"),DYSINO_ADMIN_KEY:secret}
 });
 for(let i=0;i<100;i++){
   if(child.exitCode!==null)break;
   try{if((await fetch(url+"/health")).ok)return}catch{}
   await delay(150);
 }
 throw Error("Serveur de test indisponible");
}
async function stop(){
 if(child?.exitCode===null && !child.signalCode){const closed=once(child,"exit");child.kill();await closed}
}

const delay=ms=>new Promise(r=>setTimeout(r,ms));
const id=Date.now().toString(36);
async function api(action,body={},cookie='',admin=false){
 const r=await fetch(url+'/api/'+action,{method:'POST',headers:{'content-type':'application/json','x-dysino':'1',cookie,authorization:admin?'Bearer '+secret:''},body:JSON.stringify(body)});
 return {...await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0],status:r.status}
}
const halls=[],tables=[];
let cookie,roomid;
try{
await start();
const health=await fetch(url+"/health");
assert.equal(health.headers.get("x-frame-options"),"DENY");
assert.equal(health.headers.get("x-powered-by"),null);
assert.match(health.headers.get("content-security-policy"),/frame-ancestors 'none'/);
const post=(body,headers={})=>fetch(url+"/api/session",{
 method:"POST",headers:{"content-type":"application/json","x-dysino":"1",...headers},body
});
assert.equal((await post("{}",{origin:"https://example.invalid"})).status,403);
assert.equal((await post("{")).status,400);
assert.equal((await post(JSON.stringify({data:"a".repeat(4096)}))).status,413);
const forwardedAdmin=await fetch(url+"/api/admin",{
 method:"POST",headers:{"content-type":"application/json","x-dysino":"1","x-dysino-peer":"192.0.2.1",authorization:"Bearer "+secret},
 body:JSON.stringify({name:"test",operation:"stats"})
});
assert.equal(forwardedAdmin.status,403);
console.log("Security headers, origin, JSON limits and local owner access ok");
for(let i=0;i<9;i++){
 const a=await api('register',{name:id+i,password:'trial-only-001',remember:true});
 assert.equal(a.status,200,a.error); if(!i){cookie=a.cookie;roomid=a.id}
 assert.equal(a.id,roomid);const h=await sdk.joinById(a.id,{ticket:a.ticket});h.onMessage('*',()=>{});h.send('sync');halls.push(h);
}
console.log('hall',halls.length);
assert.equal((await api('session',{},cookie)).id,roomid);
const visit=async(h,game,watch=false,number=1)=>{
 const access=await new Promise((ok,no)=>{
 const off=h.onMessage("joinTable",a=>{off();ok(a)});h.onMessage("visitError",error=>{off();no(error)});
 const station=tableStations.find(s=>s.game===game&&s.number===number);
 h.send("move",{...approach(station),yaw:0});h.send("visit",{game,watch,number});
 });const t=await sdk.joinById(access.id,{ticket:access.ticket});tables.push(t);return t;
};
const bj=await Promise.all(halls.slice(0,7).map(h=>visit(h,'blackjack')));
await delay(400);assert.equal(bj[0].state.players.size,7);assert.equal(bj[0].state.shoeRemaining,416);
await assert.rejects(visit(halls[7],'blackjack'),e=>String(e).includes("Table complète"));halls[7].send("back");
const spectator=await visit(halls[8],"blackjack",true);spectator.send('bet',{amount:100});await delay(250);
assert.equal(spectator.state.players.size,7);console.log('blackjack seats, deck & spectator ok');
const second=await visit(halls[7],"blackjack",false,2);assert.notEqual(second.roomId,bj[0].roomId);
await delay(200);
assert.equal(second.state.minBet,300);
second.send("bet",{amount:299});
await delay(200);
assert.equal(second.state.players.get(second.sessionId).bet,0);
second.send("bet",{amount:300});
await delay(200);
assert.equal(second.state.players.get(second.sessionId).bet,300);
await Promise.all(tables.splice(0).map(t=>t.leave()));for(const h of halls)h.send("back");
const roulettes=await Promise.all(halls.map(h=>visit(h,"roulette")));
roulettes[0].send('roulette',{spot:'red',amount:1});roulettes[0].send('roulette',{spot:'1',amount:999});
await delay(500);assert.equal(roulettes[0].state.players.size,9);assert.equal(roulettes[0].state.players.get(roulettes[0].sessionId).wagers.length,2);
console.log("roulette ok");
await Promise.all(tables.splice(0).map(t=>t.leave()));
for (const h of halls) h.send("back");
const vipRoulette=await visit(halls[0],"roulette",false,2);
assert.notEqual(vipRoulette.roomId,roulettes[0].roomId);
await delay(200);
assert.equal(vipRoulette.state.minBet,300);
vipRoulette.send("roulette",{spot:"red",amount:299});
vipRoulette.send("roulette",{spot:"black",amount:300});
vipRoulette.send("roulette",{spot:"1",amount:500});
await delay(250);
assert.deepEqual([...vipRoulette.state.players.get(vipRoulette.sessionId).wagers].map(w=>w.amount),[300,500]);
await Promise.all(tables.splice(0).map(t=>t.leave()));
halls[0].send("back");
console.log("VIP tables and server-side minimums ok");
const chess=async h=>{
 const access=new Promise((resolve,reject)=>{
   h.onMessage('visitError',reject);
   const off=h.onMessage("joinChess",a=>{off();resolve(a)});
 });
 h.send("move",{...approach(stations.find(s=>s.id==="chess1")),yaw:0});
 h.send("visit",{game:"chess1"});
 const a=await access;
 const r=await sdk.joinById(a.id,{ticket:a.ticket});
 r.onMessage("balance",n=>r.balance=n);
 tables.push(r);
 return r;
};
const w=await chess(halls[4]), b=await chess(halls[5]);
const until=async condition=>{
 for(let i=0;i<80;i++){if(condition())return;await delay(40)}
 throw Error("Chess timeout");
};
await until(()=>w.state?.players?.size===2);
w.send("move",{from:53,to:45});
w.send("stake",-5);
b.send("stake",50);
await until(()=>w.state.players.get(b.sessionId).offer===50);
w.send("stake",25);
await delay(150);
assert.equal(w.state.moveCount,0);
assert.equal(w.state.phase,"waiting");
w.send("decline",50);
await until(()=>w.state.players.get(b.sessionId).offer===0);
w.send("stake",50);
await until(()=>b.state.players.get(w.sessionId).offer===50);
b.send("stake",50);
await until(()=>w.state.phase==="active");
for(const [r,from,to] of [[w,53,45],[b,12,28],[w,54,38],[b,3,39]]){
 const count=w.state.moveCount;
 r.send("move",{from,to});
 await until(()=>w.state.moveCount===count+1);
}
await until(()=>w.balance===950 && b.balance===1050);
assert.equal(w.state.status,"checkmate");
w.send("stake",25);b.send("stake",25);
await until(()=>w.state.phase==="active");
assert.equal(w.state.players.get(w.sessionId).color,"b");
w.send("draw","offer");
await until(()=>b.state.drawBy==="b");
b.send("draw","accept");
await until(()=>w.state.status==="draw");
assert.equal(w.balance,950);
w.send("stake",50);b.send("stake",50);
await until(()=>w.state.phase==="active");
await b.leave();
await until(()=>w.balance===1000 && w.state.status==="forfeit");
await w.leave();
tables.splice(0);
halls[4].send("back");halls[5].send("back");
console.log("Chess stakes, mate, rematch, draw and forfeit ok");
const partyMembers=halls.slice(-3);
const partyViews=new Map();
for(const h of partyMembers){
  h.onMessage("party",s=>partyViews.set(h,s));
  h.send("party",{type:"join"});
}
async function waitParty(condition){
  for(let i=0;i<120;i++){
    if(condition())return;
    await delay(50);
  }
  throw Error("Party timeout");
}
await waitParty(()=>partyMembers.every(h=>partyViews.get(h)?.players.length===3));
const host=partyMembers.find(h=>partyViews.get(h).players[0].id===h.sessionId);
const guest=partyMembers.find(h=>h!==host);
host.send("party",{type:"mode",mode:"bar"});
host.send("party",{type:"start"});
await waitParty(()=>partyViews.get(guest)?.phase==="ready");
guest.send("party",{type:"input",x:1,z:0});
await waitParty(()=>partyViews.get(host)?.players.find(p=>p.id===guest.sessionId)?.vx>0);
host.send("party",{type:"leave"});
await waitParty(()=>partyViews.get(guest)?.goal===8 && partyViews.get(host)===null);
assert.equal(partyViews.get(guest).phase,"play");
console.log("Party controls and host departure ok");
await Promise.all(halls.splice(0).map(t=>t.leave()));
const name=id+0;
assert.equal((await api('admin',{name,operation:'stats'})).status,403);
assert.equal((await api('admin',{name,operation:'credit',amount:123},"",true)).chips,1123);
await stop();
await start();
assert.equal((await api('session',{},cookie)).name,name);
assert.equal((await api('admin',{name,operation:'stats'},"",true)).chips,1123);
assert.equal((await api('admin',{name,operation:'promote'},"",true)).status,200);
assert.equal((await api('session',{},cookie)).admin,true);
assert.equal((await api('admin',{name:id+1,operation:'stats'},cookie)).status,200);
await api('logout',{},cookie);
assert.equal((await api('session',{},cookie)).name,null);
assert.equal((await api('login',{name,password:'wrong-pass-001'})).status,401);
const login=await api('login',{name:name.toUpperCase(),password:'trial-only-001'});
assert.equal(login.name,name);
assert.equal((await api('register',{name,password:'trial-only-001'})).status,409);
await api('admin',{name,operation:'ban'},"",true);
assert.equal((await api('session',{},login.cookie)).name,null);
console.log("restart, balance, session, password, moderation ok");
}finally{await Promise.allSettled([...tables,...halls].map(t=>t.leave()));await stop();rmSync(dir,{recursive:true,force:true})}

import type { IncomingMessage } from "node:http";
import { isIP } from "node:net";

export function loopback(peer?:string) {
  return peer==="127.0.0.1" || peer==="::1" || peer==="::ffff:127.0.0.1";
}

// Caddy remplace systématiquement cet en-tête en mode Freebox direct.
export function clientAddress(req:IncomingMessage) {
  const peer=req.socket.remoteAddress;
  const forwarded=req.headers["x-dysino-peer"];
  if(process.env.DYSINO_DIRECT==="1" && loopback(peer) &&
     typeof forwarded==="string" && isIP(forwarded))return forwarded;
  return peer ?? "unknown";
}

export function validOrigin(origin:string|undefined,host:string|undefined) {
  if(origin===undefined)return true; // Clients natifs et sonde du lanceur.
  if(!host)return false;
  if(origin===process.env.DYSINO_ORIGIN || origin==="https://"+host)return true;
  if(process.env.DYSINO_DIRECT==="1")return false;
  if(origin==="http://"+host)return true;
  // En développement, Vite et le serveur WebSocket ont deux ports distincts.
  return host.endsWith(":2567") && origin==="http://"+host.slice(0,-5)+":5173";
}

// Fenêtres individuelles, mémoire bornée même avec beaucoup de sources différentes.
export function limiter(limit:number,period=60_000) {
  const counters=new Map<string,{until:number,count:number}>();
  let sweep=0;
  return (key:string,now=Date.now())=>{
    if(now>=sweep){
      for(const [id,item] of counters)if(item.until<=now)counters.delete(id);
      sweep=now+period;
    }
    const current=counters.get(key);
    if(current && current.until>now)return ++current.count<=limit;
    if(counters.size>=8192 && !current)return false;
    counters.set(key,{until:now+period,count:1});
    return true;
  };
}

const upgrades=limiter(60);
export function allowSocket(req:IncomingMessage){
  return validOrigin(req.headers.origin,req.headers.host) && upgrades(clientAddress(req));
}

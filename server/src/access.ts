import {randomBytes} from "node:crypto";
import type {AuthContext,Client} from "colyseus";

export const internal = randomBytes(32).toString("hex");
export function privateRoom(options: {internal?:string}) {
  if(options?.internal!==internal) throw Error("Entre par le casino.");
}
type Identity = {name:string; wallet:string; visitor?:string; watch?:boolean};
const tickets=new Map<string,Identity & {room:string;reserved?:boolean}>();
const clients=new Map<Client, string>();

export function issue(room:string, identity:Identity){
  const ticket=randomBytes(32).toString("hex");
  tickets.set(ticket,{...identity,room});
  setTimeout(()=>tickets.delete(ticket),30000).unref();
  return {id:room,ticket};
}
// Colyseus appelle cette fonction avant de réserver une place. La reconnexion
// possède son propre jeton et ne passe pas par joinById.
export async function authorizeSeat(_token:string,options:{ticket?:unknown}|null,context:AuthContext){
  const key=options?.ticket;
  if(typeof key!=="string" || !context.req?.url)return false;
  const entry=tickets.get(key);
  if(!entry || entry.reserved || new URL(context.req.url).pathname!=="/matchmake/joinById/"+entry.room)return false;
  entry.reserved=true;
  return true;
}
export function admit(room:string,client:Client,options:{ticket?:string}){
  const key=options?.ticket;
  const entry=key && tickets.get(key);
  if(!entry || entry.room!==room)throw Error("Accès expiré. Reviens au casino.");
  tickets.delete(key);
  clients.set(client,entry.wallet);
  return entry;
}
export function forget(client:Client){clients.delete(client)}
export function disconnect(wallet:string){
  for(const [id,t] of tickets)if(t.wallet===wallet)tickets.delete(id);
  for(const [c,w] of clients)if(w===wallet)c.leave(4001);
}
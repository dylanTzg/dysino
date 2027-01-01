import { randomInt } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { slotMultiplier, slotStakes, type Spin, symbols, tipAmounts, items, type Closet, DEFAULT_CONFIG, REFILL_AMOUNT, REFILL_MS } from "@blackjack/shared";

export interface Balance extends Closet {
  chips: number;
  refillAt: number;
}
const cap = DEFAULT_CONFIG.startingChips;
export function updateBalance(current: Balance, delta: number, now: number): Balance {
  const cap = DEFAULT_CONFIG.startingChips - (current.cash ?? 0);
  let { chips, refillAt } = current;
  if (refillAt && now >= refillAt && chips < cap) {
    const ticks = 1 + Math.floor((now - refillAt) / REFILL_MS);
    chips = Math.min(cap, chips + ticks * REFILL_AMOUNT);
    refillAt = chips === cap ? 0 : refillAt + ticks * REFILL_MS;
  }
  chips += delta;
  if (!Number.isSafeInteger(chips) || chips < 0) throw new Error("Solde invalide");
  return { ...current, chips, refillAt: chips >= cap ? 0 : refillAt || now + REFILL_MS };
}

export function validKey(key: unknown): key is string {
  return typeof key === "string" && /^[a-f0-9]{64}$/.test(key);
}

// Une seule table active par portefeuille. Aucun identifiant privé dans les états Colyseus.
export class WalletStore {
  private active = new Map<string, Balance>();
  constructor(private directory: string) {}
  private path(key: string) {
    if (!validKey(key)) throw new Error("Identifiant invité invalide");
    return join(this.directory, key + ".json");
  }
  read(key: string, now = Date.now()): Balance {
    const file = this.path(key);
    const active = this.active.get(key);
    if (active) return updateBalance(active, 0, now);
    if (!existsSync(file)) return { chips: cap, refillAt: 0 };
    const { walletVersion, ...current } = JSON.parse(readFileSync(file, "utf8"));
    // Mise à niveau unique des anciens portefeuilles, sans réduire les gains.
    if (walletVersion === undefined) {
      current.chips = Math.max(current.chips, cap);
      current.refillAt = 0;
      this.save(key, current);
    }
    // La version 2 programmait la première recharge trois minutes après la dépense.
    if (walletVersion === 2 && current.refillAt) {
      current.refillAt += REFILL_MS - 180_000;
      const migrated = updateBalance(current, 0, now);
      this.save(key, migrated);
      return migrated;
    }
    return updateBalance(current, 0, now);
  }
  enter(key: string) {
    if (this.active.has(key))
      throw new Error(
        "Ce portefeuille est déjà à une table. Fermez l’autre partie ou attendez la fin de la reconnexion.",
      );
    const balance = this.read(key);
    this.active.set(key, balance);
    return balance;
  }
  change(key: string, delta: number, now = Date.now(), result:number|boolean=false) {
    const current = this.active.get(key);
    if (!current) throw new Error("Portefeuille fermé");
    const next = updateBalance(current, delta, now);
    if(result!==false){
      const net=result===true?delta:result;
      const field=net>0?"wins":net<0?"losses":"draws";
      next[field]=(next[field]??0)+1;
    }
    if (result!==false || next.chips !== current.chips || next.refillAt !== current.refillAt) {
      this.save(key,next);
      this.active.set(key,next);
    }
    return next;
  }
  // La mise a déjà été prélevée. Ajouter uniquement le retour de l’ancienne
  // manche au solde courant, sans libérer une autre table entre-temps.
  settleAway(key:string, returned:number, net:number) {
    if(!Number.isSafeInteger(returned)||returned<0)throw Error("Retour invalide");
    const occupied=this.active.has(key);
    if(!occupied)this.enter(key);
    try{return this.change(key,returned,Date.now(),net)}
    finally{if(!occupied)this.release(key)}
  }
  // Les deux portefeuilles restent verrouillés pendant la partie. Seul le
  // résultat net est écrit, pour éviter de perdre les mises en cas de redémarrage.
  settleChess(first:string, second:string, net:number) {
    const a=this.active.get(first), b=this.active.get(second);
    if(!a || !b || first===second) throw Error("Portefeuilles indisponibles");
    const now=Date.now();
    const nextA=updateBalance(a,net,now), nextB=updateBalance(b,-net,now);
    for(const [balance,delta] of [[nextA,net],[nextB,-net]] as const){
      const field=delta>0?"wins":delta<0?"losses":"draws";
      balance[field]=(balance[field]??0)+1;
    }
    this.save(first,nextA);
    try { this.save(second,nextB); }
    catch(error){ this.save(first,a); throw error; }
    this.active.set(first,nextA);
    this.active.set(second,nextB);
  }

  transfer(fromKey:string,toKey:string,amount:number,now=Date.now()) {
    if(fromKey===toKey)throw Error("Choisis un autre joueur.");
    if(!Number.isSafeInteger(amount)||amount<=0)throw Error("Montant invalide");
    if(this.active.has(fromKey)||this.active.has(toKey))
      throw Error("Terminez la partie en cours avant un transfert.");
    const sender=this.read(fromKey,now);
    const recipient=this.read(toKey,now);
    if(sender.chips<amount)throw Error("Solde insuffisant");
    const nextSender=updateBalance(sender,-amount,now);
    const nextRecipient=updateBalance(recipient,amount,now);
    this.save(fromKey,nextSender);
    try{
      this.save(toKey,nextRecipient);
    }catch(error){
      try{this.save(fromKey,sender)}catch{}
      throw error;
    }
    return {sender:nextSender,recipient:nextRecipient};
  }

  arcade(key:string,delta:number,stake=0){
    if(this.active.has(key))throw Error("Quitte la table avant de jouer.");
    const p=this.read(key);
    if(p.chips<stake)throw Error("Pas assez de jetons.");
    const next=updateBalance(p,delta,Date.now());
    this.save(key,next);
    return next;
  }
  spin(key:string,stake:unknown){
    if(typeof stake!=="number"||!slotStakes.some(n=>n===stake))throw Error("Mise invalide.");
    const reels=Array.from({length:3},()=>randomInt(symbols.length));
    const result:Spin={reels,stake,paid:stake*slotMultiplier(reels)};
    return {result,profile:this.arcade(key,result.paid-stake,stake)};
  }
  transact(key:string, place:string, action:string, value:unknown) {
    if(this.active.has(key)) throw Error("Quitte la table avant un achat.");
    const p=this.read(key);
    const cash=p.cash??0;
    if(action==="tip"){
      if(place!=="club"||!tipAmounts.some(n=>n===value)||typeof value!=="number")throw Error("Pourboire invalide");
      if(value>p.chips)throw Error("Pas assez de jetons");
      const next=updateBalance(p,-value,Date.now());
      this.save(key,next);
      return next;
    }
    if(place==="atm" && (action==="withdraw"||action==="deposit")){
      if(typeof value!=="number"||!Number.isSafeInteger(value)||value<1)throw Error("Montant invalide");
      const amount=action==="withdraw"?value:-value;
      if(amount>p.chips || -amount>cash)throw Error("Solde insuffisant");
      p.chips-=amount; p.cash=cash+amount;
    }else{
      const item=items.find(i=>i.id===value);
      if(!item) throw Error("Article inconnu");
      const owned=p.owned??[];
      if(action==="drink" && item.type==="bar"){
        const n=p.drinks?.[item.id]??0;
        if(!n)throw Error("Verre vide");
        p.drinks={...p.drinks,[item.id]:n-1};
      }else if(place===(item.type==="bar"?"bar":"shop") && action==="buy"){
        if(cash<item.cost)throw Error("Passe au distributeur pour retirer des espèces.");
        if(item.type==="bar"){
          p.drinks={...p.drinks,[item.id]:(p.drinks?.[item.id]??0)+1};
        }else{
          if(owned.includes(item.id))throw Error("Déjà acheté");
          p.owned=[...owned,item.id];p[item.type]=item.id;
        }
        p.cash=cash-item.cost;
      }else if(action==="equip" && item.type!=="bar" && owned.includes(item.id)){
        p[item.type]=p[item.type]===item.id?"":item.id;
      }else throw Error("Action indisponible");
    }
    const next=updateBalance(p,0,Date.now());
    this.save(key,next);
    return next;
  }
  private save(key:string,next:Balance){
      const path = this.path(key);
      mkdirSync(this.directory, { recursive: true });
      writeFileSync(path + ".tmp", JSON.stringify({ ...next, walletVersion: 3 }), { mode: 0o600 });
      renameSync(path + ".tmp", path);

  }
  release(key: string) {
    this.active.delete(key);
  }
}
export const wallets = new WalletStore(process.env.DYSINO_WALLETS || fileURLToPath(new URL("../../.wallets/", import.meta.url)));

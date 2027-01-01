import {clientAddress, limiter, loopback, validOrigin} from "./security";
import {PGlite} from "@electric-sql/pglite";
import {createHash,randomBytes,scrypt,timingSafeEqual} from "node:crypto";
import {fileURLToPath} from "node:url";
import express, {type Application} from "express";
import {matchMaker} from "colyseus";
import {validKey,wallets} from "./game/wallet";
import {disconnect,internal,issue} from "./access";

const hex=()=>randomBytes(32).toString("hex");
const digest=(token:string)=>createHash("sha256").update(token).digest("hex");
const hash=(pass:string,salt:string)=>new Promise<Buffer>((resolve,reject)=>{
  scrypt(pass,salt,64,{N:131072,r:8,p:1,maxmem:160*1024*1024},(err,key)=>err?reject(err):resolve(key));
});
type Account={wallet:string;name:string;salt:string;verifier:string;banned:boolean;admin:boolean};
const lifetime=30*24*3600*1000;
const normalized=(value:unknown)=>typeof value==="string"?value.normalize("NFKC").trim():"";

export async function database(path=process.env.DYSINO_DB || fileURLToPath(new URL("../.wallets/accounts",import.meta.url))){
  const db=new PGlite(path);
  await db.exec(`
    CREATE TABLE IF NOT EXISTS accounts (
      username text PRIMARY KEY, name text NOT NULL, wallet text UNIQUE NOT NULL,
      salt text NOT NULL, verifier text NOT NULL, banned boolean NOT NULL DEFAULT false,
      session_hash text UNIQUE, expires bigint
    );
    ALTER TABLE accounts ADD COLUMN IF NOT EXISTS admin boolean NOT NULL DEFAULT false;`);
  return db;
}

export function accounts(app:Application,db:PGlite){
  let hall:Promise<string>|undefined;
  const api=limiter(150), auth=limiter(25), byAccount=limiter(10), admin=limiter(30);
  let active=0;
  const queue:Array<()=>void>=[];
  app.use("/api",(req,res,next)=>{
    res.setHeader("Cache-Control","no-store");
    if(!api(clientAddress(req)))return res.status(429).json({error:"Trop de requêtes. Réessaie dans un instant."});
    next();
  },express.json({limit:"4kb",inflate:false}));
  app.use("/api",(err:unknown,_req:express.Request,res:express.Response,_next:express.NextFunction)=>{
    const code=(err as {status?:number})?.status;
    res.status(code===413||code===415?code:400).json({error:"Données invalides."});
  });
  app.post("/api/:action",async(req,res)=>{
    const fail=(message:string,status=400)=>res.status(status).json({error:message});
    const origin=req.headers.origin;
    if(!req.is("application/json")||req.headers["x-dysino"]!=="1"||
       !validOrigin(origin,req.headers.host))return fail("Origine refusée",403);
    const action=req.params.action;
    const token=req.headers.cookie?.match(/(?:^|; *)dysino=([0-9a-f]{64})(?:;|$)/)?.[1];
    const cookie={httpOnly:true,sameSite:"lax" as const,path:"/",secure:process.env.DYSINO_DIRECT==="1"||req.secure||req.headers.origin?.startsWith("https:")||process.env.DYSINO_HTTPS==="1"};
    const {name,password,guest,remember}=req.body??{};
    const display=normalized(name),username=display.toLowerCase();
    try{
      if(action==="admin"){
        if(!admin(clientAddress(req)))return fail("Trop de requêtes.",429);
        const secret=process.env.DYSINO_ADMIN_KEY;
        const owner=!!secret && secret.length>=32 && loopback(req.socket.remoteAddress) &&
          !req.headers["x-dysino-peer"] && !req.headers["x-forwarded-for"] &&
          timingSafeEqual(Buffer.from(digest(req.headers.authorization??"")),Buffer.from(digest("Bearer "+secret)));
        const moderator=token && (await db.query<Account>("SELECT wallet FROM accounts WHERE session_hash=$1 AND expires>$2 AND admin AND NOT banned",[digest(token),Date.now()])).rows[0];
        if(!owner&&!moderator)return fail("Accès refusé",403);
        const account=(await db.query<Account>("SELECT * FROM accounts WHERE username=$1",[username])).rows[0];
        if(!account)return fail("Compte introuvable",404);
        const {operation,amount}=req.body;
        if(owner && (operation==="promote"||operation==="demote")){
          await db.query("UPDATE accounts SET admin=$1 WHERE username=$2",[operation==="promote",username]);
        }else if(!owner && account.admin && operation!=="stats")return fail("Compte protégé",403);
        else if(operation==="ban"||operation==="unban"){
          await db.query("UPDATE accounts SET banned=$1,session_hash=NULL WHERE username=$2",[operation==="ban",username]);
          disconnect(account.wallet);
        }else if(operation==="credit"){
          if(!Number.isSafeInteger(amount)||amount<=0)return fail("Crédit invalide");
          try{wallets.arcade(account.wallet,amount)}catch{return fail("Crédit impossible pendant une partie ou montant invalide")}
        }else if(operation!=="stats")return fail("Opération inconnue");
        return res.json({name:account.name,...wallets.read(account.wallet)});
      }
      if(action==="logout"){
        if(token){
          const removed=await db.query<Account>("UPDATE accounts SET session_hash=NULL WHERE session_hash=$1 RETURNING wallet",[digest(token)]);
          if(removed.rows[0])disconnect(removed.rows[0].wallet);
        }
        res.clearCookie("dysino",cookie);
        return res.json({ok:true});
      }
      let user:Account|undefined;
      if(action==="register"||action==="login"){
        if(!/^[\p{L}\p{N}_ .'-]{2,20}$/u.test(display)||typeof password!=="string"||password.length<10||password.length>128)
          return fail("Pseudo de 2 à 20 caractères et mot de passe de 10 à 128 caractères requis.");
        const ip=clientAddress(req);
        if(queue.length>=16 || !auth(ip) || !byAccount(ip+"|"+username))
          return fail("Trop de tentatives. Réessaie dans un instant.",429);
        // Deux calculs simultanés pour borner la mémoire utilisée par scrypt.
        if(active>=2)await new Promise<void>(resolve=>queue.push(resolve));
        else active++;
        try{
          if(action==="register"){
            const salt=hex();
            const verifier=(await hash(password,salt)).toString("hex");
            const wallet=validKey(guest)?guest:hex();
            user=(await db.query<Account>("INSERT INTO accounts(username,name,wallet,salt,verifier) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING *",[username,display,wallet,salt,verifier])).rows[0];
            if(!user)return fail("Pseudo ou profil invité déjà utilisé.",409);
          }else{
            user=(await db.query<Account>("SELECT * FROM accounts WHERE username=$1",[username])).rows[0];
            const computed=await hash(password,user?.salt??hex());
            if(!user||user.banned||!timingSafeEqual(computed,Buffer.from(user.verifier,"hex")))return fail("Pseudo ou mot de passe incorrect.",401);
          }
        }finally{
          const next=queue.shift();
          if(next)next();else active--;
        }
        const fresh=hex();
        const updated=await db.query("UPDATE accounts SET session_hash=$1,expires=$2 WHERE wallet=$3 AND NOT banned RETURNING wallet",[digest(fresh),Date.now()+lifetime,user.wallet]);
        if(!updated.rows.length)return fail("Connexion refusée.",403);
        disconnect(user.wallet);
        res.cookie("dysino",fresh,{...cookie,...(remember?{maxAge:lifetime}:{})});
      }else if(action==="session" && token){
        user=(await db.query<Account>("SELECT name,wallet,admin FROM accounts WHERE session_hash=$1 AND expires>$2 AND NOT banned",[digest(token),Date.now()])).rows[0];
      }
      if(!user)return res.json({name:null});
      hall??=matchMaker.createRoom("hall",{internal}).then(r=>r.roomId).catch(e=>{hall=undefined;throw e});
      return res.json({name:user.name,admin:user.admin,...issue(await hall,{name:user.name,wallet:user.wallet})});
    }catch(error){
      console.error("Erreur du service de comptes",error instanceof Error?error.name:"");
      return fail("Connexion indisponible. Réessaie.",503);
    }
  });
}
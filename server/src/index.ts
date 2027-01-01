import { Hall } from "./rooms/Hall";
import { accounts,database } from "./accounts";
import {existsSync,mkdirSync,unlinkSync} from "node:fs";
import { RouletteRoom } from "./rooms/RouletteRoom";
import { ChessRoom } from "./rooms/ChessRoom";
import { Server } from "colyseus";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { BlackjackRoom } from "./rooms/BlackjackRoom";
import { fileURLToPath } from "node:url";

import { createServer } from "node:http";
import { allowSocket } from "./security";

const port = Number(process.env.PORT ?? 2567);
const root = fileURLToPath(new URL("../../client/dist/", import.meta.url));

mkdirSync(fileURLToPath(new URL("../.wallets/",import.meta.url)),{recursive:true});
const db=await database();
const gameServer = new Server({
  transport: new WebSocketTransport({
    server:createServer({headersTimeout:10_000, requestTimeout:20_000, keepAliveTimeout:5_000}),
    verifyClient:({req}:{req:import('node:http').IncomingMessage})=>allowSocket(req),
    maxPayload:4096,
    perMessageDeflate:false,
  }),
  express: (app) => {
    app.disable("x-powered-by");
    app.use((_req,res,next)=>{
      res.set({
        "X-Content-Type-Options":"nosniff",
        "X-Frame-Options":"DENY",
        "Referrer-Policy":"no-referrer",
        "Permissions-Policy":"camera=(), microphone=(), geolocation=()",
        "Content-Security-Policy":"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob: data:; connect-src 'self' blob: data:; worker-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      });
      next();
    });
    // Un seul port pour le client compilé, les requêtes HTTP et les WebSockets.
    app.get("/", (_req: any, res: any) => res.sendFile("index.html", { root }));
    app.get("/dysino.svg", (_req: any, res: any) => res.sendFile("dysino.svg", { root }));
    app.get("/assets/:file", (req: any, res: any) => {
      if (!/^[\w.-]+\.(js|css|svg|png|woff2|glb)$/.test(req.params.file)) return res.sendStatus(404);
      res.sendFile("assets/" + req.params.file, { root });
    });
    accounts(app,db);
    // Sonde de santé pour Railway / Fly.io / Docker.
    app.get("/health", (_req: any, res: any) => {
      res.json({ ok: true, service: "the-dysino" });
    });
  },
});

gameServer.onShutdown(()=>db.close());
gameServer.define("hall", Hall);
gameServer.define("roulette", RouletteRoom);
gameServer.define("blackjack", BlackjackRoom);
gameServer.define("chess", ChessRoom);

gameServer
  .listen(port,process.env.DYSINO_DIRECT==="1" ? "127.0.0.1" : process.env.DYSINO_BIND)
  .then(() => {
    const stopFile=process.env.DYSINO_STOP_FILE;
    if(stopFile && process.env.DYSINO_DIRECT==="1"){
      if(existsSync(stopFile))unlinkSync(stopFile);
      const monitor=setInterval(()=>{
        if(!existsSync(stopFile))return;
        clearInterval(monitor);
        unlinkSync(stopFile);
        void gameServer.gracefullyShutdown(true);
      },1000);
      monitor.unref();
    }
    console.log(`[casino] Serveur Colyseus à l'écoute sur le port ${port}`);
  })
  .catch((err) => {
    console.error("[casino] Échec du démarrage :", err);
    process.exit(1);
  });



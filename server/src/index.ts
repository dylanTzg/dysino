import { Hall } from "./rooms/Hall";
import { validKey, wallets } from "./game/wallet";
import { RouletteRoom } from "./rooms/RouletteRoom";
import { ChessRoom } from "./rooms/ChessRoom";
import { Server } from "colyseus";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { BlackjackRoom } from "./rooms/BlackjackRoom";
import { fileURLToPath } from "node:url";

const port = Number(process.env.PORT ?? 2567);
const root = fileURLToPath(new URL("../../client/dist/", import.meta.url));

const gameServer = new Server({
  transport: new WebSocketTransport({}),
  express: (app) => {
    // Un seul port pour le client compilé, les requêtes HTTP et les WebSockets.
    app.get("/", (_req: any, res: any) => res.sendFile("index.html", { root }));
    app.get("/dysino.svg", (_req: any, res: any) => res.sendFile("dysino.svg", { root }));
    app.get("/assets/:file", (req: any, res: any) => {
      if (!/^[\w.-]+\.(js|css|svg|png|woff2)$/.test(req.params.file)) return res.sendStatus(404);
      res.sendFile("assets/" + req.params.file, { root });
    });
    app.get("/balance", (req: any, res: any) => {
      const key = req.headers.authorization?.slice(7);
      if (!validKey(key)) {
        res.status(400).end();
        return;
      }
      res.setHeader("Cache-Control", "no-store");
      res.json(wallets.read(key));
    });
    // Sonde de santé pour Railway / Fly.io / Docker.
    app.get("/health", (_req: any, res: any) => {
      res.json({ ok: true, service: "the-dysino" });
    });
  },
});

gameServer.define("hall", Hall);
gameServer.define("roulette", RouletteRoom);
gameServer.define("blackjack", BlackjackRoom);
gameServer.define("chess", ChessRoom);

gameServer
  .listen(port)
  .then(() => {
    console.log(`[casino] Serveur Colyseus à l'écoute sur le port ${port}`);
  })
  .catch((err) => {
    console.error("[casino] Échec du démarrage :", err);
    process.exit(1);
  });



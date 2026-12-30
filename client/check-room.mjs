import { Client } from "@colyseus/sdk";
import { randomBytes } from "node:crypto";

const base = new URL(process.argv[2]);
base.protocol = base.protocol === "https:" ? "wss:" : "ws:";
const timeout = setTimeout(() => {
  console.error("La connexion multijoueur n’a pas répondu.");
  process.exit(1);
}, 18000);
const guest = () => ({ name: "Test", wallet: randomBytes(32).toString("hex") });
try {
  const host = await new Client(base.origin).create("blackjack", guest());
  try {
    const peer = await new Client(base.origin).joinById(host.roomId, guest());
    await peer.leave();
  } finally {
    await host.leave();
  }
} catch (error) {
  console.error("Échec du test multijoueur", error.message);
  process.exitCode = 1;
} finally {
  clearTimeout(timeout);
}

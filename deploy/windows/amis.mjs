import { spawn, fork, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, writeFile, access } from "node:fs/promises";
import { join } from "node:path";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { probe, publicLink } from "./invitation.mjs";
import { freeboxAddress, runFreebox } from "./freebox.mjs";

const origin = "http://127.0.0.1:2567";
const workspace = new URL("../../", import.meta.url);
const sessionCheck = fileURLToPath(new URL("client/check-room.mjs", workspace));
const pinggyWorker = fileURLToPath(new URL("./pinggy.cjs", import.meta.url));
const local = process.argv.includes("--local");
const alternate = process.argv.includes("--localhost-run");
const cloudflare = process.argv.includes("--cloudflare");
const freebox = process.argv.includes("--freebox");
const freeboxDirect = process.argv.includes("--freebox-direct");
const address = freeboxDirect ? await freeboxAddress() : undefined;
let server;
let tunnel;
function stop() {
  tunnel?.kill();
  server?.kill();
}
process.on("exit", stop);
process.on("SIGINT", () => process.exit());
process.on("SIGTERM", () => process.exit());

const ready = async () => (await probe(origin)).ok;

async function checkLink(link, child, timeout = alternate ? 240000 : 45000) {
  console.log("Vérification de l’accès Internet avant de partager le lien…");
  let previous;
  const start = Date.now();
  while (child.exitCode === null && child.signalCode === null) {
    const result = await probe(link);
    if (child.exitCode !== null || child.signalCode !== null) return false;
    if (result.ok) {
      console.log("Vérification du service de connexion…");
      const test = spawn(process.execPath, [sessionCheck, link], {
        stdio: "inherit",
        timeout: 24000,
      });
      const [code] = await once(test, "close");
      if (code !== 0 || child.exitCode !== null) return false;
      console.log(
        local
          ? "Service de connexion disponible."
          : "\n  LIEN VÉRIFIÉ   " +
              link +
              "\n\nOuvre cette adresse, connecte-toi puis clique sur « Copier le lien ».\n",
      );
      if (!local && process.platform === "win32") {
        spawn("rundll32.exe", ["url.dll,FileProtocolHandler", link], { windowsHide: true }).on(
          "error",
          () => console.log("Ouvre le lien ci-dessus dans ton navigateur."),
        );
      }
      return true;
    }
    if (result.reason !== previous) {
      console.log("En attente — " + result.reason);
      previous = result.reason;
    }
    if (Date.now() - start > timeout) return false;
    await new Promise((resolve) => setTimeout(resolve, 4000));
  }
}

async function runtime() {
  const dir = join(process.env.LOCALAPPDATA, "TheDysino", "pinggy");
  const bin = join(dir, "node_modules", "node-win-x64", "bin", "node.exe");
  const sdk = join(dir, "node_modules", "@pinggy", "pinggy");
  try {
    await access(bin);
    await access(join(sdk, "lib", "addon.node"));
    return bin;
  } catch {
    console.log("Installation du module Pinggy pour Windows…");
    await mkdir(dir, { recursive: true });
    execFileSync(
      "cmd.exe",
      [
        "/d",
        "/c",
        "npm install --ignore-scripts --no-audit --no-fund node-win-x64@24.24.0 @pinggy/pinggy@0.6.1",
      ],
      { cwd: dir, stdio: "inherit" },
    );
    const file = "addon-v0.6.1-node-v137-win32-x64.tar.gz";
    const response = await fetch(
      "https://github.com/Pinggy-io/sdk-nodejs/releases/download/0.6.1/" + file,
    );
    const data = Buffer.from(await response.arrayBuffer());
    if (
      createHash("sha256").update(data).digest("hex") !==
      "4f162c3751abbcb33a84051a2d7324130189974aef3f8da49e52fc1754333d35"
    )
      throw new Error("Téléchargement de Pinggy invalide.");
    await writeFile(join(dir, file), data);
    execFileSync("tar.exe", ["-xzf", file, "-C", sdk], { cwd: dir });
    return bin;
  }
}

async function cloudflaredRuntime() {
  const dir = join(process.env.LOCALAPPDATA, "TheDysino", "cloudflare");
  const exe = join(dir, "cloudflared.exe");
  try {
    await access(exe);
    return exe;
  } catch {
    console.log("Installation de cloudflared (tunnel Cloudflare)…");
    await mkdir(dir, { recursive: true });
    const version = "2026.12.2";
    const response = await fetch(
      "https://github.com/cloudflare/cloudflared/releases/download/" +
        version +
        "/cloudflared-windows-amd64.exe",
    );
    const data = Buffer.from(await response.arrayBuffer());
    if (
      createHash("sha256").update(data).digest("hex") !==
      "6957105acaf646bd45a85f651057bde93738a7124dc41d6324f8abfe530a7264"
    )
      throw new Error("Téléchargement de cloudflared invalide.");
    await writeFile(exe, data);
    return exe;
  }
}

async function startCloudflare() {
  const child = (tunnel = spawn(
    await cloudflaredRuntime(),
    ["tunnel", "--url", origin, "--no-autoupdate"],
    { stdio: ["ignore", "pipe", "pipe"] },
  ));
  const closed = once(child, "close");
  let log = "";
  const address = new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), 90000);
    child.once("close", () => {
      clearTimeout(timer);
      resolve(null);
    });
    const onData = (chunk) => {
      log = (log + chunk).slice(-6000);
      const url = publicLink(log);
      if (url) {
        clearTimeout(timer);
        resolve(url);
      }
    };
    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
  });
  const link = await Promise.race([address, closed.then(() => null)]);
  if (!link || new URL(link).protocol !== "https:" || !(await checkLink(link, child))) {
    child.kill();
    console.error("Aucune adresse vérifiée.", log.slice(-900));
    return false;
  }
  await closed;
  console.log("Session terminée. Relance le jeu pour obtenir un nouveau lien.");
  return true;
}

async function startPinggy() {
  const child = (tunnel = fork(pinggyWorker, [], { execPath: await runtime() }));
  const closed = once(child, "close");
  const link = await Promise.race([
    once(child, "message").then(([url]) => url),
    closed.then(() => null),
  ]);
  if (!link || new URL(link).protocol !== "https:" || !(await checkLink(link, child))) {
    child.kill();
    return false;
  }
  await closed;
  console.log("Session terminée. Relance le jeu pour obtenir un nouveau lien.");
  return true;
}

if (freeboxDirect && await ready()) throw Error("Le port 2567 est déjà utilisé. Ferme l’ancien serveur avant de lancer Freebox direct.");
if (!(await ready())) {
  server = spawn(process.execPath, ["--import", "tsx", "src/index.ts"], {
    cwd: new URL("server/", workspace),
    stdio: "inherit",
    env: { ...process.env, PORT: "2567", DYSINO_BIND:"127.0.0.1",
      DYSINO_STOP_FILE:freeboxDirect ? fileURLToPath(new URL("server/.wallets/freebox.stop",workspace)) : "",
      DYSINO_DIRECT:freeboxDirect?"1":"0" },
  });
  server.once("exit", () => process.exit(1));
  for (let i = 0; i < 50 && !(await ready()); i++)
    await new Promise((resolve) => setTimeout(resolve, 300));
}
if (!(await ready()) || !(await fetch(origin)).ok)
  throw new Error("Serveur de jeu indisponible sur le port 2567.");
console.log("Jeu local prêt sur " + origin);
if (local) {
  if (!(await checkLink(origin, { exitCode: null, signalCode: null }))) process.exit(1);
}
async function share() {
  if (cloudflare) return startCloudflare();
  if (!alternate) return startPinggy();
  const command = "ssh";
  const args = [
    "-T",
    "-o",
    "ServerAliveInterval=30",
    "-o",
    "ExitOnForwardFailure=yes",
    "-o",
    "ConnectTimeout=15",
    "-o",
    "IdentitiesOnly=yes",
    "-o",
    "IdentityFile=none",
    "-R",
    "80:127.0.0.1:2567",
    "nokey@localhost.run",
  ];
  const child = (tunnel = spawn(command, args, { stdio: ["inherit", "pipe", "inherit"] }));
  const closed = once(child, "close");
  const stream = child.stdout;
  let log = "";
  const address = new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), 240000);
    child.once("close", () => {
      clearTimeout(timer);
      resolve(null);
    });
    stream.on("data", (chunk) => {
      log = (log + chunk).slice(-6000);
      const url = publicLink(log);
      if (url) {
        clearTimeout(timer);
        resolve(url);
      }
      if (chunk.toString().includes(" ERR ")) console.error(chunk.toString());
    });
  });
  const link = await Promise.race([address, closed.then(() => null)]);
  if (!link) console.error("Aucune adresse reçue.", log.slice(-900));
  if (link && (await checkLink(link, child))) {
    await closed;
    console.log("Le tunnel est fermé. Le lien a expiré.");
    return true;
  }
  child.kill();
  await closed;
  return false;
}

if (freeboxDirect) {
  const { child, closed } = runFreebox(address, origin);
  tunnel = child;
  const verified = await Promise.race([checkLink(address, child, 120000), closed.then(() => false)]);
  if (!verified) {
    if (child.exitCode !== null || child.signalCode !== null) process.exit(1);
    console.log("\nAdresse Freebox à vérifier depuis la 4G/5G : " + address);
    console.log("Vérifie la redirection TCP 443 vers 8443 et le pare-feu Windows.");
    console.log("Garde cette fenêtre ouverte pendant la partie. Ctrl+C pour arrêter.");
  }
  const [code] = await closed;
  process.exitCode = code ?? 1;
} else if (!local) {
  if (freebox) console.log("Freebox avec IPv4 partagée. Aucune redirection de port nécessaire.");
  const via = cloudflare ? "Cloudflare" : alternate ? "localhost.run" : "Pinggy";
  console.log(
    "Ouverture via " + via + ". Garde cette fenêtre ouverte. Ctrl+C pour arrêter.",
  );
  if (cloudflare)
    console.log(
      "Tunnel Cloudflare gratuit, sans compte et sans limite de durée. L'adresse change à chaque lancement.",
    );
  if (!alternate && !cloudflare)
    console.log("Session gratuite de 60 minutes. Une page de confirmation peut apparaître.");
  let success = await share();
  if (!success && !alternate) {
    console.log(
      cloudflare ? "Nouvel essai…" : "Nouvel essai avec une autre adresse Pinggy…",
    );
    success = await share();
  }
  if (!success) {
    console.error(
      alternate
        ? "Aucun lien vérifié via localhost.run."
        : cloudflare
          ? "Cloudflare indisponible. Tu peux essayer Jouer entre amis.cmd via Pinggy."
          : "Pinggy indisponible. Tu peux essayer le mode Freebox direct ou lancer node deploy/windows/amis.mjs --localhost-run.",
    );
    process.exit(1);
  }
}

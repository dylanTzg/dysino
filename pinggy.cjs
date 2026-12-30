const { join } = require("node:path");
const { pinggy } = require(
  join(process.env.LOCALAPPDATA, "TheDysino", "pinggy", "node_modules", "@pinggy", "pinggy"),
);

async function start() {
  const timeout = setTimeout(() => {
    console.error("Pinggy ne répond pas.");
    process.exit(1);
  }, 35000);
  const tunnel = await pinggy.forward({
    forwarding: "127.0.0.1:2567",
    autoReconnect: false,
    connectTimeoutMs: 18000,
  });
  const urls = await tunnel.urls();
  const url = urls.find((value) => value.startsWith("https://"));
  if (!url) throw new Error("Aucune adresse HTTPS reçue de Pinggy.");
  clearTimeout(timeout);
  process.send(url);
  process.on("disconnect", () => process.exit());
  setInterval(async () => {
    if (!(await tunnel.isActive())) process.exit(0);
  }, 4000);
}
start().catch((e) => {
  console.error("Pinggy indisponible.", e.message);
  process.exit(1);
});

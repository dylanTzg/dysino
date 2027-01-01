// Le lanceur ne doit ni inscrire de faux joueurs ni créer de table privée.
const base = new URL(process.argv[2]);
const response = await fetch(new URL("/api/session",base),{
  method:"POST", headers:{"Content-Type":"application/json","X-Dysino":"1",Origin:base.origin},
  body:"{}", signal:AbortSignal.timeout(18000)
});
if(!response.ok || (await response.json()).name!==null)throw Error("Service de connexion indisponible");
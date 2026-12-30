export function publicLink(log) {
  const clean = log.replace(/\x1b\[[0-9;]*m/g, "");
  const pattern =
    /https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:lhr\.life|localhost\.run|localhostrun\.com|trycloudflare\.com)(?=[\s/]|$)/gi;
  // Dernière correspondance : l'URL du tunnel est affichée après les bannières
  // d'accueil, qui peuvent contenir d'autres adresses (ex. admin.localhost.run).
  const matches = [...clean.matchAll(pattern)]
    .map((m) => m[0])
    .filter((url) => !url.includes("admin.localhost.run"));
  return matches.at(-1);
}

export async function probe(base, request = fetch) {
  try {
    const response = await request(base + "/health", {
      signal: AbortSignal.timeout(6000),
      redirect: "manual",
      cache: "no-store",
    });
    if (!response.ok) return { ok: false, reason: "Réponse HTTP " + response.status };
    const body = await response.json().catch(() => null);
    if (body?.ok && body.service === "the-dysino") return { ok: true };
    return { ok: false, reason: "La page reçue ne correspond pas au serveur The Dysino." };
  } catch (error) {
    const code = error.cause?.code ?? error.name;
    const message =
      {
        ENOTFOUND: "Adresse introuvable dans le DNS",
        EAI_AGAIN: "Résolution DNS temporairement indisponible",
        ECONNREFUSED: "Connexion refusée",
        TimeoutError: "Délai de réponse dépassé",
        ECONNRESET: "Connexion interrompue",
      }[code] ?? "Connexion impossible";
    return { ok: false, reason: message + " (" + code + ")" };
  }
}

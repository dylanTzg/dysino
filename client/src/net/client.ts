import { Client } from "@colyseus/sdk";

// Par défaut, le serveur de jeu est joint sur le même hôte que la page :
// « localhost » en local, l'IP de la machine hôte pour les amis sur le
// réseau local. Surchargeable via VITE_COLYSEUS_URL (déploiement, tunnel).
const endpoint = new URL(location.origin);
endpoint.protocol = location.protocol === "https:" ? "wss:" : "ws:";
if (import.meta.env.DEV) endpoint.port = "2567";
const url = import.meta.env.VITE_COLYSEUS_URL || endpoint.origin;

export const shareLink = !["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
export function invitation(code: string) {
  return shareLink ? location.origin + "/?table=" + encodeURIComponent(code) : code;
}

/** Client Colyseus partagé par toute l'application. */
export const gameClient = new Client(url);

const STORAGE_KEY = "blackjack3d.reconnect";

export interface ReconnectInfo {
  token: string;
  name: string;
}

/** Persiste le jeton de reconnexion pour survivre à un rechargement de page. */
export function saveReconnectInfo(info: ReconnectInfo): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(info));
  } catch {
    // Stockage indisponible : ignoré.
  }
}

export function loadReconnectInfo(): ReconnectInfo | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as ReconnectInfo) : null;
  } catch {
    return null;
  }
}

export function clearReconnectInfo(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignoré.
  }
}

// Clé d'invité locale. Seul le serveur enregistre et règle les jetons.
export const guestKey = (() => {
  const storage = "dysino.guest";
  const fresh = Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
  try {
    const saved = localStorage.getItem(storage);
    if (saved && /^[a-f0-9]{64}$/.test(saved)) return saved;
    localStorage.setItem(storage, fresh);
  } catch {
    /* En navigation restreinte, la clé reste en mémoire. */
  }
  return fresh;
})();
export async function fetchBalance(): Promise<{ chips: number; cash?: number; refillAt: number }> {
  const response = await fetch(url.replace(/^ws/, "http").replace(/\/$/, "") + "/balance", {
    headers: { Authorization: "Bearer " + guestKey },
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Solde indisponible");
  return response.json();
}

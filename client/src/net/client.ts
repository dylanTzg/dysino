import { tr } from "../i18n";
﻿import { Client } from "@colyseus/sdk";

// Par défaut, le serveur de jeu est joint sur le même hôte que la page :
// « localhost » en local, l'IP de la machine hôte pour les amis sur le
// réseau local. Surchargeable via VITE_COLYSEUS_URL (déploiement, tunnel).
const endpoint = new URL(location.origin);
endpoint.protocol = location.protocol === "https:" ? "wss:" : "ws:";
if (import.meta.env.DEV) endpoint.port = "2567";
const url = import.meta.env.VITE_COLYSEUS_URL || endpoint.origin;

export const invitation=()=>location.origin+"/";

/** Client Colyseus partagé par toute l'application. */
export const gameClient = new Client(url);

const STORAGE_KEY = "blackjack3d.reconnect";

export interface ReconnectInfo {
  token: string;
  watch?:boolean;
  number?:number;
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

export interface Access {id:string; ticket:string; number?:number; watch?:boolean}
export type Login = {name:string; password:string; register:boolean; remember:boolean; migrate:boolean};
export async function account(form?:Login|"logout"):Promise<Access & {name:string;admin:boolean}>{
  const action=!form?"session":form==="logout"?"logout":form.register?"register":"login";
  const data=typeof form==="object"?{...form,guest:form.migrate?localStorage.getItem("dysino.guest"):undefined}:{};
  const response=await fetch("/api/"+action,{method:"POST",headers:{"Content-Type":"application/json","X-Dysino":"1"},body:JSON.stringify(data)});
  const result=await response.json();
  if(action==="session"&&!result.name&&response.ok)throw Error(tr("Connexion requise"));
  if(!response.ok)throw Error(result.error||tr("Connexion impossible"));
  if(action==="register"&&typeof form==="object"&&form.migrate)localStorage.removeItem("dysino.guest");
  return result;
}

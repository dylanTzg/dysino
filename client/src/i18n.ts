import { useSyncExternalStore } from "react";
import { english } from "./en";

type Language = "fr" | "en";
const storageKey = "dysino.language";
const listeners = new Set<() => void>();
let language: Language = "fr";
try {
  if (localStorage.getItem(storageKey) === "en") language = "en";
} catch { /* Private browsing can block storage. */ }

function updateDocument() {
  if (typeof document !== "undefined") document.documentElement.lang = language;
}
updateDocument();

export function setLanguage(next: Language) {
  language = next;
  updateDocument();
  try { localStorage.setItem(storageKey, next); } catch { /* Keep this session's choice. */ }
  listeners.forEach(refresh => refresh());
}

function subscribe(refresh: () => void) {
  listeners.add(refresh);
  return () => { listeners.delete(refresh); };
}

export function useLanguage() {
  return useSyncExternalStore(subscribe, () => language);
}

export function tr(text: string): string {
  if (language === "fr") return text;
  const key = text.trim();
  return Object.hasOwn(english, key) ? text.replace(key, () => english[key]!) : text;
}

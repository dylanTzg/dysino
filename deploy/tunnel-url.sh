#!/usr/bin/env bash
# Affiche l'adresse publique actuelle du tunnel Cloudflare rapide.
# L'URL change à chaque redémarrage du tunnel (ou de la VM) : relance ce
# script pour obtenir la nouvelle adresse à partager.
url="$(journalctl -u dysino-tunnel --no-pager -n 200 2>/dev/null \
  | grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' | tail -1)"

if [ -z "$url" ] && command -v sudo >/dev/null 2>&1; then
  url="$(sudo journalctl -u dysino-tunnel --no-pager -n 200 2>/dev/null \
    | grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' | tail -1)"
fi

if [ -z "$url" ]; then
  echo "Adresse introuvable : le tunnel vient peut-être de démarrer. Réessaie dans quelques secondes." >&2
  exit 1
fi
echo "$url"

#!/usr/bin/env bash
# Met à jour le jeu sur la VM : git pull, réinstallation, recompilation du
# client, redémarrage du serveur. Les soldes (server/.wallets/) ne sont pas
# touchés. Le tunnel n'a pas besoin d'être redémarré.
#
# Usage : bash deploy/update.sh   (depuis n'importe où, en utilisateur ubuntu)
set -euo pipefail

REPO_DIR="$HOME/dysino"
cd "$REPO_DIR"

git pull --ff-only
pnpm install
pnpm --filter @blackjack/client build
sudo systemctl restart dysino-server
sleep 3
curl -fsS http://localhost:2567/health && echo
echo "Serveur à jour. Adresse publique :"
bash deploy/tunnel-url.sh

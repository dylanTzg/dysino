#!/usr/bin/env bash
# Installation unique de The Dysino sur une VM Ubuntu 24.04 (Oracle Cloud Always Free).
#
# À lancer en utilisateur « ubuntu » (jamais en root), une seule fois :
#   curl -fsSL https://raw.githubusercontent.com/dylanTzg/dysino/main/deploy/vm-setup.sh | bash
# ou, après git clone : bash deploy/vm-setup.sh
#
# Installe Node.js 24 + pnpm 12 + cloudflared, clone le jeu, compile le client,
# puis crée deux services systemd : le serveur de jeu (port local 2567) et le
# tunnel Cloudflare qui l'expose sur une URL publique HTTPS.
set -euo pipefail

if [ "$(id -u)" -eq 0 ]; then
  echo "Erreur : lance ce script en utilisateur normal (ubuntu), pas en root." >&2
  exit 1
fi

REPO_DIR="$HOME/dysino"
REPO_URL="https://github.com/dylanTzg/dysino.git"

echo "==> 1/6 Node.js 24"
if ! command -v node >/dev/null 2>&1 || [ "$(node -v | sed 's/v\([0-9]*\).*/\1/')" -lt 24 ]; then
  curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi
node -v

echo "==> 2/6 pnpm 12 (version du lockfile du projet)"
if ! command -v pnpm >/dev/null 2>&1; then
  sudo npm install -g pnpm@12
fi
pnpm -v

echo "==> 3/6 cloudflared"
if ! command -v cloudflared >/dev/null 2>&1; then
  arch="$(dpkg --print-architecture)" # amd64 ou arm64
  curl -fsSL "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-${arch}.deb" -o /tmp/cloudflared.deb
  sudo dpkg -i /tmp/cloudflared.deb
  rm /tmp/cloudflared.deb
fi
cloudflared --version

echo "==> 4/6 Code du jeu et compilation du client"
if [ ! -d "$REPO_DIR/.git" ]; then
  git clone "$REPO_URL" "$REPO_DIR"
else
  git -C "$REPO_DIR" pull --ff-only
fi
cd "$REPO_DIR"
pnpm install
pnpm --filter @blackjack/client build

echo "==> 5/6 Services systemd (serveur de jeu + tunnel)"
PNPM_BIN="$(command -v pnpm)"
CLOUDFLARED_BIN="$(command -v cloudflared)"

sudo tee /etc/systemd/system/dysino-server.service >/dev/null <<EOF
[Unit]
Description=The Dysino — serveur de jeu Colyseus
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=$(id -un)
WorkingDirectory=${REPO_DIR}
Environment=PORT=2567
Environment=NODE_ENV=production
ExecStart=${PNPM_BIN} --filter @blackjack/server start
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

sudo tee /etc/systemd/system/dysino-tunnel.service >/dev/null <<EOF
[Unit]
Description=The Dysino — tunnel Cloudflare (URL publique HTTPS)
After=network-online.target dysino-server.service
Wants=network-online.target

[Service]
Type=simple
User=$(id -un)
ExecStart=${CLOUDFLARED_BIN} tunnel --url http://localhost:2567 --no-autoupdate
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable --now dysino-server dysino-tunnel

echo "==> 6/6 Vérification"
sleep 5
curl -fsS http://localhost:2567/health && echo
echo
echo "Installation terminée. Adresse publique actuelle du jeu :"
bash "$REPO_DIR/deploy/tunnel-url.sh"

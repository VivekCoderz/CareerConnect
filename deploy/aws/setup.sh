#!/usr/bin/env bash
# One-time setup of a fresh Ubuntu 24.04 Lightsail server (docs/aws-hosting.md).
# Run as the default "ubuntu" user. Safe to run again.
set -euo pipefail

ROOT=/srv/e2job

# 2 GB of swap, so npm ci never runs the 2 GB server out of memory.
if ! swapon --show | grep -q /swapfile; then
  sudo fallocate -l 2G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
fi

sudo apt-get update
sudo apt-get install -y git curl ca-certificates gnupg debian-keyring debian-archive-keyring apt-transport-https unattended-upgrades

# Node.js 24 and PM2 (keeps the API and worker running and restarts them after a reboot).
if ! node -v 2>/dev/null | grep -q '^v24'; then
  curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi
sudo npm install -g pm2
pm2 install pm2-logrotate
sudo env PATH="$PATH" pm2 startup systemd -u "$USER" --hp "$HOME"

# Caddy, for HTTPS.
if ! command -v caddy >/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
  sudo apt-get update
  sudo apt-get install -y caddy
fi

# Read-only GitHub deploy key, so the server can pull the private repo.
mkdir -p ~/.ssh
[ -f ~/.ssh/id_ed25519 ] || ssh-keygen -t ed25519 -N "" -f ~/.ssh/id_ed25519 -C "e2job-lightsail"
grep -q github.com ~/.ssh/known_hosts 2>/dev/null || ssh-keyscan github.com >> ~/.ssh/known_hosts 2>/dev/null

sudo mkdir -p "$ROOT"
sudo chown "$USER" "$ROOT"

echo
echo "Setup done. Add this key to GitHub (repo Settings > Deploy keys, read-only):"
cat ~/.ssh/id_ed25519.pub

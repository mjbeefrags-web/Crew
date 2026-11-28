#!/usr/bin/env bash
# One-time preparation of a fresh Ubuntu VPS. Run as root:
#   bash scripts/vps/bootstrap.sh
# It does NOT deploy the app; it only installs the tools and hardens the box.
set -euo pipefail

REPO_URL="${REPO_URL:-https://github.com/mjbeefrags-web/Crew.git}"
APP_DIR="${APP_DIR:-/srv/crewww}"
DEPLOY_USER="${DEPLOY_USER:-deploy}"

echo "==> System packages"
apt-get update -qq
DEBIAN_FRONTEND=noninteractive apt-get install -y -qq \
  ca-certificates curl git ufw fail2ban unzip jq rsync

echo "==> Docker"
if ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com | sh
fi
systemctl enable --now docker
docker --version
docker compose version

echo "==> Firewall (SSH is allowed first so you cannot lock yourself out)"
ufw allow OpenSSH
ufw --force enable
ufw status

echo "==> Deploy user"
if ! id -u "$DEPLOY_USER" >/dev/null 2>&1; then
  useradd -m -s /bin/bash "$DEPLOY_USER"
  usermod -aG docker "$DEPLOY_USER"
fi

echo "==> Application directory"
mkdir -p "$APP_DIR"
chown -R "$DEPLOY_USER":"$DEPLOY_USER" "$APP_DIR"
if [ ! -d "$APP_DIR/.git" ]; then
  git clone "$REPO_URL" "$APP_DIR"
  chown -R "$DEPLOY_USER":"$DEPLOY_USER" "$APP_DIR"
fi

echo
echo "Done. Next, as $DEPLOY_USER:"
echo "  cd $APP_DIR"
echo "  cp .env.production.example .env.production"
echo "  # edit .env.production with real secrets"
echo "  bash scripts/vps/deploy.sh"

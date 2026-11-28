#!/usr/bin/env bash
# Restore a backup. DESTRUCTIVE: replaces the current database and uploads.
#   bash scripts/vps/restore.sh /var/backups/crewww/20261128T120000Z
set -euo pipefail

SRC="${1:-}"
if [ -z "$SRC" ] || [ ! -f "$SRC/database.dump" ]; then
  echo "Usage: bash scripts/vps/restore.sh <backup-directory>" >&2
  exit 1
fi
read -r -p "This overwrites the live database and uploads. Type RESTORE to continue: " confirm
[ "$confirm" = "RESTORE" ] || { echo "Aborted."; exit 1; }

cd "$(dirname "$0")/../.."
ENV_FILE="${ENV_FILE:-.env.production}"
COMPOSE=(docker compose -f compose.yaml -f compose.prod.yaml --env-file "$ENV_FILE")

echo "==> Stopping API"
"${COMPOSE[@]}" stop api web

echo "==> Restoring database"
"${COMPOSE[@]}" exec -T db pg_restore --clean --if-exists -U "${POSTGRES_USER:-crewww}" -d "${POSTGRES_DB:-crewww}" < "$SRC/database.dump"

echo "==> Restoring uploads"
"${COMPOSE[@]}" run --rm --no-deps -v crewww_uploads_data:/data -v "$SRC:/backup:ro" alpine \
  sh -c 'find /data -mindepth 1 -maxdepth 1 -exec rm -rf {} +; tar -C /data -xzf /backup/uploads.tar.gz'

echo "==> Restarting"
"${COMPOSE[@]}" start api web
"${COMPOSE[@]}" ps
echo "Restore complete. Run the smoke checks from deploy.sh and verify /admin."

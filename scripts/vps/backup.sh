#!/usr/bin/env bash
# Nightly backup: database dump + uploaded images + config.
#   bash scripts/vps/backup.sh
# Add a cron/systemd timer, then copy BACKUP_DIR off-box (R2/B2/S3).
set -euo pipefail

cd "$(dirname "$0")/../.."
ENV_FILE="${ENV_FILE:-.env.production}"
BACKUP_ROOT="${BACKUP_ROOT:-/var/backups/crewww}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
DEST="$BACKUP_ROOT/$STAMP"
mkdir -p "$DEST"

COMPOSE=(docker compose -f compose.yaml -f compose.prod.yaml --env-file "$ENV_FILE")

echo "==> Postgres dump"
"${COMPOSE[@]}" exec -T db pg_dump -U "${POSTGRES_USER:-crewww}" -Fc "${POSTGRES_DB:-crewww}" > "$DEST/database.dump"

echo "==> Uploads"
"${COMPOSE[@]}" run --rm --no-deps -v crewww_uploads_data:/data alpine \
  tar -C /data -czf - . > "$DEST/uploads.tar.gz"

echo "==> Config"
cp "$ENV_FILE" "$DEST/env.production"
cp compose.yaml compose.prod.yaml "$DEST/"

echo "$STAMP" > "$BACKUP_ROOT/latest"

find "$BACKUP_ROOT" -mindepth 1 -maxdepth 1 -type d \
  -mtime +"$RETENTION_DAYS" -exec rm -rf {} +

echo "Backup written to $DEST"
echo " IMPORTANT: copy it off this machine (rclone/B2/S3). A backup on the VPS is not a backup."

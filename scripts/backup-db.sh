#!/usr/bin/env bash
# Timestamped PostgreSQL backup. No secrets printed. Does NOT print credentials.
set -euo pipefail

OUT_DIR="${BACKUP_DIR:-backups}"
mkdir -p "$OUT_DIR"
TS="$(date -u +%Y%m%dT%H%M%SZ)"
FILE="$OUT_DIR/crewww-${TS}.dump"

# Connection is provided by the environment; value is never echoed.
: "${DATABASE_URL:?DATABASE_URL must be set (not printed)}"

# Prefer pg_dump; inside compose use `docker compose exec -T db pg_dump`. See OPERATIONS.md.
if command -v pg_dump >/dev/null 2>&1; then
  pg_dump --format=custom --no-owner --no-privileges "$DATABASE_URL" -f "$FILE"
else
  echo "pg_dump not found; use: docker compose exec -T db pg_dump -U \"\$POSTGRES_USER\" \"\$POSTGRES_DB\" -Fc -f - > \"$FILE\"" >&2
  exit 1
fi

# Integrity check.
if command -v pg_restore >/dev/null 2>&1; then
  pg_restore --list "$FILE" >/dev/null
fi

echo "backup written: $FILE"

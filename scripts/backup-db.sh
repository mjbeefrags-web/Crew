#!/usr/bin/env bash
# Timestamped PostgreSQL backup. No credentials printed. Custom (-Fc) dump.
# Prefers `pg_dump` inside the `db` container (no host DATABASE_URL needed).
set -euo pipefail

OUT_DIR="${BACKUP_DIR:-backups}"
mkdir -p "$OUT_DIR"
TS="$(date -u +%Y%m%dT%H%M%SZ)"
FILE="$OUT_DIR/crewww-${TS}.dump"

COMPOSE_BIN="${COMPOSE_BIN:-docker compose}"
DB_SERVICE="${DB_SERVICE:-db}"
COMPOSE_FILES="${COMPOSE_FILES:-compose.yaml}"

fail() { echo "ERROR: $*" >&2; exit 1; }

# Never echo credentials. Use container env inside `sh -c`.
if command -v docker >/dev/null 2>&1 && $COMPOSE_BIN -f "$COMPOSE_FILES" ps --services 2>/dev/null | grep -qx "$DB_SERVICE"; then
  $COMPOSE_BIN -f "$COMPOSE_FILES" exec -T "$DB_SERVICE" \
    sh -c 'PGPASSWORD="$POSTGRES_PASSWORD" pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB" -Fc --no-owner --no-privileges' \
    > "$FILE" || fail "pg_dump failed (is the '$DB_SERVICE' service running and healthy?)"
elif [ -n "${DATABASE_URL:-}" ] && command -v pg_dump >/dev/null 2>&1; then
  # Fallback: explicit host URL (value never printed).
  pg_dump --format=custom --no-owner --no-privileges "$DATABASE_URL" -f "$FILE" \
    || fail "pg_dump failed"
else
  fail "No reachable '$DB_SERVICE' container and no host pg_dump + DATABASE_URL. Start Compose or set DATABASE_URL."
fi

[ -s "$FILE" ] || fail "backup file is empty: $FILE"

# Integrity verification.
if command -v pg_restore >/dev/null 2>&1; then
  pg_restore --list "$FILE" >/dev/null || fail "pg_restore integrity check failed"
elif command -v docker >/dev/null 2>&1; then
  $COMPOSE_BIN -f "$COMPOSE_FILES" exec -T "$DB_SERVICE" pg_restore --list - < "$FILE" >/dev/null \
    || fail "pg_restore integrity check failed"
fi

echo "backup written: $FILE"

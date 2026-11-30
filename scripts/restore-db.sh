#!/usr/bin/env bash
# Restore a backup into an ISOLATED disposable database. NEVER targets production.
# `pg_restore --clean --if-exists` REPLACES existing objects in the target.
# Not a safe operation against production. No credentials printed.
set -euo pipefail

fail() { echo "ERROR: $*" >&2; exit 1; }

# ---- explicit confirmations (defense in depth) ----
[ "${CONFIRM:-}" = "restore" ] || fail "set CONFIRM=restore"
[ "${CONFIRM_DESTRUCTIVE:-}" = "replace-existing-objects" ] \
  || fail "set CONFIRM_DESTRUCTIVE=replace-existing-objects (pg_restore --clean replaces objects)"
[ "${RESTORE_ISOLATED:-}" = "1" ] || fail "set RESTORE_ISOLATED=1 to confirm an isolated disposable target"

# ---- backup existence + readability + integrity ----
BACKUP="${BACKUP:?set BACKUP=<dump file>}"
[ -e "$BACKUP" ] || fail "backup not found: $BACKUP"
[ -r "$BACKUP" ] || fail "backup not readable: $BACKUP"
[ -s "$BACKUP" ] || fail "backup is empty: $BACKUP"

# ---- target identity ----
RESTORE_DATABASE_URL="${RESTORE_DATABASE_URL:?set RESTORE_DATABASE_URL to an ISOLATED non-production DB (not printed)}"
RESTORE_TARGET_DB="${RESTORE_TARGET_DB:?set RESTORE_TARGET_DB=<db name>}"

# extract db name from URL (last path segment, no query)
url_db() {
  local u="$1"
  u="${u%%\?*}"
  u="${u%/}"
  basename "$u"
}

restored_db="$(url_db "$RESTORE_DATABASE_URL")"
[ -n "$restored_db" ] || fail "cannot determine target database name"
[ "$restored_db" = "$RESTORE_TARGET_DB" ] \
  || fail "target identity mismatch: URL db '$restored_db' != RESTORE_TARGET_DB '$RESTORE_TARGET_DB'"

# ---- never target configured production databases ----
canon() {
  # normalize scheme://user@host:port/db -> scheme://host:port/db (lowercased host)
  python3 - "$1" <<'PY' 2>/dev/null || echo "$1"
import sys, urllib.parse
u = urllib.parse.urlsplit(sys.argv[1])
host = (u.hostname or "").lower()
port = u.port or (5432 if u.scheme.startswith("postgres") else None)
db = (u.path or "").lstrip("/").split("?")[0]
scheme = "postgresql"
print(f"{scheme}://{host}:{port}/{db}")
PY
}

target_canon="$(canon "$RESTORE_DATABASE_URL")"
for prod in "${DATABASE_URL:-}" "${DATABASE_URL_UNPOOLED:-}" "${PRODUCTION_DATABASE_URL:-}"; do
  [ -z "$prod" ] && continue
  if [ "$(canon "$prod")" = "$target_canon" ]; then
    fail "refusing: target matches a configured production database"
  fi
  # also refuse same db name on same host as a configured db
  if [ "$(url_db "$prod")" = "$restored_db" ] && [ "$target_canon" = "$(canon "$prod")" ]; then
    fail "refusing: target db identity matches production"
  fi
done

# hard guard on production-looking names (in addition to explicit identity checks)
case "$restored_db" in
  *prod*|*production*) fail "refusing: target db name looks like production";;
esac

# ---- integrity of backup ----
if command -v pg_restore >/dev/null 2>&1; then
  pg_restore --list "$BACKUP" >/dev/null || fail "backup integrity check failed"
elif command -v docker >/dev/null 2>&1; then
  # verify on the container path too (pg_restore --list reading stdin)
  COMPOSE_BIN="${COMPOSE_BIN:-docker compose}"
  DB_SERVICE="${DB_SERVICE:-db}"
  COMPOSE_FILES="${COMPOSE_FILES:-compose.yaml}"
  "$COMPOSE_BIN" -f "$COMPOSE_FILES" exec -T "$DB_SERVICE" pg_restore --list - < "$BACKUP" >/dev/null \
    || fail "backup integrity check failed"
fi

echo "Restoring '$BACKUP' into ISOLATED '$RESTORE_TARGET_DB' (credentials not shown)."
echo "WARNING: pg_restore --clean --if-exists will REPLACE existing objects in '$RESTORE_TARGET_DB'."


# libpq needs postgresql:// (not postgresql+asyncpg://). Build PG_RESTORE_URL; no printing.
PG_RESTORE_URL="$(printf '%s' "$RESTORE_DATABASE_URL" | sed -e 's|^postgresql+asyncpg://|postgresql://|' -e 's|^postgres+asyncpg://|postgresql://|' -e 's|^postgresql+psycopg2://|postgresql://|' -e 's|^postgres://|postgresql://|')"
COMPOSE_BIN="${COMPOSE_BIN:-docker compose}"
DB_SERVICE="${DB_SERVICE:-db}"
COMPOSE_FILES="${COMPOSE_FILES:-compose.yaml}"

if command -v pg_restore >/dev/null 2>&1; then
  pg_restore --clean --if-exists --no-owner --no-privileges --dbname "$PG_RESTORE_URL" "$BACKUP" \
    || fail "pg_restore failed"
elif command -v docker >/dev/null 2>&1; then
  # run pg_restore inside the db container; restore stream piped via stdin; no creds printed
  $COMPOSE_BIN -f "$COMPOSE_FILES" exec -T "$DB_SERVICE" \
    pg_restore --clean --if-exists --no-owner --no-privileges --dbname "$PG_RESTORE_URL" \
    < "$BACKUP" || fail "pg_restore failed"
else
  fail "no pg_restore host tool and no docker"
fi

echo "restore complete into isolated '$RESTORE_TARGET_DB'."

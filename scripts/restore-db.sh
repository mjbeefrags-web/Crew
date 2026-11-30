#!/usr/bin/env bash
# Restore into an ISOLATED database. NEVER targets production automatically.
# Requires CONFIRM=restore BACKUP=<dump> RESTORE_DATABASE_URL=<isolated, non-prod>.
set -euo pipefail

if [ "${CONFIRM:-}" != "restore" ]; then
  echo "Refusing: set CONFIRM=restore to proceed." >&2
  exit 1
fi
: "${BACKUP:?set BACKUP=<dump file>}"
: "${RESTORE_DATABASE_URL:?set RESTORE_DATABASE_URL to an ISOLATED non-production database (value not printed)}"

# Hard guard: refuse to restore onto production-looking targets.
case "$RESTORE_DATABASE_URL" in
  *prod*|*production*) echo "Refusing: RESTORE_DATABASE_URL looks like production." >&2; exit 1;;
esac

if [ "$RESTORE_DATABASE_URL" = "${DATABASE_URL:-}" ]; then
  echo "Refusing: restore target equals DATABASE_URL." >&2
  exit 1
fi

pg_restore --clean --if-exists --no-owner --no-privileges --dbname "$RESTORE_DATABASE_URL" "$BACKUP"
echo "restored '$BACKUP' into isolated target (not printed)."

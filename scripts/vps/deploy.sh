#!/usr/bin/env bash
# Deploy the current commit on the VPS:
#   bash scripts/vps/deploy.sh
# Images are built in CI and pulled from GHCR when IMAGE_REGISTRY is set;
# otherwise they are built locally. Healthchecks gate the whole stack.
set -euo pipefail

cd "$(dirname "$0")/../.."
ENV_FILE="${ENV_FILE:-.env.production}"
if [ ! -f "$ENV_FILE" ]; then
  echo "Missing $ENV_FILE - create it with the settings listed in README.md (Configuration)." >&2
  exit 1
fi

COMPOSE=(docker compose -f compose.yaml -f compose.prod.yaml --env-file "$ENV_FILE")
OBS=""
if [ "${ENABLE_OBSERVABILITY:-0}" = "1" ]; then
  COMPOSE+=(-f compose.observability.yaml --profile observability)
  OBS=" + observability"
fi

echo "==> Fetching $OBS"
git fetch --all --prune
git reset --hard "${DEPLOY_REF:-origin/$(git branch --show-current)}"
git rev-parse --short HEAD

echo "==> Pulling/building images"
if [ -n "${IMAGE_REGISTRY:-}" ]; then
  "${COMPOSE[@]}" pull
else
  "${COMPOSE[@]}" build
fi

echo "==> Starting stack (waiting for health)"
"${COMPOSE[@]}" up -d --wait --remove-orphans

echo "==> Smoke check"
WEB_PORT="${WEB_PORT:-8080}"
for path in /healthz /api/health; do
  code=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:${WEB_PORT}${path}" || true)
  echo "  $path -> $code"
  [ "$code" = "200" ] || { echo "Smoke check failed: $path" >&2; exit 1; }
done

"${COMPOSE[@]}" ps
echo "==> Cleaning old images"
docker image prune -f >/dev/null
echo "Deployed $(git rev-parse --short HEAD) successfully."

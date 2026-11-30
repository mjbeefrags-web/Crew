#!/usr/bin/env bash
# One command: pull latest `main`, install deps, run the full stack smoothly.
# No secrets printed. Local only. Requires Docker + a running Docker daemon.
set -euo pipefail

BRANCH="${BRANCH:-main}"
REMOTE="${REMOTE:-origin}"

echo "==> git pull --ff-only $REMOTE $BRANCH"
git pull --ff-only "$REMOTE" "$BRANCH"

echo "==> npm ci"
npm ci

echo "==> backend dev deps (best-effort)"
if [ -d backend ]; then
  if [ ! -d backend/.venv ]; then python3 -m venv backend/.venv || python -m venv backend/.venv || true; fi
  # don't fail the whole run if local backend tooling isn't available; Docker runs the API too
  ( cd backend && (.venv/bin/pip install -e ".[dev]" 2>/dev/null || .venv/bin/python -m pip install -e ".[dev]" 2>/dev/null || true) )
fi

echo "==> docker compose up (full stack, waits for health)"
docker compose -f compose.yaml up -d --build --wait

echo "==> ready. API http://127.0.0.1:8000/api/ready ; Web http://127.0.0.1:8080"

# One command (Windows PowerShell): pull latest `main`, install, run smoothly.
# No secrets printed. Requires Docker + a running Docker daemon.
$ErrorActionPreference = "Stop"
$Branch = if ($env:BRANCH) { $env:BRANCH } else { "main" }
$Remote = if ($env:REMOTE) { $env:REMOTE } else { "origin" }

Write-Host "==> git pull --ff-only $Remote $Branch"
git pull --ff-only $Remote $Branch

Write-Host "==> npm ci"
npm ci

Write-Host "==> docker compose up (full stack, waits for health)"
docker compose -f compose.yaml up -d --build --wait

Write-Host "==> ready. API http://127.0.0.1:8000/api/ready ; Web http://127.0.0.1:8080"

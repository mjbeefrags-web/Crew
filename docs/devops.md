# DevOps and operations guide

This guide covers running the project locally, the environment variables,
Docker, production topology, CI/CD, backups, monitoring, security and
troubleshooting. For what the product does, start with
[clientpdf.md](clientpdf.md); for code structure use
[frontend.md](frontend.md) and [backend.md](backend.md).

## Quick reference

| Item | Local (host) | Docker Compose | Production |
| --- | --- | --- | --- |
| Site | `http://localhost:5173` | `http://localhost:8080` | Cloudflare Workers |
| API | `http://127.0.0.1:8000` | internal port 8000 | Railway |
| Database | SQLite by default, or local Postgres 5432 | Postgres 17 on host port 5433 | Neon |
| Cache | none (Redis optional) | Redis 7 on internal 6379 | Upstash |
| Command | `npm run dev` / `uvicorn app.main:app --reload` | `docker compose up --build -d` | push to `main` or `tier1-perf-smoothness` |

## Local development without Docker

Docker is **not required**. Node 20.19+ and Python 3.12/3.13 are enough.

```powershell
# Frontend
npm ci
npm run dev                 # http://localhost:5173
# To use the API instead of mock data:
$env:VITE_DATA_MODE = 'api'
$env:VITE_API_BASE_URL = 'http://127.0.0.1:8000'

# Backend
cd backend
py -3.13 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -e ".[dev]"
alembic upgrade head
python -m app.seed
uvicorn app.main:app --reload
```

The backend reads the root `.env` and `backend/.env`; put host-only database
URLs in `backend/.env` so Compose's `db:5432` default is not overridden. For
host runs that use the root `.env`, override `REDIS_REQUIRED=false`,
`REDIS_URL=` and `FRONTEND_ORIGINS=http://localhost:5173,http://127.0.0.1:5173`
or the API will report Redis missing and reject browser calls from Vite.

A local mirror of the production Neon database (`crewww_live` on
`127.0.0.1:5432`) is refreshed every 15 minutes by a scheduled task. Use it
for browsing only; `npm run sync:db` refreshes it manually. Never put its
host-only URL in the root `.env`. The task is named `Crewww Neon to Local Sync`,
its log is `logs\sync-neon.log`, and the encrypted direct URL lives at
`%LOCALAPPDATA%\crewww\neon-direct.url`. The mirror contains real customer data,
so never use it for a public demo.

## Docker Compose

Services from `compose.yaml`:

| Service | Role | Published |
| --- | --- | --- |
| `web` | Nginx static site + `/api/*` reverse proxy + `/healthz` | `${WEB_PORT:-8080}` on `${WEB_HOST:-127.0.0.1}` |
| `api` | FastAPI/Uvicorn | internal 8000 |
| `migrate` | One-shot Alembic upgrade + seed | — |
| `db` | PostgreSQL 17 with `postgres_data` volume | host `127.0.0.1:${POSTGRES_PORT:-5433}` |
| `redis` | Redis 7 with AOF and `redis_data` volume | internal 6379 |

```powershell
docker compose up --build -d
docker compose ps                    # wait for healthy
docker compose logs -f
docker compose down                  # stop, keep data
docker compose down -v               # destructive reset
docker compose run --rm migrate
```

Optional overlays: `compose.prod.yaml` (production-shaped local/VPS) and
`compose.observability.yaml` (metrics profile). `Dockerfile` builds the
frontend as a plain static Vite build (`BUILD_TARGET=docker`) so Nginx, not
Workers, serves it and the Cloudflare `workerd` binary is not required.

Common failures: WSL unresponsive on Windows (restart WSL or the machine),
port already allocated (change `WEB_PORT`/`POSTGRES_PORT`), stale volume
password (`docker compose down -v`), `migrate` connecting to `127.0.0.1:5432`
(remove a host-only `DATABASE_URL` from the root `.env`), and a stale workerd
install cache (`docker compose build --no-cache web` or `npm ci`).

## Environment variables

`compose.yaml` carries the local defaults; create `.env` to override them, and
keep it out of git (README.md, Configuration). Important values:

| Variable | Purpose | Default / note |
| --- | --- | --- |
| `WEB_HOST`, `WEB_PORT` | Bind address and host port for the site | `127.0.0.1`, `8080`; `0.0.0.0` for LAN demos |
| `POSTGRES_PORT` | Host port for DB tools | `5433` (avoids local Postgres on 5432) |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | Docker database identity | `crewww` / `crewww` / local placeholder |
| `DATABASE_URL`, `DATABASE_URL_UNPOOLED` | App connection and migration connection | Pooled vs direct Neon URLs; asyncpg driver |
| `REDIS_URL`, `REDIS_REQUIRED` | Cache and throttle | `redis://redis:6379/0` in Compose; Upstash `rediss://…` in production |
| `JWT_SECRET` | Token signing | 40+ random characters in staging/production |
| `FRONTEND_ORIGINS` | Exact browser origins allowed by CORS | include scheme **and** port |
| `COOKIE_SECURE` | Secure refresh cookie | false locally, true behind HTTPS |
| `BOOTSTRAP_ADMIN_EMAIL/PASSWORD` | First admin created by seed | demo values; production forbids a non-empty password |
| `VITE_DATA_MODE`, `VITE_API_BASE_URL` | Build-time frontend data source | `mock` locally, `api` + Railway URL in production |
| `VITE_INITIAL_ROUTE`, `VITE_FEATURE_*` | Preview route and feature flags | baked into the web build |
| `VITE_FULFILLMENT_ENDPOINT` | Optional external order hook | empty by default |
| `APP_ENV`, `DEBUG` | Runtime mode | `docker` locally, `production` live with debug off |
| `PAYMENT_MODE`, `EMAIL_MODE`, `AI_PROVIDER` | Mocked integrations | `mock`, `console`, `local` |
| `OWNER_ALERT_EMAIL` | Where "New order" emails go | empty: the shop's own address |
| `STORAGE_ENDPOINT`, `STORAGE_BUCKET`, `STORAGE_REGION`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY` | S3-compatible bucket for product photos | empty: local disk, wiped by every Railway deploy |
| `MAINTENANCE_SCHEDULE` | Daily clean-up in staging/production | `dry-run` (only counts), `on`, `off` |
| `WEB_CONCURRENCY`, `ENABLE_METRICS`, `TRUST_PROXY_HEADERS` | Uvicorn workers, metrics, proxy headers | 2, 0, true in Compose |
| `OAUTH_REDIRECT_BASE`, `OAUTH_SUCCESS_ORIGIN` | Public API origin and storefront return origin for social sign-in | empty locally; required (`https`) in production once a provider is set |
| `GOOGLE_/FACEBOOK_/INSTAGRAM_OAUTH_CLIENT_ID` + `_SECRET` | Social sign-in provider keys | empty; a provider is only offered when both values are set |

Staging/production validation in `app/core/config.py` enforces asyncpg,
secure cookies, Redis, explicit origins, a strong JWT secret, no debug and no
bootstrap password.

## Production topology

```
Visitor
  → Cloudflare Worker (static React app + hashed assets, SPA fallback)
  → fetch(VITE_API_BASE_URL) with credentials
  → Railway FastAPI service (Docker)
  → SQLAlchemy/asyncpg → Neon PostgreSQL (pooled for app, direct for migrations)
  → redis asyncio      → Upstash Redis
```

- **Frontend**: Cloudflare Workers/Pages, free tier; `wrangler.jsonc` holds
  account, worker name and SPA not-found handling. `public/_headers` gives
  fingerprinted assets a year-long immutable cache.
- **Backend**: Railway service `crewww-api`, `railway up` detects
  `backend/Dockerfile`, `PORT=8000`.
- **Database**: Neon with pooled and direct connection strings written by
  `neon deploy`.
- **Cache**: Upstash Redis with TLS and `REDIS_REQUIRED=true`.

Live endpoints:

```
https://crewww-storefront.crewww-storefront.workers.dev
https://crewww-api-production.up.railway.app
```

## Deploying

### Automatic

Pushes to `main` or `tier1-perf-smoothness` run
`.github/workflows/ci-deploy.yml`: frontend typecheck/tests/build, backend
pytest/Ruff, migrations and seed via `railway run`, `railway up`, then
`wrangler deploy`, followed by live smoke checks. Pull requests never deploy.
Required GitHub secrets: `CLOUDFLARE_API_TOKEN`, `RAILWAY_TOKEN`, and optional
`LIVE_ADMIN_EMAIL` / `LIVE_ADMIN_PASSWORD`. Optional variables include
`VITE_API_BASE_URL`, `LIVE_API_URL`, `FRONTEND_ORIGIN`, `LIVE_FRONTEND_URL`,
`RAILWAY_PROJECT_ID` and `RAILWAY_SERVICE_ID`.

### Manual

```powershell
# Frontend (must set production values BEFORE building)
$env:VITE_DATA_MODE = 'api'
$env:VITE_API_BASE_URL = 'https://crewww-api-production.up.railway.app'
npm run deploy                      # npm run build && wrangler deploy

# Backend
cd backend
railway login
railway up --service crewww-api --detach
railway run --service crewww-api alembic upgrade head
railway run --service crewww-api python -m app.seed
```

`npm run refresh:all` performs the full build → Cloudflare → Neon migration +
seed → Railway → live checks + performance budget in one command. It requires
clean local Wrangler/Railway logins and a clean git tree; preview with
`npm run refresh:all -- --dry-run`. It temporarily moves the root `.env` aside
while `railway run` executes so a stale local setting cannot break migrations.

## Operational numbers and guardrails

- **Migrations**: the current Alembic head is `b2c3d4e5f6a7_social_accounts`.
  Chain:
  `78dc8de83270_initial_commerce_schema` →
  `2b7622cd7bb8_bind_guest_orders_to_cart_sessions` →
  `6bcec67530dd_enforce_one_cart_per_customer` →
  `c1a2b3d4e5f6_production_query_indexes` →
  `d4e5f6a7b8c9_analytics_events` →
  `e7f8a9b0c1d2_profile_addresses` →
  `f8a1b2c3d4e5_admin_audit_log` →
  `b2c3d4e5f6a7_social_accounts`. Use migrations, never `create_all`.
- **Backups**: `.github/workflows/backup.yml`, nightly to Cloudflare R2 once its
  secrets exist (it fails loudly until then); every copy is restored into a
  throwaway database first; 14 nightly and 12 weekly copies. RPO 24 h, RTO
  4 h. **WAL archiving / point-in-time recovery is not configured.**
- **Monitoring**: uptime (storefront, health, readiness, TLS expiry), Cloudflare
  Web Analytics for real LCP/INP, optional Sentry for errors, synthetic
  Playwright journeys and `npm run perf:check`. Alerts: two consecutive uptime
  failures or >1% 5xx for 5 min are critical; p95 API >1 s for 10 min,
  Railway CPU >80%, Neon connections >80% and Redis evictions >10/s are
  warnings.
- **Scaling**: ~1 rps average / 20 rps peak (1M visits/month) fits one
  4 vCPU/8 GB host behind Cloudflare; 2–3 API replicas, PgBouncer and managed
  Postgres arrive around 40–300 rps. Connection budget is
  `workers × (DB_POOL_SIZE + DB_MAX_OVERFLOW)` = `2 × 45 = 90` against
  `POSTGRES_MAX_CONNECTIONS=100`, so add PgBouncer before a third worker.
  Drop nights with ~5,000 arrivals (~1000 rps) need edge caching, rate limits
  and a waiting room.
- **Nginx/Compose**: hashed assets cached 1 year immutable, HTML `no-cache`,
  catalog GETs cached 30 s with `X-Cache-Status`, auth routes limited to 3 r/s
  and general API to 30 r/s, uploads limited to 25 MB, containers read-only
  with tmpfs and memory/CPU limits, `no-new-privileges`, JSON logs 10 MB × 3.
- **TLS/domain**: terminate TLS at the host proxy with certbot webroot
  `/var/www/certbot`; `deploy/nginx.tls.conf.template` is templated with
  `__DOMAIN__`; TLS 1.2/1.3, OCSP stapling, HSTS, CSP and a CAA record are
  part of the template. Keep Compose published on loopback for local demos.
- **Fulfilment**: `VITE_FULFILLMENT_ENDPOINT` empty means a no-op receipt
  ("LOCAL PREVIEW / NO DISPATCH"). When configured, the call is deduped in
  `localStorage` under `crewww-fulfillment-sent`. Never put a real postal/API
  key in a `VITE_*` variable — those are baked into the browser bundle.

## Health and smoke checks

```powershell
curl.exe -fsS http://localhost:8080/api/health
curl.exe -fsS http://localhost:8080/api/ready
curl.exe -fsS "http://localhost:8080/api/v1/products?pageSize=1"
```

Expected: `{"status":"healthy",...}`, `{"status":"ready"}` and a product page.
If readiness fails, inspect `docker compose logs api db redis` or the Railway
logs. A live version check can also confirm the shop shows 5 pieces, EGP 900
prices and the `ENTER THE ROOM` CTA on a phone viewport.

## Backups, restore and database handoff

```powershell
./scripts/backup-postgres.ps1 -OutputDir .\backups
./scripts/restore-postgres.ps1 -Dump .\backups\daily\<file>.dump
# Docker dump/restore
docker compose exec -T db pg_dump -U crewww crewww > crewww-backup.sql
Get-Content .\crewww-backup.sql | docker compose exec -T db psql -U crewww -d crewww
```

The nightly job is the automatic backup; setting it up and restoring one of
its copies is in [orders-go-live.md](orders-go-live.md). Keep dump files private and outside the
git workspace. The local live mirror setup is described in the "Local
development without Docker" section above.

## Monitoring, scaling and security

- Optional `/metrics` via `ENABLE_METRICS=1` and the Compose observability
  overlay (Grafana 3000, Prometheus 9090, Loki 3100, node/cAdvisor/Postgres/
  Redis/blackbox exporters). Start with
  `docker compose -f compose.yaml -f compose.prod.yaml -f compose.observability.yaml --profile observability up -d --wait`.
- Uvicorn uses `WEB_CONCURRENCY` (default 2) in Docker; per-worker pool sizes
  are `DB_POOL_SIZE` / `DB_MAX_OVERFLOW`. Resource limits are set in Compose.
- Health checks, slow-query logging, cache invalidation and gzip keep the
  storefront responsive; performance budgets are enforced by
  `npm run perf:check`.
- Security boundaries: exact CORS origins, secure cookies in production,
  trusted proxy headers only behind our own proxy, deny-by-default RBAC
  (`require_permission`) on every admin route with an append-only audit log,
  high-entropy JWT secret, no live payment or email credentials.
- Known demo limits: payments are mocked, email is a console sink, uploads are
  local, password recovery and email verification are not implemented, admin
  MFA is absent, social sign-in stays hidden until provider keys exist, and a
  public deployment still needs TLS, real secrets, backups and providers.

## Troubleshooting checklist

| Symptom | First check |
| --- | --- |
| Empty shop in API mode | API health, `/products` fallback, `FRONTEND_ORIGINS`, CORS errors |
| Docker daemon missing | WSL status; restart WSL or machine |
| Port already allocated | `WEB_PORT` / `POSTGRES_PORT` in `.env` |
| Admin login fails | Bootstrap vars on first run, or `python -m app.create_admin` |
| Migration connects to localhost | Host-only `DATABASE_URL` in root `.env` |
| workerd error on build | `npm ci` or `BUILD_TARGET=docker` |
| 3D scene slow | Device tier, reduced motion, canvas frame caps |
| Phone hero missing | Check the `720px` breakpoint and that `.journey-track` is not hidden |

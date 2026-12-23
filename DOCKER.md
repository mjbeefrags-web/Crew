# Docker workflow

The local Compose topology runs an Nginx static frontend/reverse proxy, FastAPI API, PostgreSQL, Redis and one-shot migration/seed service. Only the website port is published, bound to `127.0.0.1`. The API, database and Redis use the internal Compose network and service DNS names (`api`, `db`, `redis`).

## Any machine

The stack needs only a Docker engine: Docker Desktop on Windows or macOS, or
Docker Engine + Compose v2 on Linux. Node, Python and PostgreSQL are not
required on the host.

- **Line endings.** `.gitattributes` forces LF for `Dockerfile`, `compose*.yaml`,
  `deploy/**` and `*.sh`. Without it, a Windows checkout with
  `core.autocrlf=true` writes CRLF and Docker fails at the first multiline
  instruction (`dockerfile parse error … unknown instruction`).
- **Architecture.** Every base image (`node:24-alpine`, `nginx:1.29-alpine`,
  `python:3.13-slim`, `postgres:17-alpine`, `redis:7-alpine`) publishes
  `linux/amd64` and `linux/arm64`, so Apple Silicon and ARM servers build
  natively.
- **SELinux.** The Postgres init scripts are mounted `:ro,z`; the `z` label is
  ignored on hosts without SELinux and fixes permission denials on Fedora/RHEL.
- **Ports.** `WEB_HOST` defaults to `127.0.0.1`. Set `WEB_HOST=0.0.0.0` to reach
  the site from another device on the same network.

## Start / inspect / stop

```powershell
docker compose up --build -d
docker compose ps
docker compose logs -f
docker compose down
```

The first run builds the frontend and backend images, waits for PostgreSQL/Redis health, applies Alembic migrations, seeds the sample hoodie catalog, then starts the API and web services. The seed is idempotent. Routine `down` and `up` preserve named database and Redis volumes.

### Admin login on a fresh clone

`compose.yaml` defaults to a local-only bootstrap administrator:

| Email | Password |
|---|---|
| `admin@crewww.example.com` | `CrewwwOwner!2026` |

Starting the stack creates that account in
PostgreSQL on the first `migrate` run. Sign in at `http://127.0.0.1:8080/login`,
then open `/admin`. Change the password (or clear both variables and use
`python -m app.create_admin`) before sharing the stack. Staging/production
settings reject a non-empty bootstrap password.

### Database access

PostgreSQL runs in the `db` service. From the host, connect with your installed
`psql` or a GUI client on `127.0.0.1:5433` (override with `POSTGRES_PORT`), or
use `docker compose exec db psql -U crewww -d crewww`. See
[`docs/devops.md`](docs/devops.md#docker-compose) for credentials, migrations,
resets, backups, and troubleshooting.

Docker preview opens at `/` by default through `VITE_INITIAL_ROUTE`; set it to another route when the default is not wanted.

## Services and readiness

- `web`: Nginx SPA fallback, `/api/*` reverse proxy and `/healthz` health check. Published at `http://localhost:${WEB_PORT:-8080}`.
- `api`: FastAPI at internal port 8000, health checked through `/api/ready`.
- `migrate`: exits after `alembic upgrade head` and `python -m app.seed`.
- `db`: PostgreSQL 17 with persistent `postgres_data` volume and `pg_isready` check.
- `redis`: Redis 7 with AOF and persistent `redis_data` volume; Compose health check uses `redis-cli ping`.

There is no worker or scheduler: no implemented job currently needs one. Redis is used for shared login throttling and is required by the Compose configuration.

## Running on a VPS

The same stack runs on a virtual machine with a production overlay that removes
host database access and enables `/metrics`:

```bash
# first create .env.production with real secrets (names: README.md, Configuration)
docker compose -f compose.yaml -f compose.prod.yaml --env-file .env.production up -d --wait
```

Optional self-hosted monitoring:

```bash
docker compose -f compose.yaml -f compose.prod.yaml -f compose.observability.yaml \
  --profile observability --env-file .env.production up -d --wait
```

`scripts/vps/bootstrap.sh`, `deploy.sh`, `backup.sh` and `restore.sh` turn this
into a one-command workflow. See
[`docs/devops.md#operational-numbers-and-guardrails`](docs/devops.md#operational-numbers-and-guardrails).

## Environment variables

`compose.yaml` carries local-only defaults; create `.env` in the project root to override them, and keep it out of git (see README.md, Configuration). Compose reads database credentials, port, CORS origin, JWT secret, optional bootstrap admin and adapter settings there. Do not reuse those defaults outside this isolated loopback-bound development stack. Staging/production settings validate a high-entropy JWT secret, PostgreSQL, secure cookies, non-debug operation, explicit CORS origins and no bootstrap admin password.

The PostgreSQL password in this initial Compose contract should use letters and digits to avoid URI-encoding ambiguity in `DATABASE_URL`. The API only reads secrets in the backend container; no secret is built into the browser bundle or diagnostics response.

## Persistence and recovery

`docker compose down` keeps both named volumes. To back up the local PostgreSQL database while the stack is running:

```powershell
docker compose exec -T db pg_dump -U crewww crewww > crewww-backup.sql
```

Restore into the same development database after taking a separate backup:

```powershell
Get-Content .\crewww-backup.sql | docker compose exec -T db psql -U crewww -d crewww
```

These commands assume the default database/user. Substitute the configured values if changed. No backup is created automatically; keep backup files private and outside the Git workspace.

## Troubleshooting

- `web` build fails with `@cloudflare/workerd-linux-64` not found: a cached install layer is missing workerd's optional binary. Rebuild it with `docker compose build --no-cache web`, then `docker compose up -d`. Compose builds static assets and skips the Cloudflare plugin.
- `web` stays unhealthy: inspect `docker compose logs web api`; confirm port 8080 is available.
- Migration fails: inspect `docker compose logs migrate db`; check credentials and DB health. The named DB volume is retained when containers are stopped.
- API readiness fails: inspect `docker compose logs api redis db` and verify service DNS/config values.
- Admin login unavailable: set `BOOTSTRAP_ADMIN_EMAIL` and a strong temporary `BOOTSTRAP_ADMIN_PASSWORD` before the first run; after startup, clear the password in `.env` and recreate the one-shot migration container to remove it from its environment. Rotate the account password through a future admin credential workflow before shared use.
- Clean local reset is destructive: `docker compose down -v` removes persistent data. Use only when you intentionally want to erase the local database/cache.

## Current verification boundary

Verified locally with Docker Desktop (Windows, linux/x86_64 engine) on a clean
build: `docker compose build`, `up -d --wait` converge
with `db`, `redis`, `api` and `web` healthy, migrations and seed ran, and
`/`, `/shop`, `/shop/`, `/login`, `/admin`, `/drops/psychedelic-minds`, `/healthz`,
`/api/health`, `/api/ready` and `/api/v1/products` all returned 200 through
`http://127.0.0.1:8080`. Uploads are writable by the non-root `app` user. Static
assets are served as `application/javascript`.

Not verified here: a full browser walkthrough of the containerised build, an
ARM host, and production deployments. Run `make health` after `make up` to
repeat the HTTP checks on another machine.

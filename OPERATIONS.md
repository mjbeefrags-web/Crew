# OPERATIONS.md — Crewww

Terminal + Docker Compose operations. Free/open-source. **No secrets printed.** Commands marked **(tested)** were run here; **(not tested)** were not verified in this environment (e.g. Docker daemon was not running; no production). Honest: real production not verified.

## Services (actual `compose.yaml` names)
`db` (PostgreSQL 17), `redis`, `migrate`, `api` (**not** `crewww-api`; API image `crewww-api:local`), `web`, + observability `prometheus`,`grafana`,`loki`,`node-exporter`,`cadvisor`,`postgres-exporter`,`redis-exporter`,`blackbox-exporter`,... 

## Windows PowerShell
```powershell
docker compose -f compose.yaml up -d --wait
docker compose ps
docker compose logs -f api            # backend
docker compose logs -f web            # frontend
docker compose logs -f db             # PostgreSQL
docker compose logs -f redis          # Redis
docker compose exec db psql -U crewww -d crewww   # inspection (set real creds; not printed)
docker compose exec redis redis-cli ping
docker compose exec redis redis-cli --scan
# health (meaningful failure):
Invoke-RestMethod http://127.0.0.1:8000/api/health
Invoke-RestMethod http://127.0.0.1:8000/api/ready
# tests:
npm run typecheck; npm run lint; npm test; npm run build
cd backend; .\.venv\Scripts\ruff.exe check .; .\.venv\Scripts\pytest -q
```
`make` on Windows needs GNU Make + a Unix shell; **not tested**. Use `docker compose`/PowerShell above.

## Linux terminal
```bash
make up ; make up-obs ; make down ; make status ; make ps
make logs ; make logs-api ; make logs-web ; make logs-db ; make logs-redis
make health ; make test ; make format ; make lint ; make typecheck ; make build
make metrics
docker compose exec db psql -U crewww -d crewww
docker compose exec redis redis-cli ping
```
`make lint` runs ESLint + Ruff. ESLint loads the TypeScript 6 API through `scripts/eslint-ts6.cjs` (the `typescript6` npm alias) because `typescript-eslint@8.74.0` does not support TypeScript 7; `tsc` still uses TypeScript 7. **Verified passing: `npm run lint:eslint`, and CI now runs it.** `make lint-format`/`make format` = Prettier + Ruff format; **formatting is not linting.**

## Backup (`make backup`)
Works with existing Compose; **no host `DATABASE_URL` needed; no credentials printed.** `pg_dump` runs **inside `db`** (`docker compose exec -T db ...`), custom `-Fc`, `--no-owner --no-privileges`, timestamped `backups/crewww-<UTC>.dump`, integrity `pg_restore --list`, nonzero on failure. 
**Requires Docker daemon + `db` running.** `BACKUP_DIR`, `COMPOSE_BIN`, `DB_SERVICE`, `COMPOSE_FILES` overridable. Fallback host `DATABASE_URL` + `pg_dump` (not printed). 
`make backup` uses `bash scripts/backup-db.sh`. Windows PowerShell: use the `docker compose exec -T db pg_dump ...` form manually. **(not tested here: Docker daemon not running; bash not found on Windows)**. 

## Restore (`make restore`) — SAFETY
**`pg_restore --clean --if-exists` REPLACES existing objects in the target.** Isolated disposable DB only. **Never production. Not run against production in tests.**
Required env (none printed):
```
CONFIRM=restore
CONFIRM_DESTRUCTIVE=replace-existing-objects
RESTORE_ISOLATED=1
BACKUP=backups/<file>.dump            # exists, readable, non-empty, integrity-checked
RESTORE_DATABASE_URL=postgresql://...@<isolated-host>/<isolated-db>   # libpq scheme; postgresql+asyncpg also normalized   # not printed
RESTORE_TARGET_DB=<isolated-db>       # must match URL db + target identity
# optional production guards: DATABASE_URL / DATABASE_URL_UNPOOLED / PRODUCTION_DATABASE_URL
```
Guards: explicit confirmations; backup validation; target db identity match; canonical URL compare (not only substring) vs configured production DBs; refuse production-looking names; refuse target == configured production. `pg_restore` host or inside `db`. 
**Restore test: NOT TESTED** in this environment (no running Docker daemon / no isolated PG). 

## Health
`GET /api/health`, `GET /api/ready` (DB `SELECT 1`+Redis ping, 5s cache, 503 on failure), `GET /api/admin/system/status` (admin `ops.view`), `GET /metrics`. `make health` returns nonzero on failure. 

## Grafana / Prometheus
```
docker compose -f compose.yaml -f compose.prod.yaml -f compose.observability.yaml --profile observability up -d --wait
# Grafana http://127.0.0.1:3000 (GF_SECURITY_ADMIN_PASSWORD; not printed; default 'change-me-before-exposing' must be set)
# Prometheus http://127.0.0.1:9090
```
**Not verified running here.**

## Not claimed
Production verified; real restore tested; Docker daemon verified; Windows `make` tested; MFA; real payment. 


## Pull latest + run smoothly (one command on the laptop)
```bash
make pull-run          # or: npm run pull-and-run
```
Windows PowerShell (if `make` isn't installed):
```powershell
pwsh scripts/pull-and-run.ps1
```
It does `git pull --ff-only origin main`, `npm ci`, `docker compose -f compose.yaml up -d --build --wait`. `make pull` pulls only. **Requires a running Docker daemon. Not tested here.** No secrets printed. `BRANCH`/`REMOTE` overridable.

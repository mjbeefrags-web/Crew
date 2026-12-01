# Crewww operations (free/open-source). `make <cmd>`. Windows PowerShell users: use `docker compose ...` equivalents; see OPERATIONS.md.
COMPOSE ?= docker compose -f compose.yaml
COMPOSE_PROD ?= docker compose -f compose.yaml -f compose.prod.yaml
COMPOSE_OBS ?= $(COMPOSE_PROD) -f compose.observability.yaml --profile observability
SERVICE_API ?= api
DB_SERVICE ?= db

.PHONY: up down status logs logs-api logs-web logs-db logs-redis ps health test backup restore metrics format lint typecheck build maint maint-dry

up: ## start complete environment
	$(COMPOSE) up -d --wait

up-obs: ## start with monitoring
	$(COMPOSE_OBS) up -d --wait

down: ## stop environment (no data deletion)
	$(COMPOSE) down

status: ## service status
	$(COMPOSE) ps

ps: status

logs: ## follow all logs
	$(COMPOSE) logs -f

logs-api: ## follow backend logs
	$(COMPOSE) logs -f $(SERVICE_API)

logs-web: ## follow frontend logs
	$(COMPOSE) logs -f web

logs-db: ## follow PostgreSQL logs
	$(COMPOSE) logs -f $(DB_SERVICE)

logs-redis: ## follow Redis logs
	$(COMPOSE) logs -f redis

health: ## run health checks through the published web port (no secrets printed)
	@curl -fsS http://127.0.0.1:$${WEB_PORT:-8080}/healthz && echo
	@curl -fsS http://127.0.0.1:$${WEB_PORT:-8080}/api/health && echo
	@curl -fsS http://127.0.0.1:$${WEB_PORT:-8080}/api/ready && echo
	@curl -sS http://127.0.0.1:$${WEB_PORT:-8080}/api/v1/products -o /dev/null -w "catalog http_code=%{http_code}\n" || true

test: ## run test suite
	npm run typecheck && npm run format && npm test -- --run && npm run build
	cd backend && .venv/bin/ruff check . && .venv/bin/pytest -q

maint: ## run retention cleanup once (batched, idempotent)
	$(COMPOSE) --profile jobs run --rm maintenance

maint-dry: ## report what retention would delete, without deleting
	$(COMPOSE) --profile jobs run --rm maintenance python -m app.maintenance --dry-run

backup: ## create timestamped DB backup (see OPERATIONS.md)
	@bash scripts/backup-db.sh

restore: ## restore DB into ISOLATED target; requires CONFIRM=restore + BACKUP=... (see OPERATIONS.md)
	@bash scripts/restore-db.sh

metrics: ## show metrics endpoints
	@echo "API: http://127.0.0.1:8000/metrics"
	@echo "Prometheus: http://127.0.0.1:9090"
	@echo "Grafana: http://127.0.0.1:3000"

format: ## formatting check
	npx prettier --check src
	cd backend && .venv/bin/ruff format --check .

lint: ## linting (separate from formatting)
	npm run lint:eslint
	cd backend && .venv/bin/ruff check .

lint-format: ## formatting check only
	npx prettier --check src
	cd backend && .venv/bin/ruff format --check .

typecheck: ## type checking
	npm run typecheck

build: ## production build
	npm run build

.PHONY: pull-run pull
pull: ## git pull latest main (ff-only)
	git pull --ff-only origin main

pull-run: ## pull latest + install + run full stack smoothly
	@bash scripts/pull-and-run.sh

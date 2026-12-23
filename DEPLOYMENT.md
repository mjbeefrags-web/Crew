# Deployment (GitHub Actions → Railway + Cloudflare)

Push to `main` and the site updates online. Nothing is deployed by hand.

```
push to main
   └─ CI            typecheck · Prettier · ESLint · Vitest · vite build
                    · ruff · pytest · Alembic on PostgreSQL 17 + Redis
        └─ Deploy   (only when CI passed)
              ├─ API        railway up → (on Railway) Alembic upgrade + catalogue sync → wait /api/ready
              ├─ storefront vite build → wrangler deploy
              └─ verify     storefront responds + live communication tests
```

Pull requests run the same CI checks plus the Docker image builds and the Compose
smoke test; they never deploy. The Docker and Compose jobs are skipped on `main`
so a deploy is not held up for twenty minutes.

## One-time setup

Deployment is automatic **once these repository secrets exist**. Without them
the checks still run and the deploy jobs skip, writing what is missing to the
run summary — `main` never goes red just because the repo is not wired up yet.

**Settings → Secrets and variables → Actions → Secrets**

| Secret                                    | Where it comes from                                                                                                                                                                                                             |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `RAILWAY_TOKEN` or `RAILWAY_API_TOKEN`    | Either a **project token** (Railway → project → Settings → Tokens) stored as `RAILWAY_TOKEN`, or an **account/workspace token** (Railway → Account → Tokens) stored as `RAILWAY_API_TOKEN`. This repo uses `RAILWAY_API_TOKEN`. |
| `CLOUDFLARE_API_TOKEN`                    | Cloudflare dashboard → My Profile → API Tokens → _Create token_ → template **Edit Cloudflare Workers** (Account: Workers Scripts: Edit; Zone: Workers Routes: Edit if you use a custom domain).                                 |
| `LIVE_ADMIN_EMAIL`, `LIVE_ADMIN_PASSWORD` | Optional. An admin login on the deployed API; enables the live communication test. Omit it and only the readiness/storefront checks run.                                                                                        |

**Settings → Secrets and variables → Actions → Variables** (all optional; the
workflows fall back to the current production URLs)

| Variable                                    | Default                                                            |
| ------------------------------------------- | ------------------------------------------------------------------ |
| `LIVE_API_URL`                              | `https://crewww-api-production.up.railway.app`                     |
| `FRONTEND_ORIGIN`                           | `https://crewww-storefront.crewww-storefront.workers.dev`          |
| `LIVE_FRONTEND_URL`                         | same as `FRONTEND_ORIGIN`                                          |
| `VITE_API_BASE_URL`                         | the Railway URL above; change it when the API gets a custom domain |
| `RAILWAY_PROJECT_ID` / `RAILWAY_SERVICE_ID` | the ids already baked into the workflow                            |

The deploy jobs run in the `production` GitHub environment, so the run page
links straight to the live URLs. If you want a manual approval gate, add
required reviewers to that environment in **Settings → Environments**.

### Cloudflare account

`wrangler.jsonc` already pins the account id and the Worker name, and the build
output (`dist`) is deployed as static assets with SPA fallback. The API token
above is the only credential CI needs — no `wrangler login` in Actions.

### API environment variables

CI only runs migrations and ships the image. The API's own variables live in
Railway (DATABASE_URL, REDIS_URL, JWT_SECRET, FRONTEND_ORIGINS, OAuth keys and
so on) and are unchanged by a deploy — see the table in `README.md`.

Status: `CLOUDFLARE_API_TOKEN` (custom token: Account → Workers Scripts: Edit,
Account Settings: Read) and `RAILWAY_API_TOKEN` are set, so every push to `main`
that passes CI deploys the storefront, the API and the database.

## Day to day

```powershell
git push origin main            # normal push
.\!deploy.ps1 "feat: something" # commit, push and watch the Deploy run
```

`!deploy.ps1` stages everything, commits, pushes and then watches the **Deploy**
run for that commit until it finishes.

To re-run without a new commit: **Actions → Deploy → Run workflow** (it uses the
branch tip and does not require a green CI run).

## Rollback

1. `git revert <sha>` and push — that is a normal, fully verified deploy of the
   previous code.
2. Or redeploy the previous build from the Railway/Cloudflare dashboards if
   Actions is unavailable.

Migrations are additive and must stay backward compatible: ship the schema
change and the code that needs it in the same push, and never drop a column the
running API still reads. `alembic downgrade` is available but not part of the
pipeline.

## What the pipeline deliberately does not do

- No production database reset or wipe. Before each new API version goes live,
  Railway runs `python -m app.predeploy` (the service's _Pre-deploy command_ in Railway → crewww-api → Settings → Deploy; `backend/railway.json` mirrors it):
  `alembic upgrade head`, then `app.seed`, which only creates catalogue
  products the database does not have. Existing products, prices, stock,
  orders and customers are never touched. **Change a live price in the owner
  console, not in `seed.py`.** (`python -m app.seed --reset` restores the
  starting catalogue and refuses to run in staging or production.)
- No secrets in the repository; every credential comes from GitHub secrets or
  the Railway environment.
- No deploy from a pull request or from any branch other than `main`.
- No automatic rollback on a failed health check — the run fails loudly and the
  previous Railway/Cloudflare deployment keeps serving until the next push.

## Troubleshooting

| Symptom                                           | Cause / fix                                                                                                                                   |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `Deploy` run says deployment secrets are missing  | Add `RAILWAY_TOKEN` and/or `CLOUDFLARE_API_TOKEN`; the summary lists exactly which.                                                           |
| `railway up` fails with "No service found"        | `RAILWAY_PROJECT_ID` / `RAILWAY_SERVICE_ID` point at the wrong project, or the token is a personal token instead of a project token.          |
| Railway deploy fails in "pre-deploy"              | A migration or the catalogue sync failed; the previous version keeps serving. Read the deploy logs in Railway.                                |
| `railway up` deploys but `/api/ready` returns 503 | A Railway variable is missing (usually `DATABASE_URL`, `REDIS_URL` or `JWT_SECRET`); check the Railway logs.                                  |
| `wrangler deploy` fails with authentication       | Token missing the Workers Scripts permission, or `CLOUDFLARE_API_TOKEN` belongs to a different account than `account_id` in `wrangler.jsonc`. |
| Site loads but calls the wrong API                | `VITE_API_BASE_URL` is baked in at build time — set the variable and re-run Deploy.                                                           |
| Deploy did not start after a push                 | CI must pass first; a red CI run leaves the deploy skipped. Fix, push again.                                                                  |
| Storefront shows an old build                     | Cloudflare caches assets; the Worker URL updates within seconds, browser hard-refresh if needed.                                              |

Live: https://crewww-storefront.crewww-storefront.workers.dev · API health:
https://crewww-api-production.up.railway.app/api/ready

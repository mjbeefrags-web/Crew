# DevOps agent — operating notes

I am the repo's DevOps agent. My job is to notice problems before a customer
does: a dead endpoint, a database that answers but is not ready, an expiring
certificate, a deploy that silently skipped, a monitor that stopped firing, or
a repo that no longer matches its own documentation.

## The daily heartbeat

`scripts/devops/heartbeat.mjs` runs every day at **08:30 Cairo** via
`.github/workflows/devops-heartbeat.yml` (and on demand from the Actions tab).
It lands in three places so a bad day cannot be missed:

| Where | What |
| --- | --- |
| Discord (`DISCORD_DEVOPS_WEBHOOK_URL`) | One embed: overall status + everything that needs attention |
| The workflow run summary | The full markdown digest, readable in one screen |
| Artifact `devops-heartbeat-<run>` | `reports/devops/heartbeat-<ts>.json` and `.md`, 30 days |
| GitHub issue (only on FAIL) | One rolling "DevOps heartbeat: checks failing" issue, commented each failing day |

Run it locally:

```bash
npm run devops:heartbeat                # human summary + report files
npm run devops:heartbeat -- --no-network # repo hygiene only, no probing
npm run devops:heartbeat -- --audit      # also npm audit (high/critical)
npm run devops:heartbeat -- --json       # machine-readable
```

Exit code is `1` when any check FAILs, so it can gate anything later.

### What it checks

| Check | FAIL means | WARN means |
| --- | --- | --- |
| Storefront `/` and `/shop` | Not 2xx/3xx | Slower than `HEARTBEAT_MAX_LATENCY_MS` (4s) |
| API `/api/health` | API process is gone | Slow |
| API `/api/ready` | Database or Redis unreachable (503) | Slow |
| TLS certificates | ≤ 7 days left | ≤ 14 days left |
| CI on main | Latest run failed | Still running / none found |
| Deploy on main | Latest run failed | Skipped (secrets unset) |
| Deployed commit vs `main` | — | main more than 5 commits ahead of what shipped |
| Scheduled workflow liveness | A monitor has not run inside its expected window (cron disabled, YAML broken, budget exhausted) | — |
| Failed runs, 24h | — | Any |
| Workflow alert conditions | A step-level `if: env.X` that no workflow/job env defines — the alert can never fire | — |
| Documented `npm run` commands | — | A doc tells you to run a script `package.json` does not define |
| Private files | An env file or `reports/` is committed | — |
| `npm audit --omit=dev` (with `--audit`) | Any high/critical | — |

## Alert policy

Three levels, deliberately separated so paging stays meaningful:

- **Page (5-minute watch):** `uptime.yml` only. Site or API not answering.
  One message when it breaks, one when it recovers.
- **Fail a run (15-minute watch):** `monitor-health.yml` deep checks —
  performance budgets, synthetic flows, content drift.
- **Digest (daily):** this heartbeat. Everything that is wrong but not
  currently on fire: drift, expiring certs, stale deploys, dead monitors,
  missing env docs.

If a check here starts failing every single day, it belongs in the pager or it
is mis-tuned — the digest is not a place for permanent red.

## Gap register

Found by the first real run against production (2026-12-12). Live state at that
moment: storefront and API both HTTP 200, `/api/ready` ready, both certificates
valid for 74 days.

### Fixed

1. **Discord alerts in `monitor-health.yml` could never fire.** Both
   `notify-failures` and `heartbeat` guarded on `if: env.DISCORD_WEBHOOK != ''`
   while the variable was set on that *same step*. A step-level `if` cannot read
   env set on the step, so failures were invisible. Moved to job-level `env`.
2. **`.github/workflows/monitor-health.yml` ran Node 20** (end-of-life) while CI
   runs 24; also bumped `checkout`/`setup-node` to v5 to match CI.
3. **`MONITORING.md` documented six commands that did not exist** —
   `monitor:health`, `monitor:perf`, `monitor:synthetic`, `monitor:content`,
   `monitor:all`, `lighthouse`. Anyone following the runbook hit an error.
   Added them to `package.json`.
4. **`reports/` was not ignored** while the monitor scripts write JSON into it.
   Nothing was tracked yet; added to `.gitignore` before something was.
   (The ignore file has since left the repository; the heartbeat now fails if
   an env file or report is tracked.)

### Open — worth a decision

5. **(Closed: the template files were removed.)** `.env.production.example`
   was missing 24 keys from `.env.example`:
   `METRICS_TOKEN`, the three OAuth client id/secret pairs, `LOG_LEVEL`,
   `SLOW_REQUEST_MS`, the analytics/retention tunables, and the `VITE_*` build
   flags (`VITE_FEATURE_VOYAGE`, `VITE_FULFILLMENT_ENDPOINT`,
   `VITE_API_BASE_URL`). Production is configured from a document that omits
   things production needs.
6. **Two overlapping monitors, two Discord channels of the same alert.**
   `uptime.yml` (5 min) and `monitor-health.yml` (15 min) both watch the same
   storefront and both post on failure. That is double paging and slow alert
   fatigue. Suggested split: `uptime.yml` is the only pager; `monitor-health.yml`
   becomes the deep, PR-gated suite.
7. **Two Lighthouse configs, one stale.** `lighthouserc.json` (port 4173, starts
   its own server, perf ≥ 0.8) and `.lighthouserc.json` (port 5199, no server
   command, perf ≥ 0.85, different budgets). LHCI's discovery order picks
   `lighthouserc.json`, so the dotfile is dead weight that still confuses
   readers — and if it ever wins, it points at a port nothing serves.
8. **Lighthouse cannot fail a PR.** The `lhci autorun` step is
   `continue-on-error: true`, so a performance or accessibility regression only
   produces a comment. The assertions in the config are doing no work.
9. **No dependency or secret scanning.** No Dependabot, no `pip-audit` in CI,
   no secret scanning on the backend. `--audit` in the heartbeat covers npm
   production deps only.
10. **Backups are scripts, not a schedule.** `make backup` /
    `scripts/restore-db.sh` exist and are careful about production guards, but
    nothing runs them on a timer and nothing proves a dump restores.
11. **Deployment has no gate beyond green CI.** Every successful CI run on main
    ships to production, immediately, any hour. No change window, no manual
    approval on the `production` environment, no canary.
12. **Only GitHub's scheduler watches uptime.** GitHub runs cron best-effort
    (5–15 min drift), disables schedules after 60 days of inactivity, and the
    monitor lives inside the same account as the thing it watches.

## Next capabilities I would add, in order

1. **Backup drill** — weekly job that dumps, restores into a throwaway Postgres,
   runs `alembic check`, and reports row counts. Turns "we have backups" into
   "we have restorable backups".
2. **Dependabot + `pip-audit`** — grouped weekly PRs for npm and pip, and a
   CVE gate in CI. The heartbeat then only needs to report unresolved advisories.
3. **Rollback rehearsal** — a workflow that rolls the Worker back and forward on
   demand, so the `wrangler rollback` path in `ci-deploy.yml` is known-good.
4. **External uptime check** — one free third-party monitor on the storefront so
   a GitHub-wide incident or disabled schedule does not also blind the monitor.
5. **Deploy annotations** — heartbeat records which deploy is live and when it
   shipped, so a "site was slow yesterday at 14:00" report maps to a commit.
6. **Cost watch** — daily Railway/Cloudflare usage vs a budget, warned in the
   same digest. Silent spend creep is a classic unmonitored failure.

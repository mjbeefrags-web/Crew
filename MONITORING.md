# CREW Storefront — Monitoring & Observability

Comprehensive monitoring stack for the CREW psychedelic streetwear storefront.

## Overview

| Component | Schedule | Purpose |
|-----------|----------|---------|
| **Health Checks** | Every 6 h | Uptime, HTTP status, response time |
| **Performance** | Every 6 h | Core Web Vitals, budgets (existing `npm run perf:check`) |
| **Synthetic Transactions** | Every 6 h | Critical user flows (browse → cart → checkout) |
| **Content Drift** | Every 6 h | Product/price/copy changes |
| **Lighthouse CI** | Every PR | Performance, accessibility, SEO, best practices |
| **DevOps heartbeat** | Daily 08:30 Cairo | Production + readiness + certs + pipeline + repo drift, one digest |

See `docs/devops-agent.md` for the heartbeat, the alert policy and the open gaps.

## Quick Start

```bash
# Install dependencies
npm ci

# Install Playwright browsers
npx playwright install --with-deps chromium

# Run all monitoring checks locally
npm run monitor:all

# Run individual checks
npm run monitor:health      # Health check
npm run monitor:perf        # Performance (existing)
npm run monitor:synthetic   # E2E synthetic transactions
npm run monitor:content     # Content drift detection
npm run lighthouse          # Lighthouse CI (requires build first)
npm run devops:heartbeat    # Daily system digest (add --no-network for repo checks only)
```

## GitHub Actions Workflows

### `.github/workflows/monitor-health.yml`
Runs every 6 hours on GitHub (best effort). The up/down check itself runs every
5 minutes on Cloudflare (`worker/watch.js`, last result at `/api/edge-status`). Checks:
- Health (uptime, latency)
- Performance (Core Web Vitals budgets)
- Synthetic transactions (critical flows)
- Content drift (product/price changes)

**Secrets required:**
- `CREW_STOREFRONT_URL` — Target URL (default: production Workers URL)
- `DISCORD_WEBHOOK` — Discord webhook for alerts
- `HEALTH_ALERT_THRESHOLD_MS` — Alert if response > threshold (default: 5000ms)
- `PERF_BUDGET_TTFB_MS`, `PERF_BUDGET_LCP_MS`, `PERF_BUDGET_CLS`, `PERF_BUDGET_FID_MS`

### `.github/workflows/lighthouse-ci.yml`
Runs on every PR. Requires:
- `LHCI_GITHUB_APP_TOKEN` — For GitHub status checks (optional)
- `LHCI_SERVER_BASE_URL` — For LHCI server (optional)

## Discord Alerts

Alerts are sent to Discord on any failure. Webhook format:

```json
{
  "embeds": [{
    "title": "🚨 CREW Monitoring Alert",
    "description": "One or more monitoring checks failed",
    "color": 15158332,
    "fields": [
      {"name": "Workflow", "value": "monitor-health", "inline": true},
      {"name": "Run", "value": "123456789", "inline": true},
      {"name": "URL", "value": "https://crewww-storefront...", "inline": false}
    ],
    "timestamp": "2026-12-10T16:54:23.851Z"
  }]
}
```

## Content Drift Baseline

First run creates `scripts/monitor/baselines/content-baseline.json`. Subsequent runs compare against it.

To update baseline after intentional changes:
```bash
node scripts/monitor/content-check.js --update-baseline
# Or manually copy the latest report to baseline
```

## Performance Budgets (from existing `perf/check-perf.mjs`)

| Metric | Mobile | Desktop |
|--------|--------|---------|
| FCP | 900ms | 800ms |
| LCP | 1500ms | 1500ms |
| Script KB | 1400 | 1400 |
| Total KB | 5000 | 5500 |
| Long Tasks | 10 | 12 |
| Heap Growth | 24MB | 32MB |
| Idle Heap Growth | 8MB | 10MB |
| INP | 200ms | 120ms |

## Local Development

```bash
# Start preview server for Lighthouse
npm run build
npx serve -s dist -l 4173

# Run Lighthouse locally
npx lhci autorun --collect.url=http://localhost:4173/

# Run Playwright tests headed
npm run test:e2e -- --headed
```

## Reports

All runs produce JSON reports in `reports/`:
- `health-*.json` — Health check results
- `perf-*.json` — Performance metrics
- `synthetic-*.json` — Synthetic transaction results
- `content-*.json` — Content drift detection

Artifacts are uploaded to GitHub Actions (30-day retention).

## Extending

### Add new synthetic flow
Edit `scripts/monitor/synthetic-check.js`, add a new `check()` call.

### Add new content page
Add to `pagesToCheck` array in `scripts/monitor/content-check.js`.

### Adjust performance budgets
Edit `perf/check-perf.mjs` profiles.

### Add new Lighthouse URL
Add to `lighthouserc.json` collect.url array.

## Troubleshooting

| Issue | Fix |
|-------|-----|
| Playwright timeout | Increase timeout in script, check network |
| Discord not sending | Verify `DISCORD_WEBHOOK` secret, test with curl |
| Lighthouse fails | Check `dist/` exists, preview server running |
| Content false positives | Update baseline after intentional changes |

## Architecture

```
┌─────────────────┐     ┌──────────────────┐
│ GitHub Actions  │────▶│  Target URL      │
│ (cron / PR)     │     │  (Workers)       │
└────────┬────────┘     └──────────────────┘
         │
         ▼
┌─────────────────┐
│ Monitoring      │
│ Scripts         │
│ (Node/Playwright)│
└────────┬────────┘
         │
         ▼
┌─────────────────┐     ┌──────────────────┐
│ Reports         │     │ Discord          │
│ (Artifacts)     │     │ (Alerts)         │
└─────────────────┘     └──────────────────┘
```
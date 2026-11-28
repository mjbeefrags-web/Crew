# Monitoring — before and after the VPS

Professionals monitor five layers: **uptime, real-user performance, errors,
infrastructure, business**. A monitor that lives on the machine it watches
cannot tell you that the machine is gone, so keep one external checker forever.

## Phase 1 — today, no VPS, free tiers

Do these in order. Each takes minutes.

### 1. External uptime + status page (Better Stack free tier)

https://betterstack.com/uptime → Monitors → add:

| Monitor | URL | Expect | Interval |
|---|---|---|---|
| Storefront | `https://crewww-storefront.crewww-storefront.workers.dev/` | 200, < 3 s | 3 min |
| API liveness | `https://crewww-api-production.up.railway.app/api/health` | 200 | 3 min |
| API readiness | `https://crewww-api-production.up.railway.app/api/ready` | 200 + `ready` | 5 min |
| TLS expiry | storefront domain | > 14 days left | daily |

Create a status page and attach the monitors. Alert channel: Discord/Telegram
webhook or email.

### 2. Real-user performance (Cloudflare Web Analytics)

Cloudflare dashboard → Web Analytics → Add site → paste the beacon into
`index.html` (or set `VITE_CF_ANALYTICS_TOKEN` when the app supports it).

This is the important one: it reports **LCP / INP / CLS from actual customer
phones**. Lighthouse only measures a lab device.

### 3. Errors (Sentry free tier)

- Browser: `@sentry/browser` with `VITE_SENTRY_DSN`.
- API: `sentry-sdk[fastapi]` with `SENTRY_DSN` in Railway.
- Set tracesSampleRate to `0.1`; full tracing is expensive and unnecessary.

### 4. Synthetic journey (GitHub Actions cron)

Add a scheduled Playwright workflow that runs
`home → PDP → add to cart → checkout page renders` every 30 minutes. Uptime
checks alone cannot catch a broken checkout.

### 5. Perf gate in CI

`npm run perf:check` already measures FCP, LCP, INP, long tasks, memory growth
and transfer size on a 4× throttled phone. Run it against `vite preview` in CI
and fail the PR when budgets are exceeded.

### Alert thresholds (both phases)

| Condition | Severity |
|---|---|
| 2 consecutive uptime failures | critical |
| 5xx rate > 1% for 5 min | critical |
| p95 API latency > 1 s for 10 min | warning |
| Railway CPU > 80% for 10 min | warning |
| Neon connections > 80% of limit | warning |
| Redis evictions > 10/s | warning |
| Zero orders for 6 h during a drop | critical |

**Baseline after the 2026-11-28 perf pass** (Pixel 7, 4× CPU throttle, live):
FCP 1.0–4.3 s (cold/warm), total transfer 857 KB, ~14 dropped frames out of
230 during a full scroll. Before: 4.2 s, 1648 KB, 97 dropped frames out of 171.

## Phase 2 — after the VPS

```bash
docker compose -f compose.yaml -f compose.prod.yaml \
  -f compose.observability.yaml --profile observability up -d --wait
```

| Service | Purpose | Port (loopback only) |
|---|---|---|
| Prometheus | 15-day metrics, alert rules | 9090 (internal) |
| Grafana | dashboards + contact points | 3000 |
| node_exporter | CPU, RAM, disk, load | 9100 (internal) |
| cAdvisor | per-container resources | 8080 (internal) |
| postgres_exporter | connections, cache hit, slow queries | 9187 (internal) |
| redis_exporter | memory, evictions, hit rate | 9121 (internal) |
| blackbox_exporter | external HTTP/TLS probes | 9115 (internal) |
| Loki + Promtail | nginx and API logs | 3100 (internal) |

Config lives in `deploy/monitoring/`. Alert rules are in `alerts.yml`; wire
Grafana contact points (or Alertmanager) to the same Discord channel used by
Better Stack.

### Dashboards to build, in order

1. **Golden signals**: request rate, error rate, p95 latency, saturation.
2. **Host**: disk %, RAM, load, inodes.
3. **Postgres**: connections vs max, cache hit ratio (> 99%), slowest queries.
4. **Redis**: hit rate, evicted keys, memory vs limit.
5. **Nginx**: requests/s, upstream time, `X-Cache-Status` hit ratio.
6. **Business**: orders/hour, revenue, add-to-cart → checkout completion.

### Retention and disk

Prometheus 15 days, Loki 7 days, Docker logs capped at 10 MB × 3 files. On a
small VPS, do not keep more than this. Ship long-term metrics off-box if you
need year-over-year comparisons.

## Runbook: "the site got slow"

1. Check Better Stack: is it down everywhere or just one region?
2. Cloudflare Analytics: FCP/INP trend — client-side or origin?
3. Grafana golden signals: traffic spike, error spike, or latency?
4. Postgres panel: connection saturation or slow queries?
5. Redis panel: eviction spike → cache is thrashing.
6. `docker compose logs --since 30m api web` via Loki.
7. Correlate with `git log` / the deploy marker. Roll back if it started at a deploy.

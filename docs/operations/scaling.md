# Scaling plan — 1M visits, 1M accounts, 1M concurrent

"1M users" means three different machines. Plan for all three, buy for the
first one.

| Scenario | Derived load | Topology |
|---|---|---|
| **1M visits/month** | 33k/day, ~1 rps average, ~20 rps peak | One 4 vCPU / 8 GB VPS + Cloudflare |
| **1M accounts, 100k monthly buyers** | ~40 rps average, ~300 rps peak | 8 vCPU / 16 GB, 2–3 API replicas, PgBouncer, managed Postgres |
| **1M concurrent** | 50k+ rps | Not one VPS: 100+ app nodes, multi-region, CDN-first |

## Why 1M visits/month fits one VPS

- Bytes: 1M visits × ~1.2 MB ≈ 1.2 TB/month. Cloudflare absorbs >95% of it.
  Origin serves ~60 GB of cache misses.
- API: ~10 public calls per visit = 10M/month ≈ 4 rps average, 40 rps peak.
  One cached FastAPI worker serves 100–300 rps.
- DB: even 20k orders/month is trivial for Postgres 17.

The bottleneck is **not origin CPU**. It is first paint on a phone and short
drop-night bursts. The November 2026 perf pass addressed both: scroll-driven
React renders were removed, inherited CSS variables were scoped off `:root`,
and decorative plates were replaced with 420 px WebP thumbs. Full-size plate
downloads on first load went from 5 to 0; first-load transfer fell 1648 → 857 KB.

## Bottleneck 1 — first paint

Marketing and catalogue pages are currently client-rendered, so nothing paints
until the 150 KB entry chunk executes. On a cold throttled phone that is ~4 s.

Plan:
1. Pre-render `/`, `/shop`, `/products/*`, `/drops/*` and content pages at
   build time (React Router prerender or `vite-react-ssg`). Cart, checkout,
   account and admin stay client-rendered.
2. Keep the current lazy chunks and route-level CSS split.
3. Edge-cache HTML with `s-maxage=60, stale-while-revalidate=300`.
4. Exit criterion: cold FCP < 1.5 s on a 4× throttled Pixel 7.

## Bottleneck 2 — drop nights

5,000 people arriving at once is ~1,000 rps at the API. Orderly degradation:

1. Cloudflare cache rules for anonymous GETs + WAF rate limit at the edge.
2. nginx `limit_req` zones (already in `deploy/nginx.conf`).
3. Redis token bucket per user for add-to-cart and checkout.
4. Virtual waiting room: signed queue token before the drop page is served.
5. Async order confirmation (email/webhook via a queue worker) so the request
   returns before external providers respond.

## Redis plan

Current use: catalog read-through cache, login throttling, pub/sub cache
invalidation. Already in `compose.yaml` with AOF and a persistent volume.

Before scale:
- Add a **stampede lock** (`SET NX PX 5000`) around cache misses. Today a hot
  key expiring sends every concurrent request to Postgres at once.
- Change `allkeys-lru` → `volatile-lru` so uncached critical keys are never
  evicted; raise memory to 512 MB (already in `.env.production.example`).
- Separate logical DBs: 0 = cache, 1 = sessions/refresh tokens, 2 = queues.

At scale:
- Redis Streams (or `arq`) worker for email, webhooks, analytics writes.
- Monitor `evicted_keys`, `blocked_clients`, hit rate (alert rules exist).

## Postgres plan

Current: PG 17 with `pg_stat_statements`, slow query log, tuned buffers,
concurrent index script, nightly `pg_dump` (once the VPS backup timer is set).

Connection budget is the first thing that breaks:
`workers × (DB_POOL_SIZE + DB_MAX_OVERFLOW)`. Production example is `2 × 45 =
90`, already close to `POSTGRES_MAX_CONNECTIONS=100`. Going to 4 workers
exceeds it.

- Add **PgBouncer in transaction mode** before exceeding 2 API replicas; point
  the app at PgBouncer and use the direct URL only for Alembic.
- Keep `pool_size` small (10–15) per worker; let PgBouncer multiplex.
- Add a read replica for catalog and admin aggregate queries at 100k+ buyers.
- Partition `orders` and event tables by month past ~10M rows.
- Replace live admin aggregates with materialised views refreshed on a timer.
- Backups: nightly base backup + WAL archiving to object storage = point-in-time
  recovery. Test a restore every month with `scripts/vps/restore.sh`.

## Nginx plan

Current in `deploy/nginx.conf` and `deploy/nginx-http.conf`:
- `client_max_body_size 25m` (admin image uploads otherwise 413).
- Hashed assets cached `1y immutable`; HTML `no-cache`.
- Public catalog GETs cached 30 s upstream with `X-Cache-Status`.
- Auth routes limited to 3 r/s; general API to 30 r/s.
- Keepalive upstream to FastAPI.

Next:
- TLS via `deploy/nginx.tls.conf.template`, HTTP/2, and a Caddy/certbot sidecar
  for automatic renewal.
- Restore real client IP from Cloudflare with `CF-Connecting-IP` restricted to
  Cloudflare IP ranges (never `0.0.0.0/0`).
- Add a waiting-room location for drop paths.
- Keep nginx read-only with tmpfs (already in `compose.yaml`).

## Storage plan

Uploads currently live in a Docker volume (`uploads_data`). That is fine for
one VPS and wrong for replicas. Before horizontal scaling, move uploads to
R2/S3 with a CDN domain and store keys in Postgres. Keep the volume as a local
cache only.

## Deployment sequence for the VPS

```bash
# one time, as root
bash scripts/vps/bootstrap.sh

# as deploy
cp .env.production.example .env.production   # fill real secrets
bash scripts/vps/deploy.sh                   # up -d --wait + smoke checks

# monitoring (optional but recommended)
ENABLE_OBSERVABILITY=1 bash scripts/vps/deploy.sh

# nightly backup
crontab -e
0 3 * * * cd /srv/crewww && bash scripts/vps/backup.sh >> /var/log/crewww-backup.log 2>&1
```

`compose.prod.yaml` removes the host Postgres port, turns on `/metrics`, and
keeps every published port bound to loopback. The edge proxy (Caddy/nginx) is
the only public entry point.

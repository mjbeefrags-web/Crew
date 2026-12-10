# PERFORMANCE_BASELINE.md — CREWWW

Baseline = code state **before** this pass's local edits, plus prior committed baseline `main`/`tier1-perf-smoothness`. All numbers are **simulated headless Chromium**, not real devices; no real GPU. Two measurement setups are kept separate; do not mix.

## Environment

- Built `dist/` (`npm run build`, 20 prerendered routes), served locally (gzip static server on `127.0.0.1:5210`; plain `http.server` for repo perf harness on `5199`).
- Chromium headless, **software rendering**. No network/CPU throttle for repo harness; custom harness uses CDP `Network.emulateNetworkConditions` (150 ms latency, ~1.6 Mbps down / 750 kbps up) + `Emulation.setCPUThrottlingRate=4`, "Slow-4G-ish + 4× CPU", **simulated**.
- Profiles: Phone 390×844 @2x touch; Desktop 1440×900; repo perf also iPhone 13 @3x.
- Not measured: real phone, real GPU, warm/cold CDN cache, Brotli-vs-gzip prod, k6 load, DB `EXPLAIN`, Redis hit-rate. Backend not changed.

## Frontend baseline (repo `npm run perf`, `perf/check-perf.mjs`, non-strict)

Baseline captured **this session after local cleanups, before relying on results** (not a clean pre-edit HEAD re-run). Custom throttled numbers are the cleaner signal; see below.

### `npm run perf` (plain static server, no gzip, no CPU throttle; FCP/LCP/JS/total/INP/long/heap)

| profile | route | result |
|---|---|---|
| mobile | home | FAIL FCP ~4516ms LCP ~8044ms JS ~527KB total ~1924KB |
| mobile | shop | PASS FCP/LCP ~792ms JS ~485KB total ~1708KB |
| mobile | psychedelic drop | FAIL LCP ~6028ms JS ~1150KB total ~3106KB long 2 |
| desktop | home | PASS FCP/LCP ~444ms JS ~527KB total ~2071KB |
| desktop | shop | PASS FCP ~248 LCP ~376ms JS ~485KB total ~1751KB |
| desktop | drop | PASS FCP ~504 LCP ~832ms JS ~1150KB total ~3224KB |

(Non-strict prints FAIL but exits 0; `perf:check` = `--strict`.)

### Custom harness, gzip + Slow-4G + 4× CPU (simulated), FPS during scripted scroll

| profile | route | frame p50 | frame p95 | CLS | notes |
|---|---|---|---|---|---|
| phone (throttled) | home `/` | ~29ms | ~52ms | ~0.02–0.07 | FCP ~2.3s LCP ~5.2s TBT ~467ms (earlier); then ~0.024 after CLS fix |
| desktop | home `/` | ~42–46ms | ~53–78ms | ~0.013 | software render; later ~0.01; **CLS regression investigated** |
| phone (throttled) | shop `/shop` | ~17ms | ~20–23ms | ~0.015 | **shop ~17ms p50** |
| desktop | shop `/shop` | ~36ms | ~44–50ms | ~0.015 | software render |
| phone (throttled) | drop `/drops/psychedelic-minds` | — | — | ~0.03 | LCP ~5.2s→ improved with preload; not all re-run |

### LCP (throttled phone, prior session, honest)

- shop: ~5908ms → **~4580ms** after route LCP image preload (summary; recent re-runs ~4560ms).
- home `/`: ~5.2s (not fixed to ≤2.5s here).
- drop `/drops/psychedelic-minds`: ~6.4s→~6.4s/no improvement observed in a controlled re-test (preload reverted there); not certified.

### JS bundle (Vite production, gzip)

- `three-*.js` ~657 kB / ~166 kB gzip (3D chunk, lazy).
- main `index-*.js` ~474 kB / ~148 kB gzip (this session); shop ~485KB repo harness; drop ~1150KB total JS repo harness.
- ~35 frontend unit + 48 E2E + 37 backend tests independent of perf.

## Backend baseline

- `pytest` **37 passed, 6 skipped**; `ruff check` clean. Build + typecheck + Prettier clean. 
- Latency/caching/DB/Redis/k6: **not measured this session** (no change; honest gap). See `perf/README.md` for `pg_stat_statements` + k6 instructions.

## Baseline conclusion

Not at milestone targets on slowest simulated profile. Strongest confirmed issues were CSS paint (animated filters/backdrop), per-frame CSS-var blast radius, LCP image discovery, CLS from hydration/`content-visibility`, duplicate font preload, footer stacking, not backend. 3D already has an adaptive `createStage`/`deviceTier`.

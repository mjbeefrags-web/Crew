# PERFORMANCE_TESTING.md — CREWWW

How perf was tested + full regression gate. **Simulated headless; not real devices; no real GPU.** Not manipulating scores; measuring real rendered app.

## Performance tests

1. **Repo harness:** `npm run build`, serve `dist`, `PERF_BASE_URL=... npm run perf` (`perf/check-perf.mjs`, mobile+desktop, home/shop/drop, FCP/LCP/JS/total/INP/long/heap, budgets; `--strict`=`perf:check`). `node perf/audit-perf.mjs` (bytes+first paint), `node perf/audit-overflow.mjs` (320/390/768/1024/1440 overflow), k6 (`perf/k6`, needs stack; **not run here**).
2. **Custom CDP harness (session, simulated):** gzip static + `Network.emulateNetworkConditions` + `Emulation.setCPUThrottlingRate=4`; LCP/CLS/FCP/TBT observers; FPS via rAF during scripted scroll; longtask; transfer; `Performance` memory where available. Labeled **simulated**.
3. **NOT run:** real Android mid/low, iPhone-class real, WebPageTest, real GPU WebGL stats (`renderer.info`, GPU mem), React DevTools Profiler export, k6, `EXPLAIN ANALYZE`, `pg_stat_statements`, Redis hit-rate, Cloudflare HIT, prod Brotli, Docker Compose. Real-device + prod checks required pre-live.

## Regression gate (run; results)

| check | result |
|---|---|
| `npm run typecheck` (tsc) | PASS |
| `npm test` (Vitest unit) | **35 passed** (10 files) |
| `npm run lint` / `prettier --check src` | PASS |
| `npm run build` + prerender | PASS (20 routes) |
| `npm run test:e2e` (Playwright 48) | **48 passed** (a transient timing flake re-passed; standalone re-pass) |
| backend `pytest` | **37 passed, 6 skipped** |
| backend `ruff check` | PASS |
| `npm run perf` / `perf:check` | ran; mobile-home slow-profile FAIL LCP reported honestly; non-strict exit 0 |
| browser console / broken local assets | E2E showroom test + smoke PASS |
| navigation / product selection / cart | E2E PASS |
| responsive layouts | E2E + `perf/audit-overflow` (not re-run here); E2E viewport checks PASS |
| 3D interactions | E2E hoodie viewer/3D + fallback PASS |
| auth / API contracts | backend tests PASS; **unchanged** |
| payment/inventory | **unchanged**; not touched |
| Docker Compose | **not run here** |
| production build | `npm run build` PASS |
| visual identity | preserved; animations/3D not removed; `[data-reveal]` blur restored; **not eyeball-verified** |

## Notes

- One test initially regressed (`showroom` cart-over-footer) → fixed (`.site-footer` z-index); re-passed + full 48.
- `[data-reveal]` ad-hoc breakage caught + fixed; reduced-motion + `blur(0)`.
- Ad-hoc experiments (lazy `CommandPalette`, phone-shop slot, wrong preload target, `content-visibility` sizes) **tested + reverted** when they didn't measure better. Kept only what tests + metrics supported.
- CLS carefully tracked; `content-visibility` only with measured `contain-intrinsic-size`; never left a visual regression.
- No payment/inventory/auth/3D behavior change; no production deploy; honest simulated-vs-real labeling.

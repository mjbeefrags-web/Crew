# Optimization test results

## Automated suites (final working tree)

| Command | Result |
|---|---|
| `npm run typecheck` | pass |
| `npm run lint` | pass |
| `npm test -- --run` | 35 passed / 10 files |
| `npm run test:e2e -- --workers=1` | 38 passed |
| `cd backend && python -m pytest -q` | 33 passed, 6 skipped |
| `cd backend && python -m ruff check .` | all checks passed |
| `npm run build` (with production env) | pass, 20 routes prerendered |
| Clean Docker-context build simulation | pass |
| `docker compose -f compose.yaml -f compose.prod.yaml config --quiet` | pass |

## Live Lighthouse — immersive target

| Profile | Score | FCP | LCP | TBT | CLS |
|---|---:|---:|---:|---:|---:|
| Mobile baseline | 41 | 1.2 s | 8.9 s | 4,830 ms | 0 |
| Mobile final | 47 | 1.6 s | 6.9 s | 1,670 ms | 0 |
| Desktop baseline | 32 | 0.5 s | 1.8 s | 2,720 ms | 0.675 |
| Desktop final | 66 | 0.4 s | 1.4 s | 690 ms | 0 |

## Browser checks performed

- Playwright `layout-shift` observer on the live target before and after the
  height reservation: total CLS 0.548 → 0.
- Playwright console/page-error monitoring on live routes: no errors after the
  final deploy.
- Responsive verification at 360, 390, 768, 1024 and 1440 px: no horizontal
  overflow.
- WebGL fallback, reduced-motion and direct URL navigation are covered by the
  E2E suite.

## Measurements recorded as unavailable

- React Profiler commit timings — no Profiler build was captured.
- Steady-state FPS — no sampling run was completed; marks exist for WebGL init.
- WebGL initialization duration — instrumented (`crewww-webgl-init`) but not
  sampled in a report.
- INP — Lighthouse did not report a value for the target.
- Before/after screenshots — screenshots were captured during visual checks
  but were not saved into the docs directory for this milestone.

## Recommended next tests

1. Capture React Profiler commits on the immersive route and isolate the
   1,411 ms entry task.
2. Sample FPS for 10 s idle + 10 s interaction at 1440 px and 390 px.
3. Re-run Lighthouse after srcset/priority-image work and compare mobile LCP.
4. Add `npm run perf:check` to CI once the budgets in `PERFORMANCE_BUDGET.md`
   are met locally.

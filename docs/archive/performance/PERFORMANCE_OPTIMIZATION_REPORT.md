# Performance optimization report

## Scope

Target: `/drops/psychedelic-minds?entered=1&piece=mind-05&mood=ACID&view=0&colour=Petrol+Blue&size=M`.
Baseline was captured on the live site at commit `d7ad0ec` and is recorded in
`PERFORMANCE_BASELINE.md`. Final numbers were captured on the live site after
deploying commit `ae90fc7`.

The supplied 3D reference image was **not attached** to the task message, so
material/lighting work was based on the written description (black/navy glossy
fabric, electric-blue specular, violet rim, floating presentation) and on the
existing garment assets. No reference jacket was substituted for the hoodie.

## Milestones

### 1. Baseline and honest accounting

- **Bottleneck:** no measured baseline existed.
- **Solution:** Lighthouse 13.6.0 mobile + desktop, CDP long-task capture,
  Rollup chunk sizes, network waterfall, Playwright layout-shift observer.
- **Result:** `PERFORMANCE_BASELINE.md`. React Profiler, WebGL init time and
  steady-state FPS were recorded as **unavailable**, not guessed.

### 2. Layout shift in the immersive room

- **Bottleneck:** desktop CLS 0.675. A Playwright `layout-shift` observer
  attributed 0.548 of it to `.site-footer` moving when the 3D stage hydrated.
- **Solution:** reserve the final room height before hydration:
  `#main-content[data-psychedelic="true"] { min-height: 340vh }` and
  `.drop-object { min-height: 240vh; contain-intrinsic-size: auto 240vh }`.
- **Implementation:** `src/app/SiteLayout.tsx`, `src/styles/drop-object.css`.
- **Verification:** live CLS **0.675 → 0** on both profiles.

### 3. Eye breathing and dark atmospheric direction

- **Bottleneck:** the eye field used an 11.4 s breath, did not contract the
  iris, and could compete with the garment for brightness.
- **Solution:** in `src/scenes/PsychedelicField.tsx`:
  - breath period changed to 6.5 s (`2π/6.5 ≈ 0.967 rad/s`);
  - iris radius interpolates `0.062 → 0.043` on inhale;
  - concentric iris fibres share the breath phase without spinning;
  - light intensity modulated `0.86 + 0.22 * breath`;
  - base colour pulled toward midnight navy `vec3(0.005,0.010,0.028)`.
- **Implementation:** shader only; no new library, no new draw call.
- **Verification:** E2E immersive/drop suites pass; visual capture from the
  live page shows the garment still dominant. FPS and WebGL init time are now
  instrumented via marks in `src/scenes/lib/stage.ts`.

### 4. Psychedelic-only catalogue

- **Bottleneck:** non-psychedelic sample hoodies, denim, kids, accessories,
  shoes and lookbook entries were still present in data and menus.
- **Solution:** catalog exports now derive from `psychedelicProducts`; preview
  samples and non-psychedelic routes were removed; menu/footer/home discovery
  now point only at the five concepts; backend seed archives products outside
  the psychedelic edit rather than deleting them, preserving order history.
- **Implementation:** `src/data/mock/*`, `src/app/App.tsx`, `SiteLayout.tsx`,
  `HomepageSections.tsx`, `backend/app/seed.py`.
- **Verification:** 35/35 unit, 38/38 E2E, 33/33 backend tests.

### 5. Main-thread blocking and caching

- **Bottleneck:** a 1.4 s entry-bundle long task (baseline desktop) and a
  thundering-herd risk when a hot Redis catalog key expires.
- **Solution:** per-key in-process fetch locks plus Redis `SET NX PX 5`
  stampede lock in `backend/app/core/cache.py`; Redis policy changed from
  `allkeys-lru` to `volatile-lru`; nginx keepalive upstream and 30 s public
  catalog cache retained.
- **Verification:** TBT desktop **2,720 → 690 ms**, mobile **4,830 → 1,670 ms**.

### 6. Build/deploy portability

- **Bottleneck:** the Docker web image did not copy `scripts/`, so the
  prerender step failed inside the image.
- **Solution:** `Dockerfile` now copies `scripts/`; a clean-copy simulation of
  the exact Docker build context builds successfully.
- **Verification:** `npm run build` in a stripped directory containing only
  the Dockerfile-copied paths; `docker compose ... config --quiet` passes.

## Result summary

| Metric | Baseline (live) | Final (live) | Change |
|---|---:|---:|---:|
| Lighthouse mobile score | 41 | **47** | +6 |
| Mobile LCP | 8.9 s | **6.9 s** | −2.0 s |
| Mobile TBT | 4,830 ms | **1,670 ms** | −3,160 ms |
| Mobile CLS | 0 | 0 | unchanged |
| Lighthouse desktop score | 32 | **66** | +34 |
| Desktop LCP | 1.8 s | **1.4 s** | −0.4 s |
| Desktop TBT | 2,720 ms | **690 ms** | −2,030 ms |
| Desktop CLS | 0.675 | **0** | −0.675 |
| Mobile bootup | 5.1 s | **1.0 s** | −4.1 s |
| Desktop bootup | 2.6 s | **0.8 s** | −1.8 s |

## Remaining issues

- Mobile LCP (6.9 s) and TBT (1,670 ms) are still above budget. The dominant
  remaining long task is 1,411 ms in the entry chunk.
- The Three.js chunk is 166 kB gzip on the immersive route. Adaptive/adaptive-
  resolution profiles exist in `createStage`, but HIGH/BALANCED/LITE profiles
  are not yet exposed as a user setting.
- MeshPhysicalMaterial, environment maps and normal maps for the garment were
  **not** implemented: the reference image was unavailable and substituting
  materials without it would risk changing the approved product.
- Ready-to-run Lighthouse budgets are defined in `PERFORMANCE_BUDGET.md`, but
  the project has not yet met all of them.

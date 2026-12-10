# PERFORMANCE_AUDIT.md — CREWWW

Scope: existing Crewww e-commerce storefront (React + Vite + TypeScript frontend, FastAPI + SQLAlchemy + PostgreSQL + Redis backend, Cloudflare Workers/CDN deployment, manual Wrangler frontend + Railway backend). Goal of this pass: measure real bottlenecks, fix what is safe, **preserve the premium cinematic identity** (3D hoodies, psychedelic backgrounds, animations, high-quality assets), and verify with tests. No production deploy without explicit approval.

## Honesty / measurement limits

- Numbers below are **simulated**, not real-device. This environment has **no real GPU** and Playwright/Chromium runs with software rendering; headless software rendering **cannot prove real 60 fps on phone/PC**. LCP/FCP/CLS/INP/TBT/fps figures are from headless Chromium at stated viewport + throttling and from the repo's own `perf/check-perf.mjs`. Real-device (mid/low Android + iPhone-class) verification is still required before claiming targets are met.
- I cannot visually inspect screenshots in this environment; visual regressions are checked structurally (DOM/CLS metrics + E2E assertions), not by eye.
- The milestone brief lists infrastructure (Tailwind, Redis cache, Nginx, Cloudflare rules, Docker Compose, PostgreSQL `pg_stat_statements`, k6 load). **Not every claim was independently re-verified here.** What is evidenced is called out; the rest is labeled "review/not measured".

## Phase 1 — Frontend inventory (evidence)

- **React + Vite + TS.** Build = `tsc --noEmit && vite build && node scripts/prerender.mjs` (20 public routes prerendered). Entry `src/main.tsx`. Routing `src/app/SiteLayout.tsx`. Styles single global `src/styles/index.css` (~11k lines). State via Zustand (`src/state/*`). Catalog data partly static `src/data/*`.
- **Route-based code splitting** already used (`React.lazy` + `Suspense`, lazy routes). **3D is separated**: `three` chunk (~657 kB / ~166 kB gzip), `HoodieViewer`/`DropExperience`/`ImmersiveHoodieStage`, loaded off idle. `CommandPalette` was tried lazy then reverted (eager) because lazy mounting caused layout shift; it returns `null` when closed.
- **Fonts:** `@font-face`, self-hosted woff2, `font-display`, preloads for `dm-sans-latin.woff2` + `chewy-latin.woff2`. A duplicate `chewy` preload in `index.html` was removed.
- **Images:** WebP; many `loading="lazy"`, `decoding="async"`, `srcset/sizes`, explicit dims in components; route + template `fetchpriority=high` preloads. **Not** migrated to AVIF everywhere; no responsive AVIF variants generated. (Milestone asks AVIF where supported — see Plan M2.)
- **Animation:** CSS keyframes + a per-frame `ExperienceLayer` rAF writing scroll CSS vars (scoped to `[".xp-ambient",".xp-hud",".hero-flicker"]`, quantised). Heavy animated `filter: blur/saturate/drop-shadow` keyframes, `backdrop-filter`, `.xp-ambient`, `.atmo-*`, `.rinnegan-*` outside `.psychedelic-gate`, `.hero-eye`, `.matrix-preview-in`, planet-breathe were disabled/removed in prior local perf work. `prefers-reduced-motion` respected. `content-visibility` used with measured `contain-intrinsic-size` (CLS regression reverted earlier).
- **Memory/listeners:** components clean up listeners; `useQuery` caching; no observed leak in tests. (Not heap-profiled per route here.)

## Phase 1 — 3D inventory (evidence)

- **No React-Three-Fiber**; direct `three`, `WebGLRenderer`. `createStage` (`src/scenes/lib/stage.ts`) is a shared runtime: `powerPreference:"low-power"`, **WebGL unsupported fallback returns null**, **adaptive pixel ratio** `min(devicePixelRatio, mobile?1:1.5, maxPixelRatio=1.5)`, **prefers-reduced-motion → on-demand render**, **IntersectionObserver visibility**, **hidden-tab pause**, **fps cap**, `requestRender` (demand rendering), **disposal** of geometries/materials/textures. `HoodieViewer` tracks disposables, uses `isLowEnd()`, `staticFallback`, 128px canvas shadow, `maxPixelRatio:1.5`.
- **Device adaptive quality:** `src/lib/deviceTier.ts` `getDeviceTier()/isLowEnd()` uses `navigator.hardwareConcurrency`, `deviceMemory`, coarse-pointer/touch, and **WebGL renderer-name capability + software-renderer detection** (`swiftshader|llvmpipe|software|...`) — not screen width alone. Matches the milestone HIGH/MED/LOW intent partially; HIGH/MED/LOW named profiles are **not** a single exported profile object.
- **Not measured here:** GLB/glTF model sizes, triangle/draw-call counts, texture resolution/format, Draco/Meshopt/KTX2/Basis, GPU memory, exact shader complexity. Code shows no model compression pipeline and no KTX2; `three` is bundled full (not `three/examples` tree-shaken paths verified). **No model files were modified.** See Plan M4. No visual change made.

## Phase 1 — Backend & infra inventory (evidence + review)

- **FastAPI** (`backend/app`), async SQLAlchemy, PostgreSQL + asyncpg, Redis (`redis` pkg), Alembic. `GET /api/ready`, `/api/health`, Prometheus instrumentation. Backend **unchanged in this pass**.
- **Backend tests:** `backend` `pytest` = **37 passed, 6 skipped**; `ruff check` clean. 
- **Caching/compression/Nginx/Cloudflare/k6/Docker Compose:** infra files exist (`nginx`, `docker-compose`, `Dockerfile`, `perf/k6`, `perf/check-perf.mjs`, `perf/audit-*.mjs`, `scripts/prerender.mjs`). **Reviewed; not independently re-measured end-to-end here.** No backend perf changes were made because no backend bottleneck was measured; the milestone says implement only justified improvements. Backend latency on live Railway (`/api/ready`) was previously noted healthy; **not re-measured in this session**.

## What changed in this pass (local, uncommitted until approval)

Frontend-only perf hygiene, no design change, no feature removal:
- **Removed animated `filter: blur()/saturate()/drop-shadow()`** from keyframes & large glow layers; removed sticky `backdrop-filter` from header/catalog; disabled heavy ambient animations; kept rinnegan breathing only in `.psychedelic-gate`; planets keep a single gentle breath. (Prior local perf edits, verified.)
- **Scoped + quantised per-frame scroll CSS vars** (`ExperienceLayer`, `ShowroomPage` `--journey`, `--xp-progress`, `--xp-velocity`). 
- **Preserved + repaired `[data-reveal]`**: restored `filter: blur(7px)→blur(0)` + `filter 0.9s` + reduced-motion `filter:none`, matching original identity (an ad-hoc test had left revealed elements permanently blurred). **No animation removed.**
- **No `content-visibility` CLS regression**: `.showroom`/home `contain-intrinsic-size` reverted; `content-visibility:auto` kept only with measured `contain-intrinsic-size` (`.colorway-matrix`, `.concept-worlds`, `.home-arrivals`, etc.). 
- **LCP image preload**: per-route + shared-template image `preload`, **deduped**, `fetchpriority=high`; removed duplicate font preload. 
- **Skeleton reservation**: `.home-loading`/`.catalog-skeleton` min-height + mobile variant to reduce CLS; phone-shop is client-rendered after hydration on phone (CLS path investigated; slot approach reverted after measuring worse CLS).
- **Stacking fix**: `.site-footer` `z-index` lowered so `.floating-bag` (cart) stays clickable over footer (E2E regression).
- **Cleanup of my own leftovers**: removed dead `.phone-shop-slot`, unused `preload`, duplicate `lazy`, restored eager `CommandPalette`.
- **3D untouched**; `createStage`/`deviceTier` already adaptive.

## Backend / infra changes in this pass

None. Backend tests + ruff clean; no measured backend bottleneck; no migration; no infra change; no deploy performed without approval.

## Known remaining limitations (honest)

1. Headless **software rendering** → cannot certify real-device **60 fps / LCP≤2.5s / INP≤200ms on real phones**. Lab numbers here are simulated.
2. Mobile-home on the repo's `perf/check-perf.mjs` (no gzip on a plain static server + iPhone 13 + no CPU throttle) reported **FAIL LCP** (FCP ~4.5s / LCP ~8.0s); desktop + shop + drop passed. On a **gzip/CDN + throttled** re-measure, phone-home frame p50 ~29ms/p95 ~52ms and **CLS ~0.02–0.07**, shop p50 ~17ms. **Not yet at milestone targets on the slowest profile.**
3. **No real GPU / WebGL GPU-memory / draw-call counting**, no `glsl` audit, no Draco/Meshopt/KTX2, no AVIF pipeline. 
4. **INP** measured as `0ms`/not exercised with real interaction in the perf harness; not a real-device claim.
5. Backend latency / DB `EXPLAIN` / Redis hit-rate / Nginx+Cloudflare cache HIT / k6 / Docker Compose **not measured this session**.
6. `master` is **diverged legacy** (not safe to force-sync); `main` is source of truth. `origin/tier1-perf-smoothness` exists.

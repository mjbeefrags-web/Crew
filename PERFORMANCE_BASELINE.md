# CREWWW — Performance baseline

**Measured:** 2026-11-29 against the live immersive target at commit `d7ad0ec`
(before the local optimization work in this branch).

**Target URL**

```
https://crewww-storefront.crewww-storefront.workers.dev/drops/psychedelic-minds?entered=1&piece=mind-05&mood=ACID&view=0&colour=Petrol+Blue&size=M
```

**Tooling**

- Lighthouse CLI 13.6.0 (Chrome/Chromium from Playwright, headless).
- Production Vite build and Rollup chunk sizes.
- Playwright/Chrome DevTools Protocol for long tasks and network waterfall.
- No React Profiler capture was available in this environment — recorded as
  unavailable, not estimated.
- WebGL initialization time and steady-state FPS were not instrumented in the
  baseline build — recorded as unavailable.

## Lighthouse — mobile (simulated mid-range phone)

| Metric | Value | Budget | Status |
|---|---:|---:|---|
| Performance score | **41** | ≥ 85 | Fail |
| First Contentful Paint | 1.2 s | — | — |
| Largest Contentful Paint | **8.9 s** | ≤ 2.5 s | Fail |
| Total Blocking Time | **4,830 ms** | ≤ 200 ms | Fail |
| Cumulative Layout Shift | 0 | ≤ 0.1 | Pass |
| Speed Index | 5.4 s | — | — |
| Time to Interactive | 8.9 s | — | — |
| Bootup time | 5.1 s | — | — |

## Lighthouse — desktop

| Metric | Value | Budget | Status |
|---|---:|---:|---|
| Performance score | **32** | ≥ 90 | Fail |
| First Contentful Paint | 0.5 s | — | — |
| Largest Contentful Paint | 1.8 s | ≤ 2.5 s | Pass |
| Total Blocking Time | **2,720 ms** | ≤ 200 ms | Fail |
| Cumulative Layout Shift | **0.675** | ≤ 0.1 | Fail |
| Speed Index | 3.0 s | — | — |
| Time to Interactive | 3.7 s | — | — |
| Bootup time | 2.6 s | — | — |

## Long tasks (desktop, from Lighthouse trace)

| Duration | Attribution |
|---:|---|
| 1,427 ms | `index-*.js` (entry bundle) |
| 826 ms | Unattributable (browser work) |
| 560 ms | `index-*.js` |
| 99 / 94 / 77 ms | `index-*.js` |

A single 1.4 s main-thread task on the entry bundle is the dominant blocker.
The same page on mobile spends 5.1 s in bootup.

## Bundles (production build at baseline)

| Chunk | Raw | Gzip |
|---|---:|---:|
| `three-*.js` | 589 kB | 148 kB |
| `index-*.js` | ~481 kB | ~150 kB |
| `AdminDashboardPage-*.js` | ~28 kB | ~9 kB |
| `CommercePages-*.js` | ~22 kB | ~6 kB |

Unused JavaScript reported by Lighthouse:

- `three-*.js` — 105 kB wasted on mobile, 62 kB on desktop.
- `index-*.js` — ~83 kB wasted on both profiles.

## Largest network assets (desktop)

| Asset | Transfer |
|---|---:|
| `index-*.js` | 151 kB |
| `three-*.js` | 150 kB |
| `02-life-in-scroll-dtg-back-print.webp` | 137 kB |
| `unfinished-evolution.webp` | 118 kB |
| `time-doesnt-exist-here.webp` | 105 kB |
| `04-lost-in-the-frequency-dtg-back-print.webp` | 93 kB |
| `too-many-tabs.webp` | 77 kB |
| `front-right.webp` | 56 kB |

## Architecture / dependency audit

- React 19, React Router 7, TanStack Query 5, Zustand 5, Three.js 0.187.
- No React Three Fiber, GSAP or Framer Motion.
- Route-level `React.lazy` + `Suspense` already split `ShowroomPage`,
  `ProductPage`, `CatalogPage`, `PsychedelicDropPage`, admin and content routes.
- Three.js is isolated into its own manual chunk via `vite.config.ts` and is
  only loaded by the immersive drop/drop-object routes.
- A build-time prerender step (`scripts/prerender.mjs`) writes static HTML for
  43 public routes; `main.tsx` hydrates it.
- Fonts are self-hosted WOFF2 (`dm-sans`, `dm-mono`, `instrument-serif`, plus
  the new `chewy` logo face) with no third-party CSS.
- Images are WebP; decorative portals use 420 px thumbs.
- Redis is used for catalog read-through caching with pub/sub invalidation;
  nginx caches public catalog GETs for 30 s; API sets `max-age=60` on public
  catalog responses.

## Identified bottlenecks

1. **Entry bundle long tasks** — a 1.4 s task and several 0.1–0.6 s tasks in
   `index-*.js` dominate TBT. Likely causes: hydration of the full shell,
   experience-layer listeners, and eager initialization of global state.
2. **Desktop CLS 0.675** — the drop room loads imagery and the 3D stage
   without reserved space; layout shifts during load.
3. **Mobile LCP 8.9 s** — the largest image is not prioritized and the
   renderer is blocked by the same main-thread work.
4. **Three.js chunk** — 105 kB unused on mobile; it is loaded for the target
   route but idle/invisible portions of the scene may still initialize.
5. **Full-size artwork** — several 77–137 kB WebP plates load on the home and
   drop routes; responsive variants and on-demand colour variants are needed.
6. **Unavailable measurements** — React Profiler commit timings, WebGL context
   init time, and steady-state FPS were not captured in this baseline. They
   must be instrumented before claiming GPU improvements.

## Remaining issues / next milestones

- Add `content-visibility` and explicit aspect-ratio reservations to the drop
  room gallery and hero to drive CLS toward 0.
- Instrument `performance.mark()` around WebGL context creation and first
  frame; collect FPS over a 10 s idle window.
- Profile the 1.4 s entry task with Chrome DevTools CPU profiler and split the
  responsible initialization into idle-time work.
- Add responsive `srcset` and prioritize the selected colourway's assets.
- Re-run both Lighthouse profiles after each milestone and record deltas in
  `OPTIMIZATION_TEST_RESULTS.md`.

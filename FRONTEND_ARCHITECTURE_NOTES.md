# Frontend architecture notes

## Stack and delivery

- React 19 + TypeScript + Vite 8, React Router 7, TanStack Query 5, Zustand 5.
- Three.js 0.187 is used directly (no React Three Fiber, no GSAP, no Framer Motion).
- `vite.config.ts` isolates Three.js into its own manual chunk; home, shop,
  catalog, admin and content routes do not load it.
- `App.tsx` lazy-loads every page behind `SiteLayout`'s `Suspense` boundary.
- `scripts/prerender.mjs` renders 20 public routes to static HTML at build
  time; `main.tsx` hydrates only when `data-route` matches the current path.
- Self-hosted WOFF2 fonts (DM Sans, DM Mono, Instrument Serif, Chewy).

## Immersive room

- `PsychedelicDropPage.tsx` owns URL state (`piece`, `mood`, `view`, `colour`,
  `size`), shopping controls and the responsive layout.
- `PsychedelicField.tsx` is an orthographic full-screen shader plane for the
  psychedelic eye. It now breathes on a 6.5 s cycle, contracts the iris,
  modulates light and keeps the field near midnight navy.
- `DropObjectStage.tsx` / `HoodieViewer.tsx` own the garment stage.
- `src/scenes/lib/stage.ts` is the shared renderer runtime: visibility-aware
  loop, capped FPS (40 on small screens, 45 default), adaptive pixel ratio,
  reduced-motion fallback, context-loss handling and full disposal.
- WebGL init is marked with `crewww-webgl-init-start/end` and a
  `crewww-webgl-init` measure for profiling.

## Rendering profiles

Implemented in `createStage` today:

- **Adaptive DPR** — capped by device width and `maxPixelRatio`.
- **Visibility suspension** — `IntersectionObserver` + document visibility.
- **Reduced motion** — collapses to on-demand rendering.
- **Software renderer fallback** — `deviceTier.ts` detects SwiftShader/llvmpipe
  and routes to a WebP photo fallback.

Not yet exposed as explicit HIGH/BALANCED/LITE presets:

- HIGH, BALANCED and LITE are planned as a follow-up milestone. Today's
  behavior is closest to BALANCED, with LITE provided by the photo fallback.
- Baked lighting, shadow-map tuning and instanced rendering are not implemented
  because the existing scene is a single garment plus a shader backdrop.

## Data and caching

- Public catalog GETs are cached in nginx for 30 s and in Redis for 300 s with
  pub/sub invalidation and a stampede lock.
- Private responses (cart, orders, account, admin) are never cached publicly.
- `backend/app/seed.py` only creates missing products. With `--reset` (local
  databases only) it restores the starting values and archives the rest.

## Known constraints

- The supplied 3D reference image was not received; garment material work was
  limited to the existing approved assets and the written direction.
- CLS is fixed, but TBT and mobile LCP remain above budget.

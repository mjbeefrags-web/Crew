# Frontend performance architecture

Measured on the live storefront with a Pixel 7 profile and 4× CPU throttle,
before and after the 2026-11-28 pass:

| Metric | Before | After |
|---|---|---|
| First contentful paint (cold) | 4.2 s | ~0.5–1.0 s (prerendered HTML) |
| First-load transfer | 1648 KB | 857 KB |
| Images on first load | 822 KB | 500 KB |
| Full-size artwork plates | 5 | 0 |
| Dropped frames during a full scroll | 97 / 171 | ~2–17 / 230 |
| Total main-thread long tasks | 928 ms | ~780 ms |

## Rules that must not be broken

1. **Never call `setState` from a scroll handler.** `ShowroomPage` keeps only
   the discrete chapter in React state; continuous progress is written to
   refs/DOM inside a single `requestAnimationFrame` callback.
2. **Never write inherited CSS custom properties to `:root` on scroll or
   pointer move.** It restyles the whole document (measured 18 ms per write on
   a mid-range phone). `ExperienceLayer` writes only to the six elements that
   read the variables, and skips unchanged values.
3. **Decorative artwork uses thumbs.** `psychedelicThumb()` points at 420 px
   WebP companions (~250 KB for all five instead of ~590 KB). Full plates are
   reserved for the drop room and PDP.
4. **Motion budget on touch devices.** Infinite decorative animations and
   `backdrop-filter` are disabled under `(hover: none)` / `max-width: 680px`.
   Feedback animations (loading, travel, sound) remain.
5. **Public routes are prerendered at build time.** `scripts/prerender.mjs`
   renders 43 public routes into `dist/`; `main.tsx` hydrates that markup only
   when `data-route` matches `location.pathname`. Cloudflare serves the
   prerendered home page as the SPA fallback, so client-only routes (cart,
   checkout, account, admin) clear the container and mount fresh. Never
   introduce render-time randomness or browser-only state into a prerendered
   route or hydration will mismatch.

## Where things live

- `src/components/ExperienceLayer.tsx` — scoped scroll/pointer variables.
- `src/pages/ShowroomPage.tsx` — rAF-throttled chapter progress.
- `src/entry-ssr.tsx` + `scripts/prerender.mjs` — build-time HTML.
- `perf/check-perf.mjs` — `npm run perf:check` budget harness.
- `docs/operations/monitoring.md` — real-user measurement after deployment.

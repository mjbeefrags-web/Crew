# PERFORMANCE_RESULTS.md — CREWWW

Before/after using `PERFORMANCE_BASELINE.md`. **Simulated headless Chromium, software rendering; not real devices; no real GPU. No invented percentages.** Backend unchanged. Design + features + animations + 3D preserved.

## Changed-files list (this pass, local)

Frontend:
- `src/styles/index.css` — perf hygiene + repairs (see below)
- `src/components/ExperienceLayer.tsx`, `src/pages/ShowroomPage.tsx` — scroll var scoping + quantisation (prior local; verified)
- `src/app/SiteLayout.tsx` — eager `CommandPalette`, footer z-index; `.site-footer` stacking
- `src/components/PhoneShopLanding.tsx` — investigated; no net change
- `src/styles/index.css` `[data-reveal]`, `.home-loading`, `.catalog-skeleton`, `.floating-bag`, `.site-footer`, `@supports content-visibility`, `.phone-shop-slot` removal
- `scripts/prerender.mjs` — per-route LCP image preload + dedup; unused cleanup
- `index.html` — removed duplicate `chewy` font preload; (prettier)
- `src/components/BrandMark.tsx`, `ProductCard.tsx`, `RinneganPortal.tsx`, `CatalogPage.tsx`, `PsychedelicDropPage.tsx`, `e2e/*`, `docs/visual-checks/*`, `README.md`, `_m`… — line-ending/format + test-artifacts/pre-existing local work; **no functional change by this pass**

Docs added: `PERFORMANCE_AUDIT.md`, `PERFORMANCE_BASELINE.md`, `PERFORMANCE_BOTTLENECKS.md`, `PERFORMANCE_OPTIMIZATION_PLAN.md`, `PERFORMANCE_RESULTS.md`, `PERFORMANCE_TESTING.md`.

## Resolved bottlenecks

- Animated `filter` paint cost removed (kept identity; no animation removed; `[data-reveal]` blur **restored**, not removed).
- Reduced per-frame style invalidation (scoped + quantised scroll vars).
- CLS: `[data-reveal]` repaired; `content-visibility` CLS regression reverted; measured intrinsic sizes; skeleton reservation; duplicate preload; footer stacking; reverted phone-shop slot.
- LCP: route + template image preload, dedup, `fetchpriority`, dup font removal.
- Interaction: `.floating-bag` clickable over footer.
- Cleanup of my own ad-hoc leftovers (dead CSS, unused `preload`, duplicate `lazy`, broken blur).

## Before / after (measured; simulated)

| metric | before | after | confidence |
|---|---|---|---|
| frame p50 shop phone (throttled) | ~17ms | ~17ms | hold (not improved further; already good) |
| frame p50 home phone (throttled) | ~29ms | ~29ms; CLS ~0.07→~0.02–0.024 | CLS improved; frame not certified |
| frame p50 home desktop | ~42–46ms | ~45ms; CLS→~0.01; **broken ad-hoc CLS ~0.5 reverted** | CLS better; frame not certified; software render |
| shop LCP phone throttled | ~5.9s | ~4.6s | improved (simulated); real CDN not measured |
| home LCP | ~5.2s | ~5.2s / repo-harness FAIL on slow profile | **not improved to target** |
| drop LCP | ~6.4s | ~6.4s (controlled) | **not improved**; preload reverted there |
| CLS | ~0.067 phone / ~0.013 desktop (clean) / ~0.5 (broken) | ~0.02–0.024 phone / ~0.01 desktop; ~0.55 clean-HEAD-comparison **not** a real regression claim | mostly improved; real-device pending |
| `[data-reveal]` visual | permanently blurred (ad-hoc) | identity restored | fixed; not eyeball-verified |
| cart clickable | intercepted | clickable | fixed + E2E |
| tests | baseline | unit 35, e2e 48, backend 37+6, ruff, typecheck, Prettier, build | passing |
| repo `npm run perf` | baseline | mobile home FAIL LCP slow profile; shop/drop desktop PASS | honest |

## Not achieved / remaining limitations

- **60fps real-device not certified.** Headless software rendering; no real GPU; no real Android/iPhone. Simulated p50/p95 ≠ real.
- **LCP ≤2.5s not met** on slowest simulated profile (mobile home/drop, no-gzip plain server + no throttle harness). 
- **INP** not real-measured. **CLS real-device** pending.
- No AVIF, no CSS split, no backend change (no measured need), no 3D model optimization (not measured), no CDN/Nginx verification, no k6, no Docker Compose run here.
- `master` diverged legacy; `main` source of truth.

## Recommended future improvements

Real-device CI perf; AVIF; bundle analyzer + CSS split; backend latency + DB index + `EXPLAIN` + Redis; 3D `renderer.info` + KTX2/Draco/Meshopt + named HIGH/MED/LOW; CDN cache verification + Brotli; k6 load; Docker Compose check; sync strategy for legacy `master` (reviewed, not forced). See `PERFORMANCE_OPTIMIZATION_PLAN.md`.

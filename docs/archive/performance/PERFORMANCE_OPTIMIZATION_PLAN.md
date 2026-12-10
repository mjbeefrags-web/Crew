# PERFORMANCE_OPTIMIZATION_PLAN.md — CREWWW

Milestones M1–M8. Small, independently testable batches. **No massive unreviewed rewrite. No deploy to production without explicit approval. Preserve design identity, 3D, animations, assets, interactions.** "Obtain review before proceeding to risky architectural changes."

Targets (aspirational, **not yet certified on real devices**): Lighthouse 90+ where achievable; LCP ≤2.5s; INP ≤200ms; CLS ≤0.1; 60fps desktop 3D capable; ≥30fps supported mobile 3D; no removed features.

## Already done locally (M1 partial + some M2/M3/M4/M5)

- M1 baseline + this audit/plan.
- M2-ish: WebP, lazy, srcset/sizes, dims, preload `fetchpriority`, dup removal, skeleton, CLS work. (Not AVIF.)
- M3-ish: route split + lazy 3D + off-idle; `CommandPalette` not lazy. 
- M4: `createStage` adaptive quality already; no change; verify.
- M5: reduced-motion, low-end `isLowEnd`, reduced animated filters; responsive.
- M8: full test gate + `perf/check-perf` + custom harness + (honest) results doc.

## M1 — Baseline & profiling (continue)

Tasks: real-device profile (mid+low Android, iPhone-class); Chrome Performance/Network; React Profiler; bundle analyzer; CLS/LCP/INP/FCP/TBT/TTFB; memory + listeners; **WebGL stats** (renderer.info, GPU mem, drawcalls, tris); backend latency; DB `EXPLAIN`; Redis hit-rate; k6.
Risk: low. Gate: reproducible baseline; honest simulated vs real labeling. 

## M2 — Images, fonts, static (not all done)

- AVIF with WebP fallback; responsive variants (sizes); correct ratios; `fetchpriority` only true LCP; preload only critical; font subset/preload; `font-display`; no regressions; don't degrade visuals.
- Risk: Medium. Needs real visual check (can't here). **Not implemented; recommend.**

## M3 — JS / React (partial done; rest gated)

- Confirm tree-shaking; `three` subpath; no dup packages; `npm ls`; bundle analyzer; reduce initial JS; `React.memo/useMemo/useCallback` **only if profiler justifies**; context boundaries; virtualization only for truly large lists; no big rewrite.
- Risk: Medium. **Review before structural change.**

## M4 — Three.js / GPU (code already good; measure first)

- Measure `renderer.info`, GPU mem, tris, drawcalls, shader, shadows, particles, textures; then: Draco/Meshopt, KTX2/Basis, resize maps, atlas, merge, invisible-geometry removal, demand-render, offscreen pause, disposal, object reuse, shadow/post tiers, HIGH/MED/LOW **named profile object**, runtime observation. Keep current `createStage`/`deviceTier`.
- Risk: High (visual). **Not done without measurement + review. No model changed.**

## M5 — Mobile + adaptive (partial)

- Lower DPR (done in stage), reduced particles (existing), pause offscreen (done), reduced backdrop (done), no layout anim, reduced-motion (done), touch, no long tasks, menus/galleries. Real low-end test pending.

## M6 — Network/CDN/caching (review, not measured)

- Brotli + gzip; immutable hashed assets long cache; correct `Cache-Control`; ETag; no caching private; Cloudflare cache rules + HIT verify; image delivery; fewer origin; avoid unnecessary Worker; API/auth cache correctness; reduce duplicate/sequential API; paginate; field-select; **no stale inventory/pricing/auth**. 
- **Not changed** (not measured). 

## M7 — FastAPI + DB (measure first; nothing changed)

- Profile endpoints; indexes; N+1; pooling; `EXPLAIN ANALYZE`; reduce round trips; Redis; serialization; no async blocking; jobs. **Implement only justified. No migration. No change made.**

## M8 — Regression + final benchmarking (done partially)

Gate after every change (ran):
1. `npm run typecheck`
2. `npm test` (unit)
3. `npm run lint`/`format` (Prettier)
4. `npm run build` (+ prerender)
5. `npm run test:e2e` (Playwright)
6. backend `pytest`, `ruff check`
7. `npm run perf` / `perf:check`, `perf/audit-*`, k6 (k6 not run here)
8. production build; browser console; broken images; nav; product selection; cart; responsive; 3D; auth/API; **Docker Compose** (not run here); payment/inventory/auth unchanged.

## Prioritization (user impact × gain ÷ cost, low risk first)

1. Done: animated filter/backdrop removal; scroll-var scoping+quantisation; CLS/skeleton; LCP preload; `[data-reveal]` repair; footer/cart; cleanup. 
2. Next (review first): real-device verify; AVIF; CSS split; backend measure; 3D measure + KTX2/Draco; CDN verify; named quality profiles. 

## Guardrails

No destructive changes; no feature removal; no payment/inventory/auth change; no stale cache; no hidden thinking; no production deploy without approval; no commits unless approved; revert any change that hurts measured perf or breaks tests; keep this document + `PERFORMANCE_RESULTS.md` honest.

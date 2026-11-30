# PERFORMANCE_BOTTLENECKS.md — CREWWW

Every issue: location, root cause, severity, user impact, proposed solution, estimated benefit, regression risk. **"Not measured" is stated where evidence is missing.** Severity: Critical/High/Medium/Low. Estimates are ranges from the measurements cited in `PERFORMANCE_BASELINE.md`, **not guaranteed**.

---

### B1. Animated CSS `filter` (blur/saturate/drop-shadow) in keyframes + large glow layers
- Location: `src/styles/index.css` keyframes & `.xp-ambient`/`.atmo-*`/`.rinnegan-*`/`.hero-eye`/`.matrix-preview-in`, planet-breathe; brand `drop-shadow`; tile saturate.
- Root cause: `filter` on big/animated layers forces repeated paint + GPU re-upload; not compositor-only.
- Severity: High. Impact: scroll jank, frame p50 ~42–46ms desktop + p95 ~78, phone p50 ~29 in software render; identity cost on slow phones.
- Solution: remove animated `filter`; keep static opacity/transform; keep rinnegan breathing only in `.psychedelic-gate`; reduced-motion.
- Estimated benefit: lower paint; target p50→~17ms shop; **real GPU not measured**. Visual identity preserved.
- Risk: Low-Medium (subtle brightness/saturation changes). Mitigated: not removing animations, only animated `filter`.

### B2. `backdrop-filter` on sticky header / catalog tools / many panels
- Location: header, `.catalog-tools`, `.mega-menu`, `.cart-scrim`, etc.
- Root cause: recompositing blurred backdrop each scroll.
- Severity: Medium-High.
- Solution: removed on header/catalog sticky; translucent bg. 
- Benefit: less per-scroll paint. Risk: Low (cosmetic).

### B3. Per-frame scroll CSS variables written to large sections + unquantised
- Location: `src/components/ExperienceLayer.tsx`, `src/pages/ShowroomPage.tsx`.
- Root cause: `setProperty` on big subtrees every rAF → style invalidation of thousands of nodes.
- Severity: High (scroll jank).
- Solution: targets → `[".xp-ambient",".xp-hud",".hero-flicker"]`; quantise `--xp-progress/--xp-velocity/--journey`.
- Benefit: fewer invalidations. Risk: Medium (subtle scroll-linked art less smooth). Brand kept.

### B4. CLS from hydration & `content-visibility`
- Location: `PhoneShopLanding` (client-only phone shop inserted post-paint), `[data-reveal]`, `.home-loading`, `content-visibility`, `.site-footer`, reveal `filter`, my own ad-hoc edits.
- Root cause: late-mounted blocks push footer; `content-visibility` wrong `contain-intrinsic-size`; `filter` stacking; `[data-reveal]` permanent blur (ad-hoc test artifact); footer z-index overlapping `.floating-bag`.
- Severity: High (CLS ~0.5 in a broken ad-hoc state; ~0.02–0.07 clean; target ≤0.1, ideal ≤0.01). 
- Solution: reserved skeleton min-height; `content-visibility` only w/ measured intrinsic size (reverted wrong); repaired `[data-reveal]`; footer z-index; reverted phone-shop slot; kept phone hydration investigated. **Restored `filter:blur(0)`.**
- Benefit: CLS down; cart clickable. Risk: Medium; carefully tested. Real-device CLS still needs verification.
- NOTE: `content-visibility` on `.home-arrivals` initial `home-loading`→grid transition: skeleton reserved; small residual shift possible. Not certified.

### B5. LCP image discovered late / wrong preload
- Location: `scripts/prerender.mjs`, `index.html`, hero/drop art.
- Root cause: LCP art not preloaded; template preloaded wrong/thumbs path; duplicate font preload; no route preload.
- Severity: High for LCP.
- Solution: per-route + template image `preload`, `fetchpriority=high`, **deduped**; removed duplicate `chewy`; removed duplicate/half-baked `lcpImages`.
- Benefit: shop LCP ~5.9→~4.6s (simulated, prior); home/drop **not certified**. Risk: Medium (extra preload can compete with fonts; dedup added).

### B6. `CommandPalette` lazy mounting
- Location: `src/app/SiteLayout.tsx`.
- Root cause: lazy + late chunk → shift; no local Suspense.
- Severity: Medium. Solution: eager (returns `null` closed); removed `lazy`. Risk: Low. Benefit: CLS, simpler. (Bundle split not applied here.)

### B7. Mobile phone-shop CLS
- Location: `PhoneShopLanding`, `.phone-shop*`.
- Root cause: `isPhone` client-only returning `null` then inserting full screen; slot approach measured worse.
- Severity: Medium-High (phone CLS). Solution: investigated; **reverted slot**; reserved not proven; phone shop kept. Honest: phone-home CLS ~0.02–0.07 not zero. Risk: Medium.

### B8. `[data-reveal]` permanent blur (ad-hoc regression introduced during this session, then fixed)
- Severity: High (visual). Cause: test re-add `filter:blur(7px)` w/o reset. Fixed: `.is-visible filter:blur(0)`, transition `filter`, reduced-motion `none`. No animation removed. Risk: Low.

### B9. Footer stacking hid `.floating-bag`
- `.site-header/main/.site-footer z1` → footer paints above fixed cart. `.floating-bag` z22 trapped in `main`. Severity: High (broken interaction; E2E). Fix: `.site-footer z-index:0`. Risk: Low-Medium. Verified E2E.

### B10. Large global CSS + `data-reveal` + full three bundle
- `index.css` ~11k lines; `three` ~657KB. Severity: Medium. Solution: code-split + lazy 3D + reduced-motion + `content-visibility`; **CSS purge/split not done** (risk/time); not claiming. Risk: n/a.

### B11. `content-visibility` CLS regression (historical)
- Previously `contain-intrinsic-size:1px 600px` + auto → big CLS. **Reverted**; only measured values used. Documented. 

### Backend / infra (evidence vs not-measured)

- **No measured backend bottleneck** → no change. 
- **Not measured:** FastAPI endpoint latency distribution, slow queries, missing indexes, N+1, DB pool sizing, Redis hit-rate, orjson/serialization, async blocking, `pg_stat_statements`, Nginx, Cloudflare cache HIT/MISS, Brotli/gzip prod, k6 p95/p99, Docker Compose. **No infra change.** Reviewed `perf/README`, nginx/docker present. Honest gap, not "no issues".
- **Redis/Postgres** correctness not a perf finding here; no claim.

### 3D / WebGL bottlenecks

- **Already addressed in code** (not re-measured): adaptive DPR (mobile clamp 1, max 1.5), `powerPreference`, reduced-motion→on-demand, visibility/tab pause, fps cap, `requestRender`, disposal, `isLowEnd`, `getDeviceTier`, software-renderer fallback, WebGL-unavailable fallback. 
- **Not measured here:** GLB size, tris, draw calls, texture size/format, GPU memory, shader cost. **No model change.** If future profiling shows cost: Draco/Meshopt, KTX2/Basis, mesh merge, atlas, shadow-less/low profile (Plan M4). 
- `three` shipped full chunk; not certified tree-shaken minimal.

---

## Severity summary (evidence-based)

- **High:** B1, B3, B4, B5, B8, B9. 
- **Medium-High:** B2, B7. 
- **Medium:** B6, B10. 
- **Not-measured (explicitly):** backend perf, WebGL GPU/drawcalls, INP real-device, Nginx/Cloudflare/k6, CSS purge, AVIF, Draco/KTX2, real-device CLS/LCP/fps.

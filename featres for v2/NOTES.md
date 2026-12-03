# Notes for v2 / other agent

## Product reality (do not invent)

CREWWW is now a **professional e-commerce** site. Keep art/animation as _supporting_ layer; shopping must be instantly understandable. **No fake reviews/ratings/scarcity/delivery/COD.** No invented price list, free-delivery threshold, governorate costs, COD fee, policies. Unknown → explicitly unset + launch blocker. Use backend source of truth.

## Currency

Site currently mixes **USD**; a `formatCurrency(amount, currency)`. v2 `V2StorefrontPage` uses `psychedelicProducts` + `currency ?? "USD"`. Earlier plan targets **EGP**; not implemented. Centralize; don't relabel USD as EGP. Need confirmed prices.

## Performance (100% GPU fix, preserve)

- One `ExperienceLayer` (not duplicated).
- World vs Store: cheap atmosphere always; HUD/cursor/curtain world-only.
- `src/styles/performance.css` + `src/lib/deviceTier.ts`. On mobile/reduced-motion disable infinite animations/mix-blend/backdrop.
- `SacredRing` static once on low/reduced; cached accent; no per-frame `getComputedStyle`. `AstroWorldBackground` `useStaticFallback`.
- WebGL `src/scenes/lib/stage.ts` fps cap/pixel-ratio/pause-offscreen/`powerPreference=low-power`.
  **Do not reintroduce per-frame canvas on tiny logos.**

## Keep verbatim style/art

`src/styles`, `public`, brand, `psychedelic`, `sacred*`, `drop-object`, `experience`, `v2`, `living`.

## Commerce paths to preserve

auth (`src/features/auth`, `src/pages/CommercePages.tsx`, `src/app/RequireAdmin.tsx`, backend `app.api.auth`, `app.core.oauth`, `social_accounts`), cart persistence `src/state/commerceStore.ts`, inventory `src/domain`, order create `src/services` + backend `app.api.commerce`, **Bosta** `src/lib/fulfillment.ts`, admin order actions `src/features/admin/OrderExplorer.tsx`, route contracts `src/app/App.tsx`.

## Mature-brand guidance

One primary CTA/screen, plain commerce labels + poetry in headlines, reduced motion, no competing portals. Product first.

# Instructions for the other agent

You are working on **CREWWW Storefront v2**, a **professional e-commerce** site, not a tech demo. Keep the CREWWW identity; make commerce unmistakable. You can enhance, remix, re-time, recolor within the brand palette, and re-layout anything in this folder. You cannot invent commercial facts.

## Source of truth

- v1 online + local `main` snapshot in `src/`. v2 base: `src/pages/V2StorefrontPage.tsx`, `src/components/V2World.tsx`, `src/styles/v2.css`.
- Backend is FastAPI; product/order truth is server-side. Preserve React + FastAPI. No new deps/infra.
- `src/app/App.tsx` route `path="v2"`. `src/config/runtime.ts` `API_MODE`. `src/app/services.ts`. `src/state/commerceStore.ts`. `src/domain/*`.

## Reuse checklist

Copy source + styles + assets. Keep relative imports working. `@media (prefers-reduced-motion)`. Single `ExperienceLayer`.

## Do not sacrifice v1 identity

Brand `src/components/BrandMark.tsx`, type/color in `src/styles`, grain, `psychedelic*`, `PsychedelicField`, `SacredSigil`, `SacredRing`, planets `AstroWorldBackground`, `V2Cosmos`, room, sound.

## Notes are part of the deliverable

Keep this folder as feature package; add your own `CHANGES.md`. Other agent must find files + instructions here. No secrets. No uncommitted claims; no deploy without approval.

## See

`NOTES.md`, `FEATURE_MANIFEST.md`, `PICKS.md`, `room-to-shop/README.md`, `src/styles/performance.css`.

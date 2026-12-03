# featres for v2

Accessible feature package extracted from the current **CREWWW** site (`main`, `3eb8ac1`) for the other agent building **Storefront v2** (`/v2`, `src/pages/V2StorefrontPage.tsx`, `src/styles/v2.css`).

The folder name is intentionally `featres for v2`.

## What is here

- `src/` — full frontend source snapshot: **all pages, components, scenes, styles, data, libs, features, app, state, services, domain, config, utils**. Nothing trimmed.
- `public/` — public assets (images, artwork, planets, geometry, hoodie textures, audio). Copy into the v2 app's public root.
- `e2e/` — current end-to-end tests (patterns to reuse/adapt).
- `src/pages/V2StorefrontPage.tsx` + `src/components/V2World.tsx` + `src/styles/v2.css` — the existing v2 base.
- `v2.css` — convenience copy of `src/styles/v2.css`.
- `src/styles/performance.css` — rendering budget (GPU fix).
- `package.json`, `tsconfig.json`, `vite.config.ts`.
- `room-to-shop/` — extracted "drops room → shop" adaptation notes + scaffold. See `room-to-shop/README.md`.
- `INSTRUCTIONS.md` — how another agent should use this.
- `NOTES.md` — what to reuse, what not to reuse, honesty/launch rules.
- `FEATURE_MANIFEST.md` — feature inventory + file map.
- `PICKS.md` — best-ones shortlist for v2.

## It is a snapshot

Not a new dependency, not a second app, no build artifacts. Copy pieces into v2; don't `npm install` this folder. No secrets.

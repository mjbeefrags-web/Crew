# Feature inventory + file map

## v2 base

- `src/pages/V2StorefrontPage.tsx`; `src/components/V2World.tsx`; `src/styles/v2.css`; `src/app/App.tsx` `path="v2"`; `src/data/psychedelic*`, `src/data/drops.ts`, `src/state/commerceStore.ts`, `src/utils/formatCurrency.ts`.
  `V2World` exports `V2Cosmos`, `V2BlackHole`, `V2Doors`, `V2Loading`, `V2WaitingRoom`.

## Drops room (retarget to shop)

- `src/pages/PsychedelicDropPage.tsx`, `src/pages/DropsPage.tsx`, `src/pages/ShowroomPage.tsx`, `src/scenes/PsychedelicField.tsx`, `src/scenes/lib/stage.ts`, `src/components/DropObjectStage.tsx`, `src/components/ImmersiveHoodieStage.tsx`, `src/components/HoodieViewer.tsx`, `src/components/RinneganPortal.tsx`, `src/data/psychedelic.ts`, `src/data/psychedelicProducts.ts`, `src/styles/drop-object.css`, `src/styles/drop-object.css`. `/drops/psychedelic-minds`.
  See `room-to-shop/`.

## Loading screen + transitions

- `src/components/ExperienceLayer.tsx`, `src/lib/worldTransition.ts`, `src/lib/worldTransition.tsx`, `src/components/SacredSigil.tsx`, `src/components/WorldTransitionOverlay*`, `V2Loading`, `V2WaitingRoom`, `src/styles/experience.css`, `src/styles/v2.css`, `src/main.tsx`, `src/app/SiteLayout.tsx`. `world-transition`, `xp-curtain`, `v2-intro`, `v2-load`, `v2-wait`, `OPENING CREWWW`, session `crewww:v2-intro`, `crewww:world-transition`. `prefersReducedMotion`.
  `ExperienceLayer` `CHAPTER_LABELS`/`routeLabel`, `scrollToHash`. `src/lib/motion.ts`.

## Scrolling effects + planets

- `ExperienceLayer` rAF `--xp-progress`,`--xp-velocity`,`--xp-cx`,`--xp-cy`,`--xp-px`,`--xp-py`,`--xp-rx`,`--xp-ry`,`--xp-lift`, `[data-reveal]`,`[data-chapter]`,`[data-tilt]`,`[data-parallax]`.
- `src/components/AstroWorldBackground.tsx`, `V2Cosmos`, `V2BlackHole`, `src/styles/living.css`, `src/styles/index.css`, `src/styles/v2.css`, `src/styles/sacred-geometry.css`. Planets `mercury/venus/earth/mars/jupiter`, `.v2-orbit`, `v2-spin`, `planet-breathe`, `.xp-ambient-eye`, `AstroWorldBackground` two moons.

## Geometry

- `src/lib/sacredGeometry.ts`, `src/lib/sacredMetrics.ts`, `src/components/SacredSigil.tsx`, `src/components/SacredRing.tsx`, `src/styles/sacred-geometry.css`, `src/styles/sacred-metrics.css`, `src/styles/drop-object.css`. Variants `iris/seed/metatron/yantra`. `PHI`. sacred living.

## Nav bar (fully)

- `src/app/SiteLayout.tsx`, `src/app/App.tsx`, `src/components/BrandMark.tsx`, `CartIcon`, `SiteSoundToggle`, `CommandPalette`, `src/config/features.ts`, `src/config/seo.ts`, `src/styles`. `primary-navigation`,`mobile-navigation`,`header-actions`,`mega-menu`,`trip-popover`,`announcement`,`floating-bag`,`header-utility-links`. `/home/shop/drops/about` + search/account/wishlist/cart/sound/admin. Mobile `mobile-nav.spec`.

## Eyes of the room

- `RinneganPortal`, `SacredSigil`, `SacredRing`, `AstroWorldBackground`, `ExperienceLayer`, `ShowroomPage`, `PsychedelicDropPage`, `V2World`, `V2StorefrontPage`. CSS `.hero-eye`,`.hero-eye-iris`,`.hero-eye-star`,`.nav-eye`,`.xp-ambient-eye`,`.v2-room-eye`,`.v2-wait-eye`,`.v2-wait-iris`,`.v2-wait-pupil`,`.rinnegan*`.

## Other pages/components (all copied)

See `src/pages`, `src/components`, `src/features`, `src/scenes`. `Admin*`, `CommercePages`, `ContentPages`, `CatalogPage`, `ProductPage`, `ProductCard`, `DesignSystemPage`, `NotFoundPage`. `src/styles`.

## Assets

`public/images`, `public/art`, `public/media`, `public/images/brand/cosmos`, `public/images/drops/psychedelic-minds`, `public/fonts`, `docs/visual-checks`.

## Tests to adapt

`e2e/site-smoke.spec.ts`,`showroom.spec.ts`,`immersive.spec.ts`,`psychedelic.spec.ts`,`mobile-nav.spec.ts`,`mobile.spec.ts`,`commerce-flow.spec.ts`,`a11y.spec.ts`,`premium.spec.ts`,`src/app/App.test.tsx`,`src/app/App.analytics.test.tsx`. Re-run typecheck/Prettier/lint:eslint/unit/e2e/build. No silent skip.

# Frontend guide

The storefront is a React 19 + TypeScript single-page app built with Vite. It
is served as static assets by Cloudflare Workers (or Nginx in Docker). This
guide covers routes, pages, components, state, 3D, styling, performance and
tests. Plain-language explanations for clients are in
[clientpdf.md](clientpdf.md).

## Stack and entry points

| Concern | Choice |
| --- | --- |
| UI | React 19, TypeScript, handwritten CSS in `src/styles/index.css` |
| Build / dev server | Vite 8 (`npm run dev`, `npm run build`) |
| Routing | React Router 7 |
| Server data | TanStack Query 5 |
| Local state | Zustand (`src/state/commerceStore.ts`, `uiStore.ts`) |
| 3D | Three.js (`three`), GLTFLoader, custom shader for the plasma field |
| Tests | Vitest + Testing Library + axe + fast-check; Playwright for E2E |
| Production host | Cloudflare Workers with SPA fallback (`wrangler.jsonc`) |

Entry files: `index.html`, `src/main.tsx`, `src/app/App.tsx`, `src/app/SiteLayout.tsx`.
The root `package.json` scripts are: `dev`, `build`, `build:analyze`,
`preview`, `typecheck`, `test`, `test:watch`, `test:e2e`, `lint`, `format`,
`format:write`, `lint:eslint`, `lint:format`, `perf`, `perf:check`, `deploy`,
`refresh:all`, `sync:db` and `pull-and-run`.

### Runtime data modes

`src/config/runtime.ts` reads two build-time variables:

- `VITE_DATA_MODE` — `mock` (default) or `api`.
- `VITE_API_BASE_URL` — base URL of the FastAPI service, with trailing slash removed.

In **mock mode** the site uses the records in `src/data/mock/` and
`src/data/psychedelicProducts.ts` — no backend needed. In **API mode**
`src/app/services.ts` swaps the catalog/commerce/admin services to their API
versions. Production builds set `VITE_DATA_MODE=api` and
`VITE_API_BASE_URL=https://crewww-api-production.up.railway.app` before
`npm run build`.

## Routes

All routes are wrapped in `SiteLayout` (announcement bar, sticky header,
primary navigation, skip link, cart drawer, footer, ambient layers).

| URL | Page | Notes |
| --- | --- | --- |
| `/` | `ShowroomPage` | Art hero, then the hoodie shop; the opening glide runs here |
| `/shop`, `/new-arrivals`, `/drops`, etc. | `CatalogPage` | Route catalog defined in `src/data/mock/storefront.ts` |
| `/products/:slug` | `ProductPage` | Product detail with gallery and add to bag |
| `/drops` | `DropsIndexPage` | Drop index |
| `/drops/psychedelic-minds` | `PsychedelicDropPage` | The immersive room |
| `/drops/:slug` | `DropPage` | Generic drop chamber |
| `/search`, `/cart`, `/checkout`, `/wishlist`, `/account/*` | feature/commerce pages | Lazy chunks |
| `/login`, `/register`, `/forgot-password` | `AuthPage` | Password sign-in plus provider buttons when configured |
| `/auth/callback` | `OAuthCallbackPage` | Exchanges the one-time social code, then lands on `/account` |
| `/admin`, `/admin/system` | admin pages | Behind `RequireAdmin` |
| `/about`, `/contact`, `/faq`, `/shipping`, `/returns`, `/policies/*`, `/find-stores/*`, `/support` | content pages | Lazy chunk |

`VITE_INITIAL_ROUTE` can redirect the index route for Docker previews, but
`/` and `/drops*` are deliberately protected from a stale production value.

## Home page: hero → shop → room

`src/pages/ShowroomPage.tsx` owns the whole first-run experience.

1. **Art hero** (`.journey-track`): five scroll-linked chapters — THE BLOCK,
   THE STREET, THE SIGNAL, THE EDIT, THE PORTAL — driven by a scroll progress
   value written straight to CSS variables (not React state). It includes
   `ArtUniverse`, world destination links, a chapter rail and a breathing
   spacer (`.scroll-breath`).
2. **Opening glide**: on first load the page starts at the top and animates a
   smooth scroll to the shop over ~1.7 s (after a short pause). Reduced-motion
   users jump straight there; any wheel/touch input cancels the animation.
   Desktop lands on `#collection`, phones land on `.phone-shop`.
3. **Shop** (`.collection`): heading, sticky search/sort toolbar, filter panel,
   result count and product grid. Filters are category, collection, size,
   colour, price (EGP 100–10,000), availability, new arrivals and best sellers.
   Products can be quick-added with the `+` button or opened in the inspection
   studio. The filter state is mirrored into the URL.
4. **End CTA**: after the last product, `ENTER THE ROOM` links to
   `/drops/psychedelic-minds?entered=1`.
5. **Editorial sections** below: drop banner, transmission rail, concept
   worlds, colourway matrix and story sections.

`PhoneShopLanding` (`src/components/PhoneShopLanding.tsx`) renders only when
`matchMedia("(max-width: 720px)")` matches, and only **after hydration** to
avoid a React #418 mismatch with prerendered HTML. It is a two-column card
grid with prices, swatches, quick-add and the room CTA, over a breathing CSS
plasma.

`CollectionAtmosphere` (`src/components/CollectionAtmosphere.tsx`) adds the
decorative breathing glow, sun, three elliptical orbits and nine watching
eyes. Pupils follow the pointer via two CSS variables written in one
rAF-throttled listener. Everything animates with `transform`/`opacity` so
scrolling stays smooth; reduced motion disables it.

## Drop room and 3D

`PsychedelicDropPage` reads `piece`, `mood`, `view`, `colour`, `size` and
`entered` from the URL, so a chosen state is shareable. It mounts:

- `PsychedelicField` — a full-bleed WebGL plasma shader with breathing eyes,
  colour interpolation and a pointer-driven look direction. Frame rate is
  capped (24–30 fps by device tier) and it pauses while scrolling.
- `DropObjectStage` — a sticky scroll chapter that turns the hoodie and cycles
  the dossier text (CONCEPT → ARTWORK → GARMENT → WORLD).
- `ImmersiveHoodieStage` — the full-screen item takeover described below.
- Standard commerce controls (colourways, sizes, add to bag) and a walkable
  gallery toggle.

### Real 3D hoodie assets

Five self-contained GLB files live in `public/models/hoodies/`:

```
mind-01-hoodie.glb … mind-05-hoodie.glb
hoodies.json             # manifest: ids, sizes, triangle counts, node names
textures/                # fabric albedo/normal/roughness, rib normal, chest mark
textures/prints/         # one back-print JPG per design
```

Each model is ~2,800 triangles and ~0.85 MB, with six named nodes:
`Garment`, `Ribbing`, `HoodLining`, `Drawstrings`, `BackPrint`, `ChestMark`.
Materials are named `Fabric`, `Ribbing`, `HoodLining`, `Drawstrings`,
`BackPrint`, `ChestMark`. The garment faces +Z, is about 2.6 units tall and
is centred at the origin. Front-end code tints `baseColorFactor` per colourway
and never recolours the artwork textures.

Regenerate with:

```powershell
python scripts/prepare-hoodie-textures.py
python scripts/generate-hoodie-glb.py
```

For agents: load with `GLTFLoader`, keep the plasma canvas running behind the
transparent overlay, tint `Fabric` with `new Color(hex)`, `Ribbing` at
`colour * 0.74`, `HoodLining` at `colour * 0.16`, and leave the artwork maps
untouched. Use `createStage(..., { fps: 40–45, maxPixelRatio: 1.25, alpha: true })`.

Source artwork map (`docs/material/psychedelic-minds/`): `print-plates/` holds
five 674×902 DTG back prints from slides 21/23/25/27/29; `hoodie-product-photos/`
holds five 830×830 garment mockups from even slides 22–30;
`alternate-colorway-views/` holds twenty 405×405 colourway views
(`-view-a` … `-view-d`); `front-and-chest-mark/` holds two 850×830 front views.
Slide 19 is the title slide and slide 31 is the 5×5 lineup.

`ImmersiveHoodieStage` loads the chosen GLB with `GLTFLoader`, uses a
transparent canvas over the still-running plasma background, applies a subtle
`1 + sin(elapsed * 0.9) * 0.012` breathing scale and y-bob, supports drag
orbit, wheel zoom, colourway swatches, Escape to close, and disposes GPU
resources on unmount. If WebGL fails, the supplied artwork plate is shown.

`HoodieViewer` is the lighter standard product viewer; both viewers use
`createStage()` from `src/scenes/lib/stage.ts`.

## Styling and responsive behaviour

- Design tokens and handwritten CSS live in `src/styles/index.css`. There is
  no Tailwind utility usage; the Tailwind Vite plugin is deliberately disabled.
- The main phone breakpoint is `720px`. Below it the art hero and phone shop
  are shown; the desktop collection, editorial sections and filter sidebar are
  hidden. The phone shop is mounted from JS, not only from CSS, so desktop and
  prerendered HTML never duplicate it.
- `prefers-reduced-motion` disables the scroll glide, breathing layers and
  most animation; `createStage` collapses to on-demand rendering in that mode.
- Accessibility: labelled canvas controls, `aria-pressed` swatches, focusable
  dialogs with focus restore, skip link, and fixed HUD pins rather than
  projected 3D labels.

## Performance rules

- Heavy code is lazy-loaded: 3D field, drop page, object stage, immersive
  viewer, admin and commerce pages are separate chunks. Three.js is its own
  shared chunk.
- `createStage` caps pixel ratio (typically 1.25–1.5), caps fps (24–45), pauses
  offscreen via `IntersectionObserver`, pauses on hidden tabs, and recovers
  from WebGL context loss.
- Prerendered public routes are hydrated only when the route matches. Never put
  random values or browser-only state in the initial render of a prerendered
  page — this was the cause of a previous React hydration mismatch on phones.
- Never call `setState` from a scroll handler. The hero keeps only the discrete
  chapter in React; continuous progress is written to DOM/CSS variables in a
  single rAF. Do not write inherited custom properties on `:root` on scroll —
  write to the few elements that consume them.
- Scroll effects write CSS variables or element styles instead of React state.
- Images are lazy-loaded with explicit dimensions; WebP plates and thumbs are
  used for decorative surfaces.
- Runtime budgets are checked by `npm run perf:check` (phone FCP < 1.2 s,
  LCP < 2 s, INP < 200 ms, script transfer < 1400 KB, heap growth < 8 MB;
  desktop is stricter). The harness lives in `perf/check-perf.mjs` and
  `perf/README.md`.

## Sign-in and the owner console

`SocialSignIn` (`src/features/auth/SocialSignIn.tsx`) asks
`GET /api/v1/auth/oauth/providers` and renders a button per configured
provider; with no keys, or in mock mode, it renders nothing. The buttons are
plain links to `GET /api/v1/auth/oauth/{provider}/start` (a full navigation, so
the provider redirect and the state cookie work). `/auth/callback` exchanges
the short-lived code from the API for an access token and then loads the cart.

`OrderExplorer` (`src/features/admin/OrderExplorer.tsx`) is the paged order
list on `/admin`: state, email and date filters map onto the API query
parameters, and selecting a row opens the order detail from
`GET /api/v1/admin/orders/{id}`. It replaces the previous recent-orders table,
which could never show past the first page.

## Sacred geometry

`src/lib/sacredGeometry.ts` constructs the figures instead of tracing them:

- **Polychora** — the tesseract `{4,3,3}` (16 vertices, 32 edges), its dual the
  16-cell `{3,3,4}` (8, 24) and the self-dual 24-cell `{3,4,3}` (24, 96), from
  their defining vertex sets. `rotate4` turns them inside two independent 4D
  planes and `project4` divides through by `w`, so the apparent folding of the
  shapes in `SacredRing` is a real 4D rotation, not a 3D spin dressed up. The
  header planets keep their own Kepler orbits; the ring is a second system in
  front of them (`src/components/SacredRing.tsx`, canvas, paused when hidden,
  one frame under reduced motion).
- **Flower / Fruit of Life** — 19 circles on a hexagonal lattice (7 for the
  Seed), and the 13 Fruit-of-Life centres used as the vertices of Metatron's
  Cube, which is the complete graph `K13` (78 chords), matching MathWorld's
  definition.
- **Sri Yantra** — nine isosceles triangles, four up and five down, with bases
  as chords of the enclosing circle at the horizontal positions measured by
  Kulaichev. The classical figure additionally requires 18 triple intersections
  to be concurrent, which is a modern straightedge result (Chiodo, 2021); this
  is the traditional shape, labelled as an approximation, and no copy claims the
  concurrency-exact figure.

Both doorways use it: the route curtain (`ExperienceLayer`) and the world iris
(`WorldTransitionOverlay`) render `SacredSigil`, whose layers draw on with
`pathLength={1}` plus one dash-offset keyframe. `src/lib/sacredGeometry.test.ts`
pins the vertex/edge counts, the unit-sphere radii, rotation length invariance
and the `w`-depth ordering.

### Runtime practice

The scenes and route effects follow the framework docs rather than local habit:

- **React** — capability reads that come from the browser (`deviceTier`) go
  through `useStaticFallback` (`useSyncExternalStore` with a server snapshot),
  so prerendered HTML and the first hydration render agree. Props that an
  animation loop needs are copied into refs from `useEffect`, never during
  render, because React may discard or replay a render.
- **Three.js** — one shared `createStage` owns the renderer: geometries,
  materials and textures are tracked and `dispose()`d on unmount, the pixel
  ratio is capped per device tier, `requestAnimationFrame` stops offscreen and
  on a hidden tab, and context loss is handled.
- **FastAPI** — startup work lives in `lifespan`, dependencies are declared with
  `Annotated` aliases (`CurrentUser`, `SessionDep`, `RedisDep`), and blocking
  work stays out of `async def` handlers.

### The numbers

`src/lib/sacredMetrics.ts` and `src/styles/sacred-metrics.css` hold the same
constants for TypeScript and CSS, and `src/lib/sacredMetrics.test.ts` pins each
one against its definition:

| Token | Value | Definition |
| --- | --- | --- |
| `--phi` | 1.6180339887 | (1 + √5) / 2 |
| `--phi-inverse` | 0.6180339887 | φ − 1 |
| `--phi-square` | 2.6180339887 | φ + 1 |
| `--sqrt2/3/5` | 1.4142135624 / 1.7320508076 / 2.2360679775 | √2, √3, √5 |
| `--fib-1…9` | 3 5 8 13 21 34 55 89 144 px | Fibonacci terms |
| `--sg-dur-*` | 144 233 377 610 987 1597 2584 ms | the same series, as durations |
| `--sg-ease*` | 0.236 / 0.618 / 0.382 | 1/φ and 1/φ² inside a cubic-bezier |
| `--sg-angle-golden` | 137.507764° | 360 / φ² |

Transitions across the site are pulled onto that ladder (`233 ms` for feedback,
`377 ms` for state, `610 ms` for surfaces), and the doorway timings are the same
numbers in JavaScript: `worldTransition` runs for 610 ms (was 720), the curtain
wipe is 610 ms (was 820), and the route-curtain timeout matches. The ring's
radii are `1/φ` steps (`min(w,h)/2/φ/1.35` for the orbit, `1/φ` of that for the
Seed), not eyeballed pixels.

## The living field

`ExperienceLayer` also publishes `--xp-surge` (scroll speed), `--xp-drift`
(total travel) and `--xp-breath` (a slow sine) to a fixed list of overlay nodes:
`.xp-bloom`, `.xp-warp`, `.xp-grain` and the ambient layer. The values are
quantised and only written when they change, and surge decays on a 90 ms timer
once scrolling stops, so a still page settles back to calm instead of staying
at peak intensity.

`src/styles/living.css` consumes them: film grain, a warm four-colour bloom, a
chromatic edge wash, and `animation-timeline: view()` section rises on Chromium.
Reduced-motion visitors get none of it; low-tier hardware gets the same motion
with cheaper blurs (`html[data-xp-living-weight="low"]`). Sections animate
transform and saturation only — opacity belongs to the existing `[data-reveal]`
system, so content can never be stuck invisible.

Click sound: `src/config/sound.ts` points at `/audio/click.mp3` and
`src/lib/sound.ts` decodes it once, after a gesture, and plays a short slice.
`scripts/slice-click.mjs` cuts that slice frame-accurately from a local MP3
(no ffmpeg needed) — the file is played at offset 0, so `start` in the config
stays 0 unless the whole track is shipped instead. Without the file the
synthesised "gaze" click plays, so the site is never silent by accident.

## State and data helpers

- `useCommerceStore` (Zustand) holds cart lines, wishlist and UI-facing
  helpers; persisted where configured.
- `useUiStore` owns notices/toasts.
- TanStack Query caches catalog and session queries; query keys such as
  `["showroom-products"]` are reused by several components.
- `src/lib/insights.ts` sends anonymous events to
  `POST /api/v1/analytics/events`; allowed event types are listed in
  `src/domain/admin.ts` and mirrored in the backend.
- `src/lib/sound.ts` synthesises blips and ambience with Web Audio; it is
  opt-in and ships no audio files.
- `src/lib/deviceTier.ts` classifies devices as low/mid/high using cores,
  memory, coarse pointer, reduced motion and renderer name. Phones are low
  tier by design, which is why the shop's breathing is CSS rather than WebGL.

## Data honesty and preview labels

Prices, sizes, stock, fit and care statements are development data. The catalog
API marks seeded records `isPreviewData=true` (all seeded products currently
have `status='sample'`); do not filter them out — show the preview indication.
Merchandising badges ("CREW FAVOURITE", "JUST LANDED", low stock) appear only
when a real variant supplies the data; invented star ratings are not used. The
Psychedelic Minds concepts come from slides 19–31 of
`CREW_Hoodie_Collection.pdf`; the CREW mark comes from slide 1 of
`CREW lOGO OPTIONS.pdf`. Design tokens: Chalk `#F1F0E8`, Charcoal `#111210`,
Forest `#233B32`, Acid lime `#C9EF68`, Graphite `#151613`, Muted `#777A72`,
Error `#923D32`; type is Instrument Serif (display), DM Sans (UI) and DM Mono
(metadata).

## Tests and checks

```powershell
npm run typecheck
npm test -- --run
npm run lint        # prettier --check src
npm run build
npx playwright test
npm run perf:check
```

`npm run lint` is Prettier (`--check src`); `npm run lint:eslint` is the
ESLint pass over `src`. ESLint loads the TypeScript 6 API from
`scripts/eslint-ts6.cjs` (the `typescript6` npm alias) because
typescript-eslint 8.x does not support TypeScript 7, while `tsc` still
typechecks with TypeScript 7.

`.prettierrc.json` sets `endOfLine: "auto"`: the repo is developed on Windows
with `core.autocrlf=true`, so the working tree is CRLF while the committed
files are LF. Without that setting `npm run lint` failed locally on a handful
of legacy files while passing in CI — a line-ending artifact, not a formatting
regression. Both gates now pass on both platforms as of WS1-M3.

## Known behaviours / troubleshooting

- `workerd` optional binary errors on a host build: remove `node_modules` and
  run `npm ci`. `BUILD_TARGET=docker` skips the Cloudflare plugin for static
  builds.
- An empty shop in API mode means the `/api/v1/products` fallback failed;
  check CORS (`FRONTEND_ORIGINS`) and API health before suspecting the UI.
- The phone shop is deliberately mounted after hydration; do not move its
  `matchMedia` check into the initial render or prerendered pages will
  mismatch.
- Docker/WSL issues on this laptop are a machine problem, not an app problem;
  see [devops.md](devops.md#local-development-without-docker).

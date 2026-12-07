# Creative round — what changed and how it was verified

Date: 2026-12-06. Scope: brand identity integration, living planets/geometry,
black-hole simulation, mushroom crew, slideshows, Event Horizon voting page,
About showcase, shop/worlds synchronized backgrounds, GPU/performance pass.

## Brand identity (skin only — no layout or logic changes)

- Fonts: supplied Nutmeg / Nutmeg Headline / Retroovy Vibes (subset woff2 in
  `public/fonts/brand/`, `@font-face` in `src/styles/index.css`). Weight map:
  Nutmeg Light 300 / Book 400 / Regular 500 / Bold 700 / ExtraBold 800;
  Headline Regular 400 / Bold 700 / ExtraBold 800 (+ italics); Retroovy 400.
  Headings resolve through `--display`/`--serif`/`--store-serif`, body through
  `--sans`; nav + buttons are explicitly Nutmeg Bold. Mono labels unchanged.
- Colours: official CREW palette as `--crew-*` variables in both token blocks.
  `--acid` and `--store-acid` remapped to CREW Yellow `#FEC652`; ink surfaces
  tinted toward Deep Purple `#321747`; selection purple-on-yellow. World and
  product palettes untouched.
- Logo: supplied CREW PNGs (trimmed, in `public/images/brand/crew-logo-*`).
  Yellow/black plates in the v1 `BrandMark` cross-fade; white as favicon.
  The header lockup is the design-pack bubble mark (transparent cut, no black
  plate) beside the mushroom crew. Text wordmarks were not renamed in body
  copy; page titles and the header link now read **CREW** per owner request.
- Titles: `<title>`, OpenGraph/Twitter, `useSeo` suffix, manifest name.
  Live domain still contains the old deployment name.

## Living systems

- **Black hole** (`src/components/BlackHoleCanvas.tsx`): 2D-canvas accretion
  simulation — Kepler-paced particles (ω ∝ r^-1.5), filled inclined band
  (back half behind the shadow, front half over it), photon ring, lensed
  ghost arcs, Doppler-brightened approaching side, slow ±3% breath pulse.
  Runs on the shared `startAmbientLoop` budget (ambient scene: 20fps
  balanced / 30fps full, pixel-ratio capped, pauses off-screen/hidden,
  one still frame in still/reduced mode).
- **Event horizon orbit** (home `#black-hole`): eight plates (five prints +
  three pack arts) on two counter-rotating rings phase-locked 3:2
  (36s/54s, realigning every 108s), inside a rotating 4D SacredRing cage,
  over a CSS starfield (not a picture). The orbit never stops — hovering
  a plate only raises that plate (lift + glow). On phones the rings fall
  into a calm two-column grid.
- **Hero slideshow**: the five hoodies crossfade (4.5s) with arrows/dots,
  pause on hover/focus, hold still for reduced motion.
- **Event Horizon voting page** (`/v2/event-horizon`): pick-your-world with
  honest local-only semantics — the pick is saved in `localStorage`
  (`crew-event-horizon-pick`), labelled as device-only, no totals shown.
  Includes the pack-worlds slideshow.
- **Mushrooms**: glasses (left), red eyes (right), pulsing auras, twinkling
  spores, raw embers off the cherry, talking mouths in the pass rhythm,
  hop in each bob, arms that hold the joint on their turn and party while
  the other holds, and a high-five (lean-in + star burst) on every
  add-to-cart via a `crew:add-to-cart` window event from the cart store.
- **Planets**: faces removed by request; detail added as static gradients
  (terminators, storms, canyon, chevrons, craters, glints, faint Uranus
  ring). Earth has a moon in every system that carries it. Hero cosmos now
  has eight planets; the shop geometry carries a live 4D SacredRing.
- **Shop/worlds synchronized backgrounds**: stairwell→eye-grid behind the
  home shop (breathing backdrop, scroll-scrubbed sigil via
  `--xp-progress`, orbiting Earth+moon/Mars/Saturn, twinkles, hover wake);
  eye-door behind “The print is a door” (static, dimmed, edge-masked so it
  melts into the section); melted-grid behind “Just landed” (static, star
  framed at 8% from top); rainbow eye behind the arrivals catalogue
  (static, top-masked). No zoom on arrivals/worlds by request.
- **About**: hero with breathing world backdrop + 4D ring + sparkles;
  chapters Five Worlds → Living Systems (live black hole, crew, 4D ring,
  planet system, playable iris demo, type specimen, slideshow) → Making
  placeholder kept. Origin/Wearing/Values chapters removed by request.

## GPU / performance measures

- All canvases go through `startAmbientLoop` (shared budget, adaptive
  quality, visibility/off-screen pause, still = one frame).
- CSS animation scopes (`[data-motion-scope]`: hero cosmos, shop, worlds,
  hole, geo-orbits, about figure) pause when off-screen via an
  IntersectionObserver in ExperienceLayer; `--xp-progress` is written to
  registered targets (`.v2-shop`, `.v2-worlds`, `.v2-hole-viz`,
  `.v2-doors-stage`) instead of `:root` to limit style recalc.
- Motion is transform/opacity only; pixel ratios capped; particle counts
  reduced on small canvases; the black-hole loop is capped at ~30fps by
  the ambient budget before any manual throttle.

## Tests

- Unit: 62 passed. Playwright: 56 passed (incl. updated v2-world canvas
  assertions) plus new `e2e/creative.spec.ts` (slideshow control, orbit
  hover never stops the orbit, high-five, vote persistence, static arrivals).
- Perf: `perf:check` (mobile + desktop profiles) — desktop passes all
  budgets; mobile shop/drop pass; mobile home first-hit paint exceeds
  budget under local throttling (pre-existing pattern, unchanged by this
  round; JS ≈174KB). Docker Compose builds and runs healthy;
  `/api/ready` verified.
- Known flake: site-smoke’s 28-route loop occasionally exceeds per-goto
  timeouts under full-suite parallel load; it passes standalone.

## Owner-decision leftovers (unchanged, flagged)

- Making chapter still carries an “owner confirmation” note. (Superseded:
  the Making chapter was later removed at owner request; see addendum.)
- Announcement-bar claims (free-shipping threshold, returns window) and
  USD pricing remain as-was pending confirmation; no new commercial facts
  were introduced. The vote is device-local by design (no backend).

## Addendum — centre label, drops hole, reveals, performance, backdrops

- **Centre label removed**: the “EVENT HORIZON / 02” text over the home
  black hole (and its dead CSS, plus the unused `.v2-hole-core` /
  `.v2-event-centre` rules) is gone.
- **Drops orbit hole**: the drops hero’s top-right background now carries
  the live accretion simulation with five planets on each of two orbit
  rings (ten total, counter-rotating), `aria-hidden`, pointer-transparent,
  paused off-screen via the shared motion scope. (Its anchor needed an
  exclusion from the hero’s generic `position: relative` child rule.)
- **Scroll reveals everywhere**: `[data-reveal]` added to product cards,
  catalogue headings/hero, shop + arrivals + event-horizon + showroom
  heroes, product gallery/purchase panel/related rails, search hero +
  results, contact experience, and the shared policy/content heroes.
  All shells (v1 SiteLayout, v2 customer shell, storefront) already own
  the observer, so nothing can strand invisible.
- **Performance (no UI change)**:
  - v2 page modules (shop/customer/content) lazy-split out of the entry
    chunk behind a routes-level Suspense boundary; entry 601KB → 542KB
    raw (gzip ≈163KB), prerender unaffected (streaming SSR waits).
  - Black-hole canvas gradients cached per geometry instead of rebuilt
    every frame; dead CSS rules deleted.
  - FastAPI: `default_response_class=ORJSONResponse` (orjson was already a
    dependency). Same wire bytes/shape; verified live locally (warm
    products ≈50ms, gzip on, identical keys). The in-container pytest run
    was cancelled by a server restart and is **not** counted as passed.
- **Backdrop pictures**: home shop (eye-grid), worlds (eye-door),
  arrivals hero (melted-grid) and arrivals catalogue (rainbow eye) are
  re-uploaded from the original masters at WebP quality 90
  (144/176/306/200KB) and sit under a soft `blur(3px)` so they read as
  atmosphere matching the page, with overscan hiding blur fringes.
  Products/text stay sharp — only the backdrop pseudo-layers blur.
- **Checks**: unit 62/62; Playwright full suite 64/64 (before the backdrop
  tweak), targeted creative + v2-world 13/13 after it (new coverage:
  centre-label absence, drops hole + 10 planets, reveals, backdrop blur);
  typecheck/lint/build clean; Docker Compose healthy, `/api/ready` ready.
  Mobile-home perf budget still exceeds under local throttling (unchanged
  pattern, budgets not weakened).

## Addendum 2 — simpler nav, room retired, item-page atmosphere

- **Nav simplified**: HOME / SHOP / ABOUT US / CONTACT US only. New
  Arrivals, Drops and the Psychedelic dropdown left the bar (desktop +
  phone drawer), the smoking mushrooms and the artwork-rail backdrop left
  the header, and the bar is now solid brand deep-purple (`#321747`) with
  a yellow base line, yellow active state and a yellow bag pill. The
  mushrooms still live on About (living-systems card) and Contact, where
  they were designed as showcases.
- **Home sections removed**: the five-plates rail, the “print is a door”
  worlds list, the Concept 03 feature, the home Fit & fabric section and
  the “step inside the drop” room teaser (plus its waiting-room overlay)
  are gone. Hero, black hole, shop grid, service/FAQ and newsletter stay.
- **Psychedelic room retired**: `/v2/drops/psychedelic-minds`, `/v2/room`
  and `/v2/showroom` redirect to the shop; the immersive room page and
  its threshold page were deleted from the v2 bundle (entry 542KB →
  484KB raw). Every former room link now opens the piece’s item page.
- **Item pages carry the room**: a Psychedelic Minds piece page wears its
  own artwork (eyes/world) dimmed + softly blurred behind the garment —
  the room’s backdrop, on every item — gallery photos change per
  thumbnail/colourway as before, and item links fire the same iris rush
  the room doorway used (`useWorldLink`, reduced-motion/modifier-click
  safe). Fit & fabric (specs + cm measurements table) moved from home
  into hoodie item pages.
- **Phone item page fixed**: the fixed buy bar was stranded at
  page-bottom because the v1 `world-arrive` fill-forwards animation on
  the page wrapper became its containing block — cancelled inside the v2
  item page (verified: `offsetParent` null, bar at viewport bottom).
  Duplicate size actions deduped on phones (SIZE GUIDE stays at the
  sizes), thumbnail row scrolls instead of overflowing.
- **Checks**: unit 62/62; Playwright 65/65 (room tests rewritten to
  redirect/iris/item-page coverage; mushroom high-five now exercised on
  About); typecheck/lint/eslint/build (21 prerenders) clean; Docker
  Compose web build + healthy stack, `/api/ready` ready, served home has
  the simple nav and no removed sections. Backend unchanged this round.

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

- Making chapter still carries an “owner confirmation” note.
- Announcement-bar claims (free-shipping threshold, returns window) and
  USD pricing remain as-was pending confirmation; no new commercial facts
  were introduced. The vote is device-local by design (no backend).

# CREW 2.0 — creative direction

Date: 2026-12-07. Owner brief: complete visual rebuild, keep the black hole,
keep every commerce contract.

## What the inspection found (inputs to the direction)

- Five products, one collection (Drop 02, Psychedelic Minds). Each garment
  carries a full-back, hand-drawn print: eyes, classical busts, televisions,
  tunnels, melting lettering. The prints already carry all the colour and
  noise a page can hold.
- The black hole (`src/components/BlackHoleCanvas.tsx`) is a 2D-canvas
  accretion simulation, not WebGL: Kepler-paced particles (ω ∝ r^-1.5), a
  brighter approaching side, a black shadow with a photon ring, a lensed ghost
  arc of the far side, a ±3% breathing pulse, shared ambient budget, one still
  frame for reduced motion. Those are its strongest elements.
- The accretion light is warm amber/white. CREW's official yellow `#fec652`
  sits inside that range; CREW's deep purple `#321747` is the colour of the
  space around it. The brand palette and the black hole are already the same
  object.
- Photography is the weakest asset (398–830 px garment photos, two with other
  shops' labels baked in; print art 664–674 px with a faint watermark).

## Three directions explored

### A. Event Horizon (chosen)
A night-sky site. The black hole is the brand's centre of gravity: the home
page opens on it, the collection sits in its orbit, and every product's world
is its print lensed around the same horizon. Surfaces are two materials only:
**space** (deep violet-black, starlight text) and **paper** (warm ivory panels
for prints, product images and dense commerce such as forms and the cart).
Typography is the brand's Nutmeg Headline at extreme scale and tight tracking.

### B. Print Studio
Ivory paper, risograph registration marks, halftone, edition numbers; prints
shown as numbered posters. Strong editorial and very honest to the products,
but the black hole has no natural home on paper, and it reads as an art shop
more than a fashion house.

### C. Liquid Chrome
Iridescent chrome type, refraction, Y2K reflections. Eye-catching in a
screenshot, but it competes directly with the prints, ages fast, and needs
WebGL everywhere to look right.

| Criterion | A Event Horizon | B Print Studio | C Liquid Chrome |
|---|---|---|---|
| Brand distinctiveness | High: the hole is CREW's own | Medium | Medium, generic risk |
| Premium perception | High: cinematic, restrained | Medium-high | Medium |
| Product presentation | High: prints read as lit paper in the dark | High | Low: competes |
| Commercial usability | High: paper panels for buying | High | Medium |
| Mobile | High: 2D fallback, still frames | High | Low |
| Performance | Good: one canvas, desktop-only WebGL | Best | Poor |
| Visual coherence | High: two materials, one light | High | Medium |

**Why A:** it is the only direction where the owner's one keeper (the black
hole) is the organising idea rather than a decoration, and the brand's own two
colours turn out to be the hole's light and the space around it. The "dark
site with one accent" template risk is answered by subject: the dark is the
night the hole lives in, the yellow is literally the disk's light, and all
other colour comes from the prints.

## The design language

- **Two materials.** Space `#0b0812` (CREW deep purple at depth) with
  starlight text `#f2ede4`; Paper `#efe9de` with ink `#1a1420`. Nothing else is
  a surface. No glass, no gradients as decoration, no cards with shadows.
- **One light.** Disk yellow `#fec652` marks action: the primary button, the
  cart count, the focus ring, the active nav item. Never decoration.
- **The prints carry colour.** World tints appear only as a faint glow behind
  that piece's own print.
- **Type.** Nutmeg Headline ExtraBold for display, set huge and tight
  (−0.045em); Nutmeg Book/Bold for text. Capitals only where the owner's IA
  writes them (the nav). No mono, no eyebrows, no numbering.
- **Composition.** Full-bleed space, objects placed with intent: big left/right
  shifts, prints that overlap section edges, wide gutters. Paper objects sit
  square-cornered like prints pinned in the dark.
- **Motion.** One signature (the hole). Everything else answers a person:
  120 ms hover, 200 ms disclosure, 320 ms drawers. No route transitions, no
  scroll reveals.

## The black hole, reimagined

- Desktop (fine pointer, no reduced motion, WebGL available): a fragment
  shader renders the hole with real-looking gravitational lensing. The CREW
  wordmark and the starfield are painted into a texture behind it, so the
  brand name itself bends into an Einstein ring around the shadow. The disk
  keeps the canvas version's physics: Kepler-paced flow, Doppler-bright
  approaching side, photon ring, lensed far-side arc, slow breathing.
  Context loss is handled (preventDefault, rebuild on restore); everything is
  disposed on unmount; rendering pauses off-screen and in hidden tabs.
- Everywhere else: the existing 2D simulation, recoloured, at the shared
  ambient budget. Reduced motion: a single still frame.
- Product worlds: the same engine lenses that piece's own print instead of
  the wordmark, opened on demand from the product page ("Enter its world").
  Never a gate, never required, closes with Esc.

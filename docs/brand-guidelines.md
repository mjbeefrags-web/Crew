# CREW brand guidelines v1.0

Date: 2026-12-08.

**Where this comes from.** It is the single reference for how CREW looks and sounds online. It is written from what already exists and was approved:

- the creative direction (`docs/crew-2-creative-direction.md`, "Event Horizon");
- the tokens in `src/crew/crew.css`;
- the logo files in `public/images/brand/`;
- the copy on the live pages;
- the owner's decisions in the delivery reports.

**What it does not do.** It does not invent history, mission, materials or contact details. Those stay with the owner, and the gaps are listed at the end.

**Tokens.** The tokens live in `src/crew/crew.css` (`:root`). That file is the source of truth for values. This document explains them and must be updated alongside it.

## Quick reference

| | |
| --- | --- |
| Name | **CREW**, always in capitals. Never "Crewww" or "CREWWW" (retired) |
| What it is | Psychedelic streetwear. Each piece is built around one full-colour back print |
| Surfaces | Space `#0b0812` and paper `#efe9de`. Nothing else is a surface |
| The one light | Disk yellow `#fec652`: action, current position, focus |
| Type | Nutmeg Headline ExtraBold (display), Nutmeg (text) |
| Logo | The oval CREW badge with the four-point star |
| Signature | The black hole (Home hero, product worlds) |
| Voice | Plain, vivid, honest |

## 1. Colour

### Surfaces (two materials)

| Token | Hex | Use |
| --- | --- | --- |
| `--space` | `#0b0812` | The night the black hole lives in. Default page background |
| `--space-2` | `#161020` | Raised areas on space (bars, sheets) |
| `--space-3` | `#211a2d` | Pressed and hover states on space |
| `--paper` | `#efe9de` | Panels for dense commerce: cart drawer, forms, dialogs, checkout |
| `--paper-2` | `#e4dccd` | Image wells and quiet fills on paper |
| `--field` | `#fbf8f2` | Text inputs on paper |

### Text

| Token | Hex | On | Contrast |
| --- | --- | --- | --- |
| `--star` | `#f2ede4` | space | 17.0:1 |
| `--star-dim` | `#b4ada6` | space | 9.0:1 (8.4:1 on `--space-2`) |
| `--ink` | `#1a1420` | paper | 14.9:1 |
| `--ink-dim` | `#574e5d` | paper | 6.6:1 |
| Hairlines | `--star-line` / `--ink-line` | | dividers only, never text |

### The one light

| Token | Hex | Use |
| --- | --- | --- |
| `--disk` | `#fec652` | Primary buttons, cart count, focus ring, active nav underline, "you are here" markers (current chapter, current look, current step). 12.7:1 on space; ink on disk 11.5:1 |
| `--disk-hover` | `#ffd476` | Hover on disk buttons only |

**Rule:** the yellow is the accretion disk's light, so it means "act here" or "you are here". It is never decoration, never a background wash, and never a second accent.

### Signals

| Token | Hex | Use |
| --- | --- | --- |
| `--error-star` | `#ff9b8a` | Error text on space (9.8:1) |
| `--error-ink` | `#a4261a` | Error text on paper (6.1:1) |
| `--error-wash` | `#f7d9d3` | Error panel background on paper |
| `--ink-hover` | `#2c2335` | Hover on dark buttons placed on paper |

### Colour that belongs to the prints

- Each print has a world tint (in `src/crew/data/editorial.ts`). It may appear only as a faint glow behind that piece's own print, or in that piece's black-hole world.
- Other colour on the site comes from the artwork and photographs, never from the interface.

**Not allowed:** gradients as decoration, glass panels, coloured cards, any new accent hue. Use `rgba()` of an existing token for transparency (for example `rgba(11, 8, 18, 0.66)` is space at 66%).

## 2. Typography

```css
--display: "Nutmeg Headline", "Arial Black", system-ui, sans-serif; /* ExtraBold 800 */
--text: "Nutmeg", system-ui, -apple-system, "Segoe UI", sans-serif; /* Book 400, Regular 500, Bold 700 */
```

| Step | Token | Size | Face | Notes |
| --- | --- | --- | --- | --- |
| Hero | `--t-hero` | 52 to 128 px | Display 800 | Tracking −0.045em, line-height about 0.86 |
| 1 | `--t-1` | 36 to 68 px | Display 800 | Section titles |
| 2 | `--t-2` | 26 to 40 px | Display 800 | Product names, panel titles |
| Body | | 16 to 18 px | Text 400 | Line-height 1.5, at most about 65 characters per line |
| Small | | 13 to 14 px | Text 500 or 700 | Meta, legends, counts |

The full scale lives in `:root` in `src/crew/crew.css` (see "Design tokens" below). Display steps are fluid (`clamp()`); text steps are fixed `rem`.

**The typography rule:** the shout face (Retroovy Vibes, `--shout`) for each page's one `h1` only; the display face (Nutmeg Headline 800) for every other name and title; the text face (Nutmeg) for everything you read or press. No other face, no weight change on hover or selection (it shifts the layout), and every size comes from the scale.

**Rules:**

- **Capitals only in the main navigation** (HOME, SHOP, ABOUT US, CONTACT US, LOG IN / ACCOUNT, CART), as the owner wrote them. Everything else is sentence case, including buttons ("Add to cart", "View cart") and markers ("Look 03 / 05").
- **Numbers that change** (prices, counts, markers) use `font-variant-numeric: tabular-nums`.
- **Counts and positions** read as two digits ("05", "02 / 05"). Use numbers only where they say something true: a count, or a position in a real sequence. Never as decoration.
- **No monospace and no decorative eyebrows.** The small line above a product title is the print's world name (content, not decoration).
- Headings use `text-wrap: balance`; paragraphs use `text-wrap: pretty`.

## 3. Logo

**The logo** is the oval badge: "CREW" in rounded, swelling letters inside an ellipse, with a four-point star breaking the top edge and a registered mark.

| File | Use |
| --- | --- |
| `crew-logo-white.webp` (480 px) | Header and footer on space |
| `crew-logo-white.png` | Source for the black hole's lensed texture; master file |
| `crew-logo-black.png` | On paper or light backgrounds |
| `crew-logo-yellow.png` | Reserved: disk yellow is an action colour, so the yellow logo is for print and merch, not the interface |
| `crew-logo-purple.png` | Reserved for print and merch |
| `icons/icon-*.png` | Browser tab, home screen and installed app: the white badge on space |

**Retired, do not use on the storefront:**

- the angular "CREW" wordmark with the star on the C (`logo-main.jpg`, `logo.png`, `logo-dark.png`, `logo-light.png`, `logo-mark-*.png`);
- the presentation boards (`logo-01` to `logo-10.webp`);
- anything that reads "CREWWW".

**Clear space:** at least the height of the star on every side.

**Minimum size:** 30 px tall in the interface (the phone header). The tab icon uses the badge at full width of the square.

**Don't:**

- stretch or rotate it;
- recolour it outside white, black, yellow or purple;
- add shadows or outlines;
- put it on a busy photograph without a space panel behind it.

The one sanctioned "effect" is the black hole bending the wordmark into an Einstein ring on Home.

## 4. Shape, space and depth

| Token | Value | Use |
| --- | --- | --- |
| `--r-plate` | 4 px | Photographs, print plates, thumbnails: nearly square, like prints pinned in the dark |
| `--r-field` | 6 px | Inputs |
| `--r-panel` | 8 px | Dialogs, forms, checkout blocks (field < panel) |
| Pill (999 px) | | Buttons and small markers only (chapter marker, count badge) |
| `--gutter` | 16 to 48 px | Page side margins |
| `--wide` | 1440 px | Content width |
| `--header` | 72 px (60 px on phones) | Sticky header height |
| `--z-marker` to `--z-flight` | 5 to 300 | Page-level stacking, lowest to highest: chapter marker, phone buy bar, header, dialog, toast, skip link, cart flight. Never a raw number for page-level layers |

**Depth:**

- No drop-shadow cards.
- One soft shadow is allowed on objects in flight (the photo flying into the cart).
- Separation comes from the two materials and from hairlines.
- **Words over a scene** get a pool of `--space` behind them that fades out at its edges (hero copy, flight captions, the world's bar). It is there to be read against, never as decoration: no visible edge, no colour of its own.
- **The hang tag:** log in, register and reset sit on a paper hang tag (punched hole, "This belongs to" line, ink badge). The line shows only what the person has typed. It makes no promise of membership or perks.
- **Paper buttons:** the main action on paper is the ink button (`.btn--dark`); disk yellow is the main action on space.

## 5. Motion

**Signature:** the black hole (Kepler-paced disk, photon ring, slow breathing).

- WebGL lensing runs only on desktops with a fine pointer.
- Everywhere else it uses the 2D simulation.
- With reduced motion it is one still frame.

**The lift** (the motion that opens the site and turns its pages): a panel of space with the disk's horizon lit along its bottom edge lifts away, `cubic-bezier(0.65, 0, 0.35, 1)`.

| Moment | What happens |
| --- | --- |
| First visit | The badge on space, the horizon lights, the panel lifts (about 1.4 s). Once per visit. Any tap or key ends it early, and it never blocks a click |
| Page change | The panel drops under the header the moment a link is clicked, then lifts in 420 ms once the new page is there. The header and its "you are here" mark never leave |
| Waiting | If a page takes longer than 160 ms, the badge's four-point star pulses on the panel (and in the page's own loading space) |

**Scrolling** (the owner asked for scroll motion on 2026-12-08):

- Browsing surfaces rise 16 px and fade in once, the first time they are reached: section heads, chapters, the orbit, plates, product cards, the About index and the footer. Things arriving together are staggered by 70 ms (at most 4 steps).
- Forms, the cart, checkout and order pages never animate.
- Only content below the fold is hidden, and only once the script runs, so prerendered pages and search engines always get the whole page.
- Scroll-linked effects follow the scrollbar and never take it over: each chapter photo settles onto its artwork, and long reads (About, policies) get a 2 px disk-yellow progress line under the header. Browsers without scroll timelines simply skip them.

**Everything else answers a person:**

| Moment | Timing |
| --- | --- |
| Hover (fine pointers only) | 120 to 150 ms, `ease` |
| Disclosure, drawer | 200 to 320 ms, ease-out `cubic-bezier(0.2, 0.8, 0.2, 1)` |
| Card to product page (View Transition) | browser default, opt-in per click |
| Lineup step forward or back | 360 ms, ease-in-out `cubic-bezier(0.65, 0, 0.35, 1)` |
| Photo flight into the cart | 460 ms, ease-in-out, then a 360 ms pulse on the line |
| Cart count bump | 320 ms |
| Scroll reveal | opacity 480 ms ease-out, rise 560 ms `cubic-bezier(0.2, 0.8, 0.2, 1)` |

**Rules:**

- Animate transform and opacity only (blur at most 2 px on the lineup).
- Hover effects only under `@media (hover: hover) and (pointer: fine)`, so they never stick after a tap. Keyboard focus keeps its own style.
- Every animation has a `prefers-reduced-motion` off switch.
- Never gate content behind motion.
- No scroll-jacking, no parallax beyond the chapter photo's 36 px settle, and no autoplaying sound.
- One motion language: new movement should reuse the lift, the horizon, the star or the reveal rather than invent another.

**Motion budget:**

- Each page gets one featured moment (Home: the black hole and the flight; About and Contact: their scene). Everything else moves only in answer to the shopper.
- Decorative scenes (solar system, Earth and Moon, marquee) hold still while off screen (`useScenePause` sets `data-paused`).
- Quiet pages (cart, account, orders, saved, help, legal) sit on the shop's stars painted once and left still (`ui/QuietSky.tsx`). Forms and long reads never sit on something that moves.
- The five worlds are one journey: falling through the hole at the end of one opens the next print's. The dots at the top left go to any of them, and the button always belongs to the piece being shown.
- The flight is a choice, never a toll: its rail names the five stops, jumps to any of them, and "Skip the flight" lands past it.

## 6. Voice

**We are:**

| Trait | We are | We are not |
| --- | --- | --- |
| Plain | Short sentences, everyday words, the verb first ("Add to cart", "Choose a size") | Jargon, "Submit", "Proceed" |
| Vivid | We let the print's own line speak ("A never-ending feed. A life on repeat.") | Hype: "iconic", "must-have", "game-changing" |
| Honest | We say what is not confirmed yet ("Measurements are still being confirmed") | Invented specs, fake scarcity, made-up history |

**Vocabulary:**

| Use | Not |
| --- | --- |
| piece, pieces | item, product, SKU |
| cart | bag, basket |
| Log in, Log out, Create an account | Sign in or Sign up (the exception is "Sign in with Google" and the like, which are the provider's words) |
| print, back print, artwork | graphic, design (when the print is meant) |
| Drop 02, Psychedelic Minds | Drop 2, the PM collection |
| Pay in cash when it arrives | COD |
| EGP 1,000 (formatted by the price component) | 1000 LE, £E |

**Tone by context:**

| Context | Tone | Example on the site |
| --- | --- | --- |
| Product | Vivid, then exact | The print's line, then colour, size, price |
| Wayfinding | Matter-of-fact | "Look 03 / 05", "Cart, Details, Placed" |
| Errors | Say what happened and how to fix it; no apology | "Choose a size to add this piece to your cart." |
| Empty states | An invitation to act | "Pick a print below, or see every piece in the shop." |
| Confirmation | Calm, step by step | "The courier calls before delivery. Keep 0100 … close." |

**Never:**

- invent prices, fees, fabric, measurements, delivery times, contact details or company history;
- call AI-generated people real models (if on-model images are AI-generated, label them as such).

## 7. Imagery

- **The garment back, front and centre.** Each piece is photographed from the back so the print reads, on a plain light wall. Square or 4:5, never cropped through the print.
- **Artwork plates** are shown whole on paper-coloured plates, in the artwork's own shape, thumbnails included.
- **The loupe** (`ui/PrintLoupe.tsx`) enlarges the real print file, so what it shows is detail that is on the garment.
- **The whole drop in one colour** (`ui/DropInColour.tsx`) uses the studio set only, never the AI model shots, so all five are framed alike.
- **Interim studio set (December 2026, until the owner's shoot):** every supplied colourway photo is cut from its wall and set on one paper seamless (#F3EEE5 to #E2DACC) with the same light, the same soft floor shadow and the same hanger-to-hem framing, at 4:5 (`public/images/drops/studio/`, made by `.claude/studio.py`). The garment pixels are the supplied photographs, retouched: nothing is AI-generated, and no fit, fabric or colour is changed. Baked-in colour labels are painted out with the wall around them. Each image ships at 480, 800 and 1200 px wide (`photoSrcSet`), and its box shows paper while it loads.
- **When the shoot lands:** replace the files in `public/images/drops/studio/` under the same names (`mind-0N-<colour>.webp` plus `-480` and `-800`), or point `PHOTOS` in `src/crew/data/editorial.ts` at the new folder. On-body shots go in through the admin's gallery images.
- **Baked-in labels** on older photos are cropped out (`.photo--crop-label`) wherever an older photo is still used.
- **On-model images:** none yet. When they come (photographed or AI-generated), the print must match the real garment exactly, and AI-generated people must be labelled.
- **No stock photography.**

## Design tokens

All in `:root` in `src/crew/crew.css`. `npm run lint:css` (`scripts/check-css.mjs`) enforces the four rules below on every stylesheet, the owner console's included.

1. **Colour.** Raw colours appear only where a custom property is defined. Brand colours with alpha use the channel tokens: `rgb(var(--rgb-star) / 0.18)`. Channels: `--rgb-black`, `--rgb-white`, `--rgb-star`, `--rgb-space`, `--rgb-ink`, `--rgb-disk`. Artwork palettes (the cartoon planets, mushrooms) sit between `/* css-lint: illustration (artwork palette, not UI colour) */` and `/* css-lint: end */`.
2. **Type size.** Only `var(--fs-*)`, `var(--t-*)`, or a relative unit.

   | Text token | Size | Use |
   | --- | --- | --- |
   | `--fs-micro` | 11 px | Badges, legal fine print |
   | `--fs-xs` | 12 px | Legends, counts |
   | `--fs-sm` | 13 px | Meta, secondary buttons |
   | `--fs-md` | 14 px | UI default |
   | `--fs-body` | 15 px | Reading |
   | `--fs-base` | 16 px | Form fields (no iOS zoom) |
   | `--fs-lg` to `--fs-4xl` | 18, 20, 24, 28, 36 px | Leads, panel and section heads |

   Display: `--t-mega`, `--t-hero`, `--t-display`, `--t-1` to `--t-5` (fluid), and `--t-numeral` (52 px) and `--t-numeral-lg` (72 px) for the big piece numbers.
3. **Stacking.** `z-index` is `var(--z-*)` or a local value from −2 to 5: `--z-marker` 5, `--z-buy-bar` 30, `--z-curtain` 40, `--z-header` 50, `--z-dialog` 100, `--z-toast` 150, `--z-skip` 200, `--z-flight` 300.
4. **Breakpoints.** 420, 560, 760, 900 and 1024 px only (`min-width: N` or `max-width: N-1`).

**Cascade:** `crew.css` declares one `@layer` per section, in order, at its top. Page stylesheets (`src/crew/styles/<page>.css`, imported by their page module) reuse those layer names, so a rule wins by its section's place, never by which file loaded first. The admin console is one layer, `admin`, last.

**Performance budgets:** entry JavaScript at most 150 kB gzipped (91 kB in December 2026, with the flight in its own chunk); each page's own CSS at most 30 kB.

## 8. Checklist before anything ships

- [ ] Only token colours; yellow used only for action, current position or focus.
- [ ] Nutmeg faces only; capitals only in the main nav.
- [ ] The oval badge, not a retired logo; never "Crewww".
- [ ] Copy uses the vocabulary above; nothing invented.
- [ ] Contrast at least 4.5:1 for text; focus visible (disk ring).
- [ ] On touch, every standalone control has a 44 px target (grow it with an invisible `::after`, not by moving the layout).
- [ ] Motion answers the shopper and has a reduced-motion off switch.

## Owner input still needed

These are not invented here and should be filled in by the owner:

- About: story, making, belief (`src/crew/data/about.ts`).
- Fabric, care and measurements.
- Public contact details.
- Returns window.
- Delivery fees in EGP: the current values read 7 / 16 / free from 100 and need confirming.
- Email copy for orders and the newsletter.
- Replacement photography.
- Whether `crew-logo-yellow` and `crew-logo-purple` have any interface use.

# Design Engineering Audit: CREW storefront, and a plan to evolve it

**Perspective**: Senior design engineer (the standard of Nike and high-end fashion e-commerce)
**Date**: 2026-12-10
**Scope**: `src/crew` on branch `fix/software-webgl-fallback` (HEAD `81a9d43`), plus the live site in the browser at 1280 px and on a 375 px phone

**Note on the template:** the audit template's dark-mode and Tailwind checks do not apply. CREW is a single-theme site by design: two materials, space and paper, with one accent. The site is plain CSS.

## Summary

CREW has something most small brands never get: a real signature. The ray-traced black hole, the lit horizon and the badge belong to this brand and nobody else. The engineering underneath is careful:

- accessible states throughout;
- reduced-motion switches;
- prerendered pages;
- a fallback for software WebGL.

What separates it from a high-end brand site is no longer code quality. It is **restraint, imagery and system discipline**:

- the first screen sells too hard;
- motion has spread to every page;
- the photographs are phone snaps;
- the design system has drifted inside a single 7,400-line stylesheet.

## Files reviewed

| File | Visual role | Risk |
| --- | --- | --- |
| `src/crew/crew.css` (7,412 lines, 106 kB, 23 kB gzipped) | The entire storefront's styling, loaded on every page | High: drift, size, render-blocking |
| `src/crew/pages/Home.tsx`, `horizon/Voyage.tsx`, `horizon/VoyagePlate.tsx` | Hero, quick-buy strip, scroll voyage | High: hierarchy |
| `src/crew/pages/Shop.tsx`, `ui/QuickBuy.tsx`, `ui/ProductCard.tsx` | Shop plates, buying from plates | Medium |
| `src/crew/pages/Product.tsx` | Product page | Low: strongest page |
| `src/crew/pages/Content.tsx`, `ui/EarthMoon.tsx`, `ui/SpaceCrew.tsx`, `ui/tricks.tsx` | About and Contact scenes | Medium: motion budget, brand fit |
| `src/crew/shell/*` (Header, PageCurtain, CartDrawer, Footer) | The frame | Low |
| `src/data/psychedelicProducts.ts` | Product copy | **High: internal notes shown to customers** |
| `index.html` | Intro, fonts | Low |

## Verdict: APPROVE WITH CHANGES

The foundation is sound and the signature is strong. Before investing in new features, three things need fixing: the copy leak, the hero's hierarchy and the photography. The design system needs a hardening pass so the next six months of features don't add to the drift.

## Critical issues (must fix)

| # | Issue | File(s) | Impact | Fix |
| --- | --- | --- | --- | --- |
| 1 | **Internal production notes are customer copy.** Every product description ends with "Full-colour DTG artwork from the supplied concept plate, shown with approved product photography." This is the language of a brief to the printer, not of a brand. A shopper reads "concept plate" and "approved photography" as a disclaimer | `src/data/psychedelicProducts.ts:58` | Undercuts trust on the page where the decision is made, on all five products | Remove the sentence. Keep the print's own line. Add fabric and print method only as the owner confirms them |
| 2 | **The first screen sells five times.** The Home hero shows the title, a paragraph, two buttons, then five cards, each with its own size picker and yellow "Add to cart". That is 10 yellow buttons on Home and 6 to 7 in the first view, competing with the black hole and with "Shop the collection". The brand rule is "disk yellow = the one light"; in practice it is everywhere | `pages/Home.tsx`, `horizon/VoyagePlate.tsx`, `ui/QuickBuy.tsx` | The eye has no single place to land. The signature visual loses its stage. High-end sites lead with one image, one line and one action | The hero keeps one statement and one primary action. Move quick-buy off the hero into the voyage plates and the shop. On browsing surfaces, the plate's own button should be a quiet line button that turns yellow only once a size is chosen |
| 3 | **Photography is the ceiling.** The products are shot on a hanger against a bedroom wall, colourways at 400 px, some with baked-in labels. On a high-end site, roughly 70% of the perceived quality is the imagery, and no amount of CSS compensates | `public/images/drops/**` | Caps how premium the site can ever feel. Also blocks a proper lookbook, on-body fit and social sharing | A photography programme (below). In the meantime, lead with the artwork plates, which are already high quality, and let the garment photo support |

## Recommendations

| # | Issue | File(s) | Why | Fix |
| --- | --- | --- | --- | --- |
| 4 | **Motion inflation.** The stylesheet has 68 keyframe animations and 154 transitions or animations: solar systems, cartoon Earth and Moon, mushrooms, marquee, logo sweeps and sparkles, plate sheens, about-* (14 of them), shop slides. Each is well made. Together, the site never rests | `crew.css`, `ui/SpaceCrew.tsx`, `ui/EarthMoon.tsx`, `ui/tricks.tsx` | Luxury reads as control. Nike spends motion on one campaign moment per page; everything else is still and fast. Constant motion also costs battery and frame budget on mid-range phones | Set a motion budget: the black hole and the lift are the signature, and each page gets one featured moment. Every other animation must answer a shopper's action. Retire or freeze the rest (for example, run scenes only on hover or tap, or when in view, and only once) |
| 5 | **One global stylesheet.** 7,412 lines in `crew.css`, 106 kB, all render-blocking on every page. Checkout loads the About solar-system styles | `src/crew/crew.css` | Slower first paint on every route, and no ownership: any edit can break any page | Split by route: each lazy page imports its own CSS, and Vite then code-splits it. Use `@layer tokens, base, components, pages`. Keep the shell and tokens in the entry, budgeted at 30 kB or less |
| 6 | **Token drift.** 43 distinct font sizes against a 3-step display scale. 10 breakpoints (420, 559, 700, 719, 720, 759, 760, 899, 959, 1023). 104 raw `rgba()` values and about 20 raw hex colours outside `:root`. Radii of 9, 10, 12 and 18 px next to the token radii. One raw `z-index: 1000` | `crew.css` | Every off-scale value is a small inconsistency the eye picks up as "almost". This is what makes a site feel homemade rather than designed | Define scales and lint against them: type (about 8 steps), space (about 8), breakpoints (3: 560, 900, 1200), alpha tokens for star, space and disk, and motion duration and easing tokens. Add Stylelint rules: no raw hex outside `:root`, `font-size` only from tokens, `z-index` only from tokens |
| 7 | **Four display voices.** The site uses Nutmeg Headline 800 and 700, the "Retroovy Vibes" shout face, plus `--slogan` and `--logo` roles. The Shop title and product titles are in the bubble face, while section titles and plate titles are geometric | `crew.css`, the `--display`, `--shout` and `--slogan` tokens | Product names change face from page to page, so the brand's voice wobbles | One rule: the bubble face for brand statements only (hero line, page titles, campaign words); Nutmeg Headline for every product name and every functional heading. Write it into `docs/brand-guidelines.md` |
| 8 | **The Home page is long on a phone.** It is about 9,200 px. "Fall in: scroll to fly around the black hole" is a long pinned section between the hero and the rest | `horizon/Voyage.tsx` | A returning shopper who wants a hoodie has to fly through space every time | Keep the voyage, but add a visible "Skip to the five" link under the "Fall in" title, and remember a completed voyage for the visit (as the intro does) |
| 9 | **Entry JavaScript is 293 kB (93 kB gzipped)** and includes Home's WebGL and voyage code, so every route pays for Home | `App.tsx`, `horizon/*` | Slower interaction on the shop, product and checkout pages for people who land there from ads or social | Load the voyage and WebGL code after first paint (a dynamic import when the hero is idle). Budget: entry 150 kB or less gzipped, per-route CSS 30 kB or less |
| 10 | **Small template tells.** "View →" and "→" arrows on buttons and links; a frosted card with gradient on the voyage plate | `VoyagePlate.tsx:131`, `Content.tsx:168,217`, `Looks.tsx:277`, `Header.tsx:275` | Generic e-commerce chrome dilutes a distinctive identity | Use verbs without arrows ("View the piece"). Give the voyage plate the paper material instead of glass |
| 11 | **The Contact scene's mushrooms sharing a blunt.** The 2026-12-07 decisions removed the mushroom crew, and this scene brings mushrooms back with cannabis imagery | `ui/SpaceCrew.tsx` (commit `1ab0359`) | It is the owner's call. Ad platforms (Meta, Google) and some payment providers restrict drug imagery, which can block paid campaigns that link to the site | Confirm it is intended; if campaigns are planned, keep it off the pages ads will land on |

## Nice-to-haves

| # | Suggestion | Rationale |
| --- | --- | --- |
| A | Visual regression screenshots in Playwright for Home, Shop, a product page, the cart and checkout at 375 and 1440 px | The site changes quickly; this catches drift before it ships, now that pushing to `main` deploys |
| B | LQIP blur-up and art-directed `srcset` for plates and photos | Images appear composed instead of popping in |
| C | A `/design` page (internal, not linked) rendering tokens and primitives | A living reference keeps future work on-system |

## Design system compliance

The brand rules in `docs/brand-guidelines.md` hold in the core components: buttons, fields, the cart and checkout. They hold less well in the newer feature work: the About and Contact scenes, the voyage and the shop slides. That is where the raw colours, off-scale radii and extra keyframes live.

The single biggest system risk is that there is one stylesheet and no linting. Discipline depends on whoever edits it last.

## Visual state coverage

| Component | Hover | Focus | Active | Disabled | Loading | Empty | Error | Theme |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Buttons (`.btn`) | ✅ fine pointer only | ✅ disk ring | ✅ scale 0.97 | ✅ | ✅ "Sending…", "Joining…" | n/a | n/a | single theme |
| Size picker | ✅ | ✅ | ✅ checked | ✅ out of stock | n/a | n/a | ✅ "Choose a size" | single |
| Colour swatches | n/a | ✅ | ✅ checked | ✅ out of stock | n/a | n/a | n/a | single |
| Product card and plate | ✅ | ✅ | n/a | n/a | ✅ ghost lines | ✅ shop empty state | ✅ notice | single |
| Quick buy (plates and hero) | ✅ | ✅ | ✅ | ✅ | ✅ | n/a | ✅ | single |
| Forms (checkout, auth, contact) | ✅ | ✅ | n/a | ✅ | ✅ | n/a | ✅ inline, next to the field | single |
| Cart drawer | ✅ | ✅ focus returned | n/a | ✅ quantity limits | ✅ | ✅ invitation | ✅ missing piece | single |
| Page change and loading | n/a | ✅ focus to `main` | n/a | n/a | ✅ star on curtain | n/a | ✅ failsafe uncovers | single |

State coverage is the strongest part of this codebase.

## Verdict details

- Design token fidelity: **concerns** (drift outside the core; no linting)
- Visual state coverage: **pass**
- Dark mode parity: **n/a** (single theme by design)
- Animation quality: **concerns** (each animation is well built, but there are too many; no budget)
- Visual consistency: **concerns** (four display voices, an overused accent, glass on the voyage plate)

---

# Plan: evolving CREW to a high-end brand site

The principle is the one every great fashion site follows: **one signature, everything else quiet, and the product photographed like it matters.** CREW's signature is the black hole and the horizon. Protect it by making everything around it calmer.

## Phase 0: this week (no owner input needed, except item 4)

1. Remove the internal production sentence from product descriptions (#1).
2. Hero: one statement and one action. Move the five quick-buy cards out of the hero (#2).
3. Accent discipline: on browsing surfaces, plate buttons are line buttons until a size is chosen.
4. Replace arrow suffixes with plain verbs; give the voyage plate the paper material (#10). Confirm the Contact scene with the owner (#11).

## Phase 1: harden the design system (about 1 to 2 weeks)

- Token scales for type, space, breakpoints, alpha, and motion durations and easings. Migrate the 43 font sizes and 10 breakpoints onto them (#6).
- Split `crew.css` into shell, components and per-page files under `@layer`, imported by the lazy routes (#5).
- Add Stylelint with rules against raw colours, raw font sizes and raw z-index values.
- Primitives as components with documented states: Button, SizePicker, Swatches, Plate, PriceLine, Notice.
- Playwright visual regression on the core pages (A).
- Write the typography rule (#7) into the brand guidelines.

## Phase 2: imagery, the biggest lift in perceived quality (needs the owner)

- **A shot list for each piece:**
  - the back print, front-on, on a seamless backdrop;
  - on-body (back and three-quarter);
  - a macro of the print surface and the fabric;
  - a front view;
  - a flat lay.

  Shoot every colourway the same way.
- **On-model options:** a real shoot, or AI-generated models under the rules already agreed:
  - reference-image or try-on tools, so the real print is kept;
  - an "AI-generated" label;
  - no invented fit claims.

  The owner chooses the service and holds the key.
- **An image pipeline:** AVIF and WebP `srcset`, art direction per breakpoint, blur-up placeholders (B).
- **Then upgrade the lineup** (`/looks`) from flat photos to on-body looks with drag-to-turn. Its addresses and markup are already built for this.

## Phase 3: campaign rhythm on Home (after Phase 2)

- **The page as a campaign:**
  1. one hero image or short film, one line, one action;
  2. the drop story;
  3. the five pieces;
  4. the voyage as a reward for exploring, with "Skip to the five" (#8).
- **A motion budget:** each page gets one featured moment plus responsive feedback. The scenes on About and Contact run once, when in view, or on tap (#4).
- **Performance budgets:**
  - LCP at most 2.0 s on a mid-range phone over 4G;
  - entry JS at most 150 kB gzipped, with WebGL loaded after first paint (#9);
  - CSS at most 30 kB per route.

## Phase 4: commerce craft (needs owner facts)

- **Product page:**
  - on-body gallery;
  - size and fit with real measurements;
  - fabric and care;
  - delivery fees and estimates in EGP.

  Every one of these is blocked on owner confirmation today.
- **Cart drawer:** "complete the drop" only when it is honest (five pieces); free-delivery progress once the EGP thresholds are confirmed.
- **Checkout:** keep it as quiet as it is now.

## Phase 5: drop mechanics (owner decisions)

- A next-drop page with a waitlist (the newsletter already exists).
- Early access for account holders.
- A restock notice per size.
- Each of these needs the owner's go-ahead on dates, quantities and promises. Nothing gets invented.

## Implementation status (10 December 2026)

Done in the working tree. Nothing is committed, pushed or deployed.

**Phase 0**
- Internal "supplied concept plate" copy removed from the mock product descriptions. The live copy (backend seed) was not touched; the owner can edit it in the admin.
- Hero: one statement and one yellow action ("Shop the collection"). The five orbit cards are links with price only; buying lives on the voyage plates and in the shop.
- Accent discipline: QuickBuy's Add to cart is an outline button until a size is chosen, then it lights up yellow.
- Decorative arrows removed (voyage plate, Shop feature, About index and call to action, mobile menu). The Looks next-step button keeps its arrow because it is an icon button.
- Voyage plate redrawn as paper: no sheen, no tint, ink text.
- The Contact mushroom scene still needs the owner's confirmation.

**Phase 1**
- Token scales in `:root`: colour channels, 11 text sizes, display sizes, breakpoints and z-index.
- CSS split per route under ordered `@layer`s: entry CSS went from 106 kB to 59 kB, each page's CSS is at most 24 kB, and every rule was kept (1,177 before and after).
- `npm run lint:css` enforces the scales.
- Typography rule, token reference, motion budget and studio-image notes are in `docs/brand-guidelines.md`.
- Not done: a visual-regression spec.

**Phase 2**
- 25 studio images (5 pieces × 5 colours) plus a studio front view, at 480, 800 and 1200 px. They were made locally from the supplied photos, with no AI and no outside service, using `.claude/studio.py`.
- Every product image has `srcset` and `sizes`. Cart thumbnails use the 480 px version, and boxes show paper while an image loads.
- Review sheets: `reviews/studio/`.
- Known artefact: a slight notch at the hem of some brown cutouts. These are interim images until the owner's shoot.

**Phase 3**
- The black hole is unchanged and has been extended. The flight now has a rail of five named stops: the current one is lit, and any stop can be jumped to. "Skip the flight" lands past the section.
- The flight's code is its own 7.9 kB (gzip) chunk. Entry JavaScript is 91 kB gzipped, within the 150 kB budget. The prerender still includes the flight's captions.
- About and Contact scenes and the marquee pause while off screen (`useScenePause`).

**Phase 4**
- The product gallery is all studio images, and the old front photo on the wall is retired.
- The admin's gallery images already feed the product gallery, so the on-body shots from the shoot need no code changes.
- Measurements, fabric and EGP fees are still blocked on the owner.

**Phase 5**
- The footer's "Hear about the next drop first" is now a shared `DropSignup`, also offered on the product page beside any sold-out size.
- It reuses the existing newsletter endpoint and the same promise: no date, no per-size restock, no early access. Those still need owner decisions and a backend change.

**Checks:** typecheck, `lint:css`, 116 unit tests, 45 e2e tests (1 skipped), the build with 14 prerendered routes, and a production preview with no hydration errors.

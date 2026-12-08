# CREW 2.0: motion pass (opening, page changes, scrolling)

Date: 2026-12-08. Nothing is committed, pushed or deployed.

**The request:** scroll transitions, animations, and loading screens or flashes between pages, all in sync from start to finish.

**Skills used:** `ui-ux-pro-max`. Its guidance:

- keep reveals subtle (8 to 16 px, 300 to 600 ms);
- never scroll-jack;
- show loading feedback only when the wait is noticeable;
- make transitions cancellable;
- keep one or two moving things per view;
- respect reduced motion.

No new libraries. Everything is CSS, the Web Animations API and IntersectionObserver.

## One motion language

Everything is built from three pieces taken from the brand itself:

- **The lift.** A panel of space, its bottom edge lit by the disk's yellow horizon, lifts off the page.
- **The star.** The badge's four-point star pulses while something loads.
- **The rise.** Content rises 16 px into place as it scrolls in.

## What happens, start to finish

| Moment | What the shopper sees | Code |
| --- | --- | --- |
| **Arriving** (first page of a visit) | The CREW badge on space, the horizon lights along the bottom, then the panel lifts away (about 1.4 s) | `index.html` (inline CSS, so it shows before the app loads and clears itself even if the script fails) |
| **Clicking to another page** | The panel drops at once under the header, which stays with its "you are here" mark already moved. The new page renders underneath, and the panel lifts in 420 ms with the horizon sweeping up the screen | `src/crew/shell/PageCurtain.tsx` |
| **Waiting for a page** | After 160 ms the star pulses on the panel. It lifts as soon as the page is there. Before this pass, a slow connection showed the old page with no sign anything was happening | same; also the page's own loading space (`PageFallback`) |
| **Back and Forward** | The page arrives, then the panel lifts | same |
| **Product card to product page** | Unchanged: the photo morphs into the page. The curtain stays out of the way | `src/crew/lib/morph.ts` calls `skipNextCurtain()` |
| **Stepping between looks** | Unchanged: the lineup's own step, no curtain | |
| **Scrolling** | Section heads, chapters, the orbit, story, closing, the feature plate, shop plates and cards, related pieces, the About index and the footer rise and fade in once. Items arriving together are staggered by 70 ms | `src/crew/lib/reveal.ts` |
| **Scrolling a chapter** | Each chapter's photo settles 36 px onto its artwork, following the scrollbar | CSS scroll timeline |
| **Reading** (About, Delivery, Returns, Privacy, Terms) | A 2 px disk-yellow progress line under the header fills as you read | CSS scroll timeline, `CrewLayout` |

## Keeping the shopper oriented

- **The header never moves during a page change.** The curtain sits under it, so the navigation and the current-page mark are always on screen.
- **Nothing waits for an animation.** Pages render at once; the motion only plays on top.
- **Clicks are never blocked.** The intro and the curtain both pass clicks through. A tap or key ends the intro early.
- **Nothing on screen is ever hidden.** Only content below the fold waits for its reveal. Nothing is hidden before the script runs, so prerendered HTML and search engines get the whole page. Once revealed, content never hides again.
- **The buying path stays still.** Forms, the cart, checkout and order pages never animate.
- **A newer page change replaces the current one**, and a failsafe uncovers the page after about 4.4 s whatever happens.
- **Reduced motion turns it all off:** no intro, no curtain, no reveals, no scroll-linked effects. The loading star still appears after a beat, without moving.
- **Browsers without scroll timelines** (some Safari and Firefox versions) skip only the photo settle and the progress line.

## Brand guidelines

`docs/brand-guidelines.md` section 5 now describes the lift, the scroll rules and their timings. The old rule "no scroll-triggered reveals" is replaced, since you asked for scroll motion.

## Verification

| Check | Result |
| --- | --- |
| TypeScript | passes |
| Unit (vitest) | 129 passed |
| Mock-mode e2e | 46 passed. New tests: the intro plays once per visit, lets clicks through and removes itself; a page change covers, shows the star on a deliberately slowed page load, then lifts with the header marking the new page; below-fold content rises in and nothing on screen is hidden; with reduced motion there is no intro, no curtain and nothing hidden |
| Real-API e2e (local SQLite) | 6 passed. The throwaway database was deleted; the production database was not touched |
| Build and prerender | passes, 14 routes, every page carries the intro. Entry JS 273.6 kB (was 270.0 kB) |
| Browser | Checked by sampling every frame and pausing the lift mid-way. The intro shows the badge with the lit horizon. The curtain drops 7 ms after the click, the new page is underneath by 16 ms, and the lift starts at 31 ms. Reveals fire on scroll, and the progress line tracks scroll on About |

## Not done

- **Exit motion for the old page.** It is covered instantly rather than animated out, so the click feels immediate.
- **No motion on the phone menu sheet or the dialogs beyond what they had.** Those are used often, and adding more there would slow them down.

# CREW 2.0: alive pass

Date: 2026-12-08. Nothing is committed, pushed or deployed. The research behind this pass is in `docs/crew-2-alive-research.md`. Screenshots are in `docs/crew-2-screens/alive/`.

Everything here uses assets already in the repo. No new images, services or dependencies were added.

## What changed

### Counts in the header (pattern from Bécane)

- **SHOP** shows the number of pieces in the shop ("05"), in disk yellow, once the catalogue has loaded.
- **CART** reads as two digits ("00", "01"), in fixed-width figures.
- The count beside SHOP is hidden from screen readers, so the link is still announced as "SHOP". The cart button still says "Cart, 1 item".

### Price inside the button (pattern from Shackleton)

- The product page button now reads "Add to cart" on the left and "EGP 1,000" on the right.
- The button is still announced as "Add to cart"; the price is read out once, above it.

### The photo flies into the cart

- When you add a piece, a copy of the gallery photo you're looking at flies into its new line in the cart drawer, and the line gives a small pulse.
  - It moves in about 460 ms, using only transform and opacity.
  - It waits for the drawer to finish sliding in, so it lands on a target that has stopped moving.
- The drawer opens exactly as before; the flight only shows where the piece went.
- It is skipped:
  - for people who prefer reduced motion;
  - when the photo is mostly off screen (for example when the phone buy bar is used far down the page);
  - in browsers without the Web Animations API.
- A fallback clears the flying copy if the tab goes to the background mid-flight.
- Code: `src/crew/lib/flight.ts`. Cart lines carry `data-line`, a key built by `lib/lineKey.ts`.

### Home chapter marker

- A small bar rides along at the top of the "Five prints, five worlds" section. It shows "02 / 05", the current print's name, and one dot per chapter.
- Each dot is a link to its chapter (`#chapter-…`), with a 44 px tap area and a screen-reader label such as "Chapter 2: Life in Scroll". The current dot is marked `aria-current="location"`.
- The section heading now has a link: "See all five side by side".

### The lineup (`/looks`): the Bécane lookbook, built with today's photos

- All five pieces stand in a row.
  - The chosen one stands forward.
  - The others step back, smaller and lower, with their photos blurred and dimmed. Their labels stay readable.
- The panel below shows:
  - "LOOK 03 / 05", the print's world, name and price;
  - a colour picker that changes the photo;
  - previous and next buttons;
  - "View {piece}", which opens the product page in the chosen colour, with the photo morphing into the page.
- **Address:** each look has its own address (`/looks/mind-03-…`). It changes in place, so Back leaves the lineup instead of walking through every look you tried. Unlike Bécane, hovering never changes the address. An unknown look goes back to `/looks`.
- **Keyboard:** the arrow keys move between looks, and only the chosen look is a tab stop.
- **Phones:** the row swipes, and whichever look settles in the middle becomes the chosen one.
- **Header:** SHOP stays marked as the current page on `/looks`.
- **Links in:** Home ("See all five side by side") and the Shop intro. The header nav is unchanged; adding LOOKS to it is your call.
- **Swapping in on-model photos later** only means changing the image sources.

### Already alive, left as it was

- The Home black hole already animates and follows the pointer, including the WebGL lens and the reduced-motion still frame, so nothing was added there.

## Verification

| Check | Result |
| --- | --- |
| TypeScript | passes |
| Unit (vitest) | 128 passed. New tests: header counts without changing names, priced button, chapter marker, lineup (address, arrow keys, focus, SHOP current, unknown look) |
| Mock-mode e2e | 40 passed. New tests: the flight lands in the right line; no flight with reduced motion; chapter marker jumps and follows; lineup on a phone (Next, swipe to select, colour carried to the product page, Back returns to the look) |
| Real-API e2e (local SQLite) | 6 passed |
| Build and prerender | passes, 14 routes (adds `/looks`). Entry JS 270.0 kB (was 268.1); the lineup is its own 5.1 kB chunk |
| axe-core | Home, the lineup and the product page with the drawer open, at 1440 and 375 px: clean. The lineup's dimmed labels failed contrast at first, and were fixed by dimming the photos only |
| Overflow | none at 1440, 768 and 375 px; the lineup has been added to the overflow test |

The local test backend and its database were removed afterwards. The production database was not touched.

## Not done

- **On-model photos.** These need an image service you choose, an account and key you set up yourself, and your yes to sending product photos to it. The rules for them are in the research document.
- **Turning a figure (drag to rotate).** Today there is one back photo per colour, so there is nothing honest to rotate yet. It comes with the model photos.
- **Optional:** regenerate the 3D hoodies with the five current prints, to try a drag-to-turn view on the product page.
- **SHOP count:** shown in the desktop header only, not in the phone menu.

# CREW 2.0: product page pass

Date: 2026-12-08. Nothing is committed, pushed or deployed. Screenshots (real API, local SQLite) are in `docs/crew-2-screens/product-pass/`.

**Brief from the owner:** rich and playful, but simple to use, so nobody gets lost. In practice:

- every playful moment answers something the shopper did;
- the next step (choose a size, add to cart) is always in reach.

## What changed

### Playful moments, each triggered by the shopper

- **Card morphs into the product page.** Clicking a Shop card or the featured plate turns its photo into the product page's main photo. This uses a View Transition and is set up in `src/crew/lib/morph.ts`.
  - The site uses React Router's declarative `<BrowserRouter>`, which doesn't support the router's built-in `viewTransition`, so the helper does the same job by hand.
  - Names are set only for the moment of capture, so two elements never share one.
  - It switches off for modified clicks (new tab), for browsers without View Transitions, and for people who prefer reduced motion. In those cases the link works normally.
  - Hovering or focusing a card preloads the product page code.
  - The product data shows instantly from the cached catalogue, then refreshes from the product endpoint.
- **Colour crossfade.** Changing colour crossfades the photo instead of blinking. With a mouse, hovering a swatch previews that colourway.
- **Full-screen viewer.** Click or tap any image to open it full screen.
  - Click the image to zoom in 2.2× inside the frame, then move the pointer (or drag a finger) to travel across the print.
  - Arrow keys or the buttons move between images, and thumbnails jump to one.
  - Escape closes the viewer and returns focus to the image you opened.
- **Gentle hover.** On devices with a fine pointer, gallery photos lift slightly on hover.

### Keeping people oriented

- **Sizes run S, M, L, XL** on the product page, in the size guide and in "Size and fit". A shared `sortSizes()` in `lib/catalog.ts` does this, and the Shop uses it too.
- **The filtered colour carries over.** Filter the Shop by White, open a card, and the product page opens on White.
- **Desktop gallery is a printed spread.** The photo runs across the top, with the print and the front side by side below. Every frame is 4:5, like the cards.
- **The buy panel now stays pinned** while the gallery scrolls. It wasn't before: its column ended where its content ended.
- **Mobile buy bar.** Title, price, colour and size, plus one button, shown only while the main button is off screen.
  - The button says "Choose a size", which scrolls to the sizes and focuses them, until a size is picked. Then it says "Add to cart".
  - It is solid (no see-through background), and it is hidden from screen readers and the keyboard while off screen.
- **Cart drawer: "The rest of the drop".** The live catalogue's other pieces that are in stock and not in the cart, linking to their pages. There is no quick-add, because a size must be chosen.

### Fixes

- **Baked-in colour labels** are cropped in the gallery, the viewer, the cart and checkout thumbnails, and the drawer row. The front photo had a label too.
  - The four-colour collage (`front-right.webp`) and the labelled colourway views are left out of the gallery, since the colour picker covers colourways.
  - In practice this only affected mock data; the API seed adds only the artwork.
- **Printed-matter corners everywhere.**
  - `--r-panel` changed from 20 to 8 px and `--r-field` from 10 to 6 px.
  - Cart and checkout thumbnails, choices, addresses, toasts, the account nav and the "Enter its world" button now use tokens instead of fixed 12–18 px radii.
- **Cart line at 375 px** pushed its price off the drawer. Quantity and Remove now wrap.
- **Half-width cards** ("The other pieces" on phones) now put the price under the name, so long words no longer collide with it.
- **Shop filters could lose a change.** Picking a size and then a sort straight away dropped the size. React Router's "functional" `setSearchParams` still starts from the last render's params; the Shop now keeps the newest params itself. This bug predates this pass and made an e2e test flaky.
- **Accessibility:**
  - Checkout and order summaries are now `<section>`s, not `<aside>`s nested in `<main>`.
  - The dialog backdrop is hidden from assistive tech; the labelled Close button is the accessible way out.

## Tests

| Check | Result |
| --- | --- |
| TypeScript | passes |
| Unit (vitest) | 116 passed. New: size order, viewer (open, arrows, zoom, Escape), the drawer's "rest of the drop", buy bar hidden from the accessibility tree, and `sortSizes` |
| Mock-mode e2e | 35 passed. New: card morph runs and leaves nothing named, no morph with reduced motion, filtered colour carries over, size order and gallery filtering, viewer with focus return, mobile buy bar through to the drawer row without overflow |
| Real-API e2e (local SQLite) | 6 passed |
| Build and prerender | passes, 13 routes. Entry JS 274.8 kB (was 271), CSS 45.5 kB |
| axe-core | Product page, viewer, cart drawer and checkout at 1440 and 375 px are clean except the `radiogroup` rule, which is deprecated in axe 3.5.6 (the size radios already sit in a fieldset with a legend) |
| Overflow | none at 1440, 768 and 375 px (existing e2e), including the drawer |

**Your header change.** The header now reads "LOG IN" instead of "ACCOUNT / LOG IN"; this came from uncommitted changes that were already in the working tree. The unit test and both e2e suites expected the old label, so they were updated to match. The header, layout and auth-store edits themselves were not touched.

## Not done or still open

- **Morph from the Home orbit and from cart lines.** These links navigate normally. Only Shop cards, the featured plate and related cards morph.
- **The morph has only been watched in Chromium.** Firefox and older Safari without View Transitions fall back to ordinary navigation.
- **Owner items** are unchanged from the previous report:
  - delivery fees in EGP;
  - the contact inbox;
  - About copy;
  - fabric and measurements;
  - photography;
  - email copy.

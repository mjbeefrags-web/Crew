# CREW 2.0 — delivery report

Date: 7 December 2026. Status key used throughout:

- **Implemented**: the code is written.
- **Tested**: covered by an automated test that passes.
- **Browser-verified**: checked by eye in a real browser.
- **Blocked**: needs an owner decision or asset before it can be finished.

Nothing has been committed or deployed. Deployment needs your separate approval.

---

## 1. Creative direction

Three directions were developed internally: A *Event Horizon*, B *Print Studio* and C *Liquid Chrome*. **A was chosen.** The full comparison is in [crew-2-creative-direction.md](crew-2-creative-direction.md).

**Why A.** It is the only direction built on the one thing the owner kept, the black hole, rather than decorating around it. The hole does real work:

- On the home page it lenses the CREW mark.
- On every product page it lenses that piece's own print, in "Enter its world".

The rest of the site stays quiet so the five prints carry the colour.

## 2. Design language

| | |
|---|---|
| **Materials** | Space `#0b0812` with starlight text `#f2ede4` for the shell and browsing. Paper `#efe9de` with ink `#1a1420` for anything you fill in or read closely: checkout, account, cart drawer, size guide, brand story. |
| **One light** | Disk yellow `#fec652`, used only for primary actions, the cart count and focus. On paper, focus is an ink ring with a yellow halo. |
| **Type** | Nutmeg Headline ExtraBold for display, set tight (−0.045em). Nutmeg Book, Regular and Bold for text. Capitals only in the navigation. |
| **World tints** | Each piece has its own: mind-01 `#c9ef68`, 02 `#ff8a3d`, 03 `#f2a0c4`, 04 `#83d6ef`, 05 `#b9a3ff`. They are used for world names, chapter glows and the world button. |
| **Shape** | Pill buttons, 20 px panels, 10 px fields: three radii, each for one kind of thing. |
| **Motion** | No route transitions and no scroll reveals. Motion answers the visitor: the drawer slides, card hover reveals the print, the hole drifts with the pointer. Everything stops under reduced motion. |

## 3–4. Screenshots (desktop 1440×900, mobile 375×812)

All are in [crew-2-screens/](crew-2-screens/), taken against the **real local API**, so prices, stock, cart, orders and account are server data.

| Page | Desktop | Mobile |
|---|---|---|
| Home (first screen) | [01](crew-2-screens/01-home-desktop.png) | [01](crew-2-screens/01-home-mobile.png) |
| Home (full page) | [02](crew-2-screens/02-home-full-desktop.png) | [02](crew-2-screens/02-home-full-mobile.png) |
| Shop | [03](crew-2-screens/03-shop-desktop.png) | [03](crew-2-screens/03-shop-mobile.png) |
| Shop, filtered (from the URL) | [04](crew-2-screens/04-shop-filtered-desktop.png) | [04](crew-2-screens/04-shop-filtered-mobile.png) |
| Product | [05](crew-2-screens/05-product-desktop.png) | [05](crew-2-screens/05-product-mobile.png) |
| Size guide | [06](crew-2-screens/06-size-guide-desktop.png) | [06](crew-2-screens/06-size-guide-mobile.png) |
| Product world (black hole) | [07](crew-2-screens/07-product-world-desktop.png) | not offered on mobile by default |
| Cart drawer | [08](crew-2-screens/08-cart-drawer-desktop.png) | [08](crew-2-screens/08-cart-drawer-mobile.png) |
| Cart page | [09](crew-2-screens/09-cart-desktop.png) | [09](crew-2-screens/09-cart-mobile.png) |
| About | [10](crew-2-screens/10-about-desktop.png) | [10](crew-2-screens/10-about-mobile.png) |
| Contact | [11](crew-2-screens/11-contact-desktop.png) | [11](crew-2-screens/11-contact-mobile.png) |
| Delivery | [12](crew-2-screens/12-delivery-desktop.png) | [12](crew-2-screens/12-delivery-mobile.png) |
| Log in | [13](crew-2-screens/13-login-desktop.png) | [13](crew-2-screens/13-login-mobile.png) |
| 404 | [14](crew-2-screens/14-not-found-desktop.png) | [14](crew-2-screens/14-not-found-mobile.png) |
| Checkout validation | [15](crew-2-screens/15-checkout-validation-desktop.png) | [15](crew-2-screens/15-checkout-validation-mobile.png) |
| Order confirmation | [16](crew-2-screens/16-order-confirmation-desktop.png) | [16](crew-2-screens/16-order-confirmation-mobile.png) |
| Account | [17](crew-2-screens/17-account-desktop.png) | [17](crew-2-screens/17-account-mobile.png) |
| Addresses | [18](crew-2-screens/18-account-addresses-desktop.png) | [18](crew-2-screens/18-account-addresses-mobile.png) |
| Mobile menu | — | [19](crew-2-screens/19-mobile-menu-mobile.png) |

## 5. Architecture changes

- **New storefront in `src/crew/`**, kept separate from the legacy code:
  - `shell/`: layout, header, footer, cart drawer, cart lines and totals.
  - `pages/`: Home, Shop, Product, World, Commerce, Account, Content.
  - `ui/`: Dialog, Price, ProductCard.
  - `horizon/`: the black hole.
  - `lib/`: catalogue hooks, money, delivery, facts.
  - `data/editorial.ts`: titles, worlds, artwork, tints and the per-colour photos.
  - `routes/`: the legacy redirect map and the admin island.
- **One shared product source.** Home, Shop, Product, cart and checkout all read the same TanStack Query keys (`["crew","products",…]`). Editorial data supplies only what the API does not have (artwork, world names, tints, photos). Prices and stock always come from the API.
- **Global legacy CSS removed from the entry.** `main.tsx` no longer imports seven old stylesheets.
  - The new storefront ships one 30 kB stylesheet (7.4 kB gzipped).
  - The owner console (`/admin`) runs in its old shell as a lazy island (`routes/LegacyAdmin.tsx`), which brings its own 291 kB stylesheet. Leaving the console reloads the page once so those styles never reach the storefront.
- **No three.js on the storefront.** The black hole is a single fragment shader with a 2D-canvas fallback; the three.js chunk is no longer requested.
- **Analytics preserved.** The owner console's data still arrives from the new site through the same `trackEvent` calls: `page_view`, `heartbeat`, `product_view`, `add_to_bag`, `search`.
- **Backend untouched.** Two frontend type additions only:
  - `OrderLine.name` and `unitPrice`, read from the existing order response.
  - `DemoOrder.serverStatus`, the API's own status string.
- **Prerender** now renders the 13 CREW public pages: `/`, `/shop`, the 5 product pages, `/about`, `/contact`, `/delivery`, `/returns`, `/privacy` and `/terms`.

## 6. Routing changes

**Canonical routes:**

- Pages: `/`, `/shop`, `/shop/:slug`, `/about`, `/contact`, `/cart`, `/checkout`, `/order/:orderId`, `/saved`.
- Auth: `/login`, `/register`, `/forgot-password`, `/auth/callback`.
- Account: `/account`, `/account/profile`, `/account/addresses`, `/account/orders`, `/account/orders/:orderId`.
- Information: `/delivery`, `/returns`, `/privacy`, `/terms`.
- Owner console: `/admin`, `/admin/system`.

**Retired and redirected** (both in the client map `src/crew/routes/legacy.ts` and as edge 301s in `public/_redirects`):

| Old | New |
|---|---|
| every `/v2/*` page | the same page without `/v2` |
| `/products/:slug` | `/shop/:slug` |
| `/new-arrivals` | `/shop?sort=newest` |
| `/search`, `/showroom`, `/lookbook`, `/drops`, `/drops/*`, `/event-horizon`, `/room` | `/shop` |
| `/find-stores`, `/find-stores/*`, `/support`, `/faq` | `/contact` (Find Stores is gone) |
| `/shipping` | `/delivery` |
| `/policies/privacy`, `/policies/terms` | `/privacy`, `/terms` |
| `/wishlist` | `/saved` |
| `/order-confirmation/:id` | `/order/:id` |
| `/concept` | `/about` |
| `/design-system` | `/` |

- Query strings and hashes are carried over, so search terms and OAuth callback codes survive.
- OAuth callbacks are deliberately **not** redirected at the edge, so their one-time code is never dropped.
- Unknown paths get a real 404 page.
- No `/v2` URL is exposed anywhere.

## 7. Reusable components

| Component | What it does |
|---|---|
| `Dialog` | Drawer, sheet, modal and full-screen variants; focus trap, Escape, inert background, focus return. |
| `ProductCard` | Photo with the print revealed on hover, sold-out flag, live colour swatches. |
| `Price` | Formats in the API's currency; shows sale and was-price. |
| `CartLines` + `Totals` | Shared by the drawer, the cart page and checkout; stock-capped quantity. |
| `Horizon` | WebGL, 2D canvas or still frame; any backdrop and tint. |
| `Header`, `Footer`, `CartDrawer`, `CrewLayout` | The site shell. |
| `AddressForm` / `AddressCard`, `SocialSignIn` | Account building blocks. |

## 8. Commerce preserved

All of the following is **implemented** and **tested** against the real API; the browser-verified items are marked.

- **Guest checkout with cash on delivery.** One payment method, `cash-on-delivery`, sent exactly as before. *Browser-verified.*
- **Standard and express delivery** using the backend's fee rules (700 / 1600 minor units, standard free from 10000). `lib/delivery.ts` mirrors `commerce.py`. The confirmation page shows the **server's** totals.
- **Cart sync, optimistic updates and the error rollback path.** These go through the existing `useCommerceStore` and `apiCommerceService`, unchanged. The e2e test checks the server cart after adding.
- **Idempotency keys.** The e2e test asserts the `Idempotency-Key` header on the checkout request.
- **Field-level validation** on checkout, contact, auth and addresses. The first invalid field is focused and errors sit next to the field.
- **Auth**: register, log in, log out, session bootstrap, the OAuth providers list, start and callback exchange.
- **Account**: profile edit, address create, edit, default and remove, order list and order detail, and an owner-console link for admins.
- **Saved pieces (wishlist)**: logged-in users in API mode; "Log in to save" otherwise.
- **SEO and prerendering.** `useSeo` runs on every page. Product pages emit `Product` / `Offer` JSON-LD from **API** stock and price, and the prerendered HTML hydrates.
- **Never invented:**
  - No size is ever preselected.
  - Stock-limited sizes are disabled, and "Only N left" uses API stock.
  - Fabric, care, measurements and returns read as "being confirmed".
  - The contact page publishes no email or phone.
  - All staging and demo language is gone from customer pages.

## 9. Black-hole details

**WebGL** (`horizon/webgl.ts`): one fragment shader, no three.js. It uses:

- point-mass lensing of a backdrop texture;
- a Keplerian accretion disk with 4-octave fbm turbulence;
- relativistic D³ Doppler beaming;
- a photon ring, a lensed far-side halo and ±3% breathing.

**Backdrops:**

- Home: a starfield plus the CREW oval mark.
- Product world: the piece's own print, with the disk tinted in the world colour.

**When each mode runs:**

| Condition | Mode |
|---|---|
| Width ≥ 900 px, fine pointer, no reduced motion | WebGL |
| Narrow screens and touch devices (mobile WebGL off by default) | 2D canvas, ported from the original BlackHoleCanvas physics |
| Reduced motion | One still frame |

**Lifecycle:**

- Pauses off-screen and in hidden tabs, via the shared `startAmbientLoop` budget.
- Handles `webglcontextlost` and `webglcontextrestored`.
- Disposes buffers and textures and calls `WEBGL_lose_context` on unmount.
- Resizes with a 160 ms debounce.
- The World dialog is lazily loaded.

All three modes are **tested** (e2e) and the desktop WebGL and mobile canvas modes are **browser-verified**.

## 10. Asset audit

Contact sheets: [photos](crew-2-screens/asset-contact-sheet-photos.png) and [artwork](crew-2-screens/asset-contact-sheet-art.png). Every image the new site uses:

| Asset | Size | Classification |
|---|---|---|
| New-piece Black photos (mind-01, 03, 05) | 800×736 | **Approved** |
| New-piece White, Deep Red, Chocolate Brown, Petrol Blue (12 files) | ~400×352–370 | **Low-res** (shown at up to 800 px). Chocolate Brown and Petrol Blue for 01, 03 and 05 also show a **cut-off colour label** at the bottom-left; Deep Red and Petrol Blue have a **black strip on the left edge**: **needs cropping**. |
| Life in Scroll and Lost in the Frequency, Black (`*-hoodie.webp`) | 830×830 | **Embedded label** (small "Black" chip) |
| Life in Scroll and Lost in the Frequency, 4 colourways each (`view-a…d`) | 405×405 | **Low-res** and **embedded labels** ("White", "Deep Red" and so on, large chips) |
| `front-left.webp` (front, chest mark) | 850×830 | **Embedded label** ("Black"); front exists in **Black only**, other colours **missing** |
| `front-right.webp` | 850×830 | A **four-colour collage** with labels, not a product photo. **Removed** from the gallery. |
| Five back-print artworks | 664–674 × 902–940 | **Watermark** (faint tiled "CREWWW") and **low-res** for full-screen use. *Time Doesn't Exist Here* has a **black bar at the bottom** and *Unfinished Evolution* a **hairline at the top**: **needs cropping**. |
| Artwork thumbnails | 420×562–595 | Approved for the hero tiles; inherit the watermark |
| `crew-logo-white.png` | 800×473 | **Approved** |
| Print close-ups | — | **Missing** (none exist) |

No colour correction issues were found: the colourways read true to their names. No stock photography is used.

**Replacement checklist** (for the photographer or designer):

1. **Back view per colour**: 25 photos, 5 pieces × 5 colours, at least 1600 px on the long edge, same hanger, wall and light as the current Black set, no text or labels in the frame.
2. **Front view per colour**, chest mark visible: 25 photos, same spec.
3. **Print close-ups**: 2–3 per piece at about 1:1 detail of the DTG print.
4. **Master artwork** for each print, unwatermarked, at least 2000 px tall, trimmed with no bars or edge lines.
5. Optional on-body shots for the About page.

## 11. Performance before and after

**Bundles** (production build, previous commit `dea5157` vs now):

| | Before | After |
|---|---|---|
| Entry CSS | 414 kB (84.6 kB gz) | **30 kB (7.4 kB gz)** |
| Entry JS | 495 kB (151 kB gz) | **271 kB (85.7 kB gz)** |
| three.js chunk | 589 kB (148 kB gz) on immersive routes | **none** |
| Largest route chunk | ShowroomPage 47 kB | Product 11 kB |

**Page metrics** come from `perf/crew-vitals.mjs`: prerendered build on a local static server, headless Chromium. Mobile is throttled to 4× CPU, about 1.6 Mbps and 150 ms RTT. Results are in `perf/results/crew-vitals-*.json`. Long tasks (time over 50 ms) are a proxy for TBT. Click-to-paint is the time from a click on the cart button to the next paint, a proxy for INP.

| Page and profile | FCP before → after | LCP before → after | CLS before → after | Long tasks before → after |
|---|---|---|---|---|
| Home, desktop | 1380 → 528 ms | 1380 → 660 ms | 0 → 0.007 | 333 → 283 ms¹ |
| Shop, desktop | 736 → 160 ms | 736 → 260 ms | 0 → 0.000 | 76 → 36 ms |
| Product, desktop | 128 → 100 ms | 772 → 100 ms | **0.954 → 0.000** | 181 → 0 ms |
| Home, tablet | 456 → 68 ms | 960 → 68 ms | 0 → 0 | 195 → 0 ms |
| Home, mobile (throttled) | 6680 → **1532** ms | 8244 → **1532** ms | 0.287 → 0.001 | 170 → 14 ms |
| Shop, mobile (throttled) | 6420 → 1428 ms | 9416 → 4856 ms | 0.009 → 0.000 | 229 → 16 ms |
| Product, mobile (throttled) | 6688 → 1752 ms | 10988 → 5712 ms | **1.0 → 0.000** | 349 → 12 ms |

¹ This is shader compilation on software WebGL (SwiftShader) in headless Chromium. A real GPU compiles it much faster.

Click-to-paint is 5–42 ms everywhere after the rebuild. The old build has no cart button with that selector, so there is no before figure.

- **Remaining gap.** Throttled-mobile LCP on Shop and Product (~5 s) is the product photo, which can only be requested after the API answers.
  - Fix 1: replace the 400 px photos with properly sized AVIF/WebP and `srcset`. This depends on the new photography.
  - Fix 2: server-render the first product images.
- **Caveat.** These are local lab numbers, not field data. Re-measure on the staging host before launch.

## 12. Test results

| Suite | Result |
|---|---|
| TypeScript (`npm run typecheck`) | **pass** |
| Unit and integration (`npm test`, vitest) | **105 / 105 pass**, 15 files: 38 new CREW tests (redirect map, money, delivery parity with the backend, editorial data, unconfirmed facts) plus a rewritten `App.test.tsx` (navigation, home, 404, redirects, shop empty state, PDP no size preselect and add to cart, checkout validation) |
| Production build and prerender | **pass**, 13 pages |
| E2E, **API mode** (`npx playwright test -c playwright.api.config.ts`) against a local backend (SQLite, migrated and seeded) | **5 / 5 pass**: full guest journey Home → Shop → Product → Size → Add → Cart (server cart checked) → Checkout (validation, express, idempotency key) → Confirmation; register → profile → address → signed-in order in account → log out → log in; wrong password; contact POST; legacy OAuth callback |
| E2E, mock mode (`npx playwright test`) | **28 / 28 pass**, and 84 / 84 over three repeats: 12 redirects plus 404, navigation, mobile menu focus, URL-persisted filters, black hole in WebGL / canvas / still frame, product world focus, size guide honesty, contact validation, no horizontal overflow on 8 pages at 1440, 768 and 375, owner console (3 tests) |
| ESLint | **could not run**: `typescript-eslint` does not support TypeScript 7.0 yet. This predates the rebuild. |

The 15 old e2e specs (showroom, drops, immersive, v2-world and others) tested retired pages and were removed; `admin.spec.ts` was kept and passes. The e2e runs found two bugs, both fixed:

- The backend requires an address name, so the field is now required in the form.
- Two quick shop-filter changes could drop one filter from the URL. Filters now build on the latest URL.

## 13. Blockers (owner input needed)

1. **Prices in EGP.** The backend stores `price_minor=8800` with `currency="USD"`. The site formats whatever currency the API returns, so it shows **US$88** today. No exchange rate was invented. To show EGP, the owner must set authoritative EGP prices **and** EGP delivery fees in the backend: the fee rules 700, 1600 and 10000 are currency-less minor units, today read as USD.
2. **Brand story.** The About page states only verified facts. Supply the story and it drops into `AboutPage`.
3. **Fabric, care and size measurements.** Unconfirmed, so not published. `lib/facts.ts` has the slots; the size guide renders a table as soon as measurements are filled in.
4. **Returns, privacy and terms.** No approved policies were supplied.
   - Returns and Terms say "being finalised".
   - Privacy describes only what the code actually stores.
   - Legal review is needed before launch.
5. **Contact details.** None were published. Add the support email and phone when confirmed.
6. **Email provider.** Not connected, so:
   - Contact messages are stored on the server but not emailed to an inbox.
   - The newsletter is stored only.
   - Password reset is not possible (there is no reset endpoint), and the page says so honestly.
7. **Phone number at checkout.** The backend shipping schema has no phone field. For cash on delivery, couriers usually need one. Adding it is a backend change, which is not authorised here.
8. **Photography.** See the replacement checklist in section 10.
9. **Delivery times.** Not supplied, so not shown.

## 14. Files changed

- **New**
  - Storefront code: `src/crew/**` (29 files, including `crew.css` and `crew.test.ts`).
  - Edge redirects: `public/_redirects`.
  - E2E: `e2e/crew-site.spec.ts`, `e2e/crew-journey.api.spec.ts`, `playwright.api.config.ts`.
  - Tooling: `perf/crew-vitals.mjs`, `perf/crew-screens.mjs`.
  - Documents: `docs/crew-2-creative-direction.md`, this report, `docs/crew-2-screens/` (36 screenshots and 2 contact sheets).
- **Modified**
  - `src/app/App.tsx`: new route table.
  - `src/main.tsx`: legacy CSS removed.
  - `index.html`: meta, theme colour and font preload.
  - `scripts/prerender.mjs`: CREW routes.
  - `src/domain/commerce.ts`: `OrderLine`, `serverStatus`.
  - `src/services/apiCommerceService.ts`: order line name, price and status mapping.
  - `src/app/App.test.tsx`: rewritten.
  - `playwright.config.ts`: ignores API specs; sets BUILD_TARGET.
- **Removed**: 15 e2e specs for retired pages.
- **Not touched**: backend, database, payment logic, prices, environment variables. `!deploy.ps1` had uncommitted changes before this work began and was not modified.

Legacy page and component files (`src/pages/V2*`, the showroom, drops and so on) are no longer routed or bundled for the storefront. Most are still imported by the owner console's shell, so deleting them is a separate clean-up.

## 15. Readiness

- **Ready for owner review on a staging deploy.** All pages are implemented, the commerce journey passes end to end against the real API, and all tests and the production build pass.
- **Not ready for production launch** until:
  - EGP prices exist in the backend (blocker 1);
  - policies are approved (blocker 4);
  - the phone-at-checkout question is decided (blocker 7);
  - replacement photography arrives (blocker 8).

Deployment has not been done and needs your explicit approval.

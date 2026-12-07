# CREW 2.0: Shop, About and Contact redesign, plus pricing, phone and password reset

Date: 2026-12-07. Nothing in this round is committed, pushed or deployed.

Screenshots: `docs/crew-2-screens/redesign/` (real API, local SQLite database).

## 0. Owner instructions this round

| Instruction | Done |
| --- | --- |
| Price is 1000 EGP | The seed sets `price_minor = 100000` and `currency = "EGP"` on all five pieces. Re-running `python -m app.seed` updates existing products and variants. Production data was not touched. |
| Approved | The existing policy, about and "being finalised" text is kept as written. |
| Phone number in checkout and the database | New `orders.phone` column (Alembic `b5d7e9f1a3c2`). Checkout asks for it, validates it and stores it. It is returned in order responses, including to the admin. |
| Password reset via Gmail | New reset-token table (Alembic `c6e8f0a2b4d1`), two endpoints, an SMTP email provider and two pages. See section 11 for the Gmail setup. |

## 1. Skills used

These were read in this round and applied:

- **audit-suite:make-interfaces-feel-better.** Read the main skill and `surfaces.md`. Applied:
  - concentric and near-square radii for plates;
  - `tabular-nums` on prices, counts and the message counter;
  - `text-wrap: balance` and `pretty`;
  - scale-on-press for buttons;
  - no `transition: all`;
  - hover effects only on hover-capable devices;
  - hit areas of 40–44 px or more.
- **audit-suite:emil-design-engineering.** Read the main skill, `marketing.md` and `forms-controls.md`. Applied:
  - no scroll-triggered fade-ups;
  - motion only in answer to a person's action (filter panel, artwork crossfade, press);
  - ease-out and 150–250 ms timings;
  - touch-first behaviour, with the artwork-on-hover hidden on touch screens;
  - inline errors with focus on the first error.
- **audit-suite:web-design-guidelines.** Fetched the current Vercel Web Interface Guidelines and checked the three pages against them. Applied:
  - labelled controls;
  - `autocomplete`, `spellCheck={false}` and `inputmode` on fields;
  - `…` in loading text and placeholders;
  - filters, search and sort kept in the URL;
  - `aria-live` on the result count;
  - focus moved to the success heading after sending;
  - no zoom blocking;
  - explicit image dimensions.
- **frontend-design.** Read earlier in this session; its rules shaped the copy and structure:
  - no all-caps eyebrow labels;
  - no middle-dot meta strings;
  - one bold element per page;
  - numbering only where the content is a real sequence. The About index uses the drop's own Mind 01–05 numbering.

Not used this round:

- **ui-ux-pro-max** was read earlier in the session for the full rebuild. Its search tool was not re-run for this pass.
- **web-animation-design** and **audit-as-a11y-eng** were not invoked. Accessibility was checked directly with axe-core instead (section 8).

## 2. Direction

Three directions were considered.

1. **Gallery wall.** Every piece gets a full-width exhibition row: photo, print and words. It is beautiful at five pieces but stops scaling once the catalogue grows, and filtering a gallery makes little sense.
2. **Printed matter (chosen).** Each piece is treated as a print plate in a catalogue:
   - an asymmetric featured plate leads;
   - the rest run in two columns, the second set lower, like turning pages;
   - searching or filtering switches to an even grid that is quick to scan.
3. **Contact sheet.** A dense photographic grid with minimal text and hover swaps. It is elegant but flattens hierarchy, and the 400 px colourway photos would show their softness.

**Why direction 2:**

- It makes the photographs and prints the heroes without depending on a large catalogue.
- It degrades cleanly into a utilitarian grid when the shopper is hunting.
- It reuses the Event Horizon materials (space, paper, disk yellow) without adding a dependency.
- The black hole stays an identity mark: it opens the About page and the Home hero, rather than decorating every surface.

## 3. Pages and components

**Shop** (`src/crew/pages/Shop.tsx`):

- an editorial intro;
- one quiet bar with search, a Filter disclosure and Sort;
- a filter panel with colour, size and availability;
- a result count and removable tokens, with Clear all;
- `FeaturePlate` (photo, world, the line printed on the garment, price, swatches, call to action, print plate);
- `.plates` for the staggered run, and `.grid` for search and filter results;
- skeleton, error and empty states.

**Product card** (`src/crew/ui/ProductCard.tsx`):

- 4:5 plates with nearly square corners;
- name and price on one line;
- the print crossfades in on hover;
- the photo follows the filtered colour.

**About** (`src/crew/pages/Content.tsx`, `AboutPage`), in five movements:

1. the statement over the black-hole mark;
2. the print beside "The print is the piece";
3. an index of the five worlds;
4. ordering on paper;
5. a closing invitation into Shop.

**Contact** (`ContactPage`):

- On the left, what to expect: replies by email, where to find an order reference, and the policy links.
- On the right, the form on paper:
  - topic as a radio group: An order, Sizing, Returns or exchanges, Collaborations, Something else;
  - the order reference appears only for order and returns topics;
  - a message counter;
  - sending, success and error states.

**Checkout:** a required Phone field (`type="tel"`, `autocomplete="tel"`) with a hint. Signed-in customers get it prefilled from their profile.

**Accounts:**

- `/forgot-password` now requests a real reset email.
- New `/reset-password` page.

**Design tokens added to `crew.css`:**

- `--r-plate: 4px` for photographs and plates;
- type scale `--t-hero`, `--t-1`, `--t-2`.

Spacing follows the existing `--gutter`, with 8, 12, 16, 24, 32, 48 and 72 px steps. Breakpoints are 560, 720, 900 and 1200 px.

## 4. Decisions

- **Black photos lead every card and the featured plate.** They are the only photographs at about 800 px; the other colourways are about 400 px. Filtering by a colour shows that colour instead.
- **The baked-in labels are cropped.** The older mind-02 and mind-04 photos carry a colour label in the corner; those frames are scaled 1.12× from the top. Replacement photography removes the need.
- **Artwork plates are cropped to 664:900 from the top**, which hides a dark strip baked into the bottom of some files.
- **The featured piece is the first item of the API's "featured" order.** Nothing is hardcoded.
- **The filter panel stays closed by default** and opens by itself when a shared link arrives with filters set.
- **Owner-only About content lives in `src/crew/data/about.ts`.** Its sections (story, making, belief) are `null` and render nothing until filled.
- **The phone is optional in the API but required in the storefront.** Older clients keep working; every order from the new checkout carries a number. Making it mandatory server-side is a one-line change in `ShippingIn`.

## 5. Functionality preserved

All of these are unchanged and covered by the suites:

- API contracts (additive only: `phone` on shipping and orders, and new reset endpoints);
- auth, OAuth and refresh;
- cart sync and idempotent checkout;
- cash on delivery;
- stock;
- analytics (page_view, search, product_view, add_to_bag);
- the legacy redirects;
- the black hole in its WebGL, 2D and still modes;
- SEO and prerender (13 routes).

## 6. New interactions

- The Filter disclosure, with an active count.
- Removable filter tokens.
- A search clear button.
- Artwork crossfade on hover (fine pointers only).
- Press feedback (scale 0.97) on buttons.
- Topic radio chips, with arrow-key navigation.
- The order-reference field appears only for order topics.
- The live character count.
- Focus moves to the "Message sent" heading after sending.

## 7. Responsive verification

- No horizontal overflow at 1440, 768 and 375 px on any page; this is checked automatically in e2e.
- A 768 px overflow in the featured copy was found by the test and fixed.
- Mobile:
  - one-column plates;
  - search full width;
  - filter chips scroll sideways;
  - Contact stacks the intro above the form;
  - the send button goes full width.

## 8. Tests and build

| Check | Result |
| --- | --- |
| TypeScript | passes |
| Unit (vitest) | 111 passed. New: featured layout, filter panel and tokens, About honesty, Contact topics and validation, checkout phone, phone rule. |
| Mock-mode e2e | 29 passed |
| Real-API e2e (local backend, SQLite) | 6 passed. New: phone in the checkout request, 1,000 / 1,016 EGP totals, password-reset request and bad-token handling. |
| Backend pytest | 128 passed, 6 skipped. New: 18 tests for the phone column, the reset flow (single use, expiry, newest link only, sessions revoked) and the SMTP provider. |
| Ruff | clean |
| Alembic | upgrade, downgrade and upgrade clean; `alembic check` reports no drift |
| axe-core (WCAG 2.1 AA and best practice) | clean on /shop (panel open), /shop filtered, /about, /contact, /forgot-password, /reset-password and /checkout, at 1440 and 375 px |
| Build and prerender | passes. Entry JS is 271 kB, as before; CSS is 41 kB. |

The full reset flow was also run by hand against the local server: request, link, new password set, old password refused, new password accepted.

ESLint still cannot run: `typescript-eslint` does not support TS 7. This predates the redesign.

**Vitals** (`perf/results/crew-vitals-redesign.json`):

- Desktop LCP: Shop 164 ms, About 60 ms, Contact 48 ms.
- Throttled mobile LCP: Shop 5.4 s (unchanged; limited by the client-rendered photo request), About 2.2 s, Contact 2.2 s.
- CLS ≤ 0.014 everywhere.

## 9. Screenshots

In `docs/crew-2-screens/redesign/`:

- `shop-desktop.png`, `shop-mobile.png`;
- `shop-filtered-desktop.png`, `shop-filtered-mobile.png`;
- `about-desktop.png`, `about-mobile.png`;
- `contact-desktop.png`, `contact-mobile.png`;
- `checkout-phone-desktop.png`, `checkout-phone-mobile.png`;
- `forgot-password-desktop.png`, `reset-password-mobile.png`.

## 10. Blockers and owner content

1. **Delivery fees in EGP.** The backend fees are minor units with no currency: standard 700, express 1600, free standard from 10000. In EGP they read as standard EGP 7, express EGP 16, and free standard from EGP 100. At 1000 EGP every order gets free standard delivery and express costs 16 EGP. These are the "existing backend values" you chose, so they were not changed. Please confirm or give new fees.
2. **Contact messages have no inbox.** They are saved to the `contact_messages` table, but there is no admin screen and no email notification, so today you can read them only in the database.
3. **Owner content for About** (`src/crew/data/about.ts`): the story and who is behind CREW; how the pieces are made; what CREW stands for. All are empty until you supply approved text.
4. **Unchanged from before:**
   - fabric and measurements;
   - care;
   - returns window;
   - public contact email and phone (`src/crew/lib/facts.ts`);
   - replacement photography (400 px colourways, baked-in labels, watermarked art with "CREWWW").
5. **Order confirmation, newsletter and contact emails** have no written copy. In SMTP mode they are recorded but not sent; only password reset mail is sent.
6. **The seed specification text** still says "Heavyweight cotton fleece" in the API's `specifications` field. The storefront never shows it (fabric is unconfirmed), but the API exposes it. Remove or confirm it.

## 11. Gmail for password reset: setup (owner action)

Credentials are never in the repository. Set them only in the host's secret settings.

1. On the Gmail account that will send mail, turn on 2-Step Verification.
2. Create an app password at https://myaccount.google.com/apppasswords.
3. Set these environment variables on the API host:
   - `EMAIL_MODE=smtp`
   - `SMTP_HOST=smtp.gmail.com`
   - `SMTP_PORT=587`
   - `SMTP_USERNAME=<the Gmail address>`
   - `SMTP_PASSWORD=<the 16-character app password>`
   - optional: `EMAIL_FROM`, `EMAIL_FROM_NAME=CREW`, `PASSWORD_RESET_MINUTES=60`
4. Make sure `OAUTH_SUCCESS_ORIGIN` (or the first `FRONTEND_ORIGINS` entry) is the public shop address, because reset links are built from it.
5. Run `alembic upgrade head` (Compose already does) so the two new migrations apply, then `python -m app.seed` to set 1000 EGP.

The API refuses to start in SMTP mode without the username and password. In `console` mode nothing is sent; in local development only, the reset link is logged so the flow can be tested.

How reset behaves:

- A request always answers 202, whether or not the address has an account. The email is sent after the response, so timing doesn't reveal accounts either.
- Links expire after 60 minutes, work once, and only the newest link works.
- Only a SHA-256 digest of each token is stored.
- Setting a new password signs the account out everywhere.
- Requests are rate-limited with the existing sign-in throttle.

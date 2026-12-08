# CREW 2.0: journey pass (navbar sign-in state, wayfinding, buying)

Date: 2026-12-08. Nothing is committed, pushed or deployed. The audit is in `reviews/audit-as-ux-eng.md`. Screenshots (real API on a local SQLite database) are in `docs/crew-2-screens/audit/` and `docs/crew-2-screens/journey/`.

Skills read and applied:

- `audit-as-ux-eng`: the journey audit;
- `systematic-debugging`: the navbar fix;
- `web-animation-design`, `emil-design-engineering` and `make-interfaces-feel-better`: the count bump, steps and disclosure;
- `web-design-guidelines`, `ui-ux-pro-max` and `frontend-design`: wayfinding and copy rules.

## 1. Navbar: "LOG IN" or "ACCOUNT"

**Result:**

- Signed out, the header shows **LOG IN**, linking to `/login`.
- Signed in, it shows **ACCOUNT**, linking to `/account`.
- This was checked after signing in, after signing out, and after a page refresh in each state, both against the real API and in the preview (mock) build.

**Root causes, both reproduced before fixing:**

1. **The preview build never told the header.** In mock mode, signing in was stored in localStorage inside the Account page only. The header reads the auth store, so it stayed on "LOG IN".
2. **The header flashed "LOG IN" on refresh.** It rendered before the session restore finished, then switched to "ACCOUNT".

**Fix:**

- **One source of truth.** The auth store now holds the session in both modes.
  - The new `src/crew/lib/previewSession.ts` has three functions: `startPreviewSession`, `endPreviewSession` and `restorePreviewSession`. The Account page and the layout's bootstrap call them.
  - Nothing else duplicates the auth logic, and API mode is unchanged.
- **No flash.** The account item stays invisible and out of the tab order until the store says the session is known (`initialized`). The Account page shows "Checking your session…" until then.
- **Your existing work is kept:** the uncommitted header label "LOG IN", `useShallow`, and the auth store's `initialized`/`setInitialized`.

## 2. Audit summary

Browsing (Home, Shop, product, About, Contact) was already strong. The weak half was buying and the account state:

- the header stopped saying where you are;
- there was no sense of progress;
- on phones the total was hidden at the bottom of a 3,300 px checkout;
- the confirmation ended without saying what happens next.

Full table in `reviews/audit-as-ux-eng.md`, verdict "approve with changes".

## 3. What changed

### Always know where you are

- **Header "you are here".** It now marks the current section on the remaining pages:
  - Cart is marked on `/cart` and `/checkout`;
  - the account item is marked on login, register, password reset, account, saved and the auth callback;
  - the marker is the same underline as the main nav, plus `aria-current="page"`.
- **Checkout steps: Cart, Details, Placed** (`src/crew/ui/Steps.tsx`).
  - They show on the cart, checkout and order pages.
  - Done steps show a check and link back, except once the order is placed.
  - The current step carries `aria-current="step"`.
- **"Back to cart"** sits next to the checkout title.

### Feedback that answers the shopper

- **The cart count bumps** when it rises:
  - scale 1.3, then back, over 320 ms, ease-out, transform only;
  - turned off for reduced motion.
- **Order confirmation:**
  - a short reference (the first 8 characters) with the full reference beneath it;
  - a **Copy reference** button that changes to "Copied" and announces it to screen readers.
- **"What happens next".** Three steps, using only confirmed facts:
  1. keep your reference;
  2. the courier calls before delivery, so keep the phone given at checkout close (the order's phone is shown when the API returns it);
  3. pay the total in cash when the order arrives.

### No dead ends

- **Empty cart** shows the drop right there (five pieces) and a link to the shop.
- **Filled cart** shows "The rest of the drop" under the lines, the same component as the drawer.
- **Mobile checkout:** an "Order summary" disclosure at the top shows the piece count and total. It opens to show the lines and totals, and appears only below 900 px.

### Plumbing

- `DemoOrder.phone` was added. The API mapping passes the order's phone through (display only; the order logic is unchanged).
- A contrast fix inside the order-summary disclosure.

## 4. Verification

| Check | Result |
| --- | --- |
| TypeScript | passes |
| Unit (vitest) | 123 passed. New tests: navbar sign-in and sign-out, refresh restore, hidden before the session is known; cart steps and header current state; empty cart suggestions; checkout step 2 with the disclosure and back link; register marking the account item |
| Mock-mode e2e | 36 passed. New: the buying journey (count bump, steps, order summary, three next steps, Copy writes the order id to the clipboard) |
| Real-API e2e (local SQLite) | 6 passed. Now also: ACCOUNT survives a reload and links to `/account`; the next steps show the phone given at checkout |
| Build and prerender | passes, 13 routes. Entry JS 268.1 kB |
| axe-core | Journey pages at 1440 and 375 px are clean, except the deprecated `radiogroup` rule in axe 3.5.6 |
| Overflow | none at 1440, 768 and 375 px |

The local backend and its SQLite file were removed after testing. The production database was not touched.

## 5. Not done or still open

- **Home is unchanged.** Its five chapters share one layout (about 6,800 px on desktop). You simplified Home last round, so it was left as you approved it.
- **Confirmation lines have no thumbnails.**
- **The card morph has only been watched in Chromium.** The Home orbit and cart-line links navigate without the morph.
- **Owner items, unchanged:**
  - delivery fees: they are stored without a currency, so in EGP checkout shows 7 / 16 / free from 100;
  - the contact inbox;
  - About copy;
  - fabric and measurements;
  - photography;
  - email copy (no order confirmation email is sent yet, so "What happens next" doesn't promise one).

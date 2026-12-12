# CREW: logo, worlds, courier, alerts and the owners' AI (10 Dec 2026, evening)

What was built in this pass, how each part works, and what the three owners
can do from the admin site without touching code.

## 1. The logo's black hole

- A small black hole now sits around the star in the badge, in the header and
  the footer (`.logo-hole`, `src/crew/crew.css`).
- Its accretion ring turns slowly and **breathes**: it swells and shrinks every
  4.2 s while its colour drifts between the brand gold, violet and pink.
- **Opposite in each colour:** the centre uses difference blending, so it is
  always the inverse of what is behind it: dark over the light star, light over
  dark ground. If a light theme is added later, it flips by itself.
- Reduced motion: it stays still.
- **Open:** the two reference pictures for the colours never arrived. The
  colours are the brand gold plus violet and pink for now. Send the pictures
  and only the three colour stops in `.logo-hole` change.

## 2. "Enter its world" (the product page)

- **The transition was missing there.** The world used to pop open as a plain
  dialog. Now the page's pieces tremble and fall into a hole at the button,
  using the same maths as page changes (`pullPieces`, now shared in
  `src/crew/lib/pullIn.ts`). The world then opens out of that same point (an
  iris from the button, `world-open` in `product.css`). Closing puts every
  piece back.
- The world's code starts loading when the pointer comes near the button, so
  the opening doesn't wait on the network.
- **A live sky over the print** (`src/crew/ui/WorldSky.tsx`):
  - five planets on tilted orbits round the hole, dimmer and smaller on the far
    side, so they read as passing behind it
  - 220 drifting, twinkling stars
  - shooting stars and meteors that bend toward the hole as they fall
  - two aurora ribbons of colour-shifting light
  - a faint ring in the piece's own colour
- It's drawn on a canvas at 2x pixel density at most, pauses when the tab is
  hidden, and is a single still frame under reduced motion.
- **About "generate pictures":** no image-generation key is set up in this
  project, so the sky is drawn live in code instead of from generated images.
  That also means it moves, which pictures wouldn't. Where generated art would
  help is covered in the next-steps file.

## 3. Backend: courier, alerts, monthly numbers, own AI

The backend already had more than the request assumed:
- FastAPI, Pydantic, SQLAlchemy and Alembic migrations on Neon Postgres
- Redis caching, permission-based admin roles and an audit log
- live visitors (`/api/v1/analytics/admin/live`, from browser heartbeats)
- daily revenue with a 7-day average
- an advisor that searches the playbook (RAG)

This pass adds:

| Part | Files | What it does |
|---|---|---|
| Courier tracking on orders | `alembic/versions/d9e1f3a5b7c9_order_courier_tracking.py`, `models.py`, `schemas.py` | Two new columns, `courier_tracking` and `courier_state`. The migration is reversible and was tested both ways. |
| Bosta hand-over | `app/integrations/bosta.py` | Each new order goes to Bosta right after checkout answers the customer, so Bosta being slow or down never blocks an order. If it fails, Discord says so and the delivery is created by hand. Off until `BOSTA_API_KEY` is set. |
| Bosta live updates | `app/api/webhooks.py`, `POST /api/v1/webhooks/bosta` | Checks Bosta's secret header in constant time. Orders only move **forward**: out for delivery becomes `shipped`, delivered becomes `delivered`, and the customer gets the usual email. Returns, failed attempts and anything else are recorded and posted to Discord for a person to decide. Stock and payments are never touched from here. |
| Discord | `app/integrations/discord.py` | A note for every new order and every courier problem. Never raises, never delays a request, never pings @everyone. Off until `DISCORD_WEBHOOK_URL` is set. |
| Daily report | `app/daily_report.py` | Yesterday's, this week's and this month's orders and revenue, plus pieces running low, posted to Discord. |
| Month by month | `analytics/metrics.py` (`months`), admin `BusinessMetrics` | Paid revenue and orders per calendar month, as a bar list in the admin dashboard. |
| Each admin's own AI | `/admin/ai/advise` (`api_url`, `api_key`, `model`), `AiAdvisor.tsx` | Any OpenAI-compatible model: OpenAI, Groq, OpenRouter, or Ollama on your own machine. The key stays in that admin's browser and the server never stores it. The address must be https (plain localhost is allowed only in local development). |
| Owner accounts | `app/crew_admins.py` | Creates youssef, mohamed and islam as **owners**, and switches off and demotes the old admin (kept for the audit trail). |
| Uptime watch | `.github/workflows/uptime.yml` | Every ~5 minutes, checks the storefront and API (3 tries each). Posts to Discord **once** when either goes down, with rollback steps, and once when it's back. Also posts the daily report at 08:00 Cairo. |

**Bosta, before switching it on:** the delivery fields and state codes come
from Bosta's public API docs as I understand them. They're marked "VERIFY
BEFORE GOING LIVE" at the top of `bosta.py`. Check them against the docs in
your Bosta account. The code turns them into status steps in one function
(`next_status`), which has tests.

**Tests:**
- 6 new tests in `tests/test_courier_and_alerts.py`:
  - courier states only move forward
  - Bosta is off without a key
  - Discord is silent without a URL
  - unknown webhook senders are refused
  - a tracked order moves to shipped, and a return doesn't move it
  - an admin's AI address must be https
- Whole backend: 144 passed, 6 skipped. Ruff is clean.

## 4. The three owners: setting up and running the business with no code

### Setting up (once, by one of you, on your own computer)

1. Create a Discord channel webhook: channel settings, Integrations, Webhooks,
   New, Copy URL.
2. In Railway (the API service, Variables), add:
   - `DISCORD_WEBHOOK_URL`
   - and, once the Bosta account is ready, `BOSTA_API_KEY` and
     `BOSTA_WEBHOOK_SECRET` (make up a long secret).
3. In GitHub (repository Settings, Secrets and variables, Actions), add
   `DISCORD_WEBHOOK_URL`. For the daily numbers, also add `DATABASE_URL`; a
   read-only Neon role is enough.
4. In Bosta's dashboard, point the webhook at
   `https://crewww-api-production.up.railway.app/api/v1/webhooks/bosta` and set
   its Authorization header to the same secret.
5. Create the owner accounts. You type each password at a hidden prompt, and
   nothing is stored anywhere else:

   ```
   cd backend
   set DATABASE_URL=<the production Neon URL>
   python -m app.crew_admins --youssef <email> --mohamed <email> --islam <email> --retire <old admin email>
   ```

   **This was not run.** It changes the live database, so it waits for you.

### What each owner can do in the admin site

All three are **owners**: full access, every action recorded in the audit log
with who did it and when.

| You want to… | Where |
|---|---|
| See how many people are on the site right now, and what they're looking at | Dashboard, live panel |
| See revenue per day (with 7-day average), per month, by piece, size and colour | Dashboard, business metrics |
| See margin, average order, repeat customers, lifetime value, stock cover | Dashboard, business metrics (formulas shown next to each number) |
| Find an order by status, email, phone or date; confirm, ship, deliver or cancel it | Orders |
| Mark cash as collected | Orders, the order |
| Add a drop: new piece, photos, sizes, stock; archive old pieces | Products |
| Block a customer, or change someone's role | Customers |
| See who changed what | Audit log |
| Ask "what should we do next?" | AI advisor (built-in playbook, or your own model under "Your model") |

Courier steps happen by themselves once Bosta is on. Each new order, problem
and outage arrives in Discord, plus the daily numbers.

## 5. What was not done, and why

- **Deleting the old admin and creating the three accounts:** prepared as a
  script, not run. It changes production data and the passwords are yours to
  type.
- **"Never offline" and "a million users for free":** no free setup can
  promise either. The next-steps file explains what the free tiers carry,
  where they stop, and the cheapest way past each limit.
- **Logo colours from your pictures:** waiting for the pictures.
- **Generated art for the worlds:** drawn live in code instead (see section 2).
- **Courier number in the admin order list:** the API returns it; showing it
  in the list is a next step.
- **Site-wide polish for awards:** the logo and the worlds got it this pass.
  The rest is laid out as a plan in the next-steps file.

## 6. Checks run

- **Frontend:** typecheck clean, ESLint clean, Prettier clean, CSS design-system
  check clean, 137 unit tests passed.
- **Backend:** 144 passed, 6 skipped. Ruff check and format clean. Migration
  tested up, down and up again.
- **In the browser:**
  - the logo's black hole is animating
  - "Enter its world": the page is pulled into the button, the world opens out
    of it, and the sky moves
  - "Close world" brings every piece back

---

# Second pass (11 Dec 2026): the next steps, built

Items taken from `docs/crew-next.md` that needed nothing from the owners.

## Website

- **Cart: pieces orbit in and fall out, with Undo** (`shell/CartLines.tsx`).
  The piece you just added swings into the cart on a short orbit, including
  when the drawer opens with it. Removing a piece pulls it into a hole, using
  the same maths as page changes. A note then says it's out of your cart, with
  **Undo** for 7 seconds. Undo brings it back, orbiting in again. Everything
  is still under reduced motion.
- **Save the receipt as a picture** (`lib/receiptImage.ts`). Drawn from the
  order itself, not a screenshot: the CREW mark, pieces, totals, address and
  barcode, sharp on phones. On phones it opens the share sheet (save to
  Photos, send on WhatsApp); elsewhere it downloads `crew-order-XXXX.png`.
- **"Enter its world" shows the way in.** The card now shows the piece's own
  print, swirling slowly round a small breathing hole in the piece's colour,
  faster on hover.
- **404:** the live lensed black hole, bending the CREW mark, under the
  worlds' moving sky, with a way home and to the shop.
- **Courier on the order page.** Once Bosta has the order, the customer sees
  the tracking number. While an order is on its way, the page checks for
  updates every minute and stops once it's delivered or cancelled.
- **Phone fix:** the "model photos are AI-generated" note no longer touches
  the screen edge.
- **Shop first-load stall:** measured again on the production build in
  Chromium, from Home and About. No long tasks and no dropped frames on
  arrival, so it no longer reproduces.

## Never fully offline: the backup copy

- Each deploy saves the live catalogue next to the site
  (`scripts/snapshot-catalog.mjs` writes `/catalog-snapshot.json`).
- If the API can't be reached (network error or a 5xx), the shop and product
  pages show the pieces from that copy (`services/backupCatalog.ts`). A notice
  under the header says when the copy is from and that ordering is paused.
- A normal "not found" still says not found. The notice goes away by itself
  once the API answers again. Real data only; it is never used to place an
  order.
- Checked in the browser with the API switched off, on desktop and on a phone.

## Automatic rollback

- **API:** Railway now checks `/api/ready` before moving traffic to a new
  build (`backend/railway.json`). A build that can't reach the database never
  goes live; the old one keeps serving.
- **Storefront:** after each deploy the workflow checks `/`, `/shop` and
  `/about` (six tries each). If any page stays down, it rolls Cloudflare back
  to the previous version and posts to Discord.

## Backend

- **Bosta repeats:** the same courier update arriving twice changes nothing
  and sends nothing (no second email).
- **The watcher:** the daily Discord report now also flags what's unusual,
  and only that:
  - yesterday's revenue below 40% of the week's average (check the site was
    up, then post)
  - more than double the average (check stock before pickup)
  - pieces sold out
  - all stock lasting under 14 days at the current pace
- **Admin order view:** shows the customer's phone and the Bosta tracking
  number and state, or "Not with the courier yet".

## Checks

- **Frontend:** typecheck, ESLint, Prettier and the CSS check are clean. 140
  unit tests passed (3 new, for the backup copy).
- **Backend:** 146 passed, 6 skipped (2 new: repeated updates, the watcher).
  Ruff is clean.
- **Browser tests:** 52 passed, 1 skipped.
- **Seen in the browser:** cart orbit-in, the fall, Undo; the receipt
  picture; the world card on a phone; the 404; the backup notice on desktop
  and phone.

## Still waiting on the owners

- the logo colour pictures
- the Discord, Bosta and database settings
- running the owner-accounts script
- whether customers may cancel while an order is waiting (it changes order
  rules)
- the contact inbox
- the About story

---

# Third pass (11 Dec 2026): cart, checkout, account

## The cart bug: "you can only buy one item"

- **What happened:** the shop (workers.dev) and the API (railway.app) are
  different sites. Browsers don't send a site's cookies on requests from
  another site, so the guest-cart cookie never came back. Every "add to cart"
  made a new one-item cart, and the shop showed that one item. The sign-in
  cookie had the same problem, so a reload signed people out.
- **Fix:** the storefront Worker now serves `/api/*` itself and passes it to
  Railway (`worker/index.js`, `wrangler.jsonc`). The site calls its own
  address, so both cookies are first-party.
  - Checked locally through the real Worker: 2 x M plus 1 x L gives one cart
    of 3 pieces, which survives a reload; signing in survives a reload.
- **Visitor addresses:** the Worker passes each shopper's real IP to the API
  with a shared secret (`EDGE_PROXY_SECRET`), so rate limits stay per
  visitor.
  - **This must be set before deploying.** See
    `docs/setup-checkout-and-login.txt`.
- **Why the tests missed it:** they ran the shop and the API on the same host
  (127.0.0.1), which browsers treat as one site.

## Checkout

- **Phone:** an Egyptian mobile only: a fixed +20, formatted 010 1234 5678
  as you type, and checked against 010/011/012/015. It is sent as
  +20 10 1234 5678.
- **Dropdowns:** the governorate is chosen from all 27, then the city or area
  from that governorate's list, with "Somewhere else…" to type one.
- **Map pin (optional):** "Use my location", or tap the map.
  - It uses OpenStreetMap: free, with no key and no billing account. Google
    Maps needs both.
  - The pin fills in the governorate, area and street. It is saved with the
    order, shown to the owners as "Open the pin in Maps", posted to Discord,
    and sent to Bosta as a Google Maps link.
- **Express delivery removed.** Standard delivery only, on every page.
- **Validation:**
  - Names must be letters (any language).
  - The street must have a name.
  - The postcode is 5 digits.
  - The first problem gets the focus.
  - The API checks the same things again: Egyptian phone, real governorate,
    pin inside Egypt, names and street.

## Account

- Addresses and profile use the same governorate and city dropdowns and the
  same +20 mobile field.
- Google, Facebook and Instagram sign-in were already built. Each button
  appears once its keys are set (steps in the same notepad). Instagram only
  works for business and creator accounts, so the notepad recommends Google
  and Facebook.

## Checks

- **Frontend:** 151 unit tests (new: Egyptian details) and 52 browser tests
  pass.
- **API mode:** 6 browser tests pass, updated for the new form and the
  shop's five-feature layout.
- **Backend:** 162 tests pass (new: order validation, map pin, the edge IP).
  Ruff is clean.

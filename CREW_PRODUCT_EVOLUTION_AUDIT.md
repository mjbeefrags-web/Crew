# CREW Product Evolution Audit

Date: 23 December 2026. Code reviewed: `main` at `c18eb2f`. Live site: https://crewww-storefront.crewww-storefront.workers.dev/

This is an audit and a plan. No code, production data or settings were changed, and nothing was deployed.

**How to read the evidence labels.** Every finding and proposal carries one, so that a fault is never confused with a design opinion.

| Label                    | Meaning                                                                                                                         |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| **Verified defect**      | Something behaves wrongly. It was reproduced in a test, measured on the live site, or read directly from the live configuration |
| **Verified gap**         | Something is missing or unfinished. Its absence was confirmed in the code                                                       |
| **Hypothesis**           | Likely, but not proven here. The text says what would prove it                                                                  |
| **Creative opportunity** | Nothing is broken. This is a direction CREW could choose                                                                        |

## 1. Executive Summary

CREW's storefront is distinctive and well built. The black hole flight, the five enterable worlds and the artwork-first product pages are real, working pieces of engineering that a template shop could not copy. The weak part is behind them: what happens after someone presses "Place order".

Five faults deserve attention before any new feature:

1. **Nobody is told anything.** The live API has no email, Discord or courier credentials. A new order alerts no one, a customer gets no order email, a password reset email is never sent, and contact messages go to a database table that no screen shows.
2. **Every backend deploy undoes the owner's catalogue edits.** In a test on a scratch database, a deploy step put a changed price, name and featured flag back to the seed values, and archived a newly added product.
3. **A dropped connection at checkout can create two orders.** Reproduced: the customer sees "Failed to fetch", presses the button again, and a second order is placed.
4. **Customers cannot follow their order.** The order page keeps showing "Waiting for confirmation" after the owner has shipped it, and a guest's order link does not open on another device.
5. **The scheduled database backup has never succeeded.** Both runs failed because its storage credentials are missing.

None of these needs a rewrite. Most of the parts exist and are not connected. Once they are fixed, the strongest growth path is the one CREW already owns: turning each drop into a place, with worlds, garment inspection, launches and stories that the owner can run without a developer.

|                      | UPDATE | ADD | EXPAND | Total |
| -------------------- | ------ | --- | ------ | ----- |
| Proposals            | 10     | 10  | 10     | 30    |
| Verified defect      | 9      | 0   | 0      | 9     |
| Verified gap         | 1      | 7   | 4      | 12    |
| Creative opportunity | 0      | 3   | 6      | 9     |

## 2. Current Project Assessment

### 2.1 Verified defects

"Tested" means reproduced on a local copy with scratch data. "Live" means observed on the live site or read from live configuration without changing it. "Code" means read in the source and not reproduced.

| ID  | Finding                                                                                                                                                                                                                                                               | How it was verified                                                        | Proposal |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | -------- |
| D1  | The live API has no SMTP, Discord, Bosta or social sign-in variables. Email mode cannot be `smtp`, because the app refuses to start without SMTP credentials                                                                                                          | Live (variable names on Railway), code (`backend/app/core/config.py`)      | 2, 7     |
| D2  | A backend deploy resets the five seeded products' names, prices and flags, and archives any product not in the seed file                                                                                                                                              | Tested; the live service runs `python -m app.predeploy` before each deploy | 1        |
| D3  | A lost response at checkout plus one retry creates two orders                                                                                                                                                                                                         | Tested in a phone browser                                                  | 5        |
| D4  | The order page makes no request for new status in the browser that placed the order. After the owner set "shipped", it still said "Waiting for confirmation"                                                                                                          | Tested                                                                     | 4        |
| D5  | A guest's `/order/:id` link says "We couldn't find that order" on another device, and returns 404 in the same browser once they create an account with the same email                                                                                                 | Tested                                                                     | 4        |
| D6  | The weekly backup failed on both scheduled runs (13 and 20 December). Its log says the database is not being backed up                                                                                                                                                | Live (GitHub Actions)                                                      | 3        |
| D7  | The API service has no storage volume, while product uploads are written to its local disk. They are lost when the container is replaced                                                                                                                              | Live (Railway), code (`backend/app/main.py`)                               | 3        |
| D8  | If the mail server fails, the contact form saves the message and then answers HTTP 500. The customer is told it was not sent and tries again. Newsletter sign-up also fails with 500. This is dormant while email is off, and starts to matter when it is switched on | Tested with a failing mail server                                          | 2        |
| D9  | Filtering by size L and "in stock" returns a hoodie whose every L is sold out                                                                                                                                                                                         | Tested                                                                     | 6        |
| D10 | Displayed stock stays at the old number after a sale, for up to five minutes on the server plus browser caching                                                                                                                                                       | Tested, code                                                               | 6        |
| D11 | If a price rises between the page and checkout, the order is placed at the higher price with no warning (shown 1,000, charged 1,250)                                                                                                                                  | Tested                                                                     | 5        |
| D12 | Typed checkout details disappear after an accidental reload                                                                                                                                                                                                           | Tested                                                                     | 5        |
| D13 | `/shop` shifts while loading: 0.178 on phone, 0.21 on desktop. The accepted limit is 0.1                                                                                                                                                                              | Live, measured twice                                                       | 10       |
| D14 | Opening `/shop` with filters in the address causes a React hydration error (#418)                                                                                                                                                                                     | Live, phone and desktop                                                    | 10       |
| D15 | Unknown addresses, `/cart`, `/login` and other app pages answer HTTP 200 with the home page's HTML. Private pages ask to be indexed (`index,follow`)                                                                                                                  | Live                                                                       | 10       |
| D16 | On phones, the five links in the flight's side rail have no accessible name, because their text is hidden                                                                                                                                                             | Live (axe)                                                                 | 10       |
| D17 | The delivery note in the checkout summary fails colour contrast                                                                                                                                                                                                       | Tested (axe)                                                               | 10       |
| D18 | The console's "Cash to collect" counts every live order, because the payment status it filters on is never sent                                                                                                                                                       | Code; screenshot showed 57 of 57 orders                                    | 9        |
| D19 | The data clean-up job exists but nothing runs it in production. Each visitor who opens the site can create a cart row (5 visitors, 5 rows)                                                                                                                            | Tested; live (no scheduled service on Railway)                             | 3        |
| D20 | The retired name "CREWWW" still appears in the live collection name                                                                                                                                                                                                   | Live                                                                       | 15       |

### 2.2 Risks that were read but not proven

| ID  | Risk                                                                                                                                                                                                                         | What would prove it                                      |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| H1  | Two people cancelling the same order at the same instant could return its stock twice. `update_order_status` does not lock the order row. A local test did not show it, but SQLite serialises writes and PostgreSQL does not | A concurrent test on PostgreSQL                          |
| H2  | The API runs in San Francisco while customers are in Egypt, which probably adds delay to every uncached request                                                                                                              | Compare response times from Egypt with a European region |
| H3  | Neon may keep its own restore history. Its settings could not be read here                                                                                                                                                   | Check the plan and history window in the Neon console    |
| H4  | Cash-on-delivery refusals may be costly. CREW has no recorded data on this                                                                                                                                                   | Record the reason for each failed delivery (proposal 17) |

### 2.3 Preferences, not problems

These came up during the review. They are matters of taste or timing and are **not** counted as defects:

- The home page is long and leads with an experience before products. That is CREW's identity, and "Shop the collection" is on the first screen.
- There is no search box in the header. With five products, the shop page's search is enough.
- The display lettering is less readable than plain type. It is used for short headings only, and the product name repeats in plain type.
- Three.js is not used. The brief assumed it was, but the scenes are hand-written WebGL and canvas. Replacing working code with a library would add weight without a clear gain.
- Model photos are AI-generated and labelled as such. The labelling is honest. Replacing them is a content decision.

### 2.4 Strengths worth protecting

- Guest checkout made for Egypt: governorates, Egyptian mobile validation, a map pin and focus on the first error.
- Prices, totals and stock are decided on the server, with stock locked during checkout.
- Role-based permissions and an audit log on owner actions.
- Prerendered public pages with their own titles and structured data, and a strict content security policy.
- A saved catalogue keeps products visible when the API is down, with a clear notice that ordering is paused.
- Reduced-motion support, dialogs that hold keyboard focus, and CSS rules enforced in CI.
- 24 frontend test files, 22 backend test files and three end-to-end suites.

## 3. Existing Architecture Overview

```mermaid
flowchart LR
  Shopper[Shopper] --> Worker[Cloudflare Worker<br/>static pages, /api proxy]
  Owner[Owner console /admin] --> Worker
  Worker --> API[FastAPI on Railway<br/>1 instance, San Francisco]
  Worker --> Watch[Watch, every 5 minutes]
  API --> PG[(PostgreSQL, Neon)]
  API --> Redis[(Redis, Railway)]
  API -. not configured .-> Mail[SMTP email]
  API -. not configured .-> Discord[Discord alerts]
  API -. not configured .-> Bosta[Bosta courier]
  Watch -. alerts off .-> Discord
  GitHub[GitHub Actions] --> Worker
  GitHub --> API
  GitHub -. failing .-> R2[(R2 backups)]
```

| Layer            | What is there                                                                  | Notes                                                                                                                                                        |
| ---------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Frontend         | React 19, Vite 8, TypeScript, React Router 7, TanStack Query, Zustand, Leaflet | `src/app/App.tsx` holds the routes. Hand-written CSS in layers                                                                                               |
| Immersive scenes | Custom WebGL and canvas                                                        | `src/crew/horizon/voyageGl.ts`, `src/crew/horizon/webgl.ts`, `src/crew/horizon/shopSkyGl.ts`, `src/crew/world/WorldCanvas.tsx`. Three.js is not a dependency |
| Client state     | Session, cart and wishlist stores                                              | `src/state/authStore.ts`, `src/state/commerceStore.ts`                                                                                                       |
| API              | FastAPI with async SQLAlchemy                                                  | `backend/app/api/`: catalogue, commerce, auth, profile, admin, analytics, webhooks                                                                           |
| Data             | 23 tables, Alembic migrations                                                  | `backend/app/models.py`. Includes variants, stock adjustments, reservations, payments and audit log                                                          |
| Redis            | Rate limits, response cache, analytics queue                                   | `backend/app/core/cache.py`, `backend/app/analytics/queue.py`                                                                                                |
| Integrations     | Bosta, Discord, SMTP, cash-on-delivery payments                                | `backend/app/integrations/`. Code exists for all; the first three are not configured in production                                                           |
| Background work  | In-process tasks only                                                          | No durable queue. A restart loses unfinished work                                                                                                            |
| Delivery         | GitHub Actions to Cloudflare and Railway                                       | Pushing to `main` deploys. Railway has a production environment only, with no staging                                                                        |
| Monitoring       | Health and readiness checks, five-minute watch, optional metrics               | The watch works, but its alerts are off                                                                                                                      |

**Built but not connected.** The API can already edit products, adjust stock, change customer roles, list contact messages, list newsletter sign-ups and show the audit log. The console has no screen for any of these. The storefront does not use per-variant sale prices, `fit`, `wash`, the featured list or the collections endpoint.

## 4. Current Customer Experience Assessment

Twenty addresses were opened on the live site at 390 and 1440 pixels wide. Calls that would write data were blocked, so no live record was created. The purchase journey was tested locally.

| Step                   | What works                                                    | What gets in the way                                                                                                              | Evidence     |
| ---------------------- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| Home and flight        | Strong identity, clear first action, sound is optional        | Side-rail links are unnamed for screen readers on phones                                                                          | D16          |
| Shop                   | All five pieces visible at once, filters kept in the address  | Page jumps while loading, and the size filter can mislead                                                                         | D9, D13, D14 |
| The lineup (`/looks`)  | Good side-by-side comparison                                  | Not in the main navigation. It is reached from the end of the flight and from the shop                                            | Verified gap |
| Collections            | Data exists in the API                                        | No collection page, and the current drop's text is written into the code                                                          | Verified gap |
| Product                | Colour preview, zoom, world, sticky buy bar, low-stock note   | Fabric, care and measurements are unconfirmed, and there is no close view of fabric or print                                      | Verified gap |
| Saved pieces           | Works for signed-in customers                                 | Guests must log in to save                                                                                                        | Verified gap |
| Cart                   | Clear totals, quantity limits, suggestions from the same drop | No significant fault found                                                                                                        |              |
| Checkout               | Short, guest-friendly, one payment method explained well      | Duplicate order on retry, raw "Failed to fetch" message, form lost on reload, silent price change                                 | D3, D11, D12 |
| Order page             | Charming receipt and a clear progress bar                     | The progress never moves, and the page always says "Thank you. Your order is placed."                                             | D4, D5       |
| Account                | Orders, addresses and profile in one place                    | Guest orders never join the account                                                                                               | D5           |
| Password reset         | Secure design                                                 | No email is sent in production, so a customer who forgets the password is locked out                                              | D1           |
| Contact                | Friendly page with topics                                     | Promises a reply by email, but nobody is notified and no screen lists messages                                                    | D1           |
| Delivery               | Clear                                                         | Shows "EGP 7, free from EGP 100". Every piece costs EGP 1,000, so delivery is always free. The owner has not confirmed these fees | Verified gap |
| Returns and terms      | Honest that they are unfinished                               | No returns window or process                                                                                                      | Verified gap |
| Not found              | Memorable, with two ways out                                  | Answers HTTP 200 instead of 404                                                                                                   | D15          |
| Mobile menu and layout | No sideways overflow on any page tested                       | None found                                                                                                                        |              |

**Speed.** On a simulated 4G phone with a slowed processor, the main content appeared in 0.8 s (home), 1.1 s (product) and 1.5 s (shop). Heavier parallel runs gave about 3 to 3.4 s for the same pages. These are single laboratory runs, so treat them as a guide. Total JavaScript was about 150 to 175 KB per page. Pages such as `/login` downloaded about 1.2 MB, against 0.3 MB for `/delivery`; the likely cause is that they first receive the home page (D15).

**Accessibility.** An automated check found no serious problem on most pages, apart from D16 and D17. Low contrast on the contact page appeared only during its fade-in and was gone afterwards. Automated checks do not replace a test with a screen reader.

## 5. Owner Console Assessment

The console was reviewed in code and with local data. A separate session is already redesigning its interface, so this section covers function and accuracy.

| Area                  | State                                | Main limits                                                                                                                            |
| --------------------- | ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| Dashboard             | Works, with live visitors and charts | "Cash to collect" is wrong (D18). Newsletter, saved and cart figures are fixed at zero in API mode                                     |
| Orders                | List, status changes, cash collected | Newest 200 only. No customer name, search by reference or status times. Cancelling has no confirmation                                 |
| Products              | Create, change stock and price       | No screen for editing name, photos, sale price or per-size price. New products publish at once, with sizes that differ from the shop's |
| Inventory             | Stock ledger in the database         | Adjustment endpoint has no screen, so changes carry no reason                                                                          |
| Customers             | List                                 | Role and status endpoints have no screen                                                                                               |
| Analytics             | Product views, cart adds, searches   | No checkout steps, purchase events or campaign source. Product figures count cancelled orders                                          |
| Shipping and Bosta    | Automatic handover and webhook code  | Not configured in production. No manual handover, retry or cancellation                                                                |
| Storefront management | None                                 | Drops, home page text and announcements need a developer                                                                               |
| Settings              | System page only                     | Delivery fees are fixed in code, in two places                                                                                         |
| Notifications         | Discord only                         | Not configured. Nothing is stored in the console                                                                                       |

One more limit affects staff. The dashboard loads all its data in one group, so a role that lacks permission for one part loses the whole screen (`src/services/apiAdminService.ts`).

## 6. Design System Assessment

The reference is `docs/brand-guidelines.md`, and the values live in `src/crew/crew.css`. The review used the brand consistency checklist: colour, type, logo, voice, imagery and components.

| Area              | Assessment                                                                                                                                                                                   |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Colour            | Clear and disciplined. Two surfaces, space `#0b0812` and paper `#efe9de`. One accent, disk yellow `#fec652`, reserved for action, current position and focus. Violet supports the atmosphere |
| Type              | Consistent. Expressive lettering for headings, Nutmeg for everything that must be read quickly                                                                                               |
| Logo              | One badge used throughout the storefront                                                                                                                                                     |
| Voice             | Plain, vivid and honest. Missing facts are admitted, not invented                                                                                                                            |
| Name              | One leak: the retired "CREWWW" in the live collection name (D20)                                                                                                                             |
| Motion            | Purposeful, with a reduced-motion path                                                                                                                                                       |
| Commerce surfaces | Moving to paper for cart and checkout is a strong idea. It separates the dream from the paperwork                                                                                            |
| Console           | The weakest area. It uses glass effects, gradients and monospace labels that the guide rules out                                                                                             |
| Worlds            | Each has a colour, a line and a scene. They stop at the product page                                                                                                                         |
| Growth            | World content is written into `src/crew/data/editorial.ts` and `src/crew/world/scenes.json`. A sixth product would have no world without a code change                                       |

**A note on colour.** The brief describes purple and violet accents. The approved guide uses violet for atmosphere and yellow for action. These proposals follow the guide, because changing the action colour would weaken a working rule.

## 7. Exactly 30 Improvement Proposals

**Complexity.** S: one area, no new workflow. M: several files, possibly one migration. L: a new workflow across shop, API and console. XL: several releases.

**Priority.** Critical: orders, money, data or customer contact are at risk now. High: clear value, or needed for the next drop. Medium: valuable after the foundations. Low: good, but can wait.

### Category A: UPDATE

#### 1. Stop deploys from overwriting the owner's catalogue

**Category:** UPDATE | **Evidence:** Verified defect (D2) | **Complexity:** S | **Priority:** Critical

- **Current state:** Before each backend deploy, Railway runs `backend/app/predeploy.py`, which runs the catalogue seed.
- **Problem or opportunity:** The seed restores names, descriptions, images, flags and every price for the five hoodies, and archives anything else. In the test, a price of EGP 1,250 returned to 1,000 and a new product was archived. The owner would see changes vanish with no explanation.
- **Proposed solution:** Make the production step create missing seed products only, and never update or archive existing ones. Keep the full reset as a separate command for local use that refuses to run in production.
- **Pages, components and systems affected:** `backend/app/seed.py`, `backend/app/predeploy.py`, `backend/railway.json`, and every console product edit.
- **Frontend requirements:** None.
- **Backend requirements:** A create-only mode, a production guard, and a test that edits a product, runs the step and checks that the edit survives.
- **Customer or business benefit:** Prices stay as the owner set them, and new products stay on sale.
- **Technical reality:** _Reuse:_ the existing seed and test setup. _Missing:_ the create-only mode. _Database:_ no change. _Third parties:_ none. _Risks:_ future design-led catalogue changes will need the console or a one-off migration. Compare live data with the seed before the first new deploy.

#### 2. Make every order, message and reset reach a person

**Category:** UPDATE | **Evidence:** Verified defect (D1, D8) | **Complexity:** M | **Priority:** Critical

- **Current state:** Order emails, reset emails and Discord alerts are written, but production has no credentials for them. They stop silently.
- **Problem or opportunity:** An order can sit unseen until someone opens the console. A customer who forgets a password cannot recover it. Once email is switched on, a mail failure would make the contact form report an error for a message that was saved.
- **Proposed solution:** Add the credentials, then save each outgoing message in a table in the same transaction as the event and send it from a small retrying worker. Show failed sends on the console's system page. Email the owner about each order, as the code already does for contact messages. Send one welcome email per address, with an unsubscribe link.
- **Pages, components and systems affected:** `backend/app/integrations/email.py`, `backend/app/integrations/order_email.py`, `backend/app/integrations/discord.py`, `backend/app/api/commerce.py`, `src/crew/admin/SystemPage.tsx`, `/contact`, `/forgot-password`, the footer sign-up.
- **Frontend requirements:** A delivery-health line on the system page and an unsubscribe confirmation page.
- **Backend requirements:** Message table, sender with retries and a limit, owner notification, unsubscribe token, and a startup warning when email is off in production.
- **Customer or business benefit:** Orders are handled sooner, customers have proof of purchase, and locked-out customers can return.
- **Technical reality:** _Reuse:_ both providers and the emails already written for orders, resets, contact and sign-up. _Missing:_ storage, retries and the owner's approval of the wording. _Database:_ one message table, plus unsubscribe and consent times on newsletter sign-ups. _Third parties:_ an SMTP account; Discord is optional. _Risks:_ sending limits and spam filtering. A sender address on CREW's own domain needs DNS records. Credentials must be added by the owner.

#### 3. Make backups, product photos and clean-up dependable

**Category:** UPDATE | **Evidence:** Verified defect (D6, D7, D19) | **Complexity:** M | **Priority:** Critical

- **Current state:** The backup job, the upload feature and the clean-up job are all written. The backup has no credentials, uploads go to a temporary disk, and nothing runs the clean-up.
- **Problem or opportunity:** Orders and customers have no confirmed copy outside the database. A photo uploaded in the console can disappear at the next deploy. Carts and events grow without limit.
- **Proposed solution:** Create one private storage bucket for backups and one for product images. Fix the backup, then restore it into an empty database to prove it works. Store uploads in the bucket. Schedule the clean-up daily, starting with its dry-run mode.
- **Pages, components and systems affected:** `.github/workflows/backup.yml`, `scripts/restore-db.sh`, `backend/app/api/admin.py` (uploads), `backend/app/main.py`, `backend/app/maintenance.py`.
- **Frontend requirements:** None beyond allowing the image address in `public/_headers`.
- **Backend requirements:** A storage adapter, a scheduled job, and creating a cart row only when something is added.
- **Customer or business benefit:** A bad day costs hours, not the business records. Product pages keep their photos.
- **Technical reality:** _Reuse:_ backup and restore scripts, upload checks, the clean-up job. _Missing:_ bucket access and a tested restore. _Database:_ no change. _Third parties:_ Cloudflare R2, already assumed by the workflow; check its current pricing. _Risks:_ backups contain personal data, so they need encryption, limited access and an expiry period. The first clean-up run should be reviewed.

#### 4. An order page that stays true, for guests too

**Category:** UPDATE | **Evidence:** Verified defect (D4, D5) | **Complexity:** M | **Priority:** Critical

- **Current state:** `OrderPage` in `src/crew/pages/Commerce.tsx` shows the copy saved at checkout and skips the server request. Guest access depends on one browser's cookie.
- **Problem or opportunity:** The page promises progress it never shows. The link in the order email would fail for a guest who opens it on another device, and creating an account hides the order they just placed.
- **Proposed solution:** Show the saved copy first, then always refresh it. Change the heading with the status, for example "Your order is on its way". Put a long random access code in the emailed link. Add "Find my order", using the short reference and phone number. Let a customer with a confirmed email claim earlier guest orders.
- **Pages, components and systems affected:** `/order/:orderId`, a new `/track` page, `/account/orders`, `src/crew/ui/OrderProgress.tsx`, `/contact`, `backend/app/api/commerce.py`, `backend/app/integrations/order_email.py`.
- **Frontend requirements:** Background refresh, headings for each status, the lookup form, and a link from the footer and contact page.
- **Backend requirements:** Access code check, a strictly rate-limited lookup with one neutral failure message, a claim endpoint and status times.
- **Customer or business benefit:** Fewer "where is my order?" messages and more trust in cash on delivery.
- **Technical reality:** _Reuse:_ the progress component, courier fields and existing polling. _Missing:_ email confirmation, lookup and status history. _Database:_ hashed access code, short unique reference and an order-event table. _Third parties:_ none. _Risks:_ order pages show personal data, so codes must be hard to guess and the lookup must reveal little. Never attach orders by an unconfirmed email. The emailed link depends on proposal 2.

#### 5. A checkout that is safe to retry and never surprises

**Category:** UPDATE | **Evidence:** Verified defect (D3, D11, D12) | **Complexity:** M | **Priority:** Critical

- **Current state:** The API can recognise a repeated order by its key, but `src/services/apiCommerceService.ts` makes a new key on every press.
- **Problem or opportunity:** A weak connection can produce two orders, two deliveries and two stock deductions. The customer reads "Failed to fetch". A price change is applied without a word, and a reload empties the form.
- **Proposed solution:** Create the key once per checkout attempt and keep it until the server answers. After a lost response, retry with the same key. Send the total the customer saw; if it differs, the server refuses and the page shows old and new prices for approval. Keep typed details for the tab. Write messages that say what happened to the order and what to do.
- **Pages, components and systems affected:** `/checkout`, `src/crew/pages/Commerce.tsx`, `src/services/apiCommerceService.ts`, `src/services/apiClient.ts`, `backend/app/api/commerce.py`, `backend/app/schemas.py`.
- **Frontend requirements:** Stored key and draft, a price-change step, plain messages, and clearing both after success.
- **Backend requirements:** An optional expected total and a specific "price changed" answer. Repeated keys are already supported.
- **Customer or business benefit:** One press or five, one order. The amount paid at the door matches the amount agreed.
- **Technical reality:** _Reuse:_ server repeat protection, field validation, error focus. _Missing:_ the expected-total check. _Database:_ no change. _Third parties:_ none. _Risks:_ a key must be replaced when the cart changes, or an old order would be returned. The draft holds personal data, so keep it in session storage only. This touches checkout rules and needs the owner's approval.

#### 6. Stock and filters that tell the truth

**Category:** UPDATE | **Evidence:** Verified defect (D9, D10) | **Complexity:** S | **Priority:** High

- **Current state:** Size, colour and availability are checked separately in `backend/app/api/catalog.py`. Checkout and cancellation do not clear the cached catalogue.
- **Problem or opportunity:** A shopper looking for an L can be shown a hoodie with none. After the last piece sells, others can still choose it for some minutes and fail at checkout.
- **Proposed solution:** Require one variant to match every chosen filter. Clear the affected product after checkout, cancellation and stock edits. Ask for fresh stock on the product page and when checkout opens. Sort by the price actually charged, including any sale price.
- **Pages, components and systems affected:** `/shop`, `/shop/:slug`, `/checkout`, `backend/app/api/catalog.py`, `backend/app/core/cache.py`, `src/crew/lib/catalog.ts`.
- **Frontend requirements:** A fresh stock check and a clear state when a chosen size sells out while the page is open.
- **Backend requirements:** One combined variant condition, cache clearing after commit, and tests for each filter pair.
- **Customer or business benefit:** Fewer disappointments at the last step.
- **Technical reality:** _Reuse:_ the cache-clearing function used by product edits. _Missing:_ calls to it from the order paths. _Database:_ no change. _Third parties:_ none. _Risks:_ clearing the whole catalogue on each sale would waste the cache during a drop, so clear by product.

#### 7. A courier flow the owner controls

**Category:** UPDATE | **Evidence:** Verified defect (D1), Hypothesis (H1) | **Complexity:** L | **Priority:** High

- **Current state:** `backend/app/integrations/bosta.py` can create a delivery and read updates. It has no key in production. When enabled, it hands over each order straight after checkout.
- **Problem or opportunity:** Switching it on today would send orders before the owner confirms them. A restart would lose a handover, and cancelling an order would not cancel the courier. Failed deliveries would change nothing in the order.
- **Proposed solution:** Hand over only after "Confirm". Save each attempt and retry it. Give the console "Send to Bosta", "Try again" and "Cancel pickup". Record failed and returned deliveries as order states, and lock the order while its status changes.
- **Pages, components and systems affected:** Console orders and shipping views, `src/crew/admin/parts/OrderExplorer.tsx`, `backend/app/integrations/bosta.py`, `backend/app/api/webhooks.py`, `backend/app/api/admin.py`.
- **Frontend requirements:** Courier status and buttons on each order, with errors in plain language.
- **Backend requirements:** Shipment record, retry worker shared with proposal 2, cancellation call, extra order states and row locking.
- **Customer or business benefit:** No wasted pickups, no forgotten parcels, and correct stock after a return.
- **Technical reality:** _Reuse:_ client, webhook check and tracking fields. _Missing:_ everything around failure. _Database:_ a shipments table and new states. _Third parties:_ a Bosta business account. Confirm cancellation and return calls in Bosta's current documentation. _Risks:_ new states affect emails, analytics and stock, and need care with orders already in progress. Test with Bosta's test account first, if one is offered.

#### 8. Complete the product facts and size guide

**Category:** UPDATE | **Evidence:** Verified gap | **Complexity:** M | **Priority:** High

- **Current state:** `src/crew/lib/facts.ts` holds empty values for fabric, measurements, care and returns, and the page says they are unconfirmed. The database holds provisional specifications such as "confirm final composition".
- **Problem or opportunity:** A shopper is asked to pay EGP 1,000 for a hoodie without knowing its fabric, weight or chest width.
- **Proposed solution:** Give each product a facts panel: fabric, weight, print method, care and origin. Add a size table in centimetres with a drawing of where to measure, and "compare with a hoodie you own". Each fact appears only once the owner marks it confirmed.
- **Pages, components and systems affected:** `/shop/:slug`, `src/crew/pages/Product.tsx`, `src/crew/lib/facts.ts`, `src/crew/admin/parts/ProductManager.tsx`, `backend/app/seed.py`.
- **Frontend requirements:** Facts panel, accessible size table, comparison tool and console fields.
- **Backend requirements:** Validated facts and measurements on product read and update.
- **Customer or business benefit:** More confident size choices. Fewer returns are likely but unproven until returns are recorded.
- **Technical reality:** _Reuse:_ `specifications`, `fit` and `wash` columns, and the size dialog. _Missing:_ confirmed content and an editing screen. _Database:_ a measurements field and a confirmed flag. _Third parties:_ none. _Risks:_ this is blocked by content, not code. The owner must measure a finished garment in every size. Depends on proposal 1.

#### 9. Console figures and actions the owner can trust

**Category:** UPDATE | **Evidence:** Verified defect (D18) | **Complexity:** M | **Priority:** High

- **Current state:** Several figures are wrong or fixed at zero. Charts read the newest 200 orders. Archive and cancel act at once.
- **Problem or opportunity:** The owner could plan cash on a false number, or cancel an order with one wrong tap. Staff with limited roles can lose the whole dashboard.
- **Proposed solution:** Calculate totals on the server for a chosen period. Send payment status, customer name and status times with each order. Search orders by reference, name or phone. Confirm destructive actions by naming what will change. Load each panel separately, so a missing permission hides one panel only.
- **Pages, components and systems affected:** `src/crew/admin/views.tsx`, `src/crew/admin/parts/useAdminData.ts`, `src/services/apiAdminService.ts`, `src/services/adminAnalytics.ts`, `backend/app/api/admin.py`, `backend/app/api/analytics.py`.
- **Frontend requirements:** Independent panels, honest "not available" states, confirmations and search.
- **Backend requirements:** Summary endpoint, richer order output, search and exclusion of cancelled orders from sales.
- **Customer or business benefit:** Correct daily decisions and fewer costly mistakes.
- **Technical reality:** _Reuse:_ permissions, paging and metrics. _Missing:_ server-side totals. _Database:_ possibly an index for search. _Third parties:_ none. _Risks:_ overlaps with the console redesign now in progress. Agree on data contracts first, and let that work own the visuals.

#### 10. Clean page delivery: no jumps, false pages or unnamed links

**Category:** UPDATE | **Evidence:** Verified defect (D13 to D17) | **Complexity:** M | **Priority:** High

- **Current state:** Public pages are prerendered well. Every other address receives the home page's HTML with a success code.
- **Problem or opportunity:** The shop moves while people aim at it. Filtered links cause an error on load. Search engines can record missing and private pages as copies of the home page.
- **Proposed solution:** Reserve space for the shop lineup's labels. Draw the unfiltered shop first and apply address filters after loading. Serve a small neutral page for app routes, marked "noindex", and a real 404 for unknown addresses. Name the five rail links and fix the checkout note's contrast.
- **Pages, components and systems affected:** `worker/index.js`, `wrangler.jsonc`, `scripts/prerender.mjs`, `src/crew/pages/Shop.tsx`, `src/crew/ui/ShopStage.tsx`, `src/crew/horizon/Voyage.tsx`, `src/lib/useSeo.ts`, `src/crew/styles/commerce.css`.
- **Frontend requirements:** The layout, loading, label and contrast fixes, with a layout-shift limit in the existing performance checks.
- **Backend requirements:** None in the API. The Worker needs a list of known routes.
- **Customer or business benefit:** A steadier shop, lighter login and cart pages, and cleaner search results.
- **Technical reality:** _Reuse:_ prerender step, CI checks, not-found page. _Missing:_ route-aware responses. _Database:_ no change. _Third parties:_ none. _Risks:_ a route left off the list would return 404, so generate the list from the router and test it. Keep the flight's appearance unchanged.

### Category B: ADD

#### 11. A message inbox in the console

**Category:** ADD | **Evidence:** Verified gap | **Complexity:** M | **Priority:** High

- **Current state:** Contact messages are saved, and `GET /admin/messages` returns them. No screen uses it.
- **Problem or opportunity:** The contact page promises a reply, yet the owner would need database access to read the question.
- **Proposed solution:** Add an Inbox with New, Waiting and Done. Show the topic, message, and any matching orders beside it. "Reply" opens the owner's email with the reference filled in. A count of new messages appears in the navigation.
- **Pages, components and systems affected:** `src/crew/admin/AdminConsole.tsx`, `src/crew/admin/views.tsx`, `src/services/apiAdminService.ts`, `backend/app/api/admin.py`, `/contact`.
- **Frontend requirements:** List, message view, filters, empty state and phone layout.
- **Backend requirements:** Update status and private note, unread count, and match by order reference.
- **Customer or business benefit:** Questions are answered, and pre-purchase questions about size can become sales.
- **Technical reality:** _Reuse:_ messages table, list endpoint, permissions and audit log. _Missing:_ handling state. _Database:_ status, note and handled-by fields. _Third parties:_ none. _Risks:_ messages hold personal data and need role limits. Matching an order by typed email is a hint, not proof of identity.

#### 12. Returns and exchanges, from request to restock

**Category:** ADD | **Evidence:** Verified gap | **Complexity:** L | **Priority:** High

- **Current state:** The returns page says the policy is being finalised. Orders have no return state, and restocking happens only on cancellation.
- **Problem or opportunity:** Buying a hoodie online without trying it on needs a clear answer to "what if it doesn't fit?"
- **Proposed solution:** Publish the owner's policy, then let a customer choose a piece, a reason and "exchange size" or "return" from the order page. The owner approves, arranges collection, inspects and restocks. An exchange reserves the new size while the request is open.
- **Pages, components and systems affected:** `/returns`, `/order/:orderId`, `/account/orders/:id`, console orders, `backend/app/models.py`, `backend/app/api/commerce.py`.
- **Frontend requirements:** Request form, request timeline and a console queue.
- **Backend requirements:** Return requests and lines, rules for the allowed period, reservation, restock with a ledger entry, and refund record.
- **Customer or business benefit:** Lower purchase anxiety, and return reasons that improve sizing.
- **Technical reality:** _Reuse:_ reservations, stock ledger, order access from proposal 4. _Missing:_ policy and the whole workflow. _Database:_ two tables. _Third parties:_ courier collection, if Bosta offers it. _Risks:_ refunding a cash order needs a payment method decided by the owner. Check Egyptian consumer rules with a qualified adviser. Depends on proposals 4 and 7.

#### 13. Back-in-stock alerts for an exact size and colour

**Category:** ADD | **Evidence:** Verified gap | **Complexity:** M | **Priority:** Medium

- **Current state:** When a size is gone, `src/crew/ui/DropSignup.tsx` offers the general newsletter. It does not store the size wanted.
- **Problem or opportunity:** CREW loses the clearest demand signal it could have: who wants which piece, in which size.
- **Proposed solution:** Offer "Tell me if L in Petrol Blue returns". When the owner adds stock, send one email to people in order of request, in batches no larger than the stock added. Show waiting numbers beside each variant in the console.
- **Pages, components and systems affected:** `/shop/:slug`, `src/crew/ui/DropSignup.tsx`, `src/crew/admin/parts/ProductManager.tsx`, `backend/app/api/catalog.py`, `backend/app/api/admin.py`.
- **Frontend requirements:** A variant-aware form and a console demand column.
- **Backend requirements:** Alert records, a trigger on stock increase, rate limits and one-click removal.
- **Customer or business benefit:** Recovers sales that are already wanted, and guides restocking.
- **Technical reality:** _Reuse:_ sign-up component and stock adjustments. _Missing:_ variant interest records. _Database:_ one table with a unique email and variant pair. _Third parties:_ email from proposal 2. _Risks:_ an alert does not reserve a piece, and the email must say so.

#### 14. A garment inspection gallery

**Category:** ADD | **Evidence:** Creative opportunity | **Complexity:** L | **Priority:** High

- **Current state:** The product page has photos, artwork and a viewer with one zoom level. There are no fabric, stitching or print-texture close-ups.
- **Problem or opportunity:** The print is the reason to buy, and online it can only be seen from a distance.
- **Proposed solution:** Add "Inspect the piece". Points on the garment open real close-ups of print texture, fabric, cuff, hood and label. Support pinch, drag and keyboard zoom. A light slider moves between two real photos taken under different light, revealing the texture of the ink.
- **Pages, components and systems affected:** `/shop/:slug`, the viewer in `src/crew/pages/Product.tsx`, `src/crew/ui/Dialog.tsx`, `src/crew/ui/Picture.tsx`, `src/crew/styles/product.css`, product photo management.
- **Frontend requirements:** Point layer, multi-level zoom, image loading on request, a plain list of the same views and reduced-motion behaviour.
- **Backend requirements:** Named image roles, point positions, captions and alternative text.
- **Customer or business benefit:** Brings the reassurance of handling a garment closer, in a way that suits the artwork.
- **Technical reality:** _Reuse:_ gallery, dialog, responsive images. _Missing:_ real photography and image metadata. _Database:_ extend `product_images`, which already exists. _Third parties:_ a photographer; no new library needed. _Risks:_ generated images must not stand in for texture or stitching. Without real photos this should not launch. Needs durable images from proposal 3.

#### 15. Drops and collections the owner can publish

**Category:** ADD | **Evidence:** Verified gap (D20) | **Complexity:** L | **Priority:** High

- **Current state:** "Psychedelic Minds, Drop 02" is written into the pages. There is no collection page, and the live collection carries the retired name.
- **Problem or opportunity:** Launching Drop 03 needs a developer. Drop 02 would lose its home when it does.
- **Proposed solution:** Create a drop record with number, name, statement, artwork, order of pieces and state: draft, coming, live or archived. Give each drop a page at `/drops/:slug`. The home page and shop read the current drop. Past drops stay as an archive.
- **Pages, components and systems affected:** `src/app/App.tsx`, `src/crew/pages/Home.tsx`, `src/crew/pages/Shop.tsx`, `src/crew/pages/Looks.tsx`, `src/data/drops.ts`, `backend/app/models.py`, `backend/app/api/catalog.py`, the console.
- **Frontend requirements:** Drop page, archive, console editor with preview, and prerendering of published drops.
- **Backend requirements:** Drop create, edit and publish endpoints, public read, ordering and permission rules.
- **Customer or business benefit:** Drops become lasting places, and launches need no code.
- **Technical reality:** _Reuse:_ `collections` table, its endpoint and the `/looks` layout. _Missing:_ drop state and content. _Database:_ extend collections and product order. _Third parties:_ none. _Risks:_ prerendered pages need a rebuild or a runtime path when a drop is published. Avoid a general page builder. Depends on proposal 1.

#### 16. Scheduled launches with early access

**Category:** ADD | **Evidence:** Creative opportunity | **Complexity:** L | **Priority:** Medium

- **Current state:** The newsletter says "Hear about the next drop first", but there is no launch date, early access or timed release.
- **Problem or opportunity:** Drops are the natural rhythm of streetwear, and today a launch is only a deployment.
- **Proposed solution:** Before a launch, the black hole holds five hidden prints. Each scheduled reveal releases one. People on the list receive a personal early-access link. At the set time the hole opens and the shop goes live, with stock checked by the server. The date appears in Cairo time, with a calendar file.
- **Pages, components and systems affected:** `/`, `/drops/:slug`, `src/crew/horizon/Horizon.tsx`, `src/crew/ui/DropSignup.tsx`, `backend/app/api/commerce.py`, console drop editor.
- **Frontend requirements:** Countdown readable by screen readers, reveal states, early-access state and a still version for reduced motion.
- **Backend requirements:** Server-side release time, signed links, limits per customer and a check at checkout.
- **Customer or business benefit:** A reason to join the list and return on the day.
- **Technical reality:** _Reuse:_ horizon scene, newsletter, stock locking. _Missing:_ timed availability. _Database:_ release times and access grants. _Third parties:_ email. _Risks:_ launch traffic meets one API instance, so load-test first. The countdown must be real, never reset. Depends on proposals 2, 6 and 15.

#### 17. An order confirmation desk for cash on delivery

**Category:** ADD | **Evidence:** Verified gap; savings are a Hypothesis (H4) | **Complexity:** M | **Priority:** High

- **Current state:** Orders begin as "Waiting for confirmation", but the console offers no call list, contact attempt record or reason for a failed order.
- **Problem or opportunity:** A cash order costs the customer nothing to abandon. A wrong phone number is found only when the courier calls.
- **Proposed solution:** Add a daily queue sorted by waiting time. Each row has the phone number, a button to call and one to open WhatsApp with a written message. The owner records Confirmed, No answer or Wrong number. Repeated phone numbers and very large orders are marked for a look, never blocked automatically.
- **Pages, components and systems affected:** Console orders, `src/crew/admin/parts/OrderExplorer.tsx`, `src/crew/lib/phone.ts`, `backend/app/api/admin.py`.
- **Frontend requirements:** Phone-first queue, contact buttons, results and saved message text.
- **Backend requirements:** Contact attempts, failure reasons and a queue query.
- **Customer or business benefit:** Bad addresses are caught before shipping, and CREW learns its real refusal rate.
- **Technical reality:** _Reuse:_ order states, phone validation, audit log. _Missing:_ contact history. _Database:_ contact-attempt table and failure reason. _Third parties:_ none; an ordinary WhatsApp link needs no paid service. _Risks:_ staff see personal phone numbers, so limit roles. The owner must approve the message.

#### 18. Offers built around the five

**Category:** ADD | **Evidence:** Creative opportunity | **Complexity:** L | **Priority:** Medium

- **Current state:** There are no discount codes or sets. Variants have a sale price that the console cannot edit.
- **Problem or opportunity:** CREW cannot reward a launch list, a partner or someone who wants more than one world.
- **Proposed solution:** Support codes with dates, limits and minimum spend, and a set such as "Two worlds". The cart shows each piece settling into its place in the set, with the saving in plain numbers. The owner decides every value.
- **Pages, components and systems affected:** `/cart`, `/checkout`, `src/crew/shell/CartDrawer.tsx`, `src/crew/shell/CartLines.tsx`, `backend/app/api/commerce.py`, the console.
- **Frontend requirements:** Code field, set progress, saving lines and console editor.
- **Backend requirements:** One pricing function for cart and checkout, usage limits under a lock and discount lines saved on the order.
- **Customer or business benefit:** A reason to buy a second piece, and campaigns that can be measured.
- **Technical reality:** _Reuse:_ server totals and `sale_price_minor`. _Missing:_ a discount model. _Database:_ promotions, uses and order discount. _Third parties:_ none. _Risks:_ this changes commercial rules and needs approval. Discounts can weaken a limited-drop brand, so use sets and list rewards before general sales. Depends on proposal 5.

#### 19. Worn: reviews from people who own the piece

**Category:** ADD | **Evidence:** Verified gap | **Complexity:** L | **Priority:** Medium

- **Current state:** There are no reviews or customer photos.
- **Problem or opportunity:** Model photos are generated, so nothing yet shows the hoodie on a real customer.
- **Proposed solution:** After delivery, invite the buyer to add height, size worn, fit and an optional photo. Show them as "Worn by" cards, filtered by size. Display nothing until real entries exist, and mark each as a confirmed purchase.
- **Pages, components and systems affected:** `/shop/:slug`, `/account/orders/:id`, `src/crew/pages/Product.tsx`, `backend/app/models.py`, a console review queue.
- **Frontend requirements:** Entry form, cards, size filter and moderation queue.
- **Backend requirements:** Purchase check, one entry per bought piece, image checks, approval and deletion.
- **Customer or business benefit:** Honest fit evidence and proof that people wear CREW.
- **Technical reality:** _Reuse:_ delivered orders and upload checks. _Missing:_ the whole feature. _Database:_ review and photo tables with consent. _Third parties:_ none required. _Risks:_ negative reviews must not be hidden for being negative. Photos need consent and removal on request. Never seed with invented entries. Depends on proposals 2, 3 and 4.

#### 20. Measure the journey from campaign to delivery

**Category:** ADD | **Evidence:** Verified gap | **Complexity:** M | **Priority:** High

- **Current state:** The storefront records page views, product views, cart adds, searches and activity. It records no checkout steps, purchases or campaign source.
- **Problem or opportunity:** CREW cannot say where shoppers leave, or which post led to orders. The value of later proposals would stay a guess.
- **Proposed solution:** Record checkout start, field-error type, order placed, world opened and world-to-size choice. Keep the first campaign source for the visit. Count orders from the orders table, not browser events. Show one funnel: visit, product, cart, checkout, order, delivered.
- **Pages, components and systems affected:** `src/lib/insights.ts`, `/checkout`, `src/crew/pages/World.tsx`, `src/crew/pages/Content.tsx` (privacy text), `backend/app/api/analytics.py`, console analytics.
- **Frontend requirements:** New events, a visitor choice about measurement and the funnel view.
- **Backend requirements:** Allowed event types, campaign fields, daily totals and an order-to-visit link.
- **Customer or business benefit:** Money and effort go where they can be shown to help.
- **Technical reality:** _Reuse:_ event batching, Redis queue and event table. _Missing:_ types, source fields and totals. _Database:_ campaign columns and a daily summary. _Third parties:_ none; no external tracker is needed. _Risks:_ a lasting visitor ID needs a clear privacy explanation. Never store typed personal data in events.

### Category C: EXPAND

#### 21. A world pipeline for every future print

**Category:** EXPAND | **Evidence:** Verified gap | **Complexity:** XL | **Priority:** High

- **Current state:** Five worlds are built from cut-out artwork and described in `src/crew/world/scenes.json`. Text and colours sit in `src/crew/data/editorial.ts`.
- **Problem or opportunity:** CREW's strongest asset does not grow. A new piece has no world without a developer.
- **Proposed solution:** Turn a world into a packaged file: artwork layers, depths, tint, line and still image. A tool prepares a draft from new artwork, and a preview page lets the designer adjust depth and order. Automatic checks cover size, missing parts and a still fallback before publishing.
- **Pages, components and systems affected:** `src/crew/world/WorldCanvas.tsx`, `src/crew/world/scene.ts`, `src/crew/world/scenes.json`, `scripts/cut-worlds.py`, `scripts/cut-pops.py`, `src/crew/data/editorial.ts`.
- **Frontend requirements:** Loading a world by address, a preview and adjustment tool, and a graceful page for a piece without a world.
- **Backend requirements:** World reference and version on a product or drop, and asset storage.
- **Customer or business benefit:** Every drop arrives with its own universe, at a repeatable cost.
- **Technical reality:** _Reuse:_ renderer, cutting scripts and five proven examples. _Missing:_ a stable format, checks and a preview tool. _Database:_ world versions linked to drops. _Third parties:_ none. _Risks:_ artwork needs a designer's judgement, so do not promise one-click results. Begin with a file-based format, and build the visual editor only if new worlds are frequent. Depends on proposals 3 and 15.

#### 22. Let each world colour the whole purchase

**Category:** EXPAND | **Evidence:** Creative opportunity | **Complexity:** M | **Priority:** Medium

- **Current state:** Each world has a tint, a line and objects, but the atmosphere ends when the piece enters the cart.
- **Problem or opportunity:** The path from an extraordinary scene to an ordinary order could carry a trace of what was chosen.
- **Proposed solution:** Keep checkout calm and add three quiet moments. The cart line carries its world's thread colour. The receipt prints a line and object from that world. Each delivery stage uses a short world-specific phrase, with the plain status always first.
- **Pages, components and systems affected:** `src/crew/shell/CartLines.tsx`, `src/crew/ui/Receipt.tsx`, `src/crew/lib/receiptImage.ts`, `src/crew/ui/OrderProgress.tsx`, order emails.
- **Frontend requirements:** World-aware accents through existing tokens, receipt variants and contrast checks.
- **Backend requirements:** None at first. Emails need the world name with the order item.
- **Customer or business benefit:** A receipt people may want to keep, and a purchase that feels like CREW to the end.
- **Technical reality:** _Reuse:_ receipt image, tints, lines and cut-outs. _Missing:_ a rule for orders with several worlds. _Database:_ no change. _Third parties:_ none. _Risks:_ tint must not replace yellow for actions or carry meaning alone. Fix the order page first (proposal 4).

#### 23. An Arabic storefront, designed right to left

**Category:** EXPAND | **Evidence:** Verified gap | **Complexity:** XL | **Priority:** High

- **Current state:** The site is English only. It sells only in Egypt. Arabic work was started as an idea earlier and is paused.
- **Problem or opportunity:** Customers must read delivery, payment and sizing terms in English. The commercial effect is a hypothesis until measured.
- **Proposed solution:** Give Arabic its own addresses under `/ar`, a mirrored layout and Arabic display lettering with the same strange warmth. Start with the buying path, policies and emails, then the worlds. The artwork itself stays unchanged.
- **Pages, components and systems affected:** All customer routes, `src/app/App.tsx`, `src/crew/crew.css`, `src/crew/styles/`, `src/lib/useSeo.ts`, `scripts/prerender.mjs`, `src/crew/lib/egypt.ts`, order emails.
- **Frontend requirements:** Text catalogue, direction-aware CSS, language switch, number formats, language links for search engines and mirrored gestures.
- **Backend requirements:** Translated product and drop text, language saved on orders and Arabic emails.
- **Customer or business benefit:** CREW speaks to its home market in its own language.
- **Technical reality:** _Reuse:_ tokens, prerendering, governorate data. _Missing:_ text separation, font and translation. _Database:_ translation fields. _Third parties:_ a licensed Arabic font and an Egyptian copywriter. _Risks:_ machine translation would harm the voice. Every later feature needs both languages, so settle the text system before building many new pages.

#### 24. Transmissions: the stories behind the prints

**Category:** EXPAND | **Evidence:** Creative opportunity | **Complexity:** M | **Priority:** Low

- **Current state:** Each print has one line and a short text. The About page's story, making and belief fields are empty, waiting for the owner.
- **Problem or opportunity:** The artwork is full of symbols that nobody explains.
- **Proposed solution:** Publish short illustrated pieces called Transmissions: one print, one idea, one process. Readers move across the artwork as its details are explained, from first sketch to printed cloth. Each ends at the piece itself.
- **Pages, components and systems affected:** New `/transmissions` pages, `src/crew/data/about.ts`, `src/crew/pages/Content.tsx`, product pages, `scripts/prerender.mjs`.
- **Frontend requirements:** Article layout, artwork close-up path, plain reading mode and share images.
- **Backend requirements:** None at first; keep articles as reviewed files in the repository. Add a console editor only if publishing becomes regular.
- **Customer or business benefit:** Gives people a reason to care, and search engines something original to find.
- **Technical reality:** _Reuse:_ artwork, prerendering, page styles. _Missing:_ real stories, sketches and author approval. _Database:_ no change at first. _Third parties:_ none. _Risks:_ no history or process may be invented. If the owner cannot supply material regularly, publish one good story per drop.

#### 25. The CREW passport

**Category:** EXPAND | **Evidence:** Creative opportunity | **Complexity:** L | **Priority:** Low

- **Current state:** The account is practical: orders, addresses and profile. Owning a piece changes nothing.
- **Problem or opportunity:** Buying from a drop could mean joining something.
- **Proposed solution:** Give each customer a passport where a delivered piece stamps its world. A stamp opens a small reward, such as a wallpaper, the world's sound or early access. Customers can hide or delete it. There are no points, levels or expiry pressure.
- **Pages, components and systems affected:** `/account`, `src/crew/pages/Account.tsx`, `src/crew/horizon/voyageSound.ts`, `backend/app/api/profile.py`, launches from proposal 16.
- **Frontend requirements:** Passport page, stamp design, reward downloads and an empty state that invites without pushing.
- **Backend requirements:** Stamps calculated from delivered orders, removed after a return, plus protected rewards.
- **Customer or business benefit:** A reason to come back that suits the brand better than points.
- **Technical reality:** _Reuse:_ accounts, delivered state, sound engine. _Missing:_ ownership logic and reward art. _Database:_ a grants table; stamps can be calculated. _Third parties:_ none. _Risks:_ guests need to claim orders first (proposal 4). With one drop there is little to collect, so wait for a second.

#### 26. Scan the hoodie, enter its world

**Category:** EXPAND | **Evidence:** Creative opportunity | **Complexity:** L | **Priority:** Low

- **Current state:** Worlds open only from product pages. The garment has no link back to them.
- **Problem or opportunity:** After delivery, the physical piece and its digital world separate.
- **Proposed solution:** Print a small code on the inner label or tag. Scanning opens that print's world, with the owner's care guide and the artwork's story. A later version can use a unique code, so an owner can add the piece to their passport.
- **Pages, components and systems affected:** New `/w/:code` route, `src/crew/world/WorldCanvas.tsx`, `src/crew/pages/World.tsx`, the console, garment labels.
- **Frontend requirements:** Fast phone-first entry, still fallback, care content and a clear link to the shop.
- **Backend requirements:** None for one code per design. Unique codes need generation, one-time claiming and abuse limits.
- **Customer or business benefit:** The hoodie becomes a door that friends will ask about.
- **Technical reality:** _Reuse:_ the five worlds and the existing address handling. _Missing:_ labels and a lasting address. _Database:_ none for version one; a codes table later. _Third parties:_ a label printer. _Risks:_ a printed code cannot be changed, so buy a permanent domain first. A copied code proves nothing about authenticity, and the site must not claim that it does.

#### 27. Guest worlds: an artist collaboration programme

**Category:** EXPAND | **Evidence:** Creative opportunity | **Complexity:** L | **Priority:** Low

- **Current state:** The contact page invites artists to pitch an idea, but the pitch becomes an ordinary message.
- **Problem or opportunity:** CREW's format of one print and one world is a natural invitation to other artists.
- **Proposed solution:** Open a call with a clear brief and closing date. Artists submit a portfolio link and an idea. Chosen artists receive a drop page, a world and visible credit on the garment and site. Terms and payment are published before anyone submits.
- **Pages, components and systems affected:** New `/collaborate` page, `/contact`, `src/crew/pages/Content.tsx`, drop pages, console inbox.
- **Frontend requirements:** Open-call page, submission form, artist credit and artist page.
- **Backend requirements:** Submission record, review states, private notes and rate limits.
- **Customer or business benefit:** Fresh artwork, new audiences and a cultural role in Egypt's art scene.
- **Technical reality:** _Reuse:_ contact form, inbox, drops and world pipeline. _Missing:_ programme rules. _Database:_ submissions and artist credit. _Third parties:_ legal review of rights and payment. _Risks:_ accept links rather than files at first, to avoid storage and rights problems. Never use submitted work without a signed agreement. Depends on proposals 11, 15 and 21.

#### 28. Postcards from the worlds

**Category:** EXPAND | **Evidence:** Creative opportunity | **Complexity:** S | **Priority:** Low

- **Current state:** The receipt can be saved as a picture. The worlds, which people are more likely to share, cannot.
- **Problem or opportunity:** Visitors who take a screenshot also capture buttons, and the image carries no way back.
- **Proposed solution:** Add "Send a postcard" inside each world. It captures the current view without controls, adds the line and the CREW mark, and offers story, square and wallpaper sizes. The phone's own share menu does the rest.
- **Pages, components and systems affected:** `src/crew/pages/World.tsx`, `src/crew/world/WorldCanvas.tsx`, `src/crew/lib/receiptImage.ts`.
- **Frontend requirements:** Capture, layout for three sizes, share or download, and a prepared still when capture is unavailable.
- **Backend requirements:** None. A campaign tag in the shared address can use proposal 20.
- **Customer or business benefit:** Customers spread the artwork in a form CREW designed.
- **Technical reality:** _Reuse:_ receipt image drawing, the world renderer and fonts. _Missing:_ capture from the scene. _Database:_ no change. _Third parties:_ none. _Risks:_ high-resolution capture can strain weaker phones, so limit its size. No picture should be shared without the visitor's action.

#### 29. Online payment, with deposits for limited drops

**Category:** EXPAND | **Evidence:** Verified gap | **Complexity:** XL | **Priority:** Medium

- **Current state:** Cash on delivery is the only method, in both `backend/app/integrations/payments.py` and checkout.
- **Problem or opportunity:** Some customers prefer to pay ahead, and limited pieces can be tied up by orders that are later refused.
- **Proposed solution:** Add a hosted payment page from a provider licensed in Egypt, for cards and mobile wallets. Keep cash as an equal choice. For chosen drops, the owner may require a small deposit, taken off the amount paid at the door.
- **Pages, components and systems affected:** `/checkout`, `/order/:orderId`, `backend/app/integrations/payments.py`, `backend/app/api/commerce.py`, `backend/app/api/webhooks.py`, `backend/app/models.py`, console finance.
- **Frontend requirements:** Method choice, return and failure states, and clear paid and remaining amounts.
- **Backend requirements:** Payment attempts, signed webhooks, expiry of unpaid stock, refunds and daily matching with the provider.
- **Customer or business benefit:** More ways to buy, earlier cash and firmer commitment on limited pieces.
- **Technical reality:** _Reuse:_ payments table, reservations, repeat protection. _Missing:_ a provider and every online state. _Database:_ attempts, references and refunds. _Third parties:_ a payment provider, business documents and fees. Compare current Egyptian providers before choosing. _Risks:_ the highest-risk change here. Card details must never touch CREW's servers. It changes payment logic and needs separate written approval. Depends on proposals 2, 5 and 12.

#### 30. Plan the next drop from real demand

**Category:** EXPAND | **Evidence:** Verified gap | **Complexity:** L | **Priority:** Medium

- **Current state:** Stock changes are recorded and sales are stored by size and colour, but the console does not combine them.
- **Problem or opportunity:** Each colour and size combination ties up money. Twenty variants for each of five designs is already 100 decisions per drop.
- **Proposed solution:** Add a planning view that compares sold, returned, waiting and remaining pieces by design, colour and size. Show how long each variant was in stock, so a sold-out size is not mistaken for low demand. Let the owner save a production plan and compare it with results later.
- **Pages, components and systems affected:** Console inventory and analytics, `src/crew/admin/parts/ProductManager.tsx`, `src/crew/admin/parts/BusinessMetrics.tsx`, `backend/app/api/analytics.py`, `backend/app/models.py`.
- **Frontend requirements:** Variant grid, period choice, plan editor and spreadsheet export protected against formula injection.
- **Backend requirements:** Daily stock history, sales and returns by variant, waiting counts and saved plans.
- **Customer or business benefit:** Less money in slow stock and fewer missed sizes.
- **Technical reality:** _Reuse:_ stock ledger, order items, reservations. _Missing:_ stock history and cost per piece. _Database:_ daily stock snapshot and plan tables. _Third parties:_ none. _Risks:_ one drop is too little for forecasting, so show facts and sample sizes and avoid predictions. Depends on proposals 12, 13 and 20.

## 8. Top 5 Recommended Priorities

### 8.1 Why these five come first

| Order | Proposal                                                    | Why it comes before new features                                                                                       |
| ----- | ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| 1     | **2. Make every order, message and reset reach a person**   | A shop that does not know it has an order cannot serve it. Much of the work is adding credentials to code that exists  |
| 2     | **1. Stop deploys from overwriting the owner's catalogue**  | It is small, and it protects prices. Every other proposal that includes a backend deploy would trigger the fault again |
| 3     | **5. A checkout that is safe to retry and never surprises** | It protects the moment money is agreed. Duplicate orders cost stock, courier fees and trust                            |
| 4     | **4. An order page that stays true, for guests too**        | Guest checkout is the main path, and those customers cannot follow their orders today                                  |
| 5     | **3. Make backups, product photos and clean-up dependable** | Its value is invisible until the day it decides whether the business can recover                                       |

All five repair verified defects. None is a design preference.

### 8.2 The first five creative choices, once those are done

These answer a different question: what would make CREW more itself?

1. **14. Garment inspection gallery**, because the print is the product.
2. **15. Drops the owner can publish**, because the other drop ideas need it.
3. **21. World pipeline**, because it lets the best asset grow.
4. **16. Scheduled launches with early access**, because it turns a release into an event.
5. **22. Worlds through the purchase**, because it adds character at modest cost.

### 8.3 Full ranking

Proposals are ordered by priority group, then by total score, with lower cost breaking ties. Scores run from 1 (little effect) to 5 (strong effect). For **Cost**, 5 means cheap to build. These are professional judgements based on the evidence above. They are not measured results, because CREW does not yet record enough data to calculate returns (proposal 20).

| Rank | Proposal                                                        | Priority | Size | Conversion | Experience | Distinctiveness | Operations | Revenue | Reliability | Speed | Cost | Scale | Total |
| ---- | --------------------------------------------------------------- | -------- | ---- | ---------- | ---------- | --------------- | ---------- | ------- | ----------- | ----- | ---- | ----- | ----- |
| 1    | 2. Make every order, message and reset reach a person           | Critical | M    | 4          | 4          | 1               | 5          | 4       | 5           | 2     | 3    | 4     | 32    |
| 2    | 1. Stop deploys from overwriting the owner's catalogue          | Critical | S    | 2          | 2          | 1               | 5          | 4       | 5           | 1     | 5    | 5     | 30    |
| 3    | 5. A checkout that is safe to retry and never surprises         | Critical | M    | 4          | 4          | 1               | 4          | 5       | 5           | 1     | 3    | 3     | 30    |
| 4    | 4. An order page that stays true, for guests too                | Critical | M    | 2          | 5          | 2               | 4          | 2       | 5           | 1     | 3    | 3     | 27    |
| 5    | 3. Make backups, product photos and clean-up dependable         | Critical | M    | 1          | 1          | 1               | 4          | 3       | 5           | 1     | 4    | 4     | 24    |
| 6    | 8. Complete the product facts and size guide                    | High     | M    | 5          | 5          | 2               | 3          | 4       | 2           | 1     | 4    | 4     | 30    |
| 7    | 6. Stock and filters that tell the truth                        | High     | S    | 4          | 4          | 1               | 3          | 4       | 4           | 2     | 4    | 3     | 29    |
| 8    | 15. Drops and collections the owner can publish                 | High     | L    | 2          | 3          | 4               | 5          | 4       | 2           | 1     | 2    | 5     | 28    |
| 9    | 12. Returns and exchanges, from request to restock              | High     | L    | 4          | 5          | 1               | 4          | 3       | 3           | 1     | 2    | 4     | 27    |
| 10   | 14. A garment inspection gallery                                | High     | L    | 5          | 5          | 4               | 1          | 4       | 1           | 2     | 2    | 3     | 27    |
| 11   | 21. A world pipeline for every future print                     | High     | XL   | 1          | 4          | 5               | 4          | 3       | 2           | 2     | 1    | 5     | 27    |
| 12   | 10. Clean page delivery: no jumps, false pages or unnamed links | High     | M    | 3          | 4          | 1               | 1          | 3       | 3           | 5     | 4    | 2     | 26    |
| 13   | 11. A message inbox in the console                              | High     | M    | 2          | 4          | 1               | 5          | 2       | 4           | 1     | 4    | 3     | 26    |
| 14   | 17. An order confirmation desk for cash on delivery             | High     | M    | 2          | 3          | 1               | 5          | 4       | 3           | 1     | 4    | 3     | 26    |
| 15   | 7. A courier flow the owner controls                            | High     | L    | 2          | 3          | 1               | 5          | 3       | 5           | 1     | 2    | 4     | 26    |
| 16   | 23. An Arabic storefront, designed right to left                | High     | XL   | 5          | 5          | 2               | 2          | 5       | 1           | 1     | 1    | 4     | 26    |
| 17   | 20. Measure the journey from campaign to delivery               | High     | M    | 4          | 1          | 1               | 4          | 4       | 2           | 1     | 3    | 5     | 25    |
| 18   | 9. Console figures and actions the owner can trust              | High     | M    | 1          | 1          | 1               | 5          | 3       | 4           | 2     | 3    | 4     | 24    |
| 19   | 16. Scheduled launches with early access                        | Medium   | L    | 3          | 4          | 5               | 3          | 5       | 1           | 1     | 2    | 4     | 28    |
| 20   | 29. Online payment, with deposits for limited drops             | Medium   | XL   | 4          | 4          | 1               | 4          | 5       | 3           | 1     | 1    | 4     | 27    |
| 21   | 13. Back-in-stock alerts for an exact size and colour           | Medium   | M    | 3          | 4          | 2               | 2          | 4       | 1           | 1     | 3    | 4     | 24    |
| 22   | 22. Let each world colour the whole purchase                    | Medium   | M    | 3          | 4          | 5               | 1          | 2       | 1           | 1     | 3    | 3     | 23    |
| 23   | 18. Offers built around the five                                | Medium   | L    | 4          | 3          | 3               | 2          | 4       | 1           | 1     | 2    | 3     | 23    |
| 24   | 19. Worn: reviews from people who own the piece                 | Medium   | L    | 4          | 4          | 3               | 2          | 3       | 1           | 1     | 2    | 3     | 23    |
| 25   | 30. Plan the next drop from real demand                         | Medium   | L    | 1          | 1          | 1               | 5          | 4       | 2           | 1     | 2    | 5     | 22    |
| 26   | 28. Postcards from the worlds                                   | Low      | S    | 2          | 3          | 4               | 1          | 2       | 1           | 1     | 5    | 3     | 22    |
| 27   | 25. The CREW passport                                           | Low      | L    | 2          | 4          | 5               | 1          | 3       | 1           | 1     | 2    | 3     | 22    |
| 28   | 27. Guest worlds: an artist collaboration programme             | Low      | L    | 1          | 3          | 5               | 2          | 3       | 1           | 1     | 2    | 4     | 22    |
| 29   | 24. Transmissions: the stories behind the prints                | Low      | M    | 2          | 4          | 4               | 1          | 2       | 1           | 1     | 3    | 3     | 21    |
| 30   | 26. Scan the hoodie, enter its world                            | Low      | L    | 1          | 4          | 5               | 1          | 2       | 1           | 1     | 2    | 3     | 20    |

## 9. Dependencies and Implementation Risks

### 9.1 Dependencies between proposals

```mermaid
flowchart TD
  P1[1 Protect catalogue] --> P8[8 Facts and sizes]
  P1 --> P15[15 Drops]
  P2[2 Messages reach people] --> P4[4 Order page]
  P2 --> P13[13 Stock alerts]
  P2 --> P7[7 Courier flow]
  P3[3 Backups and storage] --> P14[14 Garment inspection]
  P3 --> P19[19 Worn reviews]
  P3 --> P21[21 World pipeline]
  P4 --> P12[12 Returns]
  P4 --> P19
  P4 --> P22[22 Worlds in purchase]
  P4 --> P25[25 Passport]
  P5[5 Safe checkout] --> P18[18 Offers]
  P5 --> P29[29 Online payment]
  P6[6 True stock] --> P16[16 Launches]
  P7 --> P12
  P12 --> P29
  P12 --> P30[30 Demand planning]
  P13 --> P30
  P15 --> P16
  P15 --> P21
  P20[20 Measurement] --> P30
  P11[11 Inbox] --> P27[27 Guest worlds]
  P21 --> P27
```

Proposals 9, 10, 17, 23, 24, 26 and 28 can begin on their own. Proposal 26 needs a permanent domain, and proposal 23 is easier before many new pages are added.

### 9.2 Main risks

| Risk                                              | Where                                   | How to reduce it                                                                                  |
| ------------------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------- |
| A deploy changes live prices or archives products | Every backend release before proposal 1 | Do proposal 1 first, and compare live data with the seed before releasing it                      |
| There is no place to rehearse                     | All backend work                        | Create a staging environment with its own database and test credentials before proposals 7 and 29 |
| Courier switched on too early                     | 7                                       | Do not add the Bosta key until handover waits for confirmation                                    |
| Unfinished work lost on restart                   | 2, 7, 13                                | Use one shared database-backed worker. A separate message system is not needed at this size       |
| One API instance far from customers               | 16, and possibly all pages              | Measure from Egypt, then load-test before considering a move or a second instance                 |
| Personal data in new places                       | 2, 3, 4, 11, 17, 19, 20                 | Limit roles, set expiry periods, update the privacy page and avoid personal data in logs          |
| Content arrives late                              | 8, 12, 14, 24                           | Ask for measurements, policy and photos now. Code cannot replace them                             |
| Two efforts change the console                    | 9, 11, 17                               | Agree on data first, and merge the current redesign before adding screens                         |
| Immersion slows the site                          | 14, 16, 21, 22                          | Keep the present budgets, load on request and keep a still version                                |
| Scope outgrows a small team                       | All XL items                            | Release in slices and stop when a slice does not earn its keep                                    |

### 9.3 Approvals only the owner can give

- Email, Discord, storage and Bosta credentials, entered by the owner directly.
- Fabric, care and measurements for each size.
- Delivery fees. The shop shows EGP 7, free from EGP 100, and nobody has confirmed them.
- The returns policy and terms of sale, with legal advice where needed.
- Any change to checkout rules, discounts or payment.
- Real photographs, brand stories and artist terms.
- A permanent domain name.

## 10. Suggested Development Roadmap

The order matters more than dates. Each phase ends with a check that decides whether to continue.

```mermaid
flowchart LR
  A[Phase 1<br/>Safe to sell<br/>1, 2, 3, 4, 5] --> B[Phase 2<br/>Clear to buy and run<br/>6, 7, 8, 9, 10, 11, 17, 20]
  B --> C[Phase 3<br/>Drops as places<br/>12, 13, 14, 15, 16, 21, 22, 28]
  C --> D[Phase 4<br/>Wider reach<br/>18, 19, 23, 29, 30]
  D --> E[Phase 5<br/>Culture<br/>24, 25, 26, 27]
```

| Phase                   | Proposals                      | Finished when                                                                                                                                                                             |
| ----------------------- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Safe to sell         | 1, 2, 3, 4, 5                  | A test order alerts the owner, reaches the customer by email, opens on another phone, survives a dropped connection, and can be restored from a backup. An edited price survives a deploy |
| 2. Clear to buy and run | 6, 7, 8, 9, 10, 11, 17, 20     | Filters match real stock, facts are confirmed, console totals match the database, and the funnel shows real visits through to delivery                                                    |
| 3. Drops as places      | 12, 13, 14, 15, 16, 21, 22, 28 | The owner can prepare and publish a drop with a world, without a code change                                                                                                              |
| 4. Wider reach          | 18, 19, 23, 29, 30             | Each addition is compared with the baseline from phase 2                                                                                                                                  |
| 5. Culture              | 24, 25, 26, 27                 | There is a second drop, and real stories and partners to support them                                                                                                                     |

If Arabic (23) is certain to happen, move its text system into phase 2. That avoids changing every new page twice. The full translation can stay in phase 4.

**Quick wins inside phase 1 and 2:** the create-only seed, a checkout key that survives a retry, the order page refresh, the combined filter, the five missing link names and the retired name.

## 11. Final Recommendations

1. **Pause new features until phase 1 is complete.** The storefront can already attract people. The next task is to look after them once they order.
2. **Avoid backend deploys until proposal 1 is ready**, or check the catalogue straight after each one.
3. **Leave Bosta off for now.** Its missing key is currently preventing unconfirmed orders from being sent out.
4. **Keep the architecture.** One API, PostgreSQL, Redis and a small worker are enough. Nothing here calls for microservices, a new framework or Three.js.
5. **Use the brand guide as the judge.** Yellow means action, paper means business, and space means wonder. The console should follow the same rules.
6. **Invest in what others cannot copy.** Worlds, inspection of real garments and drops with a story will separate CREW more than a longer list of ordinary shop features.
7. **Collect the missing facts now.** Measurements, fabric, returns policy, contact details and real photos are holding back more value than any line of code.
8. **Measure before deciding on phase 4.** Discounts, online payment and larger drops should answer evidence from CREW's own customers.

### Appendix: what was and was not inspected

**Inspected:** routes, pages, stores, services and styles in `src/`; API, models, migrations, integrations and jobs in `backend/app/`; the Worker; build scripts; GitHub workflows and their recent runs; Railway's production services and variable names, without reading values; 20 live addresses on two screen sizes; and the local purchase, order, contact, filter and console flows.

**Not inspected or not certain:**

- Values of production secrets, and the content of the production database.
- Neon's backup history and settings.
- Real email delivery and Bosta's live behaviour, because neither is configured.
- Signed-in customer and console pages on the live site. These were reviewed locally.
- Safari and Firefox, physical phones, and screen readers.
- Behaviour under heavy traffic.
- PostgreSQL-specific race conditions. Local tests used SQLite.
- Conversion, refusal and return rates. CREW does not record them, so this document gives no such figures.

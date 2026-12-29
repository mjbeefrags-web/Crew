# CREW: the project from A to Z

A guide to read before an interview about this project. It covers what the
project is, how every part works and connects, the maths and physics
behind the visuals, and the lessons learned building it. File paths are
given so you can open the real code while you read.

---

## 1. The 30-second pitch

CREW is an online store for a psychedelic streetwear brand in Egypt. The
look of the site is built around a **black hole**: the logo has one, the
home page shows a black hole ray traced live from the real equations, and every
page change is the page being "sucked into" a hole and thrown back out.

Underneath the art it is a complete store:

- catalogue, cart, checkout (cash on delivery) and accounts. Google and
  Facebook sign-in is written but off until its keys are set;
- an admin console for the three owners with business charts, orders and
  products;
- courier hand-over to Bosta;
- monitoring that can post to two Discord channels;
- automatic deploys with health checks and automatic rollback.

**Stack in one line:** React 19 + TypeScript + Vite on a Cloudflare Worker
for the shop; FastAPI + SQLAlchemy (async) + Postgres (Neon) on Railway for
the API; Redis for caching, rate limits and queues; GitHub Actions for CI/CD.

---

## 2. Bird's-eye architecture

```
 Browser
   │  https://crewww-storefront...workers.dev
   ▼
 Cloudflare Worker (worker/index.js)
   ├── /api/*  ──proxy──►  Railway: FastAPI (backend/app)
   │                         ├── Postgres on Neon (data)
   │                         ├── Redis (cache, rate limits, analytics queue)
   │                         ├── Bosta API (courier)
   │                         ├── Gmail SMTP (password reset, order emails)
   │                         └── Discord webhooks (business + devops)
   └── everything else ──►  static files (prerendered HTML, JS, CSS, images)

 GitHub Actions: CI → Deploy (Railway + Cloudflare) → live checks → rollback
                 Uptime watch, daily report, failure alerts → Discord
```

**Why the Worker proxies `/api/*`** (the most important design decision,
learned the hard way, see Lessons §10.1): the shop and the API live on
different sites (`workers.dev` and `railway.app`). Browsers do not send a
site's cookies on requests coming from another site, so the cart cookie and
the sign-in cookie were lost. Making the browser talk only to the shop's own
address makes those cookies first-party, so they work.

---

## 3. The backend (`backend/app`)

### 3.1 Shape

| Folder | What lives there |
|---|---|
| `main.py` | App factory: middleware, CORS, gzip, request ids, alerting |
| `api/` | HTTP routes: `auth`, `oauth`, `catalog`, `commerce`, `profile`, `admin`, `analytics`, `webhooks`, `system` |
| `core/` | Cross-cutting: `config`, `security`, `rbac`, `ratelimit`, `cache`, `audit`, `errors`, `egypt` |
| `models.py` | SQLAlchemy tables |
| `schemas.py` | Pydantic v2 input/output models (validation lives here) |
| `db/` | Async engine and session |
| `integrations/` | Bosta, Discord, email |
| `analytics/` | Batched event queue and business metrics |
| `ai/` | The owners' advisor (retrieval over a corpus) |
| `predeploy.py`, `seed.py` | Migrations + missing products before each deploy |

**Layering:** route → dependency injection (`Depends(get_session)`,
`Depends(current_user)`, `Depends(get_settings)`) → SQLAlchemy → Postgres.
Settings come only from environment variables (`core/config.py`, Pydantic
Settings), and production refuses to start with unsafe values (short JWT
secret, `DEBUG=true`, wildcard origins).

### 3.2 Data model (main tables)

- **People:** `users`, `addresses`, `social_accounts`, `refresh_sessions`,
  `password_reset_tokens`
- **Catalogue:** `products`, `product_variants` (size × colour, price, stock),
  `product_images`, `categories`, `collections`
- **Stock:** `inventory_adjustments` (every change, with a reason),
  `inventory_reservations`
- **Buying:** `carts`, `cart_items`, `orders`, `order_items`, `payments`,
  `wishlists`
- **Other:** `email_outbox`, `analytics_events`, `newsletter_subscriptions`,
  `contact_messages`, `admin_audit_log`

**Money is stored as integers in minor units** (`price_minor`,
`total_minor`): 1,000 EGP is `100000`. Never floats, so no rounding errors.

Schema changes go through **Alembic** migrations; Railway runs
`python -m app.predeploy` (migrate, then add missing products) **before** the
new version takes traffic. If it fails, the old version keeps serving.

### 3.3 Authentication

- **Passwords:** hashed with `pwdlib`'s recommended hasher (Argon2).
- **Access token:** a JWT (HS256), lives **10 minutes**, kept only in
  memory in the browser (zustand `authStore`), sent as
  `Authorization: Bearer`.
- **Refresh token:** a random value in an **HttpOnly, Secure cookie**,
  lives **14 days**. The database stores only its **hash**
  (`refresh_sessions.token_hash`), so a database leak does not leak
  sessions.
- **Rotation:** every `/auth/refresh` revokes the old refresh session and
  issues a new one. A stolen, already-used token stops working.
- **Origin check** on refresh/session, so another site can't trigger it.
- **Frontend side** (`src/services/apiClient.ts`): on a 401, it refreshes
  once and retries. Several requests failing at once share **one** refresh
  call (`refreshFlight` promise), instead of racing and invalidating each
  other's tokens.
- **Social sign-in** (`api/oauth.py`): standard OAuth 2 code flow with a
  `state` value; a provider's button only appears when its keys are set.
- **Password reset:** one-time hashed token, emailed through Gmail.
- **Admin access:** role-based (`core/rbac.py`), **deny by default**, checked
  on the server, never trusted from React. Admin actions are written to
  `admin_audit_log`.

### 3.4 Cart and checkout

- A guest gets a cart identified by an HttpOnly cookie (`crewww_cart`).
  Signing in attaches the guest cart to the account.
- **Checkout** (`api/commerce.py: checkout`) is the most careful code in the
  project:
  1. **Idempotency key** header (`Idempotency-Key`): if the same key comes
     again (double click, network retry), the same order is returned instead
     of creating a second one. A key reused by someone else is a 409.
  2. **One transaction** (`async with session.begin()`).
  3. **Row locks:** the variants are read `with_for_update()`, in one query
     and always in the same order, so two shoppers can't both buy the last item.
  4. Stock checked, prices taken **from the database, never from the
     browser**.
  5. Order saved, stock decreased, each change logged in
     `inventory_adjustments`.
  6. Payment is cash on delivery (a `COD-…` payment record).
  7. The emails are saved in `email_outbox` **in the same transaction** (the
     outbox pattern), so an order can't exist without its email.
  8. After the customer has their answer: send the emails, Discord note, Bosta
     hand-over. These never block or fail the order; a failed email is
     retried for about a day.
- **Lost answers:** if the reply never arrives, `GET /checkout/attempt` with
  the same key says whether the order went through.
- **Changed prices:** the browser sends the total it showed. If the server's
  total differs, the answer is a 409 `price_changed` and the customer decides.
- **No deadlocks:** everything that locks stock (checkout, cancelling an
  order, the clean-up job) locks it in the same order, by id. Before that, two
  orders with the same items in opposite order could each wait for the other,
  and PostgreSQL would cancel one. `tests/test_stock_locks.py` races shoppers
  against each other on a real PostgreSQL.
- **Delivery rule:** standard 7 EGP (`700` minor), free from 100 EGP
  (`10000` minor). The storefront offers only standard now; the API still
  accepts "express" for older clients. (The real fees are an owner decision
  still to confirm.)
- **Validation twice:** in the browser for quick feedback, and again in
  Pydantic (`schemas.py`, `core/egypt.py`): Egyptian mobile
  (`01[0125]` + 8 digits), one of the 27 governorates, 5-digit postcode,
  names made of letters, a map pin that must be inside Egypt. Never trust
  the client.

### 3.5 Performance and resilience inside the API

- **Read-through cache** (`core/cache.py`): a tiny in-process copy in front
  of Redis, because each network round trip to Redis/Neon costs
  ~100–150 ms. Invalidation uses a **generation counter**: bump one number
  and every old key is retired, without listing keys.
- **Rate limits** (`core/ratelimit.py`): fixed window counters in Redis
  (`INCR` + `EXPIRE`). The client IP comes from the Worker's
  `X-Edge-Client-IP` header, **only** when it carries the shared secret
  (`EDGE_PROXY_SECRET`, compared with `hmac.compare_digest`), so it can't be
  forged.
- **Analytics queue** (`analytics/queue.py`): page-view beacons go into a
  capped Redis list and are written in batches, after 15 minutes or 5,000
  events, so a quiet shop's Postgres can sleep. The owner's analytics pages
  write what is waiting first. If Redis is down it writes directly. Never
  used for money.
- **Request middleware** (`main.py`): every request gets an
  `X-Request-ID`, a structured log line, and a DevOps Discord alert on
  crashes, 5xx or requests slower than 3 s (each alert at most once per
  10 minutes).
- **Health:** `/api/health` (process is up) and `/api/ready` (database
  reachable). Railway waits for `/api/ready` before switching traffic.

### 3.6 Integrations

- **Bosta** (`integrations/bosta.py`): creates a cash-on-delivery delivery
  after checkout and stores the tracking number; a webhook moves the order
  forward (shipped, delivered). Anything unusual goes to Discord for a human.
- **Discord** (`integrations/discord.py`): two channels. *Business*: new
  orders, courier updates, daily numbers. *DevOps*: errors, slow requests,
  failed hand-overs, failed deploys. Fire-and-forget, never raises, never
  pings `@everyone`.
- **AI advisor** (`ai/advisor.py`): retrieval over a written corpus plus the
  live metrics. Works offline with a deterministic local provider; an
  OpenAI-compatible API can be plugged in by env vars, falling back to
  local on failure.

---

## 4. How the frontend connects to the backend

```
Component  →  react-query hook  →  service (src/services/api*.ts)
           →  apiRequest() (apiClient.ts)  →  fetch("/api/v1/...", credentials: "include")
```

- **Two data modes** (`src/config/runtime.ts`): `VITE_DATA_MODE=api` uses the
  real API; `mock` uses in-memory services (for design work and tests).
  The same interfaces (`src/domain/service.ts`) are implemented by both.
- **Server state** (catalogue, orders) lives in **react-query** (caching,
  retries). **Client state** (cart lines, session, UI) lives in **zustand**
  stores (`src/state/`).
- **Optimistic cart:** adding a piece updates the cart on screen at once,
  saves it to `localStorage`, then syncs with the server and adopts the
  server's answer.
- **Backup catalogue** (`services/backupCatalog.ts`): every deploy saves a
  snapshot of the live catalogue next to the site. If the API is down
  (network error or 5xx), the shop shows that copy with a notice that
  ordering is paused. Real data only, never used for checkout.
- **Prerendering** (`scripts/prerender.mjs`): public pages are rendered to
  real HTML at build time, so the first paint doesn't wait for JavaScript;
  React then **hydrates** that HTML. Cart, checkout, account and admin stay
  client-rendered because they are personal.

---

## 5. The frontend structure (`src/`)

| Path | What it is |
|---|---|
| `app/App.tsx` | Routes (React Router 7) |
| `crew/pages/` | Home, Shop, Product, Looks (the lineup), Commerce (cart/checkout/order), Account, Saved, Content (about, contact, policies), World |
| `crew/shell/` | Header, Footer, CartDrawer, PageCurtain (page change), Guide (the map in the hole), NextStop, layout |
| `crew/horizon/` | All the black holes (WebGL, 2D canvas, flight) |
| `crew/world/` | The five worlds inside the prints, and the falls between them |
| `crew/sound/` | The hole's voice and the one sound switch |
| `crew/lib/` | Motion helpers, money, Egypt data, delivery rules |
| `crew/admin/` | Owners' console: metrics, charts, orders, products, AI |
| `crew/ui/` | Reusable parts: dialog, address fields, map, receipt |
| `lib/` | Device tier, graphics budget, reduced motion, SEO |
| `services/`, `state/`, `domain/` | Data layer, stores, types |

**Design system:** CSS custom properties as tokens (`--space`,
`--rgb-disk` for the gold, etc.), cascade `@layer`s, a fixed breakpoint
scale (420/560/760/900/1024), and a lint script (`npm run lint:css`) that
fails the build on raw colours or off-scale breakpoints.

---

## 6. The black hole: how it is made

### 6.1 The principle: physics, not painting

The home page hole (`crew/horizon/webgl.ts`) is a **ray tracer in a
fragment shader**. For every pixel, the GPU follows a ray of light
**backwards** from the camera through curved spacetime around a
non-spinning (Schwarzschild) black hole, and asks: did it fall in, hit the
glowing disk, or escape to the stars?

Nothing is drawn by hand. These all *emerge* from the physics:

- the **shadow**: every ray that falls through the horizon;
- the **photon ring**: rays that skim the photon sphere and circle the hole;
- the **far side of the disk arching over the top** and a thin
  **secondary image underneath**: light bent around the hole;
- the **Einstein ring**: the star background bent into a ring;
- **one side brighter than the other**: gas moving toward you is boosted.

No three.js: one full-screen triangle, one fragment shader, one texture
(`fullscreenGl.ts`).

### 6.2 Units

Geometric units: **G = c = M = 1**. Distances are in multiples of the
hole's mass M:

| Radius | Meaning |
|---|---|
| r = 2 | Event horizon (nothing escapes) |
| r = 3 | Photon sphere (light can orbit) |
| r = 6 | ISCO, innermost stable circular orbit (where the disk begins) |
| b = 3√3 ≈ 5.196 | Critical impact parameter: the shadow's edge as seen from far away |

### 6.3 How a ray is traced

1. Light's path around the hole obeys **Binet's equation**:
   `u'' + u = 3u²`, where `u = 1/r`.
2. The same path is produced by a particle in flat space under the
   acceleration `a = −3 h² x / r⁵`, where `h = |x × v|` (conserved).
   That turns relativity into a simple "force" the GPU can step.
3. Each step uses **velocity Verlet** (stable, energy-preserving):
   ```
   x ← x + v·dt + ½·a·dt²
   v ← v + ½·(a(x_old) + a(x_new))·dt
   ```
   with **smaller steps near the hole**, where curvature is strongest.
4. Stop when `r < 2` (captured: black), when the ray crosses the disk
   plane inside the disk (add its light), or when it is far away and
   leaving (look up the background in that direction).

`geodesic.ts` is the **same physics in TypeScript, line for line**, so it
can be unit-tested against theory (`geodesic.test.ts`), e.g. "from r = 3 the
shadow fills half the sky". Changing one means changing the other.

### 6.4 The accretion disk

- A thin **Novikov–Thorne disk** from r = 6 outwards.
- Gas orbits at the Keplerian rate `Ω = √(M/r³)`.
- Brightness follows the **Page–Thorne flux**: zero at the ISCO, peak at
  r ≈ 9.55, falling like `r⁻³(1 − √(r_in/r))` far out.
- Texture: value noise and **fBm** (several layers of noise) wrapped round
  the orbit, so clumps are stretched into filaments the way shear would.
- **Colour shift:** light leaving the gas is shifted by
  ```
  g = √(1 − 3M/r) / (1 − Ω·λ)      λ = photon's angular momentum / energy
  ```
  This one factor contains both the **Doppler shift** (gas moving toward
  or away from you) and **gravitational redshift** (climbing out of the
  well). Observed intensity scales as **g⁴** (relativistic beaming) and
  colour follows the observed temperature **g·T**: the approaching side is
  brighter and whiter, the receding side dimmer and redder. The ~30:1
  contrast is eased a little, as a camera's exposure would.

### 6.5 The flight ("Enter its world", `Voyage.tsx`, `voyageGl.ts`)

The same tracer, but from a **camera at a finite distance**, so the view is
correct from anywhere, even beside the photon sphere.

- A hovering camera sees a ray at angle ψ from "straight out" with impact
  parameter `b = r·sinψ / √(1 − 2/r)` (`launch()` in `geodesic.ts`).
- Light falling to a hovering camera is blueshifted by `1/√(1 − 2/r_cam)`:
  the closer you get, the bluer and brighter ahead.
- The camera follows a path with **holds**: stops where a product is shown,
  each stop tinting the disk in that print's colour (`look.ts`).
- **Dust** (`dust.ts`): specks fixed in the world, so they stream past when
  you move. That parallax is what tells the eye that *you* are moving.
  Generated procedurally: space is cut into cubes, each cube's speck is
  placed by **hashing the cube's coordinates**, so the field is endless and
  needs no storage.
- Text on the sky (`skyWords.ts`) is placed on the Einstein ring, whose
  angle is `θE ≈ √(4M/d)`, so it bends like real lensed light.
- **Resting** (`rest.ts`): stop scrolling anywhere and the camera glides on to
  the art it was heading for. The page's own scroll position isn't touched.
- Optional sound (`sound/holeVoice.ts`), made with Web Audio, off until asked
  for.

### 6.6 Running it on any device

A ray tracer per pixel is heavy, so the project has several layers of
safety:

1. **Tier detection** (`horizon/tier.ts`):
   - `live`: hardware WebGL;
   - `software`: WebGL drawn on the CPU (~1 fps);
   - `small`: a phone with little memory or few cores;
   - `save-data`: the visitor asked to save data.
2. **Dynamic resolution** (`horizon/adapt.ts`): if frames run late (over
   1.35x the target) for 1.5 seconds, the scene is drawn one notch softer.
   Once frames have been on time for 8 seconds it goes one notch back up. If
   fewer pixels didn't help, the screen has its own pace (such as a battery
   saver), so it returns to sharp. Still too slow at the lowest setting: it
   draws less often for a while and stays live. It never becomes a picture.
3. **2D version** (`canvas2d.ts`): particles on Kepler orbits with the same
   flux and redshift formulas, without ray tracing. Only for `software`,
   `small` and `save-data`, or when there is no WebGL.
4. **Graphics budget** (`lib/graphicsBudget.ts`): one place decides frame
   rate and pixel ratio for every scene; visitors can choose "Still".
5. **Pausing:** scenes stop when off screen or when the tab is hidden.
6. **WebGL context loss** is handled: rebuild on restore.
7. **Reduced motion** is always respected.

---

### 6.7 The five worlds and the way between them (`crew/world/`)

- Each print opens into a world with its own rule (`laws.ts`): time that
  stops and runs back, eyes that watch you, TVs that change channel, one beat
  through everything, tabs that keep opening.
- **Carry me** (`ride.ts`) is an autopilot that moves in time with that rule.
  It is a pure function of the world's clock, so it can be tested and can
  resume from any point. It asks "Stop here?" for a second before the next.
- **Art to art** (`passage.ts`): near a hole, objects of the *next* print
  already circle it. You fall through a tunnel made of that print's pattern,
  which also hides the loading of the next world.
- **The guide** (`shell/Guide.tsx`): the hole in the header opens a map of the
  site. The cart and account have a live hole too (`ui/HoleBand.tsx`,
  `ui/SolarSystem.tsx`).

---

## 7. The other animations and the principles behind them

### 7.1 Page change: "sucked in, thrown out" (`shell/PageCurtain.tsx`)

- **Leaving (~0.5 s):** a hole opens where you clicked. Its edge is a lit
  photon ring with hot arcs racing round it. Specks of light spiral in,
  **winding faster as they fall** (angular speed grows as radius shrinks,
  as in a real accretion flow: `lib/pull.ts`).
- Each piece of the page (`lib/pullIn.ts`):
  1. trembles in the hole's tide (a few px at ~20 Hz),
  2. then **falls as from rest** (distance grows like **t²**),
  3. swirls a little,
  4. is **stretched toward the hole and squeezed across**
     ("spaghettification"),
  5. shrinks and fades. Nearest pieces fall first.
- **Arriving (~0.4 s):** the dark opens from the centre as an iris whose
  edge is the photon ring. The new page's pieces ripple out and settle,
  their tremor dying away.
- **Fallback:** browsers without `@property` (needed to animate the mask)
  get a simpler panel lift.
- **Practical detail:** the panel drops *immediately* on click, because
  React Router keeps the old page while the new page's code downloads; on a
  slow connection nothing would seem to happen otherwise. A long wait shows
  the logo star pulsing (the loading screen).
- **Snapshot trick** (`lib/still.ts`): a WebGL canvas reads back blank once
  shown (its buffer isn't kept), so each scene registers a "redraw" that is
  called in the same task as the copy.

### 7.2 Plunge (`horizon/plunge.ts`)

Clicking a card in the flight: the card is pulled toward the hole, spinning
and shrinking, while the shadow swells to cover the screen, then the page
changes. Falling accelerates, so **this one movement uses ease-in**;
everything else in the UI uses ease-out.

### 7.3 Smaller motions

| Motion | File | Idea |
|---|---|---|
| Card → product photo morph | `lib/morph.ts` | **View Transitions API**: the clicked photo and the product page's photo share a name for one transition, then the name is removed |
| Photo flies into the cart | `lib/flight.ts` | Web Animations; the cart line pulses on landing (460 ms) |
| Scroll reveals | `lib/reveal.ts` | Rise 16 px and fade, once; only content below the fold; never forms, cart or checkout; nothing hidden before JS runs (so prerendered HTML and search engines see everything) |
| Logo black hole | `crew.css .logo-hole` | Pure CSS: a **conic-gradient** ring (gold → violet → pink) masked by a **radial-gradient** to a donut, breathing (4.2 s); the centre uses **difference blending**, so it is always the inverse of what's behind it (dark on light, light on dark) |
| Cart orbit, fall and Undo | cart drawer | A removed line falls into the hole with an Undo |

### 7.4 Motion principles used throughout

- **Animate only `transform` and `opacity`** (and masks): they skip layout
  and run on the compositor.
- **ease-out for things entering or answering the user**; ease-in only for
  falling; short durations (150–500 ms).
- **Every animation has a `prefers-reduced-motion` path** that simply does
  the thing without moving.
- **Progressive enhancement:** if the browser lacks an API (View
  Transitions, Web Animations, `@property`, WebGL), you get a simpler
  version, never a broken one.
- **Never animate what people use constantly** (forms, checkout).
- **Motion means something:** the hole is the brand; pieces fall *into* it
  because you are going *through* it.

---

## 8. The admin console (`crew/admin/`)

- A separate area for the three owners; server-side role checks.
- **Business metrics** (`backend/app/analytics/metrics.py`), see formulas
  in §9.3.
- **Charts are hand-made SVG** (`charts.tsx`): no
  chart library, values scaled into a fixed viewBox. Smaller bundle, full
  control of the look.
- Orders: status changes, courier tracking, "Open the pin in Maps".
- Products: prices, stock (every change logged).
- AI advisor panel.

---

## 9. Formulas cheat sheet

### 9.1 Physics (G = c = M = 1)

| Formula | Meaning |
|---|---|
| `r_s = 2M` | Event horizon |
| `r = 3M` | Photon sphere |
| `r_ISCO = 6M` | Innermost stable circular orbit |
| `b_crit = 3√3 M ≈ 5.196M` | Shadow radius seen from far away |
| `u'' + u = 3Mu²`, `u = 1/r` | Light's orbit (Binet) |
| `a = −3h²x/r⁵`, `h = \|x × v\|` | Same orbit as a flat-space force |
| `b = r·sinψ/√(1 − 2M/r)` | Impact parameter seen by a hovering camera |
| `Ω = √(M/r³)` | Keplerian orbit speed of the disk |
| `F(r) ∝ r⁻³(1 − √(r_in/r))` | Disk flux (far-field Page–Thorne), peak ≈ 9.55M |
| `g = √(1 − 3M/r)/(1 − Ωλ)` | Doppler + gravitational shift from the disk |
| `I_obs ∝ g⁴ · I`, `T_obs = g·T` | Beaming and colour |
| `1/√(1 − 2M/r_cam)` | Blueshift for a hovering camera |
| `θ_E ≈ √(4M/d)` | Einstein ring angle |
| Velocity Verlet | `x += v·dt + ½a·dt²`, `v += ½(a + a')·dt` |

### 9.2 Animation maths

| Formula | Used for |
|---|---|
| `smoothstep(t) = t²(3 − 2t)` | Gentle start and end of a phase |
| `distance ∝ t²` | Falling from rest |
| angular speed `∝ 1/r` (or faster) | Spiral winding faster inward |
| `reach = hypot(max(x, W−x), max(y, H−y))` | Radius needed for a circle from the click point to cover the screen |
| Dynamic resolution | late (> 1.35× target) for 1.5 s → softer; on time for 8 s → sharper; never swapped for pictures |

### 9.3 Business metrics

| Metric | Formula |
|---|---|
| AOV (average order value) | `net revenue / paid orders` |
| Conversion proxy | `paid orders / (active carts + paid orders)` |
| Repeat rate | `customers with 2+ paid orders / customers with 1+` |
| Purchase frequency | `paid orders / unique customers` |
| CLV (customer lifetime value) | `AOV × purchase frequency × expected lifespan periods` |
| Gross margin | `(revenue − COGS) / revenue` (needs COGS, not stored yet) |
| Inventory turnover | `COGS / inventory value` |
| Order total | `subtotal + delivery`; delivery `0 if subtotal ≥ 10000 else 700` (minor units) |

---

## 10. Lessons learned

### 10.1 Cookies across sites (the "you can only buy one item" bug)

- **Symptom:** adding the same size twice, or two items, left only one in
  the cart. Logged-in users were logged out on reload.
- **Root cause:** the shop and API were on different sites. The guest-cart
  cookie (`SameSite=Lax`) and refresh cookie (`SameSite=Strict`) were never
  sent, so each "add" created a brand-new one-item cart, and the server's
  answer replaced the bag.
- **Why tests missed it:** tests ran the shop and API both on `127.0.0.1`,
  which the browser counts as one site.
- **Fix:** the Cloudflare Worker serves `/api/*` itself and proxies it to
  Railway, so all cookies are first-party.
- **Follow-on problem:** behind a proxy, every visitor looks like the
  proxy's IP, which would merge everyone's rate limits. Solved with a header
  carrying the real IP plus a shared secret, verified in constant time.
- **Lesson:** test in an environment shaped like production (separate
  origins), and reproduce a bug against the live system before fixing it.

### 10.2 Engineering lessons

- **Money in integers** (minor units), always from the server.
- **Idempotency keys + row locks** make checkout safe against double
  clicks, retries and two buyers racing for the last item.
- **Validate on both sides**: browser for speed, server for truth.
- **Side effects after the answer**: email, Discord and courier run after
  the customer has their order; a slow third party never fails a sale.
- **Hash every secret token at rest** (refresh, reset); rotate refresh
  tokens.
- **Deny by default** for permissions, enforced on the server.
- **One shared refresh promise** prevents a token-refresh stampede.
- **Degrade, never break:** backup catalogue when the API is down; local
  AI when the remote one fails; direct writes when Redis is down; 2D hole
  when there is no WebGL.
- **Keep a theory-tested twin of shader maths** in TypeScript: you can't
  unit-test a shader, but you can test its copy.
- **Budget the GPU centrally**; decorative graphics shouldn't spin laptop
  fans on a product page.

### 10.3 DevOps lessons

- **Pre-deploy migrations + health check** on `/api/ready`: a failed
  migration never takes the site down; the old version keeps serving.
- **Automatic storefront rollback**: after deploy, the workflow checks key
  pages and runs `wrangler rollback` if they fail, then tells Discord.
- **Separate "business" and "devops" alert channels**, and throttle alerts
  (one per problem per 10 minutes) so a crash loop is one message, not 500.
- **Request ids** in every log line and alert tie a user's error to the
  log.
- **Environment-only configuration**; production refuses unsafe settings at
  start-up.

### 10.4 Small but real gotchas

- iOS Safari always reports 2 CPU cores; only Chromium reports device
  memory. Device detection must not trust those alone.
- A WebGL canvas reads back blank after display unless redrawn in the same
  task.
- A local API "hung" because `.env` pointed Redis at a Docker hostname;
  making Redis optional for local runs fixed it.
- The CORS/origin allow-list must include every front-end origin, or
  sign-in breaks with `origin_denied`.
- Free OpenStreetMap services (Nominatim) rate-limit; debounce requests
  and skip duplicates.
- Changing the build layout (Vite environments) can silently break other
  steps (prerender); run the whole pipeline after build changes.

---

## 11. Testing and quality

| Layer | Tool | What it covers |
|---|---|---|
| Unit (frontend) | Vitest + Testing Library | 276 tests: components, money, Egypt rules, physics twin, world rules |
| End to end | Playwright | 82 tests in the browser, plus 15 API-mode journeys against a real local API |
| Backend | pytest | 214 tests: auth, checkout, validation, rate limits, alerts. They run on SQLite, which has no row locks; 5 more race for the same stock on PostgreSQL |
| Static checks | TypeScript, ESLint, Prettier, Ruff, CSS design-system lint | Every push |
| Performance | Lighthouse CI, perf scripts | Budgets |
| Monitoring | Uptime watch, health/synthetic checks, daily report | → Discord |

---

## 12. Likely interview questions, with short answers

**Why a Cloudflare Worker in front of the API instead of CORS?**
CORS lets the request through but doesn't make cross-site cookies work.
Proxying makes everything same-origin, so the HttpOnly cookies behave and
there's one public address.

**How do you stop overselling?**
A single transaction with `SELECT … FOR UPDATE` on each variant, a stock
check, then the decrement; an idempotency key prevents duplicate orders.

**Why not store the JWT in localStorage?**
Any injected script could read it. The short-lived access token lives in
memory; the long-lived refresh token is an HttpOnly cookie JavaScript can't
read, stored hashed on the server and rotated on use.

**How is the black hole so realistic?**
It isn't drawn, it's computed: every pixel traces a light ray through
Schwarzschild spacetime (a hole that doesn't spin), so the shadow, photon ring, lensed disk and
brightness asymmetry all come out of the equations.

**What if a phone can't handle it?**
Tier detection, resolution that follows the machine down and back up, a 2D
version for devices that can't ray trace, and reduced-motion support.

**What happens if the API goes down?**
The shop shows the backup catalogue with "ordering is paused"; the uptime
watch posts to DevOps; Railway keeps the last healthy version.

**What would you do next?**
Record cost of goods to get real margins; move remaining owner facts
(delivery fees, contact details) into the data; finish social sign-in
setup; get the nightly backup its storage keys; test on real phones, Safari
and Firefox; a custom domain.

**What was the hardest bug?**
The cart (§10.1): it looked like a cart logic bug, but the cause was
browser cookie policy across sites, invisible in local tests.

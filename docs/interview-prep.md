# CREW: interview prep

Read this first; it takes about 10 minutes. The long version, with every formula and file, is [interview-guide.md](interview-guide.md).

Facts and numbers were checked against the code and the live site on 27 December 2026. Anything in **[brackets]** is for you to fill in, because only you know it.

- Live: https://crewww-storefront.crewww-storefront.workers.dev
- Code: https://github.com/mjbeefrags-web/Crew (public, so they may read it first)

---

## 1. What to say when they ask "tell me about it"

**In 30 seconds**

> CREW is an online store for a streetwear brand in Egypt. It sells five printed hoodies, cash on delivery. What makes it different is that the site is built around a black hole that is calculated live on your graphics card, and each hoodie's print opens into a small 3D world you can walk through. Behind that is a complete shop: accounts, cart, checkout, orders, stock and an owner's console. It's live, and it deploys itself when I merge.

**If they want more, add one of these**

- **Technical:** "The hard parts were making checkout safe when the network fails halfway, and keeping a heavy graphics effect smooth on slow machines."
- **Product:** "The art brings people in, but it never sits in the way of buying. Checkout stays calm, and everything works with animation turned off."

**Your part:** [your role, who else worked on it, how long you spent, why you started it]

---

## 2. How it fits together

```
Browser
  │
  ▼
Cloudflare Worker  ── pages, images, code (built in advance)
  │
  │  /api/* is passed on
  ▼
FastAPI on Railway ──► PostgreSQL on Neon   (orders, stock, accounts)
                   └─► Redis                (cache, rate limits)

Merge to main ──► GitHub Actions: tests ──► deploy ──► check the live site
```

| Part | Built with | Why |
|---|---|---|
| Shop | React 19, TypeScript, Vite | Lots of interactive screens; types catch mistakes early |
| Server data in the browser | TanStack Query | Handles caching, retries and loading states |
| Cart and sign-in state | Zustand | Small and simple |
| Graphics | WebGL written by hand, no three.js | The black hole is one full-screen shader, so a 3D library would add weight for nothing |
| Styling | Handwritten CSS in layers | Full control of an unusual design |
| API | FastAPI, SQLAlchemy (async), Pydantic | Checks every input and documents itself |
| Database | PostgreSQL, Alembic migrations | Orders and stock need real transactions |

**Size:** about 49,000 lines of storefront code including CSS, 9,400 lines of API code, 13 database migrations.

---

## 3. Six stories worth telling

Pick two or three and know them well. Each one is problem, cause, fix, lesson.

### Story 1: the cart that only held one item

- **Problem:** adding a second item replaced the first one. Reloading signed people out.
- **Cause:** the shop and the API were on two different sites. Browsers don't send a site's cookies on requests coming from another site, so every "add to cart" looked like a new visitor.
- **Fix:** the Cloudflare Worker now passes `/api/*` through to the API. The browser only ever talks to one address, so the cookies work.
- **Lesson:** the tests missed it because everything ran on one local address. Test in a setup shaped like the real one.
- **Code:** `worker/index.js`

### Story 2: an order that survives a bad connection

- **Problem:** someone taps "Place order", the connection drops, and they tap again. Did they buy it twice?
- **Fix:** each checkout attempt carries a unique key. The same key always returns the same order. If the reply never arrived, the shop can ask "did this attempt go through?"
- **Also:** stock is locked while the order is written, the price comes from the database and never from the browser, and if the price changed the customer has to agree first.
- **Emails:** the email is saved in the same transaction as the order, then sent afterwards and retried if it fails. A mail outage can't lose an order. This is called the *outbox pattern*.
- **Code:** `checkout` in `backend/app/api/commerce.py`, `backend/app/integrations/outbox.py`

### Story 3: a real black hole in the browser

- **Idea:** nothing is drawn by hand. For every pixel, the graphics card follows a ray of light backwards through curved space. It falls in (black), hits the glowing disk (light), or escapes (stars).
- **Result:** the dark centre, the thin bright ring and the disk bending over the top all come out of the maths.
- **How it's tested:** you can't easily unit test a shader, so the same maths exists in TypeScript and is tested against known physics.
- **Be precise:** it models a hole that doesn't spin, with a thin disk, and the brightness is softened to look good. Say "based on the real equations", not "perfectly accurate".
- **Code:** `src/crew/horizon/webgl.ts`, `geodesic.ts`, `geodesic.test.ts`

### Story 4: the black hole that turned into pictures

- **Problem:** if you scrolled slowly, the live hole was swapped for still pictures.
- **Cause:** a safety rule gave up after about 4 seconds of slow frames. Slow scrolling kept it drawing long enough to trigger it.
- **Fix:** it now lowers its sharpness, then draws less often, and recovers when the machine catches up. It never swaps to pictures for being slow.
- **How it was proven:** slowed frames on purpose, reproduced the bug on the old version, then ran the same test on the new one.
- **Lesson:** a fallback is a feature too, and it can be the bug.
- **Code:** `src/crew/horizon/adapt.ts`

### Story 5: "Worlds you wear: 0"

- **Problem:** the account page never recognised pieces people had bought.
- **Cause:** it matched on product id, but orders from the real API carry a stock code instead. The test data had ids, so it looked fine.
- **Fix:** match on the stock code too, with a test using the real shape.
- **Lesson:** fake data that doesn't match the real thing hides bugs.
- **Code:** `src/crew/lib/worldsOf.ts`

### Story 6: orders that blocked each other

- **Problem:** two people order the same two hoodies at once, listed in opposite order. Each holds one and waits for the other. PostgreSQL cancels one, and that shopper sees an error. This is called a *deadlock*.
- **How it was found:** by reading the code, then proving it with a test that runs many orders at once on a real PostgreSQL. The normal tests use SQLite, which has no row locks, so they could never show it.
- **Fix:** everything that locks stock now does it in the same order. Cancelling an order had the same problem, and two staff cancelling the same order at once put the stock back twice. Both are fixed.
- **Lesson:** test on the same database you run in production.
- **Status:** fixed, live since 29 December 2026 (PR 29); CI races shoppers for the last piece on PostgreSQL
- **Code:** `checkout` in `backend/app/api/commerce.py`, `backend/tests/test_stock_locks.py`

---

## 4. Questions they are likely to ask

**Two people buy the last hoodie at the same moment. What happens?**
The first checkout locks that stock row. The second waits, sees zero left and gets "not enough stock". Both happen inside a database transaction. A test races eight shoppers for one hoodie on a real PostgreSQL: one gets it, seven are told it's gone.

**How does sign-in work?**
A 10-minute access token kept in memory, and a 14-day refresh token in a cookie that JavaScript can't read. The database stores only a hash of the refresh token, and it changes every time it's used. Passwords are hashed with Argon2.

**Why not keep the token in localStorage?**
Any script that got into the page could read it.

**How do you protect the site?**
Limits on sign-in and form attempts, every input checked on the server, admin permissions that deny by default, a log of admin actions, and a strict content security policy.

**What if the API goes down?**
The shop shows a saved copy of the real catalogue and says ordering is paused.

**What about slow phones and accessibility?**
Weak devices get a lighter 2D hole. People who ask for less motion get still scenes. The main pages pass automated accessibility checks, the worlds can be used from the keyboard, and the account's planets are repeated as a normal menu.

**How do you deploy?**
Merge to `main`. The tests run, the database is migrated, the API and shop go out, and the live pages are checked. If the shop doesn't answer, it goes back to the previous version by itself.

**Why FastAPI and not Node?**
[Your honest reason.] A fair technical one: Python's typed validation and good async database support. The cost is two languages in one project.

**Did you use AI?**
Answer honestly. The public commit history names Claude on 11 commits, so they may already know. Something like:
> Yes, I used Claude Code for a lot of the implementation. I decided what to build, set the direction, tested it and chose what shipped. [Add the parts you did yourself.]

Then show you understand it: open one file from section 3 and explain it.

**What would you do differently?**
Start with one address for the shop and API, and use test data copied from real responses from day one. Those two would have prevented stories 1 and 5.

---

## 5. Numbers you can quote

| What | Number |
|---|---|
| Frontend unit tests | 276 pass, 1 skipped |
| API tests | 214 pass, plus 5 that race for stock on PostgreSQL |
| Browser tests | 82 pass, 1 skipped |
| Main script | about 91 kB compressed |
| Home page, first words on a simulated old phone | 2.3 s before v3, 1.3 s after |
| Page jumping while loading, same test | 0.075 before v3, 0 after |

The speed numbers are from simulated devices on one computer, not real phones. Say so if you quote them.

---

## 6. Weak points, and how to answer

Raising one of these yourself makes a good impression.

| Weak point | Honest answer |
|---|---|
| **Not tested on real phones, Safari or Firefox** | "Tested in Chromium and at phone sizes. Real devices are next." |
| **Nightly database backup is failing** | "The job exists, but its storage keys aren't set yet. It's the first thing I'd fix." |
| **Not proven under heavy traffic** | "A local test slowed down badly at 100 users at once, and I haven't measured production." |
| **Google and Facebook sign-in is off** | "The code is there, but the providers aren't set up." |
| **Cash on delivery only, English only** | "Right for a first launch in Egypt. Cards and Arabic would come next." |

**Don't claim:** sales or visitor numbers you can't show, "works on every device", "handles thousands of users", or online card payments.

---

## 7. A 3-minute demo

Open the site beforehand so it's loaded, and keep screenshots ready in case the internet fails.

1. **Home:** let the black hole run for a few seconds, then scroll. "This is calculated live, not a video."
2. **Hole in the header:** press it to open the map. "This is how you get around."
3. **Carry me:** let it play one world and fall into the next.
4. **A product, then the cart:** add a hoodie. "From here it's a calm, normal shop."
5. **Code:** open `checkout` in `backend/app/api/commerce.py` and tell story 2.

Stop before "Place order": the live shop would create a real order.

---

## 8. The night before

- [ ] Say the 30-second pitch out loud three times.
- [ ] Practise two stories from section 3 without reading.
- [ ] Open the file for each of those stories and explain it line by line.
- [ ] Fill in every **[bracket]**.
- [ ] Run the demo once on the computer you'll use.
- [ ] Prepare one question about their team or product.

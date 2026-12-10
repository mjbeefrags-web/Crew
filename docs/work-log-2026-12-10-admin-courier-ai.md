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

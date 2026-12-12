# CREW: what's next

What's next for CREW across every area: design, the website, full-stack,
backend and architecture, DevOps, AI and agents, our own model on a server,
customer service and the business. It's written for the three owners and
whoever builds with you. Prices and limits for outside services were right
as far as I know in December 2026; check them before you commit.

---

## 0. The honest frame: free, "never offline", one million users

**What free carries today.** The storefront is static pages on Cloudflare,
and Cloudflare's free plan serves static traffic without a cap. Browsing
the shop is effectively free at any volume. What costs money is anything
that touches the API: sign-in, cart, checkout, admin.

| Piece | Free limit (roughly) | What it means |
|---|---|---|
| Cloudflare storefront | Static assets unlimited; Workers 100k requests/day | Browsing scales a long way for free |
| Railway API | Small free credit, then usage | The first real bill as orders grow |
| Neon Postgres | 0.5 GB, compute that sleeps | Fine for tens of thousands of orders |
| Upstash Redis | 10k commands/day | Cache; past this the site still works, only slower |
| GitHub Actions | Unlimited (public repo) | Uptime watch and daily report cost nothing |

**One million users:** a million *visitors* a month on mostly static pages
is realistic on the free tiers. A million *active accounts with carts* is
not free anywhere. Plan for about $20–50 a month once orders are steady: by
then each order pays for itself many times over.

**"Never offline":** nobody can promise this, but you can get close:
1. **Done:** an alert within about 5–15 minutes, with rollback steps in the message.
2. **Next:** a **static backup shop**, a copy of the product pages that shows
   pieces and "order on WhatsApp/Instagram" while the API is down. The pages
   are already prerendered, so this is mostly a fallback banner.
3. **Next:** **automatic rollback**. When the health check fails right after
   a deploy, a workflow redeploys the last good build (Railway and Cloudflare
   both keep previous builds).
4. **Later:** a second region for the API, and Neon read replicas.

---

## 1. Design and website (toward Awwwards / FWA level)

What wins: **one unforgettable idea carried everywhere** (ours is the black
hole), flawless performance, and details nobody asked for.

**Next (high impact):**
- **Logo colours** from your two pictures, then use the same breathing
  palette for focus rings, the cart count and the loader, so the whole site
  breathes together.
- **Shop lineup round the hole:** the pieces orbit slowly; scrolling turns
  the orbit and hovering pulls a piece forward.
- **Cart:** pieces orbit in when added and fall out with Undo; change size
  in place.
- **Order confirmed:** a tear-off receipt saved as an image or PDF, a "share
  your piece" card for Instagram stories, and one calm next step.
- **Order page:** live courier progress from Bosta (the data is there now),
  a courier timeline, and "help with this order".
- **404 and offline pages:** a lensed, slowly turning sky, with a way back.
- **About:** chapters you scroll through as a voyage. It needs the owners'
  real story; we won't invent one.
- **Shop first-load stall:** fix the ~250 ms render on arrival so page
  changes stay at 60 fps.

**Worlds:**
- Generated art per piece: an "inside" version of each print (the same
  world, seen from within), used as the world's backdrop with the live sky
  on top. Needs an image model; Gemini's free tier or a local Stable
  Diffusion/Flux both work. Label it as AI art.
- Sound: a quiet ambient bed per world, off by default (the sound opt-in
  already exists).
- Gyroscope parallax on phones.

**Award checklist:**
- Lighthouse 95+ on mobile.
- Full keyboard path through the shop.
- Every motion has a reduced-motion version (already the rule).
- Open Graph images per piece.
- A case-study page ("how the black hole works"). Juries love a
  behind-the-scenes page.

---

## 2. Full-stack and backend

- **Bosta live:** verify the fields against your account's docs, switch it
  on, show the tracking number and courier state in the admin order list
  and on the customer's order page.
- **Cancel while waiting:** customers can cancel an order still waiting for
  confirmation. This needs your approval because it touches order rules;
  it would reuse the admin cancel path (stock released, payment cleared).
- **Reorder** from a past order.
- **Drops calendar:** schedule a drop to go live at a set time, with the
  signup list emailed when it opens.
- **Payments:** card payments (Paymob or Fawry for Egypt) beside cash on
  delivery. A business decision first: fees and the provider's paperwork.
- **Search:** Postgres full-text search, free and good enough for hundreds
  of pieces.

## 3. Architecture (what *Designing Data-Intensive Applications* tells us)

- **Reliability:** every partner call (Bosta, email, Discord) happens after
  the order is saved and can't break it. That's done. Next is an **outbox
  table**: write "to send" rows in the same transaction as the order, and a
  worker sends and retries them. Nothing is lost if the server restarts
  mid-send.
- **Idempotency:** checkout already uses idempotency keys. Do the same for
  webhooks (store Bosta's event id, ignore repeats).
- **Derived data:** analytics events are a log; daily and monthly totals
  should become a small **rollup table** updated each night, so the
  dashboard stays fast at millions of events.
- **Read scaling:** the catalogue is cached in Redis and memory with
  generation-based invalidation (already done). Next are Neon read replicas
  for the admin dashboard queries.
- **Partitioning:** not needed until millions of orders. When it is, split
  `analytics_events` by month first.
- **Schema changes:** keep the rule this repo follows (Alembic, additive,
  reversible, tested down and up).

## 4. DevOps

- **Done:** uptime watch, Discord alerts, daily report.
- **Next:**
  - automatic rollback after a failed post-deploy health check
  - the static backup shop
  - a weekly database backup to free storage (Cloudflare R2's free 10 GB),
    with a monthly test restore
- Error tracking: Sentry's free plan (5k errors a month).
- Status page: a free Upptime or Better Stack page at `status.<domain>`.

## 5. AI and agents

**Today:**
- the advisor searches the playbook (`backend/app/ai/corpus.md`) by keyword
  and reasons over live numbers
- each admin can plug in their own model (done this pass)

**Next:**
1. **Real vector search (RAG):** add `pgvector` to Neon (free, built in).
   Embed the playbook, product notes, past advice and customer messages, and
   search by meaning, not keywords.
2. **Tools, not just text:** let the advisor *propose* actions it can do
   through the admin API: "restock Mind 03 Black M by 10", "draft the drop
   email". A person approves each one, and every action is audited. Never
   automatic money or stock moves.
3. **Watcher agent:** a nightly job reads the day's numbers and posts to
   Discord only when something is unusual (a sales drop, stock about to run
   out, a spike in failed checkouts) with a suggestion.
4. **Customer service agent:** answers delivery and size questions from the
   site's own published facts, and hands off to a person for anything else.
   It needs the real contact inbox first.

## 6. Our own model on a server ("trained 24/7")

What's realistic for free or close to it:
- **Run, don't train:** a small open model (Llama 3.x 8B, Qwen 2.5 7B) on
  **Ollama** handles advice over our data well when given the right context
  (RAG). Oracle Cloud's Always Free ARM server (4 cores, 24 GB RAM) runs one
  slowly but usably at $0. Point the admin's "Your model" at it over https
  (put it behind a Cloudflare Tunnel, also free).
- **"Training 24/7" isn't how to make it smarter.** A CPU server can't
  usefully fine-tune around the clock, and fine-tuning on a few hundred
  orders would teach it little. What works: refresh the RAG index nightly
  with new orders, messages and results (cheap, constant learning). Fine-tune
  once in a while on a rented GPU for a few dollars when there's enough data
  (thousands of examples), for example to learn CREW's voice.
- **Privacy:** customer data stays on our own server; nothing goes to an
  outside AI unless an owner plugs in their own key.

## 7. Customer service

- A real contact inbox (address and response time are yours to decide; we
  won't invent them).
- Order page: "help with this order" pre-fills the order number.
- WhatsApp Business (free app) for the Egyptian market, linked from the
  order page.
- Saved replies for the top five questions (delivery time, size swap, cash
  on delivery, returns, care).

## 8. Business ideas (for the owners to decide)

- **Numbers to watch weekly:**
  - repeat rate
  - average order
  - cash-on-delivery refusal rate (from Bosta's returns)
  - sell-through per drop
  - stock cover in days

  All but the refusal rate are already on the dashboard.
- **Cut cash-on-delivery refusals:** confirm each order by WhatsApp before
  handing it to the courier; offer a small discount for paying by card.
- **Drops as events:** a countdown only when a real date is set, early
  access for the signup list, numbered pieces.
- **Collaborations:** an artist per world; their name on the print and the
  page.
- **Content:** each world becomes a 10-second vertical video for
  Reels/TikTok, recorded from the site itself.
- **Wholesale or pop-ups** once repeat rate shows the brand holds.

---

## Done since this was written (11 Dec)

- the backup copy of the shop and the notice
- automatic rollback (Railway health check, Cloudflare rollback)
- cart orbit, fall and Undo; receipt saved as a picture
- the 404 hole; the world card's glimpse
- courier number on the order page and in admin; ignoring repeated updates
- the watcher in the daily report
- the Shop stall, which no longer reproduces

## Suggested order

1. Switch on Discord, create the three owners, verify and switch on Bosta.
2. Static backup shop and automatic rollback.
3. Logo colours from your pictures; Shop first-load fix; cart motion;
   tear-off receipt.
4. Courier progress on the order page; cancel while waiting (needs your OK).
5. pgvector RAG and the nightly watcher agent.
6. Own model on Oracle Free with Ollama.
7. Card payments, when the business is ready for the fees.

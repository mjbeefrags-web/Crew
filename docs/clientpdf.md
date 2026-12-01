# CREWWW — what this website is, in plain English

This document is written for a client, owner, or new team member who does not
work in code every day. It explains what the website does, what a visitor can
do on it, and what happens behind the scenes — including what the "API" is.
Technical detail lives in [frontend.md](frontend.md), [backend.md](backend.md)
and [devops.md](devops.md).

---

## 1. The short version

CREWWW is an online hoodie shop with a story attached.

A visitor opens the site and first sees an animated art hero — the words
**"The block is yours / find your next layer"** over a moving, breathing
background. After a moment the page glides smoothly down by itself to the
shop: five hoodies shown as cards, two side by side on a phone. Each card
shows the garment, the price, and the colours it comes in. The visitor can
press the **+** to add one to the bag, or press the card to inspect it. After
the last hoodie there is a big **ENTER THE ROOM** button. That opens the
Psychedelic Minds room: a dark, animated world where the chosen hoodie becomes
a real 3D object the visitor can turn around, recolour, and study — like an
item unlocked in a game.

Everything is designed to lead from "I like that" to "I can see myself in it"
to "I want it in my bag."

---

## 2. What a visitor can do

### Browse the shop

- **See the hoodies immediately.** The opening animation carries the visitor
  from the art hero to the product grid. They do not have to hunt for the
  shop.
- **Two cards per row on phones**, larger grid on desktop. Each card shows:
  the garment photo, the price (**EGP 900**), the colour it is shown in, small
  colour swatches, and a stock label.
- **Filter and sort.** Search by word (for example "hoodie", "cherry",
  "black"), choose a category, collection, size, colour, a price range from
  **EGP 100 to EGP 10,000**, availability, "new arrivals" or "best sellers",
  and sort by featured, price or name. The search/sort bar stays pinned at the
  top while the visitor scrolls.
- **Quick add.** The round **+** over a product adds it to the bag straight
  away with the default size and the colour shown.
- **Inspect.** Clicking a card opens a full inspection view (the "studio")
  with size and colour choices, product details, and an add-to-bag button.

### Enter the room

- The **ENTER THE ROOM** button after the last hoodie opens the Psychedelic
  Minds room, already entered.
- The room has five "transmissions" (one per design), each with its own world,
  colours, artwork and language. Visitors can move between worlds with the
  arrow keys or the on-screen controls.
- A hoodie can be viewed in 3D: drag to turn it, scroll to zoom, switch between
  White, Deep Red, Black, Chocolate Brown and Petrol Blue, add the chosen
  combination to the bag, and close the viewer with Escape.
- The room's URL remembers the chosen design, mood, view, colour and size, so
  the exact state can be shared by copying the link.

### Buy

- The bag is available from the header. Checkout collects delivery details and
  creates an order.
- **Sign in your way.** An account can use an email and password, or continue
  with Google, Facebook or Instagram — but only when the owner has connected
  that provider. Otherwise those buttons do not appear at all.
- **Payments and emails are mocked for this demo.** No real card is charged and
  no email is actually sent. An order can also be passed to an external
  fulfilment endpoint when one is configured.

### Admin (for the owner)

A password-protected admin area lets the owner see metrics, manage products and
inventory, look at customers and orders, change order status, and read live
site activity. It uses the same backing system as the shop.

---

## 3. The five hoodies and the artwork

The shop sells five concepts, all taken from the design team's hoodie
collection PDF:

| Design | Short signal | Slogan | Colour shown in the shop |
| --- | --- | --- | --- |
| Out of Focus | DRIFT | "Physically here. Mentally somewhere else." | Deep Red |
| Life in Scroll | LOOP | "A never-ending feed. A life on repeat." | Petrol Blue |
| The Gift Theory | GIVE | "The more gifts, the merrier." | White |
| Lost in the Frequency | TUNE | "Reality is loud. Music takes you somewhere else." | Chocolate Brown |
| Outsourced Mind | KEEP | "Keep your mind yours." | Black |

These come from slides 19–31 of the design team's hoodie collection PDF; the
CREW mark comes from the logo-options PDF. Every design has a full-colour back
print and a small CREW chest mark. The
source artwork (PDF pages, print plates, product photos and colourway views)
is kept in `docs/material/`; the website serves copies from `public/images/`.
The 3D hoodie models are real `.glb` files built from that artwork and stored
in `public/models/hoodies/` — see the "3D assets" section of
[frontend.md](frontend.md).

Prices and stock are **development/demo data**, not a live commercial offer.
Where a garment photo is an approved owner-supplied photo it is labelled as
such; where it is a concept study it says so. The site does not invent customer
reviews or star ratings. Size guidance and stock urgency appear only when real
variant data supports them.

---

## 4. What the background is doing

The shop is deliberately not a flat list. Behind the product cards:

- soft colours **breathe** in and out slowly;
- a **sun** sits in the middle with three **orbiting planets**;
- **nine eyes** watch the visitor's pointer and occasionally blink.

On the shop these are lightweight CSS animations, so they add atmosphere
without slowing the phone down. In the room, the breathing is a shader in the
background canvas, and the hoodie itself has a subtle breathing scale. People
who have asked their device to reduce motion get a still version instead.

---

## 5. What is the "API", in everyday language

Think of the website as a shop window and the **API** as the staff room behind
it. The browser (the shop window) does not keep the product list, prices or
orders in its pocket. It asks the staff room for them over the internet. That
ask-and-answer system is the API.

A normal visit goes like this:

1. The visitor opens the site. The browser downloads the React app (the pages
   and the visual effects).
2. The browser asks the API: **"Which products should I show?"**
3. The API checks its database. If the "featured" list is empty, it falls back
   to the full product list — so the shop is never empty.
4. The browser draws the five hoodies.
5. If the visitor adds to the bag, the browser tells the API which product,
   size and colour. The API checks stock and keeps the bag.
6. At checkout, the API creates an order, records the lines and total, and
   hands it to the mock payment step and optionally to fulfilment.
7. Small anonymous events (page viewed, product viewed, added to bag) are sent
   to the API so the owner can see what is popular. They never contain card
   details.

### The main conversations, translated

| What happens | What the browser actually asks for |
| --- | --- |
| Show the shop | `GET /api/v1/products/featured`, then `GET /api/v1/products` if that is empty |
| Open one hoodie | `GET /api/v1/products/{slug}` |
| See categories / collections | `GET /api/v1/categories`, `GET /api/v1/collections` |
| Log in / stay logged in | `POST /api/v1/auth/login`, `POST /api/v1/auth/session`, `POST /api/v1/auth/refresh` |
| Sign in with Google / Facebook / Instagram | `GET /api/v1/auth/oauth/providers`, then `/api/v1/auth/oauth/{provider}/start` |
| Add or change bag items | `POST /api/v1/cart/items`, `PATCH`/`DELETE /api/v1/cart/items/{id}` |
| Save a hoodie for later | `PUT`/`DELETE /api/v1/wishlist/{productId}` |
| Checkout | `POST /api/v1/checkout` |
| Check the site is alive | `GET /api/health`, `GET /api/ready` |
| Send an analytics event | `POST /api/v1/analytics/events` |

The full technical list, including admin endpoints, is in
[backend.md](backend.md#api-endpoints).

---

## 6. Where everything lives (the simple map)

| Thing | Where it runs | What it is |
| --- | --- | --- |
| The website you see | Cloudflare Workers | Static React site and its images/3D files |
| The API / staff room | Railway | FastAPI service in a Docker container |
| The product and order records | Neon | Hosted PostgreSQL database |
| Shared memory / short-term storage | Upstash | Hosted Redis |
| The source files | GitHub | `mjbeefrags-web/Crew`, branch `main` |

When someone pushes code to that branch, GitHub automatically checks the
frontend and backend and then redeploys the site and API. A person can also
deploy manually; the exact commands are in [devops.md](devops.md).

---

## 7. Frequently asked questions

**Is this a real store?** It is a production-shaped demo. Payments are mocked,
email goes to a console, and the prices and stock are sample data. The design,
story and shopping flow are real; the commercial plumbing is intentionally
fake.

**Why are there two ways to see a hoodie?** The shop cards are for quick
comparison and adding to the bag. The room is for emotion and detail — the 3D
model, the artwork and the world behind the design.

**Why does the page move by itself on load?** To put the product in front of
the visitor quickly while still showing the art hero. The movement respects
"reduce motion" settings and stops as soon as the visitor scrolls or touches
the screen.

**Can I share what I was looking at?** Yes. The room's colour, size, world,
view and entered state are all in the URL.

**What if the API is down?** The frontend keeps a local copy of the five
hoodies and falls back to it, so the shop still shows the products. Buying
would need the API to be healthy.

**Where do I find the original design files?** `docs/material/` holds the
source PDFs and exported artwork. `docs/visual-checks/` holds screenshots of
the finished pages at phone, tablet and desktop sizes.

---

## 8. Glossary

- **API** — the way the website asks a server for data and sends changes back.
- **Frontend** — everything the visitor sees and clicks in the browser.
- **Backend** — the server program that owns products, bags, orders and users.
- **Database** — the organised list where the backend keeps records.
- **Redis** — very fast short-term memory shared by the backend.
- **Deploy** — publish a new version of the site or API so everyone can see it.
- **Lazy loading** — only downloading a part of the site when it is needed.
- **WebGL / GLB** — the technology and file format used for the real 3D hoodies.

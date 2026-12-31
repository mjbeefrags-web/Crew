# CREW monitor: one app instead of a DevOps team

Draft for the owner, 31 December 2026. The owner picked approach B. Nothing built.
Version 1 in full: [design](../superpowers/specs/2026-12-31-crew-monitor-design.md). Where they differ, the design wins.
Look: [home dashboard](home-dashboard.html), [first directions](ui-directions.html). Audit: [audit-as-backend-eng.md](../../reviews/audit-as-backend-eng.md).

## What it is

A desktop app. A developer pastes a link and sees that site live. They connect
the accounts that run it, and the same app then deploys, undoes, backs up,
restores, warns and explains. CREW is the first site it looks after.

**For:** developers and small teams who have no DevOps person.
**Not for:** companies that need Kubernetes, on-call rotas or a log warehouse.

**It fails if** it cries wolf, if it has 400 buttons, or if it breaks a site
while trying to fix it.

"Sites with 1M users" is read here as: each watched site may have a million
visitors a month and 100,000 people in ten minutes on a drop day.

## What a link can and can't show

Tested on the live CREW shop, 31 December, using nothing but its address.

| Step | The developer does | The app then sees |
| --- | --- | --- |
| **1. Paste** | Pastes a link | Up or down, speed (351 ms to first byte), certificate (55 days left), DNS, host, security headers, the 67 same-site links on the page (the first 40 were checked, none broken), health address found by itself |
| **2. Prove** | Adds one line to the site or its DNS | Deeper checks: every page, sign-up and checkout journeys in a real browser, load tests |
| **3. Add** | Adds one small script | Live visitors, page crashes, slow pages on real phones |
| **4. Connect** | Connects hosting, database, GitHub | Backend errors, database use, releases, backups, cost, and the buttons that fix things |

No tool can see inside a backend or database from a link. The app says so and
shows the next step instead of an empty chart.

## How a million visitors fit on one PC

**The PC gets answers, never traffic.**

| | A million visitors a month | Drop: 100,000 people in 10 minutes |
| --- | --- | --- |
| People there at once | about 70 on average | up to 100,000 |
| Messages from their browsers | about 100,000 a day | about 3,300 a second |
| What reaches the PC | one summary every 5 seconds | one summary every 5 seconds |

- Counting happens at the edge, next to the visitors, in the developer's own
  Cloudflare account.
- Big sites are sampled. One visitor in a hundred out of a million still gives
  an error rate of 1% to within about 0.2 points, 19 times out of 20.
- Crashes are grouped: ten thousand copies of one crash are one line and a count.
- 100,000 requests a day is the whole free Cloudflare allowance, **shared with
  the site itself**. Unsampled, the drop above would use it up in 30 seconds and
  could take the shop down. So the script samples before it sends, and stops for
  the day at a fixed budget. The watching fails first, never the site.

The app can watch a site that size. It can't make a free plan carry one: it
says which plan to buy, when and why, and the developer pays.

## The parts

```
 Visitors ── small script ──►  Helper (developer's own Cloudflare)
                                 counts, samples, keeps watch at night
                                        │ one summary every 5 s, only while the app is open
                                        ▼
 ┌──────────────── the app, on the PC (Tauri 2) ─────────────────┐
 │ Probes      up, speed, certificate, DNS, links, journeys      │
 │ Connectors  Railway, Neon, Cloudflare, GitHub                 │
 │ Judge       turns readings into: fine, needs you, broken      │
 │ Actions     undo, restart, back up, restore, deploy           │
 │ Memory      SQLite file. Keys: Windows Credential Manager     │
 │ Screens     Orbit (is it fine?), Stream (what changed?), Ctrl K│
 └───────────────────────────────────────────────────────────────┘
```

**Rust workspace:** `core` (types, judge), `probes`, `connect`, `store`,
`actions`, `src-tauri` (commands only). Screens: React and TypeScript, using the
website's black hole. The TypeScript types are generated from the Rust ones.

**Commands (screen to Rust):**

| Command | Takes | Returns |
| --- | --- | --- |
| `add_site` | link | `Site` |
| `watch` | site id, `Channel<Reading>` | subscription id |
| `unwatch` | subscription id | nothing |
| `history` | site id, from, to | `Vec<Event>` |
| `connect` | site id, service, key | `Connection` (never the key) |
| `prepare_action` | site id, action | `Plan`: what will happen, what it touches, one-time token |
| `run_action` | token | `ActionResult`: done, failed or not known yet |

Every command can also return a named error, such as "Railway refused the key".
A check that couldn't run shows as "can't tell", never as fine or broken.

**How often:** the PC checks an open site every 15 seconds and the others every
minute. Railway is asked once a minute (its free plan allows 100 calls an hour).
Neon's usage comes from its management API, which does not wake the database.

**Two witnesses.** A site is only "broken" when the PC and the helper agree, or
when one fails three times and the PC's own internet is known to work. Your
Wi-Fi dropping is not an outage.

**When the PC is off,** the helper keeps checking every 5 minutes and sends the
alert itself. CREW already has the start of this helper. It still needs its
Discord address, and it must check the public address, which it doesn't today.

## Every page, on every kind of device

The app opens each page as different devices and shows a grid: pages down the
side, devices across the top. It runs on the PC, so there is no charge per run.

Tried on the live CREW shop, 31 December, three runs each, middle result shown.
Seconds until the main thing on the page is visible:

| Page | Old phone | Modern phone | Old laptop | Modern laptop |
| --- | --- | --- | --- | --- |
| Home | 1.0 | 0.4 | 0.6 | 0.3 |
| Shop | 2.1 | 0.4 | 0.7 | 0.4 |
| One hoodie | 1.2 | 0.4 | 0.4 | 0.4 |
| About | 0.9 | 0.4 | 0.5 | 0.3 |

**What it caught:** the shop page jumps while loading on all four, scoring 0.15
to 0.20. Google calls up to 0.1 good. Items in the line-up move about a second in.

Devices used: old phone (processor slowed 6 times, 1.6 Mbps), modern phone (2
times, 20 Mbps), old laptop (4 times, 10 Mbps), modern laptop (full speed, 50
Mbps). These are my starting guesses for each kind, not measured devices.

**Pretend devices are not the whole truth,** so the app uses three sources and
always says which one a number came from:

| Source | Good for | Can't show |
| --- | --- | --- |
| **Pretend devices**, on the PC | Any page, any time, before visitors feel it | An old graphics chip: these runs used the PC's RTX 4060, so the black hole's smoothness on an old phone is **not known**. Nor real iPhone Safari |
| **A real phone**, plugged in by USB or opened by scanning a code | The truth for that phone, graphics and heat included | Phones you don't own |
| **Real visitors**, from the small script | Every device people really use, page by page | Pages nobody has visited yet. Some browsers hide what device they are |

Each page gets a limit, such as "visible within 2.5 seconds on an old phone". A
release that breaks one is flagged with the page, the device and what grew.

## What it takes off a developer's hands

| DevOps job | What the app does | First version |
| --- | --- | --- |
| Is it up? | Live checks from two places | Yes |
| What broke, and why? | Lines up the failure with the last release, setting change and limit | Yes |
| Undo a bad release | One button when the database hasn't changed since. If it has, the app says so and offers a forward fix | Yes |
| Backups | Runs them, and **restores each one into a throwaway copy to prove it works** | Yes |
| Tell me | Discord, Telegram, email. One message when it starts, one when it ends | Yes |
| Will I hit a limit? | "The database stops on the 24th at this pace" | Yes |
| Certificates, domains, keys running out | Warns 30, 14 and 3 days before | Yes |
| Tests and releases | Shows and reruns GitHub checks, holds a release when they fail | Yes |
| How fast is each page on old and new devices? | Pretend devices, every page, with limits checked after each release | Yes |
| Same, on a real phone and for real visitors | Phone by USB or code; visitors through the script | Second |
| Page crashes and slow pages | Real visitors, grouped, linked to the release | Second |
| Slow database questions | Finds them, suggests the index | Second |
| Checkout still works? | Runs the journey in a real browser on the PC | Second |
| Ready for a drop? | Load test, only on a site proven to be yours | Second |
| Old, unsafe packages | Finds them, opens the update for review | Second |
| Status page, incident report | Made from what already happened | Second |
| Explain it to me | Claude reads the evidence and says it in plain words, with the developer's own key | Third |
| Team, roles, who did what | Shared history and approvals | Third |

**What still needs a person:** opening accounts, paying, entering keys, moving
between hosts, and deciding how a system should be built. So the honest promise
is "no DevOps hire for a normal web app", not "nobody ever thinks about it".

## How far it may act alone

1. **Watch.** Reads only. Every new site starts here.
2. **Ask.** Shows the plan and waits for a yes. The default once connected.
3. **Trusted.** Does listed safe things alone: rerun a failed check, retry a
   backup, restart once. Never deletes, restores over live data, or pays.

Every action writes who, what, why and the result before and after it runs.

## Why someone would pay

| Bought today for | The app's answer |
| --- | --- |
| Uptime checks (about $7 to $9 a month and up) | Included |
| Browser journeys, charged per run; 25 addresses checked every minute cost about $540 a month at Datadog's list price | They run on your PC, so there is no charge per run |
| Error tracking (about $29 a month) | Included from the second version |
| Per-person prices for alerts | One price per developer |

Prices are from comparison sites, which disagree; check them before using them
in public. Alert fatigue was the most common obstacle to faster incident
response in Grafana's 2026 survey (30%), and cost the main reason for choosing
a tool in its 2025 one. So the two things to be best at are **few, true alerts**
and **a flat price**.

**What makes it different:** it connects the failure to the change and offers
the undo, and the keys stay on the developer's PC.

**A guess to test, not a decision:** one site free, one flat monthly price for
the rest. Ask ten developers before building the second version.

**Taking money from Egypt:** guides say Paddle and Polar accept Egyptian
sellers and Stripe's own product does not. Not confirmed with either company.
Only the owner can open that account.

## Approaches

| | How | Trade-off |
| --- | --- | --- |
| **A. PC only** | Everything runs in the app | Simplest and free. Blind when the PC is off, can't count live visitors, and blames the site when your Wi-Fi drops |
| **B. PC and a small helper (recommended)** | The app plus a helper in each developer's own Cloudflare account | Watches day and night, handles a million visitors, costs the owner nothing per customer. The developer needs a free Cloudflare account |
| **C. Our own servers** | A website everyone signs in to | Easiest to start using. We would hold everyone's keys and pay for everyone's traffic, on a $0 budget |

## Order of work

1. **CREW, watching.** The app, Orbit and Stream, probes, connectors read-only, alerts on.
2. **CREW, fixing.** Undo, restart, proven backups.
3. **Any link.** Paste, prove, add, connect for other sites. Ten outside developers try it.
4. **Sell it.** Installer, updates, licence, payment page. The website is where people download it.

Each step is its own plan. The product should live in its own private
repository: this one is public and belongs to the shop.

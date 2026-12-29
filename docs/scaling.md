# CREW at 10,000, 100,000 and 1,000,000 visitors

Written 28 December 2026. What stops the shop at each size, what has been done
about it for free, and what to pay for, and when.

## How to read the numbers

"Visitors" means different people in one month. The plan assumes 1.5 visits
each, and 8 requests and 8 tracking events per visit (three pages, about two
minutes). The requests were counted on the built site; the rest is an
assumption, so check it against the owner console once there is real traffic.

| | 10,000 | 100,000 | 1,000,000 |
| --- | --- | --- | --- |
| Visits a day | 500 | 5,000 | 50,000 |
| API requests a day | 4,000 | 40,000 | 400,000 |
| New tracking data a month | 31 MB | 310 MB | 3.1 GB |

A drop is different from a normal day: many people arrive in the same minutes.

## What stops us, in order

| Limit | Free allowance | 10,000 | 100,000 | 1,000,000 |
| --- | --- | --- | --- | --- |
| **Neon, hours awake** | 100 CU-hours a month | Fits, but close: about 70 to 90 | **Over**: awake all day is about 182 | Over |
| **Neon, storage** | 1 GB | Fits for about two years | **Full in about 3 months** | Full in about 10 days |
| **Cloudflare, requests** | 100,000 a day | Fits | Normal days fit; **a drop day over about 12,500 visits does not** | Over every day |
| **Railway, usage** | $5 a month, one server | Should fit | Tight | Over |
| **One API server** | about 80 visits a second in the test | Fits | Fits | Normal days fit, big drops do not |
| **Sign-ins** | about 6 a second | Fits | A drop makes a queue | Needs more servers |

When Neon's or Cloudflare's allowance runs out, that service stops until the
allowance resets (Neon: the 1st of the month, Cloudflare: midnight UTC). It
does not slow down first.

## What was changed (no cost)

Measured before and after on a local copy with the live server's size: 1 CPU,
512 MB, 100,000 accounts, 60,000 orders, 1,000,000 events.

| Problem | Change | Before | After |
| --- | --- | --- | --- |
| The owner's Analytics page loaded every order into memory | The database does the sums | Server crashed | 0.14 s |
| Checking a password froze the whole server | Its own thread, and a "try again in a minute" when 30 are waiting | Bag took 1.08 s while 10 people signed in | 0.20 s |
| Every click was its own tracking request | Collected and sent together | 10 to 12 requests a visit | about 8 |
| The database never slept: the watch asked it every 5 minutes, events were written every 2 seconds, the catalogue re-read every 5 minutes | The watch asks once an hour; events wait up to 15 minutes; the catalogue is kept until something changes | Awake all day | Sleeps when nobody needs it |
| Unused indexes on the events table | Removed | 416 bytes an event | 260 bytes |
| The catalogue was always answered by the API | Cloudflare keeps it for a minute | - | `X-Edge-Cache: hit` |
| A stopped or stuck API looked like "no such piece" | Counts as down, so the shop opens its backup catalogue | Error page | Backup catalogue |

The dashboard's figures were compared before and after on the same data: equal.

What this costs: events that are still waiting are lost if Redis restarts (15
minutes at most, never orders). A stock number on a shop page can be up to two
minutes old; checkout always checks the real stock.

## What to do at each size

### Up to 10,000 visitors: stay free

1. Look at the Neon, Railway and Cloudflare usage pages once a week.
   If Neon passes 80 CU-hours, set `ANALYTICS_MAX_WAIT_SECONDS=3600` on Railway:
   the events are then written once an hour and the database sleeps longer.
2. Set `MAINTENANCE_SCHEDULE=on` on Railway. It deletes tracking events after
   180 days and expired sessions. Today it only counts them.
3. Set `DISCORD_WEBHOOK_URL`, so an outage is announced instead of silent.

### Towards 100,000: about $30 a month

| Step | When | Cost |
| --- | --- | --- |
| Neon Launch | Compute passes 80 CU-hours or storage passes 0.8 GB | about $20 |
| Railway Hobby | Usage passes $4 | $5 |
| Cloudflare Workers Paid | A day passes 70,000 requests, or **before any big drop** | $5 |
| Keep events for 60 days (`ANALYTICS_RETENTION_DAYS=60`) | With Neon Launch | free |

If only one can be paid for, it is Neon: without the database there are no
orders. For one big drop, Workers Paid can be taken for that month alone.

### Towards 1,000,000: about $120 to $250 a month

| Step | Why | Cost |
| --- | --- | --- |
| Neon at 1 to 2 CU all day | More orders and bags at once | about $80 to $160 |
| Two or three API servers | Drops and sign-ins; the code already shares its cache, limits and queue through Redis | about $20 to $60 |
| Workers Paid | 12 million requests a month | about $6 |
| Move tracking out of the shop's database | It would be most of the data | depends on the service |
| A waiting room for drops | 100,000 people in ten minutes is twice what one server answered | to be built |

Before that size: a load test against a paid staging copy, tested backups, and
an email service with a high enough daily limit.

## Not known yet

- The test ran on one computer. The live API is further from its database, so
  live answers are slower and the live maximum is lower.
- The prices are from the providers' pages on 28 December 2026. The monthly
  totals are estimates.
- Cloudflare's own copy of the catalogue has to be checked on the live address
  after the next deploy: open `/api/v1/products` twice and look for
  `X-Edge-Cache: hit`. Without it everything still works, only without the saving.

# CREW monitor, version 1: watch the shop

31 December 2026. Approved by the owner ("Start building"). Part 1 of 5, the app
itself, is built and tested in `D:\Projects\crew-monitor`. Parts 2 to 5 are not.

- The whole product and its order of work: [proposal](../../crew-monitor/proposal.md)
- Risks this design answers: [backend audit](../../../reviews/audit-as-backend-eng.md)
- The look: [home dashboard](../../crew-monitor/home-dashboard.html), and
  [Stream](../../crew-monitor/ui-directions.html) (press "Stream")

## Why

The owner wants one app that lets a normal developer run a website without a
DevOps person: see everything live, be told when it breaks, know why, and later
fix it with a button. It will be sold. CREW is its first site and its proof.

**Asked for by the owner:** a dark, animated desktop app with the black hole as
its core and logo; backend, frontend, database and live users in one place; page
speed on old and new phones and laptops; notifications when the site goes down
or slows; a home dashboard of live graphs with everything needed for a site with
1 to 2 million visitors; one app instead of DevOps; settings and customising like a
real paid Windows app.

**Success for version 1**

1. The owner opens the app and knows in one second whether the shop is fine.
2. The backend stops: the PC and the phone say so within about a minute, or
   within 10 if the PC is off.
3. In two weeks of normal use there is not one false "down".
4. After a slowdown, the app shows what changed just before it.

**It fails if** it cries wolf, shows old numbers as if they were live, needs 400
buttons, or harms the shop it watches.

## What is in version 1

| In | Later |
| --- | --- |
| Home dashboard, Stream, page speed, notifications, command bar | Undo, restart, proven backups (version 2) |
| Settings, customising, your own alerts, tray, updates | A second PC, or a team, sharing one setup (not planned) |
| CREW, plus a practice site with pretend trouble | Any pasted link (version 3) |
| Reading Railway, Neon, Cloudflare and GitHub | Selling and licences (version 4) |
| Windows 11 | Mac, phones |

**Version 1 changes nothing on any host.** Where the mockup says "Undo the
release", version 1 says "Open in Railway" and opens the right page. There is no
code in it that can restart, deploy or delete.

## Approaches

**Where it runs.** The owner picked the PC app plus a small helper. PC only goes
blind when the PC is off. Our own servers would mean holding everyone's keys.

**What the app is made with** (my call)

| | For | Against |
| --- | --- | --- |
| **Tauri 2, picked** | Small and light while it sits open all day. Sidekick, the owner's other app, already builds with it on this PC | Rust takes more care |
| Electron | One language | Several times the memory, all day |

**Where the helper lives** (my call)

| | For | Against |
| --- | --- | --- |
| **Its own Worker in the owner's Cloudflare, picked** | The same helper will serve other people's sites | One more thing to deploy |
| Inside the shop's Worker | Nothing new to deploy | Ties the product to CREW, and a bad change could break the shop |

The shop's own watch (`worker/watch.js`) stays as it is. Only the helper sends
messages. If the shop's Discord secret is ever set too, messages would double, so
the setup screen warns about it.

## The screens

### Home

As in the mockup, top to bottom:

1. **The black hole**, with the seven parts of the shop round it: Visitors,
   Pages, Backend, Database, Releases, Backups, Alerts. On its left, one sentence
   saying how things are and what needs you. On its right, people here now.
2. **Twelve graphs on one timeline**: 1 hour, 1 day or 30 days. Pointing at one
   moves a line on all of them to the same moment. Arrow keys do it too. The grey
   band is what's usual. The line changes colour only where it leaves the band. A
   star marks each release.
3. **Page speed by device, limits, and the latest events.**

Pressing a graph opens a panel: a larger graph, what it means, what's usual, and
when it notifies you. Pressing a problem opens Stream at that moment.

This replaces the separate Orbit screen: Home has the orbit in it. Desk is
dropped.

### The others

- **Stream:** as in the first mockup. Every part is a line running into the hole,
  which is now. For answering "what changed just before it broke?"
- **Page speed:** every page against four devices, with each page's history.
- **Notifications:** the bell lists what was sent. The rules are in Settings.
- **Settings:** see below.
- **Connections,** a page in Settings: one row per service, with whether it is
  connected, when it last answered, what its key is able to do, and a way to remove
  it.
- **Command bar** (Ctrl K): opens anything and changes any setting by typing.
- Pressing one of the seven parts round the hole opens its details. The name of the
  site, top left, switches between sites.

### The look

- Charcoal `#131218`, violet `#9d7cf2` for calm (or the calm colour chosen), yellow `#fec652` for "needs you"
  and for the one main button, ember `#ff7a5c` for broken. Nutmeg lettering.
- **Shape carries the state and colour repeats it:** circle fine, triangle needs
  you, diamond broken, dashed circle can't tell. Purple and electric blue are
  never used to tell two things apart: colour-blind people can't.
- The hole is always drawn live, never a picture. It draws less often when the
  window is behind others, stops when hidden, and gets softer on a slow PC.
- With reduced motion on, it holds still and nothing slides.
- Use a copy of the shop's hole code taken when building starts. It is being
  changed right now by other work.

## The twelve graphs, and where each comes from on CREW

Checked on 31 December against the live services, except where noted.

| Graph | Source | Note |
| --- | --- | --- |
| People here now | Helper | The shop already sends a message about once a minute per open page. The helper counts them |
| Orders an hour | Railway | Successful `POST /api/v1/checkout`. No database needed |
| Checkouts that go through | Railway | Successful ones out of all tried |
| Pages show in | Helper | Needs a small shop change, below |
| Page crashes | Helper | The same shop change |
| Requests | Railway | Without our own health checks |
| Answer time | Railway | 95 of 100 are faster. Without our own health checks: those wake the database and take over 3 s |
| Failed requests | Railway | Share answered with a 5xx |
| Backend processor | Railway | |
| Backend memory | Railway | |
| Database hours | Neon | Hours used, and whether it is awake. Replaces "slow questions" until version 2. Not yet tried |
| Cloudflare requests today | Cloudflare | Out of the free 100,000. Replaces "served from cache" until version 2. Not yet tried |

**Four more graphs can be added to Home:** added to bag (Railway), people on phones
(helper), jobs waiting and hosting cost. The last two have no free source on CREW
and show "not connected". So do slow database questions, connections and cache.

**The database is never asked directly.** Kept awake all day it would use about
182 of its 100 free hours a month and stop the shop. For the same reason the app
never calls `/api/v1/admin/analytics/live` or `/api/admin/system/status`.

## What changes in the shop

Two small changes, in their own pull request, for the owner to approve:

1. **`worker/index.js`:** after passing on a visit message
   (`/api/v1/analytics/events/batch`), hand a copy to the helper, after the reply
   has gone. If the helper is slow, missing or broken, the shopper notices
   nothing.
2. **`src/lib/insights.ts` and `ErrorBoundary.tsx`:** add an optional `pulse` to
   that same message: how fast the page showed, whether it jumped, the kind of
   device (phone or computer), and any crash (its message and page, at most 300
   letters). No extra requests. The backend ignores fields it doesn't know.

**Privacy:** the helper keeps a scrambled visit number for two minutes and then
only totals. No addresses, names, emails, or anything typed. Crash messages have
emails and long numbers removed in the browser. The privacy page needs one
sentence about this, in the owner's words.

## The helper

One Worker with one Durable Object, in the owner's Cloudflare account.

| Job | How |
| --- | --- |
| Count people | One visit seen in the last 2 minutes is one person. Refreshed at most every 5 s |
| Protect the shop's allowance | At most 20,000 messages reach it a day. Past that pace it takes 1 visit in 10, then 100, then 1,000, and says "about". It tells the shop's Worker the current share in each reply, and **the Worker drops the rest before sending**, because each one sent counts towards the helper's own free limit. The count never stops on a busy day |
| Night watch | Every 5 minutes: the shop's page and `/api/health`, three tries. `/api/ready` only in the first 5 minutes of each hour, when the shop's own watch wakes the database anyway |
| Send to the phone | It alone sends to Discord. One message per problem when it starts, one when it ends. If Discord refuses, it tries again at the next check |
| Remember | Counts per minute for 7 days, so the app can fill in what it missed |
| Talk to the app | One connection, kept open only while the app runs, protected by a long random key |
| Know the owner's choices | The app sends it the phone switches, night hours with their time zone, and how sensitive. It keeps the last ones, so they hold with the PC off |

**Honest limit:** the shop's visit messages already count towards its free
100,000 Cloudflare requests a day. The helper adds none, but a day with 100,000
visitors needs the paid plan whatever we do. The app shows that limit coming.

## Settings

Everything in the mockup's Settings, on twelve pages: General, Look, Home layout,
Sites, Connections, Notifications, Page speed, Shortcuts, Your data, Privacy and
safety, Licence, About and help. The mockup's standard choices are the app's.

**How they behave**

- A change works at once. There is no Save button and nothing needs a restart.
- Search finds any setting. The command bar can change any switch or choice.
- Each page can be put back to standard. So can everything.
- **Each site can differ.** Checks, limits, notifications and the Home layout can
  be set for one site. Whatever isn't set there follows "All sites", and the page
  shows which of the two you are looking at.
- Settings can be saved to a file and opened on another PC. Keys are never in it.

**What can be customised**

| What | How far |
| --- | --- |
| Look | 3 dark themes, 4 calm colours, how much the hole moves, text up to 150%, spacing, line or filled graphs |
| Home | Four starting layouts. Then add, hide, move, widen and rename. Drag or use the keyboard. One layout per site |
| Notifications | PC and phone for each, how sensitive, night hours, sound |
| Your own alerts | "Tell me when *this graph* is *over or under* *this number* for *this long*" |
| Page speed | Which devices, your own device, when it runs, the limit for all pages or for one |
| Shortcuts | Any of them. One already used is refused, and says by what |

The mockup shows all of this except settings per site and a limit for one page.

**What can't be changed, on purpose:** yellow and ember keep their meaning;
"can't tell" is never hidden; the hole is never a picture; checks are never more
often than every 15 seconds. "Pink" was left out as a colour because it is
mistaken for "broken".

**"How sensitive"** moves the numbers under Judging. Normal is as written there.
Calm needs 3 times usual for 5 minutes, Sharp 1.5 times for 2 minutes. "Down" is
the same for all three.

**How they are built.** One list in `core` describes every setting: its name,
words, choices, standard value, limits, and whether a site can differ. The
screen, the search, the command bar, the checks and the saved file all come from
that list, so a new setting is added in one place and can't be forgotten in
another. (Sidekick writes its settings screen by hand. That's fine for 15
settings, not for 60.)

They are kept in `settings.json`, separate from the readings, so the app still
opens if the database is damaged. Each save writes a new file and then swaps it
in, and keeps the last good one. A value that makes no sense falls back to
standard and the app says which. A file from a newer version keeps the settings
this version doesn't know.

## Architecture

```mermaid
flowchart LR
  subgraph PC["This PC"]
    subgraph page["Screens (WebView2, not trusted)"]
      UI[Home, Stream, Speed, Settings]
    end
    subgraph rust["App (Rust)"]
      CMD[Commands]
      ENG[One task per site]
      SRC[Sources]
      JUDGE[Judge]
      OUT[Notifier]
      SET[Settings]
      DB[(SQLite)]
    end
    KEYS[Windows Credential Manager]
    EDGE[Hidden Edge, for page speed]
  end
  subgraph cloud["The owner's Cloudflare"]
    SHOP[Shop Worker] -->|copy of visit messages| HELP[Helper]
  end
  UI -->|names and choices only| CMD --> ENG
  SET --> ENG
  ENG --> JUDGE --> OUT --> TOAST[Windows notification]
  ENG --> DB
  ENG -->|at most 4 times a second| UI
  SRC -->|readings| ENG
  KEYS --> SRC
  SRC <--> HOSTS[The site, Railway, Neon, Cloudflare, GitHub]
  SRC <-->|one connection| HELP
  EDGE --> SRC
  HELP --> DISCORD[Discord, to the phone]
```

| Folder | Holds |
| --- | --- |
| `crates/core` | Types, the settings list, the graph list, "what's usual", the judge. No network, no clock of its own, so every rule can be tested |
| `crates/probes` | Checking pages, certificates and devices |
| `crates/connect` | Railway, Neon, Cloudflare, GitHub, helper. Reads only |
| `crates/store` | SQLite, `settings.json`, keys |
| `src-tauri` | Windows, tray, notifications, updates, the list of commands. As thin as it can be |
| `ui` | React and TypeScript. Shows state and sends intentions |
| `helper` | The Worker |

### Two lists that everything hangs on

- **Graphs.** Each has a name, a unit, a plain explanation, which source feeds it,
  and its standard alert. Home, "Add a graph", your own alerts and the detail
  panel read this list.
- **Sources.** Each says which graphs it can feed, which key it needs, how often it
  may be asked, and has one job: "give me readings from this time to that time".

Adding a host later means one new source. Nothing else changes. That is what lets
version 3 watch any link.

### The path of one reading

1. A source reads a number and sends it, with its time, down a queue with a limit.
2. The site's task files it, updates "usual" and asks the judge.
3. The judge answers fine, needs you, broken or can't tell, and whether that
   starts or ends a problem.
4. The screens get what changed, at most 4 times a second, and only while visible.
   When shown again they first get the whole current state.
5. A start or an end goes to the notifier, which checks the settings, the night
   hours and what was already sent. It is written down before it is sent and ticked
   off after. If the app dies in between, it is sent on the next start, but only if
   the problem is still going on. Each problem has its own number, so the helper
   never passes the same one to Discord twice.

### What is stored

| Table | Kept | Holds |
| --- | --- | --- |
| `sites` | Until removed | Address, name, which sources |
| `quarter_minutes` | 1 day | Checks every 15 s |
| `minutes` | 7, 30 or 90 days | Every graph, each minute |
| `hours` | 13 months | Lowest, highest, middle, the two edges of the usual band, and number of readings. "Usual" is worked out from this table, so keeping minutes for only 7 days doesn't harm it |
| `events` | 13 months | Releases, tests, backups, limits, "PC asleep" |
| `problems` | 13 months | Start, end, worst value, what changed before it |
| `speed_runs` | 13 months | Page, device, times, jump score |
| `messages` | 90 days | What was sent, where, and whether it arrived |

About 1 million rows for a site at 30 days. Times are stored in UTC, because
Egypt changes its clocks. Only one part writes. The database is copied every day
and before every update; three copies are kept.

### Safety

- The screens can't reach the network, can't run outside code, and never see a
  key. They name things; the app decides.
- Keys go one way: in. Each is tested, then stored by Windows. Disconnecting
  deletes it.
- Addresses typed by a person can't point at this PC or the home network, checked
  again after every redirect. Answers have a size and a time limit.
- "Ask for Windows Hello" protects opening Connections. It is skipped, and says
  so, on a PC without Hello.
- "Cover orders and money" removes the numbers from the screen, not just blurs
  them.
- Every Rust command returns a named error, such as "Railway refused the key".

### When things go wrong

| What happens | What the app does |
| --- | --- |
| A source is slow or refuses | Waits longer each time, up to 10 minutes. Its graphs show their age, then "can't tell". The others carry on |
| A source changes its answers | "Railway answered in a way this version doesn't know", plus a check for an update |
| The PC sleeps or loses internet | A marked gap. Everything is checked again before anything is judged |
| The disk is full | Says so. Live readings go on, unsaved |
| The database is damaged | Set aside, the last good copy is opened, and it says what is missing |
| The screens crash | Reopened once by themselves. Watching never stopped |
| The app crashes | It opens again at the next sign-in, and the helper keeps watching. "Start clean" opens it with standard settings |
| The helper is older than the app | It keeps working. Connections says it needs an update |
| The Edge browser used for page speed hangs | Closed after 60 s. It always ends with the app |

### How often

| What | While the app runs |
| --- | --- |
| Shop page and `/api/health` | Every 15, 30 or 60 s. After one failure always every 15 s |
| Railway | One combined question every 2 minutes; every 30 s for the first 10 minutes of trouble. The free plan allows 100 an hour, shared with the deploys |
| Neon, Cloudflare, GitHub | Every 10, 5 and 5 minutes |
| Certificate | Daily |

So "live" means: people and up/down within 15 seconds, backend graphs within 2
minutes. Each graph shows its age once it is older than twice its usual wait, and
"can't tell" after five times. Can't tell is never drawn as fine, as broken, or as
zero. A gap in a line stays a gap.

On start the app fetches what it missed: 3 days of requests and 90 days of
processor and memory from Railway, 7 days from the helper.

## A proper Windows app

- **Installing:** one file, for your account only, no administrator. It needs
  nothing else on Windows 11.
- **First opening:** four steps, each can be skipped. Try the practice site or
  watch CREW, connect services, set up the phone, choose the look.
- **Tray:** the icon is the hole: violet, ember, or dashed for "can't tell".
  Pressing it opens the app. Its menu has Quiet for 1 hour, Check now, Settings
  and Quit. Closing the window keeps watching, and says so the first time.
- **Windows:** only one copy runs. It remembers its size, place and screen, and
  comes back on screen if that screen is gone. Smallest size 900 by 640. Snapping
  works.
- **Windows' own settings are obeyed:** Do not disturb, reduced motion, high
  contrast, display scaling.
- **Updates:** signed, downloaded quietly, installed on quitting, never while a
  problem is open. If the new version doesn't start, the previous installer is
  offered from the same folder. Built the way Sidekick already does it.
- **Help:** the log holds no keys, addresses or readings. "Make a help file" shows
  it to you before saving.
- **Removing it:** asks whether to keep your readings. Keys are always deleted.

**Two honest limits.** Windows will say "Windows protected your PC" on the first
install, because the certificate that stops it costs money. And updates need a
public place to download from, while the code is private: a second GitHub
repository with only the installers. Until the owner agrees to that, updates are
installed by hand.

## Judging

**Down.** The page or `/api/health` fails three checks in a row, 15 s apart, each
given 8 s. The helper is asked to look once, straight after the second failure,
so its answer is ready by the third.

| App | Helper | The app says |
| --- | --- | --- |
| Fails | Fails | **The shop is down.** PC and phone |
| Fails | Fine | "Can't reach the shop from this PC." PC only |
| Fails | No answer | Two well-known sites are tried. If they work: down, "seen from this PC only". If not: "Your internet is off", and no judgement about the shop |
| Off | Fails 3 tries | Down. Phone |

**Usual.** The middle reading for the same hour over the last 14 days, weekends
apart from weekdays. The band holds 8 readings in 10. Until there are 5 days of
readings, only the fixed limits below count, and the band says "still learning".

**Slow.** Answer time is twice usual **and** over 800 ms for 3 minutes, with at
least 20 requests in that time. Since Railway is asked every 2 minutes, expect to
hear about 5 to 6 minutes after it starts. CREW is often quieter than that. Then the app
judges its own checks instead: over 2 s for 3 minutes.

**What changed.** For each problem the app lists releases, failed tests and
limits reached in the 30 minutes before it. It says "started 2 minutes after a
release", never "caused by".

## Notifications

| When | PC | Phone |
| --- | --- | --- |
| The site is down | Yes | Yes |
| Slower than usual | Yes | Yes |
| Over 2% of requests fail for 2 minutes, at least 5 of them | Yes | Yes |
| Three times or a third of the usual people for 5 minutes, if usual is 20 or more | Yes | No |
| A release put a page over its speed limit | Yes | No |
| A limit will run out: 7 days and 2 days before | Yes | No |
| Backup failed | Yes | Yes |
| Certificate: 30, 14 and 3 days before | Yes | No |

- Each can be switched per place. These are the starting settings.
- **One message when it starts and one when it ends.** A problem that comes back
  within 10 minutes is the same problem.
- When several things break together, one message names the worst.
- 00:00 to 08:00 by the PC's clock, unless changed: only "down" gets through. The rest waits for the morning.
- Pressing it opens the app at that moment. "Quiet for 1 hour" is there too.
- A backup problem that is already old, like today's, shows on Home but doesn't
  notify again every night: once, then weekly.
- **Your own alerts** follow the same rules: once at the start, once at the end.
  Up to 50. They are judged by the PC, so not while it is off.
- **With the PC off, only "down" and "slow" reach the phone.** Slow is then three
  night checks in a row over 2 s, so about 15 minutes. The others are found when
  the PC is on again.
- Without the helper connected, nothing reaches the phone, and the Phone switches
  say so.
- Windows' Do not disturb hides even "down" on the PC. The phone still gets it.
- **The phone gets them through the Discord app,** which is free. The owner makes
  the channel's address and pastes it in Connections.

## Page speed

- Uses the Edge already on the PC, unseen, with a temporary profile removed
  afterwards. If the app stops, Edge stops with it.
- Every page in the shop's sitemap (14 today) on four devices: old phone, modern
  phone, old laptop, modern laptop, with the settings in the proposal.
- One run each, about 8 minutes in all. A page over its limit, or a fifth slower
  than last time, is run twice more and the middle one counts.
- Runs after each release and when asked. Not on battery, nor while something is
  full screen.
- Starting limits: main thing visible within 2.5 s, 4 s on the old phone. Jump
  score up to 0.1.
- The shop's own visitor tracking is blocked during runs.
- **Never shows smoothness** from pretend devices: this PC's graphics card is far
  stronger than an old phone's.

## The practice site

A pretend shop with 2 million visitors a month that comes with the app, with
three buttons: quiet, speed spike, site down. It goes through the same judge,
graphs and notifications as a real site. It lets the owner see the app at full
size while CREW is still quiet, and it is how the app is tested.

## Making sure it works

| Claim | Proof |
| --- | --- |
| No false "down" | Tests for: a backend waking from sleep, Wi-Fi off, PC asleep, one slow answer, helper gone, helper disagreeing |
| Told within about a minute | A stand-in shop on this PC is stopped ten times and timed. None over 75 s |
| Copes with 2 million visitors | The helper is run on this PC and sent 2,000 messages a second through the shop's own trimming code, never the live shop. At that pace it must stay inside 20,000 a day and count people within 10% |
| Can't change a host | A test fails if `connect` sends anything but the listed reading questions |
| Doesn't burden the shop | A day's use adds under 1% to the shop's Cloudflare requests beyond the 15 s checks, and no database hours |
| Light | Under 300 MB, and under 2% processor when hidden |
| Settings can be trusted | For every setting in the list: it is on screen, found by search, refuses nonsense, survives a restart, and changes something |
| Settings survive anything | A cut-off save, a damaged file and a file from a newer version are all opened without losing the rest |
| Updating is safe | Every release is tested by updating the one before it, from inside the app, as Sidekick does |
| Nothing is lost | The app is killed at random moments 50 times: no "down" lost, none sent twice to the phone, no damaged database |
| Usable by everyone | Keyboard only, reduced motion, 150% text size |

The 15 s checks to `/api/health` are 5,760 a day on the shop's 100,000 if they
run all day. The page itself is a stored file and doesn't count.

**Checked on 31 December:** `/api/health` never touches the database. The backend is
set to sleep when idle, but the shop's own five-minute check already keeps it
awake, so the app costs nothing extra. Railway expects $1.12 of usage this month,
and its free allowance is $5. If the $5 ran out the shop would stop, so it is one of
the limits on Home. On another person's site that does sleep, checking would use up
its free hours: version 3 must notice that and check less often.

**Try these first,** because the design leans on them:

1. Can the helper open the shop's public address? Cloudflare restricts calls
   between Workers in one account. If it can't, it reaches the backend directly,
   and GitHub's hourly check stays the outside witness for the pages.
2. Does one combined Railway question count as one of the 100?
3. Do snapping and Windows Hello work with the app's own title bar and window?
4. Does pressing a Windows notification open the installed app at the right
   place?
5. Are Neon's hours and Cloudflare's daily count readable with read-only keys?

## What the owner does

| | When |
| --- | --- |
| Approve this design | Now |
| Say yes or no to a public page with only the installers | When updates are ready |
| Say yes to a new **private** GitHub repository, `crew-monitor` | Before anything is uploaded |
| Paste keys into the app: Railway, Neon, Cloudflare, GitHub | When Connections works. Each is optional: without one, its graphs say "not connected" |
| Make a Discord address | When notifications work |
| Approve the shop's pull request | When the helper works |

Railway's key could also change things, because Railway has no read-only key of
this kind. The app says so on that screen. All of it costs $0.

## Left to the builder

Names of things in the code, the exact database columns, the chart code, exact wording
of small messages, and which library drives Edge.

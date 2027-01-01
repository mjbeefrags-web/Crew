# CREW monitor part 1: the app that runs. Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Windows app that runs from the tray, checks the CREW shop every 15 s, shows the practice shop at full size on the approved Home, can be customised, and notifies on this PC.

**Architecture:** A Rust workspace. `core` decides (no network, no clock), `store` saves, `probes` checks, `watch` runs one task per site, `src-tauri` is a thin shell. React shows state and sends names and choices only.

**Tech Stack:** Tauri 2.13.1, Rust 1.101 (windows-gnu with WinLibs, copied from Sidekick), rusqlite, reqwest, tauri-winrt-notification, React 19, TypeScript 7, Vite 8, Vitest 5, playwright-core.

**Spec:** [design](../specs/2026-12-31-crew-monitor-design.md). Look: [home-dashboard.html](../../crew-monitor/home-dashboard.html).

**Where:** `D:\Projects\crew-monitor`, a new folder. No commits, no GitHub until the owner says yes. So "Commit" steps are left out.

## The five parts of version 1

| Part | Gives the owner | Plan |
| --- | --- | --- |
| **1. The app** | Runs, watches CREW up or down, practice shop, Home, settings, PC notifications | This file |
| 2. Connections | Real backend, database, limits, releases and backups | After part 1 |
| 3. Helper | Live visitors, crashes, phone messages, watching with the PC off | After part 2, with the shop's pull request |
| 4. Page speed and Stream | Every page on four devices, causes | After part 2 |
| 5. Finish | Installer, updates, first-opening steps, Windows Hello, help file | Last |

## Global Constraints

- Everything $0. Nothing published, nothing sent to a host but plain page requests.
- The app never calls an address that wakes the shop's database. Only `/` and `/api/health`.
- Checks never more often than every 15 s. Each has 8 s and 2 MB.
- Can't tell is never drawn as fine, broken or zero. A gap stays a gap.
- Colours: charcoal `#131218`, calm violet `#9d7cf2`, needs you `#fec652`, broken `#ff7a5c`. Shape always repeats the state.
- The hole is drawn live, never a picture. Reduced motion holds it still.
- A setting or graph that isn't built yet says so. No switch may do nothing.
- Every command returns a named error. No `unwrap` outside tests. No lock held across an `await`.
- Words on screen: plain English, sentence case.

## Review Focus

1. The PC sleeps for hours and wakes: no "down", no huge jump, a marked gap. → Task 4
2. Wi-Fi drops while the shop is fine: "Your internet is off", no message about the shop. → Task 2
3. `settings.json` is half written, or from a newer version: the app opens and loses nothing it can keep. → Task 3
4. A quiet shop with too few readings: "still learning", no "slow" message. → Task 2
5. Night to morning: held messages arrive once, not one by one. → Task 2

## Files

```
Cargo.toml  rust-toolchain.toml  .cargo/config.toml  package.json  scripts/{with-toolchain,check}.mjs
crates/core/src/   graphs.rs settings.rs layout.rs usual.rs judge.rs down.rs outbox.rs practice.rs
crates/store/src/  readings.rs settings_file.rs
crates/probes/src/ lib.rs
crates/watch/src/  lib.rs site.rs view.rs
src-tauri/src/     main.rs commands.rs tray.rs toast.rs shell.rs startup.rs
ui/src/            main.tsx api.ts state.ts hole.ts Home.tsx Graph.tsx Panel.tsx Settings.tsx Commands.tsx style.css
tests/app/         run.mjs
```

## Task 1: Project, graph list and settings list

**Produces** (`crew_core`):
- `graphs::GRAPHS: &[Graph]`, `Graph { id, name, unit, explain, tells, source, max }`, `graphs::find(id)`
- `settings::PAGES: &[Page]`; `Item { id, title, hint, kind, default, per_site, ready }`; `Kind::{Switch, Choice(&[(value, label)]), Colours(..), Places, Hours, Keys, Action(name), Layout, Alerts}`
- `Settings::{get(site, id) -> Value, set(site, id, Value) -> Result<(), String>, reset(page), from_file(Value) -> (Settings, Vec<String>), to_file() -> Value}`
- `layout::{Section { title, graphs: Vec<Placed { id, wide }> }, preset(name)}`

- [x] Tests, then code. The tests that pin it:
  - `every_setting_has_a_standard_value_it_accepts`: for each item, `set(None, id, default)` is `Ok`.
  - `nonsense_is_refused`: a choice not in the list, `"yes"` for a switch, night `["25:00","08:00"]`, an alert for 0 or 121 minutes, 51 alerts, a layout with an unknown or repeated graph: all `Err` with a sentence.
  - `a_site_follows_all_sites_until_it_differs`: set `sense` for all, then for `crew`; the practice site keeps the first. A setting that isn't `per_site` refuses a site.
  - `a_newer_file_keeps_what_we_dont_know`: `from_file({"version":9,"all":{"hologram":true,"clock":"h12"}})` then `to_file()` still holds `hologram`, and `clock` is `h12`.
  - `one_bad_value_costs_only_itself`: a bad `size` beside a good `accent` gives one notice and keeps `accent`.
  - `two_shortcuts_cant_be_the_same`: the error names the other one.

## Task 2: The judge

**Produces:**
- `usual::{Hour { at, low, mid, high }, Band { low, mid, high }, band_at(&[Hour], at, &dyn Fn(i64) -> Local) -> Option<Band>}`; `Local { hour, minute, weekend }`
- `judge::{Rule, Test, Problem { id, rule, graph, started, ended, worst, usual }, Change::{Started, Ended}, Judge::{new(rules), feed(at, graph, Option<f64>, Option<Band>) -> Vec<Change>, gap()}}`
- `down::DownWatch::feed(at, ok, internet) -> Option<Change>`, `offline() -> bool`
- `outbox::Outbox::{offer(Vec<Change>, &Rules, now, Local) -> Vec<Message>, tick(now, Local) -> Vec<Message>, quiet(until)}`

Numbers: down = 3 failures in a row, over after 2 good. Slow = times 3 / 2 / 1.5 (calm, normal, sharp) and over 800 ms for 5 / 3 / 2 min. Failures over 2% for 2 min. Crowd = 3 times usual, silence = a third, 5 min, only if usual is 20 or more. A problem ends after 2 good minutes. Back within 10 min is the same problem. Usual = 14 days, same hour, weekends apart, at least 5 days.

- [x] Tests:
  - `two_failures_are_not_down`, `three_are`, `started` is the first failure's time.
  - `no_internet_is_never_the_shop`: 10 failures with `internet = false` give no change and `offline()` is true; when it returns, counting starts from zero.
  - `slow_needs_both_twice_usual_and_800_ms`, `slow_for_2_minutes_is_nothing`.
  - `no_usual_means_no_slow`: band `None` for an hour of 5 s answers gives nothing.
  - `cant_tell_neither_starts_nor_ends_a_problem`; a gap over 5 min starts the count again.
  - `back_within_10_minutes_is_the_same_problem`: same id, and the outbox sends nothing new for it unless it is "down".
  - `at_night_only_down_gets_through`; at 08:00 three held messages become one that says 3.
  - `several_at_once_send_the_worst`.
  - `usual_needs_5_days_of_the_same_kind`.

## Task 3: Storage

**Produces** (`crew_store`):
- `Readings::{open(dir), minute(site, at, &[(graph, Option<f64>)]), minutes(site, from, to), hours(site, graph, from), roll_up(site, hour), event(..), events(..), problem(..), problems(..), message_pending(..), message_sent(id), pending(), clear(site), tidy(now, keep_days), size()}`
- `SettingsFile::{load(dir) -> (Settings, Vec<String>), save(&Settings) -> io::Result<()>}`

- [x] Tests: minutes come back in order with gaps as `None`; `roll_up` of 60 readings 1..=60 gives middle 30.5; reopening keeps everything; a file full of rubbish is set aside as `readings-damaged-*.db` and an empty one opens; `tidy` keeps 30 days of minutes and 13 months of hours; half-written `settings.json` falls back to `settings.last.json` with a notice; a save leaves no `.tmp`.

## Task 4: Checks and the site task

**Produces:** `crew_probes::{check(url, Expect) -> Check { ok, ms, detail }, internet() -> bool}`; `crew_watch::Engine::{start(dir, sink), snapshot(site), series(site, Range), set(..), practice(Scenario), check_now(site), quiet(min)}`; `trait Sink { changed(&Snapshot); message(&Message) }`.

Practice: values come from one function of the time, so history and live agree. Pressing a scenario rewrites the last 10 minutes and feeds them through the same judge in order.

- [x] Tests, against a small server started by the test on `127.0.0.1`:
  - page 200 with the mark is fine; 500, missing mark, over 2 MB, over 8 s, refused are not, each with its own words.
  - `practice_spike_reaches_the_judge`: gives one message, rule `slow`. Then quiet gives one "over" message.
  - `practice_down_says_down_once`.
  - `waking_from_sleep_judges_nothing`: a 3-hour jump in the time gives an event "This PC was asleep" and no change.
  - series: 60, 96 and 90 points for hour, day, month; the last is now.

## Task 5: Shell

- [x] Tauri window without a frame, 1360 by 850, smallest 900 by 640, place remembered; one copy only; `--hidden` and `--data-dir`; tray with Open, Check now, Quiet for 1 hour, Settings, Quit; the icon is the hole in violet, ember or dashed grey.
- [x] Closing hides or quits by the `close` setting. Autostart, global shortcut and notifications follow their settings.
- [ ] Notifications through Windows under the app's own name. Pressing one opens the app at that problem. A button: Quiet for 1 hour. **Built. That the message really shows, and that pressing it opens the problem, still has to be seen on the owner's desktop.**
- [x] The page may call only the listed commands, and no network.

## Task 6: Screens

- [x] The approved mockup, fed by `get_start`, `get_series` and the `changed` event: hole, seven parts, graphs on one timeline, detail panel, bell, Settings from `PAGES`, Customise, command bar.
- [x] CREW shows its real check time and "Not connected" for graphs that need part 2 or 3.
- [x] Tests (Vitest): every `Kind` draws a control; an unready item draws no control; search finds each item by its title; a gap breaks the line in two; numbers read "1.3 s", "72%", "41 an hour".

## Task 7: The real thing

- [x] `node tests/app/run.mjs` starts the built program with its own data folder and checks: Home draws and the hole moves; a setting survives a restart; spike gives a message in the list; Customise survives a restart; every settings page opens; CREW's check is real; closing keeps it running; memory under 300 MB, processor under 2% hidden.
- [x] Look at screenshots of Home, Settings, spike, down, 900 by 640 and 150% text beside the mockup.

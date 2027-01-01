# Backend Engineering Audit: CREW monitor

**Perspective**: Backend/Rust Engineer
**Date**: 31 December 2026
**Plan**: [docs/crew-monitor/proposal.md](../docs/crew-monitor/proposal.md)

## Plan Summary

A Tauri 2 desktop app with a Rust workspace (`core`, `probes`, `connect`, `store`, `actions`, `src-tauri`) that checks websites, reads hosting accounts and runs repairs. A small helper in the developer's own Cloudflare account counts visitors and keeps watch while the PC is off.

No Rust exists yet. This audits the design, plus the CREW code it will rely on.

## Files Reviewed

| File | Backend Role | Risk |
|------|-------------|------|
| `docs/crew-monitor/proposal.md` | Commands, crates, timings, actions | High: repairs touch live sites |
| `worker/watch.js` | Today's night watch; the base for the helper | Medium |
| `worker/index.js` | Shop Worker; shares its allowance with a helper in the same account | High |
| `backend/app/predeploy.py`, `backend/railway.json` | Runs database changes before each release | High for undo |
| `backend/app/analytics/queue.py`, `backend/app/api/analytics.py` | Visitor events | Medium: the live view wakes the database |
| `.github/workflows/ci-deploy.yml`, `backup.yml` | Release, automatic storefront undo, backups | Medium |

## Verdict: APPROVE WITH CHANGES

The approach is sound. The six issues below need settling in the design before any code, because each could take a site down or give a false answer.

## Critical Issues (Must Fix)

| # | Issue | File(s) | Failure Mode | Code Fix |
|---|-------|---------|-------------|----------|
| 1 | **Counting visitors can take the site down.** The helper shares one free Cloudflare allowance (100,000 requests a day) with the shop's own Worker. | proposal, "How a million visitors fit"; `worker/index.js` | On the drop described, 3,333 messages a second use the whole day's allowance in 30 seconds. Cloudflare then refuses requests, the shop's included. | Sample in the browser, before sending. At 1 in 100 the same ten minutes is about 20,000 messages. Give the helper a hard daily budget (say 20%), after which the script stops sending. Watching must always fail before the site does. |
| 2 | **"Undo" can fail when the database has moved on.** | `predeploy.py:24`, `railway.json:8` | An older release does not know the newer migration. Reproduced in a scratch project: Alembic stops with `Can't locate revision`. If Railway runs the pre-deploy step on undo, the undo is refused in the middle of an outage. If it doesn't, old code runs on a newer database. Railway's docs don't say which. They do say old settings come back too, so a changed key would revert. | `prepare_action` compares the migrations of both releases and Railway's `canRollback`. Same migrations: offer undo. Different: say so, and offer "fix forward". Test Railway's behaviour on a spare project first. |
| 3 | **A repair that times out has no defined result.** `run_action(token)` returns only `ActionResult`. | proposal, "Commands" | The request reaches Railway, the reply is lost, the person presses again: two restarts, or an undo of the undo. | Tokens work once, expire in 2 minutes and are tied to the release they were made for. Write `started` to SQLite before sending. Add a third result, `Unknown`, which re-reads the host's state and never retries by itself. On launch, settle every `started` row. |
| 4 | **A failed check looks the same as a failed site.** No command in the table shows an error type. | proposal, "Commands", "Judge" | An expired key or a rate limit shows as "broken", or worse, the last good reading stays on screen as "fine". | Every command returns `Result<T, AppError>`. Every reading is `Ok`, `Bad` or `CantTell { why }` with its time. Old readings turn into `CantTell`. |
| 5 | **A pasted link can point inside the person's own network.** | proposal, `add_site`, probes | A link, or a redirect from a public site, reaches the router, `localhost` or a cloud metadata address. A huge or endless reply fills memory. | `http` and `https` only. Resolve the name, refuse private, loopback and link-local addresses, connect to the address that was checked, and repeat for each redirect (5 at most). Cap replies at 5 MB and 10 seconds. Watching your own `localhost` is a separate, explicit choice. |
| 6 | **"Watch: reads only" is a promise the key doesn't keep.** | proposal, "How far it may act alone" | Railway's project keys can't read metrics or logs, so the app needs an account or workspace key, which may also change things. One bug in watch mode could then act on a live service. | Keep reading and acting in separate crates: `connect` has no call that changes anything, and only `actions` does, behind a token. Tell the person what the key can do before they paste it. |

Sketch for 3 and 4:

```rust
#[derive(Debug, thiserror::Error, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum AppError {
    #[error("{service} refused the key")]
    KeyRefused { service: String },
    #[error("{service} asked us to wait {seconds} s")]
    SlowDown { service: String, seconds: u32 },
    #[error("couldn't save to this PC: {detail}")]
    Storage { detail: String },
}

#[tauri::command]
async fn run_action(token: ActionToken, app: State<'_, App>) -> Result<ActionResult, AppError> {
    let plan = app.store.claim(&token).await?;        // one winner, written before sending
    let sent = app.actions.send(&plan).await;         // no lock held here
    app.store.settle(&plan, sent).await               // Done | Failed | Unknown
}
```

## Recommendations

| # | Issue | File(s) | Why | Fix |
|---|-------|---------|-----|-----|
| 1 | CREW's helper is not yet a true second witness | `watch.js:46` | It checks the shop pages from inside the Worker, not through the public address, so a broken address or domain looks fine | Also fetch the public address from outside that Worker |
| 2 | A database failure can go unseen for up to an hour | `watch.js:36-37` | Deliberate: asking more often would use up Neon's allowance | Show "database last asked 40 min ago". Use real shop errors as the early sign |
| 3 | Helper and site share a supplier | proposal, "Two witnesses" | If Cloudflare fails, both go quiet | The app treats silence from the helper as `CantTell`, and says so |
| 4 | Railway's 100 calls an hour are tight | proposal, "How often" | Once a minute is 60. Asking for releases, metrics and logs separately is 180 | One combined question a minute, a shared budget per key, obey `Retry-After` |
| 5 | `unwatch` is the only way a watch ends | proposal, "Commands" | A closed or reloaded window never calls it, so checks pile up | One task per site, held in managed state with a `CancellationToken`. End it when its channel fails or its window closes |
| 6 | Locks across network calls | not specified | One slow site would freeze the rest | Each site's task owns its state. Copy out of a `Mutex`, drop it, then await |
| 7 | Slow screen or slow disk | not specified | Readings queue without limit | Bounded channels. Drop old live readings, never drop events |
| 8 | Sleep looks like an outage | not specified | Laptop wakes, every check is late | Notice the gap, record "PC asleep", check again before judging |
| 9 | Restored test copies hold customer data | proposal, "Backups" | A crash midway leaves names and addresses behind | Restore to a named temporary database, delete it on every path, sweep leftovers at launch |
| 10 | History grows forever | `history` | One site every 15 s is 5,760 readings a day | Minutes after a day, hours after a month. Page the results |
| 11 | Device speed tests can mislead | proposal, "Every page, on every kind of device" | Slowing the processor doesn't slow the graphics chip. In the trial an "old phone" drew up to 165 frames a second. Busy PCs also skew results | Never show smoothness from pretend devices. One test at a time, middle of three runs, note the PC's load, pause while it is busy |
| 12 | Speed tests are visits too | same | They add fake visitors and wake the database | Block the site's own tracking during tests. Run after releases and once a night, not all day |
| 13 | The live view wakes the database | `api/analytics.py:52-59`, `:199` | Kept awake all month it is about 182 of the 100 free hours | Never poll it. Live numbers come from the helper |

## Nice-to-Haves

| # | Suggestion | Rationale |
|---|------------|-----------|
| 1 | Generate TypeScript types in CI and fail if they differ | Keeps screen and Rust in step |
| 2 | A practice mode with a fake host | Lets people try "undo" with nothing at stake |
| 3 | Keep the update signing key in two places | Lose it and installed apps can never be updated |

## Error Path Analysis

| Starts at | Travels through | What the person sees in the plan today | What they should see |
|-----------|-----------------|----------------------------------------|----------------------|
| Site doesn't answer | probe, judge | Broken, after two witnesses agree | Same. This path is good |
| PC has no internet | probe | Covered | "Your internet is off", other sites `CantTell` |
| Key refused | connector | **Lost** | "Railway refused the key", with a button to replace it |
| Rate limit | connector | **Lost** | "Railway asked us to wait 40 s", last reading with its age |
| Undo refused by the host | actions | **Unclear** | The host's own reason, and the next safe step |
| Reply to a repair lost | actions | **Lost** | "We don't know yet, checking", then the true state |
| Disk full or file locked | store | **Lost** | "Can't save on this PC". Repairs are off, because they can't be recorded |
| Discord refuses the message | `watch.js:95-107` | Retried at the next check. This path is good | Same |
| No Discord address set | `watch.js:96` | **Only a log line.** True for CREW today | A standing "alerts are off" warning |

## Resource Lifecycle Audit

| Resource | Allocated In | Cleaned Up In | Error Path Cleanup | Risk |
|----------|-------------|---------------|-------------------|------|
| Watch task per site | `watch` | `unwatch` | Not specified | High |
| Connection to the helper | app start | Not specified | Not specified | Medium: held open all day it uses about 10,800 of 13,000 free units, so only one site per account fits |
| Action record | `prepare_action` | `run_action` | Not specified | High |
| Restored test copy | backups | Not specified | Not specified | High: customer data |
| Browser for speed and checkout tests | first version | Not specified | Not specified | Medium: tie it to the app with a Windows job object |
| SQLite file | app start | app exit | Not specified | Low: use WAL and one writer |
| Keys | `connect` | Not specified | n/a | Medium: "disconnect" must delete the key |

## Verdict Details

- Error Handling: CONCERNS
- Concurrency Safety: CONCERNS (not specified, rather than wrong)
- Resource Management: CONCERNS
- IPC Correctness: CONCERNS (generated types are right; error types and casing rules are missing)
- File System Safety: PASS (nothing the person types becomes a file path; keep it so)

## What was and wasn't checked

- **Run:** the Alembic failure, in a scratch project with two empty migrations, not on CREW's database. The live shop was read by its address only.
- **Run:** five live pages on four pretend devices, three times each, in Edge with the shop's visitor tracking blocked.
- **Read:** the files above, Railway's public pages, and search summaries of Cloudflare's, Neon's and Tauri's documentation.
- **Not known:** whether Railway repeats the pre-deploy step on undo, and how many calls its free plan really allows in practice.
- **Nothing was changed** in the shop, its hosting or its database.

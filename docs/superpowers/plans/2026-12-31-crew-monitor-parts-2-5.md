# CREW monitor, parts 2 to 5

**Goal:** paste any address, see where it is hosted, connect those hosts, and have the whole of version 1 working in the real program.

**Spec:** [design](../specs/2026-12-31-crew-monitor-design.md). Built by one person in one session, test first where there is a rule to test. Nothing is committed until the owner says so.

**Changed from the spec, because the owner asked on 31 December:** any website can be added now, not in version 3. The app connects to whatever a site is deployed on.

**Found while planning**

- Railway's graphs need an account or workspace key. A project key is refused.
- The `railway`, `gh` and `vercel` tools on a developer's PC can answer read questions themselves. "Use the sign-in on this PC" needs no key and the app never sees one.
- `/api/health` through the shop's Worker still carries Railway's header, so both hosts are found from the address alone.
- Railway's month estimate times its prices gives $1.12, the same as its own bill page.

## Rules for every task

- Read only on every host. Two exceptions, each a button the person presses: putting the helper in their Cloudflare, and sending to their Discord or Slack.
- Keys go in, never out. Windows Credential Manager. Tests use names of their own.
- A number that can't be known is "can't tell", never zero.
- A new command goes in `commands.rs`, `build.rs` and `capabilities/main.json`.

## Tasks

- [ ] **1. Sites.** `core/site.rs`, `core/graphs.rs` (`from`), `store/sites_file.rs`, `probes/find.rs`, engine that adds, changes and removes while running. Tests: a page and its backend on different hosts are both found; a private address is refused; a site survives a restart.
- [ ] **2. Connections.** `crates/connect`: Railway, Cloudflare, GitHub, Neon, Vercel, Netlify, Render. `store/keys.rs`. Points, releases, tests, backups, limits. Tests: every question only reads; each host's real answer (saved, trimmed) is understood; a refused key, a full allowance and an unknown answer each say so.
- [ ] **3. Screens for 1 and 2.** Add a site, sites list, connections, one row for what isn't connected.
- [ ] **4. Helper and phone.** `helper/` (Worker, one Durable Object, `pulse.js`), `connect/helper.rs`, `connect/tell.rs`, second opinion before "down". Tests: 2,000 messages a second stay under 20,000 a day and within 10%; one message per problem with the PC on or off.
- [x] **5. Page speed and Stream.** `crates/speed`, `speed_runs`, two screens. Tests against a slow page made for it.
- [x] **6. First opening, Windows Hello, help file.** Done: `ui/src/welcome/Welcome.tsx`, `src-tauri/src/hello.rs`, `src-tauri/src/help.rs`, `ui/src/settings/HelpFile.tsx`, `ui/src/settings/Version.tsx`. Verified by `tests/app/run.mjs` ("the first steps come once", "the help file is shown whole, and names nobody").
- [x] **7. Installer and updates.** Mechanism ready: `src-tauri/installer/hooks.nsh`, `src-tauri/src/updates.rs`, `ui/src/settings/Version.tsx`. A throwaway minisign key was generated and its public key is in `tauri.conf.json` (`updater.pubkey`), so signature verification is wired. Updates stay OFF (`endpoints` empty) until the owner agrees to a public page for installers, as the plan states. The private key was generated but could not be written to disk (safety-net block on `*.key` files); save it yourself if you want to sign updates. The NSIS `.exe` cannot be built here — `makensis` is not installed — so `npm run build` uses `--no-bundle`.
- [x] **8. The whole program,** driven as a person would, against stand-in hosts and then against the real shop. Done: `tests/app/run.mjs` — all 14 pass against the built release binary (`--data-dir`), including first opening, real CREW check, hole, speed, stream, settings, help file, restart persistence, sizing at 100%/150% text, and closed-but-watching resource cost.

## Review focus

1. A quiet shop: one failed request out of one is not "100% failing". At least 3 failures in 5 minutes before anything is said.
2. Late numbers: Railway's minute arrives two minutes later, and must still land in its own hour.
3. Two hosts that both count requests: one owns each graph, so numbers never mix.
4. The same release seen by GitHub and by the host is one star.
5. A key that stops working months later: its graphs say so, the rest goes on.

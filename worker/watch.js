// The watch: is the shop up? Checked every five minutes by Cloudflare's own
// clock (wrangler.jsonc, "triggers"), because GitHub starts scheduled runs
// hours late or drops them. One Durable Object remembers the last answer, so
// an outage is one message when it starts and one when it ends.
//
// GET /api/edge-status shows the last check; the daily heartbeat reads it and
// fails if this watch ever goes quiet. Messages need DISCORD_WEBHOOK_URL on
// the Worker (the deploy sets it from the GitHub secret when there is one).

const TRIES = 3;
const PAUSE_MS = 4000;
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

async function probe(fetcher, accept, wait) {
  let detail = "no answer";
  for (let attempt = 0; attempt < TRIES; attempt += 1) {
    if (attempt) await wait(PAUSE_MS);
    const started = Date.now();
    try {
      const response = await fetcher(AbortSignal.timeout(10000));
      const ms = Date.now() - started;
      if (await accept(response))
        return { ok: true, detail: `HTTP ${response.status}`, ms };
      detail = `HTTP ${response.status}`;
    } catch (error) {
      detail = error?.name === "TimeoutError" ? "timed out" : "unreachable";
    }
  }
  return { ok: false, detail };
}

/** Asking the database keeps it awake for five more minutes, and Neon's free
 *  plan has 400 hours of that a month: asked every five minutes it would never
 *  sleep, and stop for good around the 17th. So once an hour, or at every
 *  check while something is wrong. */
export const asksDatabase = (at, wasOk) =>
  wasOk === false || new Date(at).getUTCMinutes() < 5;

/** Both halves of the shop: the pages this Worker serves, and the API, with its database when `deep`. */
export async function checkShop(env, wait = pause, deep = true) {
  const path = deep ? "/api/ready" : "/api/health";
  const good = deep ? "ready" : "healthy";
  const [site, api] = await Promise.all([
    probe(
      (signal) =>
        env.ASSETS.fetch(new Request("https://shop.internal/shop", { signal })),
      async (response) =>
        response.ok && (await response.text()).includes('id="root"'),
      wait,
    ),
    probe(
      (signal) => fetch(new URL(path, env.API_ORIGIN), { signal }),
      async (response) =>
        response.ok && (await response.json()).status === good,
      wait,
    ),
  ]);
  return { ok: site.ok && api.ok, site, api };
}

/** What to say, if anything, going from the last state people were told to this one. */
export function announcement(told, now, since) {
  if (now.ok === (told ?? true)) return null;
  const detail = `Shop pages: ${now.site.detail}. API and database: ${now.api.detail}.`;
  if (!now.ok)
    return `CREW is DOWN. ${detail} How to roll back: OPERATIONS.md.`;
  const minutes = Math.max(1, Math.round((Date.now() - since) / 60000));
  return `CREW is back up after about ${minutes} min. ${detail}`;
}

export class Watch {
  constructor(state, env) {
    this.storage = state.storage;
    this.env = env;
  }

  async fetch(request) {
    if (request.method === "POST")
      await this.check(
        Number(new URL(request.url).searchParams.get("at")) || Date.now(),
      );
    const last = await this.storage.get("last");
    return Response.json(last ?? { checkedAt: null }, {
      headers: { "Cache-Control": "no-store" },
    });
  }

  async check(at = Date.now()) {
    const before = await this.storage.get("last");
    const now = await checkShop(this.env, pause, asksDatabase(at, before?.ok));
    const since = before && before.ok === now.ok ? before.since : Date.now();
    // `told` only moves once Discord has taken the message, so a failed post
    // is tried again at the next check instead of being lost.
    let told = before?.told ?? true;
    const message = announcement(told, now, before?.since ?? since);
    if (message && this.env.DISCORD_WEBHOOK_URL) {
      const sent = await fetch(this.env.DISCORD_WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: "CREW DevOps",
          content: message,
          allowed_mentions: { parse: [] },
        }),
      }).catch(() => null);
      if (sent?.ok) told = now.ok;
    }
    if (!now.ok) console.error("shop_down", JSON.stringify(now));
    await this.storage.put("last", {
      ...now,
      checkedAt: new Date().toISOString(),
      since,
      told,
      alerts: Boolean(this.env.DISCORD_WEBHOOK_URL),
    });
  }
}

export const watchOf = (env) => env.WATCH.get(env.WATCH.idFromName("shop"));

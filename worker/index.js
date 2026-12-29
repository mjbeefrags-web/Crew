// The storefront Worker: static files, plus /api/* passed through to the API.
//
// Why: the shop and the API used to live on different sites (workers.dev and
// railway.app). Browsers don't send a site's cookies on requests from another
// site, so the guest cart cookie and the sign-in cookie never came back: every
// "add to cart" made a new one-item cart, and a reload signed people out.
// Served from the shop's own address, those cookies are first-party.

import { Watch, watchOf } from "./watch.js";

export { Watch };

const HOP_BY_HOP = [
  "connection",
  "keep-alive",
  "transfer-encoding",
  "upgrade",
  "host",
];

/** Old drop links that name a piece (?piece=mind-02&colour=Deep+Red) go
 *  straight to it. Same rule as pieceLink in src/crew/routes/legacy.ts. */
function pieceFor(url) {
  if (!url.pathname.startsWith("/drops/")) return null;
  const piece = url.searchParams.get("piece");
  if (!piece || !/^mind-0[1-5]$/.test(piece)) return null;
  const to = new URL(`/shop/${piece}-psychedelic-hoodie`, url);
  const colour = url.searchParams.get("colour");
  if (colour) to.searchParams.set("colour", colour);
  return to.href;
}

// For reads only: a photo upload or a checkout may take its time. Past this
// the API is stuck, and the shop does better with its backup copy than with a
// page that waits.
const READ_TIMEOUT_MS = 20000;

/** The catalogue is the same for everyone, so Cloudflare may keep it for as
 *  long as the API's own Cache-Control says (a minute). Not for a request that
 *  carries a session or asks for a fresh copy (the owner's console does). */
const shared = (request, url) =>
  request.method === "GET" &&
  /^\/api\/v1\/(products|categories|collections)(\/|$)/.test(url.pathname) &&
  !request.headers.has("Authorization") &&
  !/no-cache|no-store/.test(request.headers.get("Cache-Control") ?? "");

/** An API nobody can reach: a 502 the shop reads as "down", so it switches to
 *  the backup copy of the catalogue. */
const unreachable = () =>
  Response.json(
    {
      error: {
        code: "api_unreachable",
        message: "The shop is having trouble right now.",
      },
    },
    { status: 502 },
  );

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(
      watchOf(env).fetch(`https://watch/check?at=${event.scheduledTime}`, {
        method: "POST",
      }),
    );
  },

  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const piece = pieceFor(url);
    if (piece) return Response.redirect(piece, 301);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    if (url.pathname === "/api/edge-status" && request.method === "GET")
      return watchOf(env).fetch("https://watch/status");

    const kept = shared(request, url) ? globalThis.caches?.default : undefined;
    const copyOf = new Request(url.origin + url.pathname + url.search);
    const copy = await kept?.match(copyOf).catch(() => undefined);
    if (copy) {
      const answer = new Response(copy.body, copy);
      answer.headers.set("X-Edge-Cache", "hit");
      return answer;
    }

    const target = new URL(url.pathname + url.search, env.API_ORIGIN);
    const headers = new Headers(request.headers);
    for (const name of HOP_BY_HOP) headers.delete(name);
    // The shopper's real address, for the API's rate limits. Without it
    // every visitor would share the Worker's address. The secret proves to
    // the API that the header came from here (EDGE_PROXY_SECRET, set with
    // `wrangler secret put` and on Railway); anything a client sends in
    // these headers is dropped first.
    headers.delete("X-Edge-Client-IP");
    headers.delete("X-Edge-Proxy-Key");
    const caller = request.headers.get("CF-Connecting-IP");
    if (caller) {
      headers.set("X-Forwarded-For", caller);
      if (env.EDGE_PROXY_SECRET) {
        headers.set("X-Edge-Client-IP", caller);
        headers.set("X-Edge-Proxy-Key", env.EDGE_PROXY_SECRET);
      }
    }
    headers.set("X-Forwarded-Host", url.host);
    headers.set("X-Forwarded-Proto", "https");

    const reads = ["GET", "HEAD"].includes(request.method);
    try {
      const answer = await fetch(target, {
        method: request.method,
        headers,
        body: reads ? undefined : request.body,
        redirect: "manual",
        ...(reads ? { signal: AbortSignal.timeout(READ_TIMEOUT_MS) } : {}),
      });
      // Railway's own "no such app" page, as when the service is stopped. It
      // is a 404, which the shop would read as "no such piece".
      if (answer.headers.get("x-railway-fallback") === "true")
        return unreachable();
      if (kept && answer.status === 200 && !answer.headers.has("Set-Cookie"))
        ctx.waitUntil(kept.put(copyOf, answer.clone()).catch(() => undefined));
      return answer;
    } catch {
      return unreachable();
    }
  },
};

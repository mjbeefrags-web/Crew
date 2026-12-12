// The storefront Worker: static files, plus /api/* passed through to the API.
//
// Why: the shop and the API used to live on different sites (workers.dev and
// railway.app). Browsers don't send a site's cookies on requests from another
// site, so the guest cart cookie and the sign-in cookie never came back: every
// "add to cart" made a new one-item cart, and a reload signed people out.
// Served from the shop's own address, those cookies are first-party.

const HOP_BY_HOP = [
  "connection",
  "keep-alive",
  "transfer-encoding",
  "upgrade",
  "host",
];

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);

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

    try {
      return await fetch(target, {
        method: request.method,
        headers,
        body: ["GET", "HEAD"].includes(request.method)
          ? undefined
          : request.body,
        redirect: "manual",
      });
    } catch {
      // Unreachable API: a 502 the shop reads as "down", so it switches to
      // the backup copy of the catalogue.
      return Response.json(
        {
          error: {
            code: "api_unreachable",
            message: "The shop is having trouble right now.",
          },
        },
        { status: 502 },
      );
    }
  },
};

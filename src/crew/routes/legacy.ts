/**
 * Every address the old storefronts (v1 and the /v2 edition) published, mapped
 * to its CREW 2.0 canonical page. Unknown paths return null and render 404.
 *
 * The query string and hash are always carried over by the caller, so search
 * terms, OAuth callback codes and campaign tags survive the redirect.
 */

const CANONICAL = new Set([
  "/",
  "/shop",
  "/about",
  "/contact",
  "/cart",
  "/checkout",
  "/saved",
  "/delivery",
  "/returns",
  "/privacy",
  "/terms",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/auth/callback",
  "/account",
  "/account/profile",
  "/account/addresses",
  "/account/orders",
]);

type Rule = [RegExp, string | ((match: RegExpMatchArray) => string)];

const RULES: readonly Rule[] = [
  [/^\/products\/([^/]+)$/, (m) => `/shop/${m[1]}`],
  [/^\/new-arrivals$/, "/shop?sort=newest"],
  [/^\/(search|showroom|lookbook|event-horizon|room)$/, "/shop"],
  [/^\/drops(\/.*)?$/, "/shop"],
  [/^\/(find-stores|stores)(\/.*)?$/, "/contact"],
  [/^\/(support|faq)$/, "/contact"],
  [/^\/shipping$/, "/delivery"],
  [/^\/policies\/privacy$/, "/privacy"],
  [/^\/policies\/(terms|.+)$/, "/terms"],
  [/^\/wishlist$/, "/saved"],
  [/^\/order-confirmation\/([^/]+)$/, (m) => `/order/${m[1]}`],
  [/^\/concept$/, "/about"],
  [/^\/design-system$/, "/"],
];

/** Returns the canonical target for a legacy path, or null when there is none. */
export function canonicalFor(pathname: string): string | null {
  const trimmed = pathname.replace(/\/+$/, "") || "/";
  const isV2 = trimmed === "/v2" || trimmed.startsWith("/v2/");
  const path = isV2 ? trimmed.slice(3) || "/" : trimmed;

  for (const [pattern, target] of RULES) {
    const match = path.match(pattern);
    if (match) return typeof target === "string" ? target : target(match);
  }
  if (!isV2) return null;
  // A /v2 copy of a page that exists at the same canonical address.
  if (
    CANONICAL.has(path) ||
    /^\/shop\/[^/]+$/.test(path) ||
    /^\/order\/[^/]+$/.test(path) ||
    /^\/account\/orders\/[^/]+$/.test(path)
  )
    return path;
  return null;
}

/**
 * The old drop rooms opened on one piece (?piece=mind-02&colour=Deep+Red).
 * Those links, and the /shop addresses they were first redirected to, go to
 * that piece with its colour chosen. The edge does the same for /drops/*
 * (worker/index.js), so a shared link costs one hop.
 */
export function pieceLink(pathname: string, search: string): string | null {
  if (!/^(\/v2)?\/(shop|drops(\/.*)?)\/?$/.test(pathname)) return null;
  const params = new URLSearchParams(search);
  const piece = params.get("piece");
  if (!piece || !/^mind-0[1-5]$/.test(piece)) return null;
  const colour = params.get("colour");
  return `/shop/${piece}-psychedelic-hoodie${
    colour ? `?${new URLSearchParams({ colour })}` : ""
  }`;
}

/** Joins a target (which may carry its own query) with the original search and hash. */
export function withSearch(target: string, search: string, hash = ""): string {
  const [path, own = ""] = target.split("?");
  const params = new URLSearchParams(own);
  new URLSearchParams(search).forEach((value, key) => {
    if (!params.has(key)) params.set(key, value);
  });
  const query = params.toString();
  return `${path}${query ? `?${query}` : ""}${hash}`;
}

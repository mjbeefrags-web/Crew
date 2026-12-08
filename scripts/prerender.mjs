/**
 * Build-time static rendering for public storefront routes.
 *
 * A client-only SPA cannot paint until its JS bundle has downloaded and run.
 * This writes real HTML into dist/ so the first paint happens immediately;
 * main.tsx then hydrates that markup instead of replacing it. Cart, checkout,
 * account and admin stay client-rendered because they are user-specific.
 */
process.env.BUILD_TARGET = "docker"; // skip the Cloudflare dev plugin in SSR
process.env.VITEST = "1"; // avoid the build-time route-override behaviour

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createServer } from "vite";

const outDir = path.resolve("dist");
const template = await readFile(path.join(outDir, "index.html"), "utf8");
const marker = '<div id="root"></div>';
if (!template.includes(marker)) {
  throw new Error("dist/index.html has no empty #root; run vite build first");
}

// Where the site is served. Link previews need absolute URLs.
const SITE = (
  process.env.SITE_URL ||
  "https://crewww-storefront.crewww-storefront.workers.dev"
).replace(/\/$/, "");

const escape = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

/** Swap one tag in <head>, or add it if the template has none. */
function setTag(html, pattern, tag) {
  return pattern.test(html)
    ? html.replace(pattern, tag)
    : html.replace("</head>", `${tag}</head>`);
}

/** The page's own title, description, share card, canonical URL and JSON-LD. */
function withSeo(html, route, seo) {
  if (!seo) return html;
  const title = seo.title.includes("CREW") ? seo.title : `${seo.title} — CREW`;
  const url = SITE + (seo.path ?? route);
  // Pages without their own picture share the site's default card.
  const picture =
    seo.image ?? html.match(/property="og:image"\s+content="([^"]+)"/)?.[1];
  const image = picture ? new URL(picture, SITE + "/").toString() : null;
  const meta = (attr, key, value) => [
    new RegExp(String.raw`<meta\s+${attr}="${key}"[^>]*>`),
    `<meta ${attr}="${key}" content="${escape(value)}" />`,
  ];
  const tags = [
    [/<title>[^<]*<\/title>/, `<title>${escape(title)}</title>`],
    meta("name", "description", seo.description),
    meta("property", "og:title", title),
    meta("property", "og:description", seo.description),
    meta("property", "og:type", seo.type ?? "website"),
    meta("property", "og:url", url),
    meta("name", "twitter:title", title),
    meta("name", "twitter:description", seo.description),
    [
      /<link\s+rel="canonical"[^>]*>/,
      `<link rel="canonical" href="${escape(url)}" />`,
    ],
  ];
  if (image)
    tags.push(
      meta("property", "og:image", image),
      meta("name", "twitter:image", image),
    );
  for (const [pattern, tag] of tags) html = setTag(html, pattern, tag);
  if (seo.structuredData) {
    // A data block, not a script: CSP doesn't apply. "<" is escaped so the
    // JSON can never close the element early.
    const json = JSON.stringify(seo.structuredData).replaceAll("<", "\\u003c");
    html = html.replace(
      "</head>",
      `<script type="application/ld+json" id="crewww-structured-data">${json}</script></head>`,
    );
  }
  return html;
}

const vite = await createServer({
  server: { middlewareMode: true },
  appType: "custom",
  logLevel: "error",
});

try {
  const { render } = await vite.ssrLoadModule("/src/entry-ssr.tsx");
  const { editorials } = await vite.ssrLoadModule(
    "/src/crew/data/editorial.ts",
  );

  // CREW 2.0 public pages. Cart, checkout, order, account and auth stay
  // client-rendered because they are user-specific.
  const routes = new Set([
    "/",
    "/shop",
    "/looks",
    "/about",
    "/contact",
    "/delivery",
    "/returns",
    "/privacy",
    "/terms",
    ...editorials.map((piece) => `/shop/${piece.slug}`),
  ]);

  let written = 0;
  for (const route of routes) {
    const rendered = await render(route);
    const html = rendered.html.replace(/^(?:<link[^>]*>)+/, "");
    // Preload the first artwork the prerendered page paints. Without this the
    // LCP image is only discovered after CSS/HTML parsing, adding seconds on a
    // throttled phone.
    const art = html.match(/\/images\/drops\/[^"')]+\.webp/)?.[0];
    // Avoid preloading artwork that the shared template already preloads.
    const alreadyPreloaded = art ? template.includes(`href="${art}"`) : true;
    const preloadLink =
      art && !alreadyPreloaded
        ? `<link rel="preload" as="image" href="${art}" fetchpriority="high" />`
        : "";
    const document = withSeo(template, route, rendered.seo)
      .replace("</head>", `${preloadLink}</head>`)
      .replace(
        marker,
        `<div id="root" data-prerendered="true" data-route="${route}">${html}</div>`,
      );
    const file =
      route === "/"
        ? path.join(outDir, "index.html")
        : path.join(outDir, route.replace(/^\//, ""), "index.html");
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, document, "utf8");
    written += 1;
  }
  // Every public page, for search engines; robots.txt points at it.
  const sitemap = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...[...routes].map(
      (route) => `  <url><loc>${escape(SITE + route)}</loc></url>`,
    ),
    "</urlset>",
    "",
  ].join("\n");
  await writeFile(path.join(outDir, "sitemap.xml"), sitemap, "utf8");
  const robots = await readFile(path.join(outDir, "robots.txt"), "utf8");
  if (!robots.includes("Sitemap:"))
    await writeFile(
      path.join(outDir, "robots.txt"),
      `${robots.trimEnd()}\nSitemap: ${SITE}/sitemap.xml\n`,
      "utf8",
    );
  console.log(
    `Prerendered ${written} public routes into dist/, with a sitemap.`,
  );
} finally {
  await vite.close();
}

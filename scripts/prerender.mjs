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

import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { createServer } from "vite";

const outDir = path.resolve("dist");
const template = await readFile(path.join(outDir, "index.html"), "utf8");
const marker = '<div id="root"></div>';

// The minifier writes `animation-duration: 0s` for scroll-linked animations
// given without one, which freezes them: development moves, the live site
// doesn't. Refuse to build that.
for (const file of await readdir(path.join(outDir, "assets"))) {
  if (!file.endsWith(".css")) continue;
  const css = await readFile(path.join(outDir, "assets", file), "utf8");
  for (const [, rule, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g))
    if (
      /animation-timeline:(?!auto[;}]|auto$)/.test(body) &&
      /animation-duration:[^;]*\b0s/.test(body)
    )
      throw new Error(
        `${file}: "${rule.trim()}" is tied to the scroll but lasts 0s, so it never moves. Give each of its animations a duration (1ms).`,
      );
}
if (!template.includes(marker)) {
  throw new Error("dist/index.html has no empty #root; run vite build first");
}

// Each page's own stylesheet (src/crew/styles/<page>.css) ships with its lazy
// chunk. Static HTML must link it up front or the page paints unstyled until
// the chunk loads. The manifest maps source modules to their built CSS.
const manifestPath = path.join(outDir, ".vite", "manifest.json");
const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
const PAGE_MODULE = [
  [/^\/shop\/./, "src/crew/pages/Product.tsx"],
  [/^\/shop$/, "src/crew/pages/Shop.tsx"],
  [/^\/looks/, "src/crew/pages/Looks.tsx"],
  [
    /^\/(about|contact|delivery|returns|privacy|terms)$/,
    "src/crew/pages/Content.tsx",
  ],
];
function cssFor(key, seen = new Set()) {
  const chunk = manifest[key];
  if (!chunk || seen.has(key)) return [];
  seen.add(key);
  // Static imports only: dynamic ones (World, admin) load their CSS later.
  return [
    ...(chunk.css ?? []),
    ...(chunk.imports ?? []).flatMap((k) => cssFor(k, seen)),
  ];
}
const entryCss = new Set(
  Object.values(manifest)
    .filter((c) => c.isEntry)
    .flatMap((c) => c.css ?? []),
);
const moduleFor = (route) =>
  PAGE_MODULE.find(([pattern]) => pattern.test(route))?.[1];
function pageStyles(route) {
  const module = moduleFor(route);
  if (!module) return "";
  return [...new Set(cssFor(module))]
    .filter((file) => !entryCss.has(file))
    .map(inlineCss)
    .join("");
}

// Stylesheets go inside the page. As separate files they block the first
// paint for a round trip and then share a phone's bandwidth with the app and
// the fonts; compressed, they add about 17 KB to the HTML instead.
const cssText = new Map();
for (const file of new Set(Object.values(manifest).flatMap((c) => c.css ?? [])))
  cssText.set(file, (await readFile(path.join(outDir, file), "utf8")).trim());
function inlineCss(file) {
  return `<style data-file="/${file}">${cssText.get(file)}</style>`;
}
const styled = template.replace(
  /<link rel="stylesheet"[^>]*href="\/([^"]+\.css)"[^>]*>/g,
  (link, file) => (cssText.has(file) ? inlineCss(file) : link),
);
if (styled === template)
  throw new Error("dist/index.html links no stylesheet to inline");
// The static page is already readable, so its lead photo goes first and the
// app that brings it to life follows on the same connection.
const styledTemplate = styled
  .replace(
    /<script type="module"/g,
    '<script type="module" fetchpriority="low"',
  )
  .replace(/<link rel="modulepreload"/g, '$& fetchpriority="low"');

// The page's own code, named up front. Otherwise the browser learns of it
// only once the app has downloaded and run, one more round trip away.
function jsFor(key, seen = new Set()) {
  const chunk = manifest[key];
  if (!chunk || seen.has(key)) return [];
  seen.add(key);
  return [chunk.file, ...(chunk.imports ?? []).flatMap((k) => jsFor(k, seen))];
}
function pageScripts(route) {
  return [...new Set(jsFor(moduleFor(route)))]
    .filter((file) => !template.includes(`/${file}"`))
    .map(
      (file) =>
        `<link rel="modulepreload" fetchpriority="low" crossorigin href="/${file}">`,
    )
    .join("");
}

/**
 * On a product page the photo is what the shopper came for, and on a phone it
 * would share the line with five times its weight in code. So the app waits
 * in a <template> until the photo is in; a touch, a key or 1.5 s starts it
 * sooner. The same bytes arrive in the same time, the photo just goes first.
 *
 * The text is fixed: its hash is in the Content-Security-Policy
 * (public/_headers), and the build fails below if the two disagree.
 */
const START_APP = `(function(){var d=document,t=d.getElementById("crew-app"),i=d.querySelector('img[fetchpriority="high"]');function go(){if(!t)return;var c=d.importNode(t.content,true);t=null;d.head.appendChild(c)}if(!i||i.complete)return go();i.addEventListener("load",go);i.addEventListener("error",go);d.addEventListener("pointerdown",go,{capture:true,once:true});d.addEventListener("keydown",go,{capture:true,once:true});setTimeout(go,1500)})()`;
const startHash = createHash("sha256").update(START_APP).digest("base64");
if (
  !(await readFile(path.join(outDir, "_headers"), "utf8")).includes(startHash)
)
  throw new Error(`public/_headers must allow 'sha256-${startHash}'`);

/**
 * Cloudflare answers every address without a file of its own (the cart, an
 * order link, log in) with the home page's. Until the app has started, those
 * visitors saw the home page's hero, then the page they asked for. This hides
 * it (crew.css, .elsewhere) and leaves the header; src/main.tsx takes it off.
 */
const ELSEWHERE = `if(location.pathname!=="/")document.documentElement.classList.add("elsewhere")`;
const elsewhereHash = createHash("sha256").update(ELSEWHERE).digest("base64");
if (
  !(await readFile(path.join(outDir, "_headers"), "utf8")).includes(
    elsewhereHash,
  )
)
  throw new Error(`public/_headers must allow 'sha256-${elsewhereHash}'`);

function photoFirst(html) {
  const app = [];
  const rest = html.replace(
    /<link rel="modulepreload"[^>]*>|<script type="module"[^>]*><\/script>/g,
    (tag) => {
      app.push(tag);
      return "";
    },
  );
  if (!app.some((tag) => tag.startsWith("<script")))
    throw new Error("the product page has no app script to hold back");
  return rest.replace(
    "</body>",
    () =>
      `<template id="crew-app">${app.join("")}</template><script>${START_APP}</script></body>`,
  );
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
    // Same srcset and sizes as the image itself, so it is fetched once.
    // A <source> before it is the AVIF set, which is then what gets fetched.
    const [, source, lead] =
      html.match(
        /(?:<source([^>]*)\/?>)?(<img[^>]*fetchpriority="high"[^>]*>)/i,
      ) ?? [];
    const attribute = (name) =>
      lead?.match(new RegExp(`\\s${name}="([^"]*)"`, "i"))?.[1];
    const of = (name) =>
      source?.match(new RegExp(`\\s${name}="([^"]*)"`, "i"))?.[1];
    const preload = (href, more = "") =>
      `<link rel="preload" as="image" href="${href}"${more} fetchpriority="high" />`;
    // A <source> for some screens only is a different picture, not another
    // format of the same one: each screen asks for its own.
    const screens = of("media");
    const avif = screens ? undefined : of("srcset");
    const srcset = avif ?? attribute("srcset");
    const sizes = attribute("sizes");
    const preloadLink = !lead
      ? ""
      : screens
        ? preload(of("srcset"), ` media="${screens}"`) +
          preload(attribute("src"), ` media="not all and ${screens}"`)
        : preload(
            attribute("src"),
            (srcset
              ? ` imagesrcset="${srcset}"${sizes ? ` imagesizes="${sizes}"` : ""}`
              : "") + (avif ? ' type="image/avif"' : ""),
          );
    // Functions, not strings: "$" in the CSS or copy must stay literal.
    const document = withSeo(styledTemplate, route, rendered.seo)
      .replace(
        "</head>",
        () => `${pageStyles(route)}${pageScripts(route)}</head>`,
      )
      // Ahead of the fonts and the app: without HTTP/2 priorities, whatever is
      // asked for first gets the bandwidth.
      .replace(/<link\s+rel="preload"/, (first) => `${preloadLink}${first}`)
      .replace(
        marker,
        () =>
          `<div id="root" data-prerendered="true" data-route="${route}">${html}</div>`,
      )
      .replace("</head>", (end) =>
        route === "/" ? `<script>${ELSEWHERE}</script>${end}` : end,
      );
    const file =
      route === "/"
        ? path.join(outDir, "index.html")
        : path.join(outDir, route.replace(/^\//, ""), "index.html");
    await mkdir(path.dirname(file), { recursive: true });
    const held = /^\/shop\/./.test(route) && lead;
    await writeFile(file, held ? photoFirst(document) : document, "utf8");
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
  // The manifest was only for this script; do not deploy it.
  await rm(path.join(outDir, ".vite"), { recursive: true, force: true });
  console.log(
    `Prerendered ${written} public routes into dist/, with a sitemap.`,
  );
} finally {
  await vite.close();
}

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

const vite = await createServer({
  server: { middlewareMode: true },
  appType: "custom",
  logLevel: "error",
});

try {
  const { render } = await vite.ssrLoadModule("/src/entry-ssr.tsx");
  const { editorials } = await vite.ssrLoadModule("/src/crew/data/editorial.ts");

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
    const html = (await render(route)).replace(/^(?:<link[^>]*>)+/, "");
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
    const document = template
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
  console.log(`Prerendered ${written} public routes into dist/.`);
} finally {
  await vite.close();
}

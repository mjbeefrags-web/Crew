/**
 * CREW 2.0 page metrics: FCP, LCP, CLS, long tasks (a TBT/INP proxy), bytes
 * and the black-hole render mode, at desktop, tablet and throttled mobile.
 *
 *   node perf/crew-vitals.mjs <dist-dir> [label] [routes...]
 *
 * Serves the build with an SPA fallback on a free port, so it measures the
 * real prerendered output. Results print as JSON and are written to
 * perf/results/crew-vitals-<label>.json.
 */
import { createReadStream, existsSync, statSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { chromium } from "@playwright/test";

const dist = path.resolve(process.argv[2] ?? "dist");
const label = process.argv[3] ?? "after";
const routes = process.argv.slice(4).length
  ? process.argv.slice(4)
  : ["/", "/shop", "/shop/mind-02-psychedelic-hoodie"];

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".json": "application/json",
};

function resolveFile(urlPath) {
  const clean = decodeURIComponent(urlPath.split("?")[0]);
  const direct = path.join(dist, clean);
  if (existsSync(direct) && statSync(direct).isFile()) return direct;
  const index = path.join(dist, clean, "index.html");
  if (existsSync(index)) return index;
  return path.join(dist, "index.html");
}

const server = createServer((req, res) => {
  const file = resolveFile(req.url ?? "/");
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream" });
  createReadStream(file).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}`;

const PROFILES = [
  { name: "desktop-1440x900", viewport: { width: 1440, height: 900 }, mobile: false },
  { name: "tablet-768x1024", viewport: { width: 768, height: 1024 }, mobile: true },
  {
    name: "mobile-375x812-throttled",
    viewport: { width: 375, height: 812 },
    mobile: true,
    // Roughly Lighthouse's mobile profile: 4x CPU, ~1.6 Mbps, 150 ms RTT.
    cpu: 4,
    network: { latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 },
  },
];

const browser = await chromium.launch({ args: ["--enable-webgl", "--ignore-gpu-blocklist", "--use-angle=swiftshader"] });
const results = [];

for (const profile of PROFILES) {
  for (const route of routes) {
    const context = await browser.newContext({
      viewport: profile.viewport,
      isMobile: profile.mobile,
      hasTouch: profile.mobile,
      deviceScaleFactor: profile.mobile ? 2 : 1,
    });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
    if (profile.network) await cdp.send("Network.emulateNetworkConditions", { offline: false, ...profile.network });
    if (profile.cpu) await cdp.send("Emulation.setCPUThrottlingRate", { rate: profile.cpu });

    let bytes = 0;
    const byType = {};
    cdp.on("Network.loadingFinished", (event) => {
      bytes += event.encodedDataLength;
    });
    page.on("response", (response) => {
      const type = response.request().resourceType();
      byType[type] = (byType[type] ?? 0) + 1;
    });

    await page.addInitScript(() => {
      window.__vitals = { lcp: 0, cls: 0, longTasks: 0, longTaskMs: 0 };
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) window.__vitals.lcp = entry.startTime;
      }).observe({ type: "largest-contentful-paint", buffered: true });
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.__vitals.cls += entry.value;
      }).observe({ type: "layout-shift", buffered: true });
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          window.__vitals.longTasks += 1;
          window.__vitals.longTaskMs += Math.max(0, entry.duration - 50);
        }
      }).observe({ type: "longtask", buffered: true });
    });

    await page.goto(base + route, { waitUntil: "load", timeout: 120_000 });
    await page.waitForTimeout(profile.cpu ? 6000 : 3000);
    // Interaction probe: time from a click to the next paint (an INP proxy).
    const interaction = await page.evaluate(async () => {
      const target = document.querySelector(".hd-cart");
      if (!target) return null;
      const start = performance.now();
      target.click();
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return Math.round(performance.now() - start);
    });
    const metrics = await page.evaluate(() => {
      const fcp = performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? null;
      const canvas = document.querySelector("canvas.horizon");
      return {
        fcp: fcp && Math.round(fcp),
        lcp: Math.round(window.__vitals.lcp),
        cls: Number(window.__vitals.cls.toFixed(4)),
        longTasks: window.__vitals.longTasks,
        blockingMs: Math.round(window.__vitals.longTaskMs),
        horizon: canvas ? canvas.dataset.mode ?? "pending" : "none",
        canvases: document.querySelectorAll("canvas").length,
      };
    });
    results.push({ label, profile: profile.name, route, ...metrics, clickToPaintMs: interaction, kb: Math.round(bytes / 1024), requests: byType });
    await context.close();
  }
}

await browser.close();
server.close();
await mkdir("perf/results", { recursive: true });
await writeFile(`perf/results/crew-vitals-${label}.json`, JSON.stringify(results, null, 2));
for (const row of results)
  console.log(
    [row.profile.padEnd(26), row.route.padEnd(36), `FCP ${row.fcp}`, `LCP ${row.lcp}`, `CLS ${row.cls}`, `block ${row.blockingMs}ms`, `click ${row.clickToPaintMs}ms`, `${row.kb} KB`, row.horizon].join("  "),
  );

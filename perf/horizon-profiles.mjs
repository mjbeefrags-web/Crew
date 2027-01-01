import { chromium, devices } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';

const base = process.env.PERF_BASE_URL ?? 'http://127.0.0.1:4191';
const profiles = [
  { name: 'desktop', options: { viewport: { width: 1440, height: 900 } }, cpu: 1 },
  { name: 'older-laptop', options: { viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 }, cpu: 4 },
  { name: 'android-pixel5', options: { ...devices['Pixel 5'] }, cpu: 4 },
  { name: 'iphone13-layout', options: { ...devices['iPhone 13'] }, cpu: 4 },
  { name: 'small-android', options: { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, cpu: 6 },
];

const browser = await chromium.launch();
const results = [];
try {
  for (const profile of profiles) {
    const context = await browser.newContext(profile.options);
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: profile.cpu });
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await page.locator('.hz canvas[data-lit]').first().waitFor({ timeout: 30000 });
    await page.locator('#crew-intro').waitFor({ state: 'hidden', timeout: 10000 });
    const result = await page.evaluate(() => new Promise((resolve) => {
      const gaps = [];
      let previous = 0;
      let start = 0;
      const sample = (now) => {
        if (!start) start = now;
        if (previous) gaps.push(now - previous);
        previous = now;
        if (now - start < 5000) return requestAnimationFrame(sample);
        const sorted = [...gaps].sort((a, b) => a - b);
        const canvas = document.querySelector('.hz canvas.horizon');
        resolve({ mode: canvas?.dataset.mode, buffer: [canvas?.width, canvas?.height], css: [canvas?.clientWidth, canvas?.clientHeight],
          rafFps: Math.round(gaps.length * 1000 / (now - start)),
          p95RafMs: Math.round(sorted[Math.floor(sorted.length * 0.95)]), maxRafMs: Math.round(Math.max(...gaps)) });
      };
      requestAnimationFrame(sample);
    }));
    results.push({ profile: profile.name, cpuThrottle: profile.cpu, ...result });
    await context.close();
  }
} finally { await browser.close(); }
await mkdir('perf/results', { recursive: true });
await writeFile('perf/results/horizon-profiles.json', JSON.stringify({ measuredAt: new Date().toISOString(), environment: 'Chromium emulation on host. RAF cadence is not GPU frame throughput or physical device FPS.', results }, null, 2));
console.log(JSON.stringify(results, null, 2));

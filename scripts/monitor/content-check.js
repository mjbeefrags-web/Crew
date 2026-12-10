#!/usr/bin/env node
/**
 * Content Drift Detection for CREW Storefront
 * Detects changes in product data, prices, copy, and structure
 */

import { chromium } from '@playwright/test';

const TARGET_URL = process.env.TARGET_URL || 'https://crewww-storefront.crewww-storefront.workers.dev/';
const BASELINE_FILE = process.env.BASELINE_FILE || 'scripts/monitor/baselines/content-baseline.json';
const DISCORD_WEBHOOK = process.env.DISCORD_WEBHOOK;
const REPORTS_DIR = 'reports';

async function ensureDir(dir) {
  const fs = await import('fs/promises');
  await fs.mkdir(dir, { recursive: true });
}

async function writeReport(data) {
  await ensureDir(REPORTS_DIR);
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `${REPORTS_DIR}/content-${timestamp}.json`;
  const fs = await import('fs/promises');
  await fs.writeFile(filename, JSON.stringify(data, null, 2));
  return filename;
}

async function readBaseline() {
  const fs = await import('fs/promises');
  try {
    const content = await fs.readFile(BASELINE_FILE, 'utf8');
    return JSON.parse(content);
  } catch (e) {
    return null;
  }
}

async function writeBaseline(data) {
  const fs = await import('fs/promises');
  await ensureDir('scripts/monitor/baselines');
  await fs.writeFile(BASELINE_FILE, JSON.stringify(data, null, 2));
}

async function sendDiscordAlert(message) {
  if (!DISCORD_WEBHOOK) return;
  try {
    await fetch(DISCORD_WEBHOOK, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: message }),
    });
  } catch (e) {
    console.error('Failed to send Discord alert:', e.message);
  }
}

async function extractContent(page, url) {
  await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForLoadState('domcontentloaded');

  return {
    url,
    title: await page.title(),
    h1: await page.locator('main h1').first().textContent().catch(() => null),
    metaDescription: await page.locator('meta[name="description"]').getAttribute('content').catch(() => null),
    products: await page.evaluate(() => {
      const items = document.querySelectorAll('.feature, .grid .card');
      return Array.from(items).map(item => ({
        name: item.querySelector('.feature-title, .card-title, h3, h4')?.textContent?.trim() || '',
        price: item.querySelector('[class*="price"], [data-price]')?.textContent?.trim() || '',
        link: item.querySelector('a')?.href || '',
      })).filter(p => p.name);
    }),
    navigation: await page.evaluate(() => {
      const nav = document.querySelector('nav[role="navigation"]');
      if (!nav) return [];
      return Array.from(nav.querySelectorAll('a')).map(a => ({
        text: a.textContent?.trim(),
        href: a.href,
      }));
    }),
    ctaButtons: await page.evaluate(() => {
      return Array.from(document.querySelectorAll('main button, main a[role="button"]')).map(btn => ({
        text: btn.textContent?.trim(),
        ariaLabel: btn.getAttribute('aria-label'),
      }));
    }),
    timestamp: new Date().toISOString(),
  };
}

async function compareContent(baseline, current) {
  const changes = [];

  // Compare titles
  if (baseline.title !== current.title) {
    changes.push({ type: 'title', baseline: baseline.title, current: current.title });
  }

  // Compare H1
  if (baseline.h1 !== current.h1) {
    changes.push({ type: 'h1', baseline: baseline.h1, current: current.h1 });
  }

  // Compare products
  const baselineProducts = baseline.products || [];
  const currentProducts = current.products || [];

  if (baselineProducts.length !== currentProducts.length) {
    changes.push({
      type: 'product_count',
      baseline: baselineProducts.length,
      current: currentProducts.length,
    });
  }

  // Compare each product by name
  const baselineMap = new Map(baselineProducts.map(p => [p.name, p]));
  for (const curr of currentProducts) {
    const base = baselineMap.get(curr.name);
    if (!base) {
      changes.push({ type: 'product_added', product: curr });
    } else {
      if (base.price !== curr.price) {
        changes.push({ type: 'price_change', product: curr.name, baseline: base.price, current: curr.price });
      }
      if (base.link !== curr.link) {
        changes.push({ type: 'link_change', product: curr.name, baseline: base.link, current: curr.link });
      }
      baselineMap.delete(curr.name);
    }
  }
  for (const [name, product] of baselineMap) {
    changes.push({ type: 'product_removed', product });
  }

  // Compare navigation
  const baseNav = baseline.navigation || [];
  const currNav = current.navigation || [];
  if (JSON.stringify(baseNav) !== JSON.stringify(currNav)) {
    changes.push({ type: 'navigation_change', baseline: baseNav, current: currNav });
  }

  return changes;
}

async function runContentCheck() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  const pagesToCheck = [
    { name: 'home', path: '/' },
    { name: 'shop', path: '/shop' },
    { name: 'about', path: '/about' },
    { name: 'contact', path: '/contact' },
  ];

  const currentContent = {};
  for (const { name, path } of pagesToCheck) {
    console.log(`Checking ${name}...`);
    currentContent[name] = await extractContent(page, `${TARGET_URL}${path}`);
  }

  await browser.close();
  await context.close();

  const baseline = await readBaseline();
  let allChanges = [];

  if (!baseline) {
    console.log('No baseline found. Creating initial baseline...');
    await writeBaseline(currentContent);
    console.log(`Baseline saved to ${BASELINE_FILE}`);
  } else {
    for (const { name } of pagesToCheck) {
      const changes = await compareContent(baseline[name] || {}, currentContent[name]);
      if (changes.length > 0) {
        allChanges.push({ page: name, changes });
      }
    }
  }

  const result = {
    timestamp: new Date().toISOString(),
    url: TARGET_URL,
    pagesChecked: pagesToCheck.map(p => p.name),
    hasBaseline: !!baseline,
    changes: allChanges,
    changeCount: allChanges.reduce((sum, p) => sum + p.changes.length, 0),
  };

  const reportFile = await writeReport(result);
  console.log(`\nContent Check: ${result.changeCount} changes detected across ${allChanges.length} pages`);
  console.log(`Report saved: ${reportFile}`);

  if (result.changeCount > 0) {
    const summary = allChanges.map(p => `${p.page}: ${p.changes.map(c => c.type).join(', ')}`).join('\n');
    const message = `**CREW Content Drift Detected**\n${result.changeCount} changes found:\n${summary}\nURL: ${TARGET_URL}\nTime: ${result.timestamp}`;
    await sendDiscordAlert(message);
    console.error('CHANGES DETECTED:', summary);
  } else {
    console.log('✅ No content drift detected');
  }

  // Update baseline if we want to track current as new baseline
  // await writeBaseline(currentContent);

  if (result.changeCount > 0) {
    process.exit(1);
  }
}

runContentCheck().catch(e => {
  console.error('Content check failed:', e);
  process.exit(1);
});
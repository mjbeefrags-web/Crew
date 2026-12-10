#!/usr/bin/env node
/**
 * Synthetic Transaction Check for CREW Storefront
 * Runs critical user flows: browse -> product -> cart -> checkout start
 */

import { chromium } from '@playwright/test';

const TARGET_URL = process.env.TARGET_URL || 'https://crewww-storefront.crewww-storefront.workers.dev/';
const DISCORD_WEBHOOK = process.env.DISCORD_WEBHOOK;
const REPORTS_DIR = 'reports';

async function ensureDir(dir) {
  const fs = await import('fs/promises');
  await fs.mkdir(dir, { recursive: true });
}

async function writeReport(data) {
  await ensureDir(REPORTS_DIR);
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `${REPORTS_DIR}/synthetic-${timestamp}.json`;
  const fs = await import('fs/promises');
  await fs.writeFile(filename, JSON.stringify(data, null, 2));
  return filename;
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

async function runSyntheticChecks() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  const page = await context.newPage();

  const results = {
    timestamp: new Date().toISOString(),
    url: TARGET_URL,
    checks: [],
    passed: 0,
    failed: 0,
  };

  async function check(name, fn) {
    const start = Date.now();
    try {
      await fn(page);
      const duration = Date.now() - start;
      results.checks.push({ name, status: 'PASS', durationMs: duration });
      results.passed++;
      console.log(`✅ ${name} (${duration}ms)`);
      return true;
    } catch (e) {
      const duration = Date.now() - start;
      results.checks.push({ name, status: 'FAIL', durationMs: duration, error: e.message });
      results.failed++;
      console.error(`❌ ${name}: ${e.message}`);
      return false;
    }
  }

  // 1. Home page loads
  await check('Home page loads', async (page) => {
    await page.goto(TARGET_URL, { waitUntil: 'networkidle', timeout: 30000 });
    await page.waitForSelector('main h1', { timeout: 10000 });
    await expect(page.locator('main h1').first()).toContainText('Psychedelic');
  });

  // 2. Navigation works
  await check('Navigation - Shop link', async (page) => {
    await page.goto(TARGET_URL, { waitUntil: 'networkidle' });
    await page.getByRole('link', { name: /^SHOP/ }).click();
    await page.waitForURL(/\/shop/);
    await expect(page.locator('main h1').first()).toBeVisible();
  });

  // 3. Product listing displays
  await check('Product listing displays', async (page) => {
    await page.goto(`${TARGET_URL}/shop`, { waitUntil: 'networkidle' });
    await expect(page.locator('.feature, .grid .card').first()).toBeVisible({ timeout: 10000 });
  });

  // 4. Product page loads
  await check('Product page loads', async (page) => {
    await page.goto(`${TARGET_URL}/shop`, { waitUntil: 'networkidle' });
    const firstProduct = page.locator('.feature-title a, .grid .card-link').first();
    await expect(firstProduct).toBeVisible();
    await firstProduct.click();
    await page.waitForURL(/\/shop\/mind-/);
    await expect(page.locator('main h1')).toBeVisible();
  });

  // 5. Add to cart
  await check('Add to cart', async (page) => {
    await page.goto(`${TARGET_URL}/shop/mind-01-psychedelic-hoodie`, { waitUntil: 'networkidle' });
    await page.locator('input[name=size]').first().check();
    await page.getByRole('button', { name: 'Add to cart' }).first().click();
    // Wait for fly animation to complete
    await expect(page.locator('.fly')).toHaveCount(0, { timeout: 5000 });
    await expect(page.locator('.hd-count')).toHaveText(/01/);
  });

  // 6. Cart drawer opens
  await check('Cart drawer opens', async (page) => {
    await page.goto(`${TARGET_URL}/shop/mind-01-psychedelic-hoodie`, { waitUntil: 'networkidle' });
    await page.locator('input[name=size]').first().check();
    await page.getByRole('button', { name: 'Add to cart' }).first().click();
    // Wait for fly animation to complete
    await expect(page.locator('.fly')).toHaveCount(0, { timeout: 5000 });
    // Wait for cart count to update
    await expect(page.locator('.hd-count')).toHaveText(/01/);
    // Wait a bit more for any state transitions
    await page.waitForTimeout(1000);
    // Click via JS to bypass inert state
    await page.locator('button.hd-cart').first().click({ force: true });
    await expect(page.getByRole('dialog', { name: 'Cart' })).toBeVisible({ timeout: 10000 });
  });

  // 7. Checkout starts
  await check('Checkout flow starts', async (page) => {
    await page.goto(`${TARGET_URL}/shop/mind-01-psychedelic-hoodie`, { waitUntil: 'networkidle' });
    await page.locator('input[name=size]').first().check();
    await page.getByRole('button', { name: 'Add to cart' }).first().click();
    // Wait for fly animation to complete
    await expect(page.locator('.fly')).toHaveCount(0, { timeout: 5000 });
    // Wait for cart count to update
    await expect(page.locator('.hd-count')).toHaveText(/01/);
    await page.waitForTimeout(1000);
    // Click via JS to bypass inert state
    await page.locator('button.hd-cart').first().click({ force: true });
    await expect(page.getByRole('dialog', { name: 'Cart' })).toBeVisible({ timeout: 10000 });
    await page.getByRole('dialog', { name: 'Cart' }).getByRole('link', { name: 'Checkout' }).click();
    await page.waitForURL(/\/checkout/);
    await expect(page.locator('main h1').first()).toBeVisible();
  });

  // 8. About page
  await check('About page loads', async (page) => {
    await page.goto(`${TARGET_URL}/about`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { level: 1, name: /CREW is psychedelic/ })).toBeVisible();
  });

  // 9. Contact page
  await check('Contact page loads', async (page) => {
    await page.goto(`${TARGET_URL}/contact`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });

  // 10. Mobile viewport
  await check('Mobile viewport works', async (page) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(TARGET_URL, { waitUntil: 'networkidle' });
    await expect(page.locator('main h1')).toBeVisible();
    await page.setViewportSize({ width: 1440, height: 900 });
  });

  await browser.close();
  await context.close();

  const reportFile = await writeReport(results);
  console.log(`\nSynthetic Check: ${results.passed} passed, ${results.failed} failed`);
  console.log(`Report saved: ${reportFile}`);

  if (results.failed > 0) {
    const message = `**CREW Synthetic Check Failed**\n${results.failed} of ${results.checks.length} checks failed\nURL: ${TARGET_URL}\nTime: ${results.timestamp}`;
    await sendDiscordAlert(message);
    process.exit(1);
  }
}

// Import expect for assertions
import { expect } from '@playwright/test';

runSyntheticChecks().catch(e => {
  console.error('Synthetic check failed:', e);
  process.exit(1);
});
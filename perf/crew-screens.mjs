/**
 * Desktop (1440×900) and mobile (375×812) screenshots of every major CREW 2.0
 * page, taken against whatever server PW_BASE_URL points at (API mode for real
 * prices and stock). Writes docs/crew-2-screens/<page>-<size>.png.
 *
 *   PW_BASE_URL=http://127.0.0.1:4174 node perf/crew-screens.mjs
 */
import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";

const base = process.env.PW_BASE_URL ?? "http://127.0.0.1:4174";
const out = "docs/crew-2-screens";
await mkdir(out, { recursive: true });

const SIZES = [
  { tag: "desktop", viewport: { width: 1440, height: 900 }, mobile: false },
  { tag: "mobile", viewport: { width: 375, height: 812 }, mobile: true },
];

const browser = await chromium.launch();
for (const size of SIZES) {
  const context = await browser.newContext({ viewport: size.viewport, isMobile: size.mobile, hasTouch: size.mobile, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const shot = async (name, full = false) => {
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${out}/${name}-${size.tag}.png`, fullPage: full });
  };

  for (const [name, path, full] of [
    ["01-home", "/", false],
    ["02-home-full", "/", true],
    ["03-shop", "/shop", false],
    ["05-product", "/shop/mind-02-psychedelic-hoodie", false],
    ["10-about", "/about", false],
    ["11-contact", "/contact", false],
    ["12-delivery", "/delivery", false],
    ["13-login", "/login", false],
    ["14-not-found", "/nowhere", false],
  ]) {
    await page.goto(base + path, { waitUntil: "networkidle" });
    await shot(name, full);
  }

  await page.goto(`${base}/shop?colour=Black&size=L`, { waitUntil: "networkidle" });
  await shot("04-shop-filtered");

  await page.goto(`${base}/shop/mind-02-psychedelic-hoodie`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Size guide" }).click();
  await shot("06-size-guide");
  await page.keyboard.press("Escape");
  if (!size.mobile) {
    await page.getByRole("button", { name: /Enter its world/ }).click();
    await page.waitForTimeout(1500);
    await shot("07-product-world");
    await page.keyboard.press("Escape");
  }
  await page.getByRole("radio", { name: "L", exact: true }).check();
  await page.getByRole("button", { name: "Add to cart" }).click();
  await shot("08-cart-drawer");
  await page.goto(`${base}/cart`, { waitUntil: "networkidle" });
  await shot("09-cart");
  await page.goto(`${base}/checkout`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Place order" }).click();
  await shot("15-checkout-validation", true);
  await page.getByLabel("First name").fill("Screen");
  await page.getByLabel("Last name").fill("Shot");
  await page.getByLabel("Email").fill(`screens-${Date.now()}@example.com`);
  await page.getByLabel("Phone").fill("0100 123 4567");
  await page.getByLabel("Street address").fill("1 Example Street");
  await page.getByLabel("City").fill("Cairo");
  await page.getByRole("button", { name: "Place order" }).click();
  await page.waitForURL(/\/order\//);
  await shot("16-order-confirmation");

  await page.goto(`${base}/register`, { waitUntil: "networkidle" });
  await page.getByLabel("First name").fill("Screen");
  await page.getByLabel("Last name").fill("Member");
  await page.getByLabel("Email").fill(`member-${Date.now()}-${size.tag}@example.com`);
  await page.getByLabel("Password").fill(`Shots-${Math.random().toString(36).slice(2)}-pw`);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/\/account$/);
  await shot("17-account");
  await page.goto(`${base}/account/addresses`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Add an address" }).click();
  await shot("18-account-addresses");

  if (size.mobile) {
    await page.goto(base + "/", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "MENU" }).click();
    await shot("19-mobile-menu");
  }
  await context.close();
}
await browser.close();
console.log(`Screenshots written to ${out}/`);

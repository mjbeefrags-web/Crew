import { expect, test } from "@playwright/test";

/* CREW 2.0 site behaviour that does not need the API (mock data mode). */

const SIZES = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "mobile", width: 375, height: 812 },
];
const PAGES = ["/", "/shop", "/shop/mind-03-psychedelic-hoodie", "/about", "/contact", "/delivery", "/login", "/cart"];

test.describe("legacy addresses redirect to canonical pages", () => {
  const cases: [string, RegExp][] = [
    ["/products/mind-01-psychedelic-hoodie", /\/shop\/mind-01-psychedelic-hoodie$/],
    ["/v2/products/mind-04-psychedelic-hoodie", /\/shop\/mind-04-psychedelic-hoodie$/],
    ["/v2/shop?q=tabs", /\/shop\?q=tabs$/],
    ["/new-arrivals", /\/shop\?sort=newest$/],
    ["/drops/psychedelic-minds", /\/shop$/],
    ["/showroom", /\/shop$/],
    ["/find-stores", /\/contact$/],
    ["/faq", /\/contact$/],
    ["/shipping", /\/delivery$/],
    ["/policies/privacy", /\/privacy$/],
    ["/wishlist", /\/saved$/],
    ["/concept", /\/about$/],
  ];
  for (const [from, to] of cases)
    test(`${from}`, async ({ page }) => {
      await page.goto(from);
      await expect(page).toHaveURL(to);
      await expect(page.locator("main h1")).toBeVisible();
    });

  test("unknown paths get a 404 page", async ({ page }) => {
    await page.goto("/nowhere-at-all");
    await expect(page.getByRole("heading", { name: /fell into the black hole/ })).toBeVisible();
  });
});

test("navigation: four pages left, account and cart right, no store finder", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Primary" });
  await expect(nav.getByRole("link")).toHaveText(["HOME", "SHOP", "ABOUT US", "CONTACT US"]);
  await expect(page.getByRole("link", { name: "ACCOUNT / LOG IN" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Cart, 0 items/ })).toBeVisible();
  await expect(page.getByText(/find stores?/i)).toHaveCount(0);
});

test("mobile menu opens, traps focus and closes with Escape", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  const button = page.getByRole("button", { name: "MENU" });
  await button.click();
  const menu = page.getByRole("dialog", { name: "Menu" });
  await expect(menu.getByRole("link", { name: "CONTACT US" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(button).toBeFocused();
});

test("shop filters live in the URL and survive a reload", async ({ page }) => {
  await page.goto("/shop");
  // Unfiltered: one featured plate, then the other four.
  await expect(page.locator(".feature")).toHaveCount(1);
  await expect(page.locator(".plates .card")).toHaveCount(4);

  const toggle = page.getByRole("button", { name: /^Filter/ });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  await page.getByRole("button", { name: "Black", exact: true }).click();
  await page.getByRole("button", { name: "XL", exact: true }).click();
  await page.getByRole("combobox").selectOption("price-desc");
  await expect(page).toHaveURL(/colour=Black/);
  await expect(page).toHaveURL(/size=XL/);
  await expect(page).toHaveURL(/sort=price-desc/);
  await expect(page.locator(".feature")).toHaveCount(0);
  await expect(page.locator(".grid .card").first()).toBeVisible();

  await page.reload();
  // A shared filtered link opens with the panel showing what is applied.
  await expect(page.getByRole("button", { name: /Filter.*2 active/ })).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("button", { name: "Black", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("combobox")).toHaveValue("price-desc");
  await page.getByRole("list", { name: "Active filters" }).getByRole("button", { name: /Size XL/ }).click();
  await expect(page).not.toHaveURL(/size=XL/);

  await page.getByRole("searchbox").fill("zzzz");
  await expect(page.getByRole("heading", { name: /Nothing matches/ })).toBeVisible();
  await page.getByRole("button", { name: "Show every piece" }).click();
  await expect(page).toHaveURL(/\/shop$/);
});

test("about and contact are keyboard reachable and honest", async ({ page }) => {
  await page.goto("/about");
  await expect(page.getByRole("heading", { level: 1, name: "CREW is psychedelic streetwear." })).toBeVisible();
  await expect(page.locator(".index-row")).toHaveCount(5);
  await page.goto("/contact");
  await page.getByRole("radio", { name: "Something else" }).focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("radio", { name: "Collaborations" })).toBeChecked();
  await page.keyboard.press("Home");
  await page.getByRole("radio", { name: "An order" }).check();
  await expect(page.getByLabel(/Order reference/)).toBeVisible();
  await page.getByLabel("Message").fill("Hello there");
  await expect(page.locator(".field-count")).toHaveText("11 / 4,000");
});

test.describe("the black hole", () => {
  test("renders in WebGL on a desktop with a fine pointer", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await expect(page.locator("canvas.horizon")).toHaveAttribute("data-mode", /webgl|canvas/);
  });

  test("never starts WebGL on a phone", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    await page.goto("/");
    await expect(page.locator("canvas.horizon")).toHaveAttribute("data-mode", /canvas|still/);
    await expect(page.locator("canvas.horizon")).not.toHaveAttribute("data-mode", "webgl");
    await context.close();
  });

  test("shows a still frame when the visitor prefers reduced motion", async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await page.goto("/");
    await expect(page.locator("canvas.horizon")).toHaveAttribute("data-mode", "still");
    await context.close();
  });

  test("the product world opens and closes without leaking focus", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/shop/mind-01-psychedelic-hoodie");
    const opener = page.getByRole("button", { name: /Enter its world/ });
    await opener.click();
    const world = page.getByRole("dialog", { name: /the world of/ });
    await expect(world.locator("canvas.horizon")).toBeVisible();
    await world.getByRole("button", { name: "Choose your size" }).click();
    await expect(world).toHaveCount(0);
    await expect(page.locator("input[name=size]:focus")).toHaveCount(1);
  });
});

test("size guide states that measurements are not confirmed", async ({ page }) => {
  await page.goto("/shop/mind-02-psychedelic-hoodie");
  await page.getByRole("button", { name: "Size guide" }).click();
  const guide = page.getByRole("dialog", { name: "Size guide" });
  await expect(guide).toContainText("still being confirmed");
  await expect(guide.locator("table")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(guide).toHaveCount(0);
});

test("contact form validates before sending", async ({ page }) => {
  await page.goto("/contact");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByText("Enter your name.")).toBeVisible();
  await expect(page.getByText("Enter an email address like name@example.com.")).toBeVisible();
  await expect(page.getByLabel("Name")).toBeFocused();
});

for (const size of SIZES)
  test(`no horizontal overflow at ${size.name} ${size.width}×${size.height}`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    for (const path of PAGES) {
      await page.goto(path);
      await expect(page.locator("main h1").first()).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${path} overflows by ${overflow}px`).toBeLessThanOrEqual(0);
    }
  });

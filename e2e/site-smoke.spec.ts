import { expect, test } from "@playwright/test";

const ROUTES = [
  "/",
  "/v2",
  "/showroom",
  "/shop",
  "/new-arrivals",
  "/drops",
  "/drops/psychedelic-minds",
  "/drops/unfinished-evolution",
  "/products/mind-01-psychedelic-hoodie",
  "/cart",
  "/checkout",
  "/search",
  "/wishlist",
  "/login",
  "/register",
  "/forgot-password",
  "/account",
  "/about",
  "/contact",
  "/support",
  "/faq",
  "/shipping",
  "/returns",
  "/policies/privacy",
  "/policies/terms",
  "/find-stores",
  "/design-system",
  "/nope-404",
];

test.describe("every public page", () => {
  test("renders a heading, no error boundary and no placeholder copy on desktop", async ({
    page,
  }) => {
    // 28 routes with first-hit module transforms on a local dev server can
    // exceed the default 30s budget under load; assertions unchanged.
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const path of ROUTES) {
      await page.goto(path, { waitUntil: "domcontentloaded", timeout: 60000 });
      await page.waitForSelector("#main-content", { timeout: 15000 });
      await page.waitForTimeout(500);
      const state = await page.evaluate(() => ({
        text: (
          (document.querySelector("#main-content") as HTMLElement | null)
            ?.innerText || ""
        ).trim().length,
        failed: document.body.innerText.includes("could not load right now"),
        banned: (
          document.body.innerText.match(/PREVIEW|SAMPLE|DEMO|MOCK/gi) || []
        ).length,
      }));
      expect(state.text, `${path} should render page content`).toBeGreaterThan(
        20,
      );
      expect(state.failed, `${path} must not show the error boundary`).toBe(
        false,
      );
      expect(state.banned, `${path} must not show placeholder copy`).toBe(0);
    }
  });

  test("has no horizontal overflow at 390px", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const path of ROUTES) {
      await page.goto(path, { waitUntil: "domcontentloaded", timeout: 30000 });
      await page.waitForTimeout(250);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(
        overflow,
        `${path} overflows by ${overflow}px`,
      ).toBeLessThanOrEqual(4);
    }
  });

  test("SHOP opens the shop page instead of scrolling the home page", async ({
    page,
  }) => {
    await page.goto("/showroom");
    const before = await page.evaluate(() => window.scrollY);
    await page
      .locator("header button")
      .filter({ hasText: /^SHOP$/ })
      .first()
      .click();
    await expect(page).toHaveURL(/\/shop$/, { timeout: 10000 });
    await expect(page.locator("h1")).toContainText("The full edit");
    expect(before).toBeGreaterThanOrEqual(0);
  });

  test("the psychedelic room opens and offers all five worlds", async ({
    page,
  }) => {
    await page.goto("/drops/psychedelic-minds");
    await page
      .getByRole("button", { name: /enter the room/i })
      .first()
      .click();
    await expect(page).toHaveURL(/entered=1/, { timeout: 10000 });
    await expect(
      page.locator(".psychedelic-topbar, .trip-picker").first(),
    ).toBeVisible();
    await expect(page.locator(".trip-picker button")).toHaveCount(5);
    await expect(page.locator(".psychedelic-shop-link")).toBeVisible();
    await expect(page.locator(".drop-shop-bridge")).toBeVisible();
  });
});

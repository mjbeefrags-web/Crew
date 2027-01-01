import { expect, test, devices } from "@playwright/test";

const profiles = [
  {
    name: "desktop",
    options: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  },
  {
    name: "older laptop",
    options: { viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 },
  },
  {
    name: "Android phone",
    options: { ...devices["Pixel 5"], defaultBrowserType: undefined },
  },
  {
    name: "small Android",
    options: {
      viewport: { width: 360, height: 740 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2,
    },
  },
  {
    name: "iPhone sized",
    options: { ...devices["iPhone 13"], defaultBrowserType: undefined },
  },
];

for (const profile of profiles) {
  test(`${profile.name} renders a visible, usable home scene`, async ({
    browser,
  }, testInfo) => {
    const context = await browser.newContext(profile.options);
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const canvas = page.locator(".hz canvas.horizon").first();
    await expect(canvas).toHaveAttribute("data-lit", "", { timeout: 30_000 });
    await expect(
      page.getByRole("heading", { name: "Psychedelic Minds" }),
    ).toBeVisible();
    const shop = page
      .locator(".hz")
      .getByRole("link", { name: "Shop the collection" });
    await expect(shop).toBeVisible();
    const dimensions = await canvas.evaluate((node) => {
      const element = node as HTMLCanvasElement;
      return {
        width: element.width,
        height: element.height,
        cssWidth: element.clientWidth,
        cssHeight: element.clientHeight,
        mode: element.dataset.mode,
      };
    });
    expect(dimensions.width).toBeGreaterThanOrEqual(dimensions.cssWidth * 0.59);
    expect(dimensions.height).toBeGreaterThan(0);
    expect(["webgl", "canvas", "still"]).toContain(dimensions.mode);
    await expect(page.locator("#crew-intro")).toBeHidden({ timeout: 10_000 });
    await page.screenshot({ path: testInfo.outputPath("home.png") });
    await shop.click();
    await expect(page).toHaveURL(/\/shop$/);
    expect(errors).toEqual([]);
    await context.close();
  });
}

test("reduced motion keeps the home scene visible", async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".hz canvas.horizon").first()).toHaveAttribute(
    "data-lit",
    "",
    { timeout: 30_000 },
  );
  await expect(
    page.locator(".hz").getByRole("link", { name: "Shop the collection" }),
  ).toBeVisible();
  await context.close();
});

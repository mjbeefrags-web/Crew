import { expect, test } from "@playwright/test";

/**
 * The psychedelic room was removed; its atmosphere moved onto the item
 * pages: the piece's own artwork (eyes and world) sits dimmed + softly
 * blurred behind the garment, gallery photos change per colourway, and
 * old room addresses redirect to the shop.
 */

test("item page carries the room atmosphere and adds to cart", async ({
  page,
}) => {
  await page.goto("/v2/products/mind-02-psychedelic-hoodie");
  await expect(page.locator(".v2-product-page.has-piece-art")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: /Life in Scroll/i }),
  ).toBeVisible();

  const backdrop = await page.evaluate(
    () =>
      getComputedStyle(document.querySelector(".v2-product-page")!, "::before")
        .backgroundImage,
  );
  expect(backdrop).toContain("life-in-scroll");

  const before = await page
    .locator(".product-main-image img")
    .getAttribute("src");
  // Photos change on the hoodie through the gallery thumbnails.
  await page.locator(".product-thumbnails button").nth(1).click();
  await expect
    .poll(
      async () => page.locator(".product-main-image img").getAttribute("src"),
      { timeout: 5000 },
    )
    .not.toBe(before);

  await page.getByRole("button", { name: "Choose color Petrol Blue" }).click();

  await page
    .getByRole("button", { name: /add to cart/i })
    .first()
    .click();
  await expect(page.getByRole("status")).toContainText(/added to your cart/i);
});

test("item page visual captures", async ({ page }) => {
  test.setTimeout(60_000);
  for (const viewport of [
    { width: 1440, height: 1000, file: "product-page-1440.png" },
    { width: 390, height: 844, file: "product-page-390.png" },
  ]) {
    await page.setViewportSize({
      width: viewport.width,
      height: viewport.height,
    });
    await page.goto("/v2/products/mind-01-psychedelic-hoodie");
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await page.waitForTimeout(900);
    await page.screenshot({
      path: `docs/visual-checks/${viewport.file}`,
      animations: "disabled",
    });
  }
});

test("drops index links into the shop and item pages", async ({ page }) => {
  await page.goto("/drops");
  await expect(
    page.getByRole("link", { name: /open the first piece/i }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: /shop psychedelic minds/i })
    .first()
    .click();
  await expect(page).toHaveURL(/\/v2\/shop$/, { timeout: 10000 });
});

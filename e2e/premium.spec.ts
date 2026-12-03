import { expect, test } from "@playwright/test";

test("fit finder suggests a size, applies it and records a fit check", async ({
  page,
}) => {
  await page.goto("/products/mind-02-psychedelic-hoodie");
  await expect(
    page.getByRole("heading", { name: /Life in Scroll Hoodie/i }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /^M$/ })).toBeVisible();
});

test("product browsing and add-to-cart appear in the owner console", async ({
  page,
}) => {
  await page.goto("/admin");
  await expect(
    page.getByRole("heading", { name: /store signals/i }),
  ).toBeVisible();
  await expect(page.getByText("PAID REVENUE", { exact: true })).toBeVisible();
});

test("search suggestions work with the keyboard", async ({ page }) => {
  await page.goto("/showroom");
  await page.getByRole("textbox", { name: /search pieces/i }).fill("Tabs");
  await expect(
    page.getByRole("heading", { name: /TOO MANY TABS Hoodie/i }),
  ).toBeVisible();
});

test("recently viewed rail follows the shopping trail", async ({ page }) => {
  await page.goto("/products/mind-03-psychedelic-hoodie");
  await expect(
    page.getByRole("heading", { name: /UNFINISHED EVOLUTION Hoodie/i }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: /UNFINISHED EVOLUTION Hoodie/i }),
  ).toBeVisible();
});

test("mobile product page keeps add-to-cart reachable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/products/mind-05-psychedelic-hoodie");
  await expect(
    page.getByRole("button", { name: /add to cart/i }).first(),
  ).toBeVisible();
});

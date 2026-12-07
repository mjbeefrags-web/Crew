import { expect, test } from "@playwright/test";

/**
 * Regression guard for the laptop-heating bug.
 *
 * The storefront used to render a full-screen fragment shader at native device
 * pixel ratio, on top of several full-viewport CSS composites, with no shared
 * ceiling. These tests fail if that ever comes back: no canvas may exceed a
 * 2x backing store, and "Still" must remove every WebGL surface.
 */

test("decorative canvases stay inside the pixel budget", async ({ page }) => {
  await page.goto("/");

  await expect(page.locator("html")).toHaveAttribute(
    "data-graphics",
    /balanced|full|still/,
  );

  const overBudget = await page.evaluate(() => {
    const cap = 2;
    return Array.from(document.querySelectorAll("canvas")).filter(
      (canvas) =>
        canvas.width > canvas.clientWidth * cap + 2 ||
        canvas.height > canvas.clientHeight * cap + 2,
    ).length;
  });

  expect(overBudget).toBe(0);
});

test("still mode keeps the item page canvas-free until the 3D view opens", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.localStorage.setItem("crewww:graphics", "still");
  });
  await page.goto("/v2/products/mind-01-psychedelic-hoodie");

  await expect(page.locator("html")).toHaveAttribute("data-graphics", "still");
  await expect(page.locator(".v2-product-page.has-piece-art")).toBeVisible();
  await expect(page.locator(".v2-product-page canvas")).toHaveCount(0);
});

test("the visitor can stop motion from the footer", async ({ page }) => {
  await page.goto("/showroom");

  const control = page.locator(".graphics-control");
  await control.scrollIntoViewIfNeeded();
  await control.getByRole("radio", { name: "Still" }).click();

  await expect(page.locator("html")).toHaveAttribute("data-graphics", "still");
});

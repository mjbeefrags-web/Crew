import { expect, test } from "@playwright/test";

/**
 * The v2 world is deliberately canvas-free: the geometry, planets, black hole
 * and five doors are SVG/CSS. These tests protect both that promise and the
 * restored path into the room.
 */

test("the world is back and still canvas-free", async ({ page }) => {
  await page.goto("/");

  // The storefront is the front door now, not a secondary edition.
  await expect(page.locator("h1")).toContainText("Wear your");
  await expect(page.locator(".v2-cosmos")).toHaveCount(1);
  await expect(page.locator(".v2-system .v2-orbit")).toHaveCount(5);
  await expect(page.locator(".v2-hole-plate")).toHaveCount(5);
  await expect(page.locator(".v2-doors .art-node")).toHaveCount(5);

  expect(await page.locator("canvas").count()).toBe(0);
});

test("the room opens through the waiting room", async ({ page }) => {
  // The waiting room skips its 2.4s signal bar when motion is reduced.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");

  await page.locator(".v2-room .v2-btn").click();
  await expect(page.locator(".v2-wait")).toBeVisible();

  await page.waitForURL(/drops\/psychedelic-minds/, { timeout: 8_000 });
});

test("still mode keeps the world static and the shop usable", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.localStorage.setItem("crewww:graphics", "still");
  });
  await page.goto("/");

  await expect(page.locator("html")).toHaveAttribute("data-graphics", "still");
  await expect(page.locator(".v2-hole-plate")).toHaveCount(5);
  expect(await page.locator("canvas").count()).toBe(0);
});

test("the old /v2 link still lands on the storefront", async ({ page }) => {
  await page.goto("/v2");

  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator(".v2-hero")).toBeVisible();
});

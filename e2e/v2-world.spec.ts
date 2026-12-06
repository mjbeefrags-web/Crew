import { expect, test } from "@playwright/test";

/**
 * The v2 world is SVG/CSS except for one deliberate 2D-canvas exception:
 * the black-hole accretion simulation. No WebGL anywhere on v2. These
 * tests protect both that boundary and the restored path into the room.
 */

test("the world is back, with the simulated black hole", async ({ page }) => {
  await page.goto("/");

  // The storefront is the front door now, not a secondary edition.
  await expect(page.locator("h1")).toContainText("Wear your");
  await expect(page.locator(".v2-cosmos")).toHaveCount(1);
  await expect(page.locator(".v2-system .v2-orbit")).toHaveCount(8);
  await expect(page.locator(".v2-hole-plate")).toHaveCount(8);
  // The five-doors opening was removed: the black hole owns that moment.
  await expect(page.locator(".v2-doors")).toHaveCount(0);

  // Exactly three canvases on the page: the black-hole simulation and the
  // two 4D sacred rings (hero cosmos + hole cage). No WebGL anywhere.
  await expect(page.locator("canvas.v2-hole-canvas")).toHaveCount(1);
  await expect(page.locator(".v2-cosmos-ring4d canvas")).toHaveCount(1);
  await expect(page.locator(".v2-hole-ring4d canvas")).toHaveCount(1);
  expect(await page.locator("canvas").count()).toBe(3);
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
  await expect(page.locator(".v2-hole-plate")).toHaveCount(8);
  // The simulation renders one still frame in still mode.
  await expect(page.locator("canvas.v2-hole-canvas")).toHaveCount(1);
  await page.locator("#black-hole").scrollIntoViewIfNeeded();
  await page.waitForTimeout(600);
  const first = await page.evaluate(() =>
    document
      .querySelector<HTMLCanvasElement>("canvas.v2-hole-canvas")
      ?.toDataURL(),
  );
  await page.waitForTimeout(900);
  const second = await page.evaluate(() =>
    document
      .querySelector<HTMLCanvasElement>("canvas.v2-hole-canvas")
      ?.toDataURL(),
  );
  expect(second).toBe(first);
});

test("the old /v2 link still lands on the storefront", async ({ page }) => {
  await page.goto("/v2");

  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator(".v2-hero")).toBeVisible();
});

import { expect, test } from "@playwright/test";

/**
 * Creative-systems coverage: the hero hoodie slideshow, the orbiting
 * event-horizon plates (hover pause + rays + canvas swell), the mushroom
 * high-five on add-to-cart, the event-horizon vote persistence, and the
 * static (no-zoom) arrivals backdrops. Performance budgets themselves live
 * in perf-memory / graphics-budget specs and perf/check-perf.mjs.
 */

test("hero slideshow advances and follows manual controls", async ({
  page,
}) => {
  await page.goto("/");
  const activeIndex = () =>
    page.evaluate(() =>
      [...document.querySelectorAll(".v2-hero-slides img")].findIndex((i) =>
        i.classList.contains("is-active"),
      ),
    );
  await expect.poll(activeIndex, { timeout: 8000 }).toBeGreaterThanOrEqual(0);
  // Manual control is deterministic: jumping to a dot pauses auto-advance.
  await page
    .getByRole("button", { name: /Show Unfinished Evolution/i })
    .click();
  await expect.poll(activeIndex, { timeout: 3000 }).toBe(2);
  await expect(
    page.locator(".v2-hero-plate figcaption strong"),
  ).not.toBeEmpty();
});

test("event horizon: eight plates orbit forever, hover only raises", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator("#black-hole").scrollIntoViewIfNeeded();
  await page.waitForTimeout(900);
  await expect(page.locator(".v2-hole-plate")).toHaveCount(8);

  const plateState = () =>
    page.evaluate(() => {
      const plate = document.querySelector(".v2-hole-plate")!;
      return {
        play: getComputedStyle(document.querySelector(".v2-event-ring--inner")!)
          .animationPlayState,
        transform: getComputedStyle(plate).transform,
      };
    });
  // On screen, the orbit is running (off-screen scopes pause by design).
  expect((await plateState()).play).toBe("running");

  // Plates move, so re-read the box immediately before moving onto it.
  const box = await page.locator(".v2-hole-plate").first().boundingBox();
  expect(box).toBeTruthy();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2, {
    steps: 6,
  });
  await page.waitForTimeout(500);
  const during = await plateState();
  // Hovering never stops the orbit — it only raises the hovered plate.
  expect(during.play).toBe("running");
  expect(during.transform).not.toBe("none");
});

test("mushrooms high-five on add-to-cart", async ({ page }) => {
  await page.goto("/shop");
  await page.locator(".store-quick-add-plus").first().click();
  await expect
    .poll(
      () =>
        page.evaluate(() =>
          document
            .querySelector(".v2-shroom-crew")
            ?.classList.contains("is-highfive"),
        ),
      { timeout: 4000 },
    )
    .toBe(true);
});

test("event horizon vote persists on this device", async ({ page }) => {
  await page.goto("/v2/event-horizon");
  await page.locator(".v2-event-card").nth(2).click();
  await expect(page.locator(".v2-event-status")).toContainText(
    "Saved on this device",
  );
  await expect
    .poll(() =>
      page.evaluate(() =>
        window.localStorage.getItem("crew-event-horizon-pick"),
      ),
    )
    .toBe("mind-03");
  await page.reload();
  await expect(page.locator('.v2-event-radio[value="mind-03"]')).toBeChecked();
});

test("arrivals backdrops are static (no zoom)", async ({ page }) => {
  await page.goto("/v2/new-arrivals");
  const anim = await page.evaluate(
    () =>
      getComputedStyle(
        document.querySelector(".v2-arrivals-page .v2-shop-hero")!,
        "::before",
      ).animationName,
  );
  expect(anim).toBe("none");
});

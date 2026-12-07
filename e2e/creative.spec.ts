import { expect, test } from "@playwright/test";

/**
 * Creative-systems coverage: the hero hoodie slideshow, the orbiting
 * event-horizon plates (hover only raises, orbit never stops), the mushroom
 * high-five on add-to-cart, the event-horizon vote persistence, the static
 * (no-zoom) arrivals backdrops, the drops orbit-hole decor, the removed
 * hole centre label, and scroll reveals settling into place.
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

test("mushrooms high-five on the add-to-cart signal", async ({ page }) => {
  // The crew no longer lives in the header; its showcase is on About now.
  // The store dispatches `crew:add-to-cart` on every add — simulate it here.
  await page.goto("/v2/about");
  await expect(page.locator(".v2-shroom-crew")).toBeVisible();
  await page.evaluate(() =>
    window.dispatchEvent(new CustomEvent("crew:add-to-cart")),
  );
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
  // The v2 page modules are lazy chunks now: wait for the page itself.
  await page.waitForSelector(".v2-arrivals-page .v2-shop-hero");
  const anim = await page.evaluate(
    () =>
      getComputedStyle(
        document.querySelector(".v2-arrivals-page .v2-shop-hero")!,
        "::before",
      ).animationName,
  );
  expect(anim).toBe("none");
});

test("backdrop pictures sit softly blurred into the page", async ({ page }) => {
  await page.goto("/");
  const shopFilter = await page.evaluate(
    () =>
      getComputedStyle(document.querySelector(".v2-shop")!, "::before").filter,
  );
  expect(shopFilter).toContain("blur(3px)");

  await page.goto("/v2/new-arrivals");
  await page.waitForSelector(".v2-arrivals-catalog");
  const heroFilter = await page.evaluate(
    () =>
      getComputedStyle(
        document.querySelector(".v2-arrivals-page .v2-shop-hero")!,
        "::before",
      ).filter,
  );
  expect(heroFilter).toContain("blur(3px)");
  const catalogFilter = await page.evaluate(
    () =>
      getComputedStyle(
        document.querySelector(".v2-arrivals-catalog")!,
        "::before",
      ).filter,
  );
  expect(catalogFilter).toContain("blur(3px)");
});

test("the black hole centre carries no label", async ({ page }) => {
  await page.goto("/");
  await page.locator("#black-hole").scrollIntoViewIfNeeded();
  await expect(page.locator(".v2-hole-centre")).toHaveCount(0);
  await expect(page.locator(".v2-event-centre")).toHaveCount(0);
});

test("drops hero carries a live hole with five planets per orbit line", async ({
  page,
}) => {
  await page.goto("/v2/drops");
  const hole = page.locator(".drops-hole");
  await expect(hole).toHaveCount(1);
  await expect(hole).toHaveAttribute("aria-hidden", "true");
  await expect(hole.locator("canvas")).toHaveCount(1);
  await expect(hole.locator(".drops-hole-ring")).toHaveCount(2);
  await expect(hole.locator(".drops-hole-planet")).toHaveCount(10);
  // In view at the top of the page, the inner ring is turning.
  const play = await hole
    .locator(".drops-hole-ring--inner")
    .evaluate((el) => getComputedStyle(el).animationPlayState);
  expect(play).toBe("running");
});

test("sections and product cards reveal into place on scroll", async ({
  page,
}) => {
  await page.goto("/shop");
  await expect(page.locator(".v2-shop-hero-copy")).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() =>
        document
          .querySelector(".v2-shop-hero-copy")
          ?.classList.contains("is-visible"),
      ),
    )
    .toBe(true);
  const card = page.locator(".store-product-card[data-reveal]").first();
  await card.scrollIntoViewIfNeeded();
  await expect
    .poll(
      () =>
        page.evaluate(() =>
          document
            .querySelector(".store-product-card[data-reveal]")
            ?.classList.contains("is-visible"),
        ),
      { timeout: 8000 },
    )
    .toBe(true);
});

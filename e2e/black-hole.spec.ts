import { expect, test, type Page } from "@playwright/test";

/* The black hole as the way round the site: the guide, the ride through the
   five worlds, the cart's hole and the account's planets (mock data mode). */

const HOODIE = "/shop/mind-04-psychedelic-hoodie";

async function addToCart(page: Page) {
  await page.goto(HOODIE);
  await page.getByRole("radio", { name: "M", exact: true }).check();
  await page.getByRole("button", { name: "Add to cart" }).click();
  await expect(page.getByRole("dialog", { name: "Cart" })).toBeVisible();
}

async function logIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill("someone@example.com");
  await page.getByLabel("Password").fill("a-test-password");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/account$/);
}

test("the header's hole opens the guide, takes you somewhere, and says where you are", async ({
  page,
}) => {
  await page.goto("/about");
  await page.getByRole("button", { name: /Where to\?/ }).click();
  const guide = page.getByRole("dialog", { name: /Where to\?/ });
  await expect(guide).toBeVisible();
  await expect(guide.locator('a[aria-current="page"]')).toHaveAttribute(
    "href",
    "/about",
  );
  await guide.locator('a[href="/shop"]').click();
  await expect(page).toHaveURL(/\/shop$/);
  await expect(guide).toHaveCount(0);
});

test("the guide closes with Escape and gives the keyboard back", async ({
  page,
}) => {
  await page.goto("/shop");
  const hole = page.getByRole("button", { name: /Where to\?/ });
  await hole.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: /Where to\?/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: /Where to\?/ })).toHaveCount(0);
  await expect(hole).toBeFocused();
});

test("carry me goes on to the next world, and stops when asked", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.goto("/shop/mind-01-psychedelic-hoodie");
  await page.getByRole("button", { name: /Enter/ }).first().click();
  const carry = page.getByRole("button", { name: "Carry me" });
  await carry.click();
  const heading = page.locator(".world h2, .world h1").first();
  const first = await heading.textContent();
  await expect
    .poll(() => heading.textContent(), { timeout: 40_000 })
    .not.toBe(first);
  await page.getByRole("button", { name: "Stop", exact: true }).click();
  await expect(carry).toBeVisible();
  await page.getByRole("button", { name: "Close world" }).click();
  await expect(page.getByRole("button", { name: "Close world" })).toHaveCount(
    0,
  );
});

test("the cart: what is in it circles the hole, and nothing covers the way to pay", async ({
  page,
}) => {
  await page.goto("/cart");
  await expect(
    page.getByRole("heading", { name: "Your cart is empty" }),
  ).toBeVisible();
  await expect(page.locator(".hole-band canvas")).toBeVisible();

  await addToCart(page);
  await page.goto("/cart");
  await expect(page.locator(".hole-band-things img").first()).toBeAttached();
  // Only objects from the print that is in the cart.
  const sources = await page
    .locator(".hole-band-things img")
    .evaluateAll((all) =>
      all.map((image) => (image as HTMLImageElement).src.split("/").pop()),
    );
  expect(sources.length).toBeGreaterThan(0);
  for (const source of sources)
    expect(["cassette.webp", "disco.webp", "cd.webp", "vinyl.webp"]).toContain(
      source,
    );
  await page.locator(".summary").getByRole("link", { name: "Checkout" }).click();
  await expect(page).toHaveURL(/\/checkout$/);
});

test("the account's planets and its menu go to the same places", async ({
  page,
}) => {
  await logIn(page);
  const planets = page.locator(".solar-body");
  await expect(planets).toHaveCount(4);
  // A picture for keyboards and screen readers: the menu beside it has it all.
  await expect(page.locator(".solar")).toHaveAttribute("aria-hidden", "true");
  const menu = page.locator(".account-nav");
  for (const to of await planets.evaluateAll((all) =>
    all.map((link) => link.getAttribute("href")!),
  ))
    await expect(menu.locator(`a[href="${to}"]`)).toHaveCount(1);

  const hole = page.locator(".hole-band canvas");
  await hole.evaluate((canvas) => canvas.setAttribute("data-same", ""));
  await menu.getByRole("link", { name: "Orders" }).click();
  await expect(page).toHaveURL(/\/account\/orders$/);
  await expect(planets.filter({ hasText: "Orders" })).toHaveAttribute(
    "data-here",
    "",
  );
  await menu.getByRole("link", { name: "Saved" }).click();
  await expect(page).toHaveURL(/\/saved$/);
  await expect(
    page.getByRole("heading", { name: "Saved", exact: true }),
  ).toBeVisible();
  // It is one place: the hole stays while the sections change.
  await expect(hole).toHaveAttribute("data-same", "");
});

test("a planet can be pressed, and swings to the front", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await logIn(page);
  const planet = page.locator(".solar-body", { hasText: "Addresses" });
  await planet.locator(".solar-planet").click();
  await expect(page).toHaveURL(/\/account\/addresses$/);
  await expect
    .poll(() =>
      page.locator(".solar-body").evaluateAll(
        (all) =>
          all
            .map((body) => ({
              name: body.textContent,
              y: body.getBoundingClientRect().top,
            }))
            .sort((a, b) => b.y - a.y)[0]!.name,
      ),
    )
    .toContain("Addresses");
});

test("guests keep saved pieces without an account", async ({ page }) => {
  await page.goto("/saved");
  await expect(
    page.getByRole("heading", { level: 1, name: "Saved" }),
  ).toBeVisible();
  await expect(page.locator(".solar")).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Nothing saved yet" }),
  ).toBeVisible();
});

for (const width of [1280, 768, 375, 320])
  test(`the account never runs off the side at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await logIn(page);
    for (const path of ["/account", "/account/orders", "/saved"]) {
      await page.goto(path);
      await expect(page.locator(".solar-body").first()).toBeAttached();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        ),
      ).toBeLessThanOrEqual(0);
    }
  });

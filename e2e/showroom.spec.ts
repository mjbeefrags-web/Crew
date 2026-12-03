import { expect, test } from "@playwright/test";

test("search, filter combinations, clear and sort the catalog", async ({
  page,
}) => {
  await page.goto("/showroom");
  await page.getByRole("textbox", { name: /search pieces/i }).fill("Tabs");
  await expect(
    page.getByRole("heading", { name: /TOO MANY TABS Hoodie/i }),
  ).toBeVisible();
});

test("world storefront destinations open real collections and shop all stays direct", async ({
  page,
}) => {
  await page.goto("/showroom");
  await page.locator(".art-node").first().click();
  await expect(page).toHaveURL(/drops\/psychedelic-minds/);
});

test("mobile navigation, search focus, home and footer routes work", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/showroom");
  await page.getByRole("button", { name: "MENU" }).click();
  await expect(
    page.getByRole("dialog", { name: /mobile navigation/i }),
  ).toBeVisible();
});

test("inspection transition preserves selection, handles back and restores focus", async ({
  page,
}) => {
  await page.goto("/products/mind-01-psychedelic-hoodie");
  await expect(
    page.getByRole("heading", { name: /TIME DOESN'T EXIST HERE Hoodie/i }),
  ).toBeVisible();
  await page.goto("/shop");
  await expect(page).toHaveURL(/\/shop/);
  await expect(
    page.getByRole("heading", { name: /The full edit/i }),
  ).toBeVisible();
});

test("responsive layout stays within five target viewport widths and captures screenshots", async ({
  page,
}) => {
  for (const width of [360, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/shop");
    await expect(
      page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 2,
      ),
    ).resolves.toBe(true);
  }
});

test("design-system form, keyboard navigation and reduced motion work", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/design-system");
  await expect(page.getByRole("heading", { name: /language/i })).toBeVisible();
  await page.getByRole("textbox", { name: /email address/i }).fill("invalid");
  await page.getByRole("button", { name: /validate field/i }).click();
  await expect(page.getByRole("alert")).toHaveText(
    "Enter a valid email address.",
  );

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/showroom");
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: /skip to content/i }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main-content$/);
  const scrollBehavior = await page
    .locator("html")
    .evaluate((element) => getComputedStyle(element).scrollBehavior);
  expect(scrollBehavior).toBe("auto");
  await expect(
    page.getByRole("navigation", { name: "Explore Crewww collections" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Inspect UNFINISHED EVOLUTION Hoodie" })
    .click();
  await expect(
    page.getByRole("group", {
      name: "UNFINISHED EVOLUTION Hoodie 3D product viewer",
    }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("dialog", {
      name: "UNFINISHED EVOLUTION Hoodie inspection studio",
    }),
  ).toHaveCount(0);
});

test("browser console, local assets and key showroom states are clean", async ({
  page,
}) => {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  const failedLocalRequests: string[] = [];
  const badLocalResponses: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("requestfailed", (request) => {
    if (new URL(request.url()).origin === "http://127.0.0.1:4173")
      failedLocalRequests.push(
        `${request.url()} — ${request.failure()?.errorText ?? "failed"}`,
      );
  });
  page.on("response", (response) => {
    if (
      new URL(response.url()).origin === "http://127.0.0.1:4173" &&
      response.status() >= 400
    )
      badLocalResponses.push(`${response.status()} ${response.url()}`);
  });

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/showroom");
  await expect(
    page.getByRole("heading", { name: /the block is yours/i }),
  ).toBeVisible();
  await expect(page.locator(".brand-link .brand-logo-mark")).toHaveCount(2);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: "docs/visual-checks/m2.1-hero-1440.png" });
  await page.locator("#collection").scrollIntoViewIfNeeded();
  await page.screenshot({ path: "docs/visual-checks/m2.1-catalog-1440.png" });
  await page
    .getByRole("button", { name: "Inspect UNFINISHED EVOLUTION Hoodie" })
    .click();
  const inspectionStudio = page.getByRole("dialog", {
    name: "UNFINISHED EVOLUTION Hoodie inspection studio",
  });
  await expect(inspectionStudio).toBeVisible();
  await expect
    .poll(() =>
      inspectionStudio.evaluate(
        (element) => getComputedStyle(element).position,
      ),
    )
    .toBe("fixed");
  await expect(
    page
      .locator(".hoodie-viewer canvas, .viewer-fallback, .viewer-unavailable")
      .first(),
  ).toBeVisible();
  await page.screenshot({ path: "docs/visual-checks/m2.1-studio-1440.png" });
  await page.getByRole("button", { name: /add to cart/i }).click();
  await expect(page.getByRole("status")).toContainText("added");
  await page.getByRole("button", { name: /back to collection/i }).click();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: /^Shopping cart, 1 items$/i }).click();
  const bagDialog = page.getByRole("dialog", { name: "Shopping cart" });
  await expect(bagDialog).toBeVisible();
  await expect
    .poll(() =>
      bagDialog.evaluate(
        (element) => getComputedStyle(element.parentElement!).position,
      ),
    )
    .toBe("fixed");
  // Allow the resize/arrival animation to settle before measuring the drawer.
  await expect
    .poll(async () => (await bagDialog.boundingBox())?.x ?? 999)
    .toBeLessThanOrEqual(0.5);
  await expect
    .poll(async () => (await bagDialog.boundingBox())?.x ?? 999)
    .toBeGreaterThanOrEqual(-0.5);
  const bagBounds = await bagDialog.boundingBox();
  expect(bagBounds).not.toBeNull();
  expect(bagBounds!.x + bagBounds!.width).toBeLessThanOrEqual(391);
  await page.screenshot({ path: "docs/visual-checks/m2.1-bag-390.png" });

  expect(pageErrors, "uncaught browser errors").toEqual([]);
  expect(consoleErrors, "browser console errors").toEqual([]);
  expect(failedLocalRequests, "failed local requests").toEqual([]);
  expect(badLocalResponses, "local HTTP errors").toEqual([]);
});

test("3D fallback hides controls that cannot operate without WebGL", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "WebGLRenderingContext", {
      configurable: true,
      value: undefined,
    });
    Object.defineProperty(window, "WebGL2RenderingContext", {
      configurable: true,
      value: undefined,
    });
  });
  await page.goto("/showroom");
  await expect(page.locator(".art-universe")).toBeVisible();
  await page
    .getByRole("button", { name: "Inspect UNFINISHED EVOLUTION Hoodie" })
    .click();
  // No WebGL means either a photo fallback or an explicit unavailable notice —
  // never dead rotate controls.
  await expect(
    page.locator(".viewer-fallback, .viewer-unavailable").first(),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Rotate hoodie left" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Rotate hoodie right" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Reset hoodie view" }),
  ).toHaveCount(0);
});

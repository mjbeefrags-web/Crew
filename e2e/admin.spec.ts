import { expect, test } from "@playwright/test";

test("the command center shows sample orders, revenue and what needs doing", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/admin");

  await expect(
    page.getByRole("heading", { level: 1, name: "Command center" }),
  ).toBeVisible();
  await expect(page.locator(".oc-source")).toHaveText("Demo, sample data");
  await expect(page.locator(".oc-phases li")).toHaveCount(4);
  await expect(page.getByRole("heading", { name: "Needs you" })).toBeVisible();
  await expect(page.locator(".oc-chart svg")).toBeVisible();
  await expect(page.locator(".oc-table .oc-ref").first()).toContainText(
    "SAMPLE-",
  );
  // Everything is priced in the shop's currency, never a stray dollar sign.
  await expect(page.locator("main")).not.toContainText("$");
});

test("an order moves one step at a time, and cancelling asks first", async ({
  page,
}) => {
  await page.goto("/admin/orders?status=placed");
  const first = page.locator(".oc-table .oc-ref").first();
  await first.focus();
  await page.keyboard.press("Enter");
  const drawer = page.getByRole("dialog");
  await expect(drawer).toBeVisible();
  await expect(page).toHaveURL(/order=SAMPLE-/);

  await drawer.getByRole("button", { name: "Cancel order" }).click();
  await expect(drawer.getByText(/can’t be undone/)).toBeVisible();
  await drawer.getByRole("button", { name: "Keep it" }).click();

  await drawer.getByRole("button", { name: "Start packing" }).click();
  await expect(
    drawer.getByRole("button", { name: "Mark as sent" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(page).not.toHaveURL(/order=/);
});

test("stock changes from the size grid", async ({ page }) => {
  await page.goto("/admin/inventory");
  const cell = page.locator('.oc-grid [data-level="out"]').first();
  await cell.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("How many").fill("12");
  await dialog.getByRole("button", { name: "Set to 12" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator(".oc-toast")).toBeVisible();
  await expect(
    page.locator(".oc-grid button").filter({ hasText: /^12$/ }).first(),
  ).toBeVisible();
});

test("the range and the chart change, and orders export", async ({ page }) => {
  await page.goto("/admin/analytics");
  await page.getByRole("button", { name: "7 days" }).click();
  await expect(page.getByRole("button", { name: "7 days" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByRole("button", { name: "Pieces", exact: true }).click();
  await page.getByText("Show as a table").first().click();
  await expect(page.locator(".oc-chart-table tbody tr").first()).toBeVisible();
  await expect(
    page.locator(".oc-chart-table").first().locator("tbody tr"),
  ).toHaveCount(7);

  await page.goto("/admin/orders");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  expect((await download).suggestedFilename()).toMatch(/^crew-orders.*\.csv$/);
});

test("the keyboard search finds a piece and opens it", async ({ page }) => {
  await page.goto("/admin");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.keyboard.press("Control+k");
  await page.keyboard.type("scroll");
  await expect(page.locator(".oc-hits li").first()).toContainText(
    "Life in Scroll",
  );
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/admin\/products\?piece=/);
  await expect(page.getByRole("dialog")).toContainText("Life in Scroll");
});

test("every page opens directly, survives a refresh, and old links lead on", async ({
  page,
}) => {
  for (const [path, title] of [
    ["/admin/orders", "Orders"],
    ["/admin/shipping", "Shipping"],
    ["/admin/inbox", "Inbox"],
    ["/admin/products", "Products"],
    ["/admin/inventory", "Inventory"],
    ["/admin/storefront", "Storefront"],
    ["/admin/customers", "Customers"],
    ["/admin/analytics/drops", "Analytics"],
    ["/admin/settings/activity", "Settings"],
  ] as const) {
    await page.goto(path);
    await expect(
      page.getByRole("heading", { level: 1, name: title }),
    ).toBeVisible();
  }
  for (const [old, now] of [
    ["/admin/audience", /\/admin\/analytics\/demand$/],
    ["/admin/growth", /\/admin\/analytics\/model$/],
    ["/admin/system", /\/admin\/settings\/system$/],
  ] as const) {
    await page.goto(old);
    await expect(page).toHaveURL(now);
  }
});

test("a phone gets the thumb bar, cards and no sideways scroll", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ["", "/orders", "/shipping", "/inventory"]) {
    await page.goto(`/admin${path}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator(".oc-loading")).toHaveCount(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    ).toBeLessThanOrEqual(0);
  }
  await page.getByRole("button", { name: "More" }).click();
  await page
    .getByRole("dialog")
    .getByRole("link", { name: "Settings" })
    .click();
  await expect(page).toHaveURL(/\/admin\/settings/);
  await expect(page.getByRole("dialog")).toBeHidden();
});

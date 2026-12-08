import { expect, test } from "@playwright/test";

test("owner console overview renders demo metrics, charts and orders", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/admin");

  await expect(
    page.getByRole("heading", { level: 1, name: /store signals/i }),
  ).toBeVisible();
  await expect(page.locator(".oc-source")).toHaveText("Local demo data");
  await expect(page.locator(".oc-note")).toContainText(
    "Synthetic local preview",
  );
  await expect(page.locator(".oc-kpis .oc-kpi")).toHaveCount(7);
  await expect(page.getByText("Net revenue", { exact: true })).toBeVisible();
  await expect(page.locator(".admin-time-series")).toBeVisible();
  await expect(page.locator(".admin-bar-row").first()).toBeVisible();
  await expect(page.locator(".oc-insight")).not.toHaveCount(0);
  await expect(page.locator(".oc-table tbody tr").first()).toContainText(
    "SAMPLE-",
  );
  // Everything is priced in the shop's currency, never a stray dollar sign.
  await expect(page.locator(".oc-view")).not.toContainText("$");
});

test("owner console switches range and metric, and exports orders", async ({
  page,
}) => {
  await page.goto("/admin");
  await expect(page.locator(".admin-time-series title")).toHaveText(
    /last 30 days/,
  );

  await page.getByRole("button", { name: "7D" }).click();
  await expect(page.locator(".admin-time-series title")).toHaveText(
    /last 7 days/,
  );
  await expect(page.getByRole("button", { name: "7D" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await page.getByRole("button", { name: "Units" }).click();
  await expect(page.locator(".admin-time-series title")).toHaveText(
    /Units over the last 7 days/,
  );

  await page.getByRole("link", { name: "Orders", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/orders$/);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: /export orders csv/i }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("crewww-orders-7d.csv");
});

test("every console section is reachable directly and survives a refresh", async ({
  page,
}) => {
  for (const [path, title] of [
    ["/admin/orders", /orders/i],
    ["/admin/products", /products & stock/i],
    ["/admin/audience", /customers & demand/i],
    ["/admin/growth", /growth model/i],
    ["/admin/system", /system status/i],
  ] as const) {
    await page.goto(path);
    await expect(
      page.getByRole("heading", { level: 1, name: title }),
    ).toBeVisible();
  }
  await page.goto("/admin/products");
  await expect(page.locator(".admin-product-item")).not.toHaveCount(0);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator(".admin-product-item")).not.toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Back to the store" }),
  ).toHaveAttribute("href", "/");
});

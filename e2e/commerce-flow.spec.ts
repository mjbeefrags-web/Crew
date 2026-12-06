import { expect, test } from "@playwright/test";

async function addFirstProduct(page: import("@playwright/test").Page) {
  await page.goto("/shop");
  await expect(page.locator(".store-product-card").first()).toBeVisible();
  await page.locator(".store-quick-add-plus").first().click();
  await expect(page.locator(".bag-count")).toHaveText("1");
}

test.describe("cart and order flow", () => {
  test("quick add updates the bag and survives a reload", async ({ page }) => {
    await addFirstProduct(page);
    await page.reload();
    await expect(page.locator(".bag-count")).toHaveText("1");
    await page.getByRole("link", { name: /Bag, 1 items/i }).click();
    await expect(page.locator(".cart-preview-line")).toHaveCount(1);
  });

  test("quantity and remove controls change the cart", async ({ page }) => {
    await addFirstProduct(page);
    await page.getByRole("link", { name: /Bag, 1 items/i }).click();
    await expect(page.locator(".cart-preview-line")).toHaveCount(1);
    await page
      .locator(".cart-preview-price button")
      .filter({ hasText: "+" })
      .click();
    await expect(
      page.locator(".cart-quantity-control span").first(),
    ).toHaveText("2");
    await page.getByRole("button", { name: /remove piece/i }).click();
    await expect(page.locator(".cart-preview-line")).toHaveCount(0);
    await expect(page.locator(".empty-commerce-state")).toBeVisible();
  });

  test("checkout is cash on delivery to Egypt only", async ({ page }) => {
    await addFirstProduct(page);
    await page.getByRole("link", { name: /Bag, 1 items/i }).click();
    await page.locator('a[href="/v2/checkout"]').first().click();
    await expect(page.locator('select[name="country"]')).toHaveValue("EG");
    await expect(page.locator('select[name="country"] option')).toHaveCount(1);
    await expect(page.locator('input[name="paymentMethod"]')).toHaveCount(1);
    await expect(page.locator('input[name="paymentMethod"]')).toBeChecked();
    await expect(page.getByText(/cash on delivery/i).first()).toBeVisible();
    await expect(page.getByText(/every governorate in egypt/i)).toBeVisible();
  });

  test("checkout validates fields before placing an order", async ({
    page,
  }) => {
    await addFirstProduct(page);
    await page.getByRole("link", { name: /Bag, 1 items/i }).click();
    await page.locator('a[href="/v2/checkout"]').first().click();
    await page.getByRole("button", { name: /place order/i }).click();
    // Native constraint validation blocks submission before the custom
    // handler runs; either path must keep the shopper on checkout.
    await expect(page).toHaveURL(/\/checkout$/);
    expect(await page.locator("input:invalid").count()).toBeGreaterThan(0);
  });

  test("placing an order prints a cash-on-delivery receipt", async ({
    page,
  }) => {
    await addFirstProduct(page);
    await page.getByRole("link", { name: /Bag, 1 items/i }).click();
    await page.locator('a[href="/v2/checkout"]').first().click();
    await page.fill('input[name="firstName"]', "Ada");
    await page.fill('input[name="lastName"]', "Lovelace");
    await page.fill('input[name="email"]', "ada@example.com");
    await page.fill('input[name="address"]', "12 Signal Street");
    await page.fill('input[name="city"]', "Cairo");
    await page.fill('input[name="postcode"]', "11511");
    await page.getByRole("button", { name: /place order/i }).click();
    await expect(page).toHaveURL(/\/order-confirmation\//, { timeout: 20000 });
    const receipt = page.locator(".receipt-paper");
    await expect(receipt).toContainText("CASH ON DELIVERY");
    await expect(receipt).toContainText("ACROSS EGYPT");
    await expect(receipt).toContainText("TOTAL");
    await expect(page.locator(".receipt-stamp")).toContainText(
      "CASH ON DELIVERY",
    );
  });

  test("receipt links back to shop and to the saved order", async ({
    page,
  }) => {
    await addFirstProduct(page);
    await page.getByRole("link", { name: /Bag, 1 items/i }).click();
    await page.locator('a[href="/v2/checkout"]').first().click();
    await page.fill('input[name="firstName"]', "Ada");
    await page.fill('input[name="lastName"]', "Lovelace");
    await page.fill('input[name="email"]', "ada@example.com");
    await page.fill('input[name="address"]', "12 Signal Street");
    await page.fill('input[name="city"]', "Alexandria");
    await page.getByRole("button", { name: /place order/i }).click();
    await expect(page.locator(".receipt-machine")).toBeVisible({
      timeout: 20000,
    });
    await expect(page.getByRole("link", { name: /view order/i })).toBeVisible();
    await expect(
      page.getByRole("link", { name: /back to shop/i }),
    ).toBeVisible();
  });
});

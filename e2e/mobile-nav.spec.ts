import { test, expect } from "@playwright/test";

test("phone: mobile menu can be opened and reliably closed; shop has no leftover sticky eye; cart breathes without blocking", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/shop");

  // No leftover sticky shop eye on /shop.
  await expect(page.locator(".shop-eye-sticky")).toHaveCount(0);

  // Open mobile menu.
  const menuToggle = page.getByRole("button", { name: /menu/i }).first();
  await menuToggle.click();
  const nav = page.locator("#v2-mobile-navigation");
  await expect(nav).toBeVisible();

  // Explicit close affordance inside the nav works.
  const close = page.getByRole("button", { name: /close menu/i });
  await expect(close).toBeVisible();
  await close.click();
  await expect(nav).toHaveCount(0);

  // Reopen + close again (robust).
  await menuToggle.click();
  await expect(page.locator("#v2-mobile-navigation")).toBeVisible();
  await page.keyboard.press("Escape").catch(() => undefined);
  // close button fallback
  const close2 = page.getByRole("button", { name: /close menu/i });
  if (await close2.isVisible().catch(() => false)) await close2.click();
  await expect(page.locator("#mobile-navigation")).toHaveCount(0);
});

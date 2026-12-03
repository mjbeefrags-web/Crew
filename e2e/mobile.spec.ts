import { expect, test } from "@playwright/test";

test.describe("mobile drop experience", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("details panel does not block the object and can be expanded", async ({
    page,
  }) => {
    await page.goto("/drops/unfinished-evolution");

    const card = page.locator(".drop-item-card");
    await expect(card).toBeVisible();
    await expect(card).toHaveClass(/is-collapsed/);

    const collapsed = await card.boundingBox();
    expect(collapsed).not.toBeNull();
    expect(collapsed!.height).toBeLessThan(120);

    await page.getByRole("button", { name: /show details/i }).click();
    await expect(card).not.toHaveClass(/is-collapsed/);

    const expanded = await card.boundingBox();
    expect(expanded!.height).toBeGreaterThan(collapsed!.height);

    await page.getByRole("button", { name: /hide details/i }).click();
    await expect(card).toHaveClass(/is-collapsed/);
  });

  test("home opens on the product-led phone shop with usable targets", async ({
    page,
  }) => {
    await page.goto("/showroom");
    const firstTile = page.locator(".phone-shop-card").first();
    await expect(firstTile).toBeVisible();
    const box = await firstTile.boundingBox();
    const viewport = page.viewportSize()!;
    // The phone landing is a two-column art grid, not the desktop catalogue.
    expect(box!.width).toBeGreaterThan(viewport.width * 0.35);
    expect(box!.width).toBeLessThan(viewport.width * 0.75);
    const add = firstTile.locator(".shop-add");
    await expect(add).toBeVisible();
    // Cards are scroll-transformed, so measure the untransformed hit area.
    const size = await add.evaluate((el) => ({
      width: (el as HTMLElement).offsetWidth,
      height: (el as HTMLElement).offsetHeight,
    }));
    expect(size.width).toBeGreaterThanOrEqual(44);
    expect(size.height).toBeGreaterThanOrEqual(44);
  });
});

import { expect, test, type Page, type Route } from "@playwright/test";

/*
 * What happens to an order when something goes wrong: the connection drops,
 * the price moves, the customer changes device or signs up afterwards. Same
 * real backend as crew-journey.api.spec.ts; the network is cut in the browser.
 */

const CHECKOUT = "**/api/v1/checkout";
const LOST = /We lost the connection/;

const place = (page: Page) => page.getByRole("button", { name: /^Place order/ });
const orderIdOf = (page: Page) => page.url().split("/order/")[1]!.split("#")[0]!;

async function toCheckout(page: Page, piece = "mind-02") {
  await page.goto(`/shop/${piece}-psychedelic-hoodie`);
  await page.getByRole("radio", { name: "L", exact: true }).check();
  await page.getByRole("button", { name: "Add to cart" }).click();
  await page.getByRole("dialog", { name: "Cart" }).getByRole("link", { name: "Checkout" }).click();
  await expect(page).toHaveURL(/\/checkout$/);
}

async function fill(page: Page, email = `lost-${Date.now()}@example.com`) {
  await page.getByLabel("First name").fill("Mona");
  await page.getByLabel("Last name").fill("Tester");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mobile number").fill("0100 123 4567");
  await page.getByLabel("Governorate").selectOption("Cairo");
  await page.getByLabel("City or area").selectOption("Maadi");
  await page.getByLabel("Street and building number").fill("12 Test Street");
  return email;
}

/** The order reaches the shop, but its answer never comes back. Once. */
async function loseTheAnswer(page: Page) {
  const placed: string[] = [];
  const lose = async (route: Route) => {
    if (route.request().method() !== "POST" || placed.length) return route.fallback();
    const answer = await route.fetch();
    placed.push(((await answer.json()) as { id: string }).id);
    await route.abort("connectionreset");
  };
  await page.route(CHECKOUT, lose);
  return placed;
}

test("a lost answer, then Place order again: the same order, once", async ({ page }) => {
  await toCheckout(page);
  await fill(page);
  const placed = await loseTheAnswer(page);
  await place(page).click();
  await expect(page.getByText(LOST)).toBeVisible();
  await expect(page.getByText(/Failed to fetch/)).toHaveCount(0);
  await place(page).click();
  await expect(page).toHaveURL(/\/order\//);
  expect(orderIdOf(page)).toBe(placed[0]);
  await expect(page.getByText(/Nothing was ordered twice/)).toBeVisible();
  await expect(page.getByRole("button", { name: /Cart, 0 pieces/ })).toBeVisible();
});

test("a lost answer, then a reload: the shop is asked and the order opens", async ({ page }) => {
  await toCheckout(page);
  await fill(page);
  const placed = await loseTheAnswer(page);
  await place(page).click();
  await expect(page.getByText(LOST)).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL(/\/order\//);
  expect(orderIdOf(page)).toBe(placed[0]);
  await expect(page.getByRole("button", { name: /Cart, 0 pieces/ })).toBeVisible();
});

test("offline: the details survive a reload and one order is placed", async ({ page }) => {
  await toCheckout(page);
  const email = await fill(page);
  await page.route(CHECKOUT, (route) => route.abort("internetdisconnected"));
  await place(page).click();
  await expect(page.getByText(LOST)).toBeVisible();
  await page.unroute(CHECKOUT);
  await page.reload();
  await expect(page.getByLabel("First name")).toHaveValue("Mona");
  await expect(page.getByLabel("Email")).toHaveValue(email);
  await expect(page.getByLabel("Mobile number")).toHaveValue("010 0123 4567");
  await expect(page.getByLabel("Governorate")).toHaveValue("Cairo");
  await expect(page.getByLabel("City or area")).toHaveValue("Maadi");
  await expect(page.getByLabel("Street and building number")).toHaveValue("12 Test Street");
  await place(page).click();
  await expect(page).toHaveURL(/\/order\//);
  await expect(page.getByText(/Nothing was ordered twice/)).toHaveCount(0);
  // The next checkout starts empty.
  await toCheckout(page, "mind-03");
  await expect(page.getByLabel("Street and building number")).toHaveValue("");
});

test("a changed price is shown and agreed to before anything is ordered", async ({ page }) => {
  // The page loaded yesterday's price: 900 EGP, where the shop now asks 1,000.
  await page.route(/\/api\/v1\/products/, async (route) => {
    const answer = await route.fetch();
    await route.fulfill({
      response: answer,
      body: (await answer.text()).replaceAll('"price":1000.0', '"price":900.0'),
    });
  });
  await toCheckout(page);
  await fill(page);
  await expect(page.locator(".summary .totals-grand")).toContainText("900");
  await page.unroute(/\/api\/v1\/products/);
  await place(page).click();
  await expect(page.getByText(/The total was .*900.* and is now .*1,000/)).toBeVisible();
  await expect(page).toHaveURL(/\/checkout$/);
  await expect(page.locator(".summary .totals-grand")).toContainText("1,000");
  await place(page).click();
  await expect(page).toHaveURL(/\/order\//);
  await expect(page.locator(".totals-grand")).toContainText("1,000");
});

test("a guest finds the order on another device, and the link keeps working", async ({ page, browser }) => {
  await toCheckout(page);
  await fill(page);
  await place(page).click();
  await expect(page).toHaveURL(/\/order\//);
  const id = orderIdOf(page);

  const phone = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const other = await phone.newPage();
  await other.goto(`/order/${id}`);
  await expect(other.getByRole("heading", { name: "We couldn’t open that order here" })).toBeVisible();

  await other.goto("/");
  await other.getByRole("contentinfo").getByRole("link", { name: "Find my order" }).click();
  await expect(other).toHaveURL(/\/find-order$/);
  await other.getByLabel("Order reference").fill(id.slice(0, 8));
  await other.getByLabel("Mobile number").fill("0109 999 9999");
  await other.getByRole("button", { name: "Find my order" }).click();
  await expect(other.getByRole("alert")).toContainText("couldn’t find an order");
  await other.getByLabel("Mobile number").fill("0100 123 4567");
  await other.getByRole("button", { name: "Find my order" }).click();
  await expect(other).toHaveURL(new RegExp(`/order/${id}#key=`));
  await expect(other.getByRole("heading", { name: /Your order is placed/ })).toBeVisible();
  await other.reload();
  await expect(other.getByRole("heading", { name: /Your order is placed/ })).toBeVisible();
  expect(await other.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await phone.close();
});

test("the order page follows the shop, not the copy saved at checkout", async ({ page }) => {
  await toCheckout(page);
  await fill(page);
  await place(page).click();
  await expect(page.getByRole("heading", { name: /Your order is placed/ })).toBeVisible();
  // The courier has it now.
  await page.route(/\/api\/v1\/orders\//, async (route) => {
    const answer = await route.fetch();
    const order = (await answer.json()) as Record<string, unknown>;
    await route.fulfill({ response: answer, json: { ...order, status: "shipped" } });
  });
  await page.reload();
  await expect(page.getByRole("heading", { name: "Your order is out for delivery." })).toBeVisible();
  // No connection: the saved copy, and it says so.
  await page.unroute(/\/api\/v1\/orders\//);
  await page.route(/\/api\/v1\/orders\//, (route) => route.abort());
  await page.reload();
  await expect(page.getByText(/copy saved when you ordered/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Check again" })).toBeVisible();
});

test("a guest who makes an account afterwards still has the order", async ({ page }) => {
  await toCheckout(page);
  const email = await fill(page);
  await place(page).click();
  await expect(page).toHaveURL(/\/order\//);
  const id = orderIdOf(page);
  await page.goto("/register");
  await page.getByLabel("First name").fill("Mona");
  await page.getByLabel("Last name").fill("Tester");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(`E2e-${Math.random().toString(36).slice(2)}-pass`);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/account$/);
  await page.goto("/account/orders");
  await expect(page.locator(".orders-row").first()).toContainText(id.slice(0, 8));
  await page.evaluate(() => sessionStorage.clear());
  await page.goto(`/order/${id}`);
  await expect(page.getByRole("heading", { name: /Your order is placed/ })).toBeVisible();
});

test("an old sign-in at checkout still orders into the account", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("First name").fill("Mona");
  await page.getByLabel("Last name").fill("Tester");
  await page.getByLabel("Email").fill(`old-${Date.now()}@example.com`);
  await page.getByLabel("Password").fill(`E2e-${Math.random().toString(36).slice(2)}-pass`);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/account$/);
  await toCheckout(page);
  await fill(page);
  // The first request carries a token the shop no longer accepts.
  let sent = 0;
  await page.route(CHECKOUT, async (route) => {
    if (route.request().method() !== "POST" || sent++) return route.fallback();
    await route.continue({ headers: { ...route.request().headers(), authorization: "Bearer expired" } });
  });
  await place(page).click();
  await expect(page).toHaveURL(/\/order\//);
  const id = orderIdOf(page);
  expect(sent).toBe(2);
  await page.goto("/account/orders");
  await expect(page.locator(".orders-row").first()).toContainText(id.slice(0, 8));
});

test("the unsubscribe page explains a bad link", async ({ page }) => {
  await page.goto("/unsubscribe");
  await expect(page.getByText(/from the link at the bottom of a CREW email/)).toBeVisible();
  await page.goto("about:blank");
  await page.goto("/unsubscribe#not-a-real-link");
  await page.getByRole("button", { name: "Unsubscribe" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
});

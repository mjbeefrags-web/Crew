import { expect, test, type Page } from "@playwright/test";

/*
 * CREW 2.0 against the real API (playwright.api.config.ts): a local backend on
 * 127.0.0.1:8000 with a throwaway SQLite database. Nothing here mocks a
 * response; every price, stock count, cart and order comes from the server.
 */

const API = process.env.PW_API_URL ?? "http://127.0.0.1:8000";

async function chooseSizeAndAdd(page: Page, size: string) {
  await page.getByRole("radio", { name: size, exact: true }).check();
  await page.getByRole("button", { name: "Add to cart" }).click();
  await expect(page.getByRole("dialog", { name: "Cart" })).toBeVisible();
}

async function fillCheckout(page: Page, values: { first?: string; last?: string; email?: string }) {
  if (values.first !== undefined) await page.getByLabel("First name").fill(values.first);
  if (values.last !== undefined) await page.getByLabel("Last name").fill(values.last);
  if (values.email !== undefined) await page.getByLabel("Email").fill(values.email);
  await page.getByLabel("Mobile number").fill("0100 123 4567");
  await page.getByLabel("Governorate").selectOption("Cairo");
  await page.getByLabel("City or area").selectOption("Maadi");
  await page.getByLabel("Street and building number").fill("12 Test Street");
}

test("guest journey: home → shop → product → size → cart → checkout → confirmation", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Psychedelic Minds" })).toBeVisible();
  // Prices on the home page come from the API.
  await expect(page.locator(".orbit .price").first()).toContainText("1,000");
  await expect(page.locator(".orbit .price").first()).toContainText(/EGP|E£|ج\.م/);

  await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "SHOP" }).click();
  await expect(page).toHaveURL(/\/shop$/);
  // The shop hangs all five prints on one rail.
  const prints = page.getByRole("group", { name: "Prints" }).getByRole("button");
  await expect(prints).toHaveCount(5);

  await prints.nth(1).click();
  await expect(page.locator(".rack h2")).toHaveText("Life in Scroll");
  await page.getByRole("link", { name: "See this hoodie" }).click();
  await expect(page).toHaveURL(/\/shop\/mind-02-psychedelic-hoodie$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/Life in Scroll/i);

  // No size is preselected; adding without one is refused.
  const sizes = page.getByRole("group", { name: /^Size/ }).getByRole("radio");
  await expect(sizes.first()).toBeVisible();
  for (const radio of await sizes.all()) await expect(radio).not.toBeChecked();
  await page.getByRole("button", { name: "Add to cart" }).click();
  await expect(page.getByRole("alert")).toContainText("Choose a size");

  await chooseSizeAndAdd(page, "L");

  // The cart is synced to the server, not just kept in the browser.
  await expect
    .poll(async () => (await (await page.request.get(`${API}/api/v1/cart`)).json()).items?.length)
    .toBe(1);

  const drawer = page.getByRole("dialog", { name: "Cart" });
  // 1,000 EGP: standard delivery is free from 100 EGP (backend rule, minor units 10000).
  await expect(drawer.locator(".totals-grand")).toContainText("1,000");
  await drawer.getByRole("link", { name: "Checkout" }).click();
  await expect(page).toHaveURL(/\/checkout$/);

  // Field-level validation first.
  await page.getByRole("button", { name: "Place order" }).click();
  await expect(page.getByText("Enter your first name.")).toBeVisible();
  await expect(page.getByLabel("First name")).toBeFocused();
  await expect(page.getByText("Enter a mobile number for the courier.")).toBeVisible();
  await expect(page.getByText("Choose your governorate.")).toBeVisible();
  await page.getByLabel("Mobile number").fill("123");
  await page.getByLabel("Email").focus();
  await expect(page.getByText(/Enter an Egyptian mobile number/)).toBeVisible();

  await fillCheckout(page, { first: "Guest", last: "Tester", email: `guest-${Date.now()}@example.com` });
  // One way to deliver now: standard, free on this order.
  await expect(page.getByText("Express", { exact: true })).toHaveCount(0);
  await expect(page.locator(".summary .totals-grand")).toContainText("1,000");

  const checkout = page.waitForRequest((request) => request.url().includes("/checkout") && request.method() === "POST");
  await page.getByRole("button", { name: "Place order" }).click();
  const request = await checkout;
  expect(request.headers()["idempotency-key"]).toBeTruthy();
  expect(request.postDataJSON().shipping.phone).toBe("+20 10 0123 4567");
  expect(request.postDataJSON().shipping.region).toBe("Cairo");

  await expect(page).toHaveURL(/\/order\/[^/]+$/);
  await expect(page.getByRole("heading", { name: /Your order is placed/ })).toBeVisible();
  // The confirmation says what happens next, with the phone the courier calls.
  await expect(page.getByRole("region", { name: "What happens next" })).toContainText("+20 10 0123 4567");
  await expect(page.locator(".totals-grand")).toContainText("1,000");
  await expect(page.locator(".receipt-item")).toContainText("Life in Scroll");
  // And the way into the world that was just bought.
  await expect(page.getByRole("link", { name: /Enter The Loop Corridor/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Cart, 0 pieces/ })).toBeVisible();
  await expect(page.getByText(/staging|demo|preview/i)).toHaveCount(0);
});

test("account: register, profile, address, orders, log out, log in", async ({ page }) => {
  const email = `crew-e2e-${Date.now()}@example.com`;
  const password = `E2e-${Math.random().toString(36).slice(2)}-pass`;

  await page.goto("/register");
  await page.getByLabel("First name").fill("Test");
  await page.getByLabel("Last name").fill("Member");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByRole("heading", { name: "Hello, Test" })).toBeVisible();
  await expect(page.getByRole("link", { name: "ACCOUNT", exact: true })).toBeVisible();
  // A refresh keeps the signed-in label, and never shows "LOG IN" first.
  await page.reload({ waitUntil: "commit" });
  await expect(page.locator(".hd-account:not([data-pending])")).toHaveText("ACCOUNT");
  await expect(page.locator(".hd-account")).toHaveAttribute("href", "/account");

  await page.getByRole("navigation", { name: "Account" }).getByRole("link", { name: "Profile" }).click();
  await page.getByLabel("Last name").fill("Member-Two");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText("Profile saved.")).toBeVisible();

  await page.getByRole("navigation", { name: "Account" }).getByRole("link", { name: "Addresses" }).click();
  await page.getByRole("button", { name: "Add an address" }).click();
  await page.getByLabel("Full name").fill("Test Member");
  await page.getByLabel("Street address").fill("5 Example Road");
  await page.getByLabel("Governorate").selectOption("Giza");
  await page.getByLabel("City or area").selectOption("Dokki");
  await page.getByLabel("Address name").fill("Home");
  await page.getByRole("button", { name: "Add address" }).click();
  await expect(page.getByText("Address added.")).toBeVisible();
  await expect(page.locator(".address address")).toContainText("5 Example Road");

  // A signed-in order shows in the account.
  await page.goto("/shop/mind-05-psychedelic-hoodie");
  await chooseSizeAndAdd(page, "M");
  await page.getByRole("dialog", { name: "Cart" }).getByRole("link", { name: "Checkout" }).click();
  await expect(page.getByLabel("Email")).toHaveValue(email);
  // The saved address is picked already; only the mobile is still needed.
  await expect(page.getByRole("radio", { name: /Home/ })).toBeChecked();
  await page.getByLabel("Mobile number").fill("0100 123 4567");
  await page.getByRole("button", { name: "Place order" }).click();
  await expect(page).toHaveURL(/\/order\//);
  const orderId = page.url().split("/order/")[1]!;

  await page.goto("/account/orders");
  await expect(page.locator(".orders-row").first()).toContainText(orderId.slice(0, 8));
  // In the shop's own words for the piece: an object from its print.
  await expect(page.locator(".orders-things img").first()).toBeVisible();
  await page.locator(".orders-row").first().click();
  await expect(page.getByRole("heading", { name: new RegExp(`Order ${orderId.slice(0, 8)}`) })).toBeVisible();
  await expect(page.locator(".order-detail")).toContainText("Too Many Tabs");

  await page.getByRole("navigation", { name: "Account" }).getByRole("button", { name: "Log out" }).click();
  await expect(page.getByRole("link", { name: "LOG IN", exact: true })).toBeVisible();

  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByRole("heading", { name: "Hello, Test" })).toBeVisible();
});

test("a wrong password is refused with an honest message", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("nobody@example.com");
  await page.getByLabel("Password").fill("not-the-right-password");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});

test("contact form posts to the API", async ({ page }) => {
  await page.goto("/contact");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByText("Enter your name.")).toBeVisible();
  await page.getByLabel("Name").fill("E2E Tester");
  await page.getByLabel("Email").fill("tester@example.com");
  await page.getByLabel("Message").fill("Testing the contact form end to end.");
  const post = page.waitForResponse((response) => response.url().endsWith("/api/v1/contact"));
  await page.getByRole("button", { name: "Send message" }).click();
  expect((await post).status()).toBeLessThan(300);
  await expect(page.getByRole("heading", { name: "Message sent" })).toBeVisible();
});

test("the OAuth callback survives a legacy /v2 address and reports a cancelled sign-in", async ({ page }) => {
  await page.goto("/v2/auth/callback?status=error&reason=access_denied");
  await expect(page).toHaveURL(/\/auth\/callback\?status=error&reason=access_denied$/);
  await expect(page.getByText("Sign-in was cancelled at the provider.")).toBeVisible();
});

test("password reset: request a link, same answer for unknown addresses, bad tokens refused", async ({ page }) => {
  const email = `reset-e2e-${Date.now()}@example.com`;
  const register = await page.request.post(`${API}/api/v1/auth/register`, {
    data: { email, password: "first-password-123", first_name: "Reset", last_name: "Tester" },
  });
  expect(register.status()).toBe(201);

  await page.goto("/login");
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(page).toHaveURL(/\/forgot-password$/);
  await page.getByLabel("Email").fill(email);
  const requested = page.waitForResponse((response) => response.url().endsWith("/password-reset/request"));
  await page.getByRole("button", { name: "Email me a reset link" }).click();
  expect((await requested).status()).toBe(202);
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();

  // An unknown address gets exactly the same answer.
  const unknown = await page.request.post(`${API}/api/v1/auth/password-reset/request`, {
    data: { email: `nobody-${Date.now()}@example.com` },
  });
  expect(unknown.status()).toBe(202);

  // A made-up token is refused with a way forward.
  await page.goto("/reset-password?token=not-a-real-token-but-long-enough");
  await expect(page).toHaveURL(/\/reset-password$/); // the token leaves the address bar
  await page.getByLabel("New password").fill("second-password-456");
  await page.getByLabel("Type it again").fill("second-password-457");
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page.getByText("The two passwords don’t match.")).toBeVisible();
  await page.getByLabel("Type it again").fill("second-password-456");
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page.getByRole("alert")).toContainText("invalid or has expired");
  await expect(page.getByRole("alert").getByRole("link", { name: "Send a new link" })).toBeVisible();

  await page.goto("/reset-password");
  await expect(page.getByRole("heading", { name: "This link is incomplete" })).toBeVisible();
});

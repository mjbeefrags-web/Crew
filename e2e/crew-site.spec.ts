import { expect, test, type Locator, type Page } from "@playwright/test";

/** The home page scroll flight (VITE_FEATURE_VOYAGE, on unless set to false). */
const VOYAGE = process.env.VITE_FEATURE_VOYAGE !== "false";

/* CREW 2.0 site behaviour that does not need the API (mock data mode). */

const SIZES = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "mobile", width: 375, height: 812 },
  { name: "small phone", width: 320, height: 640 },
];
const PAGES = [
  "/",
  "/shop",
  "/shop/mind-03-psychedelic-hoodie",
  "/looks/mind-03-psychedelic-hoodie",
  "/about",
  "/contact",
  "/delivery",
  "/login",
  "/cart",
];

test.describe("legacy addresses redirect to canonical pages", () => {
  const cases: [string, RegExp][] = [
    [
      "/products/mind-01-psychedelic-hoodie",
      /\/shop\/mind-01-psychedelic-hoodie$/,
    ],
    [
      "/v2/products/mind-04-psychedelic-hoodie",
      /\/shop\/mind-04-psychedelic-hoodie$/,
    ],
    ["/v2/shop?q=tabs", /\/shop\?q=tabs$/],
    ["/new-arrivals", /\/shop\?sort=newest$/],
    ["/drops/psychedelic-minds", /\/shop$/],
    [
      "/drops/psychedelic-minds?piece=mind-02&colour=Deep+Red",
      /\/shop\/mind-02-psychedelic-hoodie\?colour=Deep\+Red$/,
    ],
    ["/showroom", /\/shop$/],
    ["/find-stores", /\/contact$/],
    ["/faq", /\/contact$/],
    ["/shipping", /\/delivery$/],
    ["/policies/privacy", /\/privacy$/],
    ["/wishlist", /\/saved$/],
    ["/concept", /\/about$/],
  ];
  for (const [from, to] of cases)
    test(`${from}`, async ({ page }) => {
      await page.goto(from);
      await expect(page).toHaveURL(to);
      await expect(page.locator("main h1")).toBeVisible();
    });

  test("unknown paths get a 404 page", async ({ page }) => {
    await page.goto("/nowhere-at-all");
    await expect(
      page.getByRole("heading", { name: /fell into the black hole/ }),
    ).toBeVisible();
  });
});

test("navigation: four pages left, account and cart right, no store finder", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Primary" });
  // SHOP carries the piece count ("SHOP 05") once the catalogue loads.
  await expect(nav.getByRole("link")).toHaveText([
    "HOME",
    /^SHOP(\d{2})?$/,
    "ABOUT US",
    "CONTACT US",
  ]);
  await expect(
    page.getByRole("link", { name: "LOG IN", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Cart, 0 pieces/ }),
  ).toBeVisible();
  await expect(page.getByText(/find stores?/i)).toHaveCount(0);
});

test("mobile menu opens, traps focus and closes with Escape", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  const button = page.getByRole("button", { name: "MENU" });
  await button.click();
  const menu = page.getByRole("dialog", { name: "Menu" });
  await expect(menu.getByRole("link", { name: "CONTACT US" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(button).toBeFocused();
});

test("shop filters live in the URL and survive a reload", async ({ page }) => {
  await page.goto("/shop");
  // Unfiltered: everything hangs on the rail.
  await expect(prints(page)).toHaveCount(5);
  await expect(page.locator(".card")).toHaveCount(0);

  const toggle = page.getByRole("button", { name: /^Filter/ });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  await page.getByRole("button", { name: "Black", exact: true }).click();
  await page.getByRole("button", { name: "XL", exact: true }).click();
  await page.getByRole("combobox").selectOption("name");
  await expect(page).toHaveURL(/colour=Black/);
  await expect(page).toHaveURL(/size=XL/);
  await expect(page).toHaveURL(/sort=name/);
  await expect(prints(page)).toHaveCount(0);
  await expect(page.locator(".grid .card").first()).toBeVisible();

  await page.reload();
  // A shared filtered link opens with the panel showing what is applied.
  await expect(
    page.getByRole("button", { name: /Filter.*2 active/ }),
  ).toHaveAttribute("aria-expanded", "true");
  await expect(
    page.getByRole("button", { name: "Black", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("combobox")).toHaveValue("name");
  await page
    .getByRole("list", { name: "Active filters" })
    .getByRole("button", { name: /Size XL/ })
    .click();
  await expect(page).not.toHaveURL(/size=XL/);

  await page.getByRole("searchbox").fill("zzzz");
  await expect(
    page.getByRole("heading", { name: /Nothing matches/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Show every piece" }).click();
  await expect(page).toHaveURL(/\/shop$/);
});

/** The Shop's five print buttons, and the hoodie in front.
 *  In "#main": the page falling into the hole is a copy without that id. */
const prints = (page: Page) =>
  page.getByRole("group", { name: "Prints" }).getByRole("button");
const inFront = (page: Page, name: string, colour: string) =>
  Promise.all([
    expect(page.locator("#main .rack h2")).toHaveText(name),
    expect(
      page.locator("#main .rack").getByRole("radio", { name: colour }),
    ).toBeChecked(),
  ]);
/** The rail is drawn (or, without a graphics chip, its picture is up). */
const railUp = (page: Page) =>
  expect(page.locator("#main .rack-front")).toHaveJSProperty("complete", true);

test("the shop opens with everything you need to buy on the first screen", async ({
  page,
}) => {
  for (const [width, height] of [
    [390, 844],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/shop");
    const rack = page.locator("#main .rack");
    await expect(prints(page)).toHaveCount(5);
    for (const part of [
      prints(page).last(),
      rack.locator(".price"),
      rack.locator(".rack-colours"),
      rack.locator(".rack-sizes"),
      rack.getByRole("button", { name: "Add to cart" }),
    ]) {
      const box = (await part.boundingBox())!;
      expect(box.y + box.height).toBeLessThanOrEqual(height);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    }
  }
});

test("prints, colours, arrows and keys all move the shop's rail", async ({
  page,
}) => {
  await page.goto("/shop");
  await railUp(page);
  const rack = page.locator("#main .rack");
  await prints(page).nth(1).click();
  await inFront(page, "Life in Scroll", "Deep Red");
  await rack.getByRole("radio", { name: "White" }).check({ force: true });
  await inFront(page, "Life in Scroll", "White");
  await expect(page).toHaveURL(/\?hoodie=mind-02-white$/);

  const next = rack.getByRole("button", { name: "Next hoodie" });
  await next.click();
  const after = await rack.locator("h2").textContent();
  expect(after).not.toBe("Life in Scroll");
  await page.keyboard.press("ArrowLeft");
  await inFront(page, "Life in Scroll", "White");

  // Tapped faster than the rail can turn: it ends on the last one.
  for (const index of [0, 2, 4, 3]) await prints(page).nth(index).click();
  await inFront(page, "Lost in the Frequency", "White");
  await expect(page).toHaveURL(/\?hoodie=mind-04-white$/);
  await page.reload();
  await inFront(page, "Lost in the Frequency", "White");
});

test("the rail follows a sideways drag and leaves the page's scroll alone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/shop");
  await railUp(page);
  const hand = page.locator("#main .rack-hand");
  await expect(hand).toHaveCSS("touch-action", "pan-y");
  const before = await page.locator("#main .rack h2").textContent();
  await page.mouse.move(700, 400);
  await page.mouse.down();
  await page.mouse.move(420, 404, { steps: 8 });
  await page.mouse.up();
  await expect(page).toHaveURL(/hoodie=mind-/);
  await expect(page.locator("#main .rack h2")).not.toHaveText(before!);
  await page.mouse.wheel(0, 400);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(100);
});

test("a hoodie goes in the cart from the rail, and Back returns to it", async ({
  page,
}) => {
  await page.goto("/shop?hoodie=mind-03-petrol-blue");
  await inFront(page, "Unfinished Evolution", "Petrol Blue");
  const rack = page.locator("#main .rack");
  await rack.getByRole("button", { name: "Add to cart" }).click();
  await expect(rack.getByRole("alert")).toHaveText("Choose a size first.");
  await rack.getByRole("radio", { name: "M", exact: true }).check({
    force: true,
  });
  await expect(rack.getByRole("alert")).toHaveText("");

  await rack.getByRole("link", { name: "See this hoodie" }).click();
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Unfinished Evolution Hoodie",
    }),
  ).toBeVisible();
  await expect(page.getByRole("radio", { name: "Petrol Blue" })).toBeChecked();
  await page.goBack();
  await inFront(page, "Unfinished Evolution", "Petrol Blue");

  await rack.getByRole("radio", { name: "M", exact: true }).check({
    force: true,
  });
  await rack.getByRole("button", { name: "Add to cart" }).click();
  const cart = page.getByRole("dialog", { name: "Cart" });
  await expect(cart).toContainText("Unfinished Evolution Hoodie");
  await expect(cart).toContainText("Petrol Blue, size M");
  // It left the rail, so the next one is in front.
  await expect(rack.locator("h2")).not.toHaveText("Unfinished Evolution");
  await expect(cart.locator(".cart-line, .line")).toHaveCount(1);
});

test("a link to a hoodie that is not there opens the first one", async ({
  page,
}) => {
  await page.goto("/shop?hoodie=mind-09-green");
  await inFront(page, "Time Doesn't Exist Here", "Deep Red");
});

test("with reduced motion the rail changes at once, without sliding", async ({
  browser,
}) => {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.goto("/shop");
  await railUp(page);
  await prints(page).nth(4).click();
  await inFront(page, "Too Many Tabs", "Deep Red");
  await expect(page).toHaveURL(/hoodie=mind-05-deep-red$/, { timeout: 1500 });
  await context.close();
});

test("without WebGL the shop still shows the rail and sells from it", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      kind: string,
      ...rest: unknown[]
    ) {
      if (kind.startsWith("webgl")) return null;
      return (real as (...all: unknown[]) => unknown).call(this, kind, ...rest);
    } as typeof real;
  });
  await page.goto("/shop");
  const front = page.locator("#main .rack-front");
  await expect(front).toHaveCSS("opacity", "1");
  await expect(page.locator("#main .rack-row")).toHaveJSProperty(
    "complete",
    true,
  );
  await prints(page).nth(2).click();
  await inFront(page, "Unfinished Evolution", "Deep Red");
  await expect(front).toHaveAttribute("src", /mind-03-deep-red-1024/);
});

test("a product page never runs off a phone's edge, signed out included", async ({
  page,
}) => {
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/shop/mind-01-psychedelic-hoodie");
    const save = page.locator(".buy-actions .btn").nth(1);
    // Against the real API a signed-out shopper gets this longer button,
    // which once pushed the whole page 36px past the screen.
    await save.evaluate((button) => (button.textContent = "Log in to save"));
    const photo = (await page.locator(".shot").first().boundingBox())!;
    expect(photo.width).toBeLessThanOrEqual(width);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    const box = (await save.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(width);
  }
});

test("about and contact are keyboard reachable and honest", async ({
  page,
}) => {
  await page.goto("/about");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "CREW is psychedelic streetwear.",
    }),
  ).toBeVisible();
  await expect(page.locator(".ab-worlds li")).toHaveCount(5);
  await page.goto("/contact");
  await page.getByRole("radio", { name: "Something else" }).focus();
  await page.keyboard.press("ArrowLeft");
  await expect(
    page.getByRole("radio", { name: "Collaborations" }),
  ).toBeChecked();
  await page.keyboard.press("Home");
  await page.getByRole("radio", { name: "An order" }).check();
  await expect(page.getByLabel(/Order reference/)).toBeVisible();
  await page.getByLabel("Message").fill("Hello there");
  await expect(page.locator(".ct-count")).toHaveText("11 / 4,000");
});

test.describe("the black hole", () => {
  test("renders in WebGL on a desktop with a fine pointer", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await expect(page.locator("canvas.horizon")).toHaveAttribute(
      "data-mode",
      /webgl|canvas/,
    );
  });

  test("is drawn in 2D on a phone without graphics hardware", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 375, height: 812 },
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    await page.goto("/");
    await expect(page.locator("canvas.horizon")).toHaveAttribute(
      "data-mode",
      /canvas|still/,
    );
    await expect(page.locator("canvas.horizon")).not.toHaveAttribute(
      "data-mode",
      "webgl",
    );
    await context.close();
  });

  test("the cart's hole keeps its own gold and never blows out to white", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/cart");
    const hole = page.locator("canvas.horizon");
    await expect(hole).toHaveAttribute("data-lit", "");
    await page.waitForTimeout(600);
    const shot = (await hole.screenshot()).toString("base64");
    const white = await page.evaluate(async (data) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(image, 0, 0);
      const { data: px } = ctx.getImageData(0, 0, image.width, image.height);
      let count = 0;
      for (let i = 0; i < px.length; i += 4)
        if (Math.min(px[i]!, px[i + 1]!, px[i + 2]!) > 250) count += 1;
      return count / (px.length / 4);
    }, shot);
    expect(white).toBeLessThan(0.02);
  });

  test("shows a still frame when the visitor prefers reduced motion", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      reducedMotion: "reduce",
      viewport: { width: 1440, height: 900 },
    });
    const page = await context.newPage();
    await page.goto("/");
    await expect(page.locator("canvas.horizon")).toHaveAttribute(
      "data-mode",
      "still",
    );
    await context.close();
  });

  test("the product world opens and closes without leaking focus", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/shop/mind-01-psychedelic-hoodie");
    const opener = page.getByRole("button", { name: /Enter its world/ });
    await opener.click();
    const world = page.getByRole("dialog", { name: /the world of/ });
    await expect(world.locator("canvas.world-room[data-ready]")).toBeVisible();
    await world.getByRole("button", { name: "Choose your size" }).click();
    await expect(world).toHaveCount(0);
    await expect(page.locator("input[name=size]:focus")).toHaveCount(1);
  });

  test("every print has a world you can travel with the keyboard", async ({
    page,
  }) => {
    // Five walks in and five trips to the hole, without a graphics card in CI.
    test.setTimeout(90_000);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    for (const n of [1, 2, 3, 4, 5]) {
      await page.goto(`/shop/mind-0${n}-psychedelic-hoodie`);
      await page
        .getByRole("button", { name: /Enter its world/ })
        .press("Enter");
      const world = page.getByRole("dialog", { name: /the world of/ });
      await expect(
        world.locator("canvas.world-room[data-ready]"),
      ).toBeVisible();
      // Focus starts on the way out, not on the hidden scrim.
      await expect(
        world.getByRole("button", { name: "Close world" }),
      ).toBeFocused();
      const travel = world.getByRole("slider", {
        name: "Travel through the world",
      });
      await travel.focus();
      await travel.press("End");
      await expect(travel).toHaveAttribute(
        "aria-valuetext",
        "At the black hole",
        { timeout: 15_000 },
      );
      await page.keyboard.press("Escape");
      await expect(world).toHaveCount(0);
    }
    expect(errors).toEqual([]);
  });

  test("a world opens on its whole print, walks in, and walks back out", async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await page.goto("/shop/mind-02-psychedelic-hoodie");
    await page.getByRole("button", { name: /Enter its world/ }).click();
    const world = page.getByRole("dialog", { name: /the world of/ });
    await expect(world.locator("canvas.world-room[data-ready]")).toBeVisible();
    const travel = world.getByRole("slider");
    // In front of it, then inside, by itself.
    await expect(travel).toHaveAttribute(
      "aria-valuetext",
      "In front of the print",
    );
    await expect(travel).toHaveAttribute("aria-valuetext", /^Inside/, {
      timeout: 15_000,
    });
    // Back out, and it stays there.
    await travel.press("Home");
    await expect(travel).toHaveAttribute(
      "aria-valuetext",
      "In front of the print",
      { timeout: 15_000 },
    );
    await expect(travel).toHaveValue("0");
    await page.waitForTimeout(1500);
    await expect(travel).toHaveValue("0");
    // The next art starts at its whole print too.
    await world
      .getByRole("navigation", { name: "The five worlds" })
      .getByRole("button")
      .nth(2)
      .click();
    await expect(
      world.getByRole("heading", { name: "Unfinished Evolution" }),
    ).toBeVisible();
    await expect(travel).toHaveAttribute(
      "aria-valuetext",
      "In front of the print",
    );
    await expect(travel).toHaveAttribute("aria-valuetext", /^Inside/, {
      timeout: 20_000,
    });
  });

  test("letting go in the doorway never leaves you standing in it", async ({
    page,
  }) => {
    await page.goto("/shop/mind-03-psychedelic-hoodie");
    await page.getByRole("button", { name: /Enter its world/ }).click();
    const world = page.getByRole("dialog", { name: /the world of/ });
    await expect(world.locator("canvas.world-room[data-ready]")).toBeVisible();
    const travel = world.getByRole("slider");
    await travel.press("Home");
    await expect(travel).toHaveValue("0");
    for (let press = 0; press < 7; press += 1) await travel.press("ArrowRight");
    await page.waitForTimeout(2500);
    const rested = await travel.inputValue();
    await page.waitForTimeout(800);
    await expect(travel).toHaveValue(rested);
    // Of 100, the doorway is from 5 to 9 (scene.ts, "settled").
    expect(Number(rested) <= 5 || Number(rested) >= 9).toBe(true);
  });

  test("with reduced motion the world waits to be moved", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/shop/mind-04-psychedelic-hoodie");
    await page.getByRole("button", { name: /Enter its world/ }).click();
    const world = page.getByRole("dialog", { name: /the world of/ });
    await expect(world.locator("canvas.world-room[data-ready]")).toBeVisible();
    const travel = world.getByRole("slider");
    const start = await travel.inputValue();
    await page.waitForTimeout(1500);
    await expect(travel).toHaveValue(start);
    await travel.press("PageUp");
    await expect(travel).not.toHaveValue(start);
  });

  test("falling through the hole leads into the next print's world", async ({
    page,
  }) => {
    await page.goto("/shop/mind-05-psychedelic-hoodie");
    await page.getByRole("button", { name: /Enter its world/ }).click();
    const world = page.getByRole("dialog", { name: /the world of/ });
    await expect(world.locator("canvas.world-room[data-ready]")).toBeVisible();
    await world.getByRole("slider").press("End");
    // The last world leads back round to the first.
    await world.getByRole("button", { name: /^Keep falling into/ }).click();
    await expect(
      world.getByRole("heading", { name: "Time Doesn't Exist Here" }),
    ).toBeVisible();
    await expect(world.locator("canvas.world-room[data-ready]")).toBeVisible();
    // The keyboard is still inside, and the button is for the piece shown.
    await expect(world.getByRole("slider")).toBeFocused();
    const dots = world.getByRole("navigation", { name: "The five worlds" });
    await expect(dots.getByRole("button")).toHaveCount(5);
    await dots.getByRole("button").nth(1).click();
    await world.getByRole("link", { name: "View Life in Scroll" }).click();
    await expect(page).toHaveURL(/\/shop\/mind-02-psychedelic-hoodie$/);
    await expect(world).toHaveCount(0);
  });

  test("without the art the world still opens", async ({ page }) => {
    await page.route("**/images/worlds/**", (route) => route.abort());
    await page.goto("/shop/mind-01-psychedelic-hoodie");
    await page.getByRole("button", { name: /Enter its world/ }).click();
    const world = page.getByRole("dialog", { name: /the world of/ });
    await expect(world.locator("canvas.horizon")).toBeVisible();
    await expect(
      world.getByRole("button", { name: "Choose your size" }),
    ).toBeVisible();
  });
});

test("one colour changes all five hoodies, and goes with you", async ({
  page,
}) => {
  await page.goto("/");
  const row = page.getByRole("region", { name: "All five, in every colour" });
  await row.scrollIntoViewIfNeeded();
  await row.getByRole("radio", { name: "Deep Red" }).check({ force: true });
  await expect(
    row.locator('.hue-photo > img:first-child[src$="-deep-red.webp"]'),
  ).toHaveCount(5);
  await row.getByRole("link", { name: /Life in Scroll/ }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Life in Scroll Hoodie" }),
  ).toBeVisible();
  await expect(page.getByRole("radio", { name: "Deep Red" })).toBeChecked();
});

test("the account tag takes the name as it is typed", async ({ page }) => {
  await page.goto("/register");
  await expect(
    page.getByRole("heading", { level: 1, name: "Create an account" }),
  ).toBeVisible();
  await page.getByLabel("First name").fill("Nour");
  await page.getByLabel("Last name").fill("Adel");
  await expect(page.locator(".auth-tag-name b")).toHaveText("Nour Adel");
});

test("size guide states that measurements are not confirmed", async ({
  page,
}) => {
  await page.goto("/shop/mind-02-psychedelic-hoodie");
  await page.getByRole("button", { name: "Size guide" }).click();
  const guide = page.getByRole("dialog", { name: "Size guide" });
  await expect(guide).toContainText("still being confirmed");
  await expect(guide.locator("table")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(guide).toHaveCount(0);
});

test("contact form validates before sending", async ({ page }) => {
  await page.goto("/contact");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByText("Enter your name.")).toBeVisible();
  await expect(
    page.getByText("Enter an email address like name@example.com."),
  ).toBeVisible();
  await expect(page.getByLabel("Name")).toBeFocused();
});

for (const size of SIZES)
  test(`no horizontal overflow at ${size.name} ${size.width}×${size.height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    for (const path of PAGES) {
      await page.goto(path);
      await expect(page.locator("main h1").first()).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(
        overflow,
        `${path} overflows by ${overflow}px`,
      ).toBeLessThanOrEqual(0);
    }
  });

test.describe("product page", () => {
  test("a shop card morphs into the product page and leaves nothing named behind", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/shop?colour=Black");
    await page.evaluate(() => {
      const w = window as unknown as { morphs: string[] };
      w.morphs = [];
      const start = document.startViewTransition.bind(document);
      document.startViewTransition = ((update: () => Promise<void>) => {
        const transition = start(update);
        w.morphs.push("started");
        void transition.finished.then(() => w.morphs.push("finished"));
        return transition;
      }) as typeof document.startViewTransition;
    });
    await page.locator(".grid .card-link").first().click();
    await expect(page).toHaveURL(/\/shop\/mind-/);
    await expect
      .poll(() =>
        page.evaluate(() => (window as unknown as { morphs: string[] }).morphs),
      )
      .toEqual(["started", "finished"]);
    const named = await page.evaluate(
      () =>
        [...document.querySelectorAll<HTMLElement>("*")].filter(
          (element) => element.style.viewTransitionName,
        ).length,
    );
    expect(named).toBe(0);
    await expect(page.locator("main h1")).toBeVisible();
  });

  test("a filtered colour carries over to the product page", async ({
    page,
  }) => {
    await page.goto("/shop?colour=White");
    await page.locator(".grid .card-link").first().click();
    await expect(page.locator(".opt legend").first()).toContainText("White");
  });

  test("no morph for people who prefer reduced motion", async ({ browser }) => {
    const context = await browser.newContext({
      reducedMotion: "reduce",
      viewport: { width: 1440, height: 900 },
    });
    const page = await context.newPage();
    await page.goto("/shop?colour=Black");
    await page.evaluate(() => {
      (window as unknown as { morphs: number }).morphs = 0;
      const start = document.startViewTransition.bind(document);
      document.startViewTransition = ((update: () => Promise<void>) => {
        (window as unknown as { morphs: number }).morphs += 1;
        return start(update);
      }) as typeof document.startViewTransition;
    });
    await page.locator(".grid .card-link").first().click();
    await expect(page).toHaveURL(/\/shop\/mind-/);
    expect(
      await page.evaluate(
        () => (window as unknown as { morphs: number }).morphs,
      ),
    ).toBe(0);
    await context.close();
  });

  test("sizes run smallest first and the gallery leaves out labelled frames", async ({
    page,
  }) => {
    await page.goto("/shop/mind-02-psychedelic-hoodie");
    await expect(page.locator(".opt-sizes .size input")).toHaveCount(4);
    expect(
      await page
        .locator(".opt-sizes .size input")
        .evaluateAll((inputs) =>
          inputs.map((input) => (input as HTMLInputElement).value),
        ),
    ).toEqual(["S", "M", "L", "XL"]);
    const sources = await page
      .locator(".shot img")
      .evaluateAll((images) =>
        images.map((image) => image.getAttribute("src") ?? ""),
      );
    expect(
      sources.some(
        (src) =>
          src.includes("alternate-colorway-views") ||
          src.includes("hoodie-product-photos") ||
          src.includes("crew-new-options/hoodies") ||
          src.endsWith("front-right.webp"),
      ),
    ).toBe(false);
  });

  test("the image viewer opens, zooms, steps with arrows and returns focus", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/shop/mind-04-psychedelic-hoodie");
    const opener = page.getByRole("button", { name: /^View larger:.*artwork/ });
    await opener.click();
    const viewer = page.getByRole("dialog", { name: /^Images of/ });
    // Back, artwork, the hoodie hanging in this colour, then the three
    // AI-model fronts of the model colour.
    await expect(viewer.locator(".viewer-count")).toHaveText("2 / 6");
    await viewer.getByRole("button", { name: "Zoom in" }).click();
    await expect(
      viewer.getByRole("button", { name: "Zoom out" }),
    ).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("ArrowRight");
    await expect(viewer.locator(".viewer-count")).toHaveText("3 / 6");
    await expect(viewer.getByRole("button", { name: "Zoom in" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(viewer).toHaveCount(0);
    await expect(opener).toBeFocused();
  });

  test("on a phone the buy bar appears once the main button scrolls away", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 375, height: 812 },
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    await page.goto("/shop/mind-04-psychedelic-hoodie");
    const bar = page.locator(".buy-bar");
    await page
      .getByRole("button", { name: "Add to cart" })
      .scrollIntoViewIfNeeded();
    await expect(bar).not.toHaveAttribute("data-show", "");
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(bar).toHaveAttribute("data-show", "");
    // The sizes open in the bar itself: the page stays where it is.
    const before = await page.evaluate(() => window.scrollY);
    await bar.getByRole("button", { name: "Choose a size" }).tap();
    await expect(page.locator("input[name=bar-size]:focus")).toHaveCount(1);
    await bar.locator("input[name=bar-size][value=M]").check();
    await expect(page.locator("input[name=size][value=M]")).toBeChecked();
    expect(await page.evaluate(() => window.scrollY)).toBe(before);
    await bar.getByRole("button", { name: "Add to cart" }).tap();
    const drawer = page.getByRole("dialog", { name: "Cart" });
    await expect(
      drawer
        .getByRole("region", { name: "The rest of the drop" })
        .getByRole("link"),
    ).toHaveCount(4);
    const overflow = await page.evaluate(() => {
      const panel = document.querySelector(
        ".dlg--drawer .dlg-panel",
      ) as HTMLElement;
      return panel.scrollWidth - panel.clientWidth;
    });
    expect(overflow).toBeLessThanOrEqual(0);
    await context.close();
  });
});

test("buying journey: steps, order summary, and what happens next", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const page = await context.newPage();
  await page.goto("/shop/mind-05-psychedelic-hoodie");
  await page.locator("input[name=size][value=M]").check();
  await page.locator(".buy-actions .btn--light").click();
  await expect(page.locator(".hd-count")).toHaveAttribute("data-bump", "");
  await page
    .getByRole("dialog", { name: "Cart" })
    .getByRole("link", { name: "Checkout" })
    .click();
  const steps = page.getByRole("navigation", { name: "Checkout progress" });
  await expect(steps.locator("[aria-current=step]")).toContainText("Details");
  await page.getByLabel("First name").fill("Journey");
  await page.getByLabel("Last name").fill("Buyer");
  await page.getByLabel("Email").fill("journey@example.com");
  await page.getByLabel("Mobile number").fill("01001234567");
  await page.getByLabel("Governorate").selectOption("Cairo");
  await page.getByLabel("City or area").selectOption("Maadi");
  await page.getByLabel("Street and building number").fill("1 Test Street");
  await page.getByRole("button", { name: "Place order" }).click();
  await expect(page).toHaveURL(/\/order\//);
  await expect(steps.locator("[aria-current=step]")).toContainText("Placed");
  await expect(steps.getByRole("link")).toHaveCount(0);
  const next = page.getByRole("region", { name: "What happens next" });
  const progress = next.getByRole("list", { name: "Order progress" });
  await expect(progress.getByRole("listitem")).toHaveCount(4);
  await expect(progress.locator("[aria-current=step]")).toHaveText(
    "Waiting for confirmation",
  );
  await expect(
    next.locator(":scope > ol:not(.order-progress) > li"),
  ).toHaveCount(3);
  await expect(next).toContainText("cash");
  // The receipt prints the same order.
  const receipt = page.getByRole("region", { name: "Order placed" });
  await expect(receipt).toContainText("To pay in cash");
  await page.getByRole("button", { name: "Copy reference" }).click();
  await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
  const id = page.url().split("/order/")[1];
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(id);
  await context.close();
});

test("the same journey on a phone, by keyboard alone, with reduced motion", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  // Reached by Tab, the way someone without a pointer gets there.
  const tabTo = async (target: Locator) => {
    for (let i = 0; i < 90; i += 1) {
      if (await target.evaluate((el) => el === document.activeElement)) return;
      await page.keyboard.press("Tab");
    }
    throw new Error(`Tab never reached ${target}`);
  };
  await page.goto("/shop");
  await tabTo(prints(page).nth(1));
  await page.keyboard.press("Enter");
  await expect(page.locator("#main .rack h2")).toHaveText("Life in Scroll");
  await tabTo(
    page.locator("#main .rack").getByRole("link", { name: "See this hoodie" }),
  );
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/shop\/mind-02/);
  await expect(page.locator("main h1")).toBeVisible();
  await tabTo(page.locator("input[name=size]").first());
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("input[name=size]").nth(1)).toBeChecked();
  await tabTo(page.locator(".buy-actions .btn--light"));
  await page.keyboard.press("Enter");
  const checkout = page
    .getByRole("dialog", { name: "Cart" })
    .getByRole("link", { name: "Checkout" });
  await expect(checkout).toBeVisible();
  await tabTo(checkout);
  await page.keyboard.press("Enter");
  for (const [label, text] of [
    ["First name", "Key"],
    ["Last name", "Board"],
    ["Email", "keys@example.com"],
    ["Mobile number", "01001234567"],
  ]) {
    await tabTo(page.getByLabel(label));
    await page.keyboard.type(text);
  }
  await tabTo(page.getByLabel("Governorate"));
  await page.getByLabel("Governorate").selectOption("Giza");
  await tabTo(page.getByLabel("City or area"));
  await page.getByLabel("City or area").selectOption({ index: 1 });
  await tabTo(page.getByLabel("Street and building number"));
  await page.keyboard.type("1 Test Street");
  await tabTo(page.getByRole("button", { name: "Place order" }));
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/order\//);
  await expect(
    page.getByRole("region", { name: "Order placed" }),
  ).toBeVisible();
});

test.describe("alive pass", () => {
  test("adding a piece flies its photo into the new cart line", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/shop/mind-02-psychedelic-hoodie");
    await expect(page.locator(".hd-tally")).toHaveText("05");
    await page.locator("input[name=size][value=L]").check();
    await expect(page.locator(".buy-actions .btn--priced")).toContainText(
      "1,000",
    );
    await page.getByRole("button", { name: "Add to cart" }).first().click();
    await expect(page.locator(".fly")).toHaveCount(1);
    await expect(page.locator("[data-line$='-L'][data-landed]")).toHaveCount(1);
    await expect(page.locator(".fly")).toHaveCount(0);
    await expect(page.locator(".hd-count")).toHaveText("01");
  });

  test("no flight with reduced motion; the drawer still opens", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      reducedMotion: "reduce",
      viewport: { width: 1440, height: 900 },
    });
    const page = await context.newPage();
    await page.goto("/shop/mind-02-psychedelic-hoodie");
    await page.locator("input[name=size][value=M]").check();
    await page.getByRole("button", { name: "Add to cart" }).first().click();
    await expect(page.getByRole("dialog", { name: "Cart" })).toBeVisible();
    await expect(page.locator(".fly")).toHaveCount(0);
    await context.close();
  });

  test("home chapter marker follows the reader and jumps", async ({ page }) => {
    test.skip(
      VOYAGE,
      "With the voyage on, the chapters section is replaced by the flight.",
    );
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    const marker = page.getByRole("navigation", { name: "Chapters" });
    await marker.getByRole("link", { name: /Chapter 4/ }).click();
    await expect(page).toHaveURL(/#chapter-mind-04-psychedelic-hoodie$/);
    await expect(marker.locator("[aria-current=location]")).toHaveAttribute(
      "href",
      "#chapter-mind-04-psychedelic-hoodie",
    );
    await expect(marker).toContainText("04 / 05");
    await expect(marker).toBeInViewport();
  });

  test("the lineup: pick, step, swipe on a phone, and open a piece in its colour", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();
    await page.goto("/looks");
    await expect(page.locator(".looks-count")).toContainText("Look 01 / 05");
    await page.getByRole("button", { name: "Next look" }).tap();
    await expect(page).toHaveURL(/\/looks\/mind-02-psychedelic-hoodie$/);
    // Swipe once the row itself has glided to the second look and stopped.
    let last = 0;
    await expect
      .poll(async () => {
        const left = await page
          .locator(".looks-row")
          .evaluate((row) => row.scrollLeft);
        const still = left > 0 && left === last;
        last = left;
        return still;
      })
      .toBe(true);
    await page
      .locator(".looks-row")
      .evaluate((row) => row.scrollBy({ left: row.clientWidth * 0.64 }));
    await expect(page).toHaveURL(/\/looks\/mind-03-psychedelic-hoodie$/);
    await expect(page.locator(".looks-count")).toContainText("Look 03 / 05");
    await page.locator(".looks-colours input[value='White']").check();
    await page.getByRole("link", { name: "View Unfinished Evolution" }).tap();
    await expect(page).toHaveURL(/\/shop\/mind-03-psychedelic-hoodie$/);
    await expect(page.locator(".opt legend").first()).toContainText("White");
    await page.goBack();
    await expect(page).toHaveURL(/\/looks\/mind-03-psychedelic-hoodie$/);
    await context.close();
  });
});

test.describe("touch polish", () => {
  test("on a touch phone every standalone control is at least 44 px", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 375, height: 812 },
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();
    // Put a piece in the cart so the quantity and Remove controls render.
    await page.goto("/shop/mind-01-psychedelic-hoodie");
    await page.locator(".opt-sizes label").first().click();
    await page.getByRole("button", { name: "Add to cart" }).first().click();
    for (const path of [
      "/",
      "/shop/mind-01-psychedelic-hoodie",
      "/cart",
      "/looks",
    ]) {
      await page.goto(path);
      await page.locator("main h1").first().waitFor();
      const small = await page.evaluate(() => {
        const out: string[] = [];
        const controls = document.querySelectorAll<HTMLElement>(
          "a[href], button, select, textarea, input:not([type=hidden]):not([type=radio]):not([type=checkbox]), label.colour",
        );
        for (const el of controls) {
          if (el.tagName === "A" && el.closest("p")) continue; // links inside running text
          if (el.closest(".ch-index")) continue; // chapter dots: 30 px wide by design on phones
          const box = el.getBoundingClientRect();
          if (
            !box.width ||
            !box.height ||
            getComputedStyle(el).visibility === "hidden"
          )
            continue;
          // A hit area may be grown by an invisible ::after or by the hidden radio inside.
          let width = box.width;
          let height = box.height;
          const after = getComputedStyle(el, "::after");
          const insets = [after.top, after.right, after.bottom, after.left].map(
            (v) => parseFloat(v) || 0,
          );
          // Only an ::after that reaches outward is a grown hit area (not, say, an underline).
          if (
            after.content !== "none" &&
            after.position === "absolute" &&
            insets.every((v) => v <= 0)
          ) {
            width -= insets[1] + insets[3];
            height -= insets[0] + insets[2];
          }
          const radio = el
            .querySelector("input[type=radio]")
            ?.getBoundingClientRect();
          if (radio) {
            width = Math.max(width, radio.width);
            height = Math.max(height, radio.height);
          }
          if (width < 43.5 || height < 43.5)
            out.push(
              `${el.tagName} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim()}" ${Math.round(width)}x${Math.round(height)}`,
            );
        }
        return out;
      });
      expect(small, path).toEqual([]);
    }
    await context.close();
  });

  test("hover styles do not stick after a tap", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 375, height: 812 },
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();
    await page.goto("/contact");
    const send = page.getByRole("button", { name: "Send message" });
    const before = await send.evaluate(
      (el) => getComputedStyle(el).backgroundColor,
    );
    await send.tap();
    expect(
      await send.evaluate((el) => getComputedStyle(el).backgroundColor),
    ).toBe(before);
    await context.close();
  });
});

test.describe("motion: opening, page changes, scrolling", () => {
  test("the intro plays once per visit, never blocks a click, and clears itself", async ({
    page,
  }) => {
    await page.goto("/", { waitUntil: "commit" });
    const intro = page.locator("#crew-intro");
    await expect(intro).toBeAttached();
    await expect(page.locator("html")).not.toHaveClass(/no-intro/);
    // Clicks go straight through to the page while it plays.
    await page.getByRole("link", { name: /^SHOP/ }).click();
    await expect(page).toHaveURL(/\/shop$/);
    await expect(intro).toHaveCount(0, { timeout: 3000 });
    // Same visit, fresh load: no intro.
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/no-intro/);
    await expect(page.locator("#crew-intro")).toBeHidden();
  });

  test("a page change drops the curtain, shows the loading star on a slow load, then lifts", async ({
    page,
  }) => {
    await page.goto("/");
    await page
      .locator("#crew-intro")
      .waitFor({ state: "detached", timeout: 4000 });
    // Hold back the About page's code so the wait is long enough to notice.
    await page.route(/\/src\/crew\/pages\/About\.tsx/, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 900));
      await route.continue();
    });
    const curtain = page.locator(".curtain");
    await page.getByRole("link", { name: "ABOUT US" }).first().click();
    await expect(curtain).toHaveAttribute("data-state", "cover");
    await expect(curtain).toHaveAttribute("data-loading", "");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({
      timeout: 5000,
    });
    await expect(curtain).toHaveAttribute("data-state", "idle", {
      timeout: 3000,
    });
    // The header never left, and already marks where you are.
    await expect(
      page.getByRole("link", { name: "ABOUT US" }).first(),
    ).toHaveAttribute("aria-current", "page");
  });

  test("content below the fold rises in as it is reached; nothing on screen is hidden", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(
      page.locator('[data-reveal="pending"]').first(),
    ).toBeAttached();
    const onScreenHidden = await page.evaluate(
      () =>
        [
          ...document.querySelectorAll<HTMLElement>('[data-reveal="pending"]'),
        ].filter(
          (element) => element.getBoundingClientRect().top < window.innerHeight,
        ).length,
    );
    expect(onScreenHidden).toBe(0);
    const below = page
      .locator(VOYAGE ? ".story-inner" : ".chapter-art")
      .first();
    if (!VOYAGE)
      await expect(page.locator(".chapter-art").nth(1)).toHaveAttribute(
        "data-reveal",
        "pending",
      );
    await below.scrollIntoViewIfNeeded();
    await expect(below).toBeVisible();
    await expect(below).toHaveCSS("opacity", "1");
  });

  test("with reduced motion: no intro, no curtain, nothing hidden", async ({
    browser,
  }) => {
    const context = await browser.newContext({ reducedMotion: "reduce" });
    const page = await context.newPage();
    await page.goto("/");
    await expect(page.locator("#crew-intro")).toBeHidden();
    await page.getByRole("link", { name: /^SHOP/ }).click();
    await expect(page).toHaveURL(/\/shop$/);
    await expect(page.locator(".curtain")).toBeHidden();
    await page.goto("/");
    await expect(
      page.locator(VOYAGE ? ".voyage" : ".chapter-art").first(),
    ).toBeAttached();
    expect(await page.locator('[data-reveal="pending"]').count()).toBe(0);
    await context.close();
  });
});

test.describe("the black hole flight", () => {
  test.skip(!VOYAGE, "The flight is off.");

  /** Scroll so the flight sits at `progress` (0..1) and let it glide there. */
  async function flyTo(
    page: import("@playwright/test").Page,
    progress: number,
  ) {
    await page.evaluate((p) => {
      const voyage = document.getElementById("voyage")!;
      const top = voyage.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({
        top: top + (voyage.offsetHeight - innerHeight) * p,
        behavior: "instant",
      });
    }, progress);
  }

  test("each stop speaks for its piece; the plate is the product only", async ({
    page,
  }) => {
    await page.goto("/");
    const voyage = page.locator("#voyage");
    await expect(voyage).toHaveAttribute("data-live", "");
    const titles = voyage.locator(".voyage-caption h3");
    await expect(titles.first()).toHaveText("The Hourglass");
    await expect(voyage.locator(".voyage-caption p").first()).toHaveText(
      "Five minutes in my head, five hours outside.",
    );
    await expect(titles.last()).toHaveText("The event horizon");
    expect(
      await voyage.locator(".voyage-plate-text, .voyage-plate-world").count(),
    ).toBe(0);
  });

  test("through the horizon into the piece, in the colour chosen on its plate", async ({
    page,
  }) => {
    await page.goto("/");
    const voyage = page.locator("#voyage");
    await expect(voyage).toHaveAttribute("data-live", "");
    // Stop three: Unfinished Evolution is out of the hole. Choose Petrol Blue.
    await flyTo(page, 0.44);
    const plate = voyage.locator(".voyage-plate").nth(2);
    await expect(plate).toHaveCSS("pointer-events", "auto", { timeout: 8000 });
    await plate.locator("label", { hasText: "Petrol Blue" }).click();
    // The horizon: five ways through, one per world.
    await flyTo(page, 0.92);
    const horizon = voyage.locator(".voyage-caption--horizon");
    await expect(horizon).toBeVisible({ timeout: 8000 });
    await expect(horizon.locator(".voyage-fall").getByRole("link")).toHaveCount(
      5,
    );
    await horizon.getByRole("link", { name: "Unfinished Evolution" }).click();
    await expect(page).toHaveURL(/\/shop\/mind-03-psychedelic-hoodie$/);
    await expect(
      page.locator(".buy").getByRole("radio", { name: "Petrol Blue" }),
    ).toBeChecked();
  });

  test("a piece counts as seen once it has fully come out, and stays seen", async ({
    page,
  }) => {
    await page.goto("/");
    const voyage = page.locator("#voyage");
    await expect(voyage).toHaveAttribute("data-live", "");
    const first = voyage.locator(".voyage-rail a").first();
    await expect(first).not.toHaveAttribute("data-seen", "");
    await flyTo(page, 0.1);
    await expect(first).toHaveAttribute("data-seen", "", { timeout: 8000 });
    await expect(first).toContainText("(seen)");
    await page.reload();
    await expect(voyage.locator(".voyage-rail a").first()).toHaveAttribute(
      "data-seen",
      "",
    );
  });

  test("save your horizon makes a poster of the chosen piece", async ({
    page,
  }) => {
    await page.goto("/");
    const voyage = page.locator("#voyage");
    await expect(voyage).toHaveAttribute("data-live", "");
    await flyTo(page, 0.92);
    const save = voyage.getByRole("button", { name: "Save your horizon" });
    await expect(save).toBeVisible({ timeout: 8000 });
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      save.click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^crew-horizon-.+\.jpg$/);
  });

  test("reduced motion gets one still frame, not the flight", async ({
    browser,
  }) => {
    const context = await browser.newContext({ reducedMotion: "reduce" });
    const page = await context.newPage();
    await page.goto("/");
    const voyage = page.locator("#voyage");
    await expect(voyage).toHaveAttribute("data-mode", "still");
    await expect(voyage).not.toHaveAttribute("data-live", "");
    await expect(
      voyage.locator(".voyage-lite-still img").first(),
    ).toBeVisible();
    await context.close();
  });

  test("a small phone flies on the lighter live view, or stills without WebGL", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 393, height: 851 },
      hasTouch: true,
      isMobile: true,
    });
    await context.addInitScript(() =>
      Object.defineProperty(Navigator.prototype, "deviceMemory", {
        get: () => 2,
      }),
    );
    const page = await context.newPage();
    await page.goto("/");
    const voyage = page.locator("#voyage");
    await expect(voyage).toHaveAttribute("data-live", "");
    await page.waitForTimeout(2500);
    // Hardware WebGL (old Android phones included) draws the live flight in
    // the lighter shader; a software renderer keeps the rendered stills.
    const mode = await voyage.getAttribute("data-mode");
    expect(["webgl", "lite"]).toContain(mode);
    if (mode === "webgl") {
      await expect(voyage).toHaveAttribute("data-quality", "lite");
      await expect(voyage.locator("canvas.voyage-canvas")).toHaveCSS(
        "display",
        "block",
      );
    } else {
      await expect(
        voyage.locator(".voyage-lite-still img").first(),
      ).toHaveJSProperty("complete", true);
    }
    await context.close();
  });

  test("sound is off until asked for, and the rail can turn it on and off", async ({
    page,
  }) => {
    await page.goto("/");
    const sound = page
      .locator("#voyage")
      .getByRole("button", { name: "Sound" });
    await expect(sound).toHaveAttribute("aria-pressed", "false");
    await sound.click();
    await expect(sound).toHaveAttribute("aria-pressed", "true");
    await sound.click();
    await expect(sound).toHaveAttribute("aria-pressed", "false");
  });
});

import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";
import { App } from "./App";
import { FEATURES } from "../config/features";
import { Header } from "../crew/shell/Header";
import { useAuthStore } from "../state/authStore";
import { useCommerceStore } from "../state/commerceStore";

function Where() {
  const location = useLocation();
  return (
    <output data-testid="where">{location.pathname + location.search}</output>
  );
}

function renderApp(path: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <App />
        <Where />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  useCommerceStore.getState().clearCart();
  useAuthStore.setState({ accessToken: null, user: null, initialized: false });
});

describe("CREW 2.0 shell", () => {
  it("has the agreed navigation: four pages left, account and cart right", async () => {
    renderApp("/");
    const nav = await screen.findByRole("navigation", { name: "Primary" });
    // The piece count beside SHOP is decorative (aria-hidden), so drop it.
    expect(
      within(nav)
        .getAllByRole("link")
        .map((link) => link.textContent?.replace(/\d+$/, "")),
    ).toEqual(["HOME", "SHOP", "ABOUT US", "CONTACT US"]);
    expect(screen.getByRole("link", { name: "LOG IN" })).toHaveAttribute(
      "href",
      "/login",
    );
    expect(
      screen.getByRole("button", { name: /^Cart, 0 pieces$/ }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/find stores/i)).not.toBeInTheDocument();
  });

  it("says what CREW is and shows all five pieces on the first screen", async () => {
    renderApp("/");
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Psychedelic Minds",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/CREW psychedelic streetwear, Drop 02/),
    ).toBeInTheDocument();
    const orbit = screen.getByRole("list", { name: "The five pieces" });
    expect(within(orbit).getAllByRole("link")).toHaveLength(5);
    expect(
      screen.getAllByRole("link", { name: "Shop the collection" })[0],
    ).toHaveAttribute("href", "/shop");
  });

  it("shows a real not-found page for unknown paths", async () => {
    renderApp("/no-such-page");
    expect(
      await screen.findByRole("heading", { name: /fell into the black hole/i }),
    ).toBeInTheDocument();
  });
});

describe("navbar account state", () => {
  const account = () =>
    screen
      .getByRole("navigation", { name: "Primary" })
      .parentElement!.querySelector(".hd-account")!;

  it("says LOG IN when signed out, ACCOUNT once signed in, and LOG IN again after logging out", async () => {
    const user = userEvent.setup();
    renderApp("/login");
    await waitFor(() => expect(account()).toHaveTextContent(/^LOG IN$/));
    expect(account()).toHaveAttribute("href", "/login");

    await user.type(
      await screen.findByLabelText("Email", {}, { timeout: 4000 }),
      "preview@example.com",
    );
    await user.type(screen.getByLabelText("Password"), "preview-pass-123");
    await user.click(screen.getByRole("button", { name: "Log in" }));
    await waitFor(() =>
      expect(screen.getByTestId("where")).toHaveTextContent("/account"),
    );
    await waitFor(() => expect(account()).toHaveTextContent(/^ACCOUNT$/));
    expect(account()).toHaveAttribute("href", "/account");

    await user.click(await screen.findByRole("button", { name: "Log out" }));
    await waitFor(() => expect(account()).toHaveTextContent(/^LOG IN$/));
  });

  it("restores ACCOUNT after a page refresh", async () => {
    window.localStorage.setItem(
      "crewww-demo-session",
      JSON.stringify({ email: "back@example.com", previewOnly: true }),
    );
    renderApp("/");
    await waitFor(() => expect(account()).toHaveTextContent(/^ACCOUNT$/));
    expect(account()).toHaveAttribute("href", "/account");
  });

  it("does not show either label until the session is known", () => {
    useAuthStore.setState({ initialized: false });
    const { unmount } = render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <Header overlay={false} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(document.querySelector(".hd-account")).toHaveAttribute(
      "data-pending",
    );
    unmount();
    useAuthStore.setState({ initialized: true });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <Header overlay={false} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(document.querySelector(".hd-account")).not.toHaveAttribute(
      "data-pending",
    );
  });
});

describe("legacy addresses", () => {
  it.each([
    [
      "/products/mind-01-psychedelic-hoodie",
      "/shop/mind-01-psychedelic-hoodie",
    ],
    ["/v2/shop?q=scroll", "/shop?q=scroll"],
    ["/find-stores", "/contact"],
    ["/wishlist", "/saved"],
    [
      "/v2/auth/callback?status=error&reason=access_denied",
      "/auth/callback?status=error&reason=access_denied",
    ],
  ])("%s redirects to %s", async (from, to) => {
    renderApp(from);
    await waitFor(() =>
      expect(screen.getByTestId("where")).toHaveTextContent(to),
    );
  });
});

describe("shop", () => {
  it("filters from the URL and offers a way out of an empty result", async () => {
    renderApp("/shop?q=zzzz-nothing");
    expect(
      await screen.findByRole(
        "heading",
        { name: /Nothing matches/ },
        { timeout: 4000 },
      ),
    ).toBeInTheDocument();
    // The active search shows as a removable token.
    expect(
      screen.getByRole("list", { name: "Active filters" }),
    ).toHaveTextContent("zzzz-nothing");
    await userEvent.click(
      screen.getByRole("button", { name: "Show every piece" }),
    );
    await waitFor(() =>
      expect(screen.getByTestId("where")).toHaveTextContent(/^\/shop$/),
    );
  });

  it("gives every piece in the unfiltered shop its own feature plate, alternating sides", async () => {
    renderApp("/shop");
    await screen.findAllByRole(
      "article",
      { name: /Hoodie/ },
      { timeout: 4000 },
    );
    const plates = [...document.querySelectorAll(".feature")];
    expect(plates).toHaveLength(5);
    expect(
      plates.map((plate) => plate.classList.contains("feature--flip")),
    ).toEqual([false, true, false, true, false]);
    // Each plate carries the name, price and a link to the piece.
    for (const plate of plates) {
      expect(plate.querySelector(".feature-title a")).not.toBeNull();
      expect(plate.querySelector(".feature-price")).not.toBeNull();
      expect(plate.querySelector(".feature-cta")).toHaveAttribute(
        "href",
        expect.stringMatching(/^\/shop\//),
      );
    }
    expect(document.querySelectorAll(".card")).toHaveLength(0);
    expect(document.querySelector(".shop-total")).toHaveTextContent("5 pieces");
  });

  it("keeps the filter panel closed until asked, and opens it for a shared filtered link", async () => {
    const user = userEvent.setup();
    const first = renderApp("/shop");
    const toggle = await screen.findByRole(
      "button",
      { name: /^Filter/ },
      { timeout: 4000 },
    );
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    await user.click(screen.getByRole("button", { name: "Black" }));
    await waitFor(() =>
      expect(screen.getByTestId("where")).toHaveTextContent("colour=Black"),
    );
    // Filtering switches to the even grid: no featured plate.
    await waitFor(() => expect(document.querySelector(".feature")).toBeNull());
    expect(
      screen.getByRole("button", { name: /Filter.*1 active/ }),
    ).toBeInTheDocument();
    first.unmount();

    renderApp("/shop?size=L&stock=1");
    expect(
      await screen.findByRole(
        "button",
        { name: /Filter.*2 active/ },
        { timeout: 4000 },
      ),
    ).toHaveAttribute("aria-expanded", "true");
    await user.click(screen.getByRole("button", { name: "Clear all" }));
    await waitFor(() =>
      expect(screen.getByTestId("where")).toHaveTextContent(/^\/shop$/),
    );
  });
});

describe("product page and cart", () => {
  it("never preselects a size and adds the chosen variant", async () => {
    const user = userEvent.setup();
    renderApp("/shop/mind-02-psychedelic-hoodie");
    const add = await screen.findByRole(
      "button",
      { name: "Add to cart" },
      { timeout: 4000 },
    );
    const sizes = screen
      .getAllByRole("radio")
      .filter((input) => (input as HTMLInputElement).name === "size");
    expect(sizes.some((input) => (input as HTMLInputElement).checked)).toBe(
      false,
    );

    await user.click(add);
    expect(await screen.findByRole("alert")).toHaveTextContent("Choose a size");
    expect(useCommerceStore.getState().cartLines).toHaveLength(0);

    const medium = sizes.find(
      (input) =>
        (input as HTMLInputElement).value === "M" &&
        !(input as HTMLInputElement).disabled,
    )!;
    await user.click(medium);
    await user.click(add);
    expect(useCommerceStore.getState().cartLines).toMatchObject([
      { size: "M", quantity: 1 },
    ]);
    expect(
      await screen.findByRole("dialog", { name: "Cart" }),
    ).toBeInTheDocument();
  });
});

describe("product page pass", () => {
  it("lists sizes smallest first, whatever order the catalogue uses", async () => {
    renderApp("/shop/mind-02-psychedelic-hoodie");
    await screen.findByRole(
      "button",
      { name: "Add to cart" },
      { timeout: 4000 },
    );
    const sizes = screen
      .getAllByRole("radio")
      .filter((input) => (input as HTMLInputElement).name === "size")
      .map((input) => (input as HTMLInputElement).value);
    const order = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "XXXL"];
    expect(sizes.length).toBeGreaterThan(1);
    expect(sizes).toEqual(
      [...sizes].sort((a, b) => order.indexOf(a) - order.indexOf(b)),
    );
  });

  it("opens any image full screen, steps with the arrow keys and zooms on click", async () => {
    const user = userEvent.setup();
    renderApp("/shop/mind-02-psychedelic-hoodie");
    const shots = await screen.findAllByRole(
      "button",
      { name: /^View larger:/ },
      { timeout: 4000 },
    );
    expect(shots.length).toBeGreaterThan(1);
    await user.click(shots[1]);
    const viewer = await screen.findByRole("dialog", { name: /^Images of/ });
    expect(within(viewer).getByText(`2 / ${shots.length}`)).toBeInTheDocument();
    await user.keyboard("{ArrowRight}");
    expect(
      within(viewer).getByText(`${(2 % shots.length) + 1} / ${shots.length}`),
    ).toBeInTheDocument();
    const zoom = within(viewer).getByRole("button", { name: "Zoom in" });
    await user.click(zoom);
    expect(
      within(viewer).getByRole("button", { name: "Zoom out" }),
    ).toHaveAttribute("aria-pressed", "true");
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: /^Images of/ }),
      ).not.toBeInTheDocument(),
    );
  });

  it("offers the rest of the drop in the cart, without the piece already in it", async () => {
    const user = userEvent.setup();
    renderApp("/shop/mind-02-psychedelic-hoodie");
    await user.click(
      await screen.findByRole(
        "button",
        { name: "Add to cart" },
        { timeout: 4000 },
      ),
    );
    const sizes = screen
      .getAllByRole("radio")
      .filter(
        (input) =>
          (input as HTMLInputElement).name === "size" &&
          !(input as HTMLInputElement).disabled,
      );
    await user.click(sizes[0]);
    await user.click(screen.getByRole("button", { name: "Add to cart" }));
    const drawer = await screen.findByRole("dialog", { name: "Cart" });
    const rest = within(drawer).getByRole("region", {
      name: "The rest of the drop",
    });
    const links = within(rest).getAllByRole("link");
    expect(links.length).toBeGreaterThan(0);
    expect(links.map((link) => link.getAttribute("href"))).not.toContain(
      "/shop/mind-02-psychedelic-hoodie",
    );
  });

  it("keeps the mobile buy bar out of the accessibility tree until it is needed", async () => {
    renderApp("/shop/mind-02-psychedelic-hoodie");
    await screen.findByRole(
      "button",
      { name: "Add to cart" },
      { timeout: 4000 },
    );
    expect(
      screen.queryByRole("button", { name: "Choose a size" }),
    ).not.toBeInTheDocument();
    expect(document.querySelector(".buy-bar")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
  });
});

describe("journey wayfinding", () => {
  it("shows Cart as step one of three and marks Cart current in the header", async () => {
    useCommerceStore.getState().addCartLine({
      productId: "mind-02-psychedelic-hoodie",
      size: "M",
      color: "Black",
      quantity: 1,
    });
    renderApp("/cart");
    const steps = await screen.findByRole(
      "navigation",
      { name: "Checkout progress" },
      { timeout: 4000 },
    );
    expect(within(steps).getAllByRole("listitem")).toHaveLength(3);
    expect(within(steps).getByText("Cart").closest("li")).toHaveAttribute(
      "aria-current",
      "step",
    );
    expect(document.querySelector(".hd-cart")).toHaveAttribute("data-current");
    expect(
      await screen.findByRole("region", { name: "The rest of the drop" }),
    ).toBeInTheDocument();
  });

  it("gives an empty cart something to look at", async () => {
    renderApp("/cart");
    expect(
      await screen.findByRole(
        "heading",
        { name: "Your cart is empty" },
        { timeout: 4000 },
      ),
    ).toBeInTheDocument();
    const drop = await screen.findByRole("region", { name: "The drop" });
    expect(within(drop).getAllByRole("link")).toHaveLength(5);
  });

  it("puts checkout at step two, with the total up front and a way back to the cart", async () => {
    useCommerceStore.getState().addCartLine({
      productId: "mind-02-psychedelic-hoodie",
      size: "M",
      color: "Black",
      quantity: 1,
    });
    renderApp("/checkout");
    const steps = await screen.findByRole(
      "navigation",
      { name: "Checkout progress" },
      { timeout: 4000 },
    );
    expect(within(steps).getByText("Details").closest("li")).toHaveAttribute(
      "aria-current",
      "step",
    );
    expect(within(steps).getByRole("link", { name: /Cart/ })).toHaveAttribute(
      "href",
      "/cart",
    );
    expect(screen.getByRole("link", { name: "Back to cart" })).toHaveAttribute(
      "href",
      "/cart",
    );
    expect(document.querySelector(".checkout-peek summary")).toHaveTextContent(
      /Order summary.*1 piece.*1,000/,
    );
  });

  it("marks the account item current on sign-in and register pages", async () => {
    renderApp("/register");
    await waitFor(() =>
      expect(document.querySelector(".hd-account")).toHaveAttribute(
        "aria-current",
        "page",
      ),
    );
  });
});

describe("checkout", () => {
  it("validates every required field before placing an order", async () => {
    const user = userEvent.setup();
    useCommerceStore.getState().addCartLine({
      productId: "mind-02-psychedelic-hoodie",
      size: "M",
      color: "Black",
      quantity: 1,
    });
    renderApp("/checkout");
    await user.click(
      await screen.findByRole(
        "button",
        { name: "Place order" },
        { timeout: 4000 },
      ),
    );
    expect(
      await screen.findByText("Enter your first name."),
    ).toBeInTheDocument();
    expect(screen.getByText("Choose your governorate.")).toBeInTheDocument();
    expect(screen.getByText("Choose your city or area.")).toBeInTheDocument();
    expect(
      screen.getByText("Enter a mobile number for the courier."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Mobile number")).toHaveAttribute(
      "type",
      "tel",
    );
    expect(screen.queryByText(/express/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText("First name")).toHaveFocus();
    expect(screen.getByTestId("where")).toHaveTextContent("/checkout");
    expect(screen.queryByText(/staging|demo|preview/i)).not.toBeInTheDocument();
  });
});

describe("about", () => {
  it("states only approved facts and leaves owner sections out until written", async () => {
    renderApp("/about");
    expect(
      await screen.findByRole(
        "heading",
        { level: 1, name: "CREW is psychedelic streetwear." },
        { timeout: 4000 },
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "The print is the piece" }),
    ).toBeInTheDocument();
    expect(
      screen
        .getAllByRole("listitem")
        .filter((item) => item.closest(".ab-worlds")),
    ).toHaveLength(5);
    // No invented history, founder story or production claims.
    expect(document.querySelector(".ab-owner")).toBeNull();
    expect(
      screen.queryByText(
        /founded|founder|since 20|our mission|organic|cotton/i,
      ),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Shop the collection" }),
    ).toHaveAttribute("href", "/shop");
  });
});

describe("contact", () => {
  it("asks for an order reference only for order topics and validates inline", async () => {
    const user = userEvent.setup();
    renderApp("/contact");
    const general = await screen.findByRole(
      "radio",
      { name: "Something else" },
      { timeout: 4000 },
    );
    expect(general).toBeChecked();
    expect(screen.queryByLabelText(/Order reference/)).not.toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "An order" }));
    expect(screen.getByLabelText(/Order reference/)).toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "Collaborations" }));
    expect(screen.queryByLabelText(/Order reference/)).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Send message" }));
    expect(screen.getByText("Enter your name.")).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveFocus();
    // No invented contact details.
    expect(
      screen.queryByText(/@crew|\+20|whatsapp|within \d+ (hours|days)/i),
    ).not.toBeInTheDocument();
  });

  it("sends from the message box with Ctrl+Enter", async () => {
    const user = userEvent.setup();
    renderApp("/contact");
    const message = await screen.findByLabelText(
      "Message",
      {},
      { timeout: 4000 },
    );
    await user.type(message, "Hello there, a question.");
    await user.keyboard("{Control>}{Enter}{/Control}");
    // The form was submitted: validation ran and moved focus to the first gap.
    expect(await screen.findByText("Enter your name.")).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveFocus();
    expect(message).toHaveValue("Hello there, a question.");
  });
});

describe("alive pass", () => {
  it("counts what is behind SHOP and CART without changing their names", async () => {
    renderApp("/");
    const nav = await screen.findByRole("navigation", { name: "Primary" });
    const shop = within(nav).getByRole("link", { name: "SHOP" });
    await waitFor(
      () => expect(shop.querySelector(".hd-tally")).toHaveTextContent("05"),
      { timeout: 4000 },
    );
    expect(shop.querySelector(".hd-tally")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    expect(document.querySelector(".hd-count")).toHaveTextContent("00");
    expect(
      screen.getByRole("button", { name: /^Cart, 0 pieces$/ }),
    ).toBeInTheDocument();
  });

  it("puts the price in the add button, keeping its name", async () => {
    renderApp("/shop/mind-02-psychedelic-hoodie");
    const add = await screen.findByRole(
      "button",
      { name: "Add to cart" },
      { timeout: 4000 },
    );
    expect(add).toHaveTextContent(/Add to cart.*1,000/);
  });

  it("the hero shows the five artworks as cards that open each piece, with one action", async () => {
    renderApp("/");
    const row = await screen.findByRole("list", { name: "The five pieces" });
    const links = within(row).getAllByRole("link");
    expect(links).toHaveLength(5);
    expect(links[0]).toHaveAttribute(
      "href",
      "/shop/mind-01-psychedelic-hoodie",
    );
    // Buying happens on the plates and in the shop, not on the first screen.
    expect(
      within(row).queryAllByRole("button", { name: "Add to cart" }),
    ).toHaveLength(0);
  });

  it("with the voyage on, the five come out of the black hole as plates you can buy from", async () => {
    if (!FEATURES.voyage) return;
    renderApp("/");
    const voyage = await screen.findByRole("region", { name: "Fall in" });
    // Plates stay hidden until the flight reaches their stop, so this reads
    // the markup rather than the accessibility tree.
    await waitFor(() =>
      expect(voyage.querySelectorAll(".quick-add")).toHaveLength(5),
    );
    const adds = [...voyage.querySelectorAll<HTMLButtonElement>(".quick-add")];
    expect(adds.every((button) => button.textContent === "Add to cart")).toBe(
      true,
    );
    const views = [
      ...voyage.querySelectorAll<HTMLAnchorElement>(".voyage-plate-view"),
    ];
    expect(views).toHaveLength(5);
    for (const view of views)
      expect(view.getAttribute("href")).toMatch(
        /^\/shop\/mind-0\d-psychedelic-hoodie$/,
      );
    // The chapters section is not on the page: the pieces live in the hole.
    expect(
      screen.queryByRole("navigation", { name: "Chapters" }),
    ).not.toBeInTheDocument();
    // Adding without a size asks for one instead.
    fireEvent.click(adds[0]!);
    expect(voyage.querySelector("[role=alert]")).toHaveTextContent(
      "Choose a size first.",
    );
  });

  it.skipIf(FEATURES.voyage)(
    "tells you which of the five chapters you are reading",
    async () => {
      renderApp("/");
      const chapters = await screen.findByRole("navigation", {
        name: "Chapters",
      });
      const links = within(chapters).getAllByRole("link");
      expect(links).toHaveLength(5);
      expect(links[0]).toHaveAttribute(
        "href",
        "#chapter-mind-01-psychedelic-hoodie",
      );
      expect(links[0]).toHaveAttribute("aria-current", "location");
      expect(chapters).toHaveTextContent(/01 \/ 05/);
      expect(
        document.getElementById("chapter-mind-01-psychedelic-hoodie"),
      ).toBeInTheDocument();
    },
  );

  it("steps through the lineup with its own address, and keeps SHOP current", async () => {
    const user = userEvent.setup();
    renderApp("/looks/mind-03-psychedelic-hoodie");
    const row = await screen.findByRole(
      "list",
      { name: "Looks" },
      { timeout: 4000 },
    );
    expect(document.querySelector(".looks-count")).toHaveTextContent(
      "Look 03 / 05",
    );
    const nav = screen.getByRole("navigation", { name: "Primary" });
    expect(within(nav).getByRole("link", { name: "SHOP" })).toHaveAttribute(
      "aria-current",
      "page",
    );

    const buttons = within(row).getAllByRole("button");
    expect(buttons[2]).toHaveAttribute("aria-current", "true");
    await user.click(buttons[4]);
    expect(screen.getByTestId("where")).toHaveTextContent(
      "/looks/mind-05-psychedelic-hoodie",
    );

    buttons[4].focus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByTestId("where")).toHaveTextContent(
      "/looks/mind-01-psychedelic-hoodie",
    );
    expect(document.activeElement).toBe(buttons[0]);
    expect(
      screen.getByRole("link", { name: /^View Time Doesn't Exist Here$/ }),
    ).toHaveAttribute("href", "/shop/mind-01-psychedelic-hoodie");
  });

  it("sends an unknown look back to the lineup", async () => {
    renderApp("/looks/not-a-piece");
    await waitFor(() =>
      expect(screen.getByTestId("where")).toHaveTextContent(/^\/looks$/),
    );
  });
});

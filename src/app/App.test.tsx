import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";
import { App } from "./App";
import { useCommerceStore } from "../state/commerceStore";

function Where() {
  const location = useLocation();
  return <output data-testid="where">{location.pathname + location.search}</output>;
}

function renderApp(path: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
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
});

describe("CREW 2.0 shell", () => {
  it("has the agreed navigation: four pages left, account and cart right", async () => {
    renderApp("/");
    const nav = await screen.findByRole("navigation", { name: "Primary" });
    expect(within(nav).getAllByRole("link").map((link) => link.textContent)).toEqual([
      "HOME",
      "SHOP",
      "ABOUT US",
      "CONTACT US",
    ]);
    expect(screen.getByRole("link", { name: "ACCOUNT / LOG IN" })).toHaveAttribute("href", "/login");
    expect(screen.getByRole("button", { name: /^Cart, 0 items$/ })).toBeInTheDocument();
    expect(screen.queryByText(/find stores/i)).not.toBeInTheDocument();
  });

  it("says what CREW is and shows all five pieces on the first screen", async () => {
    renderApp("/");
    expect(await screen.findByRole("heading", { level: 1, name: "Psychedelic Minds" })).toBeInTheDocument();
    expect(screen.getByText(/CREW psychedelic streetwear, Drop 02/)).toBeInTheDocument();
    const orbit = screen.getByRole("list", { name: "The five pieces" });
    expect(within(orbit).getAllByRole("link")).toHaveLength(5);
    expect(screen.getAllByRole("link", { name: "Shop the collection" })[0]).toHaveAttribute("href", "/shop");
  });

  it("shows a real not-found page for unknown paths", async () => {
    renderApp("/no-such-page");
    expect(await screen.findByRole("heading", { name: /fell into the black hole/i })).toBeInTheDocument();
  });
});

describe("legacy addresses", () => {
  it.each([
    ["/products/mind-01-psychedelic-hoodie", "/shop/mind-01-psychedelic-hoodie"],
    ["/v2/shop?q=scroll", "/shop?q=scroll"],
    ["/find-stores", "/contact"],
    ["/wishlist", "/saved"],
    ["/v2/auth/callback?status=error&reason=access_denied", "/auth/callback?status=error&reason=access_denied"],
  ])("%s redirects to %s", async (from, to) => {
    renderApp(from);
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent(to));
  });
});

describe("shop", () => {
  it("filters from the URL and offers a way out of an empty result", async () => {
    renderApp("/shop?q=zzzz-nothing");
    expect(await screen.findByRole("heading", { name: /Nothing matches/ }, { timeout: 4000 })).toBeInTheDocument();
    // The active search shows as a removable token.
    expect(screen.getByRole("list", { name: "Active filters" })).toHaveTextContent("zzzz-nothing");
    await userEvent.click(screen.getByRole("button", { name: "Show every piece" }));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent(/^\/shop$/));
  });

  it("leads the unfiltered shop with one featured piece, then the rest", async () => {
    renderApp("/shop");
    const featured = await screen.findByRole("article", { name: /Hoodie/ }, { timeout: 4000 });
    expect(featured).toHaveClass("feature");
    expect(document.querySelectorAll(".plates .card")).toHaveLength(4);
    expect(document.querySelector(".shop-total")).toHaveTextContent("5 pieces");
  });

  it("keeps the filter panel closed until asked, and opens it for a shared filtered link", async () => {
    const user = userEvent.setup();
    const first = renderApp("/shop");
    const toggle = await screen.findByRole("button", { name: /^Filter/ }, { timeout: 4000 });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    await user.click(screen.getByRole("button", { name: "Black" }));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("colour=Black"));
    // Filtering switches to the even grid: no featured plate.
    await waitFor(() => expect(document.querySelector(".feature")).toBeNull());
    expect(screen.getByRole("button", { name: /Filter.*1 active/ })).toBeInTheDocument();
    first.unmount();

    renderApp("/shop?size=L&stock=1");
    expect(await screen.findByRole("button", { name: /Filter.*2 active/ }, { timeout: 4000 })).toHaveAttribute("aria-expanded", "true");
    await user.click(screen.getByRole("button", { name: "Clear all" }));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent(/^\/shop$/));
  });
});

describe("product page and cart", () => {
  it("never preselects a size and adds the chosen variant", async () => {
    const user = userEvent.setup();
    renderApp("/shop/mind-02-psychedelic-hoodie");
    const add = await screen.findByRole("button", { name: "Add to cart" }, { timeout: 4000 });
    const sizes = screen.getAllByRole("radio").filter((input) => (input as HTMLInputElement).name === "size");
    expect(sizes.some((input) => (input as HTMLInputElement).checked)).toBe(false);

    await user.click(add);
    expect(await screen.findByRole("alert")).toHaveTextContent("Choose a size");
    expect(useCommerceStore.getState().cartLines).toHaveLength(0);

    const medium = sizes.find((input) => (input as HTMLInputElement).value === "M" && !(input as HTMLInputElement).disabled)!;
    await user.click(medium);
    await user.click(add);
    expect(useCommerceStore.getState().cartLines).toMatchObject([{ size: "M", quantity: 1 }]);
    expect(await screen.findByRole("dialog", { name: "Cart" })).toBeInTheDocument();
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
    await user.click(await screen.findByRole("button", { name: "Place order" }, { timeout: 4000 }));
    expect(await screen.findByText("Enter your first name.")).toBeInTheDocument();
    expect(screen.getByText("Enter the city.")).toBeInTheDocument();
    expect(screen.getByText("Enter a phone number for the courier.")).toBeInTheDocument();
    expect(screen.getByLabelText("Phone")).toHaveAttribute("type", "tel");
    expect(screen.getByLabelText("First name")).toHaveFocus();
    expect(screen.getByTestId("where")).toHaveTextContent("/checkout");
    expect(screen.queryByText(/staging|demo|preview/i)).not.toBeInTheDocument();
  });
});

describe("about", () => {
  it("states only approved facts and leaves owner sections out until written", async () => {
    renderApp("/about");
    expect(await screen.findByRole("heading", { level: 1, name: "CREW is psychedelic streetwear." }, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "The print is the piece" })).toBeInTheDocument();
    expect(screen.getAllByRole("listitem").filter((item) => item.closest(".index"))).toHaveLength(5);
    // No invented history, founder story or production claims.
    expect(document.querySelector(".about-owner")).toBeNull();
    expect(screen.queryByText(/founded|founder|since 20|our mission|organic|cotton/i)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Shop the collection" })).toHaveAttribute("href", "/shop");
  });
});

describe("contact", () => {
  it("asks for an order reference only for order topics and validates inline", async () => {
    const user = userEvent.setup();
    renderApp("/contact");
    const general = await screen.findByRole("radio", { name: "Something else" }, { timeout: 4000 });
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
    expect(screen.queryByText(/@crew|\+20|whatsapp|within \d+ (hours|days)/i)).not.toBeInTheDocument();
  });
});

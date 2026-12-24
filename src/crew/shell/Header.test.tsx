import { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const page = async () => {
  vi.resetModules();
  const { Header } = await import("./Header");
  return (
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <Header overlay={false} />
      </MemoryRouter>
    </QueryClientProvider>
  );
};

describe("the header on a prerendered page", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it("takes over the static page when the visitor already has a cart", async () => {
    // Built with nobody's cart: "00".
    const box = document.createElement("div");
    box.innerHTML = renderToString(await page());
    document.body.append(box);
    expect(box.querySelector(".hd-count")).toHaveTextContent("00");

    localStorage.setItem(
      "crewww-bag-v1",
      JSON.stringify([
        { productId: "p1", size: "M", color: "Black", quantity: 2 },
      ]),
    );
    const thrownAway = vi.fn();
    const app = await page();
    await act(async () => {
      hydrateRoot(box, app, { onRecoverableError: thrownAway });
    });

    expect(thrownAway).not.toHaveBeenCalled();
    expect(box.querySelector(".hd-count")).toHaveTextContent("02");
    // Nothing was added just now, so the count doesn't jump.
    expect(box.querySelector(".hd-count")).not.toHaveAttribute("data-bump");
    box.remove();
  });
});

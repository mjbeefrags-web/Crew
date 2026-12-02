import { render, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, beforeEach } from "vitest";
import { App } from "./App";

function renderApp(path: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function pageViews(): unknown[] {
  try {
    const parsed: unknown = JSON.parse(
      window.localStorage.getItem("crewww-insights") ?? "[]",
    );
    return Array.isArray(parsed)
      ? parsed.filter((e) => (e as { type?: string }).type === "page_view")
      : [];
  } catch {
    return [];
  }
}

describe("analytics initialization", () => {
  beforeEach(() => window.localStorage.clear());

  it("emits exactly one page_view on initial navigation (no duplicate ExperienceLayer)", async () => {
    renderApp("/");
    await waitFor(() => expect(pageViews().length).toBeGreaterThan(0));
    // Give any second mounted layer a chance to also fire.
    await new Promise((r) => setTimeout(r, 50));
    expect(pageViews().length).toBe(1);
  });
});

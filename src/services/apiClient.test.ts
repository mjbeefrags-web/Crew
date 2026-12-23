import { afterEach, describe, expect, it, vi } from "vitest";

import { useAuthStore } from "../state/authStore";
import { apiRequest } from "./apiClient";
import { unreachable } from "./backupCatalog";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("apiRequest error details", () => {
  it("surfaces the first FastAPI validation message", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 422,
      json: async () => ({
        detail: [
          {
            loc: ["body", "product_id"],
            msg: "Input should be a valid UUID",
            type: "uuid_parsing",
          },
        ],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      apiRequest("/api/v1/cart/items", {
        method: "POST",
        body: JSON.stringify({ product_id: "bad-id" }),
      }),
    ).rejects.toMatchObject({
      status: 422,
      message: "Input should be a valid UUID",
    });
  });

  it("uses the structured API message when available", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      json: async () => ({
        detail: {
          code: "variant_unavailable",
          message: "That size and color are not available.",
        },
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(apiRequest("/api/v1/cart/items")).rejects.toMatchObject({
      status: 404,
      code: "variant_unavailable",
      message: "That size and color are not available.",
    });
  });
});

describe("when the shop doesn't answer", () => {
  it("says so in words a shopper can use, and counts as down", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new TypeError("Failed to fetch")),
    );
    const error: unknown = await apiRequest("/api/v1/products").catch(
      (cause: unknown) => cause,
    );
    expect(error).toMatchObject({ status: 0, code: "offline" });
    expect((error as Error).message).toMatch(/couldn’t reach the shop/);
    expect(unreachable(error)).toBe(true);
  });

  it("leaves a cancelled request alone", async () => {
    const stopped = new DOMException("stopped", "AbortError");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(stopped));
    await expect(apiRequest("/api/v1/products")).rejects.toBe(stopped);
  });
});

it("carries the figures of a price change", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: false,
      status: 409,
      json: async () => ({
        detail: { code: "price_changed", message: "New", total_minor: 125000 },
      }),
    }),
  );
  await expect(apiRequest("/api/v1/checkout")).rejects.toMatchObject({
    code: "price_changed",
    detail: { total_minor: 125000 },
  });
});

describe("an expired sign-in", () => {
  const answer = (status: number, body: unknown = {}) => ({
    ok: status < 400,
    status,
    json: async () => body,
  });
  const user = {
    id: "1",
    email: "a@example.com",
    first_name: "A",
    last_name: "B",
    role: "customer",
    is_active: true,
  };

  it("is renewed, and the same request goes again", async () => {
    useAuthStore.setState({ accessToken: "old", user });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(answer(401))
      .mockResolvedValueOnce(answer(200, { access_token: "new", user }))
      .mockResolvedValueOnce(answer(200, { id: "order" }));
    vi.stubGlobal("fetch", fetchMock);
    await apiRequest("/api/v1/checkout", {
      method: "POST",
      headers: { "Idempotency-Key": "same" },
    });
    const [first, , last] = fetchMock.mock.calls as [string, RequestInit][];
    const header = (call: [string, RequestInit], name: string) =>
      (call[1].headers as Headers).get(name);
    expect(header(first!, "Idempotency-Key")).toBe("same");
    expect(header(last!, "Idempotency-Key")).toBe("same");
    expect(header(last!, "Authorization")).toBe("Bearer new");
  });

  it("goes on as a guest when it can't be renewed", async () => {
    useAuthStore.setState({ accessToken: "old", user });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(answer(401))
      .mockResolvedValueOnce(answer(401))
      .mockResolvedValueOnce(answer(200, { items: [] }));
    vi.stubGlobal("fetch", fetchMock);
    await apiRequest("/api/v1/cart");
    const last = fetchMock.mock.calls[2] as [string, RequestInit];
    expect((last[1].headers as Headers).get("Authorization")).toBeNull();
    expect(useAuthStore.getState().user).toBeNull();
  });
});

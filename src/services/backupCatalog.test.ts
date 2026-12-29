import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

const snapshot = {
  takenAt: "2026-12-11T10:00:00.000Z",
  items: [{ id: "1", slug: "mind-01" }],
};

async function fresh(answer: unknown) {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue({ ok: answer !== null, json: async () => answer }),
  );
  const { ApiError } = await import("./apiClient");
  return { ...(await import("./backupCatalog")), ApiError };
}

describe("the shop's backup copy", () => {
  it("answers from the snapshot when the API is down, and says so", async () => {
    const backup = await fresh(snapshot);
    const items = await backup.fromBackup(
      new TypeError("Failed to fetch"),
      (all) => all,
    );
    expect(items).toEqual(snapshot.items);
    expect(backup.useBackup.getState().since).toBe(snapshot.takenAt);
    backup.backOnline();
    expect(backup.useBackup.getState().since).toBeNull();
  });

  it("treats server errors as down, but not a normal 404 or 422", async () => {
    const backup = await fresh(snapshot);
    const { ApiError } = backup;
    expect(backup.unreachable(new ApiError("x", 503))).toBe(true);
    // Cloudflare, over its daily number of requests.
    expect(backup.unreachable(new ApiError("x", 429))).toBe(true);
    expect(backup.unreachable(new ApiError("x", 404))).toBe(false);
    const notFound = new ApiError("Not found", 404);
    await expect(backup.fromBackup(notFound, (all) => all)).rejects.toBe(
      notFound,
    );
    expect(backup.useBackup.getState().since).toBeNull();
  });

  it("rethrows the real error when there is no snapshot", async () => {
    const backup = await fresh(null);
    const down = new TypeError("Failed to fetch");
    await expect(backup.fromBackup(down, (all) => all)).rejects.toBe(down);
  });
});

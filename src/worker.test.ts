import { afterEach, describe, expect, it, vi } from "vitest";
// @ts-expect-error the Worker is plain JavaScript
import worker from "../worker/index.js";
// @ts-expect-error the Worker is plain JavaScript
import { announcement, checkShop, Watch } from "../worker/watch.js";

const up = { ok: true, detail: "HTTP 200" };
const down = { ok: false, detail: "HTTP 503" };
const page = () => new Response('<div id="root"></div>');

function shop(apiReady: () => boolean, discord = vi.fn(async () => true)) {
  vi.stubGlobal("fetch", async (url: URL | string, init?: RequestInit) => {
    if (String(url).includes("discord")) {
      const ok = await discord();
      void init;
      return new Response(null, { status: ok ? 204 : 500 });
    }
    return Response.json({ status: apiReady() ? "ready" : "degraded" });
  });
  return discord;
}
afterEach(() => vi.unstubAllGlobals());

describe("the storefront Worker", () => {
  it("sends an old drop link to the piece it names, and serves the rest", async () => {
    const env = { ASSETS: { fetch: async () => new Response("page") } };
    const open = (path: string) =>
      worker.fetch(new Request(`https://crew.test${path}`), env);
    const piece = await open(
      "/drops/psychedelic-minds?entered=1&piece=mind-02&colour=Deep+Red",
    );
    expect(piece.status).toBe(301);
    expect(piece.headers.get("Location")).toBe(
      "https://crew.test/shop/mind-02-psychedelic-hoodie?colour=Deep+Red",
    );
    expect(await (await open("/drops/psychedelic-minds")).text()).toBe("page");
    expect(await (await open("/drops/x?piece=//evil")).text()).toBe("page");
  });
});

describe("the watch", () => {
  it("retries before it calls the shop down", async () => {
    let calls = 0;
    shop(() => ++calls >= 3);
    const env = { ASSETS: { fetch: page }, API_ORIGIN: "https://api.test" };
    expect((await checkShop(env, async () => {})).ok).toBe(true);
    shop(() => false);
    const result = await checkShop(env, async () => {});
    expect(result.ok).toBe(false);
    expect(result.site.ok).toBe(true);
  });

  it("speaks once when the shop goes down and once when it is back", () => {
    const bad = { ok: false, site: up, api: down };
    const good = { ok: true, site: up, api: up };
    expect(announcement(undefined, good, 0)).toBeNull();
    expect(announcement(true, bad, 0)).toMatch(/DOWN.*HTTP 503/);
    expect(announcement(false, bad, 0)).toBeNull();
    expect(announcement(false, good, Date.now() - 600000)).toMatch(/10 min/);
  });

  it("tries a message again when Discord did not take it", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    const kept = new Map<string, unknown>([
      ["last", { ok: false, since: 0, told: false }],
    ]);
    const storage = {
      get: async (key: string) => kept.get(key),
      put: async (key: string, value: unknown) => void kept.set(key, value),
    };
    const answers = [false, true];
    const discord = shop(
      () => true,
      vi.fn(async () => answers.shift() ?? true),
    );
    const watch = new Watch(
      { storage },
      {
        ASSETS: { fetch: page },
        API_ORIGIN: "https://api.test",
        DISCORD_WEBHOOK_URL: "https://discord.test/hook",
      },
    );
    for (let run = 0; run < 3; run += 1) await watch.check();
    vi.useRealTimers();
    expect(discord).toHaveBeenCalledTimes(2);
    expect(kept.get("last")).toMatchObject({ ok: true, told: true });
  });
});

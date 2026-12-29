import { afterEach, describe, expect, it, vi } from "vitest";
// @ts-expect-error the Worker is plain JavaScript
import worker from "../worker/index.js";
import {
  announcement,
  asksDatabase,
  checkShop,
  Watch,
  // @ts-expect-error the Worker is plain JavaScript
} from "../worker/watch.js";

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
    const good = String(url).endsWith("/api/health") ? "healthy" : "ready";
    return Response.json({ status: apiReady() ? good : "degraded" });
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

describe("the storefront Worker and the API", () => {
  const env = { API_ORIGIN: "https://api.test" };
  const products = "https://crew.test/api/v1/products?page=1";
  const piece = (headers = {}) => new Response('{"items":[]}', { headers });
  const later: Promise<unknown>[] = [];
  const ctx = { waitUntil: (work: Promise<unknown>) => void later.push(work) };
  function edge(answer: () => Response | Promise<Response>) {
    const kept = new Map<string, Response>();
    vi.stubGlobal("caches", {
      default: {
        match: async (key: Request) => kept.get(key.url)?.clone(),
        put: async (key: Request, value: Response) =>
          void kept.set(key.url, value),
      },
    });
    const api = vi.fn(async (...call: unknown[]) => (void call, answer()));
    vi.stubGlobal("fetch", api);
    return api;
  }
  const ask = async (url: string, init?: RequestInit) => {
    const answer = await worker.fetch(new Request(url, init), env, ctx);
    await Promise.all(later.splice(0));
    return answer as Response;
  };

  it("answers the catalogue from Cloudflare the second time", async () => {
    const api = edge(() => piece());
    expect((await ask(products)).headers.get("X-Edge-Cache")).toBeNull();
    const second = await ask(products);
    expect(second.headers.get("X-Edge-Cache")).toBe("hit");
    expect(await second.json()).toEqual({ items: [] });
    expect(api).toHaveBeenCalledTimes(1);
  });

  it("never keeps what belongs to one person, a failure, or a fresh ask", async () => {
    const api = edge(() => piece());
    for (let time = 0; time < 2; time += 1) {
      await ask("https://crew.test/api/v1/cart");
      await ask(products, { headers: { Authorization: "Bearer x" } });
      await ask(products, { headers: { "Cache-Control": "no-cache" } });
    }
    expect(api).toHaveBeenCalledTimes(6);
    const failing = edge(() => new Response("no", { status: 503 }));
    await ask(products);
    await ask(products);
    expect(failing).toHaveBeenCalledTimes(2);
    const personal = edge(() => piece({ "Set-Cookie": "a=b" }));
    await ask(products);
    await ask(products);
    expect(personal).toHaveBeenCalledTimes(2);
  });

  it("says the API is down when Railway has no app there, or it never answers", async () => {
    edge(
      () =>
        new Response('{"message":"Application not found"}', {
          status: 404,
          headers: { "x-railway-fallback": "true" },
        }),
    );
    expect((await ask(products)).status).toBe(502);
    edge(() => Promise.reject(new DOMException("late", "TimeoutError")));
    expect((await ask(products)).status).toBe(502);
    edge(() => new Response("{}", { status: 404 }));
    expect((await ask(`${products}&x=1`)).status).toBe(404);
  });
});

describe("the watch", () => {
  it("lets the database sleep: asks it once an hour, or while something is wrong", async () => {
    const at = (minute: number) => Date.UTC(2026, 11, 28, 9, minute);
    expect(asksDatabase(at(0), true)).toBe(true);
    expect(asksDatabase(at(5), true)).toBe(false);
    expect(asksDatabase(at(55), undefined)).toBe(false);
    expect(asksDatabase(at(55), false)).toBe(true);
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (url: URL) => {
      asked.push(url.pathname);
      return Response.json({
        status: url.pathname === "/api/ready" ? "ready" : "healthy",
      });
    });
    const env = { ASSETS: { fetch: page }, API_ORIGIN: "https://api.test" };
    expect((await checkShop(env, async () => {}, false)).ok).toBe(true);
    expect((await checkShop(env, async () => {}, true)).ok).toBe(true);
    expect(asked).toEqual(["/api/health", "/api/ready"]);
  });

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
    // At the full hour, five and ten past: with and without the database.
    for (const minute of [0, 5, 10])
      await watch.check(Date.UTC(2026, 11, 28, 9, minute));
    vi.useRealTimers();
    expect(discord).toHaveBeenCalledTimes(2);
    expect(kept.get("last")).toMatchObject({ ok: true, told: true });
  });
});

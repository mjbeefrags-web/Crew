import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../config/runtime", () => ({ API_MODE: true, API_BASE_URL: "" }));
const { sendWaiting, startHeartbeat, trackEvent } = await import("./insights");

const sent: { url: string; body: Blob }[] = [];
const types = async (index: number) =>
  (
    JSON.parse(await sent[index].body.text()) as { events: { type: string }[] }
  ).events.map((event) => event.type);
const show = (state: string) => {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    value: state,
  });
  document.dispatchEvent(new Event("visibilitychange"));
};

describe("visitor events", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    sent.length = 0;
    vi.stubGlobal(
      "navigator",
      Object.assign(Object.create(navigator), {
        sendBeacon: (url: string, body: Blob) => sent.push({ url, body }) > 0,
      }),
    );
  });
  afterEach(() => {
    show("visible");
    sendWaiting();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("leave together, once, after half a minute", async () => {
    trackEvent("page_view", { destination: "/a" });
    trackEvent("product_view", { productSlug: "mind-01" });
    vi.advanceTimersByTime(29_000);
    expect(sent).toHaveLength(0);
    vi.advanceTimersByTime(1_000);
    expect(sent).toHaveLength(1);
    expect(sent[0].url).toBe("/api/v1/analytics/events/batch");
    vi.useRealTimers();
    expect(await types(0)).toEqual(["page_view", "product_view"]);
  });

  it("leave at once when the visitor does", async () => {
    const stop = startHeartbeat();
    trackEvent("page_view", { destination: "/b" });
    show("hidden");
    expect(sent).toHaveLength(1);
    window.dispatchEvent(new Event("pagehide"));
    expect(sent).toHaveLength(1);
    stop();
    vi.useRealTimers();
    expect(await types(0)).toEqual(["heartbeat", "page_view"]);
  });

  it("never grow past one request's worth", () => {
    for (let index = 0; index < 45; index += 1) trackEvent("search");
    expect(sent).toHaveLength(2);
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  GRAPHICS_STORAGE_KEY,
  getGraphicsState,
  getSceneBudget,
  initGraphicsBudget,
  recordFrameInterval,
  resetGraphicsBudgetForTests,
  setGraphicsQuality,
  subscribeGraphics,
} from "./graphicsBudget";

// These tests describe a capable device. Pin the tier so the result does not
// depend on the machine running them (CI runners have few cores and would
// cap "full" to "balanced").
vi.mock("./deviceTier", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./deviceTier")>()),
  getDeviceTier: () => "high" as const,
}));

const hydrate = () => {
  resetGraphicsBudgetForTests();
  initGraphicsBudget();
};

describe("graphics budget", () => {
  beforeEach(() => {
    vi.useRealTimers();
    hydrate();
  });

  it("starts in balanced mode on a capable device", () => {
    const state = getGraphicsState();
    expect(state.preference).toBe("balanced");
    expect(state.effective).toBe("balanced");
    expect(document.documentElement.dataset.graphics).toBe("balanced");
  });

  it("caps ambient decoration far below native resolution and refresh", () => {
    expect(getSceneBudget("ambient")).toEqual({
      fps: 20,
      maxPixelRatio: 0.75,
      animate: true,
    });
  });

  it("gives the interactive viewer a higher, still bounded budget", () => {
    const viewer = getSceneBudget("viewer");
    expect(viewer.fps).toBe(30);
    expect(viewer.maxPixelRatio).toBe(1);
    expect(viewer.animate).toBe(true);
  });

  it("stops every scene in still mode, including WebGL viewers", () => {
    setGraphicsQuality("still");

    expect(getSceneBudget("ambient")).toMatchObject({
      fps: 0,
      animate: false,
    });
    expect(getSceneBudget("viewer")).toMatchObject({
      fps: 0,
      animate: false,
    });
    expect(document.documentElement.dataset.graphics).toBe("still");
  });

  it("remembers the visitor's choice on the device", () => {
    setGraphicsQuality("full");
    expect(window.localStorage.getItem(GRAPHICS_STORAGE_KEY)).toBe("full");
    expect(getSceneBudget("ambient").fps).toBe(30);

    // Next visit: the stored preference is the starting point.
    resetGraphicsBudgetForTests();
    window.localStorage.setItem(GRAPHICS_STORAGE_KEY, "still");
    initGraphicsBudget();
    expect(getGraphicsState().effective).toBe("still");
  });

  it("downgrades after sustained slow frames", () => {
    expect(getGraphicsState().effective).toBe("balanced");

    // The 20fps budget expects a 50ms interval; 220ms means the browser is
    // contending for the GPU. About 1.4s of this must trigger a downgrade.
    for (let index = 0; index < 8; index += 1) {
      recordFrameInterval(220, 50);
    }

    expect(getGraphicsState().effective).toBe("still");
    expect(getGraphicsState().reason).toBe("performance");
    expect(getSceneBudget("ambient").animate).toBe(false);
  });

  it("ignores hidden-tab and navigation gaps instead of counting them", () => {
    for (let index = 0; index < 10; index += 1) {
      recordFrameInterval(900, 50);
    }
    expect(getGraphicsState().effective).toBe("balanced");
  });

  it("recovers to the visitor's choice once frames are healthy again", () => {
    for (let index = 0; index < 8; index += 1) {
      recordFrameInterval(220, 50);
    }
    expect(getGraphicsState().effective).toBe("still");

    for (let index = 0; index < 1_000; index += 1) {
      recordFrameInterval(10, 50);
    }
    expect(getGraphicsState().effective).toBe("balanced");
  });

  it("never lets automatic recovery exceed the visitor's choice", () => {
    setGraphicsQuality("still");
    for (let index = 0; index < 1_000; index += 1) {
      recordFrameInterval(10, 50);
    }
    expect(getGraphicsState().effective).toBe("still");
  });

  it("notifies subscribers when the quality changes", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeGraphics(listener);

    setGraphicsQuality("full");
    expect(listener).toHaveBeenCalled();

    unsubscribe();
    listener.mockClear();
    setGraphicsQuality("balanced");
    expect(listener).not.toHaveBeenCalled();
  });

  it("publishes both the preference and the effective mode for CSS", () => {
    setGraphicsQuality("full");
    expect(document.documentElement.dataset.graphics).toBe("full");
    expect(document.documentElement.dataset.graphicsPreference).toBe("full");
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { isSoftwareRenderer, resetDeviceTierCache } from "./deviceTier";

/** Make every new canvas report this WebGL renderer string. */
function fakeRenderer(name: string | null) {
  const context =
    name === null
      ? null
      : {
          getExtension: (ext: string) =>
            ext === "WEBGL_debug_renderer_info"
              ? { UNMASKED_RENDERER_WEBGL: 0x9246 }
              : null,
          getParameter: () => name,
          RENDERER: 0x1f01,
        };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    context as unknown as RenderingContext,
  );
}

describe("isSoftwareRenderer", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetDeviceTierCache();
  });

  it.each([
    "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)",
    "llvmpipe (LLVM 15.0.7, 256 bits)",
    "Microsoft Basic Render Driver (software)",
  ])("is true for CPU rendering: %s", (name) => {
    fakeRenderer(name);
    expect(isSoftwareRenderer()).toBe(true);
  });

  it.each([
    "ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 Direct3D11 vs_5_0 ps_5_0, D3D11)",
    "Apple M2",
  ])("is false for a hardware GPU: %s", (name) => {
    fakeRenderer(name);
    expect(isSoftwareRenderer()).toBe(false);
  });

  it("is false without WebGL (callers already fall back on their own)", () => {
    fakeRenderer(null);
    expect(isSoftwareRenderer()).toBe(false);
  });

  it("is cached until the tier cache is reset", () => {
    fakeRenderer("SwiftShader");
    expect(isSoftwareRenderer()).toBe(true);
    fakeRenderer("Apple M2");
    expect(isSoftwareRenderer()).toBe(true);
    resetDeviceTierCache();
    expect(isSoftwareRenderer()).toBe(false);
  });
});

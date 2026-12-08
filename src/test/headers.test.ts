import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// Vitest runs from the repository root.
const read = (path: string) => readFileSync(resolve(path), "utf8");

describe("storefront security headers", () => {
  const headers = read("public/_headers");
  const csp = headers.match(/^ +Content-Security-Policy: (.+)$/m)?.[1] ?? "";

  it("allows exactly the inline scripts index.html carries, by hash", () => {
    const scripts = [
      ...read("index.html").matchAll(/<script>([\s\S]*?)<\/script>/g),
    ].map((match) => match[1]);
    expect(scripts.length).toBeGreaterThan(0);
    for (const script of scripts) {
      // Browsers hash the script after turning CRLF into LF.
      const hash = createHash("sha256")
        .update(script.replace(/\r\n?/g, "\n"))
        .digest("base64");
      expect(csp, "update the hash in public/_headers").toContain(
        `'sha256-${hash}'`,
      );
    }
  });

  it("blocks framing, plugins and foreign scripts", () => {
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-(inline|eval)'/);
    expect(headers).toContain("X-Frame-Options: DENY");
    expect(headers).toContain("Strict-Transport-Security:");
  });

  it("lets hashed bundles be cached instead of inheriting no-store", () => {
    const assets = headers.split("/assets/*")[1]?.split(/\n\n/)[0] ?? "";
    expect(assets).toContain("! Cache-Control");
    expect(assets).toContain("immutable");
  });
});

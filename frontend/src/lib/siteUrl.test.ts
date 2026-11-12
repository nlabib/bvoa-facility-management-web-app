import { afterEach, describe, expect, it, vi } from "vitest";
import { getSiteUrl } from "./siteUrl";

describe("getSiteUrl", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("uses the configured URL without trailing slashes", () => {
    expect(getSiteUrl("https://example.vercel.app//")).toBe("https://example.vercel.app");
  });

  it("falls back to the current origin when unset or blank", () => {
    vi.stubGlobal("window", { location: { origin: "http://localhost:5173" } });
    expect(getSiteUrl(undefined)).toBe("http://localhost:5173");
    expect(getSiteUrl("  ")).toBe("http://localhost:5173");
  });
});

import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { currentOf, SITE_NAV } from "./site-nav";

const CONTENT = join(__dirname, "..", "..", "content");

describe("currentOf", () => {
  it("marks a link's own page", () => {
    expect(currentOf("/docs/viewer", "/docs/viewer")).toBe("page");
    expect(currentOf("/docs/viewer/", "/docs/viewer")).toBe("page");
  });

  it("marks a link a page is under", () => {
    expect(currentOf("/docs/viewer/gallery", "/docs/viewer")).toBe("true");
    expect(currentOf("/docs/composing/helpers", "/docs/composing")).toBe(
      "true",
    );
  });

  it("leaves every other link alone", () => {
    expect(currentOf("/", "/docs/viewer")).toBeUndefined();
    expect(currentOf("/docs", "/docs/viewer")).toBeUndefined();
    expect(currentOf("/docs/viewers", "/docs/viewer")).toBeUndefined();
    expect(currentOf("/docs/canvas", "/docs/composing")).toBeUndefined();
  });
});

describe("SITE_NAV", () => {
  it("links pages the docs have", () => {
    for (const { href } of SITE_NAV) {
      const page = join(CONTENT, href);
      expect(
        existsSync(`${page}.mdx`) || existsSync(join(page, "index.mdx")),
        href,
      ).toBe(true);
    }
  });
});

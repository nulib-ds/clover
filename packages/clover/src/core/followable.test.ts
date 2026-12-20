import { followable } from "./followable";

describe("followable", () => {
  it("takes an address by http, https or mailto, whatever its case and the white space around it", () => {
    for (const address of [
      "https://example.org/a",
      "http://example.org",
      "HTTPS://EXAMPLE.ORG/A",
      "mailto:archives@example.org",
      "  https://example.org/padded\n",
    ])
      expect(followable(address)).toBe(address);
  });

  it("refuses a script's, a document's, a file's or any other scheme, and an address with none", () => {
    for (const address of [
      "javascript:alert(1)",
      "JavaScript:alert(1)",
      " javascript:alert(1)",
      "java\tscript:alert(1)",
      "\u0001javascript:alert(1)",
      "vbscript:msgbox(1)",
      "data:text/html,<script>alert(1)</script>",
      "file:///etc/hosts",
      "info:eu-repo/semantics/openAccess",
      "urn:nbn:de:0000-1234",
      "//example.org/a",
      "/a/page",
      "page.html",
      "https",
      "",
    ])
      expect(followable(address)).toBeUndefined();
  });

  it("refuses what is not an address", () => {
    for (const value of [
      undefined,
      null,
      1,
      {},
      ["https://example.org"],
      { id: "https://example.org" },
    ])
      expect(followable(value)).toBeUndefined();
  });
});

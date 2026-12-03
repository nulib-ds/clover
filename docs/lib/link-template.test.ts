import { describe, expect, it, vi } from "vitest";
import { publisherRule, publisherTemplate } from "docs/lib/link-template";
import { rootType } from "docs/lib/resource-content";

const encode = (state: unknown) =>
  btoa(encodeURIComponent(JSON.stringify(state)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

const book =
  "https://glamscribe.com/iiif/items/03565846-7f4a-44c0-b87d-a0e7958bf342/manifest.json";

describe("a link's template by its publisher", () => {
  it("opens a GlamScribe Manifest a content state names in Document, with no request", async () => {
    const read = vi.fn();
    // The state GlamScribe links with: the Manifest by id and type.
    const state = encode({ id: book, type: "Manifest" });
    expect(rootType(state)).toBe("Manifest");
    expect(await publisherTemplate(state, read)).toBe("document");
    expect(read).not.toHaveBeenCalled();
  });

  it("opens a GlamScribe Manifest whose Canvas a content state targets in Document", async () => {
    const state = encode({
      type: "Annotation",
      motivation: ["contentState"],
      target: {
        id: book.replace("manifest.json", "canvas/4"),
        type: "Canvas",
        partOf: [{ id: book, type: "Manifest" }],
      },
    });
    expect(await publisherTemplate(state, vi.fn())).toBe("document");
  });

  it("reads the type of a GlamScribe address, which says none", async () => {
    const read = vi.fn(async () => "Manifest");
    expect(await publisherTemplate(book, read)).toBe("document");
    expect(read).toHaveBeenCalledWith(book);
    const collection = "https://www.glamscribe.com/iiif/collections/1.json";
    expect(publisherRule(collection)?.host).toBe("glamscribe.com");
    expect(
      await publisherTemplate(collection, async () => "Collection"),
    ).toBeUndefined();
    expect(
      await publisherTemplate(book, async () => undefined),
    ).toBeUndefined();
  });

  it("leaves every other publisher's resources to Default", async () => {
    const read = vi.fn(async () => "Manifest");
    for (const content of [
      "https://example.org/manifest.json",
      "https://notglamscribe.com/manifest.json",
      "https://glamscribe.com.example.org/manifest.json",
      encode({ id: "https://example.org/manifest.json", type: "Manifest" }),
    ]) {
      expect(publisherRule(content)).toBeUndefined();
      expect(await publisherTemplate(content, read)).toBeUndefined();
    }
    expect(read).not.toHaveBeenCalled();
  });
});

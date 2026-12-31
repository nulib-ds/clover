import { describe, expect, it } from "vitest";
import {
  FILE_PREFIX,
  FILE_TEMPLATE,
  WEB_PREFIX,
  WEB_TEMPLATE,
  fileOf,
  fileUri,
  webRequestOf,
  webUri,
} from "./wire";

const ADDRESS =
  "https://iiif.example.org/works/a b/manifest.json?page=2&q=é#top";

describe("the server's addresses for the web", () => {
  it("holds an address on the web whole, and reads it back", () => {
    const uri = webUri({ address: ADDRESS });
    expect(uri.startsWith(WEB_PREFIX)).toBe(true);
    // Nothing of the address is left to be read as the server's own.
    expect(uri.slice(WEB_PREFIX.length)).toMatch(/^[\w.!~*'()%-]+$/);
    expect(webRequestOf(uri)).toEqual({ address: new URL(ADDRESS).href });
    // As a URL holds it too, which is how a server is handed it.
    expect(webRequestOf(new URL(uri).href)).toEqual({
      address: new URL(ADDRESS).href,
    });
  });

  it("is listed by a template that takes all of one", () => {
    expect(WEB_TEMPLATE).toBe("clover-mcp://web/{+request}");
  });

  it("carries the types the asker takes, and nothing else of a request", () => {
    const accept = "application/ld+json, application/json";
    const uri = webUri({ address: ADDRESS, accept });
    expect(webRequestOf(uri)).toEqual({
      address: new URL(ADDRESS).href,
      accept,
    });
    expect(webRequestOf(new URL(uri).href)?.accept).toBe(accept);
  });

  it("carries the part of a file that is asked for, alone or after the types", () => {
    const accept = "video/mp4";
    const part = webUri({ address: ADDRESS, range: [0, 4_194_303] });
    expect(part.endsWith("?range=0-4194303")).toBe(true);
    expect(webRequestOf(part)).toEqual({
      address: new URL(ADDRESS).href,
      range: [0, 4_194_303],
    });
    const both = webUri({ address: ADDRESS, accept, range: [10, 10] });
    expect(webRequestOf(both)).toEqual({
      address: new URL(ADDRESS).href,
      accept,
      range: [10, 10],
    });
    expect(webRequestOf(new URL(both).href)?.range).toEqual([10, 10]);
  });

  it("leaves out a part that is not one", () => {
    for (const range of [
      [5, 1],
      [-1, 5],
      [0.5, 5],
      [0, Number.NaN],
      [0, Number.MAX_SAFE_INTEGER + 1],
      [0],
      [0, 1, 2],
    ] as unknown as [number, number][])
      expect(webUri({ address: ADDRESS, range }), `${range}`).toBe(
        webUri({ address: ADDRESS }),
      );
    const plain = webUri({ address: ADDRESS });
    for (const query of [
      "range=5-1",
      "range=0-",
      "range=-5",
      "range=a-b",
      "range=0-5,10-15",
      "range=0-9999999999999999",
      // Each once, the types first: anything else is no request of the app's.
      "range=0-5&accept=text%2Fhtml",
      "range=0-5&range=6-9",
      "other=1",
    ])
      expect(webRequestOf(`${plain}?${query}`), query).toEqual({
        address: new URL(ADDRESS).href,
      });
  });

  it("leaves out types a header could not hold", () => {
    for (const accept of ["", "text/html\r\nx-other: 1", "é", "a".repeat(257)])
      expect(webUri({ address: ADDRESS, accept })).toBe(
        webUri({ address: ADDRESS }),
      );
    const written = `${webUri({ address: ADDRESS })}?accept=${encodeURIComponent("a\r\nb")}`;
    expect(webRequestOf(written)).toEqual({ address: new URL(ADDRESS).href });
  });

  it("reads back only an address on the web, with no one's name or password in it", () => {
    for (const address of [
      "file:///etc/passwd",
      "ftp://example.org/a",
      "javascript:alert(1)",
      "data:text/plain,hello",
      "https://user:secret@example.org/a.json",
      "https://user@example.org/a.json",
      "not an address",
      "",
    ])
      expect(webRequestOf(webUri({ address })), address).toBeNull();
    expect(webRequestOf("ui://clover-mcp/viewer")).toBeNull();
    expect(webRequestOf(`${WEB_PREFIX}%E0%A4%A`)).toBeNull();
    expect(webRequestOf(WEB_PREFIX)).toBeNull();
  });
});

describe("the server's addresses for the app's own files", () => {
  it("name one of PDF.js's, and read it back", () => {
    for (const name of [
      "pdfjs-worker-AbC_123-.js",
      "pdfjs-cmaps-9f.mjs",
      "pdfjs-wasm-openjpeg-x1.js",
    ]) {
      expect(fileUri(name)).toBe(`clover-mcp://viewer/${name}`);
      expect(fileOf(fileUri(name))).toBe(name);
      // As a URL holds it too, which is how a server is handed it.
      expect(fileOf(new URL(fileUri(name)).href)).toBe(name);
    }
    expect(FILE_TEMPLATE).toBe("clover-mcp://viewer/{file}");
  });

  it("name nothing else: no other file, no path, none of the web's", () => {
    for (const uri of [
      FILE_PREFIX,
      `${FILE_PREFIX}clover.js`,
      `${FILE_PREFIX}pdfjs-.js/../../package.json`,
      `${FILE_PREFIX}../pdfjs-worker-a.js`,
      `${FILE_PREFIX}pdfjs-worker-a.js?accept=text`,
      `${FILE_PREFIX}pdfjs-worker-a.json`,
      `${FILE_PREFIX}pdfjs-${"a".repeat(81)}.js`,
      webUri({ address: "https://example.org/pdfjs-worker-a.js" }),
      "pdfjs-worker-a.js",
    ])
      expect(fileOf(uri), uri).toBeNull();
    // And neither is taken for the other.
    expect(webRequestOf(fileUri("pdfjs-worker-a.js"))).toBeNull();
  });
});

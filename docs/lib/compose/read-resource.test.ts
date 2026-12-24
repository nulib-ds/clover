import { describe, expect, it, vi } from "vitest";

import {
  Refused,
  addressOf,
  jsonOf,
  readJson,
  readResource,
  resourceNamed,
  wholeOf,
} from "./read-resource";
import type { Structure } from "./structure";
import { encodeContentState } from "../../../packages/clover/src/core/content-state";
import { loadContent } from "../../../packages/clover/src/core/load";

const ADDRESS = "https://example.org/iiif/manifest.json";

const MANIFEST = {
  "@context": "http://iiif.io/api/presentation/3/context.json",
  id: ADDRESS,
  type: "Manifest",
  label: { en: ["A label"] },
  items: [{ id: `${ADDRESS}/canvas/1`, type: "Canvas" }],
};

/** A fetch that answers with this body, and remembers how it was asked. */
const answering = (body: string, init?: ResponseInit) =>
  vi.fn(async () => new Response(body, init));

describe("readResource", () => {
  it("reads an AnnotationCollection by its first page, read the same way", async () => {
    const collection = "https://example.org/iiif/annotations/collection.json";
    const page = "https://example.org/iiif/annotations/page/1.json";
    const answers: Record<string, unknown> = {
      [collection]: {
        "@context": "http://iiif.io/api/presentation/3/context.json",
        id: collection,
        type: "AnnotationCollection",
        total: 2,
        first: page,
        last: page,
      },
      [page]: {
        id: page,
        type: "AnnotationPage",
        items: [1, 2].map((n) => ({
          type: "Annotation",
          motivation: "commenting",
          target: {
            type: "SpecificResource",
            source: {
              id: `${ADDRESS}/canvas/${n}`,
              type: "Canvas",
              partOf: [{ id: ADDRESS, type: "Manifest" }],
            },
          },
        })),
      },
    };
    const fetch = vi.fn(
      async (url: string) => new Response(JSON.stringify(answers[url])),
    );
    expect(
      await readResource(collection, {
        fetch: fetch as typeof globalThis.fetch,
      }),
    ).toMatchObject({
      ok: true,
      structure: {
        type: "AnnotationCollection",
        annotations: { embedded: 2, referenced: 0, total: 2 },
        targets: { Manifest: 1, views: 2, unnamed: 0 },
      },
    });
    expect(fetch).toHaveBeenCalledWith(
      page,
      expect.objectContaining({
        credentials: "omit",
        referrerPolicy: "no-referrer",
      }),
    );
    // A first page that cannot be read leaves it named, unread.
    const failing = vi.fn(async (url: string) =>
      url === page
        ? new Response("", { status: 404 })
        : new Response(JSON.stringify(answers[url])),
    );
    expect(
      await readResource(collection, {
        fetch: failing as typeof globalThis.fetch,
      }),
    ).toMatchObject({
      ok: true,
      structure: { annotations: { embedded: 0, referenced: 1, total: 2 } },
    });
  });

  it("reads some of a book's pages of annotations for its words, where they are asked for", async () => {
    /** The page of lines each view names, of a book whose cover and first pages have none. */
    const page = (n: number) => `${ADDRESS}/lines/${n}`;
    const book = {
      ...MANIFEST,
      items: Array.from({ length: 9 }, (_, n) => ({
        id: `${ADDRESS}/canvas/${n}`,
        type: "Canvas",
        width: 10,
        height: 10,
        items: [],
        ...(n > 1 && {
          annotations: [{ id: page(n), type: "AnnotationPage" }],
        }),
      })),
    };
    const lines = (n: number) => ({
      id: page(n),
      type: "AnnotationPage",
      items: [
        {
          type: "Annotation",
          motivation: "supplementing",
          body: { type: "TextualBody", value: "MARKED", language: "de" },
          target: `${ADDRESS}/canvas/${n}#xywh=0,0,5,1`,
        },
      ],
    });
    const asked = (answers: Record<string, unknown>) =>
      vi.fn(async (url: string) =>
        url in answers
          ? new Response(JSON.stringify(answers[url]))
          : new Response("", { status: 404 }),
      );
    const reading = async (fetch: ReturnType<typeof asked>, words?: boolean) =>
      (await readResource(ADDRESS, {
        fetch: fetch as unknown as typeof globalThis.fetch,
        words,
      })) as { structure: Structure };

    // Unasked, nothing more is read, and its words are said to be in pages unread.
    const quiet = asked({ [ADDRESS]: book });
    expect((await reading(quiet)).structure).toMatchObject({
      ocr: 0,
      annotations: { embedded: 0, referenced: 7 },
    });
    expect(quiet).toHaveBeenCalledTimes(1);

    // Asked for, a few are, from the middle on, bounded as the book itself is; one that
    // does not answer is passed over.
    const fetch = asked({
      [ADDRESS]: book,
      [page(4)]: { id: page(4), type: "AnnotationPage", items: [] },
      [page(5)]: lines(5),
    });
    const { structure } = await reading(fetch, true);
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      ADDRESS,
      page(4),
      page(5),
      page(6),
    ]);
    expect(fetch).toHaveBeenLastCalledWith(
      page(6),
      expect.objectContaining({
        credentials: "omit",
        referrerPolicy: "no-referrer",
      }),
    );
    expect(structure).toMatchObject({
      ocr: 1,
      sampled: 2,
      languages: ["de"],
      annotations: { referenced: 7 },
    });
    expect(JSON.stringify(structure)).not.toContain("MARKED");

    // A book that says its words itself is read no further.
    const said = asked({
      [ADDRESS]: {
        ...book,
        items: [{ ...book.items[2], annotations: [lines(2)] }, ...book.items],
      },
    });
    expect((await reading(said, true)).structure).toMatchObject({ ocr: 1 });
    expect(said).toHaveBeenCalledTimes(1);
  });

  it("reads a resource's structure, without the reader's cookies or the page's address", async () => {
    const fetch = answering(JSON.stringify(MANIFEST));
    const read = await readResource(ADDRESS, { fetch });
    expect(read).toMatchObject({
      ok: true,
      address: ADDRESS,
      structure: { type: "Manifest", containers: { Canvas: 1 } },
    });
    expect(fetch).toHaveBeenCalledWith(
      ADDRESS,
      expect.objectContaining({
        credentials: "omit",
        referrerPolicy: "no-referrer",
      }),
    );
  });

  it("reads the resource itself, for a caller that must have it, bounded the same", async () => {
    const fetch = answering(JSON.stringify(MANIFEST));
    expect(await readJson(ADDRESS, { fetch })).toEqual({
      ok: true,
      address: ADDRESS,
      json: MANIFEST,
    });
    expect(fetch).toHaveBeenCalledWith(
      ADDRESS,
      expect.objectContaining({
        credentials: "omit",
        referrerPolicy: "no-referrer",
      }),
    );
    // Any JSON: what it is, is its caller's to tell.
    expect(await readJson(ADDRESS, { fetch: answering("[1]") })).toEqual({
      ok: true,
      address: ADDRESS,
      json: [1],
    });
    expect(
      await readJson(ADDRESS, { fetch: answering("x".repeat(40)), most: 10 }),
    ).toMatchObject({ ok: false, says: expect.stringMatching(/larger than/) });
    expect(await readJson(ADDRESS, { fetch: answering("<html>") })).toEqual({
      ok: false,
      says: "The resource is not JSON.",
    });
    expect(await readJson("/mocks/paged.json", { fetch })).toMatchObject({
      ok: false,
      says: expect.stringMatching(/address on the web/),
    });
  });

  it("reads what a content state opens", () => {
    const state = encodeContentState({
      "@context": "http://iiif.io/api/presentation/3/context.json",
      id: "https://example.org/state",
      type: "Annotation",
      motivation: ["contentState"],
      target: {
        id: `${ADDRESS}/canvas/1`,
        type: "Canvas",
        partOf: [{ id: ADDRESS, type: "Manifest" }],
      },
    });
    expect(addressOf(state)).toBe(ADDRESS);
  });

  it("reads a resource given whole, as JSON, as it is: an object or its text", async () => {
    const fetch = answering(JSON.stringify(MANIFEST));
    for (const given of [MANIFEST, JSON.stringify(MANIFEST, null, 2)]) {
      expect(await readJson(given, { fetch })).toEqual({
        ok: true,
        json: MANIFEST,
      });
      expect(await readResource(given, { fetch })).toEqual({
        ok: true,
        structure: expect.objectContaining({ type: "Manifest" }),
      });
      expect(addressOf(given)).toBeUndefined();
    }
    expect(fetch).not.toHaveBeenCalled();
    // Bounded as a read is, and said plainly where it is not JSON.
    expect(await readJson(MANIFEST, { most: 10 })).toMatchObject({
      ok: false,
      says: expect.stringMatching(/given is larger than/),
    });
    expect(await readJson('{ "type": "Manifest", ')).toEqual({
      ok: false,
      says: "The resource given as JSON does not parse: give it as an object, or as JSON's text.",
    });
    for (const given of [7, [MANIFEST], null])
      expect(await readJson(given)).toMatchObject({
        ok: false,
        says: expect.stringMatching(/or the resource itself, as JSON/),
      });
    // A content state as an object names what to read, as its text does.
    expect(addressOf({ id: ADDRESS, type: "Manifest" })).toBe(ADDRESS);
    // And an answer names one given whole, rather than say its JSON again.
    expect(resourceNamed(JSON.stringify(MANIFEST))).toBe(
      "the resource given as JSON",
    );
    expect(resourceNamed(ADDRESS)).toBe(ADDRESS);
  });

  it("tells a resource given whole from one named, as Clover's loader does", async () => {
    const canvas = `${ADDRESS}/canvas/1`;
    const partOf = [{ id: ADDRESS, type: "Manifest" }];
    const cases: [string, Record<string, unknown>][] = [
      ["a Manifest", MANIFEST],
      [
        "a Collection",
        { id: "https://example.org/c", type: "Collection", items: [MANIFEST] },
      ],
      [
        "a Canvas",
        { id: canvas, type: "Canvas", width: 10, height: 10, items: [] },
      ],
      [
        "a Canvas that says where it is found",
        {
          id: canvas,
          type: "Canvas",
          width: 10,
          height: 10,
          items: [],
          partOf,
        },
      ],
      ["a Manifest named", { id: ADDRESS, type: "Manifest" }],
      ["a Canvas named", { id: canvas, type: "Canvas", partOf }],
      [
        "a content state",
        {
          type: "Annotation",
          motivation: ["contentState"],
          target: { id: ADDRESS, type: "Manifest" },
        },
      ],
      [
        "a SpecificResource",
        {
          type: "SpecificResource",
          source: { id: canvas, type: "Canvas", partOf },
          selector: { type: "FragmentSelector", value: "xywh=0,0,5,5" },
        },
      ],
    ];
    // As an object, and as JSON's text, which an element's `iiif-content` holds.
    for (const [name, json] of cases)
      for (const given of [json, JSON.stringify(json)]) {
        const fetch = vi.fn<typeof globalThis.fetch>(
          async () =>
            new Response(JSON.stringify(MANIFEST), {
              headers: { "content-type": "application/json" },
            }),
        );
        await loadContent(given, { request: { fetch } }).catch(() => undefined);
        // Clover follows what is named to its address, and shows one given whole as it is.
        const followed = fetch.mock.calls.some(
          ([url]) => String(url) === ADDRESS,
        );
        expect([name, typeof given, Boolean(wholeOf(given))]).toEqual([
          name,
          typeof given,
          !followed,
        ]);
      }
    // Either way it is JSON, as the code and the layout's file write it (`jsonOf`).
    for (const [, json] of cases)
      for (const given of [json, JSON.stringify(json, null, 2)])
        expect(jsonOf(given)).toEqual(json);
    for (const given of [
      ADDRESS,
      encodeContentState({ id: ADDRESS, type: "Manifest" }),
      '{ "type": "Manifest", ',
      [MANIFEST],
      null,
      7,
    ])
      expect(jsonOf(given)).toBeUndefined();
    // Presentation 2's annotation names a place too.
    expect(wholeOf({ "@type": "oa:Annotation", on: canvas })).toBeUndefined();
    // An address, or a content state in base64url, is never one.
    expect(wholeOf(ADDRESS)).toBeUndefined();
    expect(
      wholeOf(encodeContentState({ id: ADDRESS, type: "Manifest" })),
    ).toBeUndefined();
  });

  it("reads only an address on the web", async () => {
    const fetch = answering("{}");
    for (const given of [
      "javascript:alert(1)",
      "/mocks/paged.json",
      "file:///etc/x",
    ])
      expect(await readResource(given, { fetch })).toMatchObject({
        ok: false,
        says: expect.stringMatching(/address on the web/),
      });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("says why a resource could not be read", async () => {
    expect(
      await readResource(ADDRESS, { fetch: answering("", { status: 404 }) }),
    ).toEqual({ ok: false, says: "The resource answered 404." });
    expect(await readResource(ADDRESS, { fetch: answering("<html>") })).toEqual(
      { ok: false, says: "The resource is not JSON." },
    );
    expect(
      await readResource(ADDRESS, {
        fetch: answering(JSON.stringify({ type: "Range" })),
      }),
    ).toMatchObject({ ok: false, says: expect.stringMatching(/not a IIIF/) });
    expect(
      await readResource(ADDRESS, {
        fetch: vi.fn(async () => {
          throw new TypeError("Failed to fetch");
        }),
      }),
    ).toMatchObject({ ok: false, says: expect.stringMatching(/CORS/) });
  });

  it("says why a fetch of its caller's will not read an address, in that fetch's words", async () => {
    expect(
      await readResource(ADDRESS, {
        fetch: vi.fn(async () => {
          throw new Refused("That address is on a private network.");
        }),
      }),
    ).toEqual({ ok: false, says: "That address is on a private network." });
  });

  it("lets go of an answer once it has what it wants of it, read to its end or not", async () => {
    const asked = (fetch: ReturnType<typeof answering>) =>
      (fetch.mock.calls[0] as unknown as [string, RequestInit])[1].signal;
    // Not `ok`: its body is never read.
    const missing = answering("Not here", { status: 404 });
    await readResource(ADDRESS, { fetch: missing });
    expect(asked(missing)?.aborted).toBe(true);
    // Too large, by its header: never read either.
    const large = answering("{}", { headers: { "content-length": "5000" } });
    await readResource(ADDRESS, { fetch: large, most: 1000 });
    expect(asked(large)?.aborted).toBe(true);
    // Read whole: letting go of it changes nothing.
    const whole = answering(JSON.stringify(MANIFEST));
    expect(await readResource(ADDRESS, { fetch: whole })).toMatchObject({
      ok: true,
    });
    expect(asked(whole)?.aborted).toBe(true);
  });

  it("reads so many bytes, by the header or as they come", async () => {
    const big = JSON.stringify({ ...MANIFEST, padding: "x".repeat(2000) });
    expect(
      await readResource(ADDRESS, {
        most: 1000,
        fetch: answering(big, { headers: { "content-length": "5000" } }),
      }),
    ).toMatchObject({ ok: false, says: expect.stringMatching(/larger than/) });
    expect(
      await readResource(ADDRESS, { most: 1000, fetch: answering(big) }),
    ).toMatchObject({ ok: false, says: expect.stringMatching(/larger than/) });
  });

  it("waits so long, and no longer", async () => {
    const hangs = vi.fn(
      (_: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_, reject) =>
          init?.signal?.addEventListener("abort", () =>
            reject(new DOMException("Aborted", "AbortError")),
          ),
        ),
    );
    expect(await readResource(ADDRESS, { fetch: hangs, wait: 10 })).toEqual({
      ok: false,
      says: "The resource did not answer within 0.01 seconds.",
    });
  });

  it("leaves the caller's own cancel to the caller", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      readResource(ADDRESS, {
        fetch: answering(JSON.stringify(MANIFEST)),
        signal: controller.signal,
      }),
    ).rejects.toThrow();
  });
});

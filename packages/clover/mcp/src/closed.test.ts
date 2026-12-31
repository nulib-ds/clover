import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { describe, expect, it, vi } from "vitest";
import { closedSaid } from "./closed";
import { guardedFetch } from "./guard";

const OPEN = "https://open.example.org/works/1/manifest.json";
const CLOSED = "https://closed.example.org/works/2/manifest.json";
const ANOTHER = "https://closed.example.org/works/3/manifest.json";

/** Each site as it answers a page on another: by the origin it lets read, or a status. */
const sites = (answers: Record<string, string | number | undefined>) =>
  vi.fn<typeof globalThis.fetch>(async (input, init) => {
    const site = answers[new URL(String(input)).hostname];
    if (site === undefined && !(new URL(String(input)).hostname in answers))
      throw new TypeError("fetch failed");
    const asks = new Headers(init?.headers).get("origin");
    return new Response("{}", {
      status: typeof site === "number" ? site : 200,
      headers:
        typeof site === "string"
          ? { "access-control-allow-origin": site === "asks" ? asks! : site }
          : {},
    });
  });

describe("a record its site keeps to itself", () => {
  const fetch = sites({
    "open.example.org": "*",
    "closed.example.org": undefined,
    "asking.example.org": "asks",
    "own.example.org": "https://own.example.org",
  });

  it("is said of an export with it, once for each site, by its address alone", async () => {
    const said = await closedSaid(
      { resources: [CLOSED, OPEN, ANOTHER] },
      fetch,
    );
    expect(said).toEqual([
      {
        level: "note",
        at: "resource",
        says: expect.stringMatching(
          /^https:\/\/closed\.example\.org lets no other site read its record, .* "Error loading resource\." /,
        ),
      },
    ]);
    // A site that lets only its own pages read is closed to any other.
    expect(
      await closedSaid({ resource: "https://own.example.org/1" }, fetch),
    ).toHaveLength(1);
  });

  it("is not said where the site lets any page read, or the one that asks", async () => {
    expect(
      await closedSaid(
        { resources: [OPEN, "https://asking.example.org/1"] },
        fetch,
      ),
    ).toEqual([]);
  });

  it("is found by a layout in `layout`, a content state, and a part of its own", async () => {
    const canvas = {
      id: `${CLOSED}/canvas/4#xywh=1,2,3,4`,
      type: "Canvas",
      partOf: [{ id: CLOSED, type: "Manifest" }],
    };
    const state = {
      "@context": "http://iiif.io/api/presentation/3/context.json",
      id: "https://example.org/state",
      type: "Annotation",
      motivation: ["contentState"],
      target: canvas,
    };
    const alone = [
      {
        element: "div",
        children: [
          { part: "Canvas", props: { iiifContent: CLOSED, label: "A page" } },
        ],
      },
    ];
    for (const input of [
      { layout: { resource: CLOSED, viewer: {} } },
      { resource: state },
      { resource: JSON.stringify(state) },
      { root: false, parts: alone },
    ]) {
      fetch.mockClear();
      expect(await closedSaid(input, fetch)).toHaveLength(1);
      expect(fetch.mock.calls.map(([asked]) => asked)).toEqual([CLOSED]);
    }
  });

  it("is found through what is made in a conversation: annotations, and a gallery", async () => {
    const annotated = {
      id: "urn:clover-mcp:conversation",
      type: "AnnotationPage",
      items: [
        {
          type: "Annotation",
          body: { type: "TextualBody", value: "Begin here." },
          target: {
            type: "SpecificResource",
            source: {
              id: `${CLOSED}/canvas/1`,
              type: "Canvas",
              partOf: [{ id: CLOSED, type: "Manifest" }],
            },
          },
        },
      ],
    };
    fetch.mockClear();
    expect(await closedSaid({ resource: annotated }, fetch)).toHaveLength(1);
    expect(fetch.mock.calls.map(([asked]) => asked)).toEqual([CLOSED]);
    // A site is asked once, however many of a gallery's works are its own, and never for
    // what a member is part of, which is not read with it.
    const gallery = {
      type: "Collection",
      items: [CLOSED, ANOTHER, OPEN].map((id) => ({ id, type: "Manifest" })),
      partOf: [{ id: "https://own.example.org/all", type: "Collection" }],
    };
    fetch.mockClear();
    expect(await closedSaid({ resource: gallery }, fetch)).toHaveLength(1);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("is asked as a page elsewhere asks, as some sites answer only such a page", async () => {
    // As Wellcome Collection's does: with no `Origin` in the request, it says nothing.
    const site = createServer(({ headers }, response) => {
      const open = { "access-control-allow-origin": "*" };
      response.writeHead(200, headers.origin ? open : {}).end("{}");
    });
    await new Promise<void>((up) => site.listen(0, "127.0.0.1", up));
    const origin = `http://127.0.0.1:${(site.address() as AddressInfo).port}`;
    const asks = guardedFetch({ allow: [origin] });
    expect(await closedSaid({ resource: `${origin}/1` }, asks)).toEqual([]);
    site.close();
  });

  it("is asked nothing for a resource given whole, which the page holds", async () => {
    fetch.mockClear();
    const made = { id: CLOSED, type: "Manifest", label: {}, items: [] };
    expect(await closedSaid({ resource: made }, fetch)).toEqual([]);
    expect(await closedSaid({ parts: [{ part: "Body" }] }, fetch)).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("is not guessed at where its site does not answer", async () => {
    for (const answer of [500, 503, 429])
      expect(
        await closedSaid(
          { resource: CLOSED },
          sites({ "closed.example.org": answer }),
        ),
      ).toEqual([]);
    expect(await closedSaid({ resource: CLOSED }, sites({}))).toEqual([]);
  });
});

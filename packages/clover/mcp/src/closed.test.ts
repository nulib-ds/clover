import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { describe, expect, it, vi } from "vitest";
import { closedSaid, MOST_ASKED } from "./closed";
import { MOST_GATHERED, runTool } from "./engine";
import { guardedFetch } from "./guard";

const OPEN = "https://open.example.org/works/1/manifest.json";
const CLOSED = "https://closed.example.org/works/2/manifest.json";
const ANOTHER = "https://closed.example.org/works/3/manifest.json";

/**
 * Each site as it answers a page on another: by the origin it lets read, or a status. And
 * what is at an address, where that is more than a record with nothing in it.
 */
const sites = (
  answers: Record<string, string | number | undefined>,
  held: Record<string, unknown> = {},
) =>
  vi.fn<typeof globalThis.fetch>(async (input, init) => {
    const site = answers[new URL(String(input)).hostname];
    if (site === undefined && !(new URL(String(input)).hostname in answers))
      throw new TypeError("fetch failed");
    const asks = new Headers(init?.headers).get("origin");
    return new Response(JSON.stringify(held[String(input)] ?? {}), {
      status: typeof site === "number" ? site : 200,
      headers:
        typeof site === "string"
          ? { "access-control-allow-origin": site === "asks" ? asks! : site }
          : {},
    });
  });

/** An export as it is told, of a work its site may keep to itself: still given. */
const toldOf = async <T extends Parameters<typeof closedSaid>[0]>(
  answer: T,
  input: unknown,
  fetch: typeof globalThis.fetch,
) => {
  const told = await closedSaid(answer, input, fetch);
  if ("issues" in told) throw new Error(JSON.stringify(told));
  return told as T;
};

/** What is said of a call's works, of an export with nothing else to say. */
const saidOf = async (input: unknown, fetch: typeof globalThis.fetch) =>
  (await toldOf({ ok: true, notes: [], files: [] }, input, fetch)).notes;

describe("a record its site keeps to itself", () => {
  const fetch = sites({
    "open.example.org": "*",
    "closed.example.org": undefined,
    "asking.example.org": "asks",
    "own.example.org": "https://own.example.org",
  });

  it("is said of an export with it, once for each site, by its address alone", async () => {
    const said = await saidOf({ resources: [CLOSED, OPEN, ANOTHER] }, fetch);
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
      await saidOf({ resource: "https://own.example.org/1" }, fetch),
    ).toHaveLength(1);
  });

  it("is not said where the site lets any page read, or the one that asks", async () => {
    expect(
      await saidOf(
        { resources: [OPEN, "https://asking.example.org/1"] },
        fetch,
      ),
    ).toEqual([]);
  });

  it("is not said of the person's own site, which its page reads whatever it says", async () => {
    const asked = sites({ "closed.example.org": undefined });
    const site = "https://people.example.edu/~ahalloran/kalighat/";
    expect(
      await saidOf({ resource: `${site}annotations.json`, site }, asked),
    ).toEqual([]);
    // What goes there with the page is not there to ask for yet; nor is GitHub's in doubt.
    const github = "https://nulib.github.io/book/manifest.json";
    expect(
      await saidOf({ resource: github, site: "nulib/two" }, asked),
    ).toEqual([]);
    expect(asked).not.toHaveBeenCalled();
    // Another there is asked for, as a link opens it from Clover's own site.
    const book = "https://people.example.edu/~ahalloran/book/manifest.json";
    expect(await saidOf({ resource: book, site }, asked)).toEqual([]);
    expect(asked).toHaveBeenCalledTimes(1);
    // One that is not there is not there for its page either.
    expect(
      await saidOf(
        { resource: book, site },
        sites({ "people.example.edu": 404 }),
      ),
    ).toEqual([
      expect.objectContaining({
        says: expect.stringContaining(`Nothing is at ${book}, its site `),
      }),
    ]);
    // The work it is about is still asked for.
    expect(await saidOf({ resource: CLOSED, site }, asked)).toHaveLength(1);
  });

  /*
   * Its steps led to a page that opens on an error, and its link to one too, with what
   * would go wrong said last, after ten other notes (2026-12-31).
   */
  it("is said first, and leaves out how to put online what no other site can show", async () => {
    const answer = {
      ok: true,
      online: { steps: [{ do: "Open your page" }] },
      notes: [
        { level: "note" as const, at: "site", says: "Give them the steps." },
        { level: "note" as const, at: "parts", says: "A Split keeps it." },
      ],
      files: [{ path: "index.html", about: "A whole page." }],
    };
    const told = await toldOf(answer, { resource: CLOSED }, fetch);
    expect(Object.keys(told)).toEqual(["ok", "online", "notes", "files"]);
    expect(told.online).toBe(false);
    expect(told.notes.map(({ at }) => at)).toEqual(["resource", "parts"]);
    expect(told.notes[0].says).toMatch(/leaves out how to put it online\.$/);
    // Nor is there a link that opens it now, which would open on the same error.
    const link = { ...answer, online: { open: "https://clover.example.org/" } };
    const sent = await toldOf<
      Omit<typeof link, "online"> & { online: unknown }
    >(link, { resource: CLOSED }, fetch);
    expect(sent.online).toBe(false);
    expect(sent.notes.map(({ at }) => at)).toEqual(["resource", "parts"]);
    expect(sent.notes[0].says).toMatch(
      /leaves out the link that would open it\.$/,
    );
    // And where nobody has said a place yet, so that none is asked for.
    const { online, ...unplaced } = answer;
    expect(online).toBeDefined();
    const none = await toldOf<typeof unplaced & { online?: unknown }>(
      unplaced,
      { resource: CLOSED },
      fetch,
    );
    expect(Object.keys(none)).toEqual(["ok", "online", "notes", "files"]);
    expect(none.online).toBe(false);
    expect(none.notes[0].says).not.toMatch(/leaves out/);
    // Where only some of its works are, the page is worth having: it is only said. So is
    // one that holds a work whole, or has one on the page's own site (2026-12-31).
    const made = { id: "urn:clover-mcp:mine", type: "Manifest", items: [] };
    const site = "https://nulib.github.io/two-streets/";
    for (const input of [
      { resources: [CLOSED, OPEN] },
      { resources: [made, CLOSED], site },
      { resources: [JSON.stringify(made), CLOSED] },
      {
        resources: ["https://nulib.github.io/one/manifest.json", CLOSED],
        site,
      },
    ]) {
      const some = await toldOf(answer, input, fetch);
      expect(Object.keys(some)).toEqual(["ok", "online", "notes", "files"]);
      expect(some.online, JSON.stringify(input)).toBe(answer.online);
      expect(some.notes.map(({ at }) => at)).toEqual([
        "resource",
        "site",
        "parts",
      ]);
      expect(some.notes[0].says).not.toMatch(/leaves out/);
      expect(some.files).toBe(answer.files);
    }
    // A gallery of its works alone, or annotations on one, shows nothing without them.
    for (const resource of [
      { type: "Collection", items: [{ id: CLOSED, type: "Manifest" }] },
      {
        id: "urn:clover-mcp:conversation",
        type: "AnnotationPage",
        items: [
          {
            type: "Annotation",
            target: {
              id: `${CLOSED}/canvas/1`,
              type: "Canvas",
              partOf: [{ id: CLOSED, type: "Manifest" }],
            },
          },
        ],
      },
    ])
      expect((await toldOf(answer, { resource }, fetch)).online).toBe(false);
    // And nothing is changed where every site lets others read.
    expect(await toldOf(answer, { resource: OPEN }, fetch)).toBe(answer);
  });

  it("is all that is said of a link asked for by itself, which would open on the error", async () => {
    const open = "https://clover.example.org/?iiif-content=work";
    const link = { ok: true, online: { open }, notes: [], files: [] };
    expect(await closedSaid(link, { resource: CLOSED }, fetch)).toEqual({
      ok: false,
      issues: [
        {
          level: "error",
          at: "resource",
          says: "https://closed.example.org lets no other site read its record, so a link to it opens on \"Error loading resource.\" The conversation shows it because Clover's server reads it. Give the user the address of the work's own page to send.",
        },
      ],
    });
    expect(await toldOf(link, { resource: OPEN }, fetch)).toBe(link);
  });

  /*
   * Under "Online, this page would open on an error", each file still said to put it
   * online, to the person and to the assistant (2026-12-31).
   */
  it("leaves what a file says of going online out of it too, where nothing would show there", async () => {
    const input = {
      title: "The dock",
      resource: CLOSED,
      root: {
        manifestId: CLOSED,
        annotations: {
          id: "urn:clover-mcp:conversation",
          type: "AnnotationPage",
          items: [
            {
              id: "urn:clover-mcp:conversation:1",
              type: "Annotation",
              body: { type: "TextualBody", value: "Hess stands." },
              target: `${CLOSED}/canvas/1`,
            },
          ],
        },
      },
      parts: [{ part: "Label" }, { part: "Body" }],
    };
    for (const more of [
      { site: "nulib/dock" },
      { formats: ["html", "json"] },
    ]) {
      const answer = (await runTool(
        "clover_export_layout",
        { ...input, ...more },
        { fetch },
      )) as { ok: true; files: { path: string; about: string }[] };
      expect(answer.files.map(({ about }) => about).join(" ")).toMatch(
        /online/,
      );
      const { files } = await toldOf(answer, input, fetch);
      expect(files.map(({ path, about }) => [path, about])).toEqual([
        [
          "index.html",
          expect.stringMatching(
            /^A whole page, which needs no other file\. It loads Clover [\d.]+ from jsDelivr\.$/,
          ),
        ],
        [
          "annotations.json",
          expect.stringMatching(/^The annotations, as IIIF/),
        ],
        [
          "clover-layout.json",
          "The layout itself. Attach it to a conversation to change this later: Clover's tools take it as it is." +
            ("site" in more ? "" : " Keep it."),
        ],
      ]);
      expect(files.map(({ about }) => about).join(" ")).not.toMatch(/online/);
    }
  });

  /*
   * A library's IIIF server that lets its own website read its records was taken for one
   * that lets nobody, and a page for that website was given no way online (2026-12-31).
   */
  it("is not said where the site lets the page's own read it, asked only once it is closed to others", async () => {
    const library = "https://iiif.library.example.edu/works/abc/manifest.json";
    const www = "https://www.library.example.edu";
    const asked = sites({
      "iiif.library.example.edu": www,
      "open.example.org": "*",
    });
    const origins = () =>
      asked.mock.calls.map(([, init]) =>
        new Headers(init?.headers).get("origin"),
      );
    expect(
      await saidOf(
        { resource: library, site: `${www}/exhibits/street/` },
        asked,
      ),
    ).toEqual([]);
    expect(origins()).toEqual(["https://example.org", www]);
    asked.mockClear();
    expect(
      await saidOf({ resource: library, site: "nulib/street" }, asked),
    ).toHaveLength(1);
    expect(await saidOf({ resource: library }, asked)).toHaveLength(1);
    // A GitHub site's address is a person's username: no library is told it.
    expect(origins()).toEqual(["https://example.org", "https://example.org"]);
    // And one open to all is never told whose page is to be.
    asked.mockClear();
    expect(
      await saidOf({ resource: OPEN, site: "nulib/street" }, asked),
    ).toEqual([]);
    expect(origins()).toEqual(["https://example.org"]);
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
      expect(await saidOf(input, fetch)).toHaveLength(1);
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
    expect(await saidOf({ resource: annotated }, fetch)).toHaveLength(1);
    expect(fetch.mock.calls.map(([asked]) => asked)).toEqual([CLOSED]);
    // A site is asked once, however many of a gallery's works are its own, and never for
    // what a member is part of, which is not read with it.
    const gallery = {
      type: "Collection",
      items: [CLOSED, ANOTHER, OPEN].map((id) => ({ id, type: "Manifest" })),
      partOf: [{ id: "https://own.example.org/all", type: "Collection" }],
    };
    fetch.mockClear();
    expect(await saidOf({ resource: gallery }, fetch)).toHaveLength(1);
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
    expect(await saidOf({ resource: `${origin}/1` }, asks)).toEqual([]);
    site.close();
  });

  it("is asked nothing for a resource given whole, which the page holds", async () => {
    fetch.mockClear();
    const made = { id: CLOSED, type: "Manifest", label: {}, items: [] };
    expect(await saidOf({ resource: made }, fetch)).toEqual([]);
    expect(await saidOf({ parts: [{ part: "Body" }] }, fetch)).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("says that nothing is at an address its site has nothing at, and leaves the steps", async () => {
    for (const status of [404, 410]) {
      const answer = {
        ok: true,
        online: { steps: [{ do: "Save the files", says: "Save them." }] },
        notes: [
          { level: "note" as const, at: "site", says: "Written for you." },
        ],
        files: [
          { about: "A whole page. Open it in a browser, or put it online." },
        ],
      };
      const said = await toldOf(
        answer,
        { resource: OPEN },
        sites({ "open.example.org": status }),
      );
      expect(said.online).toBe(answer.online);
      expect(said.files).toBe(answer.files);
      expect(said.notes).toEqual([
        {
          level: "note",
          at: "resource",
          says: `Nothing is at ${OPEN}, its site answered, so a page with it opens on "Error loading resource." Check that address with the user before they publish it or send a link.`,
        },
        ...answer.notes,
      ]);
    }
  });

  it("says which of several side by side is gone, whichever it is, where its site has the rest", async () => {
    // One work was asked for of each site, the last: a first that was gone went unsaid.
    const gone = "https://open.example.org/works/no-such/manifest.json";
    const site = vi.fn<typeof globalThis.fetch>(
      async (input) =>
        new Response("{}", {
          status: String(input) === gone ? 404 : 200,
          headers: { "access-control-allow-origin": "*" },
        }),
    );
    for (const resources of [
      [gone, OPEN],
      [OPEN, gone],
    ])
      expect(await saidOf({ resources }, site)).toEqual([
        expect.objectContaining({
          says: expect.stringContaining(`Nothing is at ${gone}`),
        }),
      ]);
  });

  /*
   * Of three libraries that answered Clover's server with a 403, two opened for anyone in a
   * browser, and the third on an error, from a link said to open for anyone (2027-01-01).
   */
  it("says that a site gave Clover's server no record, and to open what goes out once", async () => {
    for (const status of [401, 403])
      for (const site of [undefined, "nulib/harbor"]) {
        const input = { resource: CLOSED, ...(site && { site }) };
        const fetch = sites({ "closed.example.org": status });
        const answer = {
          ok: true,
          online: { open: "https://clover.example.org/" },
          notes: [{ level: "note" as const, at: "site", says: "The link." }],
          files: [{ path: "index.html", about: "A whole page." }],
        };
        const told = await toldOf(answer, input, fetch);
        // All it gave is given still, as a browser may be let in where a server is not.
        expect(told).toEqual({
          ...answer,
          notes: [
            {
              level: "note",
              at: "resource",
              says: `${new URL(CLOSED).origin} gave Clover's server no record, which may be only a check on servers. Have the user open the page, or the link, once before they send it: if it says "Error loading resource.", they send the address of the work's own page in its place.`,
            },
            ...answer.notes,
          ],
        });
      }
    // A link is no longer one to send now, for anyone, beside a note to try it first.
    const asked = { resource: CLOSED, viewer: {}, formats: ["link"] };
    const link = (await runTool("clover_export_layout", asked)) as {
      notes: { level: "note"; at: string; says: string }[];
    };
    const ofLink = ({ notes }: typeof link) =>
      notes.find(({ at }) => at === "site")!.says;
    expect(ofLink(link)).toMatch(
      / is a link to send now: .*, for anyone, with /,
    );
    for (const status of [403, 404])
      expect(
        ofLink(
          await toldOf(link, asked, sites({ "closed.example.org": status })),
        ),
      ).toBe(
        ofLink(link)
          .replace("send now", "try first, then send")
          .replace(", for anyone", ""),
      );
    // Where the page is to be on that record's own site, that site is asked as its own.
    const own = vi.fn<typeof globalThis.fetch>(
      async (_, init) =>
        new Response("{}", {
          status:
            new Headers(init?.headers).get("origin") === new URL(CLOSED).origin
              ? 200
              : 403,
          headers: { "access-control-allow-origin": new URL(CLOSED).origin },
        }),
    );
    expect(
      await saidOf(
        {
          resource: CLOSED,
          site: `${new URL("/exhibits/harbor/", CLOSED)}`,
        },
        own,
      ),
    ).toEqual([]);
    // Refused as its own too, by a check on servers say, it is as any other.
    expect(
      await saidOf(
        {
          resource: CLOSED,
          site: `${new URL("/exhibits/harbor/", CLOSED)}`,
        },
        sites({ "closed.example.org": 403 }),
      ),
    ).toEqual([
      expect.objectContaining({
        says: expect.stringMatching(/ gave Clover's server no record, /),
      }),
    ]);
  });

  /*
   * Asked for one link to two works, the answer gave each its own, and one of them was the
   * link it refused to give for that work alone (2027-01-01).
   */
  it("is said of each of several works, where each has a link of its own", async () => {
    const asked = {
      resources: [CLOSED, OPEN],
      viewer: {},
      formats: ["link"],
    };
    const link = (await runTool("clover_export_layout", asked)) as {
      ok: false;
      issues: { level: "error"; at: string; says: string }[];
    };
    const [each] = link.issues;
    const linked = (work: string) =>
      `\`https://clover.iiif.library.northwestern.edu/?iiif-content=${encodeURIComponent(work)}\``;
    expect(each.says).toContain(
      `Each has its own: ${linked(CLOSED)}, ${linked(OPEN)}`,
    );
    const told = (status: string | number | undefined) =>
      closedSaid(
        link,
        asked,
        sites({ "closed.example.org": status, "open.example.org": "*" }),
      );
    for (const [status, says, level] of [
      [
        undefined,
        /^https:\/\/closed\.example\.org lets no other site /,
        "error",
      ],
      [404, /^Nothing is at .* so a link to it opens on "Error /, "error"],
    ] as const)
      expect(await told(status)).toEqual({
        ok: false,
        issues: [
          {
            ...each,
            says: each.says.replace(linked(CLOSED), `none for ${CLOSED}`),
          },
          { level, at: "resource", says: expect.stringMatching(says) },
        ],
      });
    // One that only a browser can tell of is given, to open first.
    expect(await told(403)).toEqual({
      ok: false,
      issues: [
        each,
        {
          level: "note",
          at: "resource",
          says: expect.stringMatching(/ Have the user open the page, or the /),
        },
      ],
    });
    expect(await told("*")).toEqual(link);
    // And what gives no link asks nothing of anyone.
    const fetch = sites({ "closed.example.org": undefined });
    const wrong = { ok: false, issues: [{ ...each, says: "It is not." }] };
    expect(await closedSaid(wrong, asked, fetch)).toBe(wrong);
    expect(fetch).not.toHaveBeenCalled();
  });

  /*
   * The same two asked for as a page had each link still, in a note beside the one that said
   * the first opens on an error; and two places in one record each had theirs (2027-01-01).
   */
  it("gives no link to one that none would open, whatever else the answer has", async () => {
    const stated = (canvas: string) => ({
      type: "Annotation",
      motivation: "contentState",
      target: {
        id: canvas,
        type: "Canvas",
        partOf: [{ id: CLOSED, type: "Manifest" }],
      },
    });
    const places = [stated(`${CLOSED}/1#xywh=1,1,9,9`), stated(`${CLOSED}/2`)];
    const LINKS = /\?iiif-content=/g;
    for (const [resources, formats, links] of [
      [[CLOSED, OPEN], ["html", "json"], 1],
      [places, ["link"], 0],
      [[...places, OPEN], ["link"], 1],
      [[...places, OPEN], ["html", "json"], 1],
    ] as const) {
      const asked = { resources, viewer: {}, title: "Two boats", formats };
      const answer = (await runTool("clover_export_layout", asked)) as {
        ok: boolean;
        notes?: { says: string }[];
        issues?: { says: string }[];
      };
      const linksIn = ({ notes, issues }: typeof answer) =>
        JSON.stringify([notes, issues]).match(LINKS)?.length ?? 0;
      expect(linksIn(answer)).toBe(resources.length);
      for (const status of [undefined, 404]) {
        const said = await closedSaid(
          answer as any,
          asked,
          sites({ "closed.example.org": status, "open.example.org": "*" }),
        );
        expect([formats, status, linksIn(said)]).toEqual([
          formats,
          status,
          links,
        ]);
        // One left is told from those that have none; and with none, nothing is said of it.
        const text = JSON.stringify(said);
        expect(text.includes(`none for ${CLOSED}`)).toBe(links > 0);
        expect(text.includes("has its own:")).toBe(links > 0);
        // Where no page could read any of it, that is the whole of why.
        expect(text.includes("as a link opens one work alone.")).toBe(
          links > 0 || status === 404,
        );
      }
    }
  });

  /** An export as it is told, with what it has to open: a link to send, and a step's. */
  const linksOf = async (
    asked: object,
    fetch: typeof globalThis.fetch,
  ): Promise<{
    answer: any;
    told: any;
    open?: string;
    last?: { do: string; at?: string; says: string };
  }> => {
    const answer = await runTool("clover_export_layout", asked);
    const told = (await closedSaid(answer as any, asked, fetch)) as any;
    return {
      answer,
      told,
      open: told.online?.open,
      last: told.online?.steps?.at(-1),
    };
  };
  const noted = (work: string, canvas = `${work}/canvas/1`) => ({
    type: "AnnotationPage",
    items: [
      {
        type: "Annotation",
        body: { type: "TextualBody", value: "Her hull" },
        target: {
          id: `${canvas}#xywh=1,1,9,9`,
          type: "Canvas",
          partOf: [{ id: work, type: "Manifest" }],
        },
      },
    ],
  });
  const parts = [{ part: "Label" }, { part: "Body" }, { part: "Annotations" }];

  /*
   * Two prints, annotated on the one its museum keeps to itself: the link to send, and the
   * step that shares the annotations, opened on that one alone, "for anyone" (2027-01-01).
   */
  it("leaves out the link that opens one alone, where the page has another", async () => {
    const shut = "https://iiif.harbor-museum.org/works/2/manifest.json";
    const shown = "https://iiif.river-museum.org/works/1/manifest.json";
    const fetch = sites({
      "iiif.harbor-museum.org": undefined,
      "iiif.river-museum.org": "*",
    });
    const two = {
      title: "Two boats",
      resources: [shut, shown],
      parts,
      root: { annotations: noted(shut) },
    };
    const { answer, told, open } = await linksOf(two, fetch);
    expect(answer.online.open).toBeDefined();
    expect(open).toBeUndefined();
    expect(told.files).toEqual(answer.files);
    const [first, ...rest] = told.notes as { at: string; says: string }[];
    expect(first.says).toMatch(
      /^https:\/\/iiif\.harbor-museum\.org lets no other site .* So this answer leaves out the link that would open it\.$/,
    );
    expect(JSON.stringify(rest)).not.toMatch(/online\.open|new link/);
    expect(rest.map(({ says }) => says)).toContainEqual(
      expect.stringMatching(/^Where the user wants the page and the annot/),
    );
    // Asked for by itself, the answer is why there is none.
    expect((await linksOf({ ...two, formats: ["link"] }, fetch)).told).toEqual({
      ok: false,
      issues: [
        {
          level: "error",
          at: "resource",
          says: expect.stringMatching(
            /^https:\/\/iiif\.harbor-museum\.org lets no other site read its record, so a link /,
          ),
        },
      ],
    });
    // Online, they are still shared by their address, which others can read.
    for (const site of ["nulib/boats", "https://www.example.edu/boats/"]) {
      const { answer, told, last } = await linksOf({ ...two, site }, fetch);
      expect(answer.online.steps.at(-1).at).toMatch(/\?iiif-content=/);
      expect(last).toEqual({
        do: "Share the annotations",
        says: expect.stringMatching(
          /^Their own address is https:\/\/\S+\/boats\/annotations\.json, for other sites and viewers to read\.$/,
        ),
      });
      expect(JSON.stringify(told.online.steps)).not.toMatch(
        /in Clover|link in the next step/,
      );
      expect(told.online.steps.length).toBe(answer.online.steps.length);
      expect(told.online.addresses).toEqual(answer.online.addresses);
    }
    // So is one to the layout's own work, beside a part of another.
    const beside = {
      title: "Two boats",
      resource: shut,
      parts: [
        { part: "Body" },
        { part: "Canvas", props: { iiifContent: shown } },
      ],
    };
    expect((await linksOf(beside, fetch)).open).toBeUndefined();
    // One that opens the other stays as it was.
    for (const more of [{}, { site: "nulib/boats" }]) {
      const asked = { ...two, root: { annotations: noted(shown) }, ...more };
      const { answer, told } = await linksOf(asked, fetch);
      expect(told.online).toEqual(answer.online);
    }
  });

  /*
   * A library's own website may read its records, and no other: the page there is right,
   * and a link to it opens on Clover's site, on the error (2027-01-01).
   */
  it("leaves out a link to a record that the page's own site alone may read", async () => {
    const www = "https://www.harbor-library.org";
    const site = `${www}/exhibits/street/`;
    const fetch = sites({
      "iiif.harbor-library.org": www,
      "www.harbor-library.org": undefined,
      "iiif.river-museum.org": "*",
    });
    for (const host of ["https://iiif.harbor-library.org", www]) {
      const resource = `${host}/works/abc/manifest.json`;
      const asked = { title: "A street", resource, parts, site };
      const why = {
        level: "note",
        at: "resource",
        says: `${host} lets the page's own site read its record, and no other, so a link to it, which opens on Clover's site, says "Error loading resource." Give the user the page's address to send in its place, or the work's own page.`,
      };
      // With no link to it, there is nothing to say.
      const page = await linksOf(asked, fetch);
      expect(page.told).toEqual(page.answer);
      const sent = await linksOf(
        { ...asked, formats: ["html", "json", "link"] },
        fetch,
      );
      expect(sent.answer.online.open).toBeDefined();
      expect(sent.open).toBeUndefined();
      expect(sent.told.online.steps).toEqual(sent.answer.online.steps);
      expect(sent.told.notes[0]).toEqual(why);
      expect(JSON.stringify(sent.told.notes)).not.toMatch(/online\.open/);
      const alone = { ...asked, formats: ["link"] };
      expect((await linksOf(alone, fetch)).told).toEqual({
        ok: false,
        issues: [{ ...why, level: "error" }],
      });
      const annotated = await linksOf(
        { ...asked, root: { annotations: noted(resource) } },
        fetch,
      );
      expect(annotated.answer.online.steps.at(-1).at).toBeDefined();
      expect(annotated.last?.at).toBeUndefined();
      expect(annotated.told.notes[0]).toEqual(why);
      // Beside another, each with a link of its own, but this.
      const two = {
        ...asked,
        resource: undefined,
        resources: [
          resource,
          "https://iiif.river-museum.org/works/1/manifest.json",
        ],
      };
      const { told } = await linksOf({ ...two, formats: ["link"] }, fetch);
      expect(JSON.stringify(told)).toContain(`none for ${resource}`);
    }
    // Nor to annotations that it alone may read, on a work that any may.
    const marks = "https://iiif.harbor-library.org/annotations/1.json";
    const open = "https://iiif.river-museum.org/works/1/manifest.json";
    const { told } = await linksOf(
      { title: "A street", resource: marks, parts, site, formats: ["link"] },
      sites(
        { "iiif.harbor-library.org": www, "iiif.river-museum.org": "*" },
        { [marks]: noted(open) },
      ),
    );
    expect(told).toEqual({
      ok: false,
      issues: [
        expect.objectContaining({
          says: expect.stringMatching(
            /^https:\/\/iiif\.harbor-library\.org lets the page's own site read /,
          ),
        }),
      ],
    });
  });

  const harbor = "https://iiif.harbor-museum.org";
  const shut = `${harbor}/works/2/manifest.json`;
  const shown = "https://iiif.river-museum.org/works/1/manifest.json";
  /** A museum that lets no other site read, one that does, and a person's own web space. */
  const around = (
    jane: string | number | undefined,
    held: Record<string, unknown> = {},
  ) =>
    sites(
      {
        "iiif.harbor-museum.org": undefined,
        "iiif.river-museum.org": "*",
        "www.jane-halloran.org": jane,
      },
      held,
    );
  const closedAlone = {
    level: "error",
    at: "resource",
    says: expect.stringMatching(
      /^https:\/\/iiif\.harbor-museum\.org lets no other site read its record, so a link /,
    ),
  };

  /*
   * Asked for a link to two prints that one museum keeps to itself, or to more annotations
   * than a link holds on one, an answer had a person asked for a GitHub username, and the
   * next one said that they could go nowhere (2027-01-01).
   */
  it("is why there is no link, where no page online could show any of it", async () => {
    const marks = {
      ...noted(shut),
      items: Array.from({ length: 30 }, (_, at) => ({
        ...noted(shut).items[0],
        body: {
          type: "TextualBody",
          value: `Plank ${at} of her hull, as the block was cut.`,
        },
      })),
    };
    for (const more of [
      { resources: [shut, `${harbor}/works/3/manifest.json`] },
      { resource: shut, root: { annotations: marks } },
      { resource: shut, root: { annotations: [noted(shut), marks] } },
    ]) {
      const asked = { ...more, parts, formats: ["link"] };
      const { answer, told } = await linksOf(asked, around("*"));
      expect(answer.issues[0].says).toMatch(
        /^There is no link to .* online, as .* ask for their GitHub username/,
      );
      expect(told).toEqual({
        ok: false,
        issues: [closedAlone, ...answer.issues.slice(1)],
      });
    }
    // What is refused for another reason asks nothing of anyone.
    const fetch = around("*");
    const untitled = { resource: shut, parts, formats: ["html"] };
    expect((await linksOf(untitled, fetch)).told.ok).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });

  /*
   * Annotations named by their address say nothing of the work they are on: on one that its
   * museum keeps to itself, they had a link for anyone, and every step of a page that opens
   * on an error (2027-01-01).
   */
  it("is found under annotations that are named by their address", async () => {
    const resource = "https://www.jane-halloran.org/boats/annotations.json";
    const asked = { title: "Two boats", resource, parts };
    const on = (work: string, more: object = {}) =>
      around("*", { [resource]: { id: resource, ...more, ...noted(work) } });
    expect(
      (await linksOf({ ...asked, formats: ["link"] }, on(shut))).told,
    ).toEqual({ ok: false, issues: [closedAlone] });
    const { answer, told } = await linksOf(
      { ...asked, site: "nulib/boats" },
      on(shut),
    );
    expect(answer.online.steps.length).toBeGreaterThan(3);
    expect(told.online).toBe(false);
    expect(told.notes[0].says).toMatch(/leaves out how to put it online\.$/);
    // On a work that others may read, or where they are not to be had, it is as it was.
    for (const fetch of [on(shown), around("*"), around(503)]) {
      const { answer, told } = await linksOf(asked, fetch);
      expect(told).toEqual(answer);
    }
    // On the page's own website, which it reads whatever that says, as most send no header.
    const site = "https://www.jane-halloran.org/prints/";
    const own = sites(
      {
        "www.jane-halloran.org": undefined,
        "iiif.harbor-museum.org": undefined,
      },
      { [resource]: noted(shut) },
    );
    const page = await linksOf({ ...asked, site }, own);
    expect(page.told.notes[0].says).toContain(
      `${harbor} lets no other site read its record, so a page with it `,
    );
    // The work is asked for as the annotations were, and each of them once.
    const fetch = on(shut);
    await linksOf(asked, fetch);
    expect(fetch.mock.calls.map(([address]) => address)).toEqual([
      resource,
      shut,
    ]);
  });

  it("reads no more of a record than says that it is not annotations", async () => {
    let read = 0;
    const fetch = vi.fn<typeof globalThis.fetch>(
      async () =>
        new Response(
          new ReadableStream({
            pull(controller) {
              read += 1;
              controller.enqueue(
                new TextEncoder().encode(
                  read > 1
                    ? " ".repeat(10_000)
                    : `{"id":"${shown}","type":"Manifest","items":[`,
                ),
              );
            },
          }),
          { headers: { "access-control-allow-origin": "*" } },
        ),
    );
    await linksOf({ title: "A boat", resource: shown, parts }, fetch);
    expect(read).toBeLessThan(4);
    // Nor of annotations that have no end.
    read = 1;
    const endless = vi.fn<typeof globalThis.fetch>(
      async () =>
        new Response(
          new ReadableStream({
            start(controller) {
              controller.enqueue(
                new TextEncoder().encode('{"type":"AnnotationPage","items":['),
              );
            },
            pull(controller) {
              read += 1;
              controller.enqueue(new TextEncoder().encode(" ".repeat(10_000)));
            },
          }),
          { headers: { "access-control-allow-origin": "*" } },
        ),
    );
    const { answer, told } = await linksOf(
      { title: "A boat", resource: shown, parts },
      endless,
    );
    expect(told).toEqual(answer);
    expect(read).toBeLessThan(110);
  });

  /* A site may answer as it likes: each piece searched with all before it held the server. */
  it("takes no longer for what comes a few letters at a time", async () => {
    const pieces = (of: (at: number) => string, count: number) =>
      vi.fn<typeof globalThis.fetch>(async () => {
        let at = 0;
        return new Response(
          new ReadableStream({
            pull(controller) {
              if (at === count) return controller.close();
              controller.enqueue(new TextEncoder().encode(of(at)));
              at += 1;
            },
          }),
          { headers: { "access-control-allow-origin": "*" } },
        );
      });
    const slow = pieces(() => ' "type"', 100_000);
    const from = performance.now();
    await linksOf({ title: "A boat", resource: shown, parts }, slow);
    expect(performance.now() - from).toBeLessThan(2_500);
    // And its type is found however it is cut.
    const whole = JSON.stringify({ id: shown, ...noted(shut) });
    const { told } = await linksOf(
      { title: "A boat", resource: shown, parts, formats: ["link"] },
      vi.fn<typeof globalThis.fetch>((input, init) =>
        String(input) === shown
          ? pieces((at) => whole[at], whole.length)(input, init)
          : around("*")(input, init),
      ),
    );
    expect(told).toEqual({ ok: false, issues: [closedAlone] });
  });

  /*
   * A page that reads its annotations at an address is given none of them by a site that
   * keeps them to itself, and shows the work alone, with no word of it. Nor had the answer
   * any (2027-01-01).
   */
  it("says of annotations a page reads at their address where it will have none", async () => {
    const annotations = "https://www.jane-halloran.org/boats/annotations.json";
    const asked = {
      title: "Two boats",
      resource: shown,
      parts,
      root: { annotations },
      site: "nulib/boats",
    };
    for (const [jane, says] of [
      [
        undefined,
        /^https:\/\/www\.jane-halloran\.org lets no other site read the annotations at https:\/\/\S+\.json, so a page that reads them there shows none of them, .* Give their JSON in place of that address, .* `Access-Control-Allow-Origin: \*` with them\.$/,
      ],
      [
        404,
        /^Nothing is at https:\/\/\S+\.json, its site answered, so a page /,
      ],
      [
        403,
        /^https:\/\/www\.jane-halloran\.org gave Clover's server none .* Have the user open the page once before they send it: /,
      ],
    ] as const) {
      const { answer, told } = await linksOf(asked, around(jane));
      expect(told.notes).toEqual([
        { level: "note", at: "annotations", says: expect.stringMatching(says) },
        ...answer.notes,
      ]);
      expect([told.online, told.files]).toEqual([answer.online, answer.files]);
    }
    for (const [more, fetch] of [
      [{}, around("*")],
      [{}, around(503)],
      // The page's own site lets its page read them, and those to go there are not there yet.
      [{ site: "https://www.jane-halloran.org/prints/" }, around(undefined)],
      [{ site: "https://www.jane-halloran.org/boats/" }, around(404)],
    ] as const) {
      const { answer, told } = await linksOf({ ...asked, ...more }, fetch);
      expect(told).toEqual(answer);
    }
    // Over a work that no other site may read, there is nothing to say of them.
    const { told } = await linksOf(
      { ...asked, resource: shut },
      around(undefined),
    );
    expect(told.notes.map(({ at }: { at: string }) => at)).not.toContain(
      "annotations",
    );
  });

  /*
   * Annotations given back with the address they have were to be sent by it "to anyone else",
   * with a link that opened on an error: their own site lets no other read them, or the
   * museum of the one print of two that they are on does not (2027-01-01).
   */
  it("gives no link to annotations by the address they have, where it opens none", async () => {
    const id = "https://www.jane-halloran.org/boats/annotations.json";
    const asked = (work: string, more: object = {}) => ({
      title: "Two boats",
      resource: work,
      parts,
      root: { annotations: { ...noted(work), id } },
      ...more,
    });
    const BY_ADDRESS = / already, \S+ If .* to anyone else `https:\S+`, which /;
    const SHORT =
      "They have an address already, https://www.jane-halloran.org/boats/annotations.json. If the user put them there, send that to whoever will name it in a Manifest of their own: it shows them as they are there, changed or not.";
    const textOf = ({ notes, issues }: any) =>
      (notes ?? issues).map(({ says }: { says: string }) => says).join("\n");
    for (const formats of [["link"], ["html", "json"]]) {
      const open = await linksOf(asked(shown, { formats }), around("*"));
      expect(textOf(open.answer)).toMatch(BY_ADDRESS);
      expect(open.told).toEqual(open.answer);
      for (const jane of [undefined, 404]) {
        const { answer, told } = await linksOf(
          asked(shown, { formats }),
          around(jane),
        );
        // The link that holds them is as good as it was.
        expect(told.online).toEqual(answer.online);
        expect(textOf(told)).not.toContain("They have an address already");
        expect(textOf(told)).not.toMatch(/ {2}/);
        expect(textOf(told)).toContain("`online.open` is a link to send now:");
        expect(
          told.notes[0].says.startsWith(
            "https://www.jane-halloran.org lets no other site read the annotations",
          ),
        ).toBe(jane === undefined);
      }
      // Where that site refused the server, a person tries that address before they send it.
      const refused = await linksOf(asked(shown, { formats }), around(403));
      expect(refused.told).toEqual({
        ...refused.answer,
        notes: expect.arrayContaining([
          ...refused.answer.notes,
          {
            level: "note",
            at: "annotations",
            says: `https://www.jane-halloran.org gave Clover's server none of the annotations at ${id}, which may be only a check on servers. Have the user open them from there in Clover once before they send that address.`,
          },
        ]),
      });
      // Of two works, on the one that is closed: whoever names them may still show them.
      const two = {
        ...asked(shut, { formats }),
        resource: undefined,
        resources: [shut, shown],
      };
      const { told } = await linksOf(two, around("*"));
      if (formats.includes("html")) {
        expect(textOf(told)).toContain(SHORT);
        expect(textOf(told)).not.toMatch(BY_ADDRESS);
      } else expect(told).toEqual({ ok: false, issues: [closedAlone] });
    }
    // In two sets, where the answer is that there is no link, as in any other.
    const sets = asked(shown, {
      root: { annotations: [{ ...noted(shown), id }, noted(shown)] },
      formats: ["link"],
    });
    const { answer, told } = await linksOf(sets, around(undefined));
    expect(textOf(answer)).toMatch(BY_ADDRESS);
    expect(textOf(told)).toMatch(/^There is no link to these annotations /);
    expect(textOf(told)).not.toContain("They have an address already");
  });

  it("says why it gives no link to annotations on a work that only they name", async () => {
    const beside = {
      title: "Two boats",
      resource: shown,
      parts,
      root: { annotations: noted(shut) },
    };
    const { answer, open, told } = await linksOf(beside, around("*"));
    expect(answer.online.open).toBeDefined();
    expect(open).toBeUndefined();
    expect(told.notes[0]).toEqual({ ...closedAlone, level: "note" });
  });

  it("is said of a work that a story goes on to", async () => {
    const story = (manifestId: string) => ({
      title: "Two boats",
      resource: shown,
      parts: [
        { part: "Body" },
        {
          part: "Passage",
          props: { manifestId, target: `${manifestId}/canvas/1#xywh=1,1,9,9` },
          children: [{ part: "Value", props: { value: "Her hull" } }],
        },
      ],
    });
    const { answer, told } = await linksOf(story(shut), around("*"));
    expect(told.notes[0].says).toMatch(
      /^https:\/\/iiif\.harbor-museum\.org lets no other site read its record, so a page /,
    );
    expect(told.online).toEqual(answer.online);
    const other = await linksOf(story(shown), around("*"));
    expect(other.told).toEqual(other.answer);
  });

  /** What lets any site read it, but what is at those addresses, which is not there. */
  const without = (...lost: string[]) =>
    vi.fn<typeof globalThis.fetch>(
      async (input) =>
        new Response("{}", {
          status: lost.includes(String(input)) ? 404 : 200,
          headers: { "access-control-allow-origin": "*" },
        }),
    );

  /*
   * One work was asked for of each site, the last: where a story opens on one that is gone
   * and goes on to two that are there, nothing was said of it. Nor was any more of the first
   * of two sets of annotations (2027-01-01).
   */
  it("is asked of each work that a story opens on or goes on to, and of each set beside it", async () => {
    const works = [1, 2, 3].map(
      (at) => `https://iiif.river-museum.org/works/${at}/manifest.json`,
    );
    const sets = ["boats", "flags"].map(
      (set) => `https://www.jane-halloran.org/${set}/annotations.json`,
    );
    const story = {
      title: "Three boats",
      resource: works[0],
      root: { annotations: sets },
      parts: [
        { part: "Body" },
        ...works.map((manifestId) => ({
          part: "Passage",
          props: { manifestId, target: `${manifestId}/canvas/1#xywh=1,1,9,9` },
          children: [{ part: "Value", props: { value: "Her hull" } }],
        })),
      ],
    };
    for (const lost of [...works, ...sets]) {
      const fetch = without(lost);
      const { told } = await linksOf(story, fetch);
      const says = told.notes.map((each: { says: string }) => each.says);
      expect(
        says.filter((each: string) => /^Nothing is at /.test(each)),
      ).toEqual([expect.stringContaining(`Nothing is at ${lost}, its site `)]);
      expect(new Set(fetch.mock.calls.map(([address]) => address))).toEqual(
        new Set([...works, ...sets]),
      );
      expect(fetch).toHaveBeenCalledTimes(works.length + sets.length);
    }
  });

  /*
   * What is at an address is its author's to write. A page of annotations on 10,537 works,
   * each on a site of its own, had the server for everyone ask them all, for a call of 74
   * bytes, and its answer was 5 MB (2027-01-01).
   */
  it("asks for two dozen addresses at the most, whatever is at one", async () => {
    const page = "https://www.jane-halloran.org/boats/annotations.json";
    const holding = (count: number, sites = count) =>
      JSON.stringify({
        id: page,
        type: "AnnotationPage",
        items: Array.from({ length: count }, (_, at) => ({
          type: "Annotation",
          target: {
            partOf: [
              // A site for each, and a port is one too; or many on the last of them.
              at < sites && at % 2
                ? { id: `https://m${at}.example.org/`, type: "Manifest" }
                : {
                    id: `https://example.org:${Math.min(at, sites) + 1}/${at}`,
                    type: "Manifest",
                  },
            ],
          },
        })),
      });
    const asked = { resource: page, viewer: {}, formats: ["link"] };
    for (const [status, count, sites] of [
      [200, 9_000, 9_000],
      [404, 9_000, 9_000],
      [200, 9_000, 4_500],
      [200, 24, 24],
    ] as const) {
      const held = holding(count, sites);
      expect(held.length).toBeLessThan(1_000_000);
      const fetch = vi.fn<typeof globalThis.fetch>(
        async (input) =>
          new Response(input === page ? held : "{}", {
            status: input === page ? 200 : status,
            headers: { "access-control-allow-origin": "*" },
          }),
      );
      const from = performance.now();
      const { told } = await linksOf(asked, fetch);
      expect(performance.now() - from).toBeLessThan(3_000);
      expect(fetch).toHaveBeenCalledTimes(MOST_ASKED);
      expect(fetch.mock.calls[0][0]).toBe(page);
      // It says how many it left, and no more of them.
      const left = Math.min(count, sites + 1) - (MOST_ASKED - 1);
      const says = told.notes.map((each: { says: string }) => each.says);
      expect(
        says.filter((each: string) => /^Clover's server /.test(each)),
      ).toEqual([
        expect.stringMatching(
          new RegExp(
            `^Clover's server asks for 24 addresses at the most in one call, and had no room for ${left} more\\. `,
          ),
        ),
      ]);
      expect(JSON.stringify(told).length).toBeLessThan(12_000);
      // So the link is one to try first, as where a work is gone.
      expect(told.online.open).toBeDefined();
      expect(says).toContainEqual(
        expect.stringMatching(/ is a link to try first, then send: /),
      );
    }
  });

  it("asks for the annotations beside a gallery before all it has", async () => {
    const annotations = "https://www.jane-halloran.org/boats/annotations.json";
    const gallery = (count: number) => ({
      title: "Boats, from as many museums",
      resource: {
        id: "https://example.org/boats",
        type: "Collection",
        label: { en: ["Boats"] },
        items: Array.from({ length: count }, (_, at) => ({
          id: `https://iiif.museum-${at}.org/works/1/manifest.json`,
          type: "Manifest",
          label: { en: [`Boat ${at + 1}`] },
        })),
      },
      viewer: { template: "gallery", props: { annotations } },
    });
    const said = async (count: number) => {
      const fetch = without(annotations);
      const says = await saidOf(gallery(count), fetch);
      expect(fetch).toHaveBeenCalledTimes(Math.min(count + 1, MOST_ASKED));
      return says.map(({ says }) => says);
    };
    // As many as a preview gathers, and the annotations beside them, are all asked for.
    expect(await said(MOST_GATHERED)).toEqual([
      expect.stringContaining(`Nothing is at ${annotations}, its site `),
    ]);
    expect(await said(40)).toEqual([
      expect.stringMatching(/ had no room for 17 more\. /),
      expect.stringContaining(`Nothing is at ${annotations}, its site `),
    ]);
    // It is said where there is no link yet too.
    const link = { ...gallery(40), formats: ["link"] };
    const { told } = await linksOf(link, without());
    expect(told).toMatchObject({ ok: false });
    expect(told.issues.at(-1).says).toMatch(/ had no room for 17 more\. /);
  });

  /** Each address as its site answers a page elsewhere: open, closed, or a status. */
  const answering = (said: (address: string) => "open" | "closed" | number) =>
    vi.fn<typeof globalThis.fetch>(async (input) => {
      const each = said(String(input));
      return new Response("{}", {
        status: typeof each === "number" ? each : 200,
        headers: each === "open" ? { "access-control-allow-origin": "*" } : {},
      });
    });

  /*
   * 24 sets of annotations, a file for each page of a book, left no room for the book, whose
   * library keeps its record to itself: nothing was said of it, and the steps to put online a
   * page that opens on an error were given (2027-01-01).
   */
  it("asks for the works a page is made of before all the annotations beside them", async () => {
    const annotations = Array.from(
      { length: MOST_ASKED },
      (_, at) => `https://www.jane-halloran.org/pages/${at}.json`,
    );
    const book = { title: "A ship's log", parts, root: { annotations } };
    const fetch = answering((each) =>
      new URL(each).origin === harbor ? "closed" : "open",
    );
    const online = { ...book, resource: shut, site: "nulib/log" };
    const { answer, told } = await linksOf(online, fetch);
    expect(fetch).toHaveBeenCalledTimes(MOST_ASKED);
    expect(answer.online.steps.length).toBeGreaterThan(0);
    expect(told.online).toBe(false);
    expect(told.notes[0].says).toMatch(
      /^https:\/\/iiif\.harbor-museum\.org lets no other site .* leaves out how to put it online\.$/,
    );
    // As it is of the second of two, and where a link alone is asked for.
    for (const asked of [
      { ...book, resources: [shown, shut] },
      { ...book, resource: shut, formats: ["link"] },
    ]) {
      const { told } = await linksOf(asked, fetch);
      expect(JSON.stringify(told.notes ?? told.issues)).toContain(
        `${harbor} lets no other site read its record`,
      );
    }
  });

  /*
   * A museum that lets any site read its annotations, and its records none: what it said of
   * the one was taken for the other, and a link that opens on an error was "for anyone"
   * (2027-01-01).
   */
  it("takes nothing a site says of its annotations for what it says of its works", async () => {
    const [one, two] = [noted(shut), noted(`${harbor}/works/3/manifest.json`)];
    const id = `${harbor}/annotations/1.json`;
    const annotations = { ...one, id, items: [...one.items, ...two.items] };
    const asked = { title: "Boats", resource: shown, parts };
    const fetch = answering((each) =>
      new URL(each).origin === harbor && each !== id ? "closed" : "open",
    );
    const { answer, told, open } = await linksOf(
      { ...asked, root: { annotations } },
      fetch,
    );
    expect(answer.online.open).toBeDefined();
    expect(open).toBeUndefined();
    expect(JSON.stringify(told.notes)).toContain(
      `${harbor} lets no other site read its record, so a link to it `,
    );
    // Nor of a set that is closed itself, where another is on a work there that is not.
    const set = (at: number) => `${harbor}/annotations/${at}.json`;
    const work = (at: number) => `${harbor}/works/${at}/manifest.json`;
    const resources = [set(3), set(4), set(5)];
    const beside = await linksOf(
      { title: "Boats", resources, viewer: {}, formats: ["link"] },
      vi.fn<typeof globalThis.fetch>(async (input) => {
        const at = resources.indexOf(String(input));
        return new Response(JSON.stringify(at < 0 ? {} : noted(work(at))), {
          headers: at === 0 ? {} : { "access-control-allow-origin": "*" },
        });
      }),
    );
    const given = JSON.stringify(beside.told);
    expect(given).toContain(`none for ${set(3)}`);
    for (const open of [set(4), set(5)])
      expect(given).toContain(`iiif-content=${encodeURIComponent(open)}`);
    // Nor of a set that the page shows by itself, which that site lets its own pages read.
    const site = "https://www.example.edu/boats/";
    const own = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const asks = new Headers(init?.headers).get("origin")!;
      const lets = String(input) === id ? new URL(site).origin : asks;
      return new Response(JSON.stringify(String(input) === id ? one : {}), {
        headers: { "access-control-allow-origin": lets },
      });
    });
    const { last } = await linksOf(
      {
        title: "Boats",
        resource: id,
        viewer: { props: { annotations: two } },
        site,
      },
      own,
    );
    expect(last?.at).toMatch(/\?iiif-content=/);
  });

  /*
   * Clover opens annotations on the first work they are on, and goes on from there. On two
   * prints, the first of them closed, their link was "for anyone", and opened on the error;
   * the other way about, nobody was told that it goes on to one (2027-01-02).
   */
  it("gives a link by the first work it opens, and says what it goes on to", async () => {
    const both = (first: string, second: string) => ({
      ...noted(first),
      items: [...noted(first).items, ...noted(second).items],
    });
    const closed = `${harbor} lets no other site read its record, so a link to it `;
    const says = ({ notes, issues }: any) =>
      (notes ?? issues).map(({ says }: { says: string }) => says).join("\n");
    for (const site of [undefined, "nulib/boats"]) {
      const asked = { title: "Boats", resource: shown, parts, site };
      const shutFirst = await linksOf(
        { ...asked, root: { annotations: both(shut, shown) } },
        around("*"),
      );
      const openFirst = await linksOf(
        { ...asked, root: { annotations: both(shown, shut) } },
        around("*"),
      );
      const linkOf = ({ open, last }: typeof openFirst) =>
        site ? last?.at : open;
      expect(linkOf(shutFirst)).toBeUndefined();
      expect(linkOf(openFirst)).toMatch(/\?iiif-content=/);
      for (const { told } of [shutFirst, openFirst])
        expect(says(told).split(closed)).toHaveLength(2);
      if (!site)
        expect(says(openFirst.told)).toContain(
          "`online.open` is a link to try first, then send:",
        );
    }
    // Where there is no link until they are online, but one by the address they have.
    const id = "https://www.jane-halloran.org/boats/annotations.json";
    const sets = [{ ...both(shown, shut), id }, noted(shown)];
    const refused = await linksOf(
      {
        title: "Boats",
        resource: shown,
        parts,
        root: { annotations: sets },
        formats: ["link"],
      },
      around("*"),
    );
    expect(refused.told.ok).toBe(false);
    expect(says(refused.told)).toContain("to anyone else `https:");
    expect(says(refused.told).split(closed)).toHaveLength(2);
    // One that is not there is said, though its site has another under annotations.
    const page = `${new URL(shown).origin}/annotations/1.json`;
    const lost = `${harbor}/works/9/manifest.json`;
    const beside = await linksOf(
      { title: "Boats", resources: [page, both(lost, shown)], viewer: {} },
      vi.fn<typeof globalThis.fetch>(async (input) => {
        const held = String(input) === page ? noted(shut) : {};
        return new Response(JSON.stringify(held), {
          status: String(input) === lost ? 404 : 200,
          headers: { "access-control-allow-origin": "*" },
        });
      }),
    );
    expect(says(beside.told)).toContain(`Nothing is at ${lost}, its site `);
    // And of one that the page's own site alone may read, which the page shows.
    const www = "https://www.harbor-library.org";
    const street = `${www}/works/abc/manifest.json`;
    const { told, last } = await linksOf(
      {
        title: "A street",
        resource: street,
        parts,
        root: { annotations: both(shown, street) },
        site: `${www}/exhibits/street/`,
      },
      sites({
        "www.harbor-library.org": undefined,
        "iiif.river-museum.org": "*",
      }),
    );
    expect(last?.at).toMatch(/\?iiif-content=/);
    expect(told.notes[0].says).toMatch(
      /^https:\/\/www\.harbor-library\.org lets the page's own site read /,
    );
  });

  /*
   * A work that only the annotations are on, gone: the link that opens them there was "for
   * anyone", with no word of it. And online, where that work's site was never asked, the step
   * that shares them had one that opens on an error (2027-01-01).
   */
  it("is said of a work that only a link opens", async () => {
    const asked = {
      title: "Boats",
      resource: shown,
      parts,
      root: { annotations: noted(shut) },
    };
    // On a site that no other of the page's works is on, and on one that has them too.
    for (const resource of [shown, `${harbor}/works/3/manifest.json`])
      for (const [status, words] of [
        [404, `Nothing is at ${shut}, its site answered, so a link to it `],
        [403, `${harbor} gave Clover's server no record, `],
      ] as const) {
        const { told, open } = await linksOf(
          { ...asked, resource },
          answering((each) => (each === shut ? status : "open")),
        );
        expect(open).toBeDefined();
        const says = told.notes.map((each: { says: string }) => each.says);
        expect(says[0]).toContain(words);
        expect(says).toContainEqual(
          expect.stringMatching(/ is a link to try first, then send: /),
        );
      }
    // Where that site keeps all it has to itself, it is said once.
    const whole = { ...asked, resource: `${harbor}/works/3/manifest.json` };
    const { told: once } = await linksOf(
      whole,
      answering(() => "closed"),
    );
    expect(JSON.stringify(once.notes).match(/lets no other site/g)).toEqual([
      "lets no other site",
    ]);
    const closed = answering((each) => (each === shut ? "closed" : "open"));
    const site = { ...asked, site: "nulib/boats" };
    const { answer, told, last } = await linksOf(site, closed);
    expect(answer.online.steps.at(-1).at).toMatch(/\?iiif-content=/);
    expect(last?.at).toBeUndefined();
    expect(JSON.stringify(told.notes)).toContain(
      `${harbor} lets no other site read its record, so a link to it `,
    );
  });

  it("is asked of a layout whose lists are given as nothing", async () => {
    const asked = { resource: OPEN, viewer: {}, parts: null, resources: null };
    expect(await saidOf(asked, fetch)).toEqual([]);
  });

  it("is not guessed at where its site does not answer, or can't just then", async () => {
    for (const answer of [429, 500, 503])
      expect(
        await saidOf(
          { resource: CLOSED },
          sites({ "closed.example.org": answer }),
        ),
      ).toEqual([]);
    expect(await saidOf({ resource: CLOSED }, sites({}))).toEqual([]);
  });
});

import { describe, expect, it, vi } from "vitest";

import { type Exported, exportLayout } from "./export";
import { SITE_NOTE } from "./layout";
import { Refused } from "./read-resource";
import {
  ENGINE_TOOLS,
  type EngineTool,
  isEngineTool,
  layoutGiven,
  runTool,
} from "./run";
import { structureOf } from "./structure";
import { suggest } from "./suggest";
import { type Composed, compose } from "./write";

const ADDRESS = "https://example.org/iiif/manifest.json";

const MANIFEST = {
  "@context": "http://iiif.io/api/presentation/3/context.json",
  id: ADDRESS,
  type: "Manifest",
  label: { en: ["A label"] },
  items: [{ id: `${ADDRESS}/canvas/1`, type: "Canvas" }],
};

/** A fetch that answers with the Manifest, and remembers how it was asked. */
const answering = () =>
  vi.fn<typeof globalThis.fetch>(
    async () => new Response(JSON.stringify(MANIFEST)),
  );

/**
 * A Manifest as a person makes one for a gallery in a conversation (#488), at an address
 * that answers nothing: three Canvases of different sizes, each painted with a reduced
 * image and the image service it came from, with commenting annotations on regions of
 * each, embedded.
 */
const GALLERY_AT = "https://gallery.invalid/iiif/gallery";
const canvasOf = (
  name: string,
  [width, height]: [number, number],
  service: "ImageService2" | "ImageService3",
  comments: number,
) => {
  const canvas = `${GALLERY_AT}/canvas/${name}`;
  const server = `https://images.example.org/iiif/${name}`;
  return {
    id: canvas,
    type: "Canvas",
    label: { en: [`The ${name}`] },
    width,
    height,
    items: [
      {
        id: `${canvas}/painting`,
        type: "AnnotationPage",
        items: [
          {
            id: `${canvas}/painting/image`,
            type: "Annotation",
            motivation: "painting",
            target: canvas,
            body: {
              id: `${server}/full/!960,960/0/default.jpg`,
              type: "Image",
              format: "image/jpeg",
              service: [
                {
                  id: server,
                  type: service,
                  profile:
                    service === "ImageService2"
                      ? "http://iiif.io/api/image/2/level2.json"
                      : "level2",
                },
              ],
            },
          },
        ],
      },
    ],
    annotations: [
      {
        id: `${canvas}/annotations`,
        type: "AnnotationPage",
        items: Array.from({ length: comments }, (_, n) => ({
          id: `${canvas}/annotation/${n + 1}`,
          type: "Annotation",
          motivation: "commenting",
          body: {
            type: "TextualBody",
            format: "text/plain",
            language: "en",
            value: `Region ${n + 1}\nA comment on the ${name}.`,
          },
          target: `${canvas}#xywh=${(n + 1) * 100},${(n + 1) * 150},300,200`,
        })),
      },
    ],
  };
};
const GALLERY = {
  "@context": "http://iiif.io/api/presentation/3/context.json",
  id: `${GALLERY_AT}/manifest.json`,
  type: "Manifest",
  label: { en: ["A gallery made in the conversation"] },
  items: [
    canvasOf("painting", [2003, 2500], "ImageService2", 5),
    canvasOf("lithograph", [8350, 12000], "ImageService3", 4),
    canvasOf("photograph", [3385, 3744], "ImageService3", 4),
  ],
};

describe("runTool", () => {
  it("knows the tools the engine answers with no page", () => {
    expect([...ENGINE_TOOLS]).toEqual([
      "clover_suggest_layout",
      "clover_compose_layout",
      "clover_export_layout",
    ]);
    expect(ENGINE_TOOLS.every(isEngineTool)).toBe(true);
    // A preview is drawn on a page.
    expect(isEngineTool("clover_preview_layout")).toBe(false);
  });

  it("answers each as the engine does", async () => {
    expect(await runTool("clover_suggest_layout", {})).toEqual(suggest({}));
    const needs = { needs: ["captions", "search"] };
    expect(await runTool("clover_suggest_layout", needs)).toEqual(
      suggest(needs),
    );
    const layout = {
      resource: ADDRESS,
      parts: [{ part: "Label" }, { part: "Body" }, { part: "Items" }],
    };
    expect(await runTool("clover_compose_layout", layout)).toEqual(
      compose(layout, "react"),
    );
    expect(
      await runTool("clover_compose_layout", { ...layout, flavor: "html" }),
    ).toEqual(compose(layout, "html"));
    const asked = { ...layout, formats: ["react", "json"], title: "A book" };
    expect(await runTool("clover_export_layout", asked)).toEqual(
      exportLayout(asked),
    );
  });

  /*
   * A preview takes its layout by name and answers with one (Clover for MCP servers'),
   * while these take a layout's fields by themselves: handed on as it came, it failed.
   */
  it("reads a layout given by its name as one given by itself", async () => {
    const layout = {
      resource: ADDRESS,
      parts: [{ part: "Label" }, { part: "Body" }],
    };
    for (const flavor of ["react", "html"])
      expect(
        await runTool("clover_compose_layout", { layout, flavor }),
      ).toEqual(await runTool("clover_compose_layout", { ...layout, flavor }));
    const asked = { formats: ["html", "json"], title: "A book" };
    expect(await runTool("clover_export_layout", { layout, ...asked })).toEqual(
      await runTool("clover_export_layout", { ...layout, ...asked }),
    );
    // What is said beside it stands before its own, as a saved layout has its title.
    expect(
      await runTool("clover_export_layout", {
        layout: { ...layout, title: "As it was saved" },
        ...asked,
      }),
    ).toEqual(await runTool("clover_export_layout", { ...layout, ...asked }));
    expect(layoutGiven({ layout, resource: "another" })).toEqual({
      ...layout,
      resource: "another",
    });
    // Wrong in it is wrong where it is, and what is no layout is told so.
    expect(
      await runTool("clover_compose_layout", {
        layout: { parts: [{ part: "Nope" }] },
      }),
    ).toMatchObject({ ok: false, issues: [{ at: "parts[0].part" }] });
    for (const layout of ["parts", 5, null, [{ part: "Body" }]])
      expect(
        await runTool("clover_compose_layout", { layout }),
        JSON.stringify(layout),
      ).toMatchObject({ ok: false });
  });

  it("takes whatever it is given, and answers what is wrong with it", async () => {
    for (const nothing of [undefined, null, "captions", 5, []])
      expect(await runTool("clover_suggest_layout", nothing)).toEqual(
        suggest({}),
      );
    expect(await runTool("clover_suggest_layout", { resource: 5 })).toEqual({
      ok: false,
      says: "Give a IIIF resource's address on the web (https://…), a content state, or the resource itself, as JSON.",
    });
    expect(
      await runTool("clover_compose_layout", { parts: [{ part: "Nope" }] }),
    ).toMatchObject({ ok: false, issues: [{ at: "parts[0].part" }] });
    expect(
      await runTool("clover_export_layout", { parts: [{ part: "Nope" }] }),
    ).toMatchObject({ ok: false, issues: [{ at: "parts[0].part" }] });
  });

  /*
   * A `query` was answered as if nothing had been asked, a `format` as every format, and
   * a look as if it were worn, each `ok`, until 2026-12-21.
   */
  it("says an argument it does not take, never answering as if it had read it", async () => {
    const parts = [{ part: "Body" }];
    const said = async (tool: EngineTool, input: unknown) => {
      const fetch = answering();
      const answer = (await runTool(tool, input, { fetch })) as {
        ok: boolean;
        issues?: { at: string; says: string }[];
      };
      expect(answer.ok, JSON.stringify(input)).toBe(false);
      // Refused before anything is read.
      expect(fetch).not.toHaveBeenCalled();
      return answer.issues!.map(({ at, says }) => [at, says]);
    };
    const SUGGEST =
      "`clover_suggest_layout` takes `needs` and `resource`, and nothing else.";
    for (const [key, near] of [
      ["query", ""],
      ["manifest", ""],
      ["need", " Did you mean `needs`?"],
      ["resources", " Did you mean `resource`?"],
    ])
      expect(
        await said("clover_suggest_layout", { [key]: "3d", needs: null }),
        key,
      ).toEqual([[key, `${SUGGEST}${near}`]]);
    expect(
      await said("clover_suggest_layout", { resource: ADDRESS, depth: 2 }),
    ).toEqual([["depth", SUGGEST]]);

    const page = {
      resource: "https://example.org/manifest",
      parts,
      title: "A page",
    };
    const EXPORT =
      "`clover_export_layout` takes `resource`, `resources`, `title`, `context`, `viewer`, `root`, `styling`, `parts`, `formats` and `site`, and nothing else.";
    expect(
      await said("clover_export_layout", { ...page, format: "react" }),
    ).toEqual([["format", `${EXPORT} Did you mean \`formats\`?`]]);
    // A look goes in `styling`, which says what is wrong in it at its place.
    expect(
      await said("clover_export_layout", { ...page, theme: "dark" }),
    ).toEqual([
      [
        "theme",
        expect.stringMatching(/nothing else\. A look goes in `styling`: /),
      ],
    ]);
    expect(
      await said("clover_export_layout", {
        ...page,
        styling: { accent: "red", colors: ["#4e2a84"] },
      }),
    ).toEqual([
      ["styling.colors", expect.stringMatching(/^`styling` takes `theme`, /)],
      [
        "styling.accent",
        expect.stringMatching(/^`accent` is a color as a hex/),
      ],
    ]);
    // In a layout given by its name, as beside it; with what else is wrong in one answer.
    expect(
      await said("clover_compose_layout", {
        layout: { parts: [{ part: "Nope" }], columns: 2 },
        format: "html",
      }),
    ).toEqual([
      ["columns", expect.stringMatching(/^`clover_compose_layout` takes /)],
      ["format", expect.stringMatching(/ and `flavor`, and nothing else\.$/)],
      ["parts[0].part", expect.stringMatching(/no part `Nope`/)],
    ]);
    expect(
      await said("clover_compose_layout", { layout: '{ "parts": [] }' }),
    ).toEqual([
      ["layout", expect.stringMatching(/A layout is an object/)],
      ["", expect.stringMatching(/^Give `parts`/)],
    ]);
  });

  it("reads a flavor by its name in any case, and says what they are of another", async () => {
    const parts = [{ part: "Body" }];
    expect(
      await runTool("clover_compose_layout", { parts, flavor: "HTML" }),
    ).toEqual(compose({ parts }, "html"));
    // Another was written in React, and said to hold.
    expect(
      await runTool("clover_compose_layout", { parts, flavor: "vue" }),
    ).toEqual({
      ok: false,
      issues: [
        {
          level: "error",
          at: "flavor",
          says: "The flavors are react, and html, for Clover's web components.",
        },
      ],
    });
  });

  it("passes over what a host adds of its own to every call, which its agent never sent", async () => {
    const parts = [{ part: "Body" }];
    // n8n's MCP client sends these with every call, and `_` starts a host's own by custom.
    const host = {
      sessionId: "a1",
      action: "sendMessage",
      chatInput: "Show me the wave",
      toolCallId: "call_1",
      _meta: { progressToken: 1 },
      _caller: "a host",
    };
    for (const [tool, input] of [
      ["clover_suggest_layout", { needs: ["3d"] }],
      ["clover_compose_layout", { parts, flavor: "html" }],
      ["clover_export_layout", { parts, formats: ["json"] }],
    ] as const) {
      const answer = await runTool(tool, input);
      expect(answer).toMatchObject({ ok: true });
      expect(await runTool(tool, { ...input, ...host }), tool).toEqual(answer);
    }
  });

  it("reads a resource with the fetch it is given, and no other", async () => {
    const page = vi.spyOn(globalThis, "fetch");
    const fetch = answering();
    const given = { needs: ["metadata"], resource: ADDRESS };
    const answer = await runTool("clover_suggest_layout", given, { fetch });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][0]).toBe(ADDRESS);
    expect(page).not.toHaveBeenCalled();
    page.mockRestore();
    expect(answer).toEqual(
      suggest(given, {
        address: ADDRESS,
        structure: structureOf(MANIFEST)!,
      }),
    );
    expect(answer).toMatchObject({ ok: true, resource: { untrusted: true } });
  });

  it("reads a resource given whole, as JSON, as it is, and fetches nothing for it", async () => {
    const fetch = answering();
    const made = { ...MANIFEST, label: { en: ["Made in the conversation"] } };
    for (const resource of [made, JSON.stringify(made)]) {
      const given = { needs: ["metadata"], resource };
      const answer = await runTool("clover_suggest_layout", given, { fetch });
      expect(answer).toEqual(suggest(given, { structure: structureOf(made)! }));
      // Not said again: the layout is to be given it.
      expect(answer).toMatchObject({
        ok: true,
        resource: { untrusted: true, structure: { type: "Manifest" } },
      });
      expect(answer).not.toHaveProperty("resource.address");
      expect(JSON.stringify(answer)).not.toContain("Made in the conversation");
      expect(JSON.stringify(answer)).toContain(
        "The layout leaves out the resource given as JSON",
      );
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it("reads a gallery made in the conversation, and writes it into a module to keep", async () => {
    const fetch = answering();
    for (const resource of [GALLERY, JSON.stringify(GALLERY, null, 2)]) {
      const answer = await runTool(
        "clover_suggest_layout",
        { resource },
        { fetch },
      );
      expect(answer).toMatchObject({
        ok: true,
        resource: {
          untrusted: true,
          structure: {
            type: "Manifest",
            containers: { Canvas: 3 },
            painting: { image: 3 },
            annotations: { embedded: 13, motivations: ["commenting"] },
          },
        },
        has: expect.arrayContaining([
          {
            capability: "image",
            evidence:
              "3 views painted with images, with IIIF Image API services (image-2, image-3, image-level-2)",
          },
          {
            capability: "annotations",
            evidence: "13 annotations (commenting)",
          },
        ]),
      });
    }
    // Its own address answers nothing, and is never asked.
    expect(fetch).not.toHaveBeenCalled();

    const layout = {
      resource: GALLERY,
      parts: [{ part: "Label" }, { part: "Body" }, { part: "Annotations" }],
    };
    /** Every address the code names: the gallery's own, and its images'. */
    const named = (code: string) =>
      [...code.matchAll(/https?:\/\/[^\s"'`<>\\]+/g)].map(([found]) => found);
    const gallery = JSON.stringify(GALLERY);

    // React: a constant the module declares, the gallery as it was given.
    const react = (await runTool("clover_compose_layout", layout)) as Composed;
    if (!react.ok) throw new Error(JSON.stringify(react.issues));
    const declared = /^const resource = (\{[\s\S]*?^\});$/m.exec(react.code);
    expect(declared).not.toBeNull();
    expect(new Function(`return ${declared![1]};`)()).toEqual(GALLERY);
    expect(react.code).toMatch(/<Clover\.Root\s+iiifContent=\{resource\}\s/);
    expect(named(react.code).every((found) => gallery.includes(found))).toBe(
      true,
    );

    // HTML: its JSON in the Root's `iiif-content`, read back as the gallery.
    const html = (await runTool("clover_compose_layout", {
      ...layout,
      flavor: "html",
    })) as Composed;
    if (!html.ok) throw new Error(JSON.stringify(html.issues));
    const attribute = /<clover-root\s+iiif-content='([^']*)'/.exec(html.code);
    expect(attribute).not.toBeNull();
    expect(JSON.parse(attribute![1].replaceAll("&amp;", "&"))).toEqual(GALLERY);
    expect(named(html.code).every((found) => gallery.includes(found))).toBe(
      true,
    );
  });

  /*
   * What is wrong with annotations shared by their own address is that nothing says which
   * Manifest their Canvas is in: a layout's own address may be a Collection's, so it is
   * read once to say so, and only where nothing already does.
   */
  it("reads a layout's work once, where its annotations do not say which Manifest they are in", async () => {
    const target = `${ADDRESS}/canvas/1#xywh=1,2,3,4`;
    const page = (on: unknown) => ({
      type: "AnnotationPage",
      items: [
        {
          type: "Annotation",
          motivation: "commenting",
          body: {
            type: "TextualBody",
            value: "The sign",
            format: "text/plain",
          },
          target: on,
        },
      ],
    });
    const layout = (on?: unknown) => ({
      resource: ADDRESS,
      ...(on !== undefined && { root: { annotations: page(on) } }),
      parts: [{ part: "Body" }, { part: "Annotations" }],
      title: "The sign",
      formats: ["json"],
      site: "nulib/the-sign",
    });
    const partOf = async (
      given: unknown,
      fetch: typeof globalThis.fetch,
    ): Promise<unknown> => {
      const answer = (await runTool("clover_export_layout", given, {
        fetch,
      })) as Exported;
      if (!answer.ok) throw new Error(JSON.stringify(answer.issues));
      const file = answer.files.find(({ path }) => path === "annotations.json");
      return file && JSON.parse(file.content).items[0].target.source?.partOf;
    };
    const asked = answering();
    expect(await partOf(layout(target), asked)).toEqual([
      { id: ADDRESS, type: "Manifest" },
    ]);
    expect(asked).toHaveBeenCalledTimes(1);
    expect(asked.mock.calls[0][0]).toBe(ADDRESS);

    // Said already, or with none to say it of, nothing is read.
    const none = answering();
    const partOfSaid = [{ id: ADDRESS, type: "Manifest" }];
    const said = {
      id: `${ADDRESS}/canvas/1`,
      type: "Canvas",
      partOf: partOfSaid,
    };
    expect(
      await partOf(layout({ type: "SpecificResource", source: said }), none),
    ).toEqual(partOfSaid);
    expect(await partOf(layout(), none)).toBeUndefined();
    // Nor for a call that does not hold.
    await runTool(
      "clover_export_layout",
      { ...layout(target), format: "html" },
      { fetch: none },
    );
    expect(none).not.toHaveBeenCalled();

    // A Collection's address is never called a Manifest's, nor one that will not answer.
    for (const answer of [
      async () =>
        new Response(JSON.stringify({ ...MANIFEST, type: "Collection" })),
      async () => new Response("", { status: 403 }),
      async () => {
        throw new TypeError("Failed to fetch");
      },
    ])
      expect(await partOf(layout(target), vi.fn(answer))).toBeUndefined();
  });

  it("takes a layout's own file, whose site is an export's alone", async () => {
    const parts = [{ part: "Label" }, { part: "Body" }];
    const file = {
      title: "A street in Corozal",
      site: "nulib/corozal",
      resource: ADDRESS,
      parts,
    };
    const composed = (await runTool("clover_compose_layout", file)) as Composed;
    const plain = compose({ resource: ADDRESS, parts }, "react");
    if (!composed.ok || !plain.ok) throw new Error("It does not hold.");
    expect(composed.code).toBe(plain.code);
    expect(composed.notes).toContainEqual({
      level: "note",
      at: "site",
      says: SITE_NOTE,
    });
    // And an export of it is for the place it says.
    const exported = (await runTool("clover_export_layout", file)) as Exported;
    if (!exported.ok) throw new Error(JSON.stringify(exported.issues));
    expect(exported.online?.addresses).toEqual({
      "index.html": "https://nulib.github.io/corozal/",
      "clover-layout.json":
        "https://nulib.github.io/corozal/clover-layout.json",
    });
  });

  it("answers with why a fetch will not read an address, in its own words", async () => {
    const fetch = vi.fn(async () => {
      throw new Refused("Not that address.");
    });
    expect(
      await runTool("clover_suggest_layout", { resource: ADDRESS }, { fetch }),
    ).toEqual({ ok: false, says: "Not that address." });
  });

  it("stops reading when its caller does, and leaves that to the caller", async () => {
    const caller = new AbortController();
    let asked: AbortSignal | null | undefined;
    const fetch = vi.fn(
      (_: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_, reject) => {
          asked = init?.signal;
          init?.signal?.addEventListener("abort", () =>
            reject(new DOMException("Aborted", "AbortError")),
          );
          caller.abort();
        }),
    );
    await expect(
      runTool(
        "clover_suggest_layout",
        { resource: ADDRESS },
        { fetch, signal: caller.signal },
      ),
    ).rejects.toThrow();
    expect(asked?.aborted).toBe(true);
  });
});

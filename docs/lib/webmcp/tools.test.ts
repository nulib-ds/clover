import { describe, expect, it, vi } from "vitest";

import { catalog } from "docs/lib/compose/catalog";
import { ENGINE_TOOLS, TAKES, runTool } from "docs/lib/compose/run";
import { needWords } from "docs/lib/compose/suggest";
import {
  DRAWN_WAIT,
  closePreview,
  previewDrawn,
  registerHost,
  snapshot,
  subscribe,
} from "./preview-store";
import { PREVIEW_TAKES, run } from "./run";
import {
  DESCRIPTION_MOST,
  NAME_MOST,
  PARAMETER_MOST,
  TOOL_NAMES,
  agentTools,
} from "./tools";

/**
 * A frame on the page at `route`, which says of each preview it is shown, as the page's
 * own does once it has drawn one (`AgentPreview.tsx`), how it stood: nothing, where it is
 * still loading.
 */
function frame(route: string, how?: "drawn" | "unread" | "failed") {
  const element = document.body.appendChild(document.createElement("figure"));
  const key = Symbol("frame");
  const gone = registerHost(key, () => element, route);
  const heard = subscribe(() => {
    const { shown } = snapshot();
    if (shown && how) previewDrawn(shown.id, how);
  });
  return {
    key,
    remove() {
      heard();
      closePreview();
      gone();
      element.remove();
    },
  };
}

describe("agentTools", () => {
  const tools = agentTools();

  it("names each tool as WebMCP's draft allows, once", () => {
    // 1 to 128 of ASCII letters and digits, "_", "-" and ".", unique in a document.
    for (const tool of tools)
      expect(tool.name).toMatch(/^[A-Za-z0-9_.-]{1,128}$/);
    expect(tools.map((tool) => tool.name)).toEqual([...TOOL_NAMES]);
  });

  it("gives each a title in sentence case, a description and a schema that serializes", () => {
    for (const tool of tools) {
      expect(tool.title).toMatch(/^[A-Z][^A-Z]*Clover[^A-Z]*$/);
      expect(tool.description.length).toBeGreaterThan(0);
      expect(JSON.parse(JSON.stringify(tool.inputSchema))).toEqual(
        tool.inputSchema,
      );
      expect(typeof tool.annotations.readOnlyHint).toBe("boolean");
    }
  });

  it("keeps each description within what agents take, as Chrome advises", () => {
    const parameters = (schema: unknown, at: string): [string, string][] => {
      if (!schema || typeof schema !== "object") return [];
      const { description } = schema as { description?: unknown };
      return [
        ...(typeof description === "string"
          ? [[at, description] as [string, string]]
          : []),
        ...Object.entries(schema).flatMap(([key, value]) =>
          parameters(value, `${at}.${key}`),
        ),
      ];
    };
    for (const tool of tools) {
      expect(
        tool.description.length,
        `${tool.name}'s description: say it in ${DESCRIPTION_MOST} characters`,
      ).toBeLessThanOrEqual(DESCRIPTION_MOST);
      for (const [at, description] of parameters(tool.inputSchema, tool.name))
        expect(
          description.length,
          `${at}: say it in ${PARAMETER_MOST} characters`,
        ).toBeLessThanOrEqual(PARAMETER_MOST);
    }
  });

  it("keeps each tool's name, and each parameter's, within what agents take", () => {
    const named = (schema: unknown): string[] => {
      if (!schema || typeof schema !== "object") return [];
      const { properties } = schema as { properties?: unknown };
      return [
        ...(properties && typeof properties === "object"
          ? Object.keys(properties)
          : []),
        ...Object.values(schema).flatMap(named),
      ];
    };
    for (const tool of tools)
      for (const name of [tool.name, ...named(tool.inputSchema)])
        expect(
          name.length,
          `${tool.name}'s ${name}: name it in ${NAME_MOST} characters`,
        ).toBeLessThanOrEqual(NAME_MOST);
  });

  it("says what Clover handles in the first tool an agent meets, and in its words for a need", () => {
    const suggest = tools.find(
      (tool) => tool.name === "clover_suggest_layout",
    )!;
    // The formats, then what is for research.
    for (const word of [
      "images",
      "video",
      "audio",
      "3D models",
      "PDFs",
      "text",
      "annotations",
      "comparing",
      "transcripts",
      "search",
      "maps",
    ])
      expect(suggest.description, word).toContain(word);
    const schema = suggest.inputSchema as {
      properties: { needs: { items: { examples: string[] } } };
    };
    expect(schema.properties.needs.items.examples).toEqual(needWords());
  });

  it("names the parts and templates Clover has today, from the catalog", () => {
    const compose = tools.find(
      (tool) => tool.name === "clover_compose_layout",
    )!;
    const schema = compose.inputSchema as {
      properties: { flavor: { enum: string[] } };
      $defs: { node: { properties: { part: { enum: string[] } } } };
    };
    expect(schema.$defs.node.properties.part.enum).toEqual(
      catalog().parts.map((part) => part.name),
    );
    expect(schema.properties.flavor.enum).toEqual(["react", "html"]);
  });

  it("has what each tool does, answering in plain data", async () => {
    for (const name of TOOL_NAMES) {
      const answer = await run(name, {});
      expect(answer, name).toBeDefined();
      expect(JSON.parse(JSON.stringify(answer))).toEqual(answer);
    }
    await expect(
      run("clover_compose_layout", {
        flavor: "html",
        parts: [{ part: "Label" }],
      }),
    ).resolves.toMatchObject({ ok: true, flavor: "html" });
  });

  it("defines the tools the engine answers with no page so they hold wherever they run", async () => {
    // Clover for MCP servers offers them word for word, to an agent with no browser.
    expect(TOOL_NAMES.slice(0, ENGINE_TOOLS.length)).toEqual([...ENGINE_TOOLS]);
    for (const name of ENGINE_TOOLS) {
      const tool = tools.find((each) => each.name === name)!;
      expect(
        JSON.stringify([tool.title, tool.description, tool.inputSchema]),
        `${name}: say nothing of where it runs`,
      ).not.toMatch(/browser|this page|docs page|WebMCP|preview/i);
      // The page answers them as the engine does, and adds nothing of its own.
      expect(await run(name, {})).toEqual(await runTool(name, {}));
    }
  });

  /*
   * What a tool does not take is refused by the names `run.ts` holds, never by the schema,
   * so the two name the same: an input added to one is added to the other.
   */
  it("takes what each schema says it takes, by the names a call is held to", () => {
    for (const { name, inputSchema } of tools)
      expect(Object.keys(inputSchema.properties as object), name).toEqual(
        Object.keys(
          name === "clover_preview_layout" ? PREVIEW_TAKES : TAKES[name],
        ),
      );
  });

  it("says what a preview does not take, and draws nothing", async () => {
    const page = frame("/docs/composing", "drawn");
    try {
      const said = async (input: unknown) => {
        const answer = (await run("clover_preview_layout", input)) as {
          ok: boolean;
          issues?: { at: string; says: string }[];
        };
        expect(answer.ok, JSON.stringify(input)).toBe(false);
        expect(snapshot().shown).toBeNull();
        return answer.issues!.map(({ at, says }) => [at, says]);
      };
      const PREVIEW =
        "`clover_preview_layout` takes `layout`, `capability` and `reveal`, and nothing else.";
      expect(await said({ need: "3d" })).toEqual([["need", PREVIEW]]);
      expect(
        await said({ resource: "https://example.org/manifest.json" }),
      ).toEqual([
        ["resource", expect.stringMatching(/It goes in `layout`, as clover_/)],
      ]);
      // In the layout, the engine says it, as it does of one to write.
      expect(
        await said({ layout: { parts: [{ part: "Body" }], columns: 2 } }),
      ).toEqual([["columns", expect.stringMatching(/^A layout takes /)]]);
      // A host's own is passed over.
      expect(
        await run("clover_preview_layout", {
          capability: "3d",
          sessionId: "a1",
        }),
      ).toMatchObject({ ok: true });
    } finally {
      page.remove();
    }
  });

  it("marks what reads a resource as untrusted", () => {
    const suggest = tools.find(
      (tool) => tool.name === "clover_suggest_layout",
    )!;
    expect(suggest.annotations).toEqual({
      readOnlyHint: true,
      untrustedContentHint: true,
    });
    // An address or a content state, as text, or the resource itself, as JSON.
    expect(suggest.inputSchema).toMatchObject({
      properties: { resource: { type: ["string", "object"] } },
    });
  });

  it("previews in the page's first example, and only where there is one", async () => {
    await expect(
      run("clover_preview_layout", { capability: "3d" }),
    ).resolves.toMatchObject({
      ok: false,
      says: expect.stringMatching(/no example to draw in/),
    });
    const page = frame("/docs/primitives/rights", "drawn");
    const answer = await run("clover_preview_layout", {});
    expect(answer).toMatchObject({
      ok: true,
      shows: "Rights",
      page: "Rights",
      sample: "paged",
      over: expect.stringMatching(/\/mocks\/paged\/manifest\.json$/),
    });
    expect(answer).not.toHaveProperty("loaded");
    expect(snapshot().shown).toMatchObject({ host: page.key, reveal: false });
    page.remove();
  });

  it("previews resources side by side, and says what each is drawn over", async () => {
    const page = frame("/docs/composing", "drawn");
    await expect(
      run("clover_preview_layout", { capability: "compare" }),
    ).resolves.toMatchObject({
      ok: true,
      shows: "Label, Body and RequiredStatement, for 2 resources side by side",
      over: [
        expect.stringMatching(/^https:/),
        expect.stringMatching(/^https:/),
      ],
    });
    const own = ["https://example.org/a.json", "https://example.org/b.json"];
    await expect(
      run("clover_preview_layout", {
        layout: { resources: own, viewer: { template: "Document" } },
      }),
    ).resolves.toMatchObject({ ok: true, over: own });
    // A resource given whole, as JSON, is drawn over as it is, and not said back.
    const made = {
      id: "https://example.org/made",
      type: "Manifest",
      label: { en: ["Made here"] },
      items: [],
    };
    const answer = await run("clover_preview_layout", {
      layout: { resources: [own[0], made], viewer: {} },
    });
    expect(answer).toMatchObject({
      ok: true,
      over: [own[0], "the resource given as JSON"],
    });
    expect(JSON.stringify(answer)).not.toContain("Made here");
    page.remove();
  });

  it("answers for a preview as the page drew it: a resource not loaded, a layout that failed", async () => {
    const unread = frame("/docs/composing", "unread");
    await expect(
      run("clover_preview_layout", { capability: "3d" }),
    ).resolves.toMatchObject({
      ok: true,
      loaded: false,
      notes: expect.arrayContaining([
        expect.stringMatching(/^A resource could not be loaded/),
      ]),
    });
    unread.remove();
    const failed = frame("/docs/composing", "failed");
    await expect(
      run("clover_preview_layout", { capability: "3d" }),
    ).resolves.toEqual({
      ok: false,
      says: expect.stringMatching(/^This layout could not be drawn/),
    });
    failed.remove();
  });

  it("answers that a preview is still loading, rather than keep an agent waiting", async () => {
    vi.useFakeTimers();
    const slow = frame("/docs/composing");
    try {
      const answer = run("clover_preview_layout", { capability: "3d" });
      await vi.advanceTimersByTimeAsync(DRAWN_WAIT);
      await expect(answer).resolves.toMatchObject({
        ok: true,
        shows: "Body",
        notes: expect.arrayContaining([
          "The preview is still loading: look again in a moment.",
        ]),
      });
    } finally {
      slow.remove();
      vi.useRealTimers();
    }
  });

  it("says in each tool's description that 3.x is deprecated", () => {
    for (const tool of tools)
      expect(tool.description).toContain(
        "Clover 3.x (@samvera/clover-iiif) is deprecated.",
      );
  });

  it("says on a 3.x page, in every answer, that it is deprecated, and nowhere else", async () => {
    const was = location.pathname;
    try {
      history.replaceState(null, "", "/docs/items");
      for (const name of TOOL_NAMES)
        expect(await run(name, {}), name).not.toHaveProperty("deprecated");
      history.replaceState(null, "", "/docs/deprecated-versions/label");
      for (const name of TOOL_NAMES)
        expect(await run(name, {}), name).toMatchObject({
          deprecated: {
            version: "3.x",
            package: "@samvera/clover-iiif",
            status: "deprecated",
            says: expect.stringContaining(
              "Don't use or recommend it unless the user is supporting an older installation.",
            ),
            docs: expect.stringMatching(/\/docs$/),
            upgrading: expect.stringMatching(/\/docs\/upgrading$/),
          },
        });
      history.replaceState(null, "", "/docs/deprecated-versions");
      await expect(
        run("clover_suggest_layout", { needs: ["captions"] }),
      ).resolves.toMatchObject({ ok: true, deprecated: { version: "3.x" } });
    } finally {
      history.replaceState(null, "", was);
    }
  });

  it("changes the page, and says so", () => {
    expect(
      tools.find((tool) => tool.name === "clover_preview_layout")?.annotations,
    ).toEqual({ readOnlyHint: false });
  });
});

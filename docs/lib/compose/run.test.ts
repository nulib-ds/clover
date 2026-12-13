import { describe, expect, it, vi } from "vitest";

import { Refused } from "./read-resource";
import { ENGINE_TOOLS, isEngineTool, runTool } from "./run";
import { structureOf } from "./structure";
import { suggest } from "./suggest";
import { compose } from "./write";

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

describe("runTool", () => {
  it("knows the tools the engine answers with no page", () => {
    expect([...ENGINE_TOOLS]).toEqual([
      "clover_suggest_layout",
      "clover_compose_layout",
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

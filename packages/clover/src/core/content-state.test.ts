import { describe, expect, it } from "vitest";

import { buildContentState } from "./content-state";
import {
  decodeContentState,
  resolveContentState,
} from "./content-state-reader";

const manifestId = "https://example.org/manifest";
const canvasId = "https://example.org/canvas/1";

describe("buildContentState", () => {
  it("names the Canvas within its Manifest, with the region in view, in both forms", () => {
    const { json, encoded } = buildContentState({
      manifestId,
      canvasId,
      region: { x: 10.4, y: 20, w: 300.6, h: 400 },
    });
    expect(json).toMatchObject({
      "@context": "http://iiif.io/api/presentation/3/context.json",
      type: "Annotation",
      motivation: ["contentState"],
      target: {
        type: "SpecificResource",
        source: {
          id: canvasId,
          type: "Canvas",
          partOf: [{ id: manifestId, type: "Manifest" }],
        },
        selector: { type: "FragmentSelector", value: "xywh=10,20,301,400" },
      },
    });
    // The encoded form is the same annotation, and Clover reads it back.
    expect(decodeContentState(encoded)).toEqual(json);
    expect(resolveContentState(json)).toMatchObject({
      id: manifestId,
      target: { canvasId, region: { x: 10, y: 20, w: 301, h: 400 } },
    });
  });

  // A Manifest made around a lone Canvas carries the Canvas's own id (`loneCanvas`).
  it("names a Canvas shown on its own without a Manifest", () => {
    for (const id of [undefined, canvasId]) {
      const { json } = buildContentState({ manifestId: id, canvasId });
      expect(json.target).toEqual({ id: canvasId, type: "Canvas" });
    }
  });

  it("names a Timeline or a Scene by its own type, in Presentation 4's context", () => {
    const { json } = buildContentState({
      manifestId,
      canvasId,
      type: "Scene",
    });
    expect(json["@context"]).toBe(
      "http://iiif.io/api/presentation/4/context.json",
    );
    expect(json.target).toMatchObject({ id: canvasId, type: "Scene" });
    expect(resolveContentState(json)).toMatchObject({
      id: manifestId,
      target: { canvasId },
    });
  });
});

describe("resolveContentState", () => {
  it("goes to the page of a PDF that a target names, by its fragment or its selector", () => {
    const source = {
      id: canvasId,
      type: "Canvas",
      partOf: [{ id: manifestId, type: "Manifest" }],
    };
    const page = (value: string) => ({
      type: "SpecificResource",
      source,
      selector: {
        type: "FragmentSelector",
        conformsTo: "http://tools.ietf.org/rfc/rfc3778",
        value,
      },
    });
    const state = (target: unknown) => ({
      type: "Annotation",
      motivation: ["contentState"],
      target,
    });
    for (const target of [
      page("page=131"),
      { ...source, id: `${canvasId}#page=131` },
    ])
      expect(resolveContentState(state(target) as never)).toEqual({
        id: manifestId,
        type: "Manifest",
        target: { canvasId, page: 131 },
      });
    // Each of several keeps its own.
    expect(
      resolveContentState(state([page("page=131"), page("page=7")]) as never)
        ?.targets?.items,
    ).toMatchObject([
      { canvasId, page: 131 },
      { canvasId, page: 7 },
    ]);
  });

  // Mat, 2026-11-12: one Content Search hit, by its annotation's `id`.
  it("goes where an annotation it targets targets, and picks that annotation", () => {
    const hit = "https://example.org/search/hit/22-w148";
    const resolved = resolveContentState({
      "@context": "http://iiif.io/api/presentation/3/context.json",
      type: "Annotation",
      motivation: ["contentState"],
      target: {
        id: hit,
        type: "Annotation",
        motivation: "highlighting",
        target: {
          type: "SpecificResource",
          source: {
            id: canvasId,
            type: "Canvas",
            partOf: [{ id: manifestId, type: "Manifest" }],
          },
          selector: {
            type: "FragmentSelector",
            value: "xywh=661,3125,304,100",
          },
        },
      },
    });
    expect(resolved).toMatchObject({
      id: manifestId,
      type: "Manifest",
      target: { canvasId, region: { x: 661, y: 3125, w: 304, h: 100 } },
      pick: hit,
      // The annotation itself, to list where no search answers with it.
      sought: { id: hit, type: "Annotation" },
    });
    // No note: the content state carries no body of its own.
    expect(resolved?.annotation).toBeUndefined();
  });
});

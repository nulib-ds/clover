/*
 * Parity (AGENTS.md, "Parity"): every part `@nulib/clover` exports is an element too, or is
 * named here with the reason it is not yet, or not at all. A new part fails this until it
 * has its element, or its reason.
 */
import * as parts from "../../parts";
import { DOCS, SPECS } from ".";

/** Parts whose elements are planned, each with when it will come. */
const LATER: Record<string, string> = {};

/**
 * Exports that are never elements of their own. No part since 2026-10-22; Clover's
 * glyphs (2026-11-21) are shapes for an svg in React, where an HTML page writes its svg's
 * markup itself, and a control of Clover's hands `controlButtons` its own `icon`.
 */
const GLYPH =
  "A shape for a React svg: an HTML page writes its svg's markup, and Clover's controls hand their icon to controlButtons.";
const NEVER: Record<string, string> = Object.fromEntries(
  [
    "CaretGlyph",
    "ChaptersGlyph",
    "CloseGlyph",
    "CommentGlyph",
    "DownloadGlyph",
    "ExitFullScreenGlyph",
    "ExpandGlyph",
    "FullScreenGlyph",
    "InformationGlyph",
    "PanelGlyph",
    "PlaceGlyph",
    "PlayGlyph",
    "SearchGlyph",
  ].map((name) => [name, GLYPH]),
);

const kebab = (name: string) =>
  name.replace(
    /[A-Z]/g,
    (letter, at) => `${at ? "-" : ""}${letter.toLowerCase()}`,
  );

describe("Parity between the parts and the elements", () => {
  it("gives every exported part an element, or a reason", () => {
    const tags = new Set(SPECS.map(({ tag }) => tag));
    const components = Object.keys(parts).filter((name) =>
      /^[A-Z][a-z]/.test(name),
    );
    const missing = components.filter(
      (name) =>
        !tags.has(`clover-${kebab(name)}`) && !LATER[name] && !NEVER[name],
    );
    expect(missing).toEqual([]);
    // And no reason outlives its part.
    for (const name of [...Object.keys(LATER), ...Object.keys(NEVER)]) {
      expect(components).toContain(name);
      expect(tags.has(`clover-${kebab(name)}`)).toBe(false);
    }
  });

  it("gives no web address in a description, which the docs' tables show as plain text", () => {
    // The docs' build refuses one: their Markdown would give it escaped (`https\://…`).
    const given = Object.entries(DOCS()).flatMap(([tag, docs]) =>
      [
        docs.description,
        ...[
          docs.attributes,
          docs.properties ?? {},
          docs.events ?? {},
          docs.slots ?? {},
        ].flatMap((each) =>
          Object.values(each).map(({ description }) => description),
        ),
      ]
        .filter((words) => /https?:\/\//.test(words))
        .map((words) => `<${tag}>: ${words}`),
    );
    expect(given).toEqual([]);
  });

  it("says that `open` is a PDF's, on each element that shows more than PDFs", () => {
    for (const tag of ["clover-canvas", "clover-body", "clover-viewer"])
      expect(DOCS()[tag].properties?.controls.description, tag).toContain(
        "open is a PDF's",
      );
  });

  it("describes every element's attributes, properties, events and slots", () => {
    const docs = DOCS();
    for (const spec of SPECS) {
      const doc = docs[spec.tag];
      expect(doc, spec.tag).toBeDefined();
      for (const name of Object.keys(spec.attributes)) {
        expect(
          doc.attributes[name]?.description,
          `${spec.tag} ${name}`,
        ).toBeTruthy();
      }
      for (const name of spec.properties ?? []) {
        expect(
          doc.properties?.[name]?.type,
          `${spec.tag} .${name}`,
        ).toBeTruthy();
      }
      for (const name of Object.keys(spec.events ?? {})) {
        expect(doc.events?.[name]?.detail, `${spec.tag} ${name}`).toBeTruthy();
      }
      for (const name of spec.slots ?? []) {
        expect(
          doc.slots?.[name]?.description,
          `${spec.tag} slot ${name}`,
        ).toBeTruthy();
      }
    }
  });
});

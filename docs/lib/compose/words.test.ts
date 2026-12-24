import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { checkLayout } from "docs/lib/compose/layout";
import { KEPT_TAGS, NOT_IN_MARKDOWN, marksIn } from "docs/lib/compose/words";

import { FOLLOWABLE } from "../../../packages/clover/src/core/followable";
import { markdownToHtml } from "../../../packages/clover/src/core/markdown";

const RESOURCE = "https://example.org/manifest.json";

/** What is said of a layout's words, by its place. */
const said = (...parts: unknown[]) =>
  checkLayout({
    resource: RESOURCE,
    parts: [{ part: "Body" }, { part: "Items" }, ...parts],
  }).issues.map(({ level, at, says }) => [level, at, says]);

const value = (value: unknown, format?: string) => ({
  part: "Value",
  props: { value, ...(format && { format }) },
});

describe("words of a page's own", () => {
  it("reads as Markdown words that can be nothing else, and says so", () => {
    for (const words of [
      "See **this**.",
      "The *Great Wave* is the best known.",
      "(_The Great Wave_)",
      "葛飾北斎の*神奈川沖浪裏*は",
      "It is in [the record](https://example.org/r).",
      "## Its title\n\nIts words.",
      "- One\n- Two",
    ]) {
      const { layout, issues } = checkLayout({
        resource: RESOURCE,
        parts: [{ part: "Body" }, { part: "Items" }, value(words)],
      });
      expect(layout).toMatchObject({
        parts: [{}, {}, value(words, "text/markdown")],
      });
      expect(issues).toEqual([
        {
          level: "note",
          at: "parts[2].props.value",
          says: "These words are written in Markdown, so they are read as it: their `format` is now `text/markdown`.",
        },
      ]);
    }
    // Given back so, as an answer gives it, there is nothing more to say.
    expect(said(value("See **this**.", "text/markdown"))).toEqual([]);
  });

  it("says Markdown shows as typed in a part that reads none", () => {
    for (const [part, props] of [
      ["Label", { label: "**The Great Wave**" }],
      ["Summary", { value: { en: ["A **woodblock** print."] } }],
      ["Metadata", { value: [{ label: "Maker", value: "**Hokusai**" }] }],
      ["RequiredStatement", { value: { label: "By", value: "*Hokusai*" } }],
    ] as const) {
      const [note, ...more] = said({ part, props });
      expect(more).toEqual([]);
      expect(note[2]).toMatch(
        /^Markdown's marks show as written here: `\*{1,2}`\. Take them out: only a `Value` reads Markdown/,
      );
    }
  });

  it("says a tag among plain words shows as typed, but in a Label, which has it taken off", () => {
    expect(said(value("One <b>word</b> of many."))).toEqual([
      ["note", "parts[2].props.value", expect.stringMatching(/^HTML's tags/)],
    ]);
    expect(
      said({ part: "Label", props: { label: "The <i>Great</i> Wave" } }),
    ).toEqual([]);
    expect(said(value("A line<br>and another.", "text/markdown"))).toEqual([
      ["note", "parts[2].props.value", expect.stringMatching(/^In Markdown/)],
    ]);
  });

  it("says what Clover's Markdown has not, and what to write instead", () => {
    for (const [words, says] of [
      ["> We saw the wave.", /no quotations.*quotation marks/],
      ["| a | b |\n| --- | --- |\n| 1 | 2 |", /no tables.*`Metadata`/],
      ["![The wave](https://example.org/w.jpg)", /no pictures.*`Canvas`/],
      ["See [the next print](fuji.html).", /only a link that begins.*whole/],
    ] as const)
      expect(said(value(words, "text/markdown"))).toEqual([
        ["note", "parts[2].props.value", expect.stringMatching(says)],
      ]);
    // As HTML it keeps its words and loses its address.
    for (const href of ["fuji.html", "#next", "/about", "tel:5551234"])
      expect(said(value(`<p><a href="${href}">Next</a></p>`))).toEqual([
        ["note", "parts[2].props.value", expect.stringMatching(/^Clover foll/)],
      ]);
  });

  it("says which of HTML's tags go, and only those", () => {
    expect(
      said(value("<h2>The wave</h2><ul><li>Three boats</li></ul>")),
    ).toEqual([
      [
        "note",
        "parts[2].props.value",
        "Of HTML, Clover keeps what IIIF allows: `a`, `b`, `br`, `i`, `img`, `p`, `small`, `span`, `sub` and `sup`. The rest goes, its words left: `<h2>`, `<ul>`, `<li>`. A `Value` whose `format` is `text/markdown` has lists, titles and bold type.",
      ],
    ]);
  });

  it("says each thing once, at the first words, with how many more there are", () => {
    const told = [1, 2, 3].map((n) => ({
      part: "Passage",
      children: [value(`**Part ${n}**, told.`)],
    }));
    const notes = said(...told);
    expect(notes).toHaveLength(1);
    expect(notes[0][1]).toBe("parts[2].children[0].props.value");
    expect(notes[0][2]).toMatch(/The same is so of 2 more after these\.$/);
  });

  it("leaves words alone that show as they were meant", () => {
    for (const words of [
      value("A print by Hokusai, 1830–1833 (no. 21 of 46) * see note."),
      value(
        "In 1831 – 5 * 7 inches – it sold for 16 mon [about a bowl of noodles].",
      ),
      value("3 < 4, and 5 > 2."),
      value("It is 25*37*4 cm, as scan_0282_final.tif shows it."),
      value("Cut about 1831.* The date is the museum's.* Printed in Edo."),
      value("Hokusai (*1760) and Hiroshige (*1797), both of Edo."),
      value("- a dash that opens a line of speech"),
      value("**As typed**", "text/plain"),
      value(
        "**Bold**, a [link](https://example.org/r) and\n\n- one\n- two",
        "text/markdown",
      ),
      value(
        '<p>One <b>word</b>, and <a href="https://example.org">a link</a>.</p>',
      ),
      value("One <b>word</b>", "text/html"),
    ])
      expect(said(words)).toEqual([]);
  });

  it("reads words made to be read slowly as fast as any others", () => {
    // Each `[` read to the end of them took a server minutes (2026-12-23).
    for (const words of [
      "[".repeat(60_000),
      "[a".repeat(30_000),
      "![a".repeat(20_000),
      "[a](b".repeat(12_000),
      "[a](".repeat(15_000),
      `<p><a href=${" ".repeat(60_000)}</p>`,
      `<p><a href="${" ".repeat(60_000)}</p>`,
    ]) {
      const from = performance.now();
      said(value(words));
      expect(performance.now() - from, words.slice(0, 12)).toBeLessThan(2000);
    }
  });

  it("goes by what Clover's Markdown and its sanitizer have", () => {
    // Its Markdown gained one of these: take it out of `NOT_IN_MARKDOWN` (`words.ts`).
    for (const [index, [words, tag]] of [
      ["> Words", "blockquote"],
      ["| a |\n| --- |\n| 1 |", "table"],
      ["![Words](https://example.org/w.jpg)", "img"],
      ["[Words](fuji.html)", "a"],
    ].entries()) {
      expect(NOT_IN_MARKDOWN[index][0].test(words)).toBe(true);
      expect(markdownToHtml(words)).not.toContain(`<${tag}`);
    }
    for (const address of ["fuji.html", "/about", "#next", "tel:5551234"])
      expect(FOLLOWABLE.test(address)).toBe(false);
    const sanitizer = readFileSync(
      "packages/clover/src/core/sanitize.ts",
      "utf8",
    );
    const [, tags] = /^const TAGS = \[([^\]]+)\];/m.exec(sanitizer)!;
    expect(tags.match(/[a-z]+/g)).toEqual([...KEPT_TAGS]);
  });

  it("names Markdown's marks in an annotation's words, for a conversation's to say", () => {
    expect(marksIn("**The wave**, rising")).toEqual(["`**`"]);
    expect(marksIn("The wave, rising")).toEqual([]);
  });
});

import { render, waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import React from "react";

import { readBodies } from "../../core/annotation-bodies";
import { EntryWords } from "../../ui/AnnotationEntry";
import { EntryBodies } from "./EntryBodies";

/*
 * What an annotation says stands apart: a body from the next, and a text's paragraphs,
 * headings and lists from one another (`EntryBodies.css`). The sheet as written, held to
 * the markup it is for, as jsdom lays nothing out: `e2e/specs/annotation-bodies.spec.ts`
 * measures it, in the Annotations list and in a Canvas's information.
 */
const [, selector, space] =
  /([^{}]+)\{\s*margin-block-start:\s*([^;]+);\s*\}/.exec(
    readFileSync(resolve(__dirname, "EntryBodies.css"), "utf8").replace(
      /\/\*[\s\S]*?\*\//g,
      "",
    ),
  )!;

const text = (value: string, format: string) => ({
  type: "TextualBody",
  value,
  format,
  language: "en",
});

const bodies = (...body: object[]) => readBodies({ type: "Annotation", body });

/** What takes the space over it, each by its tag and its first words. */
const apart = (container: HTMLElement) =>
  [...container.querySelectorAll(selector)].map((each) =>
    `${each.tagName} ${each.textContent!.slice(0, 7)}`.trim(),
  );

describe("what an annotation says", () => {
  it("is one of Clover's own spaces apart, the parts of one item's", () => {
    expect(space).toBe("var(--clover-space-xs)");
  });

  it("stands apart by paragraph, heading and list, never within a list, nor over its first", async () => {
    const { container } = render(
      <EntryBodies
        bodies={bodies(
          text(
            "First\n\n**Second**\n\n- **Bold** third\n\n  - nested\n\n- fourth\n\n# Fifth\n\nSixth",
            "text/markdown",
          ),
        )}
      />,
    );
    await waitFor(() => expect(container.querySelector("ul")).not.toBeNull());
    expect(apart(container)).toEqual([
      "P Second",
      "UL Bold th",
      "P Fifth",
      "P Sixth",
    ]);
  });

  it("stands apart under a heading past 6, whose group holds what follows it", async () => {
    const { container } = render(
      <EntryBodies
        headingLevel={6}
        bodies={bodies(
          text("# One\n\n## Two\n\nThree\n\n- Four", "text/markdown"),
        )}
      />,
    );
    await waitFor(() => expect(container.querySelector("ul")).not.toBeNull());
    expect(apart(container)).toEqual(["DIV TwoThre", "P Three", "UL Four"]);
  });

  it("stands apart in IIIF's HTML, and from a picture beside it (Cookbook 0377)", async () => {
    const { container } = render(
      <EntryBodies
        bodies={bodies(
          { type: "Image", id: "https://example.org/1.jpg" },
          text("<p>One, <b>two</b> <i>three</i></p><p>Four</p>", "text/html"),
        )}
      />,
    );
    await waitFor(() => expect(container.querySelector("p")).not.toBeNull());
    expect(apart(container)).toEqual(["DIV One, tw", "P Four"]);
  });

  it("is plain words in the Canvas's menu, each line its own, with none of it", () => {
    const { container } = render(
      <EntryWords
        bodies={bodies(text("First\n\nSecond\n\n- Third", "text/markdown"))}
        fallback="1"
      />,
    );
    expect(container).toHaveTextContent("First Second Third");
    expect(apart(container)).toEqual([]);
  });
});

import { readBodies } from "./annotation-bodies";
import { annotationName } from "./annotation-name";

const text = (value: string, language?: string, format?: string) => ({
  type: "TextualBody",
  value,
  ...(language ? { language } : {}),
  ...(format ? { format } : {}),
});
const annotation = (...body: unknown[]) => ({
  id: "https://example.org/annotation/1",
  type: "Annotation",
  motivation: ["commenting"],
  body,
  target: "https://example.org/canvas/1",
});

/*
 * The one name an annotation goes by, for its hotspot, the Canvas's menu and the
 * Annotations list alike (WCAG 3.2.4).
 */
describe("annotationName", () => {
  // Cookbook 0139: a place, named by its feature's label.
  it("names a place by its feature's label", () => {
    const bodies = readBodies(
      annotation({
        type: "Feature",
        properties: { label: { en: ["Targeted Map"] } },
        geometry: { type: "Point", coordinates: [0, 0] },
      }),
    );
    expect(annotationName(bodies, "en")).toEqual({
      text: "Targeted Map",
      lang: "en",
    });
    // One with no name of its own, nor its annotation's, is no entry's body.
    expect(
      readBodies(annotation({ type: "Feature", properties: {}, geometry: {} })),
    ).toEqual([]);
  });

  // Cookbook 0346: the same words in English and in Japanese, a Choice of the two.
  it("names a Choice of languages by the item in the reader's", () => {
    const bodies = readBodies(
      annotation({
        type: "Choice",
        items: [
          text("Koto with a cover being carried", "en"),
          text("袋に収められた琴", "ja"),
        ],
      }),
    );
    expect(bodies.map((body) => body.choice)).toEqual([0, 0]);
    expect(annotationName(bodies, "en")).toEqual({
      text: "Koto with a cover being carried",
      lang: "en",
    });
    expect(annotationName(bodies, "ja")).toEqual({
      text: "袋に収められた琴",
      lang: "ja",
    });
  });

  it("takes the first body in the language closest to the reader's", () => {
    const bodies = readBodies(
      annotation(
        text("Le pont", "fr"),
        text("The bridge", "en"),
        text("A second English note", "en"),
      ),
    );
    expect(annotationName(bodies, "en")).toEqual({
      text: "The bridge",
      lang: "en",
    });
    expect(annotationName(bodies, "fr")).toEqual({
      text: "Le pont",
      lang: "fr",
    });
  });

  it("reads HTML for its text and Markdown without its syntax", () => {
    expect(
      annotationName(
        readBodies(annotation(text("<p>Fish &amp; <b>chips</b></p>"))),
      ),
    ).toEqual({ text: "Fish & chips" });
    expect(
      annotationName(
        readBodies(
          annotation(
            text(
              "**Bold** and [a link](https://example.org)",
              undefined,
              "text/markdown",
            ),
          ),
        ),
      ),
    ).toEqual({ text: "Bold and a link" });
    // Declared plain, a "<" is text.
    expect(
      annotationName(
        readBodies(annotation(text("1 < 2", "none", "text/plain"))),
      ),
    ).toEqual({ text: "1 < 2" });
  });

  /*
   * Its lines are the Annotations list's (`EntryBodies`), and no others: a hotspot's
   * popover, a point's on the seek bar and a recording's cue show each line break in it.
   */
  describe("its lines", () => {
    const named = (value: string, format?: string) =>
      annotationName(readBodies(annotation(text(value, undefined, format))))
        .text;

    it("are a plain text's own, each of its line breaks one", () => {
      const lines = "Gilt headdress\nA ridge of gold ornament frames the face.";
      expect(named(lines, "text/plain")).toBe(lines);
      // With no format, as IIIF's rule reads it: plain, as no "<" opens it.
      expect(named(lines)).toBe(lines);
      expect(named("Then\r\n\r\nFamily rides by.\n", "text/plain")).toBe(
        "Then\r\n\r\nFamily rides by.",
      );
    });

    it("are HTML's as a browser lays it out: at a `<br>` and a paragraph", () => {
      // Its own line breaks, as written in its source, are spaces.
      expect(
        named(
          "<p>Gilt headdress<br/>\n  A ridge of gold\n  ornament.</p>",
          "text/html",
        ),
      ).toBe("Gilt headdress\nA ridge of gold ornament.");
      expect(named("<p>One</p>\n<p>Two</p>", "text/html")).toBe("One\nTwo");
      // A non-breaking space stays one.
      expect(named("<p>1&nbsp;mile</p>")).toBe("1\u00a0mile");
    });

    it("are Markdown's blocks and hard breaks, its soft breaks spaces", () => {
      // One paragraph, wrapped: one line, as Markdown shows it.
      expect(
        named(
          "**Gilt headdress**\nA ridge of gold\nornament.",
          "text/markdown",
        ),
      ).toBe("Gilt headdress A ridge of gold ornament.");
      expect(
        named("# Gilt headdress\nA ridge of gold ornament.", "text/markdown"),
      ).toBe("Gilt headdress\nA ridge of gold ornament.");
      expect(named("Gilt headdress\\\nA ridge.", "text/markdown")).toBe(
        "Gilt headdress\nA ridge.",
      );
      expect(named("Gilt headdress  \nA ridge.", "text/markdown")).toBe(
        "Gilt headdress\nA ridge.",
      );
      expect(
        named("One paragraph\nwrapped.\n\nAnother.", "text/markdown"),
      ).toBe("One paragraph wrapped.\nAnother.");
      // A list may follow a line of text, and a line carries an item on.
      expect(
        named("Steps:\n1. one\n   carried on\n2. two", "text/markdown"),
      ).toBe("Steps:\none carried on\ntwo");
      // A line numbered other than 1 carries a paragraph on, as a year opening it does.
      expect(named("Built in\n1896. It rode", "text/markdown")).toBe(
        "Built in 1896. It rode",
      );
    });

    // The lines Clover's own Markdown shows, held to it, so the two never part.
    it.each([
      "**Gilt headdress**\nA ridge of gold\nornament.",
      "# Gilt headdress\nA ridge of gold ornament.\n## Below\nMore",
      "Gilt headdress\\\nA ridge.\nStill the ridge.",
      "Gilt headdress  \nA ridge.",
      "One paragraph\nwrapped.\n\n\nAnother.",
      "Steps:\n- one\n  carried on\n- two\n3. three\n\nBuilt in\n1896. It rode",
      "1. first\n2. second\n   carried on\n- another list",
      "- a couplet\n\n  - its second line\n\n- the next,\n  carried on\n\nAfter.",
    ])("are the lines Clover's Markdown shows: %j", async (value) => {
      const { markdownToHtml } = await import("./markdown");
      const shown = markdownToHtml(value)
        .replace(/<br>|<\/(?:p|li)>|<[ou]l[^>]*>/g, "\n")
        .replace(/<[^>]+>/g, "")
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
      expect(named(value, "text/markdown")!.split("\n")).toEqual(shown);
    });
  });

  it("is an image's label where it has no text, else nothing", () => {
    expect(
      annotationName(
        readBodies(
          annotation({
            id: "https://example.org/image.jpg",
            type: "Image",
            label: { en: ["A drawing of the bridge"] },
          }),
        ),
      ),
    ).toEqual({ text: "A drawing of the bridge", lang: "en" });
    expect(annotationName(readBodies(annotation(text("   "))))).toEqual({});
  });
});

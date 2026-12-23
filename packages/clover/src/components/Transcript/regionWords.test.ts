import lighthouseJson from "../../fixtures/internet-archive/to-the-lighthouse-ocr.json";
import { readPage } from "../../core/annotation-sets";
import { regionWords } from "./regionWords";

const CANVAS = "https://example.org/canvas";

/** One piece of a page's OCR: its words, where they are printed, and what it says it is. */
type Piece = {
  text: string;
  at?: string;
  granularity?: string;
  language?: string;
  format?: string;
};

/** An annotation page of OCR, as entries (`core/annotation-sets.ts`). */
const page = (id: string, pieces: Piece[]) =>
  readPage(
    {
      id,
      type: "AnnotationPage",
      items: pieces.map((piece, index) => ({
        id: `${id}#${index}`,
        type: "Annotation",
        motivation: "supplementing",
        ...(piece.granularity && { textGranularity: piece.granularity }),
        body: {
          type: "TextualBody",
          value: piece.text,
          format: piece.format ?? "text/plain",
          ...(piece.language && { language: piece.language }),
        },
        target: `${CANVAS}#xywh=${piece.at ?? "0,0,10,10"}`,
      })),
    },
    id,
    CANVAS,
  );

/** Each paragraph's words alone. */
const read = (...pages: ReturnType<typeof page>[]) =>
  regionWords(pages.flat()).map((runs) =>
    runs.map(({ text }) => text).join(""),
  );

describe("a page's OCR as reading text", () => {
  it("puts each line on a line of its own, in the annotations' order", () => {
    expect(
      read(
        page("ocr", [
          { text: "Portfolio of Illustrations", granularity: "line" },
          // Printed higher up, but given after: the order is the publisher's.
          { text: "White Sewing", granularity: "line", at: "0,-90,10,10" },
          { text: "  Machine\nCompany ", granularity: "line" },
        ]),
      ),
    ).toEqual(["Portfolio of Illustrations\nWhite Sewing\nMachine Company"]);
  });

  it("gives each paragraph as one", () => {
    expect(
      read(
        page("ocr", [
          { text: "The first.", granularity: "paragraph" },
          { text: "The second.", granularity: "paragraph" },
        ]),
      ),
    ).toEqual(["The first.", "The second."]);
  });

  it("runs words on along the line they are printed on", () => {
    expect(
      read(
        page("ocr", [
          { text: "Good", granularity: "word", at: "0,100,40,20" },
          // Its ascenders stand higher: the same line.
          { text: "health", granularity: "word", at: "50,94,60,26" },
          { text: "and", granularity: "word", at: "0,130,30,20" },
          { text: "spirits", granularity: "word", at: "40,132,60,20" },
        ]),
      ),
    ).toEqual(["Good health\nand spirits"]);
  });

  it("reads the coarsest of paragraph, line and word the page has, never two at once", () => {
    const words = [
      { text: "Good", granularity: "word" },
      { text: "health", granularity: "word" },
    ];
    const line = { text: "Good health", granularity: "line" };
    expect(read(page("ocr", [...words, line]))).toEqual(["Good health"]);
    // In pages of their own too, whichever comes first.
    expect(read(page("words", words), page("lines", [line]))).toEqual([
      "Good health",
    ]);
    expect(
      read(
        page("lines", [line]),
        page("paragraphs", [
          { text: "Good health to all.", granularity: "paragraph" },
        ]),
        page("words", words),
      ),
    ).toEqual(["Good health to all."]);
  });

  it("reads what says no granularity only where nothing on the page says one", () => {
    const unsaid = page("unsaid", [
      { text: "One", at: "0,0,40,20" },
      { text: "Two", at: "0,30,40,20" },
    ]);
    expect(read(unsaid)).toEqual(["One\nTwo"]);
    expect(
      read(unsaid, page("lines", [{ text: "A line", granularity: "line" }])),
    ).toEqual(["A line"]);
    // A level Clover does not read is as good as unsaid, as in selectable text.
    expect(
      read(page("blocks", [{ text: "A block", granularity: "block" }])),
    ).toEqual(["A block"]);
  });

  it("follows the printed lines of words that say nothing of what they are (the Internet Archive's)", () => {
    const [text, ...rest] = read(
      readPage(lighthouseJson, lighthouseJson.id, CANVAS),
    );
    expect(rest).toEqual([]);
    const lines = text.split("\n");
    // The ornament over the chapter stands alone; the first line of the novel is whole.
    expect(lines[0]).toBe("Vv");
    expect(lines[1]).toMatch(/^“And even if/);
    expect(lines.length).toBeLessThan(lighthouseJson.items.length / 2);
  });

  it("keeps an annotation page's text apart from the next's: a translation from its transcription", () => {
    expect(
      regionWords([
        ...page("latin", [
          { text: "In principio", granularity: "line", language: "la" },
          { text: "erat verbum", granularity: "line", language: "la" },
        ]),
        ...page("english", [
          { text: "In the beginning", granularity: "line", language: "en" },
          { text: "was the Word", granularity: "line", language: "en" },
        ]),
      ]),
    ).toEqual([
      [{ text: "In principio\nerat verbum", lang: "la" }],
      [{ text: "In the beginning\nwas the Word", lang: "en" }],
    ]);
  });

  it("marks each change of language within a paragraph, and none where a body says none", () => {
    expect(
      regionWords(
        page("ocr", [
          { text: "Deutscher Text", granularity: "line", language: "de" },
          { text: "noch einer", granularity: "line", language: "de" },
          { text: "a line of English", granularity: "line", language: "en" },
          { text: "1896", granularity: "line" },
        ]),
      ),
    ).toEqual([
      [
        { text: "Deutscher Text\nnoch einer", lang: "de" },
        { text: "\na line of English", lang: "en" },
        { text: "\n1896", lang: undefined },
      ],
    ]);
  });

  it("reads a body's HTML as its text, and passes over an empty one", () => {
    expect(
      read(
        page("ocr", [
          {
            text: "<p>Fish &amp; chips</p>",
            format: "text/html",
            granularity: "line",
          },
          { text: "   ", granularity: "line" },
          { text: "Tea", granularity: "line" },
        ]),
      ),
    ).toEqual(["Fish & chips\nTea"]);
  });

  it("has nothing for a page with no words", () => {
    expect(regionWords([])).toEqual([]);
    expect(read(page("ocr", [{ text: " " }]))).toEqual([]);
  });
});

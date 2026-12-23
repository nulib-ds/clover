import { markdownToHtml } from "./markdown";
import { markdownToPlainText } from "./markdown-text";
import { readAs, textLines, toPlainText } from "./text";

describe("markdownToPlainText", () => {
  it("takes Markdown's syntax off, so a name never reads it out", () => {
    expect(
      markdownToPlainText(
        [
          "## Sources ##",
          "",
          "- A letter of 1849",
          "* The *Gazette*, **bold** and __strong__ and _slanted_",
          "",
          "### Readings",
          "",
          "3. Third[^1]",
          "4) See [the page](https://example.org/a_b_c)",
          "",
          "[^1]: A note.",
        ].join("\n"),
      ),
    ).toBe(
      [
        "Sources",
        "A letter of 1849",
        "The Gazette, bold and strong and slanted",
        "Readings",
        "Third",
        "See the page",
        "A note.",
      ].join("\n"),
    );
  });

  it("leaves what is not Markdown's syntax as written", () => {
    expect(markdownToPlainText("#tag, 3 < 4 * 2, and &amp;")).toBe(
      "#tag, 3 < 4 * 2, and &amp;",
    );
    expect(markdownToPlainText("One\\\nTwo")).toBe("One\nTwo");
    for (const text of [
      "scan_0282_final.tif, and a__b__c",
      "*1760 in Edo; Hiroshige *1797",
    ])
      expect(markdownToPlainText(text)).toBe(text);
  });

  it("takes off the emphasis Markdown shows, and no more, so a name says the words shown", () => {
    for (const text of [
      "The _Great Wave_, (_twice_), “*thrice*”",
      "***Both***, and ___both___",
      "_One_ _two_ __three__ *four **five** six*",
      "semi*tone*s, scan_0282_final.tif",
      "(*1760) and (*1797), 北斎の*神奈川沖浪裏*は",
    ])
      expect(markdownToPlainText(text)).toBe(
        markdownToHtml(text).replace(/<[^>]+>/g, ""),
      );
  });
});

/*
 * Strictly by the declared media type; with none, by IIIF's rule for property values:
 * HTML only from a first `<` to a last `>`.
 */
describe("readAs", () => {
  it("reads a declared format by its media type, and nothing else", () => {
    expect(readAs("text/html", "plain words")).toBe("html");
    expect(readAs("text/html; charset=utf-8")).toBe("html");
    expect(readAs("TEXT/HTML")).toBe("html");
    expect(readAs("text/markdown", "<p>x</p>")).toBe("markdown");
    // Markup in a body declared plain is plain text, shown as written.
    expect(readAs("text/plain", "<em>Note</em>")).toBe("plain");
    // A type that only looks like HTML is not it.
    expect(readAs("application/xhtml+xml", "<p>x</p>")).toBe("plain");
    expect(readAs("text/csv", "<p>x</p>")).toBe("plain");
  });

  it("reads a value with no format as HTML only from a first < to a last >", () => {
    expect(readAs(undefined, "<p>Written in <b>1849</b>.</p>")).toBe("html");
    expect(readAs(undefined, "  <span>x</span>\n")).toBe("html");
    expect(readAs(undefined, "Written in <b>1849</b>.")).toBe("plain");
    expect(readAs(undefined, "Fish &amp; chips")).toBe("plain");
    expect(readAs(undefined, "")).toBe("plain");
  });
});

/*
 * What a value shows before the sanitizer loads, and where markup cannot go: tags off,
 * references decoded. Parts render it, so no value a Manifest holds may make it throw.
 */
describe("toPlainText", () => {
  it("drops tags and decodes named and numeric references", () => {
    expect(toPlainText("<b>Fish</b> &amp; chips<br/>&#169; &#x2019;s")).toBe(
      "Fish & chips\n\u00a9 \u2019s",
    );
  });

  it("leaves a reference outside Unicode as written, never throwing", () => {
    expect(toPlainText("Plate &#x110000; and &#1114112;")).toBe(
      "Plate &#x110000; and &#1114112;",
    );
    expect(toPlainText("&#0;&#99999999999999999999;")).toBe(
      "&#0;&#99999999999999999999;",
    );
    expect(toPlainText("&#x10FFFF;")).toBe("\u{10ffff}");
  });
});

describe("textLines", () => {
  // Plain text, as a label is (IIIF), keeps each of its own lines, as `Markup` does.
  it("keeps plain text's line breaks, the text trimmed and its tags gone", () => {
    expect(textLines("\nIra Aldridge\nas Othello\n")).toBe(
      "Ira Aldridge\nas Othello",
    );
    expect(textLines("A print, <i>c.</i> 1825\nlithograph")).toBe(
      "A print, c. 1825\nlithograph",
    );
  });

  // HTML as a browser lays it out: its source's line breaks are spaces, and each `<br>`
  // and paragraph is a line.
  it("lays HTML out as a browser does", () => {
    expect(
      textLines(
        "<p>Rome's great\n  amphitheater.</p><p>Built 70&#8211;80.<br>Restored &amp; kept.</p>",
      ),
    ).toBe("Rome's great amphitheater.\nBuilt 70–80.\nRestored & kept.");
  });
});

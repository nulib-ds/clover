import { hrefLangOf, localize } from "./value";

describe("localize", () => {
  it("reads a language map in the reader's language, carrying its tag", () => {
    expect(localize({ en: ["Book"], fr: ["Livre"] }, "fr")).toEqual({
      text: "Livre",
      lang: "fr",
    });
    // `none` carries no tag: the text takes the page's language.
    expect(localize({ none: ["1896"] }, "fr")).toEqual({ text: "1896" });
  });

  it("reads only the text among a language's values", () => {
    const values = ["Book", null, { en: ["Livre"] }, 1896];
    expect(localize({ en: values as string[] }).text).toBe("Book, 1896");
    expect(localize({ en: [{}] as unknown as string[] }).text).toBe("");
  });
});

describe("hrefLangOf", () => {
  // A blank line at a value's start or end would show as an empty line where its lines
  // show (`white-space: pre-line`); its lines between stay.
  it("drops a value's blank lines at its ends, and keeps its lines between", () => {
    expect(
      localize(
        { en: ["\n    Letter from\n    John Smith\n  ", "Draft\r\n"] },
        "en",
      ),
    ).toEqual({
      text: "    Letter from\n    John Smith, Draft",
      lang: "en",
    });
    expect(localize("\nIra Aldridge\nas Othello\n").text).toBe(
      "Ira Aldridge\nas Othello",
    );
  });

  it("reads one language an external resource gives as its page's (Cookbook 0047)", () => {
    expect(hrefLangOf({ language: ["en"] })).toBe("en");
    expect(hrefLangOf({ language: "pt-BR" })).toBe("pt-BR");
    // Several, none, or none that is a tag: no hreflang, which holds one.
    expect(hrefLangOf({ language: ["en", "fr"] })).toBeUndefined();
    expect(hrefLangOf({})).toBeUndefined();
    expect(hrefLangOf({ language: ["not a tag"] })).toBeUndefined();
    // Never the label's language.
    expect(hrefLangOf({ label: { en: ["Home page"] } })).toBeUndefined();
  });
});

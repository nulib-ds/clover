import { describe, expect, it } from "vitest";

import { fileName, pdfTitle } from "./title";

const FILE = "https://example.org/pdfs/Annual%20report%201926.pdf";

describe("fileName", () => {
  it("is the end of the address, as it is written", () => {
    expect(fileName(FILE)).toBe("Annual report 1926.pdf");
    expect(fileName("https://example.org/download/?file=a.pdf#page=2")).toBe(
      "download",
    );
  });

  it("holds for an address that is escaped badly, and for none", () => {
    expect(fileName("https://example.org/100%.pdf")).toBe("100%.pdf");
    expect(fileName("https://example.org")).toBe("");
    expect(fileName("report.pdf")).toBe("");
    expect(fileName(undefined)).toBe("");
  });
});

describe("pdfTitle", () => {
  const body = { id: FILE, label: { en: ["Annual report"] } };
  const canvas = { label: { en: ["Report and accounts"] } };
  const partOf = { en: ["Records of the society"] };

  it("is the page's own label, whatever else there is", () => {
    expect(
      pdfTitle({ label: { fr: ["Rapport"] }, body, canvas, partOf }),
    ).toEqual({ text: "Rapport", lang: "fr" });
    expect(pdfTitle({ label: "—", body, canvas, partOf })?.text).toBe("—");
  });

  it("is then the PDF's, its Canvas's, its Manifest's, the first that says something", () => {
    expect(pdfTitle({ body, canvas, partOf })?.text).toBe("Annual report");
    expect(
      pdfTitle({ body: { id: FILE, label: { none: ["…"] } }, canvas, partOf })
        ?.text,
    ).toBe("Report and accounts");
    expect(
      pdfTitle({
        body: { id: FILE },
        canvas: { label: { none: [" - "] } },
        partOf,
      })?.text,
    ).toBe("Records of the society");
  });

  it("passes by a PDF's label that only repeats its file's name", () => {
    for (const label of [
      "Annual report 1926.pdf",
      "Annual%20report%201926.pdf",
    ])
      expect(
        pdfTitle({ body: { id: FILE, label: { none: [label] } }, canvas })
          ?.text,
      ).toBe("Report and accounts");
  });

  it("is the file's name where nothing has a label, and nothing where it has none", () => {
    expect(pdfTitle({ body: { id: FILE }, canvas: {} })).toEqual({
      text: "Annual report 1926.pdf",
    });
    expect(
      pdfTitle({ body: { id: "https://example.org" }, canvas: undefined }),
    ).toBeUndefined();
  });

  it("reads a label in the language asked for, and says which it is in", () => {
    const label = { en: ["Paper"], ja: ["紙"] };
    expect(
      pdfTitle({ body: { id: FILE, label }, canvas, language: "ja" }),
    ).toEqual({ text: "紙", lang: "ja" });
  });
});

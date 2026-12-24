import { describe, expect, it } from "vitest";
import { fontFiles, fontLoads, fontSheets, webFonts } from "./fonts";

/*
 * The open fonts a look may name (`fonts.ts`). That each is on the CDN, at each weight, is
 * asked of the CDN and not here (all were, on 2026-12-22).
 */
describe("the fonts a look loads", () => {
  it("is the first of its families that is an open one, by the name a person says", () => {
    expect(webFonts({ font: "eb garamond, Georgia, serif" })).toEqual([
      { name: "EB Garamond", weights: [400, 500, 600] },
    ]);
    expect(webFonts({ font: '"Source Serif 4", serif' })).toEqual([
      { name: "Source Serif 4", weights: [400, 500, 600] },
    ]);
    // A licensed one shows where a computer has it, and the open one after it loads.
    expect(webFonts({ font: "Akkurat, Inter, sans-serif" })).toEqual([
      { name: "Inter", weights: [400, 500, 600] },
    ]);
    expect(webFonts({ font: "Georgia, serif" })).toEqual([]);
    expect(webFonts({})).toEqual([]);
  });

  it("asks for the weights a family has, and for titles the regular one alone", () => {
    expect(webFonts({ font: "Lato" })[0].weights).toEqual([400, 700]);
    expect(webFonts({ font: "DM Serif Display" })[0].weights).toEqual([400]);
    expect(webFonts({ font: "Alegreya Sans" })[0].weights).toEqual([
      400, 500, 700,
    ]);
    expect(
      webFonts({ font: "Inter, sans-serif", titleFont: "Lora, serif" }),
    ).toEqual([
      { name: "Inter", weights: [400, 500, 600] },
      { name: "Lora", weights: [400] },
    ]);
    // One font for both is asked for once.
    expect(webFonts({ font: "Lora", titleFont: "Lora" })).toHaveLength(1);
  });

  it("loads each from jsDelivr alone, at its major version: stylesheets for a page, files for the app", () => {
    const [font] = webFonts({ font: "EB Garamond" });
    expect(fontSheets(font)).toEqual(
      [400, 500, 600].map(
        (weight) =>
          `https://cdn.jsdelivr.net/npm/@fontsource/eb-garamond@5/${weight}.css`,
      ),
    );
    // Each weight in two: the letters of English, and the rest of Latin's, as "Tōkaidō" has.
    expect(fontFiles(font)).toHaveLength(6);
    expect(fontFiles(font).slice(2, 4)).toEqual(
      ["latin", "latin-ext"].map((letters) => ({
        weight: 500,
        url: `https://cdn.jsdelivr.net/npm/@fontsource/eb-garamond@5/files/eb-garamond-${letters}-500-normal.woff2`,
      })),
    );
    expect(fontSheets(webFonts({ font: "Source Sans 3" })[0])[0]).toContain(
      "/@fontsource/source-sans-3@5/",
    );
  });

  it("knows a font no page can load, so a look can say where it shows", () => {
    for (const font of [
      "Inter, sans-serif",
      "'IBM Plex Serif', serif",
      "serif",
      "system-ui",
      "ui-monospace",
    ])
      expect(fontLoads(font), font).toBe(true);
    for (const font of ["Georgia, serif", "Akkurat", "Campton, Inter"])
      expect(fontLoads(font), font).toBe(false);
  });
});

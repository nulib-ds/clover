import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it } from "vitest";

import { OpenLink } from "./OpenLink";

const BLUE = "rgb(0, 0, 238)";
const WHITE = "rgb(255, 255, 255)";

/** Open on a page that gives its links a color, under these of Clover's sheets. */
const page = document.createElement("style");
const colorsUnder = (...sheets: string[]) => {
  page.textContent = [
    ...sheets.map((sheet) =>
      readFileSync(resolve(__dirname, "../..", sheet), "utf8").replaceAll(
        "var(--clover-color-control-glyph, #fff)",
        WHITE,
      ),
    ),
    `#open { color: ${BLUE} }`,
  ].join("\n");
  document.head.append(page);
  render(<OpenLink id="open" address="https://example.org/report.pdf" />);
  const link = screen.getByRole("link", { name: "Open" });
  return {
    link: getComputedStyle(link).color,
    // What its path's own `currentColor` is.
    glyph: getComputedStyle(link.querySelector("path")!).color,
  };
};
afterEach(() => page.remove());

describe("OpenLink", () => {
  it("keeps its glyph white on the controls' dark fill where the page colors its links (WCAG 1.4.11)", () => {
    expect(colorsUnder("ui/Button.css", "components/Pdf/Pdf.css")).toEqual({
      link: BLUE,
      glyph: WHITE,
    });
  });

  it("gives it the link's color on a page with no stylesheet, and no fill", () => {
    expect(colorsUnder("components/Pdf/Pdf.css")).toEqual({
      link: BLUE,
      glyph: BLUE,
    });
  });
});

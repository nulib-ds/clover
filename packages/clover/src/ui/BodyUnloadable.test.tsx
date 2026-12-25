import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { type BodyMediaKind, BodyUnloadable } from "./BodyUnloadable";

/** Its own stylesheet, as what hid its live region was a rule there. */
const sheet = document.createElement("style");
beforeEach(() => {
  sheet.textContent = readFileSync(
    resolve(__dirname, "BodyUnloadable.css"),
    "utf8",
  );
  document.head.append(sheet);
});
afterEach(() => sheet.remove());

describe("BodyUnloadable", () => {
  it("has its live region in the tree before it has anything to say (WCAG 4.1.3)", () => {
    const { rerender } = render(<BodyUnloadable kind="image" shown={false} />);
    // By its role, which finds nothing that is `display: none`.
    const status = screen.getByRole("status");
    expect(status).toBeEmptyDOMElement();
    rerender(<BodyUnloadable kind="image" shown />);
    expect(screen.getByRole("status")).toBe(status);
    expect(status).toHaveTextContent("This image could not be loaded.");
  });

  it.each<[BodyMediaKind, string]>([
    ["image", "This image could not be loaded."],
    ["video", "This video could not be loaded."],
    ["audio", "This audio could not be loaded."],
    ["model", "This model could not be loaded."],
    ["pdf", "This PDF could not be loaded."],
  ])("says what could not be loaded: %s", (kind, words) => {
    render(<BodyUnloadable kind={kind} shown />);
    expect(screen.getByRole("status")).toHaveTextContent(words);
  });

  it("puts what it is given beside its words, and says no more for it", () => {
    const note = (shown: boolean) => (
      <BodyUnloadable kind="pdf" shown={shown}>
        <a href="https://example.org/report.pdf">Open</a>
      </BodyUnloadable>
    );
    const { rerender } = render(note(false));
    expect(screen.queryByRole("link")).toBeNull();
    rerender(note(true));
    const status = screen.getByRole("status");
    expect(status).not.toContainElement(screen.getByRole("link"));
    expect(status.parentElement).toContainElement(screen.getByRole("link"));
  });
});

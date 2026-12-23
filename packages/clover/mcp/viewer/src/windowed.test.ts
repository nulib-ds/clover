// @vitest-environment jsdom
import { describe, expect, it } from "vitest";

import { STORY_CLASS } from "../../src/sheet";
import { isStory, windowOf } from "./windowed";

const made = (html: string) => {
  const box = document.createElement("div");
  box.innerHTML = html;
  return [...box.children] as HTMLElement[];
};

describe("windowOf", () => {
  it("gives a story a window, however deep in the layout it is", () => {
    for (const html of [
      `<div class="${STORY_CLASS}"></div>`,
      `<clover-root><div><div class="group ${STORY_CLASS}"></div></div></clover-root>`,
    ]) {
      expect(windowOf(made(html))).toBe("tall");
      expect(isStory(made(html))).toBe(true);
    }
  });

  it("gives one to a layout with a share of the window's height in its styles", () => {
    for (const height of [
      "80vh",
      "100svh",
      "50dvh",
      "calc(100vh - 4rem)",
      "30vmin",
    ])
      expect(
        windowOf(
          made(
            `<clover-root><div style="height: ${height}"></div></clover-root>`,
          ),
        ),
        height,
      ).toBe("tall");
  });

  it("holds one that keeps a box in sight to that height, and no taller", () => {
    expect(
      windowOf(
        made(
          '<div style="position: sticky; top: 0"></div><clover-body></clover-body>',
        ),
      ),
    ).toBe("most");
  });

  it("leaves any other to its frame: a width's share is none of the height's", () => {
    for (const html of [
      "<clover-viewer></clover-viewer>",
      '<clover-root style="width: 80vw; max-height: 30rem"></clover-root>',
      '<div class="of-100vh"><p style="font-family: Fixedsys">90vh</p></div>',
    ]) {
      expect(windowOf(made(html)), html).toBeUndefined();
      expect(isStory(made(html)), html).toBe(false);
    }
  });
});

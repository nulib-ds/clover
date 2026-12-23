import { type Page, expect, test } from "@playwright/test";

import { manifestOf, openPanel, serveIIIF } from "./fixtures";

/*
 * What a contrast theme (`forced-colors: active`) makes of a list whose chosen item has a
 * line at its edge. The others keep a see-through border for its room, which a browser then
 * paints in a solid system color, so every one of them showed a line (N81, 2026-12-22).
 * There it takes the color of the ground under it, and the chosen one's alone shows, in the
 * highlight (WCAG 1.4.1).
 */

const TAGS = ["en", "fr", "de", "es", "it", "pt", "ja", "fi"];
const inEach = (word: string) =>
  Object.fromEntries(TAGS.map((tag) => [tag, [`${word} ${tag}`]]));

/** Titled and described in more languages than show as codes, so they fold into a menu. */
const FOLDED = {
  ...manifestOf(1),
  id: "https://fixtures.test/in-eight-languages.json",
  label: inEach("Title"),
  summary: inEach("Summary"),
};

/** Cookbook 0026: a recording with chapters, and so a Panel of About and Contents. */
const OPERA = "https://fixtures.test/0026-toc-opera.json";

interface List {
  address: string;
  /** Brings it into sight. */
  open: (page: Page, isMobile: boolean) => Promise<void>;
  items: string;
  chosen: string;
  /** Where its line is, and what it is drawn as. */
  side: "border-inline-start" | "border-bottom";
  line: string;
}

const LISTS: Record<string, List> = {
  "a recording's chapters": {
    address: `/?content=${OPERA}`,
    open: (page) => page.getByRole("button", { name: "Chapters" }).click(),
    items: ".clover-canvas-chapters-item",
    chosen: "[data-selected]",
    side: "border-inline-start",
    line: "3px solid",
  },
  "a resource's folded languages": {
    address: `/?content=${FOLDED.id}`,
    open: async (page, isMobile) => {
      await openPanel(page, isMobile);
      await page.locator(".clover-languages-button").click();
    },
    items: ".clover-languages-option",
    chosen: "[data-selected]",
    side: "border-inline-start",
    line: "3px solid",
  },
  "the Panel's tabs": {
    address: `/?panel=tabs&content=${OPERA}`,
    open: openPanel,
    items: ".clover-sections-button",
    chosen: '[aria-selected="true"]',
    side: "border-bottom",
    line: "2px solid",
  },
};

/** A system color, as the browser resolves it. */
const system = (page: Page, name: string) =>
  page.evaluate((name) => {
    const probe = document.createElement("div");
    probe.style.backgroundColor = name;
    document.body.append(probe);
    const { backgroundColor } = getComputedStyle(probe);
    probe.remove();
    return backgroundColor;
  }, name);

for (const [name, list] of Object.entries(LISTS))
  test(`in forced colors, only the chosen one of ${name} has a line`, async ({
    page,
    browserName,
    isMobile,
  }) => {
    test.skip(
      browserName === "webkit",
      "WebKit answers the query, and forces no color",
    );
    const { address, open, items, chosen, side, line } = list;
    // Dark too, for Chromium's dark palette, whose ground is no color of Clover's own.
    await page.emulateMedia({ forcedColors: "active", colorScheme: "dark" });
    await serveIIIF(page);
    await page.route(FOLDED.id, (route) =>
      route.fulfill({
        contentType: "application/json",
        headers: { "Access-Control-Allow-Origin": "*" },
        body: JSON.stringify(FOLDED),
      }),
    );
    await page.goto(address);
    await open(page, isMobile);
    await expect(page.locator(`${items}${chosen}`)).toHaveCount(1);
    await expect(page.locator(`${items}${chosen}`)).toBeVisible();
    expect(await page.locator(items).count()).toBeGreaterThan(1);

    const canvas = await system(page, "Canvas");
    /** Each item: whether it is the one chosen, its line, and the ground it lies on. */
    const lines = () =>
      page.locator(items).evaluateAll(
        (nodes, { chosen, side, canvas }) =>
          nodes.map((node) => {
            const style = getComputedStyle(node);
            const read = (part: string) =>
              style.getPropertyValue(`${side}-${part}`);
            // The first ground under it that is not see-through, else the page's.
            let ground = canvas;
            for (let at: Element | null = node; at; at = at.parentElement) {
              const { backgroundColor } = getComputedStyle(at);
              if (!backgroundColor.startsWith("rgb(")) continue;
              ground = backgroundColor;
              break;
            }
            return {
              chosen: node.matches(chosen),
              line: `${read("width")} ${read("style")}`,
              color: read("color"),
              ground,
            };
          }),
        { chosen, side, canvas },
      );
    const highlight = await system(page, "Highlight");
    expect(highlight).not.toBe(canvas);
    for (const item of await lines())
      expect(item).toEqual({
        chosen: item.chosen,
        line,
        color: item.chosen ? highlight : item.ground,
        ground: canvas,
      });

    // In the page's own colors the others' is see-through, as it was.
    await page.emulateMedia({ forcedColors: "none" });
    for (const item of await lines())
      if (!item.chosen) expect(item.color).toBe("rgba(0, 0, 0, 0)");
  });

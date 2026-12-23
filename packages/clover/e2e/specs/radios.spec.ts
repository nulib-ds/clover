import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { type Page, expect, test } from "@playwright/test";

import {
  CANVAS,
  manifest,
  SEARCH_V2,
  v2Pages,
} from "../../src/fixtures/search";
import { leavesAtOnce, openPanel, serveIIIF } from "./fixtures";

/*
 * What leads somewhere is a radio, one way wherever Clover lists it (Mat, 2026-12-02;
 * `ui/radioPick`): an annotation in the Annotations list and the Canvas's menu, a Contents
 * entry, a chapter, a search's result and a transcript's cue. One tab stop for the group,
 * the arrow keys through it, each gone to as it is reached, and a press, Space or Enter to
 * pick one. Checked here in each browser, as a keyboard sends its keys: a browser's own
 * radio keys differ (one sends no click for Space on a radio checked already, one stops
 * at the last radio where the others go around), so Clover's are its own.
 */

const CATALOG =
  "https://clover.iiif.library.northwestern.edu/mocks/paged/manifest.json";

/** What has focus, as the test reads it: its tag, its type and its accessible name. */
const focused = (page: Page) =>
  page.evaluate(() => {
    const active = document.activeElement as HTMLInputElement | null;
    return active
      ? {
          tag: active.tagName,
          type: active.type,
          checked: active.checked,
          entry: active
            .closest("[data-entry], .clover-contents-entry")
            ?.textContent?.trim(),
        }
      : null;
  });

/**
 * A recording as these tests need one. Every `play()` is counted, and nothing is heard.
 * The harness serves no film, so its element never loads: `loaded` says it has, as a
 * part seeks or plays one at once only then, and leaves one still loading to the Root.
 */
const recording = (page: Page, loaded = true) =>
  page.addInitScript((loaded) => {
    (window as any).__plays = 0;
    HTMLMediaElement.prototype.play = function () {
      (window as any).__plays += 1;
      return Promise.resolve();
    };
    if (loaded)
      Object.defineProperty(HTMLMediaElement.prototype, "readyState", {
        get: () => 4,
      });
  }, loaded);
const plays = (page: Page) => page.evaluate(() => (window as any).__plays);

/**
 * What hides the row in focus, if anything does: at its top, its middle and its foot,
 * the row itself is what is there, nothing over the list (a field, a heading)
 * and no edge of the box that scrolls it (WCAG 2.4.11). Empty when it shows whole.
 */
const focusHidden = (page: Page) =>
  page.evaluate(() => {
    const row = document.activeElement?.closest("label");
    if (!row) return "no row holds the focus";
    const box = row.getBoundingClientRect();
    const x = box.left + box.width / 2;
    const places: [string, number][] = [
      ["top", box.top + 2],
      ["middle", box.top + box.height / 2],
      ["foot", box.bottom - 2],
    ];
    for (const [place, y] of places) {
      const there = document.elementFromPoint(x, y);
      if (!row.contains(there))
        return `its ${place} (${Math.round(y)}) is under ${there?.className || there?.tagName}`;
    }
    return "";
  });

/**
 * The pointer moved onto something as a hand moves it, a little at a time: its moves on
 * the way say it has moved, where a jump there says only that it is there. While a
 * list's keys are in use, only a pointer that moved points (`ui/radioPick`).
 */
/**
 * The pointer to the middle of what is named, in whole pixels, as Firefox places it: a
 * pixel's fraction can be the edge of the box around it.
 */
const pointAt = async (page: Page, target: ReturnType<Page["locator"]>) => {
  const box = (await target.boundingBox())!;
  await page.mouse.move(
    Math.round(box.x + box.width / 2),
    Math.round(box.y + box.height / 2),
    { steps: 6 },
  );
};

/** Whether a hotspot's popover shows: in sight, and wholly there. */
const popoverShows = (hotspot: ReturnType<Page["locator"]>) =>
  hotspot.locator(".clover-tip").evaluate((tip) => {
    const style = getComputedStyle(tip);
    return style.visibility === "visible" && style.opacity === "1";
  });

/** A row's time, as it shows it ("1:05"), in seconds. */
const startOf = async (radio: ReturnType<Page["locator"]>) => {
  const [, minutes, seconds] = /(\d+):(\d\d)/.exec(
    (await radio.evaluate((input) => input.closest("label")!.textContent)) ??
      "",
  )!;
  return Number(minutes) * 60 + Number(seconds);
};

test.describe("the Annotations list", () => {
  test.beforeEach(async ({ page, isMobile }) => {
    test.skip(isMobile, "a keyboard's keys");
    await serveIIIF(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(`/?content=${CATALOG}`);
    await page.getByRole("button", { name: "Annotations" }).click();
    await expect(page.locator(".clover-annotations-canvas")).toHaveCount(8);
  });

  test("is one group of radios, every entry among them, none checked until one is picked", async ({
    page,
  }) => {
    const radios = page.locator(".clover-annotations-entry > input");
    await expect(radios).toHaveCount(16);
    const names = await radios.evaluateAll((all) => [
      ...new Set(all.map((radio) => (radio as HTMLInputElement).name)),
    ]);
    expect(names).toHaveLength(1);
    await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
    // Named by what each says, as its hotspot is.
    await expect(radios.first()).toHaveAccessibleName(/^Then/);
  });

  test("the arrow keys go from one entry to the next, across Canvases, each checked and gone to", async ({
    page,
  }) => {
    const radios = page.locator(".clover-annotations-entry > input");
    await radios.first().focus();
    // Down: the next entry, on the same Canvas, checked, focus with it.
    await page.keyboard.press("ArrowDown");
    await expect(radios.nth(1)).toBeFocused();
    await expect(radios.nth(1)).toBeChecked();
    await expect(
      page.locator('.clover-annotations-entry[data-selected="true"]'),
    ).toHaveCount(1);
    // On to the next Canvas's: the view goes there, and its annotations are current.
    await page.keyboard.press("ArrowDown");
    await expect(radios.nth(2)).toBeFocused();
    await expect(radios.nth(2)).toBeChecked();
    await expect(
      page.locator('.clover-annotations-canvas[aria-current="true"]'),
    ).toContainText("Page 6");
    // And back.
    await page.keyboard.press("ArrowUp");
    await expect(radios.nth(1)).toBeFocused();
    await expect(radios.nth(1)).toBeChecked();
    // At either end the keys stop, in every browser alike: no going around to the far end.
    await radios.first().focus();
    await page.keyboard.press("ArrowUp");
    await expect(radios.first()).toBeFocused();
    // Its hotspot's radio is the one checked on the Canvas, as it is from the menu.
    await expect(
      page.locator(".clover-canvas-annotation > input:checked"),
    ).toHaveCount(1);
  });

  test("is one tab stop: Shift+Tab leaves the list past the entries before, and Tab comes back to the one checked", async ({
    page,
    browserName,
  }) => {
    test.skip(
      browserName === "webkit",
      "Safari's Tab skips buttons unless its setting says otherwise",
    );
    const radios = page.locator(".clover-annotations-entry > input");
    await radios.nth(3).focus();
    await page.keyboard.press("Space");
    await expect(radios.nth(3)).toBeChecked();
    // Back out of the list in one press, the three entries before it no stops.
    await page.keyboard.press("Shift+Tab");
    expect(
      await page.evaluate(() =>
        Boolean(document.activeElement?.closest(".clover-annotations-list")),
      ),
    ).toBe(false);
    await page.keyboard.press("Tab");
    await expect(radios.nth(3)).toBeFocused();
  });

  test("is one tab stop with none picked too: Tab leaves it, on or back, from whichever entry has the focus", async ({
    page,
  }) => {
    await leavesAtOnce(page, page.locator(".clover-annotations-entry > input"));
  });

  test("a press anywhere on an entry picks it, its radio checked", async ({
    page,
  }) => {
    const entry = page.locator(".clover-annotations-entry").nth(5);
    await entry.click();
    await expect(entry.locator("> input")).toBeChecked();
    await expect(entry).toHaveAttribute("data-selected", "true");
  });

  /*
   * The keys go through the list with the pointer left where it was, on an entry. The
   * entry each key reaches keeps the highlight, its annotation the active one on the
   * Canvas, and the pointer points again once it moves. What a list brings under a
   * pointer at rest says the pointer has entered it (WebKit sent an entry `mouseover` as
   * its section opened under the pointer, seen 2026-12-02), and once the list's keys are
   * in use only a pointer that moves is taken at its word. A browser driven from here
   * brings nothing under a pointer at rest on demand, so `ui/radioPick.test.tsx` holds
   * that part.
   */
  test("a pointer at rest on the list takes no highlight from the entry the keys reach", async ({
    page,
  }) => {
    const entries = page.locator(".clover-annotations-entry");
    const radios = page.locator(".clover-annotations-entry > input");
    const highlighted = page.locator(
      '.clover-annotations-entry[data-highlighted="true"]',
    );
    await entries.nth(3).hover();
    await expect(entries.nth(3)).toHaveAttribute("data-highlighted", "true");
    await radios.first().focus();
    for (let at = 1; at < 12; at += 1) {
      await page.keyboard.press("ArrowDown");
      await expect(radios.nth(at)).toBeFocused();
      await expect(entries.nth(at)).toHaveAttribute("data-highlighted", "true");
      await expect(highlighted).toHaveCount(1);
      await expect(
        page.locator('.clover-canvas-annotation[data-active="true"]'),
      ).toHaveAttribute("data-selected", "true");
    }
    // The pointer moves: what it comes to is pointed at, as ever. An entry it can reach
    // where `pointAt` puts it: not one whose middle is the open box's very edge.
    const visible = await entries.evaluateAll((all) =>
      all.findIndex((entry) => {
        const box = entry.getBoundingClientRect();
        const there = document.elementFromPoint(
          Math.round(box.left + box.width / 2),
          Math.round(box.top + box.height / 2),
        );
        return (
          entry.contains(there) &&
          !entry.contains(document.activeElement) &&
          box.height > 0
        );
      }),
    );
    expect(visible).toBeGreaterThanOrEqual(0);
    await pointAt(page, entries.nth(visible));
    await expect(entries.nth(visible)).toHaveAttribute(
      "data-highlighted",
      "true",
    );
    await expect(highlighted).toHaveCount(1);
  });

  /*
   * Mat, 2026-12-02: "keyboard focusing on annotation should be treated like a hover.
   * where it highlights annotation in canvas and draws the popover." The annotation an
   * entry stands for is the active one on the Canvas while its entry holds the
   * keyboard's focus or is pointed at, and names itself there in its popover, picked or
   * not; one at a time.
   */
  test("an entry in focus or under the pointer highlights its annotation on the Canvas, its popover showing, picked or not", async ({
    page,
  }) => {
    const entries = page.locator(".clover-annotations-entry");
    const radios = page.locator(".clover-annotations-entry > input");
    const hotspots = page.locator(".clover-canvas-annotation");
    // An arrow key goes to the second: its Canvas comes, with the two on it.
    await radios.first().focus();
    await page.keyboard.press("ArrowDown");
    await expect(radios.nth(1)).toBeChecked();
    await expect(hotspots).toHaveCount(2);
    // In focus, and picked by the key: active, its popover showing.
    await expect(hotspots.nth(1)).toHaveAttribute("data-active", "true");
    await expect.poll(() => popoverShows(hotspots.nth(1))).toBe(true);
    // Focus on the first, as Tab leaves it on one not picked: its annotation is the
    // active one, its popover showing, and the picked one's put away.
    await radios.first().focus();
    await expect(radios.first()).not.toBeChecked();
    await expect(hotspots.first()).toHaveAttribute("data-active", "true");
    await expect(hotspots.first()).not.toHaveAttribute("data-selected");
    await expect.poll(() => popoverShows(hotspots.first())).toBe(true);
    await expect.poll(() => popoverShows(hotspots.nth(1))).toBe(false);
    // Under the pointer, the same: the second's again.
    await pointAt(page, entries.nth(1));
    await expect(hotspots.nth(1)).toHaveAttribute("data-active", "true");
    await expect.poll(() => popoverShows(hotspots.nth(1))).toBe(true);
    await expect.poll(() => popoverShows(hotspots.first())).toBe(false);
  });
});

test.describe("Contents", () => {
  test.beforeEach(async ({ page, isMobile }) => {
    test.skip(isMobile, "a keyboard's keys");
    await serveIIIF(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("/?content=https://fixtures.test/0024-book-4-toc.json");
    await page.getByRole("button", { name: "Contents" }).click();
    await expect(
      page.getByRole("navigation", { name: "Contents" }),
    ).toBeVisible();
  });

  test("the arrow keys pass over a closed entry's entries, and go through them once it is open", async ({
    page,
  }) => {
    const nav = page.getByRole("navigation", { name: "Contents" });
    const first = nav.getByRole("radio", { name: /^Tabiba Tabiban/ });
    const second = nav.getByRole("radio", { name: /^Arede'et/ });
    await expect(first).toBeChecked();
    await first.focus();
    await page.keyboard.press("ArrowDown");
    await expect(second).toBeFocused();
    /*
     * Gone to: its first Canvas is Monday's, the deepest entry there, so Monday is the one
     * checked, and the way to it has opened.
     */
    const monday = nav.getByRole("radio", { name: "Monday" });
    await expect(monday).toBeChecked();
    await expect(nav.getByRole("group", { name: /^Arede'et/ })).toBeVisible();
    // On into its entries, now in sight, and past the last, around to the first.
    await page.keyboard.press("ArrowDown");
    await expect(monday).toBeFocused();
    await page.keyboard.press("ArrowDown");
    const tuesday = nav.getByRole("radio", { name: "Tuesday" });
    await expect(tuesday).toBeFocused();
    await expect(tuesday).toBeChecked();
    // And back up, out of them.
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowUp");
    await expect(second).toBeFocused();

    /*
     * Closed by its button, its entries are out of sight and out of the group: no key
     * lands on one. Down from it, the last in sight, goes nowhere.
     */
    await nav.getByRole("button", { name: /^Sections in Arede'et/ }).click();
    await expect(monday).toBeHidden();
    await second.focus();
    await page.keyboard.press("ArrowDown");
    expect((await focused(page))?.entry).toMatch(/^Arede'et/);
    await expect(monday).toBeHidden();

    /*
     * Monday, the current entry, is in the closed one: out of sight, and no longer the
     * one checked, as Tab passes over a group whose checked radio can take no focus
     * (Safari), and the list would be out of the keyboard's reach. The closed entry that
     * holds it is the one checked meanwhile: out of the list, and back in, on it.
     */
    await expect(nav.locator("input:checked:disabled")).toHaveCount(0);
    await expect(second).toBeChecked();
    const inList = () =>
      page.evaluate(() =>
        Boolean(document.activeElement?.closest(".clover-contents-list")),
      );
    await page.keyboard.press("Shift+Tab");
    expect(await inList()).toBe(false);
    await page.keyboard.press("Tab");
    await expect(second).toBeFocused();
  });
});

test.describe("a recording's annotations", () => {
  const FILM =
    "https://clover.iiif.library.northwestern.edu/mocks/rudolf-hess-nuremberg/manifest.json";

  test.beforeEach(async ({ page, isMobile }) => {
    test.skip(isMobile, "a keyboard's keys");
    await recording(page);
    await serveIIIF(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(`/?content=${FILM}`);
  });

  test("an arrow key's move only goes to one; Space plays from it", async ({
    page,
  }) => {
    // The list in the panel, beside the Body: the panel's button, after the Canvas's.
    await page.getByRole("button", { name: "Annotations" }).last().click();
    const listed = page.locator("li.clover-annotations-entry > input");
    await expect.poll(async () => listed.count()).toBeGreaterThan(2);
    // The first, picked: the film opens past its still and plays from there, once it is
    // made, which comes after its controls show on a busy machine.
    await listed.first().focus();
    await page.keyboard.press("Space");
    await expect(listed.first()).toBeChecked();
    await expect(page.getByTestId("clover-canvas-transport")).toBeVisible();
    await expect.poll(() => plays(page)).toBe(1);
    // An arrow key's move goes to the next, and starts nothing (WCAG 3.2.2).
    await page.keyboard.press("ArrowDown");
    await expect(listed.nth(1)).toBeFocused();
    await expect(listed.nth(1)).toBeChecked();
    expect(await plays(page)).toBe(1);
    // Space picks it: played from where it starts.
    await page.keyboard.press("Space");
    await expect.poll(() => plays(page)).toBe(2);
  });
});

test.describe("Search's results", () => {
  test.beforeEach(async ({ page, isMobile }) => {
    test.skip(isMobile, "a keyboard's keys");
    await serveIIIF(page);
    await page.route("https://search.test/book.json", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "Access-Control-Allow-Origin": "*" },
        body: JSON.stringify(
          manifest([{ id: SEARCH_V2, type: "SearchService2" }]),
        ),
      }),
    );
    await page.route(`${SEARCH_V2}**`, (route) => {
      const answer = (v2Pages as Record<string, unknown>)[
        route.request().url()
      ];
      return route.fulfill({
        status: answer ? 200 : 500,
        contentType: "application/json",
        headers: { "Access-Control-Allow-Origin": "*" },
        body: answer ? JSON.stringify(answer) : "{}",
      });
    });
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("/?content=https://search.test/book.json&panel=tabs");
    await openPanel(page, false);
    await page.getByRole("tab", { name: "Search" }).click();
    const field = page.locator(".clover-content-search").getByRole("searchbox");
    await field.fill("bird");
    await field.press("Enter");
    await expect(page.locator(".clover-content-search-hit")).toHaveCount(3);
  });

  test("are one group of radios: the arrow keys go from one result to the next, on its Canvas", async ({
    page,
  }) => {
    const radios = page.locator(".clover-content-search-hit > input");
    const names = await radios.evaluateAll((all) => [
      ...new Set(all.map((radio) => (radio as HTMLInputElement).name)),
    ]);
    expect(names).toHaveLength(1);
    // The answer goes to its first result, which is the one checked.
    await expect(radios.first()).toBeChecked();
    await expect(radios.first()).toHaveAccessibleName(/bird/i);
    await radios.first().focus();
    await page.keyboard.press("ArrowDown");
    await expect(radios.nth(1)).toBeFocused();
    await expect(radios.nth(1)).toBeChecked();
    await page.keyboard.press("ArrowDown");
    await expect(radios.nth(2)).toBeFocused();
    await expect(radios.nth(2)).toBeChecked();
    // Its place is the steps', read in the field: the third of three.
    await expect(page.locator(".clover-steps-position").first()).toContainText(
      "3 / 3",
    );
    // The last: the key goes nowhere.
    await page.keyboard.press("ArrowDown");
    await expect(radios.nth(2)).toBeFocused();
    // Space picks the one a key has reached, and it stays the one checked.
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Space");
    await expect(radios.nth(1)).toBeChecked();
    await expect(radios.nth(1)).toBeFocused();
  });

  /*
   * WCAG 2.4.11 (review of 2026-12-02). The field is held as the results scroll under
   * it, in a box of their own where something holds Search to a height. The radio that
   * takes focus lies over its whole result, with the result's room over it, so a result
   * an arrow key reaches comes to rest whole in sight, going down and coming back up: in
   * tabs, in an accordion, whose open section is a box of its own, and where the page
   * itself scrolls them, as Search by itself has no box. On a radio in the result's
   * corner, a result came to rest under the field.
   */
  for (const layout of ["tabs", "accordion", "a page that scrolls"] as const)
    test(`a result an arrow key reaches comes to rest whole in sight, in ${layout}`, async ({
      page,
    }) => {
      const many = `${SEARCH_V2}?q=many`;
      await page.route(
        (url) => url.href === many,
        (route) =>
          route.fulfill({
            status: 200,
            contentType: "application/json",
            headers: { "Access-Control-Allow-Origin": "*" },
            body: JSON.stringify({
              "@context": "http://iiif.io/api/search/2/context.json",
              id: many,
              type: "AnnotationPage",
              // Some of a line, some of three, so a result's height is not the field's.
              items: Array.from({ length: 40 }, (_, index) => ({
                id: `https://example.org/many/${index + 1}`,
                type: "Annotation",
                motivation: "highlighting",
                body: {
                  type: "TextualBody",
                  value:
                    index % 3
                      ? `Result ${index + 1}`
                      : `Result ${index + 1}, with a line of its page around the word that was found, running on to a second line and to a third`,
                },
                target: `${CANVAS(1)}#xywh=100,${100 + index * 30},250,20`,
              })),
            }),
          }),
      );
      if (layout === "accordion") {
        await page.goto("/?content=https://search.test/book.json");
        await page.getByRole("button", { name: "Search" }).click();
      }
      // Search by itself, in no box that scrolls: the field is held at the window's top.
      if (layout === "a page that scrolls")
        await page.goto("/?scene=search&content=https://search.test/book.json");
      const field = page
        .locator(".clover-content-search")
        .getByRole("searchbox");
      await field.fill("many");
      await field.press("Enter");
      const radios = page.locator(".clover-content-search-hit > input");
      await expect(radios).toHaveCount(40);
      await expect(page.locator(".clover-content-search")).toHaveAttribute(
        "data-sticky",
      );
      await radios.first().focus();
      for (let at = 1; at < 40; at += 1) {
        await page.keyboard.press("ArrowDown");
        await expect(radios.nth(at)).toBeFocused();
        await expect
          .poll(() => focusHidden(page), {
            message: `result ${at + 1}, going down`,
          })
          .toBe("");
      }
      for (let at = 38; at >= 0; at -= 1) {
        await page.keyboard.press("ArrowUp");
        await expect(radios.nth(at)).toBeFocused();
        await expect
          .poll(() => focusHidden(page), {
            message: `result ${at + 1}, coming up`,
          })
          .toBe("");
      }
    });

  /*
   * Mat, 2026-12-02: "search results should be handled as radios as well", of the results
   * on the Canvas, a button and a tab stop each before. There too they are the view's one
   * group: Tab reaches it once, an arrow key goes from one result to the next, and the
   * list beside the Canvas, and its count, go with it.
   */
  test("on the Canvas too they are one group: an arrow key goes to the next result, the list with it", async ({
    page,
  }) => {
    const viewport = page.getByTestId("clover-canvas-viewport");
    const onCanvas = page.locator(".clover-canvas-overlays").getByRole("radio");
    const listed = page.locator(".clover-content-search-hit > input");
    // The first page's two results, the answer's first the one checked in both places.
    await expect(onCanvas).toHaveCount(2);
    await expect(onCanvas.first()).toBeChecked();
    await expect(listed.first()).toBeChecked();
    await expect(onCanvas.first()).toHaveAccessibleName(/bird/i);
    // One tab stop, on the one checked.
    await viewport.focus();
    await page.keyboard.press("Tab");
    await expect(onCanvas.first()).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(onCanvas.nth(1)).toBeFocused();
    await expect(onCanvas.nth(1)).toBeChecked();
    await expect(listed.nth(1)).toBeChecked();
    await expect(page.locator(".clover-steps-position").first()).toContainText(
      "2 / 3",
    );
    // The page's last: the key stays. Shift+Tab leaves the group for the viewport.
    await page.keyboard.press("ArrowDown");
    await expect(onCanvas.nth(1)).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(viewport).toBeFocused();
    // The Canvas's keys still go to it from a result, as they did from the button it was:
    // sent on to the viewport, which takes a key as its own only when it is its target.
    await page.keyboard.press("Tab");
    await expect(onCanvas.nth(1)).toBeFocused();
    await viewport.evaluate((element) => {
      (window as any).__sent = [];
      element.addEventListener("keydown", (event) => {
        if (event.target === element)
          (window as any).__sent.push((event as KeyboardEvent).key);
      });
    });
    await page.keyboard.press("+");
    await page.keyboard.press("0");
    expect(await page.evaluate(() => (window as any).__sent)).toEqual([
      "+",
      "0",
    ]);
    await expect(onCanvas.nth(1)).toBeFocused();
  });
});

test.describe("a Transcript's cues", () => {
  // The docs' film of the Nuremberg judgment: its captions are its own, served from disk.
  const FILM =
    "https://clover.iiif.library.northwestern.edu/mocks/rudolf-hess-nuremberg/manifest.json";

  const open = async (page: Page, loaded = true) => {
    await recording(page, loaded);
    await serveIIIF(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(`/?content=${FILM}`);
    await page.getByRole("button", { name: "Transcript" }).click();
    await expect
      .poll(() => page.locator(".clover-transcript-cue").count())
      .toBeGreaterThan(3);
    return page.locator(".clover-transcript-cue > label > input");
  };
  // Where the film is; before it is there (as it opens from its still), nowhere.
  const time = (page: Page) =>
    page.evaluate(() => document.querySelector("video")?.currentTime ?? -1);

  test.beforeEach(({ isMobile }) => {
    test.skip(isMobile, "a keyboard's keys");
  });

  test("are one group of radios: an arrow key goes to the next cue and starts nothing, Space plays", async ({
    page,
  }) => {
    const radios = await open(page);
    const names = await radios.evaluateAll((all) => [
      ...new Set(all.map((radio) => (radio as HTMLInputElement).name)),
    ]);
    expect(names).toHaveLength(1);
    // Named by its time and its words, as its row shows them.
    await expect(radios.first()).toHaveAccessibleName(/^\d+:\d\d /);
    const before = await plays(page);
    await radios.first().focus();
    await page.keyboard.press("ArrowDown");
    await expect(radios.nth(1)).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(radios.nth(2)).toBeFocused();
    // Gone to: the film opened past its still, at that cue, and nothing started.
    await expect(page.getByTestId("clover-canvas-transport")).toBeVisible();
    await expect
      .poll(async () => Math.floor(await time(page)))
      .toBe(await startOf(radios.nth(2)));
    expect(await plays(page)).toBe(before);
    // Space picks the cue a key has reached: played from there.
    await page.keyboard.press("Space");
    await expect.poll(() => plays(page)).toBeGreaterThan(before);
    await expect(radios.nth(2)).toBeFocused();
  });

  /*
   * The first key opens the film from its still, and it takes a while to load. A time set
   * on it meanwhile is lost to the one it opens at, so each cue reached is asked of the
   * Root, and the film opens at the last: where focus is.
   */
  test("while the film is still loading, the keys go on through the cues, and it opens at the last one reached", async ({
    page,
  }) => {
    const radios = await open(page, false);
    await radios.first().focus();
    await page.keyboard.press("ArrowDown");
    await expect(page.locator("video")).toBeAttached();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await expect(radios.nth(3)).toBeFocused();
    // Its metadata arrives.
    await page.evaluate(() =>
      document
        .querySelector("video")!
        .dispatchEvent(new Event("loadedmetadata")),
    );
    expect(Math.floor(await time(page))).toBe(await startOf(radios.nth(3)));
    expect(await plays(page)).toBe(0);
  });

  /*
   * A pick meanwhile asks the film to play in the press itself, as well as leaving its
   * time with the Root: a browser may refuse a play that comes later, by itself, as the
   * film's metadata arrives (Safari).
   */
  test("a cue picked while the film is still loading is asked to play within the press", async ({
    page,
  }) => {
    const radios = await open(page, false);
    await radios.first().focus();
    await page.keyboard.press("ArrowDown");
    await expect(page.getByTestId("clover-canvas-transport")).toBeVisible();
    expect(await plays(page)).toBe(0);
    await page.keyboard.press("Space");
    await expect.poll(() => plays(page)).toBe(1);
    await expect(radios.nth(1)).toBeFocused();
  });

  /*
   * Between two cues, or past the last, none is the one playing, so none is checked. The
   * recording comes to it by itself, the focus on whichever cue a key left it on.
   */
  test("are one tab stop while none is playing: Tab leaves them, on or back, from whichever has the focus", async ({
    page,
  }) => {
    const radios = await open(page);
    // A key opens the film past its still.
    await radios.first().focus();
    await page.keyboard.press("ArrowDown");
    await expect(radios.nth(1)).toBeChecked();
    /** The film plays through the first cue, and on past the last. */
    const playOn = async () => {
      for (const [seconds, checked] of [
        [(await startOf(radios.first())) + 1, 1],
        [100_000, 0],
      ]) {
        // Waited for: it takes the still's place once its code has loaded.
        await page.locator("video").evaluate((film, seconds) => {
          (film as HTMLVideoElement).currentTime = seconds;
          film.dispatchEvent(new Event("timeupdate"));
        }, seconds);
        await expect(radios.and(page.locator(":checked"))).toHaveCount(checked);
      }
    };
    await playOn();
    await leavesAtOnce(page, radios, playOn);
  });

  // WCAG 2.4.11 (review of 2026-12-02), as Search's results: in a box under the find field.
  test("a cue an arrow key reaches comes to rest whole in sight", async ({
    page,
  }) => {
    const radios = await open(page);
    await expect(page.locator(".clover-transcript")).toHaveAttribute(
      "data-sticky",
    );
    const count = Math.min(await radios.count(), 30);
    await radios.first().focus();
    for (let at = 1; at < count; at += 1) {
      await page.keyboard.press("ArrowDown");
      await expect(radios.nth(at)).toBeFocused();
      await expect
        .poll(() => focusHidden(page), { message: `cue ${at + 1}, going down` })
        .toBe("");
    }
    for (let at = count - 2; at >= 0; at -= 1) {
      await page.keyboard.press("ArrowUp");
      await expect(radios.nth(at)).toBeFocused();
      await expect
        .poll(() => focusHidden(page), { message: `cue ${at + 1}, coming up` })
        .toBe("");
    }
  });
});

/*
 * A menu too long for its Canvas scrolls, and its rows are a list's: one an arrow key
 * reaches comes to rest whole (WCAG 2.4.11). Firefox moves nothing for a row in sight in
 * part, and WebKit nothing for a radio that is, so the menu's edge cut across the row in
 * focus, or hid all but a hair of it (until 2026-12-22). A Choice's images and a
 * recording's captions are radios that choose (`choices.spec.ts`), so the menu says itself
 * that a key brought the focus: Safari before 18.4 may not show it.
 */
test.describe("the Canvas's menus", () => {
  test.beforeEach(({ isMobile }) => {
    test.skip(isMobile, "a keyboard's keys");
  });

  type Canvas = Record<string, any>;
  /** A recipe's Manifest, its first Canvas changed to have as many of them as this. */
  const recipe = (name: string, change: (canvas: Canvas) => void) => {
    const file = resolve(__dirname, "../../src/fixtures/iiif-cookbook", name);
    const manifest = JSON.parse(readFileSync(file, "utf8"));
    change(manifest.items[0]);
    return manifest;
  };
  /** Annotations of a Canvas's own, in place of any it had. */
  const annotate = (canvas: Canvas, items: Canvas[]) => {
    const id = `${canvas.id}/menu`;
    canvas.annotations = [
      {
        id,
        type: "AnnotationPage",
        items: items.map((item, index) => ({
          id: `${id}/${index}`,
          type: "Annotation",
          ...item,
          target: `${canvas.id}${item.target ?? ""}`,
        })),
      },
    ];
  };
  const names = [..."abcdefghijkl"];
  const MANIFESTS: Record<string, unknown> = {
    "https://menus.test/annotations.json": recipe(
      "0009-book-1.json",
      (canvas) =>
        annotate(
          canvas,
          names.map((name, index) => ({
            motivation: "commenting",
            body: { type: "TextualBody", value: `Note ${name}` },
            target: `#xywh=200,${200 + index * 150},900,100`,
          })),
        ),
    ),
    "https://menus.test/images.json": recipe("0033-choice.json", (canvas) => {
      const { body } = canvas.items[0].items[0];
      const [image] = body.items;
      body.items = names.map((name) => ({
        ...image,
        id: `https://images.test/${name}.jpg`,
        label: { en: [`Image ${name}`] },
        service: undefined,
      }));
    }),
    "https://menus.test/captions.json": recipe(
      "0074-multiple-language-captions.json",
      (canvas) =>
        annotate(
          canvas,
          names.map((name) => ({
            motivation: "supplementing",
            body: {
              id: `https://menus.test/${name}.vtt`,
              type: "Text",
              format: "text/vtt",
              label: { en: [`Captions ${name}`] },
              language: "en",
            },
          })),
        ),
    ),
  };
  const MENUS = [
    ["Annotations", "https://menus.test/annotations.json"],
    [
      "Chapters",
      "https://clover.iiif.library.northwestern.edu/mocks/rudolf-hess-nuremberg/manifest.json",
    ],
    ["Views", "https://menus.test/images.json"],
    ["Captions", "https://menus.test/captions.json"],
  ];
  // Where a menu's edge falls among its rows is the window's doing.
  for (const [menu, content] of MENUS)
    for (const height of [420, 520])
      test(`${menu}: a row an arrow key reaches comes to rest whole in sight, in a window ${height}px tall`, async ({
        page,
        browserName,
      }) => {
        await serveIIIF(page);
        await page.route("https://menus.test/**", (route) => {
          const manifest = MANIFESTS[route.request().url()];
          return route.fulfill({
            contentType: manifest ? "application/json" : "text/vtt",
            headers: { "Access-Control-Allow-Origin": "*" },
            body: manifest
              ? JSON.stringify(manifest)
              : "WEBVTT\n\n00:00.000 --> 00:05.000\nA caption.\n",
          });
        });
        await page.setViewportSize({ width: 1280, height });
        await page.goto(`/?content=${content}`);
        const figure = page.locator("figure.clover-canvas");
        await figure.getByRole("button", { name: menu, exact: true }).focus();
        await page.keyboard.press("Enter");
        const list = figure.locator(
          ".clover-canvas-menu, .clover-canvas-transport-options",
        );
        const radios = list.locator("input[type=radio]");
        /** The place of the one in focus among them, -1 for none. */
        const place = () =>
          radios.evaluateAll((all) => all.indexOf(document.activeElement!));
        await expect(list).toBeVisible();
        // The captions menu opens under the focus, which goes on into it by Tab, and in
        // Firefox by its box first, as one that scrolls.
        for (let tab = 0; tab < 2 && (await place()) < 0; tab += 1)
          await page.keyboard.press(
            browserName === "webkit" ? "Alt+Tab" : "Tab",
          );
        const count = await radios.count();
        const from = await place();
        expect(from).toBeGreaterThanOrEqual(0);
        expect(count).toBeGreaterThan(6);
        // It scrolls: a menu that showed every row would have none to cut.
        expect(
          await list.evaluate((node) => node.scrollHeight - node.clientHeight),
        ).toBeGreaterThan(32);
        for (const [key, start, end] of [
          ["ArrowDown", from, count - 1],
          ["ArrowUp", count - 1, 0],
        ] as const) {
          const way = Math.sign(end - start);
          for (let row = start + way; row !== end + way; row += way) {
            await page.keyboard.press(key);
            await expect(radios.nth(row)).toBeFocused();
            await expect
              .poll(() => focusHidden(page), {
                message: `row ${row + 1} of ${count}, by ${key}`,
              })
              .toBe("");
          }
        }
      });
});

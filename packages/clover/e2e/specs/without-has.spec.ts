import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { type Locator, type Page, expect, test } from "@playwright/test";

import { manifest, SEARCH_V2 } from "../../src/fixtures/search";
import { serveIIIF } from "./fixtures";
import { ELEMENTS_URL } from "./split-reader";

/*
 * N59 (review of 2026-12-02). Firefox before 121 and Chromium before 105, among the
 * browsers Clover is built for (`build/browsers.mjs`), read no `:has()`. Such a browser
 * drops a rule that needs it, but for an argument of a forgiving `:is()` or `:where()`,
 * which it drops alone, and it applies `@supports not selector(:has(*))`. Each page here
 * is made so (`asIfNoHas`) before a control takes keyboard focus: what still shows focus
 * is what such a browser shows (WCAG 2.4.7). Every control that hides its native input
 * lets that input lie over it and draw the ring itself (`Panel/Rows.css`).
 */

const COOKBOOK = resolve(__dirname, "../../src/fixtures/iiif-cookbook");
const CATALOG =
  "https://clover.iiif.library.northwestern.edu/mocks/paged/manifest.json";
const PLACES = "https://fixtures.test/0240-navPlace-on-canvases.json";
const SOUND = "https://fixtures.test/0103-poetry-reading-annotations.json";

/** Every stylesheet of the page, its constructed ones too, as a browser without `:has()` reads it. */
const asIfNoHas = (page: Page) =>
  page.evaluate(() => {
    /** A list's items at its top level, as commas split it. */
    const split = (text: string) => {
      const parts: string[] = [];
      let depth = 0;
      let start = 0;
      for (let index = 0; index < text.length; index += 1) {
        const char = text[index];
        if (char === "(") depth += 1;
        else if (char === ")") depth -= 1;
        else if (char === "," && depth === 0) {
          parts.push(text.slice(start, index));
          start = index + 1;
        }
      }
      parts.push(text.slice(start));
      return parts.map((part) => part.trim());
    };
    /** A selector as such a browser reads it: null where it drops it whole. */
    const read = (text: string): string | null => {
      let out = "";
      for (let index = 0; index < text.length; ) {
        const fn = /^:(has|is|where|not)\(/.exec(text.slice(index));
        if (!fn) {
          out += text[index];
          index += 1;
          continue;
        }
        const open = index + fn[0].length - 1;
        let depth = 0;
        let close = open;
        for (; close < text.length; close += 1) {
          if (text[close] === "(") depth += 1;
          else if (text[close] === ")" && --depth === 0) break;
        }
        if (fn[1] === "has") return null;
        const args = split(text.slice(open + 1, close)).map(read);
        if (fn[1] === "not") {
          if (args.includes(null)) return null;
          out += `:not(${args.join(", ")})`;
        } else {
          const kept = args.filter((arg) => arg !== null);
          out += kept.length ? `:${fn[1]}(${kept.join(", ")})` : ":not(*)";
        }
        index = close + 1;
      }
      return out;
    };
    const walk = (
      list: CSSRuleList,
      parent: CSSStyleSheet | CSSGroupingRule,
    ) => {
      for (let index = list.length - 1; index >= 0; index -= 1) {
        const rule = list[index];
        if (
          rule instanceof CSSSupportsRule &&
          /selector\(:has/.test(rule.conditionText)
        ) {
          // `not selector(:has(*))` holds there: its rules, in its place. The other never does.
          const holds = /^not\s/.test(rule.conditionText.trim());
          const inner = holds
            ? [...rule.cssRules].map((each) => each.cssText)
            : [];
          parent.deleteRule(index);
          inner.reverse().forEach((text) => parent.insertRule(text, index));
          continue;
        }
        if (rule instanceof CSSStyleRule) {
          if (!rule.selectorText.includes(":has(")) continue;
          const parts = split(rule.selectorText).map(read);
          if (parts.includes(null)) parent.deleteRule(index);
          else rule.selectorText = parts.join(", ");
          continue;
        }
        if ("cssRules" in rule)
          walk((rule as CSSGroupingRule).cssRules, rule as CSSGroupingRule);
      }
    };
    for (const sheet of [
      ...document.styleSheets,
      ...document.adoptedStyleSheets,
    ]) {
      try {
        walk(sheet.cssRules, sheet);
      } catch {
        // Another origin's, which holds none of Clover's.
      }
    }
  });

/**
 * Keyboard focus on it, as Tab brings it: out and back, so it shows focus in every
 * browser, whatever press came before (WebKit and Firefox show none for a focus a script
 * moves after a press). A radio of a group is the one checked, as Tab comes to it.
 */
async function keyFocus(target: Locator) {
  const page = target.page();
  // WebKit's Tab passes over buttons unless its setting says otherwise; Option+Tab does not.
  const tab =
    page.context().browser()?.browserType().name() === "webkit"
      ? "Alt+Tab"
      : "Tab";
  await target.focus();
  await page.keyboard.press(`Shift+${tab}`);
  await page.keyboard.press(tab);
  // The page's first stop: back is out of the page, so on and back instead.
  if (!(await target.evaluate((node) => node === document.activeElement))) {
    await target.focus();
    await page.keyboard.press(tab);
    await page.keyboard.press(`Shift+${tab}`);
  }
  await expect(target).toBeFocused();
  await expect
    .poll(() => target.evaluate((node) => node.matches(":focus-visible")))
    .toBe(true);
}

/**
 * What draws the focus of the control holding it: its own outline, at least 2px, and
 * shown; and, where it lies over the control around it (a hidden input over its label),
 * how far its box is from that control's. A view's is `inside`: bands laid over its
 * picture, inside its edge, an outline in forced colors (`Canvas.css`).
 */
const focusRing = (page: Page) =>
  page.evaluate(() => {
    const active = document.activeElement as HTMLElement;
    const style = getComputedStyle(active);
    const over = getComputedStyle(active, "::after");
    const label = active.closest("label");
    const box = active.getBoundingClientRect();
    const around = label?.getBoundingClientRect();
    return {
      shown:
        style.outlineStyle !== "none" &&
        parseFloat(style.outlineWidth) >= 2 &&
        style.opacity === "1" &&
        style.visibility === "visible",
      inside:
        over.content !== "none" &&
        (over.boxShadow !== "none" || over.outlineStyle !== "none"),
      off: around
        ? Math.max(
            Math.abs(box.left - around.left),
            Math.abs(box.top - around.top),
            Math.abs(box.right - around.right),
            Math.abs(box.bottom - around.bottom),
          )
        : 0,
    };
  });

test.beforeEach(({ isMobile }) => {
  test.skip(isMobile, "a keyboard's focus");
});

test("an annotation page's eye, and an annotation in the list, show their focus, and the eye its popover", async ({
  page,
}) => {
  await serveIIIF(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(`/?content=${CATALOG}`);
  await page.getByRole("button", { name: "Annotations" }).click();
  const eye = page.locator(".clover-annotations .clover-hide > input").first();
  await expect(eye).toBeAttached();
  await asIfNoHas(page);
  await keyFocus(eye);
  expect(await focusRing(page)).toMatchObject({ shown: true, off: 0 });
  // Its name, as a control's popover shows it on focus.
  await expect
    .poll(() =>
      eye.evaluate(
        (input) =>
          getComputedStyle(input.parentElement!.querySelector(".clover-tip")!)
            .opacity,
      ),
    )
    .toBe("1");
  const entry = page.locator(".clover-annotations-entry > input").first();
  await keyFocus(entry);
  const ring = await focusRing(page);
  expect(ring.shown).toBe(true);
  // Over its row's 3px edge at its start too.
  expect(ring.off).toBeLessThanOrEqual(3);
});

test("a recording's Chapters and Captions show their focus and the one chosen", async ({
  page,
}) => {
  await serveIIIF(page);
  const opera = JSON.parse(
    readFileSync(resolve(COOKBOOK, "0026-toc-opera.json"), "utf8"),
  );
  const captioned = JSON.parse(
    readFileSync(
      resolve(COOKBOOK, "0074-multiple-language-captions.json"),
      "utf8",
    ),
  );
  const [canvas] = opera.items;
  canvas.annotations = captioned.items[0].annotations.map((each: any) => ({
    ...each,
    items: each.items.map((annotation: any) => ({
      ...annotation,
      target: canvas.id,
    })),
  }));
  await page.route("https://fixtures.test/captioned-opera.json", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify(opera),
    }),
  );
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/?content=https://fixtures.test/captioned-opera.json");
  const filled = (label: Locator) =>
    label.evaluate((node) => getComputedStyle(node).backgroundColor);

  // Chapters: the one playing bold  // Chapters: the one playing bold, focus ringed round its row, its edge too.
  const chapters = page.getByRole("button", { name: "Chapters" });
  await chapters.focus();
  await page.keyboard.press("Enter");
  const rows = page.locator(".clover-canvas-chapters-item");
  await expect(rows.first()).toBeVisible();
  await asIfNoHas(page);
  await keyFocus(
    page.locator(".clover-canvas-chapters-item[data-selected] > input"),
  );
  const chapter = await focusRing(page);
  expect(chapter.shown).toBe(true);
  expect(chapter.off).toBeLessThanOrEqual(3);
  const playing = page.locator(".clover-canvas-chapters-item[data-selected]");
  await expect(playing).toHaveCount(1);
  expect(
    await playing.evaluate((node) => getComputedStyle(node).fontWeight),
  ).toBe("600");
  await page.keyboard.press("Escape");

  // Captions: the one showing tinted, focus ringed inside its row.
  const captions = page.getByRole("button", { name: "Captions" });
  await captions.focus();
  await page.keyboard.press("Enter");
  const options = page.locator(".clover-canvas-transport-option");
  await expect(options.first()).toBeVisible();
  await asIfNoHas(page);
  const showing = page.locator(
    ".clover-canvas-transport-option[data-selected]",
  );
  await expect(showing).toHaveCount(1);
  expect(await filled(showing)).not.toBe("rgba(0, 0, 0, 0)");
  await keyFocus(showing.locator("> input"));
  expect(await focusRing(page)).toMatchObject({ shown: true, off: 0 });
});

test("a Transcript's language codes show their focus and the one chosen", async ({
  page,
}) => {
  await serveIIIF(page);
  const one = "https://fixtures.test/0074-one-label.json";
  const captioned = JSON.parse(
    readFileSync(
      resolve(COOKBOOK, "0074-multiple-language-captions.json"),
      "utf8",
    ),
  );
  // Its label in English alone, so the Transcript offers its languages itself.
  await page.route(one, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify({
        ...captioned,
        id: one,
        label: { en: captioned.label.en },
      }),
    }),
  );
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/?content=${one}`);
  await page.getByRole("button", { name: "Transcript" }).click();
  const codes = page.locator(".clover-transcript-language");
  await expect(codes).toHaveCount(2);
  await asIfNoHas(page);
  // The one chosen filled, the other not.
  const chosen = page.locator(".clover-transcript-language[data-selected]");
  await expect(chosen).toHaveCount(1);
  const fill = (label: Locator) =>
    label.evaluate((node) => getComputedStyle(node).backgroundColor);
  expect(await fill(chosen)).not.toBe("rgba(0, 0, 0, 0)");
  expect(
    await fill(
      page.locator(".clover-transcript-language:not([data-selected])"),
    ),
  ).toBe("rgba(0, 0, 0, 0)");
  await keyFocus(chosen.locator("> input"));
  expect(await focusRing(page)).toMatchObject({ shown: true, off: 0 });
});

test("Search's field shows its focus", async ({ page }) => {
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
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/?content=https://search.test/book.json&panel=tabs");
  await page.getByRole("tab", { name: "Search" }).click();
  const field = page.locator(".clover-content-search").getByRole("searchbox");
  await expect(field).toBeVisible();
  await asIfNoHas(page);
  await keyFocus(field);
  expect((await focusRing(page)).shown).toBe(true);
});

test("a map and a recording's viewport show their focus", async ({ page }) => {
  await serveIIIF(page);
  await page.route("https://fixtures.test/map-style.json", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify({
        version: 8,
        sources: {},
        layers: [
          {
            id: "ground",
            type: "background",
            paint: { "background-color": "#e6e8eb" },
          },
        ],
      }),
    }),
  );
  await page.goto(`/?scene=map&content=${PLACES}`);
  const map = page.locator(".clover-geomap .maplibregl-canvas");
  await expect(page.locator(".clover-geomap")).toHaveAttribute(
    "data-status",
    "ready",
    {
      timeout: 30_000,
    },
  );
  await asIfNoHas(page);
  await keyFocus(map);
  expect((await focusRing(page)).shown).toBe(true);

  // Over a recording's player, the viewport's ring is drawn again.
  await page.goto(`/?content=${SOUND}`);
  const viewport = page.getByTestId("clover-canvas-viewport");
  await expect(page.locator(".clover-canvas[data-player]")).toBeAttached();
  await asIfNoHas(page);
  await keyFocus(viewport);
  expect(
    await page
      .locator(".clover-canvas[data-player] > .clover-canvas-media")
      .evaluate((media) => getComputedStyle(media, "::after").boxShadow),
  ).not.toBe("none");
});

/*
 * N70 (review of 2026-12-21). Two places took a control's own ring away in every browser,
 * and gave what stands in for it through `:has()` alone.
 */
const FORCED = ["none", "active"] as const;

test("Document's active page shows its focus, by one ring", async ({
  page,
}) => {
  await serveIIIF(page);
  await page.setViewportSize({ width: 1100, height: 760 });
  await page.goto(
    "/?scene=document&content=https://fixtures.test/generated/3.json",
  );
  const view = page.locator(
    ".clover-template-document-live .clover-canvas-viewport",
  );
  await expect(page.locator(".clover-canvas")).toHaveAttribute(
    "data-status",
    "ready",
  );
  /** The ring round the page's pictures: its style, how thick and how far off. */
  const round = () =>
    page
      .locator(
        ".clover-template-document-sheet[data-active] > .clover-template-document-frame",
      )
      .evaluate((frame) => {
        const style = getComputedStyle(frame);
        return style.outlineStyle === "none"
          ? "none"
          : `${style.outlineStyle} ${style.outlineWidth} ${style.outlineOffset}`;
      });
  // Read: round the pictures, and none of the view's own (Mat, 2026-11-09).
  for (const forcedColors of FORCED) {
    await page.emulateMedia({ forcedColors });
    await keyFocus(view);
    expect(await round()).toBe("solid 3px 1px");
    expect(await focusRing(page)).toMatchObject({
      shown: false,
      inside: false,
    });
  }
  // Not read: the view's own, whole inside the column, which cuts what passes its edge.
  await asIfNoHas(page);
  for (const forcedColors of FORCED) {
    await page.emulateMedia({ forcedColors });
    await keyFocus(view);
    expect(await round()).toBe("none");
    expect(await focusRing(page)).toMatchObject({ inside: true });
  }
  const box = (await view.boundingBox())!;
  const column = (await page
    .locator(".clover-template-document-column")
    .boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(column.x);
  expect(box.y).toBeGreaterThanOrEqual(column.y);
  expect(box.x + box.width).toBeLessThanOrEqual(column.x + column.width);
  expect(box.y + box.height).toBeLessThanOrEqual(column.y + column.height);
});

test("an item of a page's own shows its focus", async ({ page }) => {
  await serveIIIF(page);
  await page.goto("/?scene=items&own=1");
  const item = page.getByRole("option", { selected: true });
  await expect(item).toBeVisible();
  await expect(item.locator(".clover-items-pictures")).toHaveCount(0);
  /** Whether focus shows on it, in the page's colors and in forced ones. */
  const shown = async () => {
    const seen: boolean[] = [];
    for (const forcedColors of FORCED) {
      await page.emulateMedia({ forcedColors });
      await keyFocus(item);
      seen.push((await focusRing(page)).shown);
    }
    return seen;
  };
  expect(await shown()).toEqual([true, true]);
  await asIfNoHas(page);
  expect(await shown()).toEqual([true, true]);
});

/*
 * The Panel's toggle has a corner of the Body to itself by `:has()`, which keeps its room
 * there. Over a view that a renderer of the page's shows (N78, 2026-12-22), a browser
 * without it has the toggle in line with the page's own controls, over none of them.
 */
test("over a view a renderer shows, the Panel's toggle covers no other control", async ({
  page,
}) => {
  await serveIIIF(page);
  await page.goto(ELEMENTS_URL);
  await page.evaluate(() => {
    const main = document.querySelector("main")!;
    main.innerHTML = `<clover-root iiif-content="https://fixtures.test/0009-book-1.json">
      <clover-body>
        <clover-panel-toggle controls="panel"></clover-panel-toggle>
        <button type="button">Print</button>
        <button type="button">Share</button>
      </clover-body>
      <clover-panel id="panel" hidden></clover-panel>
    </clover-root>`;
    Object.assign(main.firstElementChild!, {
      renderers: [
        {
          match: () => true,
          render: (container: HTMLElement) => container.append("A page."),
        },
      ],
    });
  });
  const row = page.locator(".clover-body > .clover-canvas-controls");
  await expect(row.getByRole("button")).toHaveCount(3);
  /** Each, from the left, and whether a press at its middle is its own. */
  const across = () =>
    row.getByRole("button").evaluateAll((buttons) =>
      buttons
        .map((button) => {
          const { left, top, width, height } = button.getBoundingClientRect();
          const hit = document.elementFromPoint(
            left + width / 2,
            top + height / 2,
          );
          const name = button.getAttribute("aria-label") ?? button.textContent;
          return { left, said: `${name}: ${button.contains(hit)}` };
        })
        .sort((one, other) => one.left - other.left)
        .map(({ said }) => said),
    );
  expect(await across()).toEqual([
    "Print: true",
    "Share: true",
    "More information: true",
  ]);
  await asIfNoHas(page);
  expect(await across()).toEqual([
    "More information: true",
    "Print: true",
    "Share: true",
  ]);
});

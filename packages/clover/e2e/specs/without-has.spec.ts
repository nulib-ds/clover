import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { type Locator, type Page, expect, test } from "@playwright/test";

import { manifest, SEARCH_V2 } from "../../src/fixtures/search";
import { RINGED, edge } from "./edge";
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

const FORCED = ["none", "active"] as const;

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

const isWebKit = (page: Page) =>
  page.context().browser()?.browserType().name() === "webkit";

/**
 * Keyboard focus on it, as Tab brings it: out and back, so it shows focus in every
 * browser, whatever press came before (WebKit and Firefox show none for a focus a script
 * moves after a press). A radio of a group is the one checked, as Tab comes to it.
 */
async function keyFocus(target: Locator) {
  const page = target.page();
  // WebKit's Tab passes over buttons unless its setting says otherwise; Option+Tab does not.
  const tab = isWebKit(page) ? "Alt+Tab" : "Tab";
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

  // Chapters: the one playing bold, focus ringed round its row, its edge too.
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

/** A basemap of one light ground, at every address a map here asks for one. */
async function serveBasemap(page: Page, attribution = "") {
  const style = {
    version: 8,
    sources: {
      ground: {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
        attribution,
      },
    },
    layers: [
      {
        id: "ground",
        type: "background",
        paint: { "background-color": "#e6e8eb" },
      },
      { id: "roads", type: "line", source: "ground" },
    ],
  };
  for (const address of [
    "https://fixtures.test/map-style.json",
    "https://tiles.openfreemap.org/**",
  ])
    await page.route(address, (route) =>
      route.fulfill({
        json: style,
        headers: { "Access-Control-Allow-Origin": "*" },
      }),
    );
}

test("a map and a recording's viewport show their focus", async ({ page }) => {
  await serveIIIF(page);
  await serveBasemap(page);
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

// N82: by base.css, on what holds the map's canvas, in forced colors too.
test("with base.css alone, a map and a recording's viewport show their focus whole", async ({
  page,
}) => {
  await serveIIIF(page);
  await serveBasemap(page);
  await page.goto(`/?scene=map&css=base&content=${PLACES}`);
  await expect(page.locator(".clover-geomap")).toHaveAttribute(
    "data-status",
    "ready",
    { timeout: 30_000 },
  );
  const map = page.locator(".clover-geomap .maplibregl-canvas");
  await asIfNoHas(page);
  for (const forcedColors of FORCED) {
    await page.emulateMedia({ forcedColors });
    await keyFocus(map);
    for (const side of ["top", "right", "bottom", "left"] as const)
      await expect.poll(() => edge(page, map, { side })).toMatch(RINGED);
  }

  await page.emulateMedia({ forcedColors: "none" });
  await page.goto(`/?css=base&content=${SOUND}`);
  const viewport = page.getByTestId("clover-canvas-viewport");
  await expect(page.locator(".clover-canvas[data-player]")).toBeAttached();
  await asIfNoHas(page);
  await keyFocus(viewport);
  await expect
    .poll(() => edge(page, viewport, { side: "left" }))
    .toMatch(RINGED);
});

/*
 * N70 (review of 2026-12-21). Two places took a control's own ring away in every browser,
 * and gave what stands in for it through `:has()` alone.
 */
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

/*
 * A PDF's ring is on an element beside its column, which would scroll its own away with the
 * pages; held on a sheet of Document's, the sheet wears it, and where `:has()` is not read
 * the PDF does.
 */
test("a PDF shows its focus, in a Body and held in Document", async ({
  page,
}) => {
  await serveIIIF(page);
  await page.goto(
    "/?scene=composed&content=https://fixtures.test/views/tagged.json",
  );
  const view = page.locator(".clover-pdf > .clover-canvas-viewport");
  const ready = page.locator('.clover-pdf[data-status="ready"]');
  const ringed = async () => {
    for (const forcedColors of FORCED) {
      // WebKit answers the query, and forces no color.
      if (forcedColors === "active" && isWebKit(page)) break;
      await page.emulateMedia({ forcedColors });
      await keyFocus(view);
      for (const side of ["top", "right", "bottom", "left"] as const)
        await expect.poll(() => edge(page, view, { side })).toMatch(RINGED);
    }
    await page.emulateMedia({ forcedColors: "none" });
  };
  await ready.waitFor();
  await asIfNoHas(page);
  await ringed();

  await page.setViewportSize({ width: 1100, height: 760 });
  await page.goto(
    "/?scene=document&content=https://fixtures.test/views/tagged,page.json",
  );
  await ready.waitFor();
  await expect(view).toHaveRole("img");
  await asIfNoHas(page);
  await ringed();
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
 * The Panel's toggle has a corner of the Body to itself, its row keeping the room for it
 * there, over a view that a renderer of the page's shows too (N78, 2026-12-22), in every
 * browser alike since the row says so itself (N86).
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
    "Print: true",
    "Share: true",
    "More information: true",
  ]);
});

/*
 * N86 (2026-12-23). What places a control, or puts one away, in such a browser: no control
 * lies over another, and no Tab stop is covered or out of sight (WCAG 2.4.11, 2.4.7).
 */

/**
 * Every Tab stop in sight in `within`, by name, one that something else covers saying so:
 * at its middle, a press reaches that instead.
 */
const stops = (page: Page, within: string) =>
  page.locator(within).evaluate((box) => {
    const shown = [
      ...box.querySelectorAll<HTMLElement>(
        "a[href], button, input, select, summary, [tabindex='0']",
      ),
    ].filter(
      (stop) =>
        stop.tabIndex >= 0 &&
        getComputedStyle(stop).visibility === "visible" &&
        stop.getBoundingClientRect().width > 1 &&
        !stop.closest("[inert]"),
    );
    return shown.map((stop) => {
      const { left, top, width, height } = stop.getBoundingClientRect();
      const hit = document.elementFromPoint(left + width / 2, top + height / 2);
      const name =
        stop.getAttribute("aria-label") ??
        (stop.classList.contains("maplibregl-canvas")
          ? "the map"
          : stop.querySelector("span")?.textContent ||
            stop.textContent?.trim() ||
            stop.className);
      const open = hit && (stop.contains(hit) || hit.contains(stop));
      return open ? name : `${name}, covered`;
    });
  });

/** A Canvas's row, from the left: each control's name, and where it starts. */
const row = (page: Page) =>
  page
    .locator(".clover-canvas > .clover-canvas-controls button")
    .evaluateAll((buttons) =>
      buttons
        .map((button) => ({
          name: button.getAttribute("aria-label"),
          left: Math.round(button.getBoundingClientRect().left),
          width: button.getBoundingClientRect().width,
        }))
        .filter(({ width }) => width)
        .map(({ name, left }) => `${name} ${left}`),
    );

for (const width of [1280, 390])
  test(`Default's Panel toggle covers no other control, ${width}px wide`, async ({
    page,
  }) => {
    await serveIIIF(page);
    await page.setViewportSize({ width, height: 780 });
    await page.goto(`/?content=${CATALOG}`);
    const toggle = page.getByRole("button", { name: "More information" });
    await expect(toggle).toBeVisible();
    if ((await toggle.getAttribute("aria-expanded")) === "true")
      await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(
      page.getByRole("button", { name: "Expand viewer controls" }),
    ).toBeVisible();
    await page.mouse.move(1, 1);
    const cluster = ".clover-canvas > .clover-canvas-controls";
    const read = await row(page);
    expect((await stops(page, cluster)).join()).not.toContain("covered");
    await asIfNoHas(page);
    expect((await stops(page, cluster)).join()).not.toContain("covered");
    // Where every browser has them.
    expect(await row(page)).toEqual(read);
  });

// Panes on both sides, two at the end, and right to left, all over the Body: their toggles.
for (const layout of ["both", "two-end", "rtl"])
  test(`a Split's toggles keep their corners, over no other control: ${layout}`, async ({
    page,
  }) => {
    await serveIIIF(page);
    await page.setViewportSize({ width: 340, height: 700 });
    await page.goto(
      `/?scene=split&layout=${layout}&content=https://fixtures.test/0009-book-1.json`,
    );
    const cluster = ".clover-canvas > .clover-canvas-controls";
    const toggles = page.locator(`${cluster} > [data-button="panel"]`);
    await expect(toggles).toHaveCount(2);
    await expect.poll(async () => (await row(page)).length).toBeGreaterThan(2);
    await page.mouse.move(1, 1);
    const read = await row(page);
    expect((await stops(page, cluster)).join()).not.toContain("covered");
    await asIfNoHas(page);
    expect((await stops(page, cluster)).join()).not.toContain("covered");
    expect(await row(page)).toEqual(read);
  });

/** A place asked for in the Panel, on its map. */
async function askForPlace(page: Page) {
  const find = page.getByRole("button", { name: /^Find on the map/ }).first();
  await find.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".clover-geomap").first()).toHaveAttribute(
    "data-status",
    "ready",
    { timeout: 30_000 },
  );
}

for (const width of [1280, 390])
  test(`a map filling Default's Body puts the Canvas away, ${width}px wide`, async ({
    page,
  }) => {
    await serveIIIF(page);
    await serveBasemap(page);
    await page.setViewportSize({ width, height: 800 });
    await page.goto(`/?content=${PLACES}`);
    const toggle = page.getByRole("button", { name: "More information" });
    if ((await toggle.getAttribute("aria-expanded")) !== "true")
      await toggle.click();
    await askForPlace(page);
    await page.getByRole("button", { name: "Expand map" }).focus();
    await page.keyboard.press("Enter");
    /** The map's own alone, in reach, the fade done and the Canvas gone with its controls. */
    const reached = async () => {
      await expect(page.locator(".clover-canvas-viewport")).toBeHidden();
      await expect
        .poll(async () => (await stops(page, ".clover-body")).join())
        .toMatch(/^the map,Zoom in,Zoom out,Image,(?!.*covered).*Collapse map/);
      return stops(page, ".clover-body");
    };
    const read = await reached();
    await asIfNoHas(page);
    expect(await reached()).toEqual(read);

    // Traded back, the Canvas and its controls are there again.
    await page.getByRole("button", { name: "Collapse map" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".clover-canvas-viewport")).toBeVisible();
  });

for (const full of [false, true])
  test(`Document's pages go under its map${full ? ", in the full viewer" : ""}`, async ({
    page,
  }) => {
    await serveIIIF(page);
    await serveBasemap(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/?scene=document&content=${PLACES}`);
    const column = page.locator(".clover-template-document-column");
    const view = page.locator(
      ".clover-template-document-live .clover-canvas-viewport",
    );
    await expect(view).toBeVisible();
    if (full) {
      await view.focus();
      await page.keyboard.press("Enter");
      await expect(column).toHaveAttribute("data-expanded");
    }
    await page.getByRole("button", { name: "About" }).click();
    await askForPlace(page);
    const main = ".clover-template-document-main";
    await expect(view).toBeHidden();
    if (!full) await expect(column).toBeHidden();
    // The full viewer's own controls too, the fade done.
    await expect(
      page.locator(".clover-template-document-view button:visible"),
    ).toHaveCount(0);
    await expect
      .poll(async () => (await stops(page, main)).join())
      .not.toContain("covered");
    const read = await stops(page, main);
    expect(read).toEqual(expect.arrayContaining(["the map", "Collapse map"]));
    await asIfNoHas(page);
    await expect(view).toBeHidden();
    if (!full) await expect(column).toBeHidden();
    const seen = await stops(page, main);
    expect(seen).toEqual(read);
    expect(seen.join()).not.toContain("covered");

    await page.getByRole("button", { name: "Collapse map" }).focus();
    await page.keyboard.press("Enter");
    await expect(view).toBeVisible();
  });

/** A Collection of six members under a long title, answered for `COLLECTION`. */
const COLLECTION = "https://collection.test/shelf.json";
async function serveCollection(page: Page) {
  await page.route(COLLECTION, (route) =>
    route.fulfill({
      headers: { "Access-Control-Allow-Origin": "*" },
      json: {
        "@context": "http://iiif.io/api/presentation/3/context.json",
        id: COLLECTION,
        type: "Collection",
        label: { en: ["Letters and papers of the family, from the attic"] },
        items: [2, 3, 4, 5, 6, 7].map((count) => ({
          id: `https://fixtures.test/generated/${count}.json`,
          type: "Manifest",
          label: { en: [`A book of ${count} Canvases`] },
        })),
      },
    }),
  );
}

for (const width of [1280, 320])
  test(`a Collection's list opens over the Body, its count and steps over it, ${width}px wide`, async ({
    page,
  }) => {
    await serveIIIF(page);
    await serveCollection(page);
    await page.setViewportSize({ width, height: 800 });
    await page.goto(`/?content=${COLLECTION}`);
    const count = page.locator(".clover-pager-count-button");
    await expect(page.locator(".clover-canvas-viewport")).toBeVisible();
    const header = page.locator(".clover-template-default-header");
    const box = await header.boundingBox();
    await count.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".clover-pager-menu")).toBeVisible();
    await page.mouse.move(1, 1);
    const read = await stops(page, ".clover-pager");
    expect(read.join()).not.toContain("covered");
    await asIfNoHas(page);
    expect(await stops(page, ".clover-pager")).toEqual(read);
    // Its lines one over another still, and nothing past the window's edge (WCAG 1.4.10).
    expect(await header.boundingBox()).toEqual(box);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    ).toBeLessThanOrEqual(0);
  });

test("About's words keep clear of the thumbnail they run beside", async ({
  page,
}) => {
  await serveIIIF(page);
  await page.goto(`/?content=${CATALOG}`);
  const picture = page.locator(".clover-about-thumbnail");
  await expect(picture).toBeVisible();
  /** The words' lines, those over the picture's box. */
  const over = () =>
    page.locator(".clover-about").evaluate((about) => {
      const picture = about
        .querySelector(".clover-about-thumbnail")!
        .getBoundingClientRect();
      const words = document.createTreeWalker(about, NodeFilter.SHOW_TEXT);
      const lines: string[] = [];
      while (words.nextNode()) {
        const range = document.createRange();
        range.selectNodeContents(words.currentNode);
        if (
          [...range.getClientRects()].some(
            (line) =>
              line.width > 1 &&
              line.right > picture.left + 1 &&
              line.left < picture.right - 1 &&
              line.top < picture.bottom - 1 &&
              line.bottom > picture.top + 1,
          )
        )
          lines.push(words.currentNode.textContent!.slice(0, 40));
      }
      return lines;
    });
  await expect.poll(over).toEqual([]);
  await asIfNoHas(page);
  await expect.poll(over).toEqual([]);
});

/*
 * A control's name shows by the control: its popover is placed by it, not by a box further
 * out, where it named another (WCAG 1.4.13, 3.2.4).
 */
for (const [name, query] of [
  ["Default", `content=${CATALOG}`],
  ["Document", `scene=document&content=${CATALOG}`],
  ["a recording", `content=${SOUND}`],
  ["a Scene", "scene=scene&content=https://fixtures.test/0608-mvm-3d-v4.json"],
])
  test(`every control's popover is its own: ${name}`, async ({ page }) => {
    await serveIIIF(page);
    await page.goto(`/?${query}`);
    const tips = page.locator("button > .clover-tip");
    await expect.poll(() => tips.count()).toBeGreaterThan(2);
    await page.waitForLoadState("networkidle");
    await asIfNoHas(page);
    const astray = await tips.evaluateAll((all) =>
      (all as HTMLElement[])
        .filter((tip) => tip.offsetParent)
        .filter((tip) => tip.offsetParent !== tip.parentElement)
        .map((tip) => tip.textContent),
    );
    expect(astray).toEqual([]);
  });

test("what a view frames, and its cues, keep clear of the controls", async ({
  page,
}) => {
  await serveIIIF(page);
  await page.goto(
    "/?content=https://fixtures.test/0022-linking-with-a-hotspot.json",
  );
  const overlays = page.locator(".clover-canvas-overlays").first();
  await expect(overlays).toBeAttached();
  await expect(
    page.locator(".clover-canvas > .clover-canvas-controls"),
  ).toBeVisible();
  const clear = () =>
    overlays.evaluate((element) => getComputedStyle(element).scrollPaddingTop);
  const read = await clear();
  expect(parseFloat(read)).toBeGreaterThan(36);
  await asIfNoHas(page);
  expect(await clear()).toBe(read);

  await page.goto(`/?content=${SOUND}`);
  await expect(
    page.locator(".clover-canvas-transport-mark").first(),
  ).toBeVisible();
  const cues = page.locator(".clover-canvas").first();
  const room = () =>
    cues.evaluate((element) =>
      getComputedStyle(element)
        .getPropertyValue("--clover-transport-marks-room")
        .trim(),
    );
  expect(await room()).not.toBe("");
  const kept = await room();
  await asIfNoHas(page);
  expect(await room()).toBe(kept);
});

test("a map's credits keep clear of its link to Allmaps", async ({ page }) => {
  await serveIIIF(page);
  await serveBasemap(
    page,
    "OpenFreeMap © OpenMapTiles, data from OpenStreetMap and its contributors",
  );
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto(ELEMENTS_URL);
  await page.evaluate(() => {
    document.querySelector("main")!.innerHTML =
      `<clover-map allmaps items="false" iiif-content="https://clover.iiif.library.northwestern.edu/mocks/sanborn/annotation.json"></clover-map>`;
  });
  const link = page.locator(".clover-geomap-allmaps");
  await expect(link).toBeVisible({ timeout: 30_000 });
  await page.locator(".maplibregl-ctrl-attrib-button").click();
  const words = page.locator(".maplibregl-ctrl-attrib");
  const gap = async () => {
    const start = (await link.boundingBox())!;
    return (await words.boundingBox())!.x - (start.x + start.width);
  };
  await expect.poll(gap).toBeGreaterThan(0);
  await asIfNoHas(page);
  expect(await gap()).toBeGreaterThan(0);
});

/*
 * In a Body too short to hold them apart, a recording's open menu and an annotation's
 * popover on the seek bar reach the Canvas's controls, and lie over them (WCAG 1.4.13,
 * 2.4.11).
 */
test("in a short Body, a recording's menu and popovers are over the Canvas's controls", async ({
  page,
}) => {
  await serveIIIF(page);
  await page.setViewportSize({ width: 320, height: 800 });
  /** Whether a press where the two meet is `over`'s, at the middle of what they share. */
  const onTop = (over: string) =>
    page.evaluate((over) => {
      const top = document.querySelector(over)!;
      const box = top.getBoundingClientRect();
      const met = [
        ...document.querySelectorAll(".clover-canvas-controls button"),
      ].flatMap((control) => {
        const other = control.getBoundingClientRect();
        const left = Math.max(box.left, other.left);
        const right = Math.min(box.right, other.right);
        const start = Math.max(box.top, other.top);
        const end = Math.min(box.bottom, other.bottom);
        if (right - left < 4 || end - start < 4) return [];
        const hit = document.elementFromPoint(
          (left + right) / 2,
          (start + end) / 2,
        );
        return [top.contains(hit)];
      });
      return met.length > 0 && met.every(Boolean);
    }, over);
  const short = ".clover-body { height: 120px !important; }";

  await page.goto(
    "/?content=https://clover.iiif.library.northwestern.edu/mocks/rudolf-hess-nuremberg/manifest.json",
  );
  await page.addStyleTag({ content: short });
  await page.getByRole("button", { name: "Play" }).first().click();
  const captions = page.getByRole("button", { name: "Captions" });
  await captions.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".clover-canvas-transport-options")).toBeVisible();
  await expect.poll(() => onTop(".clover-canvas-transport-options")).toBe(true);
  await asIfNoHas(page);
  expect(await onTop(".clover-canvas-transport-options")).toBe(true);

  await page.goto(`/?content=${SOUND}`);
  await page.addStyleTag({ content: short });
  await page.locator(".clover-canvas-transport-mark").last().focus();
  const popover =
    ".clover-canvas-transport-mark-group:focus-within .clover-tip";
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(popover)).toBeVisible();
  await expect.poll(() => onTop(popover)).toBe(true);
  await asIfNoHas(page);
  expect(await onTop(popover)).toBe(true);
});

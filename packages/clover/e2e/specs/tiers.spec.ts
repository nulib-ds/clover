import { type Locator, type Page, expect, test } from "@playwright/test";

import { RINGED, RINGED_ON_DARK, type Side, edge } from "./edge";
import { serveIIIF } from "./fixtures";

/*
 * The stylesheet in tiers (`build/tiers.mjs`): base.css alone draws the structure of the
 * Viewer and nothing of its look, in a layout that works, and base.css then spacing.css
 * space it as styles.css does.
 */
const BOOK = "content=https://fixtures.test/0009-book-1.json";

/** A basemap of one light ground, served in place of the harness's. */
const ANY_ORIGIN = { "Access-Control-Allow-Origin": "*" };
const MAP_STYLE = {
  version: 8,
  sources: {},
  layers: [
    {
      id: "ground",
      type: "background",
      paint: { "background-color": "#e6e8eb" },
    },
  ],
};

const open = async (page: Page, css: string) => {
  await serveIIIF(page);
  await page.goto(`/?${css}&${BOOK}`);
  await expect(
    page.getByRole("heading", { level: 2, name: "Simple Manifest - Book" }),
  ).toBeVisible();
  await expect(page.locator(".clover-canvas")).toHaveAttribute(
    "data-status",
    "ready",
  );
};

/** Pairs of the Canvas's controls whose boxes meet: one lies over the other. */
const overlapping = (page: Page) =>
  page.locator(".clover-canvas-controls button").evaluateAll((buttons) => {
    const boxes = buttons
      .map((button) => ({
        name: button.getAttribute("aria-label"),
        box: button.getBoundingClientRect(),
      }))
      .filter(({ box }) => box.width && box.height);
    return boxes.flatMap((a, at) =>
      boxes
        .slice(at + 1)
        .filter(
          (b) =>
            a.box.left < b.box.right - 1 &&
            b.box.left < a.box.right - 1 &&
            a.box.top < b.box.bottom - 1 &&
            b.box.top < a.box.bottom - 1,
        )
        .map((b) => `${a.name} / ${b.name}`),
    );
  });

for (const width of [1280, 390])
  test(`with base.css alone, the Viewer lays out its structure, and no control lies over another (${width}px, WCAG 2.4.11)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await open(page, "css=base");

    // The controls sit over the Body, at its top end, as styles.css places them.
    const body = (await page.locator(".clover-body").boundingBox())!;
    const cluster = (await page
      .locator(".clover-canvas-controls")
      .boundingBox())!;
    expect(cluster.y).toBeGreaterThanOrEqual(body.y);
    expect(cluster.x + cluster.width).toBeLessThanOrEqual(body.x + body.width);
    expect(cluster.x + cluster.width).toBeGreaterThan(body.x + body.width / 2);
    expect(await overlapping(page)).toEqual([]);

    // Nothing of the spacing: the header's region has no inset of its own.
    expect(
      await page
        .locator(".clover-template-default-header")
        .evaluate((header) => getComputedStyle(header).paddingTop),
    ).toBe("0px");
    // Nothing of the look: the round controls keep the browser's own fill.
    expect(
      await page
        .locator("button.clover-canvas-button")
        .first()
        .evaluate((button) => getComputedStyle(button).backgroundColor),
    ).not.toBe("rgb(26, 29, 30)");
  });

test("with base.css alone, a control's name shows on focus and hides at rest (WCAG 1.4.13)", async ({
  page,
}) => {
  await open(page, "css=base");
  const control = page.locator("button.clover-canvas-button").first();
  const tip = control.locator("> .clover-tip");
  await expect(tip).toHaveCSS("opacity", "0");
  // As the tips' own spec focuses one: keyboard focus, as Playwright gives it.
  await control.focus();
  await expect(tip).toHaveCSS("opacity", "1");
  // On a surface of the page's own colors, so the words never sit on the picture.
  expect(
    await tip.evaluate((element) => getComputedStyle(element).backgroundColor),
  ).not.toBe("rgba(0, 0, 0, 0)");
});

// Audit of 2026-11-25: the viewport's ring is the look's, and the browser's own is clipped.
test("with base.css alone, the focused viewport is ringed in the page's own colors (WCAG 2.4.7)", async ({
  page,
}) => {
  await open(page, "css=base");
  const viewport = page.locator(".clover-canvas-viewport");
  // By the keyboard, through the Canvas's controls, so it is `:focus-visible`.
  await page.locator("button.clover-canvas-button").first().focus();
  for (let press = 0; press < 12; press++) {
    if (
      await viewport.evaluate((element) => element === document.activeElement)
    )
      break;
    await page.keyboard.press("Tab");
  }
  await expect(viewport).toBeFocused();
  expect(
    await viewport.evaluate(
      (element) => getComputedStyle(element, "::after").boxShadow,
    ),
  ).toMatch(/inset.*inset/);
});

/*
 * N82 (2026-12-22). With base.css alone the browser rings an item outside its edge, where
 * a slider's scrolling box cuts it; a map's clips what passes its own, and MapLibre takes
 * its zoom buttons' outline away for a glow, too faint on its ground and gone in forced
 * colors. Each is ringed inside its edge in the page's own two colors, so it is whole and
 * one of them shows over any picture (WCAG 2.4.7, 1.4.11).
 */
const SIDES: Side[] = ["top", "right", "bottom", "left"];
const NAVPLACE = "https://fixtures.test/0240-navPlace-on-canvases.json";
for (const mode of ["light", "dark", "forced colors"] as const) {
  const lit = mode === "dark" ? RINGED_ON_DARK : RINGED;
  const setUp = async (page: Page, address: string) => {
    await page.emulateMedia({
      colorScheme: mode === "dark" ? "dark" : "light",
      forcedColors: mode === "forced colors" ? "active" : "none",
    });
    await serveIIIF(page);
    await page.route("https://fixtures.test/map-style.json", (route) =>
      route.fulfill({ json: MAP_STYLE, headers: ANY_ORIGIN }),
    );
    await page.goto(`/?css=base&${address}`);
    // The page's own colors, as a page that follows the visitor's has them.
    await page.addStyleTag({ content: ":root { color-scheme: light dark; }" });
  };
  /** Focused by the keyboard, it is ringed on every side, and not once focus leaves. */
  const ringed = async (page: Page, target: Locator) => {
    const all = (pattern: RegExp) => async () =>
      (
        await Promise.all(
          SIDES.map(async (side) => [side, await edge(page, target, { side })]),
        )
      )
        .filter(([, tones]) => pattern.test(tones))
        .map(([side]) => side);
    await target.focus();
    await page.keyboard.press("Shift");
    await expect.poll(all(lit)).toEqual(SIDES);
    await target.evaluate((element) => element.blur());
    await expect.poll(all(lit)).not.toEqual(SIDES);
  };
  const noForcedColors = "WebKit answers the query, and forces no color";

  for (const [what, address, target] of [
    [
      "an item in Items' slider",
      "scene=items&perView=2&content=https://fixtures.test/generated/6.json",
      ".clover-items-item[aria-selected='true']",
    ],
    [
      "an item of a page's own",
      "scene=items&own=1&perView=2&content=https://fixtures.test/generated/6.json",
      ".clover-items-item[aria-selected='true']",
    ],
    ["a map", `scene=map&content=${NAVPLACE}`, ".maplibregl-canvas"],
    [
      "a map's Zoom in",
      `scene=map&content=${NAVPLACE}`,
      ".maplibregl-ctrl-zoom-in",
    ],
  ] as const)
    test(`with base.css alone, focus on ${what} shows whole (${mode}, WCAG 2.4.7, 1.4.11)`, async ({
      page,
      browserName,
      isMobile,
    }) => {
      test.skip(isMobile, "a keyboard's focus");
      test.skip(
        mode === "forced colors" && browserName === "webkit",
        noForcedColors,
      );
      // Tall enough for a whole item of the slider's.
      await page.setViewportSize({ width: 1280, height: 900 });
      await setUp(page, address);
      if (address.includes("scene=map"))
        await expect(page.locator(".clover-geomap")).toHaveAttribute(
          "data-status",
          "ready",
          { timeout: 30_000 },
        );
      await ringed(page, page.locator(target).first());
    });

  test(`with base.css alone, focus on a recording's sliders shows (${mode}, WCAG 2.4.7)`, async ({
    page,
    browserName,
    isMobile,
  }) => {
    test.skip(isMobile, "a keyboard's focus");
    test.skip(
      mode === "forced colors" && browserName === "webkit",
      noForcedColors,
    );
    await setUp(page, "content=https://fixtures.test/0002-mvm-audio.json");
    for (const name of ["Seek", "Volume"]) {
      const slider = page.getByRole("slider", { name });
      await slider.focus();
      await page.keyboard.press("Shift");
      // WebKit gives a slider a ring of its own, and paints none.
      await expect(slider).toHaveCSS("outline-style", "solid");
      const { x, y, width, height } = (await slider.boundingBox())!;
      const clip = { x: x - 4, y: y - 4, width: width + 8, height: height + 8 };
      const shown = await page.screenshot({ clip });
      await slider.evaluate((element) => element.blur());
      expect(shown.equals(await page.screenshot({ clip }))).toBe(false);
    }
  });
}

test("base.css then spacing.css space the Viewer as styles.css does", async ({
  page,
}) => {
  const SPACES = [
    ".clover-template-default-header",
    ".clover-template-default-rail",
    ".clover-canvas-controls",
    ".clover-panel",
  ];
  const spacesOf = () =>
    page.evaluate(
      (selectors) =>
        selectors.map((selector) => {
          const style = getComputedStyle(document.querySelector(selector)!);
          return [
            selector,
            style.padding,
            style.rowGap,
            style.columnGap,
            style.marginTop,
            style.marginBottom,
          ].join(" ");
        }),
      SPACES,
    );
  await open(page, "css=spacing");
  const tiered = await spacesOf();
  await open(page, "css=1");
  expect(tiered).toEqual(await spacesOf());
});

test("with base.css alone, an item is as wide as its pictures, and keeps styles.css's cursor", async ({
  page,
}) => {
  // The browser gives a figure 40px each side: Items' own zero margins undo it.
  const read = () =>
    page
      .locator(".clover-items-item")
      .first()
      .evaluate((item) => ({
        figure: getComputedStyle(item.querySelector(".clover-items-figure")!)
          .margin,
        cursor: getComputedStyle(item).cursor,
      }));
  await open(page, "css=1");
  const styled = await read();
  expect(styled).toEqual({ figure: "0px", cursor: "pointer" });
  await open(page, "css=base");
  expect(await read()).toEqual(styled);
});

test("with base.css alone, a hotspot lets the picture show through", async ({
  page,
}) => {
  const MANIFEST = "https://fixtures.test/tier-hotspot.json";
  const CANVAS = "https://fixtures.test/tier-hotspot/canvas/1";
  const SERVICE = "https://images.test/iiif/hotspots/1";
  await serveIIIF(page);
  await page.route(MANIFEST, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify({
        "@context": "http://iiif.io/api/presentation/3/context.json",
        id: MANIFEST,
        type: "Manifest",
        label: { en: ["A hotspot"] },
        items: [
          {
            id: CANVAS,
            type: "Canvas",
            width: 2000,
            height: 1000,
            items: [
              {
                id: `${CANVAS}/page`,
                type: "AnnotationPage",
                items: [
                  {
                    id: `${CANVAS}/page/image`,
                    type: "Annotation",
                    motivation: "painting",
                    body: {
                      id: `${SERVICE}/full/max/0/default.jpg`,
                      type: "Image",
                      format: "image/jpeg",
                      width: 2000,
                      height: 1000,
                      service: [
                        {
                          id: SERVICE,
                          type: "ImageService3",
                          profile: "level1",
                        },
                      ],
                    },
                    target: CANVAS,
                  },
                ],
              },
            ],
            annotations: [
              {
                id: `${CANVAS}/notes`,
                type: "AnnotationPage",
                items: [
                  {
                    id: `${CANVAS}/notes/1`,
                    type: "Annotation",
                    motivation: "commenting",
                    body: {
                      type: "TextualBody",
                      value: "A region",
                      language: "en",
                    },
                    target: `${CANVAS}#xywh=300,300,800,400`,
                  },
                ],
              },
            ],
          },
        ],
      }),
    }),
  );
  await page.goto(`/?scene=composed&css=base&content=${MANIFEST}`);
  const hotspot = page.locator(".clover-canvas-annotation");
  await expect(hotspot).toHaveCount(1);
  // Nothing laid over the picture where it points.
  await expect(hotspot).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  // Its radio is the browser's, in sight: base.css hides no control it draws nothing
  // for, so its focus and its pick still show.
  await expect(hotspot.locator("> input")).toHaveCSS("opacity", "1");
  await page.goto(`/?scene=composed&css=1&content=${MANIFEST}`);
  await expect(hotspot.locator("> input")).toHaveCSS("opacity", "0");
});

/*
 * Audit of 2026-12-02: a cue and a Contents entry are each a radio's label. Base.css
 * leaves the browser's radio in sight (`drawnByTheLook`), in a column of the row's grid
 * that is its own, so it never takes the time's, which sent the time past the panel's
 * edge.
 */
for (const [what, content, section, row, time, words] of [
  [
    "a Transcript's cue",
    "https://clover.iiif.library.northwestern.edu/mocks/rudolf-hess-nuremberg/manifest.json",
    "Transcript",
    ".clover-transcript-cue > label",
    ".clover-transcript-time",
    ".clover-transcript-text",
  ],
  [
    "a Contents entry on a recording's time",
    "https://fixtures.test/0026-toc-opera.json",
    "Contents",
    '.clover-contents-entry[data-timed="true"]',
    ".clover-contents-time",
    ".clover-cue-text",
  ],
] as const)
  test(`with base.css alone, ${what} keeps its radio, its time and its words on one line, inside the panel (WCAG 1.4.10)`, async ({
    page,
  }) => {
    const read = async (css: string) => {
      await serveIIIF(page);
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.goto(`/?${css}&content=${content}`);
      await page.getByRole("button", { name: section }).last().click();
      // The second: in Contents, one under an entry, its label two lines long.
      const entry = page.locator(row).nth(1);
      await expect(entry).toBeVisible();
      return entry.evaluate(
        (element, [time, words]) => {
          const box = (selector: string) =>
            element.querySelector(selector)!.getBoundingClientRect();
          const [radio, at, text] = [box("input"), box(time), box(words)];
          return {
            shown: getComputedStyle(element.querySelector("input")!).opacity,
            // The time, then the words, on one line.
            inOrder:
              at.right <= text.left + 1 && Math.abs(at.top - text.top) < 6,
            // The radio before the time, on that line, as tall as the browser draws it.
            radioFirst: radio.right <= at.left + 1 && radio.top < at.bottom,
            radioHeight: Math.round(radio.height),
            // Nothing past the row's own edge.
            within: element.scrollWidth <= element.clientWidth,
            // Where the time starts, from the row's edge.
            time: Math.round(at.left - element.getBoundingClientRect().left),
          };
        },
        [time, words] as const,
      );
    };
    const plain = await read("css=base");
    expect(plain).toMatchObject({
      shown: "1",
      inOrder: true,
      radioFirst: true,
      within: true,
    });
    expect(plain.radioHeight).toBeLessThan(20);
    // With styles.css the radio is out of sight and its column nothing wide: the time
    // starts the row, at the row's own inset.
    const styled = await read("css=1");
    expect(styled).toMatchObject({ shown: "0", inOrder: true, within: true });
    expect(styled.time).toBeLessThan(20);
  });

const PAGED =
  "https://clover.iiif.library.northwestern.edu/mocks/paged/manifest.json";

/*
 * Audit of 2026-12-03: a Split's bar is 3px, and the area it is grabbed by reaches about
 * 11px past it on each side (its `::before`), over the panes' edges. With base.css alone
 * that area lay over the control at a pane's edge and took its presses (the Default
 * template's provider logo, a recording's Full screen): base.css keeps the room it
 * reaches into beside the bar (`BARS`, `build/tiers.mjs`), and spacing.css takes it back,
 * its own spacing keeping those controls clear.
 */
for (const [what, content, control] of [
  ["the Default template's provider logo", PAGED, "link"],
  [
    "a recording's Full screen",
    "https://fixtures.test/0074-multiple-language-captions.json",
    "button",
  ],
] as const)
  test(`no control lies under a Split's bar, with base.css alone, then spacing.css, then styles.css (${what}, WCAG 2.5.8)`, async ({
    page,
  }) => {
    await serveIIIF(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    for (const css of ["css=base", "css=spacing", "css=1"]) {
      await page.goto(`/?${css}&content=${content}`);
      await expect(page.locator(".clover-split-handle")).toBeVisible();
      await expect(
        control === "link"
          ? page.locator(".clover-template-default-provider a")
          : page.getByRole("button", { name: "Full screen" }).last(),
      ).toBeVisible();
      /*
       * Each control with a point where the bar lies over it, so a press there drags the
       * bar. Only the points the control itself takes count: a round one, such as the
       * PanelToggle on the Default template's spine, over the bar on purpose, is not hit
       * at its box's corners. The rows and columns 2px in from its edges find a bar that
       * reaches only a few pixels over it. A region a press focuses (the Body's
       * viewport) runs to its pane's edge, under the area to grab with spacing.css as
       * drawn, and is far larger than what the bar takes, so only controls count.
       */
      const covered = await page.evaluate(() => {
        const bars = [...document.querySelectorAll(".clover-split-handle")];
        const isBar = (hit: Element) =>
          bars.some((bar) => bar === hit || bar.contains(hit));
        return [
          ...document.querySelectorAll<HTMLElement>(
            "a[href], button, input, select, summary",
          ),
        ]
          .filter((element) => !bars.includes(element))
          .filter((element) => {
            const box = element.getBoundingClientRect();
            if (!box.width || !box.height) return false;
            const along = (size: number) =>
              [2, size * 0.25, size * 0.5, size * 0.75, size - 2].filter(
                (at) => at > 0 && at < size,
              );
            return along(box.width).some((across) =>
              along(box.height).some((down) => {
                const stack = document.elementsFromPoint(
                  box.left + across,
                  box.top + down,
                );
                const own = stack.findIndex(
                  (hit) => hit === element || element.contains(hit),
                );
                return own > 0 && stack.slice(0, own).some(isBar);
              }),
            );
          })
          .map(
            (element) =>
              (element.getAttribute("aria-label") ??
                element.textContent!.trim().slice(0, 40)) ||
              element.querySelector("img")?.alt ||
              element.localName,
          );
      });
      expect(covered, css).toEqual([]);
    }
  });

/*
 * Audit of 2026-12-03: with base.css alone, the Panel's section headings and the rows of
 * a list (a press anywhere on a row picks it) were as tall as their text, under 24px,
 * with no spacing.css to part them (WCAG 2.5.8).
 */
test("with base.css alone, the Panel's section headings and its rows are at least 24px tall (WCAG 2.5.8)", async ({
  page,
}) => {
  await serveIIIF(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(`/?css=base&content=${PAGED}`);
  const heading = page.getByRole("button", { name: "Annotations" }).last();
  await expect(heading).toBeVisible();
  await heading.click();
  await expect(page.locator(".clover-annotations-entry").first()).toBeVisible();
  const heights = (selector: string) =>
    page
      .locator(selector)
      .evaluateAll((elements) =>
        elements
          .map((element) => element.getBoundingClientRect().height)
          .filter(Boolean),
      );
  const headings = await heights("button.clover-sections-button");
  expect(headings.length).toBeGreaterThan(1);
  expect(Math.min(...headings)).toBeGreaterThanOrEqual(24);
  const rows = await heights(".clover-annotations-entry");
  expect(rows.length).toBeGreaterThan(1);
  expect(Math.min(...rows)).toBeGreaterThanOrEqual(24);
});

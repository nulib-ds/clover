import { createRequire } from "node:module";

import { expect, type Page, test } from "@playwright/test";

import { eased, manifestOf, openPanel, serveIIIF } from "./fixtures";

const axePath = createRequire(__filename).resolve("axe-core/axe.min.js");

/** A basemap of one color: nothing to fetch, nothing to draw but the ground. */
const STYLE = {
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

/** The same, credited: only where a layer draws from what is credited. */
const CREDITED = {
  ...STYLE,
  sources: {
    credited: {
      type: "geojson",
      attribution: "The makers of the map",
      data: { type: "FeatureCollection", features: [] },
    },
  },
  layers: [
    ...STYLE.layers,
    { id: "credited", type: "circle", source: "credited" },
  ],
};

const PLACES = "https://fixtures.test/0240-navPlace-on-canvases.json";

async function open(page: Page, query: string) {
  await serveIIIF(page);
  // Registered last, so it answers before the fixtures' catch-all.
  await page.route("https://fixtures.test/map-style.json", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify(STYLE),
    }),
  );
  await page.goto(query);
  await ready(page);
}

/** MapLibre loads when a map is first shown: on a cold dev server, a while. */
async function ready(page: Page) {
  await expect(page.locator(".clover-geomap").first()).toHaveAttribute(
    "data-status",
    "ready",
    { timeout: 30_000 },
  );
}

test("the map is one region, named, and described by a count of its places", async ({
  page,
}) => {
  await open(page, `/?scene=map&content=${PLACES}`);
  // MapLibre's canvas is the region; Clover's box around it is not another.
  const region = page.getByRole("region");
  await expect(region).toHaveCount(1);
  await expect(region).toHaveClass(/maplibregl-canvas/);
  await expect(region).toHaveAccessibleName("Map");
  await expect(region).toHaveAccessibleDescription(
    "Places listed after the map: 2",
  );
  // Its credits are named in Clover's words.
  await expect(page.locator(".maplibregl-ctrl-attrib-button")).toHaveAttribute(
    "aria-label",
    "Map credits",
  );
});

test("MapLibre asks for its basemap through a fetch of the page's own, where the page gives one", async ({
  page,
}) => {
  // `&fetch=1`: the Root's `request` has a `fetch`, which keeps what it is asked for.
  await open(page, `/?scene=map&fetch=1&content=${PLACES}`);
  // The map is ready over the style the page's `fetch` answered, with its places.
  expect(
    await page.evaluate(
      () => (window as unknown as { __asked: string[] }).__asked,
    ),
  ).toContain("https://fixtures.test/map-style.json");
  await expect(
    page.getByRole("listbox").getByRole("option").first(),
  ).toBeVisible();
});

test("the map the Canvas opens from its Map control asks for its basemap through the page's fetch too, small and expanded", async ({
  page,
}) => {
  await serveIIIF(page);
  await page.route("https://tiles.openfreemap.org/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify(STYLE),
    }),
  );
  // The Default template, its `request` a `fetch` of the page's own (`&fetch=1`).
  await page.goto(`/?fetch=1&content=${PLACES}`);
  const figure = page.getByTestId("clover-canvas");
  const place = figure.locator(
    '.clover-canvas-controls button[data-button="place"]',
  );
  // From the keyboard: Safari gives a button no focus on a press.
  await place.focus();
  await page.keyboard.press("Enter");
  // The box's map is given its place, with no Root to follow: it asks as the Root's does
  // (Mat, 2026-12-10, where a page may load nothing itself: "the map inset seems to fail").
  const map = figure.locator(".clover-canvas-place .clover-geomap");
  await expect(map).toHaveAttribute("data-status", "ready", {
    timeout: 30_000,
  });
  expect(
    await page.evaluate(
      () => (window as unknown as { __asked: string[] }).__asked,
    ),
  ).toContain("https://tiles.openfreemap.org/styles/liberty");
  // Expanded, the same map, still there ("as well as when expanded").
  await figure.getByRole("button", { name: "Expand map" }).click();
  await expect(figure).toHaveAttribute("data-place", "swapped");
  await expect(map).toHaveAttribute("data-status", "ready");
});

test("axe: no serious or critical violations on a map and its places", async ({
  page,
}) => {
  await open(page, `/?scene=map&content=${PLACES}`);
  await page.addScriptTag({ path: axePath });
  await eased(page);
  const violations = await page.evaluate(async () => {
    const result = await (window as any).axe.run(document, {
      resultTypes: ["violations"],
    });
    return result.violations
      .filter((v: any) => v.impact === "serious" || v.impact === "critical")
      .map((v: any) => ({
        id: v.id,
        nodes: v.nodes.map((n: any) => n.target.join(" ")).slice(0, 5),
      }));
  });
  expect(violations).toEqual([]);
});

test("a place is chosen from the keyboard, and named in its language", async ({
  page,
}) => {
  await open(page, `/?scene=map&content=${PLACES}`);
  const label = page.getByTestId("canvas-label");
  await expect(label).toHaveText("Front of Bronze");
  // The places are Items' list: a listbox, one stop, its options moved through by arrow.
  const list = page.getByRole("listbox", { name: "On the map" });
  const bronze = list.getByRole("option", {
    name: "Current Location of the Laocoön Bronze",
  });
  const painting = list.getByRole("option", {
    name: "Current Location of Painting",
  });
  await expect(bronze).toHaveAttribute("aria-selected", "true");

  // From the map, through its controls, to the places: the current one first.
  await page.getByRole("region", { name: "Map" }).focus();
  for (let step = 0; step < 8; step++) {
    if (await bronze.evaluate((node) => node === document.activeElement)) break;
    await page.keyboard.press("Tab");
  }
  await expect(bronze).toBeFocused();
  // An arrow moves focus alone: nothing is chosen until Enter or Space.
  await page.keyboard.press("ArrowDown");
  await expect(painting).toBeFocused();
  await expect(painting).toBeInViewport();
  await expect(bronze).toHaveAttribute("aria-selected", "true");
  await expect(label).toHaveText("Front of Bronze");

  await page.keyboard.press("Enter");
  const popup = page.locator(".clover-geomap-popup");
  await expect(popup).toHaveCount(1);
  await expect(popup).toHaveText("Current Location of Painting");
  await expect(popup.locator('span[lang="en"]')).toHaveCount(1);
  await expect(label).toHaveText("Painting");
  await expect(painting).toHaveAttribute("aria-selected", "true");
  await expect(bronze).not.toHaveAttribute("aria-selected", "true");
  // Focus stays on the list, and one popup shows at a time.
  await expect(painting).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(bronze).toBeFocused();
  await page.keyboard.press("Space");
  await expect(popup).toHaveCount(1);
  await expect(popup).toHaveText("Current Location of the Laocoön Bronze");
  await expect(label).toHaveText("Front of Bronze");
  await expect(bronze).toHaveAttribute("aria-selected", "true");
});

/** The Viewer on the places, its default basemap one color, its panel open. */
async function openViewer(page: Page, isMobile: boolean, panel = "") {
  await serveIIIF(page);
  await page.route("https://tiles.openfreemap.org/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify(STYLE),
    }),
  );
  await page.goto(`/?${panel}content=${PLACES}`);
  await openPanel(page, isMobile);
}

test("in the Viewer's Map tab, the places sit under the map", async ({
  page,
  isMobile,
}) => {
  // The Map's own section, where the page names it.
  await openViewer(page, isMobile, "panel=tabs&sections=about,map&");
  await page.getByRole("tab", { name: "Map" }).click();
  const painting = page
    .getByRole("listbox", { name: "On the map" })
    .getByRole("option", { name: "Current Location of Painting" });
  await expect(painting).toBeVisible();
  // The map's box is the first child; its list, Items', is a `div` too.
  const box = await page
    .locator(".clover-geomap > div:first-child")
    .boundingBox();
  const list = await page.locator(".clover-geomap-items").boundingBox();
  expect(box!.height).toBeGreaterThan(100);
  expect(list!.y).toBeGreaterThanOrEqual(box!.y + box!.height);
  await painting.scrollIntoViewIfNeeded();
  await expect(painting).toBeInViewport();
});

test("in the accordion's Map section, the map is no second region", async ({
  page,
  isMobile,
}) => {
  await openViewer(page, isMobile, "panel=accordion&sections=about,map&");
  // The panel's section: the Canvas's place control is named "Map" too.
  await page
    .getByLabel("Information panel")
    .getByRole("button", { name: "Map", exact: true })
    .click();
  await ready(page);
  // The section is the landmark; the map in it is a group of the same name.
  const section = page.getByRole("region", { name: "Map" });
  await expect(section).toHaveCount(1);
  await expect(section).toHaveClass(/clover-sections-panel/);
  await expect(section.getByRole("region")).toHaveCount(0);
  const map = section.getByRole("group", { name: "Map" });
  await expect(map).toHaveClass(/maplibregl-canvas/);
  await expect(map).toHaveAccessibleDescription(
    "Places listed after the map: 2",
  );
});

// Mat, 2026-11-13: no Map section by default; a place, named in About as its date is,
// opens the map. In its box over the Canvas, which stays in view (2026-11-26: "if the
// person is looking at the image, the inset should open"; 4.12.5), where it opened
// expanded over the Body before; its Expand map fills the Body with it.
test("in the Viewer, a place pressed in About opens the map in its box over the Canvas; expanded, it fills the Body, and gives it back", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "the panel lies over the Body on a phone");
  await openViewer(page, isMobile, "panel=tabs&");
  await expect(page.getByRole("tab", { name: "Map" })).toHaveCount(0);
  const find = page.getByRole("button", {
    name: "Find on the map: Current Location of the Laocoön Bronze",
  });
  await find.focus();
  await page.keyboard.press("Enter");
  await ready(page);
  // The map is in its box over the Canvas, under the Canvas's controls, which stay, its
  // end at theirs; focus stays on the place.
  const figure = page.getByTestId("clover-canvas");
  const box = page.locator('[id^="place-asked-"]');
  const controls = page.locator(".clover-canvas > .clover-canvas-controls");
  await expect(box).toHaveClass(/clover-inset/);
  await expect(box).not.toHaveAttribute("data-swapped");
  await expect(figure).not.toHaveAttribute("data-place", "swapped");
  await expect(controls).toBeVisible();
  const under = (await controls.boundingBox())!;
  const opened = (await box.boundingBox())!;
  expect(opened.y).toBeGreaterThan(under.y + under.height);
  expect(opened.y - (under.y + under.height)).toBeLessThan(20);
  expect(
    Math.abs(under.x + under.width - (opened.x + opened.width)),
  ).toBeLessThan(2);
  await expect(find).toBeFocused();
  await expect(find).toHaveAttribute("aria-current", "true");
  // Framed and marked, its name in About beside it: no popup over the place.
  await expect(box.locator(".clover-geomap-popup")).toHaveCount(0);
  // About's places and the map over the Body: no serious or critical violations.
  await page.addScriptTag({ path: axePath });
  await eased(page);
  const violations = await page.evaluate(async () => {
    const result = await (window as any).axe.run(
      { include: [[".clover-about-places"], ['[id^="place-asked-"]']] },
      { resultTypes: ["violations"] },
    );
    return result.violations
      .filter((v: any) => v.impact === "serious" || v.impact === "critical")
      .map((v: any) => ({
        id: v.id,
        nodes: v.nodes.map((n: any) => n.target.join(" ")).slice(0, 5),
      }));
  });
  expect(violations).toEqual([]);

  // Expanded: the map takes the Canvas's place, filling the Body, focus on its Collapse
  // map.
  await box.getByRole("button", { name: "Expand map" }).focus();
  await page.keyboard.press("Enter");
  await expect(figure).toHaveAttribute("data-place", "swapped");
  await expect(box).toHaveAttribute("data-swapped", "true");
  await expect(box.getByRole("button", { name: "Collapse map" })).toBeFocused();
  const body = (await figure.boundingBox())!;
  const map = (await box.locator(".clover-geomap").boundingBox())!;
  expect(map.width).toBeGreaterThan(body.width * 0.9);
  await expect(find).toHaveAttribute("aria-current", "true");

  // As Document's (Mat, 2026-11-15: "default should be treated the same as document"): no
  // Close of its own over the Body, its zoom row at its top end, and under it the page's
  // picture in an Inset, which trades them back, its one Close in that box (2026-11-16),
  // the Canvas's controls away meanwhile.
  await expect(box.getByRole("button", { name: "Close" })).toHaveCount(1);
  await expect(
    box
      .locator(".clover-canvas-place-page")
      .getByRole("button", { name: "Close" }),
  ).toHaveCount(1);
  const zoomRow = (await box
    .locator(".maplibregl-ctrl-top-right")
    .boundingBox())!;
  const pageInset = (await box
    .locator(".clover-geomap .clover-canvas-place-page")
    .boundingBox())!;
  expect(pageInset.y).toBeGreaterThan(zoomRow.y + zoomRow.height);
  expect(pageInset.y - (zoomRow.y + zoomRow.height)).toBeLessThan(20);
  await expect(controls).toBeHidden();

  // Traded: the map in its box under the Canvas's controls, which come back, their Tips
  // over it, focus on its Expand map.
  await box.getByRole("button", { name: "Collapse map" }).focus();
  await page.keyboard.press("Enter");
  await expect(box).toHaveClass(/clover-inset/);
  await expect(figure).not.toHaveAttribute("data-place", "swapped");
  await expect(box.getByRole("button", { name: "Expand map" })).toBeFocused();
  const row = (await controls.boundingBox())!;
  const small = (await box.boundingBox())!;
  expect(small.y).toBeGreaterThan(row.y + row.height);
  expect(small.y - (row.y + row.height)).toBeLessThan(20);
  expect(Math.abs(row.x + row.width - (small.x + small.width))).toBeLessThan(2);

  // Closed: the Canvas stays, focus back on the place pressed.
  await box.getByRole("button", { name: "Close" }).click();
  await expect(box).toHaveCount(0);
  await expect(find).toBeFocused();
  await expect(find).not.toHaveAttribute("aria-current");
});

// Mat, 2026-11-13: on a phone the panel lies over the Body, so it goes, and focus with it,
// whether the place in About is tapped (which leaves focus nowhere) or pressed from the
// keyboard. To the map's box over the Canvas, as on a wide screen (2026-11-26), on its
// Expand map.
for (const way of ["a tap", "the keyboard"] as const) {
  test(`on a phone, a place pressed in About by ${way} puts the panel away, focus going to the map`, async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "the panel lies beside the Body on a wide screen");
    await openViewer(page, isMobile, "panel=tabs&");
    const place = page.getByRole("button", {
      name: "Find on the map: Current Location of the Laocoön Bronze",
    });
    if (way === "a tap") await place.tap();
    else {
      await place.focus();
      await page.keyboard.press("Enter");
    }
    await ready(page);
    const box = page.locator('[id^="place-asked-"]');
    await expect(box).toHaveClass(/clover-inset/);
    await expect(box).not.toHaveAttribute("data-swapped");
    // The panel is put away, and focus goes on to the map, in its box over the Canvas.
    await expect(page.locator(".clover-template-panel")).toBeHidden();
    await expect(box.getByRole("button", { name: "Expand map" })).toBeFocused();

    // Escape puts away the Tip focus brought, then the map (one thing each, WCAG 1.4.13);
    // focus goes to the panel's toggle, as the place pressed went with the panel.
    await page.keyboard.press("Escape");
    await expect(box).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(box).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "More information" }),
    ).toBeFocused();
  });
}

/** Document on the places, its default basemap one color, its aside on About. */
async function openDocument(page: Page, content = PLACES) {
  await serveIIIF(page);
  await page.route("https://tiles.openfreemap.org/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify(STYLE),
    }),
  );
  await page.goto(`/?scene=document&content=${content}`);
  await page.getByRole("button", { name: "About", exact: true }).click();
}

// Mat, 2026-11-13: Document, as a Panel, offers no Map section unasked; a place pressed in
// About shows the map over the pages, the aside beside it.
test("in Document, a place pressed in About shows the map over the pages, and gives it back", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "the aside lies over the pages on a phone");
  await openDocument(page);
  await expect(page.locator('button[data-section="map"]')).toHaveCount(0);
  const find = page.getByRole("button", {
    name: "Find on the map: Current Location of the Laocoön Bronze",
  });
  await find.focus();
  await page.keyboard.press("Enter");
  await ready(page);
  const over = page.locator(".clover-template-document-map");
  await expect(over).toHaveAttribute("data-asked", "");
  // Over the whole of the pages' column, the aside beside it, focus kept on the place.
  const column = (await page
    .locator(".clover-template-document-main")
    .boundingBox())!;
  const map = (await over.boundingBox())!;
  expect(map.width).toBeGreaterThan(column.width * 0.95);
  expect(map.height).toBeGreaterThan(column.height * 0.95);
  await expect(page.locator(".clover-template-document-aside")).toBeVisible();
  await expect(find).toBeFocused();
  await expect(find).toHaveAttribute("aria-current", "true");
  // Its zoom row at its top end, where the full viewer has the Canvas's controls (Mat,
  // 2026-11-14: "put map controls in top right. like we do for canvas controls."), and no
  // Close of its own: the page's picture in a box under it, which trades the two ("remove
  // this. in the top right corner, show the image inset into a box").
  const zoomRow = (await over
    .locator(".maplibregl-ctrl-top-right")
    .boundingBox())!;
  expect(map.x + map.width - (zoomRow.x + zoomRow.width)).toBeLessThan(40);
  expect(zoomRow.y - map.y).toBeLessThan(40);
  // An Inset (`Clover.Inset`): the page's picture, Collapse map in its corner, and the one
  // Close after it (2026-11-16: "include close button here as well").
  const swap = over.getByRole("button", { name: "Collapse map" });
  const pageInset = over.locator(".clover-template-document-map-page");
  await expect(over.getByRole("button", { name: "Close" })).toHaveCount(1);
  await expect(pageInset.getByRole("button", { name: "Close" })).toHaveCount(1);
  // Its picture the page's (the test serves no image, so only its element is checked).
  await expect(pageInset.locator("img")).toHaveCount(1);
  const box = (await pageInset.boundingBox())!;
  expect(map.x + map.width - (box.x + box.width)).toBeLessThan(40);
  // In the map's box (its `children`), `s` under the zoom row, whose Tips lie over it
  // (Mat, 2026-11-14: "This is a little too far off the controls above it.").
  await expect(
    over.locator(".clover-geomap .clover-template-document-map-page"),
  ).toHaveCount(1);
  expect(box.y).toBeGreaterThan(zoomRow.y + zoomRow.height);
  expect(box.y - (zoomRow.y + zoomRow.height)).toBeLessThan(20);
  // About's places and the map over the pages: no serious or critical violations.
  await page.addScriptTag({ path: axePath });
  await eased(page);
  const violations = await page.evaluate(async () => {
    const result = await (window as any).axe.run(
      {
        include: [[".clover-about-places"], [".clover-template-document-map"]],
      },
      { resultTypes: ["violations"] },
    );
    return result.violations
      .filter((v: any) => v.impact === "serious" || v.impact === "critical")
      .map((v: any) => ({
        id: v.id,
        nodes: v.nodes.map((n: any) => n.target.join(" ")).slice(0, 5),
      }));
  });
  expect(violations).toEqual([]);

  // Traded: the pages back, the map in a box over them at their top end, focus on its
  // Expand map; and back.
  await swap.click();
  await expect(over).toHaveAttribute("data-inset", "true");
  await expect(page.locator(".clover-template-document-column")).toBeVisible();
  const expand = over.getByRole("button", { name: "Expand map" });
  await expect(expand).toBeFocused();
  const inset = (await over.boundingBox())!;
  expect(inset.width).toBeLessThan(column.width * 0.6);
  // At the column's top end, where nothing is over it.
  expect(inset.y - column.y).toBeLessThan(40);
  await expand.click();
  await expect(over).not.toHaveAttribute("data-inset");
  await expect(swap).toBeFocused();

  // Closed from its box: the pages come back, focus on the place pressed.
  await swap.click();
  await over.getByRole("button", { name: "Close" }).click();
  await expect(over).toHaveCount(0);
  await expect(find).toBeFocused();
  await expect(find).not.toHaveAttribute("aria-current");

  // Asked again, then another Canvas chosen: the map follows it to its place, which About
  // names, pressed (Mat, 2026-11-13: "toggling canvases in expanded map mode doesn't
  // toggle map").
  await find.click();
  await expect(over).toHaveCount(1);
  await page.getByRole("option", { name: "Painting", exact: true }).click();
  await expect(
    page.getByRole("button", {
      name: "Find on the map: Current Location of Painting",
    }),
  ).toHaveAttribute("aria-current", "true");
  await expect(over).toHaveCount(1);
});

// Mat, 2026-11-14: "add the map icon back if canvas has geo data (navplace/georeferencing
// annotation) this should toggle the inset on/off".
test("in Document's full viewer, the Map control shows the map in its box under the controls, and puts it away", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "the aside lies over the pages on a phone");
  await openDocument(page);
  // Among the pages, none (Mat, 2026-11-09: "remove this from over here").
  const control = page.locator(
    '.clover-template-document-live .clover-canvas-controls button[data-button="place"]',
  );
  await expect(control).toHaveCount(0);
  await page.locator(".clover-template-document-live").click();
  await expect(
    page.locator(".clover-template-document-column[data-expanded]"),
  ).toHaveCount(1);
  await expect(control).toHaveAttribute("aria-expanded", "false");
  // From the keyboard: Safari gives a button no focus on a press.
  await control.focus();
  await page.keyboard.press("Enter");
  await ready(page);
  const box = page.locator(".clover-template-document-map");
  await expect(box).toHaveAttribute("data-inset", "true");
  await expect(control).toHaveAttribute("aria-expanded", "true");
  await expect(control).toBeFocused();
  // In the Canvas, `s` under its row, its end the row's, the row's Tips over it (Mat,
  // 2026-11-14: "This is a little too far off the controls above it.").
  await expect(
    page.locator(
      ".clover-template-document-live .clover-canvas .clover-template-document-map",
    ),
  ).toHaveCount(1);
  const row = (await page
    .locator(".clover-template-document-live .clover-canvas-controls")
    .boundingBox())!;
  const inset = (await box.boundingBox())!;
  expect(Math.abs(row.x + row.width - (inset.x + inset.width))).toBeLessThan(2);
  expect(inset.y).toBeGreaterThan(row.y + row.height);
  expect(inset.y - (row.y + row.height)).toBeLessThan(20);
  // Pressed again: put away, focus kept on it.
  await page.keyboard.press("Enter");
  await expect(box).toHaveCount(0);
  await expect(control).toHaveAttribute("aria-expanded", "false");
  await expect(control).toBeFocused();
});

// Mat's preview, 2026-11-15: a place picked on the page opened its box over the Map
// control's, in the same place, that map's Close under it (WCAG 2.4.11). They take turns.
test("in Document's full viewer, a place picked on the page and the Map control's map take turns", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "the aside lies over the pages on a phone");
  await openDocument(
    page,
    "https://clover.iiif.library.northwestern.edu/mocks/sanborn/manifest.json",
  );
  const live = page.locator(".clover-template-document-live");
  await live.click({ position: { x: 40, y: 40 } });
  await expect(
    page.locator(".clover-template-document-column[data-expanded]"),
  ).toHaveCount(1);
  const control = live.locator(
    '.clover-canvas-controls button[data-button="place"]',
  );
  // From the keyboard: Safari gives a button no focus on a press.
  await control.focus();
  await page.keyboard.press("Enter");
  await ready(page);
  const map = page.locator(".clover-template-document-map");
  await expect(map).toHaveCount(1);

  // Sheet 17's library, a GeoJSON Feature (Cookbook 0139): its box, the map put away.
  // Its hotspot on the page: a radio there, as every annotation on the picture is.
  const library = live
    .locator(".clover-canvas-overlays")
    .getByRole("radio", { name: "Evanston Public Library" });
  await library.focus();
  await page.keyboard.press("Enter");
  const picked = live.locator(".clover-canvas-place");
  await expect(picked).toHaveCount(1);
  await expect(map).toHaveCount(0);
  await expect(control).toHaveAttribute("aria-expanded", "false");
  await expect(library).toBeFocused();

  // The control again: its map, the place's box put away, focus kept on it.
  await control.focus();
  await page.keyboard.press("Enter");
  await expect(map).toHaveCount(1);
  await expect(picked).toHaveCount(0);
  await expect(control).toHaveAttribute("aria-expanded", "true");
  await expect(control).toBeFocused();
});

// On a phone Document's aside lies over the pages, so it goes, and focus with it.
for (const way of ["a tap", "the keyboard"] as const) {
  test(`on a phone, a place pressed in Document's About by ${way} puts the aside away, focus going to the map`, async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "the aside lies beside the pages on a wide screen");
    await openDocument(page);
    const place = page.getByRole("button", {
      name: "Find on the map: Current Location of the Laocoön Bronze",
    });
    if (way === "a tap") await place.tap();
    else {
      await place.focus();
      await page.keyboard.press("Enter");
    }
    await ready(page);
    const over = page.locator(".clover-template-document-map");
    await expect(page.locator(".clover-template-document-aside")).toBeHidden();
    await expect(
      over.getByRole("button", { name: "Collapse map" }),
    ).toBeFocused();

    // Escape puts away any Tip focus brought, then the map; focus goes to About's button,
    // as the place pressed went with the aside.
    await page.keyboard.press("Escape");
    if (await over.count()) await page.keyboard.press("Escape");
    await expect(over).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "About", exact: true }),
    ).toBeFocused();
  });
}

test("in forced colors, only the current place's ring shows", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "forced colors emulate in Chromium");
  await page.emulateMedia({ forcedColors: "active" });
  await open(page, `/?scene=map&content=${PLACES}`);
  const list = page.getByRole("listbox", { name: "On the map" });
  const bronze = list.getByRole("option", {
    name: "Current Location of the Laocoön Bronze",
  });
  const painting = list.getByRole("option", {
    name: "Current Location of Painting",
  });
  await expect(bronze).toHaveAttribute("aria-selected", "true");
  // A system color, as the browser resolves it.
  const system = (name: string) =>
    page.evaluate((name) => {
      const probe = document.createElement("div");
      probe.style.backgroundColor = name;
      document.body.append(probe);
      const value = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return value;
    }, name);
  // The ring around an item's picture, as Items draws it.
  const pictures = (option: typeof bronze) =>
    option.locator(".clover-items-pictures");
  const ring = (option: typeof bronze) =>
    pictures(option).evaluate((node) => getComputedStyle(node).outlineColor);
  const ground = await system("Canvas");
  const highlight = await system("Highlight");
  expect(highlight).not.toBe(ground);
  expect(await ring(painting)).toBe(ground);
  expect(await ring(bronze)).toBe(highlight);
  await expect(pictures(bronze)).toHaveCSS("outline-style", "solid");
  await expect(pictures(bronze)).toHaveCSS("outline-width", "3px");
});

// Audit of 2026-11-25: MapLibre disabled Zoom out at its least zoom, dropping focus.
test("Zoom out at the least zoom keeps focus, and says it is at an end", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, `/?scene=map&content=${PLACES}`);
  const out = page.getByRole("button", { name: "Zoom out" });
  await out.focus();
  for (let press = 0; press < 40; press++) {
    if ((await out.getAttribute("aria-disabled")) === "true") break;
    await page.keyboard.press("Enter");
    await page.waitForTimeout(50);
  }
  await expect(out).toHaveAttribute("aria-disabled", "true");
  // Never `disabled`, which would drop focus to the page (WCAG 2.4.3).
  expect(
    await out.evaluate((button) => (button as HTMLButtonElement).disabled),
  ).toBe(false);
  await expect(out).toBeFocused();
  // A press there does nothing, and keeps focus.
  await page.keyboard.press("Enter");
  await expect(out).toBeFocused();
  // Zoom in, from there, takes it off the end.
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Enter");
  await expect(out).toHaveAttribute("aria-disabled", "false");
});

// Audit of 2026-11-25: in the higher-contrast mode the fill at rest is the fill focused.
test("in the higher-contrast mode, a focused map control has a ring", async ({
  page,
}) => {
  await page.emulateMedia({ contrast: "more" });
  await open(page, `/?scene=map&content=${PLACES}`);
  const zoom = page.getByRole("button", { name: "Zoom in" });
  await zoom.focus();
  await expect(zoom).toBeFocused();
  expect(
    await zoom.evaluate((element) => getComputedStyle(element).boxShadow),
  ).not.toBe("none");
});

test("in forced colors, the credits' button shows focus", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "forced colors emulate in Chromium");
  await page.emulateMedia({ forcedColors: "active" });
  await serveIIIF(page);
  // A basemap with credits, so its ⓘ shows: the one-color basemap has none.
  await page.route("https://fixtures.test/map-style.json", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify({
        ...STYLE,
        sources: {
          credited: {
            type: "geojson",
            data: { type: "FeatureCollection", features: [] },
            attribution: "Test basemap",
          },
        },
        // Credited only where a layer draws from it.
        layers: [
          ...STYLE.layers,
          { id: "credited", type: "circle", source: "credited" },
        ],
      }),
    }),
  );
  await page.goto(`/?scene=map&content=${PLACES}`);
  await ready(page);
  const credits = page.locator(".maplibregl-ctrl-attrib-button");
  // By the keyboard, from Zoom out before it.
  await page.getByRole("button", { name: "Zoom out" }).focus();
  await page.keyboard.press("Tab");
  await expect(credits).toBeFocused();
  expect(
    await credits.evaluate((element) => getComputedStyle(element).outlineStyle),
  ).toBe("solid");
});

// Audit of 2026-11-25: the annotations menu stayed open over the map filling the Body,
// over its Collapse map and Close, as Tab went on into the map (WCAG 2.4.11).
test("the annotations menu over a map filling the Body closes as focus goes into the map", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "the panel lies over the Body on a phone");
  await serveIIIF(page);
  await page.route("https://tiles.openfreemap.org/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify(STYLE),
    }),
  );
  await page.goto(
    "/?content=https://clover.iiif.library.northwestern.edu/mocks/sanborn/manifest.json",
  );
  const figure = page.getByTestId("clover-canvas");
  const place = figure.locator(
    '.clover-canvas-controls button[data-button="place"]',
  );
  await place.focus();
  await page.keyboard.press("Enter");
  await ready(page);
  await figure.getByRole("button", { name: "Expand map" }).click();
  await expect(figure).toHaveAttribute("data-place", "swapped");
  const annotations = figure.locator(
    '.clover-canvas-controls button[data-button="annotations"]',
  );
  await annotations.focus();
  await page.keyboard.press("Enter");
  const menu = figure.locator(".clover-canvas-annotation-menu");
  await expect(menu).toHaveCount(1);
  await figure
    .locator(".clover-canvas-place[data-swapped] .maplibregl-canvas")
    .focus();
  await expect(menu).toHaveCount(0);
});

/*
 * Ten places along a road, the first and current one its north-east end, so in the corner
 * the zoom row is in, and the road's own line (2026-12-21: on a published page of them, the
 * first lay under Zoom out from 377 to 548px).
 */
const ROAD = [
  [139.7745, 35.684],
  [139.737, 35.6235],
  [139.5955, 35.444],
  [139.335, 35.343],
  [138.745, 35.138],
  [138.675, 35.125],
  [138.4865, 35.018],
  [138.126, 34.82],
  [137.392, 34.769],
  [136.9085, 35.155],
];

/** A Manifest of a place a Canvas, and a road through them all where `line` is given. */
function placesOf(places: number[][], line = false) {
  const base = "https://fixtures.test/places.json";
  const feature = (geometry: object, name: string) => ({
    type: "Feature",
    properties: { label: { en: [name] } },
    geometry,
  });
  const [first] = manifestOf(1).items;
  return {
    "@context": "http://iiif.io/api/presentation/3/context.json",
    id: base,
    type: "Manifest",
    label: { en: ["Places"] },
    ...(line && {
      navPlace: {
        type: "FeatureCollection",
        features: [
          feature({ type: "LineString", coordinates: places }, "The road"),
        ],
      },
    }),
    items: places.map((coordinates, index) => ({
      ...first,
      id: `${base}/canvas/${index + 1}`,
      label: { en: [`Stop ${index + 1}`] },
      navPlace: {
        type: "FeatureCollection",
        features: [
          feature({ type: "Point", coordinates }, `Stop ${index + 1}`),
        ],
      },
    })),
  };
}

/** Opens a Map of a Manifest's places, on the ground of one color. */
async function openPlaces(page: Page, manifest: object, query = "") {
  await serveIIIF(page);
  for (const [name, body] of [
    ["map-style", CREDITED],
    ["places", manifest],
  ] as const)
    await page.route(`https://fixtures.test/${name}.json`, (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "Access-Control-Allow-Origin": "*" },
        body: JSON.stringify(body),
      }),
    );
  await page.goto(
    `/?scene=map&height=16rem&content=https://fixtures.test/places.json${query}`,
  );
  await ready(page);
}

type Box = { left: number; top: number; right: number; bottom: number };

/**
 * What the map shows of its places, read from its pixels with everything over it gone:
 * the box round them all, which of the controls lie over any, and how much of it is the
 * accent, as the current or chosen place is. Boxes are in the map's own pixels.
 */
async function readPlaces(page: Page) {
  const map = page.locator(".clover-geomap-canvas");
  await map.scrollIntoViewIfNeeded();
  // The controls that take a press, where they are.
  const { controls, clip } = await map.evaluate((element) => {
    const own = element.getBoundingClientRect();
    const around = element.closest(".clover-inset") ?? element.parentElement!;
    return {
      clip: { x: own.x, y: own.y, width: own.width, height: own.height },
      controls: [...around.querySelectorAll("button, summary, a")]
        .map((control) => {
          const box = control.getBoundingClientRect();
          return {
            name: control.getAttribute("aria-label") ?? control.textContent!,
            left: box.left - own.left,
            top: box.top - own.top,
            right: box.right - own.left,
            bottom: box.bottom - own.top,
          };
        })
        .filter((box) => box.right > box.left && box.bottom > box.top),
    };
  });
  const over = await page.addStyleTag({
    content: `.maplibregl-control-container, .clover-inset-actions, .maplibregl-popup {
      display: none !important;
    }
    .clover-geomap > div:first-child { border-radius: 0 !important }`,
  });
  const png = await page.screenshot({
    clip,
    scale: "css",
    animations: "disabled",
  });
  await over.evaluate((style) => (style as HTMLElement).remove());
  const read = await page.evaluate(
    async ({ png, controls }) => {
      const bytes = Uint8Array.from(atob(png), (c) => c.charCodeAt(0));
      const image = await createImageBitmap(new Blob([bytes]));
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d")!;
      context.drawImage(image, 0, 0);
      const { data } = context.getImageData(0, 0, image.width, image.height);
      // The ground, whatever this engine's colors make of it.
      const at = (x: number, y: number) => (y * image.width + x) * 4;
      const ground = at(image.width >> 1, 4);
      const box = { left: 1e4, top: 1e4, right: -1, bottom: -1 };
      const under = new Set<string>();
      let accent = 0;
      for (let y = 1; y < image.height - 1; y++)
        for (let x = 1; x < image.width - 1; x++) {
          const i = at(x, y);
          const off = [0, 1, 2].some(
            (c) => Math.abs(data[i + c] - data[ground + c]) > 24,
          );
          if (!off) continue;
          // Clover's accent, #0065c3, give or take what this engine makes of it.
          if ([0, 101, 195].every((c, n) => Math.abs(data[i + n] - c) < 40))
            accent += 1;
          box.left = Math.min(box.left, x);
          box.top = Math.min(box.top, y);
          box.right = Math.max(box.right, x + 1);
          box.bottom = Math.max(box.bottom, y + 1);
          for (const control of controls)
            if (
              x + 1 > control.left &&
              x < control.right &&
              y + 1 > control.top &&
              y < control.bottom
            )
              under.add(control.name);
        }
      return { box, under: [...under], accent };
    },
    { png: png.toString("base64"), controls },
  );
  return {
    ...read,
    controls: controls as (Box & { name: string })[],
    width: clip.width,
    height: clip.height,
  };
}

for (const dir of ["ltr", "rtl"] as const)
  test(`no place opens under one of the map's controls, at any width, on a page written ${dir}`, async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await page.addInitScript((dir) => {
      document.addEventListener("DOMContentLoaded", () => {
        document.documentElement.dir = dir;
      });
    }, dir);
    const found: Record<string, unknown>[] = [];
    for (const width of [320, 377, 393, 425, 477, 516, 564, 620, 705, 900]) {
      await page.setViewportSize({ width, height: 700 });
      await openPlaces(page, placesOf(ROAD, true));
      const { box, under, controls } = await readPlaces(page);
      // Its zoom buttons and its credits', and the places drawn, whole.
      expect(controls.map(({ name }) => name).sort()).toEqual([
        "Map credits",
        "Zoom in",
        "Zoom out",
      ]);
      expect(box.right).toBeGreaterThan(box.left);
      found.push({ width, under });
    }
    expect(found.filter(({ under }) => (under as string[]).length)).toEqual([]);
  });

test("a map in an Inset opens with no place under its Expand button, small or expanded", async ({
  page,
}) => {
  await openPlaces(page, placesOf(ROAD), "&inset=1");
  const small = await readPlaces(page);
  await expect(page.getByRole("button", { name: "Expand map" })).toBeVisible();
  expect(small.controls).toHaveLength(1);
  expect(small.box.right).toBeGreaterThan(small.box.left);
  expect(small.under).toEqual([]);

  await page.getByRole("button", { name: "Expand map" }).click();
  await expect(page.getByRole("button", { name: "Zoom in" })).toBeVisible();
  // At its new size: as wide as the page lets it be.
  await expect
    .poll(async () => (await readPlaces(page)).width)
    .toBeGreaterThan(small.width + 100);
  await expect.poll(async () => (await readPlaces(page)).under).toEqual([]);
});

test("a map keeps the room it had where no control is in the way, and a lone place its middle", async ({
  page,
}) => {
  await page.setViewportSize({ width: 516, height: 700 });
  // The road the other way up: its ends are the corners no control is in.
  const [[east, north]] = ROAD;
  const across = [
    [east - 3, north],
    [east, north - 0.6],
  ];
  await openPlaces(page, placesOf(across));
  const clear = await readPlaces(page);
  expect(clear.under).toEqual([]);
  // 32px from each side to each place's point, its dot past it, the current one's larger.
  const [left, right] = [clear.box.left, clear.width - clear.box.right];
  expect(Math.abs(left - right)).toBeLessThanOrEqual(4);
  expect(left).toBeGreaterThan(16);
  expect(left).toBeLessThan(32);

  await openPlaces(page, placesOf([ROAD[0]]));
  const { box, width, height } = await readPlaces(page);
  expect(Math.abs((box.left + box.right) / 2 - width / 2)).toBeLessThan(1.5);
  expect(Math.abs((box.top + box.bottom) / 2 - height / 2)).toBeLessThan(1.5);
});

test("places kept clear of a control stay where the map opened on them", async ({
  page,
}) => {
  await page.setViewportSize({ width: 477, height: 700 });
  await openPlaces(page, placesOf(ROAD));
  const opened = await readPlaces(page);
  // More room only at the side that needs it: the far places keep the room they had.
  expect(opened.box.left).toBeLessThan(32);
  await page.waitForTimeout(800);
  expect((await readPlaces(page)).box).toEqual(opened.box);
});

test("the current point lies over the points beside it, and so does one chosen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 393, height: 700 });
  const [first] = ROAD;
  await openPlaces(page, placesOf([first]));
  const alone = (await readPlaces(page)).accent;
  expect(alone).toBeGreaterThan(200);

  // Two more, 6px to its left and right at the closest a map frames several.
  const beside = [-0.001, 0.001].map((east) => [first[0] + east, first[1]]);
  await openPlaces(page, placesOf([first, ...beside]));
  const whole = async () => (await readPlaces(page)).accent / alone;
  expect(await whole()).toBeGreaterThan(0.97);
  expect(await whole()).toBeLessThan(1.03);

  // The one drawn first of the two beside it, chosen: its own Canvas's then.
  await page.getByRole("option", { name: "Stop 2" }).click();
  await expect(page.getByTestId("canvas-label")).toHaveText("Stop 2");
  await expect.poll(whole).toBeGreaterThan(0.97);
  await expect.poll(whole).toBeLessThan(1.03);

  // In the map's middle, the others 6px and 12px to its right: a press where they lie
  // under it is its own, and one past it is theirs.
  const map = page.locator(".clover-geomap-canvas canvas");
  const { width, height } = (await map.boundingBox())!;
  const press = (right: number) =>
    map.click({ position: { x: width / 2 + right, y: height / 2 } });
  await press(8);
  await page.waitForTimeout(300);
  await expect(page.getByTestId("canvas-label")).toHaveText("Stop 2");
  await press(20);
  await expect(page.getByTestId("canvas-label")).toHaveText("Stop 3");
});

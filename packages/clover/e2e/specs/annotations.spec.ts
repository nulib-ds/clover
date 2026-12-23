import { type Page, expect, test } from "@playwright/test";

import { manifestOf, serveIIIF } from "./fixtures";

/*
 * The information panel's Annotations, every Canvas's (`scope="all"`), in the Default
 * template, on the docs' `paged` mock: the catalog's "Then" and "Now" tags, a page of
 * them on each of eight plates, listed by Canvas, as every list is (Mat, 2026-11-16).
 */
const CATALOG =
  "https://clover.iiif.library.northwestern.edu/mocks/paged/manifest.json";

async function open(page: Page) {
  await serveIIIF(page);
  // Short, so the panel scrolls.
  await page.setViewportSize({ width: 1280, height: 640 });
  await page.goto(`/?content=${CATALOG}`);
  await page.getByRole("button", { name: "Annotations" }).click();
  await expect(page.locator(".clover-annotations-canvas")).toHaveCount(8);
}

/**
 * Where a page's annotations sit in the open section's box, which scrolls them between
 * the headings: at its top (inside its scroll padding), or as high as the list goes.
 */
const placeOf = (page: Page, label: string) =>
  page.evaluate((name) => {
    const box = document.querySelector<HTMLElement>(
      '.clover-template-default-panel .clover-sections-item[data-open="true"] > .clover-sections-panel',
    )!;
    const group = [
      ...document.querySelectorAll<HTMLElement>(".clover-annotations-canvas"),
    ].find(
      (each) =>
        each.querySelector(".clover-annotations-canvas-label")?.textContent ===
        name,
    )!;
    const top =
      box.getBoundingClientRect().top +
      box.clientTop +
      (parseFloat(getComputedStyle(box).scrollPaddingTop) || 0);
    return {
      current: group.getAttribute("aria-current"),
      scrolls: box.scrollHeight > box.clientHeight,
      atTop: Math.abs(group.getBoundingClientRect().top - top) < 2,
      atEnd:
        Math.abs(box.scrollTop - (box.scrollHeight - box.clientHeight)) < 2,
      scrollTop: box.scrollTop,
    };
  }, label);

test("all of the Manifest's annotations, by Canvas, the one in view marked and brought to the top of its section", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "on a phone the panel floats over the strip");
  await open(page);
  const labels = page.locator(".clover-annotations-canvas-label");
  await expect(labels).toHaveText([
    "Page 4",
    "Page 6",
    "Page 18",
    "Page 20",
    "Page 22",
    "Page 24",
    "Page 26",
    "Back Cover",
  ]);
  // The open section scrolls in a box of its own.
  expect((await placeOf(page, "Page 6")).scrolls).toBe(true);
  // Page 6 in view: its annotations current, brought up to the box's top.
  await page.getByRole("option", { name: /Page 6/ }).click();
  await expect
    .poll(async () => {
      const place = await placeOf(page, "Page 6");
      return place.current === "true" && (place.atTop || place.atEnd);
    })
    .toBe(true);
  expect((await placeOf(page, "Page 6")).scrollTop).toBeGreaterThan(0);
  // Told by its label's weight, not its color alone (WCAG 1.4.1), and by no line.
  const looks = await labels.evaluateAll((all) =>
    all.map((label) => {
      const style = getComputedStyle(label);
      return [style.fontWeight, style.borderInlineStartWidth];
    }),
  );
  expect(looks).toEqual(
    looks.map((_, at) => [at === 1 ? "600" : "400", "0px"]),
  );
});

test("a press in the list moves the Canvas, never the list under the pointer", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "on a phone the panel floats over the strip");
  await open(page);
  const entry = page
    .locator(".clover-annotations-canvas")
    .filter({ hasText: "Page 22" })
    .locator(".clover-annotations-entry")
    .first();
  /*
   * Under the pointer before it is pressed, as a reader's would be, so only Clover could
   * move it. Brought into view alone, it can sit at its box's edge, in sight in part,
   * where the click would scroll it clear itself before pressing.
   */
  await entry.hover();
  const before = (await placeOf(page, "Page 22")).scrollTop;
  await entry.click();
  await expect
    .poll(async () => (await placeOf(page, "Page 22")).current)
    .toBe("true");
  expect((await placeOf(page, "Page 22")).scrollTop).toBe(before);
  await expect(entry).toHaveAttribute("data-selected", "true");
});

test("a press in the list opens the Canvas past its placeholder, there to show the annotation", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "on a phone the panel floats over the Canvas");
  await open(page);
  const canvas = page.locator("figure.clover-canvas");
  await expect(canvas).toHaveAttribute("data-placeholder", "true");
  await page
    .locator(".clover-annotations-canvas")
    .filter({ hasText: "Page 4" })
    .locator(".clover-annotations-entry")
    .first()
    .click();
  await expect(canvas).toHaveAttribute("data-placeholder", "false");
  // Named by its tag and the cataloger's words after it ("Then – Postman on foot…"):
  // its hotspot's radio on the picture, the one checked there.
  const picture = canvas.locator(".clover-canvas-overlays");
  await expect(picture.getByRole("radio", { name: /^Then – / })).toBeChecked();
  // Named on the Canvas without the pointer on it.
  await page.mouse.move(0, 0);
  await expect(
    picture.locator(
      '.clover-canvas-annotation[data-selected="true"] > .clover-tip',
    ),
  ).toBeVisible();
});

test("the Canvas's own annotations menu works over its placeholder, opening it there", async ({
  page,
}) => {
  await serveIIIF(page);
  await page.goto(`/?content=${CATALOG}`);
  // Pages 3 and 4, still behind their placeholder.
  await page.getByRole("option", { name: /Page 4/ }).click();
  const canvas = page.locator("figure.clover-canvas");
  await expect(canvas).toHaveAttribute("data-placeholder", "true");
  // The Canvas's control, not the panel's section of that name.
  const control = canvas.getByRole("button", { name: "Annotations" });
  await control.focus();
  await page.keyboard.press("Enter");
  // Focus lands on the first, Then; the arrow moves to Now and picks it.
  await expect(page.getByRole("radio", { name: /^Then – / })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(canvas).toHaveAttribute("data-placeholder", "false");
  await expect(
    canvas
      .locator(".clover-canvas-overlays")
      .getByRole("radio", { name: /^Now – / }),
  ).toBeChecked();
});

/*
 * An annotation is gone to as it is picked, once, in every template: its page left and
 * come back to shows whole, the annotation marked as the one picked still. A page between
 * with no annotations had it gone to again (2026-12-22). Document's, where a zoom opens
 * the full viewer, are in its own spec.
 */
for (const template of ["Default", "Gallery"])
  test(`a page come back to shows whole, its annotation still the one picked: ${template}`, async ({
    page,
  }) => {
    await serveIIIF(page);
    const scene = template === "Gallery" ? "scene=gallery&" : "";
    await page.goto(
      `/?${scene}content=https://fixtures.test/generated/12-commented-3.json`,
    );
    await page.getByRole("option").nth(2).click();
    const canvas = page.locator("figure.clover-canvas");
    const annotation = canvas.locator(".clover-canvas-annotation");
    /** How wide it is with the view at rest, which the zoom sets. */
    const width = async () => {
      let last = 0;
      await expect
        .poll(
          async () => {
            const now = (await annotation.boundingBox())?.width ?? 0;
            const rests = now > 0 && now === last;
            last = now;
            return rests;
          },
          { intervals: [250] },
        )
        .toBe(true);
      return last;
    };
    const step = (name: "Next" | "Previous") =>
      page.getByRole("button", { name, exact: true }).last().click();
    await expect(annotation).toBeVisible();
    await expect(canvas).toHaveAttribute("data-status", "ready");
    const whole = await width();
    await annotation.click();
    await expect(annotation.getByRole("radio")).toBeChecked();
    expect(await width()).toBeGreaterThan(whole * 1.2);

    await step("Next");
    await expect(annotation).toHaveCount(0);
    await expect(canvas).toHaveAttribute("data-status", "ready");
    await step("Previous");
    await expect(annotation.getByRole("radio")).toBeChecked();
    await expect(canvas).toHaveAttribute("data-status", "ready");
    expect(Math.abs((await width()) - whole)).toBeLessThan(2);
  });

/*
 * Annotations as the content (an AnnotationPage made apart from any Manifest, as 3.x
 * took one), across two of the fixtures' Manifests: the first's opens, that annotation
 * picked; the other's is named in the list once fetched, and a press opens it there.
 */
test("annotations as the content open their first Manifest, and a press another's", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "on a phone the panel floats over the Canvas");
  await serveIIIF(page);
  const BOOK = "https://fixtures.test/0009-book-1.json";
  const FOLIO =
    "https://fixtures.test/0036-composition-from-multiple-images.json";
  const PAGE = "https://fixtures.test/tags/page.json";
  const tag = (
    id: string,
    value: string,
    canvas: string,
    manifest: string,
  ) => ({
    id: `${PAGE}#${id}`,
    type: "Annotation",
    motivation: "tagging",
    body: { type: "TextualBody", value, format: "text/plain" },
    target: {
      type: "SpecificResource",
      source: {
        id: canvas,
        type: "Canvas",
        partOf: [{ id: manifest, type: "Manifest" }],
      },
      selector: { type: "FragmentSelector", value: "xywh=100,100,400,400" },
    },
  });
  await page.route(PAGE, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify({
        "@context": "http://iiif.io/api/presentation/3/context.json",
        id: PAGE,
        type: "AnnotationPage",
        label: { en: ["Tags"] },
        items: [
          tag(
            "book",
            "A page",
            "https://iiif.io/api/cookbook/recipe/0009-book-1/canvas/p2",
            BOOK,
          ),
          tag(
            "folio",
            "A miniature",
            "https://iiif.io/api/cookbook/recipe/0036-composition-from-multiple-images/canvas/p1",
            FOLIO,
          ),
        ],
      }),
    }),
  );
  await page.goto(`/?content=${PAGE}`);
  const title = page.locator(".clover-template-default-title");
  await expect(title).toHaveText("Simple Manifest - Book");
  // Its hotspot on the picture, the one picked.
  await expect(
    page
      .locator(".clover-canvas-overlays")
      .getByRole("radio", { name: "A page", exact: true }),
  ).toBeChecked();
  await page.getByRole("button", { name: "Annotations" }).last().click();
  // The other Manifest's, named by its label once fetched.
  const elsewhere = page
    .locator(".clover-annotations-canvas")
    .filter({ hasText: "Folio from Grandes Chroniques de France" });
  await expect(elsewhere).toHaveCount(1);
  await elsewhere.locator(".clover-annotations-entry").click();
  await expect(title).toHaveText(
    "Folio from Grandes Chroniques de France, ca. 1460",
  );
  await expect(
    page
      .locator(".clover-canvas-overlays")
      .getByRole("radio", { name: "A miniature", exact: true }),
  ).toBeChecked();
  // Both still listed, in the order given.
  await expect(page.locator(".clover-annotations-entry")).toHaveText([
    "A page",
    "A miniature",
  ]);
});

/*
 * Cookbook 0022: the fountain's hotspot links to the Manifest's other Canvas, its
 * close-up. Pressing it goes there, focus moving to the Canvas; so does the entry's
 * "Open" in the list (its name since 4.5.6).
 */
test("a linking hotspot, and its entry's link, go to the Canvas it links to", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "on a phone the panel floats over the Canvas");
  await serveIIIF(page);
  await page.goto(
    "/?content=https://fixtures.test/0022-linking-with-a-hotspot.json",
  );
  const second = page.getByRole("option", { name: /Item 2 of 2/ });
  // Its box on the picture, a radio's label: a press on it follows the link.
  const hotspot = page.locator(".clover-canvas-annotation").filter({
    has: page.getByRole("radio", {
      name: "A link to a close up of Gänseliesel-Brunnen fountain.",
      exact: true,
    }),
  });
  await hotspot.click();
  await expect(second).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("clover-canvas-viewport")).toBeFocused();

  await page.getByRole("option", { name: /Item 1 of 2/ }).click();
  await page.getByRole("button", { name: "Annotations" }).last().click();
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await expect(second).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("clover-canvas-viewport")).toBeFocused();
});

test("an annotation is listed once, and on the picture once, where both pages of a spread name its page", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "on a phone the panel floats over the strip");
  await serveIIIF(page);
  const manifest = manifestOf(3);
  const [, left, right] = manifest.items;
  const annotations = [
    {
      id: "https://fixtures.test/shared/page",
      type: "AnnotationPage",
      items: [left, right].map(({ id }, index) => ({
        id: `https://fixtures.test/shared/${index + 1}`,
        type: "Annotation",
        motivation: "commenting",
        body: {
          type: "TextualBody",
          value: `Note ${index + 1}`,
          format: "text/plain",
        },
        target: `${id}#xywh=300,300,400,400`,
      })),
    },
  ];
  const address = "https://fixtures.test/shared.json";
  await page.route(address, (route) =>
    route.fulfill({
      headers: { "access-control-allow-origin": "*" },
      json: {
        ...manifest,
        id: address,
        behavior: ["paged"],
        items: [
          manifest.items[0],
          { ...left, annotations },
          { ...right, annotations },
        ],
      },
    }),
  );
  await page.goto(`/?content=${address}`);
  await page.getByRole("button", { name: "Annotations" }).click();
  await page.getByRole("option", { name: /Page 2/ }).click();
  const list = page.locator(".clover-annotations");
  await expect(list.getByRole("radio")).toHaveCount(2);
  const picture = page.locator(".clover-canvas-annotation");
  await expect(picture.first()).toBeAttached();
  for (const name of ["Note 1", "Note 2"]) {
    await expect(list.getByRole("radio", { name })).toHaveCount(1);
    await expect(picture.getByRole("radio", { name })).toHaveCount(1);
  }
});

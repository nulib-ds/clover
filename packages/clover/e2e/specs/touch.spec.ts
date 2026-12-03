import { type Page, expect, test } from "@playwright/test";

import { serveIIIF } from "./fixtures";

/*
 * The Canvas's controls under a finger, in a browser that turns touches into pointer
 * events itself. A picture's controls stay in sight (4.1.0: they never fade, so no timer
 * hides them and nothing has to be woken first, WCAG 2.2.1): a tap on one does what it
 * says at once, and a tap on the picture zooms nothing and hides nothing. A recording's,
 * which fade after `hideDelay`, need a recording that plays, which this harness has not.
 */
test.use({ hasTouch: true });

const BOOK = "https://fixtures.test/0009-book-1.json";

/** How much of the Canvas shows, from the composed scene's viewport channel. */
const area = async (page: Page) => {
  const region = await page.evaluate(
    () => (window as any).__viewport?.region ?? null,
  );
  return region ? region.w * region.h : null;
};

async function open(page: Page) {
  await serveIIIF(page);
  await page.goto(`/?scene=composed&content=${BOOK}`);
  await expect(page.locator(".clover-canvas")).toHaveAttribute(
    "data-status",
    "ready",
  );
  await expect.poll(() => area(page)).not.toBeNull();
  const box = (await page.locator(".clover-canvas-viewport").boundingBox())!;
  // The middle of the picture, clear of the controls in its top corner.
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test("a picture's controls are in sight without a tap, and a tap on one does what it says", async ({
  page,
}) => {
  await open(page);
  const canvas = page.locator(".clover-canvas");
  const zoomIn = page.getByRole("button", { name: "Zoom in" });
  // Never faded, so no state to wake them from.
  await expect(canvas).not.toHaveAttribute("data-controls");
  await expect(zoomIn).toHaveCSS("opacity", "1");

  // Well past a mouse's two seconds, still there to tap.
  await page.waitForTimeout(3000);
  await expect(zoomIn).toHaveCSS("opacity", "1");
  const before = (await area(page))!;
  await zoomIn.tap();
  // Less of the Canvas shows (clipped to the Canvas, so not a quarter as much).
  await expect.poll(() => area(page)).toBeLessThan(before * 0.9);
});

test("a tap on the picture zooms nothing, and leaves its controls in sight", async ({
  page,
}) => {
  const picture = await open(page);
  const zoomIn = page.getByRole("button", { name: "Zoom in" });
  const before = (await area(page))!;

  await page.touchscreen.tap(picture.x, picture.y);
  await page.waitForTimeout(500);
  expect((await area(page))! / before).toBeCloseTo(1, 3);
  await expect(zoomIn).toHaveCSS("opacity", "1");
});

/**
 * A Canvas of the Body's shape, so at home it fills the Body, and one note on its top
 * left quarter, under the navigator.
 */
const NOTED = "https://fixtures.test/noted.json";
const NOTED_CANVAS = "https://fixtures.test/noted/canvas/1";
const NOTED_SERVICE = "https://images.test/iiif/noted/1";
const notedOf = (width: number, height: number) => ({
  "@context": "http://iiif.io/api/presentation/3/context.json",
  id: NOTED,
  type: "Manifest",
  label: { en: ["Noted"] },
  items: [
    {
      id: NOTED_CANVAS,
      type: "Canvas",
      label: { en: ["A page"] },
      width,
      height,
      items: [
        {
          id: `${NOTED_CANVAS}/page`,
          type: "AnnotationPage",
          items: [
            {
              id: `${NOTED_CANVAS}/page/image`,
              type: "Annotation",
              motivation: "painting",
              body: {
                id: `${NOTED_SERVICE}/full/max/0/default.jpg`,
                type: "Image",
                format: "image/jpeg",
                width,
                height,
                service: [
                  {
                    id: NOTED_SERVICE,
                    type: "ImageService3",
                    profile: "level1",
                  },
                ],
              },
              target: NOTED_CANVAS,
            },
          ],
        },
      ],
      annotations: [
        {
          id: `${NOTED_CANVAS}/notes`,
          type: "AnnotationPage",
          items: [
            {
              id: `${NOTED_CANVAS}/notes/1`,
              type: "Annotation",
              motivation: "commenting",
              body: { type: "TextualBody", value: "A corner", language: "en" },
              target: `${NOTED_CANVAS}#xywh=0,0,${width / 2},${height / 2}`,
            },
          ],
        },
      ],
    },
  ],
});

test("a tap on the navigator over a hotspot is the navigator's, and leaves the hotspot alone", async ({
  page,
}) => {
  await serveIIIF(page);
  // The Body is 60vh tall and (nearly) the page's width.
  const screen = page.viewportSize()!;
  const noted = notedOf(
    3000,
    Math.round((3000 * 0.6 * screen.height) / screen.width),
  );
  await page.route(NOTED, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify(noted),
    }),
  );
  await page.goto(`/?scene=composed&navigator=1&content=${NOTED}`);
  const canvas = page.locator(".clover-canvas");
  await expect(canvas).toHaveAttribute("data-status", "ready");
  await expect.poll(() => area(page)).not.toBeNull();
  // Its radio on the picture, and its box, which takes the tap.
  const hotspot = page
    .locator(".clover-canvas-overlays")
    .getByRole("radio", { name: "A corner", exact: true });
  await expect(hotspot).toBeAttached();
  const marked = page.locator(".clover-canvas-annotation");

  const navigator = page.locator(".clover-canvas-navigator");
  const box = (await navigator.boundingBox())!;
  const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  // In sight, as a picture's controls are, the navigator is what lies there.
  expect(
    await page.evaluate(
      ({ x, y }) =>
        Boolean(
          document.elementFromPoint(x, y)?.closest(".clover-canvas-navigator"),
        ),
      at,
    ),
  ).toBe(true);
  // Its tap moves the view there, as the navigator does; the hotspot is left alone.
  await page.touchscreen.tap(at.x, at.y);
  await page.waitForTimeout(500);
  await expect(hotspot).not.toBeChecked();

  // Clear of the controls, the hotspot takes its own tap.
  const spot = (await marked.boundingBox())!;
  await page.touchscreen.tap(
    spot.x + spot.width * 0.75,
    spot.y + spot.height * 0.75,
  );
  await expect(hotspot).toBeChecked();
});

/*
 * The Gallery's Lightbox was opened on purpose, and Escape, Close or Back puts it away, so
 * a finger's drag is its view's, as in full screen (Mat, 2026-11-24: "Yes, Gallery too").
 * The same Canvas on a page is cooperative: there a finger scrolls the page.
 */
test("in the Gallery's Lightbox a finger's drag is the view's; on a page, the page's", async ({
  page,
}) => {
  await serveIIIF(page);
  await page.goto(`/?scene=composed&content=${BOOK}`);
  const onPage = page.locator(".clover-canvas-viewport");
  await expect(onPage).toHaveAttribute("data-cooperative", "");
  await expect(onPage).toHaveCSS("touch-action", "pan-x pan-y");

  await page.goto(`/?scene=gallery&content=${BOOK}`);
  await page.getByRole("option").first().tap();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  const inLightbox = dialog.locator(".clover-canvas-viewport");
  await expect(inLightbox).toHaveAttribute("data-cooperative", "");
  await expect(inLightbox).toHaveCSS("touch-action", "none");
});

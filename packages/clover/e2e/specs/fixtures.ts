import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import {
  type Locator,
  type Page,
  type Request,
  expect,
} from "@playwright/test";

import { ELSEWHERE, FRAME } from "../frame";

/** The package's Cookbook fixtures, as `https://fixtures.test/<name>.json`. */
const FIXTURES = resolve(__dirname, "../../src/fixtures/iiif-cookbook");

/** Copies of the docs' published mocks, served at their own addresses. */
const MOCKS = resolve(__dirname, "../../src/fixtures/mocks");
const MOCKS_URL = "https://clover.iiif.library.northwestern.edu/mocks/";

/** The package's test PDFs, as `https://fixtures.test/pdf/<name>.pdf`. */
const PDFS = resolve(__dirname, "../../src/fixtures");

/**
 * A 64 × 64 gray PNG, for every image any part asks for. Whole and valid: Firefox found
 * the one before corrupt ("Image corrupt or truncated."), and sent an `error` for it now
 * and then, so a logo went (a provider's, in the Default template's header).
 */
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAS0lEQVR42u3PMQ0AAAwDoEqv9ErYvQQckD4XAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAYHLAB8+AWnmfUycAAAAAElFTkSuQmCC",
  "base64",
);

/** Once nothing is easing: words that fade in as they first show have their own color by then. */
export const eased = (page: Page) =>
  page.evaluate(async () => {
    // Never what turns for good, or goes by a scroll.
    const easing = () =>
      document
        .getAnimations()
        .filter(
          ({ playState, effect }) =>
            playState === "running" &&
            Number.isFinite(effect?.getComputedTiming().endTime),
        );
    while (easing().length)
      await Promise.allSettled(easing().map(({ finished }) => finished));
  });

/**
 * A Manifest of `count` image Canvases, each with its own (routed) image service; and on
 * the pages `commented` names (from 1), a comment on a region, for what follows an
 * annotation across pages. Test data only: its words say what they are.
 */
export function manifestOf(count: number, commented: number[] = []) {
  const base = `https://fixtures.test/generated/${count}`;
  const id = commented.length
    ? `${base}-commented-${commented.join(",")}.json`
    : `${base}.json`;
  return {
    "@context": "http://iiif.io/api/presentation/3/context.json",
    id,
    type: "Manifest",
    label: { en: [`${count} Canvases`] },
    items: Array.from({ length: count }, (_, index) => {
      const canvas = `${base}/canvas/${index + 1}`;
      const service = `https://images.test/iiif/${count}/${index + 1}`;
      return {
        id: canvas,
        type: "Canvas",
        label: { en: [`Page ${index + 1}`] },
        width: 1000,
        height: 1400,
        items: [
          {
            id: `${canvas}/page`,
            type: "AnnotationPage",
            items: [
              {
                id: `${canvas}/page/image`,
                type: "Annotation",
                motivation: "painting",
                body: {
                  id: `${service}/full/max/0/default.jpg`,
                  type: "Image",
                  format: "image/jpeg",
                  width: 1000,
                  height: 1400,
                  service: [
                    { id: service, type: "ImageService3", profile: "level1" },
                  ],
                },
                target: canvas,
              },
            ],
          },
        ],
        ...(commented.includes(index + 1) && {
          annotations: [
            {
              id: `${canvas}/comments`,
              type: "AnnotationPage",
              items: [
                {
                  id: `${canvas}/comments/1`,
                  type: "Annotation",
                  motivation: "commenting",
                  body: {
                    type: "TextualBody",
                    value: `A comment on Page ${index + 1}`,
                    language: "en",
                    format: "text/plain",
                  },
                  target: `${canvas}#xywh=200,300,400,500`,
                },
              ],
            },
          ],
        }),
      };
    }),
  };
}

/**
 * A Manifest of the views `names` gives, in their order, as
 * `https://fixtures.test/views/page,tagged,page.json`: `page` a picture of `manifestOf`'s,
 * and any other a PDF by its file's name (`src/fixtures/pdf`), its Canvas named by it and
 * the size of an A4 sheet in points, as the `pdf` mock's is.
 */
export function viewsOf(names: string[]) {
  const pictures = manifestOf(names.length);
  return {
    ...pictures,
    id: `https://fixtures.test/views/${names.join(",")}.json`,
    label: { en: [`Views: ${names.join(", ")}`] },
    items: pictures.items.map((picture, index) => {
      const name = names[index];
      if (name === "page") return picture;
      const canvas = `https://fixtures.test/views/${name}/canvas`;
      return {
        id: canvas,
        type: "Canvas",
        label: { en: [name] },
        width: 595,
        height: 842,
        items: [
          {
            id: `${canvas}/page`,
            type: "AnnotationPage",
            items: [
              {
                id: `${canvas}/page/1`,
                type: "Annotation",
                motivation: "painting",
                body: {
                  id: `https://fixtures.test/pdf/${name}.pdf`,
                  type: "Text",
                  format: "application/pdf",
                },
                target: canvas,
              },
            ],
          },
        ],
      };
    }),
  };
}

/**
 * Serve the page's IIIF entirely from disk: fixtures and PDFs by name, any image service's
 * `info.json` as a tiled level 0 service of 4096 × 4096 (so there is room to zoom, as
 * with a real image), and every image and tile as a small PNG. Returns the requests
 * made, to look at their headers.
 */
export async function serveIIIF(page: Page): Promise<Request[]> {
  const requests: Request[] = [];
  await page.route("https://fixtures.test/**", async (route) => {
    requests.push(route.request());
    const name = new URL(route.request().url()).pathname.slice(1);
    const isPdf = name.endsWith(".pdf");
    const generated = /^generated\/(\d+)(?:-commented-([\d,]+))?\.json$/.exec(
      name,
    );
    const views = /^views\/([\w,-]+)\.json$/.exec(name);
    await route.fulfill({
      status: 200,
      contentType: isPdf ? "application/pdf" : "application/json",
      headers: {
        // The harness's own origin (React 18 and 19 run on different ports).
        "Access-Control-Allow-Origin":
          (await route.request().headerValue("origin")) ?? "*",
        "Access-Control-Allow-Credentials": "true",
        "Access-Control-Allow-Headers": "x-clover",
      },
      body: generated
        ? JSON.stringify(
            manifestOf(
              Number(generated[1]),
              generated[2]?.split(",").map(Number) ?? [],
            ),
          )
        : views
          ? JSON.stringify(viewsOf(views[1].split(",")))
          : readFileSync(resolve(isPdf ? PDFS : FIXTURES, name)),
    });
  });
  await page.route(/^https?:\/\/(?!localhost)[^/]+\/.*/, async (route) => {
    const url = route.request().url();
    if (url.startsWith("https://fixtures.test/")) return route.fallback();
    // Another site's page, for a renderer's frame (`&renders=elsewhere`).
    if (url === ELSEWHERE)
      return route.fulfill({ contentType: "text/html", body: FRAME });
    requests.push(route.request());
    const cors = { "Access-Control-Allow-Origin": "*" };
    // A mock, from its copy: its Manifest, and any text it publishes.
    const mock = url.startsWith(MOCKS_URL)
      ? resolve(MOCKS, url.slice(MOCKS_URL.length).split(/[?#]/)[0])
      : null;
    if (mock && existsSync(mock)) {
      return route.fulfill({
        status: 200,
        contentType: mock.endsWith(".json") ? "application/json" : "text/plain",
        headers: cors,
        body: readFileSync(mock),
      });
    }
    // A plain-text file by its name among the fixtures, as served: no charset.
    const text = /\/([^/]+\.txt)$/.exec(new URL(url).pathname)?.[1];
    if (text && existsSync(resolve(FIXTURES, text))) {
      return route.fulfill({
        status: 200,
        contentType: "text/plain",
        headers: cors,
        body: readFileSync(resolve(FIXTURES, text)),
      });
    }
    if (url.endsWith("/info.json")) {
      const id = url.slice(0, -"/info.json".length);
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: cors,
        body: JSON.stringify({
          "@context": "http://iiif.io/api/image/3/context.json",
          id,
          type: "ImageService3",
          protocol: "http://iiif.io/api/image",
          profile: "level0",
          width: 4096,
          height: 4096,
          sizes: [{ width: 64, height: 64 }],
          tiles: [{ width: 512, scaleFactors: [1, 2, 4, 8] }],
        }),
      });
    }
    return route.fulfill({
      status: 200,
      contentType: "image/png",
      headers: cors,
      body: PNG,
    });
  });
  return requests;
}

/**
 * On a phone (the `iphone` and `android` projects) the Viewer's information panel floats,
 * closed until it is asked for: open it there, as a reader would, before its sections.
 */
export async function openPanel(page: Page, isMobile: boolean) {
  if (!isMobile) return;
  await page.getByRole("button", { name: "More information" }).click();
}

/**
 * A group of radios with none checked is one tab stop: from the third of them, as from any,
 * Tab leaves the group, and so does Shift+Tab. A browser's own Tab does not always. React
 * 19 writes a radio's name again each time it draws one, and Chromium's Tab then goes from
 * the one in focus to the next, and the next, through every one of them; Firefox's
 * Shift+Tab goes to the group's first before it leaves (`ui/radioPick`). Focus coming to a
 * radio has most lists draw it again; `redraw` is what does in one where it does not.
 */
export async function leavesAtOnce(
  page: Page,
  radios: Locator,
  redraw?: () => Promise<void>,
) {
  expect(await radios.count()).toBeGreaterThan(3);
  await expect(radios.and(page.locator(":checked"))).toHaveCount(0);
  // Something to go on to: Firefox keeps the focus on a page's last stop.
  await page.evaluate(() => {
    const after = document.createElement("button");
    after.textContent = "After";
    document.body.append(after);
  });
  for (const key of ["Tab", "Shift+Tab"]) {
    await radios.nth(2).focus();
    await redraw?.();
    await page.keyboard.press(key);
    await expect(radios.and(page.locator(":focus")), key).toHaveCount(0);
  }
  // None of them is left out of the keyboard's reach.
  await expect(radios.and(page.locator("[tabindex]"))).toHaveCount(0);
}

/** A content state as a link carries it: base64url of the URI-encoded JSON. */
export function encodeContentState(json: unknown): string {
  return Buffer.from(encodeURIComponent(JSON.stringify(json)))
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export const book = JSON.parse(
  readFileSync(resolve(FIXTURES, "0009-book-1.json"), "utf8"),
);

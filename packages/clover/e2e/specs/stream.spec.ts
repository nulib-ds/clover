import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { type Locator, type Page, expect, test } from "@playwright/test";

import { serveIIIF } from "./fixtures";
import { ELEMENTS_URL } from "./split-reader";

const COOKBOOK = resolve(__dirname, "../../src/fixtures/iiif-cookbook");

const PLAYLIST = "https://fixtures.test/streams/unloadable/master.m3u8";

/** What the Body says of a recording it could not load, by its kind. */
const NOTE = {
  video: "This video could not be loaded.",
  audio: "This audio could not be loaded.",
};

/**
 * A Cookbook recording as a stream (HLS) whose playlist is `PLAYLIST`: 0003's film, or
 * 0002's sound.
 */
const recording = (kind: keyof typeof NOTE) => {
  const manifest = JSON.parse(
    readFileSync(
      resolve(
        COOKBOOK,
        kind === "video" ? "0003-mvm-video.json" : "0002-mvm-audio.json",
      ),
      "utf8",
    ),
  );
  manifest.id = `https://fixtures.test/stream-unloadable-${kind}.json`;
  Object.assign(manifest.items[0].items[0].items[0].body, {
    id: PLAYLIST,
    format: "application/vnd.apple.mpegurl",
  });
  return manifest;
};

/** Opens a resource in Clover, and gives the part of the page that shows it. */
type Open = (page: Page, id: string) => Promise<Locator>;

/** One of the harness's scenes (`e2e/app/main.tsx`) over the resource, in React. */
const scene =
  (name?: string): Open =>
  async (page, id) => {
    await page.goto(`/?${name ? `scene=${name}&` : ""}content=${id}`);
    return page.locator("main");
  };

/**
 * An element alone over the resource, on the elements' page in place of what it holds,
 * made as the page loads, so a page loaded again makes it again.
 */
const element =
  (tag: string): Open =>
  async (page, id) => {
    await page.addInitScript(
      ([tag, id]) =>
        addEventListener("DOMContentLoaded", () => {
          const part = document.createElement(tag);
          part.setAttribute("iiif-content", id);
          document.querySelector("main")!.replaceChildren(part);
        }),
      [tag, id],
    );
    await page.goto(ELEMENTS_URL);
    return page.locator(tag);
  };

/*
 * Where a recording plays: the Viewer in its Default template, whose Body plays a film on
 * a Canvas and sound on a Timeline, and a Canvas and a Timeline alone, in React and as
 * elements.
 */
const PLACES: {
  where: string;
  kind: keyof typeof NOTE;
  open: Open;
  elements?: boolean;
}[] = [
  { where: "in the Default template", kind: "video", open: scene() },
  { where: "in the Default template", kind: "audio", open: scene() },
  { where: "in a Canvas alone", kind: "video", open: scene("canvas") },
  { where: "in a Timeline alone", kind: "audio", open: scene("timeline") },
  {
    where: "in the Default template of a <clover-viewer>",
    kind: "video",
    open: element("clover-viewer"),
    elements: true,
  },
  {
    where: "in the Default template of a <clover-viewer>",
    kind: "audio",
    open: element("clover-viewer"),
    elements: true,
  },
  {
    where: "in a <clover-canvas> alone",
    kind: "video",
    open: element("clover-canvas"),
    elements: true,
  },
  {
    where: "in a <clover-timeline> alone",
    kind: "audio",
    open: element("clover-timeline"),
    elements: true,
  },
];

/*
 * A stream whose playlist cannot be had: one that answers 404 (or 401 or 403, as access
 * control answers until access is granted), or one that CORS refuses. hls.js plays a
 * stream through Media Source Extensions, so the element fires no `error` of its own,
 * and hls.js gives up, trying no 4xx again. The Body says so in its middle, in a status
 * (WCAG 4.1.3), as it says of a recording the browser cannot load.
 */
const FAILURES = [
  { name: "answers 404", headers: (origin: string) => cors(origin) },
  { name: "is refused by CORS", headers: () => ({}) },
];

for (const { where, kind, open, elements } of PLACES)
  for (const { name, headers } of FAILURES)
    test(`says "${NOTE[kind]}" ${where}, when its stream's playlist ${name}`, async ({
      page,
    }, info) => {
      // The elements are one build, whichever React the harness has.
      test.skip(
        Boolean(elements) && info.project.name === "react19",
        "the elements, checked once",
      );
      await serveIIIF(page);
      await watchMedia(page);
      const resource = recording(kind);
      await page.route(resource.id, async (route) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          headers: cors(await route.request().headerValue("origin")),
          body: JSON.stringify(resource),
        }),
      );
      const asked: string[] = [];
      await page.route(PLAYLIST, async (route) => {
        asked.push(route.request().url());
        await route.fulfill({
          status: 404,
          contentType: "text/plain",
          headers: headers(
            (await route.request().headerValue("origin")) ?? "*",
          ),
          body: "Not found",
        });
      });
      const shown = await open(page, resource.id);

      await expect(
        shown.getByRole("status").filter({ hasText: NOTE[kind] }),
      ).toBeVisible();
      // Asked for once: hls.js gave up on it, where it would try a 5xx or a timeout again.
      expect(asked).toEqual([PLAYLIST]);
      // No media element failed of itself: it is hls.js's failure that the Body tells.
      const media = await page.evaluate(() => {
        const made = (window as unknown as Watched).__media;
        return {
          made: made.length,
          failed: made.filter((each) => each.error).length,
        };
      });
      expect(media.made).toBeGreaterThan(0);
      expect(media.failed).toBe(0);
    });

/*
 * A page that gives Clover a `fetch` of its own (`request.fetch`, the harness's
 * `&fetch=1`) is asked for a stream's playlist through it, as for everything else Clover
 * fetches: hls.js asks by a loader of Clover's then, where its own asks by
 * XMLHttpRequest, which no `fetch` of a page's sees. One that cannot be had is said as
 * ever, and asked for once.
 */
for (const { where, kind, name } of [
  { where: "in the Default template", kind: "video", name: undefined },
  { where: "in a Timeline alone", kind: "audio", name: "timeline" },
] as const)
  test(`asks for a stream's playlist through a fetch of the page's own ${where}, and says "${NOTE[kind]}" when it answers 404`, async ({
    page,
  }) => {
    await serveIIIF(page);
    await watchMedia(page);
    const resource = recording(kind);
    await page.route(resource.id, async (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: cors(await route.request().headerValue("origin")),
        body: JSON.stringify(resource),
      }),
    );
    const asked: string[] = [];
    await page.route(PLAYLIST, async (route) => {
      asked.push(route.request().resourceType());
      await route.fulfill({
        status: 404,
        contentType: "text/plain",
        headers: cors(await route.request().headerValue("origin")),
        body: "Not found",
      });
    });
    await page.goto(
      `/?fetch=1&${name ? `scene=${name}&` : ""}content=${resource.id}`,
    );

    await expect(
      page.locator("main").getByRole("status").filter({ hasText: NOTE[kind] }),
    ).toBeVisible();
    // Once, by `fetch`: hls.js's own loader would have asked by XMLHttpRequest.
    expect(asked).toEqual(["fetch"]);
    expect(
      await page.evaluate(
        () => (window as unknown as { __asked: string[] }).__asked,
      ),
    ).toContain(PLAYLIST);
  });

/** The media elements a page has made, as `watchMedia` keeps them. */
type Watched = { __media: HTMLMediaElement[] };

/**
 * Keeps each media element the page makes on `window.__media`, in the page or out of it
 * (a Timeline keeps its sound out of the page), and every one muted, as every playback in
 * these tests is.
 */
async function watchMedia(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(HTMLMediaElement.prototype, "muted", {
      get: () => true,
      set: () => undefined,
      configurable: true,
    });
    const made: HTMLMediaElement[] = [];
    const create = Document.prototype.createElement;
    Document.prototype.createElement = function (
      this: Document,
      ...args: Parameters<Document["createElement"]>
    ) {
      const element = create.apply(this, args);
      if (element instanceof HTMLMediaElement) made.push(element);
      return element;
    } as Document["createElement"];
    Object.assign(window, { __media: made });
  });
}

/** The harness's own origin, with credentials, as `serveIIIF` answers. */
function cors(origin?: string | null) {
  return {
    "Access-Control-Allow-Origin": origin ?? "*",
    "Access-Control-Allow-Credentials": "true",
  };
}

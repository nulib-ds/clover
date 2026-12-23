import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { type Page, expect, test } from "@playwright/test";

import { CANVAS, manifest, SEARCH_V2 } from "../../src/fixtures/search";
import { layoutOf } from "../split-layouts";
import { serveIIIF } from "./fixtures";
import { ELEMENTS_URL, openLayout } from "./split-reader";

/*
 * Firefox makes a Tab stop of every box that scrolls and has no `tabindex`, whatever it
 * holds, and in many of Clover's nothing on the page showed where the focus was (WCAG
 * 2.4.7; seen 2026-12-22). Each is out of the Tab order now where it holds stops of its own
 * (`ui/noTabStop`), or a stop on purpose, named and ringed, where it may hold words alone.
 */
const PAGES = "https://fixtures.test/generated/8.json";
const MANY = "https://fixtures.test/generated/20.json";
const CATALOG =
  "https://clover.iiif.library.northwestern.edu/mocks/paged/manifest.json";

/** `markup` alone on the elements' page. */
const elements = async (page: Page, markup: string) => {
  await page.addInitScript(
    (html) =>
      addEventListener("DOMContentLoaded", () => {
        document.querySelector("main")!.innerHTML = html;
      }),
    markup,
  );
  await page.goto(ELEMENTS_URL);
};

/** WebKit's Tab stops at fields alone, as Safari's does; with Option it stops at all. */
const tabKey = (browserName: string) =>
  browserName === "webkit" ? "Alt+Tab" : "Tab";

/**
 * Tab from where focus is to the page's end: each stop nobody asked for, a box that takes
 * focus only because it scrolls, by its class.
 */
const straysOf = async (page: Page, browserName: string) => {
  const strays: string[] = [];
  let stops = 0;
  for (; stops < 60; stops++) {
    await page.keyboard.press(tabKey(browserName));
    const stop = await page.evaluate(() => {
      const element = document.activeElement as HTMLElement | null;
      const seen = window as unknown as { __last?: Element | null };
      // The end: focus on the document, or kept on the last stop, as Firefox keeps it.
      if (!element || element === document.body || element === seen.__last)
        return null;
      seen.__last = element;
      return {
        name: `${element.localName}.${element.className}`,
        asked: element.matches(
          "a[href], button, input, select, textarea, summary, iframe, [tabindex]",
        ),
      };
    });
    if (!stop) break;
    if (!stop.asked) strays.push(stop.name);
  }
  // It went somewhere, and came to the end.
  expect(stops).toBeGreaterThan(2);
  expect(stops).toBeLessThan(60);
  return strays;
};

for (const how of ["react", "element"] as const) {
  test(`Tab makes no stop of Document's thumbnails or its column (${how})`, async ({
    page,
    browserName,
    isMobile,
  }) => {
    test.skip(isMobile, "a keyboard's");
    await serveIIIF(page);
    if (how === "react") await page.goto(`/?scene=document&content=${PAGES}`);
    else
      await elements(
        page,
        `<clover-viewer template="document" iiif-content="${PAGES}"></clover-viewer>`,
      );
    await expect(
      page.locator(".clover-template-document-live figure"),
    ).toHaveAttribute("data-status", "ready");
    // Both scroll, or this would hold nothing.
    for (const box of ["thumbnails", "column"])
      expect(
        await page
          .locator(`.clover-template-document-${box}`)
          .evaluate((element) => element.scrollHeight - element.clientHeight),
      ).toBeGreaterThan(50);
    expect(await straysOf(page, browserName)).toEqual([]);
  });

  test(`Tab makes no stop of the strip under the Gallery's opened picture (${how})`, async ({
    page,
    browserName,
    isMobile,
  }) => {
    test.skip(isMobile, "a keyboard's");
    await serveIIIF(page);
    if (how === "react") await page.goto(`/?scene=gallery&content=${MANY}`);
    else
      await elements(
        page,
        `<clover-viewer template="gallery" iiif-content="${MANY}"></clover-viewer>`,
      );
    await page.getByRole("option").first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.locator("figure.clover-canvas")).toHaveAttribute(
      "data-status",
      "ready",
    );
    expect(
      await dialog
        .locator(".clover-items-viewport")
        .evaluate((element) => element.scrollWidth - element.clientWidth),
    ).toBeGreaterThan(50);
    // The dialog holds the keyboard: once round it, from the view chosen to itself again.
    const strays: string[] = [];
    const first = await page.evaluate(() => {
      (window as any).__first = document.activeElement;
      return document.activeElement?.className;
    });
    expect(first).toContain("clover-items");
    for (let press = 0; press < 40; press++) {
      await page.keyboard.press(tabKey(browserName));
      const stop = await page.evaluate(() => {
        const element = document.activeElement as HTMLElement;
        if (element === (window as any).__first) return null;
        return {
          name: `${element.localName}.${element.className}`,
          asked: element.matches("a[href], button, input, [tabindex]"),
        };
      });
      if (!stop) break;
      if (!stop.asked) strays.push(stop.name);
    }
    expect(strays).toEqual([]);
  });
}

/** `body` served as JSON at `url`. */
const serve = (page: Page, url: string, body: unknown) =>
  page.route(url, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

/** A control's menu, or what else it shows, opened by its key. */
const openBy = async (page: Page, control: string) => {
  const button = page.locator(control).first();
  await expect(button).toBeAttached();
  await button.focus();
  await page.keyboard.press("Enter");
};

/** A window too short for what fills it, filled as where the Fullscreen API is missing. */
const fillShort = async (page: Page) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.addInitScript(() => {
    for (const key of ["fullscreenEnabled", "webkitFullscreenEnabled"])
      Object.defineProperty(Document.prototype, key, { get: () => undefined });
  });
};
const fill = async (page: Page) => {
  await expect(page.locator(".clover-canvas").first()).toHaveAttribute(
    "data-status",
    "ready",
  );
  await openBy(page, '[data-button="fullscreen"], [id^="fullPage-"]');
};

/** 1 to `count`. */
const many = (count: number) => Array.from({ length: count }, (_, n) => n + 1);

const BOOK = "https://fixtures.test/0009-book-1.json";
/** A film with chapters, annotations and a transcript. */
const HESS =
  "https://clover.iiif.library.northwestern.edu/mocks/rudolf-hess-nuremberg/manifest.json";

/**
 * Every other box in Clover that scrolls and holds stops of its own, each as it is when it
 * scrolls: what it is, its selector, and how to come to it.
 */
const BOXES: [name: string, box: string, open: (page: Page) => unknown][] = [
  [
    "a menu of the Canvas's",
    ".clover-canvas-transport-frames > .clover-canvas-menu",
    async (page) => {
      await page.setViewportSize({ width: 320, height: 180 });
      await serve(
        page,
        "https://fixtures.test/muybridge.json",
        readFileSync(
          resolve(
            __dirname,
            "../../src/fixtures/muybridge-626-annie-g-galloping.json",
          ),
          "utf8",
        ),
      );
      await page.goto("/?content=https://fixtures.test/muybridge.json");
      await openBy(page, ".clover-canvas-placeholder-toggle");
      await openBy(page, ".clover-canvas-transport-frames > button");
    },
  ],
  [
    "More's row of controls",
    ".clover-canvas-more-list",
    async (page) => {
      await page.setViewportSize({ width: 240, height: 600 });
      await page.goto("/?content=https://fixtures.test/0033-choice.json");
      await openBy(page, ".clover-canvas-more button[aria-expanded]");
    },
  ],
  [
    "a recording's menu",
    ".clover-canvas-transport-options",
    async (page) => {
      await page.setViewportSize({ width: 320, height: 180 });
      await page.goto(
        "/?content=https://fixtures.test/0074-multiple-language-captions.json",
      );
      await openBy(page, ".clover-canvas-transport-menu > button");
    },
  ],
  [
    "the pager's list",
    ".clover-pager-list",
    async (page) => {
      await serve(page, "https://fixtures.test/shelf.json", {
        "@context": "http://iiif.io/api/presentation/3/context.json",
        id: "https://fixtures.test/shelf.json",
        type: "Collection",
        label: { en: ["A shelf"] },
        items: many(20).map((n) => ({
          id: `https://fixtures.test/generated/${n}.json`,
          type: "Manifest",
          label: { en: [`Volume ${n}`] },
        })),
      });
      await page.goto("/?content=https://fixtures.test/shelf.json");
      await openBy(page, ".clover-pager-count > button");
    },
  ],
  [
    "the tabs' row",
    ".clover-sections-list",
    async (page) => {
      await page.setViewportSize({ width: 640, height: 700 });
      await page.goto(`/?panel=tabs&content=${HESS}`);
    },
  ],
  [
    "Search's results",
    ".clover-content-search-results",
    async (page) => {
      await serve(
        page,
        "https://search.test/book.json",
        manifest([{ id: SEARCH_V2, type: "SearchService2" }]),
      );
      await serve(page, `${SEARCH_V2}**`, {
        "@context": "http://iiif.io/api/search/2/context.json",
        id: `${SEARCH_V2}?q=bird`,
        type: "AnnotationPage",
        items: many(40).map((n) => ({
          id: `https://example.org/hit/${n}`,
          type: "Annotation",
          motivation: "highlighting",
          target: `${CANVAS(1)}#xywh=100,${n * 20},250,20`,
        })),
      });
      await page.goto("/?content=https://search.test/book.json&panel=tabs");
      await page.getByRole("tab", { name: "Search" }).click();
      const field = page.getByRole("searchbox");
      await field.fill("bird");
      await field.press("Enter");
    },
  ],
  [
    "a Transcript's cues",
    ".clover-transcript-scroll",
    async (page) => {
      await page.goto(`/?panel=tabs&content=${HESS}`);
      await page.getByRole("tab", { name: "Transcript" }).click();
    },
  ],
  [
    "a Root in full screen",
    ".clover-root",
    async (page) => {
      await fillShort(page);
      await page.goto(`/?content=${BOOK}`);
      await fill(page);
    },
  ],
  [
    "a <clover-root> in full screen",
    "clover-root",
    async (page) => {
      await fillShort(page);
      await elements(
        page,
        `<clover-root iiif-content="${BOOK}">
          <clover-body style="height: 20rem"></clover-body>
          <clover-items></clover-items>
        </clover-root>`,
      );
      await fill(page);
    },
  ],
  [
    "the Gallery's opened picture",
    ".clover-template-lightbox-content",
    async (page) => {
      await page.setViewportSize({ width: 844, height: 300 });
      await page.goto(`/?scene=gallery&content=${BOOK}`);
      await page.getByRole("option").first().click();
    },
  ],
  [
    "the Gallery's grid, at a height",
    ".clover-items",
    (page) =>
      elements(
        page,
        `<clover-viewer template="gallery" height="20rem" iiif-content="${MANY}"></clover-viewer>`,
      ),
  ],
  [
    "Default's panel, where it is short",
    ".clover-template-panel",
    async (page) => {
      await page.goto(`/?content=${HESS}`);
      await page.addStyleTag({
        content: ".clover-template-panel { max-height: 6rem }",
      });
    },
  ],
];

for (const [name, box, open] of BOXES)
  test(`${name} is no Tab stop for scrolling`, async ({ page, isMobile }) => {
    test.skip(isMobile, "a keyboard's");
    await serveIIIF(page);
    await open(page);
    await expect
      .poll(() =>
        page.locator(box).evaluateAll((all) =>
          all.map((element) => ({
            scrolls:
              element.scrollHeight - element.clientHeight > 1 ||
              element.scrollWidth - element.clientWidth > 1,
            tabindex: element.getAttribute("tabindex"),
          })),
        ),
      )
      .toContainEqual({ scrolls: true, tabindex: "-1" });
    // Nor is any other box on the page a stop that nobody asked for.
    expect(
      await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>("body *")]
          .filter((element) => {
            const style = getComputedStyle(element);
            const scrolls = (overflow: string, room: number) =>
              /auto|scroll/.test(overflow) && room > 0;
            return (
              !element.hasAttribute("tabindex") &&
              style.visibility === "visible" &&
              element.clientWidth > 0 &&
              (scrolls(
                style.overflowY,
                element.scrollHeight - element.clientHeight,
              ) ||
                scrolls(
                  style.overflowX,
                  element.scrollWidth - element.clientWidth,
                ))
            );
          })
          .map((element) => `${element.localName}.${element.className}`),
      ),
    ).toEqual([]);
  });

for (const how of ["react", "element"] as const) {
  const openDocument = async (page: Page, content: string) => {
    if (how === "react") await page.goto(`/?scene=document&content=${content}`);
    else
      await elements(
        page,
        `<clover-viewer template="document" iiif-content="${content}"></clover-viewer>`,
      );
    await expect(
      page.locator(".clover-template-document-live figure"),
    ).toHaveAttribute("data-status", "ready");
  };

  /*
   * A box's own `tabindex` would have a press on its words focus it, and the next Tab go to
   * its first stop and scroll it back there. It is out of the way as a press lands.
   */
  test(`a press in a box leaves it where it is, Tab goes on from there, and its keys scroll it (${how})`, async ({
    page,
    browserName,
    isMobile,
  }) => {
    test.skip(isMobile, "a keyboard's");
    // A pane over the others: its close button, words, and a button of its own.
    await openLayout(
      page,
      how === "react" ? "react" : "elements",
      layoutOf("two-end"),
      320,
    );
    await openBy(page, '.clover-canvas [aria-controls$="notes"]');
    const box = page.locator('.clover-split-pane[data-float="over"]', {
      has: page.locator(".words"),
    });
    // A layout the page keeps short.
    await page.addStyleTag({ content: ".split-box { height: 7rem }" });
    await expect(box).toHaveAttribute("tabindex", "-1");
    const place = () => box.evaluate((element) => element.scrollTop);
    await box.evaluate((element) => element.scrollTo(0, element.scrollHeight));
    const scrolled = await place();
    expect(scrolled).toBeGreaterThan(10);
    await box.locator("p").click({ position: { x: 40, y: 40 } });
    await expect(box).not.toBeFocused();
    // Out of the Tab order again by then.
    await expect(box).toHaveAttribute("tabindex", "-1");
    await page.keyboard.press(tabKey(browserName));
    await expect(box.locator(".words button")).toBeFocused();
    // Not back at its close button. (Safari sets what takes focus nearer the middle.)
    const rest = await place();
    expect(rest).toBeGreaterThan(scrolled / 2);
    // From what has the focus in it, its keys scroll it. Safari's do while one is held.
    await expect(async () => {
      await page.keyboard.press("ArrowUp", { delay: 200 });
      expect(await place()).toBeLessThan(rest);
    }).toPass();
  });

  test(`Document's open section is a stop while it scrolls, named and ringed (${how})`, async ({
    page,
    browserName,
    isMobile,
  }) => {
    test.skip(isMobile, "a keyboard's");
    await serveIIIF(page);
    const box = page.locator(".clover-template-document-aside-scroll");
    const openAbout = async (content: string) => {
      await openDocument(page, content);
      await openBy(
        page,
        '.clover-template-document-toolbar [data-section="about"]',
      );
      await expect(box.locator(".clover-about")).toBeVisible();
    };
    // All of it shows: nothing to scroll, so no stop.
    await openAbout(BOOK);
    await expect(box).toHaveAttribute("tabindex", "-1");
    await expect(box).not.toHaveAttribute("role");

    // A catalog's record, longer than the aside is tall.
    await openAbout(CATALOG);
    await expect(box).toHaveAttribute("tabindex", "0");
    await page
      .getByRole("button", { name: "Close information panel" })
      .filter({ visible: true })
      .focus();
    await page.keyboard.press(tabKey(browserName));
    await expect(box).toBeFocused();
    await expect(page.getByRole("group", { name: "About" })).toBeFocused();
    await expect(box).toHaveCSS("outline-style", "solid");
    await expect(box).toHaveCSS("outline-width", "2px");
    // Its keys scroll it. Safari's scroll while a key is held.
    await expect(async () => {
      await page.keyboard.press("ArrowDown", { delay: 200 });
      expect(
        await box.evaluate((element) => element.scrollTop),
      ).toBeGreaterThan(0);
    }).toPass();
  });
}

/** The Map over a basemap credited so, its credits shown, on a map too short for them. */
const openCredits = async (page: Page, attribution: string) => {
  await serve(page, "https://fixtures.test/map-style.json", {
    version: 8,
    sources: {
      credited: {
        type: "geojson",
        attribution,
        data: { type: "FeatureCollection", features: [] },
      },
    },
    layers: [
      {
        id: "ground",
        type: "background",
        paint: { "background-color": "#e6e8eb" },
      },
      { id: "credited", type: "circle", source: "credited" },
    ],
  });
  await page.setViewportSize({ width: 420, height: 600 });
  await page.goto(
    "/?scene=map&height=9rem&content=https://fixtures.test/0240-navPlace-on-canvases.json",
  );
  await expect(page.locator(".clover-geomap").first()).toHaveAttribute(
    "data-status",
    "ready",
    { timeout: 30_000 },
  );
  await openBy(page, ".maplibregl-ctrl-attrib-button");
  const words = page.locator(".maplibregl-ctrl-attrib-inner");
  await expect
    .poll(() =>
      words.evaluate((element) => element.scrollHeight - element.clientHeight),
    )
    .toBeGreaterThan(1);
  return words;
};

test("the Map's credits, words alone, are a stop while they scroll, named and ringed", async ({
  page,
  browserName,
  isMobile,
}) => {
  test.skip(isMobile, "a keyboard's");
  await serveIIIF(page);
  const words = await openCredits(
    page,
    "Surveyed, engraved and colored by the makers of the map. ".repeat(12),
  );
  await expect(words).toHaveAttribute("tabindex", "0");
  await page.keyboard.press(tabKey(browserName));
  await expect(words).toBeFocused();
  await expect(page.getByRole("group", { name: "Map credits" })).toBeFocused();
  await expect(words).toHaveCSS("outline-style", "solid");
  await expect(async () => {
    await page.keyboard.press("ArrowDown", { delay: 200 });
    expect(
      await words.evaluate((element) => element.scrollTop),
    ).toBeGreaterThan(0);
  }).toPass();
});

test("the Map's credits with links in them are no stop, their links are", async ({
  page,
  browserName,
  isMobile,
}) => {
  test.skip(isMobile, "a keyboard's");
  await serveIIIF(page);
  const words = await openCredits(
    page,
    '<a href="https://example.org/makers">The makers of the map</a>, surveyed and engraved. '.repeat(
      12,
    ),
  );
  await expect(words).toHaveAttribute("tabindex", "-1");
  await expect(words).not.toHaveAttribute("role");
  await page.keyboard.press(tabKey(browserName));
  await expect(words.getByRole("link").first()).toBeFocused();
});

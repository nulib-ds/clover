import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import {
  type Frame,
  type Locator,
  type Page,
  expect,
  test,
} from "@playwright/test";

import {
  AS_CLAUDE,
  LOCAL,
  LOCAL_BOOK,
  LOCAL_PLACES,
  LOCAL_SECOND,
  LOCAL_VIDEO,
  answered,
  app,
  appFrame,
  displayedWork,
  fixture,
  json,
  open,
  pixelAt,
  sent,
  violations,
} from "./host";
import { webRequestOf } from "../../src/wire";

/*
 * `clover_preview_layout`, from the tool to the frame: the test host asks the ready
 * server as it was built (`dist/mcp/bin.mjs`, over stdio, through `e2e/serve.mjs`), and
 * sends the app its answer as a host does. The server reads a resource with its own
 * requests, so each is one of Clover's fixtures as the test host serves it; what the
 * frame asks for besides (pictures, image services) is answered by routing.
 */

const BOOK_TITLE = "Simple Manifest - Book";
const SECOND_TITLE = "Book with Right-to-Left Viewing Direction";
/** What the app says where a result has nothing it can show. */
const NOTHING = "This result has no IIIF content to show.";

const REGION = [400, 600, 1600, 1200];

/** A basemap of one color: nothing to fetch, nothing to draw but the ground. */
const BASEMAP = "https://tiles.openfreemap.org/styles/liberty";
const GROUND = {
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
const titled = { part: "Label", props: { as: "h2" } };

/** A painting described, its Canvases too, with no summary and no homepage. */
const DESCRIBED = {
  resource: `${LOCAL}/0029-metadata-anywhere.json`,
  parts: [
    titled,
    { part: "Summary" },
    { part: "Homepage" },
    { part: "Body" },
    { part: "Metadata" },
  ],
};

/** What the app last told the conversation is displayed, as the model reads it. */
const toldLast = async (page: Page) => {
  const { context } = await sent(page);
  const last = context.at(-1) as
    | { content?: { type: string; text?: string }[] }
    | undefined;
  return last?.content?.[0]?.text ?? "";
};

/** A record with metadata and a required statement, as Cookbook 0029 gives one. */
const RECORD = `${LOCAL}/0029-metadata-anywhere.json`;
const RECORD_TITLE =
  "John Dee performing an experiment before Queen Elizabeth I.";
/** A layout as a page arranges one: its own elements around the parts, one styled. */
const ARRANGED = {
  resource: RECORD,
  parts: [
    { element: "header", props: { className: "head" }, children: [titled] },
    { part: "Body" },
    {
      element: "aside",
      props: { id: "record", style: { maxWidth: 480, paddingTop: 8 } },
      children: [{ part: "Metadata" }, { part: "RequiredStatement" }],
    },
  ],
};

/**
 * Each Body in the frame, with its image drawn: brought into view first, as a Body
 * below the window waits to be reached before it loads its image.
 */
async function drawn(page: Page, count = 1) {
  const figures = app(page).locator("figure.clover-canvas");
  await expect(figures).toHaveCount(count);
  for (let at = 0; at < count; at++) {
    await figures.nth(at).scrollIntoViewIfNeeded();
    await expect(figures.nth(at)).toHaveAttribute("data-status", "ready");
  }
}

/** Where each element matched lies in the frame, in whole pixels. */
const boxes = async (page: Page, selector: string) =>
  (await appFrame(page)).evaluate(
    (selector) =>
      [...document.querySelectorAll(selector)].map((element) => {
        const { top, bottom, left, right } = element.getBoundingClientRect();
        return {
          top: Math.round(top),
          bottom: Math.round(bottom),
          left: Math.round(left),
          right: Math.round(right),
        };
      }),
    selector,
  );

/** How long one press is given to scroll. */
const SOON = { timeout: 1500 };

/**
 * Presses a key that scrolls until what it brings is `there`: now and then Chromium drops
 * the scroll of one pressed just after focus (1 run in 36; 2027-01-01).
 */
const scrollBy = (page: Page, key: string, there: () => Promise<void>) =>
  expect(async () => {
    await page.keyboard.press(key);
    await there();
  }).toPass();

/** A page of the test host's own, as a person opens the file they saved. */
const EXPORTED = "/exported/index.html";
/** What that page is titled. */
const PAGE_TITLE = "What was shown";

/**
 * A layout as the whole page the server exports of it, opened in a window this wide: what
 * goes wrong on it. Clover's release, which it loads from jsDelivr, is this build.
 */
async function exported(page: Page, layout: unknown, width: number) {
  const title = PAGE_TITLE;
  const result = await page.request.get("/tool.json", {
    params: {
      name: "clover_export_layout",
      arguments: JSON.stringify({ layout, title, formats: ["html"] }),
    },
  });
  const { files } = JSON.parse((await result.json()).content[0].text);
  // The page, with a file of its own for each page of annotations the layout holds.
  const [{ path: first }, ...rest] = files as { path: string }[];
  expect(first).toBe("index.html");
  for (const { path } of rest) expect(path).toMatch(/^annotations.*\.json$/);
  await page.route(`**${EXPORTED}`, (route) =>
    route.fulfill({ contentType: "text/html", body: files[0].content }),
  );
  await page.route(/^https:\/\/cdn\.jsdelivr\.net\//, (route) => {
    const [, path] =
      /\/@nulib\/clover@[^/]+\/(dist\/[\w./-]+)$/.exec(route.request().url()) ??
      [];
    // An open font of the look's: none is needed to see how the page lies.
    if (!path) return route.abort();
    return route.fulfill({
      contentType: path.endsWith(".css") ? "text/css" : "text/javascript",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: readFileSync(resolve(__dirname, "../../..", path)),
    });
  });
  const errors: string[] = [];
  page.on("pageerror", ({ message }) => errors.push(message));
  // Tall enough not to scroll.
  await page.setViewportSize({ width, height: 2000 });
  await page.goto(EXPORTED);
  await expect(page).toHaveTitle(title);
  return errors;
}

/** How far the frame's document runs past the frame's width: nothing, where it fits. */
const overflow = async (page: Page) =>
  (await appFrame(page)).evaluate(
    () => document.documentElement.scrollWidth - innerWidth,
  );

test("presents a resource in the Viewer's Document template, and the app says what loaded", async ({
  page,
}) => {
  await open(page, { preview: { resource: LOCAL_BOOK } });
  const { answer, failed, view } = await answered(page);
  expect(failed).toBe(false);
  expect(answer).toMatchObject({
    ok: true,
    shows: "the Viewer (Document)",
    shown: true,
    resource: { address: LOCAL_BOOK, type: "Manifest", untrusted: true },
  });
  expect(view).toBeDefined();

  const viewer = app(page);
  await expect(viewer.locator(".clover-template-document")).toBeVisible();
  await expect(
    viewer.getByRole("heading", { level: 2, name: BOOK_TITLE }),
  ).toBeVisible();
  await drawn(page);
  await expect(viewer.locator("#status")).toBeEmpty();
  expect(await violations(page)).toEqual([]);

  // The tool answered before the frame had anything: the app tells the conversation.
  await expect
    .poll(() => displayedWork(page))
    .toMatchObject({ type: "Manifest", label: BOOK_TITLE, itemCount: 5 });
});

for (const [template, name] of [
  ["document", "Document"],
  ["gallery", "Gallery"],
] as const) {
  test(`shows the Viewer in the ${name} template`, async ({ page }) => {
    await open(page, {
      preview: { resource: LOCAL_BOOK, layout: { viewer: { template } } },
    });
    expect((await answered(page)).answer).toMatchObject({
      ok: true,
      shows: `the Viewer (${name})`,
      shown: true,
    });
    const viewer = app(page);
    await expect(viewer.locator(`.clover-template-${template}`)).toBeVisible();
    await expect(
      viewer.getByRole("heading", { level: 2, name: BOOK_TITLE }),
    ).toBeVisible();
    expect(await overflow(page)).toBe(0);
    expect(await violations(page)).toEqual([]);
  });
}

test("lays out a layout's parts one under the next, and gives no room to one with nothing to show", async ({
  page,
}) => {
  await open(page, {
    preview: {
      layout: {
        resource: LOCAL_BOOK,
        // The book has no metadata: its part is in the layout, and shows nothing.
        parts: [
          titled,
          { part: "Body" },
          { part: "Metadata" },
          { part: "Items" },
        ],
      },
    },
  });
  expect((await answered(page)).answer).toMatchObject({
    ok: true,
    shown: true,
  });
  const viewer = app(page);
  await expect(
    viewer.getByRole("heading", { level: 2, name: BOOK_TITLE }),
  ).toBeVisible();
  await drawn(page);
  await expect(viewer.getByRole("listbox", { name: "Items" })).toBeVisible();
  await expect(viewer.locator("clover-metadata")).toBeHidden();

  // The title, the Body and, past the part with nothing to show, Items, all to one edge,
  // in the frame: each a region from the next (`l`, 26 pixels; `docs/lib/compose/space.ts`),
  // and one space between two, the hidden part's own with it.
  const [title, body, items] = await boxes(
    page,
    "clover-label > *, clover-body, clover-items",
  );
  expect(body.top - title.bottom).toBe(26);
  expect(items.top - body.bottom).toBe(26);
  expect([body.left, items.left]).toEqual([title.left, title.left]);
  expect(title.left).toBeGreaterThan(0);
  expect(await overflow(page)).toBe(0);
  expect(await violations(page)).toEqual([]);
});

/*
 * A story asked for in three paragraphs was one block (2026-12-22): the page takes off the
 * browser's margins, and a value given as HTML had no others.
 */
test("sets the paragraphs of one text apart, however they are given", async ({
  page,
}) => {
  const value = (value: string, format?: string) => ({
    part: "Value",
    props: { as: "div", value, ...(format && { format }) },
  });
  await open(page, {
    preview: {
      layout: {
        resource: LOCAL_BOOK,
        parts: [
          titled,
          { part: "Body" },
          value(
            "<p>Look for the boats.</p><p>Then the mountain.</p>",
            "text/html",
          ),
          value("Look for the boats.\n\nThen the mountain.", "text/markdown"),
          { part: "Value", props: { as: "p", value: "Look for the boats." } },
          { part: "Value", props: { as: "p", value: "Then the mountain." } },
        ],
      },
    },
  });
  await drawn(page);
  const told = await boxes(page, "clover-value p");
  expect(told).toHaveLength(6);
  // As far apart in one value as from one value to the next (`s`, 10 pixels, each edge
  // rounded).
  for (const first of [0, 2, 4])
    expect(
      Math.abs(told[first + 1].top - told[first].bottom - 10),
    ).toBeLessThanOrEqual(1);
});

/*
 * The page takes off the browser's margins, never those Clover gives its own words: its
 * rule was in a layer that came after Clover's, and won (2026-12-21).
 */
test("keeps the space Clover leaves under a Canvas's label, in its information", async ({
  page,
}) => {
  await open(page, { preview: { layout: DESCRIBED } });
  await drawn(page);
  const viewer = app(page);
  await viewer.getByRole("button", { name: "About" }).click();
  const label = viewer.locator(".clover-canvas-caption-label");
  await expect(label).toHaveText("Painting under natural light");
  // `--clover-space-s`, as the caption's styles have it.
  expect(
    await label.evaluate((element) =>
      Math.round(parseFloat(getComputedStyle(element).marginBlockEnd)),
    ),
  ).toBe(10);
});

/*
 * A screen reader says a status message of a region that was in the accessibility tree
 * before it (WCAG 4.1.3). The page hid the Root's while it was empty, with the parts that
 * have nothing to show, so the first move could go unsaid (2026-12-21).
 */
test("says where a move leads in a region that was there before it", async ({
  page,
}) => {
  await open(page, {
    preview: {
      layout: {
        resource: LOCAL_BOOK,
        parts: [
          titled,
          { part: "Body" },
          { part: "Items", props: { layout: "pager" } },
        ],
      },
    },
  });
  await drawn(page);
  const viewer = app(page);
  const said = viewer.locator("clover-root > [role='status']");
  await expect(said).toBeEmpty();
  await expect(said).toHaveCSS("display", "block");
  // Out of sight, it takes no room: the last part ends where the Root does.
  const [root, last] = await boxes(page, "clover-root, clover-items");
  expect(root.bottom).toBe(last.bottom);
  await viewer.getByRole("button", { name: "Next" }).click();
  await expect(said).toHaveText("Frontispiece, Item 2 of 3");
});

test.describe("a layout's own elements", () => {
  test("are built around its parts, with the style the layout gives one", async ({
    page,
  }) => {
    await open(page, { preview: { layout: ARRANGED } });
    expect((await answered(page)).answer).toMatchObject({
      ok: true,
      shown: true,
    });
    const viewer = app(page);
    await expect(
      viewer
        .locator("header.head")
        .getByRole("heading", { level: 2, name: RECORD_TITLE }),
    ).toBeVisible();
    await drawn(page);
    const record = viewer.locator("aside#record");
    await expect(record.locator("clover-metadata")).toContainText("Creator");
    await expect(record.locator("clover-required-statement")).toContainText(
      "Wellcome Collection",
    );
    // Its style, a property at a time, as CSS writes each, then what spaces it.
    expect(
      await record.evaluate((aside: HTMLElement) => ({
        written: aside.getAttribute("style"),
        widest: getComputedStyle(aside).maxWidth,
        above: getComputedStyle(aside).paddingTop,
      })),
    ).toEqual({
      written:
        "max-width: 480px; padding-top: 8px; display: flex; flex-direction: column;",
      widest: "480px",
      above: "8px",
    });

    // The header, the Body and the aside are regions, `l` apart. The aside has a space of
    // its own, so what is in it is as it says: a record's facts, parted as rows are.
    const [head, body, aside] = await boxes(
      page,
      "header.head, clover-body, aside#record",
    );
    expect(body.top - head.bottom).toBe(26);
    expect(aside.top - body.bottom).toBe(26);
    expect(aside.right - aside.left).toBe(480);
    const [metadata, statement] = await boxes(
      page,
      "clover-metadata, clover-required-statement",
    );
    expect(statement.top - metadata.bottom).toBe(0);
    expect(await overflow(page)).toBe(0);
    expect(await violations(page)).toEqual([]);
  });

  test("are as wide as a layout held to a width and centered says", async ({
    page,
  }) => {
    // As a museum's label is asked for: one work in the middle, its words under it. In a
    // column, what has `auto` margins at its sides is only as wide as its words.
    const held = { maxWidth: 480, margin: "0 auto" };
    await open(page, {
      preview: {
        layout: {
          resource: RECORD,
          root: { style: held },
          parts: [
            titled,
            { part: "Body" },
            {
              element: "section",
              props: { style: { ...held, maxWidth: 320 } },
              children: [{ part: "RequiredStatement" }],
            },
          ],
        },
      },
    });
    await drawn(page);
    const [root, body, section] = await boxes(
      page,
      "clover-root, clover-body, clover-root > section, clover-root > div > section",
    );
    const width = await (
      await appFrame(page)
    ).evaluate(() => document.documentElement.clientWidth);
    expect(root.right - root.left).toBe(480);
    expect(Math.abs(root.left - (width - root.right))).toBeLessThanOrEqual(1);
    expect([body.left, body.right]).toEqual([root.left, root.right]);
    expect(section.right - section.left).toBe(320);
  });

  test("open what a ReadMore cuts short, and cut it again, by keyboard", async ({
    page,
  }) => {
    // Cut in its own `style`, as the tool says to write it: a layout has no other CSS.
    const props = { style: { maxHeight: "6em", overflow: "hidden" } };
    const several = [{ part: "Metadata" }, { part: "RequiredStatement" }];
    const readMore = (child: object) => ({
      part: "ReadMore",
      children: [child],
    });
    await open(page, {
      preview: {
        layout: {
          resource: RECORD,
          parts: [
            titled,
            readMore({ element: "div", props, children: several }),
            // By itself, and shown only once the Manifest is in.
            readMore({ part: "Metadata", props }),
          ],
        },
      },
    });
    const boxes = app(page).locator("clover-read-more");
    await expect(boxes).toHaveCount(2);
    for (const box of await boxes.all()) {
      const text = box.locator("> :first-child");
      const shown = () =>
        text.evaluate((node) => ({
          height: node.clientHeight,
          cut: node.scrollHeight > node.clientHeight + 1,
        }));
      const more = box.getByRole("button", { name: "Read more" });
      const less = box.getByRole("button", { name: "Read less" });
      await expect(more).toHaveAttribute("aria-expanded", "false");
      const before = await shown();
      expect(before.cut).toBe(true);
      await more.focus();
      await page.keyboard.press("Enter");
      await expect(less).toBeFocused();
      await expect(less).toHaveAttribute("aria-expanded", "true");
      expect((await shown()).cut).toBe(false);
      expect(await violations(page)).toEqual([]);
      await page.keyboard.press("Enter");
      await expect(more).toBeFocused();
      expect(await shown()).toEqual(before);
    }
    expect((await answered(page)).answer).toMatchObject({ ok: true });
  });

  test("keep within a frame 320 pixels wide", async ({ page }) => {
    await open(page, { preview: { layout: ARRANGED }, width: 320 });
    await drawn(page);
    const [body, aside] = await boxes(page, "clover-body, aside#record");
    expect(aside.left).toBe(body.left);
    expect(aside.right).toBeLessThanOrEqual(body.right);
    expect(await overflow(page)).toBe(0);
  });
});

test.describe("parts with no Root around them", () => {
  test("each load what they name, where the host lets the page load nothing itself", async ({
    page,
  }) => {
    // Two works, each a Canvas of its own, as a comparison written by hand has them.
    const canvas = (iiifContent: string, label: string) => ({
      element: "section",
      children: [{ part: "Canvas", props: { iiifContent, label } }],
    });
    await open(page, {
      preview: {
        layout: {
          root: false,
          parts: [
            canvas(LOCAL_BOOK, "The first book"),
            canvas(LOCAL_SECOND, "The second book"),
          ],
        },
      },
      ...AS_CLAUDE,
    });
    const { answer } = await answered(page);
    expect(answer).toMatchObject({ ok: true, shown: true });
    // Each names its own, so there is no sample to say it is shown over.
    expect(JSON.stringify(answer.notes)).not.toContain("sample");
    const viewer = app(page);
    const figures = viewer.locator("figure.clover-canvas");
    await expect(figures).toHaveCount(2);
    for (const figure of await figures.all()) {
      await figure.scrollIntoViewIfNeeded();
      await expect(figure).toHaveAttribute("data-status", "ready", {
        timeout: 30_000,
      });
    }
    await expect(viewer.locator("#status")).not.toContainText("could not");
  });

  test("start level in a grid of the layout's own, as a template's would, their titles in the color asked for", async ({
    page,
  }) => {
    // As a model wrote two photographs for a slide (2026-12-22): a title, a Canvas and two
    // facts each, in a grid with nothing said of its spaces.
    const work = (iiifContent: string, label: string) => ({
      element: "section",
      children: [
        { part: "Label", props: { as: "h2", label } },
        { part: "Canvas", props: { iiifContent, label } },
        {
          part: "Metadata",
          props: {
            value: [{ label: { en: ["Date"] }, value: { en: ["1904"] } }],
          },
        },
      ],
    });
    const long =
      "A second book, whose title runs on to more lines than the first one's in half of the frame";
    await open(page, {
      preview: {
        layout: {
          root: false,
          styling: { accent: "#1b5e3f" },
          parts: [
            {
              element: "div",
              props: {
                style: { display: "grid", gridTemplateColumns: "1fr 1fr" },
              },
              children: [work(LOCAL_BOOK, "A book"), work(LOCAL_SECOND, long)],
            },
          ],
        },
      },
    });
    expect((await answered(page)).answer).toMatchObject({ ok: true });
    const viewer = app(page);
    await expect(viewer.locator("figure.clover-canvas")).toHaveCount(2);
    const titles = await boxes(page, "main h2");
    const views = await boxes(page, "figure.clover-canvas");
    const facts = await boxes(page, "main dl");
    const words = await viewer.locator("main h2").evaluateAll((all) =>
      all.map((title) => {
        const range = document.createRange();
        range.selectNodeContents(title);
        return range.getBoundingClientRect().height;
      }),
    );
    expect(words[1]).toBeGreaterThan(words[0] * 2);
    expect(views[1].top).toBe(views[0].top);
    expect(facts[1].top).toBe(facts[0].top);
    // The works are farther from each other than each is from its own words.
    const apart = views[1].left - views[0].right;
    expect(apart).toBe(42);
    expect(views[1].top - titles[1].bottom).toBeLessThan(apart);
    expect(facts[0].top - views[0].bottom).toBeLessThan(apart);
    // A color with no ground or text of a site's own is the titles' too.
    for (const name of ["A book", long])
      await expect(
        viewer.getByRole("heading", { name, exact: true }),
      ).toHaveCSS("color", "rgb(27, 94, 63)");
    expect(await overflow(page)).toBe(0);
    expect(await violations(page)).toEqual([]);
  });

  test("ask the server for a Map's georeferences and its basemap, there too", async ({
    page,
  }) => {
    await open(page, {
      preview: {
        layout: {
          resource: LOCAL_PLACES,
          root: false,
          parts: [{ part: "Map" }],
        },
      },
      ...AS_CLAUDE,
    });
    await expect(app(page).locator(".clover-geomap")).toBeVisible();
    // Each asked by the page first, which the host refuses, then of the server. What the
    // server reads of the web for it is no test's to answer, so its map is not waited for.
    const asked = async () =>
      (await sent(page)).reads.map((uri) => webRequestOf(uri)?.address);
    await expect.poll(asked).toContain(LOCAL_PLACES);
    await expect.poll(asked).toContain(BASEMAP);
  });

  test("tell the conversation what each shows, and the page where one shows nothing", async ({
    page,
  }) => {
    // A book has no time to play, which a Timeline says in its place; Items that cannot
    // load say nothing, so the page does.
    const GONE = `${LOCAL}/none-at-this-address.json`;
    await open(page, {
      preview: {
        layout: {
          root: false,
          parts: [
            { part: "Timeline", props: { iiifContent: LOCAL_BOOK } },
            { part: "Items", props: { iiifContent: GONE } },
          ],
        },
      },
    });
    const viewer = app(page);
    await expect(
      viewer.locator("clover-timeline [data-status]").first(),
    ).toHaveAttribute("data-status", "error");
    await expect(viewer.locator("#status")).toContainText(
      "These items could not be loaded.",
    );
    await expect
      .poll(() => toldLast(page))
      .toContain("could not show 2 of the 2 resources");
  });
});

test("says what it has to say over a layout where the layout starts", async ({
  page,
}) => {
  await open(page, {
    preview: {
      layout: { resource: LOCAL_VIDEO, parts: [titled, { part: "Body" }] },
    },
    ...AS_CLAUDE,
  });
  const status = app(page).locator("#status");
  await expect(status).toHaveText(
    "The video was loaded through the viewer's server.",
  );
  const starts = await (
    await appFrame(page)
  ).evaluate(() =>
    ["#status", "clover-label > *"].map((selector) => {
      const range = document.createRange();
      range.selectNodeContents(document.querySelector(selector)!);
      return Math.round(range.getBoundingClientRect().left);
    }),
  );
  expect(Math.abs(starts[0] - starts[1])).toBeLessThanOrEqual(1);
});

test.describe("resources side by side", () => {
  const preview = {
    layout: {
      resources: [LOCAL_BOOK, LOCAL_SECOND],
      parts: [titled, { part: "Body" }],
    },
  };

  test("are each in a Root of its own, under its title", async ({ page }) => {
    await open(page, { preview });
    expect((await answered(page)).answer).toMatchObject({
      ok: true,
      shown: true,
    });
    const viewer = app(page);
    for (const name of [BOOK_TITLE, SECOND_TITLE]) {
      await expect(
        viewer.getByRole("heading", { level: 2, name }),
      ).toBeVisible();
    }
    await drawn(page, 2);
    const [first, second] = await boxes(page, "clover-root");
    expect(second.top).toBe(first.top);
    // Farther from each other than from their own words.
    expect(second.left - first.right).toBe(42);
    // Each view starts where the other does, however many lines the titles over them take,
    // the space under a title the same as over any view (`subgrid`).
    const over = await boxes(page, "clover-root h2");
    const views = await boxes(page, "clover-root clover-body");
    expect(views[1].top).toBe(views[0].top);
    const under = views[0].top - Math.max(...over.map(({ bottom }) => bottom));
    // Each edge is rounded, so the two together are a pixel off at the most.
    expect(Math.abs(under - 26)).toBeLessThanOrEqual(1);
    expect(await overflow(page)).toBe(0);
  });

  test("have a title over them, and a line about each under its picture", async ({
    page,
  }) => {
    const title = "Two books, opened from either side";
    const context = [
      "Read from the left: here for how its first page faces you.",
      "Read from the right: the same first page, on the other side.",
    ];
    await open(page, {
      preview: { resources: [LOCAL_BOOK, LOCAL_SECOND], title, context },
      width: 1200,
    });
    expect((await answered(page)).answer).toMatchObject({
      ok: true,
      shown: true,
    });
    const viewer = app(page);
    await expect(
      viewer.getByRole("heading", { level: 2, name: title }),
    ).toBeVisible();
    // Each work's own title is under it in the outline (WCAG 1.3.1).
    for (const name of [BOOK_TITLE, SECOND_TITLE])
      await expect(
        viewer.getByRole("heading", { level: 3, name }),
      ).toBeVisible();
    await drawn(page, 2);
    for (const [at, line] of context.entries()) {
      const words = (await viewer.getByText(line).boundingBox())!;
      const view = (await viewer.locator("clover-body").nth(at).boundingBox())!;
      expect(words.y).toBeGreaterThanOrEqual(view.y + view.height);
      expect(words.x).toBeGreaterThanOrEqual(view.x - 1);
      expect(words.x).toBeLessThan(view.x + view.width);
    }
    // As many columns as works: the title is across them all, and none is left empty.
    const [grid] = await boxes(page, ":has(> [data-number])");
    const [first, second] = await boxes(page, "[data-number]");
    expect(first.left).toBe(grid.left);
    expect(grid.right - second.right).toBeLessThanOrEqual(1);
    expect(await overflow(page)).toBe(0);
    expect(await violations(page)).toEqual([]);
  });

  test("are one under the other in a frame 320 pixels wide", async ({
    page,
  }) => {
    await open(page, { preview, width: 320 });
    await drawn(page, 2);
    const [first, second] = await boxes(page, "clover-root");
    expect(second.left).toBe(first.left);
    expect(second.top).toBeGreaterThan(first.bottom);
    expect(await overflow(page)).toBe(0);
  });
});

test.describe("a resource made in the conversation, as JSON", () => {
  /** The book, reshaped: three of its pages, under a title the conversation gave it. */
  const MADE_TITLE = "Three pages, chosen";
  const made = () => {
    const book = JSON.parse(
      readFileSync(
        resolve(
          __dirname,
          "../../../src/fixtures/iiif-cookbook/0009-book-1.json",
        ),
        "utf8",
      ),
    );
    // Reshaped: three of the book's pages, each a view of its own (`individuals`), where
    // the book's `paged` would pair them.
    return {
      ...book,
      id: "https://iiif.example.org/made/manifest",
      label: { en: [MADE_TITLE] },
      behavior: ["individuals"],
      items: book.items.slice(1, 4),
    };
  };

  test("is shown as it was made, opened at a place, with nothing read for it", async ({
    page,
  }) => {
    await open(page, {
      preview: { resource: made(), at: { canvas: 2, region: REGION } },
    });
    const { answer, failed } = await answered(page);
    expect(failed).toBe(false);
    expect(answer).toMatchObject({
      ok: true,
      shown: true,
      resource: { type: "Manifest", untrusted: true },
      opensAt: { canvas: 2, region: REGION },
    });
    expect(answer.resource).not.toHaveProperty("address");

    const viewer = app(page);
    await expect(
      viewer.getByRole("heading", { level: 2, name: MADE_TITLE }),
    ).toBeVisible();
    await drawn(page);
    // Its second page, where its own start says to begin.
    await expect(
      viewer
        .getByRole("listbox", { name: "Items" })
        .getByRole("option", { selected: true }),
    ).toContainText("Title page");
    await expect(
      viewer.getByRole("listbox", { name: "Items" }).getByRole("option"),
    ).toHaveCount(3);
    // The app knows it as it was given: nothing answered for it.
    await expect
      .poll(() => displayedWork(page))
      .toMatchObject({ type: "Manifest", label: MADE_TITLE, itemCount: 3 });
    expect(await violations(page)).toEqual([]);
  });

  test("opens each of its annotations at its region, on its own Canvas", async ({
    page,
  }) => {
    /*
     * A Manifest as a person makes one for a gallery (#488), at an address that
     * answers nothing: Canvases, each with commenting annotations on regions of it,
     * embedded, an annotation's title on its first line. Here three of the book's
     * pages, each region under a third of its page either way, less than it fills of
     * the Body once brought into view (below).
     */
    const at = "https://gallery.invalid/iiif/details";
    const title = "Details of a book";
    const book = fixture("0009-book-1");
    const pages = [
      {
        canvas: book.items[1],
        label: "Frontispiece",
        annotations: [
          ["The engraved border", [150, 200, 900, 1200]],
          ["The figure at its middle", [1100, 1700, 900, 1300]],
        ],
      },
      {
        canvas: book.items[2],
        label: "Title page",
        annotations: [
          ["The title's capitals", [1150, 800, 900, 500]],
          ["The printer's mark", [1200, 3000, 800, 900]],
        ],
      },
      {
        canvas: book.items[4],
        label: "Bookplate",
        annotations: [
          ["The crest", [1150, 900, 900, 1200]],
          ["The owner's name", [1100, 2600, 950, 600]],
        ],
      },
    ] as const;
    const gallery = {
      "@context": "http://iiif.io/api/presentation/3/context.json",
      id: `${at}/manifest.json`,
      type: "Manifest",
      label: { en: [title] },
      behavior: ["individuals"],
      items: pages.map(({ canvas, annotations }, index) => {
        const id = `${at}/canvas/${index + 1}`;
        const [painted] = canvas.items;
        return {
          ...canvas,
          id,
          items: [
            {
              ...painted,
              id: `${id}/painting`,
              items: [{ ...painted.items[0], id: `${id}/image`, target: id }],
            },
          ],
          annotations: [
            {
              id: `${id}/annotations`,
              type: "AnnotationPage",
              items: annotations.map(([words, region], n) => ({
                id: `${id}/annotation/${n + 1}`,
                type: "Annotation",
                motivation: "commenting",
                body: {
                  type: "TextualBody",
                  format: "text/plain",
                  language: "en",
                  value: `${words}\nWhat the annotation says of it.`,
                },
                target: `${id}#xywh=${region.join(",")}`,
              })),
            },
          ],
        };
      }),
    };

    await open(page, { preview: { resource: gallery } });
    const { answer, failed } = await answered(page);
    expect(failed).toBe(false);
    // Presented in Document, whose aside lists its annotations.
    expect(answer).toMatchObject({
      ok: true,
      shown: true,
      shows: "the Viewer (Document)",
      resource: { type: "Manifest", untrusted: true },
    });
    expect(answer.resource).not.toHaveProperty("address");

    const viewer = app(page);
    await expect(
      viewer.getByRole("heading", { level: 2, name: title }),
    ).toBeVisible();
    await drawn(page);
    const section = viewer.locator(
      ".clover-template-document-section[data-section=annotations]",
    );
    const figure = viewer.locator("figure.clover-canvas");
    const items = viewer.getByRole("listbox", { name: "Items" });
    for (const { label, annotations } of pages)
      for (const [words] of annotations) {
        const entry = viewer.locator(".clover-annotations-entry", {
          hasText: words,
        });
        // The aside, open: where it lies over the page, it goes as one is chosen.
        if ((await section.getAttribute("aria-expanded")) !== "true")
          await section.click();
        // Chosen, the full viewer opens on its page, framed on its region.
        await entry.click();
        await expect(entry).toHaveAttribute("data-selected", "true");
        // Its own Canvas, and its own region on it, picked.
        await expect(
          items.getByRole("option", { selected: true }),
        ).toContainText(label);
        const picked = viewer.locator(
          ".clover-canvas-overlays input[type=radio]:checked",
        );
        // Named by what the annotation says, its title first.
        await expect(picked).toHaveAttribute(
          "aria-label",
          new RegExp(`^${words}\n`),
        );
        // Brought into view: inside the Body, and larger than the whole page shows it.
        await expect
          .poll(async () => {
            const body = (await figure.boundingBox())!;
            const region = (await picked.locator("..").boundingBox())!;
            return (
              region.x >= body.x - 1 &&
              region.y >= body.y - 1 &&
              region.x + region.width <= body.x + body.width + 1 &&
              region.y + region.height <= body.y + body.height + 1 &&
              Math.max(region.width / body.width, region.height / body.height) >
                0.4
            );
          })
          .toBe(true);
      }
    expect(await violations(page)).toEqual([]);
  });

  test("is a Collection of the items found, in the Gallery, each opening in its lightbox", async ({
    page,
  }) => {
    const title = "Two books, found";
    await open(page, {
      preview: {
        resource: {
          "@context": "http://iiif.io/api/presentation/3/context.json",
          id: "https://iiif.example.org/made/collection",
          type: "Collection",
          label: { en: [title] },
          items: [
            { id: LOCAL_BOOK, type: "Manifest", label: { en: [BOOK_TITLE] } },
            {
              id: LOCAL_SECOND,
              type: "Manifest",
              label: { en: [SECOND_TITLE] },
            },
          ],
        },
      },
    });
    const { answer } = await answered(page);
    // A Collection is fitted to what it is, given alone: the Gallery.
    expect(answer).toMatchObject({
      ok: true,
      shows: "the Viewer (Gallery)",
      fitted: { rule: "browse" },
      resource: { type: "Collection", untrusted: true },
    });

    const viewer = app(page);
    // Its title heads the grid, and its members are the cells.
    await expect(
      viewer.getByRole("heading", { level: 2, name: title }),
    ).toBeVisible();
    const cells = viewer.getByRole("option");
    await expect(cells).toHaveCount(2);
    await expect(cells.first()).toContainText(BOOK_TITLE);
    // The grid is what the conversation is told is displayed, never the member the
    // Root opens behind it.
    await expect
      .poll(() => displayedWork(page))
      .toMatchObject({ type: "Collection", label: title });
    expect(await violations(page)).toEqual([]);
    // A cell opens its Manifest in the lightbox: that one, chosen.
    await cells.first().click();
    await drawn(page);
    await expect
      .poll(() => displayedWork(page))
      .toMatchObject({ type: "Manifest", label: BOOK_TITLE });
    // Said last, as the press is: it is the member the Root had open behind the grid too.
    await expect
      .poll(() => toldLast(page))
      .toMatch(/^The user has navigated to this Manifest/);
    expect(await violations(page)).toEqual([]);
    // Closed, the grid again: the Collection, with its member loaded behind it.
    await viewer
      .getByRole("dialog")
      .getByRole("button", { name: "Close", exact: true })
      .click();
    await expect(viewer.getByRole("dialog")).toHaveCount(0);
    await expect
      .poll(() => displayedWork(page))
      .toMatchObject({ type: "Collection", label: title });
  });
});

test("shows each of more than four resources by its own image, where it names no thumbnail", async ({
  page,
}) => {
  // Two works, each at more than one address, as the host serves them.
  const works = [
    LOCAL_BOOK,
    LOCAL_SECOND,
    LOCAL_BOOK,
    LOCAL_SECOND,
    LOCAL_BOOK,
  ];
  await open(page, { preview: { resources: works } });
  const { answer } = await answered(page);
  expect(answer).toMatchObject({
    ok: true,
    shows: "the Viewer (Gallery)",
    fitted: { rule: "browse" },
  });
  const cells = app(page).getByRole("option");
  await expect(cells).toHaveCount(works.length);
  // A picture that has come, in every cell, and none but the small one.
  await expect
    .poll(() =>
      cells
        .locator("img")
        .evaluateAll((images) =>
          (images as HTMLImageElement[]).map((image) => image.naturalWidth),
        ),
    )
    .toEqual(works.map(() => 64));
  // And each is given to the model, for a Collection of its own, which an export shows.
  for (const resource of answer.resources as { thumbnail?: unknown[] }[])
    expect(resource.thumbnail).toHaveLength(1);
  expect(await violations(page)).toEqual([]);
});

test("says a Gallery's item was chosen, pressed the moment the grid appears", async ({
  page,
}) => {
  // Its first Manifest is held until the page is ready to press.
  let answer = () => {};
  const held = new Promise<void>((resolve) => (answer = resolve));
  await open(
    page,
    {
      preview: {
        resource: {
          "@context": "http://iiif.io/api/presentation/3/context.json",
          id: "https://iiif.example.org/made/collection",
          type: "Collection",
          label: { en: ["Two books, found"] },
          items: [
            { id: LOCAL_BOOK, type: "Manifest", label: { en: [BOOK_TITLE] } },
            {
              id: LOCAL_SECOND,
              type: "Manifest",
              label: { en: [SECOND_TITLE] },
            },
          ],
        },
      },
    },
    { [LOCAL_BOOK]: (route) => held.then(() => route.fallback()) },
  );
  await expect(app(page).getByText("Loading…")).toBeVisible();
  // The first cell, whose Manifest the Root has opened behind the grid: pressed as it is
  // drawn, before the viewer has said which Manifest that is.
  await (
    await appFrame(page)
  ).evaluate(() => {
    const observer = new MutationObserver(() => {
      const cell = document.querySelector<HTMLElement>('[role="option"]');
      if (!cell) return;
      observer.disconnect();
      cell.click();
    });
    observer.observe(document, { childList: true, subtree: true });
  });
  answer();
  await expect(app(page).getByRole("dialog")).toBeVisible();
  await expect
    .poll(() => displayedWork(page))
    .toMatchObject({ type: "Manifest", label: BOOK_TITLE });
  expect(await toldLast(page)).toMatch(
    /^The user has navigated to this Manifest/,
  );
});

test("opens the Gallery's lightbox on the host's ground, nothing behind it showing through", async ({
  page,
}) => {
  await open(page, {
    preview: {
      resource: {
        "@context": "http://iiif.io/api/presentation/3/context.json",
        id: "https://iiif.example.org/made/collection",
        type: "Collection",
        label: { en: ["Two books, found"] },
        items: [
          { id: LOCAL_BOOK, type: "Manifest", label: { en: [BOOK_TITLE] } },
          {
            id: LOCAL_SECOND,
            type: "Manifest",
            label: { en: [SECOND_TITLE] },
          },
        ],
      },
    },
    theme: "dark",
  });
  // The host's page on one of the grounds it gives, Claude's dark gray, which Clover's
  // dark palette's own (#111113) is not: the browser's own dark is too near it to tell.
  const GROUND = [38, 38, 36];
  await page.evaluate(() => {
    document.documentElement.style.background = "#262624";
  });
  await answered(page);
  const viewer = app(page);
  await expect(viewer.locator("html")).toHaveAttribute("data-host-ground", "");
  await viewer.getByRole("option").first().click();
  await expect(viewer.getByRole("dialog")).toBeVisible();
  await drawn(page);

  // The lightbox's panel paints no ground (Mat, 2026-12-19: "transparency should be
  // default"), and the rest of the Gallery is out of sight behind it.
  const look = async () =>
    (await appFrame(page)).evaluate(() => {
      const gallery = document.querySelector(".clover-template-gallery")!;
      const opacity = (selector: string) =>
        getComputedStyle(gallery.querySelector(`:scope > ${selector}`)!)
          .opacity;
      const panel = gallery.querySelector(".clover-template-lightbox-content");
      return {
        lightbox: gallery.getAttribute("data-lightbox"),
        panel: panel && getComputedStyle(panel).backgroundColor,
        header: opacity(".clover-template-gallery-header"),
        grid: opacity(".clover-items"),
      };
    });
  expect(await look()).toEqual({
    lightbox: "open",
    panel: "rgba(0, 0, 0, 0)",
    header: "0",
    grid: "0",
  });

  /*
   * As tall as the frame's width gives a whole layout (`--frame-tall`, `viewer.css`),
   * though its grid is two cells: never the template's own share of the window's height,
   * which in a frame that grows with what it holds is the frame's own.
   */
  await expect
    .poll(async () =>
      (await appFrame(page)).evaluate(() => {
        const gallery = document.querySelector(".clover-template-gallery")!;
        const tall = Math.min(Math.max(512, innerWidth), 704);
        return Math.round(gallery.getBoundingClientRect().height - tall);
      }),
    )
    .toBe(0);

  // A point in the panel's own room, before Back, and one beside the frame, on the
  // host's page: the same color, the host's ground.
  const panel = (await viewer
    .locator(".clover-template-lightbox-content")
    .boundingBox())!;
  const frame = (await page.locator("#app").boundingBox())!;
  const inside = await pixelAt(
    page,
    Math.round(panel.x + 4),
    Math.round(panel.y + 4),
  );
  const outside = await pixelAt(
    page,
    Math.round(frame.x - 8),
    Math.round(panel.y + 4),
  );
  for (const [at, value] of inside.entries()) {
    expect(Math.abs(value - outside[at])).toBeLessThanOrEqual(2);
    expect(Math.abs(value - GROUND[at])).toBeLessThanOrEqual(2);
  }

  // Closed, the grid in sight again (by its opacity: a locator counts one of 0 as
  // visible), and focus back on the cell that opened it.
  await viewer
    .getByRole("dialog")
    .getByRole("button", { name: "Close", exact: true })
    .click();
  await expect(viewer.getByRole("dialog")).toHaveCount(0);
  expect(await look()).toEqual({
    lightbox: null,
    panel: null,
    header: "1",
    grid: "1",
  });
  await expect(viewer.getByRole("option").first()).toBeFocused();
});

/*
 * A place the call names, where the resource begins elsewhere by itself: its Canvas is
 * the one in view, not only the one the answer says (2026-12-21, when the first Canvas
 * was asked for and the second shown). A layout's Canvas is no way past it, and with no
 * place named the resource's own beginning holds.
 */
test.describe("a place in a resource that begins elsewhere", () => {
  const PAGES = ["Blank page", "Frontispiece", "Title page"];
  const book = fixture("0009-book-1");
  const pageId = (page: number): string => book.items[page - 1].id;
  /** Three of the book's pages, each a view of its own, beginning at one. */
  const starting = (page?: number) => ({
    ...book,
    id: "https://iiif.example.org/made/start",
    behavior: ["individuals"],
    items: book.items.slice(0, 3),
    ...(page && { start: { id: pageId(page), type: "Canvas" } }),
  });
  /** The book at its address, opened at a page of it. */
  const stateAt = (page: number) => ({
    "@context": "http://iiif.io/api/presentation/3/context.json",
    id: `${pageId(page)}#content-state`,
    type: "Annotation",
    motivation: ["contentState"],
    target: {
      id: pageId(page),
      type: "Canvas",
      partOf: [{ id: LOCAL_BOOK, type: "Manifest" }],
    },
  });
  const inRoot = (page: number) => ({
    root: { canvasId: pageId(page) },
    parts: [{ part: "Body" }, { part: "Items" }],
  });
  const inViewer = (page: number) => ({
    viewer: { props: { defaultCanvasId: pageId(page) } },
  });

  for (const [name, input, own] of [
    ["a Manifest's start", { resource: starting(2) }, 2],
    ["a content state", { resource: stateAt(3) }, 3],
    [
      "a layout's Root, over the book at its address",
      { resource: LOCAL_BOOK, layout: inRoot(3) },
      3,
    ],
    [
      "a layout's Root, over a Manifest given whole",
      { resource: starting(), layout: inRoot(3) },
      3,
    ],
    ["a layout's Viewer", { resource: LOCAL_BOOK, layout: inViewer(3) }, 3],
    [
      // Clover goes by the Manifest's `start` before a layout's Canvas.
      "a start and a layout's Root, which names the first",
      { resource: starting(2), layout: inRoot(1) },
      2,
    ],
  ] as const)
    test(`is what is in view, past ${name}`, async ({ page }) => {
      for (const at of [undefined, 1, 2, 3]) {
        await open(page, {
          preview: { ...input, ...(at && { at: { canvas: at } }) },
        });
        const { answer } = await answered(page);
        expect(answer).toMatchObject({ ok: true, shown: true });
        await drawn(page);
        // The Canvas in view: the item it is chosen by. The book is `paged`, so a view
        // of it may be two pages: the one asked for is among them.
        await expect(
          app(page)
            .getByRole("listbox", { name: "Items" })
            .getByRole("option", { selected: true })
            .filter({ hasText: PAGES[(at ?? own) - 1] }),
        ).toHaveCount(1);
        // And the answer says so, where the call named it.
        expect(answer.opensAt).toEqual(at && { canvas: at });
        expect(await violations(page)).toEqual([]);
      }
    });

  /*
   * Results that arrive take the view to the first of them (`Search.tsx`): on the Canvas
   * it opened at, or where that has none, the first of all. So the answer says that a
   * search goes on, beside where the view opens (2026-12-21).
   */
  for (const [name, pages, shows] of [
    ["is kept by a search with a result there", [1, 3], 1],
    ["is left by a search with none there, as the answer says", [3], 3],
  ] as const)
    test(name, async ({ page }) => {
      const service = "https://iiif.example.org/made/search";
      const results = {
        "@context": "http://iiif.io/api/search/2/context.json",
        id: `${service}?q=word`,
        type: "AnnotationPage",
        items: pages.map((result) => ({
          id: `${service}/${result}`,
          type: "Annotation",
          motivation: "highlighting",
          body: { type: "TextualBody", value: "word", format: "text/plain" },
          target: `${pageId(result)}#xywh=100,100,400,100`,
        })),
      };
      await open(
        page,
        {
          preview: {
            resource: {
              ...starting(2),
              service: [{ id: service, type: "SearchService2" }],
            },
            at: { canvas: 1 },
            search: "word",
            layout: {
              parts: [{ part: "Body" }, { part: "Items" }, { part: "Search" }],
            },
          },
        },
        { [`${service}?**`]: json(results) },
      );
      const { answer } = await answered(page);
      expect(answer).toMatchObject({ ok: true, opensAt: { canvas: 1 } });
      expect(String(answer.notes)).toContain("Search then goes to its first");
      await expect(
        app(page).locator('.clover-content-search-hit[data-selected="true"]'),
      ).toHaveCount(1);
      await expect(
        app(page)
          .getByRole("listbox", { name: "Items" })
          .getByRole("option", { selected: true }),
      ).toContainText(PAGES[shows - 1]);
      // The conversation is told what it found, as the list says it.
      const found = `${pages.length} ${pages.length === 1 ? "result" : "results"}`;
      await expect
        .poll(() => toldLast(page))
        .toContain(`a search for "word", which found ${found}`);
      expect(await violations(page)).toEqual([]);
    });
});

test("opens at an annotation made in the conversation, picked, with its words on the Body", async ({
  page,
}) => {
  const words = "The frontispiece, as the book opens.";
  const title = "The book's first two leaves";
  await open(page, {
    preview: {
      resource: LOCAL_BOOK,
      title,
      annotations: [
        { text: words, canvas: 2, region: REGION },
        { text: "The title page.", canvas: 3 },
      ],
    },
  });
  const { answer } = await answered(page);
  expect(answer).toMatchObject({
    ok: true,
    shown: true,
    opensAt: { canvas: 2, region: REGION },
    annotations: { added: 2, titled: title },
  });

  const viewer = app(page);
  await expect(
    viewer.getByRole("heading", { level: 2, name: BOOK_TITLE }),
  ).toBeVisible();
  // Both are listed beside the picture, each under its Canvas, the first of them picked.
  const listed = viewer.locator("clover-annotations");
  await expect(listed.locator(".clover-annotations-text")).toHaveText([
    words,
    "The title page.",
  ]);
  await expect(listed).toContainText("Frontispiece");
  await expect(listed.getByRole("radio", { checked: true })).toHaveCount(1);
  await expect(listed.getByRole("radio").first()).toBeChecked();
  // The second Canvas, where the first annotation is, and its words beside its region.
  await drawn(page);
  await expect(
    viewer.locator("clover-items .clover-pager-position"),
  ).toContainText("2 / 3");
  await expect(
    viewer.locator("clover-body").getByText(words).first(),
  ).toBeVisible();
  // The Manifest's own address is what the frame asked for: nothing was written to it.
  await expect
    .poll(() => displayedWork(page))
    .toMatchObject({ type: "Manifest", label: BOOK_TITLE });
  expect(await violations(page)).toEqual([]);
});

/*
 * A model gives an annotation's place in an `at` of its own as readily as beside its text.
 * Until 2026-12-21 that one was dropped, and the mark went on the whole Canvas.
 */
test("marks the region an annotation gives in its `at`, and not the whole Canvas", async ({
  page,
}) => {
  const words = "The clasp.";
  const { width, height } = fixture("0009-book-1").items[0];
  await open(page, {
    preview: {
      resource: LOCAL_BOOK,
      annotations: [
        // The page's edges, to measure the mark by: a region beside its text.
        { text: "The cover.", region: [0, 0, width, height] },
        { text: words, at: { region: REGION } },
      ],
    },
  });
  const { answer, failed } = await answered(page);
  expect(failed).toBe(false);
  expect(answer).toMatchObject({ ok: true, shown: true });

  const viewer = app(page);
  await drawn(page);
  const marks = viewer.locator(".clover-canvas-annotation");
  await expect(marks).toHaveCount(2);
  await expect(viewer.locator(".clover-canvas-annotation-whole")).toHaveCount(
    0,
  );
  const mark = marks.filter({ has: page.getByRole("radio", { name: words }) });
  // Where the mark sits on the page, in the Canvas's own pixels.
  await expect
    .poll(async () => {
      const cover = (await marks.first().boundingBox())!;
      const box = (await mark.boundingBox())!;
      const scale = width / cover.width;
      const off = [
        (box.x - cover.x) * scale,
        (box.y - cover.y) * scale,
        box.width * scale,
        box.height * scale,
      ].map((value, at) => Math.abs(value - REGION[at]) / scale);
      // To within two pixels of the screen on each side.
      return Math.max(...off) < 2;
    })
    .toBe(true);
  expect(await violations(page)).toEqual([]);
});

test("opens a video at an annotation's time, paused, with its words on the Body", async ({
  page,
}) => {
  const words = "Five seconds in.";
  const region = [80, 40, 160, 160];
  await open(page, {
    preview: {
      resource: LOCAL_VIDEO,
      annotations: [{ text: words, time: 5, region }],
    },
  });
  const { answer } = await answered(page);
  expect(answer).toMatchObject({
    ok: true,
    shown: true,
    opensAt: { canvas: 1, region, time: [5] },
    annotations: { added: 1, titled: words.replace(/\.$/, "") },
  });

  const viewer = app(page);
  await expect(
    viewer.getByRole("heading", { level: 2, name: "Dickson Greeting" }),
  ).toBeVisible();
  // The video is at the annotation's time, and waits there: nothing plays unasked.
  const element = viewer.locator("video");
  await expect
    .poll(() =>
      element.evaluate((video: HTMLVideoElement) => ({
        at: Math.round(video.currentTime),
        paused: video.paused,
        long: Math.round(video.duration),
      })),
    )
    .toEqual({ at: 5, paused: true, long: 18 });
  await expect(viewer.getByText(words).first()).toBeVisible();
  // And beside the video, as its answer.
  await expect(
    viewer.locator("clover-annotations .clover-annotations-text"),
  ).toContainText(words);
  await expect
    .poll(() => displayedWork(page))
    .toMatchObject({ type: "Manifest", label: "Dickson Greeting" });
  expect(await violations(page)).toEqual([]);
  // Still where it was opened, and still paused.
  expect(
    await element.evaluate((video: HTMLVideoElement) => ({
      at: Math.round(video.currentTime),
      paused: video.paused,
    })),
  ).toEqual({ at: 5, paused: true });
});

test.describe("a layout fitted to the question", () => {
  /** Cookbook 0266: one photograph, and a comment on it in German. */
  const MARKET = `${LOCAL}/0266-full-canvas-annotation.json`;
  const MARKET_TITLE =
    "Picture of Göttingen taken during the 2019 IIIF Conference";
  const COMMENT = "Göttinger Marktplatz mit Gänseliesel Brunnen";
  const preview = { resource: MARKET, needs: ["annotations"] };

  test("sets the Body beside what was asked for, under the resource's title", async ({
    page,
  }) => {
    await open(page, { preview });
    expect((await answered(page)).answer).toMatchObject({
      ok: true,
      shown: true,
      fitted: { rule: "beside" },
    });
    const viewer = app(page);
    await expect(
      viewer.getByRole("heading", { level: 2, name: MARKET_TITLE }),
    ).toBeVisible();
    await drawn(page);
    // One view, so no Items; its annotation listed beside the Body, at its end.
    await expect(viewer.locator("clover-items")).toHaveCount(0);
    await expect(
      viewer.locator(".clover-annotations-text", { hasText: COMMENT }),
    ).toBeVisible();
    const [body, side] = await boxes(page, "clover-body, clover-annotations");
    expect(side.left).toBeGreaterThanOrEqual(body.right);
    expect(side.top).toBeLessThan(body.bottom);
    // Spaced as Clover's templates are (`space.ts`): the title `l` over the Split, and
    // the list the region's inset from the bar, clear of the area its handle takes to
    // grab, as Default's Panel is from its Body, while the Body runs to the bar.
    const [title, split] = await boxes(page, "clover-label > *, clover-split");
    expect(split.top - title.bottom).toBe(26);
    const inset = await viewer
      .locator("#annotations-pane")
      .evaluate((pane) =>
        parseFloat(getComputedStyle(pane).paddingInlineStart),
      );
    expect(inset).toBeCloseTo(25.888, 1);
    expect(side.left - body.right).toBeGreaterThanOrEqual(Math.floor(inset));
    expect(body.left).toBe(split.left);
    expect(await overflow(page)).toBe(0);
    expect(await violations(page)).toEqual([]);
  });

  test("sets what a work's record says beside the Body, in a box the keyboard reaches and scrolls", async ({
    page,
  }) => {
    // A record longer than the view beside it is tall, as a library's often is.
    const work = fixture("0009-book-1");
    const facts = Array.from({ length: 24 }, (_, at) => ({
      label: { en: [`Fact ${at + 1}`] },
      value: { en: ["What the catalog says of it."] },
    }));
    await open(page, {
      preview: {
        resource: { ...work, metadata: facts },
        needs: ["what the library says about it"],
      },
    });
    expect((await answered(page)).answer).toMatchObject({
      ok: true,
      shown: true,
      fitted: { rule: "beside" },
    });
    await drawn(page);
    const viewer = app(page);
    // Its title once, over the view, and no picture of it again beside itself.
    await expect(viewer.getByRole("heading", { name: BOOK_TITLE })).toHaveCount(
      1,
    );
    await expect(viewer.locator("clover-panel")).toHaveCount(0);
    const record = viewer.getByRole("group", { name: "Details", exact: true });
    await expect(record.getByText("Fact 1", { exact: true })).toBeVisible();
    const [body, side, view] = await boxes(
      page,
      "clover-body, clover-metadata, clover-split-pane:has(clover-body)",
    ).then((all) => [all[1], all[2], all[0]]);
    expect(side.left).toBeGreaterThanOrEqual(body.right);
    // As tall as the view, however long the record is.
    const pane = await record.evaluate((box) => ({
      height: Math.round(box.getBoundingClientRect().height),
      past: box.scrollHeight - box.clientHeight,
    }));
    expect(
      Math.abs(pane.height - (view.bottom - view.top)),
    ).toBeLessThanOrEqual(1);
    expect(pane.past).toBeGreaterThan(200);
    // Text takes no focus, so the box does, and what is past its foot is a key away.
    await viewer.getByRole("separator").focus();
    await page.keyboard.press("Tab");
    await expect(record).toBeFocused();
    await scrollBy(page, "PageDown", () =>
      expect
        .poll(() => record.evaluate((box) => box.scrollTop), SOON)
        .toBeGreaterThan(50),
    );
    expect(await overflow(page)).toBe(0);
    expect(await violations(page)).toEqual([]);
  });

  /*
   * Mat, 2026-12-30, of a page's four images: "I'd like more narrative context for these …
   * why are these four slides here?" Until then an answer's annotations were folded away at
   * the foot of the Viewer's Panel, or, with a part of the record asked for, nowhere.
   */
  test("sets the annotations that answer beside the picture, over the facts, the keyboard reaching both", async ({
    page,
  }) => {
    const book = fixture("0009-book-1");
    const facts = Array.from({ length: 24 }, (_, at) => ({
      label: { en: [`Fact ${at + 1}`] },
      value: { en: ["What the catalog says of it."] },
    }));
    const said = [
      "Start here: the cover.",
      "The frontispiece, which names the printer.",
      "The title page, for its date.",
    ];
    await open(page, {
      preview: {
        resource: { ...book, items: book.items.slice(0, 4), metadata: facts },
        needs: ["its details"],
        annotations: said.map((text, at) => ({ text, canvas: at + 1 })),
      },
    });
    const { answer } = await answered(page);
    expect(answer).toMatchObject({
      ok: true,
      shown: true,
      fitted: { rule: "beside" },
      annotations: { added: said.length, titled: "Start here: the cover +2" },
    });
    await drawn(page);
    const viewer = app(page);
    // Each is in sight as the view opens, over the first of the facts.
    const lines = viewer.locator(".clover-annotations-text");
    await expect(lines).toHaveText(said);
    for (const text of said)
      await expect(lines.filter({ hasText: text })).toBeInViewport({
        ratio: 1,
      });
    const [body, listed, record] = await boxes(
      page,
      "clover-body, clover-annotations, clover-metadata",
    );
    expect(listed.left).toBeGreaterThanOrEqual(body.right);
    expect(listed.bottom).toBeLessThanOrEqual(record.top);
    // From the list, the keys that page through a box bring its last fact into view.
    const last = viewer.getByText("Fact 24", { exact: true });
    await expect(last).not.toBeInViewport();
    await viewer
      .locator("clover-annotations")
      .getByRole("radio")
      .first()
      .focus();
    await scrollBy(page, "End", () => expect(last).toBeInViewport(SOON));
    expect(await overflow(page)).toBe(0);
    expect(await violations(page)).toEqual([]);
  });

  test("shuts what sits beside the Body by its toggle, or by a drag of the handle", async ({
    page,
  }) => {
    await open(page, { preview });
    await drawn(page);
    const viewer = app(page);
    const listed = viewer.locator("clover-annotations");
    // Its toggle is among the Body's controls, naming its pane.
    const toggle = viewer
      .locator("clover-body")
      .getByRole("button", { name: "More information" });
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(toggle).toHaveAttribute("aria-controls", "annotations-pane");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(listed).toBeHidden();
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(
      listed.locator(".clover-annotations-text", { hasText: COMMENT }),
    ).toBeVisible();
    // Opened, it slides in, and its handle with it: wait until it is in place (no
    // `data-shutting`), so the handle is pressed where it rests.
    const pane = viewer.locator("#annotations-pane");
    await expect(pane).not.toHaveAttribute("data-shutting");
    // The handle dragged past half the pane's narrowest shuts it, focus going to the toggle.
    const handle = viewer.getByRole("separator");
    const box = (await handle.boundingBox())!;
    const width = (await listed.boundingBox())!.width;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + width, box.y + box.height / 2, {
      steps: 8,
    });
    await page.mouse.up();
    await expect(listed).toBeHidden();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toggle).toBeFocused();
    expect(await violations(page)).toEqual([]);
  });

  test("sets what sits beside the Body under it in a frame 320 pixels wide, in sight", async ({
    page,
  }) => {
    await open(page, { preview, width: 320 });
    await drawn(page);
    const viewer = app(page);
    const listed = viewer.locator("clover-annotations");
    // Nothing is pressed for it: behind a button, what the answer says went unread.
    await expect(
      listed.locator(".clover-annotations-text", { hasText: COMMENT }),
    ).toBeVisible();
    const [body, list] = await boxes(page, "clover-body, clover-annotations");
    expect(list.top).toBeGreaterThanOrEqual(body.bottom);
    expect(await overflow(page)).toBe(0);
    expect(await violations(page)).toEqual([]);
    // The Body's own toggle still puts it away, and brings it back.
    const toggle = viewer.getByRole("button", { name: "More information" });
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(listed).toBeHidden();
    await toggle.click();
    await expect(listed).toBeVisible();
  });

  test("tells the conversation which Canvas is in view, and which annotation is picked", async ({
    page,
  }) => {
    const said = [
      "Start here: the cover.",
      "The frontispiece, which names the printer.",
    ];
    const { items } = fixture("0009-book-1");
    await open(page, {
      preview: {
        resource: LOCAL_BOOK,
        annotations: said.map((text, at) => ({
          text,
          canvas: at + 1,
          region: REGION,
        })),
      },
    });
    await drawn(page);
    // As the view opens, and as someone goes on to the next.
    for (const [at, text] of said.entries()) {
      if (at)
        await app(page).locator(".clover-annotations-text").nth(at).click();
      await expect
        .poll(() => toldLast(page))
        .toMatch(
          new RegExp(
            `On screen now: Canvas ${at + 1} of ${items.length}, labeled "[^"]+"${at ? ', facing Canvas 3, labeled "[^"]+"' : ""}; .*the annotation picked: "${text}"`,
          ),
        );
    }
  });
});

test.describe("a Split whose sides are in no pane", () => {
  /** The pages beside their record, as a model writes a Split that knows no SplitPane. */
  const side = [{ part: "Label" }, { part: "Metadata" }];
  const split = (...children: unknown[]) => ({
    resource: LOCAL_BOOK,
    parts: [titled, { part: "Split", children }],
  });
  const body = [
    { part: "Body" },
    { part: "Items", props: { layout: "pager" } },
  ];

  for (const [name, layout] of [
    [
      "elements",
      split(
        { element: "div", children: body },
        { element: "div", children: side },
      ),
    ],
    [
      "a part",
      split(
        { element: "div", children: [{ part: "Body" }] },
        { part: "Annotations", props: { scope: "all" } },
      ),
    ],
  ] as const)
    test(`is laid out in panes, the Body the wider, and the model told: ${name}`, async ({
      page,
    }) => {
      await open(page, { preview: { layout } });
      await drawn(page);
      // As written, the Body was as wide as its pager, or had no width at all.
      const [whole, view, bar, beside] = await boxes(
        page,
        "clover-split, clover-split > *",
      );
      const [shown] = await boxes(page, "clover-body");
      const width = ({ left, right }: { left: number; right: number }) =>
        right - left;
      expect(width(shown)).toBe(width(view));
      expect(width(view)).toBeGreaterThan(width(whole) / 2);
      expect(width(beside)).toBeGreaterThanOrEqual(14 * 16);
      expect(bar.left).toBe(view.right);
      expect(beside.right).toBe(whole.right);
      await expect(app(page).getByRole("separator")).toBeVisible();
      expect(await overflow(page)).toBe(0);
      expect(await violations(page)).toEqual([]);
      // The model is told where it is, and handed the layout as it is shown.
      const { answer } = await answered(page);
      expect(answer).toMatchObject({
        ok: true,
        shown: true,
        notes: expect.arrayContaining([
          expect.stringMatching(
            /parts\[1\]\.children: A Split gives a width only to its SplitPanes/,
          ),
        ]),
        layout: {
          parts: [
            { part: "Label" },
            {
              part: "Split",
              children: [
                { part: "SplitPane" },
                { part: "SplitHandle" },
                { part: "SplitPane", props: { size: "38.2%" } },
              ],
            },
          ],
        },
      });
    });
});

test("moves nothing by itself where the system asks for less motion", async ({
  page,
}) => {
  const words = "The frontispiece, as the book opens.";
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, {
    preview: {
      resource: LOCAL_BOOK,
      annotations: [{ text: words, canvas: 2, region: REGION }],
    },
  });
  await drawn(page);
  await expect(app(page).getByText(words).first()).toBeVisible();
  const frame = await appFrame(page);
  // The setting reaches the app in its frame, and nothing there is left running by the
  // clock. (A shade at a list's end goes by how far the list is scrolled, on a timeline
  // of its own: it moves only as the person does.)
  expect(
    await frame.evaluate(
      () => matchMedia("(prefers-reduced-motion: reduce)").matches,
    ),
  ).toBe(true);
  await expect
    .poll(() =>
      frame.evaluate(() =>
        document
          .getAnimations()
          .filter(
            (animation) =>
              animation.playState === "running" &&
              animation.timeline === document.timeline,
          )
          .map((animation) =>
            animation instanceof CSSAnimation
              ? animation.animationName
              : animation instanceof CSSTransition
                ? animation.transitionProperty
                : "an animation",
          ),
      ),
    )
    .toEqual([]);
});

/**
 * The figure shown over a view numbered by its place, by the cell it is in, as its style
 * gives it: the text, then what assistive technology is given of it, which is nothing.
 * Firefox gives the style as written, `attr(data-number)`, where Chromium and WebKit give
 * the text it comes to, so the attribute is read in its place. It shows the figure and leaves it unread
 * all the same (2026-12-18: a screenshot of each browser, and Firefox's own
 * accessibility tree, the figure's text empty in the group named by it).
 */
const shownOver = (view: Locator) =>
  view.evaluate((element) => {
    const cell = element.closest("[data-number]")!;
    return getComputedStyle(cell, "::before").content.replace(
      /^attr\(\s*([\w-]+)\s*\)/,
      (_, name: string) => JSON.stringify(cell.getAttribute(name) ?? ""),
    );
  });

test.describe("resources side by side with the same label", () => {
  const preview = {
    resources: [LOCAL_BOOK, LOCAL_SECOND, LOCAL_BOOK],
    needs: ["compare"],
  };

  test("are each numbered by its place, shown over it and read once, as its name", async ({
    page,
  }) => {
    await open(page, { preview });
    const { answer } = await answered(page);
    expect(answer).toMatchObject({ ok: true, shown: true });
    expect(answer.notes).toContainEqual(
      expect.stringMatching(
        /^Resources 1 and 3 have the same label, so each view is numbered by its place, 1 \/ 3 to 3 \/ 3,/,
      ),
    );
    const viewer = app(page);
    for (const [name, title] of [
      ["1 / 3", BOOK_TITLE],
      ["2 / 3", SECOND_TITLE],
      ["3 / 3", BOOK_TITLE],
    ]) {
      const view = viewer.getByRole("group", { name });
      await expect(
        view.getByRole("heading", { level: 2, name: title }),
      ).toBeVisible();
      // Shown over it, and read once: as the group's name, never again as its text.
      expect(await shownOver(view)).toBe(`"${name}" / ""`);
      expect(await view.ariaSnapshot()).toMatch(
        new RegExp(`^- group "${name}":\\n  - heading`),
      );
    }
    await drawn(page, 3);
    expect(await overflow(page)).toBe(0);
    expect(await violations(page)).toEqual([]);
  });

  // Every view side by side is numbered (Mat, 2026-12-18: "Number each view"), so each
  // view's landmarks are told from the next's by it.
  test("are numbered all the same where their labels differ, each Root a group so named", async ({
    page,
  }) => {
    await open(page, {
      preview: { resources: [LOCAL_BOOK, LOCAL_SECOND], needs: ["compare"] },
    });
    const { answer } = await answered(page);
    expect(JSON.stringify(answer.notes)).not.toMatch(/same label/);
    expect(answer.notes).toContain(
      "Numbered each view by its place, 1 / 2 to 2 / 2, over it and to a screen reader, in `resources`' order.",
    );
    const viewer = app(page);
    for (const [name, title] of [
      ["1 / 2", BOOK_TITLE],
      ["2 / 2", SECOND_TITLE],
    ]) {
      const view = viewer.getByRole("group", { name });
      await expect(
        view.getByRole("heading", { level: 2, name: title }),
      ).toBeVisible();
      expect(await view.evaluate((element) => element.localName)).toBe(
        "clover-root",
      );
      expect(await shownOver(view)).toBe(`"${name}" / ""`);
    }
  });
});

test.describe("places side by side", () => {
  const places = [
    { canvas: 1, region: REGION },
    { canvas: 2, region: [200, 300, 1200, 900] },
  ];
  const preview = { resource: LOCAL_BOOK, compare: places };

  test("are each in a view of its own, named by its place among them", async ({
    page,
  }) => {
    await open(page, { preview });
    expect((await answered(page)).answer).toMatchObject({
      ok: true,
      shown: true,
      compares: places,
    });
    const viewer = app(page);
    for (const name of ["1 / 2", "2 / 2"]) {
      const view = viewer.getByRole("group", { name });
      await expect(view).toBeVisible();
      // Its number shown over it, as it is read.
      expect(await shownOver(view)).toBe(`"${name}" / ""`);
    }
    await drawn(page, 2);
    const [first, second] = await boxes(page, "clover-body");
    expect(second.top).toBe(first.top);
    expect(second.left).toBeGreaterThan(first.right);
    expect(await overflow(page)).toBe(0);
    expect(await violations(page)).toEqual([]);
  });

  test("are one under the other in a frame 320 pixels wide", async ({
    page,
  }) => {
    await open(page, { preview, width: 320 });
    await drawn(page, 2);
    const [first, second] = await boxes(page, "clover-body");
    expect(second.left).toBe(first.left);
    expect(second.top).toBeGreaterThan(first.bottom);
    expect(await overflow(page)).toBe(0);
  });

  test("take the keyboard through each view in turn, and let it out again", async ({
    page,
  }) => {
    await open(page, { preview });
    await drawn(page, 2);
    const frame = await appFrame(page);

    await page.getByRole("button", { name: "Show" }).focus();
    // Each stop in the frame by its name, and "" for one outside it, until one after
    // the frame is outside it.
    const stops: string[] = [];
    for (let presses = 0; presses < 60; presses++) {
      await page.keyboard.press("Tab");
      const inside = await page.evaluate(
        () => document.activeElement?.id === "app",
      );
      stops.push(
        inside
          ? await frame.evaluate(
              () =>
                document.activeElement?.getAttribute("aria-label") ??
                document.activeElement?.tagName ??
                "",
            )
          : "",
      );
      if (stops.some(Boolean) && !stops.at(-1)) break;
    }
    // Both views' controls, the first view's before the second's, then out: side by side
    // they are folded into one, so they are not over a picture so small.
    const within = stops.filter(Boolean);
    expect(
      within.filter((stop) => stop === "Expand viewer controls"),
    ).toHaveLength(2);
    expect(stops.at(-1)).toBe("");
  });
});

test("shows a map under the specification's policy, as the server declares blob: for its worker", async ({
  page,
}) => {
  // The app as the ready server declares it: any HTTPS origin, and `blob:` for a
  // stream and a map's worker, which that policy refuses a server that names neither.
  await open(
    page,
    {
      preview: { resource: `${LOCAL}/0240-navPlace-on-canvases.json` },
      policy: "spec",
    },
    { [BASEMAP]: json(GROUND) },
  );
  expect((await answered(page)).answer).toMatchObject({
    ok: true,
    shown: true,
  });
  const viewer = app(page);
  // Presented in Document: a press on the page opens its full viewer, whose controls
  // offer the map where the page has a place.
  await drawn(page);
  await viewer.locator("figure.clover-canvas").click();
  await viewer.getByRole("button", { name: "Map", exact: true }).click();
  await expect(viewer.locator(".clover-geomap")).toHaveAttribute(
    "data-status",
    "ready",
    { timeout: 30_000 },
  );
  expect(await violations(page)).toEqual([]);
});

test("says which origin a host that takes origins only by name refused the viewer", async ({
  page,
}) => {
  /*
   * The app as the ready server declares it, any HTTPS origin and the one it was started
   * with, in a host that applies an origin given by name and drops the rest: the
   * Manifest loads from the origin the server was started with, and its pictures, at
   * another, do not.
   */
  await open(page, { preview: { resource: LOCAL_BOOK }, policy: "named" });
  expect((await answered(page)).answer).toMatchObject({
    ok: true,
    shown: true,
  });
  const viewer = app(page);
  await expect(
    viewer.getByRole("heading", { level: 2, name: BOOK_TITLE }),
  ).toBeVisible();
  await expect(viewer.locator("#status")).toHaveText(
    "The viewer was not allowed to load from https://iiif.io.",
  );
  await expect
    .poll(async () => {
      const { context } = await page.evaluate(() => window.host.sent);
      const last = context.at(-1) as
        | { content?: Array<{ text?: string }> }
        | undefined;
      return last?.content?.[0]?.text ?? "";
    })
    .toContain(
      "This host did not let the viewer load from https://iiif.io: what a resource holds there, a picture, a video, a sound, a model or its text, is not shown.",
    );
  expect(await displayedWork(page)).toMatchObject({
    label: BOOK_TITLE,
    type: "Manifest",
  });
});

test.describe("a look the conversation asked for", () => {
  /** What the app's page wears, and the accent as Items wears it on what is chosen. */
  const worn = async (page: Page) =>
    (await appFrame(page)).evaluate(() => {
      const root = document.documentElement;
      const chosen = document.querySelector(
        '.clover-items-item[aria-selected="true"] .clover-items-label',
      );
      return {
        theme: root.getAttribute("data-theme"),
        ground: getComputedStyle(root).backgroundColor,
        accent: root.style.getPropertyValue("--clover-color-accent"),
        fill: root.style.getPropertyValue("--clover-accent-fill"),
        font: getComputedStyle(document.body).fontFamily,
        chosen: chosen && getComputedStyle(chosen).color,
      };
    });
  /** The host's light theme, on its ground, in its font (the stand-in's, the system's). */
  const HOST = {
    theme: "light",
    ground: "rgba(0, 0, 0, 0)",
    accent: "",
    fill: "",
    font: "system-ui, sans-serif",
    chosen: "rgb(0, 101, 195)",
  };

  test("is the host's where the tool is asked for none, in a dark host", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await open(page, { preview: { resource: LOCAL_BOOK }, theme: "dark" });
    const { answer } = await answered(page);
    // The layout shown, and that it is on screen: nothing of a look.
    expect(answer.notes).toEqual([
      "`layout` is what is shown. clover_export_layout takes it as it is too, clover_compose_layout writes its code, and changed, it can be shown again.",
      "Shown in the conversation by the viewer app, which says what loaded, or what could not, once it is on screen. When the user asks how to send, share or publish it, or for a web page of it, call clover_export_layout first, with all you gave here, annotations too: its answer has a link to send now, and says what to ask them for.",
    ]);
    await expect(
      app(page).getByRole("listbox", { name: "Items" }),
    ).toBeVisible();
    expect(await worn(page)).toEqual({
      ...HOST,
      theme: "dark",
      chosen: "rgb(113, 161, 221)",
    });
  });

  test("is worn as the server resolved it, said to the model, and gone with a call that gives none", async ({
    page,
  }) => {
    await open(page, {
      preview: {
        resource: LOCAL_BOOK,
        styling: { theme: "dark", accent: "#4e2a84", font: "Georgia, serif" },
      },
    });
    const { answer, failed, view } = await answered(page);
    expect(failed).toBe(false);
    expect(view).toBeDefined();
    const notes = answer.notes as string[];
    // The purple is worn lighter on the dark ground, and fills a control under the
    // pointer itself, and the model is told which.
    const [, accent] =
      /^Styled as asked: the dark palette; the accent (#[0-9a-f]{6}), filling a control with #4e2a84; the font Georgia, serif\.$/.exec(
        notes[0],
      )!;
    expect(accent).not.toBe("#4e2a84");
    expect(notes.some((note) => note.includes("#4e2a84"))).toBe(true);

    await expect(
      app(page).getByRole("listbox", { name: "Items" }),
    ).toBeVisible();
    const look = await worn(page);
    expect(look).toMatchObject({
      theme: "dark",
      // In a light host: the dark palette's own ground.
      ground: "rgb(17, 17, 19)",
      accent,
      fill: "#4e2a84",
      font: "Georgia, serif, system-ui, sans-serif",
    });
    // What is chosen in Items is in that accent, as the page computes it.
    const [r, g, b] = [1, 3, 5].map((at) =>
      parseInt(accent.slice(at, at + 2), 16),
    );
    expect(look.chosen).toBe(`rgb(${r}, ${g}, ${b})`);
    expect(await violations(page)).toEqual([]);

    // Each call says its own look: one that gives none follows the host's.
    await page.evaluate(
      (resource) => window.host.ask({ resource }),
      LOCAL_BOOK,
    );
    await expect.poll(() => worn(page)).toEqual(HOST);
  });

  test("wears an accent asked for with no theme in the host's, as each palette wears it", async ({
    page,
  }) => {
    await open(page, {
      preview: { resource: LOCAL_BOOK, styling: { accent: "#4e2a84" } },
      theme: "dark",
    });
    const { answer, failed } = await answered(page);
    expect(failed).toBe(false);
    // The model is told the accent each theme wears.
    const [, darker] =
      /^Styled as asked: the accent #4e2a84 in a light view, and (#[0-9a-f]{6}) in a dark one, where a control is filled with #4e2a84\.$/.exec(
        (answer.notes as string[])[0],
      )!;
    expect(darker).not.toBe("#4e2a84");
    await expect(
      app(page).getByRole("listbox", { name: "Items" }),
    ).toBeVisible();
    expect(await worn(page)).toMatchObject({
      theme: "dark",
      accent: darker,
      fill: "#4e2a84",
    });

    // The host turns light: the same answer, in the light palette.
    await page.evaluate(() => window.host.context({ theme: "light" }));
    await expect
      .poll(() => worn(page))
      .toEqual({ ...HOST, accent: "#4e2a84", chosen: "rgb(78, 42, 132)" });
    expect(await violations(page)).toEqual([]);
  });

  test("shows nothing where it does not keep WCAG's contrast, as the tool says what would", async ({
    page,
  }) => {
    // In the light palette, where a yellow cannot ring on its white.
    await open(page, {
      preview: {
        resource: LOCAL_BOOK,
        styling: { theme: "light", accent: "#ffdd00" },
      },
    });
    const { answer, failed, view } = await answered(page);
    expect(failed).toBe(true);
    expect(view).toBeUndefined();
    expect(answer).toMatchObject({
      ok: false,
      issues: [{ level: "error", at: "styling.accent" }],
    });
    const [{ says }] = answer.issues as Array<{ says: string }>;
    expect(says).toMatch(/give a darker one, as #[0-9a-f]{6}\.$/);
    const viewer = app(page);
    await expect(viewer.getByRole("status")).toHaveText(NOTHING);
    await expect(viewer.locator("clover-root, clover-viewer")).toHaveCount(0);
  });

  test("is in the stylesheet of the code a client that shows no MCP Apps is given", async ({
    page,
  }) => {
    await open(page, {
      apps: 0,
      preview: { resource: LOCAL_BOOK, styling: { theme: "dark" } },
    });
    const { answer, view } = await answered(page);
    expect(view).toBeUndefined();
    expect((answer.notes as string[])[0]).toBe(
      "Styled as asked: the dark palette.",
    );
    expect(answer.css).toContain(
      ".clover-look {\n  color-scheme: dark;\n  background: #111113;",
    );
  });
});

/*
 * What a layout sets on a part holds in HTML as in React (2026-12-22): there the part's
 * element has its `style`, and what the part shows is inside it, with sizes, colors and a
 * width of Clover's own.
 */
test.describe("a layout's own colors, sizes and places", () => {
  const layout = {
    resource: RECORD,
    styling: { background: "#faf6ee", text: "#2b2118", accent: "#8a3b12" },
    parts: [
      {
        element: "header",
        props: {
          id: "band",
          style: { background: "#1b2a41", color: "#ffffff", padding: "1rem" },
        },
        children: [
          { part: "Label", props: { as: "h2", style: { fontSize: "1rem" } } },
        ],
      },
      { part: "Body" },
      {
        element: "div",
        props: { id: "welcome", style: { textAlign: "center" } },
        // The record has no summary: these are the page's words.
        children: [
          {
            part: "Summary",
            props: {
              value: { en: ["A few words of welcome, in the middle."] },
            },
          },
        ],
      },
      {
        element: "div",
        props: {
          id: "line",
          style: {
            height: 3,
            background: "linear-gradient(to right, #8a3b12, #faf6ee)",
          },
        },
      },
      { part: "PanelToggle", props: { controls: "facts" } },
      {
        element: "aside",
        props: { id: "facts", style: { display: "flex", padding: "1rem" } },
        children: [{ part: "Metadata", props: { style: { fontSize: 20 } } }],
      },
    ],
  };

  for (const where of ["in the conversation", "on the page exported"] as const)
    test(`hold ${where}`, async ({ page }) => {
      let view: Page | Frame = page;
      if (where === "in the conversation") {
        await open(page, { preview: { layout } });
        expect((await answered(page)).answer).toMatchObject({ ok: true });
        view = await appFrame(page);
      } else expect(await exported(page, layout, 900)).toEqual([]);

      const title = view.locator("#band :is(h1, h2)");
      await expect(title).toHaveText(RECORD_TITLE);
      // The size it was given, and its band's color, on which the accent does not read.
      await expect(title).toHaveCSS("font-size", "16px");
      await expect(title).toHaveCSS("color", "rgb(255, 255, 255)");
      const facts = view.locator("#facts");
      await expect(facts.locator("dd").first()).toHaveCSS("font-size", "20px");
      // The label is a part of its value's size, as `--clover-text-s` is of the page's.
      const line = view.locator("#line");
      await expect(line).toHaveCSS("background-image", /^linear-gradient/);
      expect((await line.boundingBox())!.height).toBe(3);

      // Centered words are in the middle of their box, whatever width they are held to.
      const off = await view.evaluate(() => {
        const box = document.querySelector("#welcome")!;
        const range = document.createRange();
        range.selectNodeContents(
          box.querySelector(".clover-summary, clover-summary")!,
        );
        const middle = ({ left, right }: DOMRect) => (left + right) / 2;
        return (
          middle(range.getBoundingClientRect()) -
          middle(box.getBoundingClientRect())
        );
      });
      expect(Math.abs(off)).toBeLessThanOrEqual(2);

      // What a toggle hides goes, however its box lays out what it holds.
      const toggle = view.getByRole("button", { name: "More information" });
      await expect(toggle).toHaveAttribute("aria-expanded", "true");
      await toggle.click();
      await expect(facts).toBeHidden();
      await toggle.click();
      await expect(facts).toBeVisible();
      await expect(facts).toHaveCSS("display", "flex");
      if (where === "in the conversation")
        expect(await violations(page)).toEqual([]);
    });

  /*
   * On a band Clover's colors do not read on, its links and the format after one take the
   * band's, and a height a part is given is what it shows' too: each ran on over what
   * came next, as in HTML its element alone had it (2026-12-22).
   */
  for (const where of ["in the conversation", "on the page exported"] as const)
    test(`hold a band's links and a part's height ${where}`, async ({
      page,
    }) => {
      const held = { style: { height: 240 } };
      const layout = {
        resource: LOCAL_PLACES,
        parts: [
          { part: "Label", props: { as: "h2" } },
          {
            element: "footer",
            props: {
              id: "band",
              style: { background: "#4e2a84", color: "#ffffff" },
            },
            children: [
              {
                part: "SeeAlso",
                props: {
                  value: [
                    {
                      id: "https://example.org/record.json",
                      type: "Dataset",
                      format: "application/json",
                      label: { en: ["Its record"] },
                    },
                  ],
                },
              },
            ],
          },
          { part: "Map", props: held },
          { part: "Panel", props: { ...held, sections: ["about"] } },
          {
            part: "Thumbnail",
            props: { of: "canvas", style: { height: 80 } },
          },
          { element: "div", props: { id: "after" }, children: [titled] },
        ],
      };
      let view: Page | Frame = page;
      if (where === "in the conversation") {
        await open(page, { preview: { layout } });
        expect((await answered(page)).answer).toMatchObject({ ok: true });
        view = await appFrame(page);
      } else await exported(page, layout, 900);
      await expect(view.locator("#band a")).toHaveText("Its record");
      for (const words of ["#band a", "#band .clover-link-format"])
        await expect(view.locator(words)).toHaveCSS(
          "color",
          "rgb(255, 255, 255)",
        );
      // In from the edges of its ground, which it was given no room inside.
      await expect(view.locator("#band")).toHaveCSS("padding-top", "25.888px");

      // Reached by the keyboard, a link is ringed in its own color.
      await view.locator("#band a").focus();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      const link = view.locator("#band a");
      if (await link.evaluate((each) => each === document.activeElement))
        await expect(link).toHaveCSS("outline", "rgb(255, 255, 255) solid 2px");

      await expect(view.locator(".clover-geomap")).toBeVisible();
      await expect(view.locator(".clover-panel dt").first()).toBeAttached();
      const at = async (selector: string) =>
        (await view.locator(selector).first().boundingBox())!;
      for (const shown of [".clover-geomap", ".clover-panel"])
        expect((await at(shown)).height, shown).toBeCloseTo(240, 2);
      const picture = await at("img.clover-thumbnail");
      expect(picture.height).toBeCloseTo(80, 2);
      // Nothing of it lies over what follows it.
      const foot = async (selector: string) => {
        const { y, height } = await at(selector);
        return y + height;
      };
      expect(await foot(".clover-geomap")).toBeLessThanOrEqual(
        (await at(".clover-panel")).y,
      );
      expect(await foot("img.clover-thumbnail")).toBeLessThanOrEqual(
        (await at("#after")).y,
      );
      // The Panel's section is in it, and scrolls there where it is longer.
      const section = await at(".clover-sections-panel:not([hidden])");
      expect(section.y + section.height).toBeLessThanOrEqual(
        (await foot(".clover-panel")) + 1,
      );
      if (where === "in the conversation")
        expect(await violations(page)).toEqual([]);
    });

  // A view by itself is as tall as the Body where nothing says how tall it is, and ran past
  // the edge of a box that did (2026-12-23).
  for (const where of ["in the conversation", "on the page exported"] as const)
    test(`fill the box a view is given ${where}, and no more`, async ({
      page,
    }) => {
      const layout = {
        resource: LOCAL_BOOK,
        parts: [
          {
            element: "div",
            props: { style: { height: 320 } },
            children: [{ part: "Canvas" }],
          },
          {
            element: "div",
            props: { style: { height: "15rem", maxWidth: "30rem" } },
            children: [{ part: "Body" }],
          },
          { element: "div", props: { id: "after" }, children: [titled] },
        ],
      };
      let view: Page | Frame = page;
      if (where === "in the conversation") {
        await open(page, { preview: { layout } });
        expect((await answered(page)).answer).toMatchObject({ ok: true });
        view = await appFrame(page);
      } else expect(await exported(page, layout, 900)).toEqual([]);
      const at = async (selector: string) =>
        (await view.locator(selector).boundingBox())!;
      // Brought into view, as a picture out of it gives its canvas back in a moment.
      await view.locator("clover-body").scrollIntoViewIfNeeded();
      await expect(view.locator("clover-body canvas").first()).toBeVisible();
      const canvas = await at("clover-canvas");
      const body = await at("clover-body");
      expect(canvas.height).toBeCloseTo(320, 1);
      expect(body.height).toBeCloseTo(240, 1);
      expect(canvas.y + canvas.height).toBeLessThanOrEqual(body.y);
      expect(body.y + body.height).toBeLessThanOrEqual((await at("#after")).y);
    });

  test("leave an annotation's edges and its words to be read over any picture", async ({
    page,
  }) => {
    // A yellow like the picture's own, under an annotation's edges and its popover.
    await open(page, {
      preview: {
        resource: LOCAL_BOOK,
        styling: { background: "#ffe600", text: "#1a1d1e" },
        annotations: [{ text: "The frontispiece.", canvas: 2, region: REGION }],
      },
    });
    const frame = await appFrame(page);
    const mark = frame
      .locator(".clover-canvas-annotation, .clover-canvas-annotation-shape")
      .first();
    // Asked again where it has just gone for another, which leaves it no styles.
    await expect
      .poll(() =>
        mark.evaluate((element) => {
          const styles = getComputedStyle(element);
          return ["primary", "secondary"].map((name) =>
            styles.getPropertyValue(`--clover-color-${name}`).trim(),
          );
        }),
      )
      .toEqual(["#1a1d1e", "#fff"]);
  });
});

/*
 * A story whose picture goes to each place as its words are read (`Passage`), given as a
 * plain list: in a conversation it scrolls in a window of its own, as its frame is as tall
 * as what it holds and never scrolls; on a page of its own, the page does.
 */
test.describe("a story that follows the scroll", () => {
  const told = (says: string, target?: string, manifestId?: string) => ({
    part: "Passage",
    ...((target || manifestId) && {
      props: { ...(manifestId && { manifestId }), ...(target && { target }) },
    }),
    children: [{ part: "Value", props: { as: "p", value: says } }],
  });
  const STORY = {
    resource: RECORD,
    parts: [
      titled,
      { part: "Body" },
      told("John Dee stands before the Queen, his robe open."),
      told("The Queen watches from her chair.", "#xywh=300,350,520,620"),
      told("Two lions lie at her courtiers' feet.", "#xywh=900,300,500,700"),
      told("The whole of it was painted long after both had died."),
      { part: "RequiredStatement" },
    ],
  };

  /** Waits until a box's scroll has come to rest: where it is for a fifth of a second. */
  const atRest = (box: Locator) =>
    box.evaluate(
      (element) =>
        new Promise<void>((done) => {
          let at = element.scrollTop;
          let since = performance.now();
          const look = () => {
            if (element.scrollTop !== at) {
              at = element.scrollTop;
              since = performance.now();
            }
            if (performance.now() - since > 200) done();
            else requestAnimationFrame(look);
          };
          look();
        }),
    );

  /** What is read, by its number among the passages, and where the picture has gone. */
  const now = (view: Page | Frame) =>
    view.evaluate(() => {
      const passages = [...document.querySelectorAll(".clover-passage")];
      // None for a moment, as another work of the story's loads.
      const picture = document
        .querySelector("figure.clover-canvas")
        ?.getBoundingClientRect();
      const scroller =
        document.querySelector("main[data-window]") ??
        document.scrollingElement!;
      const within =
        scroller === document.scrollingElement
          ? { top: 0, bottom: innerHeight }
          : scroller.getBoundingClientRect();
      return {
        read: passages.findIndex((each) => each.hasAttribute("data-current")),
        // Whether all of the picture is in what scrolls.
        inSight:
          !!picture &&
          picture.top >= within.top - 1 &&
          picture.bottom <= within.bottom + 1,
      };
    });

  for (const width of [900, 320])
    test(`scrolls in its own window in a frame ${width} pixels wide, its picture in sight`, async ({
      page,
    }) => {
      await open(page, { preview: { layout: STORY }, width });
      expect((await answered(page)).answer).toMatchObject({
        ok: true,
        shown: true,
      });
      await drawn(page);
      const view = await appFrame(page);
      const story = view.getByRole("main", { name: "Story" });
      // Its frame is as tall as its window, and nothing of it runs past that.
      const { frame, past } = await view.evaluate(() => ({
        frame: innerHeight,
        past: document.documentElement.scrollHeight - innerHeight,
      }));
      expect(frame).toBeLessThan(900);
      expect(past).toBeLessThanOrEqual(0);
      expect(await overflow(page)).toBe(0);
      await expect.poll(() => now(view)).toEqual({ read: 0, inSight: true });

      /*
       * By the keyboard, to its end and back: the picture stays, and what is read moves. A
       * key's scroll glides, and what it goes to is read before it ends. The browser drops
       * a key pressed as it ends, on any page (Chromium: 52 of 56), and in WebKit a scroll
       * by script is taken back, so each waits for the one before to come to rest.
       */
      await story.focus();
      for (const [key, read] of [
        ["End", 3],
        ["Home", 0],
      ] as const) {
        await scrollBy(page, key, () =>
          expect.poll(() => now(view), SOON).toEqual({ read, inSight: true }),
        );
        await expect
          .poll(() =>
            story.evaluate(
              (box, key) =>
                Math.round(
                  key === "Home"
                    ? box.scrollTop
                    : box.scrollHeight - box.clientHeight - box.scrollTop,
                ),
              key,
            ),
          )
          .toBeLessThanOrEqual(1);
        await atRest(story);
      }

      // Each passage read is where its words can be: never under the picture.
      for (const at of [1, 2]) {
        await view.evaluate((at) => {
          document
            .querySelectorAll(".clover-passage")
            [at].scrollIntoView({ block: "start" });
        }, at);
        await expect.poll(() => now(view)).toEqual({ read: at, inSight: true });
        const covered = await view.evaluate((at) => {
          const words = document
            .querySelectorAll(".clover-passage p")
            [at].getBoundingClientRect();
          const over = document.elementFromPoint(words.left + 4, words.top + 4);
          return !over?.closest(".clover-passage");
        }, at);
        expect(covered).toBe(false);
      }
      expect(await violations(page)).toEqual([]);
    });

  for (const [width, height] of [
    [1280, 800],
    [390, 844],
  ])
    test(`scrolls with the page it is exported to, ${width} pixels wide`, async ({
      page,
    }) => {
      expect(await exported(page, STORY, width)).toEqual([]);
      await page.setViewportSize({ width, height });
      await expect(page.locator("figure.clover-canvas")).toHaveAttribute(
        "data-status",
        "ready",
      );
      // At its top the title is over the picture, whose foot may be past the window's.
      await expect.poll(() => now(page)).toMatchObject({ read: 0 });
      for (const at of [1, 2, 3]) {
        await page.evaluate((at) => {
          document
            .querySelectorAll(".clover-passage")
            [at].scrollIntoView({ block: "start" });
        }, at);
        await expect.poll(() => now(page)).toEqual({ read: at, inSight: true });
      }
      // What comes after it is reached, and the credit is not under the picture.
      await scrollBy(page, "End", () =>
        expect(page.locator("clover-required-statement")).toBeInViewport(SOON),
      );
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        ),
      ).toBe(0);
    });

  /** A story of four passages, a link in each, under its title. */
  const LINKED = {
    resource: RECORD,
    parts: [
      titled,
      { part: "Body" },
      ...["John Dee", "the Queen", "her courtiers", "the painter"].map(
        (who, at) => ({
          part: "Passage",
          ...(at && { props: { target: `#xywh=${at * 200},300,500,600` } }),
          children: [
            {
              part: "Value",
              props: {
                format: "text/markdown",
                value: `More of [${who}](https://example.org/${at}), as the painting has it.`,
              },
            },
          ],
        }),
      ),
    ],
  };

  /*
   * Back through a story's links by the keyboard, each comes to rest in what the picture
   * leaves of the window (WCAG 2.4.11). Chromium took one under the picture for one in
   * sight, and moved nothing (2026-12-24).
   */
  for (const where of ["in the conversation", "on the page exported"] as const)
    test(`keeps the link the keyboard goes to clear of its picture, ${where}`, async ({
      page,
      browserName,
    }) => {
      if (where === "in the conversation") {
        await open(page, { preview: { layout: LINKED }, width: 390 });
        await drawn(page);
      } else {
        expect(await exported(page, LINKED, 390)).toEqual([]);
        await page.setViewportSize({ width: 390, height: 844 });
        await expect(page.locator("figure.clover-canvas")).toHaveAttribute(
          "data-status",
          "ready",
        );
      }
      const view =
        where === "in the conversation" ? await appFrame(page) : page;
      const links = view.locator(".clover-passage a");
      await expect(links).toHaveCount(4);
      /** How far a link's top is under the foot of what is held over the words. */
      const clear = (at: number) =>
        links.nth(at).evaluate((link) => {
          const held = document.querySelector(".clover-story > *")!;
          return (
            link.getBoundingClientRect().top -
            held.getBoundingClientRect().bottom
          );
        });
      // Safari takes Tab to a link with Option alone.
      const back = browserName === "webkit" ? "Alt+Shift+Tab" : "Shift+Tab";
      await links.nth(3).focus();
      for (const at of [2, 1, 0]) {
        await page.keyboard.press(back);
        await expect(links.nth(at)).toBeFocused();
        await expect.poll(() => clear(at)).toBeGreaterThan(0);
        await expect(links.nth(at)).toBeInViewport({ ratio: 1 });
      }
    });

  /*
   * A tablet turned, or a page zoomed after it opened. WebKit before Safari 26.5 kept every
   * `@media` rule as it opened, on a page with a size container and a length in `vh` or
   * `vw` (its bug 307984), so the picture stayed over the words in a wide window, and held
   * in one too short for both (WCAG 1.4.10).
   */
  test("follows its window as that changes size, on the page it is exported to", async ({
    page,
  }) => {
    expect(await exported(page, LINKED, 390)).toEqual([]);
    await expect(page.locator("figure.clover-canvas")).toHaveAttribute(
      "data-status",
      "ready",
    );
    const lies = () =>
      page.evaluate(() => {
        const story = document.querySelector(".clover-story")!;
        const [held, words] = [...story.children].map((each) =>
          each.getBoundingClientRect(),
        );
        return {
          beside: words.left >= held.right,
          held: getComputedStyle(story.children[0]).position === "sticky",
          // A space of Clover's own that its stylesheet has smaller in a narrow window.
          inset: getComputedStyle(document.querySelector(".clover-layout")!)
            .getPropertyValue("--clover-inset")
            .trim(),
        };
      });
    const narrow = { beside: false, held: true, inset: "1rem" };
    const wide = { beside: true, held: true, inset: "1.618rem" };
    for (const [width, height, as] of [
      [390, 844, narrow],
      [1280, 800, wide],
      [1280, 300, { ...wide, held: false }],
      [390, 844, narrow],
    ] as const) {
      await page.setViewportSize({ width, height });
      await expect.poll(lies).toEqual(as);
    }
  });

  /*
   * A story of two works: each opens as its passages are come to, and its credit, under the
   * picture, stays in sight with it and is always the one shown.
   */
  const PHOTOGRAPH = `${LOCAL}/0007-string-formats.json`;
  const WORKS = {
    resource: RECORD,
    parts: [
      { part: "Body" },
      { part: "RequiredStatement" },
      told("John Dee stands before the Queen, his robe open."),
      told("The Queen watches from her chair.", "#xywh=300,350,520,620"),
      told("In Göttingen, a square.", undefined, PHOTOGRAPH),
      told("People cross it.", "#xywh=1000,1200,1400,1000"),
      told("And back to the Queen.", "#xywh=300,350,520,620", RECORD),
    ],
  };
  const DEE = "Wellcome Collection";
  const GOTTINGEN = "Glen Robson";
  /** What is read, whether the picture and its credit are in sight, and whose credit it is. */
  const credited = async (view: Page | Frame) => ({
    ...(await now(view)),
    ...(await view.evaluate(
      (names) => {
        const credit = document.querySelector("clover-required-statement")!;
        const { top, bottom, height } = credit.getBoundingClientRect();
        const within = document
          .querySelector("main[data-window]")
          ?.getBoundingClientRect() ?? { top: 0, bottom: innerHeight };
        const says = credit.textContent!;
        return {
          credits: names.find((name) => says.includes(name)) ?? says,
          creditInSight:
            height > 0 && top >= within.top - 1 && bottom <= within.bottom + 1,
        };
      },
      [DEE, GOTTINGEN],
    )),
  });
  const reads = (read: number, credits: string) => ({
    read,
    inSight: true,
    credits,
    creditInSight: true,
  });
  const goTo = (view: Page | Frame, at: number) =>
    view.evaluate((at) => {
      document
        .querySelectorAll(".clover-passage")
        [at].scrollIntoView({ block: "center" });
    }, at);

  for (const width of [900, 320])
    test(`goes from work to work in a frame ${width} pixels wide, each with its credit in sight`, async ({
      page,
    }) => {
      await open(page, { preview: { layout: WORKS }, width });
      expect((await answered(page)).answer).toMatchObject({
        ok: true,
        shown: true,
        works: [
          {
            address: PHOTOGRAPH,
            untrusted: true,
            canvases: [{ canvas: 1, width: 4032, height: 3024 }],
          },
        ],
      });
      await drawn(page);
      const view = await appFrame(page);
      for (const [at, credit] of [
        [0, DEE],
        [1, DEE],
        [2, GOTTINGEN],
        [3, GOTTINGEN],
        [4, DEE],
        [2, GOTTINGEN],
        [0, DEE],
      ] as const) {
        await goTo(view, at);
        await expect
          .poll(() => credited(view), { timeout: 15_000 })
          .toEqual(reads(at, credit));
      }
      expect(await overflow(page)).toBe(0);
      expect(await violations(page)).toEqual([]);
    });

  for (const [width, height] of [
    [1280, 800],
    [390, 844],
  ])
    test(`goes from work to work on the page it is exported to, ${width} pixels wide`, async ({
      page,
    }) => {
      expect(await exported(page, WORKS, width)).toEqual([]);
      await page.setViewportSize({ width, height });
      await expect(page.locator("figure.clover-canvas")).toHaveAttribute(
        "data-status",
        "ready",
      );
      for (const [at, credit] of [
        [1, DEE],
        [3, GOTTINGEN],
        [4, DEE],
        [2, GOTTINGEN],
      ] as const) {
        await goTo(page, at);
        await expect
          .poll(() => credited(page), { timeout: 15_000 })
          .toEqual(reads(at, credit));
      }
    });

  /*
   * A credit as long as a library's may be, with the terms the work is used by: the
   * picture has the larger share of what is held, whatever the width, and the credit
   * scrolls in the rest, by the keyboard too. It took all of the picture's height on a
   * phone, and ran on over the passages (2026-12-24; WCAG 1.4.10, 2.1.1).
   */
  const record = fixture("0029-metadata-anywhere");
  const TERMS =
    "Courtesy of the Libraries. The works on this web site, from material in the collections of the University Archives, are provided for use by its students, faculty and staff, and by other researchers visiting this site, for research consultation and scholarly purposes only. Further distribution or any commercial use of the images from this site is not permitted.";
  const LONG = {
    resource: {
      ...record,
      requiredStatement: {
        label: { en: ["Attribution"] },
        value: { en: [TERMS] },
      },
    },
    parts: [
      titled,
      { part: "Body" },
      { part: "RequiredStatement" },
      {
        part: "Passage",
        children: [
          {
            part: "Value",
            props: {
              format: "text/markdown",
              value: "Dee, as [his house](https://example.org/dee) had him.",
            },
          },
        ],
      },
      told("The Queen watches from her chair.", "#xywh=300,350,520,620"),
      told("The whole of it was painted long after both had died."),
    ],
  };
  /** How the picture and the credit share what is held, and what runs out of it. */
  const shared = (view: Page | Frame) =>
    view.evaluate(() => {
      const box = (selector: string) =>
        document.querySelector(selector)!.getBoundingClientRect();
      const [held, picture, words] = [
        ".clover-story-view",
        "figure.clover-canvas",
        ".clover-story-words",
      ].map(box);
      const passages = box(".clover-story > :last-child");
      return {
        picture: picture.height,
        larger: picture.height > words.height,
        apart: words.top >= picture.bottom - 1,
        within: words.bottom <= held.bottom + 1,
        // Where the page is at its start, the first words are after what is held.
        clear:
          passages.left >= held.right - 1 || passages.top >= held.bottom - 1,
      };
    });
  const SHARED = { larger: true, apart: true, within: true, clear: true };

  /** The same, with a pager between the picture and its credit. */
  const PAGED = {
    ...LONG,
    parts: LONG.parts.flatMap((part) =>
      "part" in part && part.part === "Body"
        ? [part, { part: "Items", props: { layout: "pager" } }]
        : [part],
    ),
  };

  for (const [width, layout, held] of [
    [900, LONG, "a long credit"],
    [768, LONG, "a long credit"],
    [390, LONG, "a long credit"],
    [320, LONG, "a long credit"],
    [390, PAGED, "a pager and a long credit"],
    [320, PAGED, "a pager and a long credit"],
  ] as const)
    test(`keeps its picture over ${held} in a frame ${width} pixels wide`, async ({
      page,
    }) => {
      await open(page, { preview: { layout }, width });
      await drawn(page);
      const view = await appFrame(page);
      await expect.poll(() => shared(view)).toMatchObject(SHARED);
      expect((await shared(view)).picture).toBeGreaterThan(
        layout === PAGED ? 100 : 120,
      );
      // All of the credit is reached by the keyboard, in its own box.
      const credit = view.getByRole("group", { name: "Details" });
      await credit.focus();
      await expect(credit).toBeFocused();
      const left = () =>
        credit.evaluate((box) =>
          Math.round(box.scrollHeight - box.clientHeight - box.scrollTop),
        );
      if (width < 400) expect(await left()).toBeGreaterThan(0);
      await scrollBy(page, "End", () =>
        expect.poll(left, SOON).toBeLessThanOrEqual(1),
      );
      expect(await overflow(page)).toBe(0);
      expect(await violations(page)).toEqual([]);
    });

  for (const [width, height, layout, held] of [
    [1280, 800, LONG, "a long credit"],
    [390, 844, LONG, "a long credit"],
    [320, 568, LONG, "a long credit"],
    [320, 568, PAGED, "a pager and a long credit"],
  ] as const)
    test(`keeps its picture over ${held} on the page it is exported to, ${width} pixels wide`, async ({
      page,
    }) => {
      expect(await exported(page, layout, width)).toEqual([]);
      await page.setViewportSize({ width, height });
      await expect(page.locator("figure.clover-canvas")).toHaveAttribute(
        "data-status",
        "ready",
      );
      await expect.poll(() => shared(page)).toMatchObject(SHARED);
      expect((await shared(page)).picture).toBeGreaterThan(120);
      // Opened zoomed in to 400%, nothing is held, and the credit is all there.
      await page.setViewportSize({ width: 320, height: 256 });
      await page.reload();
      await expect(page.locator("figure.clover-canvas")).toBeVisible();
      await expect
        .poll(() =>
          page
            .getByRole("group", { name: "Details" })
            .evaluate((box) => box.scrollHeight - box.clientHeight),
        )
        .toBeLessThanOrEqual(1);
      const zoomed = await shared(page);
      expect(zoomed).toMatchObject({ apart: true, within: true, clear: true });
      expect(zoomed.picture).toBeGreaterThan(90);
    });

  /** The other ways a layout may hold a credit with its picture. */
  const [, , credit, ...rest] = LONG.parts;
  const PAGER = { part: "Items", props: { layout: "pager" } };
  const framed = (...children: unknown[]) => ({
    element: "section",
    props: { style: { background: "#eee" } },
    children,
  });
  for (const [says, ...held] of [
    ["a credit and then a pager", { part: "Body" }, credit, PAGER],
    ["a strip and a credit", { part: "Body" }, { part: "Items" }, credit],
    ["a credit in a box with it", framed({ part: "Body" }, credit)],
    ["a credit after its box", framed({ part: "Body" }), credit],
    [
      "steps and a credit",
      { part: "Body" },
      { part: "Previous" },
      { part: "Position" },
      { part: "Next" },
      credit,
    ],
    [
      "a credit beside a download",
      { part: "Body" },
      { element: "footer", children: [credit, { part: "Download" }] },
    ],
  ])
    test(`shows its picture, all that is held and what is read, with ${says}`, async ({
      page,
    }) => {
      const layout = { ...LONG, parts: [...held, ...rest] };
      expect(await exported(page, layout, 390)).toEqual([]);
      for (const [width, height] of [
        [390, 844],
        [320, 568],
      ]) {
        await page.setViewportSize({ width, height });
        await page.reload();
        await expect(page.locator("figure.clover-canvas")).toHaveAttribute(
          "data-status",
          "ready",
        );
        const lies = () =>
          page.evaluate(() => {
            const held = document.querySelector(".clover-story > *")!;
            const { bottom } = held.getBoundingClientRect();
            const below = (selector: string) =>
              [...held.querySelectorAll(selector)].map((each) =>
                Math.round(each.getBoundingClientRect().bottom - bottom),
              );
            return {
              picture: held.querySelector("figure")!.clientHeight,
              past: Math.max(...below(".clover-story-words, .clover-items")),
              words: held.querySelectorAll(".clover-story-words").length,
            };
          });
        // A strip's focus ring has 4px around it.
        await expect.poll(async () => (await lies()).past).toBeLessThan(5);
        expect(await lies()).toMatchObject({ words: 1 });
        expect((await lies()).picture).toBeGreaterThan(50);
        // A passage come to is under nothing (WCAG 2.4.11).
        await page
          .locator(".clover-passage")
          .nth(1)
          .evaluate((passage) => passage.scrollIntoView({ block: "start" }));
        await expect
          .poll(() =>
            page.evaluate(() => {
              const words = document
                .querySelectorAll(".clover-passage p")[1]
                .getBoundingClientRect();
              const held = document
                .querySelector(".clover-story > *")!
                .getBoundingClientRect();
              return words.top >= held.bottom - 1;
            }),
          )
          .toBe(true);
      }
    });

  test("has no room and no stop for a credit the work has none of", async ({
    page,
  }) => {
    const resource = { ...LONG.resource, requiredStatement: undefined };
    expect(await exported(page, { ...LONG, resource }, 390)).toEqual([]);
    await expect(page.locator("figure.clover-canvas")).toHaveAttribute(
      "data-status",
      "ready",
    );
    await expect(page.locator(".clover-story-words")).toHaveCount(1);
    await expect(page.locator(".clover-story-words")).toBeHidden();
    // A picture alone is something, as React's Thumbnail and Logo are; what is shut is not.
    const shows = (html: string) =>
      page.locator(".clover-story-words").evaluate((words, html) => {
        const kept = words.innerHTML;
        words.innerHTML = html;
        const { display } = getComputedStyle(words);
        words.innerHTML = kept;
        return display !== "none";
      }, html);
    expect(await shows('<img alt="A lion" />')).toBe(true);
    expect(await shows("<div><p>Words</p></div>")).toBe(true);
    expect(await shows("<div hidden><p>Words</p><img /></div>")).toBe(false);
    expect(await shows('<div class="clover-group"><i></i></div>')).toBe(false);
    expect(
      await page.evaluate(() =>
        Math.round(
          document.querySelector(".clover-story-view")!.clientHeight -
            document.querySelector("figure.clover-canvas")!.clientHeight,
        ),
      ),
    ).toBe(0);
  });

  test("underlines a link in its words on a page whose reset takes that away", async ({
    page,
  }) => {
    expect(await exported(page, LONG, 1280)).toEqual([]);
    // Tailwind's reset, in a layer before Clover's, as a page that has both gives them.
    await page.evaluate(() => {
      const reset = document.createElement("style");
      reset.textContent =
        "@layer base { a { color: inherit; text-decoration: inherit; } }";
      document.head.prepend(reset);
    });
    const link = page.getByRole("link", { name: "his house" });
    await expect(link).toHaveCSS("text-decoration-line", "underline");
    expect(
      await link.evaluate(
        (a) =>
          getComputedStyle(a).color !==
          getComputedStyle(a.parentElement!).color,
      ),
    ).toBe(true);
  });

  test("goes to each place at once where the system asks for less motion", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, { preview: { layout: STORY }, width: 900 });
    await drawn(page);
    const view = await appFrame(page);
    await expect.poll(() => now(view)).toEqual({ read: 0, inSight: true });
    // The first the view is seen to move, it is at the passage's place: no glide.
    const { x, y, w, h } = await view.evaluate(async () => {
      const passage = document.querySelectorAll(".clover-passage")[1];
      const frame = () => new Promise((then) => requestAnimationFrame(then));
      const root = document.querySelector("clover-root") as unknown as {
        clover: {
          viewport: {
            get: () => {
              region: { x: number; y: number; w: number; h: number };
            };
          };
        };
      };
      const at = () => root.clover.viewport.get().region;
      const before = JSON.stringify(at());
      passage.scrollIntoView({ block: "start" });
      while (JSON.stringify(at()) === before) await frame();
      return at();
    });
    // All of the place is in it, as large as the view holds it, and never past the picture.
    expect(x).toBeLessThanOrEqual(300);
    expect(x + w).toBeGreaterThanOrEqual(300 + 520);
    expect(y).toBeLessThanOrEqual(350);
    expect(y + h).toBeGreaterThanOrEqual(350 + 620);
    expect(Math.max(520 / w, 620 / h)).toBeGreaterThan(0.97);
  });
});

/*
 * A height in shares of the window (`80vh`), as a page has them: a conversation's frame is
 * as tall as what it holds, so such a box grew with its frame, without end.
 */
/*
 * Written as pages are every day, a view had no picture in it, or a sliver of one
 * (2026-12-23): bare in a row, told to be all of a height nothing gives, or to grow into
 * one. Each is as large as a view needs, 16rem or more (`docs/lib/compose/room.ts`).
 */
test("gives a view room wherever a layout puts it", async ({ page }) => {
  const row = { display: "flex" };
  const column = { display: "flex", flexDirection: "column" };
  const words = { part: "Metadata" };
  for (const [name, parts] of Object.entries({
    "bare in a row": [
      {
        element: "div",
        props: { style: row },
        children: [{ part: "Body" }, words],
      },
    ],
    "all of a height nothing gives": [
      { part: "Body", props: { style: { height: "100%" } } },
      words,
    ],
    "growing into one": [
      {
        element: "div",
        props: { style: column },
        children: [{ part: "Body", props: { style: { flex: 1 } } }, words],
      },
    ],
  }))
    for (const width of [900, 360]) {
      await open(page, {
        preview: { layout: { resource: RECORD, parts: [titled, ...parts] } },
        width,
      });
      await drawn(page);
      const [body] = await boxes(page, "clover-body");
      const said = `${name}, ${width} pixels wide`;
      expect(body.bottom - body.top, said).toBeGreaterThanOrEqual(255);
      expect(body.right - body.left, said).toBeGreaterThanOrEqual(255);
      expect(await overflow(page), said).toBe(0);
    }
});

test("keeps a layout with a height in shares of the window to a window of its own", async ({
  page,
}) => {
  await open(page, {
    preview: {
      layout: {
        resource: RECORD,
        parts: [
          titled,
          { part: "Body", props: { style: { height: "80vh" } } },
          { part: "Metadata" },
        ],
      },
    },
    width: 900,
  });
  await drawn(page);
  const view = await appFrame(page);
  const tall = () => view.evaluate(() => innerHeight);
  await expect.poll(tall).toBeLessThan(900);
  const settled = await tall();
  await page.waitForTimeout(500);
  expect(await tall()).toBe(settled);
  // What is past its foot is a scroll away, by the keyboard too.
  const box = view.locator("main[data-window]");
  await box.focus();
  await scrollBy(page, "End", () =>
    expect(view.locator("clover-metadata")).toBeInViewport(SOON),
  );
  expect(await violations(page)).toEqual([]);
});

/*
 * What a person is shown is what they get as files: the answer gives the model the layout
 * on screen (`layout`), and exported as given, it is that page, part for part (Mat,
 * 2026-12-21). Clover's release, which a page loads from jsDelivr, is this build.
 */
test.describe("the layout on screen, exported as the answer gives it", () => {
  /**
   * What the view is to a reader: its parts in order, each with what it says. Views side
   * by side are numbered by a conversation, each a group so named, its landmarks after it
   * ("Items 1 / 2"), and named by a page as it likes: here as they read without. The
   * title is a page's own `h1`, where a conversation's frame has it as an `h2`, and each
   * title under one over several works is a level higher there too (`raised`).
   */
  const read = async (view: Locator, raised = false) => {
    const lines: string[] = [];
    let group = false;
    for (const line of (await view.ariaSnapshot()).split("\n")) {
      if (!line.startsWith("  ")) group = false;
      if (/^- group "\d \/ \d":$/.test(line)) {
        group = true;
        continue;
      }
      // Full screen is a page's to give, never a conversation's (`NO_FULL_SCREEN`).
      if (/^\s*- button "Full screen"/.test(line)) continue;
      lines.push(
        (group ? line.slice(2) : line)
          .replace(/ \d \/ \d"(?=:?$)/, '"')
          .replace(
            / \[level=(\d)\]$/,
            (as, level) =>
              ` [level=${raised || level === "1" ? Number(level) + 1 : level}]`,
          ),
      );
    }
    return lines;
  };

  /**
   * And how it lies on the page: the edges of each work's title and Body, across the room
   * the page gives it; the space between the two, which the layout gives (`space.ts`),
   * down it; and the margins of each heading and paragraph, Clover's own. A Body's height
   * is the frame's to give, or the window's.
   */
  const lies = (page: Frame | Page) =>
    page.evaluate(() => {
      const boxes = (selector: string) =>
        [...document.querySelectorAll(`main ${selector}`)].map((element) =>
          element.getBoundingClientRect(),
        );
      const titles = boxes("clover-root clover-label > :is(h1, h2, h3)");
      const bodies = boxes("figure.clover-canvas");
      const main = document.querySelector("main")!;
      const from =
        main.getBoundingClientRect().left +
        parseFloat(getComputedStyle(main).paddingLeft);
      return {
        across: [...titles, ...bodies].map(({ left, right }) => [
          Math.round(left - from),
          Math.round(right - from),
        ]),
        between: bodies.map(({ top }, at) =>
          Math.round(top - titles[at].bottom),
        ),
        // The app's own status is beside the layout, in a conversation alone.
        margins: [
          ...document.querySelectorAll(
            "main > :not(#status) :is(h1, h2, h3, h4, h5, h6, p)",
          ),
        ].map((element) => getComputedStyle(element).margin),
      };
    });

  for (const [name, preview, count] of [
    [
      "beside what was asked for",
      {
        resource: `${LOCAL}/0266-full-canvas-annotation.json`,
        needs: ["annotations"],
      },
      1,
    ],
    [
      "opened at an annotation made in the conversation",
      {
        resource: LOCAL_BOOK,
        annotations: [{ text: "The frontispiece.", canvas: 2, region: REGION }],
      },
      1,
    ],
    [
      "side by side, each under its title and what they are together",
      {
        resources: [LOCAL_BOOK, LOCAL_SECOND],
        needs: ["compare"],
        title: PAGE_TITLE,
        context: ["Opens from the left.", "Opens from the right."],
      },
      2,
    ],
    // Neither part its resource has nothing for takes a space between the two.
    ["with parts its resource has nothing for", { layout: DESCRIBED }, 1],
  ] as const)
    test(`is that page, ${name}`, async ({ page }) => {
      await open(page, { preview });
      await drawn(page, count);
      const { answer } = await answered(page);
      const shown = await read(app(page).locator("main > :not(#status)"));
      expect(shown.length).toBeGreaterThan(5);
      const frame = await appFrame(page);
      const lay = await lies(frame);
      expect(lay.across).toHaveLength(2 * count);
      // The window that gives the layout as much room as the frame did: a page has more of
      // it around a layout of parts, a twentieth of its width on each side, here.
      const [width, room] = await frame.evaluate(() => [
        innerWidth,
        parseFloat(
          getComputedStyle(document.querySelector("main")!).paddingLeft,
        ),
      ]);
      const wide = room ? Math.round((width - 2 * room) / 0.9) : width;

      // A layout shown as the call gave it is not given back: the model has it.
      const errors = await exported(
        page,
        answer.layout ?? ("layout" in preview && preview.layout),
        wide,
      );
      const main = page.locator("main > *");
      await expect(main.locator("figure.clover-canvas")).toHaveCount(count);
      await expect.poll(() => read(main, count > 1)).toEqual(shown);
      await expect.poll(() => lies(page)).toEqual(lay);
      expect(errors).toEqual([]);
    });
});

test.describe("what does not hold", () => {
  for (const { name, preview, at } of [
    {
      name: "a layout",
      preview: {
        layout: {
          resource: LOCAL_BOOK,
          parts: [{ part: "Tab", props: { label: "About" } }],
        },
      },
      at: "parts[0]",
    },
    {
      name: "a place the resource lacks",
      preview: { resource: LOCAL_BOOK, at: { canvas: 9 } },
      at: "at.canvas",
    },
    {
      name: "an annotation past its Canvas",
      preview: {
        resource: LOCAL_BOOK,
        annotations: [{ text: "Off the page.", region: [0, 0, 9000, 9000] }],
      },
      at: "annotations[0].region",
    },
    {
      name: "a place by a name no annotation takes",
      preview: {
        resource: LOCAL_BOOK,
        annotations: [{ text: "The clasp.", xywh: REGION }],
      },
      at: "annotations[0].xywh",
    },
    {
      name: "an argument the tool does not take",
      preview: { resource: LOCAL_BOOK, region: REGION },
      at: "region",
    },
  ]) {
    test(`shows nothing for ${name}, as the tool says what to fix`, async ({
      page,
    }) => {
      await open(page, { preview });
      const { answer, failed, view } = await answered(page);
      expect(failed).toBe(true);
      expect(answer).toMatchObject({
        ok: false,
        issues: [{ level: "error", at }],
      });
      expect(view).toBeUndefined();
      const viewer = app(page);
      await expect(viewer.getByRole("status")).toHaveText(NOTHING);
      await expect(viewer.locator("clover-root, clover-viewer")).toHaveCount(0);
    });
  }
});

test("gives a client that has not said it shows MCP Apps the code and a link, and no view", async ({
  page,
}) => {
  await open(page, { apps: 0, preview: { resource: LOCAL_BOOK } });
  const { answer, failed, view } = await answered(page);
  expect(failed).toBe(false);
  expect(view).toBeUndefined();
  expect(answer).toMatchObject({
    ok: true,
    shows: "the Viewer (Document)",
    shown: false,
  });
  expect(String(answer.code)).toContain(`iiifContent="${LOCAL_BOOK}"`);
  expect(String(answer.code)).toContain("template={Document}");
  const link = new URL(String(answer.link)).searchParams;
  expect(link.get("iiif-content")).toBe(LOCAL_BOOK);
  expect(link.get("t")).toBe("document");
});

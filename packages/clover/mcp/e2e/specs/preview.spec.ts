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
  LOCAL,
  LOCAL_BOOK,
  LOCAL_VIDEO,
  LOCAL_SECOND,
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

/*
 * `clover_preview_layout`, from the tool to the frame: the test host asks the ready
 * server as it was built (`dist/mcp/bin.mjs`, over stdio, through `e2e/serve.mjs`), and
 * sends the app its answer as a host does. The server reads a resource with its own
 * requests, so each is one of Clover's fixtures as the test host serves it; what the
 * frame asks for besides (pictures, image services) is answered by routing.
 */

const BOOK_TITLE = "Simple Manifest - Book";
const SECOND_TITLE = "Book with Right-to-Left Viewing Direction";
/** The label of the page annotations made in a conversation are listed in. */
const CONVERSATION = "From this conversation";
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

  // The title, the Body and Items: a space between each, all to one edge, in the frame.
  const [title, body, items] = await boxes(
    page,
    "clover-label > *, clover-body, clover-items",
  );
  expect(body.top - title.bottom).toBe(16);
  expect(items.top - body.bottom).toBe(16);
  expect([body.left, items.left]).toEqual([title.left, title.left]);
  expect(title.left).toBeGreaterThan(0);
  expect(await overflow(page)).toBe(0);
  expect(await violations(page)).toEqual([]);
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
    // Its style, a property at a time, as CSS writes each.
    expect(
      await record.evaluate((aside: HTMLElement) => ({
        written: aside.getAttribute("style"),
        widest: getComputedStyle(aside).maxWidth,
        above: getComputedStyle(aside).paddingTop,
      })),
    ).toEqual({
      written: "max-width: 480px; padding-top: 8px;",
      widest: "480px",
      above: "8px",
    });

    // The header, the Body and the aside a space apart, and so the parts in the aside.
    const [head, body, aside] = await boxes(
      page,
      "header.head, clover-body, aside#record",
    );
    expect(body.top - head.bottom).toBe(16);
    expect(aside.top - body.bottom).toBe(16);
    expect(aside.right - aside.left).toBe(480);
    const [metadata, statement] = await boxes(
      page,
      "clover-metadata, clover-required-statement",
    );
    expect(statement.top - metadata.bottom).toBe(16);
    expect(await overflow(page)).toBe(0);
    expect(await violations(page)).toEqual([]);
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
    expect(second.left - first.right).toBe(16);
    expect(await overflow(page)).toBe(0);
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
    expect(await toldLast(page)).toMatch(
      /^The user has navigated to this Manifest/,
    );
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
      expect(await violations(page)).toEqual([]);
    });
});

test("opens at an annotation made in the conversation, picked, with its words on the Body", async ({
  page,
}) => {
  const words = "The frontispiece, as the book opens.";
  await open(page, {
    preview: {
      resource: LOCAL_BOOK,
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
    annotations: { added: 2, listedUnder: CONVERSATION },
  });

  const viewer = app(page);
  await expect(
    viewer.getByRole("heading", { level: 2, name: BOOK_TITLE }),
  ).toBeVisible();
  // The page the annotations are in, by its label, as what the Viewer walks.
  await expect(viewer.getByText(CONVERSATION).first()).toBeVisible();
  // The second Canvas, where the first annotation is, and its words beside its region.
  await drawn(page);
  await expect(
    viewer
      .getByRole("listbox", { name: "Items" })
      .getByRole("option", { selected: true }),
  ).toContainText("Frontispiece");
  await expect(viewer.getByText(words).first()).toBeVisible();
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
    annotations: { added: 1, listedUnder: CONVERSATION },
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
  await expect(viewer.getByText(CONVERSATION).first()).toBeVisible();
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
    // Spaced as Clover's templates are (`space.ts`): the title `m` over the Split, and
    // the list the region's inset from the bar, clear of the area its handle takes to
    // grab, as Default's Panel is from its Body, while the Body runs to the bar.
    const [title, split] = await boxes(page, "clover-label > *, clover-split");
    expect(split.top - title.bottom).toBe(16);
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

  test("floats what sits beside the Body over it in a frame 320 pixels wide", async ({
    page,
  }) => {
    await open(page, { preview, width: 320 });
    await drawn(page);
    const viewer = app(page);
    const listed = viewer.locator("clover-annotations");
    await expect(listed).toBeHidden();
    // The Body's own toggle opens it over the Body.
    const toggle = viewer.getByRole("button", { name: "More information" });
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(
      listed.locator(".clover-annotations-text", { hasText: COMMENT }),
    ).toBeVisible();
    // Its list the region's inset, a small screen's, in from its inner edge, where its
    // grip is.
    await expect(viewer.locator("#annotations-pane")).not.toHaveAttribute(
      "data-shutting",
    );
    const [pane, list] = await boxes(
      page,
      "#annotations-pane, clover-annotations",
    );
    expect(list.left - pane.left).toBeGreaterThanOrEqual(16);
    expect(await overflow(page)).toBe(0);
    expect(await violations(page)).toEqual([]);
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
 * The figure shown over a view numbered by its place, as its style gives it: the text,
 * then what assistive technology is given of it, which is nothing. Firefox gives the
 * style as written, `attr(aria-label)`, where Chromium and WebKit give the text it comes
 * to, so the attribute is read in its place. It shows the figure and leaves it unread
 * all the same (2026-12-18: a screenshot of each browser, and Firefox's own
 * accessibility tree, the figure's text empty in the group named by it).
 */
const shownOver = (view: Locator) =>
  view.evaluate((element) =>
    getComputedStyle(element, "::before").content.replace(
      /^attr\(\s*([\w-]+)\s*\)/,
      (_, name: string) => JSON.stringify(element.getAttribute(name) ?? ""),
    ),
  );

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
    // Both views' controls, the first view's before the second's, then out.
    const within = stops.filter(Boolean);
    expect(within.filter((stop) => stop === "Zoom in")).toHaveLength(2);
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
      "`layout` is what is shown: as it is, clover_export_layout writes its files and clover_compose_layout its code, and changed, it can be shown again.",
      "Shown in the conversation by the viewer app, which says what loaded, or what could not, once it is on screen.",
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
      /^Styled as asked, in the host's theme: the accent #4e2a84 in a light view, and (#[0-9a-f]{6}), filling a control with #4e2a84, in a dark one\.$/.exec(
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

  test("is the page's CSS, in the code a client that shows no MCP Apps is given", async ({
    page,
  }) => {
    await open(page, {
      apps: 0,
      preview: { resource: LOCAL_BOOK, styling: { theme: "dark" } },
    });
    const { answer, view } = await answered(page);
    expect(view).toBeUndefined();
    expect((answer.notes as string[])[0]).toMatch(
      /^Styled as asked: the dark palette\. In a page it is the page's CSS: :root \{ color-scheme: dark; /,
    );
  });
});

/*
 * What a person is shown is what they get as files: the answer gives the model the layout
 * on screen (`layout`), and exported as given, it is that page, part for part (Mat,
 * 2026-12-21). Clover's release, which a page loads from jsDelivr, is this build.
 */
test.describe("the layout on screen, exported as the answer gives it", () => {
  /** A page of the test host's own, as a person opens the file they saved. */
  const EXPORTED = "/exported/index.html";

  /**
   * What the view is to a reader: its parts in order, each with what it says. Views side
   * by side are numbered by a conversation, each a group so named, its landmarks after it
   * ("Items 1 / 2"), and named by a page as it likes: here as they read without.
   */
  const read = async (view: Locator) => {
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
        (group ? line.slice(2) : line).replace(/ \d \/ \d"(?=:?$)/, '"'),
      );
    }
    return lines;
  };

  /**
   * And how it lies on the page: the edges of each title and each Body, across it; the
   * space between the two, which the layout gives (`space.ts`), down it; and the margins
   * of each heading and paragraph, Clover's own. A Body's height is the frame's to give,
   * or the window's.
   */
  const lies = (page: Frame | Page) =>
    page.evaluate(() => {
      const boxes = (selector: string) =>
        [...document.querySelectorAll(`main ${selector}`)].map((element) =>
          element.getBoundingClientRect(),
        );
      const titles = boxes("h2");
      const bodies = boxes("figure.clover-canvas");
      return {
        across: [...titles, ...bodies].map(({ left, right }) => [
          Math.round(left),
          Math.round(right),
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
      "side by side, each under its title",
      { resources: [LOCAL_BOOK, LOCAL_SECOND], needs: ["compare"] },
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
      const width = await frame.evaluate(() => innerWidth);

      const result = await page.request.get("/tool.json", {
        params: {
          name: "clover_export_layout",
          arguments: JSON.stringify({
            // A layout shown as the call gave it is not given back: the model has it.
            layout: answer.layout ?? ("layout" in preview && preview.layout),
            title: "What was shown",
            formats: ["html"],
          }),
        },
      });
      const { files } = JSON.parse((await result.json()).content[0].text);
      expect(files.map(({ path }: { path: string }) => path)).toEqual([
        "index.html",
      ]);
      await page.route(`**${EXPORTED}`, (route) =>
        route.fulfill({ contentType: "text/html", body: files[0].content }),
      );
      await page.route(/^https:\/\/cdn\.jsdelivr\.net\//, (route) => {
        const [, path] = /\/@nulib\/clover@[^/]+\/(dist\/[\w./-]+)$/.exec(
          route.request().url(),
        )!;
        return route.fulfill({
          contentType: path.endsWith(".css") ? "text/css" : "text/javascript",
          headers: { "Access-Control-Allow-Origin": "*" },
          body: readFileSync(resolve(__dirname, "../../..", path)),
        });
      });
      const errors: string[] = [];
      page.on("pageerror", ({ message }) => errors.push(message));
      // A window as wide as the conversation's frame, and tall enough not to scroll.
      await page.setViewportSize({ width, height: 2000 });
      await page.goto(EXPORTED);
      await expect(page).toHaveTitle("What was shown");
      const main = page.locator("main > *");
      await expect(main.locator("figure.clover-canvas")).toHaveCount(count);
      await expect.poll(() => read(main)).toEqual(shown);
      await expect.poll(() => lies(page)).toEqual(lay);
      expect(errors).toEqual([]);
    });
});

test.describe("what does not hold", () => {
  for (const { name, preview, at } of [
    {
      name: "a layout",
      preview: { layout: { resource: LOCAL_BOOK, parts: [{ part: "Tab" }] } },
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

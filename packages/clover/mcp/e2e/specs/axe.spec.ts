import { createRequire } from "node:module";

import { type Frame, type Page, expect, test } from "@playwright/test";

import {
  AS_CLAUDE,
  BOOK,
  FIXTURES,
  GONE,
  LEAFLET,
  LOCAL,
  LOCAL_BOOK,
  LOCAL_PICTURES,
  LOCAL_SECOND,
  LOCAL_SOUND,
  LOCAL_STREAM,
  LOCAL_VIDEO,
  MAPPED,
  NOTES,
  OLD_BOOK,
  OLD_TITLE,
  PAGE,
  PICTURES_TITLE,
  PLACE,
  REPORT,
  SERVICE,
  SHEET,
  SHELF,
  UNREAD_VIDEO,
  WITH_SERVER,
  type Asked,
  app,
  appFrame,
  json,
  open,
  others,
  pdfPlace,
  shelved,
} from "./host";

// As @nulib/clover's own suite finds it: in the tree, with ESLint's accessibility rules.
const axePath = createRequire(__filename).resolve("axe-core/axe.min.js");

/**
 * What axe finds wrong in a document, of any impact. `rules` turns a rule off where it
 * does not fit the document. Axe 4.11 does not know that a table may have a `caption` of
 * its own (ARIA 1.2), as a PDF's may, so that is not counted.
 */
async function audit(frame: Frame | Page, rules: Record<string, object> = {}) {
  await frame.addScriptTag({ path: axePath });
  return frame.evaluate(async (rules) => {
    type Found = {
      id: string;
      impact: string;
      nodes: { target: string[]; failureSummary?: string }[];
    };
    const { violations } = (await (
      window as unknown as {
        axe: {
          run(
            context: Document,
            options: object,
          ): Promise<{ violations: Found[] }>;
        };
      }
    ).axe.run(document, { resultTypes: ["violations"], rules })) as {
      violations: Found[];
    };
    return violations
      .map(({ id, impact, nodes }) => ({
        id,
        impact,
        nodes: nodes
          .map((node) => `${node.target.join(" ")} — ${node.failureSummary}`)
          .filter((said) => !/not allowed: \[role=caption\]\s*$/.test(said))
          .slice(0, 5),
      }))
      .filter(({ nodes }) => nodes.length);
  }, rules);
}

/*
 * The app's document is a frame in a host's page, never a page: its first heading is the
 * Viewer's title, an `h2`, under whatever the host's page has for its own. axe asks a
 * first-level heading of the document it is run in, which here is the frame's.
 */
const IN_A_FRAME = { "page-has-heading-one": { enabled: false } };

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

/** A state of the app in a host's frame: what to open, and what to do before looking. */
type State = {
  name: string;
  asked: Asked;
  answers?: Parameters<typeof open>[2];
  ready(page: Page): Promise<unknown>;
  /** It shows no resource, so no look a conversation asked for is worn for it. */
  bare?: true;
};

const titled = (name: string) => (page: Page) =>
  expect(app(page).getByRole("heading", { level: 2, name })).toBeVisible();

/** The Body has its image drawn. */
const shown = (page: Page) =>
  expect(app(page).locator("figure.clover-canvas")).toHaveAttribute(
    "data-status",
    "ready",
  );

/** Every Body of a view has, each brought into view, as one below the window waits. */
const allShown = async (page: Page, count: number) => {
  const figures = app(page).locator("figure.clover-canvas");
  await expect(figures).toHaveCount(count);
  for (let at = 0; at < count; at++) {
    await figures.nth(at).scrollIntoViewIfNeeded();
    await expect(figures.nth(at)).toHaveAttribute("data-status", "ready");
  }
};

/** A PDF is at rest on a page, its words over it, a heading by its tags among them. */
const pdfShown = async (page: Page, at: string, heading: string) => {
  const view = app(page).locator(".clover-pdf");
  await expect(view).toHaveAttribute("data-status", "ready");
  await expect(pdfPlace(page)).toHaveText(at);
  await expect(
    view
      .getByRole("group", { name: new RegExp(`(^| )${at}$`) })
      .getByRole("heading", { name: heading, exact: true }),
  ).toHaveCount(1);
};

/*
 * What `clover_preview_layout` shows, asked of the ready server as it was built
 * (`preview`): the Viewer in each template, a layout of parts, one with the page's own
 * elements around them, resources and places side by side, an annotation made in the
 * conversation, a video opened at one's time, the Map component over what the viewer's
 * server read for it, a PDF it read at the page an answer is on, and a layout that does
 * not hold.
 */
const BOOK_TITLE = "Simple Manifest - Book";
const ANNOTATED = "The frontispiece, as the book opens.";
const PARTS = [
  { part: "Label", props: { as: "h2" } },
  { part: "Body" },
  { part: "Items" },
];

/**
 * The docs' bicycle catalog, as the fixtures copy it: Ranges, a search service and
 * annotations, so Contents, Search, Annotations and the Panel each show, landmarks and
 * all. Its Canvases have placeholders, which a Body shows until asked for the view.
 */
const PAGED = `${LOCAL}/mocks/paged/manifest.json`;
const PAGED_TITLE =
  "Portfolio of illustrations showing the White bicycles : then and now";

/** Views side by side, each named by its place among them, "1 / 2". */
const PLACES = ["1 / 2", "2 / 2"];
const PREVIEWS: State[] = [
  {
    name: "two works compared, with a title and a line about each",
    asked: {
      preview: {
        resources: [LOCAL_BOOK, LOCAL_SECOND],
        title: "Two books, opened from either side",
        context: ["Read from the left.", "Read from the right."],
      },
    },
    ready: async (page) => {
      await titled("Two books, opened from either side")(page);
      await expect(app(page).getByText("Read from the right.")).toBeVisible();
    },
  },
  {
    name: "what an answer says, under its picture on a phone",
    asked: {
      preview: {
        resource: LOCAL_BOOK,
        annotations: [{ text: "Start here: the cover.", canvas: 1 }],
      },
      width: 390,
    },
    ready: async (page) => {
      await titled(BOOK_TITLE)(page);
      await expect(
        app(page).locator(".clover-annotations-text", {
          hasText: "Start here: the cover.",
        }),
      ).toBeVisible();
    },
  },
  {
    name: "the Viewer in the Document template",
    asked: {
      preview: {
        resource: LOCAL_BOOK,
        layout: { viewer: { template: "document" } },
      },
    },
    ready: (page) => titled(BOOK_TITLE)(page),
  },
  {
    name: "the Viewer in the Gallery template",
    asked: {
      preview: {
        resource: LOCAL_BOOK,
        layout: { viewer: { template: "gallery" } },
      },
    },
    ready: (page) => titled(BOOK_TITLE)(page),
  },
  {
    name: "an item opened from the Gallery's grid",
    asked: {
      preview: {
        resource: LOCAL_BOOK,
        layout: { viewer: { template: "gallery" } },
      },
    },
    ready: async (page) => {
      await titled(BOOK_TITLE)(page);
      await app(page).getByRole("option").first().click();
      await shown(page);
    },
  },
  {
    name: "a layout of parts",
    asked: { preview: { layout: { resource: LOCAL_BOOK, parts: PARTS } } },
    ready: async (page) => {
      await titled(BOOK_TITLE)(page);
      await shown(page);
    },
  },
  {
    name: "a layout of parts in a frame 320 pixels wide",
    asked: {
      preview: { layout: { resource: LOCAL_BOOK, parts: PARTS } },
      width: 320,
    },
    ready: async (page) => {
      await titled(BOOK_TITLE)(page);
      await shown(page);
    },
  },
  ...[900, 320].map((width) => ({
    name: `a story that follows the scroll, in a frame ${width} pixels wide`,
    asked: {
      preview: {
        layout: {
          resource: LOCAL_BOOK,
          parts: [
            PARTS[0],
            { part: "Body" },
            ...[undefined, "#xywh=200,300,600,400", undefined].map(
              (target, index) => ({
                part: "Passage",
                ...(target && { props: { target } }),
                children: [
                  ...(target
                    ? [{ part: "Label", props: { label: "Its title page" } }]
                    : []),
                  {
                    part: "Value",
                    props: { as: "p", value: `The book, part ${index + 1}.` },
                  },
                ],
              }),
            ),
            { part: "RequiredStatement" },
          ],
        },
      },
      width,
    },
    ready: async (page: Page) => {
      await titled(BOOK_TITLE)(page);
      await shown(page);
    },
  })),
  {
    name: "a layout with the page's own elements around its parts",
    asked: {
      preview: {
        layout: {
          resource: `${LOCAL}/0029-metadata-anywhere.json`,
          parts: [
            { element: "header", children: [PARTS[0]] },
            { part: "Body" },
            {
              element: "aside",
              props: { style: { maxWidth: 480 } },
              children: [{ part: "Metadata" }, { part: "RequiredStatement" }],
            },
          ],
        },
      },
    },
    ready: async (page) => {
      await titled(
        "John Dee performing an experiment before Queen Elizabeth I.",
      )(page);
      await shown(page);
      await expect(
        app(page).locator("aside clover-required-statement"),
      ).toContainText("Wellcome Collection");
    },
  },
  /* A box of words that scrolls, which takes the keyboard's focus: named, with a role. */
  {
    name: "a work's record beside the Body",
    asked: {
      preview: {
        resource: `${LOCAL}/0029-metadata-anywhere.json`,
        needs: ["what the library says about it"],
      },
    },
    ready: async (page) => {
      await shown(page);
      const record = app(page).getByRole("group", { name: "Details" });
      await expect(record.locator("clover-required-statement")).toContainText(
        "Wellcome Collection",
      );
      await record.focus();
    },
  },
  {
    name: "two works' records, each under its own, side by side",
    asked: {
      preview: {
        resources: [`${LOCAL}/0029-metadata-anywhere.json`, LOCAL_SECOND],
        needs: ["compare", "dates and who made them"],
      },
    },
    ready: async (page) => {
      await allShown(page, 2);
      await expect(
        app(page).locator("clover-required-statement").first(),
      ).toContainText("Wellcome Collection");
    },
  },
  {
    name: "resources side by side",
    asked: {
      preview: {
        layout: {
          resources: [LOCAL_BOOK, LOCAL_SECOND],
          parts: PARTS.slice(0, 2),
        },
      },
    },
    ready: async (page) => {
      await titled(BOOK_TITLE)(page);
      await titled("Book with Right-to-Left Viewing Direction")(page);
      await allShown(page, 2);
    },
  },
  /*
   * Each view's landmarks named by their own words and then by its number (Mat,
   * 2026-12-18: "Number each view"), so no two are alike (`landmark-unique`); each
   * Canvas's annotations a group, no landmark.
   */
  {
    name: "resources side by side with the same label, each numbered, their landmarks told apart",
    asked: {
      preview: {
        layout: {
          resources: [PAGED, PAGED],
          parts: [
            PARTS[0],
            { part: "Body", props: { placeholder: false } },
            { part: "Items", props: { layout: "pager" } },
            { part: "Contents" },
            { part: "Search" },
            { part: "Annotations" },
            { part: "Panel" },
          ],
        },
      },
    },
    ready: async (page) => {
      for (const name of PLACES) {
        const view = app(page).getByRole("group", { name });
        for (const [role, words] of [
          ["navigation", "Items"],
          ["navigation", "Contents"],
          ["search", "Search"],
          ["complementary", "Information panel"],
        ] as const)
          await expect(
            view.getByRole(role, { name: `${words} ${name}` }),
          ).toBeAttached();
      }
      await allShown(page, 2);
    },
  },
  {
    name: "the Viewer side by side in the Default template, each numbered",
    asked: {
      preview: {
        layout: {
          resources: [LOCAL_BOOK, LOCAL_BOOK],
          viewer: { template: "default" },
        },
      },
    },
    ready: async (page) => {
      await allShown(page, 2);
      // In half of the frame each one's panel is a press away, over its Body.
      for (const name of PLACES) {
        const view = app(page).getByRole("group", { name });
        await view.getByRole("button", { name: "More information" }).click();
        await expect(
          view.getByRole("complementary", {
            name: `Information panel ${name}`,
          }),
        ).toBeAttached();
      }
    },
  },
  {
    name: "the Viewer side by side in the Document template, each numbered",
    asked: {
      preview: {
        layout: {
          resources: [PAGED, PAGED],
          viewer: { template: "document" },
        },
      },
    },
    ready: async (page) => {
      for (const name of PLACES)
        await expect(
          app(page)
            .getByRole("group", { name })
            .getByRole("region", { name: `${PAGED_TITLE} ${name}` }),
        ).toBeAttached();
      await allShown(page, 2);
    },
  },
  {
    name: "an annotation made in the conversation, picked",
    asked: {
      preview: {
        resource: LOCAL_BOOK,
        annotations: [
          { text: ANNOTATED, canvas: 2, region: [400, 600, 1600, 1200] },
          { text: "The title page.", canvas: 3 },
        ],
      },
    },
    ready: async (page) => {
      await shown(page);
      await expect(app(page).getByText(ANNOTATED).first()).toBeVisible();
    },
  },
  {
    name: "annotations that answer, over what the record says",
    asked: {
      preview: {
        resource: LOCAL_BOOK,
        needs: ["who made it and when"],
        annotations: [
          { text: ANNOTATED, canvas: 2 },
          { text: "The title page.", canvas: 3 },
        ],
      },
    },
    ready: async (page) => {
      await shown(page);
      await expect(
        app(page).locator(".clover-annotations-text", { hasText: ANNOTATED }),
      ).toBeVisible();
    },
  },
  {
    name: "that annotation in a frame 320 pixels wide",
    asked: {
      preview: {
        resource: LOCAL_BOOK,
        annotations: [
          { text: ANNOTATED, canvas: 2, region: [400, 600, 1600, 1200] },
        ],
      },
      width: 320,
    },
    ready: async (page) => {
      await shown(page);
      // In its list, under the picture: its words over what it marks wait to be asked for.
      await expect(
        app(page).locator(".clover-annotations-text", { hasText: ANNOTATED }),
      ).toBeVisible();
    },
  },
  {
    name: "a video opened at an annotation's time, paused",
    asked: {
      preview: {
        resource: LOCAL_VIDEO,
        annotations: [
          { text: "Five seconds in.", time: 5, region: [80, 40, 160, 160] },
        ],
      },
    },
    ready: async (page) => {
      await titled("Dickson Greeting")(page);
      await expect(
        app(page).getByText("Five seconds in.").first(),
      ).toBeVisible();
      await expect
        .poll(() =>
          app(page)
            .locator("video")
            .evaluate((video: HTMLVideoElement) => ({
              at: Math.round(video.currentTime),
              paused: video.paused,
            })),
        )
        .toEqual({ at: 5, paused: true });
    },
  },
  {
    name: "places side by side",
    asked: {
      preview: {
        resource: LOCAL_BOOK,
        compare: [
          { canvas: 1, region: [400, 600, 1600, 1200] },
          { canvas: 2, region: [200, 300, 1200, 900] },
        ],
      },
    },
    ready: async (page) => {
      await expect(
        app(page).getByRole("group", { name: "2 / 2" }),
      ).toBeVisible();
      await allShown(page, 2);
    },
  },
  {
    name: "the Map component over a basemap and an image the viewer's server read",
    asked: { preview: { layout: MAPPED }, ...AS_CLAUDE },
    ready: async (page) => {
      const map = app(page).locator(".clover-geomap");
      await map.scrollIntoViewIfNeeded();
      await expect(map).toHaveAttribute("data-status", "ready", {
        timeout: 30_000,
      });
      const list = app(page).getByRole("listbox", { name: "On the map" });
      await expect(list.getByRole("option", { name: PLACE })).toBeVisible();
      await expect(list.getByRole("option", { name: SHEET })).toBeVisible();
    },
  },
  {
    name: "a PDF the viewer's server read, at the page an answer is on",
    asked: { preview: { resource: LEAFLET, at: { pdfPage: 2 } }, ...AS_CLAUDE },
    ready: (page) => pdfShown(page, "2 / 3", "Sizes of paper"),
  },
  {
    name: "what an answer says of that PDF, beside its pages",
    asked: {
      preview: {
        resource: LEAFLET,
        annotations: [
          { text: ANNOTATED, pdfPage: 2 },
          { text: "Its pictures.", pdfPage: 3 },
        ],
      },
      ...AS_CLAUDE,
    },
    ready: async (page) => {
      await pdfShown(page, "2 / 3", "Sizes of paper");
      await expect(
        app(page).locator(".clover-annotations-text", { hasText: ANNOTATED }),
      ).toBeVisible();
    },
  },
  {
    name: "that PDF in a frame 320 pixels wide",
    asked: {
      preview: { resource: LEAFLET, at: { pdfPage: 3 } },
      ...AS_CLAUDE,
      width: 320,
    },
    ready: (page) => pdfShown(page, "3 / 3", "Pictures"),
  },
  {
    name: "a PDF the host lets the viewer read none of",
    asked: {
      preview: { resource: LEAFLET },
      policy: "closed",
      can: WITH_SERVER,
      width: 320,
    },
    ready: async (page) => {
      await expect(
        app(page).getByText("This PDF could not be loaded."),
      ).toBeVisible();
      await expect(app(page).locator("#status")).toHaveText(
        "The viewer could not show a PDF: this host does not let it read one.",
      );
    },
  },
  {
    name: "a layout that does not hold",
    bare: true,
    asked: {
      preview: { layout: { resource: LOCAL_BOOK, parts: [{ part: "Tab" }] } },
    },
    ready: (page) =>
      expect(app(page).getByRole("status")).toHaveText(
        "This result has no IIIF content to show.",
      ),
  },
  /*
   * What `clover_export_layout` writes, listed (`viewer/src/files.ts`): each file with
   * its contents shown, where the host saves files and where it does not.
   */
  ...[
    { saves: "a host that saves them", can: undefined },
    { saves: "a host that saves none", can: ["links", "context"] },
  ].map(
    ({ saves, can }): State => ({
      name: `an export's files, in ${saves}`,
      bare: true,
      asked: {
        export: {
          resource: LOCAL_BOOK,
          parts: [
            {
              element: "aside",
              props: { style: { padding: "1rem" } },
              children: [{ part: "Label" }],
            },
          ],
          title: "A book",
        },
        ...(can && { can }),
      },
      ready: async (page) => {
        const listed = app(page);
        await expect(
          listed.getByRole("heading", { level: 2, name: "6 files" }),
        ).toBeVisible();
        for (const summary of await listed.locator("summary").all())
          await summary.click();
        // Each file's contents a region of its own, in the list's own, named "6 files".
        await expect(
          listed.getByRole("region", { name: /^Contents of / }),
        ).toHaveCount(6);
      },
    }),
  ),
  // And with each step to put them online, where the person has named a place.
  {
    name: "an export's files, with how they go online",
    bare: true,
    asked: {
      export: {
        resource: LOCAL_BOOK,
        parts: [{ part: "Label" }, { part: "Body" }],
        title: "A book",
        site: "nulib/a-book",
      },
    },
    ready: (page) =>
      expect(
        app(page).getByRole("heading", { level: 3, name: "Put them online" }),
      ).toBeVisible(),
  },
  // And a link to send, by itself and over files that have no place yet, once it is copied.
  ...[
    { formats: ["link"] },
    { formats: ["html", "json"], title: "A book" },
  ].map(
    (more): State => ({
      name: `a link to send, with ${more.formats.length > 1 ? "a page's files" : "no file"}`,
      bare: true,
      asked: {
        export: {
          resource:
            "https://iiif.io/api/cookbook/recipe/0009-book-1/manifest.json",
          viewer: {},
          ...more,
        },
      },
      ready: async (page) => {
        await app(page).getByRole("button", { name: "Copy link" }).click();
        await expect(
          app(page).locator(".clover-files-open").getByRole("status"),
        ).toHaveText("Copied.");
      },
    }),
  ),
];

const STATES: State[] = [
  {
    name: "a book",
    asked: { content: BOOK },
    ready: titled("Simple Manifest - Book"),
  },
  {
    name: "a book in a frame 320 pixels wide",
    asked: { content: BOOK, width: 320 },
    ready: titled("Simple Manifest - Book"),
  },
  {
    name: "a book in a frame too short for it",
    asked: { content: BOOK, height: 360 },
    ready: titled("Simple Manifest - Book"),
  },
  {
    name: "a Collection",
    asked: { content: SHELF },
    answers: shelved,
    ready: (page) =>
      expect(
        app(page).getByRole("navigation", { name: "Collection" }),
      ).toBeVisible(),
  },
  {
    name: "a Presentation 2 book",
    asked: { content: OLD_BOOK },
    answers: others,
    ready: titled(OLD_TITLE),
  },
  {
    name: "a Canvas by itself",
    asked: { content: PAGE },
    answers: others,
    ready: shown,
  },
  {
    name: "an image service by itself",
    asked: { content: `${SERVICE}/info.json` },
    ready: shown,
  },
  {
    name: "annotations, on the book they name",
    asked: { content: NOTES },
    answers: others,
    ready: async (page) => {
      await titled("Simple Manifest - Book")(page);
      await shown(page);
    },
  },
  {
    name: "a resource that could not be loaded",
    asked: { content: GONE },
    answers: others,
    ready: (page) =>
      expect(app(page).getByText("Error loading resource.")).toBeVisible(),
  },
  {
    name: "a resource the host's policy refused",
    asked: {
      content: BOOK,
      policy: "spec",
      domains: ["https://elsewhere.test"],
      width: 320,
    },
    ready: (page) =>
      expect(app(page).locator("#status")).toHaveText(
        `The viewer was not allowed to load from ${FIXTURES}.`,
      ),
  },
  {
    name: "a book whose pictures the host's policy refused",
    asked: { content: BOOK, policy: "spec", domains: [FIXTURES] },
    ready: async (page) => {
      await titled("Simple Manifest - Book")(page);
      await expect(app(page).locator("#status")).toHaveText(
        "The viewer was not allowed to load from https://iiif.io.",
      );
    },
  },
  {
    name: "a book the viewer's server read for a page that may load from nowhere",
    asked: { content: LOCAL_PICTURES, policy: "closed", can: WITH_SERVER },
    ready: async (page) => {
      await titled(PICTURES_TITLE)(page);
      await shown(page);
      // Items' pictures, each given to its element as the server passed it on.
      const picture = app(page)
        .getByRole("listbox", { name: "Items" })
        .locator("img")
        .first();
      await picture.scrollIntoViewIfNeeded();
      await expect(picture).toHaveAttribute("src", /^data:image\/png;base64,/);
    },
  },
  {
    name: "a resource neither the page nor the viewer's server could read",
    asked: {
      content: "http://127.0.0.1:4330/iiif/pictures.json",
      policy: "closed",
      can: WITH_SERVER,
      width: 320,
    },
    ready: (page) =>
      expect(app(page).locator("#status")).toHaveText(
        "The viewer was not allowed to load from http://127.0.0.1:4330.",
      ),
  },
  {
    name: "a video the viewer's server read for a page that may not load its file",
    asked: { content: LOCAL_VIDEO, ...AS_CLAUDE },
    ready: (page) =>
      expect(app(page).locator("#status")).toHaveText(
        "The video was loaded through the viewer's server.",
      ),
  },
  {
    name: "a sound the viewer's server read for such a page",
    asked: { content: LOCAL_SOUND, ...AS_CLAUDE },
    ready: (page) =>
      expect(app(page).locator("#status")).toHaveText(
        "The sound was loaded through the viewer's server.",
      ),
  },
  {
    name: "a video neither the page nor the viewer's server could load",
    asked: { content: UNREAD_VIDEO, ...AS_CLAUDE, width: 320 },
    ready: async (page) => {
      await expect(
        app(page).getByText("This video could not be loaded."),
      ).toBeVisible();
      await expect(app(page).locator("#status")).toContainText(
        "The video could not be loaded through the viewer's server",
      );
    },
  },
  {
    name: "streaming media the viewer's server read for such a page",
    asked: { content: LOCAL_STREAM, ...AS_CLAUDE },
    ready: (page) =>
      expect
        .poll(
          () =>
            app(page)
              .locator("video")
              .evaluate(
                (video: HTMLVideoElement) =>
                  video.readyState >= HTMLMediaElement.HAVE_METADATA &&
                  video.paused,
              ),
          { timeout: 30_000 },
        )
        .toBe(true),
  },
  {
    name: "the files to save",
    asked: { content: `${FIXTURES}/0046-rendering.json` },
    ready: async (page) => {
      await app(page).getByRole("button", { name: "Download" }).click();
      await expect(
        app(page).getByRole("link", { name: /PDF version/ }),
      ).toBeVisible();
    },
  },
  {
    name: "a link the host did not open",
    asked: { content: `${FIXTURES}/0047-homepage.json`, refuse: ["links"] },
    ready: async (page) => {
      await app(page)
        .getByRole("link", { name: "Home page at the Getty Museum Collection" })
        .click();
      await expect(app(page).locator("#status")).toHaveText(
        "That link was not opened.",
      );
    },
  },
  {
    name: "a map",
    asked: { content: `${FIXTURES}/0240-navPlace-on-canvases.json` },
    answers: { [BASEMAP]: json(GROUND) },
    ready: async (page) => {
      await app(page).getByRole("button", { name: "Map", exact: true }).click();
      await expect(app(page).locator(".clover-geomap")).toHaveAttribute(
        "data-status",
        "ready",
        { timeout: 30_000 },
      );
    },
  },
  {
    name: "a map the policy refused",
    asked: {
      content: `${FIXTURES}/0240-navPlace-on-canvases.json`,
      policy: "spec",
    },
    answers: { [BASEMAP]: json(GROUND) },
    ready: async (page) => {
      await app(page).getByRole("button", { name: "Map", exact: true }).click();
      await expect(app(page).getByRole("alert")).toHaveText(
        "The map could not be shown.",
      );
    },
  },
  {
    name: "a video that could not be loaded",
    asked: { content: `${FIXTURES}/0003-mvm-video.json` },
    ready: (page) =>
      expect(
        app(page).getByText("This video could not be loaded."),
      ).toBeVisible(),
  },
  {
    name: "a sound",
    asked: { content: `${FIXTURES}/0002-mvm-audio.json` },
    ready: (page) =>
      expect(app(page).locator("figure.clover-timeline")).toBeVisible(),
  },
  {
    name: "a model",
    asked: { content: `${FIXTURES}/0608-mvm-3d-v4.json` },
    ready: (page) =>
      expect(app(page).getByTestId("clover-scene")).toBeVisible(),
  },
  {
    name: "a PDF that its server gave it nothing to read with",
    asked: { content: REPORT },
    answers: others,
    ready: (page) =>
      expect(
        app(page).getByText("This PDF could not be loaded."),
      ).toBeVisible(),
  },
  {
    name: "a result with nothing to show",
    bare: true,
    asked: {},
    ready: async (page) => {
      await page.evaluate(() =>
        window.host.result({ content: [{ type: "text", text: "No works." }] }),
      );
      await expect(app(page).getByRole("status")).toHaveText(
        "This result has no IIIF content to show.",
      );
    },
  },
];

/**
 * A state in a look a conversation asked for: in what a preview asks of the ready server,
 * which resolves it, or beside the address, as the result then carries it.
 */
const inLook = (asked: Asked, styling?: Record<string, unknown>): Asked =>
  !styling
    ? asked
    : asked.preview
      ? { ...asked, preview: { ...asked.preview, styling } }
      : { ...asked, styling };

/** What the app's page wears, as its root has it. */
const worn = async (page: Page) =>
  (await appFrame(page)).evaluate(() => ({
    theme: document.documentElement.getAttribute("data-theme"),
    highContrast: document.documentElement.hasAttribute("data-high-contrast"),
    accent: document.documentElement.style.getPropertyValue(
      "--clover-color-accent",
    ),
    font: document.documentElement.style.getPropertyValue("--page-font"),
  }));

const audited = async (page: Page) => {
  // What fades in has: a color measured part way through is not the color.
  await page.waitForTimeout(500);
  const frame = await appFrame(page);
  // axe reads the frame's document as a page by itself, on white where it paints no
  // ground. Where it paints none, the host's shows through every frame to the page, so
  // the document is given the ground a person sees there, the host page's, to be read on.
  const ground = await page.evaluate(
    () => getComputedStyle(document.documentElement).backgroundColor,
  );
  await frame.evaluate((ground) => {
    const root = document.documentElement;
    if (root.hasAttribute("data-host-ground"))
      root.style.setProperty("background-color", ground);
  }, ground);
  return audit(frame, IN_A_FRAME);
};

/*
 * Every state in the host's two themes, each in Clover's palette for it on the host's
 * ground, as the page is where the conversation asked for no look of its own.
 */
for (const { look, theme } of [
  { look: "a light host", theme: "light" },
  { look: "a dark host", theme: "dark" },
] as const) {
  for (const { name, asked, answers, ready } of [...STATES, ...PREVIEWS]) {
    test(`axe: nothing wrong in ${name}, in ${look}`, async ({ page }) => {
      await open(page, { ...asked, theme }, answers);
      await ready(page);
      expect((await worn(page)).theme).toBe(theme);
      expect(await audited(page)).toEqual([]);
    });
  }

  test(`axe: nothing wrong in the test host's own page, ${theme}`, async ({
    page,
  }) => {
    await open(page, { content: BOOK, theme });
    await titled("Simple Manifest - Book")(page);
    await page.waitForTimeout(500);
    expect(await audit(page)).toEqual([]);
  });
}

for (const [theme, system] of [
  ["dark", "light"],
  ["light", "dark"],
] as const)
  test(`axe: nothing wrong in a book in a ${theme} host, under a system in its ${system} mode`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: system });
    await open(page, { content: BOOK, theme });
    await titled("Simple Manifest - Book")(page);
    expect(await worn(page)).toEqual({
      theme,
      highContrast: false,
      accent: "",
      font: "system-ui, sans-serif",
    });
    expect(await audited(page)).toEqual([]);
  });

/*
 * A dark palette asked for in a light host: on its own ground, as the host's light one
 * does not stand for it.
 */
test("axe: nothing wrong in a book in the dark palette, in a light host", async ({
  page,
}) => {
  await open(page, { content: BOOK, styling: { theme: "dark" } });
  await titled("Simple Manifest - Book")(page);
  expect(await worn(page)).toMatchObject({ theme: "dark" });
  expect(
    await (
      await appFrame(page)
    ).evaluate(() => document.documentElement.hasAttribute("data-host-ground")),
  ).toBe(false);
  expect(await audited(page)).toEqual([]);
});

/*
 * An accent and a font of a conversation's own, each as the ready server resolves it, in a
 * light host: one whose text takes a darker step, one that cannot fill a control under a
 * white glyph, so the view is in Clover's higher-contrast mode, one worn as it is with a
 * font, one worn lighter on the dark palette, filling its controls itself, one there in
 * the higher-contrast mode, as it carries no white glyph, and, in a dark host, one asked
 * for with no theme, worn lighter as that host's is dark. In the states that show the most in the
 * accent: what is chosen in Items, an annotation picked, the Gallery's grid, a video's
 * controls, and views side by side.
 */
const HOST_FONT = "system-ui, sans-serif";
const ASKED_LOOKS = [
  {
    look: "a blue of a conversation's own",
    styling: { accent: "#0f62fe" },
    wears: {
      theme: "light",
      highContrast: false,
      accent: "#0f62fe",
      font: HOST_FONT,
    },
  },
  {
    look: "an orange, in the higher-contrast mode",
    styling: { accent: "#d96a00" },
    wears: {
      theme: "light",
      highContrast: true,
      accent: "#d96a00",
      font: HOST_FONT,
    },
  },
  {
    look: "a purple and a serif font",
    styling: { accent: "#4e2a84", font: "Georgia, serif" },
    wears: {
      theme: "light",
      highContrast: false,
      accent: "#4e2a84",
      font: "Georgia, serif, system-ui, sans-serif",
    },
  },
  {
    look: "the dark palette with that purple, worn lighter",
    styling: { theme: "dark", accent: "#4e2a84" },
    wears: { theme: "dark", highContrast: false, font: HOST_FONT },
  },
  {
    look: "the dark palette with an orange, in the higher-contrast mode",
    styling: { theme: "dark", accent: "#e77500" },
    wears: {
      theme: "dark",
      highContrast: true,
      accent: "#e77500",
      font: HOST_FONT,
    },
  },
  // A site's own ground and text (2026-12-22), every other color worked out from the two:
  // one light, with fonts of its own, and one dark, with an accent that rings alone.
  {
    look: "a site's own cream, its text, its accent and its fonts",
    styling: {
      background: "#faf6ee",
      text: "#3b2f26",
      accent: "#8b1e1e",
      font: "Georgia, serif",
      titleFont: "Palatino, serif",
    },
    wears: {
      theme: "light",
      highContrast: false,
      accent: "#8b1e1e",
      font: "Georgia, serif, system-ui, sans-serif",
    },
  },
  {
    look: "a site's own navy and gold, in a light host",
    styling: { background: "#0b1f3a", accent: "#e8b84a" },
    wears: { theme: "dark", highContrast: true, font: HOST_FONT },
  },
  {
    look: "that purple in a dark host, worn lighter",
    theme: "dark",
    styling: { accent: "#4e2a84" },
    wears: { theme: "dark", highContrast: false, font: HOST_FONT },
  },
] as const;
const IN_THE_ACCENT = [
  "a layout of parts",
  "the Viewer in the Document template",
  "an item opened from the Gallery's grid",
  "an annotation made in the conversation, picked",
  "a video opened at an annotation's time, paused",
  "places side by side",
  "a story that follows the scroll, in a frame 900 pixels wide",
];

for (const entry of ASKED_LOOKS) {
  const { look, styling, wears } = entry;
  const theme = "theme" in entry ? entry.theme : undefined;
  for (const { name, asked, answers, ready } of PREVIEWS.filter(({ name }) =>
    IN_THE_ACCENT.includes(name),
  )) {
    test(`axe: nothing wrong in ${name}, in ${look}`, async ({ page }) => {
      await open(page, { ...inLook(asked, styling), theme }, answers);
      await ready(page);
      expect(await worn(page)).toMatchObject(wears);
      expect(await audited(page)).toEqual([]);
    });
  }
}

test("audits each state it names for a look of a conversation's own", () => {
  expect(
    IN_THE_ACCENT.filter(
      (name) => !PREVIEWS.some((state) => state.name === name),
    ),
  ).toEqual([]);
});

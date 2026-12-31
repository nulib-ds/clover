import { type Page, expect, test } from "@playwright/test";

import {
  ARCHIVED_PDFS,
  AS_CLAUDE,
  LEAFLET,
  LEAFLET_TITLE as TITLE,
  LOCAL_ORIGIN,
  LOCAL_REPORT,
  LOCAL_REPORT_TITLE,
  OPEN_PDFS,
  REPORT,
  REPORT_FILE,
  REPORT_TITLE,
  WITH_SERVER,
  WITH_TOOLS,
  answered,
  app,
  appFrame,
  displayedWork,
  open,
  others,
  paintedPdf,
  pdfPlace,
  sent,
  told,
  violations,
} from "./host";

/*
 * A PDF in a conversation. The app's page holds none of PDF.js, which reads one, and a
 * PDF's own server often lets no other site read it, as many archives' do not. So the app
 * asks its server for both: for PDF.js's files by their names, and for the PDF by its
 * parts. The PDFs are the test host's own (`/archive/`, `e2e/serve.mjs`), on a server that
 * lets no other site read them, each in a Manifest a conversation would make around it.
 */

/** Two in one Manifest, each named by its file: three pages, and the report's sixty. */
const BOX = paintedPdf(
  "https://example.org/box/manifest.json",
  "A box of papers",
  `${ARCHIVED_PDFS}/tagged.pdf`,
  `${ARCHIVED_PDFS}/report.pdf`,
);

/** The largest part of a PDF the app asks its server for at once (`PDF_BLOCK`). */
const BLOCK = 2 ** 20;

/** The PDF's box: its pages in one column, which scrolls. */
const columnOf = (page: Page, name: string) =>
  app(page).locator(".clover-pdf").getByRole("group", { name, exact: true });

/** It shows its pages, or says why there are none. */
const settled = (page: Page, status: "ready" | "error") =>
  expect(app(page).locator(".clover-pdf")).toHaveAttribute(
    "data-status",
    status,
    { timeout: 30_000 },
  );

/** Where the view is: the page at the column's top, from 1, and what has focus. */
const place = async (page: Page) =>
  (await appFrame(page)).evaluate(() => {
    const box = document.querySelector(".clover-canvas-viewport")!;
    const line =
      box.getBoundingClientRect().top +
      parseFloat(getComputedStyle(box).paddingTop);
    const pages = [...box.querySelectorAll(".clover-pdf-page")];
    return {
      top:
        1 +
        pages.findIndex(
          (each) => each.getBoundingClientRect().bottom > line + 0.5,
        ),
      focus: document.activeElement?.tagName,
    };
  });

/** What the page itself says over its view. */
const line = (page: Page) => app(page).locator("#status");

/** What the app asked its server for: PDF.js's files, by what each holds, and the PDF. */
const asked = async (page: Page) => {
  const { reads, calls } = await sent(page);
  const uris = [
    ...reads,
    ...calls.map(({ arguments: given }) => String(given?.uri)),
  ].map((uri) => new URL(uri));
  return {
    files: uris.flatMap(({ href }) => {
      const file = /^clover-mcp:\/\/viewer\/pdfjs-([a-z0-9]+)-/.exec(href);
      return file ? [file[1]] : [];
    }),
    parts: uris.flatMap(({ pathname, searchParams }) =>
      pathname.endsWith(".pdf") ? [searchParams.get("range")] : [],
    ),
  };
};

/** What was answered to the app's frame itself, by the test host, under `folder`. */
const loadedFrom = (page: Page, folder: string) => {
  const loaded: string[] = [];
  page.on("response", (response) => {
    if (
      response.url().startsWith(`${LOCAL_ORIGIN}${folder}`) &&
      response.frame() !== page.mainFrame()
    )
      loaded.push(response.url());
  });
  return loaded;
};

for (const [way, can] of [
  ["a read of its resources", WITH_SERVER],
  // As ChatGPT's does.
  ["a call of its tool", WITH_TOOLS],
] as const)
  test(`opens a PDF at the page an answer is on, read through the server by ${way}`, async ({
    page,
  }) => {
    const loaded = loadedFrom(page, "/archive/");
    await open(page, {
      preview: { resource: LOCAL_REPORT, at: { pdfPage: 41 } },
      policy: "claude",
      can: [...can],
    });
    expect((await answered(page)).answer).toMatchObject({
      ok: true,
      shown: true,
      opensAt: { canvas: 1, pdfPage: 41 },
    });
    await settled(page, "ready");

    // That page at the top, with its words, by its place in the PDF, said once it is there.
    await expect(pdfPlace(page)).toHaveText("41 / 60");
    expect(await place(page)).toEqual({ top: 41, focus: "BODY" });
    const column = columnOf(page, LOCAL_REPORT_TITLE);
    await expect(column.getByRole("group", { name: "41 / 60" })).toContainText(
      "This is page 41 of the report.",
    );
    await expect(
      app(page).getByRole("slider", { name: "Page" }),
    ).toHaveAttribute("aria-valuetext", "41 / 60");

    // PDF.js by three files, and the PDF by its parts, each asked for once. The frame
    // loaded nothing of them itself, and was refused a connection, no worker or script.
    const parts = Array.from(
      { length: 6 },
      (_, at) => `${at * BLOCK}-${(at + 1) * BLOCK - 1}`,
    );
    await expect
      .poll(async () => (await asked(page)).parts.sort())
      .toEqual(parts.sort());
    expect((await asked(page)).files.sort()).toEqual([
      "data",
      "display",
      "worker",
    ]);
    expect(loaded).toEqual([]);
    for (const { directive } of await violations(page))
      expect(directive).toBe("connect-src");

    // The conversation is told which work it is, and of nothing that was not shown.
    await expect
      .poll(() => displayedWork(page))
      .toMatchObject({ id: LOCAL_REPORT, label: LOCAL_REPORT_TITLE });
    expect(await told(page)).toContain(
      `The viewer's own server read for it what it shows from ${LOCAL_ORIGIN}`,
    );
    expect(await told(page)).not.toMatch(/could not show|answered with/);
    await expect(line(page)).toBeEmpty();
  });

for (const [where, layout] of [
  ["beside its pages", undefined],
  ["in the Viewer's Panel", { viewer: {} }],
] as const)
  test(`goes to an annotation's page as it is chosen ${where}, and leaves focus on it`, async ({
    page,
  }) => {
    const [cause, sources] = ["The cause is given here.", "Its sources."];
    await open(page, {
      preview: {
        resource: LOCAL_REPORT,
        annotations: [
          { text: cause, at: { pdfPage: 41 } },
          // Beside its text, as readily as in an `at`.
          { text: sources, pdfPage: 58 },
        ],
        ...(layout && { layout }),
      },
      ...AS_CLAUDE,
    });
    expect((await answered(page)).answer).toMatchObject({
      ok: true,
      opensAt: { canvas: 1, pdfPage: 41 },
      annotations: { added: 2 },
    });
    // It opens at the first, picked.
    await settled(page, "ready");
    await expect(pdfPlace(page)).toHaveText("41 / 60");
    expect(await place(page)).toEqual({ top: 41, focus: "BODY" });

    // What each says is in sight beside the pages, or, in the Viewer asked for by name, in
    // its Panel, to open.
    const viewer = app(page);
    if (layout) {
      await viewer.getByRole("button", { name: /^Annotations/ }).focus();
      await page.keyboard.press("Enter");
    }
    await expect(viewer.locator(".clover-annotations-text")).toHaveText([
      cause,
      sources,
    ]);
    // By keyboard, from one to the next and back, the PDF following.
    const first = viewer.getByRole("radio", { name: cause });
    const second = viewer.getByRole("radio", { name: sources });
    await expect(first).toBeChecked();
    await first.focus();
    await page.keyboard.press("ArrowDown");
    await expect(second).toBeChecked();
    await expect(pdfPlace(page)).toHaveText("58 / 60");
    await expect(second).toBeFocused();
    expect((await place(page)).top).toBe(58);
    await page.keyboard.press("ArrowUp");
    await expect(pdfPlace(page)).toHaveText("41 / 60");
    await expect(first).toBeFocused();
    expect((await place(page)).top).toBe(41);
  });

test("goes from one PDF to another by their annotations, each at its page", async ({
  page,
}) => {
  const [first, second] = ["In the leaflet.", "In the report."];
  await open(page, {
    preview: {
      resource: BOX,
      annotations: [
        { text: first, canvas: 1, pdfPage: 3 },
        { text: second, canvas: 2, pdfPage: 41 },
      ],
    },
    ...AS_CLAUDE,
  });
  await settled(page, "ready");
  await expect(pdfPlace(page)).toHaveText("3 / 3");

  const viewer = app(page);
  const radio = viewer.getByRole("radio", { name: second });
  await radio.focus();
  await page.keyboard.press("Space");
  await expect(columnOf(page, "report.pdf")).toBeVisible();
  await expect(pdfPlace(page)).toHaveText("41 / 60");
  expect((await place(page)).top).toBe(41);
  await expect(radio).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(columnOf(page, "tagged.pdf")).toBeVisible();
  await expect(pdfPlace(page)).toHaveText("3 / 3");
  await expect(viewer.getByRole("radio", { name: first })).toBeFocused();
});

test("compares two pages of one PDF, side by side and numbered", async ({
  page,
}) => {
  await open(page, {
    preview: {
      resource: LOCAL_REPORT,
      compare: [{ pdfPage: 2 }, { pdfPage: 41 }],
    },
    ...AS_CLAUDE,
  });
  expect((await answered(page)).answer).toMatchObject({
    ok: true,
    compares: [
      { canvas: 1, pdfPage: 2 },
      { canvas: 1, pdfPage: 41 },
    ],
  });
  for (const [name, place] of [
    ["1 / 2", "2 / 60"],
    ["2 / 2", "41 / 60"],
  ]) {
    const view = app(page).getByRole("group", { name, exact: true });
    await expect(view.getByRole("slider", { name: "Page" })).toHaveAttribute(
      "aria-valuetext",
      place,
      { timeout: 30_000 },
    );
    await expect(view.getByRole("status").first()).toHaveText(place);
  }
});

test("opens the Document template at a PDF's page, in its full viewer", async ({
  page,
}) => {
  await open(page, {
    preview: {
      resource: BOX,
      at: { canvas: 2, pdfPage: 41 },
      layout: { viewer: { template: "document" } },
    },
    ...AS_CLAUDE,
  });
  expect((await answered(page)).answer).toMatchObject({
    ok: true,
    opensAt: { canvas: 2, pdfPage: 41 },
  });
  await settled(page, "ready");
  await expect(columnOf(page, "report.pdf")).toBeVisible();
  await expect(pdfPlace(page)).toHaveText("41 / 60");
  expect((await place(page)).top).toBe(41);
});

test("takes the keyboard through a PDF's controls, its pages and its links, and out again", async ({
  page,
  browserName,
}) => {
  await open(page, { preview: { resource: LEAFLET }, ...AS_CLAUDE });
  await settled(page, "ready");
  const column = columnOf(page, TITLE);
  await expect(column).toHaveAttribute("aria-roledescription", "PDF");
  await expect(column).toHaveAccessibleDescription(
    /^Use the arrow keys, Page Up and Page Down to scroll the pages/,
  );
  // Its links are Tab stops a moment after they are there.
  const first = column.getByRole("group", { name: "iii 1 / 3" });
  const pictures = first.getByRole("link", { name: "Pictures 2" });
  await expect(pictures).toBeVisible();
  await expect(first.locator(".clover-pdf-link[tabindex]")).toHaveCount(0);

  // Each stop in its order, by its role and its name. Safari's Tab passes links by, and
  // Option with it takes them in.
  const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
  const viewer = app(page);
  const view = viewer.locator(".clover-pdf");
  const stops = [
    view.getByRole("button", { name: "Zoom in" }),
    view.getByRole("button", { name: "Zoom out" }),
    view.getByRole("button", { name: "Reset zoom" }),
    view.getByRole("link", { name: `Open ${TITLE}` }),
    view.getByRole("slider", { name: "Page" }),
    view.getByRole("button", { name: "Previous page" }),
    view.getByRole("button", { name: "Next page" }),
    column,
    first.getByRole("link", { name: "IIIF resources" }),
    first.getByRole("link", { name: "Sheets 1" }),
    first.getByRole("link", { name: "Folding a sheet 1" }),
    first.getByRole("link", { name: "Sizes of paper 1" }),
    pictures,
  ];
  await stops[0].focus();
  for (const stop of stops.slice(1)) {
    await page.keyboard.press(tab);
    await expect(stop).toBeFocused();
  }
  // Back a stop, and on past every one: nothing holds the keyboard (WCAG 2.1.2).
  await page.keyboard.press(`Shift+${tab}`);
  await expect(stops.at(-2)!).toBeFocused();
  const isInside = () =>
    page.evaluate(() => document.activeElement?.id === "app");
  for (let presses = 0; presses < 40 && (await isInside()); presses++)
    await page.keyboard.press(tab);
  expect(await isInside()).toBe(false);

  // Its keys scroll the pages, and the page each comes to rest on is said.
  await column.focus();
  await page.keyboard.press("End");
  await expect(pdfPlace(page)).toHaveText("3 / 3");
  await page.keyboard.press("Home");
  await expect(pdfPlace(page)).toHaveText("1 / 3");
  await expect(column).toBeFocused();

  // A link inside goes to its page, and focus with it. One out is the host's to open.
  await pictures.focus();
  await page.keyboard.press("Enter");
  await expect(column.getByRole("group", { name: "2 3 / 3" })).toBeFocused();
  expect((await place(page)).top).toBe(3);
  const out = first.getByRole("link", { name: "IIIF resources" });
  await out.focus();
  await page.keyboard.press("Enter");
  await expect
    .poll(async () => (await sent(page)).links)
    .toEqual(["https://iiif.io/"]);
  await expect(out).toBeFocused();
});

test.describe("a PDF its server lets other sites read", () => {
  test("is read by the page itself, and what reads it by the viewer's server", async ({
    page,
  }) => {
    const loaded = loadedFrom(page, "/media/pdf/");
    await open(page, {
      preview: {
        resource: paintedPdf(
          "https://example.org/open/manifest.json",
          TITLE,
          `${OPEN_PDFS}/tagged.pdf`,
        ),
        at: { pdfPage: 2 },
      },
      policy: "reference",
      can: WITH_SERVER,
    });
    await settled(page, "ready");
    await expect(pdfPlace(page)).toHaveText("2 / 3");
    expect(await asked(page)).toEqual({
      files: expect.arrayContaining(["data", "display", "worker"]),
      parts: [],
    });
    expect(loaded.length).toBeGreaterThan(0);
    expect(await violations(page)).toEqual([]);
    expect(await told(page)).not.toContain("server");
  });

  test("and one it does not is read by the server, though the host lets the page ask", async ({
    page,
  }) => {
    await open(page, {
      preview: { resource: LEAFLET, at: { pdfPage: 2 } },
      policy: "reference",
      can: WITH_SERVER,
    });
    await settled(page, "ready");
    await expect(pdfPlace(page)).toHaveText("2 / 3");
    expect((await asked(page)).parts).toEqual([`0-${BLOCK - 1}`]);
    expect(await violations(page)).toEqual([]);
    await expect
      .poll(() => told(page))
      .toContain(
        `The viewer's own server read for it what it shows from ${LOCAL_ORIGIN}`,
      );
  });
});

/*
 * A site may give a PDF only whole and never say how large it is, as Wellcome Collection
 * does. One of 9 MB is more, as base64, than a client takes in one message over stdio, by
 * which the test host asks the server started on this computer: passed on whole, it would
 * end that connection, and everything after it in the conversation would fail. So that
 * server passes it on in parts. The one for everyone, asked over HTTP, passes it on whole.
 */
test("reads a large PDF that its site gives only whole", async ({ page }) => {
  await open(page, {
    preview: {
      resource: paintedPdf(
        "https://example.org/whole/manifest.json",
        LOCAL_REPORT_TITLE,
        `${LOCAL_ORIGIN}/archive/whole/report.pdf`,
      ),
      at: { pdfPage: 41 },
    },
    policy: "claude",
    can: WITH_SERVER,
  });
  await settled(page, "ready");
  await expect(pdfPlace(page)).toHaveText("41 / 60");
  await expect(
    columnOf(page, LOCAL_REPORT_TITLE).getByRole("group", { name: "41 / 60" }),
  ).toContainText("This is page 41 of the report.");
  const parts = Array.from(
    { length: process.env.MCP_SERVER === "hosted" ? 1 : 9 },
    (_, at) => `${at * BLOCK}-${(at + 1) * BLOCK - 1}`,
  );
  await expect
    .poll(async () => (await asked(page)).parts.sort())
    .toEqual(parts.sort());
  await expect(line(page)).toBeEmpty();
});

/*
 * A scan has no words, only a picture, packed as few browsers read one. What unpacks it is
 * WebAssembly, or, where the host's policy lets none run, JavaScript, each a file of its
 * own that the app asks its server for only then.
 */
for (const [policy, decoder] of [
  ["claude", "jbig2"],
  ["spec", "decoders"],
] as const)
  test(`shows a scan's picture under the ${policy} policy, unpacked by what that lets run`, async ({
    page,
  }) => {
    await open(page, {
      preview: {
        resource: paintedPdf(
          "https://example.org/scan/manifest.json",
          "A scan",
          `${ARCHIVED_PDFS}/jbig2.pdf`,
        ),
      },
      policy,
      can: WITH_SERVER,
    });
    await settled(page, "ready");
    // Some of the page is black, where its letters are, and most of it white.
    const frame = await appFrame(page);
    await expect
      .poll(() =>
        frame.evaluate(() => {
          const canvas = document.querySelector<HTMLCanvasElement>(
            ".clover-pdf-page canvas",
          );
          if (!canvas?.width) return "none yet";
          const { data } = canvas
            .getContext("2d")!
            .getImageData(0, 0, canvas.width, canvas.height);
          let ink = 0;
          for (let at = 0; at < data.length; at += 4)
            if (data[at + 3] && data[at] < 128) ink += 1;
          const share = ink / (data.length / 4);
          return share > 0.01 && share < 0.5 ? "letters" : `${share} black`;
        }),
      )
      .toBe("letters");
    expect((await asked(page)).files).toContain(decoder);
    await expect(line(page)).toBeEmpty();
  });

test.describe("a PDF that cannot be shown", () => {
  /** Clover says so in its place, beside a link that opens the file, the host's to open. */
  const opensInstead = async (page: Page, title: string, file: string) => {
    const viewer = app(page);
    await expect(
      viewer.getByText("This PDF could not be loaded."),
    ).toBeVisible();
    const link = viewer
      .locator(".clover-body-unloadable")
      .getByRole("link", { name: `Open ${title}` });
    await link.focus();
    await page.keyboard.press("Enter");
    await expect.poll(async () => (await sent(page)).links).toEqual([file]);
    await expect(link).toBeFocused();
  };
  /** The page and the conversation say why, in the same words. */
  const saysWhy = async (page: Page, why: string) => {
    await expect(line(page)).toHaveText(why);
    await expect.poll(() => told(page)).toContain(why);
  };
  /** Nothing is wider than the frame, whose lines wrap (WCAG 1.4.10). */
  const fits = async (page: Page) =>
    expect(
      await (
        await appFrame(page)
      ).evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBe(0);

  test("says that the host lets it read none, where no worker may start", async ({
    page,
  }) => {
    await open(page, {
      preview: { resource: LEAFLET, at: { pdfPage: 2 } },
      policy: "closed",
      can: WITH_SERVER,
      width: 320,
    });
    await saysWhy(
      page,
      "The viewer could not show a PDF: this host does not let it read one.",
    );
    await opensInstead(page, TITLE, `${ARCHIVED_PDFS}/tagged.pdf`);
    await fits(page);
    // PDF.js is never run by the page itself, where a PDF's work would hold it up.
    expect(
      (await violations(page)).some(
        ({ directive }) => directive === "worker-src",
      ),
    ).toBe(true);
  });

  test("says that the server gave nothing to read one with, where it has none", async ({
    page,
  }) => {
    await open(page, { content: REPORT, width: 320 }, others);
    await saysWhy(
      page,
      "The viewer could not show a PDF: its server did not give it what reads one.",
    );
    await opensInstead(page, REPORT_TITLE, REPORT_FILE);
    await fits(page);
    // The rest of the Viewer is as it is for any work, and the conversation is told of it.
    await expect
      .poll(() => displayedWork(page))
      .toMatchObject({ id: REPORT, label: REPORT_TITLE });
    expect(await violations(page)).toEqual([]);
  });

  test("says that its site answered with an error", async ({ page }) => {
    const gone = `${ARCHIVED_PDFS}/gone.pdf`;
    await open(page, {
      preview: {
        resource: paintedPdf(
          "https://example.org/gone/manifest.json",
          TITLE,
          gone,
        ),
      },
      ...AS_CLAUDE,
    });
    // Clover says it in the PDF's place, and the page nothing more.
    await opensInstead(page, TITLE, gone);
    await expect(line(page)).toBeEmpty();
    await expect
      .poll(() => told(page))
      .toContain("The viewer could not show a PDF.");
    expect(await told(page)).toContain("404 (not found)");
  });
});

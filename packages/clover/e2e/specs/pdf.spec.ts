import { createRequire } from "node:module";

import {
  type LaunchOptions,
  type Locator,
  type Page,
  expect,
  test,
} from "@playwright/test";

import { eased, serveIIIF } from "./fixtures";
import { RINGED, type Side, edge } from "./edge";
import {
  PDF,
  type PageOf,
  paintedBy,
  pdfAt,
  pdfOf,
  serveManifests,
  serveSlowly,
  wordsShow,
} from "./pdfs";
import { ELEMENTS_URL } from "./split-reader";

/*
 * A PDF that a Canvas paints (`src/components/Pdf`), as a browser shows it: its pages in one
 * column, their words and links over their pictures, and the keys, the controls and the focus
 * of its view. In React and as elements, over the package's test PDFs, which each test opens
 * once. `pdf-engine.spec.ts` holds what is under it; `kept-focus`, `full-screen-focus` and
 * `fill-screen` hold its focus as other views come and go, and in full screen.
 */

const TAGGED = pdfAt("tagged");

/** A view in React, by the harness's scene, and one as an element, in a box as tall. */
type Open = (page: Page, content: string) => Promise<unknown>;
const OUTSIDE = "<button>Outside</button>";
const inReact =
  (scene: string): Open =>
  async (page, content) => {
    await page.goto(`/?scene=${scene}&content=${encodeURIComponent(content)}`);
    await ready(page);
    await page.evaluate(
      (html) => document.body.insertAdjacentHTML("beforeend", html),
      OUTSIDE,
    );
  };
const asElements =
  (markup: (content: string) => string): Open =>
  async (page, content) => {
    await page.addInitScript(
      (html) =>
        addEventListener("DOMContentLoaded", () => {
          document.querySelector("main")!.innerHTML = html;
        }),
      `<div style="height: 60vh">${markup(content.replace(/&/g, "&amp;"))}</div>${OUTSIDE}`,
    );
    await page.goto(ELEMENTS_URL);
    await ready(page);
  };
/** Its first page shows, or it says why there is none. */
const ready = (page: Page) =>
  expect(page.locator(".clover-pdf").first()).toHaveAttribute(
    "data-status",
    /ready|error/,
  );
/** Another resource, given to what shows this one. */
const give = (page: Page, content: string) =>
  page.evaluate((next) => {
    const element = document.querySelector("[iiif-content]");
    if (element) element.setAttribute("iiif-content", next);
    else dispatchEvent(new CustomEvent("content", { detail: next }));
  }, content);

const column = (page: Page) => page.locator(".clover-canvas-viewport").first();
const pageNamed = (page: Page, name: string) =>
  page.getByRole("group", { name, exact: true });
/** What a key has gone to, as it is said. */
const said = (page: Page) =>
  page.locator('.clover-pdf > [role="status"]').first();

interface Place {
  /** The page at the line under the controls, where the first page begins, from 1. */
  page: number;
  /** How much of it is over that line, in hundredths. */
  down: number;
  /** The same, unrounded: a phone's pixels put it a little to either side. */
  exactly: number;
  /** There are no more below. */
  isAtEnd: boolean;
}
declare global {
  interface Window {
    __place: () => Place;
    /** Each place there has been since `watchPlace`, as a frame showed it. */
    __places: Place[];
    /** What has been copied, and each time focus went from where it was. */
    __heard: string[];
  }
}
/** In the page, from the first: where its pages are. */
const readPlaces = (page: Page) =>
  page.addInitScript(() => {
    window.__place = () => {
      const box = document.querySelector(".clover-canvas-viewport")!;
      const line =
        box.getBoundingClientRect().top +
        parseFloat(getComputedStyle(box).paddingTop);
      const pages = [...box.querySelectorAll(".clover-pdf-page")].map((each) =>
        each.getBoundingClientRect(),
      );
      const at = pages.findIndex(({ bottom }) => bottom > line + 0.5);
      const { top, height } = pages[at];
      const exactly = (100 * (line - top)) / height;
      return {
        page: at + 1,
        // Never the -0 a rounding leaves.
        down: Math.round(exactly) + 0,
        exactly,
        isAtEnd: box.scrollTop + box.clientHeight >= box.scrollHeight - 1,
      };
    };
  });
const SIDES: Side[] = ["top", "right", "bottom", "left"];
const placeOf = (page: Page) => page.evaluate(() => window.__place());
/** From here, each place a frame shows is kept, once, in `window.__places`. */
const watchPlace = (page: Page) =>
  page.evaluate(() => {
    const places: Place[] = (window.__places = [window.__place()]);
    // Observed from each frame, it hears after the view's own observers, just before the
    // frame is painted: what is seen, never what a change left between two frames.
    const next = () =>
      requestAnimationFrame(() => {
        const shown = new ResizeObserver(() => {
          shown.disconnect();
          const [now, last] = [window.__place(), places[places.length - 1]];
          if (
            now.page !== last.page ||
            Math.abs(now.exactly - last.exactly) >= 1
          )
            places.push(now);
          next();
        });
        shown.observe(document.querySelector(".clover-canvas-viewport")!);
      });
    next();
  });
const placesSeen = (page: Page) => page.evaluate(() => window.__places);

/** Until a page's links are Tab stops, a moment after they are there: no hand is as quick. */
const linksAreStops = (one: Locator) =>
  expect(one.locator(".clover-pdf-link[tabindex]")).toHaveCount(0);

/** Everything Tab stops at from here until it is out: a control or a link by its name, the column. */
async function stopsUntilOutside(page: Page, tab: string) {
  const stops: string[] = [];
  for (let press = 0; press < 60; press++) {
    await page.keyboard.press(tab);
    const stop = await page.evaluate(() => {
      const at = document.activeElement!;
      if (at.classList.contains("clover-canvas-viewport")) return "the column";
      const by = at.getAttribute("aria-labelledby")?.split(" ");
      const names = by?.map((id) => document.getElementById(id)?.textContent);
      return (
        at.getAttribute("aria-label") ?? (names ?? [at.textContent]).join(" ")
      );
    });
    if (stop === "Outside") return stops;
    stops.push(stop);
  }
  throw new Error(`No way out after ${stops.join(", ")}`);
}

const axePath = createRequire(__filename).resolve("axe-core/axe.min.js");
/** What axe finds that is serious or critical, as `axe.spec.ts` asks of the other views. */
async function violations(page: Page) {
  await page.addScriptTag({ path: axePath });
  await eased(page);
  return page.evaluate(async () => {
    const { violations: found } = await (window as any).axe.run(document, {
      resultTypes: ["violations"],
    });
    return found
      .filter(({ impact }: any) => /serious|critical/.test(impact))
      .map(({ id, nodes }: any) => ({
        id,
        // Axe 4.11 does not know that a table may have a `caption` of its own (ARIA 1.2).
        nodes: nodes
          .filter(
            ({ failureSummary }: any) =>
              !/not allowed: \[role=caption\]$/.test(failureSummary.trim()),
          )
          .map(({ html }: any) => html.slice(0, 120)),
      }))
      .filter(({ nodes }: any) => nodes.length);
  });
}

test.beforeEach(async ({ page }, { project, title }) => {
  test.skip(
    project.name === "react19" && title.includes("<"),
    "the elements, once",
  );
  await readPlaces(page);
  await serveIIIF(page);
  await serveManifests(page);
});

const inRoot = (after = "") =>
  asElements(
    (content) =>
      `<clover-root iiif-content="${content}"><clover-body style="height: 60vh"></clover-body>${after}</clover-root>`,
  );
/** Where a PDF shows, each in React and as an element. */
const PLACES: Record<string, Open> = {
  "a Body in React": inReact("composed"),
  "a <clover-body>": inRoot(),
  "a Canvas alone in React": inReact("canvas"),
  "a <clover-canvas> alone": asElements(
    (content) => `<clover-canvas iiif-content="${content}"></clover-canvas>`,
  ),
  "a Pdf by itself in React": inReact("pdf"),
  "a <clover-pdf> by itself": asElements(
    (content) => `<clover-pdf iiif-content="${content}"></clover-pdf>`,
  ),
};

for (const [where, open] of Object.entries(PLACES))
  test(`a PDF in ${where}: its names, its keys and its links, from the keyboard`, async ({
    page,
    isMobile,
    browserName,
  }) => {
    test.skip(isMobile, "a keyboard's");
    await open(page, paintedBy(TAGGED, "picture"));
    const [first, second, third] = ["iii 1 / 3", "1 2 / 3", "2 3 / 3"].map(
      (name) => pageNamed(page, name),
    );
    const wide = () =>
      column(page).evaluate(
        (box) => box.firstElementChild!.clientWidth / box.clientWidth,
      );

    // What it is, and what its keys do.
    await expect(column(page)).toHaveRole("group");
    await expect(column(page)).toHaveAccessibleName("Canvas 1, tagged");
    await expect(column(page)).toHaveAttribute("aria-roledescription", "PDF");
    await expect(column(page)).toHaveAccessibleDescription(
      /^Use the arrow keys, Page Up and Page Down to scroll the pages/,
    );

    // Its controls, then its pages, then the links of the page in view, once each, and out.
    const pictures = first.getByRole("link", { name: "Pictures 2" });
    await expect(pictures).toBeVisible();
    await linksAreStops(first);
    const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
    expect(await stopsUntilOutside(page, tab)).toEqual([
      ...["Zoom in", "Zoom out", "Reset zoom", "Full screen"],
      "Open Canvas 1, tagged",
      "the column",
      ...["IIIF resources", "Sheets 1", "Folding a sheet 1"],
      ...["Sizes of paper 1", "Pictures 2"],
      // The pager's, after the Body.
      ...(where === "a Body in React" ? ["NextNext"] : []),
    ]);

    // Page Down scrolls the pages, and neither the page around them nor the Canvas moves.
    await column(page).focus();
    await page.keyboard.press("PageDown", { delay: 60 });
    await expect
      .poll(() => column(page).evaluate((box) => box.scrollTop))
      .toBeGreaterThan(100);
    await page.keyboard.press("End");
    await expect(said(page)).toHaveText("3 / 3");
    await expect(third).toBeInViewport();
    await page.keyboard.press("Home");
    await expect(said(page)).toHaveText("1 / 3");
    expect(await placeOf(page)).toMatchObject({ page: 1, down: 0 });
    expect(await page.evaluate(() => scrollY)).toBe(0);
    await expect(column(page)).toHaveAccessibleName("Canvas 1, tagged");

    // Plus zooms in, and 0 goes back.
    await page.keyboard.press("+");
    await expect.poll(wide).toBeCloseTo(1.5, 2);
    await page.keyboard.press("0");
    await expect.poll(wide).toBeCloseTo(1, 2);

    // A link inside goes to its page, and focus with it; one out says it opens a tab.
    await pictures.focus();
    await page.keyboard.press("Enter");
    await expect(third).toBeFocused();
    expect((await placeOf(page)).page).toBe(3);
    const out = first.getByRole("link", { name: "IIIF resources" });
    await expect(out).toHaveAttribute("target", "_blank");
    await expect(out).toHaveAttribute("rel", "noopener noreferrer");
    await expect(out).toHaveAccessibleDescription("Opens in a new tab.");

    await expect(second.getByRole("table")).toHaveCount(1);
    expect(await violations(page)).toEqual([]);
  });

const alone = PLACES["a Pdf by itself in React"];
/** Its styles in Clover's layer, as the package has them, so a page's own rules are over them. */
const layered = PLACES["a <clover-pdf> by itself"];
/** The picture a place on the page has once it holds still. */
const atRest = async (look: () => Promise<Buffer>) => {
  let own = await look();
  await expect
    .poll(async () => {
      const was = own;
      own = await look();
      return own.equals(was);
    })
    .toBe(true);
  return own;
};
/** Rules of the web page's own, there from its start, in every page opened next. */
const styled = (page: Page, rules: string) =>
  page.addInitScript(
    (css) =>
      addEventListener("DOMContentLoaded", () => {
        const style = document.createElement("style");
        style.textContent = css;
        document.head.append(style);
      }),
    rules,
  );

test("a tagged PDF reads as its tags say, page by page, its headings under the page's (WCAG 1.3.1)", async ({
  page,
}) => {
  await alone(page, paintedBy(TAGGED));
  // Never its running heads nor its page numbers, which are no part of what it says.
  await expect(pageNamed(page, "iii 1 / 3")).toMatchAriaSnapshot(`
    - group "iii 1 / 3":
      - /children: equal
      - heading "Paper and pages" [level=3]
      - paragraph:
        - text: How a sheet of paper becomes the pages of a book, in two short pages. A viewer such as Clover shows a book’s pages as
        - link "IIIF resources":
          - /url: https://iiif.io/
        - text: ", and this file is one of its own, made to test how it reads a PDF."
      - heading "Contents" [level=4]
      - list:
        - listitem:
          - link "Sheets 1"
        - listitem:
          - list:
            - listitem:
              - link "Folding a sheet 1"
            - listitem:
              - link "Sizes of paper 1"
        - listitem:
          - link "Pictures 2"
  `);
  await expect(pageNamed(page, "1 2 / 3")).toMatchAriaSnapshot(`
    - group "1 2 / 3":
      - /children: equal
      - heading "Sheets" [level=4]
      - paragraph: /^A book is printed on large sheets/
      - heading "Folding a sheet" [level=5]
      - paragraph: "A format is named for how often its sheet is folded:"
      - list:
        - listitem: "• Folio: once, for two leaves."
        - listitem:
          - text: "• Quarto: twice, for four leaves."
          - list:
            - listitem: 1. The first fold is across the long side.
            - listitem: 2. The second is across the first.
        - listitem: "• Octavo: three times, for eight leaves."
      - paragraph: /^En français, une feuille/
      - heading "Sizes of paper" [level=5]
      - paragraph: /^Most of the world cuts paper to one standard/
      - table "Table 1. Sheets of paper.":
        - caption: Table 1. Sheets of paper.
        - rowgroup:
          - row:
            - columnheader "Series"
            - columnheader "Size"
            - columnheader "Millimeters"
          - row:
            - columnheader "Width"
            - columnheader "Height"
        - rowgroup:
          - row:
            - 'rowheader "A series: each sheet is half the"'
            - rowheader "A3"
            - cell "297"
            - cell "420"
          - row:
            - rowheader "A4"
            - cell "210"
            - cell "297"
  `);
  await expect(pageNamed(page, "2 3 / 3")).toMatchAriaSnapshot(`
    - group "2 3 / 3":
      - /children: equal
      - table "Table 1. Sheets of paper."
      - heading "Pictures" [level=4]
      - paragraph: /^A picture may be printed with the words/
      - figure "Figure 1. A landscape in five colors.":
        - img "A low sun over two green hills and a yellow field"
        - caption: Figure 1. A landscape in five colors.
      - paragraph:
        - text: How its sheet was folded is under
        - link "Folding a sheet"
        - text: ", on page 1."
  `);
  // The PDF's own language on its pages, and the French in it said to be so (3.1.1, 3.1.2).
  await expect(page.locator(".clover-pdf-pages")).toHaveAttribute(
    "lang",
    "en-US",
  );
  expect(
    await page
      .getByText(/^En français/)
      .evaluate((words) => words.closest("[lang]")!.getAttribute("lang")),
  ).toMatch(/^fr/);
});

test("a PDF without tags: a link where it has one, and words alone where it has an action", async ({
  page,
}) => {
  await alone(page, paintedBy(pdfAt("untagged")));
  const links = pageNamed(page, "1 / 2").getByRole("link");
  await expect(links).toHaveCount(5);
  // One over a picture has no words, so its address is its name; one is relative to the file.
  expect(
    await links.evaluateAll((all) =>
      all.map((link) => [
        link.getAttribute("aria-label"),
        (link as HTMLAnchorElement).href.replace(
          /.*#clover-pdf-.*-page-/,
          "page ",
        ),
      ]),
    ),
  ).toEqual([
    ["iiif.io", "https://iiif.io/"],
    ["https://iiif.io/api/image/3.0/", "https://iiif.io/api/image/3.0/"],
    [
      "the IIIF Presentation API, version 3.0",
      "https://iiif.io/api/presentation/3.0/",
    ],
    ["notes.html", "https://fixtures.test/pdf/notes.html"],
    ["the second page", "page 2"],
  ]);
  // An action a viewer names is no address: its words are there, and no link.
  await expect(pageNamed(page, "1 / 2")).toContainText("Next page.");
});

test("a scan has no words, so its picture has the page's name (WCAG 1.1.1)", async ({
  page,
}) => {
  await alone(page, paintedBy(pdfAt("jbig2")));
  const picture = page.getByRole("img", { name: "1 / 1", exact: true });
  await expect(picture).toBeVisible();
  // One whose words are read is not read twice.
  await page.goto("about:blank");
  await alone(page, paintedBy(TAGGED));
  await expect(
    page.getByRole("heading", { name: "Paper and pages" }),
  ).toHaveCount(1);
  await expect(
    page.locator(".clover-pdf-page").first().getByRole("img"),
  ).toHaveCount(0);
});

for (const [where, name] of [
  ["a Body in React", "missing"],
  ["a <clover-pdf> by itself", "damaged"],
] as const)
  test(`a ${name} PDF in ${where}: it says so, and can still be opened (WCAG 4.1.3)`, async ({
    page,
  }) => {
    await serveManifests(page, {
      missing: 404,
      damaged: Buffer.from("%PDF-1.7 and no more"),
    });
    await PLACES[where](page, paintedBy(pdfAt(name)));
    const note = page.locator(".clover-body-unloadable");
    await expect(note.getByRole("status")).toHaveText(
      "This PDF could not be loaded.",
    );
    await expect(
      note.getByRole("link", { name: `Open Canvas 1, ${name}` }),
    ).toHaveAttribute("href", pdfAt(name));
    // Its keys would do nothing, so it says none.
    await expect(column(page)).not.toHaveAttribute("aria-keyshortcuts");
    await expect(column(page)).not.toHaveAttribute("aria-roledescription");
  });

for (const [where, pager] of [
  ["a Body in React", ""],
  ["a <clover-body>", '<clover-items layout="pager"></clover-items>'],
] as const)
  test(`another Canvas in ${where}: its PDF opens at its first page, and focus goes from kind to kind`, async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "a keyboard's");
    const open = pager ? inRoot(pager) : PLACES[where];
    await open(page, paintedBy(TAGGED, pdfAt("untagged"), "picture"));
    await column(page).focus();
    await page.keyboard.press("End");
    await expect(said(page)).toHaveText("3 / 3");

    // The last one's pages go with it, and what was said of them.
    const turn = (name: string) => page.getByRole("button", { name }).click();
    await turn("Next");
    await expect(column(page)).toHaveAccessibleName("Canvas 2, untagged");
    await expect(pageNamed(page, "2 / 2")).toHaveCount(1);
    await expect(page.locator(".clover-pdf-page")).toHaveCount(2);
    await expect(said(page)).toHaveText("");
    expect(await placeOf(page)).toMatchObject({ page: 1, down: 0 });
    await turn("Next");
    await expect(page.locator(".clover-pdf")).toHaveCount(0);
    await turn("Previous");
    await turn("Previous");
    await expect(pageNamed(page, "iii 1 / 3")).toHaveCount(1);
    expect(await placeOf(page)).toMatchObject({ page: 1, down: 0 });

    // Focus on its pages goes to what takes their place, a picture, and back (2.4.3).
    await column(page).focus();
    for (const [content, name] of [
      [paintedBy("picture"), "Canvas 1, picture"],
      [paintedBy(pdfAt("untagged")), "Canvas 1, untagged"],
    ]) {
      await give(page, content);
      await expect(column(page)).toHaveAccessibleName(name);
      await expect(column(page)).toBeFocused();
    }
  });

for (const [where, open] of Object.entries({
  "in React": async (page, content) => {
    await page.goto(
      `/?scene=pdf&content=${encodeURIComponent(content)}&and=${encodeURIComponent(content)}`,
    );
  },
  "as <clover-pdf>s": asElements((content) =>
    [content, content]
      .map((each) => `<clover-pdf iiif-content="${each}"></clover-pdf>`)
      .join(""),
  ),
} satisfies Record<string, Open>))
  test(`two PDFs on one page, ${where}: each has ids, keys and links of its own`, async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "a keyboard's");
    await open(page, paintedBy(TAGGED));
    const pdfs = page.locator(".clover-pdf");
    const [one, other] = [pdfs.first(), pdfs.last()];
    await expect(one).toHaveAttribute("data-status", "ready");
    await expect(other).toHaveAttribute("data-status", "ready");
    // The same PDF in both, so every id in one would be in the other. The last page is read last.
    for (const each of [one, other])
      await expect(
        each.getByRole("link", { name: "Folding a sheet", exact: true }),
      ).toHaveCount(1);
    expect(
      await page.evaluate(() => {
        const ids = [...document.querySelectorAll("[id]")].map(({ id }) => id);
        return ids.filter((id, at) => ids.indexOf(id) < at);
      }),
    ).toEqual([]);
    // One worker reads both.
    expect(page.workers()).toHaveLength(1);

    // A key moves the one that has focus, and a link goes to its own PDF's page.
    await one.locator(".clover-canvas-viewport").focus();
    await page.keyboard.press("End");
    await expect(one.locator("> [role=status]")).toHaveText("3 / 3");
    await expect(other.locator("> [role=status]")).toHaveText("");
    await other.getByRole("link", { name: "Sheets 1" }).focus();
    await page.keyboard.press("Enter");
    await expect(other.getByRole("group", { name: "1 2 / 3" })).toBeFocused();
    await expect(one.locator("> [role=status]")).toHaveText("3 / 3");

    // With one gone, the other is painted still, here at another size.
    await one.evaluate((figure) => figure.closest("clover-pdf")?.remove());
    if (where === "in React") await give(page, paintedBy("picture"));
    await expect(pdfs).toHaveCount(1);
    const wide = () =>
      other
        .locator("canvas")
        .evaluateAll((all) =>
          Math.max(...all.map((each) => (each as HTMLCanvasElement).width)),
        );
    const was = await wide();
    await page.keyboard.press("+");
    await expect.poll(wide).toBeGreaterThan(1.4 * was);
  });

for (const policy of ["no-referrer", "unsafe-url"])
  test(`the PDF's file is asked for as the page's referrer policy has it (${policy})`, async ({
    page,
  }) => {
    // A server's own headers, as a route's request has none of what the network adds.
    const server = await serveSlowly(pdfOf([{ words: [["A page", 72, 720]] }]));
    server.letGo();
    await page.addInitScript((content) => {
      addEventListener("DOMContentLoaded", () =>
        document.head.append(
          Object.assign(document.createElement("meta"), {
            name: "referrer",
            content,
          }),
        ),
      );
    }, policy);
    await alone(page, paintedBy(server.url));
    await expect(page.getByText("A page")).toHaveCount(1);
    expect(server.asked.map(({ headers }) => headers.referer)).toEqual([
      policy === "unsafe-url" ? page.url() : undefined,
    ]);
    server.close();
  });

test("focus shows round the column on every side, wherever its pages are (WCAG 2.4.7)", async ({
  page,
  isMobile,
  browserName,
}) => {
  test.skip(isMobile, "a keyboard's focus");
  await alone(page, paintedBy(TAGGED));
  await column(page).focus();
  const ringed = async () => {
    const tones: string[] = [];
    for (const side of SIDES)
      tones.push(await edge(page, column(page), { side }));
    return tones.filter((each) => RINGED.test(each)).length;
  };
  for (const forcedColors of ["none", "active"] as const) {
    // WebKit answers the query, and forces no color.
    if (forcedColors === "active" && browserName === "webkit") break;
    await page.emulateMedia({ forcedColors });
    for (const key of ["End", "Home"]) {
      await page.keyboard.press(key);
      await expect(said(page)).toHaveText(key === "End" ? "3 / 3" : "1 / 3");
      await expect.poll(ringed).toBe(4);
    }
  }
  await column(page).blur();
  await expect.poll(ringed).toBe(0);
});

/** Ninety pages, each with a link along its very top and one along its very foot. */
const LONG = pdfOf(
  Array.from({ length: 90 }, (_, at): PageOf => {
    const page = at + 1;
    return {
      words: [
        [`The top of ${page}`, 60, 826],
        [`The foot of ${page}`, 60, 6],
      ],
      links: [
        [`https://example.org/top/${page}`, [60, 823, 600, 840]],
        [`https://example.org/foot/${page}`, [60, 2, 600, 19]],
      ],
    };
  }),
);
/** What lies over the link that has focus, of the controls, and what of it its column cuts off. */
const covered = (page: Page) =>
  page.evaluate(() => {
    const link = document.activeElement!.getBoundingClientRect();
    const box = document
      .querySelector(".clover-canvas-viewport")!
      .getBoundingClientRect();
    const over = [
      ...document.querySelectorAll(
        ".clover-canvas-controls :is(button, a), .clover-pdf-place, .clover-canvas-exit-full-screen",
      ),
    ].filter((each) => {
      const { left, right, top, bottom } = each.getBoundingClientRect();
      // The page's place, in a row with no room for it, lies past its box, which cuts it off.
      const room = each.closest(".clover-pdf-place-room");
      return (
        each.checkVisibility({ visibilityProperty: true }) &&
        !(room && top >= room.getBoundingClientRect().bottom) &&
        left < link.right &&
        right > link.left &&
        top < link.bottom &&
        bottom > link.top
      );
    });
    return [
      ...over.map((each) => each.className),
      ...(link.top < box.top || link.bottom > box.bottom ? ["cut off"] : []),
    ];
  });

test("Tab from page 80 of 90 goes through that page's links, each clear of the controls, and out (WCAG 2.1.2, 2.4.11)", async ({
  page,
  isMobile,
  browserName,
}) => {
  test.skip(isMobile, "a keyboard's");
  await serveManifests(page, { long: LONG });
  await alone(page, paintedBy(pdfAt("long")));
  await column(page).focus();
  const eightieth = pageNamed(page, "80 / 90");
  await column(page).evaluate((box) => {
    box.scrollTop =
      box.querySelectorAll<HTMLElement>(".clover-pdf-page")[79].offsetTop;
  });
  await expect(eightieth.getByRole("link")).toHaveCount(2);
  await linksAreStops(eightieth);
  const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
  for (const name of ["The top of 80", "The foot of 80"]) {
    await page.keyboard.press(tab);
    await expect(page.getByRole("link", { name, exact: true })).toBeFocused();
    await expect.poll(() => covered(page)).toEqual([]);
  }
  await page.keyboard.press(tab);
  await expect(page.getByRole("button", { name: "Outside" })).toBeFocused();
  // And back through no more than the links now in view, to the column.
  let presses = 0;
  do await page.keyboard.press(`Shift+${tab}`);
  while (
    ++presses < 6 &&
    !(await column(page).evaluate((box) => box === document.activeElement))
  );
  expect(presses).toBeLessThan(6);
});

test("in full screen, 320 pixels wide, a link at a page's top or foot is clear of the controls and the way out (WCAG 2.4.11)", async ({
  page,
  isMobile,
  browserName,
}) => {
  test.skip(isMobile, "a keyboard's");
  // Its full screen here is as wide as a screen, whatever the page was.
  test.skip(browserName === "firefox", "never 320 pixels wide");
  await page.setViewportSize({ width: 320, height: 640 });
  await serveManifests(page, { long: LONG });
  await alone(page, paintedBy(pdfAt("long")));
  // Behind More, in a row with no room for them all.
  await page.locator(".clover-canvas-more button[aria-expanded]").click();
  await page.getByRole("button", { name: "Full screen", exact: true }).click();
  const exit = page.locator(".clover-canvas-exit-full-screen");
  await expect(exit).toBeVisible();
  const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
  for (const [key, place, first, last] of [
    ["End", "90 / 90", "The top of 90", "The foot of 90"],
    ["Home", "1 / 90", "The top of 1", "The foot of 1"],
  ]) {
    await column(page).focus();
    await page.keyboard.press(key);
    await expect(said(page)).toHaveText(place);
    await expect(
      page.getByRole("link", { name: first, exact: true }),
    ).toBeInViewport();
    await linksAreStops(pageNamed(page, place));
    const stops: string[] = [];
    for (let press = 0; press < 4; press++) {
      await page.keyboard.press(tab);
      const link = page.locator(".clover-pdf-link:focus");
      if (!(await link.count())) break;
      stops.push((await link.getAttribute("aria-label"))!);
      await expect.poll(() => covered(page)).toEqual([]);
    }
    expect(stops).toEqual(expect.arrayContaining([first, last]));
  }
});

test("the Panel, shut halfway down a page and opened again, leaves the pages where they are", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "the Panel floats over the Body there");
  await page.goto(`/?scene=viewer&content=${PDF}`);
  await ready(page);
  await column(page).evaluate((box) => {
    const [, second] = box.querySelectorAll<HTMLElement>(".clover-pdf-page");
    box.scrollTop = second.offsetTop + second.offsetHeight / 2;
  });
  await expect.poll(async () => (await placeOf(page)).page).toBe(2);
  await watchPlace(page);
  const wide = () => column(page).evaluate((box) => box.clientWidth);
  const was = await wide();
  for (const isOpen of [false, true]) {
    await page.getByRole("button", { name: "More information" }).click();
    await expect.poll(async () => (await wide()) > was).toBe(!isOpen);
  }
  expect(await placesSeen(page)).toHaveLength(1);
});

/** Five sizes of page, one after another, over forty pages that take their time in coming. */
const SHAPES = [
  [595, 842],
  [595, 420],
  [612, 792],
  [1191, 842],
  [200, 600],
];
const MIXED = pdfOf(
  Array.from({ length: 40 }, (_, at): PageOf => {
    const [width, height] = SHAPES[at % 5];
    return { width, height, words: [[`${at + 1}`, 20, 20]], bytes: 20_000 };
  }),
);
for (const where of ["halfway down page 20", "at the end"])
  test(`pages of mixed sizes from a slow server never move what is in view, ${where}`, async ({
    page,
  }) => {
    const server = await serveSlowly(MIXED);
    await alone(page, paintedBy(server.url));
    /** How each page is shaped, by its height over its width: how much higher it is. */
    const shapes = () =>
      page.locator(".clover-pdf-paper").evaluateAll((all) =>
        all.map((each) => {
          const { width, height } = each.getBoundingClientRect();
          return (height / width).toFixed(1);
        }),
      );
    const own = Array.from({ length: 40 }, (_, at) => {
      const [width, height] = SHAPES[at % 5];
      return (height / width).toFixed(1);
    });
    await column(page).evaluate((box, isAtEnd) => {
      const twentieth =
        box.querySelectorAll<HTMLElement>(".clover-pdf-page")[19];
      box.scrollTop = isAtEnd
        ? box.scrollHeight
        : twentieth.offsetTop + twentieth.offsetHeight / 2;
    }, where === "at the end");
    // The sizes in the middle of the file have yet to come: each is taken for the first's.
    expect((await shapes()).slice(10, 30)).toEqual(Array(20).fill(own[0]));
    await watchPlace(page);
    server.letGo();
    await expect.poll(shapes).toEqual(own);
    const places = await placesSeen(page);
    if (where === "at the end")
      expect(places.filter(({ isAtEnd }) => !isAtEnd)).toEqual([]);
    else expect(places).toEqual([{ ...places[0], page: 20 }]);
    server.close();
  });

test("zoomed in five times over, a turned page's words lie on their glyphs, whichever way it is turned", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a keyboard's zoom");
  await alone(page, paintedBy(pdfAt("turned")));
  await column(page).focus();
  for (let press = 0; press < 4; press++) await page.keyboard.press("+");
  await expect
    .poll(() =>
      page.locator(".clover-pdf-pages").evaluate((all) => all.clientWidth),
    )
    .toBeGreaterThan(5000);
  for (const [at, turn] of [90, 180, 270].entries()) {
    const box = page.locator(".clover-pdf-page").nth(at);
    const words = box.getByText(`Turned ${turn} degrees`, { exact: true });
    await words.evaluate((run) => run.scrollIntoView({ block: "center" }));
    const picture = box.locator("canvas").first();
    // How far each side of the ink is from the words' own, in their height.
    const off = async () =>
      picture.evaluate(
        (canvas: HTMLCanvasElement, run) =>
          new Promise<number[]>((resolve) =>
            // WebKit gives what it has painted so far to a read outside a frame.
            requestAnimationFrame(() => {
              const { left, top, width } = canvas.getBoundingClientRect();
              const scale = canvas.width / width;
              const word = run!.getBoundingClientRect();
              const room = word.height / 2;
              const [x, y, wide, tall] = [
                word.left - left - room,
                word.top - top - room,
                word.width + 2 * room,
                word.height + 2 * room,
              ].map((each) => Math.round(each * scale));
              const { data } = canvas
                .getContext("2d")!
                .getImageData(x, y, wide, tall);
              const ink = [wide, tall, 0, 0];
              for (let dot = 0; dot < wide * tall; dot++) {
                if (data[4 * dot] > 128 || !data[4 * dot + 3]) continue;
                const [across, down] = [dot % wide, Math.floor(dot / wide)];
                ink[0] = Math.min(ink[0], across);
                ink[1] = Math.min(ink[1], down);
                ink[2] = Math.max(ink[2], across + 1);
                ink[3] = Math.max(ink[3], down + 1);
              }
              const own = [room, room, room + word.width, room + word.height];
              resolve(
                ink.map((side, by) => (side / scale - own[by]) / word.height),
              );
            }),
          ),
        await words.elementHandle(),
      );
    await expect
      .poll(async () => (await off()).filter((by) => Math.abs(by) > 0.15))
      .toEqual([]);
  }
});

/** Twelve pages with each word a run of its own, as a scan's are: "one1of1 two1of1 three1of1"… */
const APART = Array.from({ length: 12 }, (_, at) => ({
  words: [700, 400, 90].flatMap((y, line) =>
    [72, 250, 420].map((x, word): [string, number, number] => [
      `${["one", "two", "three"][word]}${line + 1}of${at + 1}`,
      x,
      y,
    ]),
  ),
}));

/** Each word a page of the PDF has: how it lies, where, and how wide and tall, as shares of the page. */
type Words = Awaited<ReturnType<typeof wordsOf>>;
const wordsOf = (sheet: Locator) =>
  sheet.evaluate((box) => {
    const own = box.getBoundingClientRect();
    return (
      [...box.querySelectorAll<HTMLElement>(".clover-pdf-text span")]
        .filter((run) => !run.firstElementChild && run.textContent!.trim())
        // But for the notes that describe them, which have no place.
        .filter((run) => run.getClientRects().length)
        .map((run) => {
          const range = document.createRange();
          range.selectNodeContents(run);
          const { left, top, width, height } = range.getBoundingClientRect();
          const { position, transform } = getComputedStyle(run);
          return {
            text: run.textContent!,
            lies: `${position} ${transform === "none" ? "" : "stretched"}`,
            at: [(left - own.left) / own.width, (top - own.top) / own.height],
            wide: width / own.width,
            tall: height / own.height,
          };
        })
    );
  });

/** What a copy has of a page's words, all of them selected. */
const copyOf = (sheet: Locator) =>
  sheet.evaluate((box) => {
    getSelection()!.selectAllChildren(box.querySelector(".clover-pdf-text")!);
    let said = "";
    addEventListener(
      "copy",
      ({ clipboardData }) => (said = clipboardData!.getData("text/plain")),
      { once: true },
    );
    box.querySelector(".clover-pdf-text")!.dispatchEvent(
      new ClipboardEvent("copy", {
        clipboardData: new DataTransfer(),
        bubbles: true,
        cancelable: true,
      }),
    );
    getSelection()!.removeAllRanges();
    return said;
  });

test("words far from view are read, found and copied from their own place, and none is a layer for Safari to go through", async ({
  page,
}) => {
  await serveManifests(page, { scan: pdfOf(APART) });
  await alone(page, paintedBy(pdfAt("scan")));
  const ninth = page.locator(".clover-pdf-page").nth(8);
  const last = ninth.getByText("three3of9", { exact: true });
  await expect(last).toHaveCount(1);
  // Out of view they lie in flow, there to be read as any (WCAG 1.3.1).
  const far = await wordsOf(ninth);
  expect(new Set(far.map(({ lies }) => lies))).toEqual(new Set(["static "]));
  const says = await ninth.ariaSnapshot();
  for (const { text } of far) expect(says).toContain(text);
  const farCopy = await copyOf(ninth);

  await last.evaluate((run) => run.scrollIntoView({ block: "center" }));
  // So what goes to a word in a page's last line, as Find does, has it in view.
  await expect(last).toBeInViewport();
  await expect
    .poll(async () => [
      ...new Set((await wordsOf(ninth)).map(({ lies }) => lies)),
    ])
    .toEqual(["absolute stretched"]);
  await expect(last).toBeInViewport();
  const near = await wordsOf(ninth);
  expect(near.map(({ text }) => text)).toEqual(far.map(({ text }) => text));
  for (const [n, { at, text }] of near.entries())
    for (const side of [0, 1])
      expect(Math.abs(at[side] - far[n].at[side]), text).toBeLessThan(0.003);
  expect(await ninth.ariaSnapshot()).toBe(says);
  expect(await copyOf(ninth)).toBe(farCopy);
});

/** Looks for two words, each by itself in the PDF, low on its third page, and waits until they are in view. */
const findLow = async (page: Page, presses: number) => {
  await column(page).focus();
  for (let press = 0; press < presses; press++) await page.keyboard.press("+");
  const third = page.locator(".clover-pdf-page").nth(2);
  await expect.poll(async () => (await wordsOf(third)).length).not.toBe(0);
  await expect.poll(async () => (await wordsOf(third))[0].lies).toBe("static ");
  const isFound = await page.evaluate(() =>
    (window as any).find("two3of3 three3of3"),
  );
  expect(isFound).toBe(true);
  await expect
    .poll(() =>
      column(page).evaluate((box) => {
        const seen = box.getBoundingClientRect();
        const found = getSelection()!.getRangeAt(0).getBoundingClientRect();
        return found.top >= seen.top && found.bottom <= seen.bottom;
      }),
    )
    .toBe(true);
};

for (const presses of [0, 3])
  test(`two words apart, found low on a page far from view, come into view with it, zoomed in ${presses} times`, async ({
    page,
    browserName,
  }) => {
    test.skip(
      browserName === "chromium",
      "its find() brings nothing into view",
    );
    await serveManifests(page, { scan: pdfOf(APART) });
    await alone(page, paintedBy(pdfAt("scan")));
    await findLow(page, presses);
  });

for (const when of ["before", "after"])
  test(`a scroll in the same frame as a zoom, just ${when} it, is kept`, async ({
    page,
  }) => {
    await serveManifests(page, { scan: pdfOf(APART) });
    await alone(page, paintedBy(pdfAt("scan")));
    await expect(page.locator(".clover-pdf-page")).toHaveCount(12);
    const off = await column(page).evaluate(async (box, isBefore) => {
      const seventh = box.querySelectorAll<HTMLElement>(".clover-pdf-page")[6];
      const off = () => box.scrollTop / seventh.offsetTop;
      const scroll = () => (box.scrollTop = seventh.offsetTop);
      const frame = () => new Promise(requestAnimationFrame);
      await frame();
      if (isBefore) scroll();
      box.dispatchEvent(
        new KeyboardEvent("keydown", { key: "+", bubbles: true }),
      );
      // React has it on the page by now, and no frame has come.
      await Promise.resolve();
      if (!isBefore) scroll();
      const was = off();
      for (let frames = 0; frames < 4; frames++) await frame();
      return { zoomed: seventh.offsetWidth / box.clientWidth, was, is: off() };
    }, when === "before");
    expect(off.zoomed).toBeGreaterThan(1.3);
    expect(off.was).toBeCloseTo(1, 1);
    expect(off.is).toBeCloseTo(1, 1);
  });

/** A browser whose visitor has letters in a size of their own: the least for one language, or all larger. */
const THEIRS: Record<string, LaunchOptions[]> = {
  firefox: [
    { firefoxUserPrefs: { "font.minimum-size.x-western": 24 } },
    { firefoxUserPrefs: { "font.minimum-size.he": 24 } },
    {
      firefoxUserPrefs: {
        "browser.display.os-zoom-behavior": 2,
        "ui.textScaleFactor": 150,
      },
    },
  ],
  chromium: [{ args: ["--blink-settings=minimumFontSize=24"] }],
};

test("they do for a visitor who has no letters smaller than a size of their own", async ({
  playwright,
  browserName,
  baseURL,
}) => {
  test.skip(
    browserName !== "firefox",
    "Chromium's find() brings nothing into view, and WebKit has no such setting here",
  );
  const browser = await playwright.firefox.launch(THEIRS.firefox[0]);
  const page = await browser.newPage({ baseURL });
  await serveManifests(page, { scan: pdfOf(APART) });
  await alone(page, paintedBy(pdfAt("scan")));
  await findLow(page, 3);
  await browser.close();
});

/** Checks that two readings of a page's words have each in one place, as wide and as tall there. */
const expectSame = (is: Words, was: Words, how = "as it was") => {
  expect(is.map(({ text }) => text)).toEqual(was.map(({ text }) => text));
  for (const [n, { text, at, wide, tall }] of is.entries()) {
    const [x, y] = was[n].at;
    for (const off of [
      at[0] - x,
      at[1] - y,
      wide - was[n].wide,
      tall - was[n].tall,
    ])
      expect(Math.abs(off), `${text}, ${how}`).toBeLessThan(0.003);
  }
};

test("words lie over their glyphs, and those typed on a page where they show, whatever size a visitor has letters in", async ({
  page,
  playwright,
  browserName,
  isMobile,
  baseURL,
}) => {
  test.skip(
    isMobile || !THEIRS[browserName],
    "a browser on a computer's, and WebKit has no such setting here",
  );
  const [sheet] = APART;
  const typed: PageOf["typed"] = [["Typed on it", [72, 500, 300, 540]]];
  const pdf = pdfOf([{ ...sheet, size: 9, typed }], "he");
  const read = async (page: Page) => {
    await serveManifests(page, { theirs: pdf });
    await alone(page, paintedBy(pdfAt("theirs")));
    await expect(page.getByText("Typed on it")).toHaveCount(1);
    return wordsOf(page.locator(".clover-pdf-page"));
  };
  const own = await read(page);
  for (const options of THEIRS[browserName]) {
    const browser = await playwright[browserName].launch(options);
    const theirs = await read(await browser.newPage({ baseURL }));
    expectSame(theirs, own, JSON.stringify(options));
    await browser.close();
  }
});

test("a page measured in inches is as one in points is: its words, what is typed on it, and its links with their focus", async ({
  page,
  isMobile,
}) => {
  const lines = ["The first line of it", "and the second, a longer one"];
  const pageIn = (unit: number): PageOf => {
    const by = (...at: [number, number, number, number]) =>
      at.map((one) => one / unit) as typeof at;
    return {
      width: 612 / unit,
      height: 792 / unit,
      unit,
      size: 10.8 / unit,
      words: lines.map((line, at) => [line, 72 / unit, (720 - 14 * at) / unit]),
      typed: [["Typed on it", by(300, 600, 420, 640)]],
      links: [["https://example.org/", by(72, 650, 190, 664)]],
    };
  };
  await serveManifests(page, {
    points: pdfOf([pageIn(1)]),
    inches: pdfOf([pageIn(72)]),
  });
  const link = page.getByRole("link", { name: "https://example.org/" });
  const read = async (name: string) => {
    await alone(page, paintedBy(pdfAt(name)));
    await expect(link).toBeInViewport();
    const sheet = page.locator(".clover-pdf-page");
    const place = await link.evaluate((anchor) => {
      const { x, y, width, height } = anchor.getBoundingClientRect();
      const page = anchor.closest(".clover-pdf-page")!.getBoundingClientRect();
      return [x - page.x, y - page.y, width, height].map(Math.round);
    });
    return { words: await wordsOf(sheet), place };
  };
  const inPoints = await read("points");
  const inInches = await read("inches");
  expectSame(inInches.words, inPoints.words);
  expect(inInches.place).toEqual(inPoints.place);
  if (isMobile) return;

  // Each side of the link shows it has focus, close by (WCAG 2.4.7), and only what is over it is its.
  await link.focus();
  await page.keyboard.press("Shift");
  for (const side of SIDES)
    await expect
      .poll(() => edge(page, link, { side, out: 6 }), side)
      .toMatch(/dark/);
  const over = await link.evaluate((anchor) => {
    const { left, right, top, bottom } = anchor.getBoundingClientRect();
    const [across, down] = [(left + right) / 2, (top + bottom) / 2];
    return [
      [across, down],
      [left - 9, down],
      [right + 9, down],
      [across, top - 9],
      [across, bottom + 9],
    ].map(([x, y]) => document.elementFromPoint(x, y) === anchor);
  });
  expect(over).toEqual([true, false, false, false, false]);

  const { x, y, width, height } = (await page
    .getByText(lines[1])
    .boundingBox())!;
  const middle = y + height / 2;
  expect(await drag(page, [x + 2, middle], [x + width - 2, middle])).toBe(
    lines[1],
  );
});

/** The words that are selected, on one line. */
const selected = async (page: Page) =>
  (await page.evaluate(() => String(getSelection())))
    .replace(/\s+/g, " ")
    .trim();

/** What a mouse selects from one place to another, at once or on from what is selected. */
async function drag(page: Page, from: Point, to: Point, key?: "Shift") {
  if (key) await page.keyboard.down(key);
  else await page.evaluate(() => getSelection()!.removeAllRanges());
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 6 });
  await page.mouse.up();
  if (key) await page.keyboard.up(key);
  return selected(page);
}
type Point = [x: number, y: number];

test("a drag from the blank beside a line, or under it, has the words from there and no others", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a mouse's");
  const lines = ["The first line", "the second, a longer one", "and a third"];
  await serveManifests(page, {
    lines: pdfOf([
      { words: lines.map((line, at) => [line, 90, 780 - 20 * at]) },
    ]),
  });
  for (const [name, line] of [
    ["lines", lines[1]],
    // On a sheet its page turns, so its lines go up that.
    ["turned", "Turned 90 degrees"],
  ]) {
    await alone(page, paintedBy(pdfAt(name)));
    const words = page.getByText(line);
    await expect(words).toBeInViewport();
    const { x, y, width, height } = (await words.boundingBox())!;
    const [end, middle] = [x + width, y + height / 2];
    for (const off of [4, 30]) {
      const how = `${name}, ${off} from it`;
      expect(
        await drag(page, [x - off, middle], [end - 2, middle]),
        `${how}, on its left`,
      ).toBe(line);
      expect(
        await drag(page, [end + off, middle], [x + 2, middle]),
        `${how}, on its right`,
      ).toBe(line);
    }
  }

  await alone(page, paintedBy(pdfAt("lines")));
  const [first, second, third] = lines.map((line) => page.getByText(line));
  await expect(third).toBeInViewport();
  /** Where a line's letter starts, in its middle. */
  const letter = (line: Locator, at: number) =>
    line.evaluate((run, at): [number, number] => {
      const range = document.createRange();
      range.setStart(run.firstChild!, at);
      range.setEnd(run.firstChild!, at + 1);
      const { left, top, height } = range.getBoundingClientRect();
      return [left, top + height / 2];
    }, at);
  const box = (await third.boundingBox())!;
  const [x, y] = await letter(third, lines[2].indexOf("third"));
  // Just over it too, where Chromium has it on the words, and on a Mac at the line's start.
  for (const from of [y + 2 * box.height, box.y - 0.75, box.y - 2.25])
    expect(
      await drag(page, [x + 1, from], [box.x + box.width - 2, y]),
      `from ${from - box.y} under its top`,
    ).toBe("third");
  // With Shift, from where the selection starts to the end of the line it is beside.
  const from = await letter(first, lines[0].indexOf("line"));
  await drag(page, from, from);
  const next = (await second.boundingBox())!;
  const beside: Point = [next.x + next.width + 20, next.y + next.height / 2];
  expect(await drag(page, beside, beside, "Shift")).toBe(`line ${lines[1]}`);
  // Among what is selected too, which Firefox has wait until it is let go of.
  expect(
    await drag(page, await letter(first, 0), [box.x + box.width + 20, y]),
  ).toBe(lines.join(" "));
  await page.keyboard.down("Shift");
  await page.mouse.click(next.x - 20, beside[1]);
  await page.keyboard.up("Shift");
  await expect.poll(() => selected(page)).toBe(lines[0]);
});

test("a drag from a column's blank has the words from there, and none of the next column's", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a mouse's");
  type Words = [text: string, x: number, y: number];
  const column = Array.from(
    { length: 12 },
    (_, n): Words => [`Line ${n} of the first column`, 72, 815 - 14 * n],
  );
  const next: Words[] = [
    ["A heading", 300, 815],
    ["The first line", 300, 780],
    ["and its last", 300, 766],
    ["Under a picture", 300, 725],
  ];
  await serveManifests(page, {
    columns: pdfOf([{ words: [...column, ...next] }]),
  });
  await alone(page, paintedBy(pdfAt("columns")));
  for (const [text, over] of [
    // Where a line of the first column is more level with it.
    ["The first line", 1.2],
    ["and its last", 0],
    ["Under a picture", 1.3],
    ["Under a picture", -1.8],
  ] as const) {
    const line = page.getByText(text);
    await expect(line).toBeInViewport();
    const { x, y, width, height } = (await line.boundingBox())!;
    const [end, middle] = [x + width, y + height / 2];
    const from = middle - over * height;
    const how = `${text}, from ${over} over it`;
    expect(
      await drag(page, [x - 6, from], [end - 2, middle]),
      `${how}, on its left`,
    ).toBe(text);
    expect(
      await drag(page, [end + 30, from], [x + 2, middle]),
      `${how}, on its right`,
    ).toBe(text);
  }

  // As well in what a web page gives no role, as a dialog's root often has none.
  const line = page.getByText("The first line");
  await line.evaluate((run) =>
    run.closest("body > *")!.setAttribute("role", "presentation"),
  );
  const { x, y, width, height } = (await line.boundingBox())!;
  const middle = y + height / 2;
  expect(
    await drag(page, [x + width + 30, middle], [x + 2, middle]),
    "in an element with no role",
  ).toBe("The first line");
});

test("a drag from beside words typed on a page has them, and none that are farther", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a mouse's");
  await serveManifests(page, {
    form: pdfOf([
      {
        words: [
          ["Name:", 72, 800],
          ["Signed:", 72, 780],
          // Beside them, and read last.
          ["Date:", 240, 800],
          ...[748, 731, 714].map((y): [string, number, number] => [
            `At ${y}`,
            240,
            y,
          ]),
        ],
        typed: [
          ["Ada Lovelace", [120, 796, 230, 816]],
          ["A note\nof several\nlines", [72, 704, 200, 764]],
        ],
      },
    ]),
  });
  await alone(page, paintedBy(pdfAt("form")));
  for (const lines of [["Ada Lovelace"], ["A note", "of several", "lines"]]) {
    const typed = page.getByText(lines[0]);
    await expect(typed).toBeInViewport();
    const { x, y, width, height } = (await typed.boundingBox())!;
    for (const [n, line] of lines.entries()) {
      const at = y + ((n + 0.5) * height) / lines.length;
      expect(await drag(page, [x + width + 8, at], [x + 2, at])).toBe(line);
    }
  }
});

test("a drag over any line of a note whose PDF has no look for it has that line", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a mouse's");
  const lines = Array.from({ length: 8 }, (_, n) => `Line ${n + 1} of it`);
  const [left, top, size] = [72, 830, 14];
  await serveManifests(page, {
    note: pdfOf([
      { typed: [[lines.join("\n"), [left, top - 200, left + 300, top]]] },
    ]),
  });
  await alone(page, paintedBy(pdfAt("note")));
  const typed = page.getByText(lines[0]);
  await expect(typed).toBeInViewport();
  const { x, width } = (await typed.boundingBox())!;
  const paper = (await page.locator(".clover-pdf-paper").boundingBox())!;
  for (const [n, line] of lines.entries()) {
    // PDF.js has the first a font's height under the note's top, and the next 1.35 times that under it.
    const down = 842 - top + (1 + 1.35 * n - 0.3) * size;
    const y = paper.y + (down * paper.height) / 842;
    expect(await drag(page, [x + width + 8, y], [x + 1, y])).toBe(line);
  }
});

// Safari asks where the pointer is 20 times a second meanwhile, and Chromium once what is under it
// has moved.
test("a drag that rests on the blank keeps the words it has, and a press there that shakes takes none", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a mouse's");
  const lines = ["The first line", "the second, a longer one", "and a third"];
  await serveManifests(page, {
    lines: pdfOf([
      { words: lines.map((line, at) => [line, 90, 780 - 20 * at]) },
    ]),
  });
  await alone(page, paintedBy(pdfAt("lines")));
  await expect(page.getByText(lines[2])).toBeInViewport();
  const boxes = await Promise.all(
    lines.map(async (line) => (await page.getByText(line).boundingBox())!),
  );
  const beside = (at: number, side: "left" | "right"): Point => {
    const { x, y, width, height } = boxes[at];
    return [side === "left" ? x - 30 : x + width + 30, y + height / 2];
  };
  const [, , last] = boxes;
  const under: Point = [last.x + last.width / 2, last.y + 3 * last.height];
  const shaken = ([x, y]: Point): Point => [x + 1, y];
  const said = () => selected(page);
  /** All it has in the next 20 frames, as a browser shows them. */
  const shown = async () => {
    const all = await page.evaluate(
      () =>
        new Promise<string[]>((resolve) => {
          const seen: string[] = [];
          const look = () => {
            seen.push(String(getSelection()));
            if (seen.length < 20) requestAnimationFrame(look);
            else resolve(seen);
          };
          requestAnimationFrame(look);
        }),
    );
    return [...new Set(all.map((one) => one.replace(/\s+/g, " ").trim()))];
  };
  const [left, right] = [beside(1, "left"), beside(1, "right")];
  const [{ x, y, height }] = boxes;
  const first: Point = [x + 1, y + height / 2];
  for (const [how, from, to, words] of [
    ["a press on a line's left", left, shaken(left), ""],
    ["on its right", right, shaken(right), ""],
    ["under the last", under, shaken(under), ""],
    ["down on the right", right, beside(2, "right"), lines[2]],
    ["up on the left", beside(2, "left"), left, lines[1]],
    ["up on the right", beside(2, "right"), right, lines[2]],
    ["to the first", beside(2, "right"), beside(0, "left"), lines.join(" ")],
    [
      "from words, to beside the last",
      first,
      beside(2, "right"),
      lines.join(" "),
    ],
    // As far along the last as the pointer is.
    [
      "from words, to under the last",
      first,
      under,
      /^The first line the second, a longer one and .*[^d]$/,
    ],
  ] as const) {
    await page.evaluate(() => getSelection()!.removeAllRanges());
    await page.mouse.move(...from);
    await page.mouse.down();
    await page.mouse.move(...to);
    // For longer than a selection made by other means has the blank.
    await page.waitForTimeout(700);
    const asked =
      typeof words === "string" ? [words] : [expect.stringMatching(words)];
    await expect.poll(async () => [await said()], how).toEqual(asked);
    expect(await shown(), `${how}, resting`).toEqual(asked);
    await page.mouse.up();
    await expect
      .poll(async () => [await said()], `${how}, let go of`)
      .toEqual(asked);
  }
});

test("a drag begun on words goes to those beside it down the margin, on the next page and past the pages' edge", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a mouse's");
  const lines = [1, 2].flatMap((of) =>
    Array.from({ length: 4 }, (_, n) => `Line ${n + 1} of page ${of}`),
  );
  await serveManifests(page, {
    two: pdfOf(
      [0, 4].map((from) => ({
        height: 90,
        words: lines
          .slice(from, from + 4)
          .map((line, n): [string, number, number] => [line, 90, 70 - 18 * n]),
      })),
    ),
  });
  await alone(page, paintedBy(pdfAt("two")));
  // Beside the view, words of the web page's own.
  await page.addStyleTag({
    content:
      "body { padding-right: 90px } #own { position: fixed; inset: 0 0 0 auto; width: 80px }",
  });
  await page.evaluate(() => {
    const own = Object.assign(document.createElement("p"), { id: "own" });
    own.textContent = "Words of the web page's own. ".repeat(40);
    document.body.append(own);
  });
  await expect(page.getByText(lines[6])).toBeInViewport();
  const placeOf = async (line: string) =>
    (await page.getByText(line).boundingBox())!;
  const first = await placeOf(lines[1]);
  const margin = first.x + first.width + 60;
  const beyond = (await page.locator("#own").boundingBox())!.x + 30;
  const said = () => selected(page);
  await page.mouse.move(first.x + 1, first.y + first.height / 2);
  await page.mouse.down();
  for (const [how, x, last] of [
    ["beside its own line", margin, 1],
    ["beside a later one", margin, 3],
    ["beside one of the next page", margin, 6],
    ["past the pages' edge", beyond, 6],
    ["and up there", beyond, 3],
    ["and on words again", first.x + first.width - 1, 2],
  ] as const) {
    const { y, height } = await placeOf(lines[last]);
    await page.mouse.move(x, y + height / 2, { steps: 5 });
    await expect.poll(said, how).toBe(lines.slice(1, last + 1).join(" "));
  }
  await page.mouse.up();
  await expect.poll(said, "let go of").toBe(lines.slice(1, 3).join(" "));
});

test("a drag held a moment before it moves selects, however far its first move goes", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a mouse's");
  const lines = ["The first line", "the second, a longer one", "and a third"];
  await serveManifests(page, {
    lines: pdfOf([
      { words: lines.map((line, at) => [line, 90, 780 - 20 * at]) },
    ]),
  });
  await alone(page, paintedBy(pdfAt("lines")));
  await expect(page.getByText(lines[2])).toBeInViewport();
  const [first, second, last] = await Promise.all(
    lines.map(async (line) => (await page.getByText(line).boundingBox())!),
  );
  const middle = ({ y, height }: typeof first) => y + height / 2;
  const margin = second.x + second.width + 30;
  for (const [how, from, words] of [
    ["from words", first.x + 1, lines.join(" ")],
    ["from beside them", margin, lines.slice(1).join(" ")],
  ] as const) {
    await page.mouse.move(from, middle(first));
    await page.mouse.down();
    // On a Mac, a press sooner than that is never taken for one to drag what is selected.
    await page.waitForTimeout(250);
    await page.mouse.move(margin, middle(second));
    await page.mouse.move(last.x + last.width - 1, middle(last), { steps: 5 });
    await expect.poll(() => selected(page), how).toBe(words);
    await page.mouse.up();
    await expect.poll(() => selected(page), `${how}, let go of`).toBe(words);
    await page.evaluate(() => getSelection()!.removeAllRanges());
  }
  // By one move alone too, as a page that is held up has it: before what a browser made of either.
  await page.evaluate(() => {
    const unsaid = (event: Event) => event.stopImmediatePropagation();
    addEventListener("selectionchange", unsaid, true);
  });
  await page.mouse.move(margin, middle(second));
  await page.mouse.down();
  await page.mouse.move(second.x + 1, middle(second));
  await page.mouse.up();
  await expect.poll(() => selected(page), "by one move").toBe(lines[1]);
});

test("a press held beside a line selects from there, whatever is selected there before", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a mouse's");
  const lines = [1, 2].flatMap((of) =>
    Array.from({ length: 4 }, (_, n) => `Line ${n + 1} of page ${of}`),
  );
  await serveManifests(page, {
    two: pdfOf(
      [0, 4].map((from) => ({
        height: 90,
        words: lines
          .slice(from, from + 4)
          .map((line, n): [string, number, number] => [line, 90, 70 - 18 * n]),
      })),
    ),
  });
  await alone(page, paintedBy(pdfAt("two")));
  await expect(page.getByText(lines[6])).toBeInViewport();
  const [first, second, third, fourth, last] = await Promise.all(
    [0, 1, 2, 3, 5].map(
      async (at) => (await page.getByText(lines[at]).boundingBox())!,
    ),
  );
  const middle = ({ y, height }: typeof first) => y + height / 2;
  const margin = second.x + second.width + 30;
  const drag = async () => {
    await page.mouse.move(first.x + 1, middle(first));
    await page.mouse.down();
    await page.mouse.move(last.x + last.width - 1, middle(last), { steps: 5 });
    await page.mouse.up();
  };
  for (const [how, old, select] of [
    // Where the blank is among its words, which a browser may take the press for one to drag.
    ["over two pages", lines.slice(0, 6).join(" "), drag],
    // Whose blank the press is on, for half a second, as only a browser knows how that ended.
    [
      "by two presses",
      "Line",
      () => page.mouse.dblclick(second.x + 5, middle(second)),
    ],
  ] as const) {
    await select();
    await expect.poll(() => selected(page), how).toBe(old);
    await page.mouse.move(margin, middle(second));
    await page.mouse.down();
    await page.waitForTimeout(250);
    // It gives the page focus, as any press on it does.
    await expect(page.locator(".clover-pdf-page").first()).toBeFocused();
    await page.mouse.move(margin + 6, middle(second));
    await page.mouse.move(margin, middle(third), { steps: 5 });
    await expect.poll(() => selected(page), how).toBe(lines[2]);
    const end = fourth.x + fourth.width - 1;
    await page.mouse.move(end, middle(fourth), { steps: 5 });
    const both = lines.slice(2, 4).join(" ");
    await expect.poll(() => selected(page), `${how}, on words`).toBe(both);
    // And back along them, as it goes, though Firefox has it only as it is let go of.
    await page.mouse.move(fourth.x + 1, middle(fourth), { steps: 5 });
    await expect.poll(() => selected(page), `${how}, back`).toBe(lines[2]);
    await page.mouse.up();
    await expect.poll(() => selected(page), `${how}, let go`).toBe(lines[2]);
  }
});

test("a finger that has rested on a selection's handle still has it stop beside a line", async ({
  page,
  browserName,
}) => {
  const lines = ["The first line", "the second, a longer one"];
  await serveManifests(page, {
    lines: pdfOf([
      {
        words: [
          ...lines.map((line, at): [string, number, number] => [
            line,
            90,
            780 - 20 * at,
          ]),
          // What a browser goes on to where nothing stops it.
          ["And more, far down", 90, 500],
        ],
      },
    ]),
  });
  await alone(page, paintedBy(pdfAt("lines")));
  const first = page.getByText(lines[0]);
  await expect(first).toBeInViewport();
  // A long press, as a page hears it: the browser takes it, and selects the word that is there.
  for (const type of ["pointerdown", "pointercancel"])
    await first.dispatchEvent(type, { pointerType: "touch", isPrimary: true });
  await first.evaluate(({ firstChild: words }) =>
    getSelection()!.setBaseAndExtent(words!, 4, words!, 9),
  );
  await expect.poll(() => selected(page)).toBe("first");
  await page.waitForTimeout(700);
  const { x, y, width, height } = (await first.boundingBox())!;
  // Its handle is moved by the browser, to what is under the finger, but Firefox leaves it where it
  // is while that is nothing one may select.
  const words = await page.evaluate(
    ([x, y]) => {
      const range = getSelection()!.getRangeAt(0).cloneRange();
      const under = getComputedStyle(document.elementFromPoint(x, y)!);
      if (under.userSelect === "none") return String(range);
      const at = document.caretPositionFromPoint?.(x, y);
      const to = document.caretRangeFromPoint?.(x, y);
      range.setEnd(
        at?.offsetNode ?? to!.startContainer,
        at?.offset ?? to!.startOffset,
      );
      return String(range).replace(/\s+/g, " ").trim();
    },
    [x + width + 30, y + height / 2],
  );
  expect(words).toBe(browserName === "firefox" ? "first" : "first line");
});

test("a key with Shift takes a selection on from line to line, however it was begun or is held", async ({
  page,
}) => {
  const lines = ["The first line", "the second, a longer one"];
  await serveManifests(page, {
    lines: pdfOf([
      { words: lines.map((line, at) => [line, 90, 780 - 20 * at]) },
    ]),
  });
  await alone(page, paintedBy(pdfAt("lines")));
  const first = page.getByText(lines[0]);
  await expect(first).toBeInViewport();
  const took = new Set<string>();
  for (const pointerType of ["mouse", "touch"])
    for (const how of ["held", "pressed", "by a screen reader"]) {
      await page.evaluate(() => getSelection()!.removeAllRanges());
      for (const type of ["pointerdown", "pointerup"])
        await first.dispatchEvent(type, { pointerType, isPrimary: true });
      await first.evaluate(({ firstChild: words }) =>
        getSelection()!.setBaseAndExtent(words!, 4, words!, 9),
      );
      await page.waitForTimeout(700);
      if (how === "by a screen reader") {
        // Which has a browser take it on with no key, and may stop once more at a line's end.
        for (let n = 0; n < 16; n++) {
          await page.evaluate(() =>
            getSelection()!.modify("extend", "forward", "character"),
          );
          await page.waitForTimeout(20);
        }
        expect(await selected(page), `${pointerType}, ${how}`).toContain(
          `first line ${lines[1].slice(0, 3)}`,
        );
        continue;
      }
      await page.keyboard.down("Shift");
      for (let n = 0; n < 14; n++) {
        await page.keyboard.down("ArrowRight");
        if (how === "pressed") await page.keyboard.up("ArrowRight");
        // Long enough for the page to hear of it.
        await page.waitForTimeout(20);
      }
      await page.keyboard.up("ArrowRight");
      await page.keyboard.up("Shift");
      const words = await selected(page);
      expect(words, `${pointerType}, ${how}`).toContain(
        `first line ${lines[1].slice(0, 3)}`,
      );
      took.add(words);
    }
  // As far, however it is.
  expect([...took]).toHaveLength(1);
});

test("a press on the blank with Shift has the words one on the line beside it does", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a mouse's");
  const lines = ["One", "Two", "Three", "Four", "Five"].map((n) => `Line ${n}`);
  await serveManifests(page, {
    lines: pdfOf([
      { words: lines.map((line, at) => [line, 90, 780 - 20 * at]) },
    ]),
  });
  await alone(page, paintedBy(pdfAt("lines")));
  await expect(page.getByText(lines[4])).toBeInViewport();
  const boxes = await Promise.all(
    lines.map(async (line) => (await page.getByText(line).boundingBox())!),
  );
  /** This far from a line's start, or on from its end. */
  const by = (line: number, off: number): Point => {
    const { x, y, width, height } = boxes[line];
    return [off < 0 ? x + off : x + width + off, y + height / 2];
  };
  const click = async (at: Point) => {
    await page.keyboard.down("Shift");
    await page.mouse.click(...at);
    await page.keyboard.up("Shift");
    // Firefox has a press on what is selected wait until it is let go of.
    await page.waitForTimeout(50);
    return selected(page);
  };
  const second = [by(1, 0), by(1, -1)].map(
    ([x, y], at): Point => [x + (at ? 3 : -2), y],
  );
  const [end, start] = second;
  for (const [how, from, to] of [
    ["forward", start, end],
    ["backward", end, start],
  ] as const)
    for (const [line, off, on] of [
      [3, 20, -2],
      [0, -20, 3],
    ] as const) {
      const why = `${how}, then line ${line + 1}`;
      expect(await drag(page, from, to), why).toBe(lines[1]);
      const { x, width } = boxes[line];
      const letter: Point = [on < 0 ? x + width + on : x + on, by(line, 0)[1]];
      const words = await click(letter);
      await drag(page, from, to);
      expect(await click(by(line, off)), why).toBe(words);
    }

  // Right after a double click, with the whole of its word, by one after another.
  const [atStart, atEnd] = [boxes[1].x + 3, boxes[3].x + boxes[3].width - 2];
  const all: string[][] = [];
  for (const presses of [
    [by(1, -20), by(3, 20), by(1, -20)],
    [atStart, atEnd, atStart].map(
      (x, n): Point => [x, by(n % 2 ? 3 : 1, 0)[1]],
    ),
  ]) {
    await page.mouse.dblclick(boxes[2].x + boxes[2].width - 4, by(2, 0)[1]);
    const said: string[] = [];
    for (const press of presses) said.push(await click(press));
    all.push(said);
  }
  expect(all[0][0]).toBe(`${lines[1]} ${lines[2]}`);
  expect(all[0]).toEqual(all[1]);

  // With nothing selected it goes from there.
  await page.evaluate(() => getSelection()!.removeAllRanges());
  await page.keyboard.down("Shift");
  await page.mouse.move(...by(3, 20));
  await page.mouse.down();
  await page.mouse.move(...by(2, -20), { steps: 6 });
  await page.mouse.up();
  await page.keyboard.up("Shift");
  await expect.poll(() => selected(page)).toBe(`${lines[2]} ${lines[3]}`);
});

test("a drag from the blank among what is selected has the words from there", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a mouse's");
  const lines = ["One", "Two", "Three", "Four", "Five"].map((n) => `Line ${n}`);
  await serveManifests(page, {
    lines: pdfOf([
      { words: lines.map((line, at) => [line, 90, 780 - 20 * at]) },
    ]),
  });
  await alone(page, paintedBy(pdfAt("lines")));
  await expect(page.getByText(lines[4])).toBeInViewport();
  const [first, third, last] = await Promise.all(
    [0, 2, 4].map(async (n) => (await page.getByText(lines[n]).boundingBox())!),
  );
  const middle = ({ y, height }: typeof first) => y + height / 2;
  const all = [
    [first.x + 2, middle(first)],
    [last.x + last.width - 2, middle(last)],
  ] as [Point, Point];
  const [start, end] = [third.x, third.x + third.width];
  for (const [from, to] of [
    [start - 20, end - 2],
    [end + 20, start + 2],
  ]) {
    expect(await drag(page, ...all)).toBe(lines.join(" "));
    await page.mouse.move(from, middle(third));
    await page.mouse.down();
    await page.mouse.move(to, middle(third), { steps: 6 });
    await page.mouse.up();
    // Firefox has it select once it is let go of.
    await expect.poll(() => selected(page)).toBe(lines[2]);
  }
});

test("words a browser has translated are selected as they were, on them and from beside them", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a mouse's");
  const errors: string[] = [];
  page.on("pageerror", ({ message }) => errors.push(message));
  const lines = ["The first line", "A sentence. And another", "and a third"];
  await serveManifests(page, {
    lines: pdfOf([
      { words: lines.map((line, at) => [line, 90, 780 - 20 * at]) },
    ]),
  });
  await alone(page, paintedBy(pdfAt("lines")));
  const line = page.getByText(lines[1]);
  await expect(line).toBeInViewport();
  const { x, y, width, height } = (await line.boundingBox())!;
  // As Chrome does: an element of its own for each text, and in it one for each sentence.
  await page.evaluate(() => {
    const font = (...held: (string | Node)[]) => {
      const one = document.createElement("font");
      one.append(...held);
      return one;
    };
    for (const run of document.querySelectorAll(
      '.clover-pdf-text span[role="presentation"]',
    )) {
      const sentences = run.textContent!.split(/(?<=\. )/);
      run.replaceChildren(font(...sentences.map((one) => font(one))));
    }
  });
  const [end, middle] = [x + width, y + height / 2];
  for (const [how, from, to] of [
    ["on them", x + 1, end - 2],
    ["from their left", x - 20, end - 2],
    ["from their right", end + 20, x + 2],
    ["and to their left", end + 20, x - 20],
  ] as const)
    expect(await drag(page, [from, middle], [to, middle]), how).toBe(lines[1]);
  // On past the end of its line, over the blank, a drag has no more than it passed.
  await page.evaluate(() => getSelection()!.removeAllRanges());
  await page.mouse.move(x + 1, middle);
  await page.mouse.down();
  await page.mouse.move(end - 1, middle, { steps: 6 });
  await page.mouse.move(end + 40, middle, { steps: 6 });
  await page.waitForTimeout(100);
  expect(await selected(page)).toBe(lines[1]);
  await page.mouse.up();
  await page.mouse.dblclick(x + 40, middle);
  await expect.poll(() => selected(page)).toBe("sentence");
  expect(errors).toEqual([]);
});

test("a pen that a browser has select does so as a mouse, from beside a line too", async ({
  page,
  browserName,
  isMobile,
}) => {
  test.skip(browserName !== "chromium" || isMobile, "by Chromium's own tools");
  await alone(page, paintedBy(pdfAt("untagged")));
  const words = page
    .locator(".clover-pdf-text span[role=presentation]")
    .first();
  await expect(words).toBeInViewport();
  const line = (await words.textContent())!.trim();
  const { x, y, width, height } = (await words.boundingBox())!;
  const pen = await page.context().newCDPSession(page);
  const at = (
    type: "mousePressed" | "mouseMoved" | "mouseReleased",
    x: number,
  ) =>
    pen.send("Input.dispatchMouseEvent", {
      type,
      x,
      y: y + height / 2,
      button: "left",
      buttons: type === "mouseReleased" ? 0 : 1,
      clickCount: 1,
      pointerType: "pen",
    });
  await at("mousePressed", x + width + 20);
  await at("mouseMoved", x + width / 2);
  await at("mouseMoved", x + 1);
  await at("mouseReleased", x + 1);
  expect(await selected(page)).toBe(line);
});

test("words typed on a page are as wide as they show, however far apart a web page has its lines", async ({
  page,
}) => {
  await serveManifests(page, {
    form: pdfOf([{ typed: [["Ada Lovelace", [120, 796, 230, 816]]] }]),
  });
  const wide = async () => {
    await layered(page, paintedBy(pdfAt("form")));
    const typed = page.getByText("Ada Lovelace");
    await expect(typed).toBeInViewport();
    return Math.round((await typed.boundingBox())!.width);
  };
  const own = await wide();
  await styled(page, "* { line-height: 1.5 !important }");
  expect(await wide()).toBe(own);
});

test("words lie over their glyphs whatever margins or indents a page gives every element", async ({
  page,
}) => {
  await serveManifests(page, { scan: pdfOf(APART) });
  await layered(page, paintedBy(pdfAt("scan")));
  const first = page.locator(".clover-pdf-page").first();
  const lies = async () => (await wordsOf(first)).map(({ lies }) => lies);
  await expect.poll(lies).toEqual(Array(9).fill("absolute stretched"));
  const own = await wordsOf(first);
  await page.addStyleTag({
    content: `* { margin: 0 !important; padding: 0 !important }
      * { max-width: 100% !important }
      span { text-indent: 2em !important }`,
  });
  // Nor is what they lie in left with no width, where none could be pressed.
  await first.getByText("two1of1").click({ trial: true, timeout: 5000 });
  // The pages' own size changes with it, and what is over them a frame later.
  await expect(async () => expectSame(await wordsOf(first), own)).toPass();
});

test("a page's picture lies under its words whatever margin a web page gives its boxes", async ({
  page,
}) => {
  await serveManifests(page, { scan: pdfOf(APART) });
  await layered(page, paintedBy(pdfAt("scan")));
  const first = page.locator(".clover-pdf-page").first();
  await expect(first.locator("canvas").first()).toBeAttached();
  await page.addStyleTag({ content: "div { margin: 20px 0 }" });
  await expect(async () => {
    const [its, words] = await Promise.all(
      ["canvas", ".clover-pdf-text"].map((one) =>
        first.locator(one).first().boundingBox(),
      ),
    );
    for (const side of ["x", "y", "width", "height"] as const)
      expect(Math.abs(its![side] - words![side]), side).toBeLessThan(1);
  }).toPass({ timeout: 5000 });
});

test("a word late in a long line is about where it will be while its page is far from view, for a find to show it zoomed in", async ({
  page,
}) => {
  const line =
    "A line whose letters are set much narrower than they are by themselves, or wider, with a word at its end";
  const narrow = Array.from({ length: 4 }, () => ({
    words: [60, 70, 80].map((wide, at): [string, number, number, number] => [
      line,
      40,
      600 - at * 100,
      wide,
    ]),
  }));
  await serveManifests(page, { narrow: pdfOf(narrow) });
  const last = page.locator(".clover-pdf-page").last();
  const lies = async () => (await wordsOf(last)).map(({ lies }) => lies);
  // A web page may space its text out, or a visitor (WCAG 1.4.12).
  for (const rule of [
    "",
    "* { letter-spacing: 0.12em !important; word-spacing: 0.16em !important }",
  ]) {
    await styled(page, rule);
    await layered(page, paintedBy(pdfAt("narrow")));
    await expect.poll(lies).toEqual(Array(3).fill("static "));
    const far = await wordsOf(last);
    await last.evaluate((sheet) => sheet.scrollIntoView());
    await expect.poll(lies).toEqual(Array(3).fill("absolute stretched"));
    for (const [n, { wide }] of (await wordsOf(last)).entries())
      expect(Math.abs(far[n].wide - wide), rule).toBeLessThan(0.015);
  }
});

test("words far from view stay in their place, and whole, whatever the page gives every element", async ({
  page,
}) => {
  // Low enough that the second page is far from view.
  await page.setViewportSize({ width: 900, height: 260 });
  const words = (at: number): PageOf => ({
    words: [
      [`The first line of page ${at}`, 72, 700],
      [`and the last of its lines, a long one to break`, 72, 90],
    ],
  });
  await serveManifests(page, { bare: pdfOf([1, 2, 3].map(words)) });
  for (const [name, content] of [
    ["tagged", paintedBy(TAGGED)],
    ["without tags", paintedBy(pdfAt("bare"))],
  ]) {
    await layered(page, content);
    const second = page.locator(".clover-pdf-page").nth(1);
    await expect.poll(async () => (await wordsOf(second)).length).not.toBe(0);
    const [far, copy] = [await wordsOf(second), await copyOf(second)];
    expect(far[0].lies, name).toBe("static ");
    for (const rule of [
      "* { line-height: calc(1em + 0.5rem); text-wrap: pretty }",
      "* { direction: rtl; text-align: center }",
      "span { padding: 4px 8px; border-bottom: 2px solid; margin: 0 4px }",
      "span { min-width: 2em; min-height: 1em; font-size: 16px; text-indent: 2em }",
      "span { float: right; overflow: hidden; white-space: normal }",
      "br { display: none }",
      // As a visitor may space a page's text out (WCAG 1.4.12).
      "* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important }",
      "* { direction: rtl !important; text-align: right !important }",
      "* { font-size: 20px !important; white-space: normal !important }",
    ]) {
      const style = await page.addStyleTag({ content: rule });
      const moved = async () => {
        const now = await wordsOf(second);
        return far
          .filter(({ at }, n) =>
            at.some(
              (place, side) => Math.abs(now[n].at[side] - place) >= 0.003,
            ),
          )
          .map(({ text }) => text);
      };
      // One that changes the pages' own size has their words follow a frame later.
      await expect.poll(moved, `${name}, ${rule}`).toEqual([]);
      expect(await copyOf(second), `${name}, ${rule}`).toBe(copy);
      await style.evaluate((sheet: Element) => sheet.remove());
    }
  }
});

test("focus on the pages styles none of their words again, however many there are", async ({
  page,
  browser,
  isMobile,
  browserName,
}) => {
  test.skip(isMobile || browserName !== "chromium", "only Chromium says so");
  await serveManifests(page, {
    many: pdfOf(
      Array.from({ length: 6 }, () => ({
        words: Array.from({ length: 200 }, (_, at) => [
          `w${at}`,
          40 + (at % 5) * 110,
          800 - Math.floor(at / 5) * 19,
        ]),
      })),
    ),
  });
  await alone(page, paintedBy(pdfAt("many")));
  const runs = page.locator(".clover-pdf-text span");
  await expect.poll(() => runs.count()).toBeGreaterThan(1200);
  await page.getByRole("button", { name: "Outside" }).focus();
  await browser.startTracing(page, {
    categories: ["devtools.timeline", "disabled-by-default-devtools.timeline"],
  });
  await page.keyboard.press("Shift+Tab");
  await column(page).focus();
  await page.waitForTimeout(100);
  const { traceEvents } = JSON.parse(String(await browser.stopTracing()));
  const styled = traceEvents
    .filter(({ name }: any) => name === "UpdateLayoutTree")
    .map(({ args }: any) => args.elementCount ?? 0);
  expect(styled.length).toBeGreaterThan(0);
  expect(Math.max(...styled)).toBeLessThan(400);
});

test("a drag on past a line, over the blank after it, selects no more than the words it passed", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a mouse's");
  await serveManifests(page, { scan: pdfOf(APART) });
  await layered(page, paintedBy(pdfAt("scan")));
  const placeOfWord = async (word: string) =>
    (await page.getByText(word, { exact: true }).boundingBox())!;
  await expect(page.getByText("three1of1", { exact: true })).toBeInViewport();
  const [from, to] = [
    await placeOfWord("one1of1"),
    await placeOfWord("three1of1"),
  ];
  /** What is selected as the next frame shows it: before that, a browser may have its own way. */
  const words = () =>
    page.evaluate(
      () =>
        new Promise<string>((resolve) =>
          requestAnimationFrame(() => resolve(String(getSelection()))),
        ),
    );
  await page.mouse.move(from.x + 1, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width - 1, to.y + to.height / 2, {
    steps: 6,
  });
  for (const down of [1.5, 2, 3]) {
    await page.mouse.move(to.x + to.width / 2, to.y + down * to.height, {
      steps: 3,
    });
    const picked = await words();
    expect(picked, `${down} lines down`).toContain("two1of1");
    expect(picked, `${down} lines down`).not.toMatch(/[23]of1/);
  }
  // Let go of there it is over, which the web page hears of too.
  const picked = await words();
  await page.evaluate(() =>
    document.addEventListener("mouseup", () => (document.title = "Let go of")),
  );
  await page.mouse.up();
  await expect(page).toHaveTitle("Let go of");
  await page.mouse.move(from.x + 1, from.y, { steps: 4 });
  expect(await words()).toBe(picked);
});

test("a drag onto the dots of a contents line has the lines it passes, and none under them", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a mouse's");
  await alone(page, paintedBy(TAGGED));
  const words = page.locator(".clover-pdf-text").first();
  const [heading, dots, next] = [
    words.getByText("Contents", { exact: true }),
    words.getByText(/^\.{9,}$/).first(),
    words.getByText("Folding a sheet", { exact: true }),
  ];
  await next.scrollIntoViewIfNeeded();
  await expect(heading).toBeInViewport();
  const at = async (line: Locator, along: number): Promise<Point> => {
    const { x, y, width, height } = (await line.boundingBox())!;
    return [x + along * width, y + height / 2];
  };
  const from = await at(heading, 0.01);
  expect(await drag(page, from, await at(dots, 0.5))).toMatch(
    /^Contents Sheets \.+$/,
  );
  expect(await drag(page, from, await at(next, 0.99))).toMatch(
    /^Contents Sheets \.+ 1 Folding a sheet$/,
  );
});

test("a press with Shift selects from one page to another, and back", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a mouse's press");
  await serveManifests(page, {
    few: pdfOf(
      Array.from({ length: 4 }, (_, at) => ({
        height: 200,
        words: [[`Words of page ${at + 1}`, 72, 100]],
      })),
    ),
  });
  await alone(page, paintedBy(pdfAt("few")));
  const [first, second] = [1, 2].map((at) =>
    page.getByText(`Words of page ${at}`, { exact: true }),
  );
  await first.dblclick();
  await expect.poll(() => selected(page)).toMatch(/^\w+$/);
  await second.click({ modifiers: ["Shift"] });
  await expect.poll(() => selected(page)).toMatch(/page 1 .*Words/);

  // Back from a word, it has that too.
  await page.evaluate(() => getSelection()!.removeAllRanges());
  await second.dblclick();
  await expect.poll(() => selected(page)).toBe("of");
  await first.click({ modifiers: ["Shift"] });
  await expect.poll(() => selected(page)).toMatch(/page 1 Words of$/);
});

test("words copied over two lines come as lines, and focus stays on the link it is on (WCAG 2.4.3)", async ({
  page,
}) => {
  await alone(page, paintedBy(TAGGED));
  const link = page.getByRole("link", { name: "IIIF resources" });
  await link.focus();
  await page.evaluate(() => {
    const runs = document.createTreeWalker(
      document.querySelector(".clover-pdf-text")!,
      NodeFilter.SHOW_TEXT,
    );
    let from: Node | null = null;
    for (let run; (run = runs.nextNode()); ) {
      if (run.nodeValue!.startsWith("How a sheet")) from = run;
      if (run.nodeValue!.startsWith(", and this file"))
        getSelection()!.setBaseAndExtent(from!, 0, run, 10);
    }
    window.__heard = [];
    addEventListener("copy", ({ clipboardData }) =>
      window.__heard.push(clipboardData!.getData("text/plain")),
    );
    addEventListener("focusout", () => window.__heard.push("focus went"));
  });
  await page.keyboard.press("ControlOrMeta+c");
  await expect
    .poll(() => page.evaluate(() => window.__heard))
    .toEqual([
      "How a sheet of paper becomes the pages of a book, in two short pages. A viewer\nsuch as Clover shows a book’s pages as IIIF resources, and this",
    ]);
  await expect(link).toBeFocused();
});

test("its words leave no mark over the page, whatever the page gives its text", async ({
  page,
}) => {
  await layered(page, paintedBy(TAGGED));
  await page.addStyleTag({
    content: `span, a { color: red }
      body { text-shadow: 0 0 2px red; -webkit-text-stroke: 1px red; -webkit-text-fill-color: red }`,
  });
  expect(await wordsShow(page)).toBe(false);
  // As a sheet for print has it, for ink, and those that mark each link, by an icon or a line.
  for (const content of [
    "* { color: #000 !important; background: transparent !important }",
    'a::after { content: ""; float: left; width: 9px; height: 9px; background: red }',
    "a, span { box-shadow: inset 0 -9px 0 red }",
  ]) {
    await page.addStyleTag({ content });
    expect(await wordsShow(page), content).toBe(false);
  }
});

test("its words stay unseen under an important color of the page's, in a layer before Clover's", async ({
  page,
}) => {
  await inReact("pdf&css=base")(page, paintedBy(TAGGED));
  await page.evaluate(() => {
    const style = document.createElement("style");
    style.textContent =
      "@layer base, clover; @layer base { * { color: #000 !important } }";
    document.head.prepend(style);
  });
  const words = page.getByText(/^How a sheet/).first();
  // Outranked, as the first of two layers wins with what is important in it.
  await expect(words).toHaveCSS("color", "rgb(0, 0, 0)");
  expect(await wordsShow(page)).toBe(false);
});

test("the words selected show through, whatever colors the page gives its own", async ({
  page,
}) => {
  await layered(page, paintedBy(TAGGED));
  const words = page.getByText(/^How a sheet/).first();
  await words.evaluate((run) => getSelection()!.selectAllChildren(run));
  const clip = (await words.boundingBox())!;
  const look = () => page.screenshot({ clip, animations: "disabled" });
  const own = await atRest(look);
  await page.addStyleTag({
    content: "::selection { background: #b3d4fc; color: #000 }",
  });
  expect((await look()).equals(own)).toBe(true);
});

test("a link's focus shows, round its own place, whatever the page gives its links (WCAG 2.4.7)", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a keyboard's focus");
  await layered(page, paintedBy(TAGGED));
  const link = page.getByRole("link", { name: "Pictures 2" });
  await link.focus();
  await page.keyboard.press("Shift");
  const look = async () => {
    const sides: string[] = [];
    for (const side of SIDES)
      sides.push(await edge(page, link, { side, out: 6 }));
    return sides;
  };
  await expect
    .poll(async () => (await look()).every((side) => /dark/.test(side)))
    .toBe(true);
  const place = () =>
    link.evaluate((anchor) => {
      const { x, y, width, height } = anchor.getBoundingClientRect();
      const page = anchor.closest(".clover-pdf-page")!.getBoundingClientRect();
      return [x - page.x, y - page.y, width, height].map(Math.round);
    });
  const [there, own] = [await place(), await look()];
  // A line under each, as many have, one within it too, room for a finger, lines no taller than
  // most, and all of it with a place.
  await page.addStyleTag({
    content: `a { box-shadow: 0 1px currentColor, inset 0 -3px currentColor; border-bottom: 1px solid }
      a { min-width: 44px; min-height: 44px; float: left }
      span { max-height: 1.5em }
      * { position: relative }`,
  });
  await expect.poll(place).toEqual(there);
  await expect.poll(look).toEqual(own);
  // Nor does the page move it, or make it fainter.
  await page.addStyleTag({
    content: "a:focus { transform: scale(1.05); opacity: 0.6 }",
  });
  await expect.poll(place).toEqual(there);
  await expect.poll(look).toEqual(own);
  // Nor does an icon the page has in each show with it.
  const picture = async () =>
    page.screenshot({
      clip: (await link.boundingBox())!,
      animations: "disabled",
    });
  const bare = await atRest(picture);
  await page.addStyleTag({
    content:
      'a::after { content: ""; float: left; width: 9px; height: 9px; background: red }',
  });
  expect((await atRest(picture)).equals(bare)).toBe(true);
  // Nor is it hidden with what the page has in its links, as a tip is.
  for (const hidden of ["opacity: 0", "visibility: hidden"]) {
    const sheet = await page.addStyleTag({ content: `a span { ${hidden} }` });
    await expect.poll(look, hidden).toEqual(own);
    await sheet.evaluate((one: Element) => one.remove());
  }
});

// Its bands are parts of a pixel of the page's own there, which Safari has at none, or at a whole one.
test("a link's focus shows on each side of it, however far in its page is (WCAG 2.4.7)", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a keyboard's focus");
  const links = [
    // Each at another part of a unit, and one in the corner, where the page cuts off what is past it.
    ...[0.1, 0.27, 0.44, 0.61, 0.78].map((part, n) => [72, 780 - 30 * n, part]),
    [0, 829.4, 0],
  ].map(([x, y, part], n): NonNullable<PageOf["links"]>[number] => [
    `https://example.org/${n}`,
    [x + part, y + part, x + part + 24.3, y + part + 12.6],
    // As LaTeX has them.
    n % 2,
  ]);
  await serveManifests(page, { linked: pdfOf([{ links }]) });
  await alone(page, paintedBy(pdfAt("linked")));
  const all = page.getByRole("link", { name: "https://example.org/" });
  await expect(all).toHaveCount(links.length);
  // By its key, as a browser has no ring where a press on a control came before.
  for (const presses of [3, 9]) {
    await column(page).focus();
    for (let n = 0; n < presses; n++) await page.keyboard.press("+");
    for (const link of await all.all()) {
      await link.focus();
      // The pages may still be growing to where the key has them.
      await expect(async () => {
        await link.evaluate((one) =>
          one.scrollIntoView({ block: "center", inline: "center" }),
        );
        await expect(link).toBeInViewport({ ratio: 0.99, timeout: 200 });
      }).toPass();
      const name = await link.getAttribute("href");
      // Round all of it, a border the PDF gives it too.
      const off = await link.evaluate((one) => {
        const ring = one.querySelector(".clover-pdf-link-ring")!;
        const [its, own] = [ring, one].map((it) => it.getBoundingClientRect());
        return Math.max(
          Math.abs(its.left - own.left),
          Math.abs(its.top - own.top),
          Math.abs(its.right - own.right),
          Math.abs(its.bottom - own.bottom),
        );
      });
      expect(off).toBeLessThan(0.5);
      for (const side of SIDES)
        await expect
          .poll(
            () => edge(page, link, { side, out: 10, pixels: 20 }),
            `the ${side} of ${name}, after ${presses} more`,
          )
          .toMatch(/light .*dark.* light/);
    }
  }
});

/*
 * Base.css has no ring of Clover's, so a link shows its focus as the page has its own controls
 * show theirs, by whatever that is.
 */
test("with base.css, a link's focus shows as the page marks its own (WCAG 2.4.7)", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a keyboard's focus");
  await inReact("pdf&css=base")(page, paintedBy(TAGGED));
  const link = page.getByRole("link", { name: "Pictures 2" });
  await page.keyboard.press("Shift");
  const look = async () => {
    const { x, y, width, height } = (await link.boundingBox())!;
    const clip = { x: x - 6, y: y - 6, width: width + 12, height: height + 12 };
    return page.screenshot({ clip, animations: "disabled" });
  };
  // Into view, where it stays as focus goes.
  await link.focus();
  await expect(link).toBeInViewport({ ratio: 1 });
  await link.blur();
  for (const content of [
    ":focus-visible { outline: none; box-shadow: 0 0 0 3px #b00020 }",
    ":focus-visible { outline: 2px solid currentColor }",
    ":focus-visible { outline: 2px solid }",
    `:focus-visible { outline: none }
      a:focus-visible::after { content: ""; position: absolute; inset: 0; border: 3px solid #b00020 }`,
  ]) {
    const sheet = await page.addStyleTag({ content });
    const without = await atRest(look);
    await link.focus();
    expect((await atRest(look)).equals(without), content).toBe(false);
    await link.blur();
    expect((await atRest(look)).equals(without), content).toBe(true);
    await sheet.evaluate((each: Element) => each.remove());
  }
});

test("in forced colors, a link's focus shows in the system's own (WCAG 2.4.7)", async ({
  page,
  isMobile,
  browserName,
}) => {
  test.skip(isMobile, "a keyboard's focus");
  test.skip(
    browserName === "webkit",
    "WebKit answers the query, and forces no color",
  );
  await page.emulateMedia({ forcedColors: "active" });
  await alone(page, paintedBy(TAGGED));
  const link = page.getByRole("link", { name: "Pictures 2" });
  await link.focus();
  await page.keyboard.press("Shift");
  // Bands of its own outside the link, whatever is on the page beside them.
  for (const side of SIDES)
    expect(await edge(page, link, { side, out: 6 }), side).toMatch(
      /light light \w+ dark \w+ light/,
    );
});

test("in forced colors, the words selected show in the system's own (WCAG 1.4.3)", async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName === "webkit",
    "WebKit answers the query, and forces no color",
  );
  await page.emulateMedia({ forcedColors: "active" });
  await alone(page, paintedBy(TAGGED));
  const words = page.getByText(/^How a sheet/).first();
  await words.evaluate((run) => getSelection()!.selectAllChildren(run));
  const clip = (await words.boundingBox())!;
  const picture = await atRest(() =>
    page.screenshot({ clip, animations: "disabled" }),
  );
  /** How many of its pixels are in each of the colors of what is selected. */
  const [ground, letters] = await page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const context = Object.assign(document.createElement("canvas"), {
      width: image.width,
      height: image.height,
    }).getContext("2d", { willReadFrequently: true })!;
    const read = () =>
      context.getImageData(0, 0, image.width, image.height).data;
    const colors = ["Highlight", "HighlightText"].map((name) => {
      const probe = document.createElement("i");
      probe.style.cssText = `forced-color-adjust: none; color: ${name}`;
      document.body.append(probe);
      context.fillStyle = getComputedStyle(probe).color;
      probe.remove();
      context.fillRect(0, 0, 1, 1);
      return [...read().slice(0, 3)];
    });
    context.drawImage(image, 0, 0);
    const pixels = read();
    return colors.map(
      (color) =>
        pixels.filter(
          (_, at) =>
            at % 4 === 0 &&
            color.every((tone, n) => Math.abs(pixels[at + n] - tone) < 24),
        ).length,
    );
  }, picture.toString("base64"));
  expect(ground).toBeGreaterThan(500);
  expect(letters).toBeGreaterThan(50);
});

test("a finger scrolls the pages, and what it passes is not said", async ({
  page,
  isMobile,
  browserName,
}) => {
  test.skip(!isMobile, "a phone's");
  await alone(page, paintedBy(TAGGED));
  const words = page.getByText(/^A book is printed/).first();
  await expect(words).toHaveCount(1);
  // Nothing over the pages keeps a finger's scroll for itself, its words and links the least.
  expect(
    await words.evaluate((run) => {
      const kept: string[] = [];
      for (
        let each: Element | null = run;
        each && !each.classList.contains("clover-pdf");
        each = each.parentElement
      ) {
        const { touchAction } = getComputedStyle(each);
        if (!/auto|manipulation|pan-y/.test(touchAction))
          kept.push(each.className);
      }
      return [
        kept,
        run.dispatchEvent(
          new Event("touchmove", { bubbles: true, cancelable: true }),
        ),
      ];
    }),
  ).toEqual([[], true]);
  // Only Chromium's input can be driven as a finger's.
  if (browserName !== "chromium") return;
  const { x, y, width, height } = (await column(page).boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: string, up?: number) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints:
        up === undefined
          ? []
          : [{ x: x + width / 2, y: y + height * 0.9 - up }],
    });
  await expect
    .poll(async () => {
      await touch("touchStart", 0);
      for (let up = 20; up <= 200; up += 20) await touch("touchMove", up);
      await touch("touchEnd");
      return (await placeOf(page)).page;
    })
    .toBeGreaterThan(1);
  // It is once the pages are still that a key's page is said.
  await column(page).evaluate(
    (box) =>
      new Promise<void>((resolve) => {
        let still = 0;
        const stir = () => {
          clearTimeout(still);
          still = window.setTimeout(resolve, 500);
        };
        box.addEventListener("scroll", stir);
        stir();
      }),
  );
  await expect(said(page)).toHaveText("");
});

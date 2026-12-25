import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { type Server, createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { resolve } from "node:path";

import { type Page, expect, test } from "@playwright/test";

/*
 * Print (`Download/print.ts`): the view it builds in a tab of its own, in every browser,
 * and in Chromium the PDF the browser makes of it, read with Poppler's tools (`brew install
 * poppler`). The view's `print()` is only counted, as no test opens a print dialog, and
 * Chromium makes no PDF of a page that has asked for one ("Page is already being printed").
 *
 * What it reads comes from a server of its own, never from routes: with one set,
 * Playwright's Chromium holds back every picture of a tab `window.open("")` opened, and in
 * the others a page's routes never answer that tab.
 */

const axePath = createRequire(__filename).resolve("axe-core/axe.min.js");

/** The docs' newspaper, two pages with their OCR by line and by word, and where it is. */
const NEWSPAPER = resolve(__dirname, "../../../../public/mocks/content-search");
const PUBLISHED =
  "https://clover.iiif.library.northwestern.edu/mocks/content-search";
const IMAGES = "https://iiif.io/api/image/3.0/example/reference";

/** Values in scripts of every direction, each with its language. */
const VALUES = [
  ["ar", "العربية", "مخطوطة من القرن الخامس عشر"],
  ["he", "עברית", "כתב יד מן המאה החמש עשרה"],
  ["ja", "日本語", "十五世紀の写本"],
  ["ru", "Русский", "Рукопись пятнадцатого века"],
  ["el", "Ελληνικά", "Χειρόγραφο του δέκατου πέμπτου αιώνα"],
] as const;

/** One page: a red picture, and over it one with nothing but a blue square in its middle. */
const layers = (at: string) => {
  const id = `${at}/layers/canvas`;
  const [red, blue] = ["red", "blue"].map((color) => ({
    id: `${at}/layers/${color}.svg`,
    type: "Image",
    format: "image/svg+xml",
    width: 900,
    height: 1200,
  }));
  return {
    "@context": "http://iiif.io/api/presentation/3/context.json",
    id: `${at}/layers.json`,
    type: "Manifest",
    label: { en: ["A picture over another"] },
    items: [
      {
        id,
        type: "Canvas",
        width: 900,
        height: 1200,
        items: [
          {
            id: `${id}/page`,
            type: "AnnotationPage",
            items: [red, blue].map((body, n) => ({
              id: `${id}/${n}`,
              type: "Annotation",
              motivation: "painting",
              body,
              target: id,
            })),
          },
        ],
      },
    ],
  };
};

/** A right-to-left record of one page, its values in several scripts, one word long. */
const record = (at: string) => ({
  "@context": "http://iiif.io/api/presentation/3/context.json",
  id: `${at}/record.json`,
  type: "Manifest",
  label: { ar: ["كتاب الساعات"] },
  metadata: [
    ...VALUES.map(([lang, label, value]) => ({
      label: { [lang]: [label] },
      value: { [lang]: [value] },
    })),
    {
      label: { en: ["Identifier"] },
      value: { none: ["0123456789".repeat(9)] },
    },
  ],
  items: [
    {
      id: `${at}/record/canvas`,
      type: "Canvas",
      width: 1000,
      height: 1400,
      items: [
        {
          id: `${at}/record/page`,
          type: "AnnotationPage",
          items: [
            {
              id: `${at}/record/image`,
              type: "Annotation",
              motivation: "painting",
              body: {
                id: `${at}/images/record/full/max/0/default.jpg`,
                type: "Image",
                service: [{ id: `${at}/images/record`, type: "ImageService3" }],
              },
              target: `${at}/record/canvas`,
            },
          ],
        },
      ],
    },
  ],
});

let server: Server;
/** Where it answers. */
let at: string;

test.beforeAll(async ({ browser }) => {
  // JPEGs as a server gives them, of the size asked for, drawn in a page of their own.
  const easel = await browser.newPage();
  const jpegs = new Map<string, Promise<Buffer>>();
  const jpeg = (size: string) => {
    if (!jpegs.has(size))
      jpegs.set(
        size,
        easel
          .evaluate(([width, height]) => {
            const canvas = Object.assign(document.createElement("canvas"), {
              width,
              height,
            });
            const context = canvas.getContext("2d")!;
            context.fillStyle = "#efe6d2";
            context.fillRect(0, 0, width, height);
            return canvas.toDataURL("image/jpeg").split(",")[1];
          }, size.split(",").map(Number))
          .then((data) => Buffer.from(data, "base64")),
      );
    return jpegs.get(size)!;
  };
  server = createServer(async (request, response) => {
    const path = request.url!.split("?")[0];
    const send = (type: string, body: string | Buffer) => {
      response.writeHead(200, {
        "access-control-allow-origin": "*",
        "content-type": type,
      });
      response.end(body);
    };
    const [, name, , asked] =
      /^\/images\/([^/]+)\/(info\.json|.*\/(\d+,\d+|max)\/0\/.*)$/.exec(path) ??
      [];
    if (name) {
      const [width, height] = name.endsWith("p1")
        ? [3602, 5000]
        : name.endsWith("p2")
          ? [3536, 4999]
          : [1000, 1400];
      if (asked)
        return send(
          "image/jpeg",
          await jpeg(asked === "max" ? `${width},${height}` : asked),
        );
      return send(
        "application/json",
        JSON.stringify({
          "@context": "http://iiif.io/api/image/3/context.json",
          id: `${at}/images/${name}`,
          type: "ImageService3",
          protocol: "http://iiif.io/api/image",
          profile: "level2",
          width,
          height,
          tiles: [{ width: 1024, scaleFactors: [1, 2, 4] }],
        }),
      );
    }
    if (path === "/layers.json")
      return send("application/json", JSON.stringify(layers(at)));
    const [, color] = /^\/layers\/(\w+)\.svg$/.exec(path) ?? [];
    if (color)
      return send(
        "image/svg+xml",
        `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200"><path fill="${color}" d="${color === "red" ? "M0 0h900v1200H0z" : "M300 450h300v300H300z"}"/></svg>`,
      );
    if (path === "/record.json")
      return send("application/json", JSON.stringify(record(at)));
    send(
      "application/json",
      readFileSync(`${NEWSPAPER}${path.slice("/newspaper".length)}`, "utf8")
        .replaceAll(PUBLISHED, `${at}/newspaper`)
        .replaceAll(IMAGES, `${at}/images`),
    );
  });
  await new Promise<void>((listening) => server.listen(0, listening));
  at = `http://localhost:${(server.address() as AddressInfo).port}`;
});
test.afterAll(() => {
  server.closeAllConnections();
  server.close();
});

/** Opens a resource where Print is offered, the `print()` of the tabs it opens counted. */
async function open(page: Page, content: string) {
  await page.addInitScript(() => {
    const open = window.open;
    window.open = (...args) => {
      const view = open.apply(window, args) as any;
      // A function of the view's own, as the browser's is: it outlives the page.
      view?.eval("asked = 0; print = () => { asked += 1 };");
      return view;
    };
  });
  await page.goto(
    `/?scene=document&print=1&content=${encodeURIComponent(at + content)}`,
  );
  await page.getByRole("button", { name: "Download", exact: true }).click();
  return page
    .getByRole("group", { name: "All pages" })
    .getByRole("button", { name: "Print" });
}

/** The tab a press of Print opens, once it has asked the browser to print. */
async function print(page: Page, content: string) {
  const button = await open(page, content);
  return { button, view: await press(page, button) };
}
async function press(page: Page, button: ReturnType<Page["getByRole"]>) {
  const opened = page.waitForEvent("popup");
  // By key, which leaves focus on it in every browser: WebKit focuses no button clicked.
  await button.press("Enter");
  const view = await opened;
  await expect.poll(() => view.evaluate(() => (window as any).asked)).toBe(1);
  return view;
}

test("Print builds a view of every page in a tab of its own, for the browser to print", async ({
  page,
}) => {
  const { button, view } = await print(page, "/newspaper/manifest.json");
  const whole = async (view: Page) => {
    await expect(view).toHaveTitle("Berliner Tageblatt - 1925-02-16");
    await expect(view.getByRole("status")).toHaveText("2 / 2");
    await expect(view.getByRole("heading")).toHaveText([
      "Berliner Tageblatt - 1925-02-16",
      "p. 1",
      "p. 2",
    ]);
    await expect(view.getByRole("button", { name: "Print" })).toBeFocused();
    const pages = await view.evaluate(() =>
      [...document.querySelectorAll(".box")].map((box) => {
        const picture = box.querySelector("img")!;
        const words = [...box.querySelectorAll("div")];
        const sides = (element: Element) => {
          const { x, y, width, height } = element.getBoundingClientRect();
          return [x, y, width, height].map((side) => side.toFixed(1)).join();
        };
        // White over them, as large as the box, which cuts off what leaves it.
        const white = [...box.children].find(
          (each) =>
            sides(each) === sides(box) &&
            getComputedStyle(each).backgroundColor === "rgb(255, 255, 255)",
        );
        return {
          picture: [picture.naturalWidth, picture.naturalHeight],
          words: words.length,
          cut: getComputedStyle(box).overflow,
          // Out from under the white, words would show.
          showing: words.filter(
            (line) =>
              !white ||
              !(
                line.compareDocumentPosition(white) &
                Node.DOCUMENT_POSITION_FOLLOWING
              ),
          ).length,
          // Chrome on macOS puts a font in the file for each size of the text.
          fractions: words.filter(
            (line) => parseFloat(getComputedStyle(line).fontSize) % 1,
          ).length,
        };
      }),
    );
    const hidden = { cut: "hidden", showing: 0, fractions: 0 };
    expect(pages).toEqual([
      { ...hidden, picture: [1152, 1600], words: 310 },
      { ...hidden, picture: [1131, 1600], words: 226 },
    ]);
  };
  await whole(view);

  // Its own Print asks again.
  await view.keyboard.press("Enter");
  expect(await view.evaluate(() => (window as any).asked)).toBe(2);

  // Closed, focus is where it was, and a press builds another, whole.
  const closed = view.waitForEvent("close");
  // Pressed a moment later: a click that closes the tab it is in fails in Firefox.
  await view
    .getByRole("button", { name: "Close" })
    .evaluate((close: HTMLElement) => void setTimeout(() => close.click()));
  await closed;
  await expect(button).toBeFocused();
  await whole(await press(page, button));
});

/*
 * The page that opened the view made its buttons, and Chrome runs nothing of a page that
 * has gone. They still do what they say (see `does` in `print.ts`).
 */
test("Print's view still prints, and closes, once the page that opened it has gone", async ({
  page,
}) => {
  const { view } = await print(page, "/newspaper/manifest.json");
  await page.goto("about:blank");
  await view.getByRole("button", { name: "Print" }).click();
  expect(await view.evaluate(() => (window as any).asked)).toBe(2);
  const closed = view.waitForEvent("close");
  await view
    .getByRole("button", { name: "Close" })
    .evaluate((close: HTMLElement) => void setTimeout(() => close.click()));
  await closed;
});

/*
 * The view is a page as any other: at 320px it never scrolls sideways (WCAG 1.4.10), its
 * buttons are at least 24px tall however small its text (2.5.8), and axe finds nothing.
 */
test("Print's view reflows at 320px, its buttons large enough, with nothing axe finds", async ({
  page,
}) => {
  const { view } = await print(page, "/record.json");
  await view.setViewportSize({ width: 320, height: 640 });
  const across = () =>
    view.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
  expect(await across()).toBe(0);
  await view.addScriptTag({ path: axePath });
  expect(
    await view.evaluate(async () =>
      (await (window as any).axe.run(document)).violations.map(
        ({ id, nodes }: any) => [id, nodes.length],
      ),
    ),
  ).toEqual([]);

  for (const size of ["200%", "50%"]) {
    await view.evaluate((size) => {
      document.documentElement.style.fontSize = size;
    }, size);
    expect(await across(), size).toBe(0);
    for (const name of ["Print", "Close"]) {
      const box = await view.getByRole("button", { name }).boundingBox();
      expect(box!.height, `${name} at ${size}`).toBeGreaterThanOrEqual(24);
      expect(box!.width, `${name} at ${size}`).toBeGreaterThanOrEqual(24);
    }
  }
});

test.describe("the PDF Chromium makes of it", () => {
  test.skip(
    ({ browserName }) => browserName !== "chromium",
    "Only Chromium makes one for a test.",
  );

  const read = (tool: string, ...args: string[]) =>
    execFileSync(tool, args, { encoding: "utf8" });
  const letters = (text: string) =>
    text.normalize("NFKC").replace(/[^\p{L}\p{N}]/gu, "");

  /** Saves the view as its dialog's Save as PDF does, and gives the file's place. */
  async function save(view: Page, [paperWidth, paperHeight] = [8.27, 11.69]) {
    const client = await view.context().newCDPSession(view);
    const { data } = await client.send("Page.printToPDF", {
      generateTaggedPDF: true,
      paperWidth,
      paperHeight,
    });
    const file = test.info().outputPath("print.pdf");
    writeFileSync(file, Buffer.from(data, "base64"));
    return file;
  }

  test("is tagged, titled and in its language, with the page's words under its picture", async ({
    page,
  }) => {
    const { view } = await print(page, "/newspaper/manifest.json");
    const file = await save(view);

    const info = read("pdfinfo", file);
    expect(info).toMatch(/^Title:\s+Berliner Tageblatt - 1925-02-16$/m);
    expect(info).toMatch(/^Tagged:\s+yes$/m);
    // The cover, and a page for each of its two.
    expect(info).toMatch(/^Pages:\s+3$/m);
    const catalog = /\/Type \/Catalog[^]*?endobj/.exec(
      readFileSync(file, "latin1"),
    );
    expect(catalog?.[0]).toContain("/Lang (de)");

    // Each font is in the file, and few of them.
    const fonts = read("pdffonts", file).trim().split("\n").slice(2);
    for (const font of fonts) expect(font).toMatch(/\syes yes yes\s+\d+\s+0$/);
    expect(fonts.length).toBeLessThan(40);

    // The pictures are the server's JPEGs, not made again.
    const pictures = read("pdfimages", "-list", file).trim().split("\n");
    expect(
      pictures.slice(2).map((line) => {
        const [on, , type, width, height, , , , encoding] = line
          .trim()
          .split(/\s+/);
        return [on, type, width, height, encoding];
      }),
    ).toEqual([
      ["2", "image", "1152", "1600", "jpeg"],
      ["3", "image", "1131", "1600", "jpeg"],
    ]);

    // Every line whole: a letter cut off by its line's place is not in the file.
    const lines: string[] = [1, 2].flatMap((n) =>
      JSON.parse(
        readFileSync(`${NEWSPAPER}/ocr/p${n}-lines.json`, "utf8"),
      ).items.map(({ body }: any) => letters(body.value)),
    );
    const missing = (file: string, lines: string[]) => {
      const text = letters(read("pdftotext", "-raw", file, "-"));
      return lines.filter((line) => !text.includes(line));
    };
    expect(missing(file, lines)).toEqual([]);
    // On A6 too, where a letter is a pixel wide, or less: an `l` that starts a line.
    const thin = lines.filter((line) => /^[ijl]/.test(line));
    expect(missing(await save(view, [4.13, 5.83]), thin)).toEqual([]);
  });

  test("shows a picture under one with nothing in places", async ({ page }) => {
    const { view } = await print(page, "/layers.json");
    const file = await save(view);
    const pixels = execFileSync("pdftoppm", ["-f", "2", "-r", "20", file]);
    // A `P6` picture: its width and height, then three bytes for each pixel.
    const [head, width, height] = /^P6\s+(\d+)\s+(\d+)\s+255\s/.exec(
      pixels.toString("latin1"),
    )!;
    const seen = { red: 0, blue: 0 };
    for (let at = head.length; at < pixels.length; at += 3) {
      const [r, g, b] = pixels.subarray(at, at + 3);
      if (r > 200 && g < 60 && b < 60) seen.red += 1;
      if (b > 200 && r < 60 && g < 60) seen.blue += 1;
    }
    const all = Number(width) * Number(height);
    // Red over most of the paper, all around the blue.
    expect(seen.red / all).toBeGreaterThan(0.5);
    expect(seen.blue / all).toBeGreaterThan(0.03);
  });

  /*
   * Each value whole, in the file's text and in its tags. Arabic and Hebrew lie in a tag from
   * left to right, marked as reversed, and Poppler gives a tag as it lies. It gives no more
   * of one than its first such mark holds: a line in as many as it has words, which a reader
   * takes in the wrong order (WCAG 1.3.2), fails here; and of the Japanese, a mark to a
   * character where a font has one glyph for two, it says too little, so they are left out.
   */
  test("holds the words of every script on its cover, each line in one run", async ({
    page,
  }) => {
    const { view } = await print(page, "/record.json");
    const file = await save(view);
    const text = letters(read("pdftotext", "-layout", file, "-"));
    const tags = letters(read("pdfinfo", "-struct-text", file));
    for (const [lang, , value] of VALUES) {
      expect(text, lang).toContain(letters(value));
      const lies = /^(ar|he)$/.test(lang)
        ? [...value].reverse().join("")
        : value;
      if (lang !== "ja") expect(tags, lang).toContain(letters(lies));
    }
  });
});

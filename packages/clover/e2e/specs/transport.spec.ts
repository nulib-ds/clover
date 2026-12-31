import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { type Locator, type Page, expect, test } from "@playwright/test";

import { serveIIIF } from "./fixtures";

const COOKBOOK = resolve(__dirname, "../../src/fixtures/iiif-cookbook");

/**
 * Every control the bar has at once: Cookbook 0026's opera (chapters, a two-hour
 * duration, full screen) given 0074's two caption files.
 */
async function serveCaptionedOpera(page: Page) {
  const opera = JSON.parse(
    readFileSync(resolve(COOKBOOK, "0026-toc-opera.json"), "utf8"),
  );
  const captioned = JSON.parse(
    readFileSync(
      resolve(COOKBOOK, "0074-multiple-language-captions.json"),
      "utf8",
    ),
  );
  const [canvas] = opera.items;
  canvas.annotations = captioned.items[0].annotations.map((page: any) => ({
    ...page,
    items: page.items.map((annotation: any) => ({
      ...annotation,
      target: canvas.id,
    })),
  }));
  await page.route("https://fixtures.test/captioned-opera.json", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify(opera),
    }),
  );
}

const MUYBRIDGE = resolve(
  __dirname,
  "../../src/fixtures/muybridge-626-annie-g-galloping.json",
);

/** Cookbook 0074 with a summary on its Canvas, so the Canvas has information to open. */
async function serveAboutCaptions(page: Page) {
  const manifest = JSON.parse(
    readFileSync(
      resolve(COOKBOOK, "0074-multiple-language-captions.json"),
      "utf8",
    ),
  );
  manifest.items[0].summary = {
    en: [
      "The Canvas's own summary, which its information box shows over the video.",
    ],
  };
  await page.route("https://fixtures.test/about-captions.json", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify(manifest),
    }),
  );
}

/*
 * The media transport at reflow sizes (WCAG 1.4.10): in a narrow Body its bar wraps
 * onto two rows with every control in the Body, and in a short one its menus stay in
 * it. Its toggles' marks, and the caption tracks a real video lists (WCAG 1.2.2). Layout
 * and text tracks need a real engine; checked in Chromium.
 */

/** WCAG 1.4.12's text spacing, as a bookmarklet would apply it. */
const TEXT_SPACING = `* {
  line-height: 1.5 !important;
  letter-spacing: 0.12em !important;
  word-spacing: 0.16em !important;
}
p { margin-bottom: 2em !important; }`;

/** The bar's parts and where they sit, against the Canvas. */
/*
 * Document's recordings wait as stills, their players out of sight until a page is
 * pressed into (Mat, 2026-11-09): pressed off its play button, the full viewer opens on
 * it without playing, its player's controls with it.
 */
async function openDocument(page: Page) {
  const sheet = page.locator(".clover-template-document-sheet").first();
  await expect(sheet).toBeVisible();
  await sheet.scrollIntoViewIfNeeded();
  // A quarter of the way across what shows of it, clear of its play button.
  const box = (await sheet.boundingBox())!;
  const view = page.viewportSize()!;
  const top = Math.max(box.y, 0);
  const bottom = Math.min(box.y + box.height, view.height);
  await page.mouse.click(box.x + box.width * 0.25, top + (bottom - top) * 0.75);
  await expect(
    page.locator(".clover-template-document-column"),
  ).toHaveAttribute("data-expanded");
}

async function layout(page: Page) {
  const bar = page.locator(".clover-canvas-transport-bar");
  await expect(bar).toHaveCount(1);
  return bar.evaluate((element) => {
    const figure = element.closest(".clover-canvas")!.getBoundingClientRect();
    /*
     * Where the layout puts each piece. Faded, each piece of the bar is tucked toward its
     * edge on its own, and a paused Play is not (`Canvas.css`): that moves them, not the
     * layout, so it is left out while measuring.
     */
    const pieces = [...element.children] as HTMLElement[];
    pieces.forEach((piece) => {
      piece.style.transition = "none";
      piece.style.transform = "none";
    });
    const box = (node: Element) => node.getBoundingClientRect();
    const controls = [
      ...element.querySelectorAll(
        "button, input, .clover-canvas-transport-time",
      ),
    ].filter((node) => getComputedStyle(node).display !== "none");
    // A row's parts are centered on one line.
    const rows = new Set(
      [...element.children].map((child) =>
        Math.round((box(child).top + box(child).bottom) / 2),
      ),
    );
    const status = element.querySelector(".clover-canvas-transport-status");
    const play = element.querySelector('[data-button="play"]');
    const end = [
      ...element.querySelectorAll(
        '[data-button="chapters"], [data-button="captions"], [data-button="fullscreen"]',
      ),
    ];
    const measured = {
      // Every control and the time, wholly on the Canvas.
      inside: controls.every(
        (node) =>
          box(node).left >= figure.left - 0.5 &&
          box(node).right <= figure.right + 0.5,
      ),
      names: controls.map(
        (node) =>
          node.getAttribute("aria-label") ?? node.textContent?.trim() ?? "",
      ),
      rows: rows.size,
      // The time and chapter over the buttons.
      statusAbove: status && play ? box(status).bottom <= box(play).top : null,
      // Chapters, Captions and Full screen on one row, at its end.
      endTogether:
        new Set(end.map((node) => Math.round(box(node).top))).size === 1 &&
        Math.abs(box(end.at(-1)!).right - box(element).right) < 1,
      // What clears the bar knows how tall it is.
      measured: getComputedStyle(
        element.closest(".clover-canvas")!,
      ).getPropertyValue("--clover-transport-bar-height"),
      height: box(element).height,
    };
    pieces.forEach((piece) => {
      piece.style.transform = "";
      piece.style.transition = "";
    });
    return measured;
  });
}

/** Whether `locator`'s box lies wholly in its Body, which clips what leaves it. */
function inBody(locator: Locator) {
  return locator.evaluate((element) => {
    const figure = element.closest(".clover-canvas")!.getBoundingClientRect();
    const box = element.getBoundingClientRect();
    return (
      box.top >= figure.top - 0.5 &&
      box.bottom <= figure.bottom + 0.5 &&
      box.left >= figure.left - 0.5 &&
      box.right <= figure.right + 0.5
    );
  });
}

/**
 * Opens the transport's menu `name` from the keyboard, and tells whether it and its first
 * option lie wholly in the Body, then closes it.
 */
async function menuInBody(page: Page, name: string) {
  const button = page.getByRole("button", { name });
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(button).toHaveAttribute("aria-expanded", "true");
  const menu = page.locator(
    `[id="${await button.getAttribute("aria-controls")}"]`,
  );
  await expect(menu).toBeVisible();
  const first = menu.locator(".clover-canvas-transport-option").first();
  // The bar springs into place as the controls show: read it at rest.
  await expect.poll(() => inBody(menu)).toBe(true);
  const placed = { menu: await inBody(menu), first: await inBody(first) };
  await page.keyboard.press("Escape");
  await expect(button).toHaveAttribute("aria-expanded", "false");
  return placed;
}

/** What is drawn at the middle of `locator`'s box, or `[dx, dy]` from it, as a class. */
function topmost(locator: Locator, [dx, dy] = [0, 0]) {
  return locator.evaluate(
    (element, [dx, dy]) => {
      const box = element.getBoundingClientRect();
      const hit = document.elementFromPoint(
        box.left + box.width / 2 + dx,
        box.top + box.height / 2 + dy,
      );
      return hit === element ? "itself" : (hit?.className.toString() ?? "");
    },
    [dx, dy],
  );
}

/** WCAG's relative luminance of a color, its channels 0 to 255. */
function luminance(rgb: number[]) {
  const [red, green, blue] = rgb.map((value) => {
    const channel = value / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** WCAG's contrast ratio of two colors. */
function ratio(a: number[], b: number[]) {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (lighter + 0.05) / (darker + 0.05);
}

/** 0074's film with annotations: on its time, on its picture, and two at one place. */
const NOTES = [
  "The models come down the stair one after another, each in a day dress.",
  "The hat, worn low over one eye.",
  "The second dress has a belt of the same cloth, tied at the side.",
  "Its collar is lined in a lighter color.",
];

async function serveNotedFilm(page: Page) {
  const film = JSON.parse(
    readFileSync(
      resolve(COOKBOOK, "0074-multiple-language-captions.json"),
      "utf8",
    ),
  );
  const [canvas] = film.items;
  const at = ["t=5,12", "xywh=30,250,120,100&t=20,30", "t=40,48", "t=40.2,50"];
  canvas.annotations.push({
    id: `${canvas.id}/notes`,
    type: "AnnotationPage",
    label: { en: ["The dresses"] },
    items: NOTES.map((value, index) => ({
      id: `${canvas.id}/notes/${index}`,
      type: "Annotation",
      motivation: "commenting",
      body: {
        type: "TextualBody",
        value,
        language: "en",
        format: "text/plain",
      },
      target: `${canvas.id}#${at[index]}`,
    })),
  });
  await page.route("https://fixtures.test/noted-film.json", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify(film),
    }),
  );
}

/** What is written over the picture, two at a time, where one lies over the other. */
function overlaps(page: Page) {
  return page.locator(".clover-canvas").evaluate((canvas) => {
    const seen = (element: Element) => {
      for (let at: Element | null = element; at; at = at.parentElement) {
        const { opacity, visibility } = getComputedStyle(at);
        if (Number(opacity) < 0.1 || visibility === "hidden") return false;
      }
      return element.getBoundingClientRect().height > 2;
    };
    const boxes = Array.from(
      canvas.querySelectorAll(
        [
          ".clover-canvas-captions-cue",
          ".clover-canvas-transport-seek-area .clover-tip",
          ".clover-canvas-annotation > .clover-tip",
        ].join(),
      ),
    )
      // A step's own name, in a popover, is over its row.
      .filter((element) => !element.closest(".clover-steps") && seen(element))
      .map((element) => ({
        words: element.textContent!.slice(0, 24),
        box: element.getBoundingClientRect(),
      }));
    return boxes.flatMap((a, index) =>
      boxes
        .slice(index + 1)
        .filter(
          (b) =>
            Math.min(a.box.right, b.box.right) -
              Math.max(a.box.left, b.box.left) >
              1 &&
            Math.min(a.box.bottom, b.box.bottom) -
              Math.max(a.box.top, b.box.top) >
              1,
        )
        .map((b) => `${a.words} / ${b.words}`),
    );
  });
}

/** Whether the Canvas's controls show, as the stylesheet decides it. */
function shown(page: Page) {
  return page
    .locator(".clover-canvas-media")
    .first()
    .evaluate((element) =>
      getComputedStyle(element)
        .getPropertyValue("--clover-controls-shown")
        .trim(),
    );
}

/*
 * The transport's dark is dark on every page, so the page's accent is not enough there: a
 * black one was 1.2:1 on it, a full volume rail lost but for its thumb, and a button
 * under the pointer the same as at rest (WCAG 1.4.11; `ACCESSIBILITY.md`, N123;
 * nulib-ds/clover#460). A dark accent is lightened for the transport alone, and
 * `--clover-player-accent` is one of its own. The rail is read from the page's pixels,
 * as no browser gives a slider's parts' styles.
 */
test("shows its accent at 3:1 on its dark, whatever the page's (WCAG 1.4.11)", async ({
  page,
}) => {
  // The bar at once, where it fades in as its code comes.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await serveIIIF(page);
  await page.goto(
    "/?content=https://fixtures.test/0103-poetry-reading-annotations.json",
  );
  const seek = page.getByRole("slider", { name: "Seek" });
  await expect(seek).toBeVisible();
  // The rail as it is once all of it has played, as a full volume's is; and no easing.
  await page.addStyleTag({
    content: `.clover-canvas-transport input[type="range"] { --clover-transport-progress: 100% !important; }
      .clover-canvas-transport-button { transition: none !important; }`,
  });
  const DARK = [26, 29, 30];

  /** The middle of the rail, past Play's Tip and short of the thumb and the marks. */
  const rail = async () => {
    const box = (await seek.boundingBox())!;
    const shot = await page.screenshot({
      clip: {
        x: Math.round(box.x + box.width * 0.618),
        y: Math.round(box.y + box.height / 2),
        width: 1,
        height: 1,
      },
    });
    return page.evaluate(async (png) => {
      const image = new Image();
      image.src = `data:image/png;base64,${png}`;
      await image.decode();
      const context = document.createElement("canvas").getContext("2d")!;
      context.drawImage(image, 0, 0);
      return Array.from(context.getImageData(0, 0, 1, 1).data.slice(0, 3));
    }, shot.toString("base64"));
  };
  /** Play's fill while it has keyboard focus, as under the pointer. */
  const play = page.locator(".clover-canvas-transport-button").first();
  const fill = () =>
    play.evaluate((button) => {
      const context = document.createElement("canvas").getContext("2d")!;
      context.fillStyle = getComputedStyle(button).backgroundColor;
      context.fillRect(0, 0, 1, 1);
      return Array.from(context.getImageData(0, 0, 1, 1).data.slice(0, 3));
    });
  const wear = (tokens: string) =>
    page.evaluate((css) => {
      document.documentElement.style.cssText = css;
    }, tokens);

  await page.keyboard.press("Tab");
  await play.focus();
  expect(
    await play.evaluate((button) => button.matches(":focus-visible")),
  ).toBe(true);
  // Clover's own, black, Northwestern's purple, a navy, a pure blue and a dark red.
  for (const accent of ["", "#000", "#4e2a84", "#0c2340", "#00f", "#500000"]) {
    await wear(accent && `--clover-color-accent: ${accent}`);
    for (const [part, color] of [
      ["the rail", await rail()],
      ["a button", await fill()],
    ] as const) {
      const what = `${part}, the accent ${accent || "Clover's"}: ${color}`;
      expect(ratio(color, DARK), what).toBeGreaterThanOrEqual(3);
      // White on it, as the button's glyph is.
      expect(ratio(color, [255, 255, 255]), what).toBeGreaterThanOrEqual(4.5);
    }
  }

  // An accent light enough is the page's own, and the player's own is as it is given.
  const near = (color: number[], wanted: number[]) =>
    expect(
      Math.max(...color.map((value, i) => Math.abs(value - wanted[i]))),
      `${color}, for ${wanted}`,
    ).toBeLessThanOrEqual(3);
  await wear("--clover-color-accent: #e77500");
  near(await rail(), [231, 117, 0]);
  near(await fill(), [231, 117, 0]);
  await wear("--clover-color-accent: #000; --clover-player-accent: #f0a0c0");
  near(await rail(), [240, 160, 192]);
  near(await fill(), [240, 160, 192]);
});

test.describe("transport", () => {
  test.beforeEach(({ browserName, isMobile }) => {
    test.skip(browserName !== "chromium" || isMobile, "layout, in Chromium");
  });

  for (const spacing of [false, true]) {
    test(`wraps onto two rows at 320 px, every control in the Body${spacing ? ", with text spacing" : ""}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await serveIIIF(page);
      await serveCaptionedOpera(page);
      await page.goto("/?content=https://fixtures.test/captioned-opera.json");
      if (spacing) await page.addStyleTag({ content: TEXT_SPACING });
      await expect(
        page.getByRole("button", { name: "Captions" }),
      ).toBeAttached();
      const bar = await layout(page);
      expect(bar.names).toEqual(
        expect.arrayContaining([
          "Play",
          "Mute",
          "Volume",
          "Captions",
          "Full screen",
        ]),
      );
      expect(bar.inside).toBe(true);
      expect(bar.rows).toBe(2);
      expect(bar.statusAbove).toBe(true);
      // In whole pixels, as the layout has it.
      expect(Math.abs(parseFloat(bar.measured) - bar.height)).toBeLessThan(1);
    });
  }

  test("stays one row where it fits", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await serveIIIF(page);
    await page.goto(
      "/?content=https://fixtures.test/0074-multiple-language-captions.json",
    );
    await expect(page.getByRole("button", { name: "Captions" })).toBeAttached();
    const bar = await layout(page);
    expect(bar.inside).toBe(true);
    expect(bar.rows).toBe(1);
  });

  /*
   * Where the bar needs a third row: the Default template at 1280 × 720 and 200% (a
   * Body beside the panel), and the Document template at 320 px, short and tall. The
   * controls at the end keep together at the end of the bar's last row, and their
   * menus open above them, in the Body; and the Chapters menu, a control at the top
   * since 4.1.0 (no longer the bar's), opens under it, in the Body too.
   */
  for (const { scene, width, height } of [
    { scene: "", width: 640, height: 360 },
    { scene: "scene=document&", width: 320, height: 256 },
    { scene: "scene=document&", width: 320, height: 640 },
  ]) {
    test(`keeps the Chapters and Captions menus in the Body, ${scene ? "Document" : "Default"} at ${width} × ${height}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await serveIIIF(page);
      await serveCaptionedOpera(page);
      await page.goto(
        `/?${scene}content=https://fixtures.test/captioned-opera.json`,
      );
      if (scene) await openDocument(page);
      await expect(
        page.getByRole("button", { name: "Captions" }),
      ).toBeAttached();
      const bar = await layout(page);
      expect(bar.inside).toBe(true);
      expect(bar.endTogether).toBe(true);
      expect(await menuInBody(page, "Captions")).toEqual({
        menu: true,
        first: true,
      });

      // Document's Canvas offers no Chapters (Mat, 2026-11-09: "don't include chapters
      // here"): its contents are the aside's.
      if (!scene) {
        const chapters = page.getByRole("button", { name: "Chapters" });
        await chapters.focus();
        await page.keyboard.press("Enter");
        const chaptersMenu = page.getByTestId("clover-canvas-chapters");
        await expect(chaptersMenu).toBeVisible();
        await expect.poll(() => inBody(chaptersMenu)).toBe(true);
        await page.keyboard.press("Escape");
        await expect(chapters).toBeFocused();
      }

      // Keyboard focus moving on past an open menu closes it, so it never covers the
      // control focus lands on (WCAG 2.4.11).
      const captions = page.getByRole("button", { name: "Captions" });
      await captions.focus();
      await page.keyboard.press("Enter");
      await page.keyboard.press("Tab");
      await page.keyboard.press("Shift+Tab");
      await expect(captions).toBeFocused();
      await expect(captions).toHaveAttribute("aria-expanded", "true");
      await page.keyboard.press("Shift+Tab");
      await expect(captions).toHaveAttribute("aria-expanded", "false");
      const volume = page.getByRole("slider", { name: "Volume" });
      await expect(volume).toBeFocused();
      expect(await topmost(volume)).toBe("itself");
    });
  }

  // 1280 × 1024 at 400% and 1280 × 720 at 400%: a Body about 166 and 117 px tall.
  for (const height of [256, 180]) {
    test(`keeps the Captions menu in a short Body, 320 × ${height}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 320, height });
      await serveIIIF(page);
      await page.goto(
        "/?content=https://fixtures.test/0074-multiple-language-captions.json",
      );
      const button = page.getByRole("button", { name: "Captions" });
      await button.focus();
      await page.keyboard.press("Enter");
      const menu = page.locator(".clover-canvas-transport-options");
      await expect(menu).toBeVisible();
      expect(await inBody(menu)).toBe(true);
      // Its first option ("Off") is in the Body too, not cut off above it.
      const off = page.locator(".clover-canvas-transport-option").first();
      await expect(off).toHaveText("Off");
      expect(await inBody(off)).toBe(true);
      // An open menu is over the Canvas's controls, so none covers an option.
      const point = await off.boundingBox();
      const hit = await page.evaluate(
        ({ x, y }) =>
          document
            .elementFromPoint(x, y)
            ?.closest(".clover-canvas-transport-options") !== null,
        { x: point!.x + point!.width / 2, y: point!.y + point!.height / 2 },
      );
      expect(hit).toBe(true);
    });
  }

  for (const height of [180, 256]) {
    test(`keeps the information box and the captions in a 320 × ${height} Body`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 320, height });
      await serveIIIF(page);
      await serveAboutCaptions(page);
      await page.goto("/?content=https://fixtures.test/about-captions.json");
      const captions = page.getByRole("button", { name: "Captions" });
      await expect(captions).toHaveAttribute("data-active", "");

      // A two-line cue on the chosen track, as the browser would make it active. Keyboard
      // focus on the transport holds the controls, so the cue is lifted over the bar.
      // The recording's element comes with its code, which may follow its controls.
      await captions.focus();
      await expect(page.locator("video")).toBeAttached();
      await page.evaluate(() => {
        const [track] = Array.from(document.querySelector("video")!.textTracks);
        Object.defineProperty(track, "activeCues", {
          configurable: true,
          get: () => [{ text: "Per voi, signore,\nmodelli francesi" }],
        });
        track.dispatchEvent(new Event("cuechange"));
      });
      const cue = page.locator(".clover-canvas-captions-cue");
      await expect(cue).toBeVisible();
      await expect.poll(() => shown(page)).toBe("1");
      // Lifted by the transport's whole room it would leave the Body; it stays in it.
      await expect.poll(() => inBody(cue)).toBe(true);

      // Halfway through, with Seek focused: the cue runs down over the bar, but never
      // over the focused control, its thumb or its ring (WCAG 2.4.7, 2.4.11).
      const seek = page.getByRole("slider", { name: "Seek" });
      await seek.focus();
      await page.evaluate(() => {
        const video = document.querySelector("video")!;
        // No media loads here: the time asked for is the time it reads.
        video.currentTime = 32.5;
        video.dispatchEvent(new Event("timeupdate"));
      });
      await expect(seek).toHaveValue("32.5");
      // Cues take no pointer, so a point passes through them: here they take one, so
      // the point finds whatever is drawn on top.
      await cue.evaluate((element) => {
        element.style.pointerEvents = "auto";
      });
      for (const offset of [
        [0, 0],
        [0, -9],
        [0, 9],
        [-9, 0],
        [9, 0],
      ]) {
        // Its thumb, in the middle of its rail, ringed 6 px round.
        expect(await topmost(seek, offset)).toBe("itself");
      }

      // The Canvas's information, over the transport if it must, but in the Body.
      const about = page.getByRole("button", { name: "About" });
      await about.focus();
      await page.keyboard.press("Enter");
      const box = page.locator(".clover-canvas-caption");
      await expect(box).toBeVisible();
      expect(await inBody(box)).toBe(true);
      // Tall enough to show more than its own padding: something to read and scroll.
      const room = await box.evaluate((element) => {
        const style = getComputedStyle(element);
        return (
          element.clientHeight -
          parseFloat(style.paddingTop) -
          parseFloat(style.paddingBottom)
        );
      });
      expect(room).toBeGreaterThan(16);

      // Its close button is clear of the Canvas's controls, however the Body wraps
      // them (WCAG 2.5.8): a press there closes it.
      const close = box.getByRole("button", { name: "Close" });
      const point = (await close.boundingBox())!;
      await page.mouse.click(
        point.x + point.width / 2,
        point.y + point.height / 2,
      );
      await expect(box).toHaveAttribute("data-open", "false");
      await expect(
        page.getByRole("button", { name: "More information" }),
      ).toHaveAttribute("aria-expanded", "false");
    });
  }

  test("keeps an animation's frames menu in a 320 × 180 Body", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 180 });
    await serveIIIF(page);
    await page.route("https://fixtures.test/muybridge.json", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "Access-Control-Allow-Origin": "*" },
        body: readFileSync(MUYBRIDGE, "utf8"),
      }),
    );
    await page.goto("/?content=https://fixtures.test/muybridge.json");
    // The plate opens on its placeholder still.
    const open = page.getByRole("button", { name: "Expand viewer controls" });
    await open.focus();
    await page.keyboard.press("Enter");
    const trigger = page.locator(".clover-canvas-transport-frames > button");
    await expect(trigger).toBeAttached();
    await trigger.focus();
    await page.keyboard.press("Enter");
    const menu = page.locator(
      ".clover-canvas-transport-frames > .clover-canvas-menu",
    );
    await expect(menu).toBeVisible();
    expect(await inBody(menu)).toBe(true);
    // Opening focuses the frame showing, the first or whichever the animation had reached:
    // it is in the Body, not hidden above it (WCAG 2.4.11).
    const showing = menu
      .locator(".clover-canvas-menu-item")
      .filter({ has: page.locator("input:checked") });
    await expect(showing.locator("input")).toBeFocused();
    expect(await inBody(showing)).toBe(true);
  });

  test("marks a toggle that is on with more than its fill (WCAG 1.4.1)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await serveIIIF(page);
    await page.goto(
      "/?content=https://fixtures.test/0074-multiple-language-captions.json",
    );
    const captions = page.getByRole("button", { name: "Captions" });
    await expect(captions).toHaveAttribute("data-active", "");
    // On, it keeps the control's own fill: the accent is for the pointer and focus.
    const fill = () =>
      captions.evaluate((element) => getComputedStyle(element).backgroundColor);
    const control = await captions.evaluate((element) => {
      const probe = document.createElement("span");
      probe.style.backgroundColor = "var(--clover-color-control, #1a1d1e)";
      element.parentElement!.append(probe);
      const color = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return color;
    });
    expect(await fill()).toBe(control);
    // The mark is the glyph's shape: a filled card while on, an outlined one while off.
    const mark = () =>
      captions.evaluate((element) => {
        const card = element.querySelector(".clover-captions-icon rect")!;
        return getComputedStyle(card).fill !== "none";
      });
    expect(await mark()).toBe(true);
    // No bar under it: the glyph says it alone.
    expect(
      await captions.evaluate(
        (element) => getComputedStyle(element, "::after").content,
      ),
    ).toBe("none");

    // In forced colors the fill is the system's Highlight; the card is in the button's
    // own text color, and its letters, cut out of it, in the Highlight it sits on.
    await page.emulateMedia({ forcedColors: "active" });
    const forced = await captions.evaluate((element) => {
      const card = getComputedStyle(
        element.querySelector(".clover-captions-icon rect")!,
      );
      const letters = getComputedStyle(
        element.querySelector(".clover-captions-icon-letters")!,
      );
      return { card: card.fill, letters: letters.stroke };
    });
    expect(forced.letters).not.toBe(forced.card);
    await page.emulateMedia({ forcedColors: "none" });

    // Off: the fill may still show under the pointer or focus; the card is outlined.
    await captions.focus();
    await page.keyboard.press("Enter");
    await page.getByRole("radio", { name: "Off" }).focus();
    await page.keyboard.press("Enter");
    await expect(captions).not.toHaveAttribute("data-active", "");
    await expect(captions).toBeFocused();
    expect(await mark()).toBe(false);
  });

  test("draws the sliders and the buttons' edges in forced colors (WCAG 1.4.11)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await serveIIIF(page);
    await page.goto(
      "/?content=https://fixtures.test/0074-multiple-language-captions.json",
    );
    await expect(page.getByRole("button", { name: "Captions" })).toBeAttached();
    await page.emulateMedia({ forcedColors: "active" });
    // Each round button keeps an edge where its fill is dropped (once the change of
    // colors, which the buttons ease into, is over).
    const play = page.getByRole("button", { name: "Play" });
    await expect
      .poll(() =>
        play.evaluate((element) => getComputedStyle(element).borderTopWidth),
      )
      .toBe("1px");
    // A slider draws something: its rail and thumb, beside none at all. Focus on
    // Play holds the controls in sight.
    await play.focus();
    await expect.poll(() => shown(page)).toBe("1");
    for (const name of ["Seek", "Volume"]) {
      const slider = page.getByRole("slider", { name });
      const drawn = await slider.screenshot({ animations: "disabled" });
      await slider.evaluate((element) => {
        element.style.opacity = "0";
      });
      const bare = await slider.screenshot({ animations: "disabled" });
      await slider.evaluate((element) => {
        element.style.opacity = "";
      });
      expect(drawn.equals(bare)).toBe(false);
    }
    await page.emulateMedia({ forcedColors: "none" });
  });

  test("offers captions the media adds, and shows the chosen track in picture in picture", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await serveIIIF(page);
    await page.goto(
      "/?content=https://fixtures.test/0074-multiple-language-captions.json",
    );
    const captions = page.getByRole("button", { name: "Captions" });
    await expect(captions).toBeAttached();
    // The element may come a moment after its controls: read its tracks once it is in.
    await expect(page.locator("video")).toBeAttached();
    const modes = () =>
      page.evaluate(() =>
        Array.from(document.querySelector("video")?.textTracks ?? []).map(
          (track) => track.mode,
        ),
      );
    // The Manifest's two, the first chosen: Clover draws it, the browser none.
    await expect.poll(modes).toEqual(["hidden", "hidden"]);

    // Picture in picture is the system's player: it draws only a track that shows.
    await page.evaluate(() =>
      document
        .querySelector("video")!
        .dispatchEvent(new Event("enterpictureinpicture")),
    );
    await expect.poll(modes).toEqual(["showing", "hidden"]);
    await page.evaluate(() =>
      document
        .querySelector("video")!
        .dispatchEvent(new Event("leavepictureinpicture")),
    );
    await expect.poll(modes).toEqual(["hidden", "hidden"]);

    // A track the media adds (as hls.js adds a stream's), offered after them.
    await page.evaluate(() =>
      document
        .querySelector("video")!
        .addTextTrack("captions", "Français", "fr"),
    );
    // `addTextTrack` makes it `hidden`, which hls.js reads as chosen: it is turned off.
    await expect.poll(modes).toEqual(["hidden", "hidden", "disabled"]);
    await captions.focus();
    await page.keyboard.press("Enter");
    const french = page.getByRole("radio", { name: "Français" });
    await expect(french).toBeAttached();
    await expect(page.getByText("Français", { exact: true })).toHaveAttribute(
      "lang",
      "fr",
    );
    await french.focus();
    await page.keyboard.press("Enter");
    await expect.poll(modes).toEqual(["hidden", "hidden", "hidden"]);
    await expect(captions).toHaveAccessibleDescription("Français");
  });

  /*
   * A recording's player, its title beside the controls in the corner: on a phone two of
   * them, as Cookbook 0103's annotations add one to the panel's toggle (wide, the panel
   * docks, its toggle with it). Short or long, the title never runs under them, beside
   * the artwork or under it, narrow or wide, and nothing runs past the Body: on a short
   * phone's player, 320px wide, a long title keeps to two lines (WCAG 1.4.10).
   */
  const poetry = {
    ...JSON.parse(
      readFileSync(
        resolve(COOKBOOK, "0103-poetry-reading-annotations.json"),
        "utf8",
      ),
    ),
    id: "https://fixtures.test/0103-poetry-reading-annotations.json",
  };
  const named = {
    ...poetry,
    id: "https://fixtures.test/named-by-its-file.json",
    label: { en: ["Hindenburg broadcast"] },
    items: [
      {
        ...poetry.items[0],
        label: { none: ["j1084_robe_b016_i09_v01_a.wav"] },
      },
    ],
  };
  for (const { scene, width, height } of [
    { scene: "", width: 320, height: 488 },
    { scene: "", width: 375, height: 488 },
    { scene: "", width: 375, height: 812 },
    { scene: "", width: 1280, height: 800 },
    // Not Document: its player has no controls at its top (its annotations are the
    // aside's; Mat, 2026-11-09), so nothing there for a title to keep clear of.
  ])
    for (const manifest of [poetry, named])
      test(`keeps a recording's title clear of the controls, ${scene ? "Document" : "Default"} at ${width} × ${height}, ${manifest === poetry ? "a long title" : "a file's name"}`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height });
        await serveIIIF(page);
        await page.route(named.id, (route) =>
          route.fulfill({
            contentType: "application/json",
            headers: { "Access-Control-Allow-Origin": "*" },
            body: JSON.stringify(named),
          }),
        );
        await page.goto(`/?${scene}content=${manifest.id}`);
        const player = page.locator(".clover-canvas[data-player]");
        await expect(player.locator(".clover-canvas-controls > *")).toHaveCount(
          width < 640 ? 2 : 1,
        );
        await expect(
          player.locator(".clover-canvas-player-title"),
        ).not.toBeEmpty();
        // Measured: the controls' reach is written once they are laid out.
        await expect
          .poll(() =>
            player.evaluate((canvas: HTMLElement) =>
              canvas.style.getPropertyValue("--clover-canvas-controls-width"),
            ),
          )
          .not.toBe("");
        const layout = await player.evaluate((canvas) => {
          const meets = (a: DOMRect, b: DOMRect) =>
            a.left < b.right &&
            b.left < a.right &&
            a.top < b.bottom &&
            b.top < a.bottom;
          const title = canvas.querySelector(".clover-canvas-player-title")!;
          const words = document.createRange();
          words.selectNodeContents(title);
          // The lines it shows: past a clamp, the rest are laid out unseen under them.
          const shown = title.getBoundingClientRect();
          const lines = Array.from(words.getClientRects()).filter(
            (line) => line.bottom <= shown.bottom + 1,
          );
          const controls = Array.from(
            canvas.querySelectorAll(".clover-canvas-controls > *"),
            (control) => control.getBoundingClientRect(),
          );
          const body = canvas.getBoundingClientRect();
          const transport = canvas
            .querySelector(".clover-canvas-transport")!
            .getBoundingClientRect();
          return {
            crossed: lines.filter((line) =>
              controls.some((control) => meets(line, control)),
            ).length,
            inside:
              lines[0].top >= body.top && transport.bottom <= body.bottom + 1,
          };
        });
        expect(layout).toEqual({ crossed: 0, inside: true });
      });

  /*
   * The player's colors are a pair of its own, light on dark in every theme
   * (`Player.css`). A page's dark mode may give the round controls a light fill and dark
   * glyphs, which the docs' contrast guide passes: the controls follow, and the player's
   * words and ground stay as they were, where they took the controls' colors until
   * 2026-12-08, a light ground and dark words over the artwork's colors (WCAG 1.4.3,
   * 1.4.11; `ACCESSIBILITY.md`, N61). Cookbook 0014's recording has artwork, its
   * accompanying Canvas, so its ground is the picture's colors under the player's gray.
   */
  test("keeps a recording's player light on dark, whatever the controls' colors (WCAG 1.4.3)", async ({
    page,
  }) => {
    await serveIIIF(page);
    await page.goto(
      "/?content=https://fixtures.test/0014-accompanyingcanvas.json",
    );
    const player = page.locator(".clover-canvas[data-player]");
    await expect(player.locator(".clover-canvas-player-title")).not.toBeEmpty();
    await expect(
      player.locator(".clover-canvas-player-ground[data-art]"),
    ).toBeAttached();
    const colors = () =>
      player.evaluate((canvas) => {
        // Any color as the browser gives it (`rgb()`, `color(srgb …)`), painted and read.
        const context = document
          .createElement("canvas")
          .getContext("2d", { willReadFrequently: true })!;
        const rgb = (color: string) => {
          context.clearRect(0, 0, 1, 1);
          context.fillStyle = color;
          context.fillRect(0, 0, 1, 1);
          return Array.from(context.getImageData(0, 0, 1, 1).data.slice(0, 3));
        };
        const style = (selector: string, pseudo?: string) =>
          getComputedStyle(canvas.querySelector(selector)!, pseudo);
        return {
          title: rgb(style(".clover-canvas-player-title").color),
          time: rgb(style(".clover-canvas-transport-time").color),
          // With no artwork, the ground itself; with it, the gray its colors are
          // multiplied by, which no pixel of the ground is lighter than.
          ground: rgb(style(".clover-canvas-player-ground").backgroundColor),
          cap: rgb(
            style(".clover-canvas-player-ground", "::after").backgroundColor,
          ),
          play: style(".clover-canvas-transport-button").backgroundColor,
        };
      });
    const own = await colors();
    for (const ground of [own.ground, own.cap]) {
      expect(ratio(own.title, ground)).toBeGreaterThanOrEqual(4.5);
      expect(ratio(own.time, ground)).toBeGreaterThanOrEqual(4.5);
    }

    await page.addStyleTag({
      content:
        ":root { --clover-color-control: #edeef0; --clover-color-control-glyph: #111113; }",
    });
    // The controls take the page's colors, and the player keeps its own.
    await expect
      .poll(async () => (await colors()).play)
      .toBe("rgb(237, 238, 240)");
    expect(await colors()).toEqual({ ...own, play: "rgb(237, 238, 240)" });
  });

  /*
   * The seek bar's points are an image's (`hotspots.spec.ts`): the controls' fill in a
   * ring of their glyph color, never the page's ground, which a dark mode turns dark
   * (WCAG 1.4.11; `ACCESSIBILITY.md`, N62). Cookbook 0103's annotations are on its time.
   */
  test("shows a seek bar point's dot in its ring at 3:1 or more, on a dark page too (WCAG 1.4.11)", async ({
    page,
  }) => {
    await serveIIIF(page);
    await page.goto(`/?content=${poetry.id}`);
    const point = page.locator(".clover-canvas-transport-mark-point").first();
    await expect(point).toBeVisible();
    const colors = () =>
      point.evaluate((element) => {
        const style = getComputedStyle(element);
        const numbers = (color: string) =>
          color
            .match(/[\d.]+/g)!
            .slice(0, 3)
            .map(Number);
        return {
          dot: numbers(style.backgroundColor),
          ring: numbers(style.borderTopColor),
          edge: numbers(style.boxShadow.match(/rgba?\([^)]+\)/)![0]),
          ground: style.getPropertyValue("--clover-color-secondary").trim(),
        };
      });
    const light = await colors();
    expect(light.ground).toBe("");
    expect(ratio(light.dot, light.ring)).toBeGreaterThanOrEqual(3);
    expect(ratio(light.edge, light.ring)).toBeGreaterThanOrEqual(3);

    await page.addStyleTag({
      content:
        ":root { --clover-color-primary: #edeef0; --clover-color-secondary: #111113; }",
    });
    await expect.poll(async () => (await colors()).ground).toBe("#111113");
    expect(await colors()).toEqual({ ...light, ground: "#111113" });
  });

  /*
   * A mark's words are on the buttons' own fill, as a hotspot's are (`hotspots.spec.ts`;
   * Mat, 2026-12-30), its time and its words in their glyph color, on a light page and a
   * dark one, and where a page sets the buttons' two colors itself: each at 4.5:1 (WCAG
   * 1.4.3), as the glyphs are. A quieter tone for the words was 3.7:1 on the blue below.
   */
  test("sets a mark's time and words on the buttons' own fill, on a dark page and in a page's own colors too (WCAG 1.4.3)", async ({
    page,
  }) => {
    await serveIIIF(page);
    await page.goto(`/?content=${poetry.id}`);
    const group = page.locator(".clover-canvas-transport-mark-group").first();
    await expect(group).toBeVisible();
    const colors = () =>
      group.evaluate((element) => {
        // As a screen shows them: a mixed color is written otherwise than `rgb()`.
        const shown = document
          .createElement("canvas")
          .getContext("2d", { willReadFrequently: true })!;
        const numbers = (color: string) => {
          shown.fillStyle = color;
          shown.fillRect(0, 0, 1, 1);
          return [...shown.getImageData(0, 0, 1, 1).data].slice(0, 3);
        };
        const style = (selector: string, root: ParentNode = element) =>
          getComputedStyle(root.querySelector(selector)!);
        const tip = style(".clover-canvas-transport-mark-tip");
        return {
          fill: numbers(tip.backgroundColor),
          words: numbers(tip.color),
          time: numbers(style(".clover-tip-lead").color),
          button: numbers(
            style(".clover-canvas-transport-button", document).backgroundColor,
          ),
          ground: tip.getPropertyValue("--clover-color-secondary").trim(),
        };
      });
    const light = await colors();
    expect(light.fill).toEqual(light.button);
    expect(light.words).toEqual(light.time);
    expect(ratio(light.words, light.fill)).toBeGreaterThanOrEqual(4.5);

    await page.addStyleTag({
      content:
        ":root { --clover-color-primary: #edeef0; --clover-color-secondary: #111113; }",
    });
    await expect.poll(async () => (await colors()).ground).toBe("#111113");
    expect(await colors()).toEqual({ ...light, ground: "#111113" });

    // White on a mid blue, 5.2:1: little more than the glyphs need.
    await page.addStyleTag({
      content:
        ":root { --clover-color-control: #2563eb; --clover-color-control-glyph: #ffffff; }",
    });
    await expect
      .poll(async () => (await colors()).button)
      .toEqual([37, 99, 235]);
    const own = await colors();
    expect(own.fill).toEqual(own.button);
    expect(ratio(own.time, own.fill)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(own.words, own.fill)).toBeGreaterThanOrEqual(4.5);
  });
});

test.describe("a seek bar's annotations and the captions", () => {
  test.beforeEach(({ isMobile }) => {
    test.skip(isMobile, "a mark's popover, which shows under a pointer");
  });

  // nulib-ds/clover#573: a mark's words lay over the caption that says them.
  for (const [width, height] of [
    [1200, 760],
    [420, 620],
  ])
    test(`keeps a mark's words, the captions and an annotation's on the picture off each other, ${width} × ${height}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await serveIIIF(page);
      await serveNotedFilm(page);
      await page.goto("/?content=https://fixtures.test/noted-film.json");
      const marks = page.locator(".clover-canvas-transport-mark");
      await expect(marks).toHaveCount(3);
      await expect(page.locator("video")).toBeAttached();
      // The film's own caption, as the browser would make it active.
      await page.evaluate(() => {
        const [track] = Array.from(document.querySelector("video")!.textTracks);
        Object.defineProperty(track, "activeCues", {
          configurable: true,
          get: () => [{ text: "Per voi, signore,\nmodelli francesi" }],
        });
        track.dispatchEvent(new Event("cuechange"));
      });
      const spoken = page.getByText("Per voi, signore");
      await expect(spoken).toBeVisible();
      const press = async (index: number) => {
        await marks.nth(index).hover();
        await marks.nth(index).click();
        // No media loads here: the time asked for is the time it reads.
        await page.evaluate(() =>
          document
            .querySelector("video")!
            .dispatchEvent(new Event("timeupdate")),
        );
      };

      // One on its time alone: its words are a caption, its mark its time.
      const tip = page.locator(".clover-canvas-transport-mark-tip");
      await marks.nth(0).hover();
      await expect(tip.nth(0)).toHaveText(`0:05${NOTES[0]}`);
      await expect.poll(() => overlaps(page)).toEqual([]);
      await press(0);
      await expect(tip.nth(0)).toHaveText("0:05");
      await expect(
        page.locator('.clover-canvas-captions-cue[data-kind="annotation"]'),
      ).toContainText(NOTES[0]);
      await expect.poll(() => overlaps(page)).toEqual([]);

      // One that follows the picture: at its mark, and by its box once the pointer goes.
      const onPicture = page.locator(".clover-canvas-annotation > .clover-tip");
      await press(1);
      await expect(tip.nth(1)).toHaveText(`0:20${NOTES[1]}`);
      await expect(onPicture).toHaveCSS("opacity", "0");
      await expect.poll(() => overlaps(page)).toEqual([]);

      // Two at one mark: a step stays where it was pressed as the words go.
      await marks.nth(2).hover();
      const next = tip.nth(2).getByRole("button", { name: "Next" });
      await expect(next).toBeVisible();
      const at = await next.boundingBox();
      await next.click();
      await page.evaluate(() =>
        document.querySelector("video")!.dispatchEvent(new Event("timeupdate")),
      );
      await expect(tip.nth(2)).toHaveAttribute("data-row", "");
      const now = await next.boundingBox();
      expect(Math.abs(now!.x - at!.x)).toBeLessThan(1);
      expect(Math.abs(now!.y - at!.y)).toBeLessThan(1);
      await expect.poll(() => overlaps(page)).toEqual([]);

      // The bar's own popover in place of the mark's, which only the press holds.
      const bar = (await page
        .locator(".clover-canvas-transport-seek")
        .boundingBox())!;
      await page.mouse.move(bar.x + bar.width * 0.8, bar.y + bar.height / 2);
      await expect(tip.nth(2)).toHaveCSS("opacity", "0");

      // And as it plays and the controls go, the captions back at the picture's foot.
      await press(0);
      await page.evaluate(() => {
        const video = document.querySelector("video")!;
        Object.defineProperty(video, "paused", { get: () => false });
        video.dispatchEvent(new Event("play"));
      });
      await page.mouse.move(0, 0);
      await expect.poll(() => shown(page)).toBe("0");
      await expect
        .poll(() =>
          spoken.evaluate(
            (element) =>
              element.closest(".clover-canvas")!.getBoundingClientRect()
                .bottom - element.getBoundingClientRect().bottom,
          ),
        )
        .toBeLessThan(40);
    });
});

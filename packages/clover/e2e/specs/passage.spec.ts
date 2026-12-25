import { type Page, expect, test } from "@playwright/test";

import { serveIIIF } from "./fixtures";
import { ELEMENTS_URL } from "./split-reader";

/*
 * A story moves its picture as it is read (`Passage`): the view goes to the place each
 * passage is about as it comes to the middle of what scrolls, the page or a box in it, with
 * a wheel, with the keyboard and by touch, and back again; focus is left where it is, and
 * the view cuts where less motion is asked for (WCAG 2.1.1, 2.3.3, 2.4.3).
 */
const BASE = "https://fixtures.test/generated/2";
const CONTENT = `${BASE}.json`;
const NEXT = "https://fixtures.test/generated/3";
/** The story of the harness's `passage` scene (`e2e/app/main.tsx`), as elements. */
const STORY = [
  { says: "The whole", canvas: 1, region: [0, 0, 1000, 1400] },
  { says: "Its top", canvas: 1, region: [100, 100, 300, 200] },
  { says: "Its foot", canvas: 1, region: [600, 1100, 300, 200] },
  { says: "The next page", canvas: 2, region: [200, 300, 400, 300] },
  { says: "The whole again", canvas: 1, region: [0, 0, 1000, 1400] },
] as const;
const TARGETS: { target?: string; manifest?: string }[] = [
  {},
  { target: "#xywh=100,100,300,200" },
  { target: `${BASE}/canvas/1#xywh=600,1100,300,200` },
  { target: `${BASE}/canvas/2#xywh=200,300,400,300` },
  { target: `${BASE}/canvas/1` },
];
/** And of two works: the root's own, a place on the next, another there, and back. */
const WORKS = [
  { says: "The first work", canvas: 1, region: [0, 0, 1000, 1400] },
  { says: "A place on it", canvas: 1, region: [100, 100, 300, 200] },
  { says: "The next work", of: NEXT, canvas: 1, region: [200, 300, 400, 300] },
  {
    says: "Its second page",
    of: NEXT,
    canvas: 2,
    region: [600, 1100, 300, 200],
  },
  { says: "The first again", canvas: 1, region: [0, 0, 1000, 1400] },
] as const;
const WORKS_TARGETS: typeof TARGETS = [
  {},
  { target: "#xywh=100,100,300,200" },
  { target: "#xywh=200,300,400,300", manifest: `${NEXT}.json` },
  { target: `${NEXT}/canvas/2#xywh=600,1100,300,200` },
  { manifest: CONTENT },
];
type Told = {
  says: string;
  of?: string;
  canvas: number;
  region: readonly number[];
};

/**
 * The page's own layout: the picture held in sight beside its story, or over it where the
 * window is narrow, as the page scrolls or a box of the story's own does.
 */
const CSS = `
.story { align-items: flex-start; display: flex; flex-wrap: wrap; gap: 1rem; }
.story > :first-child { --clover-body-height: 45vh; background: Canvas; flex: 1 1 20rem; position: sticky; top: 0; z-index: 1; }
.story > .words { flex: 1 1 20rem; }
.story[data-within="box"] > .words { height: 45vh; overflow-y: auto; }
.story .clover-passage { margin-block-end: 25vh; min-height: 25vh; }
.story .clover-passage:last-child { margin-block-end: 0; }
@media (max-width: 40rem) {
  .story > * { flex-basis: 100%; }
  .story:not([data-within="box"]) .clover-passage { scroll-margin-top: 45vh; }
}
`;

type Within = "page" | "box";

/** A passage's own attributes, as HTML says them. */
const attributes = ({ target, manifest }: (typeof TARGETS)[number]) =>
  `${target ? ` target="${target}"` : ""}${manifest ? ` manifest-id="${manifest}"` : ""}`;

async function open(page: Page, flavor: string, within: Within, works = false) {
  await serveIIIF(page);
  await page.addInitScript(
    (css) =>
      addEventListener("DOMContentLoaded", () => {
        const style = document.createElement("style");
        style.textContent = css;
        document.head.append(style);
      }),
    CSS,
  );
  if (flavor === "react") {
    await page.goto(
      `/?scene=passage&within=${within}${works ? "&of=works" : ""}&content=${CONTENT}`,
    );
  } else {
    await page.addInitScript(
      (html) =>
        addEventListener("DOMContentLoaded", () => {
          document.querySelector("main")!.innerHTML = html;
        }),
      `<clover-root iiif-content="${CONTENT}"><div class="story" data-within="${within}"><div><clover-body></clover-body></div><div class="words" tabindex="0" role="group" aria-label="Story">${(works
        ? WORKS
        : STORY
      )
        .map(
          ({ says }, index) =>
            `<clover-passage${attributes((works ? WORKS_TARGETS : TARGETS)[index])}><h2>${says}</h2><p><a href="#more">More on ${says.toLowerCase()}</a></p></clover-passage>`,
        )
        .join("")}</div></div></clover-root>`,
    );
    await page.goto(ELEMENTS_URL);
  }
  await expect(page.locator(".clover-passage")).toHaveCount(5);
  await page.locator(".clover-canvas-viewport").waitFor();
}

/** Where the view is: its Canvas, and the middle and width of what it shows of it. */
const view = (page: Page) =>
  page.evaluate(() => {
    const root = document.querySelector("clover-root") as any;
    const at = root
      ? root.clover?.viewport.get()
      : ((window as any).__viewport ?? null);
    return (
      at && {
        of: at.canvasId.replace(/\/canvas\/\d+$/, ""),
        canvas: Number(at.canvasId.split("/").pop()),
        x: at.region.x + at.region.w / 2,
        y: at.region.y + at.region.h / 2,
        w: at.region.w,
        h: at.region.h,
      }
    );
  });

/** Whether the view shows a passage's place, whole and in the middle of it. */
async function shows(
  page: Page,
  index: number,
  story: readonly Told[] = STORY,
) {
  const { of = BASE, canvas, region } = story[index];
  const [x, y, w, h] = region;
  await expect(async () => {
    const at = await view(page);
    expect(at).toMatchObject({ of, canvas });
    expect(Math.abs(at!.x - (x + w / 2)), "its middle across").toBeLessThan(3);
    expect(Math.abs(at!.y - (y + h / 2)), "its middle down").toBeLessThan(3);
    // As large as the view holds it: whole one way, with room the other.
    const fits = Math.max(w / at!.w, h / at!.h);
    expect(fits, "its size").toBeGreaterThan(0.97);
    expect(fits, "its size").toBeLessThan(1.03);
  }).toPass({ timeout: 15_000 });
  await expect(page.locator(".clover-passage[data-current]")).toHaveCount(1);
  await expect(page.locator(".clover-passage").nth(index)).toHaveAttribute(
    "data-current",
    "true",
  );
}

/**
 * Scrolls, as a wheel does, until a passage is the one being read, which it is while it is
 * in sight.
 */
async function readTo(page: Page, index: number) {
  const words = page.locator(".words");
  await words.evaluate(async (words, index) => {
    const passages = [...document.querySelectorAll(".clover-passage")];
    const at = () =>
      passages.findIndex((each) => each.hasAttribute("data-current"));
    // The story's own box, the Root in full screen, or the page, by itself or its body.
    const page = document.scrollingElement!;
    const box =
      getComputedStyle(words).overflowY === "auto"
        ? words
        : (document.fullscreenElement ??
          document.querySelector("[data-fill-screen]") ??
          (getComputedStyle(page).overflowY === "hidden"
            ? document.body
            : page));
    const frame = () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
    for (let turns = 0; at() !== index && turns < 400; turns++) {
      box.scrollBy(0, at() < index ? 24 : -24);
      await frame();
    }
  }, index);
  await expect(page.locator(".clover-passage").nth(index)).toBeInViewport();
}

for (const flavor of ["react", "elements"])
  for (const within of ["page", "box"] as Within[])
    test(`${flavor}: the view goes to each passage's place as the ${within} scrolls, and back`, async ({
      page,
    }, info) => {
      test.skip(
        flavor === "elements" && info.project.name === "react19",
        "the elements, checked once",
      );
      await open(page, flavor, within);
      // It opens on the first, which names no place: the whole of the first Canvas.
      await shows(page, 0);
      for (const index of [1, 2, 3, 4, 3, 1, 0]) {
        await readTo(page, index);
        await shows(page, index);
      }
      // Nothing took focus as the view moved.
      expect(
        await page.evaluate(() => document.activeElement === document.body),
      ).toBe(true);
    });

for (const flavor of ["react", "elements"])
  test(`${flavor}: a story of several works opens each as it comes to it, and back`, async ({
    page,
  }, info) => {
    test.skip(
      flavor === "elements" && info.project.name === "react19",
      "the elements, checked once",
    );
    await open(page, flavor, "page", true);
    await shows(page, 0, WORKS);
    for (const index of [1, 2, 3, 4, 3, 2, 1, 0]) {
      await readTo(page, index);
      await shows(page, index, WORKS);
    }
  });

test("a work the story passes by is not opened, and one chosen beside it stays", async ({
  page,
}, info) => {
  test.skip(info.project.name === "react19", "the elements, checked once");
  const asked: string[] = [];
  page.on("request", (request) => {
    if (/generated\/\d+\.json$/.test(request.url())) asked.push(request.url());
  });
  // Past the next work, to the first again: each gone by sooner than a story waits for one
  // to settle (`SETTLE_MS`), which a machine too busy to is given another go at.
  await expect(async () => {
    asked.length = 0;
    await open(page, "elements", "page", true);
    await shows(page, 0, WORKS);
    const slowest = await page.evaluate(async () => {
      let longest = 0;
      let last = performance.now();
      for (const passage of document.querySelectorAll(".clover-passage")) {
        passage.scrollIntoView({ block: "center" });
        await new Promise(requestAnimationFrame);
        longest = Math.max(longest, performance.now() - last);
        last = performance.now();
      }
      return longest;
    });
    expect(slowest).toBeLessThan(50);
  }).toPass();
  await shows(page, 4, WORKS);
  expect(asked).toEqual([CONTENT]);

  // Another chosen beside the story, as from a Collection's list, is left as it is, once
  // the passage read has had its place.
  await page.waitForTimeout(400);
  const chosen = `${BASE.replace(/\d+$/, "4")}.json`;
  const shown = () =>
    page.evaluate(
      () =>
        (document.querySelector("clover-root") as any).clover.store.get()
          .manifest?.id,
    );
  await page.evaluate(
    (id) =>
      (document.querySelector("clover-root") as any).clover.goToManifest(id),
    chosen,
  );
  await expect.poll(shown).toBe(chosen);
  await page.waitForTimeout(600);
  expect(await shown()).toBe(chosen);
  // The next passage scrolled to takes the view back to the story.
  await readTo(page, 2);
  await shows(page, 2, WORKS);
});

test("a work that will not open is gone past, and the story goes on", async ({
  page,
}, info) => {
  test.skip(info.project.name === "react19", "the elements, checked once");
  await open(page, "elements", "page", true);
  await page.route(`${NEXT}.json`, (route) => route.fulfill({ status: 404 }));
  await shows(page, 0, WORKS);
  await readTo(page, 2);
  await expect(page.locator("clover-root .clover-status")).toBeVisible();
  await readTo(page, 4);
  await shows(page, 4, WORKS);
});

test("a page whose body scrolls in its place tells its story too", async ({
  page,
}) => {
  await open(page, "react", "page");
  await page.addStyleTag({
    content:
      "html { height: 100%; overflow: hidden; } body { box-sizing: border-box; height: 100%; overflow: auto; }",
  });
  for (const index of [2, 3, 1]) {
    await readTo(page, index);
    await shows(page, index);
  }
  expect(await page.evaluate(() => document.scrollingElement!.scrollTop)).toBe(
    0,
  );
});

/*
 * A Root in full screen scrolls in the page's place, from its top, and the page may be left
 * elsewhere as it ends: the words being read, and so the picture, would go back to the
 * start of the story.
 */
for (const flavor of ["react", "elements"])
  for (const screen of ["full screen", "the window filled"])
    test(`${flavor}: ${screen} begins and ends on the passage being read, its place whole`, async ({
      page,
    }, info) => {
      test.skip(
        flavor === "elements" && info.project.name === "react19",
        "the elements, checked once",
      );
      if (screen === "the window filled")
        await page.addInitScript(() => {
          for (const key of ["fullscreenEnabled", "webkitFullscreenEnabled"])
            Object.defineProperty(Document.prototype, key, {
              get: () => undefined,
            });
        });
      await open(page, flavor, "page");
      const exit = page.locator(".clover-canvas-exit-full-screen");
      const passage = (index: number) =>
        page.locator(".clover-passage").nth(index);
      for (const [index, next] of [
        [3, 4],
        [1, 2],
      ]) {
        await readTo(page, index);
        await shows(page, index);
        await page
          .getByRole("button", { name: "Full screen", exact: true })
          .press("Enter");
        await expect(exit).toBeVisible();
        await expect(passage(index)).toBeInViewport();
        await page.waitForTimeout(600);
        await shows(page, index);
        // It is read on there, and is where it was left once full screen ends.
        await readTo(page, next);
        await shows(page, next);
        await exit.press("Enter");
        await expect(exit).toBeHidden();
        await expect(passage(next)).toBeInViewport();
        await page.waitForTimeout(600);
        await shows(page, next);
      }
    });

test("a place stays whole as a phone is turned", async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 390 });
  await open(page, "react", "page");
  for (const index of [3, 0]) {
    await readTo(page, index);
    await shows(page, index);
    for (const [width, height] of [
      [390, 800],
      [800, 390],
    ]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(400);
      // On whichever passage the words now have in the middle.
      const now = await page
        .locator(".clover-passage")
        .evaluateAll((all) =>
          all.findIndex((each) => each.hasAttribute("data-current")),
        );
      await shows(page, now);
    }
  }
});

test("a story is read with the keyboard alone, and its picture stays in sight", async ({
  page,
}) => {
  await open(page, "react", "page");
  await shows(page, 0);
  const links = page.locator(".clover-passage a");
  for (let index = 0; index < STORY.length; index++) {
    await links.nth(index).focus();
    await readTo(page, index);
    await shows(page, index);
    await expect(links.nth(index)).toBeFocused();
    await expect(page.locator(".clover-canvas-viewport")).toBeInViewport({
      ratio: 0.95,
    });
  }
});

test("held over its words, the picture leaves the passage being read in sight", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await open(page, "react", "page");
  await shows(page, 0);
  for (const index of [1, 2, 3, 4]) {
    await readTo(page, index);
    const { top, covered } = await page.evaluate(
      (index) => ({
        top: document
          .querySelectorAll(".clover-passage")
          [index].getBoundingClientRect().top,
        covered: document
          .querySelector(".clover-canvas-viewport")!
          .getBoundingClientRect().bottom,
      }),
      index,
    );
    expect(covered, "the picture is held at the top").toBeCloseTo(360, 0);
    // About halfway down what is left, and never under the picture.
    expect(top).toBeGreaterThan(covered + 100);
    await shows(page, index);
  }
});

/*
 * A page says how much its picture covers with the passage's `scroll-margin-top`, and what
 * takes the keyboard's focus in one is clear of it too (WCAG 2.4.11): no browser looks at
 * that for a link in it, and Chromium moves nothing for one under the picture. A press, a
 * field's too, moves nothing under the pointer.
 */
for (const flavor of ["react", "elements"])
  test(`${flavor}: a link the keyboard goes back to is clear of the picture over the words`, async ({
    page,
    browserName,
  }, info) => {
    test.skip(
      flavor === "elements" && info.project.name === "react19",
      "the elements, checked once",
    );
    await page.setViewportSize({ width: 390, height: 800 });
    await open(page, flavor, "page");
    await shows(page, 0);
    const links = page.locator(".clover-passage a");
    const under = (at: number) =>
      links
        .nth(at)
        .evaluate(
          (link) =>
            document
              .querySelector(".clover-canvas-viewport")!
              .getBoundingClientRect().bottom -
            link.getBoundingClientRect().top,
        );
    // Safari takes Tab to a link with Option alone.
    const back = browserName === "webkit" ? "Alt+Shift+Tab" : "Shift+Tab";
    await links.nth(4).focus();
    for (const at of [3, 2, 1, 0]) {
      await page.keyboard.press(back);
      await expect(links.nth(at)).toBeFocused();
      await expect.poll(() => under(at)).toBeLessThanOrEqual(1);
      await expect(links.nth(at)).toBeInViewport({ ratio: 1 });
    }

    // Half under the picture, and pressed where it shows: it stays there.
    await links.nth(2).evaluate((link) => {
      const { top, height } = link.getBoundingClientRect();
      const { bottom } = document
        .querySelector(".clover-canvas-viewport")!
        .getBoundingClientRect();
      link.addEventListener("click", (event) => event.preventDefault());
      scrollBy({ top: top + height / 2 - bottom, behavior: "instant" });
    });
    const box = (await links.nth(2).boundingBox())!;
    await page.mouse.click(box.x + 10, box.y + box.height - 3);
    await page.waitForTimeout(100);
    expect((await links.nth(2).boundingBox())!.y).toBeCloseTo(box.y, 0);
  });

test("a fling past several passages goes to the last alone", async ({
  page,
}) => {
  await open(page, "react", "page");
  await shows(page, 0);
  await page.evaluate(() => {
    const seen = ((window as any).__seen = [] as string[]);
    setInterval(() => {
      const at = (window as any).__viewport?.canvasId;
      if (at && seen.at(-1) !== at) seen.push(at);
    }, 16);
  });
  // Past each in turn, and none for as long as the view waits.
  await page.evaluate(async () => {
    for (const passage of document.querySelectorAll(".clover-passage")) {
      passage.scrollIntoView({ block: "center" });
      await new Promise(requestAnimationFrame);
    }
  });
  await shows(page, 4);
  // The second Canvas, passed on the way, was never opened.
  expect(await page.evaluate(() => (window as any).__seen)).toEqual([
    `${BASE}/canvas/1`,
  ]);
});

test("the view glides to a place, and cuts to it where less motion is asked for", async ({
  page,
}) => {
  const widths = async () => {
    await page.evaluate(() => {
      const seen = ((window as any).__widths = [] as number[]);
      const watch = () => {
        const w = Math.round((window as any).__viewport?.region.w ?? 0);
        if (seen.at(-1) !== w) seen.push(w);
        requestAnimationFrame(watch);
      };
      watch();
    });
    await readTo(page, 1);
    await shows(page, 1);
    return page.evaluate(() => (window as any).__widths.length as number);
  };
  await open(page, "react", "page");
  await shows(page, 0);
  expect(await widths(), "sizes on the way").toBeGreaterThan(5);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, "react", "page");
  await shows(page, 0);
  expect(await widths(), "sizes on the way").toBeLessThanOrEqual(2);
});

test("the reader's own move of the picture is left alone until the next passage", async ({
  page,
}) => {
  await open(page, "react", "page");
  await readTo(page, 1);
  await shows(page, 1);
  await page.getByRole("button", { name: "Zoom out" }).click();
  let own = 0;
  await expect(async () => {
    const before = own;
    own = (await view(page))!.w;
    expect(own).toBeGreaterThan(400);
    expect(own, "it has settled").toBe(before);
  }).toPass();
  // A little of the same passage scrolled by is no new place.
  await page.evaluate(() => scrollBy(0, 10));
  await page.waitForTimeout(500);
  expect((await view(page))!.w).toBeCloseTo(own, 0);
  await readTo(page, 2);
  await shows(page, 2);
});

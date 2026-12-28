import { createRequire } from "node:module";

import { type Locator, type Page, expect, test } from "@playwright/test";

import { eased, serveIIIF } from "./fixtures";
import { ELEMENTS_URL } from "./split-reader";

const axePath = createRequire(__filename).resolve("axe-core/axe.min.js");

/*
 * The annotations' numbers on the picture, where the page numbers them
 * (`annotationNumbers`; `Canvas/numbers`): each outside what it numbers however small that
 * is (Mat, 2026-12-21: "the NUMBER circle should never overlap the annotation bounds"), over
 * it where it can be, its squared corner by it (2026-12-22), its popover beside it, and what
 * base.css alone makes of them; and the toggle that hides them. And no number over another:
 * those that would be are one control, which works as a select does (2026-12-21: "if they
 * do, they should compound to a select like interface"; `Canvas/numbers/JoinedNumbers.tsx`).
 */
const MANIFEST = "https://fixtures.test/numbers.json";
const CANVAS = "https://fixtures.test/numbers/canvas/1";
const SERVICE = "https://images.test/iiif/hotspots/1";

const selected = (selector: Record<string, unknown>) => ({
  type: "SpecificResource",
  source: CANVAS,
  selector,
});

type Note = [name: string, target: unknown];

/** One of each way a number stands, in the order they are counted. */
const NOTES: Note[] = [
  ["Large", `${CANVAS}#xywh=300,300,600,300`],
  // Across the corner of the one before.
  ["Across", `${CANVAS}#xywh=700,280,260,120`],
  // Two lines, numbered in their margin, but so near that the second's number is clear of
  // the first only under it.
  ["Thin", `${CANVAS}#xywh=300,700,600,24`],
  ["Under", `${CANVAS}#xywh=400,726,300,20`],
  ["Tiny", `${CANVAS}#xywh=1000,700,8,8`],
  // Too little room over it for a number, where the picture is as tall as the Body.
  ["Edge", `${CANVAS}#xywh=60,50,300,60`],
  ["Point", selected({ type: "PointSelector", x: 1300, y: 300 })],
  // Its topmost corner two thirds of the way along.
  [
    "Shape",
    selected({
      type: "SvgSelector",
      value:
        '<svg><polygon points="1300,600 1500,560 1600,800 1350,840"/></svg>',
    }),
  ],
  // Its number has to lie on Large, whichever side it is on.
  ["Inside", `${CANVAS}#xywh=400,480,200,60`],
  // And in a corner of another, across whose edges a number over it or at its left would lie.
  ["Around", `${CANVAS}#xywh=1650,300,330,260`],
  ["Cornered", `${CANVAS}#xywh=1690,340,100,150`],
];
const indexOf = (name: string) => NOTES.findIndex(([each]) => each === name);

/** Lines as near each other as a page's: at the whole view no number has room. */
const LINES: Note[] = Array.from({ length: 12 }, (_, line) => [
  `Line ${line + 1}`,
  `${CANVAS}#xywh=600,${200 + 42 * line},800,30`,
]);

/** One with a smaller annotation wherever its number could stand. */
const HELD: Note[] = [
  ["Held", `${CANVAS}#xywh=800,400,400,200`],
  ["At its left", `${CANVAS}#xywh=640,400,150,70`],
  ["Over it", `${CANVAS}#xywh=800,290,150,100`],
  ["At its right", `${CANVAS}#xywh=1210,400,150,70`],
  ["Under it", `${CANVAS}#xywh=800,610,150,100`],
];

const pointAt = (x: number, y: number) =>
  selected({ type: "PointSelector", x, y });

/** Points by the picture's edges, and in its corners, and one clear of them all. */
const EDGES: [name: string, target: unknown, pinned: string][] = [
  ["Top left", pointAt(12, 12), "top left"],
  ["Top", pointAt(1000, 12), "top left"],
  ["Top right", pointAt(1988, 12), "top right"],
  ["Middle", pointAt(1000, 500), "bottom left"],
  ["Right", pointAt(1988, 500), "bottom right"],
  ["Bottom left", pointAt(12, 988), "bottom left"],
  ["Bottom right", pointAt(1988, 988), "bottom right"],
];

/** Two on one part of a film, whose numbers never have room, and two more. */
const ON_FILM: Note[] = [
  ["Line 1", `${CANVAS}#xywh=600,300,400,300`],
  ["Line 2", `${CANVAS}#xywh=600,300,400,300`],
  ["Line 3", `${CANVAS}#xywh=600,300,400,300`],
  ["Line 4", `${CANVAS}#xywh=600,300,400,300`],
];
const FILM = {
  id: "https://media.test/film.mp4",
  type: "Video",
  format: "video/mp4",
  width: 2000,
  height: 1000,
  duration: 60,
};

const manifestOf = (notes: Note[], film = false) => ({
  "@context": "http://iiif.io/api/presentation/3/context.json",
  id: MANIFEST,
  type: "Manifest",
  label: { en: ["Numbers"] },
  items: [
    {
      id: CANVAS,
      type: "Canvas",
      width: 2000,
      height: 1000,
      ...(film ? { duration: FILM.duration } : {}),
      items: [
        {
          id: `${CANVAS}/page`,
          type: "AnnotationPage",
          items: [
            {
              id: `${CANVAS}/page/image`,
              type: "Annotation",
              motivation: "painting",
              body: film
                ? FILM
                : {
                    id: `${SERVICE}/full/max/0/default.jpg`,
                    type: "Image",
                    format: "image/jpeg",
                    width: 2000,
                    height: 1000,
                    service: [
                      { id: SERVICE, type: "ImageService3", profile: "level1" },
                    ],
                  },
              target: CANVAS,
            },
          ],
        },
      ],
      annotations: [
        {
          id: `${CANVAS}/notes`,
          type: "AnnotationPage",
          items: notes.map(([value, target], index) => ({
            id: `${CANVAS}/notes/${index + 1}`,
            type: "Annotation",
            motivation: "commenting",
            body: { type: "TextualBody", value, language: "en" },
            target,
          })),
        },
      ],
    },
  ],
});

/** Every IIIF resource from disk, and a Manifest of these. */
async function serve(page: Page, notes = NOTES, film = false) {
  await serveIIIF(page);
  await page.route(MANIFEST, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify(manifestOf(notes, film)),
    }),
  );
}

/**
 * Each number on the picture, and each control some are joined in: the numbers it says it
 * is; which side of its box a number is on; how clear it is of the box of each of its
 * annotations (px; of its band, while that is active), or how far its corner is from its
 * point; and its outline, by its two round ends, which are one circle where it is no wider
 * than tall, and its squared corner.
 */
const marksIn = (page: Page) =>
  page.locator(".clover-canvas-annotation-number").evaluateAll((all) => {
    const hotspots = [
      ...document.querySelectorAll<HTMLElement>(".clover-canvas-annotation"),
    ];
    const body = document
      .querySelector(".clover-canvas-viewport")!
      .getBoundingClientRect();
    return all.map((mark) => {
      const { left, right, top, bottom, width, height } =
        mark.getBoundingClientRect();
      const radius = height / 2;
      const [from, to, middle] = [left + radius, right - radius, top + radius];
      const own = mark.closest<HTMLElement>(".clover-canvas-annotation");
      const says = own ? mark.textContent! : mark.getAttribute("aria-label")!;
      const of = new Set<number>();
      for (const [, first, last = first] of says.matchAll(/(\d+)(?:–(\d+))?/g))
        for (let number = Number(first); number <= Number(last); number += 1)
          of.add(number);
      const boxes = [...of].map((number) => hotspots[number - 1]);
      const at = own?.dataset.shape === "point";
      // The one corner that is not round, and where it is.
      const style = getComputedStyle(mark);
      const corners = {
        "top left": [parseFloat(style.borderTopLeftRadius), left, top],
        "top right": [parseFloat(style.borderTopRightRadius), right, top],
        "bottom right": [
          parseFloat(style.borderBottomRightRadius),
          right,
          bottom,
        ],
        "bottom left": [parseFloat(style.borderBottomLeftRadius), left, bottom],
      };
      const squared = Object.entries(corners).filter(
        ([, [round]]) => round < radius - 1,
      );
      // With no look, none is round: a point's is then the one it is pinned by.
      const pin = own?.dataset.numberPin ?? "bottom left";
      const [, ...corner] =
        at && squared.length > 1
          ? corners[pin as keyof typeof corners]
          : (squared[0]?.[1] ?? [0, from, middle]);
      const clear = boxes.map((each) => {
        const box = each.getBoundingClientRect();
        if (at)
          return -Math.hypot(
            corner[0] - box.x - box.width / 2,
            corner[1] - box.y - box.height / 2,
          );
        return (
          Math.hypot(
            Math.max(box.left - to, 0, from - box.right),
            Math.max(box.top - middle, 0, middle - box.bottom),
          ) -
          radius -
          (each.dataset.active === "true" ? 3 : 0)
        );
      });
      const box = boxes[0].getBoundingClientRect();
      return {
        text: mark.textContent!,
        of: [...of].sort((a, b) => a - b),
        side: at ? "at" : own ? own.dataset.numberAt! : "joined",
        squared: squared.map(([name]) => name).join(", "),
        clear: Math.min(...clear),
        size: Math.min(width, height),
        // How far along its box it starts, for one over it or under it.
        along: (left - box.x) / box.width,
        cut:
          left < body.left ||
          right > body.right ||
          top < body.top ||
          bottom > body.bottom,
        ...{ from, to, middle, radius, corner },
      };
    });
  });

type Mark = Awaited<ReturnType<typeof marksIn>>[number];

/** How far apart the two nearest of them are, by their outlines, squared corners and all. */
const nearest = (marks: Mark[]) => {
  const off = ({ from, to, middle, radius }: Mark, [x, y]: number[]) =>
    Math.hypot(Math.max(0, from - x, x - to), middle - y) - radius;
  return Math.min(
    ...marks.flatMap((one, index) =>
      marks
        .slice(index + 1)
        .map((other) =>
          Math.min(
            Math.hypot(
              Math.max(0, other.from - one.to, one.from - other.to),
              other.middle - one.middle,
            ) -
              one.radius -
              other.radius,
            off(one, other.corner),
            off(other, one.corner),
            Math.hypot(
              one.corner[0] - other.corner[0],
              one.corner[1] - other.corner[1],
            ),
          ),
        ),
    ),
  );
};

/**
 * What is wrong with them, however near or far the view is: nothing, where each number is
 * there once, clear of its own annotation, and no two overlap.
 */
async function faultsIn(page: Page, notes = NOTES) {
  const marks = await marksIn(page);
  const faults: string[] = [];
  const numbers = marks.flatMap(({ of }) => of).sort((a, b) => a - b);
  if (`${numbers}` !== `${notes.map((_, index) => index + 1)}`)
    faults.push(`numbers ${numbers}`);
  for (const { text, side, clear } of marks)
    if (clear <= (side === "at" ? -1 : 0))
      faults.push(`${text} on its own annotation, by ${-clear}`);
  if (nearest(marks) <= 0) faults.push(`two overlap, by ${-nearest(marks)}`);
  return faults;
}

/**
 * Which side of its box each number is on as the view opens. On a phone the picture is as
 * wide as the Body, with room over it, and a number is more of the picture, so the lines
 * under Large are near enough to make a column of it.
 */
const SIDES: Record<string, string> = {
  Large: "over",
  Across: "over",
  Thin: "left",
  Under: "under",
  Tiny: "over",
  Edge: "left",
  Point: "at",
  Shape: "over",
  Inside: "over",
  Around: "over",
  Cornered: "right",
};
const ON_PHONE: Record<string, string> = { Large: "left", Edge: "over" };
/** Its squared corner is the one by its box, or on its point. */
const SQUARED: Record<string, string> = {
  over: "bottom left",
  at: "bottom left",
  left: "top right",
  right: "top left",
  under: "top left",
};
const isPhone = (page: Page) => page.viewportSize()!.width < 600;
const sideOf = (page: Page, name: string) =>
  (isPhone(page) && ON_PHONE[name]) || SIDES[name];

/** Which side each number that stands by itself is on, by its annotation's name. */
const sidesIn = async (page: Page) =>
  Object.fromEntries(
    (await marksIn(page)).flatMap(({ side, of }) =>
      side === "joined" ? [] : [[NOTES[of[0] - 1][0], side]],
    ),
  );
const expectedSides = (page: Page) =>
  Object.fromEntries(NOTES.map(([name]) => [name, sideOf(page, name)]));

async function open(
  page: Page,
  { css = "1", notes = NOTES, scene = "composed" } = {},
) {
  await serve(page, notes);
  await page.goto(`/?scene=${scene}&css=${css}&numbers=1&content=${MANIFEST}`);
  const hotspots = page.locator(".clover-canvas-annotation");
  await expect(hotspots).toHaveCount(notes.length);
  await expect.poll(() => faultsIn(page, notes)).toEqual([]);
  if (notes === NOTES)
    await expect.poll(() => sidesIn(page)).toEqual(expectedSides(page));
  return hotspots;
}

const numbered = (page: Page, index: number) =>
  page.locator(".clover-canvas-annotation").nth(index);
const radio = (page: Page, index: number) =>
  numbered(page, index).locator("> input");

/** Those joined, and the list that one of them opens. */
const joined = (page: Page) =>
  page.locator("button.clover-canvas-annotation-joined-number");
const listOf = (page: Page) =>
  page.getByTestId("clover-canvas-annotation-joined-menu");
const press = (
  page: Page,
  what: Locator,
  position?: { x: number; y: number },
) => (isPhone(page) ? what.tap({ position }) : what.click({ position }));

/** Once the view has come to rest: two reads of it alike, a tenth of a second apart. */
async function settled(page: Page) {
  let last = "";
  await expect
    .poll(
      async () => {
        const box = await numbered(page, 0).boundingBox();
        if (!box) return false;
        const now = `${box.x} ${box.y} ${box.width}`;
        const still = now === last;
        last = now;
        return still;
      },
      { intervals: [100] },
    )
    .toBe(true);
}

test.describe("Annotation numbers", () => {
  test("are only where the page asks for them, and only there is their code loaded", async ({
    page,
  }) => {
    const loaded: string[] = [];
    page.on("request", (request) => {
      if (/\/Canvas\/numbers\//.test(request.url())) loaded.push(request.url());
    });
    await serve(page, NOTES);
    await page.goto(`/?scene=composed&content=${MANIFEST}`);
    const hotspots = page.locator(".clover-canvas-annotation");
    await expect(hotspots).toHaveCount(NOTES.length);
    await press(page, page.getByRole("button", { name: "Annotations" }));
    const menu = page.getByTestId("clover-canvas-annotation-menu");
    await expect(menu.getByRole("radio")).toHaveCount(NOTES.length);
    await expect(menu.locator(".clover-annotations-number")).toHaveCount(0);
    await expect(
      menu.getByRole("checkbox", { name: "Hide numbers" }),
    ).toHaveCount(0);
    await expect(
      page.locator(".clover-canvas-annotation-number, [data-number]"),
    ).toHaveCount(0);
    expect(loaded).toEqual([]);
  });

  test("stand outside what they number however small it is, clear of each other, and at a point", async ({
    page,
  }) => {
    await open(page);
    const marks = await marksIn(page);
    for (const { text, side, squared, clear, size, cut } of marks) {
      // The gap, `2xs`, less what the box is set to a whole pixel by; a point's, on it.
      expect(clear, text).toBeGreaterThan(side === "at" ? -1 : 2.5);
      // Its square corner by what it numbers, as a comment's is.
      expect(squared, text).toBe(SQUARED[side]);
      // As large as a target must be (WCAG 2.5.8), and all of it in sight.
      expect(size, text).toBeGreaterThanOrEqual(24);
      expect(cut, text).toBe(false);
    }
    // As far from each other as from their boxes.
    expect(nearest(marks)).toBeGreaterThan(2.5);
    // By the shape's own corner, never its box's empty one.
    const shape = marks.find(({ of }) => of[0] === indexOf("Shape") + 1)!;
    expect(shape.along).toBeCloseTo(2 / 3, 1);
  });

  for (const [index, [name]] of NOTES.entries())
    test(`are picked by a press on the number, clear of the box, the popover beside it: ${name}`, async ({
      page,
    }) => {
      await open(page);
      const number = numbered(page, index).locator(
        "> .clover-canvas-annotation-number",
      );
      const box = (await number.boundingBox())!;
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await expect(radio(page, index)).toBeChecked();
      // Off the picture, where the view brings another under it as it goes to this one.
      await page.mouse.move(1, 1);
      await expect(
        numbered(page, index).locator("> .clover-tip"),
      ).toBeVisible();
      // Once the view has come to rest on it.
      await settled(page);
      // Its popover, less the clear border that is its gap: about as near its number as that
      // is to its box, and all in the Body, `xs` from its edge. Level with a number over its
      // box, under it or on a point; over the box, by a number at one of its sides.
      const { across, down, inside } = await numbered(page, index).evaluate(
        (each) => {
          const tip = each.querySelector(":scope > .clover-tip")!;
          const gap = parseFloat(getComputedStyle(tip).borderTopWidth);
          const { left, right, top, bottom } = tip.getBoundingClientRect();
          const mark = each
            .querySelector(".clover-canvas-annotation-number")!
            .getBoundingClientRect();
          const body = document
            .querySelector(".clover-canvas-viewport")!
            .getBoundingClientRect();
          return {
            across: Math.max(left + gap - mark.right, mark.left - right + gap),
            down: Math.max(top + gap - mark.bottom, mark.top - bottom + gap),
            inside: Math.min(
              left + gap - body.left,
              body.right - right + gap,
              top + gap - body.top,
              body.bottom - bottom + gap,
            ),
          };
        },
      );
      const away = Math.hypot(Math.max(0, across), Math.max(0, down));
      expect(away).toBeGreaterThan(2.5);
      expect(away).toBeLessThan(8);
      if (!/left|right/.test(sideOf(page, name)))
        expect(down).toBeLessThan(-20);
      expect(inside).toBeGreaterThan(5);
      // Each still clear of its own box, the one picked of its band, on the side it was.
      expect(await faultsIn(page)).toEqual([]);
      for (const [each, side] of Object.entries(await sidesIn(page)))
        expect(side, each).toBe(sideOf(page, each));
    });

  /*
   * A point's own is up from it and to its right, where a Body's edge would cut it off: a
   * lone film's view cannot be moved to show the rest. So it turns about the point.
   */
  test("at a point by the Body's edge, turn about it to where they show whole", async ({
    page,
  }) => {
    // The Body's shape is the picture's, so every edge of the one is the other's.
    await page.setViewportSize({ width: 880, height: 720 });
    const notes = EDGES.map(([name, target]): Note => [name, target]);
    await open(page, { notes });
    const marks = await marksIn(page);
    expect(marks.map(({ squared }) => squared)).toEqual(
      EDGES.map(([, , pinned]) => pinned),
    );
    for (const [index, { text, clear, cut }] of marks.entries()) {
      expect(cut, text).toBe(false);
      expect(clear, text).toBeGreaterThan(-1);
      // Its popover is beside it still, never over it or its point, and in the Body.
      await radio(page, index).focus();
      await page.mouse.move(1, 1);
      const tip = numbered(page, index).locator("> .clover-tip");
      await expect(tip).toBeVisible();
      const { across, inside } = await numbered(page, index).evaluate(
        (each) => {
          const tip = each.querySelector(":scope > .clover-tip")!;
          const gap = parseFloat(getComputedStyle(tip).borderTopWidth);
          const { left, right, top, bottom } = tip.getBoundingClientRect();
          const mark = each
            .querySelector(".clover-canvas-annotation-number")!
            .getBoundingClientRect();
          const body = document
            .querySelector(".clover-canvas-viewport")!
            .getBoundingClientRect();
          return {
            across: Math.max(left + gap - mark.right, mark.left - right + gap),
            inside: Math.min(
              left + gap - body.left,
              body.right - right + gap,
              top + gap - body.top,
              body.bottom - bottom + gap,
            ),
          };
        },
      );
      expect(across, text).toBeGreaterThan(2.5);
      expect(across, text).toBeLessThan(8);
      expect(inside, text).toBeGreaterThan(5);
    }
  });

  test("at a point reached by Tab, are brought clear of the controls over them (WCAG 2.4.11)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 880, height: 720 });
    // Its own box, but not its number, is clear of the last control, over the picture's end.
    await open(page, { notes: [["Under", pointAt(1920, 135)]] });
    const over = () =>
      page.evaluate(() => {
        const mark = document
          .querySelector(".clover-canvas-annotation-number")!
          .getBoundingClientRect();
        return [
          ...document.querySelectorAll(".clover-canvas-controls > *"),
        ].filter((control) => {
          const { left, right, top, bottom } = control.getBoundingClientRect();
          return (
            right > mark.left &&
            left < mark.right &&
            bottom > mark.top + 1 &&
            top < mark.bottom
          );
        }).length;
      });
    await page.getByTestId("clover-canvas-viewport").focus();
    await settled(page);
    await expect.poll(over).toBe(1);
    await page.keyboard.press("Tab");
    await expect(radio(page, 0)).toBeFocused();
    await expect.poll(over).toBe(0);
  });

  test("are part of their hotspot, as is the room between them and its box", async ({
    page,
  }) => {
    await open(page);
    for (const name of ["Large", "Thin", "Under", "Tiny", "Cornered"]) {
      const missed = await numbered(page, indexOf(name)).evaluate((each) => {
        const box = each.getBoundingClientRect();
        const number = each
          .querySelector(".clover-canvas-annotation-number")!
          .getBoundingClientRect();
        const [x, y] = [
          number.x + number.width / 2,
          number.y + number.height / 2,
        ];
        // From the middle of the number straight to the box's nearest edge, and into it.
        const across = Math.max(box.left - x, 0) || Math.min(box.right - x, 0);
        const down = Math.max(box.top - y, 0) || Math.min(box.bottom - y, 0);
        const beside = /left|right/.test(each.dataset.numberAt!);
        const length = beside ? across : down;
        const missed: number[] = [];
        for (let on = 0; on <= Math.abs(length) + 1; on += 1) {
          const by = on * Math.sign(length);
          if (
            document
              .elementFromPoint(beside ? x + by : x, beside ? y : y + by)
              ?.closest(".clover-canvas-annotation") !== each
          )
            missed.push(on);
        }
        return missed;
      });
      expect(missed, name).toEqual([]);
    }
  });

  test("go under another's box while that one is active", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "too near each other there: they are joined");
    await open(page, { notes: HELD });
    const held = numbered(page, 0);
    await expect(held).toHaveCSS("clip-path", "none");
    // The one its number lies on.
    await radio(page, 1).focus();
    await expect(numbered(page, 1)).toHaveAttribute("data-active", "true");
    await expect(held).toHaveCSS("clip-path", /^polygon\(evenodd/);
  });

  test("take their own press where they lie on a smaller annotation, whose outline never crosses them", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "too near each other there: they are joined");
    await open(page, { notes: HELD });
    await expect(joined(page)).toHaveCount(0);
    const [held, beneath] = [numbered(page, 0), numbered(page, 1)];
    const found = await held.evaluate((each) => {
      const spot = (x: number, y: number) =>
        document
          .elementFromPoint(x, y)
          ?.closest(".clover-canvas-annotation")
          ?.querySelector("input")
          ?.getAttribute("aria-label");
      const middle = (element: Element) => {
        const { x, y, width, height } = element.getBoundingClientRect();
        return [x + width / 2, y + height / 2] as const;
      };
      const number = each.querySelector(".clover-canvas-annotation-number")!;
      const { height } = number.getBoundingClientRect();
      const [x, y] = middle(number);
      const [, other] = document.querySelectorAll(".clover-canvas-annotation");
      const on = other.getBoundingClientRect();
      const across = new Set<string | null | undefined>();
      // All over the circle, but for its very edge.
      for (let right = -1; right <= 1; right += 0.125)
        for (let down = -1; down <= 1; down += 0.125)
          if (Math.hypot(right, down) <= 0.9)
            across.add(spot(x + (right * height) / 2, y + (down * height) / 2));
      return {
        lies: x > on.left && x < on.right && y > on.top && y < on.bottom,
        across: [...across],
        beneath: spot(...middle(other)),
      };
    });
    expect(found).toEqual({
      lies: true,
      across: ["1 Held"],
      // Which is still within reach itself.
      beneath: "2 At its left",
    });
    await held.locator("> .clover-canvas-annotation-number").click();
    await expect(radio(page, 0)).toBeChecked();
    await expect(beneath.locator("> input")).not.toBeChecked();
  });

  test("are placed again as the Body, or their size, changes", async ({
    page,
  }) => {
    await open(page);
    const edge = async () => (await sidesIn(page)).Edge;
    // As tall as its picture, the Body leaves 22px over it: under a number and its gap.
    await page.setViewportSize({ width: 1280, height: 720 });
    await expect.poll(edge).toBe("left");
    const size = (value: string) =>
      page.evaluate(
        (value) =>
          document.documentElement.style.setProperty(
            "--clover-annotation-number-size",
            value,
          ),
        value,
      );
    await size("16px");
    await expect.poll(edge).toBe("over");
    await size("");
    await expect.poll(edge).toBe("left");
    // As wide as its picture, it has room over it.
    await page.setViewportSize({ width: 700, height: 900 });
    await expect.poll(edge).toBe("over");
    await page.setViewportSize({ width: 1280, height: 720 });
    await expect.poll(edge).toBe("left");
  });

  for (const template of ["Default", "Document", "Gallery"])
    test(`are in the ${template} template, on the picture and in its list`, async ({
      page,
    }) => {
      await serve(page, NOTES);
      const scene = template === "Default" ? "viewer" : template.toLowerCase();
      await page.goto(`/?scene=${scene}&numbers=1&content=${MANIFEST}`);
      if (template === "Gallery")
        await page.getByRole("option").first().click();
      if (template === "Document") {
        // Its annotations show in its full viewer, which a zoom opens once its page is up.
        await page
          .locator(".clover-template-document-sheet[data-active]")
          .waitFor();
        const live = page.locator(".clover-template-document-live");
        await expect(live.locator(".clover-canvas")).toHaveAttribute(
          "data-status",
          "ready",
        );
        await live.locator(".clover-canvas-viewport").focus();
        await page.keyboard.press("+");
      }
      await expect(page.locator(".clover-canvas-annotation")).toHaveCount(
        NOTES.length,
      );
      await expect.poll(() => faultsIn(page)).toEqual([]);
      // The Panel's section, under its heading, or in Document opened from its toolbar.
      const section =
        template === "Document"
          ? page.locator(".clover-template-document-toolbar")
          : page.getByRole("heading", { name: "Annotations" });
      if (isPhone(page) && template !== "Document")
        await press(
          page,
          page.getByRole("button", { name: "More information" }),
        );
      await press(page, section.getByRole("button", { name: "Annotations" }));
      await expect(
        page.locator(".clover-annotations .clover-annotations-number"),
      ).toHaveText(NOTES.map((_, index) => `${index + 1}`));
    });

  test("are numbered as web components too, on the picture and in the list", async ({
    page,
  }) => {
    await openElements(page);
    await expect(page.locator(".clover-annotations-number")).toHaveText(
      NOTES.map((_, index) => `${index + 1}`),
    );
    // Its styles came with it: outside its box, and filled as a control is.
    await expect.poll(() => faultsIn(page)).toEqual([]);
    await expect(
      page.locator(".clover-canvas-annotation-number").first(),
    ).toHaveCSS("background-color", "rgb(26, 29, 30)");
  });

  for (const css of ["base", "spacing"])
    test(`with ${css}.css and no look, are outside too, and leave the browser's radio in sight`, async ({
      page,
    }) => {
      const hotspots = await open(page, { css });
      // The words never sit on the picture (WCAG 1.4.3).
      for (const number of await hotspots
        .locator(".clover-canvas-annotation-number")
        .all())
        await expect(number).not.toHaveCSS(
          "background-color",
          "rgba(0, 0, 0, 0)",
        );
      await expect(radio(page, 0)).toHaveCSS("opacity", "1");
    });
});

/** The same as web components: a Body and the list, in a Root. */
async function openElements(page: Page, notes = NOTES) {
  await serve(page, notes);
  await page.goto(ELEMENTS_URL);
  await page.evaluate((manifest) => {
    document.querySelector("main")!.innerHTML =
      `<clover-root annotation-numbers iiif-content="${manifest}">` +
      `<clover-body style="height: 60vh"></clover-body>` +
      `<clover-annotations></clover-annotations></clover-root>`;
  }, MANIFEST);
  await expect(page.locator(".clover-canvas-annotation")).toHaveCount(
    notes.length,
  );
  await expect.poll(() => faultsIn(page, notes)).toEqual([]);
}

/** What axe finds that is serious or critical, by its rule. */
async function violations(page: Page) {
  await page.addScriptTag({ path: axePath });
  await eased(page);
  return page.evaluate(async () => {
    const { violations } = await (window as any).axe.run(document, {
      resultTypes: ["violations"],
    });
    return violations
      .filter(({ impact }: any) => /serious|critical/.test(impact))
      .map(({ id, nodes }: any) => [
        id,
        ...nodes.map(({ target }: any) => target.join(" ")).slice(0, 5),
      ]);
  });
}

/*
 * Beside each eye that hides the annotations, one that hides their numbers alone (Mat,
 * 2026-12-22: "it should be wherever the hide annotations are also toggleable").
 */
test.describe("The toggle of the annotation numbers", () => {
  const menuOf = (page: Page) =>
    page.getByTestId("clover-canvas-annotation-menu");
  const marks = (page: Page) =>
    page.locator(".clover-canvas-annotation-number");

  /** Worked from the keyboard, and still in focus after. */
  async function toggle(page: Page, where: Locator, hidden: boolean) {
    const box = where.getByRole("checkbox", { name: "Hide numbers" });
    await expect(box).toBeChecked({ checked: !hidden });
    await box.focus();
    await page.keyboard.press("Space");
    await expect(box).toBeChecked({ checked: hidden });
    await expect(box).toBeFocused();
  }

  test("is before the eye in the list and in the Canvas's menu, one choice for both", async ({
    page,
  }) => {
    await openElements(page);
    const list = page.locator(".clover-annotations");
    const menu = menuOf(page);
    const numbersIn = (where: Locator) =>
      where.locator(".clover-annotations-number");
    const all = NOTES.map((_, index) => `${index + 1}`);
    // In focus, or pointed at, it shows what it hides, as the eye beside it does.
    const last = numbersIn(list).last();
    const quiet = await last.evaluate((each) => getComputedStyle(each).color);
    const box = list.getByRole("checkbox", { name: "Hide numbers" });
    await page.keyboard.press("Tab");
    await box.focus();
    await expect(last).not.toHaveCSS("color", quiet);
    await box.blur();
    await expect(last).toHaveCSS("color", quiet);

    for (const where of [list, menu]) {
      if (where === menu)
        await press(page, page.getByRole("button", { name: "Annotations" }));
      await expect(numbersIn(where)).toHaveText(all);
      const toggles = where.locator(".clover-hide");
      await expect(toggles).toHaveCount(2);
      await expect(toggles.first().getByRole("checkbox")).toHaveAccessibleName(
        "Hide numbers",
      );
      // Each as large as a target must be, clear of the other (WCAG 2.5.8).
      const [numbers, eye] = await toggles.evaluateAll((both) =>
        both.map((each) => {
          const { left, right, width, height } = each.getBoundingClientRect();
          return { left, right, size: Math.min(width, height) };
        }),
      );
      expect(numbers.size).toBeGreaterThanOrEqual(24);
      expect(eye.size).toBeGreaterThanOrEqual(24);
      expect(eye.left).toBeGreaterThanOrEqual(numbers.right);
    }
    expect(await violations(page)).toEqual([]);

    // Hidden from the one, they are from the other and from the picture, and no more is.
    await toggle(page, menu, true);
    for (const where of [list, menu]) {
      await expect(numbersIn(where)).toHaveCount(0);
      await expect(
        where.getByRole("radio", { name: "Large", exact: true }),
      ).toHaveCount(1);
    }
    await expect(marks(page)).toHaveCount(0);
    const hotspots = page.locator(".clover-canvas-annotation");
    await expect(hotspots).toHaveCount(NOTES.length);
    await expect(hotspots.first().getByRole("radio")).toHaveAccessibleName(
      "Large",
    );
    // A point has its round mark back.
    await expect(page.locator(".clover-canvas-annotation-point")).toBeVisible();
    expect(await violations(page)).toEqual([]);

    // And back, from the other. Escape puts its popover away, and then the menu.
    await expect(async () => {
      await page.keyboard.press("Escape");
      await expect(menu).toHaveCount(0, { timeout: 500 });
    }).toPass();
    await toggle(page, list, false);
    await expect(numbersIn(list)).toHaveText(all);
    await expect(marks(page)).toHaveText(all);
    await expect.poll(() => faultsIn(page)).toEqual([]);
  });

  test("hides them on a Canvas alone too, by its menu", async ({ page }) => {
    await open(page, { scene: "canvas" });
    await press(page, page.getByRole("button", { name: "Annotations" }));
    await toggle(page, menuOf(page), true);
    await expect(marks(page)).toHaveCount(0);
    await expect(page.locator(".clover-canvas-annotation")).toHaveCount(
      NOTES.length,
    );
    await toggle(page, menuOf(page), false);
    await expect.poll(() => faultsIn(page)).toEqual([]);
  });
});

test.describe("Annotation numbers that would overlap", () => {
  /** How many lines' numbers one takes in, as the view opens. */
  const each = (page: Page) => (isPhone(page) ? 4 : 2);
  const labels = (page: Page) =>
    Array.from(
      { length: LINES.length / each(page) },
      (_, index) => `${index * each(page) + 1}–${(index + 1) * each(page)}`,
    );
  const entry = (number: number) => new RegExp(`^${number}\\s*Line ${number}$`);

  test("are one control, and part as the view zooms in, none ever over another", async ({
    page,
  }) => {
    await open(page, { notes: LINES });
    const toolbar = page.getByRole("toolbar", { name: "Annotations" });
    await expect(toolbar.getByRole("button")).toHaveText(labels(page));
    for (const [index, label] of labels(page).entries())
      await expect(joined(page).nth(index)).toHaveAccessibleName(
        `${label} Annotations`,
      );
    const marks = await marksIn(page);
    expect(nearest(marks)).toBeGreaterThan(2.5);
    for (const { text, clear, size, cut } of marks) {
      expect(clear, text).toBeGreaterThan(2.5);
      expect(size, text).toBeGreaterThanOrEqual(24);
      expect(cut, text).toBe(false);
    }
    // Zoomed in by its own keys, from the focus on one: they part under it.
    await joined(page).first().focus();
    for (let presses = 0; presses < 8; presses += 1) {
      if (!(await joined(page).count())) break;
      await page.keyboard.press("+");
      await settled(page);
      expect(await faultsIn(page, LINES)).toEqual([]);
    }
    await expect(joined(page)).toHaveCount(0);
    await expect(page.locator(".clover-canvas-annotation-number")).toHaveText(
      LINES.map((_, index) => `${index + 1}`),
    );
    // Gone from under the focus, it left that to the view (WCAG 2.4.3).
    await expect(page.locator(".clover-canvas-viewport")).toBeFocused();
    await page.keyboard.press("0");
    await expect(joined(page)).toHaveText(labels(page));
    expect(await faultsIn(page, LINES)).toEqual([]);
  });

  test("are worked by the keyboard as a select is (WCAG 2.1.1)", async ({
    page,
  }) => {
    await open(page, { notes: LINES });
    const control = joined(page).nth(1);
    const entries = listOf(page).getByRole("radio");
    // The second in its list, from the first of the picture's.
    const second = each(page) + 1;
    // One stop, after the hotspots, and the arrows from one to the next.
    await radio(page, LINES.length - 1).focus();
    await page.keyboard.press("Tab");
    await expect(joined(page).first()).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(control).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(entries).toHaveCount(each(page));
    await expect(entries.first()).toBeFocused();
    // An arrow points at the next on the picture, and the view stays as it is.
    const before = await numbered(page, 0).boundingBox();
    await page.keyboard.press("ArrowDown");
    await expect(entries.nth(1)).toBeFocused();
    await expect(numbered(page, second)).toHaveAttribute("data-active", "true");
    await expect(control).toHaveText(`${second + 1}`);
    expect(await numbered(page, 0).boundingBox()).toEqual(before);
    await page.keyboard.press("Escape");
    await expect(listOf(page)).toHaveCount(0);
    await expect(control).toBeFocused();
    // Tab goes on past it, and closes it; Shift+Tab comes back. On to a button put after
    // the Canvas, as Firefox keeps the focus on the last stop of a page.
    await page.evaluate(() => {
      const after = document.createElement("button");
      after.textContent = "After";
      document.body.append(after);
    });
    await page.keyboard.press("Space");
    await expect(entries.first()).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(listOf(page)).toHaveCount(0);
    await expect(page.getByRole("button", { name: "After" })).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(control).toBeFocused();
    // Enter picks: the view goes there, and the focus to its hotspot.
    await page.keyboard.press("Enter");
    await expect(entries.first()).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(entries.nth(1)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(radio(page, second)).toBeChecked();
    await expect(radio(page, second)).toBeFocused();
    await expect(listOf(page)).toHaveCount(0);
    await settled(page);
    expect(await faultsIn(page, LINES)).toEqual([]);
  });

  test("list theirs on a press, and a press there picks one", async ({
    page,
  }) => {
    await open(page, { notes: LINES });
    const control = joined(page).first();
    await press(page, control);
    const entries = listOf(page).locator("label");
    await expect(entries).toHaveText(
      Array.from({ length: each(page) }, (_, index) => entry(index + 1)),
    );
    await expect(control).toHaveAttribute("aria-expanded", "true");
    // Its popover stays away meanwhile: the list says what it would.
    await expect(numbered(page, 0)).toHaveAttribute("data-active", "true");
    await expect(numbered(page, 0).locator("> .clover-tip")).toBeHidden();
    await press(page, control);
    await expect(listOf(page)).toHaveCount(0);
    // A press elsewhere closes it too, and nothing on the picture is pointed at any more.
    await press(page, control);
    await expect(entries.first().getByRole("radio")).toBeFocused();
    await press(page, page.locator("body"), { x: 4, y: 4 });
    await expect(listOf(page)).toHaveCount(0);
    await expect(
      page.locator('.clover-canvas-annotation[data-active="true"]'),
    ).toHaveCount(0);
    await expect(control).toHaveText(labels(page)[0]);
    await press(page, control);
    await press(page, entries.nth(1));
    await expect(radio(page, 1)).toBeChecked();
    await expect(radio(page, 1)).toBeFocused();
    await expect(listOf(page)).toHaveCount(0);
    await settled(page);
    // Its popover, and not that of one the list lay over, where the pointer still is.
    await expect(numbered(page, 1).locator("> .clover-tip")).toBeVisible();
    await expect(
      page.locator('.clover-canvas-annotation[data-active="true"]'),
    ).toHaveCount(1);
    expect(await faultsIn(page, LINES)).toEqual([]);
  });

  for (const height of [undefined, 420])
    test(`list theirs within ${height ? "a short" : "the"} Body, clear of its controls (WCAG 2.4.11)`, async ({
      page,
    }) => {
      if (height)
        await page.setViewportSize({ ...page.viewportSize()!, height });
      await open(page, { notes: LINES });
      for (const control of await joined(page).all()) {
        await press(page, control);
        const entries = listOf(page).getByRole("radio");
        await expect(entries.first()).toBeFocused();
        // Each is brought into sight as the arrows reach it.
        for (let index = 0; index < (await entries.count()); index += 1) {
          if (index) await page.keyboard.press("ArrowDown");
          await expect(entries.nth(index)).toBeFocused();
          expect(
            await entries.nth(index).evaluate((radio) => {
              const menu = radio.closest(
                '[role="group"], fieldset',
              )!.parentElement!;
              const list = menu.getBoundingClientRect();
              const row = radio.closest("label")!.getBoundingClientRect();
              const figure = menu.closest(".clover-canvas")!;
              const body = figure.getBoundingClientRect();
              const inside = (one: DOMRect, other: DOMRect) =>
                one.left >= other.left - 1 &&
                one.right <= other.right + 1 &&
                one.top >= other.top - 1 &&
                one.bottom <= other.bottom + 1;
              const under = [
                ...figure.querySelectorAll(".clover-canvas-controls button"),
              ].filter((button) => {
                const { left, right, top, bottom } =
                  button.getBoundingClientRect();
                return (
                  right > list.left &&
                  left < list.right &&
                  bottom > list.top &&
                  top < list.bottom
                );
              });
              return {
                list: inside(list, body),
                row: inside(row, list),
                under: under.length,
              };
            }),
          ).toEqual({ list: true, row: true, under: 0 });
        }
        await page.keyboard.press("Escape");
        await expect(listOf(page)).toHaveCount(0);
      }
    });

  /*
   * Among Document's pages a press opens the page in the full viewer, and Up, Down, Home
   * and End turn it: neither where the press or the key is theirs, as on a hotspot.
   */
  test("work among Document's pages, whose own presses and keys leave them theirs (WCAG 2.1.1)", async ({
    page,
  }) => {
    await serve(page, LINES);
    await page.goto(
      `/?scene=document&annotations=1&numbers=1&content=${MANIFEST}`,
    );
    await expect(page.locator(".clover-canvas-annotation")).toHaveCount(
      LINES.length,
    );
    await expect.poll(() => faultsIn(page, LINES)).toEqual([]);
    const controls = await joined(page).count();
    expect(controls).toBeGreaterThan(1);
    await joined(page).first().focus();
    for (const [key, at] of [
      ["ArrowDown", 1],
      ["End", controls - 1],
      ["ArrowUp", controls - 2],
      ["Home", 0],
    ] as const) {
      await page.keyboard.press(key);
      await expect(joined(page).nth(at), key).toBeFocused();
    }

    await press(page, joined(page).first());
    const entry = listOf(page).locator("label").nth(1);
    await expect(entry).toBeVisible();
    await press(page, entry);
    await expect(radio(page, 1)).toBeChecked();
    await expect(radio(page, 1)).toBeFocused();
    await settled(page);
    await expect(radio(page, 1)).toBeChecked();
    expect(await faultsIn(page, LINES)).toEqual([]);
  });

  /*
   * A phone held sideways leaves a Body so short that a recording's controls take most of
   * it: a list may lie over those, as the Canvas's own menus may there (WCAG 1.4.10).
   */
  for (const height of [420, 370])
    test(`list theirs over a recording in a Body ${0.6 * height}px tall`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 740, height });
      await serve(page, ON_FILM, true);
      await page.goto(`/?scene=composed&numbers=1&content=${MANIFEST}`);
      await expect(page.locator(".clover-canvas-annotation")).toHaveCount(
        ON_FILM.length,
      );
      await expect(joined(page)).toHaveText("1–4");
      // A list closes as the view moves from under it.
      await settled(page);
      await joined(page).focus();
      await page.keyboard.press("Enter");
      const entries = listOf(page).getByRole("radio");
      await expect(entries.first()).toBeFocused();
      // Over the playback controls, which would leave it one at a time. Polled: a row keeps
      // room for its picture until it finds this film has none to give.
      await expect
        .poll(() =>
          listOf(page)
            .locator("label")
            .evaluateAll((rows) => {
              const menu = rows[0]
                .closest(".clover-canvas-menu")!
                .getBoundingClientRect();
              return rows.filter(
                (row) => row.getBoundingClientRect().bottom <= menu.bottom + 1,
              ).length;
            }),
        )
        .toBeGreaterThan(1);
      for (let index = 0; index < ON_FILM.length; index += 1) {
        if (index) await page.keyboard.press("ArrowDown");
        await expect(entries.nth(index)).toBeFocused();
        // Each whole in sight as it is reached, by what is over the middle of its row too.
        expect(
          await entries.nth(index).evaluate((radio) => {
            const row = radio.closest("label")!.getBoundingClientRect();
            const menu = radio
              .closest(".clover-canvas-menu")!
              .getBoundingClientRect();
            const body = radio
              .closest(".clover-canvas")!
              .getBoundingClientRect();
            const at = document.elementFromPoint(
              row.x + row.width / 2,
              row.y + row.height / 2,
            );
            return {
              row: row.top >= menu.top - 1 && row.bottom <= menu.bottom + 1,
              list: menu.top >= body.top && menu.bottom <= body.bottom,
              over: at?.closest("label") === radio.closest("label"),
            };
          }),
          `${index + 1}`,
        ).toEqual({ row: true, list: true, over: true });
      }
    });

  test("work as web components too", async ({ page }) => {
    await openElements(page, LINES);
    await expect(joined(page)).toHaveText(labels(page));
    // Its styles came with it, and its list's.
    await expect(joined(page).first()).toHaveCSS(
      "background-color",
      "rgb(26, 29, 30)",
    );
    await press(page, joined(page).first());
    await expect(listOf(page).getByRole("radio").first()).toBeFocused();
    await expect(listOf(page)).not.toHaveCSS(
      "background-color",
      "rgba(0, 0, 0, 0)",
    );
    await page.keyboard.press("ArrowDown");
    await expect(numbered(page, 1)).toHaveAttribute("data-active", "true");
    await page.keyboard.press("Enter");
    await expect(radio(page, 1)).toBeChecked();
    await expect(radio(page, 1)).toBeFocused();
    await settled(page);
    expect(await faultsIn(page, LINES)).toEqual([]);
  });

  for (const css of ["base", "spacing"])
    test(`with ${css}.css and no look, are one control too, and list theirs`, async ({
      page,
    }) => {
      await open(page, { css, notes: LINES });
      const control = joined(page).first();
      await expect(control).not.toHaveCSS(
        "background-color",
        "rgba(0, 0, 0, 0)",
      );
      await press(page, control);
      await expect(listOf(page).getByRole("radio").first()).toBeFocused();
      await expect(listOf(page)).not.toHaveCSS(
        "background-color",
        "rgba(0, 0, 0, 0)",
      );
      await page.keyboard.press("Escape");
      await expect(control).toBeFocused();
    });

  test("have no serious or critical violations, their list open or not", async ({
    page,
  }) => {
    await open(page, { notes: LINES });
    expect(await violations(page)).toEqual([]);
    await press(page, joined(page).first());
    await expect(listOf(page).getByRole("radio").first()).toBeFocused();
    expect(await violations(page)).toEqual([]);
  });
});

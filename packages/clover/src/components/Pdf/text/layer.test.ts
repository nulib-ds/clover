import {
  fitRuns,
  joins,
  layRuns,
  nearestTo,
  readLayer,
  scaleOf,
  sheetOf,
  spaceRuns,
  type Layer,
  type Point,
  type Run,
} from "./layer";
import { CARD, kept, made } from "./testing/pdf";
import type { OpenPdf } from "../engine";

/** A run of words from `x` to `to`, on a line `y` down the page, `size` high. */
const run = (text: string, x: number, to: number, y = 0, size = 10): Run => {
  const element = document.createElement("span");
  element.setAttribute("role", "presentation");
  element.textContent = text;
  // Along the middle of its letters, which is higher on the line the larger they are.
  y -= 0.3 * size;
  return { element, text, size, from: [x, y], to: [to, y] };
};

/** One on a line that goes 3 down for each 4 along, `off` under it. */
const sloped = (text: string, x: number, to: number, off = 0): Run => {
  const at = (x: number): Point => [0.8 * x - 0.6 * off, 0.6 * x + 0.8 * off];
  return { ...run(text, 0, 0), from: at(x), to: at(to) };
};

/** A page of a PDF, a kept one by its name, ready to read: its words, until `gone` is aborted. */
const pageOf = async (pdf: string | OpenPdf, number = 1) => {
  const doc = typeof pdf === "string" ? await kept(pdf) : pdf;
  const page = await doc.pdf.getPage(number);
  return (gone = new AbortController()) => readLayer(doc, page, gone.signal);
};

describe("a page's text layer", () => {
  it("has each run of its words where its glyphs are, in the order they are painted", async () => {
    const read = await pageOf("untagged", 2);
    const { element, runs } = await read();
    expect(runs.map(({ text }) => text)).toEqual([
      "The second page",
      "A link on the first page comes here.",
    ]);
    const [title, line] = runs;
    expect(element).toContainElement(title.element);
    // From the page's left margin, along a line, and the next under it.
    expect(title.from[0]).toBeCloseTo(40);
    expect(title.to[0]).toBeGreaterThan(title.from[0]);
    expect(title.to[1]).toBe(title.from[1]);
    expect(line.from[1]).toBeGreaterThan(title.from[1]);
  });

  it("has a letter's point after the letter, where a PDF has the two in one glyph", async () => {
    // "Peace" in Hebrew, painted from the left, so its first letter is last.
    const read = await pageOf(await made([["P", "~}|{"]]));
    const { runs } = await read();
    expect(runs.map(({ text }) => text)).toEqual(["ש\u05c1לום"]);
  });

  it("has words painted twice in one place once, and no more of them to lay", async () => {
    // The same again a hair to the right, for a bolder look.
    const under = { text: "Bold", gap: 0.4 - 4 * 11 * 0.6 };
    const read = await pageOf(await made([["P", under, { text: "Bold" }]]));
    const { element, runs, lies } = await read();
    expect(runs.map(({ text }) => text)).toEqual(["Bold"]);
    expect([...lies.keys()]).toEqual([runs[0].element]);
    expect(element).toContainElement(runs[0].element);
  });

  it("measures from the corner of the page's own box, where a PDF starts it elsewhere", async () => {
    const read = await pageOf(await made([["P", "Words"]], { cut: true }));
    const { runs, lies } = await read();
    const [{ element: one, from, size }] = runs;
    const [x, y] = lies.get(one)!.at;
    expect(from[0]).toBeCloseTo(x, 1);
    const down = from[1] - y;
    expect(down).toBeGreaterThan(size / 4);
    expect(down).toBeLessThan((size * 3) / 4);
  });

  it.each([
    [1, "rotate(90deg)", [0, -1]],
    [2, "rotate(180deg)", [-1, 0]],
    [3, "rotate(270deg)", [0, 1]],
  ])(
    "turns with page %i, its runs the way its sheet has them",
    async (number, turn, way) => {
      const read = await pageOf("turned", number);
      const { element, runs } = await read();
      expect(element.style.transform).toContain(turn);
      // The sheet's own size, before it is turned.
      expect(element).toHaveStyle({ width: "420px", height: "595px" });
      for (const { from, to } of runs)
        expect([
          Math.sign(to[0] - from[0]),
          Math.sign(to[1] - from[1]),
        ]).toEqual(way);
    },
  );

  it("has each run's size, stretch and turn from PDF.js, by the names its next version may change", async () => {
    const read = await pageOf("turned");
    const { runs, lies } = await read();
    for (const { element, size, from, to } of runs) {
      const lie = lies.get(element)!;
      expect(lie.font).toBeCloseTo(size);
      expect(lie.length).toBeCloseTo(Math.abs(to[1] - from[1]));
      // Set wider or narrower than its font, to a quarter of a unit, for its words to be about where
      // they will before they are stretched.
      expect(lie.size % 0.25).toBe(0);
      expect(lie.size).not.toBeCloseTo(size);
      expect(Math.abs(lie.size - lie.font * lie.wide)).toBeLessThan(0.13);
      // Its letters go up the sheet, their feet to its right, and their middle is on them.
      const [left] = lie.at;
      expect(from[0] - left).toBeGreaterThan(size / 4);
      expect(from[0] - left).toBeLessThan((size * 3) / 4);
      expect(lie.turn).toBe(-90);
    }
  });

  it("has a page of few units in more pixels, and all that is on it", async () => {
    const [letter, card] = await Promise.all(
      [{}, { size: CARD }].map(async (is) => {
        const read = await pageOf(await made([["P", "Words on a line"]], is));
        const { element, runs, lies } = await read();
        const [{ element: one, size, from, to }] = runs;
        const { at, font, length, wide } = lies.get(one)!;
        const { width, height } = element.style;
        const all = [...at, font, length!, size, ...from, ...to];
        return { sheet: [width, height], all, wide };
      }),
    );
    expect(letter.sheet).toEqual(["499px", "709px"]);
    expect(card.sheet).toEqual(["480px", "360px"]);
    // They are as far from the corner of the one as of the other, and as large.
    for (const [n, value] of letter.all.entries())
      expect(card.all[n]).toBeCloseTo(2 * value, 0);
    expect(card.wide).toBeCloseTo(letter.wide);
  });

  it("has one measured in inches as it has one in points, small print and all", async () => {
    // As wide as 7 inches, and as tall as 10.
    const size: [number, number] = [504, 720];
    const lines = [4, 6, 7, 11].map((size) => ({ text: "Words", size }));
    const [points, inches] = await Promise.all(
      [false, true].map(async (inInches) => {
        const doc = await made(lines, { tagged: false, size, inInches });
        const { element, runs, lies } = await (await pageOf(doc))();
        const pixels = parseFloat(element.style.width) / size[0];
        const all = runs.flatMap(({ element: one, size, from, to }) => {
          const { at, font, length } = lies.get(one)!;
          return [...at, font, length!, size, ...from, ...to];
        });
        const shown = element.style.getPropertyValue("--clover-pdf-shown");
        return { pixels, shown, all: all.map((one) => one / pixels) };
      }),
    );
    expect(points.all).toHaveLength(4 * 9);
    expect(inches.all).toEqual(points.all.map((one) => expect.closeTo(one, 1)));
    // Of 64 pixels to a unit, each of which shows as 72.
    expect([points.pixels, inches.pixels]).toEqual([1, 64 / 72]);
    expect(inches.shown).toBe("calc(var(--clover-pdf-scale, 1) * 1.125)");
  });

  it("has tiny letters set nearer to as wide as their glyphs, a quarter being much of one", async () => {
    const tiny = { text: "Tiny", size: 1 };
    const read = await pageOf(await made([["P", tiny]]));
    const { runs, lies } = await read();
    const { size, font, wide } = lies.get(runs[0].element)!;
    // Each is 0.6 wide, and half as wide as it is tall by PDF.js's measure here.
    expect(font * wide).toBeCloseTo(1.2);
    expect(size).toBeCloseTo(1.2);
  });

  it("has none of the web page's own type", async () => {
    const read = await pageOf("untagged", 2);
    const { style } = (await read()).element;
    // First, as a browser keeps what comes before it under it.
    expect(style[0]).toBe("all");
    expect(style.fontSize).toBe("0px");
  });

  it("lies over its page by what is inline, so with any stylesheet or none", async () => {
    const read = await pageOf("untagged", 2);
    const { element } = await read();
    expect(element.style).toMatchObject({
      position: "absolute",
      top: "0px",
      left: "0px",
      // Links in it go over its words, and under what the view has over the page.
      zIndex: "0",
      // With none, Safari stops short of words it finds over two runs far from view.
      transform: "rotate(0)",
      transformOrigin: "0 0",
      contain: "paint",
      direction: "ltr",
      whiteSpace: "pre",
      lineHeight: "1",
      textSizeAdjust: "none",
      webkitTextSizeAdjust: "none",
      // To select, though the web page around it is not, and unseen in forced colors.
      userSelect: "text",
      webkitUserSelect: "text",
      forcedColorAdjust: "none",
      // As a view that is held back has them.
      visibility: "inherit",
      pointerEvents: "inherit",
    });
    const of = (name: string) => element.style.getPropertyValue(name);
    // No word is styled again as the page is zoomed: what changes then ends at the layer.
    expect([of("--clover-pdf-width"), of("--clover-pdf-scale")]).toEqual([
      "initial",
      "initial",
    ]);
    // What a link's ring is measured by, whatever the page's size.
    expect(of("--clover-pdf-shown")).toBe(
      "calc(var(--clover-pdf-scale, 1) * 1)",
    );
  });

  it("has its runs over their glyphs near view, and far from it by as little as will do", async () => {
    const read = await pageOf("turned");
    const layer = await read();
    const styles = () => layer.runs.map((run) => run.element.style.cssText);
    layRuns(layer, false);
    // In flow, in its place there, by plain lengths alone: a scan has thousands of these. What its
    // margins take before it they give back after it, and it takes no more once it is measured.
    const far = styles();
    for (const style of far)
      expect(style).toMatch(
        /^font-family: [^;]+; color: transparent; display: inline-block; vertical-align: top; font-size: [\d.]+px; position: static; transform: none; margin: ([\d.]+)px -([\d.]+)px -\1px \2px;$/,
      );
    layRuns(layer, true);
    for (const { element } of layer.runs) {
      expect(element.style).toMatchObject({
        position: "absolute",
        left: "0px",
        top: "0px",
        margin: "initial",
        transformOrigin: "0 0",
      });
      // Its place in its transform, which keeps it to a part of a pixel.
      const [x, y] = layer.lies.get(element)!.at;
      expect(element.style.transform.split(" scale(")[0]).toBe(
        `translate(${x}px, ${y}px) rotate(-90deg)`,
      );
    }
    layRuns(layer, false);
    expect(new Set(styles())).toEqual(new Set(far));
    fitRuns(layer);
    for (const { element } of layer.runs)
      expect(element.style).toMatchObject({
        position: "static",
        width: "0px",
        height: "0px",
      });
  });

  it("is unseen and in its place on a web page that gives every span a color and a place too", async () => {
    const read = await pageOf("untagged", 2);
    const layer = await read();
    const { element, runs } = layer;
    layRuns(layer, false);
    document.head.insertAdjacentHTML(
      "beforeend",
      "<style>span { color: red; position: relative; top: 3px; transform: scale(2) }</style>",
    );
    document.body.append(element);
    const styles = runs.map((run) => {
      const { color, position, transform } = getComputedStyle(run.element);
      return `${color} ${position} ${transform}`;
    });
    document.head.lastElementChild!.remove();
    element.remove();
    expect(new Set(styles)).toEqual(new Set(["rgba(0, 0, 0, 0) static none"]));
    // Nor has it anything from what the page gives all its text.
    expect(element.style.cssText).toContain(
      "text-shadow: none; -webkit-text-fill-color: transparent; -webkit-text-stroke: 0; text-indent: 0;",
    );
  });

  it("is as high on its lines as a font of the PDF's language has it", async () => {
    const read = await pageOf("tagged");
    await read();
    // PDF.js's own, which it measures a page's fonts with.
    expect(document.querySelector('canvas[lang="en-US"]')).toBeInTheDocument();
  });

  it.each([
    [0, true] as const,
    ...[90, 180, 270].map((rotate) => [rotate, false] as const),
  ])(
    "knows where on it a place in the window is, turned by %s, cut: %s",
    async (rotate, cut) => {
      const read = await pageOf(
        await made(["One", "Two"], { tagged: false, rotate, cut }),
      );
      const { element, runs, onPage, inWindow } = await read();
      // Twice as large as the page, and some way from the window's corner.
      element.getBoundingClientRect = () =>
        ({ left: 5, top: 7, width: 2 * 499 }) as DOMRect;
      const [left, top] = cut ? [39, 69] : [48, 60];
      const [x, y] = inWindow(runs[0].from);
      expect([(x - 5) / 2, (y - 7) / 2]).toEqual([
        expect.closeTo(left, 1),
        expect.closeTo(top - 0.3 * runs[0].size, 1),
      ]);
      expect(onPage([x, y])).toEqual(
        runs[0].from.map((at) => expect.closeTo(at, 1)),
      );
    },
  );

  it("is read no further once its page is gone", async () => {
    const read = await pageOf("untagged");
    const gone = new AbortController();
    const reading = read(gone);
    gone.abort();
    await expect(reading).rejects.toThrow("cancelled");
  });
});

describe("a page's sheet", () => {
  it.each([
    ["a letter's", [0, 0, 612, 792], 1],
    ["a map's", [0, 0, 1684, 2384], 1],
    ["a bookmark's, as long as that but narrow", [0, 0, 144, 432], 1],
    ["a card's, in points", [0, 0, 252, 144], 2],
    ["a letter's in inches, from a corner of its own", [1, 2, 9.5, 13], 64],
  ])("has at least 400 pixels along its longer side: %s", (_, view, unit) => {
    const [left, bottom, right, top] = view;
    const sheet = sheetOf({ view });
    expect(sheet).toMatchObject({
      width: (right - left) * unit,
      height: (top - bottom) * unit,
      unit,
    });
    expect(Math.max(sheet.width, sheet.height)).toBeGreaterThanOrEqual(400);
    // Down from its top left corner, where a PDF goes up from its lower one.
    expect(sheet.at([left, top])).toEqual([0, 0]);
    expect(sheet.at([right, bottom])).toEqual([sheet.width, sheet.height]);
    expect(sheet.box([left, bottom, left + 1, bottom + 2])).toEqual({
      left: 0,
      top: sheet.height - 2 * unit,
      right: unit,
      bottom: sheet.height,
    });
    expect(sheet.inPdf(sheet.at([left + 3, bottom + 4]))).toEqual([
      left + 3,
      bottom + 4,
    ]);
    // And as large in the column as it would be at a pixel to a unit.
    expect(scaleOf({ view, userUnit: 72 })).toBe(
      `calc(var(--clover-pdf-scale, 1) * ${72 / unit})`,
    );
  });
});

/** Runs in a layer, near view or far from it, their glyphs a quarter wider than PDF.js has their words. */
const layerOf = (runs: Run[], isNear: boolean) => {
  const lies = new Map(
    runs.map(({ element, size: font, from, to }) => [
      element,
      {
        at: [30, 0.45] as Point,
        font,
        wide: 1.25,
        size: 1.25 * font,
        turn: 0,
        length: Math.abs(to[0] - from[0]),
      },
    ]),
  );
  const layer: Layer = {
    element: document.createElement("div"),
    runs,
    lies,
    onPage: (point) => point,
    inWindow: (point) => point,
  };
  layRuns(layer, isNear);
  return layer;
};
/** Such a run's transform, but for how far it stretches it. */
const AT = "translate(30px, 0.45px) rotate(0deg)";
/** Fits a layer's runs in a page that has their words this wide, and lines of them this tall. */
const fitTo = (layer: Layer, width: string, height: string) => {
  const boxes = vi
    .spyOn(window, "getComputedStyle")
    .mockReturnValue({ width, height } as CSSStyleDeclaration);
  fitRuns(layer);
  boxes.mockRestore();
};

it("a run is stretched to its glyphs' length, but in a box that is not shown", () => {
  const one = run("words", 10, 110);
  const { style } = one.element;
  const layer = layerOf([one], false);
  fitTo(layer, "auto", "auto");
  expect(style.transform).toBe("none");
  layRuns(layer, true);
  // As PDF.js has it.
  expect(style.transform).toBe(`${AT} scale(1, 0.8)`);
  // One that lies there already is stretched where it is.
  fitTo(layer, "50px", "12.5px");
  expect(style.transform).toBe(`${AT} scale(2, 0.8)`);
});

it.each([
  ["as asked for", "12.5px", 0.8],
  ["in whole pixels, as Safari has a line's height", "12px", 0.8],
  ["or up to the next of them, as before 16", "13px", 0.8],
  ["or a page zoomed out in it", "11px", 0.8],
  ["in no less than the visitor's own", "25px", 0.4],
  ["or in one a pixel more", "13.5px", 10 / 13.5],
])("a run is as tall as its glyphs, its letters set %s", (_, height, down) => {
  const one = run("words", 0, 50);
  fitTo(layerOf([one], true), "50px", height);
  expect(one.element.style.transform).toBe(`${AT} scale(1, ${down})`);
});

it("a run far from view takes no room, and starts where it does, from the right too", () => {
  const [left, right] = [run("words", 10, 60), run("مرحبا", 10, 60)];
  right.element.dir = "rtl";
  const layer = layerOf([left, right], false);
  fitTo(layer, "40px", "12.5px");
  const lies = ({ element: { style } }: Run) => [
    style.width,
    style.height,
    style.margin,
  ];
  const from = (x: number) => ["0px", "0px", `0.45px ${-x}px -0.45px ${x}px`];
  expect([left, right].map(lies)).toEqual([from(30), from(80)]);
  layRuns(layer, true);
  expect([left, right].map(lies)).toEqual([
    ["", "", "initial"],
    ["", "", "initial"],
  ]);
});

it("a run of tiny letters is set larger over its glyphs, and made as small as they are", () => {
  const [tiny, none] = [run("words", 0, 1, 0, 0.16), run("none", 0, 0, 0, 0)];
  none.element.dir = "rtl";
  const layer = layerOf([tiny, none], false);
  const sizes = () => [tiny, none].map(({ element }) => element.style.fontSize);
  // Measured as they are to be over their glyphs,
  expect(sizes()).toEqual(["4px", "4px"]);
  fitTo(layer, "20px", "4px");
  // then as tall as they show, for a find to go by.
  expect(sizes()).toEqual(["0.2px", "0px"]);
  layRuns(layer, true);
  expect(sizes()).toEqual(["4px", "4px"]);
  expect([tiny, none].map(({ element }) => element.style.transform)).toEqual([
    `${AT} scale(0.05, 0.04)`,
    `${AT} scale(0, 0)`,
  ]);
});

it("the run nearest to a place is one it is level with, however far, before one over or under", () => {
  const runs = [
    run("one", 100, 200, 103),
    run("two", 100, 160, 115),
    run("beside", 300, 400, 118),
    run("last", 100, 200, 127),
  ];
  const near = (x: number, y: number) => {
    const { run, along } = nearestTo({ runs }, [x, y])!;
    return [run.text, Number(along.toFixed(2))];
  };
  expect(near(80, 100)).toEqual(["one", -0.2]);
  expect(near(230, 100)).toEqual(["one", 1.3]);
  // Between two columns, by which is nearer, whichever lines are more level.
  expect(near(220, 113)).toEqual(["two", 2]);
  expect(near(240, 113)).toEqual(["beside", -0.6]);
  // Over the first line, and in the blank between two.
  expect(near(150, 20)).toEqual(["one", 0.5]);
  expect(near(130, 105)).toEqual(["one", 0.3]);
  expect(near(130, 107)).toEqual(["two", 0.5]);
  // Under one, though that is a line of another column.
  expect(near(150, 300)).toEqual(["last", 0.5]);
  expect(nearestTo({ runs: [] }, [0, 0])).toBeUndefined();
  // A line has half the blank under it.
  const columns = [run("left", 100, 200, 103), run("right", 300, 400, 109)];
  expect(nearestTo({ runs: columns }, [245, 106])!.run.text).toBe("left");
  // And three have all that is beside them, from the middle one.
  const note = { ...run("note", 100, 160, 103), tall: 24 };
  for (const under of [-14, 0, 14])
    expect(nearestTo({ runs: [note, columns[1]] }, [225, 100 + under])).toEqual(
      { run: note, along: 125 / 60, under },
    );
});

/** One whose middle is at that height. */
const level = (text: string, x: number, to: number, y: number) =>
  run(text, x, to, y + 3);

describe.each([
  ["each line a run", (line: Run) => [line]],
  [
    "each word a run",
    ({ text, from: [x, y], to: [end] }: Run) =>
      Array.from({ length: 4 }, (_, n) => {
        const at = (part: number) => x + ((end - x) * part) / 4;
        return level(text, at(n), at(n + 0.8), y);
      }),
  ],
])("the run nearest to a place is one of its column, %s", (_, runsOf) => {
  /** Lines of a column 12 apart, the last of them so much of its width. */
  const lines = (name: string, x: number, end: number, y: number, by = [1]) =>
    by.map((of, n) =>
      level(`${name} ${n + 1}`, x, x + (end - x) * of, y + n * 12),
    );
  const near = (all: Run[], at: [number, number]) =>
    nearestTo({ runs: all.flatMap(runsOf) }, at)!.run.text;

  const left = lines("left", 72, 290, 100, Array(54).fill(1));
  const right = [
    ...lines("text", 310, 528, 100, [1, 1, 1, 1, 1, 1, 1, 0.3]),
    ...lines("heading", 310, 400, 214),
    ...lines("more", 310, 528, 240, [1, 1, 1, 0.6]),
    // Then a picture.
    ...lines("caption", 310, 528, 430, [1, 0.5]),
  ];
  const foot = lines("foot", 180, 420, 770);

  it.each<[string, [number, number], string]>([
    ["over a heading", [420, 197], "text 8"],
    ["the same, by the next column", [312, 204], "heading 1"],
    ["the same, in the page's margin", [545, 204], "heading 1"],
    ["after a heading", [460, 215], "heading 1"],
    ["after a line that ends short", [500, 185], "text 8"],
    ["in a picture", [420, 340], "more 4"],
    ["at its head, by the next column", [312, 306], "more 4"],
    ["at its foot, by the next column", [312, 416], "caption 1"],
    ["under a column that ends first", [500, 600], "caption 2"],
    ["between the columns, by the first", [294, 150], "left 5"],
    ["by the second", [306, 150], "text 5"],
    ["in the page's other margin", [40, 197], "left 9"],
  ])("%s", (_, at, text) => {
    expect(near([...left, ...right, ...foot], at)).toBe(text);
  });

  it("which a page may paint in any order", () => {
    const all = [...foot, ...left, ...right];
    const shuffled = [0, 1, 2, 3, 4].flatMap((k) =>
      all.filter((_, n) => (n * 7) % 5 === k),
    );
    expect(near(shuffled, [420, 197])).toBe("text 8");
    expect(near(shuffled, [420, 340])).toBe("more 4");
    expect(near(shuffled, [40, 197])).toBe("left 9");
  });

  it("and where there is one, the line that is level, though it is short", () => {
    const page = [
      ...lines("title", 200, 400, 80),
      ...lines("text", 72, 505, 110, [1, 1, 0.2]),
      ...lines("heading", 264, 311, 164),
      ...lines("item", 72, 80, 190),
      ...lines("words", 108, 505, 190, [1, 0.5]),
    ];
    expect(near(page, [40, 82])).toBe("title 1");
    for (const off of [-5, 0, 5])
      expect(near(page, [490, 134 + off])).toBe("text 3");
    expect(near(page, [50, 164])).toBe("heading 1");
    expect(near(page, [60, 190])).toBe("item 1");
    expect(near(page, [50, 203])).toBe("words 2");
  });

  it("but over or under all of a note in the margin, beside it, the text's line that is level", () => {
    const text = lines("text", 180, 500, 100, Array(40).fill(1));
    const note = lines("note", 60, 110, 200, [1, 1, 0.6]);
    for (const all of [
      [...text, ...note],
      [...note, ...text],
    ]) {
      expect(near(all, [40, 124])).toBe("text 3");
      expect(near(all, [40, 400])).toBe("text 26");
      // By a line of its own, or straight under it, it is still the note's.
      expect(near(all, [40, 212])).toBe("note 2");
      expect(near(all, [80, 240])).toBe("note 3");
    }
    // As it is where none of the text is level.
    expect(near([...text.slice(0, 17), ...note], [40, 400])).toBe("note 3");
  });

  it("but not just under the last of a short column, or on the side the others are on", () => {
    const [left, right] = [
      lines("left", 60, 240, 100, Array(10).fill(1)),
      lines("right", 340, 540, 100, [1, 1, 1]),
    ];
    for (const y of [142, 152])
      expect(near([...left, ...right], [560, y])).toBe("right 3");
    expect(near([...left, ...right], [335, 170])).toBe("right 3");
    expect(near([...left, ...right], [560, 170])).toBe("left 7");
  });

  it("and in a table, one of its cell", () => {
    const row = (y: number) => [
      ...lines(`name ${y}`, 72, 110, y),
      ...lines(`words ${y}`, 150, 330, y, [1, 1, 1, 0.5]),
      ...lines(`number ${y}`, 370, 390, y),
    ];
    const table = [...row(100), ...row(160)];
    expect(near(table, [380, 125])).toBe("number 100 1");
    expect(near(table, [380, 150])).toBe("number 160 1");
    expect(near(table, [340, 101])).toBe("words 100 1");
    expect(near(table, [450, 161])).toBe("number 160 1");
  });
});

it("the run nearest to a place is the last of its line, though a scan has its words up and down", () => {
  const runs = [
    level("over", 440, 505, 100),
    level("short", 72, 100, 113),
    level("line", 104, 130, 111),
  ];
  expect(nearestTo({ runs }, [490, 112])!.run.text).toBe("line");
});

it("the run nearest to a place is of its column past a mark raised by a larger title", () => {
  const runs = [
    run("title", 100, 160, 107, 24),
    run("mark", 162, 166, 90, 8),
    level("by", 200, 260, 124),
  ];
  expect(nearestTo({ runs }, [80, 124])!.run.text).toBe("by");
});

it("the run nearest to a place may have no height, as words a page squeezes to none", () => {
  const runs = [run("flat", 100, 200, 100, 0), run("next", 100, 200, 130)];
  const near = (x: number, y: number) => nearestTo({ runs }, [x, y])!.run.text;
  expect([near(80, 100), near(150, 105)]).toEqual(["flat", "flat"]);
  expect(near(80, 128)).toBe("next");
});

it("the run nearest to a place is the nearest of its line, though another there is larger", () => {
  // As Latin letters are beside Japanese ones, or the first cell of a table's row.
  const runs = [run("SSD", 60, 90, 100, 14), run("words", 90, 400, 100, 9)];
  const near = (x: number, y: number) => nearestTo({ runs }, [x, y])!.run.text;
  // Over the smaller and under them, where only the larger reach, and beside them there.
  expect([near(300, 90), near(300, 103.5), near(430, 90)]).toEqual(
    Array(3).fill("words"),
  );
  expect(near(70, 90)).toBe("SSD");
});

it("the runs of a page of thousands are laid some at a time, from the last", () => {
  const layer = layerOf(
    Array.from({ length: 1200 }, (_, n) => run(`${n}`, 0, 1)),
    false,
  );
  const near = () =>
    layer.runs.map(({ element }) => +(element.style.position === "absolute"));
  const [none, all] = [Array(1200).fill(0), Array(1200).fill(1)];
  expect(near()).toEqual(none);
  expect(layRuns(layer, true, 0)).toBe(false);
  expect(near()).toEqual([...none.slice(500), ...all.slice(-500)]);
  expect(layRuns(layer, true, 0)).toBe(false);
  // Gone from view again meanwhile, they are all in flow as before.
  expect(layRuns(layer, false)).toBe(true);
  expect(near()).toEqual(none);
  while (!layRuns(layer, true, 0));
  expect(near()).toEqual(all);
  // And nothing more is asked of them.
  expect(layRuns(layer, true, 0)).toBe(true);
});

describe("the space between two runs", () => {
  it.each([
    ["in a word of two fonts", run("of", 0, 10), run("fice", 10, 30)],
    ["in one read from the right", run("שלו", 20, 40), run("ם", 13, 20)],
    ["in small capitals", run("T", 0, 6), run("HE", 6, 17, 0, 7)],
    ["after a capital that drops", run("O", 0, 22, 14, 30), run("nce", 22, 40)],
    [
      "up the page",
      { ...run("T", 0, 0), to: [0, -9] as Point },
      {
        ...run("HE", 0, 0, 0, 7),
        from: [1, -9] as Point,
        to: [1, -20] as Point,
      },
    ],
    ["on a slope", sloped("of", 0, 10), sloped("fice", 10, 30)],
    ["where one ends with it", run("one ", 0, 20), run("two", 60, 75)],
    ["where one begins with it", run("one", 0, 15), run(" two", 60, 80)],
    ["after a soft hyphen", run("soft\u00ad", 80, 99), run("ware", 0, 20, 12)],
    [
      "between lines of Japanese",
      run("日本", 80, 100),
      run("語です", 0, 30, 12),
    ],
  ])("is not wanted %s", (_, one, next) => {
    expect(joins(one, next)).toBe(true);
  });

  it.each([
    ["Japanese, at a long vowel", "ストレー", "ジ"],
    ["Japanese, at a dot", "タイトル", "・ページ"],
    ["Japanese, half as wide", "ﾒﾓﾘｰ", "ｶｰﾄﾞ"],
    ["Chinese in its own letters", "ㄅㄆ", "ㄇㄈ"],
    ["Thai", "อ", "ยู่"],
    ["Lao", "ພາສາ", "ລາວ"],
    ["Khmer", "ភាសា", "ខ្មែរ"],
    ["Burmese", "မြန်မာ", "ဘာသာ"],
    ["Tibetan", "བོད་", "སྐད་"],
  ])("is not wanted between lines of %s", (_, one, next) => {
    expect(joins(run(one, 80, 100), run(next, 0, 30, 12))).toBe(true);
  });

  it.each([
    ["in a gap", run("one", 0, 15), run("two", 20, 35)],
    ["before a note's number", run("1896", 0, 20), run("3", 20, 23, -4, 6)],
    ["to what is under its end", run("one", 0, 15), run("two", 15, 30, 12)],
    ["at a line's end", run("one", 80, 95), run("two", 0, 15, 12)],
    ["in a gap on a slope", sloped("one", 0, 15), sloped("two", 17.5, 30)],
    ["to what is over it there", sloped("one", 0, 15), sloped("2", 15, 20, -4)],
    ["round English in Japanese", run("日本", 0, 20), run("IIIF", 30, 50)],
    [
      "at the end of a line of Korean",
      run("소프", 80, 100),
      run("웨어", 0, 20, 12),
    ],
  ])("is wanted %s", (_, one, next) => {
    expect(joins(one, next)).toBe(false);
  });

  it("is put after the first, so what is read by the paragraph has it, and past what is hidden", () => {
    const [first, number, last] = [
      run("The end", 0, 35),
      run("1", 50, 55),
      run("of a line", 0, 45, 12),
    ];
    const hidden = document.createElement("span");
    hidden.setAttribute("aria-hidden", "true");
    hidden.append(number.element);
    const element = document.createElement("div");
    element.append(first.element, hidden, last.element);
    spaceRuns({ element, runs: [first, number, last] });
    expect(element.textContent).toBe("The end 1of a line");
  });
});

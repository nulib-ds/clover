import { describe, expect, it } from "vitest";

import { groundsIn, over, readColor, wordsIn, written } from "./color";

/** A color as eight bits a channel, as a browser gives a pixel. */
const pixel = (value: string) =>
  readColor(value)?.map((each) => Math.round(each * 255));

/*
 * Each was read back from a canvas in Chromium, Firefox and WebKit (2026-12-22), with
 * every name CSS has and a thousand more at random, none more than a rounding apart.
 */
describe("a color as CSS writes it", () => {
  it.each([
    ["rebeccapurple", [102, 51, 153, 255]],
    ["LightGoldenRodYellow", [250, 250, 210, 255]],
    ["transparent", [0, 0, 0, 0]],
    ["#abc", [170, 187, 204, 255]],
    ["#11223380", [17, 34, 51, 128]],
    ["rgb(300 -20 40)", [255, 0, 40, 255]],
    ["rgba(10%, 20%, 30%, 50%)", [26, 51, 77, 128]],
    ["hsl(240 100 25)", [0, 0, 128, 255]],
    ["hsl(-0.5turn, 100%, 50%)", [0, 255, 255, 255]],
    ["hsl(200grad 100% 50% / .5)", [0, 255, 255, 128]],
    ["hsl(3.14159rad 100% 50%)", [0, 255, 255, 255]],
    ["hwb(40 20% 30%)", [179, 136, 51, 255]],
    ["hwb(40 80% 80%)", [128, 128, 128, 255]],
    ["lab(50 40 -60)", [140, 94, 223, 255]],
    ["lab(50% none none)", [119, 119, 119, 255]],
    ["lch(50 72.11 303.69)", [140, 94, 223, 255]],
    ["oklab(0.6 0.1 -0.1)", [159, 99, 186, 255]],
    ["oklch(60% 0.1414 315)", [159, 99, 185, 255]],
    ["color-mix(in srgb, red, blue)", [128, 0, 128, 255]],
    ["color-mix(in srgb, navy 25%, white)", [191, 191, 223, 255]],
    ["color-mix(in srgb, navy, 25% white)", [64, 64, 160, 255]],
    ["color-mix(in srgb, navy 20%, transparent)", [0, 0, 128, 51]],
    ["color-mix(in oklab, #4e2a84 62%, white)", [139, 122, 180, 255]],
  ])("%s", (value, expected) => {
    const read = pixel(value)!;
    expected.forEach((each, at) =>
      expect(Math.abs(read[at] - each), `${value}: ${read}`).toBeLessThan(2),
    );
  });

  it("is none where it is no color, or only a page can tell", () => {
    for (const value of [
      "",
      "notacolor",
      "ffffff",
      "#12345",
      "rgb(1 2)",
      "rgb(1 2 3 4 5)",
      "rgb(one two three)",
      "hsl(from red h s l)",
      "var(--ink)",
      "Canvas",
      "currentcolor",
      "inherit",
      "constructor",
      "color(display-p3 1 0 0)",
      "color-mix(in lch, red, blue)",
      "color-mix(in srgb, red, var(--ink))",
    ])
      expect(readColor(value), value).toBeUndefined();
  });

  it("is written out where it is a variable, by what is set or what it falls back on", () => {
    const set = { "--ink": "#111", "--brand": "var(--ink)" };
    for (const [value, expected] of [
      ["var(--ink)", "#111"],
      ["var( --ink , red )", "#111"],
      ["var(--brand)", "#111"],
      ["var(--none, rgb(1 2 3))", "rgb(1 2 3)"],
      ["var(--none, var(--other, var(--ink)))", "#111"],
      [
        "color-mix(in srgb, var(--ink) 10%, white)",
        "color-mix(in srgb, #111 10%, white)",
      ],
      ["var(--none)", "var(--none)"],
    ])
      expect(written(value, set), value).toBe(expected);
    // One that names itself ends.
    expect(written("var(--a)", { "--a": "var(--a)" })).toBe("var(--a)");
  });

  it("is left as it is written where each variable has the one around it twice", () => {
    // Forty boxes, one in another, would make a value some terabytes long.
    let around: Record<string, string> = { "--a": "#ffffff" };
    const lengths: number[] = [];
    for (let level = 0; level < 40; level += 1) {
      around = { "--a": written("var(--a) var(--a)", around) };
      lengths.push(around["--a"].length);
    }
    expect(Math.max(...lengths)).toBeLessThan(10_000);
    expect(readColor(around["--a"])).toBeUndefined();
  });

  it("is over what is behind it", () => {
    expect(over(readColor("rgb(0 0 0 / 0.5)")!, "#ffffff")).toBe("#808080");
    expect(over(readColor("navy")!, "#ffffff")).toBe("#000080");
  });
});

describe("a ground as CSS writes it", () => {
  const grounds = (style: object, behind: string[] | undefined = ["#ffffff"]) =>
    groundsIn(style as Record<string, unknown>, behind, {});

  it("is its one color, what is behind it, or every color of a gradient", () => {
    for (const [style, expected] of [
      [{ background: "navy" }, ["#000080"]],
      [{ backgroundColor: "navy" }, ["#000080"]],
      [{ background: "no-repeat center / 50% auto navy" }, ["#000080"]],
      [{ background: "none" }, ["#ffffff"]],
      [{}, ["#ffffff"]],
      [{ background: "rgb(0 0 0 / 50%)" }, ["#808080"]],
      [
        { background: "linear-gradient(45deg, red 10%, blue 90%)" },
        ["#ff0000", "#0000ff"],
      ],
      [
        { background: "linear-gradient(rgb(0 0 0 / 50%), black), white" },
        ["#808080", "#000000"],
      ],
      [
        {
          backgroundColor: "navy",
          backgroundImage: "radial-gradient(circle at top, transparent, red)",
        },
        ["#000080", "#ff0000"],
      ],
      [
        { background: "linear-gradient(in oklch longer hue, red, tan)" },
        ["#ff0000", "#d2b48c"],
      ],
      [{ background: "url(paper.png)" }, undefined],
      [{ background: "url(paper.png), navy" }, undefined],
      [{ background: "linear-gradient(var(--from), navy)" }, undefined],
      [{ background: "mystery" }, undefined],
    ] as const)
      expect(grounds(style), JSON.stringify(style)).toEqual(expected);
  });

  it("is not told where each gradient lets the many colors of the one around it through", () => {
    const glaze = {
      background: "linear-gradient(#ff000020, #00ff0020, #0000ff20)",
    };
    const told: (string[] | undefined)[] = [["#ffffff"]];
    for (let level = 1; level <= 40; level += 1)
      told.push(groundsIn(glaze, told[level - 1], {}));
    expect(told.slice(0, 6).map((each) => each?.length)).toEqual([
      1,
      3,
      expect.any(Number),
      expect.any(Number),
      undefined,
      undefined,
    ]);
    // Three times as many at each, forty deep, would be all the memory there is.
    for (const each of told) expect(each?.length ?? 0).toBeLessThanOrEqual(64);
    // One that lets nothing through is told again, whatever is around it.
    expect(groundsIn({ background: "navy" }, told[40], {})).toEqual([
      "#000080",
    ]);
  });

  it("is told on one that cannot be, where it lets nothing of it through", () => {
    expect(grounds({ background: "navy" }, undefined)).toEqual(["#000080"]);
    // `undefined` given is what is behind it that no one can tell.
    expect(
      groundsIn({ background: "rgb(0 0 0 / 0.5)" }, undefined, {}),
    ).toBeUndefined();
    expect(groundsIn({}, undefined, {})).toBeUndefined();
    expect(groundsIn({ background: "navy" }, undefined, {})).toEqual([
      "#000080",
    ]);
  });
});

it("keeps a function's own words with it", () => {
  expect(
    wordsIn(
      "linear-gradient(to right, rgb(1 2 3) 5%, var(--a, #fff)), url(a.png) top / cover",
    ),
  ).toEqual([
    "linear-gradient(to right, rgb(1 2 3) 5%, var(--a, #fff))",
    "url(a.png)",
    "top",
    "cover",
  ]);
});

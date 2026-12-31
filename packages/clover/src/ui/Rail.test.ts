import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/*
 * The transport's accent (`Rail.css`; `ACCESSIBILITY.md`, N123): its bar is dark on every
 * page, so a page's accent is lightened there until it shows, 3:1 on the bar's dark (WCAG
 * 1.4.11), and `--clover-player-accent` is one of the player's own. Until 2026-12-31 the bar
 * took the page's as it was, and a black one was lost on it (nulib-ds/clover#460). The
 * sheets are read as written, and the lightening worked out as CSS Color 4 does;
 * `e2e/specs/transport.spec.ts` holds it in the browsers.
 */
const SRC = resolve(__dirname, "..");
const uncommented = (path: string) =>
  readFileSync(resolve(SRC, path), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ")
    .replace(/\( /g, "(")
    .replace(/ \)/g, ")");

const RAIL = uncommented("ui/Rail.css");
const TRANSPORT = uncommented("components/Canvas/media/Transport.css");
const PAGE = "var(--clover-color-accent, #0065c3)";

type Color = [number, number, number];

const DARK: Color = [0x1a, 0x1d, 0x1e];
const WHITE: Color = [255, 255, 255];

const hex = (color: string) =>
  [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16)) as Color;

const linear = (value: number) =>
  value / 255 <= 0.04045
    ? value / 255 / 12.92
    : ((value / 255 + 0.055) / 1.055) ** 2.4;

/** Back to a channel, clipped to what a screen shows. */
const channel = (value: number) => {
  const shown = Math.min(1, Math.max(0, value));
  return Math.round(
    255 *
      (shown <= 0.0031308 ? 12.92 * shown : 1.055 * shown ** (1 / 2.4) - 0.055),
  );
};

/** WCAG's contrast ratio. */
function ratio(a: Color, b: Color) {
  const [lighter, darker] = [a, b]
    .map(
      ([red, green, blue]) =>
        0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue),
    )
    .sort((x, y) => y - x);
  return (lighter + 0.05) / (darker + 0.05);
}

const times = (matrix: number[][], vector: number[]) =>
  matrix.map((row) => row.reduce((sum, each, i) => sum + each * vector[i], 0));

/** Linear sRGB to XYZ, D50, and back, as `lab()` is measured. */
const TO_XYZ = [
  [0.4360747, 0.3850649, 0.1430804],
  [0.2225045, 0.7168786, 0.0606169],
  [0.0139322, 0.0971045, 0.7141733],
];
const FROM_XYZ = [
  [3.1338561, -1.6168667, -0.4906146],
  [-0.9787684, 1.9161415, 0.033454],
  [0.0719453, -0.2289914, 1.4052427],
];
const D50 = [0.96422, 1, 0.82521];

/** `lab(from color <lightness> a b)`. */
function relit(color: Color, lightness: (l: number, b: number) => number) {
  const [x, y, z] = times(TO_XYZ, color.map(linear)).map((value, i) => {
    const share = value / D50[i];
    return share > 216 / 24389
      ? Math.cbrt(share)
      : ((24389 / 27) * share + 16) / 116;
  });
  const [a, b] = [500 * (x - y), 200 * (y - z)];
  const middle = (lightness(116 * y - 16, b) + 16) / 116;
  const xyz = [middle + a / 500, middle, middle - b / 200].map(
    (value, i) =>
      D50[i] *
      (value ** 3 > 216 / 24389
        ? value ** 3
        : (116 * value - 16) / (24389 / 27)),
  );
  return times(FROM_XYZ, xyz).map(channel) as Color;
}

describe("the transport's accent", () => {
  const declared = [
    ...RAIL.matchAll(/--clover-transport-accent: ([^;]+);/g),
  ].map(([, value]) => value);
  const FLOOR = /max\(l, ([\d.]+), ([\d.]+) - b \* ([\d.]+)\)/;
  const [least, blue, per] = FLOOR.exec(declared[1])!.slice(1).map(Number);
  const worn = (color: Color) =>
    relit(color, (l, b) => Math.max(l, least, blue - b * per));

  it("is the player's own, else the page's, lightened where a browser can", () => {
    expect(declared).toEqual([
      `var(--clover-player-accent, ${PAGE})`,
      `var(--clover-player-accent, lab(from ${PAGE} ${FLOOR.exec(declared[1])![0]} a b))`,
    ]);
    // Asked for as it is used: a browser that can't read it keeps the plain one.
    expect(RAIL).toContain(
      `@supports (color: lab(from red ${FLOOR.exec(declared[1])![0]} a b))`,
    );
  });

  it("is what the whole bar takes, never the page's as it is", () => {
    expect(TRANSPORT).toContain("var(--clover-transport-accent)");
    expect(TRANSPORT).not.toContain("--clover-color-accent");
    const own = RAIL.replace(/--clover-transport-accent: [^;]+;/g, "");
    expect(own).toContain("var(--clover-transport-accent)");
    expect(own).not.toContain("--clover-color-accent");
  });

  it("shows on the bar's dark at 3:1, whatever the page's, and under a white glyph", () => {
    const failing: string[] = [];
    for (let red = 0; red < 256; red += 17)
      for (let green = 0; green < 256; green += 17)
        for (let blues = 0; blues < 256; blues += 17) {
          const page: Color = [red, green, blues];
          const color = worn(page);
          if (
            ratio(color, DARK) < 3 ||
            // An accent that carries white text still does.
            (ratio(page, WHITE) >= 4.5 && ratio(color, WHITE) < 4.5)
          )
            failing.push(`${page} as ${color}`);
        }
    expect(failing).toEqual([]);
  });

  it("leaves an accent that shows already, and Clover's own blue all but as it is", () => {
    for (const color of ["#e77500", "#ed1b2f", "#71a1dd", "#ffffff"])
      worn(hex(color)).forEach((value, i) =>
        expect(Math.abs(value - hex(color)[i])).toBeLessThanOrEqual(1),
      );
    expect(worn(hex("#0065c3"))).toEqual(hex("#1a6ccb"));
  });
});

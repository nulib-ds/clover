/**
 * Google Sans Flex, the docs' own font (`docs/styles/fonts/`, OFL 1.1), as a PDF embeds
 * one: a TrueType subset of the letters a file uses, and the map from its glyphs back to
 * words. The docs' file is a variable WOFF2, which no PDF takes, so each glyph's outline is
 * read at the font's regular weight and written anew.
 *
 * The outlines are read by the fontkit that Next carries for `next/font`, so nothing is
 * installed for this. If Next moves it, npm's `fontkit` is the same reader.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

import { dict } from "./file.mjs";

const require = createRequire(import.meta.url);
const {
  default: fontkit,
} = require("next/dist/compiled/@next/font/dist/fontkit");

const source = fontkit(
  readFileSync(
    new URL(
      "../../../../../../docs/styles/fonts/google-sans-flex-latin.woff2",
      import.meta.url,
    ),
  ),
);

export const UNITS = source.unitsPerEm;
const { ascent: ASCENT, descent: DESCENT, capHeight: CAP_HEIGHT } = source;

/** A character's glyph: its outline as contours of quadratic curves, and its advance. */
const glyphs = new Map();
export function glyphOf(char) {
  let glyph = glyphs.get(char);
  if (!glyph) {
    const code = char.codePointAt(0);
    if (!source.hasGlyphForCodePoint(code))
      throw new Error(`The font has no "${char}"`);
    const { path, advanceWidth } = source.glyphForCodePoint(code);
    glyph = { advance: advanceWidth, contours: contoursOf(path.commands) };
    glyphs.set(char, glyph);
  }
  return glyph;
}

/** The width of `text` at `size`, in the same units as `size`. */
export const widthOf = (text, size) =>
  ([...text].reduce((sum, char) => sum + glyphOf(char).advance, 0) * size) /
  UNITS;

/** Path commands as contours of points, each on the curve or a control point off it. */
function contoursOf(commands) {
  const contours = [];
  let points;
  for (const { command, args } of commands) {
    const [a, b, c, d] = args.map(Math.round);
    if (command === "moveTo") contours.push((points = [{ x: a, y: b, on: 1 }]));
    else if (command === "lineTo") points.push({ x: a, y: b, on: 1 });
    else if (command === "quadraticCurveTo")
      points.push({ x: a, y: b, on: 0 }, { x: c, y: d, on: 1 });
    else if (command !== "closePath") throw new Error(`No ${command} here`);
  }
  for (const contour of contours) {
    const [first, last] = [contour[0], contour.at(-1)];
    if (
      contour.length > 1 &&
      last.on &&
      first.x === last.x &&
      first.y === last.y
    )
      contour.pop();
  }
  return contours.filter((contour) => contour.length > 1);
}

const u16 = (...values) =>
  Buffer.concat(
    values.map((value) => {
      const bytes = Buffer.alloc(2);
      bytes.writeUInt16BE(value & 0xffff);
      return bytes;
    }),
  );
const u32 = (value) => {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32BE(value >>> 0);
  return bytes;
};
const padded = (bytes) =>
  Buffer.concat([bytes, Buffer.alloc((4 - (bytes.length % 4)) % 4)]);

const boxOf = (contours) => {
  const points = contours.flat();
  const [xs, ys] = [points.map(({ x }) => x), points.map(({ y }) => y)];
  return points.length
    ? [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
    : [0, 0, 0, 0];
};

/** A simple glyph, as TrueType's `glyf` table has it: every step written in full. */
function glyfOf(contours) {
  if (!contours.length) return Buffer.alloc(0);
  const points = contours.flat();
  let end = -1;
  const steps = (axis) =>
    points.map((point, i) => point[axis] - (i ? points[i - 1][axis] : 0));
  return padded(
    Buffer.concat([
      u16(contours.length, ...boxOf(contours)),
      u16(...contours.map((contour) => (end += contour.length))),
      u16(0),
      Buffer.from(points.map(({ on }) => on)),
      u16(...steps("x")),
      u16(...steps("y")),
    ]),
  );
}

/** The font file: the tables a PDF's TrueType font needs, and no others. */
function trueType(list) {
  const outlines = list.map(({ contours }) => glyfOf(contours));
  const box = list
    .filter(({ contours }) => contours.length)
    .map(({ contours }) => boxOf(contours));
  const bounds = [0, 1, 2, 3].map((side) =>
    Math[side < 2 ? "min" : "max"](...box.map((sides) => sides[side])),
  );
  let at = 0;
  let headAt = 0;
  const count = list.length;
  const tables = {
    glyf: Buffer.concat(outlines),
    head: Buffer.concat([
      u32(0x00010000),
      u32(0),
      u32(0), // The whole file's checksum, set below.
      u32(0x5f0f3cf5),
      u16(0b11, UNITS),
      Buffer.alloc(16), // Its dates, left at zero.
      u16(...bounds, 0, 8, 2, 1, 0),
    ]),
    hhea: Buffer.concat([
      u32(0x00010000),
      u16(ASCENT, DESCENT, 0),
      u16(Math.max(...list.map(({ advance }) => advance))),
      u16(bounds[0], 0, bounds[2], 1, 0, 0, 0, 0, 0, 0, 0, count),
    ]),
    hmtx: Buffer.concat(
      list.map(({ advance, contours }) => u16(advance, boxOf(contours)[0])),
    ),
    loca: Buffer.concat([
      u32(0),
      ...outlines.map((outline) => u32((at += outline.length))),
    ]),
    maxp: Buffer.concat([
      u32(0x00010000),
      u16(count),
      u16(Math.max(...list.map(({ contours }) => contours.flat().length))),
      u16(Math.max(...list.map(({ contours }) => contours.length))),
      u16(0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0),
    ]),
  };
  const checksum = (bytes) => {
    let sum = 0;
    for (let i = 0; i < bytes.length; i += 4)
      sum = (sum + bytes.readUInt32BE(i)) >>> 0;
    return sum;
  };
  const tags = Object.keys(tables);
  let offset = 12 + 16 * tags.length;
  const directory = tags.map((tag) => {
    const { length } = tables[tag];
    const entry = Buffer.concat([
      Buffer.from(tag, "latin1"),
      u32(checksum(padded(tables[tag]))),
      u32(offset),
      u32(length),
    ]);
    if (tag === "head") headAt = offset;
    offset += padded(tables[tag]).length;
    return entry;
  });
  const file = Buffer.concat([
    u32(0x00010000),
    u16(tags.length, 64, 2, tags.length * 16 - 64),
    ...directory,
    ...tags.map((tag) => padded(tables[tag])),
  ]);
  file.writeUInt32BE((0xb1b0afba - checksum(file)) >>> 0, headAt + 8);
  return file;
}

/** The font as one file uses it: `show()` its words, then `write()` it once they are all in. */
export class EmbeddedFont {
  chars = [];

  /** `text` as a hexadecimal string of glyphs, for `Tj`. */
  show(text) {
    const ids = [...text].map((char) => {
      if (!this.chars.includes(char)) this.chars.push(char);
      return (this.chars.indexOf(char) + 1).toString(16).padStart(4, "0");
    });
    return `<${ids.join("")}>`;
  }

  /** Writes the font to `file`, as the object `ref`. */
  write(file, ref) {
    // Glyph 0 is the box for a missing letter, which nothing here shows.
    const box = [
      [100, 0],
      [100, 1400],
      [900, 1400],
      [900, 0],
    ].map(([x, y]) => ({ x, y, on: 1 }));
    const list = [
      { advance: 1000, contours: [box] },
      ...this.chars.map(glyphOf),
    ];
    const data = trueType(list);
    const em = (value) => Math.round((value * 1000) / UNITS);
    const name = "CLOVER+GoogleSansFlex-Regular";
    const descriptor = file.add(
      dict({
        Type: "/FontDescriptor",
        FontName: `/${name}`,
        Flags: 4,
        FontBBox: `[${boxOf(list.flatMap(({ contours }) => contours))
          .map(em)
          .join(" ")}]`,
        ItalicAngle: 0,
        Ascent: em(ASCENT),
        Descent: em(DESCENT),
        CapHeight: em(CAP_HEIGHT),
        StemV: 80,
        FontFile2: file.stream({ Length1: data.length }, data),
      }),
    );
    const descendant = file.add(
      dict({
        Type: "/Font",
        Subtype: "/CIDFontType2",
        BaseFont: `/${name}`,
        CIDSystemInfo:
          "<< /Registry (Adobe) /Ordering (Identity) /Supplement 0 >>",
        FontDescriptor: descriptor,
        CIDToGIDMap: "/Identity",
        W: `[0 [${list.map(({ advance }) => em(advance)).join(" ")}]]`,
      }),
    );
    const maps = this.chars.map(
      (char, i) =>
        `<${(i + 1).toString(16).padStart(4, "0")}> <${char.charCodeAt(0).toString(16).padStart(4, "0")}>`,
    );
    const blocks = [];
    for (let i = 0; i < maps.length; i += 100) {
      const block = maps.slice(i, i + 100);
      blocks.push(
        `${block.length} beginbfchar\n${block.join("\n")}\nendbfchar`,
      );
    }
    const toUnicode = file.stream(
      {},
      `/CIDInit /ProcSet findresource begin
12 dict begin
begincmap
/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def
/CMapName /Adobe-Identity-UCS def
/CMapType 2 def
1 begincodespacerange
<0000> <ffff>
endcodespacerange
${blocks.join("\n")}
endcmap
CMapName currentdict /CMap defineresource pop
end
end`,
    );
    file.set(
      ref,
      dict({
        Type: "/Font",
        Subtype: "/Type0",
        BaseFont: `/${name}`,
        Encoding: "/Identity-H",
        DescendantFonts: `[${descendant}]`,
        ToUnicode: toUnicode,
      }),
    );
  }
}

/**
 * Writes the test PDFs beside this folder: `node packages/clover/src/fixtures/pdf/make/make.mjs`.
 * What each holds, and its rights, are in the README there. Every one but `jpeg2000.pdf`
 * comes out the same, byte for byte, on any machine, and `fixtures.test.ts` makes them
 * again to say so. `jpeg2000.pdf` needs macOS, whose `sips` encodes its picture, and is
 * left as it is anywhere else.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync, crc32 } from "node:zlib";

import { PdfDocument, toAddress, toPlace } from "./document.mjs";
import { PdfFile, dict, num, str } from "./file.mjs";
import { widthOf } from "./font.mjs";
import { jbig2 } from "./jbig2.mjs";
import { PALETTE, Sheet, landscapeAt, wrap } from "./raster.mjs";

const A4 = [595, 842];
const A5 = [420, 595];
const B5 = [499, 709];
/** The tagged PDF's margin, and the width between its margins. */
const LEFT = 48;
const WIDE = B5[0] - LEFT * 2;

/** A tagged PDF of three pages, "iii", 1 and 2. */
export function tagged() {
  const doc = new PdfDocument({
    title: "Paper and pages",
    lang: "en-US",
    tagged: true,
  });
  const cover = doc.page(...B5);
  const one = doc.page(...B5);
  const two = doc.page(...B5);
  doc.landscape("Landscape", 120, 75);
  const body = doc.tags;

  /** Where each heading is, by its words: its page, and its top. */
  const places = {};
  const heading = (page, level, text, y) => {
    const size = [22, 16, 12.5][level - 1];
    places[text] = [page, y - size];
    page.paragraph(body.add(`H${level}`), [text], {
      x: LEFT,
      y,
      width: WIDE,
      size,
      bold: true,
    });
    return y;
  };
  const words = (page, runs, y, props) =>
    page.paragraph(body.add("P", props), runs, { x: LEFT, y, width: WIDE });

  /** The running head and the page's number, neither of them the document's own words. */
  const furniture = (page, number) => {
    if (page !== cover)
      page.artifact(
        { Type: "/Pagination", Subtype: "/Header", Attached: "[/Top]" },
        () => {
          page.text("Paper and pages: running head", LEFT, 38, 8.5);
          page.line(LEFT, 45, LEFT + WIDE, 45);
        },
      );
    page.artifact(
      { Type: "/Pagination", Subtype: "/Footer", Attached: "[/Bottom]" },
      () => page.text(number, (B5[0] - widthOf(number, 9)) / 2, B5[1] - 28, 9),
    );
  };

  // Page iii: the title, and the contents.
  furniture(cover, "iii");
  let y = heading(cover, 1, "Paper and pages", 90);
  y = words(
    cover,
    [
      "How a sheet of paper becomes the pages of a book, in two short pages. A viewer such as Clover shows a book’s pages as ",
      { text: "IIIF resources", link: toAddress("https://iiif.io/") },
      ", and this file is one of its own, made to test how it reads a PDF.",
    ],
    y + 30,
  );
  y = heading(cover, 2, "Contents", y + 42) + 28;
  const contents = body.add("TOC");
  const entry = (list, text, page, indent = 0) => {
    const link = list.add("TOCI").add("Reference").add("Link");
    const x = LEFT + indent;
    const [end, edge] = [x + widthOf(text, 11), LEFT + WIDE];
    const dots = Math.floor((edge - end - 24) / widthOf(".", 11));
    cover.mark(link, () => cover.text(`${text} `, x, y, 11));
    cover.artifact(undefined, () =>
      cover.text(".".repeat(dots), end + 6, y, 11),
    );
    cover.mark(link, () => cover.text(page, edge - widthOf(page, 11), y, 11));
    cover.link(link, [[x, y - 11, edge - x, 15]], {
      entries: () => toPlace(...places[text]),
    });
    y += 22;
  };
  entry(contents, "Sheets", "1");
  const under = contents.add("TOC");
  entry(under, "Folding a sheet", "1", 18);
  entry(under, "Sizes of paper", "1", 18);
  entry(contents, "Pictures", "2");

  // Page 1: sheets, a list in a list, a passage in French, and the table's first rows.
  furniture(one, "1");
  y = heading(one, 2, "Sheets", 80);
  y = words(
    one,
    [
      "A book is printed on large sheets, several pages to a side. Each sheet is folded, and its folds are cut, so that its pages follow one another.",
    ],
    y + 24,
  );
  y = heading(one, 3, "Folding a sheet", y + 34);
  y =
    words(
      one,
      ["A format is named for how often its sheet is folded:"],
      y + 22,
    ) + 21;
  const item = (list, label, text, indent) => {
    const li = list.add("LI");
    one.mark(li.add("Lbl"), () => one.text(label, LEFT + indent, y, 11));
    const inside = li.add("LBody");
    one.paragraph(inside, [text], {
      x: LEFT + indent + 14,
      y,
      width: WIDE - indent - 14,
    });
    y += 19;
    return inside;
  };
  const numbered = { A: "<< /O /List /ListNumbering /Decimal >>" };
  const bulleted = { A: "<< /O /List /ListNumbering /Disc >>" };
  const list = body.add("L", bulleted);
  item(list, "•", "Folio: once, for two leaves.", 8);
  const quarto = item(list, "•", "Quarto: twice, for four leaves.", 8);
  const folds = quarto.add("L", numbered);
  item(folds, "1.", "The first fold is across the long side.", 30);
  item(folds, "2.", "The second is across the first.", 30);
  item(list, "•", "Octavo: three times, for eight leaves.", 8);
  y = words(
    one,
    [
      "En français, une feuille pliée une fois donne un in-folio, deux fois un in-quarto, trois fois un in-octavo.",
    ],
    y + 8,
    { Lang: str("fr") },
  );
  y = heading(one, 3, "Sizes of paper", y + 34);
  y = words(
    one,
    [
      "Most of the world cuts paper to one standard, ISO 216. A sheet of any size, cut in half across its long side, gives two of the next, each the same shape.",
    ],
    y + 22,
  );
  const table = sizes(body, one, two);
  table.start(y + 34);

  // Page 2: the table's last rows, a figure, and a link back.
  furniture(two, "2");
  y = heading(two, 2, "Pictures", table.rest(66) + 40);
  y = words(
    two,
    [
      "A picture may be printed with the words or on sheets of its own. The one below is flat color, one ink over another.",
    ],
    y + 24,
  );
  const top = y + 18;
  const foot = B5[1] - top - 120;
  const figure = body.add("Figure", {
    Alt: str("A low sun over two green hills and a yellow field"),
    A: `<< /O /Layout /Placement /Block /BBox [${LEFT} ${num(foot)} ${LEFT + 192} ${num(foot + 120)}] >>`,
  });
  two.mark(figure, () => two.image("Landscape", LEFT, top, 192, 120));
  y = two.paragraph(
    figure.add("Caption"),
    ["Figure 1. A landscape in five colors."],
    { x: LEFT, y: top + 138, width: WIDE, size: 10 },
  );
  words(
    two,
    [
      "How its sheet was folded is under ",
      { text: "Folding a sheet", link: { Dest: str("folding") } },
      ", on page 1.",
    ],
    y + 32,
  );
  doc.names.folding = toPlace(...places["Folding a sheet"]).Dest;
  return doc.bytes({ labels: "0 << /S /r /St 3 >> 1 << /S /D >>" });
}

/** The table of paper sizes, which starts at one page's foot and ends on the next. */
function sizes(body, first, second) {
  const COLUMNS = [0, 112, 192, 298, WIDE];
  const ROW = 26;
  const table = body.add("Table", {
    A: `<< /O /Table /Summary ${str("Each size’s width and height, by series.")} >>`,
  });
  const header = (parent, id, scope, spans = "") =>
    parent.add("TH", {
      ID: str(id),
      A: `<< /O /Table /Scope /${scope}${spans} >>`,
    });
  const cell = (page, tag, text, column, y, bold) =>
    page.mark(tag, () =>
      page.text(text, LEFT + COLUMNS[column] + 6, y + 17, 10, { bold }),
    );
  const rules = (page, lines) =>
    page.artifact({ Type: "/Layout" }, () =>
      lines.forEach(([x0, y0, x1, y1]) =>
        page.line(LEFT + x0, y0, LEFT + x1, y1),
      ),
    );
  const across = (y, from = 0) => [COLUMNS[from], y, WIDE, y];
  const down = (top, foot) =>
    COLUMNS.map((x, i) => [x, i === 3 ? top.inner : top.outer, x, foot]);

  /** The two rows of column headers: tags the first time, and an artifact after it. */
  const heads = (page, y, tags) => {
    const place = (tag, ...at) => {
      if (tags) cell(page, tag, ...at, true);
      else
        page.text(at[0], LEFT + COLUMNS[at[1]] + 6, at[2] + 17, 10, {
          bold: true,
        });
    };
    const [upper, lower] = [tags?.add("TR"), tags?.add("TR")];
    const th = (row, ...of) => row && header(row, ...of);
    const two = " /RowSpan 2";
    place(th(upper, "series", "Column", two), "Series", 0, y);
    place(th(upper, "size", "Column", two), "Size", 1, y);
    place(
      th(upper, "millimeters", "Column", " /ColSpan 2"),
      "Millimeters",
      2,
      y,
    );
    place(th(lower, "width", "Column"), "Width", 2, y + ROW);
    place(th(lower, "height", "Column"), "Height", 3, y + ROW);
  };

  /** A size's row: its name, a header of the row, then its width and height. */
  const row = (page, rows, series, [name, width, height], y, spanning) => {
    const tr = spanning ?? rows.add("TR");
    cell(page, header(tr, name, "Row"), name, 1, y, true);
    [
      [width, "width", 2],
      [height, "height", 3],
    ].forEach(([value, of, column]) =>
      cell(
        page,
        tr.add("TD", {
          A: `<< /O /Table /Headers [${["millimeters", of, series, name].map(str).join(" ")}] >>`,
        }),
        value,
        column,
        y,
      ),
    );
  };
  /** The words of a series' cell, over the rows it spans. */
  const series = (page, tag, lines, y) =>
    page.mark(tag, () =>
      lines.forEach((line, i) =>
        page.text(line, LEFT + 6, y + 17 + i * 15, 10, { bold: true }),
      ),
    );

  let rows;
  let seriesA;
  return {
    /** Its caption and first rows, at the first page's foot. */
    start(y) {
      first.paragraph(table.add("Caption"), ["Table 1. Sheets of paper."], {
        x: LEFT,
        y,
        width: WIDE,
        size: 10,
      });
      const top = y + 10;
      heads(first, top, table.add("THead"));
      rows = table.add("TBody");
      const at = top + ROW * 2;
      const tr = rows.add("TR");
      seriesA = header(tr, "a", "Row", " /RowSpan 4");
      series(first, seriesA, ["A series: each ", "sheet is half the "], at);
      row(first, rows, "a", ["A3", "297", "420"], at, tr);
      row(first, rows, "a", ["A4", "210", "297"], at + ROW);
      rules(first, [
        across(top),
        [COLUMNS[2], top + ROW, WIDE, top + ROW],
        across(at),
        across(at + ROW, 1),
        ...down({ outer: top, inner: top + ROW }, at + ROW * 2),
      ]);
    },
    /** The rows after it, from `top`, and where the table ends. */
    rest(top) {
      second.artifact({ Type: "/Pagination" }, () => heads(second, top));
      const at = top + ROW * 2;
      series(second, seriesA, ["one before it"], at);
      row(second, rows, "a", ["A5", "148", "210"], at);
      row(second, rows, "a", ["A6", "105", "148"], at + ROW);
      const next = at + ROW * 2;
      const tr = rows.add("TR");
      series(
        second,
        header(tr, "b", "Row", " /RowSpan 3"),
        ["B series: sizes ", "between those of ", "the A series"],
        next,
      );
      row(second, rows, "b", ["B4", "250", "353"], next, tr);
      row(second, rows, "b", ["B5", "176", "250"], next + ROW);
      const foot = next + ROW * 3;
      row(second, rows, "b", ["B6", "125", "176"], foot - ROW);
      rules(second, [
        across(top),
        [COLUMNS[2], top + ROW, WIDE, top + ROW],
        across(at),
        across(at + ROW, 1),
        across(next),
        across(next + ROW, 1),
        across(next + ROW * 2, 1),
        across(foot),
        ...down({ outer: top, inner: top + ROW }, foot),
      ]);
      return foot;
    },
  };
}

/** An untagged PDF of two pages, its links each of a kind of their own. */
export function untagged() {
  const doc = new PdfDocument({ title: "Links without tags", lang: "en-US" });
  const page = doc.page(...A5);
  const last = doc.page(...A5);
  doc.landscape("Landscape", 120, 75);
  const at = { x: 40, width: A5[0] - 80 };
  page.paragraph(undefined, ["Links without tags"], {
    ...at,
    y: 60,
    size: 18,
    bold: true,
  });
  page.paragraph(
    undefined,
    [
      "This file has no tags. The first link goes to an address, ",
      {
        text: "iiif.io",
        link: {
          ...toAddress("https://iiif.io/"),
          Border: "[0 0 1]",
          C: "[0.8 0.2 0.1]",
        },
      },
      ", and has a border of its own.",
    ],
    { ...at, y: 90 },
  );
  page.paragraph(
    undefined,
    ["The next is over a picture, and has no words of its own:"],
    { ...at, y: 140 },
  );
  page.image("Landscape", 40, 154, 160, 100);
  page.link(undefined, [[40, 154, 160, 100]], {
    entries: toAddress("https://iiif.io/api/image/3.0/"),
  });
  page.paragraph(
    undefined,
    [
      "The next begins at the end of one line and ends on another: ",
      {
        text: "the IIIF Presentation API, version 3.0",
        link: toAddress("https://iiif.io/api/presentation/3.0/"),
      },
      ".",
    ],
    { ...at, y: 284 },
  );
  page.paragraph(
    undefined,
    [
      "One has an address relative to this file’s, ",
      { text: "notes.html", link: toAddress("notes.html") },
      ". One goes to ",
      { text: "the second page", link: toPlace(last) },
      ". And one is an action a viewer names, not an address: ",
      { text: "Next page", link: { A: "<< /S /Named /N /NextPage >>" } },
      ".",
    ],
    { ...at, y: 340 },
  );
  last.paragraph(undefined, ["The second page"], {
    ...at,
    y: 60,
    size: 18,
    bold: true,
  });
  last.paragraph(undefined, ["A link on the first page comes here."], {
    ...at,
    y: 90,
  });
  return doc.bytes();
}

/** Three pages, each turned by `/Rotate`, its words upright once turned. */
export function turned() {
  const doc = new PdfDocument({ title: "Turned pages", lang: "en-US" });
  for (const turn of [90, 180, 270]) {
    const page = doc.page(...(turn === 180 ? A5 : [A5[1], A5[0]]), turn);
    const at = { x: 40, width: page.width - 80 };
    page.paragraph(undefined, [`Turned ${turn} degrees`], {
      ...at,
      y: 60,
      size: 18,
      bold: true,
    });
    page.paragraph(
      undefined,
      [
        "This page lies on its sheet another way round, and stands upright once a viewer turns it. It has ",
        { text: "a link", link: toAddress("https://iiif.io/") },
        " in its words.",
      ],
      { ...at, y: 90 },
    );
  }
  return doc.bytes();
}

/** Five pages, no two of one size. */
export function sizesOfPage() {
  const doc = new PdfDocument({ title: "Mixed page sizes", lang: "en-US" });
  for (const [name, width, height] of [
    ["A4, upright", 595, 842],
    ["A5, on its side", 595, 420],
    ["US Letter, upright", 612, 792],
    ["A3, a foldout", 1191, 842],
    ["A narrow slip", 200, 600],
  ]) {
    const page = doc.page(width, height);
    const at = { x: 24, width: width - 48 };
    const foot = page.paragraph(undefined, [name], {
      ...at,
      y: 50,
      size: 16,
      bold: true,
    });
    page.paragraph(undefined, [`${width} by ${height} points.`], {
      ...at,
      y: foot + 24,
    });
    page.line(12, 12, width - 12, 12);
    page.line(12, height - 12, width - 12, height - 12);
    page.line(12, 12, 12, height - 12);
    page.line(width - 12, 12, width - 12, height - 12);
  }
  return doc.bytes();
}

/** A PDF of one page that is all one picture, as a scanner makes. */
function scan({ title, page: [width, height], image, data }) {
  const file = new PdfFile();
  const pages = file.ref();
  const picture = file.stream(
    { Type: "/XObject", Subtype: "/Image", ...image },
    data,
  );
  const page = file.add(
    dict({
      Type: "/Page",
      Parent: pages,
      MediaBox: `[0 0 ${width} ${height}]`,
      Resources: `<< /XObject << /Scan ${picture} >> >>`,
      Contents: file.stream({}, `q ${width} 0 0 ${height} 0 0 cm /Scan Do Q`),
    }),
  );
  file.set(pages, dict({ Type: "/Pages", Count: 1, Kids: `[${page}]` }));
  const root = file.add(
    dict({ Type: "/Catalog", Pages: pages, Lang: str("en-US") }),
  );
  const info = file.add(
    dict({ Title: str(title), Producer: str("Clover's test PDFs") }),
  );
  return file.bytes({ root, info });
}

const SCANNED = [
  "This page is a picture of words, and has no words of its own: nothing in it can be read aloud, searched or selected.",
  "It is black and white, one dot in every 150th of an inch, and lay a little askew on the glass, as pages do. The specks are dust.",
  "Its dots are packed as JBIG2, which PDFs of scanned books use, and which a browser cannot show by itself.",
];

/** A page scanned in black and white, packed as JBIG2. */
export function scanned() {
  const [width, height] = [1240, 1754];
  const sheet = new Sheet(width, height);
  const turn = 0.006;
  sheet.text("A scanned page", 150, 220, 62, { turn });
  let y = 320;
  for (const paragraph of SCANNED) {
    for (const line of wrap(paragraph, 30, width - 300)) {
      sheet.text(line, 150, y, 30, { turn });
      y += 46;
    }
    y += 24;
  }
  // The dust, in the same places each time.
  let seed = 7;
  const random = (n) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
  for (let i = 0; i < 90; i++) {
    const [x, top, size] = [random(width - 3), random(height - 3), random(3)];
    for (let j = 0; j <= size; j++)
      sheet.dots[(top + (j >> 1)) * width + x + (j & 1)] = 1;
  }
  return scan({
    title: "A scanned page, in JBIG2",
    page: A4,
    image: {
      Width: width,
      Height: height,
      ColorSpace: "/DeviceGray",
      BitsPerComponent: 1,
      Filter: "/JBIG2Decode",
    },
    data: jbig2(sheet),
  });
}

/** A page scanned in color, packed as JPEG 2000 by macOS. */
export function jpeg2000() {
  const [width, height] = [600, 850];
  // The words three times too large, so that their edges come out gray.
  const sheet = new Sheet(width * 3, height * 3);
  sheet.text("A page in color", 60 * 3, 90 * 3, 40 * 3);
  let y = 145;
  for (const line of wrap(
    "This page is a picture, packed as JPEG 2000, which PDFs of scanned books use. Few browsers can show one by themselves.",
    19,
    width - 120,
  )) {
    sheet.text(line, 60 * 3, y * 3, 19 * 3);
    y += 29;
  }
  const pixels = Buffer.alloc((width * 3 + 1) * height);
  for (let row = 0; row < height; row++)
    for (let x = 0; x < width; x++) {
      let ink = 0;
      for (let i = 0; i < 9; i++)
        ink +=
          sheet.dots[
            (row * 3 + Math.floor(i / 3)) * width * 3 + x * 3 + (i % 3)
          ];
      const [u, v] = [(x - 60) / 480, (row - 300) / 300];
      const inside = u >= 0 && u < 1 && v >= 0 && v < 1;
      const color = inside ? landscapeAt(u, v) * 3 : -1;
      for (let channel = 0; channel < 3; channel++) {
        const ground = inside
          ? PALETTE[color + channel]
          : [247, 243, 232][channel];
        pixels[row * (width * 3 + 1) + 1 + x * 3 + channel] = Math.round(
          ground * (1 - ink / 9) + 30 * (ink / 9),
        );
      }
    }
  const folder = mkdtempSync(join(tmpdir(), "clover-pdf-"));
  try {
    const [from, to] = ["page.png", "page.jp2"].map((name) =>
      join(folder, name),
    );
    writeFileSync(from, png(width, height, pixels));
    execFileSync("/usr/bin/sips", [
      ...["-s", "format", "jp2"],
      ...["-s", "formatOptions", "20"],
      ...[from, "--out", to],
    ]);
    return scan({
      title: "A page in color, in JPEG 2000",
      page: [420, 595],
      image: { Width: width, Height: height, Filter: "/JPXDecode" },
      data: readFileSync(to),
    });
  } finally {
    rmSync(folder, { recursive: true });
  }
}

/** An RGB picture as PNG, for `sips` to read: `rows` each start with a zero. */
function png(width, height, rows) {
  const u32 = (n) => {
    const bytes = Buffer.alloc(4);
    bytes.writeUInt32BE(n);
    return bytes;
  };
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
    return Buffer.concat([u32(data.length), body, u32(crc32(body))]);
  };
  return Buffer.concat([
    Buffer.from("\x89PNG\r\n\x1a\n", "latin1"),
    chunk(
      "IHDR",
      Buffer.concat([u32(width), u32(height), Buffer.from([8, 2, 0, 0, 0])]),
    ),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** The opening of _I Am a Cat_ (Natsume Sōseki, 1905), in the public domain. */
export const JAPANESE = [
  "吾輩は猫である",
  "吾輩は猫である。名前はまだ無い。",
  "どこで生れたかとんと見当がつかぬ。",
  "何でも薄暗いじめじめした所で",
  "ニャーニャー泣いていた事だけは記憶している。",
];

/** Japanese in Shift JIS, by one of Adobe's own maps, in a font the file does not carry. */
export function japanese() {
  const file = new PdfFile();
  const pages = file.ref();
  const name = "/HeiseiMin-W3";
  const descriptor = file.add(
    dict({
      Type: "/FontDescriptor",
      FontName: name,
      Flags: 6,
      FontBBox: "[-123 -257 1001 910]",
      ItalicAngle: 0,
      Ascent: 723,
      Descent: -241,
      CapHeight: 709,
      StemV: 69,
    }),
  );
  const descendant = file.add(
    dict({
      Type: "/Font",
      Subtype: "/CIDFontType0",
      BaseFont: name,
      CIDSystemInfo: "<< /Registry (Adobe) /Ordering (Japan1) /Supplement 2 >>",
      FontDescriptor: descriptor,
      DW: 1000,
      W: "[231 389 500]",
    }),
  );
  const font = file.add(
    dict({
      Type: "/Font",
      Subtype: "/Type0",
      BaseFont: `${name}-90ms-RKSJ-H`,
      Encoding: "/90ms-RKSJ-H",
      DescendantFonts: `[${descendant}]`,
    }),
  );
  const [title, ...lines] = JAPANESE.map(shiftJis);
  const ops = [
    `BT /F1 22 Tf 1 0 0 1 40 520 Tm <${title}> Tj ET`,
    ...lines.map(
      (line, i) => `BT /F1 13 Tf 1 0 0 1 40 ${475 - i * 24} Tm <${line}> Tj ET`,
    ),
    `BT /F1 11 Tf 1 0 0 1 40 350 Tm ${str("Shift JIS, 90ms-RKSJ-H")} Tj ET`,
  ];
  const page = file.add(
    dict({
      Type: "/Page",
      Parent: pages,
      MediaBox: `[0 0 ${A5.join(" ")}]`,
      Resources: `<< /Font << /F1 ${font} >> >>`,
      Contents: file.stream({}, ops.join("\n")),
    }),
  );
  file.set(pages, dict({ Type: "/Pages", Count: 1, Kids: `[${page}]` }));
  const root = file.add(
    dict({ Type: "/Catalog", Pages: pages, Lang: str("ja") }),
  );
  const info = file.add(
    dict({ Title: str(JAPANESE[0]), Producer: str("Clover's test PDFs") }),
  );
  return file.bytes({ root, info });
}

/** `text` in Shift JIS, as hexadecimal, by the decoder Node has turned round. */
function shiftJis(text) {
  const decoder = new TextDecoder("shift_jis");
  const codes = new Map();
  for (let lead = 0x81; lead <= 0xfc; lead++)
    for (let trail = 0x40; trail <= 0xfc; trail++) {
      const char = decoder.decode(Uint8Array.of(lead, trail));
      if (char.length === 1 && !codes.has(char))
        codes.set(char, ((lead << 8) | trail).toString(16));
    }
  return [...text]
    .map((char) => {
      if (!codes.has(char)) throw new Error(`Shift JIS has no ${char}`);
      return codes.get(char);
    })
    .join("");
}

/** The files, by name; `jpeg2000.pdf` apart, as only a Mac can make it. */
export const FILES = {
  "tagged.pdf": tagged,
  "untagged.pdf": untagged,
  "turned.pdf": turned,
  "mixed-sizes.pdf": sizesOfPage,
  "jbig2.pdf": scanned,
  "japanese.pdf": japanese,
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = { ...FILES };
  if (process.platform === "darwin") files["jpeg2000.pdf"] = jpeg2000;
  for (const [name, make] of Object.entries(files)) {
    const bytes = make();
    writeFileSync(new URL(`../${name}`, import.meta.url), bytes);
    console.log(`${name}: ${bytes.length} bytes`);
  }
}

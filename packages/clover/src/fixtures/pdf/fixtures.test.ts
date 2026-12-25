// @vitest-environment node
import { readFileSync, readdirSync } from "node:fs";

import { FILES, JAPANESE } from "./make/make.mjs";

/**
 * That each test PDF has what `README.md` says, read with no PDF library: the later tests
 * rest on these files, so nothing here may rest on what they test.
 */

const file = (name: string) =>
  readFileSync(new URL(`./${name}`, import.meta.url));

/** A PDF's objects, by the cross-reference table at its end, and what is asked of them. */
function read(name: string) {
  const text = file(name).toString("latin1");
  const table = text.slice(Number(/startxref\n(\d+)\n%%EOF\n$/.exec(text)![1]));
  expect(table).toMatch(/^xref\n/);
  const objects = [...table.matchAll(/^(\d{10}) 00000 n $/gm)].map(
    ([, offset], i) => {
      const at = text.slice(Number(offset));
      expect(at.startsWith(`${i + 1} 0 obj\n`)).toBe(true);
      return at.slice(at.indexOf("\n") + 1, at.indexOf("\nendobj\n"));
    },
  );
  const object = (ref: string) => objects[parseInt(ref, 10) - 1];
  const catalog = object(/\/Root (\d+)/.exec(table)![1]);
  const get = (body: string, key: string) =>
    new RegExp(`/${key} (\\d+) 0 R`).exec(body)?.[1];
  const refs = (list = "") =>
    [...list.matchAll(/(\d+) 0 R/g)].map(([, ref]) => ref);
  const pages = refs(
    /\/Kids \[(.*?)\]/.exec(object(get(catalog, "Pages")!))![1],
  ).map(object);
  return {
    text,
    objects,
    object,
    catalog,
    get,
    refs,
    pages,
    sizes: pages.map((page) => /\/MediaBox \[0 0 (.*?)\]/.exec(page)![1]),
    content: pages.map((page) => object(get(page, "Contents")!)),
    links: pages.map((page) =>
      refs(/\/Annots \[(.*?)\]/.exec(page)?.[1]).map(object),
    ),
  };
}

type Pdf = ReturnType<typeof read>;

/** Shown text, by the font's own map from its glyphs back to words. */
function wordsOf(pdf: Pdf, content: string) {
  const map = pdf.objects.find((body) => body.includes("beginbfchar"))!;
  const chars = new Map(
    [...map.matchAll(/^<(\w{4})> <(\w{4})>$/gm)].map(([, glyph, char]) => [
      glyph,
      String.fromCharCode(parseInt(char, 16)),
    ]),
  );
  return [...content.matchAll(/<(\w+)> Tj/g)]
    .map(([, glyphs]) => glyphs.replace(/\w{4}/g, (id) => chars.get(id)!))
    .join("|");
}

/** The tags, each `Type`, or `Type "words"` where it marks content. */
function tagsOf(pdf: Pdf) {
  const marked = pdf.content.map(
    (content) =>
      new Map(
        [...content.matchAll(/\/MCID (\d+) >> BDC\n([\s\S]*?)\nEMC/g)].map(
          ([, id, body]) => [id, wordsOf(pdf, body)],
        ),
      ),
  );
  const pageRefs = pdf.refs(
    /\/Kids \[(.*?)\]/.exec(pdf.object(pdf.get(pdf.catalog, "Pages")!))![1],
  );
  const all: Array<{
    type: string;
    body: string;
    words: string;
    within: string[];
    pages: number[];
    links: number;
  }> = [];
  const visit = (ref: string, within: string[]) => {
    const body = pdf.object(ref);
    const type = /\/S \/(\w+)/.exec(body)![1];
    const kids = body.slice(body.indexOf("/K ["));
    const content = [...kids.matchAll(/\/MCR \/Pg (\d+) 0 R \/MCID (\d+)/g)];
    all.push({
      type,
      body,
      words: content
        .map(([, page, id]) => marked[pageRefs.indexOf(page)].get(id))
        .join("|"),
      within,
      pages: [...new Set(content.map(([, page]) => pageRefs.indexOf(page)))],
      links: kids.split("/OBJR").length - 1,
    });
    for (const kid of pdf.refs(kids.replace(/<<.*?>>/g, "")))
      visit(kid, [...within, type]);
  };
  const root = pdf.object(pdf.get(pdf.catalog, "StructTreeRoot")!);
  visit(pdf.get(root, "K")!, []);
  return all;
}

const NAMES = [...Object.keys(FILES), "jpeg2000.pdf"].sort();

test("the folder has the files the script makes, and each is small", () => {
  const found = readdirSync(new URL(".", import.meta.url)).filter((name) =>
    name.endsWith(".pdf"),
  );
  expect(found.sort()).toEqual(NAMES);
  const sizes = NAMES.map((name) => file(name).length);
  expect(Math.max(...sizes)).toBeLessThan(60_000);
  expect(sizes.reduce((sum, size) => sum + size)).toBeLessThan(250_000);
});

test.each(Object.keys(FILES))("the script makes %s as it is", (name) => {
  expect(FILES[name as keyof typeof FILES]().equals(file(name))).toBe(true);
});

test.each(NAMES)("%s has a title and a language, and no date or id", (name) => {
  const { text, catalog } = read(name);
  expect(text).toMatch(/^%PDF-1\.7\n/);
  expect(text).toMatch(/\/Title [(<]/);
  expect(catalog).toMatch(/\/Lang \((en-US|ja)\)/);
  expect(text).not.toMatch(/\/CreationDate|\/ModDate|\/ID \[/);
});

describe("tagged.pdf", () => {
  const pdf = read("tagged.pdf");
  const tags = tagsOf(pdf);
  const of = (type: string) => tags.filter((tag) => tag.type === type);

  test("has three pages, labeled iii, 1 and 2, and is marked as tagged", () => {
    expect(pdf.sizes).toEqual(["499 709", "499 709", "499 709"]);
    expect(pdf.catalog).toContain(
      "/PageLabels << /Nums [0 << /S /r /St 3 >> 1 << /S /D >>] >>",
    );
    expect(pdf.catalog).toContain("/MarkInfo << /Marked true >>");
    expect(pdf.catalog).toContain("/DisplayDocTitle true");
    expect(pdf.text).toContain("/Title (Paper and pages)");
  });

  test("has headings at three levels, in order", () => {
    expect(
      tags
        .filter(({ type }) => /^H\d$/.test(type))
        .map(({ type, words }) => `${type} ${words}`),
    ).toEqual([
      "H1 Paper and pages",
      "H2 Contents",
      "H2 Sheets",
      "H3 Folding a sheet",
      "H3 Sizes of paper",
      "H2 Pictures",
    ]);
  });

  test("has a contents page, one part of it inside another", () => {
    const entries = of("Link").filter(({ within }) => within.includes("TOC"));
    expect(
      entries.map(({ words, within, links }) => [
        words,
        within.filter((type) => type === "TOC").length,
        links,
      ]),
    ).toEqual([
      ["Sheets |1", 1, 1],
      ["Folding a sheet |1", 2, 1],
      ["Sizes of paper |1", 2, 1],
      ["Pictures |2", 1, 1],
    ]);
    expect(of("TOCI")).toHaveLength(4);
  });

  test("has a list inside a list", () => {
    const depth = ({ within }: (typeof tags)[number]) =>
      within.filter((type) => type === "L").length;
    expect(of("L").map(depth)).toEqual([0, 1]);
    expect(of("LI").map(depth)).toEqual([1, 1, 2, 2, 1]);
    expect(of("Lbl").map(({ words }) => words)).toEqual([
      "•",
      "•",
      "1.",
      "2.",
      "•",
    ]);
  });

  test("has a passage in French in a document in English", () => {
    expect(pdf.catalog).toContain("/Lang (en-US)");
    const [french] = tags.filter(({ body }) => body.includes("/Lang (fr)"));
    expect(french.type).toBe("P");
    expect(french.words).toMatch(/^En français/);
  });

  test("has a table whose headers and spanned cell run over two pages", () => {
    const headers = of("TH").map(({ body, words, pages }) => [
      words.replace(/\|/g, ""),
      /\/Scope \/(\w+)/.exec(body)![1],
      /\/(?:Row|Col)Span \d/.exec(body)?.[0],
      pages,
    ]);
    expect(headers).toEqual([
      ["Series", "Column", "/RowSpan 2", [1]],
      ["Size", "Column", "/RowSpan 2", [1]],
      ["Millimeters", "Column", "/ColSpan 2", [1]],
      ["Width", "Column", undefined, [1]],
      ["Height", "Column", undefined, [1]],
      [
        "A series: each sheet is half the one before it",
        "Row",
        "/RowSpan 4",
        [1, 2],
      ],
      ["A3", "Row", undefined, [1]],
      ["A4", "Row", undefined, [1]],
      ["A5", "Row", undefined, [2]],
      ["A6", "Row", undefined, [2]],
      [
        "B series: sizes between those of the A series",
        "Row",
        "/RowSpan 3",
        [2],
      ],
      ["B4", "Row", undefined, [2]],
      ["B5", "Row", undefined, [2]],
      ["B6", "Row", undefined, [2]],
    ]);
    // Each number's cell names headers the table has.
    const ids = of("TH").map(({ body }) => /\/ID (\(\w+\))/.exec(body)![1]);
    const cells = of("TD").map(({ body, words }) => {
      const named = /\/Headers \[(.*?)\]/.exec(body)![1].split(" ");
      expect(named.every((id) => ids.includes(id))).toBe(true);
      return [...named, words].join(" ");
    });
    expect(cells).toHaveLength(14);
    expect(cells[4]).toBe("(millimeters) (width) (a) (A5) 148");
    expect(cells[13]).toBe("(millimeters) (height) (b) (B6) 176");
    expect(of("Table")).toHaveLength(1);
    expect(of("Table")[0].body).toContain("/Summary <feff");
    expect(of("TR")).toHaveLength(9);
  });

  test("has a figure with alternative text and a caption", () => {
    const [figure, ...others] = of("Figure");
    expect(others).toEqual([]);
    expect(figure.body).toContain(
      "/Alt (A low sun over two green hills and a yellow field)",
    );
    expect(
      of("Caption").map(({ within, words }) => [within.at(-1), words]),
    ).toEqual([
      ["Table", "Table 1. Sheets of paper."],
      ["Figure", "Figure 1. A landscape in five colors."],
    ]);
  });

  test("has a link out, links in, and one by a name", () => {
    expect(
      pdf.links.map((links) =>
        links.map(
          (link) => /\/URI \(.*?\)|\/Dest (?:\(.*?\)|\[)/.exec(link)![0],
        ),
      ),
    ).toEqual([
      ["/URI (https://iiif.io/)", "/Dest [", "/Dest [", "/Dest [", "/Dest ["],
      [],
      ["/Dest (folding)"],
    ]);
    expect(pdf.catalog).toContain("/Dests << /Names [(folding) [");
  });

  test("marks the running head, the page numbers and repeated headers", () => {
    const artifacts = pdf.content.map((content) =>
      [
        ...content.matchAll(
          /\/Artifact << \/Type \/Pagination.*\n([^]*?)\nEMC/g,
        ),
      ].map(([, body]) => wordsOf(pdf, body)),
    );
    expect(artifacts).toEqual([
      ["iii"],
      ["Paper and pages: running head", "1"],
      [
        "Paper and pages: running head",
        "2",
        "Series|Size|Millimeters|Width|Height",
      ],
    ]);
    // Nothing on a page is outside a tag and outside an artifact.
    for (const content of pdf.content)
      expect(
        content
          .replace(/^\/.*(BDC|BMC)\n[^]*?\nEMC$/gm, "")
          .replace(/^.*\nstream\n|\nendstream$/g, "")
          .trim(),
      ).toBe("");
  });
});

test("untagged.pdf has no tags, and a link of each kind", () => {
  const pdf = read("untagged.pdf");
  expect(pdf.text).not.toMatch(/\/StructTreeRoot|\/MCID|\/MarkInfo/);
  expect(pdf.sizes).toEqual(["420 595", "420 595"]);
  const [links, none] = pdf.links;
  expect(none).toEqual([]);
  expect(
    links.map((link) => [
      /\/URI \((.*?)\)|\/N \/(\w+)|\/(Dest)/.exec(link)!.slice(1).find(Boolean),
      // Eight numbers to a quadrilateral.
      (/\/QuadPoints \[(.*?)\]/.exec(link)?.[1].split(" ").length ?? 0) / 8,
      /\/Border \[(.*?)\]/.exec(link)![1],
    ]),
  ).toEqual([
    ["https://iiif.io/", 0, "0 0 1"],
    ["https://iiif.io/api/image/3.0/", 0, "0 0 0"],
    ["https://iiif.io/api/presentation/3.0/", 2, "0 0 0"],
    ["notes.html", 0, "0 0 0"],
    ["Dest", 2, "0 0 0"],
    ["NextPage", 0, "0 0 0"],
  ]);
  expect(pdf.text).not.toContain("/Contents (");
  // The second link lies over the picture, exactly.
  const [, width, height, left, foot] =
    /q (\d+) 0 0 (\d+) (\d+) (\d+) cm \/Landscape Do/
      .exec(pdf.content[0])!
      .map(Number);
  expect(links[1]).toContain(
    `/Rect [${left} ${foot} ${left + width} ${foot + height}]`,
  );
});

test("turned.pdf has a page turned each way, with a link on its sheet", () => {
  const pdf = read("turned.pdf");
  expect(pdf.pages.map((page) => /\/Rotate (\d+)/.exec(page)![1])).toEqual([
    "90",
    "180",
    "270",
  ]);
  expect(pdf.sizes).toEqual(["420 595", "420 595", "420 595"]);
  pdf.links.forEach(([link], i) => {
    const [x0, y0, x1, y1] = /\/Rect \[(.*?)\]/
      .exec(link)![1]
      .split(" ")
      .map(Number);
    expect(x0 >= 0 && y0 >= 0 && x1 <= 420 && y1 <= 595).toBe(true);
    // A line of words runs up or down a sheet that a viewer turns on its side.
    expect(x1 - x0 > y1 - y0).toBe(i === 1);
    expect(wordsOf(pdf, pdf.content[i])).toContain("|a link|");
  });
});

test("mixed-sizes.pdf has five pages, no two of one size", () => {
  const pdf = read("mixed-sizes.pdf");
  expect(pdf.sizes).toEqual([
    "595 842",
    "595 420",
    "612 792",
    "1191 842",
    "200 600",
  ]);
  pdf.sizes.forEach((size, i) =>
    expect(wordsOf(pdf, pdf.content[i])).toContain(
      `${size.replace(" ", " by ")} points.`,
    ),
  );
});

test.each([
  ["tagged.pdf"],
  ["untagged.pdf"],
  ["turned.pdf"],
  ["mixed-sizes.pdf"],
])("%s embeds its font, with the way back to its words", (name) => {
  const { text, objects } = read(name);
  expect(text).toContain("/BaseFont /CLOVER+GoogleSansFlex-Regular");
  expect(text).toContain("/ToUnicode");
  const font = objects.find((body) => body.includes("/Length1"))!;
  expect(font).toMatch(/stream\n\0\x01\0\0/);
});

test("jbig2.pdf is one scan, a lossless generic region", () => {
  const pdf = read("jbig2.pdf");
  expect(pdf.sizes).toEqual(["595 842"]);
  expect(pdf.text).not.toContain("/Font");
  const scan = pdf.objects.find((body) => body.includes("/JBIG2Decode"))!;
  expect(scan).toMatch(/\/Width 1240 \/Height 1754 .*\/BitsPerComponent 1 /);
  const data = Buffer.from(
    scan.slice(scan.indexOf("stream\n") + 7, scan.indexOf("\nendstream")),
    "latin1",
  );
  // The page's segment, its width and height, then the region's, to the coder's last mark.
  expect([data[4], data.readUInt32BE(11), data.readUInt32BE(15)]).toEqual([
    48, 1240, 1754,
  ]);
  expect([data[34], data.readUInt32BE(37)]).toEqual([39, data.length - 41]);
  expect(data.subarray(-2).toString("hex")).toBe("ffac");
});

test("jpeg2000.pdf is one picture, in JPEG 2000", () => {
  const pdf = read("jpeg2000.pdf");
  expect(pdf.sizes).toEqual(["420 595"]);
  expect(pdf.text).not.toContain("/Font");
  const picture = pdf.objects.find((body) => body.includes("/JPXDecode"))!;
  expect(picture).toMatch(/\/Width 600 \/Height 850 /);
  expect(picture).toMatch(/stream\n\0\0\0\x0cjP {2}\r\n/);
});

test("japanese.pdf names Adobe's Shift JIS map, and embeds no font", () => {
  const pdf = read("japanese.pdf");
  expect(pdf.text).toContain("/Encoding /90ms-RKSJ-H");
  expect(pdf.text).toContain("/Ordering (Japan1)");
  expect(pdf.text).not.toMatch(/\/FontFile|\/ToUnicode/);
  const decoder = new TextDecoder("shift_jis");
  expect(
    [...pdf.content[0].matchAll(/<(\w+)> Tj/g)].map(([, hex]) =>
      decoder.decode(Buffer.from(hex, "hex")),
    ),
  ).toEqual(JAPANESE);
});

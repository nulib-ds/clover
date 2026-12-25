/** Pages of words, links and pictures, and the tags over them, as a PDF has them. */
import { PdfFile, dict, num, runLength, str } from "./file.mjs";
import { EmbeddedFont, widthOf } from "./font.mjs";
import { PALETTE, landscape } from "./raster.mjs";

const INK = "0.1 0.1 0.1";
const LINK_INK = "0.05 0.25 0.6";

/** A tag: a structure element, its kids other tags, marked content and links. */
export class Tag {
  kids = [];
  constructor(type, props = {}) {
    Object.assign(this, { type, props });
  }
  add(type, props) {
    const tag = new Tag(type, props);
    this.kids.push(tag);
    return tag;
  }
}

/**
 * A page, measured in points from its top left corner as it is seen. Where `rotate` turns
 * it, its words and links are laid the other way round on the sheet, so they stand upright
 * once a viewer has turned it.
 */
class Page {
  ops = [];
  marks = [];
  links = [];
  constructor(document, width, height, rotate = 0) {
    Object.assign(this, { document, width, height, rotate });
    this.ref = document.file.ref();
    const { a, b, c, d, e, f } = this.turn;
    if (rotate) this.ops.push(`${[a, b, c, d, e, f].map(num).join(" ")} cm`);
  }

  /** From the page as seen, its foot at zero, to the sheet. */
  get turn() {
    const { width: w, height: h } = this;
    return {
      0: { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 },
      90: { a: 0, b: 1, c: -1, d: 0, e: h, f: 0 },
      180: { a: -1, b: 0, c: 0, d: -1, e: w, f: h },
      270: { a: 0, b: -1, c: 1, d: 0, e: 0, f: w },
    }[this.rotate];
  }
  place(x, y) {
    const { a, b, c, d, e, f } = this.turn;
    return [a * x + c * y + e, b * x + d * y + f];
  }

  /** Marks what `draw` adds as the content of `tag`. */
  mark(tag, draw) {
    if (!tag) return draw();
    this.ops.push(`/${tag.type} << /MCID ${this.marks.length} >> BDC`);
    tag.kids.push({ page: this, mcid: this.marks.length });
    this.marks.push(tag);
    draw();
    this.ops.push("EMC");
  }

  /** Marks what `draw` adds as no part of the document's words. */
  artifact(entries, draw) {
    this.ops.push(entries ? `/Artifact ${dict(entries)} BDC` : "/Artifact BMC");
    draw();
    this.ops.push("EMC");
  }

  text(text, x, y, size, { bold = false, color = INK } = {}) {
    this.ops.push(
      `BT /F1 ${num(size)} Tf ${color} rg`,
      // The font has one weight here: a heading's letters are filled and stroked.
      bold ? `${color} RG ${num(size * 0.035)} w 2 Tr` : "0 Tr",
      `1 0 0 1 ${num(x)} ${num(this.height - y)} Tm`,
      `${this.document.font.show(text)} Tj ET`,
    );
  }

  line(x0, y0, x1, y1, { color = "0.45 0.45 0.45", weight = 0.6 } = {}) {
    const [from, to] = [y0, y1].map((y) => num(this.height - y));
    this.ops.push(
      `${color} RG ${num(weight)} w ${num(x0)} ${from} m ${num(x1)} ${to} l S`,
    );
  }

  image(name, x, y, width, height) {
    this.ops.push(
      `q ${num(width)} 0 0 ${num(height)} ${num(x)} ${num(this.height - y - height)} cm /${name} Do Q`,
    );
  }

  /**
   * A link over `boxes` ([x, top, width, height]), a quadrilateral each where asked. Its
   * `entries` say where it goes; as a function, once every page is laid out.
   */
  link(tag, boxes, { quads = false, entries }) {
    const corners = boxes.map(([x, top, width, height]) => {
      const foot = this.height - top - height;
      return [
        this.place(x, foot + height),
        this.place(x + width, foot + height),
        this.place(x, foot),
        this.place(x + width, foot),
      ];
    });
    const xs = corners.flat().map(([x]) => x);
    const ys = corners.flat().map(([, y]) => y);
    const rect = [
      Math.min(...xs),
      Math.min(...ys),
      Math.max(...xs),
      Math.max(...ys),
    ];
    const link = { ref: this.document.file.ref(), tag };
    this.document.links.push(link);
    this.links.push(link);
    tag?.kids.push({ page: this, link });
    link.write = (parent) =>
      dict({
        Type: "/Annot",
        Subtype: "/Link",
        F: 4,
        Rect: `[${rect.map(num).join(" ")}]`,
        QuadPoints: quads
          ? `[${corners.flat(2).map(num).join(" ")}]`
          : undefined,
        Border: "[0 0 0]",
        StructParent: parent,
        ...(typeof entries === "function" ? entries() : entries),
      });
  }

  /**
   * A paragraph from its first line's foot at `y`, wrapped at `width`. A run is a string,
   * or `{ text, link, lang }`; a tagged link gets a Link tag, and a language a Span. It
   * gives the last line's foot.
   */
  paragraph(tag, given, { x, y, width, size = 11, lead = size * 1.5, bold }) {
    const runs = given.map((run) => (run.text ? run : { text: run }));
    const words = [];
    for (const run of runs) {
      for (const part of run.text.match(/\s+|\S+/g)) {
        const space = /\s/.test(part);
        const last = words.at(-1);
        if (last && !space && !last.space) last.parts.push({ run, part });
        else words.push({ space, parts: [{ run, part }] });
      }
    }
    const pieces = new Map(runs.map((run) => [run, []]));
    let [left, foot] = [x, y];
    for (const { space, parts } of words) {
      const wide = widthOf(parts.map(({ part }) => part).join(""), size);
      if (!space && left > x && left + wide > x + width) {
        // The space before a new line stays at the end of the last one.
        left = x;
        foot += lead;
      }
      for (const { run, part } of parts) {
        const on = pieces.get(run);
        const last = on.at(-1);
        if (last?.foot === foot) last.text += part;
        else on.push({ text: part, x: left, foot });
        left += widthOf(part, size);
      }
    }
    for (const [{ link, lang }, lines] of pieces) {
      const color = link ? LINK_INK : INK;
      const target =
        tag && (link || lang)
          ? tag.add(link ? "Link" : "Span", lang && { Lang: str(lang) })
          : tag;
      this.mark(target, () => {
        for (const { text, x: at, foot: base } of lines) {
          this.text(text, at, base, size, { bold, color });
          if (link)
            this.line(
              at,
              base + 2,
              at + widthOf(text.trimEnd(), size),
              base + 2,
              {
                color,
              },
            );
        }
      });
      // A point more on each side than the words, or a reader may miss their first letter.
      if (link)
        this.link(
          target,
          lines.map(({ text, x: at, foot: base }) => [
            at - 1,
            base - size,
            widthOf(text.trimEnd(), size) + 2,
            size * 1.35,
          ]),
          { quads: lines.length > 1, entries: link },
        );
    }
    return foot;
  }
}

/** Where a link goes: an address, or a place in the file. */
export const toAddress = (address) => ({
  A: `<< /S /URI /URI ${str(address)} >>`,
});
export const toPlace = (page, y = 0) => ({
  Dest: `[${page.ref} /XYZ 0 ${num(page.height - y)} null]`,
});

export class PdfDocument {
  file = new PdfFile();
  font = new EmbeddedFont();
  pages = [];
  links = [];
  names = {};
  images = {};

  constructor({ title, lang, tagged = false }) {
    Object.assign(this, { title, lang });
    this.catalog = this.file.ref();
    if (tagged) this.tags = new Tag("Document");
  }

  page(width, height, rotate) {
    const page = new Page(this, width, height, rotate);
    this.pages.push(page);
    return page;
  }

  /** The landscape, as an image each page can show by `name`. */
  landscape(name, width, height) {
    const hex = Buffer.from(PALETTE).toString("hex");
    this.images[name] = this.file.stream(
      {
        Type: "/XObject",
        Subtype: "/Image",
        Width: width,
        Height: height,
        ColorSpace: `[/Indexed /DeviceRGB ${PALETTE.length / 3 - 1} <${hex}>]`,
        BitsPerComponent: 8,
        Filter: "/RunLengthDecode",
      },
      runLength(landscape(width, height)),
    );
  }

  bytes({ labels } = {}) {
    const { file, pages, tags } = this;
    const pagesRef = file.ref();
    const fontRef = file.ref();
    const images = Object.entries(this.images);
    const resources = file.add(
      dict({
        Font: `<< /F1 ${fontRef} >>`,
        XObject: images.length ? dict(this.images) : undefined,
      }),
    );
    pages.forEach((page, index) => {
      const { width, height, rotate, ref, links, ops } = page;
      const [w, h] = rotate % 180 ? [height, width] : [width, height];
      file.set(
        ref,
        dict({
          Type: "/Page",
          Parent: pagesRef,
          MediaBox: `[0 0 ${num(w)} ${num(h)}]`,
          Rotate: rotate || undefined,
          UserUnit: page.unit,
          Resources: resources,
          Contents: file.stream({}, ops.join("\n")),
          Annots: links.length
            ? `[${links.map((link) => link.ref).join(" ")}]`
            : undefined,
          StructParents: tags && index,
          Tabs: tags && "/S",
        }),
      );
    });
    this.links.forEach((link, index) =>
      file.set(link.ref, link.write(link.tag && pages.length + index)),
    );
    file.set(
      pagesRef,
      dict({
        Type: "/Pages",
        Count: pages.length,
        Kids: `[${pages.map(({ ref }) => ref).join(" ")}]`,
      }),
    );
    this.font.write(file, fontRef);
    const names = Object.keys(this.names).sort();
    file.set(
      this.catalog,
      dict({
        Type: "/Catalog",
        Pages: pagesRef,
        Lang: this.lang && str(this.lang),
        ViewerPreferences: "<< /DisplayDocTitle true >>",
        PageLabels: labels && `<< /Nums [${labels}] >>`,
        Names: names.length
          ? `<< /Dests << /Names [${names
              .map((name) => `${str(name)} ${this.names[name]}`)
              .join(" ")}] >> >>`
          : undefined,
        MarkInfo: tags && "<< /Marked true >>",
        StructTreeRoot: tags && this.structure(),
      }),
    );
    const info = file.add(
      dict({ Title: str(this.title), Producer: str("Clover's test PDFs") }),
    );
    return file.bytes({ root: this.catalog, info });
  }

  /** The tags' tree, with the way back from each page's content and each link to its tag. */
  structure() {
    const { file, pages } = this;
    const root = file.ref();
    const refs = new Map();
    const ids = [];
    const number = (tag) => {
      refs.set(tag, file.ref());
      if (tag.props.ID) ids.push(tag);
      tag.kids.filter((kid) => kid instanceof Tag).forEach(number);
    };
    number(this.tags);
    const write = (tag, parent) => {
      const kids = tag.kids.map((kid) => {
        if (kid instanceof Tag) return write(kid, refs.get(tag));
        if (kid.link)
          return `<< /Type /OBJR /Obj ${kid.link.ref} /Pg ${kid.page.ref} >>`;
        return `<< /Type /MCR /Pg ${kid.page.ref} /MCID ${kid.mcid} >>`;
      });
      return file.set(
        refs.get(tag),
        dict({
          Type: "/StructElem",
          S: `/${tag.type}`,
          P: parent,
          ...tag.props,
          K: `[${kids.join(" ")}]`,
        }),
      );
    };
    write(this.tags, root);
    const tagged = this.links.filter(({ tag }) => tag);
    const parents = [
      ...pages.map(
        ({ marks }, i) =>
          `${i} [${marks.map((tag) => refs.get(tag)).join(" ")}]`,
      ),
      ...tagged.map(
        (link) =>
          `${pages.length + this.links.indexOf(link)} ${refs.get(link.tag)}`,
      ),
    ];
    ids.sort((a, b) => (a.props.ID < b.props.ID ? -1 : 1));
    return file.set(
      root,
      dict({
        Type: "/StructTreeRoot",
        K: refs.get(this.tags),
        ParentTree: `<< /Nums [${parents.join(" ")}] >>`,
        ParentTreeNextKey: pages.length + this.links.length,
        IDTree: ids.length
          ? `<< /Names [${ids
              .map((tag) => `${tag.props.ID} ${refs.get(tag)}`)
              .join(" ")}] >>`
          : undefined,
      }),
    );
  }
}

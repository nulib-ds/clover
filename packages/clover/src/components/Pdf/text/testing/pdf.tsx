/*
 * Test helper: PDFs opened by PDF.js itself, in the build it publishes for Node, as Clover's own
 * runs in browsers alone. So the tags, the words and the links a test reads are PDF.js's, of the
 * kept test PDFs or of one made for it, never a guess at them.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { render, waitFor, type RenderOptions } from "@testing-library/react";

import { PageWords, carry, type PageWordsProps } from "../PageWords";
import { PdfDocument } from "../../../../fixtures/pdf/make/document.mjs";
import { str } from "../../../../fixtures/pdf/make/file.mjs";
import { HostLanguageContext } from "../../../../i18n/hostLanguage";
import type { OpenPdf } from "../../engine";

// A PDF is opened, read and laid out for each: a busy machine takes its time.
const SLOW = { timeout: 10_000 };
vi.setConfig({ testTimeout: 2 * SLOW.timeout });

/**
 * Each letter of Courier is as wide as the next, in every PDF reader, so none is embedded. In place
 * of `{|}~` it has the four letters of "peace" in Hebrew, the first with its point in one glyph.
 */
const widthOf = ({ length }: string, size: number) => length * size * 0.6;
vi.mock("../../../../fixtures/pdf/make/font.mjs", async () => {
  const { dict, str } = await import("../../../../fixtures/pdf/make/file.mjs");
  return {
    EmbeddedFont: class {
      show = str;
      write = (file: any, ref: unknown) =>
        file.set(
          ref,
          dict({
            Type: "/Font",
            Subtype: "/Type1",
            BaseFont: "/Courier",
            Encoding:
              "<< /Differences [123 /uniFB2A /uni05DC /uni05D5 /uni05DD] >>",
          }),
        );
    },
  };
});

// As it loads in Node it looks for a canvas to paint with, which Clover leaves out
// (`scripts/no-canvas`), and says so. It paints nothing here.
const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
vi.stubGlobal("DOMMatrix", class {});
const { getDocument, TextLayer } = await import(
  "pdfjs-dist/legacy/build/pdf.mjs"
);
warn.mockRestore();

/** What PDF.js measures words with: each letter half as wide as its font is tall. */
HTMLCanvasElement.prototype.getContext = function () {
  const context = {
    canvas: this,
    font: "",
    measureText: ({ length }: string) => ({
      width: (length * parseFloat(context.font)) / 2,
    }),
  };
  return context as any;
};

const opened: OpenPdf[] = [];
afterAll(async () => {
  for (const doc of opened) await doc.close();
});

async function open(bytes: ArrayLike<number>): Promise<OpenPdf> {
  const task = getDocument({
    data: new Uint8Array(bytes),
    docBaseUrl: "https://example.org/files/made.pdf",
    verbosity: 0,
  });
  const doc = {
    pdf: await task.promise,
    TextLayer,
    id: task.docId,
    close: () => task.destroy(),
  } as unknown as OpenPdf;
  opened.push(doc);
  return doc;
}

/** Where a run that lies over its glyphs starts, from its page's corner. */
export const startOf = ({ style }: HTMLElement) =>
  /^translate\((.+?)px, (.+?)px\)/.exec(style.transform)!.slice(1).map(Number);

/** One of the kept test PDFs (`src/fixtures/pdf`), by its name. */
export const kept = (name: string) =>
  open(
    readFileSync(resolve(__dirname, "../../../../fixtures/pdf", `${name}.pdf`)),
  );

/**
 * Has a page's marks, in order, name the languages of their words, as those of Microsoft Word do,
 * which PDF.js's published build leaves out and Clover's gives.
 */
export async function speak(
  { pdf }: OpenPdf,
  languages: (string | undefined)[],
  number = 1,
) {
  const page = await pdf.getPage(number);
  const read = page.streamTextContent.bind(page);
  vi.spyOn(page, "streamTextContent").mockImplementation((options) => {
    let marks = 0;
    return read(options).pipeThrough(
      new TransformStream({
        transform(piece, to) {
          for (const item of piece.items)
            if (/^begin/.test(item.type)) item.lang = languages[marks++];
          to.enqueue(piece);
        },
      }),
    );
  });
}

/** A tag of a PDF made for a test: its role, its entries where it has any, and what it holds. */
export type Made = [role: string, ...held: (Entries | Piece | Made)[]];
type Entries = { entries: Record<string, string> };
/** Words on a line of their own, or something else on the page. */
type Piece =
  | string
  | {
      /** Words of the tag's. */
      text?: string;
      /** Words the PDF says are no part of its text. */
      artifact?: string;
      /** Words no tag names. */
      loose?: string;
      /** Words marked for a tag, which the PDF hasn't. */
      lost?: string;
      /** A picture, the tag's. */
      picture?: true;
      /** What a link over it says of where it goes: a link of the tag's, as the words are. */
      link?: Record<string, string>;
      /** Other tags, their words painted among this one's, or more of its own (`loose`). */
      inside?: (Made | Piece)[];
      /** What comes next goes on along the line, this far from the end of this. */
      gap?: number;
      /** The size of its words, where it is not 11. */
      size?: number;
      /** Painted out of turn: this far along from where lines start, and this many lines back. */
      out?: [along: number, back: number];
      /** Its mark is its tag's last, however early it is painted. */
      isLast?: true;
      /** What follows is on this page, from 0. */
      page?: number;
    };

/** How large a page of one is, in its own units, */
const SIZE: [width: number, height: number] = [499, 709];
/** and one so small that its layer has two pixels to each (`sheetOf()`). */
export const CARD: typeof SIZE = [240, 180];

/** A tag's entries by their names: `Alt`, `Lang` and the rest are text. */
export const has = (words: Record<string, string>): Entries => ({
  entries: Object.fromEntries(
    Object.entries(words).map(([name, value]) => [name, str(value)]),
  ),
});
/** A cell's entries, as the PDF writes them: `/RowSpan 2 /Scope /Row`. */
export const cell = (entries: string, id?: string): Entries => ({
  entries: {
    A: `<< /O /Table ${entries} >>`,
    ...(id && { ID: str(id) }),
  },
});

/**
 * A PDF of these tags, laid down its page a line at a time, or of their words with no tags. Its first
 * page may be turned, or of another size, and its pages may be cut, as one is that is cropped: 9 off
 * their left, and 9 more of what is over them. Or they are measured in inches, and as large.
 */
export function made(
  tags: (Made | Piece)[],
  {
    tagged = true,
    rotate = 0,
    cut = false,
    size = SIZE,
    inInches = false,
  } = {},
): Promise<OpenPdf> {
  const doc = new PdfDocument({ title: "Made", lang: "en-US", tagged });
  doc.landscape("Picture", 40, 20);
  let page = doc.page(...size, rotate);
  let [x, y] = [48, 60];
  const lay = (tag: any, held: (Made | Entries | Piece)[]) => {
    const late: unknown[] = [];
    for (const one of held) {
      if (Array.isArray(one)) {
        const [role, ...inside] = one;
        const [first] = inside as Entries[];
        lay(tag?.add(role, first?.entries), inside);
        continue;
      }
      if (typeof one === "object" && "entries" in one) continue;
      const piece = typeof one === "string" ? { text: one } : one;
      if (piece.page !== undefined) {
        while (doc.pages.length <= piece.page) doc.page(...SIZE);
        page = doc.pages[piece.page];
        [x, y] = [48, 60];
        continue;
      }
      const { text, artifact, loose, lost } = piece;
      const words = text ?? artifact ?? loose ?? lost ?? "";
      const { size = 11 } = piece;
      const [left, top] = [x, y];
      if (piece.out) [x, y] = [48 + piece.out[0], y - 18 * piece.out[1]];
      const wide = piece.picture ? 60 : widthOf(words, size);
      const over = [x - 1, y - 11, wide + 2, piece.picture ? 32 : 15];
      const put = () => {
        if (piece.picture) page.image("Picture", x, y - 10, 60, 30);
        else page.text(words, x, y, size);
        if (!piece.inside) return;
        x += wide;
        lay(tag, piece.inside);
      };
      const own = tag?.kids.length;
      if (artifact !== undefined) page.artifact(undefined, put);
      else if (lost !== undefined) {
        page.ops.push("/Span << /MCID 99 >> BDC");
        put();
        page.ops.push("EMC");
      } else page.mark(loose === undefined ? tag : undefined, put);
      if (piece.isLast) late.push(...tag.kids.splice(own, 1));
      if (piece.link)
        page.link(loose === undefined ? tag : undefined, [over], {
          entries: piece.link,
        });
      if (piece.out) [x, y] = [left, top];
      else if (piece.gap !== undefined) x += wide + piece.gap;
      else [x, y] = [48, y + (piece.picture ? 40 : 18)];
    }
    tag?.kids.push(...late);
  };
  lay(doc.tags, tags);
  if (inInches)
    for (const page of doc.pages) {
      page.ops.unshift(`${1 / 72} 0 0 ${1 / 72} 0 0 cm`);
      page.width /= 72;
      page.height /= 72;
      page.unit = 72;
    }
  const bytes = Buffer.from(doc.bytes());
  if (!cut) return open(bytes);
  // As long as it was, so all in the file is still where the file says.
  const whole = bytes.toString("latin1");
  const box = whole.replaceAll("[0 0 499 709]", "[9 9 508 718]");
  return open(Buffer.from(box, "latin1"));
}

/** A page's words, shown as a view shows them, once they are there. */
export async function show(
  doc: OpenPdf,
  {
    number = 1,
    language = "en",
    wrapper,
    ...props
  }: Partial<PageWordsProps> & {
    number?: number;
    /** What the web page, or the PDF, says it is in. */
    language?: string;
    wrapper?: RenderOptions["wrapper"];
  } = {},
) {
  const page = await doc.pdf.getPage(number);
  const onWords = vi.fn(props.onWords);
  const onPage = vi.fn();
  const carried = carry();
  const words = (over: Partial<PageWordsProps> = {}) => (
    <HostLanguageContext.Provider value={language}>
      <PageWords
        doc={doc}
        page={page}
        headingLevel={2}
        inView
        isNear
        onPage={onPage}
        carried={carried}
        {...props}
        onWords={onWords}
        {...over}
      />
    </HostLanguageContext.Provider>
  );
  const { container, rerender, unmount } = render(words(), { wrapper });
  await waitFor(() => expect(onWords).toHaveBeenCalled(), SLOW);
  return {
    container,
    onWords,
    onPage,
    unmount,
    again: (over: Partial<PageWordsProps>) => rerender(words(over)),
    read: () => outline(container),
  };
}

/**
 * What an element gives assistive technology, a line for each thing in it: its role and its
 * level, how far a cell goes, its name, and what describes it. Its words come after it, and
 * what else it holds comes under it.
 */
export function outline(from: Element): string[] {
  const lines: string[] = [];
  let words = "";
  const plain = (text: string) => text.replace(/\s+/g, " ").trim();
  const end = () => {
    if (plain(words)) lines.push(`"${plain(words)}"`);
    words = "";
  };
  const read = (node: Node) => {
    if (!(node instanceof HTMLElement)) return void (words += node.nodeValue);
    if (
      node.hidden ||
      node.style.display === "none" ||
      node.getAttribute("aria-hidden") === "true"
    )
      return;
    const role = node.matches("a[href]") ? "link" : node.getAttribute("role");
    if (!role || role === "presentation") return node.childNodes.forEach(read);
    end();
    const of = (name: string) => node.getAttribute(`aria-${name}`);
    const wordsOf = (name: string) =>
      of(name) &&
      plain(
        of(name)!
          .split(" ")
          .map((id) => {
            const one = document.getElementById(id)!.cloneNode(true) as Element;
            // What is hidden in it is no part of a name.
            for (const hidden of one.querySelectorAll('[aria-hidden="true"]'))
              hidden.remove();
            return one.textContent;
          })
          .join(" "),
      );
    const name = of("label") ?? wordsOf("labelledby");
    const about = wordsOf("describedby");
    const head = [
      role,
      of("level"),
      of("rowspan") && `down ${of("rowspan")}`,
      of("colspan") && `across ${of("colspan")}`,
      name !== null && `"${name}"`,
      about && `(${about})`,
    ]
      .filter(Boolean)
      .join(" ");
    const inside = outline(node);
    if (inside.length === 1 && inside[0].startsWith('"'))
      lines.push(`${head}: ${inside[0].slice(1, -1)}`);
    else lines.push(head, ...inside.map((line) => `  ${line}`));
  };
  from.childNodes.forEach(read);
  end();
  return lines;
}

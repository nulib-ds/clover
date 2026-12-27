import type { AnnotationSet } from "../../core/annotation-sets";
import { awaitAccess } from "../../core/auth/awaiting";
import { followable } from "../../core/followable";
import { fetchPage } from "../../core/pages";
import type { Container, Manifest } from "../../core/presentation";
import type { CloverRequest } from "../../core/request";
import { rightsOf } from "../../core/rights";
import { selectSequence } from "../../core/selectors";
import { readAs, textLines } from "../../core/text";
import { paintedImage, picture } from "../../core/thumbnail";
import {
  type LanguageMapLike,
  type LocalizedValue,
  hrefLangOf,
  localize,
} from "../../core/value";
import { cloverI18n } from "../../i18n/config";
import { directionOf } from "../../i18n/direction";
import { asArray } from "../../lib/asArray";
import type { Rect } from "../../lib/renderer";
import { parseRegion, parseRotation } from "../../lib/renderer/scene/regions";
import {
  fetchInfo,
  protectedInfo,
} from "../../lib/renderer/sources/imageService";
import { cspNonce } from "../../ui/cspNonce";
import {
  type IIIFCanvas,
  type PaintedImage,
  canvasSize,
  findChoices,
  paintedImages,
  startingChoices,
} from "../Canvas/layout";
import { readTextUnits } from "../Canvas/textUnits";

/**
 * What Print builds from, all of it handed over by the press (`Download.tsx`): this module
 * is loaded by it, and imports nothing of the chunk that loads it.
 */
export interface PrintJob {
  manifest: Manifest | null;
  /** The Canvases to print, in order. */
  canvases: Container[];
  /** The annotation pages the page added beside the Manifest's (the Root's). */
  addedSets: AnnotationSet[];
  /** The language to read IIIF text in, as the Root does. */
  language?: string;
  /** The language of the page around the Root. */
  hostLanguage?: string;
  request?: CloverRequest;
}

type Json = Record<string, any>;

/** A Canvas's page of the view: its section, and the box its pictures go in. */
interface Sheet {
  canvas: Json;
  name: LocalizedValue;
  section: HTMLElement;
  box: HTMLElement;
}

/** A picture's longer side at the most, in pixels, as Document asks for its stills. */
const PICTURE_SIZE = 1600;
/** How many pages load at a time. */
const AT_ONCE = 4;
/** The least time between two sayings of how many have, but at a quarter of them. */
const SAY_EVERY = 5000;
/** Whether a name says anything: a letter or a digit in it, never `-` alone (2.4.6). */
const NAMES = /[\p{L}\p{N}]/u;
/** What may be an image among a Choice's items: one, or a part of one. */
const PICTURES = /^(Image|SpecificResource)$/;

/*
 * The view's own look, black on white in light and dark alike, as paper is. A document of
 * its own takes nothing from the page's styles, and the browser gives it its quirks mode,
 * in which a table takes no font from the text around it. It sets no page size: the paper
 * is chosen in the print dialog.
 *
 * Arabic and Hebrew ask first for a font on macOS that has their letters and the space
 * both. With the space from another, Chrome's file holds a line there as so many words
 * apart, from left to right as they lie, and a PDF reader gives them in that order (1.3.2).
 *
 * On paper a sheet is a page tall, a hair under it so none runs on to a second, and its
 * box is as large as fits in what its words leave: `.shape`, as tall as the room, is no
 * wider than it, and `.box` keeps the Canvas's shape at that width. The words a picture
 * covers are sized by their box (`cqh`, `round`), measured on the screen and as wide in
 * proportion on paper (`geometricPrecision`); where a browser reads neither, they are small
 * enough to stay under it. Each line has a pixel of room around it, as Chrome cuts at whole
 * pixels, and a letter cut off is not in its file: on small paper, an `l` that starts a line.
 */
const CSS = `
:root { color-scheme: light; background: #fff; color: #000; font: 1rem/1.5 sans-serif; }
[dir=rtl] { font-family: "Geeza Pro", sans-serif; }
:lang(he), :lang(yi) { font-family: Arial, sans-serif; }
body { box-sizing: border-box; max-width: 60rem; margin: 0 auto; padding: 1rem; overflow-wrap: anywhere; }
header { display: flex; flex-wrap: wrap; align-items: center; gap: .618rem; margin-bottom: 1.618rem; }
button { min-height: max(24px, 2.236rem); padding: 0 1rem; border: 1px solid; border-radius: 3px; background: #fff; color: inherit; font: inherit; }
button[aria-disabled] { color: GrayText; cursor: default; }
:focus-visible { outline: 2px solid #000; outline-offset: 2px; }
h1, h2, p, ul, table { margin: 0 0 1rem; }
header p { margin: 0; }
h1 { font-size: 1.618rem; line-height: 1.25; }
h2 { font-size: 1.272rem; line-height: 1.25; }
h1, h2, p, th, td, li { white-space: pre-line; }
a { color: inherit; }
ul { padding-inline-start: 1.618rem; }
table { width: 100%; table-layout: fixed; border-collapse: collapse; font: inherit; }
th { width: 30%; }
th, td { padding: .236rem .618rem .236rem 0; text-align: start; vertical-align: top; }
.logo { width: auto; max-width: 100%; height: 1.618rem; margin-inline-end: .618rem; object-fit: contain; vertical-align: middle; filter: var(--clover-logo-blend); }
svg { position: absolute; }
.sheet { margin-top: 2.618rem; }
.box { position: relative; container-type: size; overflow: hidden; }
.box > * { position: absolute; }
.box > div { margin: -1px; padding: 1px; overflow: hidden; font-size: 1px; line-height: 1; white-space: nowrap; text-rendering: geometricPrecision; }
.box img { display: block; width: 100%; height: 100%; }
.box > :empty { background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
@media print {
  body { max-width: none; padding: 0; }
  header { display: none; }
  .sheet { display: flex; flex-direction: column; min-height: calc(100vh - 1px); margin: 0; page-break-before: always; break-before: page; }
  .room { position: relative; flex: 1 0 50vh; page-break-inside: avoid; break-inside: avoid; }
  .shape { position: absolute; height: 100%; max-width: 100%; }
}
@media (forced-colors: active) {
  .logo { filter: none; }
}
`;

/**
 * Prints what a resource's Canvases paint: builds a view of it in `view`, a tab the press
 * opened, for the browser to print, or save as a PDF. A cover, with the resource's own
 * words, its rights and who provided it; then a page for each Canvas with an image to print,
 * its images as the Canvas starts on them, and under them, out of sight but in the file,
 * the text the Canvas's annotations give of what they cover. Once every picture has come,
 * or been left out, it asks the browser to print; the view stays, its own Print there to
 * ask again.
 *
 * Built with `createElement` and `textContent` alone, never from HTML, so nothing a
 * resource says is ever markup, and a page that requires Trusted Types allows it. Every
 * link is to an address Clover follows (`followable`), and every box is placed by its
 * `style`, in script, which a strict Content Security Policy allows: the view has the
 * page's.
 */
export async function print(view: Window, job: PrintJob): Promise<void> {
  if (view.closed) return;
  const { canvases, language, hostLanguage, request } = job;
  const manifest = (job.manifest ?? {}) as Json;
  const doc = view.document;
  const everything = selectSequence(job.manifest).canvases;

  // Closed, by its own button or the browser's, it asks for nothing more.
  const closing = new AbortController();
  const { signal } = closing;
  view.addEventListener("pagehide", () => closing.abort());

  /**
   * A IIIF value in its lines, in the language it is read in. Each of several is read on
   * its own, as one is told to be HTML by its ends: a label's between commas, as `Label`
   * shows them, and any other property's (`written`) each on a line, as it is written
   * where it is not HTML, a `<` in it too.
   */
  const read = (value: unknown, written = false): LocalizedValue => {
    const { text, lang } = localize(value as LanguageMapLike, language, "\0");
    const values = text
      .split("\0")
      .map((each) =>
        written && readAs(undefined, each) === "plain"
          ? each.trim()
          : textLines(each.replace(/<img\b[^>]*>/gi, wordsOf)),
      );
    return {
      text: values.filter(Boolean).join(written ? "\n" : ", "),
      lang,
    };
  };
  /** A Canvas's name: its label, where that says anything, else its place, as figures. */
  const nameOf = (canvas: Json): LocalizedValue => {
    const label = read(canvas.label);
    return NAMES.test(label.text)
      ? label
      : {
          text: `${everything.indexOf(canvas as Container) + 1} / ${everything.length}`,
        };
  };

  const label = read(manifest.label);
  const named = NAMES.test(label.text);
  // The language it is read in, else the page's around it, else Clover's (WCAG 3.1.1).
  const viewLanguage =
    (named && label.lang) ||
    hostLanguage ||
    cloverI18n.resolvedLanguage ||
    "en";

  /** Words in an element, in a language of their own (3.1.2), written their own way. */
  const say = (element: HTMLElement, { text, lang }: LocalizedValue) => {
    element.textContent = text;
    if (!lang) return;
    element.lang = lang;
    element.dir = directionOf(lang) ?? "ltr";
  };
  const add = <Tag extends keyof HTMLElementTagNameMap>(
    to: Element,
    tag: Tag,
    words?: LocalizedValue,
    className?: string,
  ): HTMLElementTagNameMap[Tag] => {
    const element = doc.createElement(tag);
    if (words) say(element, words);
    if (className) element.className = className;
    to.append(element);
    return element;
  };
  /** Clover's own words, marked where they are in another language than the view's. */
  const own = (key: string): LocalizedValue => ({
    text: cloverI18n.t(key),
    lang: cloverI18n.langOf(key, viewLanguage),
  });
  /** What the view is of: the resource's name, else its address, else "Print" (2.4.2). */
  const name = named
    ? label
    : manifest.id
      ? { text: `${manifest.id}` }
      : own("downloadPrint");
  /** A line of its own: a link, where it has an address Clover follows. */
  const line = (
    to: Element,
    words: LocalizedValue | undefined,
    address: unknown,
    hreflang?: string,
  ) => {
    const href = followable(address);
    if (!href) return add(to, "p", words);
    const link = add(add(to, "p"), "a", words);
    link.href = href;
    // In a tab of its own: the view could not be gone back to.
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    if (hreflang) link.hreflang = hreflang;
    return link;
  };
  /** Label and value pairs, as a table whose rows each have a header (1.3.1). */
  const pairs = (to: Element, ...given: unknown[]) => {
    const table = doc.createElement("table");
    const rows = add(table, "tbody");
    for (const pair of given as Json[]) {
      const value = read(pair?.value, true);
      if (!value.text) continue;
      const row = add(rows, "tr");
      const term = read(pair.label);
      if (term.text) add(row, "th", term).scope = "row";
      const cell = add(row, "td", value);
      if (!term.text) cell.colSpan = 2;
    }
    if (rows.rows.length) to.append(table);
  };
  const rights = (to: Element, resource: Json) => {
    const address = rightsOf(resource.rights);
    if (address) line(to, { text: address }, address);
  };

  doc.documentElement.lang = viewLanguage;
  doc.documentElement.dir = directionOf(viewLanguage) ?? "ltr";
  doc.title = name.text.replace(/\s+/g, " ");
  // A phone lays a page out at its own width only where the page says so (1.4.10).
  const meta = add(doc.head, "meta");
  meta.name = "viewport";
  meta.content = "width=device-width, initial-scale=1";
  dress(view, doc);

  const bar = add(doc.body, "header");
  const button = (key: string) => {
    const element = add(bar, "button", own(key));
    element.type = "button";
    return element;
  };
  /**
   * Has a button do what its window does, once the page that opened the view has gone too:
   * the window's own function, and added by its own `forEach`, as Chrome and Edge run
   * nothing that was added by a page no longer there.
   */
  const does = (element: HTMLElement, act: () => void) =>
    (view as Window & typeof globalThis).Array.of(act.bind(view)).forEach(
      element.addEventListener.bind(element, "click"),
    );
  const go = button("downloadPrint");
  go.setAttribute("aria-disabled", "true");
  const close = button("commonClose");
  close.addEventListener("click", () => closing.abort());
  does(close, view.close);
  const status = add(bar, "p");
  status.setAttribute("role", "status");
  go.focus();

  const main = add(doc.body, "main");
  const cover = add(main, "section");
  add(cover, "h1", name);
  const summary = read(manifest.summary, true);
  if (summary.text) add(cover, "p", summary);
  pairs(cover, ...asArray<Json>(manifest.metadata), manifest.requiredStatement);
  rights(cover, manifest);
  const logos = asArray<Json>(manifest.provider).map((agent) => {
    const pages = asArray<Json>(agent?.homepage);
    const page = pages.find((each) => followable(each?.id));
    const logo = asArray<Json>(agent?.logo).find(
      (each) => typeof each?.id === "string",
    );
    // Named by its label, else as its homepage is, so a logo that fails loses no words.
    const words =
      [agent?.label, ...pages.map((each) => each?.label)]
        .map((each) => read(each))
        .find(({ text }) => text) ??
      (page ? { text: `${page.id}` } : undefined);
    if (!words && !logo) return;
    const shown = line(cover, undefined, page?.id, hrefLangOf(page));
    // Its words are beside it, so it says nothing more; with none, Clover's (1.1.1).
    const alt = words ? { text: "" } : own("logo");
    const drawn = logo && drawLogo(shown, logo.id, alt, job, signal);
    if (words) add(shown, "span", words);
    return drawn;
  });
  for (const page of asArray<Json>(manifest.homepage)) {
    const words = read(page?.label);
    if (words.text || followable(page?.id))
      line(
        cover,
        words.text ? words : { text: page.id },
        page.id,
        hrefLangOf(page),
      );
  }
  if (manifest.id) line(cover, { text: `${manifest.id}` }, manifest.id);

  /**
   * The images a Canvas starts on, each `Choice` offering its images alone: of an
   * animation, those of the first frame with one, as it may open on words (Cookbook 0489).
   */
  const imagesOf = (canvas: IIIFCanvas): PaintedImage[] => {
    const images = paintedImages(
      canvas,
      startingChoices(findChoices([canvas]), language, ({ type }) =>
        PICTURES.test(type ?? ""),
      ),
      { allFrames: true },
    );
    const first = Math.min(...images.map(({ frame = Infinity }) => frame));
    return images.filter(({ frame = first }) => frame === first);
  };

  const sheets: Sheet[] = [];
  for (const canvas of canvases as Json[]) {
    if (
      canvas.type !== "Canvas" ||
      // One whose painting is only named is read once it is fetched.
      !(
        imagesOf(canvas as IIIFCanvas).length ||
        asArray<Json>(canvas.items).some(isNamed)
      )
    )
      continue;
    const section = add(main, "section", undefined, "sheet");
    const title = nameOf(canvas);
    add(section, "h2", title);
    pairs(section, canvas.requiredStatement);
    rights(section, canvas);
    const shape = add(
      add(section, "div", undefined, "room"),
      "div",
      undefined,
      "shape",
    );
    const box = add(shape, "div", undefined, "box");
    const { width, height } = canvasSize(canvas as IIIFCanvas);
    shape.style.aspectRatio = box.style.aspectRatio = `${width} / ${height}`;
    sheets.push({ canvas, name: title, section, box });
  }

  /** Fills a sheet, with its pictures and its text; refused where one picture fails. */
  const fill = async ({ canvas, name, box }: Sheet) => {
    /** An annotation page, fetched where the Canvas only names it. */
    const whole = (page: Json): Json | Promise<Json> =>
      isNamed(page) ? fetchPage(page.id, canvas.id, request, signal) : page;
    // Its text beside its pictures. A page of it that does not come takes only its own.
    const texts = Promise.allSettled(
      asArray<Json>(canvas.annotations).map(whole),
    );
    const items = await Promise.all(asArray<Json>(canvas.items).map(whole));
    const images = imagesOf({ ...canvas, items } as IIIFCanvas);
    if (!images.length) throw new Error("No image");
    const { width, height } = canvasSize(canvas as IIIFCanvas);
    /** Puts an element where the Canvas has a rectangle of it, in shares of the box. */
    const place = (element: HTMLElement, rect: Rect) => {
      element.style.left = `${(100 * rect.x) / width}%`;
      element.style.top = `${(100 * rect.y) / height}%`;
      element.style.width = `${(100 * rect.width) / width}%`;
      element.style.height = `${(100 * rect.height) / height}%`;
    };

    const covered: Rect[] = [];
    for (const [index, image] of images.entries()) {
      const { body, target } = image;
      const share =
        Math.max(target.width, target.height) / Math.max(width, height);
      let found = await find(image, PICTURE_SIZE * share, request);
      // Nor one of no size on its Canvas, where neither says how large it is.
      if (!share) throw new Error("No picture");
      const img = doc.createElement("img");
      try {
        await load(img, found.src);
      } catch (failure) {
        // Its service answered with no picture: the image itself, as Document's stills are.
        const whole = itself(image);
        if (signal.aborted || whole.src === found.src) throw failure;
        found = whole;
        await load(img, found.src);
      }
      const { part, of } = found;
      // The first is named as the page is, one name for them all (G196); another by its
      // own label, if it has one.
      const alt = index ? read(body.label) : name;
      say(img, { text: "", lang: alt.lang });
      img.alt = alt.text;

      // As the Canvas shows it: whole, or its part, in its place, turned as it says.
      const shown = part ?? of;
      const w = ((img.naturalWidth || target.width) * shown.width) / of.width;
      const h =
        ((img.naturalHeight || target.height) * shown.height) / of.height;
      const { degrees, mirror } = parseRotation(image.rotation) ?? {
        degrees: 0,
        mirror: false,
      };
      const turn = (degrees * Math.PI) / 180;
      const [cos, sin] = [Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn))];
      const [across, down] = [w * cos + h * sin, w * sin + h * cos];
      const scale = Math.min(target.width / across, target.height / down);
      const centered = (w: number, h: number): Rect => ({
        x: target.x + (target.width - w * scale) / 2,
        y: target.y + (target.height - h * scale) / 2,
        width: w * scale,
        height: h * scale,
      });
      // In a box of its own: beside words, a picture is left out of the tags of the file
      // Firefox makes, its name with it (1.1.1).
      const held = doc.createElement("span");
      held.append(img);
      place(held, centered(w, h));
      if (degrees || mirror)
        held.style.transform = `rotate(${degrees}deg) scaleX(${mirror ? -1 : 1})`;
      if (part) {
        held.style.overflow = "hidden";
        img.style.position = "absolute";
        place(img, {
          x: (-width * part.x) / part.width,
          y: (-height * part.y) / part.height,
          width: (width * of.width) / part.width,
          height: (height * of.height) / part.height,
        });
      }
      box.append(held);
      // Turned askew, its corners leave some of its place bare. Else all of it but a hair
      // at each edge, where the words under it would show as specks.
      if (degrees % 90 === 0)
        covered.push(centered(0.996 * across, 0.996 * down));
    }

    const annotations = [
      ...(await texts).flatMap((page) =>
        page.status === "fulfilled" ? asArray<Json>(page.value?.items) : [],
      ),
      ...job.addedSets.flatMap((set) =>
        set.entries
          .filter((entry) => entry.canvasId === canvas.id)
          .map((entry) => entry.annotation),
      ),
    ];
    const units = readTextUnits(
      annotations.map((annotation) => ({
        annotation: annotation as never,
        targetIndex: 0,
      })),
      (rect, id) => (!id || id === canvas.id ? rect : null),
      "line",
    );
    // Each once: the Canvas may name a page of them twice, or the page have added it too.
    const once = new Map(
      units.map((unit) => [JSON.stringify([unit.text, unit.world]), unit]),
    );
    // Before the pictures, so under them. One that nothing covers would show: left out.
    const lines: Array<{ words: HTMLElement; down: boolean; size: number }> =
      [];
    for (const { text, lang, world } of once.values()) {
      const x = world.x + world.width / 2;
      const y = world.y + world.height / 2;
      const over = covered.find(
        (rect) =>
          x >= rect.x &&
          x <= rect.x + rect.width &&
          y >= rect.y &&
          y <= rect.y + rect.height,
      );
      if (!over) continue;
      const left = Math.max(world.x, over.x);
      const top = Math.max(world.y, over.y);
      const words = doc.createElement("div");
      say(words, { text, lang });
      place(words, {
        x: left,
        y: top,
        width: Math.min(world.x + world.width, over.x + over.width) - left,
        height: Math.min(world.y + world.height, over.y + over.height) - top,
      });
      // Written down the page where its place is that tall: Japanese, or a title on a spine.
      const down = world.height > 2 * world.width;
      if (down) words.style.writingMode = "vertical-rl";
      const size = (100 * (down ? world.width : world.height)) / height;
      words.style.fontSize = `calc(${size}cqh)`;
      lines.push({ words, down, size });
    }
    // White over them all, under the pictures: one with nothing in places shows what is
    // painted under it, as on the Canvas, and never the words.
    const ground = doc.createElement("span");
    place(ground, { x: 0, y: 0, width, height });
    box.prepend(...lines.map(({ words }) => words), ground);
    // As tall as its line, or as small as fits its words along it, its padding aside, all
    // measured at once: a letter its place cuts off is not in the file Chrome makes. Then in
    // whole pixels, as Chrome on macOS puts a font in the file for each size it finds: two
    // pages of a newspaper, 234 fonts in 2.7 MB, are 25 in half a megabyte.
    const fits = lines.map(({ words, down }) => {
      const [room, long] = down
        ? [words.clientHeight, words.scrollHeight]
        : [words.clientWidth, words.scrollWidth];
      return long > room ? (room - 3) / (long - 2) : 1;
    });
    lines.forEach(({ words, size }, at) => {
      words.style.fontSize = "";
      words.style.fontSize = `max(1px, round(down, ${size * fits[at]}cqh, 1px))`;
    });
  };

  // Figures, no words of Clover's. Said as each quarter comes, and between, at the most
  // every five seconds, so a long book never talks over what is being read (4.1.3).
  let done = 0;
  let said = Date.now();
  let quarter = 0;
  const progress = () => {
    status.textContent = `${done} / ${sheets.length}`;
  };
  if (sheets.length) progress();
  const waiting = [...sheets];
  await Promise.all([
    ...logos,
    ...Array.from({ length: AT_ONCE }, async () => {
      for (let sheet; !signal.aborted && (sheet = waiting.shift()); ) {
        try {
          await fill(sheet);
        } catch {
          // Never a page with a picture missing: it is among those not included.
          sheet.section.remove();
        }
        done += 1;
        const reached = Math.floor((4 * done) / sheets.length);
        if (reached <= quarter && Date.now() - said < SAY_EVERY) continue;
        quarter = reached;
        said = Date.now();
        progress();
      }
    }),
  ]);
  if (signal.aborted) return;

  const included = sheets.filter(({ section }) => section.isConnected);
  const leftOut = canvases.filter(
    (canvas) => !included.some((sheet) => sheet.canvas === canvas),
  );
  if (leftOut.length) {
    const words = own("downloadPrintLeftOut");
    add(cover, "h2", words);
    const list = add(cover, "ul");
    for (const canvas of leftOut) add(list, "li", nameOf(canvas));
    // Said with the count too, as the list comes where nobody has gone (4.1.3).
    status.append(" ");
    add(status, "span", {
      ...words,
      text: `${words.text} (${leftOut.length})`,
    });
  }
  go.removeAttribute("aria-disabled");
  does(go, view.print);
  if (included.length) view.print();
}

/**
 * Loads a picture, refused where it does not come. Told by its events, never by its
 * `decode()`: someone may go back to the page while a long book loads, and a browser may
 * not decode for a tab that is behind another until it is in front again (Chrome 128).
 */
const load = (img: HTMLImageElement, src: string | undefined) =>
  new Promise((come, refuse) => {
    if (!src) return refuse(new Error("No address"));
    img.onload = come;
    img.onerror = refuse;
    img.src = src;
  });

/** What stands in for an image in a value's HTML: its own words (1.1.1). */
const wordsOf = (tag: string) => /\salt=(["'])([^]*?)\1/i.exec(tag)?.[2] ?? "";

/** An annotation page the resource only names, to be fetched. */
const isNamed = (page: Json | undefined) => Boolean(page?.id && !page.items);

/** A picture found: where to ask for it, and what of it to show. */
interface Found {
  src?: string;
  /** The part to show of it, where it is more of its image than the Canvas shows. */
  part?: Rect | null;
  /** The picture's size, in what `part` is measured in. */
  of: { width: number; height: number };
}

/**
 * An image whole, by its own address, but only one whose own `width` and `height` say it is
 * no larger than a page's picture: never a scan of hundreds of megabytes, unasked.
 */
function itself({ body, region }: PaintedImage): Found {
  const { id, width, height } = body as Json & Found["of"];
  const small =
    width > 0 && height > 0 && Math.max(width, height) <= PICTURE_SIZE;
  return {
    src: small ? id : undefined,
    part: parseRegion(region, width, height),
    of: { width, height },
  };
}

/**
 * Where to ask for a picture: its image service, strictly as its `info.json` says it can
 * answer, for `size` pixels at the most. A static one (level 0) gives only what it lists:
 * the smallest size that fills `size`, else its largest, else the image whole, as Document
 * asks for its stills (`sizedImageUrl`). Where the service cannot say (it has none, its
 * `info.json` is not to be read, access to it is not granted), the image by its own address
 * (`itself`). Of an image the Canvas shows a part of, that part alone, else, where no server
 * cuts it, all of it, to be cut here.
 */
async function find(
  image: PaintedImage,
  size: number,
  request: CloverRequest | undefined,
): Promise<Found> {
  const { service, region: cut } = paintedImage(image) ?? {};
  const pixels = Math.max(1, Math.ceil(size));
  let asked = undefined as Promise<void> | void;
  const make = () =>
    picture({ service, region: cut }, pixels, request, (address, probes) => {
      asked = awaitAccess(address, probes, request);
    });
  let sized = await make();
  if (asked) {
    // Behind a sign-in: again, once its probe has been asked with what access the page
    // holds, as someone let in to a page of a book is let in to the rest (Auth 2.0).
    await asked;
    sized = await make();
  }
  if (sized) return { src: sized, of: { width: 1, height: 1 } };
  const all = cut && (await picture({ service }, PICTURE_SIZE, request));
  if (!all) return itself(image);
  const of = (await fetchInfo(service!, { request }).catch(protectedInfo))!;
  return { src: all, part: parseRegion(image.region, of.width, of.height), of };
}

/**
 * A provider's logo, as `Provider` shows it, by its own address, and blended into the page
 * (`Provider/blend.ts`), so one made for a dark page does not vanish on white. One that
 * does not load is left out: its provider's name is beside it, or its line goes too.
 */
async function drawLogo(
  to: HTMLElement,
  address: string,
  { text, lang }: LocalizedValue,
  { request }: PrintJob,
  signal: AbortSignal,
) {
  const doc = to.ownerDocument;
  const logo = doc.createElement("img");
  logo.className = "logo";
  logo.alt = text;
  if (lang) logo.lang = lang;
  const filter = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
  filter.setAttribute("aria-hidden", "true");
  filter.setAttribute("width", "0");
  filter.setAttribute("height", "0");
  to.append(logo, filter);
  const id = `logo-${doc.images.length}`;
  try {
    await load(logo, address);
  } catch {
    (text ? to : logo).remove();
    return;
  }
  try {
    const { blendLogo } = await import("../Provider/blend");
    await blendLogo(logo, filter, id, request, signal);
  } catch {
    // As published, then.
  }
}

/**
 * The view's styles, made in its own window, as a sheet made in another's cannot be
 * adopted; or a `<style>` given the page's nonce (`cspNonce`) where a browser makes none
 * (Safari before 16.4, Firefox before 101).
 */
function dress(view: Window, doc: Document) {
  const { CSSStyleSheet } = view as Window & typeof globalThis;
  if (
    "adoptedStyleSheets" in doc &&
    CSSStyleSheet &&
    "replaceSync" in CSSStyleSheet.prototype
  ) {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS);
    doc.adoptedStyleSheets = [sheet];
    return;
  }
  const style = doc.createElement("style");
  style.nonce = cspNonce(document);
  style.textContent = CSS;
  doc.head.append(style);
}

/*
 * What the ready server hands the viewer app to draw: Clover's elements, as plain data.
 * The server writes it from a layout the engine checked (`view.ts`), and the app builds
 * the elements from it, each by name, never from markup (`viewer/src/elements.ts`). Both
 * take its shape from here, with what else the library, the server and the app must say
 * alike. This module imports nothing, so the app carries none of the server.
 */

/**
 * An MCP App's page, as the MCP Apps specification types it: what a read of the app's
 * resource gives, and what a client that shows apps says it takes.
 */
export const APP_MIME_TYPE = "text/html;profile=mcp-app";

/** Where a tool's result holds a view: in its `structuredContent`, under this key. */
export const VIEW_KEY = "cloverView";

/**
 * And where it holds each resource's summary, for a host that hands its model the
 * structured content in the text's place: beside the answer's own fields, before the
 * view.
 */
export const SUMMARIES_KEY = "summaries";

/**
 * And where it says how the page is styled for it, beside the view, where the
 * conversation asked for a look of its own. With none, the page follows its host: the
 * host's light or dark theme, its ground where Clover's colors hold on it, and its font.
 */
export const STYLING_KEY = "cloverStyling";

/**
 * A look a conversation asked for, as the app's page wears it: each color as six hex
 * digits, held to WCAG's contrast by the server that resolved it (`look.ts`) and
 * again by the app (`styling.ts`), which wears none of a look that does not hold.
 */
export interface Styling {
  /**
   * The palette: Clover's own colors (`light`), or the dark palette. Left out: the
   * host's theme. A look with an accent names it, as the accent is held to that
   * palette's ground; one that does not is light.
   */
  theme?: "light" | "dark";
  /**
   * Clover's accent: its rings, what is selected, and, but for a dark look's own fill
   * (`accentFill`), a control under the pointer.
   */
  accent?: string;
  /**
   * Text in the accent. Left out in the higher-contrast mode, where such text takes the
   * text's own color.
   */
  accentText?: string;
  /**
   * A dark look's: what fills a control under its white glyph, pointed at, focused or
   * pressed, as the accent does in a light one. On a dark ground the accent is a lighter
   * step, which rings and marks there and carries no white glyph; the fill is the color
   * itself (`--clover-accent-fill`).
   */
  accentFill?: string;
  /** Clover's higher-contrast mode: the accent rings a control, and fills none. */
  highContrast?: true;
  /** The page's font: a family or several, as CSS lists them. */
  font?: string;
  /** Its titles', where they have one of their own. */
  titleFont?: string;
  /**
   * A site's own background and text, where either was asked for, with what Clover mixes
   * from them, by its colors' own names (`--clover-color-primary`): each pair Clover
   * shows holds WCAG's contrast (`paletteHolds`).
   */
  palette?: Palette;
}

/** What a background and a text color of a site's own make of Clover's five. */
export const PALETTE_KEYS = [
  "primary",
  "primary-muted",
  "secondary",
  "secondary-muted",
  "secondary-alt",
] as const;

export type Palette = Record<(typeof PALETTE_KEYS)[number], string>;

/**
 * An accent asked for with no theme, as each palette wears it, so the page wears it in
 * its host's theme: each with its own `theme`, the light one without the accent where
 * it cannot be worn there.
 */
export interface Looks {
  light: Styling;
  dark: Styling;
}

/** What a result carries of a look: one, or one for each palette. */
export type Asked = Styling | Looks;

/** An element to build: one of Clover's, or one of a layout's own (`div`, `section`…). */
export interface ViewElement {
  /** Its name, as HTML writes it: `clover-root`, `clover-body`, `div`. */
  tag: string;
  /** Its attributes, each as text: a boolean that is on is `""`. */
  attrs?: Record<string, string>;
  /** Its style, a property and its value at a time, as CSS writes them. */
  style?: [name: string, value: string][];
  children?: ViewElement[];
}

/** What to draw: the elements, in order. */
export interface View {
  elements: ViewElement[];
}

/**
 * Clover's elements that show a view with its controls over it, Full screen among them:
 * the Viewer in each template, a layout's Body, and a Canvas, a Pdf, a Scene or a Timeline
 * by itself. A view in the conversation never offers Full screen (Mat, 2026-12-17: "make
 * sure clover mcp always disables full screen in all instances"): the app leaves it out
 * of each (`app.ts`), and the server says so where a layout asked for one's controls
 * (`preview.ts`).
 */
export const FULL_SCREEN_PARTS = [
  "clover-viewer",
  "clover-body",
  "clover-canvas",
  "clover-pdf",
  "clover-scene",
  "clover-timeline",
] as const;

/** Whether an element's `controls` gives it none, as Clover reads the attribute. */
export const noControls = (controls: string | null | undefined): boolean =>
  controls?.trim().toLowerCase() === "false";

/*
 * The web, through the server. A host frames the app under a policy that may refuse it
 * the web, whatever the server declares for it, and IIIF comes from anywhere. So what
 * the page could not load, the app asks of the server that gave it its view, which reads
 * the public web: by a read of a resource (`resources/read`), which a host passes on,
 * at an address of the server's own that holds the one on the web. A host that passes
 * no such read on, as ChatGPT does not, passes a call of a tool on, which every host
 * that shows MCP Apps does: so the same read is a tool of the server's too, for the app
 * alone (`WEB_TOOL`), given the same address and answering with the same contents.
 */

/** Where the server's addresses for the web begin. */
export const WEB_PREFIX = "clover-mcp://web/";

/** The template the server lists them by: all that follows is the request. */
export const WEB_TEMPLATE = `${WEB_PREFIX}{+request}`;

/**
 * The tool that reads one of those addresses for the app, which a host shows no model
 * (its `visibility` is the app's alone): its input is the address (`uri`).
 */
export const WEB_TOOL = "clover_read_web";

/**
 * Where its result holds what a read of the address holds (`contents`): in its `_meta`,
 * which a host hands the app and no model, so nothing of the web reaches one.
 */
export const WEB_META_KEY = "cloverWeb";

/**
 * What is asked for: an address on the web, the types its asker takes, and, of a file
 * read a part at a time (a `Video`, a `Sound` or a PDF, which may be larger than one
 * answer holds), which of its bytes.
 */
export interface WebRequest {
  address: string;
  /** As an `Accept` header holds them. */
  accept?: string;
  /** The first byte asked for and the last, counted from 0, as a `Range` header has them. */
  range?: WebRange;
}

/** A part of a file: its first byte and its last, counted from 0. */
export type WebRange = [from: number, to: number];

/** The types a request may ask for: what a header holds, and no longer than one needs. */
const ACCEPT = /^[\x20-\x7e]{1,256}$/;

/** A part as it is written, `0-4194303`: whole numbers, the last no less than the first. */
const RANGE = /^(\d{1,15})-(\d{1,15})$/;

const rangeHolds = (range: unknown): range is WebRange =>
  Array.isArray(range) &&
  range.length === 2 &&
  range.every((each) => Number.isSafeInteger(each) && each >= 0) &&
  range[0] <= range[1];

/** A request as the address the app reads. */
export const webUri = ({ address, accept, range }: WebRequest): string => {
  const asked = [
    accept && ACCEPT.test(accept) ? `accept=${encodeURIComponent(accept)}` : "",
    rangeHolds(range) ? `range=${range[0]}-${range[1]}` : "",
  ].filter(Boolean);
  return `${WEB_PREFIX}${encodeURIComponent(address)}${
    asked.length ? `?${asked.join("&")}` : ""
  }`;
};

/**
 * And an address read back as the request it holds, where it holds one: an `http:` or
 * `https:` address, with no user name or password in it.
 */
export const webRequestOf = (uri: string): WebRequest | null => {
  if (!uri.startsWith(WEB_PREFIX)) return null;
  const [path, query = ""] = uri.slice(WEB_PREFIX.length).split("?", 2);
  try {
    const url = new URL(decodeURIComponent(path));
    if (!/^https?:$/.test(url.protocol) || url.username || url.password)
      return null;
    // What follows the address: the types, then the part, each once and nothing else.
    const asked = /^(?:accept=([^&]+))?(?:(?:^|&)range=([^&]+))?$/.exec(query);
    const accept = asked?.[1] ? decodeURIComponent(asked[1]) : undefined;
    const part = RANGE.exec(asked?.[2] ?? "");
    const range = part && [Number(part[1]), Number(part[2])];
    return {
      address: url.href,
      ...(accept && ACCEPT.test(accept) && { accept }),
      ...(rangeHolds(range) && { range }),
    };
  } catch {
    return null;
  }
};

/**
 * Why the server passed nothing on: the address is not one it reads; it is on this
 * computer or a private network; the answer is larger than it passes on; it did not come
 * in time; the address could not be reached; or the answer is a web page, which Clover
 * never opens (`web.ts`).
 */
export type WebRefusal =
  | "address"
  | "private"
  | "large"
  | "slow"
  | "unreachable"
  | "page";

/**
 * What the server answers a read with, first, as JSON: the status the web answered with
 * and how many bytes, or why there is neither. Those bytes follow it, as the read's next
 * content, their type beside them, where there are any. Where the web answered with a
 * part of a file (206), which part: the byte it begins at, and how many the whole file
 * has, where the web said. And where a redirect led the read to another address than
 * the one asked for, that address: what the answer names beside itself, a playlist's
 * parts say, is named against it. And where the web asked to be asked less (429, or 503
 * with a time), how many seconds it asked to be left before it is asked again, as its
 * `Retry-After` said, which the app waits out (`through-server.ts`).
 */
export interface WebAnswer {
  status?: number;
  bytes?: number;
  refused?: WebRefusal;
  from?: number;
  of?: number;
  at?: string;
  again?: number;
}

/** The most seconds a site's wait is passed on as: a day, past which none is waited. */
export const MOST_AGAIN = 86_400;

/*
 * And the app's own files that its page does not hold: PDF.js, which reads a PDF, and its
 * data. The page holds every other module as text; with these, which come to more than all
 * the rest, it would pass the 6 MB AWS Lambda answers with at once (`build/build.mjs`). So
 * the app asks the server for each as it first shows a PDF, by the same two ways, at an
 * address that names the file (`viewer-files.ts`).
 */

/** Where the server's addresses for those files begin. */
export const FILE_PREFIX = "clover-mcp://viewer/";

/** The template the server lists them by. */
export const FILE_TEMPLATE = `${FILE_PREFIX}{file}`;

/** A file's name, as Clover's build gives one of PDF.js's: no other file is given. */
const FILE = /^pdfjs-[\w-]{1,80}\.m?js$/;

/** A file as the address the app reads. */
export const fileUri = (name: string): string => `${FILE_PREFIX}${name}`;

/** And an address read back as the file it names, where it names one. */
export const fileOf = (uri: string): string | null => {
  const name = uri.startsWith(FILE_PREFIX) ? uri.slice(FILE_PREFIX.length) : "";
  return FILE.test(name) ? name : null;
};

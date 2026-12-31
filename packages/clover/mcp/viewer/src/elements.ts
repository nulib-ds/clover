/*
 * A view as elements: what a tool's result asks the app to draw (`src/wire.ts`), a
 * layout the docs' engine checked, as plain data. Each element is made by its name and
 * each attribute set by its name, with `createElement` and `setAttribute`: nothing here
 * is parsed from markup, so no text a model or a resource wrote becomes a script, a
 * handler or an element nobody named.
 *
 * The server builds a view from a checked layout (`src/view.ts`). The app holds it to
 * what such a view can be all the same, since it draws a result from whichever server
 * framed it: Clover's own elements and the few of the page's a layout may hold, their
 * attributes by name, and a style a property at a time, none of whose values can load an
 * address. A view with an element that is neither is not drawn at all.
 */
import { VIEW_KEY, type View, type ViewElement } from "../../src/wire";

/**
 * The page's own elements a layout may hold, as the engine's `ELEMENTS` has them
 * (`elements.test.ts` holds the two alike).
 */
export const PLAIN_ELEMENTS = [
  "div",
  "section",
  "aside",
  "header",
  "footer",
  "nav",
] as const;

/** One of Clover's elements, by its name: `clover-root`, `clover-required-statement`. */
const CLOVER_ELEMENT = /^clover-[a-z]+(?:-[a-z]+)*$/;

/**
 * What one of the page's own elements may carry, `data-number` a view's place among
 * those side by side (`numbered`, `src/preview.ts`); and the one value each of two may
 * take: a box of words that scrolls is a group the keyboard's focus stops at, in the
 * order it is read (`reachable`, `docs/lib/compose/space.ts`).
 */
const PLAIN_ATTRIBUTES = new Set([
  "id",
  "class",
  "role",
  "tabindex",
  "aria-label",
  "data-number",
]);
const ONLY: Readonly<Record<string, string>> = { role: "group", tabindex: "0" };

/** An attribute's name, as HTML writes one: `iiif-content`, `heading-level`. */
const ATTRIBUTE = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

/**
 * What no element is given: a style as text (it is set a property at a time), another
 * element's behavior, a slot, and a place to remember a size in, which a frame has not.
 */
const NEVER = new Set(["style", "is", "slot", "storage-key"]);

/** Ids the page itself uses: a view's element takes none of them. */
const OWN_IDS = new Set(["status"]);

/** A style's property, as CSS writes one, a custom property among them. */
const PROPERTY = /^-{0,2}[a-z][a-z0-9-]*$/;

/**
 * The functions a style's value may call: sizes, places, colors and gradients. None loads an
 * address, as `url()` and `image-set()` do, and a value with any other is not set.
 */
const FUNCTIONS = new Set([
  "var",
  "env",
  "calc",
  "min",
  "max",
  "clamp",
  "round",
  "minmax",
  "repeat",
  "fit-content",
  "linear-gradient",
  "radial-gradient",
  "conic-gradient",
  "repeating-linear-gradient",
  "repeating-radial-gradient",
  "repeating-conic-gradient",
  "rgb",
  "rgba",
  "hsl",
  "hsla",
  "hwb",
  "lab",
  "lch",
  "oklab",
  "oklch",
  "color",
  "color-mix",
  "light-dark",
]);

/** The most a view may hold, well past any layout the engine writes. */
export const MOST_ELEMENTS = 400;
export const MOST_DEPTH = 16;
const MOST_ATTRIBUTE = 200_000;
const MOST_STYLE = 300;

/** Clover's elements that load a resource and say what they show: a Root, the Viewer. */
const ROOTS = new Set(["clover-root", "clover-viewer"]);

/**
 * Clover's parts that load what they are given themselves, with no Root to load it for
 * them, and the property each takes its request in: a Map of georeferences, which the
 * fitter shows by itself (`fit.ts`), and the Canvases of a layout with no Root, a PDF's
 * among them. In a Root, a part's view and its request are the Root's.
 */
export const LOADS_ALONE: Readonly<Record<string, "options" | "request">> = {
  "clover-canvas": "options",
  "clover-timeline": "options",
  "clover-scene": "options",
  "clover-pdf": "options",
  "clover-map": "request",
  "clover-items": "request",
};
const ALONE = Object.keys(LOADS_ALONE).join(", ");

/** Each part of a view that loads by itself: one with no Root around it, or its own content. */
const aloneIn = (elements: HTMLElement[]) =>
  elements
    .flatMap((element) => [
      ...(element.matches(ALONE) ? [element] : []),
      ...element.querySelectorAll<HTMLElement>(ALONE),
    ])
    .filter(
      (element) =>
        element.hasAttribute("iiif-content") || !element.closest("clover-root"),
    );

/**
 * Whether a style's value is one to set: no escape, which could spell a function's name
 * another way, and no function but those above.
 */
const styleHolds = (value: string): boolean =>
  value.length <= MOST_STYLE &&
  !value.includes("\\") &&
  [...value.matchAll(/([a-z-]+)\s*\(/gi)].every(([, name]) =>
    FUNCTIONS.has(name.toLowerCase()),
  );

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

/** The view a tool's result holds, where it holds one. */
export const viewIn = (result: {
  structuredContent?: unknown;
}): View | null => {
  const view = isRecord(result.structuredContent)
    ? result.structuredContent[VIEW_KEY]
    : undefined;
  return isRecord(view) && Array.isArray(view.elements)
    ? (view as unknown as View)
    : null;
};

export interface Built {
  /** The view's elements, in its order, for the page to hold. */
  elements: HTMLElement[];
  /** Each Root and Viewer among them, wherever it is. */
  roots: HTMLElement[];
  /** Each part among them that loads by itself, with no Root (`LOADS_ALONE`). */
  alone: HTMLElement[];
  /** Each of the page's own elements among them: what a layout laid out itself. */
  plain: HTMLElement[];
}

/**
 * A view's elements, built in `doc` and not yet on the page, or null where it is not a
 * view to draw: no elements, one that is neither Clover's nor the page's, or more of
 * them, or deeper, than a layout is.
 */
export const buildView = (view: unknown, doc: Document): Built | null => {
  if (!isRecord(view) || !Array.isArray(view.elements)) return null;
  const roots: HTMLElement[] = [];
  const plain: HTMLElement[] = [];
  let count = 0;

  const build = (given: unknown, depth: number): HTMLElement | null => {
    if (!isRecord(given) || typeof given.tag !== "string") return null;
    const { tag, attrs, style, children } = given as unknown as ViewElement;
    const own = (PLAIN_ELEMENTS as readonly string[]).includes(tag);
    if (!own && !CLOVER_ELEMENT.test(tag)) return null;
    count += 1;
    if (count > MOST_ELEMENTS || depth > MOST_DEPTH) return null;

    const element = doc.createElement(tag);
    for (const [name, value] of Object.entries(isRecord(attrs) ? attrs : {})) {
      if (typeof value !== "string" || value.length > MOST_ATTRIBUTE) continue;
      if (!ATTRIBUTE.test(name) || name.startsWith("on") || NEVER.has(name))
        continue;
      if (own && !PLAIN_ATTRIBUTES.has(name)) continue;
      if (own && value !== (ONLY[name] ?? value)) continue;
      if (name === "id" && OWN_IDS.has(value)) continue;
      element.setAttribute(name, value);
    }
    for (const entry of Array.isArray(style) ? style : []) {
      if (!Array.isArray(entry)) continue;
      const [name, value] = entry as unknown[];
      if (typeof name !== "string" || typeof value !== "string") continue;
      if (PROPERTY.test(name) && styleHolds(value))
        element.style.setProperty(name, value);
    }
    for (const child of Array.isArray(children) ? children : []) {
      const built = build(child, depth + 1);
      if (!built) return null;
      element.append(built);
    }
    if (ROOTS.has(tag)) roots.push(element);
    if (own) plain.push(element);
    return element;
  };

  const elements: HTMLElement[] = [];
  for (const given of view.elements) {
    const built = build(given, 1);
    if (!built) return null;
    elements.push(built);
  }
  return elements.length
    ? { elements, roots, alone: aloneIn(elements), plain }
    : null;
};

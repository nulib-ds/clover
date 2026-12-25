import docsMenu from "content/docs/_meta";
import primitivesMenu from "content/docs/primitives/_meta";
import { elementLoads, partLoads, sizes, kB } from "docs/lib/sizes";
import {
  CAPABILITIES,
  type Capability,
  PROPERTY_WORDS,
} from "docs/lib/compose/capabilities";
import { USE_CASES } from "docs/lib/compose/use-cases";
import type {
  AttributeType,
  ElementDocs,
  ElementSpec,
} from "../../../packages/clover/src/web-components/spec";
import { DOCS, SPECS } from "../../../packages/clover/src/web-components/specs";

/**
 * What the compose helpers know of Clover (AGENTS.md, "Agent tools (WebMCP)"): its parts,
 * the Root, the Viewer and its templates, and what each part handles, read from where
 * Clover already says it, so the catalog grows as Clover does:
 *
 * - each part and its props: its element's spec (`SPECS`, with its docs, `DOCS()`), which
 *   every part has for its web component. A new element is a new part here.
 * - the templates: the Viewer's spec, its `template` words, and the props whose
 *   description opens with the templates that read them ("Default and Document: …").
 * - where each is documented: the docs' menus, else `DOCUMENTED_ON`.
 * - what each adds to a page: `sizes.json` (`docs/lib/sizes.ts`).
 * - what each handles: `capabilities.ts`, kept by hand, and the IIIF property each
 *   property part reads, its own name.
 * - what each is for: `use-cases.ts`, kept by hand, the use case its docs page opens on.
 *
 * Kept by hand besides: the few facts no source holds, each a small table below with a
 * test that fails when Clover outgrows it (`catalog.test.ts`).
 */

export type PropType = AttributeType;

/** A prop a layout can give as a plain value: one an attribute carries. */
export interface PropInfo {
  /**
   * Its name in a layout, which is React's (`headingLevel`), but for a prop that says
   * where a part opens, which React's code writes as its `defaultX` (`reactProp`).
   */
  prop: string;
  /** Its name in HTML: `heading-level`. */
  attribute: string;
  /**
   * Its name in React's code, where that is not `prop`: `defaultValue` for a Panel's
   * `value` (`reactProp`), so a suggestion names it as React's code writes it.
   */
  react?: string;
  type: PropType;
  /** A number's least value. */
  min?: number;
  description: string;
  default?: string;
}

/**
 * What only code can give an element, never a layout's plain values: a property an
 * attribute cannot carry (a function, an object the page builds), or a callback, with the
 * event its element sends for it.
 */
export interface CodeInfo {
  /** Its name in React, and the element's property: `renderers`, `onCanvasChange`. */
  prop: string;
  /** A callback's event, as its element sends it: `clover-canvas-change`. */
  event?: string;
  /** As TypeScript writes it: a property's type, or an event's `detail`. */
  type: string;
  /**
   * A callback as React calls it, its arguments by name (`onStatusChange(status, error)`):
   * what its element's event carries as its `detail`'s properties (`{ status, error }`),
   * so React's `onReady` is given the handle itself, where the event has `{ handle }`. A
   * sentence instead, where React has no such callback (`IN_REACT`).
   */
  react?: string;
  description: string;
}

export interface PartInfo {
  /** As `@nulib/clover` exports it: `RequiredStatement`. */
  name: string;
  /** Its element: `clover-required-statement`. */
  tag: string;
  /** As React's code writes it: `Clover.RequiredStatement`, or `Map`. */
  jsx: string;
  /** Where React imports it from. */
  from: string;
  kind: ElementSpec["kind"];
  /** It draws nothing outside a Root. */
  needsRoot: boolean;
  /** It is read by, and so sits in, one of these parts only: a Tab in a Panel. */
  inside?: readonly string[];
  /**
   * What it shows of what is put in it: anything, one element, or these parts; nothing,
   * without.
   */
  holds?: "anything" | "one element" | readonly string[];
  description: string;
  /** What it is for, as its docs page's lede ends (`use-cases.ts`). */
  use?: string;
  props: PropInfo[];
  /**
   * What only code can give it, never a layout's plain values: a function, a callback,
   * an object the page builds (`renderers`, `onCanvasChange`).
   */
  codeProps: string[];
  /** The same, each with its type, its event and what it is. */
  code: CodeInfo[];
  /** Its page in the docs, under the site: `/docs/primitives/rights`; "" for none. */
  docs: string;
  /** The page is its own, in the docs' menu, not one it shares with another part. */
  ownPage: boolean;
  /** What it adds to a page with a Root (or, alone, what a page with it loads), in kB. */
  loads?: { react?: string; html?: string };
  /** What it handles (`capabilities.ts`), and for a property part the property it reads. */
  capabilities: string[];
}

export interface TemplateInfo {
  /** As `@nulib/clover/templates` exports it: `Document`. */
  name: string;
  /** As the element's `template` attribute says it: `document`. */
  word: string;
  description: string;
  /** What it is for, as its docs page's lede ends (`use-cases.ts`). */
  use?: string;
  /** Its page in the docs, under the Viewer's: `/docs/viewer/document`. */
  docs: string;
  /** Its own props, besides the Viewer's. */
  props: PropInfo[];
  /** What a page with a Viewer in it loads, in kB. */
  loads?: string;
}

/**
 * Where React imports a part from, where it is not `@nulib/clover`: none, since `Map`
 * joined the parts (`<Clover.Map />`, 2026-11-03; `@nulib/clover/map` still exports it).
 */
const ENTRY: Record<string, string> = {};

/**
 * The parts whose element only the part around it reads (`kind: "config"`), and those that
 * divide the part around them: where each must sit.
 */
const INSIDE: Record<string, readonly string[]> = {
  Tab: ["Panel"],
  SplitPane: ["Split"],
  SplitHandle: ["Split"],
};

/**
 * What Body draws each container with, as the reader moves (`content/docs/body.mdx`): a
 * layout places Body in a Root, and these alone, for one kind of container.
 */
export const BODY_DRAWS: readonly string[] = [
  "Canvas",
  "Timeline",
  "Scene",
  "Pdf",
];

/**
 * What a part shows of what a layout puts in it, by hand, as no spec says it: anything,
 * one element (`oneElement`, `layout.ts`), or the parts it draws among its own. It is what
 * React's part and the element both show, as a layout is written as either: a Canvas and a
 * Map show children in React alone, so they are not here. A Panel and a Split hold what
 * sits in them (`INSIDE`), and any other part shows nothing put in it (`heldBy`,
 * `layout.ts`).
 */
const HOLDS: Record<string, "anything" | "one element" | readonly string[]> = {
  Body: ["PanelToggle"],
  Inset: "anything",
  Passage: "anything",
  Provider: ["Logo"],
  ReadMore: "one element",
  SplitPane: "anything",
  Tab: "anything",
};

/**
 * Where a part with no page of its own is documented, as the Glossary's UI components
 * link it (`content/docs/composing/glossary.mdx`).
 */
const DOCUMENTED_ON: Record<string, string> = {
  About: "/docs/panel#sections",
  CollectionSelect: "/docs/collection",
  Inset: "/docs/map#over-other-content",
  Language: "/docs/i18n#placing-the-toggle",
  Next: "/docs/items#one-at-a-time",
  PanelToggle: "/docs/panel#showing-and-hiding-it",
  Passage: "/docs/composing/customizing#a-story-that-follows-the-scroll",
  Position: "/docs/items#one-at-a-time",
  Previous: "/docs/items#one-at-a-time",
  ReadMore: "/docs/composing/customizing#long-values",
  Split: "/docs/composing/customizing#splitting-panes",
  SplitHandle: "/docs/composing/customizing#splitting-panes",
  SplitPane: "/docs/composing/customizing#splitting-panes",
  Status: "/docs/composing/glossary#ui-components",
  Tab: "/docs/panel#sections-of-your-own",
  Tip: "/docs/composing/customizing#controls-of-your-own",
};

/**
 * What React's callback is given, where it is not its event's `detail` by its names, by
 * element (`catalog.test.ts` reads each from its part's own props): Items' `onSelect` and
 * a Root's `onPrint` are handed the event last, the one a page cancels
 * (`event.preventDefault()`), as it cancels the element's; and a root's `clover-ready` is
 * its element's alone, as React reads a Root's Clover with its hooks.
 */
const IN_REACT: Record<string, Record<string, string>> = {
  "clover-items": { onSelect: "onSelect(item, event)" },
  "clover-root": {
    onPrint: "onPrint(canvases, event)",
    onReady:
      "React's Root has no such prop: a component inside it reads its Clover with a hook, as `useClover()`.",
  },
  "clover-viewer": { onPrint: "onPrint(canvases, event)" },
};

/**
 * The props an element reads as where it opens, which React's part of the same name
 * holds for as long as its page hands it each change (`value` with `onValueChange`):
 * given by itself it stays as given, a tab pressed never shown, a Canvas chosen never
 * reached. React's part has a `defaultX` beside each, which opens there and leaves the
 * part its state, and React's code writes that (`reactProp`). By element;
 * `catalog.test.ts` reads each part's own props, and says which to add.
 */
const OPENS_AT: Record<string, readonly string[]> = {
  "clover-panel": ["value"],
  "clover-root": ["canvasId", "manifestId"],
};

/**
 * The parts that fill what they are in, with no size of their own in React: a view by
 * itself, which its page puts in a box (`content/docs/canvas.mdx`). In HTML its element is
 * that box, as tall as the Body where it is given no height (`VIEW_HEIGHT`). From the
 * elements' own styles, which `catalog.test.ts` reads.
 */
export const FILLS: ReadonlySet<string> = new Set([
  "Canvas",
  "Timeline",
  "Scene",
  "Pdf",
]);

/** How tall that is. */
export const VIEW_HEIGHT = "var(--clover-body-height, 60vh)";

/** An element's part: `clover-required-statement` is `RequiredStatement`. */
export const partName = (tag: string) =>
  tag
    .replace(/^clover-/, "")
    .replace(/(^|-)([a-z])/g, (_, __, letter: string) => letter.toUpperCase());

type Entry = string | { title?: string; display?: string };
const titleOf = (entry: Entry) =>
  typeof entry === "string" ? entry : (entry.title ?? "");

/** Each page the docs' menus give a part, by its title, which is the part's name. */
function menuPages(): Record<string, string> {
  const pages: Record<string, string> = {};
  for (const [key, entry] of Object.entries(docsMenu) as [string, Entry][])
    if (!key.startsWith("--")) pages[titleOf(entry)] = `/docs/${key}`;
  for (const [key, entry] of Object.entries(primitivesMenu) as [
    string,
    Entry,
  ][])
    pages[titleOf(entry)] = `/docs/primitives/${key}`;
  return pages;
}

/** The property parts: one IIIF property each, in the primitives' menu. */
const PRIMITIVES = new Set(
  Object.values(primitivesMenu as Record<string, Entry>).map(titleOf),
);

/** An element's props a layout can give, from its spec and its docs. */
function propsOf(spec: ElementSpec, docs: ElementDocs): PropInfo[] {
  return Object.entries(spec.attributes).map(([attribute, read]) => ({
    prop: read.prop,
    attribute,
    ...(reactProp(spec.tag, read.prop) !== read.prop && {
      react: reactProp(spec.tag, read.prop),
    }),
    type: read.type,
    ...(read.min !== undefined && { min: read.min }),
    description: docs.attributes[attribute]?.description ?? "",
    ...(docs.attributes[attribute]?.default !== undefined && {
      default: docs.attributes[attribute].default,
    }),
  }));
}

/**
 * A callback as React calls it: its event's `detail` names its arguments in order, or is
 * its first as it is (`"first"`), which React is then given whole.
 */
export const reactCall = (prop: string, detail: readonly string[] | "first") =>
  `${prop}(${detail === "first" ? "detail" : detail.join(", ")})`;

/**
 * What only code can give an element: its properties no attribute carries, then its
 * callbacks, each with the event its element sends, as its docs describe them, and what
 * React's is given.
 */
function codeOf(spec: ElementSpec, docs: ElementDocs): CodeInfo[] {
  const carried = new Set(Object.values(spec.attributes).map((a) => a.prop));
  return [
    ...(spec.properties ?? [])
      .filter((prop) => !carried.has(prop))
      .map((prop) => ({
        prop,
        type: docs.properties?.[prop]?.type ?? "",
        description: docs.properties?.[prop]?.description ?? "",
      })),
    ...Object.entries(spec.events ?? {}).map(([event, { prop, detail }]) => ({
      prop,
      event,
      type: docs.events?.[event]?.detail ?? "",
      react: IN_REACT[spec.tag]?.[prop] ?? reactCall(prop, detail),
      description: docs.events?.[event]?.description ?? "",
    })),
  ];
}

/**
 * The IIIF property a property part reads: its name, as the property is written
 * (`RequiredStatement` reads `requiredStatement`), for a part that reads its root's
 * Manifest or Canvas (`of`).
 */
function propertyOf(name: string, spec: ElementSpec) {
  const of = Object.values(spec.attributes).find((a) => a.prop === "of");
  if (!PRIMITIVES.has(name) || !Array.isArray(of?.type)) return undefined;
  if (!of.type.includes("manifest")) return undefined;
  return name[0].toLowerCase() + name.slice(1);
}

/** The parts each capability names, inverted: what each part handles. */
function capabilitiesByPart() {
  const by: Record<string, string[]> = {};
  for (const [capability, { parts }] of Object.entries(CAPABILITIES) as [
    string,
    Capability,
  ][])
    for (const part of parts) (by[part] ??= []).push(capability);
  return by;
}

/** The elements that are no part to place: the Viewer and the Root, which hold parts. */
const HOLDERS = new Set(["clover-viewer", "clover-root"]);

let built: Catalog | undefined;

export interface Catalog {
  parts: PartInfo[];
  /** The Root's props. */
  root: PropInfo[];
  rootCodeProps: string[];
  rootCode: CodeInfo[];
  /** The Viewer's own props, which every template reads. */
  viewer: PropInfo[];
  viewerCodeProps: string[];
  viewerCode: CodeInfo[];
  templates: TemplateInfo[];
  /** What the Root and the Viewer are, as their elements' docs say it. */
  describes: { root: string; viewer: string };
}

/** Clover's parts, Root, Viewer and templates, as the compose helpers know them. */
export function catalog(): Catalog {
  if (built) return built;
  const docs = DOCS();
  const pages = menuPages();
  const handles = capabilitiesByPart();
  const loads = (name: string) => {
    const react = (partLoads as Record<string, string>)[name];
    const html = (elementLoads as Record<string, string>)[name];
    return react || html ? { react, html } : undefined;
  };
  const parts = SPECS.filter((spec) => !HOLDERS.has(spec.tag)).map(
    (spec): PartInfo => {
      const name = partName(spec.tag);
      const from = ENTRY[name] ?? "@nulib/clover";
      const property = propertyOf(name, spec);
      const code = codeOf(spec, docs[spec.tag]);
      return {
        name,
        tag: spec.tag,
        jsx: ENTRY[name] ? name : `Clover.${name}`,
        from,
        kind: spec.kind,
        needsRoot: Boolean(spec.needsRoot),
        ...(INSIDE[name] && { inside: INSIDE[name] }),
        ...(HOLDS[name] && { holds: HOLDS[name] }),
        description: docs[spec.tag].description,
        ...(USE_CASES[name] && { use: USE_CASES[name] }),
        props: propsOf(spec, docs[spec.tag]),
        codeProps: code.map((each) => each.prop),
        code,
        docs: pages[name] ?? DOCUMENTED_ON[name] ?? "",
        ownPage: Boolean(pages[name]),
        ...(loads(name) && { loads: loads(name) }),
        capabilities: [
          ...(handles[name] ?? []),
          ...(property ? [property] : []),
        ],
      };
    },
  );
  const spec = (tag: string) => SPECS.find((each) => each.tag === tag)!;
  const viewerSpec = spec("clover-viewer");
  const viewerProps = propsOf(viewerSpec, docs["clover-viewer"]);
  const words = viewerProps.find((each) => each.prop === "template")!
    .type as readonly string[];
  const names = words.map((word) => word[0].toUpperCase() + word.slice(1));
  const owned = viewerProps.map((prop) => ({
    prop,
    owners: templatesOf(prop.description, names),
  }));
  const described = templateDescriptions(
    docs["clover-viewer"].description,
    names,
  );
  const templates = words.map((word, at): TemplateInfo => {
    const name = names[at];
    const size = (sizes as unknown as Record<string, number>)[
      `${word}TemplateFirstViewGzip`
    ];
    return {
      name,
      word,
      description: described[name] ?? "",
      ...(USE_CASES[name] && { use: USE_CASES[name] }),
      // Each template's own page, under the Viewer's (Mat, 2026-11-01).
      docs: `/docs/viewer/${word}`,
      props: owned
        .filter(({ owners }) => owners?.includes(name))
        .map(({ prop }) => prop),
      ...(size !== undefined && { loads: kB(size) }),
    };
  });
  const rootCode = codeOf(spec("clover-root"), docs["clover-root"]);
  const viewerCode = codeOf(viewerSpec, docs["clover-viewer"]);
  built = {
    parts,
    root: propsOf(spec("clover-root"), docs["clover-root"]),
    rootCodeProps: rootCode.map((each) => each.prop),
    rootCode,
    viewer: owned
      .filter(({ owners, prop }) => !owners && prop.prop !== "template")
      .map(({ prop }) => prop),
    viewerCodeProps: viewerCode.map((each) => each.prop),
    viewerCode,
    templates,
    describes: {
      root: docs["clover-root"].description,
      viewer: docs["clover-viewer"].description,
    },
  };
  return built;
}

/**
 * The templates a Viewer prop belongs to, by its description's opening ("Default and
 * Document: …"), each a template's name; none for a prop every template reads.
 */
export function templatesOf(description: string, names: readonly string[]) {
  const opening = description.match(/^([A-Z]\w*(?:(?:, | and )[A-Z]\w*)*): /);
  if (!opening) return undefined;
  const owners = opening[1].split(/, | and /);
  return owners.every((owner) => names.includes(owner)) ? owners : undefined;
}

/**
 * Each template's description, from the Viewer's: "Default (the title over the Body, …),
 * Document (…) or Gallery (…)".
 */
export function templateDescriptions(
  description: string,
  names: readonly string[],
) {
  const found: Record<string, string> = {};
  for (const name of names) {
    const match = description.match(new RegExp(`\\b${name} \\(([^)]*)\\)`));
    if (match) found[name] = match[1];
  }
  return found;
}

/** A part by its name, as React or HTML writes it: `Label`, `Clover.Label`, `clover-label`. */
export function findPart(name: string) {
  const bare = name.replace(/^Clover\./, "").trim();
  const named = bare.startsWith("clover-") ? partName(bare) : bare;
  return catalog().parts.find((part) => part.name === named);
}

/** A template by its name or its word: `Document`, `document`. */
export const findTemplate = (name: string) =>
  catalog().templates.find(
    (template) => template.name === name || template.word === name,
  );

/** Whether an element takes a prop as a property, set by script: `options`. */
export const takesProperty = (tag: string, prop: string) =>
  Boolean(
    SPECS.find((each) => each.tag === tag)?.properties?.includes(prop as never),
  );

/**
 * The attribute an element reads a prop from: `headingLevel` is `heading-level`, and
 * React's `defaultX`, where it opens and what moves it later, is `x`'s. Undefined where
 * the element has none for it.
 */
export function attributeFor(tag: string, prop: string) {
  if (prop === "style") return "style";
  const spec = SPECS.find((each) => each.tag === tag);
  if (!spec) return undefined;
  const read = (name: string) =>
    Object.entries(spec.attributes).find(
      ([, attribute]) => attribute.prop === name,
    )?.[0];
  return (
    read(prop) ??
    (/^default[A-Z]/.test(prop)
      ? read(prop[7].toLowerCase() + prop.slice(8))
      : undefined)
  );
}

/**
 * A prop as React's code names it: its part's `defaultX` where its element reads `x` as
 * where it opens (`OPENS_AT`), as `attributeFor` reads React's `defaultX` as `x`'s; else
 * the name a layout gives it.
 */
export const reactProp = (tag: string, prop: string) =>
  OPENS_AT[tag]?.includes(prop)
    ? `default${prop[0].toUpperCase()}${prop.slice(1)}`
    : prop;

/** Each capability, with the parts that handle it: `capabilities.ts`, and the properties. */
export function capabilities(): Record<string, Capability> {
  const all: Record<string, Capability> = { ...CAPABILITIES };
  for (const part of catalog().parts)
    for (const name of part.capabilities)
      all[name] ??= {
        says: `The IIIF \`${name}\` property: ${part.description}`,
        ...PROPERTY_WORDS[name],
        parts: [part.name],
        resource: "paged",
      };
  return all;
}

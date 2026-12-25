import React from "react";

import { elementTag } from "docs/components/Flavored";
import { attributeFor, takesProperty } from "docs/lib/compose/catalog";
import { type LiveDemo, LiveFrame } from "docs/components/Clover4/LiveCode";
import type { PartName } from "docs/components/Clover4/PartDemo";
import {
  LiveTemplates,
  type TemplateName,
} from "docs/components/Clover4/ViewerDocs";
import { resourceByKey } from "docs/components/Playground/playground-config";
import {
  type CodeAttr,
  type CodeEntry,
  type CodeNode,
  type CodeStyle,
  type CodeTree,
  type Knob,
  type LiveBeside,
  knobId,
  pageAddress,
  publishedAddress,
} from "docs/lib/live-code";
import { type PartDemoResource, RESOURCES } from "docs/lib/part-demo-resources";

/**
 * The live examples (Mat, 2026-10-22: the major props of a component, "adjusted by a
 * visiting user", as the homepage's editor adjusts its own): a component page's first
 * example (`LivePart`) and the Viewer's (`LiveTemplates`), whose code the reader edits, the
 * demo following. A page names its knobs as plain data (`Knob`, `docs/lib/live-code.ts`);
 * this, on the server, lays out the elements they sit on, each prop under the attribute
 * its element's spec reads it from, and throws, failing the build, where an element has
 * none for it. The client draws the code and the demo (`LiveCode.tsx`).
 *
 * ```mdx
 * <LivePart
 *   part="Body"
 *   knobs={[
 *     { prop: "controls", value: true },
 *     { prop: "style.height", value: 320, min: 160, max: 560 },
 *   ]}
 * />
 * ```
 *
 * Pick knobs that change what the demo shows at once: a layout, a size, a control.
 */

/** The attribute an element's spec reads a prop from, or, failing the build, none. */
function attributeOf(tag: string, prop: string) {
  const found = attributeFor(tag, prop);
  if (!found)
    throw new Error(`LiveExample: <${tag}> has no attribute for ${prop}`);
  return found;
}

/** A prop's words, as speech says them: `panelLayout` is "panel layout" (WCAG 2.5.3). */
const wordsOf = (name: string) =>
  name
    .replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`)
    .replace(/-/g, " ");

/** The property an element's spec takes a prop as, or, failing the build, none. */
function propertyOf(tag: string, prop: string) {
  if (!takesProperty(tag, prop))
    throw new Error(`LiveExample: <${tag}> has no property for ${prop}`);
  return prop;
}

/**
 * A knob's name for assistive technology, from its element and prop (a key's own name, for
 * a key of an object: `scrollToZoom`), its unit after.
 */
function labelOf(element: string, knob: Knob) {
  if (knob.label) return knob.label;
  if (!knob.prop.startsWith("style."))
    return `${element} ${wordsOf(knob.prop.split(".").at(-1)!)}`;
  const name = knob.prop.slice(6);
  const words = wordsOf(name.replace(/^--clover-[a-z]+-/, ""));
  const unit =
    knob.format?.replace("{}", "") ||
    (typeof knob.value === "number" && !name.startsWith("--") ? "px" : "");
  return `${element} ${words}${unit ? `, in ${unit === "px" ? "pixels" : unit}` : ""}`;
}

/** A knob's place in an object's keys, by its path, the objects on the way made as needed. */
function addEntry(entries: CodeEntry[], path: string[], knob: string) {
  const [name, ...rest] = path;
  if (!rest.length) {
    entries.push({ name, knob });
    return;
  }
  let inner = entries.find((entry) => entry.name === name && entry.entries);
  if (!inner) {
    inner = { name, entries: [] };
    entries.push(inner);
  }
  addEntry(inner.entries!, rest, knob);
}

/**
 * An element's props, as its code writes them: the fixed ones, then its knobs, each
 * object's keys together where its first knob is, a style's properties together last.
 */
function attrsOf(
  tag: string,
  fixed: Record<string, unknown>,
  knobs: Knob[],
  style: CodeStyle[] = [],
): CodeAttr[] {
  const attrs: CodeAttr[] = Object.entries(fixed)
    .filter(([prop]) => prop !== "style")
    .map(([prop, value]) => ({
      prop,
      attribute: attributeOf(tag, prop),
      value,
    }));
  const styled = [
    ...style,
    ...Object.entries((fixed.style as Record<string, string>) ?? {}).map(
      ([name, value]) => ({ name, value }),
    ),
  ];
  const objects = new Map<string, CodeAttr>();
  for (const knob of knobs) {
    if (knob.prop.startsWith("style."))
      styled.push({ name: knob.prop.slice(6), knob: knobId(knob) });
    else if (knob.prop.includes(".")) {
      // A key of an object the element takes as a property: `options.animationTime`.
      const [prop, ...path] = knob.prop.split(".");
      let object = objects.get(prop);
      if (!object) {
        object = { prop, attribute: propertyOf(tag, prop), entries: [] };
        objects.set(prop, object);
        attrs.push(object);
      }
      addEntry(object.entries!, path, knobId(knob));
    } else
      attrs.push({
        prop: knob.prop,
        attribute: attributeOf(tag, knob.prop),
        knob: knobId(knob),
      });
  }
  if (styled.length)
    attrs.push({ prop: "style", attribute: "style", style: styled });
  return attrs;
}

const url = (tag: string): CodeAttr => ({
  prop: "iiifContent",
  attribute: attributeOf(tag, "iiifContent"),
  url: true,
});

/**
 * The parts Body draws with, which a page shows alone, with what they draw loaded by their
 * `iiifContent`.
 */
const BODY_PARTS = ["Canvas", "Timeline", "Scene", "Pdf"];

interface LivePartProps {
  /**
   * The part, as `@nulib/clover` exports it; or, alone, Canvas, Timeline, Scene or Pdf
   * (`BODY_PARTS`), or `Map`.
   */
  part: PartName | "Canvas" | "Timeline" | "Scene" | "Pdf" | "Map";
  /** The values the reader can change, in the order its code writes them. */
  knobs?: Knob[];
  /** Props its code writes, fixed: `of="canvas"`. */
  shown?: Record<string, unknown>;
  /** Props given to the demo alone, as a `PartDemo`'s: a heading level for the page. */
  props?: Record<string, unknown>;
  /** The mock it reads (`part-demo-resources.ts`). Default `paged`. */
  resource?: PartDemoResource;
  /** A `Body` above it, as `PartDemo`'s. */
  body?: boolean;
  /** A box of this height around it, which scrolls, as `PartDemo`'s. */
  box?: string;
  /** With `body`: the part in a column at the Body's start while its knobs allow. */
  beside?: LiveBeside;
  /** Its code without a `Root` (`Value`); `BODY_PARTS` and `Map` are always alone. */
  alone?: boolean;
  /** React's imports, where the code is a whole module (`Map`'s own import). */
  imports?: string[];
  /**
   * The parts its Root holds before it, fixed: each with the props its code writes
   * (`shown`) and those given to the demo alone (`props`), as the Map page's "Customize
   * layout" places a `Map`, the resource's `Label` and `Summary` over `Items` whose layout
   * changes (Mat, 2026-11-12: "allow layout to change here").
   */
  before?: {
    part: PartName;
    shown?: Record<string, unknown>;
    props?: Record<string, unknown>;
    /** Its lines marked in the code, in place of the part's: the page's own part. */
    mark?: boolean;
  }[];
}

export function LivePart({
  part,
  knobs = [],
  shown = {},
  props = {},
  resource = "paged",
  body = false,
  box,
  beside,
  alone = false,
  imports,
  before = [],
}: LivePartProps) {
  const tag = elementTag(part);
  // A knob on a part placed before it (`before-0`) is named by that part.
  const owner = (knob: Knob) =>
    knob.on === "root"
      ? "Root"
      : knob.on?.startsWith("before-")
        ? before[Number(knob.on.slice("before-".length))].part
        : part;
  const named = knobs.map((knob) => ({
    ...knob,
    label: labelOf(owner(knob), knob),
  }));
  const on = (where: Knob["on"]) =>
    named.filter((knob) => (knob.on ?? "part") === where);
  const bodyPart = BODY_PARTS.includes(part);
  const single = alone || bodyPart || part === "Map";
  const own: CodeNode = {
    jsx: `Clover.${part}`,
    html: tag,
    attrs: [
      ...(bodyPart || part === "Map" ? [url(tag)] : []),
      ...attrsOf(tag, shown, on("part")),
    ],
    mark: !single && !before.some((each) => each.mark),
  };
  // The box around it: Canvas, Timeline, Scene or Pdf fills one with a height; a tall part
  // scrolls in one.
  const boxed = bodyPart || box;
  const wrapped: CodeNode = boxed
    ? {
        jsx: "div",
        html: "div",
        attrs: [
          {
            prop: "style",
            attribute: "style",
            style: [
              on("box").some((knob) => knob.prop === "style.height")
                ? { name: "height", knob: "box:style.height" }
                : { name: "height", value: box ?? 420 },
              ...(box ? [{ name: "overflowY", value: "auto" }] : []),
            ],
          },
        ],
        children: [own],
      }
    : own;
  const tree: CodeTree = {
    url: publishedAddress(RESOURCES[resource]),
    imports,
    nodes: [
      single
        ? wrapped
        : {
            jsx: "Clover.Root",
            html: "clover-root",
            attrs: [
              url("clover-root"),
              ...attrsOf(
                "clover-root",
                {},
                on("root"),
                beside
                  ? [
                      { name: "display", value: "grid", when: beside.when },
                      {
                        name: "gridTemplateColumns",
                        value: `${beside.width} 1fr`,
                        when: beside.when,
                      },
                      {
                        name: "height",
                        value: beside.height,
                        when: beside.when,
                      },
                    ]
                  : [],
              ),
            ],
            children: [
              ...(body
                ? [
                    {
                      jsx: "Clover.Body",
                      html: "clover-body",
                      attrs: [],
                      unless: beside?.when,
                    },
                  ]
                : []),
              ...before.map(
                (each, index): CodeNode => ({
                  jsx: `Clover.${each.part}`,
                  html: elementTag(each.part),
                  attrs: attrsOf(
                    elementTag(each.part),
                    each.shown ?? {},
                    on(`before-${index}`),
                  ),
                  mark: each.mark,
                }),
              ),
              wrapped,
              ...(body && beside
                ? [
                    {
                      jsx: "Clover.Body",
                      html: "clover-body",
                      attrs: [],
                      when: beside.when,
                    },
                  ]
                : []),
            ],
          },
    ],
  };
  const demo: LiveDemo = {
    kind: bodyPart ? "bodyPart" : part === "Map" ? "map" : "part",
    part,
    props: { ...props, ...shown },
    resource,
    body,
    box,
    beside,
    before: before.map(({ part: each, shown: written, props: given }) => ({
      part: each,
      props: { ...given, ...written },
    })),
  };
  return <LiveFrame tree={tree} knobs={named} demo={demo} />;
}

/**
 * A Canvas page's example of a host's own Canvases (`CanvasRecipe`), its code live (Mat,
 * 2026-11-03: "a toggleable prop in the jsx example for each"): React's the host's script,
 * then the Canvas with the Canvases it hands over, and its knobs; HTML's the elements' way,
 * a root showing the view of one Canvas, its knobs on `<clover-canvas>`, as the elements
 * take only Presentation 4 Canvases.
 */
export function LiveRecipe({
  recipe,
  before,
  canvases,
  canvasId,
  note,
  knobs = [],
}: {
  /** What the demo shows: `CanvasRecipe`'s props. */
  recipe: { id: string; iiifContent: string; canvasIndexes?: number[] };
  /** React's script before the markup, a line each. */
  before: string[];
  /** The Canvases React hands over, as its script writes them. */
  canvases: string;
  /** HTML's root shows the view of this Canvas. */
  canvasId: string;
  /** HTML's comment over its markup, saying why it is a root's. */
  note: string;
  knobs?: Knob[];
}) {
  const named = knobs.map((knob) => ({
    ...knob,
    label: labelOf("Canvas", knob),
  }));
  const tree: CodeTree = {
    url: recipe.iiifContent,
    before: [...before, ""],
    nodes: [
      {
        jsx: "Clover.Canvas",
        html: "clover-canvas",
        attrs: [
          { prop: "canvases", attribute: "canvases", expression: canvases },
          { prop: "label", attribute: "label", expression: "manifest.label" },
          ...attrsOf("clover-canvas", {}, named),
        ],
      },
    ],
  };
  const html: CodeTree = {
    url: recipe.iiifContent,
    before: [`<!-- ${note} -->`],
    nodes: [
      {
        jsx: "Clover.Root",
        html: "clover-root",
        attrs: attrsOf(
          "clover-root",
          { iiifContent: recipe.iiifContent, canvasId },
          [],
        ),
        children: [
          {
            jsx: "Clover.Canvas",
            html: "clover-canvas",
            attrs: attrsOf("clover-canvas", {}, named),
          },
        ],
      },
    ],
  };
  return (
    <LiveFrame
      tree={tree}
      html={html}
      knobs={named}
      demo={{ kind: "recipe", part: "Canvas", resource: "paged", recipe }}
    />
  );
}

/**
 * The Viewer page's first example: the template, switched by its large control, and its
 * code live, each template with its own knobs (`templates`, in the order the switch
 * lists them), its imports and its address written out, as a page would write them.
 */
export function LiveViewerExample({
  resource,
  resources,
  templates,
  headingLevel,
  height,
  wide,
}: {
  /** A key of the homepage's resources (`playground-config.ts`). */
  resource: string;
  /**
   * Resources to switch between, a switch at the example's top (Mat, 2026-11-01: the
   * Gallery's page, "obvious at the top", a Manifest and the Collection it is in): each a
   * homepage resource's key, an address, or a path to a file of this site's own
   * (`/annotations/james-turner.json`), and its name on the switch. The first opens.
   */
  resources?: { label: string; resource: string }[];
  templates: Partial<Record<TemplateName, Knob[]>>;
  headingLevel?: number;
  height?: string;
  /** Wider than the page's column, where the window has room (Mat, 2026-10-23). */
  wide?: boolean;
}) {
  const addressOf = (key: string) => {
    if (/^https?:/.test(key)) return key;
    // A file of this site's own (`public/`), by its path: its published address.
    if (key.startsWith("/")) return pageAddress(key);
    const found = resourceByKey(key);
    if (!found) throw new Error(`LiveViewerExample: no resource ${key}`);
    return found.mock ? publishedAddress(found.resource) : found.resource;
  };
  const address = addressOf(resources?.[0]?.resource ?? resource);
  const entries = Object.entries(templates) as [TemplateName, Knob[]][];
  const names = entries.map(([name]) => name);
  const options = entries.map(([name, knobs]) => {
    const named = knobs.map((knob) => ({
      ...knob,
      label: labelOf(name === "Default" ? "Viewer" : `${name} template`, knob),
    }));
    /*
     * The template, written out even for Default, so the reader picks it in the code as
     * by the switch under it (Mat, 2026-10-23: "toggle adjusts the code and vice
     * versa"). Each template's code names its own; `LiveTemplates` reads the pick.
     */
    const template: Knob = {
      prop: "template",
      on: "code",
      value: name,
      options: names,
      label: "Viewer template",
    };
    const own = name !== "Default";
    const tree: CodeTree = {
      url: address,
      imports: [
        'import Viewer from "@nulib/clover";',
        `import { ${name} } from "@nulib/clover/templates";`,
        'import "@nulib/clover/styles.css";',
        ...(own ? ['import "@nulib/clover/templates.css";'] : []),
      ],
      nodes: [
        {
          jsx: "Viewer",
          html: "clover-viewer",
          attrs: [
            url("clover-viewer"),
            {
              prop: "template",
              attribute: "template",
              template: name,
              knob: knobId(template),
            },
            ...attrsOf("clover-viewer", {}, named),
          ],
        },
      ],
    };
    return { name, knobs: [template, ...named], tree };
  });
  return (
    <LiveTemplates
      wide={wide}
      options={options}
      resource={resources?.[0]?.resource ?? resource}
      resources={resources?.map((each) => ({
        ...each,
        address: addressOf(each.resource),
      }))}
      headingLevel={headingLevel}
      height={height}
    />
  );
}

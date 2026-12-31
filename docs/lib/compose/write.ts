import {
  FILLS,
  type PartInfo,
  VIEW_HEIGHT,
  attributeFor,
  findPart,
  findTemplate,
  reactProp,
} from "docs/lib/compose/catalog";
import {
  type Checked,
  type ComposedLayout,
  type Issue,
  type Layout,
  type LayoutNode,
  type Props,
  TITLE_EACH,
  type ViewerLayout,
  checkLayout,
  entitled,
  isViewer,
  nodesOf,
  passagesTitled,
  pdfNotes,
  placesOf,
  tileNotes,
  toggledIds,
  wayOnNotes,
} from "docs/lib/compose/layout";
import { jsonOf } from "docs/lib/compose/read-resource";
import {
  besideOf,
  eachOf,
  lineUnder,
  titleOver,
} from "docs/lib/compose/several";
import { needsHeight } from "docs/lib/compose/nodes";
import { ROWS, hasBox, inRows, spaced } from "docs/lib/compose/space";
import { STYLESHEET, lookOf, stylesheetOf } from "docs/lib/compose/stylesheet";
import {
  type CodeAttr,
  type CodeNode,
  type CodeTree,
  type Flavor,
  codeLines,
  pageAddress,
  textOf,
} from "docs/lib/live-code";

import {
  GROUP_CLASS,
  LAYOUTS_CLASS,
  LAYOUT_CLASS,
  LINKS_CLASS,
  LOOK_CLASS,
} from "../../../packages/clover/mcp/src/sheet";

/**
 * A checked layout's code, in React or as HTML (AGENTS.md, "Agent tools (WebMCP)"),
 * written by the docs' own writer (`live-code.ts`), as every live example's code is:
 * what an agent is handed is what a reader copies from the docs. A whole module, its
 * imports and its resource's address written out, so it runs as it is: in React, a
 * component, its default export (`COMPONENT`), to save as a file and render; in HTML, the
 * script that loads the elements, then their markup.
 */

/** The component React's code exports, which a page renders: `<CloverLayout />`. */
export const COMPONENT = "CloverLayout";

/**
 * The resource a layout without one reads, as the docs' examples do: the IIIF Cookbook's
 * book (`DEFAULT_URL` in `jsx-to-html.mjs`, which a test holds this to; that module
 * loads TypeScript, so it is never imported here).
 */
export const DEFAULT_RESOURCE =
  "https://iiif.io/api/cookbook/recipe/0009-book-1/manifest.json";

/** Said of code over the docs' sample. */
export const SAMPLE_READ =
  "No work is named, so this code reads Clover's sample book: put the work's address in its place, or give it as `resource`.";

/**
 * Whether a layout's code would read the docs' sample, no work being given: a work given
 * as JSON, or gathered, is not in the layout a preview hands back.
 */
export const overSample = (layout: Layout, tree = treeOf(layout)) =>
  layout.resource === undefined &&
  !layout.resources &&
  codeOf(tree, "html", false).includes(DEFAULT_RESOURCE) &&
  !JSON.stringify(layout).includes(DEFAULT_RESOURCE);

/** React's names for HTML's own attributes. */
const HTML_NAMES: Record<string, string> = {
  id: "id",
  className: "class",
  // What a box of words that scrolls has, to take focus (`reachable`, `space.ts`).
  tabIndex: "tabindex",
  role: "role",
  "aria-label": "aria-label",
  // What the box of parts with no Root has, where their look needs it (`moded`).
  "data-high-contrast": "data-high-contrast",
};

/**
 * A node's props as its code writes them, each under the attribute its element reads, and
 * in React under the name its part gives it: where a prop says where a part opens (a
 * Panel's `value`, a Root's `canvasId`), its `defaultX` (`reactProp`), so the component
 * opens there and still shows the tab pressed or the Canvas chosen, as the element does.
 * Under the layout's own name, React's part would hold it as given, with nothing to
 * change it: a layout has no callbacks.
 */
function attrsOf(tag: string, props: Props = {}): CodeAttr[] {
  const attrs: CodeAttr[] = [];
  for (const [prop, value] of Object.entries(props)) {
    if (prop === "style") continue;
    const attribute = HTML_NAMES[prop] ?? attributeFor(tag, prop);
    // A checked layout names no prop its element lacks; one that did would be left out.
    if (attribute) attrs.push({ prop: reactProp(tag, prop), attribute, value });
  }
  if (props.style)
    attrs.push({
      prop: "style",
      attribute: "style",
      style: Object.entries(props.style as Record<string, string | number>).map(
        ([name, value]) => ({ name, value }),
      ),
    });
  return attrs;
}

/**
 * A resource as the code reads it: by its address or an encoded content state, said where
 * it is read (`written`), else the layout's one, which the code says once; or given as
 * JSON, whole or as a content state, a constant React's code declares by its name and
 * HTML says where it is read (`constant`).
 */
interface Read {
  written?: string;
  constant?: { name: string; text: string };
}

/** What an element reads: the layout's resource, as `Read` says it. */
const url = (tag: string, { written, constant }: Read = {}): CodeAttr => ({
  prop: "iiifContent",
  attribute: attributeFor(tag, "iiifContent")!,
  ...(constant
    ? { value: constant.text, constant: constant.name }
    : written
      ? { value: written }
      : { url: true }),
});

/** What a lone part is given to show: a resource of its own, or an image by its address. */
const OWN_CONTENT = ["iiifContent", "src"];

/**
 * Whether a part with no Root around it reads the layout's resource: one that loads what
 * it is given, and names nothing of its own. Two Canvases side by side may each name
 * theirs, and an element given both would show the first.
 */
export const readsLayouts = (node: LayoutNode) =>
  "part" in node &&
  Boolean(
    findPart(node.part)?.props.some((prop) => prop.prop === "iiifContent"),
  ) &&
  !OWN_CONTENT.some((name) => node.props?.[name] !== undefined);

function nodeOf(
  node: LayoutNode,
  inRoot: boolean,
  used: Set<PartInfo>,
  read?: Read,
): CodeNode {
  const children = (node.children ?? []).map((child) =>
    nodeOf(child, inRoot, used, read),
  );
  if ("element" in node)
    return {
      jsx: node.element,
      html: node.element,
      attrs: attrsOf(node.element, node.props),
      ...(children.length && { children }),
    };
  const part = findPart(node.part)!;
  used.add(part);
  const reads = !inRoot && readsLayouts(node);
  return {
    jsx: part.jsx,
    html: part.tag,
    attrs: [
      ...(reads ? [url(part.tag, read)] : []),
      ...attrsOf(part.tag, node.props),
    ],
    ...(FILLS.has(part.name) && {
      boxed: needsHeight(node.props) ? { height: VIEW_HEIGHT } : {},
    }),
    ...(children.length && { children }),
  };
}

/** An id as a name of script's: `annotations-pane`, `annotationsPane`. */
const camel = (id: string) =>
  id
    .replace(/[^A-Za-z0-9]+(.)?/g, (_, next?: string) =>
      next ? next.toUpperCase() : "",
    )
    .replace(/^[^A-Za-z_$]+/, "");

/**
 * Each `PanelToggle` and what it names of the layout (`toggledIds`), as React's code holds
 * them, `PanelToggle`'s own example: state the component declares, whether it is open,
 * `open` and `onOpenChange` on the toggle and `hidden` on what it names. HTML's element
 * keeps it itself, by the `hidden` of what it names, so its code says none of it (each an
 * `expression`). One toggle's state is `open`; several are named by their ids. A copy of
 * the layout beside others (`copy`, from 1) gives its ids and its state its number, so
 * each copy's toggle names its own pane.
 */
function wireToggles(
  nodes: CodeNode[],
  ids: readonly string[],
  copy?: number,
): NonNullable<CodeTree["state"]> {
  if (!ids.length) return [];
  const number = copy ? String(copy) : "";
  const state = ids.map((id) => {
    const stem = ids.length > 1 ? `${camel(id)}Open` : "open";
    const name = `${stem}${number}`;
    return {
      id,
      written: copy ? `${id}-${copy}` : id,
      name,
      setter: `set${name[0].toUpperCase()}${name.slice(1)}`,
    };
  });
  const byId = new Map(state.map((each) => [each.id, each]));
  const walk = (node: CodeNode) => {
    const toggle = node.html === "clover-panel-toggle";
    node.attrs = node.attrs.flatMap((attribute): CodeAttr[] => {
      const held =
        typeof attribute.value === "string"
          ? byId.get(attribute.value)
          : undefined;
      if (!held) return [attribute];
      if (toggle && attribute.prop === "controls")
        return [
          { ...attribute, value: held.written },
          { prop: "open", attribute: "", expression: held.name },
          { prop: "onOpenChange", attribute: "", expression: held.setter },
        ];
      if (attribute.prop === "id")
        return [
          { ...attribute, value: held.written },
          { prop: "hidden", attribute: "", expression: `!${held.name}` },
        ];
      return [attribute];
    });
    node.children?.forEach(walk);
  };
  nodes.forEach(walk);
  return state.map(({ name, setter }) => ({ name, setter, value: true }));
}

/** A state's setter, as `wireToggles` names it: `open`, `setOpen`. */
const setterOf = (name: string) =>
  `set${name[0].toUpperCase()}${name.slice(1)}`;

type State = NonNullable<CodeTree["state"]>;

/**
 * A Panel's close, as React's code says it. React's `Panel` has no `closable`: it shows
 * its close button given `onClose`. So its code hands it one that does what the element
 * does as it closes (`elements/panel.tsx`): hides what a `PanelToggle` names, the Panel
 * or a node around it, by that toggle's state (`wireToggles`, run first), else the Panel
 * itself, by state of its own (`panelShown`). HTML keeps `closable` (`htmlOnly`).
 */
function wireClosers(nodes: CodeNode[], copy?: number): State {
  const number = copy ? String(copy) : "";
  const own: State = [];
  const walk = (node: CodeNode, around?: string) => {
    const shown = node.attrs.find(
      (each) => each.prop === "hidden" && each.expression?.startsWith("!"),
    );
    const held = shown ? setterOf(shown.expression!.slice(1)) : around;
    const closable =
      node.html === "clover-panel" &&
      node.attrs.find((each) => each.prop === "closable");
    if (closable) {
      closable.htmlOnly = true;
      if (closable.value === true) {
        let close = held;
        if (!close) {
          const name = `panelShown${own.length ? own.length + 1 : ""}${number}`;
          close = setterOf(name);
          own.push({ name, setter: close, value: true });
          node.attrs.push({
            prop: "hidden",
            attribute: "",
            expression: `!${name}`,
          });
        }
        node.attrs.push({
          prop: "onClose",
          attribute: "",
          expression: `() => ${close}(false)`,
        });
      }
    }
    node.children?.forEach((child) => walk(child, held));
  };
  nodes.forEach((node) => walk(node));
  return own;
}

/** HTML's script for an Inset: `expanded` set as `clover-expand` comes, as Map's docs do. */
const INSET_SCRIPT = [
  'document.querySelectorAll("clover-inset").forEach((inset) =>',
  '  inset.addEventListener("clover-expand", () =>',
  '    inset.toggleAttribute("expanded", true),',
  "  ),",
  ");",
];

/**
 * An Inset, which expands only as its page says (`expanded`; `content/docs/map.mdx`, "Over
 * other content"). React's code holds whether it is, starting as the layout gives it, sets
 * it as the Inset is pressed (`onExpand`), and names its expand button (`expandId`, which
 * React's `Inset` needs) where the layout does not; HTML's sets the attribute as its
 * element's `clover-expand` comes (`INSET_SCRIPT`, `CodeTree.after`).
 */
function wireInsets(nodes: CodeNode[], copy?: number): State {
  const insets: CodeNode[] = [];
  const find = (node: CodeNode) => {
    if (node.html === "clover-inset") insets.push(node);
    node.children?.forEach(find);
  };
  nodes.forEach(find);
  const number = copy ? String(copy) : "";
  return insets.map((node, index) => {
    const which = insets.length > 1 ? String(index + 1) : "";
    const name = `${which ? `inset${which}Expanded` : "expanded"}${number}`;
    const setter = setterOf(name);
    const given = node.attrs.find((each) => each.prop === "expanded");
    if (given) given.htmlOnly = true;
    if (!node.attrs.some((each) => each.prop === "expandId"))
      node.attrs.push({
        prop: "expandId",
        attribute: "expand-id",
        value: ["inset-expand", which, number].filter(Boolean).join("-"),
      });
    node.attrs.push(
      { prop: "expanded", attribute: "", expression: name },
      {
        prop: "onExpand",
        attribute: "",
        expression: `() => ${setter}(true)`,
      },
    );
    return { name, setter, value: given?.value === true };
  });
}

function viewerTree(
  layout: ViewerLayout,
  resource: string,
  read?: Read,
): CodeTree {
  const template = findTemplate(layout.viewer.template ?? "Default")!;
  const own = template.name !== "Default";
  return {
    url: resource,
    imports: [
      'import Viewer from "@nulib/clover";',
      ...(own
        ? [`import { ${template.name} } from "@nulib/clover/templates";`]
        : []),
      'import "@nulib/clover/styles.css";',
      ...(own ? ['import "@nulib/clover/templates.css";'] : []),
    ],
    nodes: [
      {
        jsx: "Viewer",
        html: "clover-viewer",
        attrs: [
          url("clover-viewer", read),
          ...(own
            ? [
                {
                  prop: "template",
                  attribute: "template",
                  template: template.name,
                },
              ]
            : []),
          ...attrsOf(
            "clover-viewer",
            layout.styling
              ? worn(layout.viewer.props, layout)
              : layout.viewer.props,
          ),
        ],
      },
    ],
  };
}

/**
 * The Root's props, or the Viewer's in a look of its own, with the class the layout's
 * stylesheet finds it by (`stylesheet.ts`), and Clover's higher-contrast mode where the
 * look needs it, unless the layout says.
 */
export const worn = (
  props: Props | false | undefined,
  layout: Layout,
): Props => {
  const { className, ...own } = props || {};
  return {
    ...(lookOf(layout)?.highContrast && { highContrast: true }),
    ...own,
    className: [isViewer(layout) ? LOOK_CLASS : LAYOUT_CLASS, className]
      .filter(Boolean)
      .join(" "),
  };
};

/**
 * A layout's nodes: with no Root to give Clover's higher-contrast mode where their look
 * needs it, the box around them says it, as every Clover in an element with the attribute
 * is in the mode.
 */
const moded = (layout: ComposedLayout): LayoutNode[] =>
  layout.root === false && lookOf(layout)?.highContrast && !layout.resources
    ? layout.parts.map((node) => ({
        ...node,
        props: { "data-high-contrast": true, ...node.props },
      }))
    : layout.parts;

function composedTree(
  layout: ComposedLayout,
  resource: string,
  used: Set<PartInfo>,
  read?: Read,
  copy?: number,
): CodeTree {
  const alone = layout.root === false;
  const nodes = moded(layout).map((node) => nodeOf(node, !alone, used, read));
  const state = [
    ...wireToggles(nodes, toggledIds(layout.parts), copy),
    ...wireClosers(nodes, copy),
  ];
  const insets = wireInsets(nodes, copy);
  state.push(...insets);
  const froms = new Set([...used].map((part) => part.from));
  const imports = [
    ...(state.length ? ['import { useState } from "react";'] : []),
    ...(froms.has("@nulib/clover") || !alone
      ? ['import * as Clover from "@nulib/clover";']
      : []),
    ...[...used]
      .filter((part) => part.from !== "@nulib/clover")
      .map((part) => `import { ${part.name} } from "${part.from}";`),
    'import "@nulib/clover/styles.css";',
  ];
  return {
    url: resource,
    imports: [...new Set(imports)],
    ...(state.length && { state }),
    ...(insets.length && { after: INSET_SCRIPT }),
    nodes: alone
      ? nodes
      : [
          {
            jsx: "Clover.Root",
            html: "clover-root",
            attrs: [
              url("clover-root", read),
              ...attrsOf("clover-root", worn(layout.root, layout)),
            ],
            children: nodes,
          },
        ],
  };
}

/** A part a layout uses: its docs and what it adds to a page, in the chosen flavor. */
export interface UsedPart {
  name: string;
  docs: string;
  /** What it adds to a page, gzipped, as the build measures it: `10.1 kB`. */
  loads?: string;
}

export interface Written {
  flavor: Flavor;
  code: string;
  install: string;
  /** `clover-layout.css`, which the code loads: how its words look, and its look. */
  css?: string;
  /** The Viewer's template, with what a page with it loads. */
  template?: { name: string; use?: string; docs: string; loads?: string };
  parts: UsedPart[];
}

/**
 * A tree's code in one flavor, a component in React (`CloverLayout`) to save as a file and
 * render, with the stylesheet it loads from beside it, where it has one.
 */
export const codeOf = (tree: CodeTree, flavor: Flavor, styled: boolean) =>
  textOf(
    codeLines(
      { ...tree, component: COMPONENT, ...(styled && { sheet: STYLESHEET }) },
      [],
      {},
      flavor,
    ),
  );

/**
 * What to do with a layout's stylesheet, which its code loads. Its rules for words are in
 * Clover's layer, so any of the page's comes before them; a look's are the page's own.
 */
export const saveSheet = (layout: Layout) => {
  const look = lookOf(layout);
  const sets = isViewer(layout)
    ? "it holds the Viewer's look, its colors and its fonts."
    : !hasBox(layout)
      ? "it holds the part to the height, or the color, the layout gives it."
      : `it sets the layout's titles, its facts as rows, and the length of its lines, which any rule of the page's own comes before${look ? ", and its look, which a class of the page's on the layout does, in a stylesheet loaded after it" : ""}.`;
  return `Save \`css\` as ${STYLESHEET} beside this code, which loads it: ${sets}`;
};

/**
 * A checked layout's code, as the docs' writer takes it (`live-code.ts`): what a live
 * example draws in both flavors, and an agent's preview (`AgentPreview.tsx`), spaced as
 * Clover's templates are, but where the layout says otherwise (`space.ts`).
 */
export function treeOf(asked: Layout, used = new Set<PartInfo>()): CodeTree {
  const layout = spaced(asked);
  const tree = (
    resource: string,
    read?: Read,
    copy?: number,
    layout: Layout = spaced(asked),
  ) =>
    isViewer(layout)
      ? viewerTree(layout, resource, read)
      : composedTree(layout, resource, used, read, copy);
  /*
   * A resource given as JSON, whole or as a content state, is a constant of React's:
   * `resource`, or, of several side by side, by its place among them (`resource2`).
   */
  const constants: NonNullable<CodeTree["constants"]> = [];
  const given = (resource: string, name: string) => {
    const json = jsonOf(resource);
    if (!json) return undefined;
    constants.push({ name, value: json });
    return { name, text: JSON.stringify(json) };
  };
  const declared = () => (constants.length ? { constants } : {});
  // State is a component's: React's code is one where its markup holds any (a toggle's).
  const held = (state?: CodeTree["state"]) =>
    state?.length ? { state, component: COMPONENT } : {};
  if (!layout.resources) {
    const resource = layout.resource ?? DEFAULT_RESOURCE;
    const constant = given(resource, "resource");
    const one = tree(resource, constant && { constant });
    return { ...one, ...declared(), ...held(one.state) };
  }
  // Several to compare: the layout once for each, in a box of its own, side by side.
  const copies = layout.resources.map((resource, index) => {
    const copy = tree(
      resource,
      {
        written: resource,
        constant: given(resource, `resource${index + 1}`),
      },
      index + 1,
      spaced(eachOf(asked, index)),
    );
    const line = lineUnder(asked, index);
    return line
      ? { ...copy, nodes: [...copy.nodes, nodeOf(line, false, used)] }
      : copy;
  });
  // Their title over them, and the words of a page whose works are each in a Viewer.
  const title = titleOver(asked);
  const over = title && nodeOf(title, false, used);
  const worded = isViewer(asked) && (over || asked.context?.some(Boolean));
  return {
    ...copies[0],
    ...(worded && {
      imports: [
        ...(copies[0].imports ?? []),
        'import * as Clover from "@nulib/clover";',
      ],
    }),
    ...declared(),
    ...held(copies.flatMap((copy) => copy.state ?? [])),
    nodes: [
      {
        jsx: "div",
        html: "div",
        attrs: attrsOf("div", {
          ...(lookOf(layout) && { className: LAYOUTS_CLASS }),
          // With no Root in each to give it, the mode is said around them (`moded`).
          ...(!isViewer(layout) &&
            layout.root === false &&
            lookOf(layout)?.highContrast && { "data-high-contrast": true }),
          style: besideOf(copies.length),
        }),
        children: [
          ...(over ? [over] : []),
          ...copies.map((copy) => ({
            jsx: "div",
            html: "div",
            attrs: inRows(layout) ? attrsOf("div", { style: ROWS }) : [],
            children: copy.nodes,
          })),
        ],
      },
    ],
  };
}

/** The classes a layout's stylesheet finds it by. */
const FOUND_BY = new Set<unknown>([
  LAYOUTS_CLASS,
  LAYOUT_CLASS,
  LOOK_CLASS,
  GROUP_CLASS,
  `${GROUP_CLASS} ${LINKS_CLASS}`,
]);

const unclassed = (nodes: CodeNode[]): CodeNode[] =>
  nodes.map((node) => ({
    ...node,
    attrs: node.attrs.filter(
      ({ prop, value }) => !(prop === "className" && FOUND_BY.has(value)),
    ),
    ...(node.children && { children: unclassed(node.children) }),
  }));

/**
 * A checked layout's code with no stylesheet, nor the classes one finds it by: for a
 * guide, which shows how a layout nests and is spaced (`docs/lib/agents.ts`).
 */
export function codeAlone(layout: Layout, flavor: Flavor): string {
  const tree = treeOf(layout);
  return codeOf({ ...tree, nodes: unclassed(tree.nodes) }, flavor, false);
}

/** A checked layout's code in one flavor, with what it uses. */
export function writeLayout(layout: Layout, flavor: Flavor = "react"): Written {
  const used = new Set<PartInfo>();
  const tree = treeOf(layout, used);
  const css = stylesheetOf(layout, flavor === "html" ? tree : undefined);
  const template = isViewer(layout)
    ? findTemplate(layout.viewer.template ?? "Default")!
    : undefined;
  return {
    flavor,
    code: codeOf(tree, flavor, Boolean(css)),
    ...(css && { css }),
    install: "npm install @nulib/clover",
    ...(template && {
      template: {
        name: template.name,
        ...(template.use && { use: template.use }),
        docs: pageAddress(template.docs),
        ...(template.loads && { loads: `${template.loads} kB` }),
      },
    }),
    parts: [...used].map((part) => {
      const loads = flavor === "html" ? part.loads?.html : part.loads?.react;
      return {
        name: part.name,
        docs: pageAddress(part.docs),
        ...(loads && { loads: `${loads} kB` }),
      };
    }),
  };
}

/** What is said where a layout's title is made a heading. */
const TITLE_GIVEN =
  "Gave this Label `as` h2, so the layout's title is a heading. Where it titles the whole page, give it `as` h1.";
const TITLES_GIVEN =
  "Gave these Labels `as` h2, so each work's title is a heading.";
/** And of one written for each of several works side by side: none of them is the page's. */
const TITLE_OF_EACH =
  "Gave this Label `as` h2, so each work's title is a heading.";

const PASSAGES_TITLED =
  "Gave each Passage's Label a heading's element, one level under the layout's title.";

/** Whether an issue says a title was made a heading. */
export const saysTitled = ({ says }: Issue) =>
  [TITLE_GIVEN, TITLES_GIVEN, TITLE_OF_EACH, PASSAGES_TITLED].includes(says);

/**
 * A layout as an agent gives it, checked, and ready to write: its title a heading
 * (`entitled`), unless the layout chose its element.
 */
export function readied(input: unknown): Checked {
  const checked = checkLayout(input);
  const { layout } = checked;
  if (!layout || isViewer(layout)) return checked;
  const titles = entitled(layout.parts, 2, layout.root !== false);
  const parts = passagesTitled(titles ?? layout.parts) ?? titles;
  if (!parts) return checked;
  // Which Labels one of the two gave an element, as an issue says where each is.
  const given = (before: LayoutNode[], after: LayoutNode[]) => {
    const [was, is] = [before, after].map(nodesOf);
    return placesOf(after).filter(
      (_, at) => was[at].props?.as !== is[at].props?.as,
    );
  };
  const places = titles ? given(layout.parts, titles) : [];
  const told = given(titles ?? layout.parts, parts);
  return {
    ...checked,
    layout: { ...layout, parts },
    issues: [
      ...checked.issues.filter(({ says }) => !titles || says !== TITLE_EACH),
      ...(places.length
        ? [
            {
              level: "note" as const,
              at: places.join(", "),
              says:
                places.length > 1
                  ? TITLES_GIVEN
                  : layout.resources
                    ? TITLE_OF_EACH
                    : TITLE_GIVEN,
            },
          ]
        : []),
      ...(told.length
        ? [
            {
              level: "note" as const,
              at: told.join(", "),
              says: PASSAGES_TITLED,
            },
          ]
        : []),
    ],
  };
}

/**
 * What is said with HTML's code (2026-12-22: a model with no bundler in its project could
 * not tell the code needs one until a browser refused its import).
 */
export const BUNDLED =
  "The script names Clover by its package, which a bundler finds (Vite, say). For a page with no build, clover_export_layout writes one that works by itself: `html` in its `formats`.";

export type Composed =
  | ({ ok: true; notes: Issue[] } & Written)
  | { ok: false; issues: Issue[] };

/**
 * A layout as an agent gives it, checked and, where it holds, written: the code, how to
 * install it, and each part's docs and size; else what is wrong with each place, and how
 * to put it right.
 */
export function compose(input: unknown, flavor: Flavor = "react"): Composed {
  const checked = readied(input);
  if (!checked.ok || !checked.layout)
    return { ok: false, issues: checked.issues };
  const written = writeLayout(checked.layout, flavor);
  return {
    ok: true,
    ...written,
    notes: [
      ...checked.issues,
      ...wayOnNotes(checked.layout),
      ...pdfNotes(checked.layout),
      ...tileNotes(checked.layout),
      ...(overSample(checked.layout)
        ? [{ level: "note", at: "resource", says: SAMPLE_READ } as const]
        : []),
      ...(written.css
        ? [
            {
              level: "note",
              at: "css",
              says: saveSheet(checked.layout),
            } as const,
          ]
        : []),
      ...(flavor === "html"
        ? [{ level: "note", at: "code", says: BUNDLED } as const]
        : []),
    ],
  };
}

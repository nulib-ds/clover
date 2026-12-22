import {
  type PartInfo,
  attributeFor,
  findPart,
  findTemplate,
  reactProp,
} from "docs/lib/compose/catalog";
import {
  type ComposedLayout,
  type Issue,
  type Layout,
  type LayoutNode,
  type Props,
  type ViewerLayout,
  checkLayout,
  isViewer,
  toggledIds,
} from "docs/lib/compose/layout";
import { jsonOf } from "docs/lib/compose/read-resource";
import { SPACES, spaced } from "docs/lib/compose/space";
import {
  type CodeAttr,
  type CodeNode,
  type CodeTree,
  type Flavor,
  codeLines,
  pageAddress,
  textOf,
} from "docs/lib/live-code";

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

/** React's names for HTML's own attributes. */
const HTML_NAMES: Record<string, string> = { className: "class" };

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
    const attribute =
      HTML_NAMES[prop] ?? (prop === "id" ? "id" : attributeFor(tag, prop));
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
 * How resources side by side are laid out, in the code and in a preview: columns as wide
 * as they fit, none narrower than 20rem, and one under another where there is no room
 * for two, so nothing scrolls sideways on a narrow page (WCAG 1.4.10), `m` apart, as a
 * region's components are (`space.ts`).
 */
export const BESIDE = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 20rem), 1fr))",
  gap: SPACES.between,
} as const;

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
  // Alone, a part that reads a resource reads the layout's.
  const reads =
    !inRoot && part.props.some((prop) => prop.prop === "iiifContent");
  return {
    jsx: part.jsx,
    html: part.tag,
    attrs: [
      ...(reads ? [url(part.tag, read)] : []),
      ...attrsOf(part.tag, node.props),
    ],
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
          ...attrsOf("clover-viewer", layout.viewer.props),
        ],
      },
    ],
  };
}

function composedTree(
  layout: ComposedLayout,
  resource: string,
  used: Set<PartInfo>,
  read?: Read,
  copy?: number,
): CodeTree {
  const alone = layout.root === false;
  const nodes = layout.parts.map((node) => nodeOf(node, !alone, used, read));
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
              ...attrsOf("clover-root", layout.root || undefined),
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
  /** The Viewer's template, with what a page with it loads. */
  template?: { name: string; use?: string; docs: string; loads?: string };
  parts: UsedPart[];
}

/**
 * A checked layout's code, as the docs' writer takes it (`live-code.ts`): what a live
 * example draws in both flavors, and an agent's preview (`AgentPreview.tsx`), spaced as
 * Clover's templates are, but where the layout says otherwise (`space.ts`).
 */
export function treeOf(asked: Layout, used = new Set<PartInfo>()): CodeTree {
  const layout = spaced(asked);
  const tree = (resource: string, read?: Read, copy?: number) =>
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
  const copies = layout.resources.map((resource, index) =>
    tree(
      resource,
      {
        written: resource,
        constant: given(resource, `resource${index + 1}`),
      },
      index + 1,
    ),
  );
  return {
    ...copies[0],
    ...declared(),
    ...held(copies.flatMap((copy) => copy.state ?? [])),
    nodes: [
      {
        jsx: "div",
        html: "div",
        attrs: attrsOf("div", { style: BESIDE }),
        children: copies.map((copy) => ({
          jsx: "div",
          html: "div",
          attrs: [],
          children: copy.nodes,
        })),
      },
    ],
  };
}

/** A checked layout's code in one flavor, with what it uses. */
export function writeLayout(layout: Layout, flavor: Flavor = "react"): Written {
  const used = new Set<PartInfo>();
  const tree = treeOf(layout, used);
  const template = isViewer(layout)
    ? findTemplate(layout.viewer.template ?? "Default")!
    : undefined;
  return {
    flavor,
    // React's, a component to save as a file and render (`<CloverLayout />`).
    code: textOf(codeLines({ ...tree, component: COMPONENT }, [], {}, flavor)),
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

export type Composed =
  | ({ ok: true; notes: Issue[] } & Written)
  | { ok: false; issues: Issue[] };

/**
 * A layout as an agent gives it, checked and, where it holds, written: the code, how to
 * install it, and each part's docs and size; else what is wrong with each place, and how
 * to put it right.
 */
export function compose(input: unknown, flavor: Flavor = "react"): Composed {
  const checked = checkLayout(input);
  if (!checked.ok || !checked.layout)
    return { ok: false, issues: checked.issues };
  return {
    ok: true,
    ...writeLayout(checked.layout, flavor),
    notes: checked.issues,
  };
}

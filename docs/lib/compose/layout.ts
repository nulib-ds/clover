import {
  type PropInfo,
  catalog,
  findPart,
  findTemplate,
} from "docs/lib/compose/catalog";
import { wholeOf } from "docs/lib/compose/read-resource";

/**
 * A layout, as the compose helpers take it (AGENTS.md, "Agent tools (WebMCP)"): plain
 * data an agent can write, from which `write.ts` writes the code in either flavor. Either
 * the Viewer in a template, or a layout of the reader's own: parts in a Root, in the
 * page's own elements where it needs them (an `aside`). Every name and prop is checked
 * against the catalog, which reads Clover's specs, so a part or prop Clover gains is one
 * a layout can name.
 *
 * ```json
 * { "resource": "https://…/manifest.json",
 *   "parts": [{ "part": "Body" }, { "part": "Items", "props": { "layout": "grid" } }] }
 * ```
 *
 * To compare, it takes `resources` in place of `resource`, two to four: the layout is
 * written once for each, in a Root or a Viewer of its own, side by side.
 */

export type Props = Record<string, unknown>;

/** The page's own elements a layout may arrange parts in. */
export const ELEMENTS = [
  "div",
  "section",
  "aside",
  "header",
  "footer",
  "nav",
] as const;

export type ElementName = (typeof ELEMENTS)[number];

export interface PartNode {
  /** The part, as `@nulib/clover` exports it: `Body`. */
  part: string;
  props?: Props;
  children?: LayoutNode[];
}

export interface ElementNode {
  element: ElementName;
  /** `id`, `className` and `style` only. */
  props?: Props;
  children?: LayoutNode[];
}

export type LayoutNode = PartNode | ElementNode;

export interface ViewerLayout {
  /**
   * What to show: a Manifest, Collection or Canvas by its address, a content state, or
   * the resource itself, given whole as JSON (`wholeOf`), held as its text.
   */
  resource?: string;
  /** Or several to compare, each in a Viewer of its own, side by side. */
  resources?: string[];
  viewer: { template?: string; props?: Props };
}

export interface ComposedLayout {
  resource?: string;
  /** Or several to compare, each in a Root of its own (or, alone, its own parts), side by side. */
  resources?: string[];
  /** The Root's props; `false` for parts drawn alone, with no Root (`Canvas`, `Map`). */
  root?: Props | false;
  parts: LayoutNode[];
}

export type Layout = ViewerLayout | ComposedLayout;

export const isViewer = (layout: Layout): layout is ViewerLayout =>
  "viewer" in layout;

/**
 * Something a check found: an error stops the code; a note says what was changed, or
 * what the layout would do well to add.
 */
export interface Issue {
  level: "error" | "note";
  /** Where: `parts[1].props.layout`. */
  at: string;
  says: string;
}

/**
 * The most resources a layout shows side by side: each loads and draws apart, and a
 * browser keeps only so many of the WebGL contexts the views draw with.
 */
export const MOST_BESIDE = 4;

/**
 * What a layout of several resources is told, where none of its parts titles each: side
 * by side, two views read alike to assistive technology (each a figure, its controls
 * named the same) until a heading tells one from the next (WCAG 1.3.1, 2.4.6).
 */
export const TITLE_EACH =
  "Side by side, title each resource so they are told apart: a Label given `as`, a heading that fits the page's outline (`h2`).";

/** Whether a layout titles what it shows: a Label drawn as a heading. */
export const titled = (nodes: LayoutNode[]): boolean =>
  nodes.some(
    (node) =>
      ("part" in node &&
        node.part === "Label" &&
        /^h[1-6]$/.test(String(node.props?.as ?? ""))) ||
      titled(node.children ?? []),
  );

/** Props any part or element takes as the page's own: written as HTML writes them. */
export const OWN_PROPS = ["id", "className", "style"] as const;

/**
 * The ids a layout's `PanelToggle`s name of its own parts and elements (`controls`), each
 * shown and hidden by its toggle: state React's code declares for it (`write.ts`) and a
 * preview holds (`DrawnLayout.tsx`). HTML's toggle keeps it itself, by the `hidden` of
 * what it names, so its code says nothing of it.
 */
export function toggledIds(nodes: readonly LayoutNode[]): string[] {
  const ids = new Set<string>();
  const named: string[] = [];
  const walk = (each: readonly LayoutNode[]) => {
    for (const node of each) {
      if (typeof node.props?.id === "string") ids.add(node.props.id);
      const controls =
        "part" in node && node.part === "PanelToggle"
          ? node.props?.controls
          : undefined;
      if (typeof controls === "string") named.push(controls);
      walk(node.children ?? []);
    }
  };
  walk(nodes);
  return [...new Set(named)].filter((id) => ids.has(id));
}

/**
 * What a layout is told of a `PanelToggle` that names nothing it holds: the toggle shows
 * and hides what its `controls` names, by its `id`, and React's code holds whether that
 * is open only for a part or element of the layout.
 */
export const CONTROLS_NOTE =
  "A PanelToggle shows and hides what `controls` names, by its `id`: name a SplitPane or other part of this layout, given that `id`. React's code holds whether it is open only for what the layout has; HTML's finds any element of the page.";

/** The closest of some names to one that is not among them, for "Did you mean…". */
export function closest(name: string, names: readonly string[]) {
  const lower = name.toLowerCase();
  const same = names.find((each) => each.toLowerCase() === lower);
  if (same) return same;
  let best: string | undefined;
  let least = Math.max(2, Math.floor(name.length / 3)) + 1;
  for (const each of names) {
    const other = each.toLowerCase();
    if (other.includes(lower) || lower.includes(other)) return each;
    const apart = distance(lower, other);
    if (apart < least) [best, least] = [each, apart];
  }
  return best;
}

/** Levenshtein's distance: the edits from one word to another. */
function distance(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, at) => at);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(
        row[j] + 1,
        next[j - 1] + 1,
        row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    row = next;
  }
  return row[b.length];
}

const didYouMean = (name: string, names: readonly string[]) => {
  const near = closest(name, names);
  return near ? ` Did you mean \`${near}\`?` : "";
};

/** A name's possessive: "The Root's", "Items'". */
const possessive = (name: string) =>
  name.endsWith("s") ? `${name}'` : `${name}'s`;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * A prop's value, as its type takes it, or why it cannot be: a word of a list in its own
 * case, `"false"` as `false`, a number or a boolean written as text read as itself.
 */
function valueOf(
  info: PropInfo,
  value: unknown,
): { value: unknown } | { error: string } {
  const { type } = info;
  if (Array.isArray(type)) {
    const words = type as readonly string[];
    if (value === false && words.includes("false")) return { value: false };
    if (typeof value === "string") {
      const word = words.find((each) => each === value.toLowerCase());
      if (word === "false") return { value: false };
      if (word) return { value: word };
    }
    return { error: `is one of ${words.join(", ")}.` };
  }
  if (type === "boolean") {
    if (typeof value === "boolean") return { value };
    if (value === "true" || value === "false")
      return { value: value === "true" };
    return { error: "is true or false." };
  }
  if (type === "number") {
    const number =
      typeof value === "string" && value.trim() ? Number(value) : value;
    if (typeof number !== "number" || !Number.isFinite(number))
      return { error: "is a number." };
    if (info.min !== undefined && number < info.min)
      return { error: `is a number, ${info.min} or more.` };
    return { value: number };
  }
  if (type === "string") {
    if (typeof value === "string") return { value };
    return {
      error: info.default ? `is text, such as "${info.default}".` : "is text.",
    };
  }
  // Data: text (a URL), or JSON.
  if (value === undefined || typeof value === "function")
    return { error: "is text or JSON." };
  return { value };
}

/** What the page's own props may hold. */
function ownProp(name: string, value: unknown): string | undefined {
  if (name === "style")
    return isObject(value) &&
      Object.values(value).every(
        (each) => typeof each === "string" || typeof each === "number",
      )
      ? undefined
      : "is an object of CSS properties, as React writes them: { height: 320 }.";
  return typeof value === "string" ? undefined : "is text.";
}

interface PropsCheck {
  /** Where the props are: `parts[0].props`. */
  at: string;
  /** Whose: `Items`, `The Root`, `Default`. */
  whose: string;
  infos: PropInfo[];
  /** What only code gives it: left out, with a note. */
  codeProps?: string[];
  /** Props of other owners (another template's), and whose they are. */
  elsewhere?: Record<string, string>;
  /** Taken elsewhere in the layout: `iiifContent` is its `resource`. */
  skip?: Record<string, string>;
  /** A part's place: in a Root or alone, for the props it reads in one place only. */
  inRoot?: boolean;
  issues: Issue[];
}

/**
 * Where a part reads a prop, as its spec's description opens: "Alone: …" or "Inside a
 * root: …"; anywhere, else.
 */
const readWhere = (info: PropInfo) =>
  info.description.match(/^(Alone|Inside a root):/)?.[1];

/** Props, checked: each by its React name, an HTML name read as it, its value read. */
function checkProps(props: unknown, check: PropsCheck): Props {
  const { at, whose, infos, issues } = check;
  if (props === undefined) return {};
  if (!isObject(props)) {
    issues.push({ level: "error", at, says: "Props are an object." });
    return {};
  }
  const checked: Props = {};
  for (const [given, value] of Object.entries(props)) {
    const where = `${at}.${given}`;
    if ((OWN_PROPS as readonly string[]).includes(given)) {
      const wrong = ownProp(given, value);
      if (wrong)
        issues.push({
          level: "error",
          at: where,
          says: `\`${given}\` ${wrong}`,
        });
      else checked[given] = value;
      continue;
    }
    if (given === "class") {
      issues.push({
        level: "note",
        at: where,
        says: "Read `class` as `className`.",
      });
      checked.className = String(value);
      continue;
    }
    if (check.skip?.[given]) {
      issues.push({ level: "note", at: where, says: check.skip[given] });
      continue;
    }
    if (check.codeProps?.includes(given)) {
      issues.push({
        level: "note",
        at: where,
        says: `Left out \`${given}\`: only code gives it (a function or an object your page builds). Add it to the code by hand.`,
      });
      continue;
    }
    const info =
      infos.find((each) => each.prop === given) ??
      infos.find((each) => each.attribute === given) ??
      (/^default[A-Z]/.test(given)
        ? infos.find(
            (each) => each.prop === given[7].toLowerCase() + given.slice(8),
          )
        : undefined);
    if (!info) {
      const other = check.elsewhere?.[given];
      issues.push({
        level: "error",
        at: where,
        says: other
          ? `\`${given}\` is ${possessive(other)}: ${whose} does not read it.`
          : `${whose} has no prop \`${given}\`.${didYouMean(
              given,
              infos.map((each) => each.prop),
            )} Its props: ${[...infos.map((each) => each.prop), ...OWN_PROPS].join(", ")}.`,
      });
      continue;
    }
    // React's own name for it, as React's code writes it (`defaultValue`), needs no note.
    if (info.prop !== given && info.react !== given)
      issues.push({
        level: "note",
        at: where,
        says: `Read \`${given}\` as \`${info.prop}\`.`,
      });
    const read = valueOf(info, value);
    if ("error" in read) {
      issues.push({
        level: "error",
        at: where,
        says: `${possessive(whose)} \`${info.prop}\` ${read.error}`,
      });
      continue;
    }
    checked[info.prop] = read.value;
    const only = readWhere(info);
    if (
      check.inRoot !== undefined &&
      only &&
      (only === "Alone") === check.inRoot
    )
      issues.push({
        level: "note",
        at: where,
        says: `${whose} reads \`${info.prop}\` only ${only === "Alone" ? "alone, outside a Root" : "inside a Root"}: here it does nothing.`,
      });
  }
  return checked;
}

/**
 * What a part's React code cannot do without, which only a layout can give: an Inset's
 * `label`, its expand button's name and Tip (WCAG 4.1.2). What else React's `Inset`
 * needs, the code gives it (`wireInsets`, `write.ts`).
 */
const NEEDS: Record<string, readonly string[]> = { Inset: ["label"] };

/** A part's or an element's children, each checked in turn. */
function checkNodes(
  nodes: unknown,
  at: string,
  inRoot: boolean,
  parent: string | undefined,
  issues: Issue[],
): LayoutNode[] {
  if (nodes === undefined) return [];
  if (!Array.isArray(nodes)) {
    issues.push({ level: "error", at, says: "Children are a list of nodes." });
    return [];
  }
  return nodes.flatMap((node, index) => {
    const here = `${at}[${index}]`;
    const checked = checkNode(node, here, inRoot, parent, issues);
    return checked ? [checked] : [];
  });
}

function checkNode(
  node: unknown,
  at: string,
  inRoot: boolean,
  parent: string | undefined,
  issues: Issue[],
): LayoutNode | undefined {
  if (!isObject(node)) {
    issues.push({
      level: "error",
      at,
      says: 'A node is an object: { "part": "Body" } or { "element": "aside", "children": […] }.',
    });
    return undefined;
  }
  if (typeof node.element === "string") {
    const element = node.element.toLowerCase() as ElementName;
    if (!ELEMENTS.includes(element)) {
      issues.push({
        level: "error",
        at: `${at}.element`,
        says: `A layout's own elements are ${ELEMENTS.join(", ")}.${didYouMean(node.element, ELEMENTS)}`,
      });
      return undefined;
    }
    const props = checkProps(node.props, {
      at: `${at}.props`,
      whose: `${/^[aeiou]/.test(element) ? "An" : "A"} \`${element}\``,
      infos: [],
      issues,
    });
    const children = checkNodes(
      node.children,
      `${at}.children`,
      inRoot,
      parent,
      issues,
    );
    return {
      element,
      ...(Object.keys(props).length && { props }),
      ...(children.length && { children }),
    };
  }
  if (typeof node.part !== "string") {
    issues.push({
      level: "error",
      at,
      says: 'A node names a part ("part": "Body") or an element ("element": "aside").',
    });
    return undefined;
  }
  const part = findPart(node.part);
  if (!part) {
    issues.push({
      level: "error",
      at: `${at}.part`,
      says: `Clover has no part \`${node.part}\`.${didYouMean(
        node.part,
        catalog().parts.map((each) => each.name),
      )}`,
    });
    return undefined;
  }
  if (part.needsRoot && !inRoot)
    issues.push({
      level: "error",
      at,
      says: `${part.name} draws nothing outside a Root: place it in one (leave out \`root: false\`).`,
    });
  if (part.inside && !(parent && part.inside.includes(parent)))
    issues.push({
      level: "error",
      at,
      says: `${part.name} sits in ${part.inside.join(" or ")}, which reads it.`,
    });
  const props = checkProps(node.props, {
    at: `${at}.props`,
    whose: part.name,
    infos: part.props,
    codeProps: part.codeProps,
    inRoot,
    issues,
  });
  for (const need of NEEDS[part.name] ?? [])
    if (props[need] === undefined)
      issues.push({
        level: "error",
        at: `${at}.props`,
        says: `${part.name} needs \`${need}\`: ${
          part.props.find((each) => each.prop === need)?.description ?? ""
        }`.trim(),
      });
  const children = checkNodes(
    node.children,
    `${at}.children`,
    inRoot,
    part.name,
    issues,
  );
  return {
    part: part.name,
    ...(Object.keys(props).length && { props }),
    ...(children.length && { children }),
  };
}

export interface Checked {
  /** The layout as it was read: names and values as Clover's code writes them. */
  layout?: Layout;
  issues: Issue[];
  ok: boolean;
}

const RESOURCE_NOTE =
  "Read `iiifContent` as the layout's `resource`, which the code writes there.";

/**
 * A resource as a layout holds it, as text: an address or a content state as given, or
 * the resource itself, given whole as JSON (`wholeOf`), an object or its text, held as
 * JSON's text on one line, which the code writes (`write.ts`) and Clover reads as it
 * reads a content state's.
 */
export const resourceText = (value: unknown): string | undefined => {
  if (isObject(value)) return JSON.stringify(value);
  if (typeof value !== "string") return undefined;
  // Its JSON's text, as one line, however it was laid out.
  const whole = wholeOf(value);
  return whole ? JSON.stringify(whole) : value.trim() || undefined;
};

/** A layout, checked against Clover's parts, props and templates, and read as its code is. */
export function checkLayout(input: unknown): Checked {
  const issues: Issue[] = [];
  const done = (layout?: Layout): Checked => ({
    ...(layout && { layout }),
    issues,
    ok: !issues.some((issue) => issue.level === "error"),
  });
  if (!isObject(input)) {
    issues.push({ level: "error", at: "", says: "A layout is an object." });
    return done();
  }
  let resource = resourceText(input.resource);
  if (input.resource !== undefined && !resource)
    issues.push({
      level: "error",
      at: "resource",
      says: "The resource is an address or a content state, as text, or the resource itself, as JSON.",
    });
  // Resources to compare, side by side: two to four, in place of the one.
  let resources: string[] | undefined;
  if (input.resources !== undefined) {
    const given = Array.isArray(input.resources)
      ? input.resources.map((each) => resourceText(each) ?? "")
      : undefined;
    if (!given || given.some((each) => !each))
      issues.push({
        level: "error",
        at: "resources",
        says: "Resources are a list, each an address or a content state, as text, or the resource itself, as JSON: two to four, shown side by side.",
      });
    else if (given.length > MOST_BESIDE)
      issues.push({
        level: "error",
        at: "resources",
        says: `Side by side holds ${MOST_BESIDE} resources at most: each loads and draws apart.`,
      });
    else if (given.length === 1) {
      issues.push({
        level: "note",
        at: "resources",
        says: "Read the one resource in `resources` as the layout's `resource`.",
      });
      resource ??= given[0];
    } else if (given.length) {
      if (resource)
        issues.push({
          level: "note",
          at: "resource",
          says: "Left out `resource`: `resources` takes its place.",
        });
      resources = given;
      resource = undefined;
    }
  }
  // What the layout shows, as its code reads it: the several, else the one.
  const shown = () =>
    resources ? { resources } : { ...(resource && { resource }) };
  const {
    parts: allParts,
    root,
    rootCodeProps,
    viewer,
    viewerCodeProps,
    templates,
  } = catalog();

  if ("viewer" in input) {
    const given = isObject(input.viewer) ? input.viewer : {};
    const named =
      typeof given.template === "string" ? given.template : "Default";
    const template = findTemplate(named);
    if (!template) {
      issues.push({
        level: "error",
        at: "viewer.template",
        says: `The templates are ${templates.map((each) => each.name).join(", ")}.${didYouMean(
          named,
          templates.map((each) => each.name),
        )}`,
      });
      return done();
    }
    const elsewhere: Record<string, string> = {};
    for (const other of templates)
      for (const prop of other.props)
        if (!template.props.includes(prop))
          elsewhere[prop.prop] ??= templates
            .filter((each) => each.props.includes(prop))
            .map((each) => each.name)
            .join(" and ");
    const props = checkProps(given.props, {
      at: "viewer.props",
      whose: template.name === "Default" ? "The Viewer" : template.name,
      infos: [...viewer, ...template.props],
      codeProps: viewerCodeProps.filter((prop) => prop !== "iiifContent"),
      elsewhere,
      skip: {
        iiifContent: RESOURCE_NOTE,
        template: "The template is `viewer.template`.",
      },
      issues,
    });
    const iiifContent = isObject(given.props)
      ? resourceText(given.props.iiifContent)
      : undefined;
    if (!resource && !resources && iiifContent) resource = iiifContent;
    return done({
      ...shown(),
      viewer: {
        ...(template.name !== "Default" && { template: template.name }),
        ...(Object.keys(props).length && { props }),
      },
    });
  }

  if (!Array.isArray(input.parts)) {
    issues.push({
      level: "error",
      at: "",
      says: 'Give `parts`, a layout of your own ({ "parts": [{ "part": "Body" }] }), or `viewer`, the Viewer in a template ({ "viewer": { "template": "Document" } }).',
    });
    return done();
  }
  const alone = input.root === false;
  const rootProps = alone
    ? {}
    : checkProps(input.root, {
        at: "root",
        whose: "The Root",
        infos: root,
        codeProps: rootCodeProps.filter((prop) => prop !== "iiifContent"),
        skip: { iiifContent: RESOURCE_NOTE },
        issues,
      });
  const iiifContent = isObject(input.root)
    ? resourceText(input.root.iiifContent)
    : undefined;
  if (!resource && !resources && iiifContent) resource = iiifContent;
  const parts = checkNodes(input.parts, "parts", !alone, undefined, issues);
  if (!parts.length && !issues.length)
    issues.push({
      level: "error",
      at: "parts",
      says: `Name a part or more: ${allParts.map((each) => each.name).join(", ")}.`,
    });
  // In Roots side by side, each is titled: the Viewer titles itself.
  if (resources && !alone && parts.length && !titled(parts))
    issues.push({ level: "note", at: "resources", says: TITLE_EACH });
  // A toggle shows and hides a part of the layout, which React's code holds as state.
  const toggled = new Set(toggledIds(parts));
  const toggles = (nodes: readonly LayoutNode[], at: string): void =>
    nodes.forEach((node, index) => {
      const here = `${at}[${index}]`;
      if (
        "part" in node &&
        node.part === "PanelToggle" &&
        !toggled.has(String(node.props?.controls))
      )
        issues.push({
          level: "note",
          at: `${here}.props.controls`,
          says: CONTROLS_NOTE,
        });
      toggles(node.children ?? [], `${here}.children`);
    });
  toggles(parts, "parts");
  return done({
    ...shown(),
    ...(alone
      ? { root: false as const }
      : Object.keys(rootProps).length && { root: rootProps }),
    parts,
  });
}

/**
 * The layout's JSON Schema, for a tool's input: the names it may use, from the catalog;
 * the props it checks itself, saying what is wrong with the fix.
 */
export function layoutSchema() {
  const { parts, templates } = catalog();
  const props = {
    type: "object",
    description:
      "Props by React's names (headingLevel), as plain values or JSON; id, className and style (CSS as React writes it) on any.",
  };
  return {
    type: "object",
    properties: {
      resource: {
        type: ["string", "object"],
        description:
          "What to show: a IIIF Manifest, Collection or Canvas by its address, a content state, or the resource itself, as JSON.",
      },
      resources: {
        type: "array",
        items: { type: ["string", "object"] },
        description:
          "To compare: two to four in place of resource, each as resource takes one, shown in a Root or Viewer of its own, side by side.",
      },
      viewer: {
        type: "object",
        description:
          'The Viewer, ready-made in a template: { "template": "Document", "props": { … } }. Give this, or parts.',
        properties: {
          template: { enum: templates.map((each) => each.name) },
          props,
        },
      },
      root: {
        description:
          "The Root's props; false for parts drawn alone, with no Root (Canvas, Timeline, Scene, Map, Value).",
        oneOf: [props, { const: false }],
      },
      parts: {
        type: "array",
        description:
          'A layout of your own, in a Root: nodes, each { "part": "Body" } or { "element": "aside", "children": [ … ] }. Tab goes in Panel.',
        items: { $ref: "#/$defs/node" },
      },
    },
    $defs: {
      node: {
        type: "object",
        properties: {
          part: { enum: parts.map((each) => each.name) },
          element: { enum: [...ELEMENTS] },
          props,
          children: { type: "array", items: { $ref: "#/$defs/node" } },
        },
      },
    },
  };
}

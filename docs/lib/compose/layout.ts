import { SIDE_SHARE, VIEW_LEAST } from "docs/lib/compose/arrange";
import {
  type PartInfo,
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

/** The parts that show a view: the Body, and what it draws with. */
const VIEWS = new Set(["Body", "Canvas", "Timeline", "Scene"]);

/** Whether a node is, or holds, a view. */
export const holdsView = (node: LayoutNode): boolean =>
  ("part" in node && VIEWS.has(node.part)) ||
  (node.children ?? []).some(holdsView);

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
    // A name of a letter or two is in many that mean something else: "at" in "format".
    const shorter = Math.min(lower.length, other.length);
    if (shorter > 2 && (other.includes(lower) || lower.includes(other)))
      return each;
    const apart = distance(lower, other);
    if (apart < least && apart < shorter) [best, least] = [each, apart];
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

/** Whether a key is given: one given nothing (`null`) is not. */
const isGiven = (given: Record<string, unknown>, key: string) =>
  given[key] !== undefined && given[key] !== null;

/**
 * What is given and read by nothing: an error for each such key, at its place, naming the
 * keys that are taken there, and the one it was likely meant for. Dropped without a word,
 * a key is answered as if it had been read: a region given where no place takes one marked
 * the whole Canvas, and the answer said it held (2026-12-21). `takes` is each key with
 * what it holds, or `""` where its name says enough, and `goes` a sentence for a key known
 * to belong somewhere else ("`region` goes in `at`."), in place of the nearest name. A key
 * given nothing (`null`) is not given.
 */
export function unread(
  given: Record<string, unknown>,
  at: string,
  whose: string,
  takes: Record<string, string>,
  goes?: (key: string) => string | undefined,
): Issue[] {
  const has = (key: string) => isGiven(given, key);
  const names = Object.keys(takes);
  const said = names.map((name) =>
    takes[name] ? `\`${name}\` (${takes[name]})` : `\`${name}\``,
  );
  const listed =
    said.length > 1
      ? `${said.slice(0, -1).join(", ")} and ${said.at(-1)}`
      : said[0];
  return Object.keys(given)
    .filter((key) => has(key) && !names.includes(key))
    .map((key) => {
      const where = goes?.(key);
      return {
        level: "error" as const,
        at: at ? `${at}.${key}` : key,
        says: `${whose} takes ${listed}, and nothing else.${
          where
            ? ` ${where}`
            : didYouMean(
                key,
                names.filter((name) => !has(name)),
              )
        }`,
      };
    });
}

/**
 * Keys that belong somewhere other than where they were given, each with where, as a
 * sentence: what `unread` says of one in place of the nearest name. Another word for a key
 * that is taken there (`bbox` for `region`) needs none, as each is listed with what it
 * holds.
 */
export type Hints = readonly (readonly [RegExp, string])[];

/** What some hints say of a key, if any does. */
export const hinted =
  (hints: Hints) =>
  (key: string): string | undefined =>
    hints.find(([name]) => name.test(key))?.[1];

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

/** A prop by any name a layout may give it: React's, HTML's attribute, or its `defaultX`. */
const propNamed = (infos: readonly PropInfo[], given: string) =>
  infos.find((each) => each.prop === given) ??
  infos.find((each) => each.attribute === given) ??
  (/^default[A-Z]/.test(given)
    ? infos.find(
        (each) => each.prop === given[7].toLowerCase() + given.slice(8),
      )
    : undefined);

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
    const info = propNamed(infos, given);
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

/** What `props` holds, as a node's and the Viewer's keys are listed (`unread`). */
const PROPS_HOLD = "`id`, `className`, `style`, and its own";

/**
 * A node's props, or the Viewer's: what its `props` give, and what is given beside them,
 * where an agent writes a `style` or a part's own prop as often as not. Beside, one is
 * read as if it were in `props`, with a note, as it can mean nothing else; given in both,
 * and differing, it is refused. Anything else beside them is read by nothing, and said
 * (`unread`): until 2026-12-21 both were dropped, and the layout said to hold.
 */
function propsGiven(
  node: Record<string, unknown>,
  whose: string,
  takes: Record<string, string>,
  check: PropsCheck,
  hints: Hints = [],
): Props {
  const { at, infos, issues } = check;
  const isProp = (key: string) =>
    (OWN_PROPS as readonly string[]).includes(key) ||
    key === "class" ||
    Boolean(propNamed(infos, key)) ||
    Boolean(check.codeProps?.includes(key)) ||
    Boolean(check.elsewhere?.[key]) ||
    Boolean(check.skip?.[key]);
  const names = Object.keys(takes);
  const isBeside = (key: string) => !names.includes(key) && isProp(key);
  const all = Object.entries(node);
  const beside = Object.fromEntries(
    all.filter(([key]) => isBeside(key) && isGiven(node, key)),
  );
  const rest = Object.fromEntries(all.filter(([key]) => !isBeside(key)));
  issues.push(
    ...unread(rest, at, whose, takes, (key) => {
      const said = hinted(hints)(key);
      if (said || closest(key, names)) return said;
      const near = closest(key, [...infos.map((each) => each.prop), "style"]);
      return near && `Did you mean \`${near}\`, in its \`props\`?`;
    }),
  );
  const props = checkProps(node.props, { ...check, at: `${at}.props` });
  const read = checkProps(beside, check);
  for (const key of Object.keys(beside)) {
    const name =
      key === "class" ? "className" : (propNamed(infos, key)?.prop ?? key);
    // Wrong, or left out: `checkProps` has said so.
    if (!(name in read)) continue;
    const twice =
      name in props &&
      JSON.stringify(props[name]) !== JSON.stringify(read[name]);
    issues.push(
      twice
        ? {
            level: "error",
            at: `${at}.${key}`,
            says: `\`${name}\` is given twice, in \`props\` and beside it, and the two differ: give it once, in \`props\`.`,
          }
        : {
            level: "note",
            at: `${at}.${key}`,
            says: `Read \`${key}\` as one of its props: it goes in \`props\`.`,
          },
    );
  }
  return { ...read, ...props };
}

/**
 * What a part's React code cannot do without, which only a layout can give: an Inset's
 * `label`, its expand button's name and Tip (WCAG 4.1.2). What else React's `Inset`
 * needs, the code gives it (`wireInsets`, `write.ts`).
 */
const NEEDS: Record<string, readonly string[]> = { Inset: ["label"] };

const isPart = (node: LayoutNode, name: string): node is PartNode =>
  "part" in node && node.part === name;

/** Some nodes by their names, each as code: "`div`, `Annotations`". */
const named = (nodes: readonly LayoutNode[]) =>
  nodes
    .map((node) => `\`${"part" in node ? node.part : node.element}\``)
    .join(", ");

/**
 * What a layout puts in a part that shows none of it, or only some (`holds`,
 * `catalog.ts`): said, with where it goes, as it was dropped in silence, or shown in one
 * flavor and not the other, until 2026-12-21.
 */
function shownBy(
  holder: PartInfo,
  nodes: LayoutNode[],
  at: string,
  issues: Issue[],
): LayoutNode[] {
  const { name, holds = [] } = holder;
  if (holds === "anything") return nodes;
  if (holds === "one element") return oneElement(nodes, at, issues);
  const loose = nodes.filter(
    (node) => !holds.some((each) => isPart(node, each)),
  );
  if (loose.length)
    issues.push({
      level: "error",
      at,
      says: `A layout puts ${holds.length ? `only a ${holds.join(" or a ")}` : "nothing"} in ${name}: put ${named(loose)} beside it, not in it.`,
    });
  return nodes;
}

/**
 * What a ReadMore takes: one element of the page's own, which it marks and measures and
 * its button names. Given several, or none, React's throws, and HTML's marks its first
 * alone, though a layout with either was said to hold (2026-12-22). A part by itself is no
 * such element: React never measures one that waits for the resource, nor, in React 18, a
 * Value, so its text is cut short with no button to open it.
 *
 * Several, or a part, go in a `div`, with a note, as a Split's sides go in panes: there is
 * one way to, and it needs no words of the page's. None leaves nothing to put right.
 */
function oneElement(
  nodes: LayoutNode[],
  at: string,
  issues: Issue[],
): LayoutNode[] {
  const say = (level: Issue["level"], found: string) =>
    issues.push({
      level,
      at,
      says: `A ReadMore takes one element of the page's own${found} Write it so: { "part": "ReadMore", "children": [{ "element": "div", "props": { "className": "note" }, "children": [ … ] }] }. The page's CSS cuts that \`div\` short until it is opened: .note:not([data-read-more="open"]) { max-height: 6em; overflow: hidden; }`,
    });
  const [first, ...others] = nodes;
  if (!first) {
    // What was in it did not hold, and that is said already.
    if (!issues.some((issue) => issue.at.startsWith(at)))
      say("error", ", and has none.");
    return nodes;
  }
  if (!others.length && "element" in first) return nodes;
  // A part's `className` is what the page's CSS cuts short, so it is the `div`'s now, with
  // its `id` and `style`. A view keeps its own, which give it its size.
  const lone = !others.length && !holdsView(first) ? first : undefined;
  const given = Object.entries(lone?.props ?? {});
  const isOwn = ([key]: [string, unknown]) =>
    (OWN_PROPS as readonly string[]).includes(key);
  const own = given.filter(isOwn);
  const rest = given.filter((each) => !isOwn(each));
  say(
    "note",
    `: ${named(nodes)} ${others.length ? "are" : "is"} now in a \`div\`${own.length ? `, with its ${own.map(([key]) => `\`${key}\``).join(" and ")}` : ""}.`,
  );
  return [
    {
      element: "div",
      ...(own.length && { props: Object.fromEntries(own) }),
      children: lone
        ? [
            {
              ...lone,
              props: rest.length ? Object.fromEntries(rest) : undefined,
            },
          ]
        : nodes,
    },
  ];
}

/**
 * What a part that reads only its own kind of child holds, each where that part reads it:
 * a Panel its Tabs, a Split its SplitPanes and SplitHandles (`inside`, `catalog.ts`). Its
 * page comes out broken where it holds anything else, and said nothing (2026-12-21): a
 * Split gives no width to what is in no pane, so a Body there was a strip as wide as its
 * pager, or nothing; and what a Panel holds in no Tab is loose over its tabs in HTML, and
 * gone in React.
 *
 * A Split is put right, with a note, as there is one way to and it needs no words of the
 * page's: so a layout saved with such a Split, brought back to change, comes out whole. A
 * Panel is not, as each Tab needs a name in the page's words, as an Inset does (`NEEDS`).
 */
function heldBy(
  part: PartInfo,
  nodes: LayoutNode[],
  at: string,
  issues: Issue[],
): LayoutNode[] {
  const holder = part.name;
  const held = catalog().parts.filter((each) => each.inside?.includes(holder));
  if (!held.length) return shownBy(part, nodes, at, issues);
  const reads = (node: LayoutNode) =>
    held.some(({ name }) => isPart(node, name));
  // The page's own elements around them, which keep them from the part that reads them.
  const around = (node: LayoutNode): boolean =>
    "element" in node &&
    (node.children ?? []).some((child) => reads(child) || around(child));
  const between: LayoutNode[] = [];
  const lift = (each: LayoutNode[]): LayoutNode[] =>
    each.flatMap((node) => {
      if (!around(node)) return [node];
      between.push(node);
      return lift(node.children ?? []);
    });
  const lifted = lift(nodes);
  if (between.length)
    issues.push({
      level: "note",
      at,
      says: `Left out ${named(between)}: a ${holder} reads its ${held.map(({ name }) => `${name}s`).join(" and ")} only directly in it, in no element.`,
    });
  const loose = lifted.filter((node) => !reads(node));
  if (holder === "Split") return panesOf(lifted, loose, at, issues);
  if (loose.length)
    issues.push({
      level: "error",
      at,
      says: `A ${holder} shows only its Tabs: put ${named(loose)} in one, { "part": "Tab", "props": { "value": "notes", "label": "Notes" }, "children": [ … ] }, its \`label\` in the page's words, or beside the ${holder}. With no children, it shows the sections the resource has.`,
    });
  return lifted;
}

/** A width a style gives that a SplitPane's \`size\` takes: px, rem or %, short of it all. */
function sizeIn({ width, flexBasis, flex }: Record<string, unknown>) {
  for (const each of [width, flexBasis, String(flex).split(" ").pop()]) {
    const [, value, unit] =
      (typeof each === "number" ? `${each}px` : String(each)).match(
        /^([\d.]+)(px|rem|%)$/,
      ) ?? [];
    if (Number(value) > 0 && !(unit === "%" && Number(value) >= 100))
      return value + unit;
  }
  return undefined;
}

/**
 * A node in a pane of its own, any width its style gives it now the pane's: on the node,
 * it would be a share of the pane. One that holds a view takes the width that is left.
 */
function paneAround(node: LayoutNode): PartNode {
  const { style = {}, ...own } = (node.props ?? {}) as {
    style?: Record<string, unknown>;
  };
  const size = sizeIn(style);
  const kept = { ...style };
  if (size) delete kept.width;
  const props = {
    ...own,
    ...(Object.keys(kept).length && { style: kept }),
  };
  return {
    part: "SplitPane",
    ...(holdsView(node)
      ? { props: { min: VIEW_LEAST } }
      : size && { props: { size } }),
    children: [
      { ...node, props: Object.keys(props).length ? props : undefined },
    ],
  };
}

/**
 * What a Split lays out, as it lays it out: each side in a pane, a handle between two,
 * and one pane left with no size, to take the width that is left. \`loose\` is what was in
 * no pane.
 */
function panesOf(
  nodes: LayoutNode[],
  loose: LayoutNode[],
  at: string,
  issues: Issue[],
): LayoutNode[] {
  const note = (says: string) => issues.push({ level: "note", at, says });
  const isPane = (node: LayoutNode) => isPart(node, "SplitPane");
  let row = nodes.map((node) =>
    loose.includes(node) ? paneAround(node) : node,
  );
  if (loose.length) {
    // Beside a view, what has no width of its own takes the share the engine gives it.
    const [view, side] = [...row]
      .filter(isPane)
      .sort((a, b) => Number(holdsView(b)) - Number(holdsView(a)));
    if (
      row.filter(isPane).length === 2 &&
      holdsView(view) &&
      !holdsView(side) &&
      view.props?.size === undefined &&
      side.props === undefined
    )
      row = row.map((node) =>
        node === side ? { ...node, props: { ...SIDE_SHARE } } : node,
      );
    if (row.every(isPane))
      row = row.flatMap((node, index) =>
        index ? [{ part: "SplitHandle" }, node] : [node],
      );
    note(
      `A Split gives a width only to its SplitPanes: ${named(loose)}, in none, ${loose.length > 1 ? "are now each" : "is now"} in one. Write a Split so, a SplitHandle between two panes, a \`size\` on one and the other left to take the rest: { "part": "Split", "children": [{ "part": "SplitPane", "children": [ … ] }, { "part": "SplitHandle" }, { "part": "SplitPane", "props": { "size": "${SIDE_SHARE.size}" }, "children": [ … ] }] }.`,
    );
  }
  // A handle at the row's edge divides nothing, and its Tip has the page scroll sideways.
  const divides = (node: LayoutNode, index: number) =>
    isPane(node) ||
    (row.slice(0, index).some(isPane) && row.slice(index).some(isPane));
  if (!row.every(divides)) {
    row = row.filter(divides);
    note("Left out a SplitHandle with no SplitPane on each side of it.");
  }
  // Each sized, they seldom fit: 60% and 40%, with a handle, are more than the row, and
  // the Split then puts one away, over the others, at every width.
  const panes = row.filter(
    (node) => isPane(node) && node.props?.float !== "always",
  );
  if (
    panes.length > 1 &&
    panes.every((node) => node.props?.size !== undefined)
  ) {
    const rest = panes.find(holdsView) ?? panes[0];
    const { size, ...props } = rest.props!;
    row = row.map((node) =>
      node === rest
        ? ({
            part: "SplitPane",
            ...(Object.keys(props).length && { props }),
            ...(rest.children && { children: rest.children }),
          } as PartNode)
        : node,
    );
    note(
      `Left out the \`size\` (${size}) of the SplitPane that holds ${named(rest.children ?? []) || "nothing"}: one pane of a Split has none, and takes the width that is left. With every pane sized, one is put away where they do not fit.`,
    );
  }
  return row;
}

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

/** A CSS property, given where a node or the Viewer has its keys. */
const CSS_HINT: Hints[number] = [
  /^((min|max)-?)?(width|height)$|^(margin|padding|background|color|colour|gap|display|flex|grid|position|align|justify|border|overflow|font)/i,
  'CSS goes in `style`, in its `props`: { "style": { "width": "50%" } }.',
];

/** Keys a node is given for what a layout writes another way. */
const NODE_HINTS: Hints = [
  CSS_HINT,
  [
    /^(text|content|html|markdown|words)$/i,
    'Words of the page\'s own are a Value: { "part": "Value", "props": { "value": "…" } }.',
  ],
];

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
  if (isGiven(node, "part") && isGiven(node, "element")) {
    issues.push({
      level: "error",
      at,
      says: 'A node is a part or an element, not both: put the part in the element, { "element": "aside", "children": [{ "part": "Items" }] }.',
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
    const props = propsGiven(
      node,
      "An element",
      {
        element: "",
        props: "`id`, `className` and `style`",
        children: "",
      },
      {
        at,
        whose: `${/^[aeiou]/.test(element) ? "An" : "A"} \`${element}\``,
        infos: [],
        issues,
      },
      NODE_HINTS,
    );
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
  const props = propsGiven(
    node,
    "A part",
    { part: "", props: PROPS_HOLD, children: "" },
    {
      at,
      whose: part.name,
      infos: part.props,
      codeProps: part.codeProps,
      inRoot,
      issues,
    },
    NODE_HINTS,
  );
  for (const need of NEEDS[part.name] ?? [])
    if (props[need] === undefined)
      issues.push({
        level: "error",
        at: `${at}.props`,
        says: `${part.name} needs \`${need}\`: ${
          part.props.find((each) => each.prop === need)?.description ?? ""
        }`.trim(),
      });
  const children = heldBy(
    part,
    checkNodes(node.children, `${at}.children`, inRoot, part.name, issues),
    `${at}.children`,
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

/** What a layout takes at its top, as its schema lists it (`layoutSchema`). */
export const LAYOUT_TAKES: Record<string, string> = {
  resource: "",
  resources: "",
  viewer: "",
  root: "",
  parts: "",
};

/** Keys given at a layout's top for what sits further in. */
const LAYOUT_HINTS: Hints = [
  [
    /^template$/i,
    'It goes in `viewer`: { "viewer": { "template": "Document" } }.',
  ],
  [
    /^(styling|theme|look|palette|colou?rs?|accent|fonts?)$/i,
    'A look is CSS, in the `style` of the Root (`root`) or of the Viewer (its `props`): { "--clover-color-accent": "#4e2a84", "fontFamily": "Georgia, serif" }.',
  ],
];

/**
 * Where a key given at a layout's top goes, for those known to go somewhere in it: the
 * hints', or, a prop of the Root's or of the Viewer's, whichever the layout has.
 */
export function goesInLayout(input: Record<string, unknown>) {
  const { root, viewer, templates } = catalog();
  const [infos, goes] = isGiven(input, "viewer")
    ? [
        [...viewer, ...templates.flatMap((each) => each.props)],
        "It is the Viewer's: it goes in `viewer`, in its `props`.",
      ]
    : [root, "It is the Root's: it goes in `root`."];
  return (key: string) =>
    hinted(LAYOUT_HINTS)(key) ??
    ((OWN_PROPS as readonly string[]).includes(key) || propNamed(infos, key)
      ? goes
      : undefined);
}

/**
 * What a layout is told of a `title`, which `clover-layout.json` has for the page an
 * export writes (`export.ts`), where what reads it writes no page.
 */
export const TITLE_NOTE =
  "`title` is the title of the page an export writes, and nothing here shows it: a Label shows the resource's.";

/** Whether a layout is given something there: not `null`, nor an empty list or object. */
const holdsSome = (value: unknown) =>
  value !== undefined &&
  value !== null &&
  !(typeof value === "object" && !Object.keys(value).length);

/**
 * A layout, checked against Clover's parts, props and templates, and read as its code is.
 * What is given in it that nothing reads is an error at its place (`unread`), so none of
 * it is ever answered as if it had been read. `goes` says where a key given at its top
 * goes, for a tool that takes more beside a layout.
 */
export function checkLayout(
  input: unknown,
  goes?: (key: string) => string | undefined,
): Checked {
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
  const { title, ...asked } = input;
  const inLayout = goesInLayout(input);
  issues.push(
    ...unread(
      asked,
      "",
      "A layout",
      LAYOUT_TAKES,
      (key) => goes?.(key) ?? inLayout(key),
    ),
  );
  if (title !== undefined && title !== null)
    issues.push({ level: "note", at: "title", says: TITLE_NOTE });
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

  if (isGiven(input, "viewer")) {
    const beside = ["parts", "root"].find((key) => holdsSome(input[key]));
    if (beside)
      issues.push({
        level: "error",
        at: beside,
        says: "A layout is the Viewer (`viewer`), which takes its props in `props`, or parts of your own in a Root (`parts`, `root`), never both: leave one out.",
      });
    const given = input.viewer;
    if (!isObject(given)) {
      issues.push({
        level: "error",
        at: "viewer",
        says: 'The Viewer is an object: { "template": "Document" }.',
      });
      return done();
    }
    const named = isGiven(given, "template") ? given.template : "Default";
    const template = typeof named === "string" && findTemplate(named);
    if (!template) {
      issues.push({
        level: "error",
        at: "viewer.template",
        says: `The templates are ${templates.map((each) => each.name).join(", ")}.${didYouMean(
          String(named),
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
    const props = propsGiven(
      given,
      "The Viewer",
      { template: "", props: PROPS_HOLD },
      {
        at: "viewer",
        whose: template.name === "Default" ? "The Viewer" : template.name,
        infos: [...viewer, ...template.props],
        codeProps: viewerCodeProps.filter((prop) => prop !== "iiifContent"),
        elsewhere,
        skip: {
          iiifContent: RESOURCE_NOTE,
          template: "The template is `viewer.template`.",
        },
        issues,
      },
      [CSS_HINT],
    );
    const iiifContent = resourceText(
      (isObject(given.props) ? given.props.iiifContent : undefined) ??
        given.iiifContent,
    );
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
          'A layout of your own, in a Root: nodes, each { "part": "Body" } or { "element": "aside", "children": [ … ] }. Panel holds Tabs, Split SplitPanes.',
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

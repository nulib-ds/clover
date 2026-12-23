import {
  capabilities,
  catalog,
  findPart,
  findTemplate,
} from "docs/lib/compose/catalog";
import {
  type Issue,
  type Layout,
  type LayoutNode,
  TITLE_EACH,
  checkLayout,
  entitled,
  isViewer,
  nodesOf,
  passagesTitled,
} from "docs/lib/compose/layout";
import { STYLESHEET, stylesheetOf } from "docs/lib/compose/stylesheet";
import { suggest } from "docs/lib/compose/suggest";
import { readsLayouts, treeOf } from "docs/lib/compose/write";
import { type CodeTree, publishedAddress } from "docs/lib/live-code";
import { type PartDemoResource, RESOURCES } from "docs/lib/part-demo-resources";

/**
 * What an agent's preview draws (AGENTS.md, "Agent tools (WebMCP)"), worked out before
 * the page draws it: the layout, checked; the resource it is drawn over, the agent's own
 * or a sample that has what was asked for (`capabilities.ts`); and its code. It knows the
 * page it is on: on a part's page, given nothing, it shows that part, and on the
 * Viewer's, the Viewer (Mat, 2026-10-26: "would show_capability not help for primitives?
 * context of each page?"). Plain data, so the tool works it out and the page draws it
 * (`AgentPreview.tsx`).
 */

export interface PreviewPlan {
  /** The layout, checked, as the page draws it. */
  layout: Layout;
  /** The sample it is drawn over, where the layout names no resource. */
  sample?: PartDemoResource;
  /** The resource it is drawn over, as a page would read it: a sample's published address. */
  address: string;
  /** Or the several it is drawn over, side by side, each in a Root or a Viewer of its own. */
  addresses?: string[];
  /** Its code, over that resource. */
  tree: CodeTree;
  /** The stylesheet the code loads, where it has one. */
  css?: string;
  /** What it shows, by name: `Label, Body and Items`, or `the Viewer (Document)`. */
  shows: string;
  /** The page's own part, when the preview started from it. */
  page?: string;
  notes: string[];
}

export type Planned =
  | { ok: true; plan: PreviewPlan }
  | { ok: false; says: string; issues?: Issue[] };

/** A template's own page under the Viewer's (`/docs/viewer/document`): its template. */
export const pageTemplate = (route: string) => {
  const word = route.match(/^\/docs\/viewer\/([a-z]+)$/)?.[1];
  return word ? findTemplate(word)?.name : undefined;
};

/*
 * What Root's page shows of it (`content/docs/root.mdx`): a Root around a Label, its
 * Body and Items, the parts every view has.
 */
const ROOT_LAYOUT: Layout = {
  parts: [{ part: "Label" }, { part: "Body" }, { part: "Items" }],
};

/**
 * What a docs page is about: its part, Root, or the Viewer (a template's page too);
 * nothing for the rest.
 */
export function pageSubject(route: string) {
  if (route === "/docs/viewer" || pageTemplate(route)) return "Viewer";
  if (route === "/docs/root") return "Root";
  return catalog().parts.find((part) => part.ownPage && part.docs === route)
    ?.name;
}

/** A part's sample: the first of its capabilities with one. */
const sampleOfPart = (name: string) => {
  const all = capabilities();
  return findPart(name)
    ?.capabilities.map((capability) => all[capability]?.resource)
    .find(Boolean);
};

/**
 * What the parts of a layout with no Root each name to show, where none of them reads the
 * layout's resource (`readsLayouts`): there is no sample to show them over.
 */
function ownContent(layout: Layout): string[] | undefined {
  if (isViewer(layout) || layout.root !== false) return undefined;
  const nodes = nodesOf(layout.parts);
  const own = nodes.flatMap(({ props }) =>
    [props?.iiifContent, props?.src].filter(
      (value): value is string => typeof value === "string",
    ),
  );
  return own.length && !nodes.some(readsLayouts) ? own : undefined;
}

/** The parts a layout places, in order. */
export function partsOf(nodes: LayoutNode[]): string[] {
  return nodes.flatMap((node) => [
    ...("part" in node ? [node.part] : []),
    ...partsOf(node.children ?? []),
  ]);
}

const listed = (names: string[]) =>
  names.length > 1
    ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`
    : (names[0] ?? "");

const under = (level: number) =>
  level === 2
    ? "the page's title"
    : `the level ${level - 1} heading before its frame`;

/**
 * The layout as the page draws it: a part that titles what it holds, and the Viewer, take
 * the level one below the heading the preview's frame sits under (`level`, 2 under the
 * page's title; `levelUnder`, `preview-store.ts`), so the page's outline stays true
 * (AGENTS.md; WCAG 1.3.1), unless the layout set it. A layout's title is a heading at that
 * level, unless the layout chose its element (`entitled`, `layout.ts`), and side by side
 * each resource's, so one is told from the next (`TITLE_EACH`).
 *
 * In a frame of its own (`own`: a conversation's, which is a document by itself, with no
 * heading over it) there is no outline to keep to, so its parts title as the layout gives
 * them, and one with no heading is still titled, as anywhere.
 */
function outlined(
  layout: Layout,
  notes: string[],
  level: number,
  own = false,
): Layout {
  if (isViewer(layout)) {
    // The Viewer titles at 2 by default: only another level is written in.
    if (own || level === 2 || layout.viewer.props?.headingLevel !== undefined)
      return layout;
    notes.push(
      `Gave the Viewer headingLevel ${level}: the preview sits under ${under(level)}.`,
    );
    return {
      ...layout,
      viewer: {
        ...layout.viewer,
        props: { ...layout.viewer.props, headingLevel: level },
      },
    };
  }
  const inRoot = layout.root !== false;
  const set: string[] = [];
  /** Under a title of the layout's at that level, one below it. */
  const isTitled = nodesOf(layout.parts).some(
    ({ props }) => props?.as === `h${level}`,
  );
  const headed = entitled(layout.parts, level, inRoot);
  const within = headed || isTitled ? Math.min(level + 1, 6) : level;
  if (headed) {
    // What the check said to add is added: its note gives way to this one.
    const told = notes.findIndex((note) => note.endsWith(TITLE_EACH));
    if (told >= 0) notes.splice(told, 1);
    notes.push(
      `Gave Label \`as\` h${level}: a heading titles ${layout.resources ? "each resource, side by side" : "what is shown"}${own ? "" : `, under ${under(level)}`}.`,
    );
  }
  const walk = (nodes: LayoutNode[]): LayoutNode[] =>
    nodes.map((node) => {
      if ("element" in node)
        return node.children
          ? { ...node, children: walk(node.children) }
          : node;
      if (own) return node;
      // What a part holds, a Split's panes, is leveled as what the layout holds is.
      const children = node.children && walk(node.children);
      const held = children ? { ...node, children } : node;
      const info = findPart(node.part)?.props.find(
        (prop) => prop.prop === "headingLevel",
      );
      const where = info?.description.match(/^(Alone|Inside a root):/)?.[1];
      const reads = info && !(where === "Alone" && inRoot);
      if (!reads || node.props?.headingLevel !== undefined) return held;
      set.push(node.part);
      return { ...held, props: { ...node.props, headingLevel: within } };
    });
  const titled = headed ?? layout.parts;
  const parts = walk(passagesTitled(titled) ?? titled);
  if (set.length)
    notes.push(
      `Gave ${listed(set)} headingLevel ${within}: ${within > level ? "under the layout's title" : `the preview sits under ${under(level)}`}.`,
    );
  return { ...layout, parts };
}

/**
 * A preview, from what an agent gives (`layout`, `capability`) on the page at `route`, in
 * a frame whose titles take `level` (`levelUnder`; 2 under the page's title). `frame` is
 * where it is drawn: on a docs `page`, or in a frame of its `own`, as Clover for MCP
 * servers draws one in a conversation (`packages/clover/mcp/src/preview.ts`), where no
 * heading of a page's is over it.
 */
export function planPreview(
  input: unknown,
  route: string,
  level = 2,
  frame: "page" | "own" = "page",
): Planned {
  const given =
    input && typeof input === "object"
      ? (input as Record<string, unknown>)
      : {};
  const notes: string[] = [];
  const all = capabilities();
  let layout: Layout | undefined;
  let sample: PartDemoResource | undefined;
  // Two samples, for what is two resources at once (comparing), shown side by side.
  let pair: PartDemoResource[] | undefined;
  let page: string | undefined;

  if (given.capability !== undefined && typeof given.capability !== "string")
    return { ok: false, says: 'The capability is a word: "3d", "captions".' };

  // What it asks for: a capability's sample, and, without a layout, its layout.
  if (typeof given.capability === "string") {
    const asked = suggest({ needs: [given.capability] }, undefined, level);
    if (!asked.ok || !("handled" in asked))
      return { ok: false, says: "No capability given." };
    const [handled] = asked.handled;
    if (!handled)
      return {
        ok: false,
        says: asked.unknown?.[0]?.says ?? "Clover has nothing by that name.",
      };
    if (handled.covers)
      return {
        ok: false,
        says: `"${given.capability}" is several things. Give one: ${handled.covers.map((each) => each.name).join(", ")}.`,
      };
    // The Viewer, a template and the Root are shown over the book, as their pages are.
    const capability = handled.capability ? all[handled.capability] : undefined;
    sample =
      capability?.resource ??
      (handled.part ? sampleOfPart(handled.part) : undefined);
    if (capability?.resource && capability.beside)
      pair = [capability.resource, capability.beside];
    if (given.layout === undefined) {
      if (!asked.layout)
        return {
          ok: false,
          says: asked.notes[0] ?? `Nothing to show for "${given.capability}".`,
        };
      layout = asked.layout;
      notes.push(...asked.notes);
    }
    // What only code gives it is the page's to add: a preview draws the layout alone.
    if (handled.code?.length)
      notes.push(
        `A preview shows the layout alone: ${listed([...new Set(handled.code.map((each) => `${each.part}'s \`${each.prop}\``))])}, which only code gives, ${handled.code.length > 1 ? "are" : "is"} the page's to add.`,
      );
  }

  if (given.layout !== undefined) {
    const checked = checkLayout(given.layout);
    if (!checked.ok || !checked.layout)
      return {
        ok: false,
        says: "The layout does not hold.",
        issues: checked.issues,
      };
    layout = checked.layout;
    notes.push(...checked.issues.map((issue) => `${issue.at}: ${issue.says}`));
  }

  // Given nothing, the page's own part, or its Viewer.
  if (!layout) {
    page = pageSubject(route);
    if (!page)
      return {
        ok: false,
        says: "Give a layout or a capability. On a component's page, the Viewer's or a template's, given neither, it shows the page's own.",
      };
    if (page === "Viewer") {
      const template = pageTemplate(route);
      layout = { viewer: template ? { template } : {} };
    } else if (page === "Root") layout = ROOT_LAYOUT;
    else {
      const own = suggest({ needs: [page] }, undefined, level);
      if (!own.ok || !("handled" in own) || !own.layout)
        return {
          ok: false,
          says:
            (own.ok && "notes" in own && own.notes[0]) ||
            `${page} needs your page's own content: see its docs.`,
        };
      layout = own.layout;
      notes.push(...own.notes);
      sample = sampleOfPart(page);
    }
  }

  // Drawn over the agent's own, the one or the several; else a sample that has what it
  // shows, or the two that comparing shows side by side.
  const alone = ownContent(layout);
  const own = Boolean(layout.resource || layout.resources || alone);
  if (!own && pair)
    layout = {
      ...layout,
      resources: pair.map((each) => publishedAddress(RESOURCES[each])),
    };
  const addresses = layout.resources;
  if (!own && !addresses && !sample) {
    const placed = isViewer(layout)
      ? []
      : partsOf(
          // With no Root, a part that names its own needs none.
          layout.root === false
            ? nodesOf(layout.parts).filter(readsLayouts)
            : layout.parts,
        );
    sample = placed.map(sampleOfPart).find(Boolean);
  }
  if (!own && !addresses) sample ??= "paged";
  const drawn = outlined(layout, notes, level, frame === "own");
  const address =
    addresses?.[0] ??
    layout.resource ??
    alone?.[0] ??
    publishedAddress(RESOURCES[sample!]);
  const tree = treeOf(addresses ? drawn : { ...drawn, resource: address });
  const css = stylesheetOf(drawn, tree);
  const names = isViewer(drawn)
    ? `the Viewer${drawn.viewer.template ? ` (${drawn.viewer.template})` : ""}`
    : listed([...new Set(partsOf(drawn.parts))]);
  return {
    ok: true,
    plan: {
      layout: drawn,
      ...(!own && !addresses && { sample }),
      address,
      ...(addresses && { addresses }),
      tree: { ...tree, ...(css && { sheet: STYLESHEET }) },
      ...(css && { css }),
      shows: addresses
        ? `${names}, for ${addresses.length} resources side by side`
        : names,
      ...(page && { page }),
      notes,
    },
  };
}

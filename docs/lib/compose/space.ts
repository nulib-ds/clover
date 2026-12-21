import {
  type Layout,
  type LayoutNode,
  type PartNode,
  type Props,
  isViewer,
  toggledIds,
} from "docs/lib/compose/layout";

/**
 * How a layout of parts is spaced (Mat, 2026-12-18: "we need to respect the golden ratio
 * spacing using in document and default templates unless explictly told not to. this
 * should just be a skill that clover mcp utlizes by default when composing."): as
 * Clover's templates space theirs, on Clover's scale (`src/styles/scale.css`, and
 * Styling's "Which space goes where": a region keeps `--clover-inset` between its edge
 * and its components, which are `m` apart), by itself, in every layout the engine
 * arranges (`fit.ts`, `suggest.ts`), writes (`write.ts`) and previews (`preview.ts`).
 * Each space is written into the layout as Clover's own property, never a figure, so the
 * code saved is spaced as the conversation shows it, and follows a page that sets them:
 *
 *   - The Root's parts are `m` apart, in a column, as Default's regions are; the page
 *     around it gives the region's inset, as a conversation's frame does. A Root held
 *     to a height, or that scrolls, is left as it is, as such an element is (below).
 *   - What sits in a pane beside another keeps the region's inset from it, on that side,
 *     as Default's Panel does from its Body: clear of the area to grab that the bar
 *     between them reaches into (`Split.css`), so no control there lies under it (WCAG
 *     2.5.8). The Body, and what it draws with, runs to the bar, as it does in Default.
 *     A Panel keeps its own inset, and what sits with it in its pane takes the same at
 *     its sides, so their edges meet.
 *   - The page's own elements space two or more parts as the Root does: never a box that
 *     scrolls or is held to a height, whose parts a column would shrink to fit it, nor
 *     one a `PanelToggle` shows and hides, which a `display` of its own would keep shown.
 *   - Resources side by side are `m` apart (`BESIDE`, `write.ts`), and Items as a pager
 *     keeps its own room under the Body (`s`, `Pager.css`).
 *
 * Told otherwise, it holds: a node whose own `style` sets a space (a gap, a margin or a
 * padding) is left as it is, and so is a container whose `display` is neither flex nor
 * grid. It adds only what a node's style lacks, so a layout spaced once is spaced.
 * The Viewer spaces its own, in its template.
 */

/**
 * Clover's spaces, as a layout writes them: `between` a region's components (the Root's
 * parts, resources side by side), and a region's `inset` (what sits in a pane, from the
 * pane beside it).
 */
export const SPACES = {
  between: "var(--clover-space-m)",
  inset: "var(--clover-inset)",
} as const;

/** A style's property that sets a space, as React or CSS writes it. */
const SPACING = /^(margin|padding|(grid-?)?((row|column)-?)?gap)/i;

/** One that holds a box to a height, or has it scroll. */
const HELD = /^(overflow|(max-?)?(height|block-?size))/i;

/** The parts that run to their pane's edge: the Body, and what it draws with. */
const VIEWS = new Set(["Body", "Canvas", "Timeline", "Scene"]);

type Style = Record<string, string | number>;

const styleOf = (props?: Props | false): Style =>
  (props && (props.style as Style | undefined)) || {};

const spacesItself = (props?: Props | false) =>
  Object.keys(styleOf(props)).some((name) => SPACING.test(name));

/** Whether a node's style holds it to a height, or has it scroll. */
const heldBy = (props?: Props | false) =>
  Object.keys(styleOf(props)).some((name) => HELD.test(name));

/** Props with what `more` sets and their style lacks, after their own. */
function adding(props: Props | undefined, more: Style): Props {
  const own = styleOf(props);
  return {
    ...props,
    style: {
      ...own,
      ...Object.fromEntries(
        Object.entries(more).filter(([name]) => !(name in own)),
      ),
    },
  };
}

/**
 * A container's props, its parts `m` apart: in a column, where its style says nothing of
 * how it lays them out, else by a gap, where it lays them out as flex or grid.
 */
function apart(props: Props | undefined): Props | undefined {
  if (spacesItself(props)) return props;
  const { display } = styleOf(props);
  if (display === undefined)
    return adding(props, {
      display: "flex",
      flexDirection: "column",
      gap: SPACES.between,
    });
  return /(^|-)(flex|grid)$/.test(String(display))
    ? adding(props, { gap: SPACES.between })
    : props;
}

const isPart = (node: LayoutNode, name: string): node is PartNode =>
  "part" in node && node.part === name;

/** Whether a node is, or holds, a view that runs to its pane's edge. */
const holdsView = (node: LayoutNode): boolean =>
  ("part" in node && VIEWS.has(node.part)) ||
  (node.children ?? []).some(holdsView);

/**
 * A Split, each pane that holds parts, but the Body's, keeping the region's inset from
 * the panes beside it, on the side each is (`paddingInlineStart` after one,
 * `paddingInlineEnd` before one), which a page that reads the other way turns with it.
 */
function splitApart(split: PartNode): PartNode {
  const children = split.children ?? [];
  const panes = children.filter((child) => isPart(child, "SplitPane"));
  if (panes.length < 2) return split;
  return {
    ...split,
    children: children.map((child) => {
      const held = child.children ?? [];
      if (!isPart(child, "SplitPane") || !held.length || holdsView(child))
        return child;
      // A Panel keeps its own inset: what sits beside it in the pane takes the same.
      if (held.some((node) => isPart(node, "Panel")))
        return {
          ...child,
          children: held.map((node) =>
            isPart(node, "Panel") || spacesItself(node.props)
              ? node
              : {
                  ...node,
                  props: adding(node.props, { marginInline: SPACES.inset }),
                },
          ),
        };
      if (spacesItself(child.props)) return child;
      const at = panes.indexOf(child);
      const after = at > 0;
      const before = at < panes.length - 1;
      const side =
        after && before
          ? "paddingInline"
          : after
            ? "paddingInlineStart"
            : "paddingInlineEnd";
      return { ...child, props: adding(child.props, { [side]: SPACES.inset }) };
    }),
  };
}

function spacedNode(
  node: LayoutNode,
  toggled: ReadonlySet<string>,
): LayoutNode {
  const children = node.children?.map((child) => spacedNode(child, toggled));
  const walked = children ? { ...node, children } : node;
  if ("part" in walked)
    return walked.part === "Split" ? splitApart(walked) : walked;
  const id = walked.props?.id;
  const kept =
    (walked.children?.length ?? 0) < 2 ||
    heldBy(walked.props) ||
    (typeof id === "string" && toggled.has(id));
  return kept ? walked : { ...walked, props: apart(walked.props) };
}

/** A layout spaced as Clover's templates are, but where it says otherwise. */
export function spaced(layout: Layout): Layout {
  if (isViewer(layout)) return layout;
  const toggled = new Set(toggledIds(layout.parts));
  const parts = layout.parts.map((node) => spacedNode(node, toggled));
  if (layout.root === false || layout.parts.length < 2 || heldBy(layout.root))
    return { ...layout, parts };
  return { ...layout, root: apart(layout.root), parts };
}

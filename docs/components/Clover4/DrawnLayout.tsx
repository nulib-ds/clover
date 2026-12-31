"use client";

import { useTheme } from "nextra-theme-docs";
import React, {
  Children,
  createContext,
  useContext,
  useEffect,
  useId,
  useMemo,
  useState,
} from "react";

import {
  FILLS,
  VIEW_HEIGHT,
  findPart,
  reactProp,
} from "docs/lib/compose/catalog";
import {
  type Layout,
  type LayoutNode,
  type Props,
  isViewer,
  toggledIds,
} from "docs/lib/compose/layout";
import { pageLook, restyle } from "docs/lib/compose/look";
import { partsOf } from "docs/lib/compose/preview";
import { needsHeight } from "docs/lib/compose/nodes";
import { ROWS, hasBox, inRows, marksIn, spaced } from "docs/lib/compose/space";
import { readsInLight } from "docs/lib/compose/contrast";
import {
  fontsOf,
  insets,
  isAccented,
  lookRules,
} from "docs/lib/compose/stylesheet";
import {
  besideOf,
  eachOf,
  lineUnder,
  titleOver,
} from "docs/lib/compose/several";
import { loadMapWorker } from "docs/lib/map-worker";
import { MOCK_SEARCH } from "docs/lib/mock-search";

import frame from "docs/components/Clover4/Frame.module.css";

import {
  LAYOUT_CLASS,
  STORY_CLASS,
  layered,
  layoutRules,
} from "../../../packages/clover/mcp/src/sheet";
import { isLooks } from "../../../packages/clover/mcp/src/styling";

/**
 * A checked layout (`docs/lib/compose/layout.ts`), drawn with the package itself: the
 * Root and its parts, the page's own elements, the Viewer in a template, or `Map` with
 * its worker. What an agent's preview draws (`AgentPreview.tsx`), the fitter's worked
 * questions on `/test/fit` (`FitQuestions.tsx`), and what AI + MCP shows for a call
 * (`Agents/LiveResult.tsx`), so the three draw a layout alike, and as the code saved from
 * it works: each prop by React's name for it (`reactProp`), what React's code holds as
 * state held here (`useHeld`), and the look its stylesheet has worn here (`useLook`).
 */

type Component = React.ComponentType<Record<string, unknown>>;

export interface Loaded {
  clover: Record<string, unknown>;
  templates?: Record<string, unknown>;
  Map?: Component;
  request?: { fetch: typeof fetch };
}

/** The package, and what a layout needs besides: a template, the Map and its worker. */
export function useClover(layout: Layout) {
  const viewer = isViewer(layout);
  const mapped = !viewer && partsOf(layout.parts).includes("Map");
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  useEffect(() => {
    let live = true;
    Promise.all([
      import("@nulib/clover"),
      viewer ? import("@nulib/clover/templates") : undefined,
      mapped
        ? loadMapWorker().then(() => import("@nulib/clover/map"))
        : undefined,
    ]).then(([clover, templates, map]) => {
      if (!live) return;
      setLoaded({
        clover: clover as unknown as Record<string, unknown>,
        templates: templates as unknown as Record<string, unknown> | undefined,
        Map: map?.Map as unknown as Component | undefined,
        // The mocks' searches, answered here: the static site cannot read `?q=`.
        request: MOCK_SEARCH,
      });
    });
    return () => {
      live = false;
    };
  }, [viewer, mapped]);
  return loaded;
}

/**
 * A part's props as React's code names them: where one says where the part opens (a
 * Panel's `value`, the Root's `canvasId`), its `defaultX`, so the part opens there and
 * still shows the tab pressed, the Canvas chosen, or Search as a search runs, as its
 * element does. By the layout's own name it would be held as given (2026-12-19: a tab
 * pressed in a drawn layout showed nothing).
 */
const asReact = (tag: string, props: Props = {}): Props =>
  Object.fromEntries(
    Object.entries(props).map(([prop, value]) => [reactProp(tag, prop), value]),
  );

/**
 * What React's code for a layout holds as state (`write.ts`), held here: what its
 * toggles show and hide (`toggledIds`), each open to start; whether a closable Panel is
 * closed, which hides what a toggle shows, the Panel or a node around it, else the Panel
 * itself; and whether an Inset is expanded, which it is as it is pressed. Each id a
 * toggle names is made this drawing's own: a toggle finds what it names by its id, and
 * one page may draw several layouts (`/test/fit`) beside a page's own ids. Returns each
 * node's props as drawn, by where it is in the layout (`place`) and the nearest id
 * around it that a toggle names.
 */
function useHeld(layout: Layout) {
  const own = useId().replace(/[^A-Za-z0-9_-]/g, "");
  const ids = useMemo(
    () => new Set(isViewer(layout) ? [] : toggledIds(layout.parts)),
    [layout],
  );
  // What is no longer as it started: by the id a toggle names, else by where it is.
  const [turned, setTurned] = useState<ReadonlySet<string>>(() => new Set());
  const turn = (what: string, on: boolean) =>
    setTurned((was) => {
      const next = new Set(was);
      if (on) next.add(what);
      else next.delete(what);
      return next;
    });
  const toggledId = ({ props }: LayoutNode) =>
    typeof props?.id === "string" && ids.has(props.id) ? props.id : undefined;
  const propsOf = (node: LayoutNode, place: string, around?: string): Props => {
    const part = "part" in node ? node.part : undefined;
    const id = toggledId(node);
    const here = `at ${place}`;
    const props: Props = {
      ...node.props,
      ...(id && { id: `${own}-${id}`, hidden: turned.has(id) }),
    };
    const { controls } = props;
    if (
      part === "PanelToggle" &&
      typeof controls === "string" &&
      ids.has(controls)
    )
      return {
        ...props,
        controls: `${own}-${controls}`,
        open: !turned.has(controls),
        onOpenChange: (open: boolean) => turn(controls, !open),
      };
    if (part === "Panel") {
      // React's has no `closable`: it shows its close button given `onClose`.
      const { closable, ...rest } = props;
      if (!closable) return rest;
      const shown = id ?? around;
      return {
        ...rest,
        ...(!shown && { hidden: turned.has(here) }),
        onClose: () => turn(shown ?? here, true),
      };
    }
    if (part === "Inset")
      return {
        expandId: `${own}-expand-${place}`,
        ...props,
        expanded: props.expanded === true || turned.has(here),
        onExpand: () => turn(here, true),
      };
    return props;
  };
  return { propsOf, toggledId };
}

/**
 * The look a layout asks for (`styling`), as its stylesheet has it (`stylesheet.ts`), on
 * this drawing alone, found by a class of its own: an accent with no theme or ground is
 * the one the docs' own theme takes, light or dark, as it would be a conversation's, and
 * one asked for in light is light on the docs' dark page.
 */
function useLook(layout: Layout) {
  const { styling } = layout;
  const [inset, accented, viewer] = [
    insets(layout),
    isAccented(layout),
    isViewer(layout),
  ];
  const own = `look-${useId().replace(/[^A-Za-z0-9_-]/g, "")}`;
  const dark = useTheme().resolvedTheme === "dark";
  // Colors of its own that read in light alone are shown there, as in a conversation.
  const lit = useMemo(() => dark && readsInLight(layout), [dark, layout]);
  return useMemo(() => {
    const given = styling && restyle(styling, () => {}).styling;
    const asked =
      given && isLooks(given) ? given[dark && !lit ? "dark" : "light"] : given;
    if (!asked && !lit) return undefined;
    const look = pageLook({
      ...asked,
      ...(lit && !asked?.theme && { theme: "light" as const }),
    });
    return {
      props: {
        className: own,
        ...(look.highContrast && { highContrast: true }),
      },
      sheets: (
        <>
          {fontsOf(look).map((address) => (
            <link
              key={address}
              rel="stylesheet"
              href={address}
              precedence="clover"
            />
          ))}
          <style>
            {lookRules(look, own, {
              inset,
              accented,
              ringed: viewer,
              around: dark ? "dark" : "light",
            }).join("\n\n")}
          </style>
        </>
      ),
    };
  }, [styling, dark, lit, own, inset, accented, viewer]);
}

/** Which of several what is drawn is, whose look is worn around them all: none, by itself. */
const InSeveral = createContext<number | null>(null);

/**
 * Several side by side, as their code lays them out (`treeOf`), each child a `DrawnLayout`
 * in a box of its own, on one ground where they have a look, under the title over them all.
 * Where each is numbered by its place (`names`), the box shows it, over what the layout has.
 */
export function Beside({
  layout,
  loaded: { clover },
  names,
  children,
}: {
  layout: Layout;
  loaded: Loaded;
  names?: readonly string[];
  children: React.ReactNode;
}) {
  const look = useLook(layout);
  const rows = useMemo(() => inRows(spaced(layout)), [layout]);
  const { props: over, children: [title] = [] } = titleOver(layout) ?? {};
  const Title = clover.Label as Component;
  return (
    <>
      {look?.sheets}
      <div
        className={look?.props.className}
        style={besideOf(Children.count(children))}
      >
        {title && (
          <div {...(over as React.HTMLAttributes<HTMLElement>)}>
            <Title {...title.props} />
          </div>
        )}
        {Children.map(children, (child, index) => (
          <div data-number={names?.[index]} style={rows ? ROWS : undefined}>
            <InSeveral.Provider value={index}>{child}</InSeveral.Provider>
          </div>
        ))}
      </div>
    </>
  );
}

/** A node's own class, after those that find it. */
const classed = (props: Props, ...names: (string | undefined)[]) => ({
  className: [...names, props.className].filter(Boolean).join(" ") || undefined,
});

/** The Viewer's heights, on its own root, where each template sets its default. */
const VIEWER_HEIGHTS = {
  "--clover-body-height": "22rem",
  "--clover-template-document-height": "26rem",
} as React.CSSProperties;

/**
 * The layout, drawn over one resource: its address, a content state, or the resource
 * itself, as JSON's text. A Root and the Viewer say as their resource loads, or cannot
 * (`onStatusChange`), and are named where they are one of several (`name`), which each
 * landmark in them adds to its own ("Items 1 / 2"). The Viewer takes the heights given
 * (`viewerStyle`), else an example's.
 */
export function DrawnLayout({
  layout: asked,
  loaded,
  url,
  name: label,
  onStatusChange,
  viewerStyle = VIEWER_HEIGHTS,
}: {
  layout: Layout;
  loaded: Loaded;
  url: string;
  name?: string;
  onStatusChange?: (status: string) => void;
  viewerStyle?: React.CSSProperties;
}) {
  const { clover, templates, Map, request } = loaded;
  const several = useContext(InSeveral);
  // Spaced as its code is written (`write.ts`), its words set by the same sheet.
  const layout = useMemo(
    () => spaced(several === null ? asked : eachOf(asked, several)),
    [asked, several],
  );
  const { propsOf, toggledId } = useHeld(layout);
  const own = useLook(layout);
  const look =
    several !== null
      ? own && { props: { ...own.props, className: undefined }, sheets: null }
      : own;

  if (isViewer(layout)) {
    const Viewer = clover.default as Component;
    const name = layout.viewer.template;
    const viewer = asReact("clover-viewer", layout.viewer.props);
    // What is said of it, where it is one of several: a Viewer holds none of it.
    const line = several === null ? undefined : lineUnder(asked, several);
    const Line = clover.Value as Component;
    return (
      <>
        {look?.sheets}
        <Viewer
          iiifContent={url}
          onStatusChange={onStatusChange}
          {...(request && { request })}
          {...(name && templates && { template: templates[name] })}
          style={viewerStyle}
          {...look?.props}
          {...viewer}
          {...classed(viewer, look?.props.className)}
          {...(label && { "aria-label": label })}
        />
        {line && (
          <div {...(line.props as React.HTMLAttributes<HTMLElement>)}>
            <Line {...line.children?.[0].props} />
          </div>
        )}
      </>
    );
  }

  const inRoot = layout.root !== false;
  const drawAll = (nodes: LayoutNode[], place = "", around?: string) =>
    nodes.map((node, at) => draw(node, `${place}${at}`, around));
  const draw = (
    node: LayoutNode,
    place: string,
    around?: string,
  ): React.ReactNode => {
    const props = propsOf(node, place, around);
    const all =
      node.children &&
      drawAll(node.children, `${place}-`, toggledId(node) ?? around);
    // One by itself, as the code gives it: a ReadMore takes no list, even of one.
    const children = all?.length === 1 ? all[0] : all;
    if ("element" in node)
      return React.createElement(
        node.element,
        { key: place, ...props },
        children,
      );
    const Part = (node.part === "Map" ? Map : clover[node.part]) as
      | Component
      | undefined;
    if (!Part) return null;
    const info = findPart(node.part);
    // Alone, a part that reads a resource reads the layout's.
    const reads =
      !inRoot && info?.props.some((prop) => prop.prop === "iiifContent");
    // A view by itself fills what it is in: a box of its own, as its code has.
    const fills = FILLS.has(node.part);
    const { style, className, id, hidden, ...inside } = props;
    const part = (
      <Part
        key={place}
        {...(reads && { iiifContent: url })}
        {...(reads && request && { request })}
        {...asReact(info?.tag ?? "", fills ? inside : props)}
      >
        {children}
      </Part>
    );
    return fills ? (
      <div
        key={place}
        {...({ className, id, hidden } as React.HTMLAttributes<HTMLElement>)}
        style={{
          ...(needsHeight(props) && { height: VIEW_HEIGHT }),
          ...(style as React.CSSProperties | undefined),
        }}
      >
        {part}
      </div>
    ) : (
      part
    );
  };
  const marks = marksIn(asked);
  const sheets = (
    <>
      {(hasBox(layout) || marks.length > 0) && (
        <style href={LAYOUT_CLASS} precedence="clover">
          {layered(layoutRules())}
        </style>
      )}
      {look?.sheets}
    </>
  );
  // With no Root, the box around the parts wears the look (`boxed`, `space.ts`), and
  // says its higher-contrast mode, which each Clover in it takes.
  const parts = drawAll(
    inRoot || !look
      ? layout.parts
      : layout.parts.map((node) => ({
          ...node,
          props: {
            ...(look.props.highContrast && { "data-high-contrast": true }),
            ...node.props,
            ...classed(node.props ?? {}, look.props.className),
          },
        })),
  );
  if (!inRoot)
    return (
      <>
        {sheets}
        {parts}
      </>
    );
  const Root = clover.Root as Component;
  const root = asReact("clover-root", layout.root || undefined);
  const drawn = (
    <>
      {sheets}
      <Root
        iiifContent={url}
        onStatusChange={onStatusChange}
        {...(request && { request })}
        {...look?.props}
        {...root}
        {...classed(root, LAYOUT_CLASS, look?.props.className)}
        {...(label && { "aria-label": label })}
      >
        {parts}
      </Root>
    </>
  );
  // Its words hold nothing that takes focus, so what scrolls them does (WCAG 2.1.1).
  return marks.includes(STORY_CLASS) ? (
    <div className={frame.window} tabIndex={0} role="group" aria-label="Story">
      {drawn}
    </div>
  ) : (
    drawn
  );
}

"use client";

import React, { useEffect, useId, useMemo, useState } from "react";

import { findPart, reactProp } from "docs/lib/compose/catalog";
import {
  type Layout,
  type LayoutNode,
  type Props,
  isViewer,
  toggledIds,
} from "docs/lib/compose/layout";
import { partsOf } from "docs/lib/compose/preview";
import { loadMapWorker } from "docs/lib/map-worker";
import { MOCK_SEARCH } from "docs/lib/mock-search";

/**
 * A checked layout (`docs/lib/compose/layout.ts`), drawn with the package itself: the
 * Root and its parts, the page's own elements, the Viewer in a template, or `Map` with
 * its worker. What an agent's preview draws (`AgentPreview.tsx`), the fitter's worked
 * questions on `/test/fit` (`FitQuestions.tsx`), and what AI + MCP shows for a call
 * (`Agents/LiveResult.tsx`), so the three draw a layout alike, and as the code saved from
 * it works: each prop by React's name for it (`reactProp`), and what React's code holds
 * as state held here (`useHeld`).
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
  layout,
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
  const { propsOf, toggledId } = useHeld(layout);

  if (isViewer(layout)) {
    const Viewer = clover.default as Component;
    const name = layout.viewer.template;
    return (
      <Viewer
        iiifContent={url}
        onStatusChange={onStatusChange}
        {...(request && { request })}
        {...(name && templates && { template: templates[name] })}
        style={viewerStyle}
        {...asReact("clover-viewer", layout.viewer.props)}
        {...(label && { "aria-label": label })}
      />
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
    return (
      <Part
        key={place}
        {...(reads && { iiifContent: url })}
        {...(reads && request && { request })}
        {...asReact(info?.tag ?? "", props)}
      >
        {children}
      </Part>
    );
  };
  const parts = drawAll(layout.parts);
  if (!inRoot) return <>{parts}</>;
  const Root = clover.Root as Component;
  return (
    <Root
      iiifContent={url}
      onStatusChange={onStatusChange}
      {...(request && { request })}
      {...asReact("clover-root", layout.root || undefined)}
      {...(label && { "aria-label": label })}
    >
      {parts}
    </Root>
  );
}

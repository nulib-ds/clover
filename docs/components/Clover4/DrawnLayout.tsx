"use client";

import React, { useEffect, useId, useMemo, useState } from "react";

import { findPart } from "docs/lib/compose/catalog";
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
 * (`Agents/LiveResult.tsx`), so the three draw a layout alike.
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
 * What the layout's toggles show and hide (`toggledIds`), held as React's code holds it
 * (`write.ts`), each open to start, and each id made this drawing's own: a toggle finds
 * what it names by its id, and one page may draw several layouts (`/test/fit`) beside a
 * page's own ids. Returns each node's props as drawn.
 */
function useToggled(layout: Layout) {
  const own = useId().replace(/[^A-Za-z0-9_-]/g, "");
  const ids = useMemo(
    () => new Set(isViewer(layout) ? [] : toggledIds(layout.parts)),
    [layout],
  );
  const [shut, setShut] = useState<ReadonlySet<string>>(() => new Set());
  return (node: LayoutNode): Props | undefined => {
    const props = node.props;
    const id = props?.id;
    if (typeof id === "string" && ids.has(id))
      return { ...props, id: `${own}-${id}`, hidden: shut.has(id) };
    const controls = props?.controls;
    if (
      "part" in node &&
      node.part === "PanelToggle" &&
      typeof controls === "string" &&
      ids.has(controls)
    )
      return {
        ...props,
        controls: `${own}-${controls}`,
        open: !shut.has(controls),
        onOpenChange: (open: boolean) =>
          setShut((was) => {
            const next = new Set(was);
            if (open) next.delete(controls);
            else next.add(controls);
            return next;
          }),
      };
    return props;
  };
}

/**
 * A Panel given the section it opens on (`value`), drawn as its element takes one
 * (`web-components/elements/panel.tsx`), which is how a server's app shows it: open
 * there, another section shown as it is chosen, and that one where the layout names
 * another later. React's own `value` holds a Panel to its section, so drawn with it a
 * tab pressed showed nothing (2026-12-19).
 */
function Opened({
  Panel,
  value,
  children,
  ...props
}: {
  Panel: Component;
  value: string;
  children?: React.ReactNode;
} & Props) {
  const [given, setGiven] = useState(value);
  const [shown, setShown] = useState(value);
  if (given !== value) {
    setGiven(value);
    setShown(value);
  }
  return (
    <Panel {...props} value={shown} onValueChange={setShown}>
      {children}
    </Panel>
  );
}

/** The Viewer's heights, on its own root, where each template sets its default. */
const VIEWER_HEIGHTS = {
  "--clover-body-height": "22rem",
  "--clover-template-document-height": "26rem",
} as React.CSSProperties;

/**
 * The layout, drawn over one resource: its address, a content state, or the resource
 * itself, as JSON's text. A Root and the Viewer say as their resource loads, or cannot
 * (`onStatusChange`). The Viewer takes the heights given (`viewerStyle`), else an
 * example's.
 */
export function DrawnLayout({
  layout,
  loaded,
  url,
  onStatusChange,
  viewerStyle = VIEWER_HEIGHTS,
}: {
  layout: Layout;
  loaded: Loaded;
  url: string;
  onStatusChange?: (status: string) => void;
  viewerStyle?: React.CSSProperties;
}) {
  const { clover, templates, Map, request } = loaded;
  const propsOf = useToggled(layout);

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
        {...layout.viewer.props}
      />
    );
  }

  const inRoot = layout.root !== false;
  const draw = (node: LayoutNode, key: number): React.ReactNode => {
    const children = node.children?.map(draw);
    if ("element" in node)
      return React.createElement(
        node.element,
        { key, ...propsOf(node) },
        children,
      );
    const Part = (node.part === "Map" ? Map : clover[node.part]) as
      | Component
      | undefined;
    if (!Part) return null;
    // Alone, a part that reads a resource reads the layout's.
    const reads =
      !inRoot &&
      findPart(node.part)?.props.some((prop) => prop.prop === "iiifContent");
    const props: Props = {
      ...(reads && { iiifContent: url }),
      ...(reads && request && { request }),
      ...propsOf(node),
    };
    if (node.part === "Panel" && typeof props.value === "string")
      return (
        <Opened key={key} Panel={Part} {...props} value={props.value}>
          {children}
        </Opened>
      );
    return (
      <Part key={key} {...props}>
        {children}
      </Part>
    );
  };
  const parts = layout.parts.map(draw);
  if (!inRoot) return <>{parts}</>;
  const Root = clover.Root as Component;
  return (
    <Root
      iiifContent={url}
      onStatusChange={onStatusChange}
      {...(request && { request })}
      {...(layout.root || undefined)}
    >
      {parts}
    </Root>
  );
}

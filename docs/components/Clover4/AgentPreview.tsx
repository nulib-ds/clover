"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";

import { LiveCode } from "docs/components/Clover4/LiveCode";
import styles from "docs/components/Clover4/ViewerDocs.module.css";
import { findPart } from "docs/lib/compose/catalog";
import { type LayoutNode, isViewer } from "docs/lib/compose/layout";
import { partsOf } from "docs/lib/compose/preview";
import { BESIDE } from "docs/lib/compose/write";
import { EXAMPLE, example } from "docs/lib/example";
import { loadMapWorker } from "docs/lib/map-worker";
import { MOCK_SEARCH } from "docs/lib/mock-search";
import { RESOURCES } from "docs/lib/part-demo-resources";
import { useMock } from "docs/lib/useMock";
import {
  type Shown,
  closePreview,
  previewDrawn,
} from "docs/lib/webmcp/preview-store";

/**
 * An agent's preview, in a page's first example frame (AGENTS.md, "Agent tools
 * (WebMCP)"): what it is, and the way back to the page's own example, over the layout
 * drawn live and its code in both flavors, as every example on the docs is (`LiveCode`),
 * marked as an example. It draws a checked layout (`docs/lib/compose/preview.ts`) with
 * the package itself: the Root and its parts, the page's own elements, the Viewer in a
 * template, or `Map` with its worker; resources to compare, the layout once for each,
 * side by side as its code lays them out. Loaded the first time a preview is shown
 * (`PreviewHost.tsx`). Once it has drawn, its resources loaded or found not to, it says
 * so (`previewDrawn`), and the tool that showed it answers.
 */

type Component = React.ComponentType<Record<string, unknown>>;

interface Loaded {
  clover: Record<string, unknown>;
  templates?: Record<string, unknown>;
  Map?: Component;
  request?: { fetch: typeof fetch };
}

const noChange = () => {};

/** The package, and what the layout needs besides: a template, the Map and its worker. */
function useLoaded(shown: Shown) {
  const { layout } = shown.plan;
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

/** The resource it is drawn over: the agent's, or the sample's, from this site. */
function useAddress(shown: Shown) {
  const { layout, sample } = shown.plan;
  const path: string | undefined = sample ? RESOURCES[sample] : undefined;
  const remote = !path || /^https?:/.test(path);
  const mock = useMock(remote ? "" : path);
  return layout.resource ?? (remote ? path : mock);
}

function Drawn({ shown }: { shown: Shown }) {
  const loaded = useLoaded(shown);
  const one = useAddress(shown);
  const { layout } = shown.plan;
  const several = layout.resources;
  const copies = several?.length ?? 1;
  const ready = Boolean(loaded && (several || one));
  /*
   * Drawn, the tool that showed it answers (`showPreview`): once each copy's resource
   * has loaded, or been found not to, by a Root's and the Viewer's own word
   * (`onStatusChange`); parts alone have no such word, and count as they are drawn. A
   * Root says so as its store changes, before the page shows it: the answer waits for
   * the effect after, when the page holds what the answer says it does.
   */
  const told = isViewer(layout) || layout.root !== false;
  const heard = useRef(new Map<number, boolean>());
  const [how, setHow] = useState<"drawn" | "unread" | null>(null);
  const hear = useCallback(
    (at: number, status: string) => {
      if (status !== "ready" && status !== "error") return;
      if (!heard.current.has(at)) heard.current.set(at, status === "ready");
      if (heard.current.size < copies) return;
      const read = [...heard.current.values()].every(Boolean);
      setHow(read ? "drawn" : "unread");
    },
    [copies],
  );
  useEffect(() => {
    if (how) previewDrawn(shown.id, how);
    else if (ready && !told) previewDrawn(shown.id);
  }, [how, ready, told, shown.id]);
  if (!loaded || !ready) return null;
  if (!several)
    return (
      <Layout shown={shown} loaded={loaded} url={one!} at={0} hear={hear} />
    );
  return (
    <div style={BESIDE}>
      {several.map((url, at) => (
        <div key={at}>
          <Layout shown={shown} loaded={loaded} url={url} at={at} hear={hear} />
        </div>
      ))}
    </div>
  );
}

/** The layout, drawn over one resource: the copy at `at`, where there are several. */
function Layout({
  shown,
  loaded,
  url,
  at,
  hear,
}: {
  shown: Shown;
  loaded: Loaded;
  url: string;
  at: number;
  hear: (at: number, status: string) => void;
}) {
  const { layout } = shown.plan;
  const { clover, templates, Map, request } = loaded;
  const onStatusChange = useCallback(
    (status: string) => hear(at, status),
    [hear, at],
  );

  if (isViewer(layout)) {
    const Viewer = clover.default as Component;
    const name = layout.viewer.template;
    return (
      <Viewer
        iiifContent={url}
        onStatusChange={onStatusChange}
        {...(request && { request })}
        {...(name && templates && { template: templates[name] })}
        // On the Viewer's own root, where each template sets its default.
        style={{
          ["--clover-body-height" as string]: "22rem",
          ["--clover-template-document-height" as string]: "26rem",
        }}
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
        { key, ...node.props },
        children,
      );
    const Part = (node.part === "Map" ? Map : clover[node.part]) as
      | Component
      | undefined;
    if (!Part) return null;
    // Alone, a part that reads a resource reads the preview's.
    const reads =
      !inRoot &&
      findPart(node.part)?.props.some((prop) => prop.prop === "iiifContent");
    return (
      <Part
        key={key}
        {...(reads && { iiifContent: url })}
        {...(reads && request && { request })}
        {...node.props}
      >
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

/**
 * A layout that throws as it is drawn says so, rather than taking the page with it, and
 * the tool that showed it answers that it failed.
 */
class Holds extends React.Component<
  { id: number; children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    previewDrawn(this.props.id, "failed");
  }
  render() {
    return this.state.failed ? (
      <p role="alert">This layout could not be drawn.</p>
    ) : (
      this.props.children
    );
  }
}

export function AgentPreview({ shown }: { shown: Shown }) {
  const id = useId();
  const back = (event: React.MouseEvent<HTMLButtonElement>) => {
    const figure = event.currentTarget.closest("figure");
    closePreview();
    // Focus to the frame, where the page's example comes back (WCAG 2.4.3).
    requestAnimationFrame(() => {
      if (!(figure instanceof HTMLElement)) return;
      figure.tabIndex = -1;
      figure.focus({ preventScroll: true });
    });
  };
  return (
    <div role="group" aria-labelledby={id}>
      <div className={styles.switchBar}>
        <span className={styles.switchLabel} id={id}>
          Preview from your agent
        </span>
        <button type="button" className="cta-outline" onClick={back}>
          Show this page&apos;s example
        </button>
      </div>
      {/* A Viewer's template runs to the card's edges, as the docs' own do. */}
      <div
        className={styles.preview}
        data-bleed={isViewer(shown.plan.layout) || undefined}
        {...example(EXAMPLE)}
      >
        <Holds key={shown.id} id={shown.id}>
          <Drawn shown={shown} />
        </Holds>
      </div>
      <div className={styles.code}>
        <LiveCode
          tree={shown.plan.tree}
          knobs={[]}
          values={{}}
          onChange={noChange}
        />
      </div>
    </div>
  );
}

"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";

import { ClipContext, CodeBlock } from "docs/components/CodeBlock";
import {
  Beside,
  DrawnLayout,
  useClover,
} from "docs/components/Clover4/DrawnLayout";
import { LiveCode } from "docs/components/Clover4/LiveCode";
import styles from "docs/components/Clover4/ViewerDocs.module.css";
import { isViewer } from "docs/lib/compose/layout";
import { EXAMPLE, example } from "docs/lib/example";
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
 * then the stylesheet either loads, marked as an example. It draws a checked layout
 * (`docs/lib/compose/preview.ts`) with the package itself (`DrawnLayout.tsx`); resources
 * to compare, the layout once for each, side by side as its code lays them out. Loaded
 * the first time a preview is shown (`PreviewHost.tsx`). Once it has drawn, its resources
 * loaded or found not to, it says so (`previewDrawn`), and the tool that showed it answers.
 */

const noChange = () => {};

/** The resource it is drawn over: the agent's, or the sample's, from this site. */
function useAddress(shown: Shown) {
  const { layout, sample } = shown.plan;
  const path: string | undefined = sample ? RESOURCES[sample] : undefined;
  const remote = !path || /^https?:/.test(path);
  const mock = useMock(remote ? "" : path);
  return layout.resource ?? (remote ? path : mock);
}

function Drawn({ shown }: { shown: Shown }) {
  const loaded = useClover(shown.plan.layout);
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
    <Beside layout={layout} loaded={loaded}>
      {several.map((url, at) => (
        <Layout
          key={at}
          shown={shown}
          loaded={loaded}
          url={url}
          at={at}
          hear={hear}
        />
      ))}
    </Beside>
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
  loaded: NonNullable<ReturnType<typeof useClover>>;
  url: string;
  at: number;
  hear: (at: number, status: string) => void;
}) {
  const onStatusChange = useCallback(
    (status: string) => hear(at, status),
    [hear, at],
  );
  return (
    <DrawnLayout
      layout={shown.plan.layout}
      loaded={loaded}
      url={url}
      onStatusChange={onStatusChange}
    />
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

/** The stylesheet a layout's code loads, its first lines, and the rest by its button. */
function Stylesheet({ css }: { css: string }) {
  const lines = css.split("\n");
  return (
    <ClipContext value={true}>
      <CodeBlock lang="css" lines={lines.length}>
        <pre data-lang="css" tabIndex={0}>
          <code className="nextra-code language-css">
            {lines.map((line, at) => (
              <React.Fragment key={at}>
                {at > 0 && "\n"}
                <span>{line || " "}</span>
              </React.Fragment>
            ))}
          </code>
        </pre>
      </CodeBlock>
    </ClipContext>
  );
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
        {shown.plan.css && <Stylesheet css={shown.plan.css} />}
      </div>
    </div>
  );
}

"use client";

import React, { useEffect, useState } from "react";

import {
  Beside,
  DrawnLayout,
  useClover,
} from "docs/components/Clover4/DrawnLayout";
import frame from "docs/components/Clover4/Frame.module.css";
import { FRAME_HEIGHTS } from "docs/components/Clover4/useFrameHeights";
import { CALLS, type CallKey, here } from "docs/lib/agents-calls";
import { type Shown, shownOf } from "docs/lib/agents-shown";
import { type Layout, isViewer } from "docs/lib/compose/layout";
import { useRouter } from "docs/lib/router";

import styles from "./Agents.module.css";

/**
 * What `Result.tsx` shows, loaded as it comes near the window: the layout for a call,
 * made as Clover's MCP server makes it (`shownOf`), drawn as an agent's preview is
 * (`DrawnLayout.tsx`), each resource of this site's read from the site it is on
 * (`here`), and several side by side each numbered by its place (`Frame.module.css`).
 */
export function LiveResult({ call, level }: { call: CallKey; level: number }) {
  const { basePath } = useRouter();
  const [shown, setShown] = useState<Shown | null>(null);
  useEffect(() => {
    let live = true;
    const base = `${location.origin}${basePath}`;
    shownOf(CALLS[call], { fetch, base, level })
      .then((made) => live && setShown(made))
      .catch(
        (error: Error) => live && setShown({ ok: false, says: error.message }),
      );
    return () => {
      live = false;
    };
  }, [basePath, call, level]);
  if (!shown) return null;
  if (!shown.ok)
    return (
      <p role="alert" className={styles.unshown}>
        This answer could not be shown: {shown.says}
      </p>
    );
  return (
    <Drawn
      layout={shown.layout}
      names={shown.names}
      base={`${location.origin}${basePath}`}
    />
  );
}

function Drawn({
  layout,
  names,
  base,
}: {
  layout: Layout;
  names?: string[];
  base: string;
}) {
  const loaded = useClover(layout);
  if (!loaded) return null;
  const at = (url: string) => here(url, base);
  // A ground a layout asks for is the whole frame's, as it is a conversation's.
  const ground = layout.styling?.background;
  const grounded = typeof ground === "string";
  // Its text's color rings the box a story scrolls in, as the site's accent may not show on
  // that ground (WCAG 1.4.11).
  const ink = layout.styling?.text;
  return (
    <div
      className={frame.frame}
      // A layout of parts has a region's room, as a frame gives it; the Viewer has its own,
      // and so has a layout with a ground of its own.
      data-room={isViewer(layout) || grounded ? undefined : ""}
      style={
        grounded
          ? ({
              background: ground,
              ...(typeof ink === "string" && { "--window-ring": ink }),
            } as React.CSSProperties)
          : undefined
      }
    >
      {layout.resources ? (
        <Beside layout={layout} loaded={loaded} names={names}>
          {layout.resources.map((url, index) => (
            <DrawnLayout
              key={url}
              layout={layout}
              loaded={loaded}
              url={at(url)}
              name={names?.[index]}
              viewerStyle={FRAME_HEIGHTS}
            />
          ))}
        </Beside>
      ) : (
        <DrawnLayout
          layout={layout}
          loaded={loaded}
          url={at(layout.resource ?? "")}
          viewerStyle={FRAME_HEIGHTS}
        />
      )}
    </div>
  );
}

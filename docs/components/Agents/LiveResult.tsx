"use client";

import React, { useEffect, useState } from "react";

import { DrawnLayout, useClover } from "docs/components/Clover4/DrawnLayout";
import frame from "docs/components/Clover4/Frame.module.css";
import { FRAME_HEIGHTS } from "docs/components/Clover4/useFrameHeights";
import { CALLS, type CallKey, here } from "docs/lib/agents-calls";
import { type Shown, shownOf } from "docs/lib/agents-shown";
import { type Layout, isViewer } from "docs/lib/compose/layout";
import { BESIDE } from "docs/lib/compose/write";
import { useRouter } from "docs/lib/router";

import type { Asked, Styling } from "../../../packages/clover/mcp/src/wire";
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
      look={shown.look}
      base={`${location.origin}${basePath}`}
    />
  );
}

/**
 * A look the call asked for, as the viewer app wears it (`dress`, `app.ts`): the accent,
 * the text in it and a dark palette's fill of a control under the pointer, each for the
 * page's light and dark themes (`Agents.module.css`'s `.looked`).
 */
function lookOf(look: Asked | undefined) {
  if (!look) return undefined;
  const each = "light" in look ? look : { light: look, dark: look };
  const vars = (styling: Styling, theme: string) => ({
    ...(styling.accent && { [`--look-${theme}-accent`]: styling.accent }),
    ...((styling.accentText ?? styling.accent) && {
      [`--look-${theme}-accent-text`]: styling.accentText ?? styling.accent,
    }),
    ...(styling.accentFill && {
      [`--look-${theme}-accent-fill`]: styling.accentFill,
    }),
  });
  return {
    ...vars(each.light, "light"),
    ...vars(each.dark, "dark"),
  } as React.CSSProperties;
}

function Drawn({
  layout,
  names,
  look,
  base,
}: {
  layout: Layout;
  names?: string[];
  look?: Asked;
  base: string;
}) {
  const loaded = useClover(layout);
  if (!loaded) return null;
  const at = (url: string) => here(url, base);
  return (
    <div
      className={`${frame.frame} ${look ? styles.looked : ""}`}
      // A layout of parts has a region's room, as a frame gives it; the Viewer has its own.
      data-room={isViewer(layout) ? undefined : ""}
      style={lookOf(look)}
    >
      {layout.resources ? (
        <div style={BESIDE}>
          {layout.resources.map((url, index) => (
            <div key={url}>
              <DrawnLayout
                layout={layout}
                loaded={loaded}
                url={at(url)}
                name={names?.[index]}
                viewerStyle={FRAME_HEIGHTS}
              />
            </div>
          ))}
        </div>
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

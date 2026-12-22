"use client";

import dynamic from "next/dynamic";
import React, { useEffect, useRef } from "react";

import { useFrameHeights } from "docs/components/Clover4/useFrameHeights";
import { useNear } from "docs/components/Clover4/ViewerDocs";
import { type CallKey, isBeside } from "docs/lib/agents-calls";
import { EXAMPLE, example } from "docs/lib/example";

import styles from "./Agents.module.css";

/** What is drawn, loaded as it comes near the window: it brings the engine and Clover. */
const LiveResult = dynamic(
  () => import("./LiveResult").then((module) => module.LiveResult),
  { ssr: false },
);

/**
 * What Clover shows for one of AI + MCP's calls, live, in its conversation (Mat,
 * 2026-12-18: "make it show results in all cases where conversations occur"): the
 * layout Clover's MCP server shows for the call (`call`, `docs/lib/agents-shown.ts`), in
 * a frame as a conversation gives one (`Frame.module.css`): its heights by its width
 * (`useFrameHeights`), several side by side each shorter, a layout of parts with a
 * region's room. Its titles are at `level`, one below the heading it sits under (WCAG
 * 1.3.1).
 *
 * Marked as an example (`example()`), as what it shows is sample IIIF data. Mounted only
 * near the window, its height kept when let go, as the docs' Viewers are (a browser keeps
 * only so many WebGL contexts). No agent's preview takes its place: the page's first
 * example frame is Present's (`FocusExample.tsx`).
 */
export function Result({
  call,
  level,
  className,
  style,
}: {
  call: CallKey;
  level: number;
  className?: string;
  style?: React.CSSProperties;
}) {
  const box = useRef<HTMLDivElement>(null);
  const near = useNear(box);
  const kept = useRef(0);
  const heights = useFrameHeights(box, isBeside(call));
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      if (element.firstElementChild) kept.current = element.offsetHeight;
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <div
      ref={box}
      className={`${styles.result} ${className ?? ""}`}
      style={{
        ...style,
        ...heights,
        ...(!near && kept.current ? { minHeight: `${kept.current}px` } : {}),
      }}
      {...example(EXAMPLE)}
    >
      {near && <LiveResult call={call} level={level} />}
    </div>
  );
}

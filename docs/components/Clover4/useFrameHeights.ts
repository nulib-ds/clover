"use client";

import type React from "react";
import { useEffect, useState } from "react";

/**
 * The Viewer's heights as a conversation's frame gives them (`viewer.css` in
 * `packages/clover/mcp/viewer`): the Default template's Body takes the frame's, and the
 * Document template is as tall as the frame's most (`--frame-tall`, from
 * `useFrameHeights`).
 */
export const FRAME_HEIGHTS = {
  "--clover-body-height": "inherit",
  "--clover-template-document-height": "var(--frame-tall)",
} as React.CSSProperties;

/**
 * What a conversation's frame gives a layout, by its width (`viewer.css` in
 * `packages/clover/mcp/viewer`, where the window is the frame): a Body's height, and a
 * whole layout's, the Document template's and the Gallery's most. Several side by side
 * share the width, so each is shorter. In pixels, from the box's width as it is measured:
 * a length by its container (`cqw`) in an inherited property would be read against
 * whichever container is nearest where it is used, a Split's own among them. Drawn so on
 * `/test/fit` (`FitQuestions.tsx`) and in AI + MCP's conversations
 * (`docs/components/Agents/Result.tsx`).
 */
export function useFrameHeights(
  box: React.RefObject<HTMLElement | null>,
  beside: boolean,
) {
  const [heights, setHeights] = useState<React.CSSProperties>({});
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const clamp = (least: number, value: number, most: number) =>
      Math.round(Math.min(Math.max(value, least), most));
    const observer = new ResizeObserver(([entry]) => {
      const width = entry.contentRect.width;
      const rem = parseFloat(
        getComputedStyle(document.documentElement).fontSize,
      );
      const [body, tall] = beside
        ? [
            clamp(14 * rem, 0.382 * width, 26 * rem),
            clamp(24 * rem, 0.618 * width, 40 * rem),
          ]
        : [
            clamp(16 * rem, 0.618 * width, 30 * rem),
            clamp(32 * rem, width, 44 * rem),
          ];
      setHeights({
        ["--clover-body-height" as string]: `${body}px`,
        ["--frame-tall" as string]: `${tall}px`,
      });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [box, beside]);
  return heights;
}

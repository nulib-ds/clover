import React, { useEffect, useRef } from "react";

import { join } from "../../lib/classnames";
import { useClover } from "../../react/context";
import { follow, type About } from "./passages";

export interface PassageProps extends React.HTMLAttributes<HTMLElement> {
  /**
   * The place it is about, as an annotation's `target` names one: a Canvas of the
   * Manifest and a region of it (`https://example.org/canvas/1#xywh=100,200,300,400`), or a
   * time (`#t=85`). A region alone (`#xywh=100,200,300,400`) is on the first Canvas, a
   * Canvas alone is all of it, and with no target it is all of the first Canvas.
   */
  target?: string;
  /**
   * The Manifest it is about, by its address, where a story is of several: the Root opens
   * it as the passage is scrolled to, and `target` is in it. With none, it is about the
   * one the passage before it is, and the first about the Root's own.
   */
  manifestId?: string;
  /** The element to render, such as `section`. Default `div`. */
  as?: React.ElementType;
}

/** Has the Root's view go where a passage is about, as it is scrolled to. */
export function usePassage(
  box: React.RefObject<HTMLElement | null>,
  { target, manifestId }: About,
) {
  const { clover } = useClover("Passage");
  useEffect(
    // None where a component given as `as` keeps no `ref`.
    () =>
      box.current
        ? follow(clover, box.current, { target, manifestId })
        : undefined,
    [clover, box, target, manifestId],
  );
}

/**
 * Some of the page's own words, and the place in the work they are about. As it is
 * scrolled to the middle of what is in sight, the page or a box that scrolls, the Root's
 * view goes there: a story told beside its picture. The page lays it out and keeps the
 * Body in sight; the one being read has `data-current`.
 */
export function Passage({
  target,
  manifestId,
  as: Tag = "div",
  className,
  ...rest
}: PassageProps) {
  const box = useRef<HTMLElement>(null);
  usePassage(box, { target, manifestId });
  return (
    <Tag {...rest} ref={box} className={join("clover-passage", className)} />
  );
}

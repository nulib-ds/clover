import React, { createContext, useContext, useMemo } from "react";

import { useIsomorphicLayoutEffect } from "../hooks/useIsomorphicLayoutEffect";
import { useUniqueId } from "../ui/useUniqueId";

/**
 * A root's name for the page: the name a page gives a `Root` or a Viewer (its
 * `aria-label`, or the element its `aria-labelledby` names) where several sit side by
 * side, which every landmark inside adds to its own ("Items 1 / 2"), so a screen
 * reader's list of landmarks tells one view's from the next (Mat, 2026-12-18: "Number
 * each view"; axe's `landmark-unique`, after the WAI-ARIA Authoring Practices). Each
 * landmark's `aria-labelledby` points at what holds it, after its own name
 * (`useLandmarkName`, `useLandmarkLabelledBy`): a hidden element of the root's, which
 * carries an `aria-label`'s words, or the elements the page named it by.
 */
export interface RootName {
  /** What holds the name: one id, or the page's own, in its order. */
  readonly id: string;
}

export const RootNameContext = /* @__PURE__ */ createContext<
  RootName | undefined
>(undefined);

/**
 * A root's reading of the name the page gives it, its `aria-label` or `aria-labelledby`:
 * that name, an `aria-label`'s held by `node` (render it inside the root), else the name
 * of a root around it. `named` says the page named this root: a root whose element is
 * generic then takes `role="group"`, as ARIA names no generic element.
 */
export function useRootName(
  label: unknown,
  labelledBy?: unknown,
): {
  context: RootName | undefined;
  node: React.ReactNode;
  named: boolean;
} {
  const outer = useContext(RootNameContext);
  const id = useUniqueId();
  // `aria-labelledby` names an element before `aria-label` does, as ARIA computes a name.
  const by = typeof labelledBy === "string" ? labelledBy.trim() : "";
  const text = !by && typeof label === "string" ? label.trim() : "";
  const own = by || (text ? id : "");
  const context = useMemo(() => (own ? { id: own } : outer), [own, outer]);
  return {
    context,
    node: text ? (
      <span hidden id={id}>
        {text}
      </span>
    ) : null,
    named: Boolean(own),
  };
}

/**
 * The id of what holds its root's name, where the page named the root: for a landmark of
 * your own to add to its `aria-labelledby` after its own name, as Clover's landmarks do
 * ("Items 1 / 2").
 */
export const useRootNameId = () => useContext(RootNameContext)?.id;

/**
 * A landmark's `aria-labelledby`: the element that names it, `own`, then its root's name
 * where the page named the root. A landmark with no name of its own is given none, as
 * an unnamed `section` or region is no landmark.
 */
export function useLandmarkLabelledBy(own: string | undefined) {
  const root = useRootNameId();
  return own && root ? `${own} ${root}` : own;
}

/**
 * A root element of the page's own (`<clover-root>`, `<clover-viewer>`), named by the
 * page: a group, where the page gives it no role of its own, as ARIA names no generic
 * element. Its role goes with its name.
 */
export function useGroupWhenNamed(element: HTMLElement, named: boolean) {
  useIsomorphicLayoutEffect(() => {
    if (!named || element.hasAttribute("role")) return;
    element.setAttribute("role", "group");
    return () => element.removeAttribute("role");
  }, [element, named]);
}

import type { Page } from "@playwright/test";

import type { LayoutDef } from "../split-layouts";
import { serveIIIF } from "./fixtures";

/*
 * What `split-layouts.spec.ts` reads of a Split in the page, the same for `Split` and
 * `<clover-split>`: both carry the same classes and attributes, so one reader holds the
 * two flavors to one set of rules.
 */

export type Flavor = "react" | "elements";

/** The elements' page (`e2e/elements`, `vite.elements.config.mjs`). */
export const ELEMENTS_URL = "http://localhost:4323";

const CONTENT = "https://fixtures.test/0009-book-1.json";

/** A layout of `split-layouts.ts`, in a flavor, in a window as wide as `width`. */
export async function openLayout(
  page: Page,
  flavor: Flavor,
  layout: LayoutDef,
  width: number,
) {
  await page.setViewportSize({ width, height: 720 });
  await serveIIIF(page);
  await page.goto(
    flavor === "react"
      ? `/?scene=split&layout=${layout.key}&content=${CONTENT}`
      : `${ELEMENTS_URL}/split.html?layout=${layout.key}&content=${CONTENT}`,
  );
}

export interface PaneState {
  id: string;
  /** Out of the layout: the page's `hidden`, or a floating pane's while it is shut. */
  hidden: boolean;
  /** Floating over the others, and from which edge. */
  over: boolean;
  side: string | null;
  open: boolean;
  left: number;
  right: number;
  top: number;
  width: number;
  height: number;
  /** Kept out of reach under a pane open over it. */
  inert: boolean;
  /** The close buttons in sight in it, its own or its Panel's. */
  closers: number;
}

export interface HandleState {
  /** Drawn and reachable: in the layout, and not out of sight. */
  shown: boolean;
  hidden: boolean;
  still: boolean;
  /** The panes either side of it, by `id`. */
  before: string | null;
  after: string | null;
  focusable: boolean;
  /** Kept out of reach under a pane open over it. */
  inert: boolean;
}

export interface ToggleState {
  /** The pane it opens, by `id`. */
  pane: string;
  name: string;
  expanded: boolean;
  shown: boolean;
  width: number;
  height: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
  /** Where it is drawn: among a Body's controls, on the Split's edge, or in the page. */
  where: "body" | "edge" | "page";
  inert: boolean;
  /** A press at its middle lands on it: nothing lies over it. */
  reachable: boolean;
}

export interface SplitState {
  left: number;
  right: number;
  top: number;
  height: number;
  width: number;
  /** Right to left. */
  rtl: boolean;
  /** `data-float`: `shut`, `over`, or none. */
  float: string | null;
  tight: boolean;
  edges: boolean;
  panes: PaneState[];
  handles: HandleState[];
  toggles: ToggleState[];
  /** The washes in it now. */
  washes: number;
}

export interface PageState {
  /** How far the page scrolls sideways. */
  past: number;
  /** What reaches past the page's edges, outside anything that scrolls or clips it. */
  wide: string[];
  /** Every Split in it, the outer first. */
  splits: SplitState[];
  /** The `id` of the pane focus is in, or the toggle it is on. */
  focus: { pane: string | null; toggle: string | null; tag: string };
}

/** The page's Splits as they lie now. */
export function readSplits(page: Page): Promise<PageState> {
  return page.evaluate(() => {
    const shown = (element: Element) =>
      element.getClientRects().length > 0 &&
      getComputedStyle(element).visibility === "visible";
    const inert = (element: Element) => element.closest("[inert]") !== null;
    const paneIds = [
      ...document.querySelectorAll<HTMLElement>(".clover-split-pane"),
    ]
      .map((pane) => pane.id)
      .filter(Boolean);
    const controlled = (button: Element) =>
      (button.getAttribute("aria-controls") ?? "")
        .split(/\s+/)
        .find((id) => paneIds.includes(id));
    const splits = [
      ...document.querySelectorAll<HTMLElement>(".clover-split"),
    ].map((split) => {
      const box = split.getBoundingClientRect();
      const children = [...split.children] as HTMLElement[];
      const panes = children.filter((child) =>
        child.classList.contains("clover-split-pane"),
      );
      const beside = (
        handle: Element,
        step: "previousElementSibling" | "nextElementSibling",
      ) => {
        let node = handle[step];
        while (node && !node.classList.contains("clover-split-pane"))
          node = node[step];
        return node?.id ?? null;
      };
      return {
        left: box.left,
        right: box.right,
        top: box.top,
        height: box.height,
        width: split.clientWidth,
        rtl: getComputedStyle(split).direction === "rtl",
        float: split.getAttribute("data-float"),
        tight: split.hasAttribute("data-tight"),
        edges: split.hasAttribute("data-edges"),
        panes: panes.map((pane) => {
          const at = pane.getBoundingClientRect();
          return {
            id: pane.id,
            hidden: pane.hidden,
            over: pane.dataset.float === "over",
            side: pane.dataset.side ?? null,
            open: pane.dataset.open === "true",
            left: at.left,
            right: at.right,
            top: at.top,
            width: at.width,
            height: at.height,
            inert: inert(pane),
            closers: [
              ...pane.querySelectorAll("button.clover-panel-close"),
            ].filter(
              (button) =>
                shown(button) && button.closest(".clover-split-pane") === pane,
            ).length,
          };
        }),
        handles: children
          .filter((child) => child.classList.contains("clover-split-handle"))
          .map((handle) => ({
            shown: shown(handle),
            hidden: handle.hidden,
            still: handle.hasAttribute("data-still"),
            before: beside(handle, "previousElementSibling"),
            after: beside(handle, "nextElementSibling"),
            focusable: shown(handle) && handle.tabIndex >= 0,
            inert: inert(handle),
          })),
        // The toggles of this Split's own panes, wherever the page has them.
        toggles: [...document.querySelectorAll("button[aria-controls]")]
          .filter((button) =>
            panes.some((pane) => pane.id && pane.id === controlled(button)),
          )
          .map((button) => {
            const at = button.getBoundingClientRect();
            return {
              pane: controlled(button)!,
              name:
                button.getAttribute("aria-label") ??
                button.textContent?.trim() ??
                "",
              expanded: button.getAttribute("aria-expanded") === "true",
              shown: shown(button),
              width: at.width,
              height: at.height,
              left: at.left,
              right: at.right,
              top: at.top,
              bottom: at.bottom,
              where: button.closest(".clover-split-edge")
                ? ("edge" as const)
                : button.closest(".clover-body")
                  ? ("body" as const)
                  : ("page" as const),
              inert: inert(button),
              reachable: button.contains(
                document.elementFromPoint(
                  at.left + at.width / 2,
                  at.top + at.height / 2,
                ),
              ),
            };
          }),
        washes: children.filter((child) =>
          child.classList.contains("clover-split-scrim"),
        ).length,
      };
    });
    const active = document.activeElement;
    const edge = document.documentElement.clientWidth;
    const clipped = (element: Element) => {
      for (
        let up = element.parentElement;
        up && up !== document.body;
        up = up.parentElement
      )
        if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(up).overflowX))
          return true;
      return false;
    };
    return {
      past: document.documentElement.scrollWidth - edge,
      wide: [...document.querySelectorAll("#app *")]
        .filter((element) => {
          const at = element.getBoundingClientRect();
          return (
            at.width > 0 &&
            at.height > 0 &&
            (at.right > edge + 1 || at.left < -1) &&
            !clipped(element)
          );
        })
        .map((element) => {
          const at = element.getBoundingClientRect();
          return `${element.localName}.${String(element.className).split(" ")[0]} [${Math.round(at.left)}..${Math.round(at.right)}]`;
        })
        .slice(0, 8),
      splits,
      focus: {
        pane: active?.closest<HTMLElement>(".clover-split-pane")?.id ?? null,
        toggle: active?.matches("button[aria-controls]")
          ? (controlled(active) ?? null)
          : null,
        tag: active?.localName ?? "",
      },
    };
  });
}

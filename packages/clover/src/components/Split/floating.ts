/*
 * A Split's floating, apart from React: which of its panes float over the others, and
 * when. `Split` and `<clover-split>` both run it, so the two behave as one. What they
 * and the parts in them tell one another is kept by the Split's element (`floats.ts`).
 *
 * A pane is a main pane, which stays in the row, or a side pane, which sits beside the
 * others where there is room and floats over them, from its own edge, where there is
 * not. A Split never stacks its panes, and none of them is ever left with no room, or
 * with no way to it: a side pane shut over the others always has its toggle.
 */

import type { Floats } from "./floats";
import {
  type PaneSpec,
  paneElements,
  rootFontSize,
  toPixels,
} from "./splitting";
import { panelFocus } from "./useSlide";

/**
 * The room a pane is taken to need beside the others where it gives neither a minimum
 * nor a size, in rem: the templates' own, a page and a panel (`PAGE_MIN`, `PANEL_MIN`).
 */
const MAIN_ROOM_REM = 16;
const SIDE_ROOM_REM = 14;

/** A bar's width (`Split.css`), counted between the panes in the row. */
const BAR_PX = 3;

/** How a Split's panes lie at the width it has. */
export interface Arrangement {
  /** The panes that float over the others, each with the edge it comes from. */
  over: Map<HTMLElement, "start" | "end">;
  /**
   * The panes left in the row do not fit, or the one left there does not: each then takes
   * this share of the width, in proportion to the room it needs, and the bars between
   * them go. Empty where they fit.
   */
  shares: Map<HTMLElement, number>;
}

/**
 * Where each pane lies, on the Split's own width (never the window's).
 *
 * - A pane is a side pane where its `float` says so; given none, where it holds a Panel
 *   or has a `size`, unless it holds a Body. Every other pane is a main pane. One pane
 *   always stays: where each would float, the widest that was not told to (or the first).
 * - A side pane floats at every width (`"always"`), below the width it names (`"48rem"`),
 *   or where the panes do not fit side by side: each needs its minimum, or with none its
 *   size, or with neither a page's or a panel's room. Those give way one at a time, the
 *   one that needs the most room first (of two alike, the later), until the rest fit: a
 *   narrowing layout puts its panel away before its thumbnails, as Document does.
 * - Where the panes left in the row still do not fit, they share its width, in proportion
 *   to the room each needs; one alone there takes it all. No minimum takes a pane past
 *   the Split.
 *
 * A pane the page hides is out of the row, but a side pane counts shut or not: where it
 * lies never changes as it opens.
 */
export function arrange(
  split: HTMLElement,
  floats: Pick<Floats, "asks" | "holds" | "specs">,
): Arrangement {
  const across = split.clientWidth;
  const rem = rootFontSize();
  const specs = (pane: HTMLElement): PaneSpec => floats.specs.get(pane) ?? {};
  const says = (pane: HTMLElement) => floats.asks.get(pane);
  const told = (pane: HTMLElement) => says(pane) !== undefined;
  const sizeOf = (pane: HTMLElement) => toPixels(specs(pane).size, across);
  /*
   * What a pane holds: a Panel or a Body that says so as it is drawn, or its element
   * (`<clover-panel>`, `<clover-body>`), there before its code is, so a pane lies where
   * it will from the first measure.
   */
  const holds = (pane: HTMLElement, what: "panel" | "body") =>
    Boolean(floats.holds.get(pane)?.[what]) ||
    pane.querySelector(`clover-${what}`) !== null;
  const isSide = (pane: HTMLElement) => {
    const float = says(pane);
    if (float !== undefined) return float !== false;
    if (holds(pane, "body")) return false;
    return holds(pane, "panel") || specs(pane).size !== undefined;
  };

  /*
   * Its panes: its own children marked as panes, and those that have asked (`ask`) before
   * they are marked, as a `<clover-split-pane>` asks while it is still being drawn. So
   * the measure a pane's own asking sets off counts that pane, and the first paint has
   * each where it lies.
   */
  const panes = (Array.from(split.children) as HTMLElement[]).filter(
    (child) =>
      child.classList.contains("clover-split-pane") || floats.specs.has(child),
  );
  const present = panes.filter((pane) => isSide(pane) || !pane.hidden);
  let mains = present.filter((pane) => !isSide(pane));
  if (!mains.length && present.length) {
    const free = present.filter((pane) => !told(pane));
    const stays = free.reduce<HTMLElement | undefined>(
      (widest, pane) =>
        widest && (sizeOf(widest) ?? 0) >= (sizeOf(pane) ?? 0) ? widest : pane,
      undefined,
    );
    mains = [stays ?? present[0]];
  }
  const sides = present.filter((pane) => !mains.includes(pane));

  const room = (pane: HTMLElement) =>
    toPixels(specs(pane).min, across) ??
    sizeOf(pane) ??
    (mains.includes(pane) ? MAIN_ROOM_REM : SIDE_ROOM_REM) * rem;
  const need = (panes: HTMLElement[]) =>
    panes.reduce((sum, pane) => sum + room(pane), 0) +
    BAR_PX * Math.max(0, panes.length - 1);
  // The edge a side pane comes from: the start, where the first main pane follows it.
  const edge = (pane: HTMLElement) =>
    pane.compareDocumentPosition(mains[0]) & Node.DOCUMENT_POSITION_FOLLOWING
      ? "start"
      : "end";

  const over = new Map<HTMLElement, "start" | "end">();
  const row = [...mains];
  const fitting: HTMLElement[] = [];
  for (const pane of sides) {
    const float = says(pane) ?? true;
    if (float === "always") over.set(pane, edge(pane));
    else if (float === true) fitting.push(pane);
    else if (float !== false && across < (toPixels(float, across) ?? 0))
      over.set(pane, edge(pane));
    else row.push(pane);
  }
  while (fitting.length && need([...row, ...fitting]) > across) {
    const widest = fitting.reduce((most, pane) =>
      room(pane) >= room(most) ? pane : most,
    );
    fitting.splice(fitting.indexOf(widest), 1);
    over.set(widest, edge(widest));
  }
  row.push(...fitting);

  // One pane alone in the row too: a minimum wider than the Split is given up.
  const shares = new Map<HTMLElement, number>();
  if (need(row) > across)
    for (const pane of row)
      shares.set(pane, Math.max(1, Math.round(room(pane))));
  return { over, shares };
}

const sameMap = <K, V>(a: ReadonlyMap<K, V> | null, b: ReadonlyMap<K, V>) =>
  Boolean(a) &&
  a!.size === b.size &&
  [...b].every(([key, value]) => a!.get(key) === value);

/**
 * Starts a Split measuring itself: as it attaches, as it resizes, as a pane comes, goes
 * or is hidden by the page, and whenever a pane or a part asks (`floats.arrange`). Only
 * a Split that floats panes of its own: a layout that hands it drawers of its own
 * (`float` on the Split) floats none, and its panes stay as the layout sets them
 * (`stand`, in `Split.tsx`), never loading these rules. Returns what stops it.
 */
export function attach(split: HTMLElement, floats: Floats) {
  const measure = () => {
    if (!split.clientWidth) return;
    const next = arrange(split, floats);
    if (sameMap(floats.over, next.over) && sameMap(floats.shares, next.shares))
      return;
    floats.over = next.over;
    floats.shares = next.shares;
    floats.changed();
  };
  floats.arrange = measure;
  measure();

  /*
   * A frame after each resize, as the handle's value is: what it sets changes the layout,
   * and Preact (the elements') renders at once, mid-report.
   */
  let frame = 0;
  const later = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(measure);
  };
  const resized =
    typeof ResizeObserver === "undefined" ? null : new ResizeObserver(later);
  resized?.observe(split);
  // A pane that comes or goes, or one the page hides or shows.
  const changed =
    typeof MutationObserver === "undefined"
      ? null
      : new MutationObserver((records) => {
          if (
            records.some(
              (record) =>
                record.target === split || record.target.parentNode === split,
            )
          )
            measure();
        });
  changed?.observe(split, {
    childList: true,
    attributes: true,
    subtree: true,
    attributeFilter: ["hidden"],
  });
  return () => {
    cancelAnimationFrame(frame);
    resized?.disconnect();
    changed?.disconnect();
    if (floats.arrange === measure) floats.arrange = null;
  };
}

/**
 * What a pane open over the others covers, kept out of reach while it is: the Split's
 * other panes, their bars and the toggles on its edges, but not its own wash, which a
 * press on puts it away.
 */
export const coveredBy = (pane: HTMLElement) =>
  Array.from(pane.parentElement?.children ?? []).filter(
    (child) =>
      child !== pane && !child.classList.contains("clover-split-scrim"),
  );

/**
 * Whether a `<clover-body>` among the Split's panes in the row has still to draw its
 * Body, its code on its way: until it has, the Split draws no toggle on its edges, so a
 * toggle never shows in one place and then moves to the Body's controls.
 */
export const awaitsHost = (split: HTMLElement, floats: Pick<Floats, "over">) =>
  paneElements(split).some(
    (pane) =>
      !floats.over?.has(pane) &&
      !pane.hidden &&
      Array.from(pane.querySelectorAll("clover-body")).some(
        (body) => !body.querySelector(".clover-body"),
      ),
  );

/**
 * Whether focus is on a floating pane's own close button (`.clover-split-close`). Read
 * as a render begins, while the button is still there: a Panel drawn in the pane only
 * now (its code, or its resource, had still to come) brings its own, and the pane's goes.
 */
export const onOwnClose = (pane: HTMLElement | null | undefined) => {
  const bar = document.activeElement?.closest(".clover-split-close");
  return Boolean(pane && bar && bar.parentElement === pane);
};

/**
 * Where focus goes from a pane's own close button as a Panel's takes its place: the
 * Panel's, the same control where it was, else where it would have gone as the pane
 * opened (`into`). Never left on the page as the button goes (WCAG 2.4.3).
 */
export const handOver = (pane: HTMLElement) =>
  (pane.querySelector<HTMLElement>(".clover-panel-close") ?? into(pane))?.focus(
    { preventScroll: true },
  );

/**
 * A pane with a close button of its own holds its bar (`.clover-split-close`) along its
 * top as it scrolls, over what scrolls under it. What the keyboard's focus moves to in
 * the pane comes to rest whole below the bar (WCAG 2.4.11): a browser brings what takes
 * focus into the box that scrolls it, each in its own way, and none clear of a bar held
 * over it (Firefox moves nothing for an item partly in sight; Chromium and WebKit leave
 * one at the box's top, under the bar). At once, again a frame later, after any scroll
 * of the browser's own, and once the pane comes to rest, as a smooth scroll still under
 * way (a list keeping its selection in view as keys come quickly) may carry it back
 * under. Only for focus that shows: a press moves nothing under the pointer, which
 * cannot reach what the bar covers.
 */
export function keepClearOfBar(pane: HTMLElement, target: EventTarget | null) {
  if (!(target instanceof Element) || !pane.contains(target)) return;
  try {
    if (!target.matches(":focus-visible")) return;
  } catch {
    // Not known here (a document without it): taken to show.
  }
  const clear = () => {
    const bar = pane.querySelector<HTMLElement>(":scope > .clover-split-close");
    if (!bar || bar.contains(target) || document.activeElement !== target)
      return;
    const room =
      bar.getBoundingClientRect().bottom +
      (parseFloat(getComputedStyle(bar).marginBlockEnd) || 0);
    const by = target.getBoundingClientRect().top - room;
    if (by < -0.5) pane.scrollBy({ top: by });
  };
  clear();
  requestAnimationFrame(clear);
  let rest = 0;
  const settle = () => {
    window.clearTimeout(rest);
    rest = window.setTimeout(clear, SETTLE);
  };
  pane.addEventListener("scroll", settle, { passive: true });
  window.setTimeout(
    () => pane.removeEventListener("scroll", settle),
    SETTLE_WITHIN,
  );
}

/** How long a pane's scroll is still before it is at rest, and how long one is awaited. */
const SETTLE = 100;
const SETTLE_WITHIN = 1500;

/** What takes focus in a pane of the page's own. */
const CONTROLS =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** What shows with no words of its own. */
const WORDLESS = `${CONTROLS}, img, svg, canvas, video, audio, iframe`;

/**
 * Whether a pane has nothing in it but the close button a Split gives it, as its Panel has
 * nothing to show: with something else of the page's in it, it stays the page's to read.
 */
export const isBare = (pane: HTMLElement) =>
  Array.from(pane.childNodes).every((node) => {
    if (!(node instanceof Element))
      return node.nodeType === Node.COMMENT_NODE || !node.textContent?.trim();
    return (
      node.matches(".clover-split-close") ||
      !(
        node.textContent?.trim() ||
        node.matches(WORDLESS) ||
        node.querySelector(WORDLESS)
      )
    );
  });

/** The pane itself, for as long as focus is on it: nothing in it takes focus. */
function itself(pane: HTMLElement) {
  if (!pane.hasAttribute("tabindex")) {
    pane.setAttribute("tabindex", "-1");
    pane.addEventListener("blur", () => pane.removeAttribute("tabindex"), {
      once: true,
    });
  }
  return pane;
}

/**
 * Where focus goes as a pane opens over the others: its Panel's own place (its selected
 * tab, or its open section's heading), else its close button, the pane's or the Panel's.
 * And where it goes once the pane is beside the others again, if it was on that button,
 * which went with the floating: the first control in the pane, else the pane itself, so
 * focus stays in the pane (WCAG 2.4.3).
 */
export const into = (pane: HTMLElement) =>
  panelFocus(pane) ??
  pane.querySelector<HTMLElement>(
    ":scope > .clover-split-close > button, .clover-panel-close",
  ) ??
  // Over the others its close button is on its way: waited for, never passed by.
  (pane.dataset.float === "over"
    ? null
    : (pane.querySelector<HTMLElement>(CONTROLS) ?? itself(pane)));

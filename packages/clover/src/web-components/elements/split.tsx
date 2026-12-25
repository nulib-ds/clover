import React, {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";

import { PaneClose, Wash } from "../../components/Split/FloatParts";
import { FloatToggles } from "../../components/Split/FloatToggles";
import {
  attach,
  awaitsHost,
  coveredBy,
  handOver,
  into,
  isBare,
  keepClearOfBar,
  onOwnClose,
} from "../../components/Split/floating";
import { type Floats, floatsOf } from "../../components/Split/floats";
import {
  animatesPanes,
  handleGestures,
  type HandleActions,
  type Limits,
  type PaneSpec,
  type SplitLength,
  cssLength,
  floatOf,
  isStill,
  limitsOf,
  nextStop,
  ownLength,
  readSizes,
  shutBeside,
  toPixels,
  toggleOf,
  watchToggles,
  writeSizes,
} from "../../components/Split/splitting";
import { preloadDrag } from "../../components/Split/useDragToClose";
import { useDrawer } from "../../components/Split/useDrawer";
import { following } from "../../components/Split/useFollowFocus";
import { useCloverTranslation } from "../../i18n/useCloverTranslation";
import { takeTabStop } from "../../ui/noTabStop";
import { Tip } from "../../ui/Tip";
import { useUniqueId } from "../../ui/useUniqueId";
import type { HostedProps } from "../host";

/*
 * `<clover-split>`, `<clover-split-pane>` and `<clover-split-handle>`
 * (`specs/containers.ts`): the Split's own boxes, so a handle's panes are its siblings,
 * as `SplitHandle`'s are, with nothing of Clover's between them. Each takes the classes,
 * attributes and inline styles `Split`, `SplitPane` and `SplitHandle` give their boxes,
 * and runs the same logic: the handle's (`components/Split/splitting.ts`), and the
 * floating of its panes over one another (`floating.ts`, what they tell one another kept
 * by the split's element, `floats.ts`, where a Body or a Panel inside finds it too).
 */

/** The sizes the reader has given a split's panes, remembered under its key. */
class Sizes {
  sizes: Record<string, number>;
  private readonly listeners = new Set<() => void>();

  constructor(private storageKey?: string) {
    this.sizes = readSizes(storageKey);
  }

  keyed(storageKey?: string) {
    if (storageKey === this.storageKey) return;
    this.storageKey = storageKey;
    this.sizes = readSizes(storageKey);
    this.listeners.forEach((listener) => listener());
  }

  set(key: string, px: number | undefined) {
    const next = { ...this.sizes };
    if (px === undefined) delete next[key];
    else next[key] = Math.round(px);
    this.sizes = next;
    writeSizes(this.storageKey, next);
    this.listeners.forEach((listener) => listener());
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
}

const SIZES = new WeakMap<Element, Sizes>();

/** A split's sizes, made with it (the first of its elements to ask makes them). */
function sizesOf(split: HTMLElement): Sizes {
  let sizes = SIZES.get(split);
  if (!sizes) {
    sizes = new Sizes(split.getAttribute("storage-key") ?? undefined);
    SIZES.set(split, sizes);
  }
  return sizes;
}

const NO_SIZES: Record<string, number> = {};
const unsubscribed = () => () => undefined;
const zero = () => 0;

/** The split a pane or a handle is in: its parent. */
const splitOf = (element: HTMLElement) =>
  element.parentElement?.localName === "clover-split"
    ? element.parentElement
    : null;

/** A length as an attribute writes it: a bare number is pixels. */
const lengthOf = (value: string | null | undefined): SplitLength | undefined =>
  value == null || value.trim() === ""
    ? undefined
    : /^\d+(\.\d+)?$/.test(value.trim())
      ? Number(value)
      : value.trim();

/** What each pane of a split asks for, by its key, read from its attributes. */
function specsOf(split: HTMLElement): Record<string, PaneSpec> {
  const specs: Record<string, PaneSpec> = {};
  for (const pane of panesOf(split)) {
    specs[pane.dataset.splitKey ?? ""] = {
      size: lengthOf(pane.getAttribute("size")),
      min: lengthOf(pane.getAttribute("min")),
      max: lengthOf(pane.getAttribute("max")),
    };
  }
  return specs;
}

/** A split's panes, in order: its own `<clover-split-pane>` children. */
const panesOf = (split: Element) =>
  [...split.children].filter(
    (child): child is HTMLElement => child.localName === "clover-split-pane",
  );

/** Kept in step with a split's floating as it changes. */
const useStep = (floats: Floats | null) =>
  useSyncExternalStore(
    floats?.subscribe ?? unsubscribed,
    floats?.getVersion ?? zero,
    floats?.getVersion ?? zero,
  );

/**
 * A box of Clover's put first in an element, before what the page wrote there, while it
 * is wanted: what the element draws by its portal comes last, and a toggle on the split's
 * start edge, or a pane's close button, is met first.
 */
function useFirstBox(
  element: HTMLElement,
  wanted: boolean,
  className: string,
  side?: string,
) {
  const [box, setBox] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (!wanted) return;
    const made = element.ownerDocument.createElement("div");
    made.className = className;
    if (side) made.dataset.side = side;
    element.prepend(made);
    setBox(made);
    return () => {
      made.remove();
      setBox(null);
    };
  }, [element, wanted, className, side]);
  return box;
}

/** How long a split waits for a Body in it to draw before drawing its toggles itself. */
const BODY_WAIT_MS = 4000;

/**
 * `<clover-split>`: the row, the sizes its panes share, and what `Split` draws for the
 * panes it floats over the others: their wash, and the toggle of each that has none,
 * along its top.
 */
export function SplitElement({ hosted, props }: HostedProps) {
  const element = hosted.element;
  const floats = floatsOf(element);
  useStep(floats);
  useLayoutEffect(() => {
    element.classList.add("clover-split");
    return () => element.classList.remove("clover-split");
  }, [element]);
  useLayoutEffect(() => {
    sizesOf(element).keyed(props.storageKey as string | undefined);
  }, [element, props.storageKey]);
  // Measured on its own width, as `Split` is, from now on.
  useLayoutEffect(() => attach(element, floats), [element, floats]);
  // Toggled open or shut beside the others, a pane slides, as `Split`'s do.
  const animates = useRef(animatesPanes(props.animatePanes));
  animates.current = animatesPanes(props.animatePanes);
  useEffect(() => watchToggles(element, () => animates.current), [element]);

  const floaters = floats.drawers();
  const open = floaters.some(([, floater]) => floater.shown);
  const lying = open ? "over" : floaters.length ? "shut" : undefined;
  const tight = floats.shares.size > 0;

  /*
   * A `<clover-body>` in the row draws the toggles among its controls once its code has
   * come: until it has, the split draws none of its own, so a toggle never shows along
   * its top and then moves. Not for ever: a Body that never draws leaves them to it.
   */
  const [patient, setPatient] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setPatient(false), BODY_WAIT_MS);
    return () => clearTimeout(timer);
  }, []);
  const edges =
    floats.hosts.length || (patient && awaitsHost(element, floats))
      ? []
      : floats.untoggled();
  const start = edges.filter((floater) => floater.side === "start");
  const end = edges.filter((floater) => floater.side === "end");
  const before = useFirstBox(
    element,
    start.length > 0,
    "clover-split-edge",
    "start",
  );

  useLayoutEffect(() => {
    if (lying) element.dataset.float = lying;
    else delete element.dataset.float;
    element.toggleAttribute("data-tight", tight);
    element.toggleAttribute("data-edges", edges.length > 0);
  });

  /*
   * Escape anywhere in it puts what floats over the others away; reaching for a floating
   * pane's toggle, the drag's code starts to load.
   */
  const latest = useRef(floaters);
  latest.current = floaters;
  useLayoutEffect(() => {
    const key = (event: KeyboardEvent) => {
      const shown = latest.current.find(([, floater]) => floater.open);
      if (!shown || event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      shown[1].close();
    };
    const reach = (event: Event) => {
      const target = event.target as Element;
      if (
        latest.current.some(([, floater]) =>
          target.closest?.(`[aria-controls~="${floater.id}"]`),
        )
      )
        preloadDrag();
    };
    element.addEventListener("keydown", key);
    element.addEventListener("pointerover", reach);
    element.addEventListener("focusin", reach);
    return () => {
      element.removeEventListener("keydown", key);
      element.removeEventListener("pointerover", reach);
      element.removeEventListener("focusin", reach);
    };
  }, [element]);

  return (
    <>
      {before && createPortal(<FloatToggles floaters={start} />, before)}
      {end.length > 0 && (
        <div className="clover-split-edge" data-side="end">
          <FloatToggles floaters={end} />
        </div>
      )}
      {floaters.map(
        ([, floater]) =>
          floater.shown && <Wash key={floater.id} floater={floater} />,
      )}
    </>
  );
}

/**
 * `<clover-split-pane>`: one side, at its size or the reader's, within its limits; and,
 * where its split floats it over the others (`float`), a drawer, as `SplitPane` is: shut
 * to start, opened by its toggle, taking focus, and put away by Escape, its close
 * button, a press beside it or a drag back off its edge.
 */
export function SplitPaneElement({ hosted, props }: HostedProps) {
  const element = hosted.element;
  const split = splitOf(element);
  const shared = split ? sizesOf(split) : null;
  const sizes = useSyncExternalStore(
    shared?.subscribe ?? unsubscribed,
    () => shared?.sizes ?? NO_SIZES,
    () => shared?.sizes ?? NO_SIZES,
  );
  const size = lengthOf(props.size as string | undefined);
  const min = lengthOf(props.min as string | undefined);
  const max = lengthOf(props.max as string | undefined);
  const name = props.name as string | undefined;
  const label = props.label as string | undefined;
  // Its key: the given name, or its place among the panes.
  const key = name || String(split ? panesOf(split).indexOf(element) : 0);
  const dragged = sizes[key];

  /*
   * It tells its split how it floats, and its size and limits, and reads back where it
   * lies: beside the others, or over them, from which edge (`floats.ts`).
   */
  const floats = split ? floatsOf(split) : null;
  useStep(floats);
  const asked = floatOf(props.float);
  useLayoutEffect(
    () => floats?.ask(element, asked, { size, min, max }),
    [floats, element, asked, size, min, max],
  );
  const mode = floats?.modeOf(element);
  const over = mode === "over";
  const side = floats?.over?.get(element) ?? "end";
  const share = floats?.shares.get(element);
  // A Panel of its own in it, whose close button puts the pane away.
  const held = Boolean(floats?.holds.get(element)?.closer);

  // Over the others it is named, for its toggle's `aria-controls`: the page's `id`, or one made.
  const made = `split-pane-${useUniqueId().replace(/:/g, "")}`;
  const written = useRef<string | null>(null);
  const paneId =
    element.id && element.id !== written.current ? element.id : made;

  const drawer = useDrawer({
    id: paneId,
    beside: mode === undefined ? undefined : !over,
    defaultOpen: true,
    collapses: false,
    side,
    focus: into,
    followFocus: (...to) => floats && (floats.follow ??= following().to)(...to),
    cover: () => coveredBy(element),
  });
  drawer.pane.current = element;
  const latest = useRef(drawer);
  latest.current = drawer;

  /*
   * Beside the others its `hidden` is the page's; over them, the split's, which shows
   * and hides it as its drawer opens and shuts. What the page said of it is kept
   * meanwhile (`away`), and given back as it comes beside them again. A pane the page
   * hides stays hidden over the others too, with no toggle of the split's: only a
   * `<clover-panel-toggle>` that names it opens it there. Opened over them, it shows
   * beside them too; and put away over them, a pane with such a toggle is hidden beside
   * them, where the toggle shows it again, as a template's panel is.
   */
  const away = useRef(false);
  /** The `hidden` the split last wrote: `null` beside the others. */
  const ours = useRef<boolean | null>(null);
  const pageHides = ours.current === null ? element.hidden : away.current;
  const left = over && pageHides && !floats?.toggled.has(element);
  const toggled = () => Boolean(floats?.named.has(element));
  const [steady] = useState(() => ({
    setOpen: (next: boolean) => {
      if (next) away.current = false;
      else if (toggled()) away.current = true;
      latest.current.setOpen(next);
    },
    close: () => {
      if (toggled()) away.current = true;
      latest.current.close();
    },
    leave: (body: HTMLElement | null) => {
      if (isBare(element)) latest.current.leave(body);
    },
  }));

  useLayoutEffect(() => {
    element.classList.add("clover-split-pane");
    return () => element.classList.remove("clover-split-pane");
  }, [element]);
  useLayoutEffect(() => {
    element.dataset.splitKey = key;
    element.toggleAttribute("data-sized", size !== undefined);
    /*
     * Its minimum holds in the layout as well as while dragging, as `SplitPane`'s does;
     * over the others, or sharing a row too narrow for its panes, it has none to hold.
     */
    element.style.minWidth = over || share ? "0" : (cssLength(min) ?? "0");
    const set = (property: string, value: string | number | undefined) =>
      value === undefined
        ? element.style.removeProperty(property)
        : element.style.setProperty(property, String(value));
    set(
      "--clover-split-size",
      dragged !== undefined ? `${dragged}px` : cssLength(size),
    );
    set("--clover-split-max", cssLength(max));
    set("--clover-split-share", share);
    set("--clover-split-over", over ? ownLength(size) : undefined);
  }, [element, key, size, min, max, dragged, over, share]);

  // Where it lies, and its drawer, as `SplitPane` writes them.
  useLayoutEffect(() => {
    if (over) {
      if (ours.current === null) away.current = element.hidden;
      element.hidden = ours.current = !drawer.shown;
      element.dataset.float = "over";
      element.dataset.side = side;
      element.dataset.open = String(drawer.opened);
      if (!element.id) element.id = written.current = made;
    } else if (ours.current !== null) {
      ours.current = null;
      element.hidden = away.current;
      delete element.dataset.float;
      delete element.dataset.side;
      delete element.dataset.open;
      if (written.current && element.id === written.current)
        element.removeAttribute("id");
      written.current = null;
    }
    floats?.report(
      element,
      over && !left
        ? {
            id: paneId,
            side,
            label,
            open: drawer.open,
            shown: drawer.shown,
            opened: drawer.opened,
            panel: held,
            scrim: drawer.wash,
            ...steady,
          }
        : null,
    );
  });
  useEffect(
    () => () => {
      floats?.report(element, null);
    },
    [floats, element],
  );

  // Over them it scrolls (`Split.css`), with a close button in it at least.
  useLayoutEffect(
    () => (over ? takeTabStop(element) : undefined),
    [element, over],
  );

  /*
   * Over the others, a script of the page's that shows or hides it itself is taken as
   * opening it, or putting it away: never left out of step with its drawer, in the
   * layout and out of sight.
   */
  useLayoutEffect(() => {
    if (!over) return;
    const watch = new MutationObserver(() => {
      if (ours.current === null || element.hidden === ours.current) return;
      away.current = ours.current = element.hidden;
      if (element.hidden) latest.current.close();
      else latest.current.setOpen(true);
    });
    watch.observe(element, { attributes: true, attributeFilter: ["hidden"] });
    return () => watch.disconnect();
  }, [element, over]);

  /*
   * Over the others with no Panel in it, whose close button is its own: a bar along its
   * top holding one, so there is always a control that puts it away. A `<clover-panel>`
   * drawn in it only now (its code, or its resource, had still to come) brings its own,
   * and the pane's goes: focus on it is handed to the panel's, read as the render begins,
   * while the button is still there, as `SplitPane` does (`handOver`).
   */
  const barred = over && !held && !left;
  const wasBarred = useRef(barred);
  const handing = useRef(false);
  if (wasBarred.current && !barred && over)
    handing.current = onOwnClose(element);
  const bar = useFirstBox(element, barred, "clover-split-close");
  // What focus moves to under the bar comes out from under it, as in `SplitPane`.
  useLayoutEffect(() => {
    if (!barred) return;
    const clear = (event: FocusEvent) => keepClearOfBar(element, event.target);
    element.addEventListener("focusin", clear);
    return () => element.removeEventListener("focusin", clear);
  }, [element, barred]);
  // After the bar has gone, in the same commit: declared after what takes it away.
  useLayoutEffect(() => {
    wasBarred.current = barred;
    if (!handing.current) return;
    handing.current = false;
    handOver(element);
  }, [element, barred]);
  return bar ? createPortal(<PaneClose onClose={steady.close} />, bar) : null;
}

/** The names Clover wrote on handles, told apart from a page's own. */
const WRITTEN = new WeakMap<Element, string>();

/**
 * `<clover-split-handle>`: the bar between two panes, a focusable separator carrying the
 * sized pane's share of the width, named by its `aria-label`, or Clover's "Resize panels",
 * in a popover too. Dragged, clicked or moved by keys, as `SplitHandle` is.
 */
export function SplitHandleElement({ hosted }: HostedProps) {
  const element = hosted.element;
  const { t, langOf } = useCloverTranslation();
  // The page's own name, read before Clover writes one of its own.
  const [named] = useState(() => {
    const given = element.getAttribute("aria-label");
    return given !== null && given !== WRITTEN.get(element) ? given : null;
  });
  const label = named ?? t("splitHandle");

  useLayoutEffect(() => {
    element.classList.add("clover-split-handle");
    element.setAttribute("role", "separator");
    element.setAttribute("aria-orientation", "vertical");
    if (!element.hasAttribute("tabindex")) element.tabIndex = 0;
    return () => element.classList.remove("clover-split-handle");
  }, [element]);
  useLayoutEffect(() => {
    if (named) return;
    element.setAttribute("aria-label", label);
    WRITTEN.set(element, label);
    const lang = langOf("splitHandle");
    if (lang) element.setAttribute("lang", lang);
    else element.removeAttribute("lang");
  }, [element, named, label, langOf]);

  const actions = useRef<HandleActions | null>(null);
  useLayoutEffect(() => {
    const split = splitOf(element);
    if (!split) return;
    const shared = sizesOf(split);
    const percent = (px: number) =>
      Math.round((px / (split.clientWidth || 1)) * 100);
    // The separator's value, for assistive technology.
    const value = (now: number, found: Limits) => {
      element.setAttribute("aria-valuenow", String(percent(now)));
      element.setAttribute("aria-valuemin", String(percent(found.min)));
      element.setAttribute("aria-valuemax", String(percent(found.max)));
    };
    const limits = () => limitsOf(element, split, specsOf(split));
    const resize = (px: number) => {
      const found = limits();
      if (!found) return;
      const clamped = Math.min(found.max, Math.max(found.min, px));
      shared.set(found.key, clamped);
      value(clamped, found);
    };
    actions.current = {
      limits,
      resize,
      step: () => {
        const found = limits();
        if (!found) return;
        const own = toPixels(
          specsOf(split)[found.key]?.size,
          split.clientWidth,
        );
        const next = nextStop(found, own, shared.sizes[found.key]);
        if (!next.own) return resize(next.to);
        // Its own size: the reader's is forgotten, so the pane takes its `size` again.
        shared.set(found.key, undefined);
        value(own!, found);
      },
      given: (found) => shared.sizes[found.key],
      give: (found, size) => shared.set(found.key, size),
      /*
       * Dragged on past its narrowest, a pane a `<clover-panel-toggle>` names shuts as a
       * press on the toggle shuts it, focus left on what goes following to the toggle,
       * as `SplitHandle`'s does.
       */
      shuts: (found) => Boolean(floatsOf(split).shutter(found.sized)),
      shut: (found) => {
        const floats = floatsOf(split);
        const press = floats.shutter(found.sized);
        if (!press) return false;
        press();
        (floats.follow ??= following().to)(() => toggleOf(found.sized));
        return true;
      },
    };
    const update = () => {
      const found = limits();
      // With nothing to move it is not shown, as `SplitHandle` is not.
      element.toggleAttribute("data-still", isStill(found));
      if (found) value(found.sized.getBoundingClientRect().width, found);
    };
    update();
    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(split);
    const unsubscribe = shared.subscribe(() => requestAnimationFrame(update));

    /*
     * Beside a pane that is shut (the page hides it, its panel shut by its toggle), or
     * lies over the others, the handle goes too, as `SplitHandle` does: a bar that sizes
     * nothing is no stop for the keyboard. It comes back with the pane, never from a
     * `hidden` of the page's own.
     */
    let hid = false;
    const follow = () => {
      const shut = shutBeside(element);
      if (shut && !element.hidden) {
        element.hidden = hid = true;
      } else if (!shut && hid) {
        hid = false;
        element.hidden = false;
      }
    };
    follow();
    /*
     * A pane marked sized after the handle first measured (each element's effects run in
     * its own portal, in any order) is measured then: a separator always says where it is
     * (WCAG 4.1.2). So is one the page gives another size or other limits, which changes
     * what the handle can move.
     */
    const shown = new MutationObserver(() => {
      follow();
      update();
    });
    shown.observe(split, {
      attributes: true,
      subtree: true,
      attributeFilter: [
        "hidden",
        "data-sized",
        "data-float",
        "size",
        "min",
        "max",
      ],
    });

    const gestures = handleGestures(
      () => element,
      () => actions.current!,
    );
    const listeners: [string, (event: Event) => void][] = [
      ["pointerover", () => gestures.reach()],
      ["pointerdown", (event) => gestures.down(event as PointerEvent)],
      ["pointermove", (event) => gestures.move(event as PointerEvent)],
      ["pointerup", (event) => gestures.up(event as PointerEvent)],
      ["pointercancel", (event) => gestures.up(event as PointerEvent)],
      ["click", (event) => gestures.click(event as MouseEvent)],
      ["keydown", (event) => gestures.key(event as KeyboardEvent)],
    ];
    for (const [type, listener] of listeners)
      element.addEventListener(type, listener);
    return () => {
      for (const [type, listener] of listeners)
        element.removeEventListener(type, listener);
      gestures.dispose();
      observer?.disconnect();
      shown.disconnect();
      unsubscribe();
    };
  }, [element]);

  return <Tip label={label} />;
}

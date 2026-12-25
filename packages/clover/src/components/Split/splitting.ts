/*
 * The Split's logic, apart from React: lengths, the sizes remembered, the panes beside a
 * handle and the limits between them, a click's steps, the keys, and a press that is a
 * click or a drag, which may shut a pane (`shutting.ts`, loaded on demand).
 * `SplitHandle` and `<clover-split-handle>` both run it, so the two behave as one.
 */

import type { SplitFloat } from "./floats";
import type { Shutter } from "./shutting";

/** A pane's `float` as a prop or an attribute gives it. */
export function floatOf(value: unknown): SplitFloat | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value === "boolean" || typeof value === "number") return value;
  const text = String(value).trim().toLowerCase();
  if (text === "" || text === "true" || text === "auto") return true;
  if (text === "false" || text === "never") return false;
  if (text === "always") return "always";
  return /^\d+(\.\d+)?$/.test(text) ? Number(text) : text;
}

/** A length: pixels as a number, or a CSS length in `px`, `rem` or `%` of the split. */
export type SplitLength = number | string;

/** What a pane asks for: its width to start with, and its limits. */
export interface PaneSpec {
  min?: SplitLength;
  max?: SplitLength;
  size?: SplitLength;
}

/** How far an arrow key moves the handle; four times that with Shift. */
const KEY_STEP_REM = 1;

/**
 * Dragged under this share of its narrowest, a pane shuts, where its toggle can open it
 * again: half, as the desktop's split views have it, so a drag rests at the narrowest
 * first and shuts only when taken on past it.
 */
export const SHUT_SHARE = 0.5;

/** How far a press may wander, in pixels, and still be a click: a finger wanders more. */
const CLICK_SLOP_PX = 4;
const TAP_SLOP_PX = 8;

/**
 * How long after a click, and how near it (in slops), a second press is taken for the
 * other half of a double click.
 */
const DOUBLE_CLICK_MS = 500;
const DOUBLE_CLICK_SLOPS = 4;

/** What a double click's second half sends, from the press to the click. */
const PRESS_EVENTS = [
  "pointerdown",
  "mousedown",
  "pointerup",
  "mouseup",
  "click",
  "dblclick",
];

export const rootFontSize = () =>
  typeof document === "undefined"
    ? 16
    : parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;

/** A length in pixels, against the split's own width for `%`. */
export function toPixels(
  length: SplitLength | undefined,
  across: number,
): number | undefined {
  if (length === undefined) return undefined;
  if (typeof length === "number") return length;
  const value = parseFloat(length);
  if (Number.isNaN(value)) return undefined;
  if (length.endsWith("rem")) return value * rootFontSize();
  if (length.endsWith("%")) return (value / 100) * across;
  return value;
}

/** A length as CSS: a number is pixels. */
export const cssLength = (length: SplitLength | undefined) =>
  typeof length === "number" ? `${length}px` : length;

/**
 * A size that is a length of its own, never a share of the Split: the width a pane takes
 * as it floats over the others (`--clover-split-over`).
 */
export const ownLength = (size: SplitLength | undefined) =>
  typeof size === "string" && size.trim().endsWith("%")
    ? undefined
    : cssLength(size);

/** No size remembered: one object, so a Split that reads it again is not drawn again. */
export const NO_SIZES: Record<string, number> = {};

/** The sizes remembered under a key, by pane. */
export const readSizes = (storageKey?: string) => {
  try {
    const stored = storageKey && JSON.parse(localStorage.getItem(storageKey)!);
    if (typeof stored === "object" && Object.keys(stored).length)
      return stored as typeof NO_SIZES;
  } catch {
    // No storage here (a server, a private window), or nothing under the key to read.
  }
  return NO_SIZES;
};

/** Remember the sizes under a key, for the same layout next time. */
export const writeSizes = (
  storageKey: string | undefined,
  sizes: Record<string, number>,
) => {
  if (!storageKey) return;
  try {
    localStorage.setItem(storageKey, JSON.stringify(sizes));
  } catch {
    // Storage refused (a private window): the size holds for this visit only.
  }
};

/** A split's panes, its own children marked as panes, in order. */
export const paneElements = (split: HTMLElement | null | undefined) =>
  split
    ? (Array.from(split.children).filter((node) =>
        node.classList.contains("clover-split-pane"),
      ) as HTMLElement[])
    : [];

/** The panes either side of a handle, and which of them it sizes. */
export function neighbors(handle: HTMLElement) {
  const sibling = (step: "previousElementSibling" | "nextElementSibling") => {
    let node = handle[step];
    while (node && !node.classList.contains("clover-split-pane")) {
      node = node[step];
    }
    return node as HTMLElement | null;
  };
  const before = sibling("previousElementSibling");
  const after = sibling("nextElementSibling");
  const sized = after?.hasAttribute("data-sized")
    ? after
    : before?.hasAttribute("data-sized")
      ? before
      : null;
  const other = sized === after ? before : after;
  return { sized, other };
}

/**
 * Whether a handle has nothing to size: a pane beside it hidden (a panel shut), or lying
 * over the others (`data-float="over"`). It goes with it, as a bar that sizes nothing is
 * no stop for the keyboard.
 */
export function shutBeside(handle: HTMLElement) {
  const { sized, other } = neighbors(handle);
  return [sized, other].some(
    (pane) => pane && (pane.hidden || pane.dataset.float === "over"),
  );
}

/**
 * A pane's toggle, the button whose `aria-controls` names it: where focus on the pane's
 * handle goes as a drag shuts the pane, as the handle goes with it.
 */
export const toggleOf = (pane: HTMLElement) =>
  pane.id
    ? pane.ownerDocument.querySelector<HTMLElement>(
        `button[aria-controls~="${pane.id.replace(/["\\]/g, "\\$&")}"]`,
      )
    : null;

/** The pane a handle sizes, and its limits in pixels. */
export interface Limits {
  sized: HTMLElement;
  /** The pane's key, its size remembered under it. */
  key: string;
  min: number;
  max: number;
  /** Whether the sized pane is after the bar (to its right, or its left in RTL). */
  after: boolean;
  /** The pane across the bar, which takes the room the sized pane gives up. */
  other?: HTMLElement | null;
}

/** The sized pane's limits, in pixels, given the room the split has. */
export function limitsOf(
  handle: HTMLElement,
  container: HTMLElement,
  specs: Record<string, PaneSpec>,
): Limits | null {
  const { sized, other } = neighbors(handle);
  if (!sized) return null;
  const across = container.clientWidth;
  const key = sized.dataset.splitKey ?? "";
  const spec = specs[key] ?? {};
  const otherSpec = specs[other?.dataset.splitKey ?? ""] ?? {};
  const min = toPixels(spec.min, across) ?? 0;
  /*
   * The room is what the two panes either side share, less the other's minimum. The
   * split's other panes and bars keep theirs: past that, the layout would squeeze them,
   * and the pane would never reach the width it was given.
   */
  const shared =
    sized.getBoundingClientRect().width +
    (other?.getBoundingClientRect().width ?? 0);
  const room = shared - (toPixels(otherSpec.min, across) ?? 0);
  const max = Math.max(min, Math.min(toPixels(spec.max, across) ?? room, room));
  const after =
    sized.getBoundingClientRect().left >=
    handle.getBoundingClientRect().left - 1;
  return { sized, key, min, max, after, other };
}

/**
 * Whether a handle has nothing to move: no sized pane beside it, or one with no room to
 * give or take (its narrowest is its widest). It is then not shown, its place in the row
 * kept, so the panes never shift as it comes and goes (`data-still`, `Split.css`).
 */
export const isStill = (found: Limits | null) =>
  !found || found.max - found.min < 1;

/**
 * A click's step: on to the next of the pane's narrowest, own and widest sizes. From the
 * width it was given (the reader's, or its own), not the one it has: a narrow layout may
 * squeeze it below either, and measured, it would be given the same width again and never
 * move on. `own` is true where the step is to its own size, which forgets the reader's.
 */
export function nextStop(
  found: Limits,
  own: number | undefined,
  given: number | undefined,
): { to: number; own: boolean } {
  const stops =
    own !== undefined && own > found.min + 1 && own < found.max - 1
      ? [found.min, own, found.max]
      : [found.min, found.max];
  const now = given ?? own ?? found.sized.getBoundingClientRect().width;
  const to = stops.find((stop) => stop > now + 1) ?? stops[0];
  return { to, own: own !== undefined && Math.abs(to - own) <= 1 };
}

/** Where a key moves the sized pane to, or `undefined` for a key the handle leaves alone. */
export function keyTarget(
  event: { key: string; shiftKey: boolean },
  found: Limits,
): number | undefined {
  const now = found.sized.getBoundingClientRect().width;
  const by = KEY_STEP_REM * rootFontSize() * (event.shiftKey ? 4 : 1);
  // Toward the sized pane shrinks it: which arrow that is depends on its side.
  const grow = found.after ? "ArrowLeft" : "ArrowRight";
  const shrink = found.after ? "ArrowRight" : "ArrowLeft";
  if (event.key === grow) return now + by;
  if (event.key === shrink) return now - by;
  if (event.key === "Home") return found.min;
  if (event.key === "End") return found.max;
  return undefined;
}

/**
 * Whether the width a drag asks of a pane shuts it: under half its narrowest, or, where
 * it has none, none at all.
 */
export const shutsAt = (found: Limits, want: number) =>
  want < found.min * SHUT_SHARE || want <= 0;

/** What a handle does with what the reader does to it. */
export interface HandleActions {
  limits(): Limits | null;
  resize(px: number): void;
  /** A click's step (`nextStop`). */
  step(): void;
  /** The width the pane has been given by its handle, or `undefined` for its own size. */
  given(found: Limits): number | undefined;
  /** Gives the pane a width again, or its own size for `undefined`. */
  give(found: Limits, size: number | undefined): void;
  /** Whether a toggle can open the pane again, so a drag on past its narrowest shuts it. */
  shuts(found: Limits): boolean;
  /** Shuts the pane as its toggle shuts it: `false`, and nothing done, where it has none. */
  shut(found: Limits): boolean;
}

/*
 * What slides a pane on past its narrowest and shuts it (`shutting.ts`), loaded once for
 * the page as the pointer comes to a handle whose pane can shut, or presses it: no page
 * loads it before a drag could use it.
 */
let shutCode: Promise<typeof import("./shutting")> | undefined;
let shutModule: typeof import("./shutting") | undefined;
export const loadShutting = () =>
  (shutCode ??= import("./shutting").then((module) => (shutModule = module)));

/** How long after a press its pane's toggling is the press's: a render or two. */
const PRESSED_MS = 1000;

/** A Split's `animatePanes`, as a prop or its attribute gives it: on unless `false`. */
export const animatesPanes = (value: unknown) => value !== false;

/**
 * A Split's watch over its panes beside one another: toggled open or shut (its `hidden`
 * taken off or put on, by a template's toggle or the page's), a pane slides in or out as
 * a drag on past its narrowest slides it (`slideToggled`, `shutting.ts`), while
 * `animates()` says so. Toggled is pressed: a press on a control naming the pane
 * (`aria-controls`) or inside it (its close button) just before. A pane a layout shows
 * or hides by itself (Document's thumbnails as a Manifest loads) shows and hides at once,
 * and never loads the slide's code. That code loads as a pointer or focus comes to such
 * a control; until it has, a pane shows and hides at once, as it does where the page
 * asks for less motion. A pane still sliding out as the layout narrows and floats it
 * over the others (`data-float`) is out of sight at once: kept in the layout, and
 * `inert`, it lay over the page, and opened there it could not take focus (WCAG 2.4.3).
 * `Split` and `<clover-split>` both run it.
 */
export function watchToggles(
  split: HTMLElement,
  animates: () => boolean,
): () => void {
  const load = () => void loadShutting().catch(() => undefined);
  const isPane = (node: Node): node is HTMLElement =>
    node.parentElement === split &&
    (node as HTMLElement).classList.contains("clover-split-pane");
  // When each pane was last pressed for: a press shows or hides its pane within this.
  const pressed = new WeakMap<HTMLElement, number>();
  const watch = new MutationObserver((records) => {
    if (!animates()) return;
    const panes = new Set<HTMLElement>();
    for (const { target, attributeName } of records) {
      if (!isPane(target)) continue;
      // Over the others now: a slide it was on beside them ends at once.
      if (target.dataset.float === "over") shutModule?.slideToggled(target);
      else if (attributeName === "hidden") panes.add(target);
    }
    for (const pane of panes) {
      const at = pressed.get(pane);
      if (at === undefined || performance.now() - at >= PRESSED_MS) continue;
      if (shutModule) shutModule.slideToggled(pane);
      // Missed, its code comes now for the next time.
      else load();
    }
    // What the slide set on its pane (its `hidden`, read through) is its own.
    watch.takeRecords();
  });
  watch.observe(split, {
    attributes: true,
    subtree: true,
    attributeFilter: ["hidden", "data-float"],
  });
  // The panes an event is for: named by the control it is in (`aria-controls`), or
  // holding it (a close button).
  const panesFor = (event: Event) => {
    const target = event.target as Element;
    const named =
      target
        .closest?.("[aria-controls]")
        ?.getAttribute("aria-controls")
        ?.split(/\s+/) ?? [];
    return paneElements(split).filter(
      (pane) => (pane.id && named.includes(pane.id)) || pane.contains(target),
    );
  };
  const reach = (event: Event) => {
    if (!shutCode && animates() && panesFor(event).length) load();
  };
  // Enter and Space on a button press it too.
  const press = (event: Event) => {
    for (const pane of panesFor(event)) pressed.set(pane, performance.now());
  };
  const page = split.ownerDocument;
  page.addEventListener("pointerover", reach, true);
  page.addEventListener("focusin", reach, true);
  page.addEventListener("click", press, true);
  return () => {
    watch.disconnect();
    page.removeEventListener("pointerover", reach, true);
    page.removeEventListener("focusin", reach, true);
    page.removeEventListener("click", press, true);
  };
}

/** What a handle reads of a pointer's event: React's or the browser's. */
interface PressEvent {
  type: string;
  button: number;
  clientX: number;
  clientY: number;
  pointerId: number;
  pointerType: string;
  /** When it came, for how fast a drag goes. */
  timeStamp: number;
  defaultPrevented: boolean;
  preventDefault(): void;
  target: EventTarget | null;
  currentTarget: EventTarget | null;
}

/**
 * The popover hangs over the next pane and takes the pointer (WCAG 1.4.13): a press on
 * it, reaching for what it covers, neither steps nor drags the bar.
 */
function onTip(event: {
  target: EventTarget | null;
  currentTarget: EventTarget | null;
}) {
  const tip = (event.target as Element | null)?.closest?.(".clover-tip");
  return Boolean(tip && (event.currentTarget as Element | null)?.contains(tip));
}

/** What a handle answers: a pointer's press, move and release, a click, a key. */
export interface HandleGestures {
  /** The pointer come to the handle: where its pane can shut, that code starts to load. */
  reach(): void;
  down(event: PressEvent): void;
  move(event: PressEvent): void;
  /** The press let go, or lost. */
  up(event: PressEvent): void;
  click(
    event: Pick<PressEvent, "defaultPrevented" | "target" | "currentTarget">,
  ): void;
  key(event: {
    key: string;
    shiftKey: boolean;
    defaultPrevented: boolean;
    preventDefault(): void;
  }): void;
  /** Let go of what it holds, as the handle goes. */
  dispose(): void;
}

/** A press on a handle, under way. */
interface Press {
  found: Limits;
  /** Where it began. */
  x: number;
  /** The pane's width then, and the width its handle had given it. */
  from: number;
  given: number | undefined;
  slop: number;
  /** Whether it is a drag. */
  moved: boolean;
  /** Whether a toggle can open the pane again, so a drag on past its narrowest shuts it. */
  shuts: boolean;
  /** How far past its narrowest it is dragged, slid out past the Split's edge (`slide`). */
  past: number;
  /**
   * How far it slides to be out of sight: its narrowest, and the bar or what hangs over
   * its edge onto the bar, whichever reaches further (`shutting.ts`); 0 until it slides.
   */
  travel: number;
  /** The last widths it asked for, and when, for how fast it narrows the pane. */
  asked: [number, number][];
}

/**
 * A handle's presses, clicks and keys. A press turns into a drag past its slop, and the
 * click that ends a drag does not step; a click steps, and holds off the second half of a
 * double click; the keys move it. Dragged on past its narrowest, a pane its toggle can
 * open again slides out past the Split's edge and shuts, or springs back (`shutting.ts`,
 * whose code loads as the pointer comes to the handle; until it has, the pane holds at
 * its narrowest). Its state is closed over, not kept on an object, so what every page
 * with a Split loads stays as small as it was inside `SplitHandle`.
 */
export function handleGestures(
  bar: () => HTMLElement | null,
  actions: () => HandleActions,
): HandleGestures {
  let press: Press | null = null;
  /** Whether the last press was a drag, so the click that ends it does not step too. */
  let dragged = false;
  /** Where the last press that stayed put was let go: a click by a pointer. */
  let clicked: { x: number; y: number; reach: number } | null = null;
  let guard: (() => void) | null = null;
  /** What shuts its pane, dragged on past its narrowest, once that code has come. */
  let shutter: Shutter | undefined;
  const shutting = () => (shutter ??= shutModule?.shutter(bar, actions));
  /** Whether a toggle can open the pane again: its code then starts to load. */
  const shuts = (found: Limits) => {
    const can = actions().shuts(found);
    if (can) void loadShutting();
    return can;
  };

  /*
   * A click's step moves the bar out from under the pointer, so the second click of a
   * double click (a habit with split views, and a slip of an unsteady hand) would land on
   * what the step uncovered: a thumbnail, a link, the Canvas. Until a double click's time
   * has passed, or the pointer has moved away, a press near where the bar was goes
   * nowhere. On the bar itself, it is a click of its own.
   */
  const holdOff = (at: { x: number; y: number; reach: number }) => {
    guard?.();
    const handle = bar();
    const win = handle?.ownerDocument.defaultView;
    if (!handle || !win) return;
    const far = (event: Event) =>
      Math.hypot(
        (event as MouseEvent).clientX - at.x,
        (event as MouseEvent).clientY - at.y,
      ) > at.reach;
    const stop = () => {
      PRESS_EVENTS.forEach((type) =>
        win.removeEventListener(type, swallow, true),
      );
      win.removeEventListener("pointermove", away, true);
      clearTimeout(timer);
      guard = null;
    };
    const swallow = (event: Event) => {
      if (handle.contains(event.target as Node)) return;
      if (event.type === "pointerdown" && far(event)) return stop();
      event.preventDefault();
      event.stopPropagation();
    };
    const away = (event: Event) => far(event) && stop();
    PRESS_EVENTS.forEach((type) => win.addEventListener(type, swallow, true));
    win.addEventListener("pointermove", away, true);
    const timer = setTimeout(stop, DOUBLE_CLICK_MS);
    guard = stop;
  };

  return {
    reach() {
      const found = !shutCode && actions().limits();
      if (found) shuts(found);
    },
    down(event) {
      dragged = false;
      clicked = null;
      if (event.defaultPrevented || event.button !== 0 || onTip(event)) return;
      // A pane on its way out is the drag's still; one springing back is put back at once.
      if (shutter?.leaving()) return event.preventDefault();
      shutter?.settle();
      const found = actions().limits();
      if (!found) return;
      event.preventDefault();
      const from = found.sized.getBoundingClientRect().width;
      const handle = event.currentTarget as HTMLElement;
      press = {
        found,
        x: event.clientX,
        from,
        given: actions().given(found),
        slop: event.pointerType === "touch" ? TAP_SLOP_PX : CLICK_SLOP_PX,
        moved: false,
        shuts: shuts(found),
        past: 0,
        travel: 0,
        asked: [[event.timeStamp, from]],
      };
      handle.dataset.dragging = "";
      handle.setPointerCapture?.(event.pointerId);
    },
    move(event) {
      const held = press;
      if (!held) return;
      const moved = event.clientX - held.x;
      // Within the slop it is still a click. Past it, a drag to the end: the bar follows
      // the pointer from where it was taken, toward the pane to narrow it.
      if (!held.moved && Math.abs(moved) < held.slop) return;
      held.moved = true;
      const { found } = held;
      const want = held.from + (found.after ? -moved : moved);
      held.asked = [...held.asked.slice(-4), [event.timeStamp, want]];
      /*
       * On past its narrowest, a pane its toggle can open again goes on with the pointer,
       * out past the Split's edge, and past half its narrowest goes the rest of the way
       * and shuts, the press then over. One with no toggle stays at its narrowest, as one
       * does while the code that slides it is on its way.
       */
      if (held.shuts && want < found.min) {
        const shut = shutting();
        if (!shut) return actions().resize(found.min);
        if (shut.drag(held, want, event.timeStamp)) {
          press = null;
          dragged = true;
        }
        return;
      }
      if (held.past) shutter?.back(held);
      actions().resize(want);
    },
    up(event) {
      const held = press;
      // A press its pane's shutting ended stays a drag, whatever comes after.
      dragged = held ? held.moved : dragged;
      clicked =
        held && !held.moved && event.type === "pointerup"
          ? {
              x: event.clientX,
              y: event.clientY,
              reach: held.slop * DOUBLE_CLICK_SLOPS,
            }
          : null;
      press = null;
      delete (event.currentTarget as HTMLElement).dataset.dragging;
      // Let go past its narrowest, a pane flicked toward its edge shuts; else it springs back.
      if (held?.past) shutter?.release(held, event.timeStamp);
    },
    click(event) {
      const drag = dragged;
      const at = clicked;
      dragged = false;
      clicked = null;
      if (event.defaultPrevented || drag || onTip(event)) return;
      actions().step();
      if (at) holdOff(at);
    },
    key(event) {
      if (event.defaultPrevented || shutter?.leaving()) return;
      const found = actions().limits();
      if (!found) return;
      const to = keyTarget(event, found);
      if (to === undefined) return;
      shutter?.settle();
      actions().resize(to);
      event.preventDefault();
    },
    dispose() {
      guard?.();
      shutter?.settle();
    },
  };
}

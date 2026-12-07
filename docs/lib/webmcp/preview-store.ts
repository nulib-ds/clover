import type { PreviewPlan } from "docs/lib/compose/preview";

/**
 * Where an agent's preview is drawn (AGENTS.md, "Agent tools (WebMCP)"), shared by the
 * tool, which shows it (`run.ts`), and the page's example frames, which draw it
 * (`usePreviewHost`). Every example frame on a page is a host; the first on the page
 * draws the preview in place of its own example until the reader brings that back, or
 * leaves the page. Plain, with no React, so the tool's chunk and the page's frames share
 * the one store.
 *
 * The tool answers once the frame has drawn the preview, its resources loaded
 * (`showPreview`'s promise, which the frame settles, `previewDrawn`), so what an agent
 * looks at next is what it was told of, as Chrome advises for a tool that changes the
 * page; a preview slow to load answers as loading, past `DRAWN_WAIT`.
 */

export interface Shown {
  plan: PreviewPlan;
  /** The host drawing it. */
  host: symbol;
  /** Brought into view as it is drawn: the agent asked, for the reader. */
  reveal: boolean;
  /** Each preview's own, so a new one is drawn afresh. */
  id: number;
}

export interface PreviewState {
  shown: Shown | null;
  /** What a screen reader hears of it (WCAG 4.1.3), in the page's status region. */
  announcement: string;
}

interface Host {
  element: () => Element | null;
  route: string;
}

/**
 * How a preview stood as its tool answered: drawn, its resources loaded; unread, drawn
 * but for a resource that could not be loaded, which the preview says; failed, its
 * layout throwing as it was drawn; still loading, past the wait; or gone, put away or
 * replaced before it was drawn.
 */
export type Drawn = "drawn" | "unread" | "failed" | "loading" | "gone";

/** How long a preview is waited for, in milliseconds, before its tool answers without it. */
export const DRAWN_WAIT = 4000;

const hosts = new Map<symbol, Host>();
const listeners = new Set<() => void>();
/** The previews shown and not yet drawn, each with what settles its tool's answer. */
const waiting = new Map<number, (how: Drawn) => void>();
let state: PreviewState = { shown: null, announcement: "" };
let count = 0;

const settle = (id: number, how: Drawn) => {
  const answer = waiting.get(id);
  waiting.delete(id);
  answer?.(how);
};

/** The preview shown before, if it is not drawn yet, is gone: its tool hears so. */
const supersede = () => {
  if (state.shown) settle(state.shown.id, "gone");
};

const emit = (next: PreviewState) => {
  state = next;
  for (const listener of listeners) listener();
};

export const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const snapshot = () => state;

/** An example frame, on the page at `route`, until it goes. */
export function registerHost(
  key: symbol,
  element: () => Element | null,
  route: string,
) {
  hosts.set(key, { element, route });
  return () => {
    hosts.delete(key);
    // Its page gone, its preview goes with it, unannounced.
    if (state.shown?.host !== key) return;
    supersede();
    emit({ shown: null, announcement: "" });
  };
}

/**
 * Whether the page shows an element: never one in a part the page hides, as Get started
 * hides the setups not chosen (`display: none`), where a preview drawn would be announced
 * and never seen (WCAG 4.1.3). `checkVisibility` where the browser has it; else, as in
 * jsdom, no ancestor of it set to `display: none`.
 */
function isShown(element: Element) {
  if (typeof element.checkVisibility === "function")
    return element.checkVisibility();
  for (let at: Element | null = element; at; at = at.parentElement)
    if (getComputedStyle(at).display === "none") return false;
  return true;
}

const HEADINGS = "h1, h2, h3, h4, h5, h6, [role='heading']";

/**
 * The level a preview's titles take in its frame: one under the heading the frame sits
 * under, as the docs' demos take theirs (AGENTS.md: 3 under an `h2`, 4 under an `h3`), so
 * the page's outline stays true (WCAG 1.3.1); a level under the page's title where none
 * comes before it. Only the headings the page shows count, in its `main`.
 */
export function levelUnder(element: Element) {
  const scope = element.closest("main") ?? element.ownerDocument;
  const before = [...scope.querySelectorAll(HEADINGS)].filter(
    (heading) =>
      !element.contains(heading) &&
      heading.compareDocumentPosition(element) &
        Node.DOCUMENT_POSITION_FOLLOWING &&
      isShown(heading),
  );
  const under = before.at(-1);
  if (!under) return 2;
  const level = Number(
    under.getAttribute("aria-level") ?? under.localName.slice(1),
  );
  return Number.isInteger(level) && level > 0 ? level + 1 : 2;
}

/**
 * The first example frame the page shows, by its place in it: where a preview is drawn,
 * and the level its titles take there.
 */
export function firstHost() {
  const placed = [...hosts]
    .map(([key, host]) => ({ key, route: host.route, element: host.element() }))
    .filter(
      (host): host is { key: symbol; route: string; element: Element } =>
        host.element?.isConnected === true && isShown(host.element),
    );
  placed.sort((a, b) =>
    a.element.compareDocumentPosition(b.element) &
    Node.DOCUMENT_POSITION_FOLLOWING
      ? -1
      : 1,
  );
  const first = placed[0];
  return first && { ...first, level: levelUnder(first.element) };
}

/**
 * A preview, drawn by the host: how it stood once drawn, or `wait` milliseconds on.
 */
export function showPreview(
  plan: PreviewPlan,
  host: symbol,
  reveal = false,
  wait = DRAWN_WAIT,
): Promise<Drawn> {
  supersede();
  const id = ++count;
  const drawn = new Promise<Drawn>((resolve) => {
    const timer = setTimeout(() => settle(id, "loading"), wait);
    waiting.set(id, (how) => {
      clearTimeout(timer);
      resolve(how);
    });
  });
  emit({
    shown: { plan, host, reveal, id },
    announcement: `Your agent's preview, ${plan.shows}, is in the page's first example.`,
  });
  return drawn;
}

/** The frame has drawn a preview, by its id, or failed to: its tool answers. */
export function previewDrawn(
  id: number,
  how: "drawn" | "unread" | "failed" = "drawn",
) {
  settle(id, how);
}

/** The page's own example back. */
export function closePreview() {
  if (!state.shown) return;
  supersede();
  emit({ shown: null, announcement: "The page's own example is back." });
}

/*
 * What `inert` does, for a browser that has none of its own (`lib/standIns.ts`): Tab passes by
 * whatever is in an element that has the attribute, focus is refused there, and assistive
 * technology is told of none of it. It goes by the attribute alone, whoever writes it: a
 * drawer, a template's lightbox, a view that fills the window, the page itself. The
 * `tabindex` of each stop and the element's `aria-hidden` are as the page wrote them again
 * once the attribute goes.
 */

const isInert = (node: Node | EventTarget | null) =>
  Boolean((node as Element | null)?.closest?.("[inert]"));

/** The attributes written here, each with what it is written on for as long as it says. */
const WRITTEN = {
  tabindex: isInert,
  "aria-hidden": (element: Element) => element.hasAttribute("inert"),
};
type Name = keyof typeof WRITTEN;

/** What the page has in place of what is written here: null where it has nothing. */
const pages: Record<Name, Map<Element, string | null>> = {
  tabindex: new Map(),
  "aria-hidden": new Map(),
};

const write = (element: Element, name: Name, value: string) => {
  if (!pages[name].has(element))
    pages[name].set(element, element.getAttribute(name));
  element.setAttribute(name, value);
};

/**
 * Whether Tab stops on it, or in the shadow tree it holds, which it takes out of Tab's way
 * with it: Firefox stops on a box that scrolls too, unless it says not to.
 */
const isStop = (element: Element) =>
  element.shadowRoot ||
  (element as HTMLElement).tabIndex >= 0 ||
  (!element.hasAttribute("tabindex") &&
    (element.matches("audio[controls], video[controls]") ||
      ((element.scrollHeight > element.clientHeight ||
        element.scrollWidth > element.clientWidth) &&
        /auto|scroll/.test(getComputedStyle(element).overflow))));

let observer: MutationObserver | undefined;

/** What the page changed: what it wrote is kept for it, and what is inert is seen to. */
function heed(records: MutationRecord[]) {
  // A list's one stop may have moved on while it was out of the way, say.
  for (const { target, attributeName } of records) {
    const page = pages[attributeName as Name];
    if (page?.has(target as Element))
      page.set(
        target as Element,
        (target as Element).getAttribute(attributeName!),
      );
  }
  if (
    records.some(
      ({ target, attributeName, addedNodes }) =>
        attributeName === "inert" ||
        isInert(target) ||
        Array.from(addedNodes).some(
          (node) =>
            isInert(node) || (node as Element).querySelector?.("[inert]"),
        ),
    )
  )
    settle();
}

/** The page as its `inert` elements now have it. */
function settle() {
  for (const name of Object.keys(pages) as Name[])
    for (const [element, value] of pages[name]) {
      if (element.isConnected && WRITTEN[name](element)) continue;
      pages[name].delete(element);
      if (value === null) element.removeAttribute(name);
      else element.setAttribute(name, value);
    }
  for (const part of document.querySelectorAll("[inert]")) {
    write(part, "aria-hidden", "true");
    for (const element of [part, ...part.querySelectorAll("*")])
      if (isStop(element)) write(element, "tabindex", "-1");
  }
  // What this wrote is no change of the page's.
  observer!.takeRecords();
  // Focus on what has gone out of reach is let go by the next frame, as a browser lets it.
  requestAnimationFrame(() => {
    if (isInert(document.activeElement))
      (document.activeElement as HTMLElement).blur();
  });
}

/** Focus that comes there all the same (from a script, or to a stop not known) goes back. */
const refuse = (event: FocusEvent) => {
  const { target, relatedTarget: from } = event;
  if (!isInert(target)) return;
  // Nothing there is told that it has focus, as nothing would be.
  event.stopPropagation();
  heed(observer!.takeRecords());
  // Never a stop again, so Tab goes on past it the next time (WCAG 2.1.2).
  write(target as Element, "tabindex", "-1");
  observer!.takeRecords();
  if (from && !isInert(from))
    (from as HTMLElement).focus({ preventScroll: true });
  else (target as HTMLElement).blur();
};

export function standIn() {
  if (observer) return;
  observer = new MutationObserver(heed);
  observer.observe(document, {
    subtree: true,
    childList: true,
    attributeFilter: ["inert", ...Object.keys(pages)],
  });
  document.addEventListener("focusin", refuse, true);
  // What was put out of reach while this loaded.
  settle();
}

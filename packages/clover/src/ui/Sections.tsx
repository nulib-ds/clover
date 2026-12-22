import React, { useEffect, useRef, useState } from "react";
import { Caret } from "./Caret";
import { useUniqueId } from "./useUniqueId";

import { titleTag } from "./heading";
import { Tip } from "./Tip";
import { useContainerName } from "../i18n/useContainerName";
import { useScrollTrack } from "./useScrollTrack";
import { useCloverTranslation } from "../i18n/useCloverTranslation";
import { Chevron } from "./Chevron";
import { noTabStop } from "./noTabStop";
import { languageProps } from "../i18n/direction";
import { useLandmarkLabelledBy } from "../i18n/rootName";
import { useIsomorphicLayoutEffect } from "../hooks/useIsomorphicLayoutEffect";
import {
  SectionActionsContext,
  SectionOpenedContext,
  SectionShownContext,
} from "./sectionContext";

/** One section: what its button says, and what its panel shows. */
export interface SectionSpec {
  value: string;
  label: React.ReactNode;
  content: React.ReactNode;
  /**
   * Controls of its own beside its heading in an accordion, shown whether it is open or
   * not (About's languages, which the whole Root reads in); over its content in tabs.
   */
  actions?: React.ReactNode;
}

/** How the sections are laid out. */
export type SectionsLayout = "tabs" | "accordion";

export interface SectionsProps {
  items: SectionSpec[];
  layout?: SectionsLayout;
  /** The section open, the host's (the Panel's). One always is: a value naming none opens the first. */
  value: string | null;
  /** Called with a section as it opens. */
  onValueChange?: (value: string) => void;
  /** The tab list's accessible name (`tabs`). */
  label?: string;
  /** The language of `label`, where it is not the page's. */
  labelLang?: string;
  /**
   * The heading level each button sits in (`accordion`). Default 3. Past 6 it sits in no
   * heading (`ui/heading.ts`); its panel is named by the button either way.
   */
  headingLevel?: number;
}

/**
 * Sections, laid out as tabs or as an accordion from the same parts: a button and a panel
 * each, the same state (the one section open), and the same mounting (a panel's content
 * mounts when it first opens, and stays). The layouts differ only where the patterns do:
 *
 * - `tabs`: the buttons gather in a `tablist` as `tab`s; one is always open, and the
 *   arrow keys (Home, End) move and select, with one tab stop (WAI-ARIA tabs). They keep
 *   to one row, which scrolls sideways where they do not fit, fades at an end while tabs
 *   lie past it, and shows an arrow there to page it.
 * - `accordion`: each button sits in a heading above its panel, `aria-expanded`; opening
 *   one closes the others. One is always open, as a tab is, so the open one cannot be
 *   closed: its button is `aria-disabled`, its chevron up, in the accent. The arrow keys move
 *   between headings without opening them, and each button is its own tab stop
 *   (WAI-ARIA accordion).
 *
 * In a box that holds them to a height of its own and scrolls them (a template's pane, a
 * page's own box), the sections keep to the room it shows (`data-fit`, measured,
 * `--clover-sections-room`), and the open one's panel scrolls in a box of its own: under
 * the tab row, or between the headings before it and after it, as an editor's sidebar
 * does. So every heading stays in sight and nothing passes under one: whatever is behind
 * the sections, the page's own ground, shows through them everywhere (Mat, 2026-12-12).
 * Where that room would leave the open panel less than two lines of its text, on a short
 * screen, and where only the page holds them, they run on in what holds them instead, as
 * any content does. An open box that scrolls is a tab stop of its own, as a tab panel
 * always is, so the keyboard can scroll it (WCAG 2.1.1). A heading's label wraps, so each
 * is measured, its height (`--clover-sections-own`) the room its section's own controls
 * take beside it.
 *
 * So switching layout keeps what is open, and the stylesheet keys on `data-layout`.
 */
export function Sections({
  items,
  layout = "tabs",
  value,
  onValueChange,
  label,
  labelLang,
  headingLevel = 3,
}: SectionsProps) {
  const id = useUniqueId();
  const name = useContainerName(label ?? "", labelLang, label === undefined);
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);
  const tabs = layout === "tabs";
  const { t, langOf } = useCloverTranslation();
  /*
   * The tabs keep to one row, which scrolls sideways when they do not fit: by touch,
   * wheel or a mouse's drag, and to whichever tab takes focus. Its arrows page it.
   */
  const track = useScrollTrack({ dragFree: true, itemCount: items.length });

  // Open: the host's value; the first when that names none.
  const open = items.some((item) => item.value === value)
    ? value
    : (items[0]?.value ?? null);
  // Its place, which each effect and handler of this render reads.
  const at = items.findIndex((item) => item.value === open);
  // Every section opened so far: its content stays mounted once it has been shown.
  const mounted = useRef(new Set<string>());
  if (open) mounted.current.add(open);

  // How often each box has been opened by a press, for its content (`useSectionOpened`).
  const [opened, setOpened] = useState<{ value: string | null; count: number }>(
    { value: null, count: 0 },
  );

  const list = useRef<HTMLDivElement>(null);
  const values = items.map((item) => item.value).join("\n");
  /*
   * A section that goes while focus is in it (the Transcript's, as the view changes to a
   * Canvas without captions) would drop focus to the page. Whether focus is in here is
   * read as each render begins, while the old sections are still there; if it was, and
   * has fallen to the page, it goes to the open section's button (WCAG 2.4.3).
   */
  const hadFocus = useRef(false);
  hadFocus.current = Boolean(
    list.current?.contains(list.current.ownerDocument.activeElement),
  );
  useEffect(() => {
    const root = list.current;
    if (!root || !hadFocus.current) return;
    const { activeElement, body } = root.ownerDocument;
    if (activeElement && activeElement !== body) return;
    const index = at;
    buttons.current[index]?.focus();
    // Only as the sections change: a new open one keeps focus where it is.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values]);

  /*
   * The room the sections keep to, and the headings, measured. One observer measures
   * what stays over the open panel (each heading, or the tab row) and the box that holds
   * the sections, again whenever one changes size (a label rewrapping as the panel
   * narrows, text spaced or a font arriving, the pane resized), and writes what it finds
   * to the elements, not to state, so measuring never renders the sections again. Each
   * height is a border box: a heading's own padding is part of the room it takes.
   */
  useIsomorphicLayoutEffect(() => {
    const root = list.current;
    if (!root || typeof ResizeObserver === "undefined") return;
    const sections = [
      ...root.querySelectorAll<HTMLElement>(":scope > .clover-sections-item"),
    ];
    const heads = tabs
      ? [root.querySelector(":scope > .clover-sections-tabs")]
      : sections.map((section) => section.firstElementChild);
    const heights = new Map<Element, number>();
    const height = (head: Element | null) => (head && heights.get(head)) ?? 0;
    const short = window.matchMedia?.("(max-height: 32rem)");
    let box: HTMLElement | null = null;

    const measure = () => {
      let total = 0;
      heads.forEach((head, index) => {
        total += height(head);
        if (!tabs)
          sections[index]?.style.setProperty(
            "--clover-sections-own",
            `${height(head)}px`,
          );
      });
      const panel = openPanel(root);
      const room = box ? roomIn(box, root) : null;
      // A box not laid out (hidden, or not yet shown) is left as it is.
      if (room !== null && room <= 0) return;
      /*
       * Two lines of the open panel's text, inside its padding, under the headings and
       * inside the list's own padding (under a close control), or the sections run on.
       */
      const style = getComputedStyle(root);
      const line =
        parseFloat(style.lineHeight) || 1.2 * parseFloat(style.fontSize);
      const around = [style, panel && getComputedStyle(panel)].reduce(
        (sum, each) =>
          each
            ? sum +
              (parseFloat(each.paddingTop) || 0) +
              (parseFloat(each.paddingBottom) || 0) +
              (each === style
                ? 0
                : (parseFloat(each.marginTop) || 0) +
                  (parseFloat(each.marginBottom) || 0))
            : sum,
        0,
      );
      if (
        room !== null &&
        !short?.matches &&
        room - around - total >= 2 * line
      ) {
        root.style.setProperty("--clover-sections-room", `${room}px`);
        root.dataset.fit = "";
      } else {
        root.style.removeProperty("--clover-sections-room");
        delete root.dataset.fit;
      }
      if (!tabs) markScrolls(panel);
    };

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (!heads.includes(entry.target)) continue;
        heights.set(
          entry.target,
          entry.borderBoxSize?.[0]?.blockSize ??
            entry.target.getBoundingClientRect().height,
        );
      }
      measure();
    });
    /*
     * The box can change while the sections stay: a template's pane docks or floats as
     * the window resizes. It is found again from outside the observer's callback:
     * observed from inside it, an ancestor of what it reports would wait a frame, and
     * raise the observer's loop error.
     */
    const watch = () => {
      const next = boxOf(root);
      if (next === box) return;
      if (box) observer.unobserve(box);
      if (next) observer.observe(next);
      box = next;
    };
    // The page, and a short screen, are measured by the window.
    const resize = () => {
      watch();
      measure();
    };
    watch();
    for (const head of heads) {
      if (head) observer.observe(head, { box: "border-box" });
    }
    window.addEventListener("resize", resize);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", resize);
      for (const section of sections)
        section.style.removeProperty("--clover-sections-own");
      root.style.removeProperty("--clover-sections-room");
      delete root.dataset.fit;
    };
  }, [tabs, values, headingLevel]);

  /*
   * Whether the open box scrolls, so it is a tab stop while it does: again as what is in
   * it changes size, or arrives (a section's content loads as it first opens). Its
   * content, not the box itself, is watched: the box changes size as the room does,
   * which the measuring above follows, and a change it makes to the box from inside its
   * own callback would wait a frame here, and raise the observer's loop error.
   */
  useIsomorphicLayoutEffect(() => {
    const panel = list.current && openPanel(list.current);
    if (tabs || !panel || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => markScrolls(panel));
    const watch = () => {
      for (const child of panel.children) observer.observe(child);
    };
    const arrivals =
      typeof MutationObserver === "undefined"
        ? null
        : new MutationObserver(watch);
    arrivals?.observe(panel, { childList: true });
    watch();
    markScrolls(panel);
    return () => {
      observer.disconnect();
      arrivals?.disconnect();
      // Its own stop alone: a tab panel, as the layout changes, keeps the one it has.
      if (panel.getAttribute("role") === "region")
        panel.removeAttribute("tabindex");
    };
  }, [tabs, open, values]);

  const choose = (item: string) => {
    // The open section stays open; another opens in its place.
    if (item === open) return;
    if (!tabs) setOpened((last) => ({ value: item, count: last.count + 1 }));
    onValueChange?.(item);
  };

  const onKeyDown = (event: React.KeyboardEvent, index: number) => {
    const last = items.length - 1;
    const [back, forward] = tabs
      ? ["ArrowLeft", "ArrowRight"]
      : ["ArrowUp", "ArrowDown"];
    const next =
      event.key === forward
        ? (index + 1) % items.length
        : event.key === back
          ? (index - 1 + items.length) % items.length
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? last
              : null;
    if (next === null) return;
    event.preventDefault();
    buttons.current[next]?.focus();
    // A tab is chosen as it is reached; a heading waits for Enter or Space.
    if (tabs) choose(items[next].value);
  };

  /*
   * The open tab, brought into the row's view when it opens out of sight (chosen from
   * outside, or the first open one past the end), clear of the arrows at its ends: the
   * row's scroll padding. In place at once the first time, smoothly after.
   */
  const placed = useRef(false);
  useEffect(() => {
    if (!tabs) return;
    const index = at;
    const tab = buttons.current[index];
    const row = tab?.parentElement;
    if (!tab || !row) return;
    const style = getComputedStyle(row);
    const room = row.getBoundingClientRect();
    const box = tab.getBoundingClientRect();
    const start = room.left + (parseFloat(style.scrollPaddingLeft) || 0);
    const end = room.right - (parseFloat(style.scrollPaddingRight) || 0);
    if (box.left < start - 1 || box.right > end + 1)
      track.scrollToIndex(index, { instant: !placed.current });
    placed.current = true;
    // `track` is a new object each render; its `scrollToIndex` follows the row.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tabs, items.length, track.scrollToIndex]);

  /*
   * The arrows at the row's ends, shown while tabs lie past that end. They page the row
   * for a pointer. The keyboard reaches every tab already (the arrow keys move through
   * them, and the row follows focus), and a tab list holds only tabs, so they sit beside
   * it, out of the tab order and the accessibility tree; a press leaves focus where it
   * was. Each names itself on hover, as Search's steps do.
   */
  const scroller = (step: "prev" | "next") => {
    const more = step === "prev" ? track.canScrollPrev : track.canScrollNext;
    const key =
      step === "prev" ? "sectionsScrollBack" : "sectionsScrollForward";
    return (
      <button
        type="button"
        // A step, drawn as Search's are (`ui/Steps.css`), placed at the row's end.
        className={`clover-steps-step clover-sections-scroll-${step}`}
        aria-hidden="true"
        tabIndex={-1}
        hidden={!more}
        {...languageProps(langOf(key))}
        onMouseDown={(event) => event.preventDefault()}
        onClick={step === "prev" ? track.scrollPrev : track.scrollNext}
      >
        <Caret rotate={step === "next" ? 0 : 180} size={12} />
        <Tip label={t(key)} />
      </button>
    );
  };

  const Heading = titleTag(headingLevel, "div") as "h3";
  const button = (item: SectionSpec, index: number) => {
    const isOpen = item.value === open;
    return (
      <button
        key={item.value}
        ref={(element) => {
          buttons.current[index] = element;
        }}
        type="button"
        id={`${id}-button-${index}`}
        className="clover-sections-button"
        data-value={item.value}
        data-track-index={tabs ? index : undefined}
        aria-controls={`${id}-panel-${index}`}
        {...(tabs
          ? {
              role: "tab",
              "aria-selected": isOpen,
              tabIndex: isOpen ? 0 : -1,
            }
          : {
              "aria-expanded": isOpen,
              // WAI-ARIA's accordion: an open panel that cannot collapse is disabled.
              "aria-disabled": isOpen || undefined,
            })}
        onClick={() => choose(item.value)}
        onKeyDown={(event) => onKeyDown(event, index)}
      >
        <span className="clover-sections-label">{item.label}</span>
        {/*
         * A box's chevron: down to open; up, in the accent, on the open one, which cannot
         * close (Mat, 2026-10-28). A tab's state is its underline.
         */}
        {!tabs && <Chevron open={isOpen} className="clover-sections-chevron" />}
      </button>
    );
  };

  return (
    <div ref={list} className="clover-sections" data-layout={layout}>
      {tabs && (
        <div
          className="clover-sections-tabs"
          data-more={
            [track.canScrollPrev && "start", track.canScrollNext && "end"]
              .filter(Boolean)
              .join(" ") || undefined
          }
        >
          <div className="clover-sections-row">
            <div
              role="tablist"
              ref={track.ref}
              {...name.props}
              {...noTabStop}
              className="clover-sections-list"
            >
              {items.map(button)}
            </div>
            {scroller("prev")}
            {scroller("next")}
          </div>
        </div>
      )}
      {tabs && name.node}
      {items.map((item, index) => {
        const isOpen = item.value === open;
        return (
          <section
            key={item.value}
            className="clover-sections-item"
            data-value={item.value}
            data-open={isOpen}
          >
            {!tabs && (
              <Heading className="clover-sections-heading">
                {button(item, index)}
              </Heading>
            )}
            <SectionOpenedContext.Provider
              value={opened.value === item.value ? opened.count : 0}
            >
              <SectionShownContext.Provider value={isOpen}>
                <Panel
                  id={`${id}-panel-${index}`}
                  tabs={tabs}
                  labelledBy={`${id}-button-${index}`}
                  hidden={!isOpen}
                  actions={item.actions}
                >
                  {mounted.current.has(item.value) ? item.content : null}
                </Panel>
              </SectionShownContext.Provider>
            </SectionOpenedContext.Provider>
          </section>
        );
      })}
    </div>
  );
}

/**
 * A section's panel. In an accordion it comes after a place for its content's own
 * controls, beside the heading (`useSectionActions`): held where the heading is held, over
 * the end of its row, while the section is open. Its width is written to the section
 * (`--clover-sections-actions`), so the heading's button keeps that room clear and its
 * label never runs under them, however long or spaced its text (WCAG 1.4.12). Empty, it
 * takes no room. A section's own `actions` show there whether it is open or not; in tabs,
 * over its content.
 */
function Panel({
  id,
  tabs,
  labelledBy,
  hidden,
  actions: own,
  children,
}: {
  id: string;
  tabs: boolean;
  labelledBy: string;
  hidden: boolean;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const [actions, setActions] = useState<HTMLDivElement | null>(null);
  // A region, where there are no tabs, is a landmark: its root's name follows its own.
  const region = useLandmarkLabelledBy(labelledBy);
  // Shown while its section is open, or always where it has controls of its own.
  const shown = !hidden || Boolean(own);
  // Measured while shown: hidden, it holds nothing.
  useIsomorphicLayoutEffect(() => {
    const section = actions?.parentElement;
    if (!shown || !actions || !section || typeof ResizeObserver === "undefined")
      return;
    const observer = new ResizeObserver(() => {
      const width = actions.offsetWidth;
      if (width) {
        section.style.setProperty("--clover-sections-actions", `${width}px`);
        // So its chevron keeps the end of the row, the controls before it.
        section.setAttribute("data-actions", "");
      } else {
        section.style.removeProperty("--clover-sections-actions");
        section.removeAttribute("data-actions");
      }
    });
    observer.observe(actions);
    return () => {
      observer.disconnect();
      section.style.removeProperty("--clover-sections-actions");
      section.removeAttribute("data-actions");
    };
  }, [actions, shown]);
  return (
    <>
      {!tabs && (
        <div
          ref={setActions}
          className="clover-sections-actions"
          hidden={!shown}
        >
          {own}
        </div>
      )}
      <div
        id={id}
        role={tabs ? "tabpanel" : "region"}
        aria-labelledby={tabs ? labelledBy : region}
        // A tab panel is a tab stop of its own; a region is too while it scrolls.
        tabIndex={tabs ? 0 : undefined}
        onFocus={keepFocusClear}
        className="clover-sections-panel"
        hidden={hidden}
      >
        <SectionActionsContext.Provider value={tabs ? null : actions}>
          {tabs && own}
          {children}
        </SectionActionsContext.Provider>
      </div>
    </>
  );
}

/**
 * On the open box's `onFocus`: what takes the keyboard's focus in it comes to rest whole
 * in sight, in the box `s` from its edges (its scroll padding), and in the window, where
 * Firefox moves nothing for an element in sight in part (WCAG 2.4.11), as
 * `keepRowClear` (`bringIntoView.ts`) brings a list's row. The browser's own scroll, as
 * its focus moves the page too, so a page's own scroll padding (a header it holds) keeps
 * it clear there. Not the box itself, which shows itself, nor what a press focuses,
 * whose focus does not show.
 */
function keepFocusClear(event: React.FocusEvent<HTMLElement>) {
  const { target } = event;
  let shows = true;
  try {
    shows = target.matches(":focus-visible");
  } catch {
    // Not known here (a document without it): taken to show.
  }
  if (shows && target !== event.currentTarget)
    target.scrollIntoView?.({ block: "nearest", inline: "nearest" });
}

/** Taller than any box holds: what the sections are made to measure a box's room. */
const TALL = 65536;

/**
 * The box that holds the sections to a height of its own: the nearest around them that
 * clips its content (`overflow` auto, scroll, hidden or clip) and does not grow with it,
 * or none, where only the page holds them.
 */
function boxOf(list: HTMLElement): HTMLElement | null {
  for (
    let at = list.parentElement;
    at && at !== list.ownerDocument.body;
    at = at.parentElement
  ) {
    if (
      /auto|scroll|hidden|clip/.test(getComputedStyle(at).overflowY) &&
      shows(at, list) !== null
    )
      return at;
  }
  return null;
}

/**
 * How much of its content a box shows, whatever the sections' own height: read with them
 * made taller than any box, so a box that grows with its content (one with no height of
 * its own, or under its `max-height`) shows all it ever will. `null` where it would go on
 * growing. Put back at once, so nothing is laid out that way but this read.
 */
function shows(box: HTMLElement, list: HTMLElement): number | null {
  const kept = (["height", "max-height"] as const).map(
    (name) =>
      [
        name,
        list.style.getPropertyValue(name),
        list.style.getPropertyPriority(name),
      ] as const,
  );
  list.style.setProperty("max-height", "none", "important");
  list.style.setProperty("height", `${TALL}px`, "important");
  const shown = box.clientHeight;
  for (const [name, value, priority] of kept) {
    if (value) list.style.setProperty(name, value, priority);
    else list.style.removeProperty(name);
  }
  return shown < TALL / 2 ? shown : null;
}

/**
 * The height the sections may take (a border box) so they fit what their box shows: less
 * all above them in it (its own padding, a title over them) and the padding below them,
 * down to the box's own. `null` where the box would grow with them.
 */
function roomIn(box: HTMLElement, list: HTMLElement): number | null {
  const above =
    list.getBoundingClientRect().top -
    box.getBoundingClientRect().top -
    box.clientTop +
    box.scrollTop;
  let below = parseFloat(getComputedStyle(box).paddingBottom) || 0;
  for (
    let at: HTMLElement | null = list;
    at && at !== box;
    at = at.parentElement
  ) {
    const style = getComputedStyle(at);
    below += parseFloat(style.marginBottom) || 0;
    if (at !== list)
      below +=
        (parseFloat(style.paddingBottom) || 0) +
        (parseFloat(style.borderBottomWidth) || 0);
  }
  const shown = shows(box, list);
  return shown === null ? null : Math.floor(shown - above - below);
}

/** The open section's panel, laid out or not. */
function openPanel(list: HTMLElement) {
  return list.querySelector<HTMLElement>(
    ':scope > .clover-sections-item[data-open="true"] > .clover-sections-panel',
  );
}

/**
 * An accordion's open box is a tab stop of its own while it scrolls, so the keyboard can
 * scroll it where nothing in it takes focus (WCAG 2.1.1), as a tab panel always is; not
 * while all of it shows.
 */
function markScrolls(panel: HTMLElement | null) {
  if (!panel) return;
  if (panel.scrollHeight > panel.clientHeight + 1) panel.tabIndex = 0;
  else panel.removeAttribute("tabindex");
}

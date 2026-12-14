"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useLayoutEffect,
  useRef,
  type FocusEvent,
  type PointerEvent,
} from "react";
import Logo from "docs/components/Logo";
import { currentOf, SITE_NAV } from "docs/lib/site-nav";

/** How long each end of the line takes to reach a link, in milliseconds. */
const MOVE = 240;
/** How long the end behind waits before it follows, so the line stretches across. */
const WAIT = 100;
/** How long the line takes to fade where it leaves no link current. */
const FADE = 200;

/** Where along the list the line lies: its start and end, in pixels from the list's start. */
type Span = { start: number; end: number };

/** What the line knows between events, kept here and never in React's state. */
type Line = {
  /** The link the mouse is over, where the line stays as focus leaves the list. */
  pointedAt: HTMLElement | null;
  /** Where the list's line lies while it shows. */
  lies: Span | null;
  /** Each move's turn, so a hand-back waiting on one that is past lets it go. */
  turn: number;
};

/**
 * Under a link, edge to edge: as wide as its words are where it is current, which it is
 * whatever it is (`layout.css`), so the line lies where the current link's own does.
 */
function spanOf(nav: HTMLElement, link: HTMLElement): Span {
  const list = nav.getBoundingClientRect();
  const box = link.getBoundingClientRect();
  return { start: box.left - list.left, end: box.right - list.left };
}

const still = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const apart = (a: Span, b: Span) =>
  Math.abs(a.start - b.start) > 0.5 || Math.abs(a.end - b.end) > 0.5;

const currentIn = (nav: HTMLElement) =>
  nav.querySelector<HTMLElement>("a[aria-current]");

const focusedIn = (nav: HTMLElement) =>
  nav.querySelector<HTMLElement>("a:focus-visible");

/* Where the list's line lies, and how its ends get there (`layout.css`). */
function place(
  nav: HTMLElement,
  span: Span,
  waits: { start: number; end: number } | null,
) {
  const set = (name: string, value: string) =>
    nav.style.setProperty(name, value);
  set("--line-move", `${waits ? MOVE : 0}ms`);
  set("--line-start-wait", `${waits?.start ?? 0}ms`);
  set("--line-end-wait", `${waits?.end ?? 0}ms`);
  set("--line-fade", "0ms");
  set("--line-start", `${span.start}px`);
  set("--line-end", `${nav.getBoundingClientRect().width - span.end}px`);
}

/* As it stretches across it thins, and it fills out again as it gathers under a link. */
function thin(nav: HTMLElement) {
  if (
    typeof KeyframeEffect === "undefined" ||
    !("pseudoElement" in KeyframeEffect.prototype)
  )
    return;
  nav.animate(
    {
      transform: ["scaleY(1)", "scaleY(0.5)", "scaleY(1)"],
      offset: [0, 0.4, 1],
    },
    { duration: MOVE + WAIT, easing: "ease-in-out", pseudoElement: "::before" },
  );
}

/*
 * The line under a link: worming there from where the list's lies, or from under the
 * current link's words (or `from`'s), where it rests as that link's own, taking it up
 * there first; else showing there at once.
 */
function lineUnder(
  nav: HTMLElement,
  line: Line,
  link: HTMLElement,
  from: HTMLElement | null = null,
) {
  line.turn += 1;
  const to = spanOf(nav, link);
  let at = nav.hasAttribute("data-line") ? line.lies : null;
  const rest = at ? null : (from ?? currentIn(nav));
  if (rest) {
    at = spanOf(nav, rest);
    place(nav, at, null);
    nav.setAttribute("data-line", "");
    // Settled there, so it moves on from there.
    void getComputedStyle(nav, "::before").left;
  }
  if (at && apart(at, to) && !still()) {
    const onward = to.start > at.start;
    place(nav, to, { start: onward ? WAIT : 0, end: onward ? 0 : WAIT });
    thin(nav);
  } else place(nav, to, null);
  nav.setAttribute("data-line", "");
  line.lies = to;
}

/*
 * Once it lies still under the current link's words, the line is that link's own again,
 * which is there as a page first paints and holds where colors are forced.
 */
function handBack(nav: HTMLElement, line: Line) {
  line.turn += 1;
  const turn = line.turn;
  const moving =
    typeof nav.getAnimations === "function"
      ? nav.getAnimations({ subtree: true })
      : [];
  Promise.all(moving.map((animation) => animation.finished)).then(
    () => {
      if (turn !== line.turn || line.pointedAt || focusedIn(nav)) return;
      nav.removeAttribute("data-line");
      line.lies = null;
    },
    // Moved on before it settled: the next move hands it back.
    () => {},
  );
}

/* Where no link is current, the line fades where it lies. */
function fade(nav: HTMLElement, line: Line) {
  line.turn += 1;
  nav.style.setProperty("--line-fade", `${still() ? 0 : FADE}ms`);
  nav.removeAttribute("data-line");
  line.lies = null;
}

/*
 * Under the link the mouse is over, else the one the keyboard has focused, else back under
 * the current link's words, or, where none is current, gone.
 */
function settle(nav: HTMLElement, line: Line) {
  const link = line.pointedAt ?? focusedIn(nav);
  const current = currentIn(nav);
  if (link) lineUnder(nav, line, link);
  else if (!nav.hasAttribute("data-line")) return;
  else if (!current) fade(nav, line);
  else {
    lineUnder(nav, line, current);
    handBack(nav, line);
  }
}

/*
 * The navbar's start, an entry point to the docs (Mat, 2026-12-13): the link home, and at
 * the row's end Viewer and Composing (`docs/lib/site-nav.ts`, which says when AI + MCP
 * joins them), each marked where its page, or a page under it, is the one shown. In the logo's place, which Nextra holds
 * first in the row, before its search, so the search comes after them, by the
 * repository's link (Mat, 2026-12-13: "align menu items right", "place search by github
 * icon"), for the keyboard as on screen (WCAG 2.4.3). The code switch, here until then,
 * is under each docs page's description (`PageCodeSwitch`, `mdx-components.tsx`; Mat,
 * 2026-12-13: "let's move this out of header for now", then "maybe move it down by the
 * templare toggle. under the description").
 *
 * One line, in the wordmark's stroke's gradient (Mat, 2026-12-13: "make overlay a gradient
 * like the line that goes under logo", then "just do an underline instead of a rectangle
 * box bg. keep the live motion."), lies under the current link's words, and moves to the
 * link pointed at, or focused by the keyboard, and back as it is let go ("if hover occus,
 * the active underline should move. the unhovered one should be styled like the one that
 * moves. essentially, there should only be one underline and it can move."), and from
 * link to link as the page shown moves from one section to another. It worms across ("it
 * should move between the items as if it is alive and worming its way across"), with the
 * timing of the toggle of work types on Northwestern's Digital Collections ("the toggle in
 * header should still match clover's asthetics. the functionality for the toggle slide
 * between should be what you emulate"): its end toward the next link goes first and the
 * other follows, so it stretches across, thinning, then gathers under the link. At rest
 * it is the current link's own `::after`, there as the page first paints; moving, it is
 * the list's `::before`, placed by custom properties written to the list here, never
 * React's state, so nothing renders again as it moves. Where no link is current, it shows
 * at once under the one pointed at, and fades as the pointer leaves the links
 * (`layout.css`).
 */
export function SiteNav() {
  const pathname = usePathname() ?? "";
  const list = useRef<HTMLUListElement>(null);
  const line = useRef<Line>({ pointedAt: null, lies: null, turn: 0 });
  // Which link was current, so a new page's moves the line on from it.
  const was = useRef<number | null>(null);
  const current = SITE_NAV.findIndex(({ href }) => currentOf(pathname, href));

  useLayoutEffect(() => {
    const before = was.current;
    was.current = current;
    const nav = list.current;
    if (!nav || before === null || before === current || before < 0) return;
    // With the pointer or the keyboard, which move it themselves.
    if (line.current.pointedAt || focusedIn(nav)) return;
    const links = nav.querySelectorAll<HTMLElement>("a");
    if (current < 0) {
      if (!nav.hasAttribute("data-line")) {
        place(nav, spanOf(nav, links[before]), null);
        nav.setAttribute("data-line", "");
        void getComputedStyle(nav, "::before").opacity;
      }
      fade(nav, line.current);
      return;
    }
    lineUnder(nav, line.current, links[current], links[before]);
    handBack(nav, line.current);
  }, [current]);

  const pointed = (event: PointerEvent<HTMLUListElement>) => {
    if (event.pointerType !== "mouse" || !list.current) return;
    const link = (event.target as Element).closest("a");
    if (!link) return;
    line.current.pointedAt = link;
    lineUnder(list.current, line.current, link);
  };

  const left = (event: PointerEvent<HTMLUListElement>) => {
    if (event.pointerType !== "mouse" || !list.current) return;
    line.current.pointedAt = null;
    settle(list.current, line.current);
  };

  const focused = (event: FocusEvent<HTMLUListElement>) => {
    if (list.current && event.target.matches("a:focus-visible"))
      lineUnder(list.current, line.current, event.target);
  };

  const blurred = (event: FocusEvent<HTMLUListElement>) => {
    if (list.current && !list.current.contains(event.relatedTarget))
      settle(list.current, line.current);
  };

  return (
    <>
      {/* Named by its wordmark, "Clover IIIF", the words it shows (WCAG 2.5.3). */}
      <Link href="/" className="site-home">
        <Logo />
      </Link>
      <ul
        ref={list}
        className="site-nav"
        onBlur={blurred}
        onFocus={focused}
        onPointerLeave={left}
        onPointerOver={pointed}
      >
        {SITE_NAV.map(({ href, label }) => (
          <li key={href}>
            {/* Its words, which `layout.css` holds at their current width. */}
            <Link
              href={href}
              aria-current={currentOf(pathname, href)}
              data-label={label}
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

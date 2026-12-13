"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, type FocusEvent, type PointerEvent } from "react";
import Logo from "docs/components/Logo";
import { currentOf, SITE_NAV } from "docs/lib/site-nav";

/** How long each end of the fill takes to reach a link, in milliseconds. */
const MOVE = 240;
/** How long the end behind waits before it follows, so the fill stretches across. */
const WAIT = 100;
/** How long the fill takes to fade as the pointer leaves the links. */
const FADE = 200;

/** Where along the list the fill lies: its start and end, in pixels from the list's start. */
type Span = { start: number; end: number };

const spanOf = (link: HTMLElement): Span => ({
  start: link.offsetLeft,
  end: link.offsetLeft + link.offsetWidth,
});

const still = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/*
 * The links over the fill, where it lies or has passed on its way, are in the text's
 * color, as the muted gray falls under 4.5:1 over it (WCAG 1.4.3).
 */
function markUnder(nav: HTMLElement, span: Span | null) {
  for (const link of nav.querySelectorAll<HTMLElement>("a")) {
    const { start, end } = spanOf(link);
    link.toggleAttribute(
      "data-under",
      Boolean(span && start < span.end && end > span.start),
    );
  }
}

/* As it stretches across it thins, and it fills out again as it gathers around a link. */
function thin(nav: HTMLElement) {
  if (!("pseudoElement" in KeyframeEffect.prototype)) return;
  nav.animate(
    {
      transform: ["scaleY(1)", "scaleY(0.82)", "scaleY(1)"],
      offset: [0, 0.4, 1],
    },
    { duration: MOVE + WAIT, easing: "ease-in-out", pseudoElement: "::before" },
  );
}

/*
 * The navbar's start, an entry point to the docs (Mat, 2026-12-13): the link home, and at
 * the row's end Viewer, Composing and AI + MCP (`docs/lib/site-nav.ts`), each marked where
 * its page, or a page under it, is the one shown. In the logo's place, which Nextra holds
 * first in the row, before its search, so the search comes after them, by the
 * repository's link (Mat, 2026-12-13: "align menu items right", "place search by github
 * icon"), for the keyboard as on screen (WCAG 2.4.3). The code switch, here until then,
 * is under each docs page's description (`PageCodeSwitch`, `mdx-components.tsx`; Mat,
 * 2026-12-13: "let's move this out of header for now", then "maybe move it down by the
 * templare toggle. under the description").
 *
 * Under the link pointed at, or focused by the keyboard, lies a fill in the wordmark's
 * stroke's gradient, which worms from link to link (Mat, 2026-12-13: "make overlay a
 * gradient like the line that goes under logo. it should move between the items as if it
 * is alive and worming its way across and wrapping the hovered item."), with the timing
 * of the toggle of work types on Northwestern's Digital Collections (Mat, 2026-12-13:
 * "the toggle in header should still match clover's asthetics. the functionality for the
 * toggle slide between should be what you emulate"). Its end toward the next link goes
 * first and the other follows, so it stretches across, thinning, then gathers around the
 * link. It shows at once where none showed, and fades as the pointer leaves the links
 * (`layout.css`). It is the list's `::before`, placed by custom properties written to the
 * list here, never React's state, so nothing renders again as it moves.
 */
export function SiteNav() {
  const pathname = usePathname() ?? "";
  const list = useRef<HTMLUListElement>(null);
  // The link the mouse is over, where the fill goes back to as focus leaves the list.
  const pointedAt = useRef<HTMLElement | null>(null);
  // Where the fill lies while it shows, and all it has covered since it last lay still.
  const lies = useRef<Span | null>(null);
  const covered = useRef<Span | null>(null);
  const settled = useRef<number | undefined>(undefined);

  // The fill under a link: worming there from where it shows, else showing there at once.
  const fillUnder = (link: HTMLElement) => {
    const nav = list.current;
    if (!nav) return;
    const to = spanOf(link);
    const from = nav.hasAttribute("data-fill") ? lies.current : null;
    const set = (name: string, value: string) =>
      nav.style.setProperty(name, value);
    window.clearTimeout(settled.current);
    if (from && !still() && (from.start !== to.start || from.end !== to.end)) {
      const onward = to.start > from.start;
      set("--fill-move", `${MOVE}ms`);
      set("--fill-start-wait", onward ? `${WAIT}ms` : "0ms");
      set("--fill-end-wait", onward ? "0ms" : `${WAIT}ms`);
      const was = covered.current ?? from;
      covered.current = {
        start: Math.min(was.start, to.start),
        end: Math.max(was.end, to.end),
      };
      markUnder(nav, covered.current);
      settled.current = window.setTimeout(() => {
        covered.current = null;
        markUnder(nav, to);
      }, MOVE + WAIT);
      thin(nav);
    } else {
      set("--fill-move", "0ms");
      covered.current = null;
      markUnder(nav, to);
    }
    set("--fill-fade", "0ms");
    set("--fill-start", `${to.start}px`);
    set("--fill-end", `${nav.clientWidth - to.end}px`);
    nav.setAttribute("data-fill", "");
    lies.current = to;
  };

  // Under the link the mouse is over, else the one the keyboard has focused, else gone,
  // fading where it was; the links it lay under keep the text's color until it has gone.
  const settle = () => {
    const nav = list.current;
    if (!nav) return;
    const link =
      pointedAt.current ?? nav.querySelector<HTMLElement>("a:focus-visible");
    if (link) {
      fillUnder(link);
      return;
    }
    window.clearTimeout(settled.current);
    const fade = still() ? 0 : FADE;
    nav.style.setProperty("--fill-fade", `${fade}ms`);
    nav.removeAttribute("data-fill");
    lies.current = null;
    settled.current = window.setTimeout(() => {
      covered.current = null;
      markUnder(nav, null);
    }, fade);
  };

  const pointed = (event: PointerEvent<HTMLUListElement>) => {
    if (event.pointerType !== "mouse") return;
    const link = (event.target as Element).closest("a");
    if (!link) return;
    pointedAt.current = link;
    fillUnder(link);
  };

  const left = (event: PointerEvent<HTMLUListElement>) => {
    if (event.pointerType !== "mouse") return;
    pointedAt.current = null;
    settle();
  };

  const focused = (event: FocusEvent<HTMLUListElement>) => {
    if (event.target.matches("a:focus-visible")) fillUnder(event.target);
  };

  const blurred = (event: FocusEvent<HTMLUListElement>) => {
    if (!list.current?.contains(event.relatedTarget)) settle();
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
            <Link href={href} aria-current={currentOf(pathname, href)}>
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

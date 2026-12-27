"use client";

import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect } from "react";
import { restorePageTheme, watchReaderContrast } from "docs/lib/page-theme";
import { basePath } from "docs/lib/router";
import { showFlavorOfTarget } from "docs/lib/code-flavor";

const SIDEBARS = ".nextra-sidebar, .nextra-mobile-nav";

/*
 * Marks the current page's links in the sidebars `aria-current="page"`: Nextra marks it by
 * its look alone (bold, tinted), which a screen reader does not hear (WCAG 1.3.1, 4.1.2).
 */
function markCurrent(pathname: string) {
  const here = (basePath + pathname).replace(/\/+$/, "") || "/";
  document
    .querySelectorAll<HTMLAnchorElement>(`:is(${SIDEBARS}) a[href]`)
    .forEach((link) => {
      const path =
        new URL(link.href, location.href).pathname.replace(/\/+$/, "") || "/";
      if (path === here) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
}

/** A folder in a sidebar: its `li` holds its link or button, then its list (`Collapse`). */
function folderOf(element: Element | null) {
  const item = element?.closest<HTMLLIElement>(`:is(${SIDEBARS}) li`);
  return item?.querySelector(":scope > div") ? item : null;
}

/*
 * One folder open at a time in a sidebar (Mat, 2026-11-07: "when a section is opened,
 * others should close"). A folder closes as Nextra's own chevron closes it, a press on
 * it, so Nextra's state of what is open (`TreeState`) knows; the press goes no further,
 * as Nextra's chevron stops it. Never on focus: Nextra's `autoCollapse` closed a folder
 * as focus moved into it, hiding what had focus (`app/layout.tsx`), so this follows only
 * what is pressed and where a page goes.
 */
function press(folder: Element) {
  folder
    .querySelector(":scope > :is(a, button) > svg")
    ?.dispatchEvent(
      new MouseEvent("click", { bubbles: true, cancelable: true }),
    );
}

function closeBeside(folder: HTMLLIElement) {
  for (const item of folder.parentElement?.children ?? [])
    if (item !== folder && item.classList.contains("open") && folderOf(item))
      press(item);
}

/**
 * Opens each folder that holds the current page, where a press had closed it, and closes
 * the open folders beside it.
 */
function closeAroundCurrent() {
  document
    .querySelectorAll(`:is(${SIDEBARS}) a[aria-current="page"]`)
    .forEach((link) => {
      for (
        let item = link.closest("li");
        item;
        item = item.parentElement?.closest("li") ?? null
      ) {
        const folder = folderOf(item);
        if (!folder) continue;
        if (!folder.classList.contains("open")) press(folder);
        closeBeside(folder);
      }
    });
}

/** The desktop sidebar's box, which scrolls its list. */
const SIDEBAR_BOX = ".nextra-sidebar .nextra-scrollbar";

/** How far Nextra fades the box's top and bottom (`.nextra-mask`). */
const FADE = 20;

/** Whether the last press was in the sidebar, as a page opened from it was. */
let pressedInSidebar = false;

/*
 * Keeps the current page's link in view in the sidebar (Mat, 2026-12-13: "clicking ai +
 * mcp bring you to the agents page by sidebar menu is scrolled too far down and amke it so
 * other aspect of clover are not visible."). As a page opens, Nextra puts the sidebar
 * back where it was on the page before, so AI + MCP, opened from the Map's page, showed
 * neither its link nor anything of Use Clover; and on the first page it centers the
 * link, which in a short window scrolls past the menu's top. So a link that shows with
 * the sidebar at its top shows the sidebar from its top, and one lower down, out of view,
 * is centered, as Nextra centers it; but a page opened by a press in the sidebar leaves
 * the sidebar where it is while its link is in view, so the list never moves under the
 * pointer (`held`).
 */
function keepCurrentInView(held: boolean) {
  const box = document.querySelector<HTMLElement>(SIDEBAR_BOX);
  const link = box?.querySelector<HTMLElement>('a[aria-current="page"]');
  if (!box || !link || !box.clientHeight) return;
  const top =
    link.getBoundingClientRect().top -
    box.getBoundingClientRect().top +
    box.scrollTop;
  const bottom = top + link.offsetHeight;
  // Where the system asks for more contrast, Nextra fades nothing.
  const fade = getComputedStyle(box).maskImage === "none" ? 0 : FADE;
  const inView =
    top >= box.scrollTop + fade &&
    bottom <= box.scrollTop + box.clientHeight - fade;
  if (inView && held) return;
  if (bottom <= box.clientHeight - fade) {
    if (box.scrollTop) box.scrollTo({ top: 0, behavior: "instant" });
  } else if (!inView)
    box.scrollTo({
      top: (top + bottom - box.clientHeight) / 2,
      behavior: "instant",
    });
}

/**
 * What every page does once it is in the browser, from the root layout.
 */
export default function SiteEffects() {
  const pathname = usePathname() ?? "/";

  /*
   * Again whenever a sidebar draws new links (a folder opening, the phone menu), which
   * Nextra renders without the attribute.
   */
  useLayoutEffect(() => {
    markCurrent(pathname);
    /*
     * Before the page paints, the folders around its link are as they should be, and the
     * sidebar shows the link (Mat, 2026-12-13: "toggle between viewer/composing in head
     * does something weird with the submenu in the load/transition."). Nextra keeps which
     * folders were open from page to page (`TreeState`), so Composing, opened from
     * Viewer's page, painted with Viewer's folder still open, and its own shut where a
     * press had shut it, then settled a frame or two on, its link moving 117px. Pressed
     * here, the folders render again before the paint, a press's update being
     * synchronous, and each list takes its height from its class (`layout.css`).
     */
    const held = pressedInSidebar;
    closeAroundCurrent();
    // Once the presses have rendered, still before the paint.
    queueMicrotask(() => keepCurrentInView(held));
    // And once a frame or two on, should anything have moved the folders since.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => keepCurrentInView(held));
    });
    const observer = new MutationObserver(() => markCurrent(pathname));
    document
      .querySelectorAll(SIDEBARS)
      .forEach((sidebar) =>
        observer.observe(sidebar, { childList: true, subtree: true }),
      );
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [pathname]);

  // Where the last press was, which says whether a page opened from the sidebar.
  useEffect(() => {
    const pressed = (event: MouseEvent) => {
      // Not the presses that open and close folders as a page opens.
      if (!event.isTrusted) return;
      pressedInSidebar = Boolean(
        (event.target as Element | null)?.closest?.(".nextra-sidebar"),
      );
    };
    const moved = () => {
      pressedInSidebar = false;
    };
    document.addEventListener("click", pressed, true);
    window.addEventListener("popstate", moved);
    return () => {
      document.removeEventListener("click", pressed, true);
      window.removeEventListener("popstate", moved);
    };
  }, []);

  // A folder opened by a press (a pointer's, or Enter on it) closes the others beside it.
  useEffect(() => {
    const opened = (event: MouseEvent) => {
      // Not the presses this sends to close a folder.
      if (!event.isTrusted) return;
      const folder = folderOf(
        (event.target as Element | null)?.closest?.(
          `:is(${SIDEBARS}) li > :is(a, button)`,
        ) ?? null,
      );
      if (!folder) return;
      // Once Nextra has drawn the press.
      requestAnimationFrame(() => {
        if (folder.classList.contains("open")) closeBeside(folder);
      });
    };
    document.addEventListener("click", opened);
    return () => document.removeEventListener("click", opened);
  }, []);

  /*
   * Reapply the reader's accent and font on every cold load.
   *
   * The playground writes both to the document root, but it only mounts on the homepage —
   * so without this, choosing an accent and then navigating into the docs dropped it, and
   * the stored value was never honored again. Runs in an effect because `localStorage` is
   * unreachable during SSR, which means a frame of the default theme before it applies.
   */
  useEffect(() => {
    restorePageTheme();
  }, []);

  // The site's higher-contrast mode, as the reader's system asks for more contrast.
  useEffect(watchReaderContrast, []);

  // Next moves between pages and anchors with the history API, which sends no
  // `hashchange`, so a press on a link is followed too.
  useEffect(() => {
    const frame = requestAnimationFrame(showFlavorOfTarget);
    const followed = (event: MouseEvent) => {
      if ((event.target as Element | null)?.closest?.("a[href*='#']"))
        setTimeout(showFlavorOfTarget, 100);
    };
    window.addEventListener("hashchange", showFlavorOfTarget);
    document.addEventListener("click", followed);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("hashchange", showFlavorOfTarget);
      document.removeEventListener("click", followed);
    };
  }, [pathname]);

  /*
   * What takes focus by a key comes out from under the navbar (WCAG 2.4.11). A browser
   * scrolls to it as the page's `scroll-padding` says only where it is out of the window,
   * and in Chromium one under the navbar, which lies over the window's top, is in it.
   */
  useEffect(() => {
    const focused = ({ target }: FocusEvent) => {
      const element = target as Element;
      if (!element.matches(":focus-visible")) return;
      const { top, bottom, left, right } = element.getBoundingClientRect();
      const over = document
        .elementFromPoint((left + right) / 2, (top + bottom) / 2)
        ?.closest(".nextra-navbar");
      if (!over || over.contains(element)) return;
      // With room for its ring.
      const by = top - over.getBoundingClientRect().bottom - 8;
      window.scrollBy({ top: by, behavior: "instant" });
    };
    document.addEventListener("focusin", focused);
    return () => document.removeEventListener("focusin", focused);
  }, []);

  /*
   * Nextra's search takes a bare "/" page-wide, a single-key shortcut that cannot be
   * turned off (WCAG 2.1.4). Its listener is on `window`, so stop the key at `document`,
   * one hop before it. Cmd/Ctrl+K still opens search, and "/" still types and finds.
   */
  useEffect(() => {
    const keepSlash = (event: KeyboardEvent) => {
      if (
        event.key === "/" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey
      )
        event.stopPropagation();
    };
    document.addEventListener("keydown", keepSlash);
    return () => document.removeEventListener("keydown", keepSlash);
  }, []);

  /*
   * The navbar's search, tucked into a button until it has focus (`layout.css`), tucks
   * away again once a result is chosen. Nextra lets go of the field as it opens one, but a
   * pointer's choice hands focus back to it (Headless UI's, a frame on), which would hold
   * it open, empty, on the page it opened. So, a frame after that, it lets go again, as a
   * choice by the keyboard leaves it.
   */
  useEffect(() => {
    const chosen = (event: MouseEvent) => {
      if (
        !(event.target as Element | null)?.closest?.(".nextra-search-results a")
      )
        return;
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          const field = document.querySelector<HTMLInputElement>(
            ".nextra-navbar .nextra-search input",
          );
          if (field && field === document.activeElement) field.blur();
        }),
      );
    };
    document.addEventListener("click", chosen);
    return () => document.removeEventListener("click", chosen);
  }, []);

  return null;
}

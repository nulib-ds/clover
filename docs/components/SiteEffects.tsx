"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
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

/**
 * What every page does once it is in the browser, from the root layout.
 */
export default function SiteEffects() {
  const pathname = usePathname() ?? "/";

  /*
   * Again whenever a sidebar draws new links (a folder opening, the phone menu), which
   * Nextra renders without the attribute.
   */
  useEffect(() => {
    markCurrent(pathname);
    // Once Nextra has opened the new page's folder, the others beside it close.
    const frame = requestAnimationFrame(closeAroundCurrent);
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

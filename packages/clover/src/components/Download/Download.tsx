import React, { useState } from "react";
import { useUniqueId } from "../../ui/useUniqueId";

import type { Container } from "../../core/presentation";
import type { CloverRequest } from "../../core/request";
import { useCloverTranslation } from "../../i18n/useCloverTranslation";
import { join } from "../../lib/classnames";
import { useClover } from "../../react/context";
import { titleTag } from "../../ui/heading";
import { languageProps } from "../../i18n/direction";
import { type Rendering, useDownloads } from "./downloads";

export { type Rendering, useDownloads } from "./downloads";

export interface DownloadProps
  extends Omit<React.HTMLAttributes<HTMLElement>, "children"> {
  /**
   * The level of its groups' titles ("This page", "All pages"), a level under the
   * heading it sits beneath. Default 3.
   */
  headingLevel?: number;
}

// Origins whose files could not be fetched (no CORS): their links then open as links do.
const unfetchable = new Set<string>();

const originOf = (url: string) => {
  try {
    return new URL(url, globalThis.location?.href).origin;
  } catch {
    return url;
  }
};

/**
 * Saves a file pressed rather than opening it (`core/save-file.ts`, loaded on the first
 * press), else opens it in a new tab, its origin remembered.
 */
function save(url: string, request: CloverRequest | undefined) {
  void import("../../core/save-file")
    .then(({ saveFile }) => saveFile(url, request))
    .then((saved) => {
      if (saved) return;
      unfetchable.add(originOf(url));
      window.open(url, "_blank", "noopener,noreferrer");
    });
}

/**
 * A tab for Print's view, opened in the press itself, or the browser takes it for a
 * pop-up. Empty, not `about:blank`, which Firefox loads over what is built in it meanwhile.
 * None where the browser blocks it (Firefox throws, in a sandboxed frame), or gives the
 * page no way into it, as from a sandboxed frame, whose tab has an origin of its own.
 */
function openTab(): Window | null {
  let view: Window | null = null;
  try {
    view = window.open("");
    if (view?.document) return view;
  } catch {
    // Refused, or another origin's: closed below, never left there empty.
  }
  view?.close();
  return null;
}

/**
 * Print, last in a group: a button that builds a view of these Canvases' images in a tab
 * of its own (`print.ts`, loaded by the press) for the browser to print, or save as a PDF.
 * The page hears of the press first (`onPrint`), and may cancel it to print its own way.
 */
function Print({ canvases }: { canvases: Container[] }) {
  const { clover, language, onPrint } = useClover("Download");
  const { t, langOf, hostLanguage } = useCloverTranslation();
  const id = useUniqueId();
  // Why there is no view, by its string, and the press it was of: said again each time.
  const [said, setSaid] = useState({ key: "", press: 0 });
  const say = (key: string) =>
    setSaid(({ press }) => ({ key, press: press + 1 }));
  return (
    <li>
      <button
        type="button"
        className="clover-download-link clover-download-print"
        aria-describedby={id}
        {...languageProps(langOf("downloadPrint"))}
        onClick={(event) => {
          onPrint?.(canvases, event);
          if (event.defaultPrevented) return;
          const view = openTab();
          say(view ? "" : "accessBlocked");
          if (!view) return;
          const { manifest, addedSets } = clover.store.get();
          void import("./print")
            .then(({ print }) =>
              print(view, {
                manifest,
                canvases,
                addedSets,
                language,
                hostLanguage,
                request: clover.request,
              }),
            )
            // Its code never came, or it could not build the view: no tab left half built,
            // and why it went is said here, but not of one already closed.
            .catch(() => {
              if (view.closed) return;
              view.close();
              say("statusError");
            });
        }}
      >
        {t("downloadPrint")}
      </button>
      <span id={id} hidden lang={langOf("accessNewTab")}>
        {t("accessNewTab")}
      </span>
      {/* There before its words, so they are said as they come (WCAG 4.1.3). */}
      <p role="status" className="clover-download-status">
        {said.key && (
          <span key={said.press} {...languageProps(langOf(said.key))}>
            {t(said.key)}
          </span>
        )}
      </p>
    </li>
  );
}

export interface DownloadGroupsProps {
  /** The level of each group's title ("This page", "All pages"). Default 3. */
  headingLevel?: number;
  /**
   * In a popover (About's Download button, `Panel/AboutActions.tsx`): each group a named
   * group, its title no heading, as a menu's groups are, rather than a section of the
   * page's outline.
   */
  inPopover?: boolean;
}

/**
 * The downloads as links, grouped "This page" and "All pages", each group only when it
 * has one: what Download's panel lists, and what About shows in its own section. After
 * them, where the Root's `print` is on, Print.
 */
export function DownloadGroups({
  headingLevel = 3,
  inPopover = false,
}: DownloadGroupsProps) {
  const { page, all, printPage, printAll } = useDownloads();
  const { t, langOf } = useCloverTranslation();
  const { clover } = useClover("Download");
  const id = useUniqueId();
  // Past 6 not a heading (`ui/heading.ts`): each group is named by it either way.
  const Heading = (inPopover ? "span" : titleTag(headingLevel)) as "h3";
  const list = (
    titleKey: string,
    items: Rendering[],
    printed: Container[],
    key: string,
  ) =>
    items.length + printed.length > 0 && (
      <div
        className="clover-download-group"
        // A group named by its title, as each Canvas's annotations are (Mat,
        // 2026-12-18): a region would make "This page" a landmark of the page's. A
        // `div`, as axe takes any named `section` for a landmark, whatever its role.
        role="group"
        aria-labelledby={`${id}-${key}`}
      >
        <Heading
          className="clover-download-title"
          id={`${id}-${key}`}
          {...languageProps(langOf(titleKey))}
        >
          {t(titleKey)}
        </Heading>
        <ul className="clover-download-list">
          {items.map((item) => (
            <li key={item.id}>
              <a
                className="clover-download-link"
                href={item.id}
                target="_blank"
                rel="noopener noreferrer"
                download=""
                hrefLang={item.hrefLang}
                {...languageProps(item.lang)}
                onClick={(event) => {
                  // A press with a key (a new tab, a window) is the browser's, and so is
                  // a file whose origin would not let it be fetched.
                  if (
                    event.button !== 0 ||
                    event.metaKey ||
                    event.ctrlKey ||
                    event.shiftKey ||
                    event.altKey ||
                    unfetchable.has(originOf(item.id))
                  )
                    return;
                  event.preventDefault();
                  save(item.id, clover.request);
                }}
              >
                {item.label}
                {item.format && item.format !== item.label && (
                  <span className="clover-download-format">
                    {" "}
                    ({item.format})
                  </span>
                )}
              </a>
            </li>
          ))}
          {printed.length > 0 && <Print canvases={printed} />}
        </ul>
      </div>
    );
  return (
    <div className="clover-download-groups">
      {list("downloadPage", page, printPage, "page")}
      {list("downloadAll", all, printAll, "all")}
    </div>
  );
}

/**
 * Downloads, as 3.x's Viewer offers them: the `rendering` of the Canvases in view ("This
 * page") and of the Manifest ("All pages") — a PDF, a text, a high-resolution file —
 * each a link, as Homepage lists a resource's pages (Mat, 2026-10-21: links, not a
 * button that opens them). Pressed, a link saves its file rather than opening it, where
 * its server lets the file be fetched (`saveFile`), and opens it in a new tab where not.
 * Where the Root's `print` is on, each group with an image Print can ask for ends in it
 * (`print.ts`). Renders nothing when there is nothing to download or print.
 */
export function Download({
  className,
  headingLevel = 3,
  ...rest
}: DownloadProps) {
  // Its own list's, as it draws the links anyway: no check of its own to load. Where a
  // page in view has a Print, All pages has one too.
  const { page, all, printAll } = useDownloads();
  if (!page.length && !all.length && !printAll.length) return null;
  return (
    <div {...rest} className={join("clover-download", className)}>
      <DownloadGroups headingLevel={headingLevel} />
    </div>
  );
}

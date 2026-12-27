import React, { useEffect, useRef, useState } from "react";

import {
  fitRuns,
  type Layer,
  layRuns,
  readLayer,
  scaleOf,
  sheetOf,
  spaceRuns,
} from "./layer";
import {
  addPainted,
  anchorOf,
  fitPainted,
  pageId,
  placeLinks,
  readLinks,
  type PdfLink,
} from "./links";
import { asRead } from "./order";
import { holdSelection } from "./selection";
import { addStructure } from "./structure";
import type { Carried } from "./tables";
import { UNREAD } from "./tags";
import { useCloverTranslation } from "../../../i18n/useCloverTranslation";
import { useUniqueId } from "../../../ui/useUniqueId";
import type { OpenPdf, PDFPageProxy } from "../engine";

export { pageId, type Carried };

/** How long a task may lay its words, in milliseconds, as a page comes near view or goes. */
const TASK = 25;

/** What the pages of one PDF tell each other: made once for the document, by its view. */
export const carry = (): Carried => ({ told: new Map(), waiting: new Set() });

export interface PageWordsProps {
  /** The open document, from `openPdf()`: its `TextLayer`, and its `id`, a prefix for ids. */
  doc: OpenPdf;
  page: PDFPageProxy;
  /** The level the PDF's first headings take. */
  headingLevel: number;
  /** The page is in view: its links are Tab stops. The view holds this still while focus is on a link. */
  inView: boolean;
  /** It is in view or near it, so its words lie over their glyphs. */
  isNear: boolean;
  /**
   * Its words are in the tree (`true`), or it has none (`false`), and how many elements they are.
   * The view hides the page's picture on `true`.
   */
  onWords(has: boolean, elements: number): void;
  /** A link in the PDF goes to this page (from 0): the view scrolls there and focuses its group. */
  onPage(index: number): void;
  /** What one page hands the next: a table's headers. One object for the document, made by `carry()`. */
  carried: Carried;
}

/**
 * The words of one page of a PDF, over its picture, in the page's box, which the view
 * places (`position: relative`): PDF.js's text layer, in the elements the PDF's tags stand
 * for where it has any, with its links, built apart and put in whole.
 */
export function PageWords({
  doc,
  page,
  headingLevel,
  inView,
  isNear,
  onWords,
  onPage,
  carried,
}: PageWordsProps) {
  const { t, langOf, i18n } = useCloverTranslation();
  const id = useUniqueId();
  const box = useRef<HTMLDivElement>(null);
  const latest = useRef({ onWords, onPage, isNear });
  latest.current = { onWords, onPage, isNear };
  /** What is made of the page: what still changes of it, and whether any of it is to be read. */
  const [made, setMade] = useState<{
    layer?: Layer;
    links: HTMLAnchorElement[];
    /** Those with no alternative text. */
    pictures: HTMLElement[];
    hasWords: boolean;
  }>();

  useEffect(() => {
    const gone = new AbortController();
    const make = async () => {
      const sheet = sheetOf(page);
      const [layer, tree, held] = await Promise.all([
        readLayer(doc, page, gone.signal),
        // A page whose tags or links can't be read still has its words. Of a PDF that is closed
        // this throws at once, which would leave the words' own failure to no one.
        (async () => page.getStructTree())().catch(() => null),
        readLinks(doc, page, sheet).catch(() => ({
          links: new Map<string, PdfLink>(),
          painted: [],
        })),
      ]);
      if (gone.signal.aborted) return;
      const text = layer.runs
        .map(({ text }) => text.replace(/\s/g, ""))
        .join("");
      for (const link of held.links.values())
        link.covers = asRead(link.covers, text);
      const typed = await addPainted(layer, held.painted, gone.signal);
      if (gone.signal.aborted) return;
      const links: HTMLAnchorElement[] = [];
      const makeLink = (these: PdfLink[], name: string) => {
        const link = anchorOf(these, {
          name,
          newTab: `${id}-tab`,
          doc,
          sheet,
          onPage: (index) => {
            if (!gone.signal.aborted) latest.current.onPage(index);
          },
        });
        // No Tab stop from the moment it is put in, until its page is known to be in view.
        link.tabIndex = -1;
        links.push(link);
        return link;
      };
      const pictures = tree
        ? addStructure(layer, tree, {
            headingLevel,
            index: page.pageNumber - 1,
            prefix: id,
            sheet,
            links: held.links,
            makeLink,
            carried,
            signal: gone.signal,
          })
        : [];
      // The PDF's own ids, which another on the web page can have too.
      for (const words of layer.element.querySelectorAll(".markedContent"))
        words.removeAttribute("id");
      await placeLinks(layer, held.links.values(), makeLink, gone.signal);
      if (gone.signal.aborted) return;
      spaceRuns(layer);
      holdSelection(layer, gone.signal);
      // What the PDF says is no part of its text (a running head) is not read, and what is
      // typed over a scan says nothing of it. A picture its tag describes is read. Asked before
      // they are in the web page, which may hide the view itself for a while, behind a dialog.
      const hasWords =
        layer.runs.some(
          (run) => !typed.includes(run) && !run.element.closest(UNREAD),
        ) || !!layer.element.querySelector('[role="img"][aria-label]');
      // Near view, they lie over their glyphs as they go in: laid there after, some thousands of
      // them on a page would hold Safari for a second and more.
      layRuns(layer, latest.current.isNear);
      box.current!.replaceChildren(layer.element);
      fitRuns(layer);
      fitPainted(typed);
      setMade({ layer, links, pictures, hasWords });
    };
    make().catch(() => {
      if (!gone.signal.aborted)
        setMade({ links: [], pictures: [], hasWords: false });
    });
    return () => gone.abort();
  }, [doc, page, headingLevel, carried, id]);

  useEffect(() => {
    for (const link of made?.links ?? [])
      if (inView) link.removeAttribute("tabindex");
      else link.tabIndex = -1;
  }, [made, inView]);

  // Its language always said, since a picture can be in a tag of another than the page's.
  const { text: image, lang: imageLang = "" } = i18n.resolve("canvasImage");
  useEffect(() => {
    for (const picture of made?.pictures ?? []) {
      picture.setAttribute("aria-label", image);
      picture.lang = imageLang;
    }
  }, [made, image, imageLang]);

  // In tasks of their own: a page comes near in a scroll, which is to hold up nothing.
  useEffect(() => {
    const layer = made?.layer;
    if (!layer) return;
    const turns = setInterval(() => {
      if (layRuns(layer, isNear, TASK)) clearInterval(turns);
    });
    return () => clearInterval(turns);
  }, [made, isNear]);

  // Last, once its pictures have their names, and its links are stops or not.
  useEffect(() => {
    if (made)
      latest.current.onWords(
        made.hasWords,
        made.layer?.element.getElementsByTagName("*").length ?? 0,
      );
  }, [made]);

  return (
    <>
      <div
        ref={box}
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          margin: 0,
          transform: `scale(${scaleOf(page)})`,
          transformOrigin: "0 0",
        }}
      />
      <span hidden id={`${id}-tab`} lang={langOf("accessNewTab")}>
        {t("accessNewTab")}
      </span>
    </>
  );
}

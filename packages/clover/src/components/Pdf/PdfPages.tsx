import React, {
  useCallback,
  useContext,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import type { ColumnState, PdfColumn } from "./column";
import type { OpenPdf } from "./engine";
import { pageName, wasThePage } from "./place";
import { type Carried, PageWords, carry, pageId } from "./text/PageWords";
import { useIsomorphicLayoutEffect } from "../../hooks/useIsomorphicLayoutEffect";
import { languageProps } from "../../i18n/direction";
import { HostLanguageContext } from "../../i18n/hostLanguage";
import { useCloverTranslation } from "../../i18n/useCloverTranslation";

const never = () => () => {};

/** One thing the column says of itself, once there is one: renders only as that changes. */
export function useColumn<T>(
  column: PdfColumn | undefined,
  read: (state: ColumnState) => T,
): T | undefined {
  const now = () => column && read(column.now());
  return useSyncExternalStore(column?.subscribe ?? never, now, now);
}

interface PdfPagesProps {
  doc: OpenPdf;
  column: PdfColumn;
  /** The pages' own labels ("iii"), where the PDF has them. */
  labels?: string[] | null;
  /** The language the PDF is in, where that is known (WCAG 3.1.2). */
  language?: string;
  headingLevel: number;
  /** Held still by a template: the first page alone, a picture, with no words or links. */
  held: boolean;
}

/**
 * A PDF's pages, one under another, each the size it will have before it is painted, so the
 * column's length holds. Their geometry is inline, so they lie as they do under base.css
 * and with no stylesheet.
 */
export const PdfPages = React.memo(function PdfPages({
  doc,
  column,
  labels,
  language,
  headingLevel,
  held,
}: PdfPagesProps) {
  const zoom = useColumn(column, (state) => state.zoom)!;
  const wrapper = useRef<HTMLDivElement>(null);
  const around = useContext(HostLanguageContext);
  // What one page's words hand the next's, for as long as the PDF is open.
  const [carried] = useState(carry);
  // Once open, its pages stay as they are while it is held again.
  const [isOpened, setOpened] = useState(!held);
  if (!held && !isOpened) setOpened(true);

  useIsomorphicLayoutEffect(() => column.hold(held), [column, held]);
  useIsomorphicLayoutEffect(
    () => column.attach(wrapper.current!.parentElement!),
    [column],
  );
  // What every page's box takes its size from, as each does its own (`PdfPage`).
  useIsomorphicLayoutEffect(() => column.sized(), [column, zoom]);

  // Clover's own words on a page are marked against the PDF's language, which they are in.
  return (
    <HostLanguageContext.Provider value={language ?? around}>
      <div
        ref={wrapper}
        className="clover-pdf-pages"
        // With no `dir`: PDF.js gives each line of a page its own.
        lang={language}
        style={{ width: `${zoom * 100}%`, margin: "auto" }}
      >
        {Array.from({ length: isOpened ? column.count : 1 }, (_, index) => (
          <PdfPage
            key={index}
            doc={doc}
            column={column}
            index={index}
            name={pageName(index, column.count, labels?.[index])}
            headingLevel={headingLevel}
            held={held}
            carried={carried}
          />
        ))}
      </div>
    </HostLanguageContext.Provider>
  );
});

const PdfPage = React.memo(function PdfPage({
  doc,
  column,
  index,
  name,
  headingLevel,
  held,
  carried,
}: Omit<PdfPagesProps, "labels" | "language"> & {
  index: number;
  name: string;
  carried: Carried;
}) {
  const { t, langOf } = useCloverTranslation();
  const page = useSyncExternalStore(
    useCallback(
      (listener) => column.subscribe(listener, index),
      [column, index],
    ),
    () => column.page(index),
  );
  const { width, height, words, hasWords = false, unread } = page;
  const onWords = useCallback(
    (has: boolean, elements: number) => column.worded(index, has, elements),
    [column, index],
  );
  // What this box takes its size from: the column keeps its place over it at once.
  useIsomorphicLayoutEffect(
    () => column.sized(index),
    [column, index, width, height, unread],
  );
  return (
    <div
      id={pageId(doc, index)}
      className="clover-pdf-page"
      // Held, it is in one image, which has no groups in it, nor anything to focus.
      {...(!held && { role: "group", "aria-label": name, tabIndex: -1 })}
      style={{ display: held && index ? "none" : undefined }}
    >
      <div
        className="clover-pdf-paper"
        style={
          {
            position: "relative",
            aspectRatio: `${width} / ${height}`,
            // Laid out and painted by itself. Never `content-visibility: auto`, by which a
            // page out of view keeps its words from a screen reader (WCAG 1.3.1).
            contain: "strict",
            // White, as PDF.js paints it, in a page of any colors.
            background: "#fff",
            "--clover-pdf-scale": `calc(var(--clover-pdf-width) / ${width})`,
          } as React.CSSProperties
        }
      >
        {/*
          Its picture, whose canvases the column places (`column.ts`): an image with the
          page's name, painted or not, until its words are there to read (WCAG 1.1.1).
        */}
        <div
          {...(!held && { role: "img", "aria-label": name })}
          aria-hidden={hasWords || undefined}
          // No margin, whatever a web page gives every `div`: its words, which lie over it, have none.
          style={{ position: "absolute", inset: 0, margin: 0 }}
        />
        {words && (
          <div style={{ visibility: held ? "hidden" : undefined }}>
            <PageWords
              doc={doc}
              page={words}
              headingLevel={headingLevel}
              inView={page.inView}
              isNear={!!page.isNear}
              onWords={onWords}
              onPage={column.goTo}
              carried={carried}
            />
          </div>
        )}
      </div>
      {unread && (
        <div
          className="clover-pdf-note"
          data-over={wasThePage(unread, page, hasWords) || undefined}
        >
          <p
            className="clover-pdf-unread"
            {...languageProps(langOf("statusError"))}
          >
            {t("statusError")}
          </p>
        </div>
      )}
    </div>
  );
});

import React, { forwardRef } from "react";

import type { CloverStatus } from "../../core/clover";
import type { AnnotationsInput } from "../../core/annotation-collection";
import type { ContentStateOutput } from "../../core/content-state";
import type { IIIFContent } from "../../core/load";
import type { Container } from "../../core/presentation";
import {
  highContrastProps,
  useHighContrast,
} from "../../hooks/useHighContrast";
import type { CloverRequest } from "../../core/request";
import type { GestureOptions } from "../../lib/renderer/input/GestureController";
import { HostLanguageContext } from "../../i18n/hostLanguage";
import { RootNameContext, useRootName } from "../../i18n/rootName";
import { join } from "../../lib/classnames";
import { CloverContext } from "../../react/context";
import { useRootLanguage } from "../../i18n/useRootLanguage";
import type { BodyRenderer } from "../Body/renderers";
import { Announcer } from "./Announcer";
import { useRootState } from "./useRootState";

export interface RootProps
  extends Omit<React.HTMLAttributes<HTMLElement>, "children"> {
  /**
   * What to show: a URL, a IIIF resource (Presentation 2, 3 or 4: a Manifest, Collection
   * or Canvas), or a content state (JSON or base64url).
   */
  iiifContent: IIIFContent;
  /** The Canvas to show, controlled: moving asks `onCanvasChange` to change it. */
  canvasId?: string;
  /** The Canvas to start on, uncontrolled. A content state or `start` still wins. */
  defaultCanvasId?: string;
  /** The reader moved to a Canvas (the first of the view that shows it). */
  onCanvasChange?: (canvasId: string) => void;
  /**
   * In a Collection, the member Manifest to show, controlled: choosing another asks
   * `onManifestChange` to change it.
   */
  manifestId?: string;
  /** In a Collection, the member Manifest to open first, uncontrolled. */
  defaultManifestId?: string;
  /** In a Collection, the reader moved (or, controlled, asks to move) to a Manifest. */
  onManifestChange?: (manifestId: string) => void;
  onStatusChange?: (status: CloverStatus, error: Error | null) => void;
  /**
   * A Content Search query to run once the Manifest is shown, and again whenever it
   * changes (3.x's `iiifContentSearchQuery`). The reader can search on from `Search`.
   */
  searchQuery?: string;
  /**
   * The search's query, whenever it changes: a search run, from `searchQuery` or the
   * Search field, and `""` as it is cleared or another Manifest opens.
   */
  onSearchChange?: (query: string) => void;
  /** Credentials, headers and `fetch` for every request any part makes. */
  request?: CloverRequest;
  /** The language to read IIIF text in. The reader's, by default. */
  language?: string;
  /**
   * Clover's higher-contrast mode, for every part inside: the accent kept to rings,
   * outlines and marks, and never under words or a glyph, where the controls' dark fill
   * takes its place, edged in the accent. For an accent that cannot carry white text at
   * 4.5:1. It is on wherever the reader's system asks for more contrast, too. Default
   * `false`.
   */
  highContrast?: boolean;
  /**
   * Renderers of your own for some views — by Canvas id, painting format, or a test —
   * drawn by every `Body` inside in place of `Canvas` (3.x's `customDisplays`).
   */
  renderers?: BodyRenderer[];
  /**
   * How a pointer moves the views inside, for every Canvas, Scene and Map that leaves it
   * unset: the Canvas's `options.gestures`, which a template takes as its `canvasOptions`.
   * `{ cooperative: false }` gives one finger's drag back to all of them; a part's own wins.
   */
  gestures?: Partial<GestureOptions>;
  /**
   * Annotations to show beside the Manifest's own: an AnnotationPage or
   * AnnotationCollection (or a list of them), as URLs or objects.
   */
  annotations?: AnnotationsInput;
  /**
   * Whose referenced annotation pages to fetch: the view's as the reader moves (default),
   * or every Canvas's at once, for a layout that shows them all.
   */
  annotationPages?: "view" | "all";
  /**
   * Number the annotations: each has its number on the picture and in the Annotations
   * list, counted from 1 in each view, a spread's Canvases together. Numbers that would
   * overlap on the picture are one control, which opens them as a list. A search's results
   * and a still Canvas's OCR have none. The list and the Canvas's annotations menu show and
   * hide them all. Default `false`.
   */
  annotationNumbers?: boolean;
  /**
   * Whether annotations start shown on the Body. Default `true`; Document's is `false`.
   * With `false`, each annotation set starts hidden, as a still Canvas's OCR does, and
   * its toggle in Annotations or the Canvas's annotations menu shows it, as picking one
   * of its annotations does. The Ranges' regions start hidden too,
   * shown as one is picked in Contents. A search's results and a content state's own
   * annotation still show.
   */
  defaultAnnotationsShown?: boolean;
  /**
   * Where the reader is, as a IIIF content state, as it changes: a move, a pan or zoom,
   * or a pause or seek in media. At most every 150ms while it moves, always its last
   * place, and only when it changed.
   */
  onContentStateChange?: (state: ContentStateOutput) => void;
  /**
   * Offer Print in every Download inside, after the files: a view of the images its
   * Canvases paint, under the resource's own words, in a new tab, for the browser to
   * print, or to save as a PDF. In This page, the Canvases in view; in All pages, the
   * Manifest's. Clover reads no license, so turn it on only for what may be copied.
   * Default `false`.
   */
  print?: boolean;
  /**
   * Print was pressed, for these Canvases, before Clover opens anything.
   * `event.preventDefault()` keeps its view closed, for a page that makes the PDF itself.
   */
  onPrint?: (
    canvases: Container[],
    event: React.MouseEvent<HTMLElement>,
  ) => void;
  /** The element to render. Default `div`. */
  as?: React.ElementType;
  children?: React.ReactNode;
}

/**
 * The root of any Clover composition. It loads `iiifContent`, holds where the reader is,
 * and gives every part inside it the same state. Render parts — `Clover.Body`,
 * `Clover.Label`, `Clover.Items` — anywhere within it, in any layout.
 */
export const Root = forwardRef<HTMLElement, RootProps>(function Root(
  { as: Tag = "div", className, children, highContrast, ...props },
  ref,
) {
  // What it holds: its Clover, the effects that keep it in step, its parts' context.
  const [context, status, rest, shown] = useRootState(props);
  /*
   * The page's language, for Clover's interface strings to be marked where they are in another.
   * The Root carries none of its own: what the host puts in it is in the page's.
   */
  const root = useRootLanguage(ref, rest.lang);
  // The mode for every part inside, by its styles: the page's, or the reader's.
  const contrast = useHighContrast(highContrast);
  /*
   * Its name for the page, where several sit side by side: the page's `aria-label` or
   * `aria-labelledby`, which every landmark inside adds to its own ("Items 1 / 2").
   * Named, a generic element is a group, as ARIA names none that is not (`rootName.tsx`).
   */
  const name = useRootName(rest["aria-label"], rest["aria-labelledby"]);
  const group = name.named && (Tag === "div" || Tag === "span");

  return (
    <CloverContext.Provider value={context}>
      <HostLanguageContext.Provider value={root.hostLanguage}>
        <RootNameContext.Provider value={name.context}>
          <Tag
            ref={root.ref}
            className={join("clover-root", className)}
            role={group ? "group" : undefined}
            data-status={status}
            /*
             * Until it shows its first content, or why it has none: nothing in a layout is
             * yet where that content will put it (a title of two lines, a Collection's
             * line), so a layout may hold its room unseen, as the templates do.
             */
            data-pending={shown ? undefined : ""}
            {...highContrastProps(contrast)}
            {...rest}
          >
            {children}
            {name.node}
            <Announcer clover={context.clover} language={context.language} />
          </Tag>
        </RootNameContext.Provider>
      </HostLanguageContext.Provider>
    </CloverContext.Provider>
  );
});

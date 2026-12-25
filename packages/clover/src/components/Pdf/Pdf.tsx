import React, { Suspense, lazy } from "react";

import type { PdfViewProps } from "./PdfView";
import { unloadable } from "../Body/BodyAlert";
import { CanvasPending } from "../Body/Pending";
import type { IIIFCanvas } from "../Canvas/layout";
import { useKeptPart } from "../../hooks/useKeptFocus";
import { useOptionalClover } from "../../react/context";

/*
 * The PDF of what a Pdf is given, and, inside a `Root`, of the Root's view. Each brings the
 * view with it, so a page pays for one as it first shows it.
 */
const LoadedPdf = lazy(() => import("./Loaded").catch(unloadable));
const ConnectedPdf = lazy(() => import("./Connected").catch(unloadable));

export interface PdfProps
  extends Omit<
    PdfViewProps,
    "canvas" | "manifestId" | "partOf" | "viewportKeys" | "instead" | "host"
  > {
  /**
   * A Presentation 4 Canvas that paints a PDF, or a `Choice` of them, to show in place of
   * `iiifContent`. Upgrade older resources with `toPresentation4()`. Inside a `Root`, leave
   * both out to show the Root's view.
   */
  canvas?: IIIFCanvas;
  /** The Manifest that `canvas` is in, for `onContentStateChange` to name. */
  manifestId?: string;
  /**
   * A resource to load and show the PDF of, on its own, outside any `Root`: a URL or an
   * object, in any Presentation version, fetched with `options.request`. A Manifest gives
   * its first Canvas that paints one, and a content state the Canvas it names, where that
   * does.
   */
  iiifContent?: string | Record<string, unknown>;
}

/**
 * A PDF that a IIIF Canvas paints, shown as its pages in one column that scrolls, with
 * zoom, full screen, and a link that opens it in the browser. The view, and PDF.js, which
 * reads it, load only once there is one to show.
 *
 * - **Inside a `Root`**, given nothing to show, it shows the Root's view when that is a
 *   PDF, and nothing otherwise, in the Root's language and with its request settings.
 * - **Standalone**, it shows the PDF of the `canvas` it is handed; given `iiifContent`, it
 *   loads one itself.
 */
export function Pdf(props: PdfProps) {
  const root = useOptionalClover();
  const isGiven = Boolean(props.canvas) || props.iiifContent !== undefined;
  const host = useKeptPart([isGiven]);
  if (!isGiven && !root) return null;
  return (
    <Suspense key={String(isGiven)} fallback={<CanvasPending host={host} />}>
      {isGiven ? (
        <LoadedPdf {...props} host={host} />
      ) : (
        <ConnectedPdf {...props} host={host} />
      )}
    </Suspense>
  );
}

export type { PdfControlsConfig } from "./PdfView";
export default Pdf;

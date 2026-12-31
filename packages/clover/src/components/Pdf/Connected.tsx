import React, { useRef } from "react";

import type { PdfProps } from "./Pdf";
import PdfView from "./PdfView";
import type { IIIFCanvas } from "../Canvas/layout";
import { pdfOfView } from "../../core/pdf";
import type { ViewHost } from "../../hooks/useKeptFocus";
import { useClover, useCloverSelector } from "../../react/context";
import { useManifest, useVisibleCanvases } from "../../react/hooks";

/**
 * A `Pdf` inside a `Root`: the Root's view, when it is a PDF, and nothing for any other;
 * read in the Root's language and fetched with the Root's request settings, unless it is
 * given its own.
 */
export default function ConnectedPdf({
  language,
  options,
  placeholder = true,
  ...props
}: Omit<PdfProps, "canvas" | "manifestId" | "iiifContent"> & {
  host?: ViewHost;
}) {
  const context = useClover("Pdf");
  const { clover } = context;
  const view = useVisibleCanvases() as unknown as IIIFCanvas[];
  const canvas = pdfOfView(view) && view[0];
  const manifest = useManifest();
  const isLoading = useCloverSelector((state) => state.status === "loading");
  // One that is up stays, empty, while the next Manifest loads, and so does focus on it
  // (WCAG 2.4.3).
  const isUp = useRef(false);
  isUp.current = Boolean(canvas) || (isUp.current && isLoading);

  /*
   * A deep link into the PDF (a content state, a Manifest's `start`) opens it past its
   * placeholder, which stays away from it then, as a Canvas's does. The view goes to the page
   * it names (`RootedPdf`).
   */
  const linked = useCloverSelector((state) => state.target?.canvasId);
  const opened = useRef<string | null>(null);
  if (canvas && linked === canvas.id) opened.current = canvas.id;

  return (
    <PdfView
      {...props}
      rooted
      canvas={canvas}
      manifestId={isUp.current && isLoading ? "loading" : manifest?.id}
      partOf={manifest?.label}
      language={language ?? context.language}
      placeholder={placeholder && opened.current !== canvas?.id}
      options={{ request: options?.request ?? clover.request }}
    />
  );
}

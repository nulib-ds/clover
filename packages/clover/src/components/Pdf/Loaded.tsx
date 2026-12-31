import React, { useEffect, useState } from "react";

import type { PdfProps } from "./Pdf";
import PdfView from "./PdfView";
import { NoView } from "../Body/BodyAlert";
import type { IIIFCanvas } from "../Canvas/layout";
import type { Target } from "../../core/content-state";
import { contentKey, loadContent } from "../../core/load";
import { pdfOfView } from "../../core/pdf";
import type { Manifest } from "../../core/presentation";
import { requestKey } from "../../core/request";
import type { ViewHost } from "../../hooks/useKeptFocus";
import { join } from "../../lib/classnames";

/** What there is to show, or why there is nothing; neither while it loads. */
interface View {
  canvas?: IIIFCanvas;
  manifest?: Manifest;
  /** The place a content state has named in it: it opens past its placeholder, there. */
  at?: Target;
  error?: Error;
}

const NO_PDF = new Error("It has no PDF to show.");

/**
 * A PDF of its own, outside any `Root`: the Canvas it is handed, else the one its
 * `iiifContent` names, read as a Root reads its content (`loadContent`), else that
 * content's first to paint a PDF. One view from first to last, empty and busy while what it
 * is to show loads, so the wait is said and focus keeps its place (WCAG 4.1.3, 2.4.3); an
 * alert says why there is nothing to show.
 */
export default function LoadedPdf({
  iiifContent,
  className,
  canvas: given,
  manifestId,
  placeholder = true,
  ...props
}: PdfProps & { host: ViewHost }) {
  const [loaded, setLoaded] = useState<View>({});
  const request = props.options?.request;
  // As a Root knows its content: a new object alike does not reload.
  const key = given ? null : contentKey(iiifContent);

  // Another resource: the last one goes in this very render, before the next is asked for.
  const [loadingFor, setLoadingFor] = useState(key);
  if (loadingFor !== key) {
    setLoadingFor(key);
    setLoaded({});
  }

  useEffect(() => {
    if (key === null) return;
    let live = true;
    (async () => {
      const { manifest, target } = await loadContent(iiifContent!, { request });
      const canvases = ((manifest.items ?? []) as IIIFCanvas[]).filter((each) =>
        pdfOfView([each]),
      );
      const wanted = canvases.find((each) => each.id === target?.canvasId);
      const canvas = wanted ?? canvases[0];
      if (!canvas) throw NO_PDF;
      const isLinked =
        wanted &&
        (target!.region || target!.time !== undefined || target!.page);
      if (live)
        setLoaded({ canvas, manifest, at: isLinked ? target : undefined });
    })().catch((error) => {
      if (live)
        setLoaded({
          error: error instanceof Error ? error : new Error(String(error)),
        });
    });
    return () => {
      live = false;
    };
    // Each key stands in for what may be a new object on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, requestKey(request)]);

  const view: View = !given
    ? loaded
    : pdfOfView([given])
      ? { canvas: given }
      : { error: NO_PDF };
  const { canvas, manifest, at, error } = view;
  // By which a Root it is in knows the view for another resource's (`useRootFocus`).
  const classes = join(className, !given && "clover-loaded") || undefined;
  return (
    <PdfView
      {...props}
      className={classes}
      canvas={canvas}
      manifestId={given ? manifestId : (manifest?.id ?? "loading")}
      partOf={manifest?.label}
      placeholder={placeholder && !at}
      at={at}
      instead={
        error &&
        ((host) => <NoView error={error} className={classes} host={host} />)
      }
    />
  );
}

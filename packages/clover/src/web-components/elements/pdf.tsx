import React, { useMemo } from "react";

import { Pdf, type PdfProps } from "../../components/Pdf/Pdf";
import type { HostedProps } from "../host";
import { loadControls, useLoaded } from "./later";

/**
 * `<clover-pdf>` (`specs/pdf.ts`): a PDF, alone or its root's view, as `Pdf` shows it, its
 * controls the page's own where it gives them (`controlButtons`, whose adapter loads only
 * then, the PDF waiting for it).
 */
export function PdfElement({ props }: HostedProps) {
  const { controlButtons, ...rest } = props as Record<string, unknown>;
  const controls = useLoaded(loadControls, Boolean(controlButtons));
  const buttons = useMemo(
    () => controls?.toControlButtons(controlButtons),
    [controls, controlButtons],
  );
  if (controlButtons && !controls) return null;
  return <Pdf {...(rest as PdfProps)} controlButtons={buttons} />;
}

/*
 * @nulib/clover/pdf: `Pdf` on its own, as `@nulib/clover` exports it, for a bundler that
 * counts a module's re-exports as reached (esbuild's code splitting;
 * `src/viewer/index.ts` says why), and what a page sets for every PDF Clover shows. PDF.js,
 * which Clover brings, loads as a PDF is first shown, its worker and its data with it.
 *
 *   import { Pdf } from "@nulib/clover/pdf";
 */

export { Pdf } from "../components/Pdf/Pdf";
export type { PdfControlsConfig, PdfProps } from "../components/Pdf/Pdf";
export { setPdfWorkerUrl } from "../core/pdf-config";

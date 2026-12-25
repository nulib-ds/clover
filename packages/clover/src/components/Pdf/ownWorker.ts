/**
 * Clover's own copy of PDF.js's worker: its code, which the package's build writes as text
 * (`build/pdfjs.mjs`), to start from a `blob:`, with PDF.js's image decoders in JavaScript
 * before it where the page can't run WebAssembly. The elements' builds put a file beside
 * their modules in place of this one, and give its address (`build/pdfjs-files.mjs`).
 */
export async function ownWorker(
  decoders: boolean,
): Promise<string | readonly string[]> {
  const [worker, before] = await Promise.all([
    import("./pdfjs/pdfjs-worker-text.mjs"),
    decoders ? import("./pdfjs/pdfjs-decoders-text.mjs") : undefined,
  ]);
  return [before?.default ?? "", worker.default];
}

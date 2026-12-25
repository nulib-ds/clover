/**
 * PDF.js left out: each module of it that Clover's build compiles (`pdfjs.mjs`), by its
 * name, is one that throws as it loads. So a view of a PDF says that it could not be shown,
 * as it does where the engine can't load. For Vitest, whose jsdom PDF.js takes for Node
 * (a test that wants an engine mocks the module), and for the MCP app, whose one page
 * would hold all of it as text (`mcp/build/build.mjs`).
 */
export const withoutPdfJs = () => ({
  name: "clover-without-pdfjs",
  enforce: "pre",
  resolveId(source) {
    const name = /(?:^|\/)(pdfjs-[\w-]+)\.mjs$/.exec(source)?.[1];
    return name && `\0clover-without:${name}`;
  },
  load: (id) =>
    id.startsWith("\0clover-without:pdfjs-") ? WITHOUT_PDFJS : undefined,
});

/** What a module of PDF.js's is where it is left out. */
export const WITHOUT_PDFJS =
  'throw new Error("PDF.js is not in this build of Clover.");';

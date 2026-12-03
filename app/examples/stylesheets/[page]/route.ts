import { CATALOG, HOST, VIEWER } from "docs/lib/example-page";

/*
 * The Styling page's examples (`content/docs/styling/index.mdx`,
 * `StylesheetExample`): a page as a site writes one, with none of the docs' styles, its
 * Viewer, or a layout it composes of parts (`compose-…`; Mat, 2026-11-08: "show how
 * base.css can affect sub components if used alone in composing"), from the elements in
 * the package's build (`/examples/clover/…`): on base.css alone, on base.css then
 * spacing.css, or in Clover's look, each linked before the elements' script. It opens the
 * catalog from the site's own mocks, and takes the docs page around it as its own page's
 * CSS would (`HOST`). Files of the static export, kept out of search (`noindex`, and no
 * canonical link, so `scripts/check-site.mjs` passes them by).
 */
export const dynamic = "force-static";
export const dynamicParams = false;

/** Each stylesheet the examples offer, and what its pages link. */
const SHEETS: Record<string, { title: string; sheets: string[] }> = {
  base: { title: "base.css", sheets: ["base.css"] },
  spacing: {
    title: "base.css and spacing.css",
    sheets: ["base.css", "spacing.css"],
  },
  styles: { title: "Clover's look", sheets: [] },
};

/** Each page, by its file: the Viewer (`base.html`), or a composed layout (`compose-base.html`). */
const PAGES = Object.fromEntries(
  Object.entries(SHEETS).flatMap(([key, sheet]) => [
    [`${key}.html`, { ...sheet, compose: false }],
    [`compose-${key}.html`, { ...sheet, compose: true }],
  ]),
);

/*
 * A layout composed of parts in a Root, as Get started composes one, with the record's
 * Metadata under it: its title an \`h3\`, under the \`h2\` the frame sits under, or at the
 * level the frame asks for.
 */
const COMPOSED = `<clover-root>
      <clover-label as="h3"></clover-label>
      <clover-summary></clover-summary>
      <clover-body></clover-body>
      <clover-items></clover-items>
      <clover-metadata></clover-metadata>
    </clover-root>
    <script>
      var root = document.querySelector("clover-root");
      var level = new URLSearchParams(location.search).get("level");
      if (/^[2-6]$/.test(level || ""))
        root.querySelector("clover-label").setAttribute("as", "h" + level);
      root.setAttribute("iiif-content", ${CATALOG});
    </script>`;

export function generateStaticParams() {
  return Object.keys(PAGES).map((page) => ({ page }));
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ page: string }> },
) {
  const { page } = await params;
  const shown = PAGES[page];
  if (!shown) return new Response("Not found", { status: 404 });
  const links = shown.sheets
    .map((sheet) => `    <link rel="stylesheet" href="../clover/${sheet}" />\n`)
    .join("");
  return new Response(
    `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex" />
    <title>${shown.compose ? "A composed layout" : "The Viewer"} in ${shown.title}</title>
${links}    <style>
      /*
       * The page's own: light, its type, which Clover reads, and the Viewer the frame's
       * height (\`fill\`), or room around the layout it composes, and nothing between its
       * parts, so the stylesheet alone sets that.
       */
      :root {
        color-scheme: light;
      }
      html,
      body,
      clover-viewer {
        height: 100%;
      }
      body {
        margin: 0;
        font-family: system-ui, sans-serif;
      }
      body:has(> clover-root) {
        box-sizing: border-box;
        padding: 1rem;
      }
    </style>
    <script>
      ${HOST}
    </script>
    <script src="../clover/web-components/index.umd.js"></script>
  </head>
  <body>
    ${shown.compose ? COMPOSED : VIEWER}
  </body>
</html>
`,
    { headers: { "Content-Type": "text/html; charset=utf-8" } },
  );
}

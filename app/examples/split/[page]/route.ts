import { HOST } from "docs/lib/example-page";

import {
  SPLIT_LAYOUTS,
  splitHtml,
} from "../../../../packages/clover/e2e/split-layouts";

/*
 * The Split layouts' test page's examples as web components (`/test/split`,
 * `docs/components/SplitLayouts`): each layout of `packages/clover/e2e/split-layouts.ts`
 * as a page of its own in a frame, written as the package's end-to-end suite writes it
 * (`splitHtml`), over the catalog from the site's own mocks, its elements the package's
 * build's (`/examples/clover/…`). It takes the docs page around it as its own page's CSS
 * would (`HOST`): its font, accent and headings, so the two flavors look alike. The
 * frame's width is the Split's. Files of the static export, kept out of search
 * (`noindex`, and no canonical link, so `scripts/check-site.mjs` passes them by).
 */
export const dynamic = "force-static";
export const dynamicParams = false;

/** Where the page puts the catalog's address, known once it is open. */
const CONTENT = "__CONTENT__";

export function generateStaticParams() {
  return SPLIT_LAYOUTS.map((layout) => ({ page: `${layout.key}.html` }));
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ page: string }> },
) {
  const { page } = await params;
  const layout = SPLIT_LAYOUTS.find((each) => `${each.key}.html` === page);
  if (!layout) return new Response("Not found", { status: 404 });
  return new Response(
    `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex" />
    <title>${layout.title}: a Split, as web components</title>
    <style>
      /* The page's own: light, its type, and its Split's height. */
      :root {
        color-scheme: light;
      }
      body {
        margin: 0;
        font-family: system-ui, sans-serif;
      }
      .split-box {
        height: 28rem;
      }
      .words {
        padding: 1rem;
      }
      .above {
        margin: 0;
        padding: 0.5rem;
      }
    </style>
    <script>
      ${HOST}
    </script>
  </head>
  <body>
    <main id="app"></main>
    <script type="module">
      import "../clover/web-components/index.mjs";

      document.getElementById("app").innerHTML = ${JSON.stringify(
        splitHtml(layout, CONTENT),
      )}.replace(
        ${JSON.stringify(CONTENT)},
        new URL("../../mocks/paged/manifest.json", location.href).href,
      );
    </script>
  </body>
</html>
`,
    { headers: { "Content-Type": "text/html; charset=utf-8" } },
  );
}

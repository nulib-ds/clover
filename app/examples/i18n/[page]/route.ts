import { HOST, VIEWER_ADDED, viewerOver } from "docs/lib/example-page";
import { GREAT_WAVE, LANGUAGE_EXAMPLES } from "docs/lib/i18n-examples";

/*
 * The i18n page's examples (`content/docs/i18n.mdx`, `LanguageExample`): a page as a site
 * writes one, its Viewer over the catalog from the site's own mocks, with one call to
 * `initCloverI18n` before it (`docs/lib/i18n-examples.ts`). A page of its own, as Clover's
 * translator is one for a page: here each example has its own, and the docs page around
 * it keeps its language. It is in English (`lang="en"`), so a word of another language
 * carries that language's `lang`, and it takes the docs page around it as its own page's
 * CSS would (`HOST`). The elements are the package's build's, as a module, which gives
 * the call (`/examples/clover/…`). Files of the static export, kept out of search
 * (`noindex`, and no canonical link, so `scripts/check-site.mjs` passes them by).
 */
export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(LANGUAGE_EXAMPLES).map((key) => ({ page: `${key}.html` }));
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ page: string }> },
) {
  const { page } = await params;
  const shown = LANGUAGE_EXAMPLES[page.replace(/\.html$/, "")];
  if (!shown || !page.endsWith(".html"))
    return new Response("Not found", { status: 404 });
  return new Response(
    `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex" />
    <title>${shown.title}</title>
    <style>
      /* The page's own: light, its type, which Clover reads, and the Viewer the frame's height (\`fill\`). */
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
    </style>
    <script>
      ${HOST}
    </script>
    <script type="module">
      import { initCloverI18n } from "../clover/web-components/index.mjs";

      ${shown.call.split("\n").join("\n      ")}
    </script>
  </head>
  <body>
    ${shown.adds ? VIEWER_ADDED : viewerOver(JSON.stringify(GREAT_WAVE))}
  </body>
</html>
`,
    { headers: { "Content-Type": "text/html; charset=utf-8" } },
  );
}

<picture>
  <source media="(prefers-color-scheme: dark) and (prefers-reduced-motion: reduce)" srcset="https://raw.githubusercontent.com/nulib-ds/clover/main/.github/assets/hero-dark-still.svg">
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/nulib-ds/clover/main/.github/assets/hero-dark.svg">
  <source media="(prefers-reduced-motion: reduce)" srcset="https://raw.githubusercontent.com/nulib-ds/clover/main/.github/assets/hero-light-still.svg">
  <img alt="A Clover Viewer blown apart into its blocks on a Root, each block named in its edge, seen from a little below, showing the White bicycle catalog as a paged book: its Label, “Portfolio of illustrations showing the White bicycles : then and now”; its Body zoomed in on Page 24 of the spread of Page 24 and Page 25, its Then and Now annotations framed as Clover frames them, Now picked, the picture around it dimmed, and its Tip standing out of the Body saying “Now – Three generations of a family cycle along a lakeside path.”; Items, its views Page 20 and Page 21, Page 22 and Page 23, Page 24 and Page 25, Page 26 and Page 27, Page 28 and Page 29, Page 24 and Page 25 chosen, between its previous and next buttons; and a Panel of Annotations, under Page 24, “Then – Family rides in a two-horse surrey along a country road.” and “Now – Three generations of a family cycle along a lakeside path.”, Now chosen, a line from Now to its Tip on the Body, and About, its Metadata (Contributor, White Sewing Machine Company (Author); Date, 1896; Location, Ohio--Cleveland; Publisher, The White Sewing Machine Co.). Sliding out from under its right side, other media as options: a Canvas of the Nuremberg footage, Rudolf Hess annotated, its play button, and a Scene, the Esu shrine standing out of it." src="https://raw.githubusercontent.com/nulib-ds/clover/main/.github/assets/hero-light.svg">
</picture>

**An open IIIF viewer for research and discovery.** Design a user experience as
distinctive as your collections.

Clover builds accessible viewers for IIIF Manifests and Collections, in React or as web
components: a ready-made `Viewer`, and the parts it is made of, to compose your own. It is
a project of [Northwestern University Libraries](https://www.library.northwestern.edu/).

[Documentation](https://clover.iiif.library.northwestern.edu/docs) ·
[Repository](https://github.com/nulib-ds/clover) ·
[Issues](https://github.com/nulib-ds/clover/issues)

## Install

```bash
npm install @nulib/clover
```

React 18 and 19 are supported. The package is ES modules only.

## In React

The Viewer, with its `Default` template:

```jsx
import Viewer from "@nulib/clover";
import "@nulib/clover/styles.css";

export default function Item() {
  return (
    <Viewer iiifContent="https://api.dc.library.northwestern.edu/api/v2/works/3510cac2-1439-49f0-b30a-09ae19a0643d?as=iiif" />
  );
}
```

Another template, with its styles:

```jsx
import Viewer from "@nulib/clover";
import { Document } from "@nulib/clover/templates";
import "@nulib/clover/styles.css";
import "@nulib/clover/templates.css";

<Viewer iiifContent={url} template={Document} />;
```

Or a layout of your own, from the parts the templates are made of:

```jsx
import * as Clover from "@nulib/clover";
import "@nulib/clover/styles.css";

<Clover.Root iiifContent={url}>
  <Clover.Label />
  <Clover.Body />
  <Clover.Items />
</Clover.Root>;
```

## As web components

For a page without React. The elements bring their own styles, so there is no stylesheet
to add. With a bundler, import them once:

```js
import "@nulib/clover/web-components";
```

Or load them from a CDN, in the page's `<head>`:

```html
<script src="https://cdn.jsdelivr.net/npm/@nulib/clover/dist/web-components/index.umd.js"></script>
```

Then place the Viewer, or the parts:

```html
<clover-viewer
  iiif-content="https://api.dc.library.northwestern.edu/api/v2/works/3510cac2-1439-49f0-b30a-09ae19a0643d?as=iiif"
></clover-viewer>

<clover-root iiif-content="https://example.org/manifest.json">
  <clover-label></clover-label>
  <clover-body></clover-body>
  <clover-items></clover-items>
</clover-root>
```

If you serve Clover's files yourself, copy the whole `dist/web-components` folder.

## Entry points

| Import                                | What it is                                                                                                                                                      |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@nulib/clover`                       | The Viewer (the default export), and every part, hook and helper (named).                                                                                       |
| `@nulib/clover/templates`             | The templates: `Default`, `Document` and `Gallery`.                                                                                                             |
| `@nulib/clover/map`                   | `Map` and its helpers, as `@nulib/clover` exports them (`Clover.Map`).                                                                                          |
| `@nulib/clover/three`                 | `registerThreeEngine`, to draw a Scene with three.js, which you install.                                                                                        |
| `@nulib/clover/helpers`               | The helpers that read IIIF, without React, for a server, a build script or a worker.                                                                            |
| `@nulib/clover/<part>`                | One part on its own, `viewer`, `canvas`, `timeline`, `scene`, `pdf`, `items` or `primitives`, for a bundler that counts re-exports as used, as esbuild does.    |
| `@nulib/clover/web-components`        | `<clover-viewer>`, and every part as an element.                                                                                                                |
| `@nulib/clover/web-components/viewer` | `<clover-viewer>` alone, for a page that shows a Viewer and nothing else of Clover's.                                                                           |
| `@nulib/clover/web-components/three`  | three.js for the elements' Scene, bundled.                                                                                                                      |
| `@nulib/clover/mcp`                   | Clover's Viewer as an MCP App, for an MCP server of your own (below).                                                                                           |
| `@nulib/clover/pdf-worker.js`         | PDF.js's worker, for a site whose Content Security Policy refuses the one Clover starts to show a PDF: serve a copy, and give its address to `setPdfWorkerUrl`. |
| `@nulib/clover/pdf-decoders.js`       | PDF.js's image decoders, served beside that worker. Keep both names, and copy both again at each upgrade.                                                       |
| `@nulib/clover/styles.css`            | Every part's styles, and the `Default` template's.                                                                                                              |
| `@nulib/clover/templates.css`         | The other templates' styles.                                                                                                                                    |
| `@nulib/clover/base.css`              | For a look of your own, in place of both: the structure of every part and template.                                                                             |
| `@nulib/clover/spacing.css`           | Clover's margins, paddings and gaps, after `base.css`.                                                                                                          |
| `@nulib/clover/llms.txt`              | A guide for coding agents, for the version installed (below).                                                                                                   |

## Build with an agent

The package comes with a guide for coding agents, `llms.txt`, written for the version
installed: what Clover handles, how to use the Viewer and its templates, how to compose a
layout of your own, and where its types and its Custom Elements Manifest are. To have
your agent read it first, add a line to your project's `AGENTS.md` or `CLAUDE.md`:

```md
Before writing code with `@nulib/clover`, read `node_modules/@nulib/clover/llms.txt`.
```

## Clover for MCP servers

The package's command, `clover mcp`, is an MCP server for an agent such as Claude Code or
Codex: Clover's agent tools, which find the parts for what a page needs, write a layout's
code, and export a page and its annotations with the steps that put them online, and, in a
host that shows MCP Apps, IIIF content shown in the conversation, in Clover's Viewer or a
layout of its parts.

```bash
claude mcp add clover -- npx -y @nulib/clover@latest mcp
```

`@nulib/clover/mcp` gives a server of your own Clover's Viewer as an MCP App, so a tool
can show a IIIF resource in the conversation it is called from.
[Its README](https://github.com/nulib-ds/clover/blob/main/packages/clover/mcp/README.md)
has both.

## Learn more

- [Get started](https://clover.iiif.library.northwestern.edu/docs): a quick start, either way.
- [Viewer](https://clover.iiif.library.northwestern.edu/docs/viewer): its templates, and every prop.
- [Composing layouts](https://clover.iiif.library.northwestern.edu/docs/composing): layouts of your
  own, from the parts and hooks.
- [Styling](https://clover.iiif.library.northwestern.edu/docs/styling): colors, sizes and classes.
- [Glossary](https://clover.iiif.library.northwestern.edu/docs/composing/glossary): every
  component and helper, and the package's structure.
- [`llms.txt`](https://clover.iiif.library.northwestern.edu/llms.txt): the docs for AI
  agents, as Markdown, starting with what Clover handles, how to use the Viewer and how
  to compose a layout.

Clover 3.x, `@samvera/clover-iiif`, is deprecated and no longer maintained. Its docs are
kept on the same site, under
[Clover 3.x](https://clover.iiif.library.northwestern.edu/docs/deprecated-versions).

## License

MIT, © 2027 Northwestern University Libraries. See
[LICENSE](https://github.com/nulib-ds/clover/blob/main/LICENSE).

To show PDFs, the package carries [PDF.js](https://github.com/mozilla/pdf.js) (Apache-2.0),
changed and compiled for Clover's browsers, with what it uses of PDFium, Foxit's Symbol and
Dingbats fonts among it (BSD-3-Clause and Apache-2.0), OpenJPEG (BSD-2-Clause), Brotli and
qcms (MIT), and Adobe's character maps (BSD-3-Clause). Each license is in
`dist/THIRD-PARTY-NOTICES.txt`, whole.

## Credits

_The White Sewing Machine Company's bicycle catalog (1896), courtesy of Northwestern University Libraries; an Esu shrine, © 2025 Northwestern University; the Nuremberg judgment (1946), National Archives, via Wikimedia Commons._

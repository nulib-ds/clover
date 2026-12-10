# Default

The Viewer's own layout, drawn when it is given no `template`: Clover 3.x's Viewer, built
from 4.x parts. The title and the provider's logo over the Body (the thumbnail is About's, in the Panel; Mat, 2026-10-26); the thumbnail strip under the Body, whose
arrows are Previous and Next, headed by the titles of the view on the left (a dot
between a spread's two) and the position on the right (a Manifest read top to bottom or
bottom to top has the thumbnails in a column at the Body's start instead, as tall as the
Body, and the titles and position under the Body); and the information panel to the right of all three, the layout's
full height, scrolling within when its sections run longer. Downloads (the page's and the
Manifest's `rendering`) are listed from a Download button beside the panel's About heading.

The panel never stacks. As in 3.x it has its own space beside the Body, 24rem to start,
and the bar between them shares the width: drag it by its grip; click or tap it to step
the panel from its narrowest to 24rem to its widest and around again; or focus it and use
the arrow keys (Home and End for the limits). Dragged on past the panel's narrowest, the
bar slides the panel out of the way, fading, and past half its narrowest shuts it as its
toggle does; the toggle stops at the Split's edge meanwhile, where it waits once the panel
is shut. The Body keeps at least
16rem and the panel 14rem, and the width chosen is remembered. With no room
for both (about 31rem, a phone), the panel slides over the Body instead, leaving a strip
of the page uncovered: a click on the strip, Escape or its close button puts it away, and
a touch can drag it back off the way it came, flicked or past a third of its width.
The template measures its own width, so a narrow column of a wide page behaves the same.
So does its header: under 36rem the provider's logo keeps to the title's line, with the
Collection's line (where there is one) the whole width under it, and under 26rem the
logo is tucked away, as the panel's About shows the provider still (with `panel={false}`,
it keeps to the title's line instead). It queries its main pane,
`clover-template-default-main`, a container a page's CSS can query too.
The panel's toggle never fades with the other controls. While the panel is open beside the
Body it sits on the bar between them, level with the Body's controls; closed, or over
the Body, it is in the Body's top corner. It moves as it is pressed, and focus goes
with it.

```jsx
import Viewer from "@nulib/clover";
import "@nulib/clover/styles.css";

<Viewer iiifContent="https://example.org/manifest.json" />;
```

Given no template, the Viewer loads `Default` the first time it draws: one request before
the Manifest starts to load, and nothing drawn on the server. Its styles are in
`styles.css`, so it needs no `templates.css`. To have it up front and drawn on the server,
pass it: `template={Default}`, from `@nulib/clover/templates`.

| Prop               | Default                     | What it does                                                                                          |
| ------------------ | --------------------------- | ----------------------------------------------------------------------------------------------------- |
| `header`           | `true`                      | The title and provider over the Body; `"collection"` keeps a Collection's line alone, with no title.  |
| `headingLevel`     | `2`                         | The title's level; the panel's sections are a level below.                                            |
| `panel`            | `true`                      | The information panel and its toggle.                                                                 |
| `download`         | `true`                      | The downloads, from a Download button beside the panel's About heading, where there is a `rendering`. |
| `defaultPanelOpen` | `true`                      | Whether the panel starts open beside the Body; over it, closed.                                       |
| `panelToggle`      | `true`                      | The toggle while the panel is open beside the Body; shut or over it, it always shows.                 |
| `panelLayout`      | `"accordion"`               | The panel's sections as stacked boxes, or `"tabs"`.                                                   |
| `panelSections`    | All                         | Which of the panel's sections it may have; none with data, and there is no panel at all.              |
| `partOfCollection` | `false`                     | The panel's Collection section for the Collection the Manifest is `partOf`, fetched as it opens.      |
| `items`            | `"slider"`                  | The thumbnails: `"slider"`, `"list"`, `"grid"`, or `false`.                                           |
| `singleItem`       | `false`                     | The thumbnails even where the resource has one view.                                                  |
| `storageKey`       | `"clover-template-default"` | Where the panel's width is remembered; `false` forgets it.                                            |
| …                  |                             | Every `Clover.Root` prop: `request`, `canvasId`, `annotations`…                                       |

Size the Body with `--clover-body-height` (default `min(65svh, 40rem)`, the window's
smallest height where a browser knows it, else `min(65vh, 40rem)`).

The title is an `h2`, the panel's section headings `h3`s, and the headings inside them
`h4`s. On a page where the Viewer sits under an `h2` of its own, pass `headingLevel={3}`
and every heading moves down a level, so the page's outline stays true. With
`header={false}` there is no title, and the panel's sections take its place, at
`headingLevel` itself: under a page's `h1`, they are `h2`s.

To change it, follow the same four steps as every template:

1. On GitHub, open the [tag](https://github.com/nulib-ds/clover/tags) for the version you
   have installed, and copy this folder into your app.
2. In the files you copied, change `../../parts` to `@nulib/clover`, and each
   `../shared/…` to `@nulib/clover/templates`.
3. Rename `Default`, then make it yours.
4. Import `Default.css` after Clover's CSS, and hand it to the Viewer:
   `<Viewer iiifContent={url} template={MyViewer} />`.

The helpers it imports from `@nulib/clover/templates` are on
[Helpers](https://clover.iiif.library.northwestern.edu/docs/composing/helpers#templates).
The split is `Clover.Split`, `Clover.SplitPane` and `Clover.SplitHandle`, which you can
use for any layout of your own.

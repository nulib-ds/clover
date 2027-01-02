# Changelog

All notable changes to `@nulib/clover` are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the
project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

`@nulib/clover` is the composable 4.x Clover. The 3.x line,
`@samvera/clover-iiif`, keeps its own changelog on the repository's
[`v3` branch](https://github.com/nulib-ds/clover/blob/v3/CHANGELOG.md).

## Unreleased

## [4.19.0] - 2027-01-02

### Added

- **Put a page, and its annotations, online from a conversation.** Give
  `clover_export_layout` a `site`: your GitHub username and a folder (`nulib/great-wave`),
  or the web address of a folder of your own. The files are written for that place, and
  the answer has each one's address and the steps there, with links to where each is done
  on GitHub. There is no code to write, and no command or token. In a conversation
  the steps are over the list of files. `clover-layout.json` keeps the `site`, so a page
  you change later goes to the same address.
  [Export](https://clover.iiif.library.northwestern.edu/docs/agents/export) takes you
  through it.
- **Annotations you make in a conversation are a file of their own.** An export has
  `annotations.json` too, with every format but `css` and `link`: a IIIF AnnotationPage that
  says which Manifest it is on. With a `site`, its `id` is its address there, the page links
  to the file, and the React, web components and JavaScript files read it from its address.
  Each annotation has a number (`annotations.json#2`), which it keeps as you add others and
  take some out. Bring `clover-layout.json` back when you change them: it has the last
  number given, so that none goes to another annotation, and where one has gone since, the
  answer says which, once. It comes with them for a `site`, whatever format you ask for.
  Given another `site`, they go with the page, and have their own file again if it comes
  back. An export that would lose them all by mistake is refused, and says what to give. A
  Manifest or a Collection given as JSON has its address the same way. Somebody else's
  annotations, given as JSON, go online as a copy whose file says where it came from
  (`via`), and yours beside them are a set of your own.
- **Send a link, with nothing to put online.** Export a page with no `site`, and the
  answer has `online.open`, which opens the work in Clover's Viewer, on Clover's own site,
  with your annotations over it. `formats: ["link"]` asks for it alone, and in a
  conversation a button copies it. The link holds your annotations, so it has room for a
  few, in one set. Where they don't fit in its 2,000 characters, or your page reads them
  at an address beside the work, or nobody else's browser could open the work, as where
  its site lets no other site read its records, the answer gives no link, and says why.
  Works side by side with no annotations have a link each.

### Changed

- **An export takes what the preview was given.** Call `clover_export_layout` on Clover's
  MCP server with the resource, annotations, place, search or needs you gave
  `clover_preview_layout`, and it writes the layout that shows. Such a call was refused.
- **Annotations can be given as IIIF writes them.** The `annotations` of
  `clover_preview_layout`, and of an export, take those of an `annotations.json` as well as a
  text at a place. Either way each keeps the `id` it is given, so a set that is online goes
  back to its address.
- **A region of less than one pixel is refused**, where you give it in `annotations` or
  `at`. A region is in the Canvas's own pixels. One written in fractions of it
  (`[0.1, 0.2, 0.5, 0.5]`) was taken as it was, and marked a place too small to see.
- **An export says where a page online can't read the work by its address**: one that
  starts with `http://`, which no browser lets a page at `https://` read, or one that only
  your own computer or network answers. The page was written with no word of it, and
  opened on an error. Of works side by side on one site, it says too which is not there.
  Where a site gives Clover's server no record (401 or 403), it says to open the page once
  before you send it. All of this is said of each work a story goes on to, and of
  annotations your page reads at an address, as the page opens without those and says
  nothing. An export checks 24 addresses at the most, where it checked one on every site,
  and says how many it left unchecked. Your page may have more.
- **A file's text has a button that copies it**, where the app saves no files. It was to be
  selected in its box, which the keyboard alone could not do.
- **Annotations your page adds are listed before the Manifest's own.** Those you give a
  `Viewer` or a `Root` in `annotations`, and those a link or an AnnotationPage opens
  (`iiifContent`), come first on each Canvas: in `Annotations`, in the menu on the Canvas,
  and in their numbers. They came after every one the Manifest has. In code,
  `useAnnotationPages()` and `clover.annotationPages()` give the pages in that order, and a
  `Transcript` reads text you add before the Manifest's: find a page by its `source`, never
  by its place.
- **Annotations added in a conversation join those a layout has.** Bring back a layout with
  annotations of your own, and `clover_preview_layout` adds the new ones after them, in the
  same set, the others keeping their numbers and their address. It made a second set, which
  was not always listed. For a set apart, give the layout a second AnnotationPage. The view
  opens at the new one, as it did, but the layout you get back, and a page exported from it,
  opens where it did before you added any: give the place as `at` for it to open there.
  Where the annotations are all the layout shows, the view opens at the first of them still.
- **Annotations exported as what a layout shows are `annotations.json`.** They were
  `annotation-page.json`, `annotation-collection.json`, `annotation-list.json` or
  `layer.json`. And the first of several files of one type has no number: `manifest.json`,
  then `manifest-2.json`.
- **A layout whose `annotations` Clover can't read is refused.** The tools wrote its page or
  its code, which showed none. Give an AnnotationPage or its address: the `layout` that
  `clover_preview_layout` answers with has one. Where all that is missing is a `type`, an
  annotation's `id` or a Presentation 2 list's `@context`, it is put in, and words given as
  an annotation's `text`, as a `body` that is only text, or by their languages, are put in a
  body Clover reads. Annotations given as the `resource` are read the same way. Two pages
  with one address that are not the same are refused, as are two annotations of one page with
  one number (`annotations.json#2`), and JSON that is no IIIF resource Clover opens.
- **The server is some 41 kB larger**, gzipped, for what is added here: the budget of the
  command, `clover mcp`, is 383,000 B, from 342,000, and the hosted service's 376,000 B,
  from 335,000. The page it loads in a conversation is 2 kB larger, and its budget 1,120,000
  B (`mcp/build/size-budget.json`). The `Viewer` and the parts that show annotations are at
  most 0.16 kB larger to first view, for the order above and the fix below, and the budgets
  that crosses are raised to the next 50 B (`build/size-budget.json`): the Default
  template's are 93,950 B, and 110,150 to first view, and `<clover-viewer>`'s 121,800.

### Fixed

- **An export of a Viewer with `parts` given as `null` is written.** On Clover's MCP server
  it failed with "Cannot read properties of null".
- **An annotation on several places opens by its address.** A page of annotations whose
  every `target` is a list of places was an error, "The annotations name no Manifest",
  though each place named one. The Manifest is the first that a place names.

### Documentation

- **Export is a page of its own**, under AI + MCP: how far to go, a link to send now, a page
  online with GitHub, your annotations at an address of their own, a site you already have,
  and how to take a page down. Build is for developers now, and links to its old sections go
  on to where they are.
- **A link to a part of the same page stops below the header** in Firefox, and in Safari from
  the keyboard, as it does in Chrome. The heading it goes to was behind the header.

## [4.18.3] - 2026-12-31

### Fixed

- **A dark accent shows on the media player** (nulib-ds/clover#460). The player is dark on
  every page, and took the page's `--clover-color-accent` as it was. In black, a full volume
  slider looked like no slider at all, what had played was lost on the bar, and a button
  under the pointer looked as it does at rest. A dark accent is lightened there now, in its
  own hue, to at least 3:1 on the player's dark (WCAG 1.4.11): the sliders, the buttons
  under the pointer or focused, the seek bar's marks and the Captions menu. A PDF's seek bar
  does the same. The rest of the page keeps your accent, and a lighter one is as it was.
  Clover's own blue is a touch lighter on the player, `#1a6ccb` for `#0065c3`, as it was
  2.9:1. Browsers before Chrome 119, Safari 18 and Firefox 128 show the accent as before.

  To choose the color yourself, set the new `--clover-player-accent`, which is used as you
  give it. Keep it 3:1 or more on `#1a1d1e`, and 4.5:1 under the buttons' white glyphs:

  ```css
  :root {
    --clover-color-accent: #000;
    --clover-player-accent: #b0487a;
  }
  ```

  If you set `--clover-color-accent` on `.clover-canvas-media` to get round this, it still
  works, and you can set `--clover-player-accent` in its place.

  A page with a recording or a PDF loads about 0.1 kB more. Budgets raised to the next 50 B
  over what is measured (`build/size-budget.json`): a Timeline to first view 60,700 B gzip,
  and a PDF 59,400.

## [4.18.2] - 2026-12-31

### Added

- **Clover MCP shows a PDF in the conversation.** Where a Canvas paints a PDF, its pages are
  there to read, with their words, links and seek bar, where there was a line saying that
  the PDF could not be loaded. There is nothing to set.

  Clover's server reads the file for the view, so a PDF shows whether or not its own server
  lets other sites read it, up to 256 MiB. Where that server gives a file only whole, it is
  up to 16 MiB, and has to come within 30 seconds. Where an assistant's app lets the view
  start no worker, which reading a PDF takes, the view and the conversation say so, with a
  link that opens the file. A server of your own, built with `CloverUIResource`, does not
  give its view what reads a PDF, so there it is still that link.

- **`clover_preview_layout` opens a PDF at a page.** `pdfPage`, 1 being the file's first, is
  a place as a region or a time is: in `at`, in each of `annotations`, and in each of
  `compare`. So an answer found on page 131 of a report opens there.

- **A link, an annotation and a Manifest's `start` can name a page of a PDF.** `Viewer`,
  `Body`, `Canvas` and `Pdf` open a Canvas that paints a PDF at the page a IIIF content state
  or a `start` names, and picking an annotation goes to its page. It is named as a PDF's own
  address names one, in the target's fragment (`…/canvas/1#page=131`) or in a
  `FragmentSelector`:

  ```json
  {
    "type": "SpecificResource",
    "source": "https://example.org/report/canvas/1",
    "selector": {
      "type": "FragmentSelector",
      "conformsTo": "http://tools.ietf.org/rfc/rfc3778",
      "value": "page=131"
    }
  }
  ```

  The first page is 1, whatever is printed on it, and a page past the last is the last. The
  Document template opens its full viewer there. A content state that Clover writes
  (`onContentStateChange`) still names the Canvas alone.

  It is 0.1 kB more, gzipped, at the most, of any page with a view. Budgets raised to the
  next 50 B over what is measured (`build/size-budget.json`), among them, to first view,
  `Pdf` 59,300 B gzip, the Default template 110,000, Document 118,900, the Gallery 58,800
  and a `Canvas` 56,100.

- **Works side by side have a title and a line about each, in Clover MCP.** Give
  `clover_preview_layout`, or a layout of several `resources`, a `title` ("Homer's women by
  the sea") and `context`, a list with a line for each: who made it, when, and why it is
  there. The title is the heading over them, a page's `h1` when exported, and each line is
  under its picture. Places to `compare` take both, and so does a gallery of more than four.
  Until now a title for two to four was left out.
- **An assistant knows what is on screen.** Clover MCP's app tells it which Canvas is in
  view and which page it faces in a book, the region or the time, the annotation picked, and
  how many results a search found or that it found none. "Read me this page" and "what is
  this?" have an answer.
- **An export says which site would refuse its page.** `clover_export_layout` asks each
  resource's site whether another site's page may read it, and names one that says no. A
  page over it opened on "Error loading resource." with nothing to warn you.

### Changed

- **On a phone, a layout from Clover's tools has its words under the picture.** The
  annotations, a search's results, the contents, a transcript, the record and its credit
  were behind the panel's button. They are under the picture now where the two do not fit
  side by side, a long list in a box that scrolls. It is in the stylesheet of the layouts
  `clover_preview_layout`, `clover_compose_layout` and `clover_export_layout` write; `Split`
  itself is unchanged. To keep a pane behind its button, give its `SplitPane` a `float` of
  `auto`.
- **`clover_export_layout` writes no page or code with no resource named.** It wrote them
  over the sample book from Clover's docs, without saying so. Give the layout its `resource`
  or `resources`: an assistant that showed one as JSON puts it back first.

- **An annotation's text over a Canvas matches the buttons there.** Its popover, at the
  annotation's box or at its mark on a recording's seek bar, is on the controls' own fill
  in their glyph color, `--clover-color-control` and `--clover-color-control-glyph`. It
  took the page's `--clover-color-primary` and `--clover-color-secondary`, so on a dark
  page it was light over dark buttons. On a light page with Clover's own colors, only the
  count and arrows between several annotations at one mark change: white, as the words are,
  in place of gray. If you set those two control colors, keep them at least 4.5:1 apart, as
  they hold text now.
- **Clover MCP titles what it shows for what it holds.** `clover_preview_layout` takes a
  `title`, for a gallery of more than four resources and for the annotations an assistant
  adds: "Winslow Homer's watercolors". With none, a gallery is titled by its first items
  ("The Gulf Stream; The Water Fan +6") and annotations by the first one's words. Both
  were "From this conversation".
- **`clover_export_layout` needs a `title` for `index.html`**, unless the layout's heading
  writes its own words. The page was titled "Clover" without one. If you ask for `html`,
  or name no `formats`, give a `title` that says what the page shows.
- **Clover MCP no longer says that a web page shows any PDF.** Its answers, the code it
  writes and the files it exports say that a page shows one only where the PDF's server
  lets other sites read it (CORS), which many archives' servers do not, and that a copy on
  the page's own site, where its rights allow one, shows.
- **A PDF read through a `fetch` of your own, or with `credentials: "omit"`, shows its first
  page before the rest has come**, as any other does. Your `request.fetch` is asked for the
  file whole and, with a `Range` header, for parts of it, each with an `Accept` that names
  `application/pdf`. One that passes no `Range` on still works: the PDF then shows once the
  whole file has come.
- **The page Clover MCP loads in a conversation is 13 kB smaller**, gzipped: 1,117 kB. PDF.js
  comes after it, from the server, as a PDF is first shown. A server that keeps to a budget
  of its own for what `CloverUIResource` answers with has that much more room. The page's
  budget is 1,118,000 B, from 1,131,000 (`mcp/build/size-budget.json`), and, for what is
  added and fixed here, the command's is 342,000 B, from 331,000, and the hosted service's
  335,000 B, from 324,000.

### Fixed

- **TypeScript knows `Clover.Map`.** With `import * as Clover from "@nulib/clover"`, or
  `import { Map }`, it said that `Map` does not exist, though the map worked. Only
  `@nulib/clover/map` had its type. If you added a cast or a `@ts-expect-error` for it, take
  it out.
- **A picture from a site with no CORS header has an empty `alt`.** The Canvas shows one in
  an `img` of its own, which had no `alt`, so a screen reader could read its file's name
  after the view's own (WCAG 1.1.1). Nothing to change.
- **A film's captions stay clear of the labels over its seek bar.** Pointed at or pressed,
  an annotation's mark on the seek bar opened its label over the captions, and over the
  very words it repeats (nulib-ds/clover#573). The captions stay above it now, as they do
  above a chapter's. While its words are up as a caption, the label gives its time alone,
  and an annotation that follows the picture waits to show its words there while its mark
  shows them. Where several share a mark, Previous and Next stay where they were pressed,
  and a label left open by a press goes as the pointer comes to the seek bar. Nothing to
  change.
- **A place among several ("1 / 2") is level with its arrows** in Contents, in the list of
  places a content state names, and at a mark on a seek bar.
- A `Timeline` loads 0.2 kB more to first view, gzipped, and `base.css` is 0.1 kB larger.
  Budgets raised to the next 50 B over what is measured (`build/size-budget.json`): a
  `Timeline` to first view 60,600 B gzip, and `base.css` 20,550.
- **A gallery made by Clover MCP shows a picture for each work.** Given more than four
  `resources`, `clover_preview_layout` showed a blank tile for any whose Manifest names no
  `thumbnail`, as the Art Institute of Chicago's do. It uses the work's own first image
  now, from its image service, so each is asked for at a size that fits its tile. The
  answer gives each one's `thumbnail`, for a gallery an assistant exports, and all three
  layout tools say so when a Collection they are given has members with none. Nothing to
  change.
- **What an assistant says of a work is beside its picture.** Given `annotations` and no
  `layout`, Clover MCP's `clover_preview_layout` opened the Viewer with them folded away at
  the foot of its Panel, and with a part of the record in `needs` it showed them nowhere. It
  sets them beside the picture now, over the record's summary, its facts and its credit,
  whatever else is asked for, and an export of that layout has them too. Where up to eight images are shown
  and some have no annotation, the answer says which, so that the assistant can say why each
  is there. A `layout`, a template or the Viewer asked for by name is shown as before.
  Nothing to change.
- **A PDF's scanned pages show in Firefox in a frame whose policy lets no WebAssembly run.**
  Pictures packed as JBIG2 or JPEG 2000 were left out there.
- **`clover mcp` no longer warns of a possible leak** (`MaxListenersExceededWarning`) when
  several views in a conversation ask it for things at once.
- **A page that holds the Canvas itself is asked only for another.** Where `canvasId` is
  yours to change, `onCanvasChange` was called for the Canvas already shown too, each time a
  chapter, a transcript's line or another place on it was chosen. A site that adds each call
  to the browser's history had the same Canvas in it over and over, so Back seemed to do
  nothing. Nothing to change.
- **A large file no longer ends Clover MCP's connection.** Over stdio, as in Claude Desktop
  and Claude Code, a photograph of more than about 7.8 MB closed it, and every tool failed
  until a restart. A 3D model of more than 16 MB could not be shown anywhere. A
  file of up to 64 MB comes in parts now, and so does a film, a recording or a PDF of up to
  16 MB whose site gives it only whole, which closed the connection too. Nothing to change.
- **Clover MCP says what it cannot do.** `clover_suggest_layout` answered that a need was
  handled when Clover has nothing for it (visitors annotating a work, saving annotations,
  slower playback) or when the work has none of what was asked for (a map, where it names no
  place). The first is under `unknown` and the second under `unmet`, each with why, and the
  layout leaves out a part with nothing to show.
- **The controls no longer cover works side by side.** In a layout Clover MCP fits to two to
  four, each picture has one button that opens them, and each its credit under it.
- **Clover's tools ask for a `Tab`'s `label`.** `clover_compose_layout`,
  `clover_preview_layout` and `clover_export_layout` answered that a `Panel` held with a
  `Tab` that had none, or a blank one. They say at its place what is missing now, as they do
  for an `Inset`, and for a `Tip` too. A `Tab` with no `value`, or with the same one as
  another, is given its own, from its label, with a note. If you saved such a layout, give
  each `Tab` a `label` (nulib-ds/clover#540).
- **Every tab in a `Panel` has a name, and opens.** In React a `Tab` with no `label` had no
  name, and one with no `value` showed nothing when pressed. One with no `value` goes by its
  place now ("0" for the first), and one with no `label`, or a blank one, is named by its
  `value`, as `<clover-tab>` was with no `label` at all (WCAG 4.1.2, 2.1.1). Types still ask
  for both. Nothing to change.

## [4.18.1] - 2026-12-28

### Added

- **A PDF has a seek bar.** Along the foot of its pages it has the page in view
  ("3 / 137"), a slider through all of them, and Previous page and Next page. Point at the
  slider, or drag it, and a small picture shows the page there, with its own label where the
  PDF gives it one ("iii"). It goes through the pages of the one PDF, and `Items` still goes
  from Canvas to Canvas, so neither is taken for the other.

  It is in the PDF's view itself, so a `Viewer`, a `Body`, a `Canvas` and `Pdf` all have it,
  in React and as elements, with nothing to set. With the slider focused, Right or Down
  goes on a page, Left or Up goes back one, Page Down and Page Up go a tenth of the pages,
  and Home and End go to the first page and the last. A PDF of one page has no bar, and
  `controls={false}` leaves it out with the rest. In Document it is there once a PDF is open,
  over the way back to the pages.

  The bar is `.clover-pdf-seek`, on the controls' own colors, its rail as tall as
  `--clover-transport-track` says there. Its strings, in every locale, are `pdfPage`,
  `pdfPreviousPage` and `pdfNextPage`.

  What shows a PDF is 2.9 kB larger, gzipped, and still loads only as a PDF opens: `Pdf` by
  itself is 59 kB to first view, and `<clover-pdf>` 110 kB. A `Timeline` loads 0.5 kB more,
  and any other page less than 0.1 kB. Budgets raised to the next 50 B over what is measured
  (`build/size-budget.json`), among them, to first view, `Pdf` 59,200 B gzip, a `Timeline`
  60,350, the Default template 109,900, Document 118,800, the Gallery 58,750 and a `Canvas`
  by itself 56,050; and `base.css` 20,450. The page Clover's MCP server loads in a
  conversation is 3 kB larger, 1,130 kB, and its budget 1,131,000 B
  (`mcp/build/size-budget.json`).

### Changed

- **A PDF's page count is in its seek bar**, no longer first among the controls over its
  pages. A rule of your own for it there, `.clover-canvas-controls .clover-pdf-place`, is
  `.clover-pdf-seek .clover-pdf-place` now.
- **The slider's rail is a sheet of its own, `styles/rail.css`**, for a recording's seek bar
  and volume, an animation's seek bar and a PDF's. It loads with their code, as the sheets
  of what loads on demand do. A server's page that imports Clover's sheets one at a time
  takes it beside `styles/media.css` or `styles/pdf.css`.

### Fixed

- **A link in a PDF goes to its page while the pages are still scrolling.** Pressed just
  after a key had set them going, in Chrome, Edge and Safari they went on from the link's
  page with what was left of that scroll, and could stop at another.
- **Home and End are no longer lost in a PDF.** On a busy computer, Chrome and Edge could
  drop the key's scroll before it moved, and the pages stayed where they were.

## [4.18.0] - 2026-12-27

### Added

- **Clover shows PDFs.** Where a Canvas paints a PDF and nothing else, a `Viewer`, a `Body`
  and a `Canvas` show its pages, in every browser Clover supports, with nothing to install.
  Such a Canvas was empty before. Where one paints several PDFs, or a `Choice` of them, the
  Views menu among its controls offers each. The pages scroll in one column, with a
  Canvas's zoom, reset, full screen and About, the page's place ("3 / 137"), and Open,
  which opens the file in a new tab, where the browser's own viewer can save it, print it
  and fill in its forms. The browser's keys scroll the pages, and plus, minus and 0 zoom
  them.

  `Pdf` shows one by itself, or in a layout of your own: a Manifest's first Canvas that
  paints a PDF, the Canvas a content state names, or one you hand it (`canvas`). In a `Root`,
  given nothing, it shows the Root's view where that is a PDF, and nothing where it is not,
  so a layout whose views vary takes `Body`.

  ```jsx
  import { Pdf } from "@nulib/clover";
  import "@nulib/clover/styles.css";

  <div style={{ height: "80vh" }}>
    <Pdf iiifContent="https://example.org/report/manifest.json" />
  </div>;
  ```

  ```html
  <clover-pdf
    iiif-content="https://example.org/report/manifest.json"
  ></clover-pdf>
  ```

  In React it is as tall as the box that holds it. `<clover-pdf>` is `--clover-body-height`
  tall, `60vh`, or as its own style says.
  - **Its words** can be selected, copied, and found with the browser's own Find. A drag
    goes by the words nearest to the pointer, so one that begins beside a line, or goes
    down a margin, takes the lines it passes. The words lie unseen over the page's
    picture, whatever colors, borders or spacing your own CSS gives your text. A screen
    reader reads them as the PDF's tags say: headings, lists, tables with their headers,
    figures with their alternative text, notes and quotations, each passage in its own
    language. A PDF with no tags is read in the order its pages paint it, but for a line
    of Hebrew or Arabic, which is read from its right. Words a PDF paints twice in one
    place, for a bolder look, are read, found and copied once. What is typed in a form or
    noted on a page is read after its label, as is whether a box is ticked. Nothing can be
    filled in here.
  - **Its links** open an address in a new tab, and go to a page of the PDF within it. One
    that does anything else, an attachment, a script or a form's reset, is left as words.
  - **In Document, a work that is one PDF opens ready to read**, in the full viewer, with
    focus left where it was. Closed, it stays closed until another resource comes. A PDF
    among other pages is held still, its first page showing, until Enter or a press opens
    it.
  - **What stays as it was.** A renderer of your own for `application/pdf` still goes
    first: take it out to have Clover's. A Canvas that paints a PDF beside something else,
    or offers one in a Choice with a picture, shows its pictures alone, and so do several
    Canvases in one view. An image with an image service is still that service's picture,
    though its `format` is its file's `application/pdf`. A PDF given as a `rendering` is
    still a link in `Download`.
  - **To set and to style.** `headingLevel`, on `Pdf`, `Body` and `Canvas` (`heading-level`
    on their elements), is the level of a PDF's first headings, 3 by default: give it the
    level below the heading over it, as you do the `Viewer`, whose templates give it the
    level under their own title. `open` joins `controls`' keys, so
    `controls={{ open: false }}` leaves Open out. A `Body` that shows a PDF has
    `data-renderer="pdf"`; its view is `.clover-pdf`, its column of pages
    `.clover-pdf-pages`, each page `.clover-pdf-page`, a page's words `.clover-pdf-text`, a
    link in them `.clover-pdf-link`, and Open is `.clover-canvas-button` with
    `data-button="pdf-open"`. A server's page that imports Clover's sheets one at a time
    takes `styles/pdf.css`.
  - **Its server** needs a CORS header, `Access-Control-Allow-Origin`, as a Manifest's
    does. Without it the view says that the PDF could not be loaded, with Open beside it. A
    long PDF shows its first page before the rest has come where the server also answers
    `Range` requests, and lets your page see that it does. These four headers are all it
    takes:

    ```http
    Access-Control-Allow-Origin: *
    Access-Control-Allow-Headers: Range
    Access-Control-Expose-Headers: Accept-Ranges
    Accept-Ranges: bytes
    ```

    Otherwise it shows once the whole file has come, as it does where your `request` has a
    `fetch` of its own or `credentials: "omit"`. Where a request fails, or the server is
    too busy to answer (`429`, or an error of `500` or more), Clover asks again for the
    part of the file it lost, a few times, and the rest of the PDF stays as it is
    meanwhile. A page whose part still doesn't come says that it could not be loaded, and
    shows once it does: it is asked for again as other pages come into view, and as the
    browser is back online.

  - **A strict Content Security Policy** allows the PDF's host in `connect-src`, and
    `blob:` in `worker-src` for the worker that reads it (in `child-src` too, for Safari
    before 15.5). Web components start that worker from a file beside their own, so from
    your own site they need only `'self'` there. `'wasm-unsafe-eval'` in `script-src` lets
    WebAssembly decode scanned pages; without it Clover brings decoders in JavaScript, 131
    kB gzip more to load. To allow no `blob:`, or where your page asks for Trusted Types,
    serve `@nulib/clover/pdf-worker.js` and `@nulib/clover/pdf-decoders.js` from your own
    site, side by side and by those names, and say where the first is. Copy both again at
    each upgrade: an earlier version's worker shows no PDF, and the console says so.

    ```js
    import { setPdfWorkerUrl } from "@nulib/clover/pdf";

    setPdfWorkerUrl("/scripts/pdf-worker.js"); // or a TrustedScriptURL of your policy's
    ```

  - **What it loads.** Clover carries PDF.js (6.5.438) and loads it only as a PDF opens: 64
    kB gzip, its worker 383 kB, then an image decoder, a font or a character map where the
    PDF needs one. Before that, `Pdf` by itself loads 56 kB to first view, and
    `<clover-pdf>` 107 kB. The package is 10 MB larger, unpacked, and an app that bundles
    Clover finds PDF.js, its worker, its decoders, its fonts and its character maps among
    its own build's files, each loaded only as a PDF needs it. The licenses of PDF.js and
    of what it carries are in `dist/THIRD-PARTY-NOTICES.txt`. Clover's MCP server leaves
    PDF.js out, so in a conversation a view of a PDF says that it could not be loaded, with
    Open beside it.

  `Pdf` and `setPdfWorkerUrl()` are in `@nulib/clover`, and in an entry of their own,
  `@nulib/clover/pdf`.

- **Print.** With `print`, Download ends in Print. It opens the resource in a new tab, laid
  out for paper, and the browser prints it, or saves it as a PDF. A cover has the
  resource's own words, its rights and who provided it. A page follows for each Canvas
  whose image can be printed. Where a Canvas's text is placed on its image, line by line,
  as OCR is, the words lie under the image, out of sight, so the PDF can be searched and
  read aloud. A transcription of the page as a whole isn't in it. Give it to a `Viewer` in
  any template, or to a `Root`.

  ```jsx
  <Viewer iiifContent={url} print />
  ```

  ```html
  <clover-viewer
    iiif-content="https://example.org/manifest.json"
    print
  ></clover-viewer>
  ```

  In This page it prints the Canvases in view, and in All pages the whole Manifest. The
  cover lists under "Not included" what has no image to print, a film or a 3D model, and
  any page whose image did not load. An image with no image service prints only where its
  `width` and `height` are given and neither is over 1,600 pixels. Where no image can be
  printed, Print isn't offered. Images behind a sign-in print once someone is let in to
  them. It is off unless you ask for it: Clover reads no license, so turn it on only for
  what may be copied.

  `onPrint(canvases, event)` tells you of each press first, and `event.preventDefault()`
  keeps Clover's view closed, for a page that makes its own PDF. From the elements it is
  `clover-print`, an event you can cancel. `useHasDownloads()` counts Print too. The agent
  tools give it where a need asks for it: "a print button", "save as PDF".

  The new tab keeps your page's Content Security Policy. If `img-src` allows your own images
  only by `'self'`, name your origin as well: some versions of Firefox (148, not 163) refuse
  them there otherwise.

  In an `iframe` with a `sandbox`, give it `allow-popups` and
  `allow-popups-to-escape-sandbox`. Where the new tab can't be opened, or its pages can't
  be put in it, Clover closes it and says so beside Print.

  Its code is 8 kB gzip, and loads as Print is pressed. `Download` is 0.8 kB larger for it.

### Fixed

- **Focus goes on to the next view.** Where focus was on the view, a link followed to a
  recording or a Scene, or another `iiifContent`, could leave it on the page, so the next
  Tab began again from the top (WCAG 2.4.3). It goes on to what takes the view's place now,
  the next view or the alert that says why there is none, and waits on the Body until that
  comes. So does focus on what goes with its resource, a thumbnail, a link or a section in
  the Panel, a control in Document's toolbar, and on a placeholder's button, where a link
  or your own code (`clover.goTo()`, with a region) opens the view behind it. Focus you
  move elsewhere meanwhile stays there, and a view never takes focus that was not on the
  last one. It is so in every template, in a layout of your own, for a Canvas, a Timeline
  or a Scene by itself, and as web components. It is so too where the view changes by
  itself, as a recording plays on into the next Canvas, and where a Canvas, a Timeline or a
  Scene in a `Root` is given an `iiifContent` of its own, or has it taken away. In a Root
  with no Body, a list or a Timeline alone, it waits on the Root's own element, which has a
  `tabindex` only while it holds focus. It never goes to another resource's view inside
  that Root. Nothing to change.

- **A control of your own in a `<clover-body>` keeps focus as the view changes.** The element
  moves it into the view's controls and back, and focus on it was left on the page (WCAG
  2.4.3). Nothing to change.

- **A placeholder's button, and Document's Next and Previous, keep focus as they are
  pressed.** A placeholder's button as an element, or as its film opened, and Next and
  Previous in Document's full viewer, left focus on the page for a moment. The first left
  it there for good where the controls' tray had yet to load (WCAG 2.4.3). It goes with the
  button now. So does focus on a control as More takes its place, where
  `collapseControls="always"` has it. Nothing to change.

- **Focus stays on a recording's controls from a video to a sound.** Where one follows the
  other in one Canvas, as each ends, say, focus on its controls went to the page. It goes
  to the next one's Play now (WCAG 2.4.3). Nothing to change.

- **In Document, focus on a page's own control stays there as the full viewer opens.** The
  page took it back from the control, a map's button, say, as it came into sight (WCAG
  2.4.3). Nothing to change.

- **The Panel's drawer closes with its last section.** On a page too narrow for the Panel
  beside the Body, it stayed open with nothing in it where another resource failed to load,
  or a view had none of its sections, and kept the Body out of reach under it (WCAG 2.1.1,
  2.4.3). Nor does it open on nothing now, where the Panel's code comes after the resource
  has failed. While the next resource loads it stays, with its close button. So in Default,
  in Document, in the Gallery's full viewer, and in a `Split` of your own whose pane holds
  nothing but a `Panel`. As a Panel goes from beside a view that broke, focus in it goes to
  the alert that says so. Nothing to change.

- **What a drawer, a lightbox or a filled window covers is out of reach in browsers with no
  `inert`.** In Chrome and Edge before 102, Firefox before 112 and Safari before 15.5, Tab
  went on into the page under it, and a screen reader read that page (WCAG 2.4.3, 2.4.11,
  4.1.2). Those browsers alone load what does the same. Nothing to change.

- **The Gallery's full viewer keeps the keyboard in older browsers.** With no panel
  (`panel={false}`), in Chrome and Edge before 105, Firefox before 106 and Safari before
  17.4, Tab past its last control, or Shift+Tab before its first, came to a stop with no
  name and nothing to see (WCAG 2.4.3, 2.4.7). And in Safari 15.4, closing it left focus on
  the page. Nothing to change.

- **In Document, a screen reader's press on a page opens it.** A press that no pointer
  began, as a screen reader's is, did nothing on a page's picture (WCAG 2.1.1). Nothing to
  change.

- **A view that can't load says so to a screen reader.** "This image could not be loaded.",
  and a recording's or a Scene's words like it, were in a live region that was hidden until
  then, so a screen reader could miss them (WCAG 4.1.3). The region is always there now,
  empty until there is something to say. Its words are in a `[role="status"]` inside
  `.clover-body-unloadable`, where that box was the status itself: change a selector or a
  test of yours that looks for the role on the box.

- **A view whose code cannot be loaded says so.** Where the network failed as a Body asked
  for a Timeline's code or a Scene's, or as a `Canvas`, a `Timeline`, a `Scene`, a `Map` or
  `Items` by itself asked for its own, the error went through the page, and took what it
  renders around the view too. An alert stands in the view's place now, as for a resource
  that could not be loaded. Nothing to change.

- **A view that breaks does not stand in the way of the next.** Once a Canvas or a Scene had
  failed as it rendered, its error stayed in place of every one after it. The next one shows
  now, and focus that was on the one that broke goes to its alert (WCAG 2.4.3). Nothing to
  change.

- **A Manifest with nothing to show is not announced as "Item 1 of 0".** A Root given one in
  place of another said so to a screen reader (WCAG 4.1.3). It says no place now. Nothing to
  change.

- **A provider with no logo leaves no empty link.** In the Default and Document templates'
  headers, and anywhere a `Provider` holds a `Logo` alone, one with a homepage and no logo
  was a Tab stop with no name and nothing to see (WCAG 2.4.4, 4.1.2). It is left out there
  now, and About still names it. What a `Provider` holds is judged again as it changes: its
  name beside a missing logo may come and go, and a part of your own may come late. Nothing
  to change.

- **A link back into a Canvas frames its region.** From a picture to a recording, say, and
  back by a link to a part of the picture, the region could go to the view that had gone, and
  the picture opened whole. It waits for the next one now. The handle `onReady` gives you says
  so too: once its view has gone, `fitCanvasRect()` is `false` and `getCanvasRegion()` is
  `null`.

- **A link to a moment in a recording starts there.** Where your page moves the Canvas itself
  (`onCanvasChange`) and takes a moment to, as a router does, the link's time went to the
  view still showing, and the recording began at its start. It waits for the Canvas it names
  now. Nothing to change.

- **What a server rendered is taken up as it is.** React rendered some parts again in the
  browser, and logged "Hydration failed because the server rendered HTML didn't match the
  client": a `Canvas` given its Canvases, a part in a `Root` whose server already had its
  code, and, on React 18 with a server that waits for its parts, as Next.js does, one whose
  code came after its Root had loaded. A `Split`'s handle could log "Maximum update depth
  exceeded". Both sides say the same now. Nothing to change.

- **A map no longer waits without end for its worker.** Where a browser neither started a
  worker from a `blob:` URL nor refused it, a map stayed loading. After half a minute it says
  that it could not be shown, and the next map asks again. Nothing to change.

- **A Canvas that paints a PDF is never asked for as a picture.** A body with a `format` that
  is no image's (`application/pdf`) and no `type` was taken for an image, so its thumbnail
  was a request for the PDF and a broken picture. It is passed over now, as one typed `Text`
  was, and a thumbnail the Canvas gives still shows. Nothing to change.

- **A Presentation 2 image whose `format` is its source file's shows.** An image service's
  picture of a PDF's page, under `application/pdf`, was read as text, and the Canvas was
  empty. Nothing to change.

- **A link to a `Timeline` or a `Scene` opens it in the viewer.** A `linking` annotation to
  one, typed as Presentation 4 types them, opened its `id` as a page in a new tab. It goes
  there now, from the Canvas and from the Annotations list, as a link to a Canvas does. A
  place on the map that belongs to one shows its accompanying Canvas's picture. Nothing to
  change.

- **A `null` in a Presentation 4 resource no longer takes the viewer down.** With one among
  a Canvas's annotation pages, or among a page's annotations, or with a single one of
  either where a list goes, the viewer broke as that Canvas came into view. The rest of the
  resource shows now. `Metadata` passes over a `null` among its pairs too. Nothing to
  change.

- **A `Choice`'s items inside a `SpecificResource` are named and played.** Each was listed
  by its number alone unless the `SpecificResource` had a label, and one this browser can't
  play could be the one a Canvas started on. Nothing to change.

- **A resource given as an object with no `id` is told from the next.** A Presentation 2
  object (its id is `@id`), or one with none, was taken for the one before it, so a
  `Canvas`, a `Timeline`, a `Scene`, `Items` or a `Root`'s `annotations` went on showing
  the first. A `Root` given one with no id loaded it again at each render. Nothing to
  change.

- **Request settings written in place ask once.** Where the JSX has
  `request={{ headers }}`, or `options={{ request: { … } }}`, a `Canvas`, a `Timeline` or a
  `Scene` by itself asked for its resource again each time the page around it rendered, and
  a `Map` that rendered again while a georeferenced image was on its way never laid it.
  Clover goes by the request's `credentials` and `headers` now, as a `Root` does. A new
  `fetch` alone asks for nothing again: to load a resource again once someone signs in,
  change either of those, or give the component another `key`.

- **Captions stay clear of the annotations on a seek bar.** Where a recording's length is
  known only once its file has come, its captions sat right against the points on its seek
  bar (WCAG 2.4.11), and points at one place were not joined into one (2.5.8). Nothing to
  change.

- **A renderer's `format` matches as a media type does.** `Application/PDF`, or
  `application/pdf; version=1.7`, in the resource or in the renderer, was no match for
  `application/pdf`, and the view showed as if there were no renderer. Case and parameters no
  longer count, in React and on the elements. If you listed a format more than once to catch
  each way it is written, once is enough.

- **What was out of place, cut off or hard to read in the oldest browsers Clover supports is
  put right.** Those are Chrome and Edge 99, Firefox 97 and Safari 15.4, and Clover was tried
  in the engines of all three. In today's browsers nothing moves. There is nothing to change,
  but for a `transform` of your own, as the first of these says.
  - Popovers, arrows and controls sit where they should in Chrome and Edge 99 to 103, which
    read no `translate`, `rotate` or `scale` as properties. A control's popover lay half its
    width to the right of it, Items' Previous and Next were low, the Panel's toggle was past
    the Body's edge, and Rotate left had Rotate right's arrow (WCAG 1.4.13, 2.4.11, 2.5.8).
    Clover's stylesheets move things by `transform` now. If your own CSS gives a `transform`
    to one that Clover moves (Items' arrows, a popover, a control's glyph), it replaces
    Clover's, where the two added up before: give both in yours, or set `translate`,
    `rotate` or `scale`, which still add to Clover's.
  - Controls keep clear of one another where `:has()` is not read (Chrome and Edge before 105,
    Firefox before 121). The Panel's toggle lay over the last of a Canvas's controls, a map
    opened over the Body, or over Document's pages, had the Canvas's own controls over it, a
    Collection's list opened under the Body, a control's name showed by another control, and
    About's words ran under its thumbnail (WCAG 1.4.10, 1.4.13, 2.4.7, 2.4.11).
  - What takes its size from the Body has it where there are no container units (Chrome and
    Edge before 105, Firefox before 110, Safari before 16). A long annotation's popover ran
    off the Body on one line, a sound's picture filled its player, a slider with `perView`
    shared nothing out, and in Document a page with a film or several images on it showed
    nothing (WCAG 1.4.10, 1.4.13).
  - Grounds, edges and words keep their colors where `color-mix()` is not read (Chrome and
    Edge before 111, Firefox before 113, Safari before 16.2). The Panel over a phone's page
    was see-through, a chapter's name over a film was dark on black, and a field had no edge
    (WCAG 1.4.3, 1.4.11).
  - Arrows, fades, the Panel's toggle and a pane that slides turn with a right-to-left page
    where `:dir()` is not read (Chrome and Edge before 120, Safari before 16.4), and a
    Canvas's controls stay at the Body's right there, beside the popups they open.
  - Full screen fills the screen in Safari before 16.4, and in Safari 15.4 a long chapter
    title wraps in its menu and a grid shows each picture whole, the Gallery's too (WCAG
    1.4.10). A picture or a model that goes full screen there no longer gives your page a
    `ResizeObserver` error.

  No class or attribute is renamed or removed.

- **Right to left, a row of the Canvas's controls longer than its room scrolls.** It never
  did, in any browser, so on a phone it ran under the close and annotations buttons and off
  the Body's edge (WCAG 1.4.10, 2.4.11, 2.5.8). Nothing to change.

- **On a page written right to left, the Default template's strip has Previous at its start
  and Next at its end.** For a left-to-right book both were at its start, Next over Previous,
  and a right-to-left book's Next was past the strip's end (WCAG 2.5.8). Nothing to change.

- **In Safari, a film's page in Document is as wide as it was once a section beside it
  closes.** It could keep the narrower width it had beside the section, its sides cut.
  Nothing to change.

- **Focus shows whole with `base.css` alone.** Without `styles.css`, the browser's own ring
  was cut round an item in Items' slider and round a map, was not there on a map's zoom
  buttons, and did not show on a recording's sliders in Safari (WCAG 2.4.7, 1.4.11).
  `base.css` now rings the first three inside their edge, a dark edge and a light band in the
  page's own colors (`CanvasText` and `Canvas`), whole over any picture and in a contrast
  theme, and the sliders round theirs. Nothing to change: a page with `styles.css` looks as it
  did.

- **Focus shows with none of Clover's stylesheets.** A Canvas, a Scene and Items' tiles cut
  off the browser's own ring on a page that loads none (WCAG 2.4.7). Nothing to change:
  with any of them, nothing looks different.

- **A control's name takes no room while it is out of sight.** A popover beside the
  window's edge, as a set's Hide in Annotations and the last of About's languages have,
  made the page scroll sideways by 5px or more (WCAG 1.4.10). So could a `Tip` of your own.
  Nothing to change.

- **A picture's own words stay unseen over it, and in their place.** Laid there to be
  selected and copied, they showed on a page that gives every `span` a color or an edge,
  or all its text a shadow or a stroke, on paper where a page prints all its text in
  black, and over the picture's own where a page colors what is selected (`::selection`).
  A page that lets no element be wider than its box, or gives every `span` room, moved
  them off their lines, as a visitor's own line height did, or their space between letters
  or words (WCAG 1.4.12). Nothing to change.

- **With `base.css` alone, a drawer in a layout of your own has a ground.** Over the page, a
  `clover-template-drawer` showed the page through its words (WCAG 1.4.3). It has a ground
  now, as a Split's floating pane has. Nothing to change.

- **A story keeps its picture over a long credit.** In a layout Clover's MCP server
  composes, a story's credit under its picture could be long enough to take all of the
  picture's height on a phone, and to run on over the words after it. The credit now has
  a share of what is held in sight and scrolls in it, by the keyboard too, and the picture
  has the rest (WCAG 1.4.10, 2.1.1). For a page saved before, ask your assistant for its files again.
- **Links in a composed layout keep their underline.** `clover-layout.css` now underlines a
  link in running text, as a browser does, so one is told from the words around it where a
  page's reset, such as Tailwind 4's, takes underlines away in a layer before Clover's
  (WCAG 1.4.1). A rule of your page's own for links still comes first.
- **A link in a story is never left under its picture.** Where a story's picture is held
  over its words, going back through the links in a `Passage` with Shift+Tab could leave
  the one in focus wholly under the picture: in Chrome in a layout Clover's MCP server
  composes, and in every browser in one of your own. What takes the keyboard's focus in a
  Passage now comes to rest clear of what the Passage's `scroll-margin-top` says is covered
  (WCAG 2.4.11). A press moves nothing. Nothing to change where your Passages have that
  margin, as the docs' example has.
- **A page follows its window in Safari before 26.5.** There, a page with Clover's Canvas
  and a length in `vh` or `vw` could keep the layout it opened with as a tablet was turned
  or its window resized: its `@media` rules, yours and Clover's, stayed as they were
  (WebKit bug 307984). A story, for one, kept its picture over the words in a wide window.
  Clover's hint for two fingers over a picture brought that on, though empty, and no longer
  does. Hotspots over a picture still may there, as their popovers are sized by one: Safari
  26.5 has the fix.

- **A pane opened over the page takes focus every time.** Where a pane was put away and the
  layout narrowed before it had slid out, as when a tablet is turned, the pane stayed in
  sight over the page until its slide ended. Opened again at once, it could not take
  focus: that stayed on its button, or in a `Split` of your own was lost to the page. The
  pane is out of sight as soon as the layout floats it now, and takes focus when it opens
  (WCAG 2.4.3). It is so in the Default and Document templates, the Gallery's Lightbox and
  a `Split`, and as elements. Nothing to change.

- **Focus stays where it went as a view's controls fold away.** Where a narrower Body moves
  its controls behind one button, focus that had been on one of them was taken back once
  that button's code had loaded, even from an item or a panel it had moved on to since. It
  is handed on now only where it was lost (WCAG 2.4.3). Nothing to change.

- **Focus on the bar between two panes stays with them.** Where the layout narrowed and one
  pane went over the other, or the bar was left with nothing to move, the bar went and focus
  on it was left on the page (WCAG 2.4.3). It goes to the pane's toggle now, and a bar with
  nothing to move stays until focus has moved on. So in the templates, in a `Split` of your
  own and as elements. Nothing to change.

- **A panel shut while its view is still loading leaves focus on the Body.** Its toggle goes
  to the view's controls, and a recording's or a Scene's view has none until its code has
  come, so focus was left on the page (WCAG 2.4.3). The Body gives it to the view, or to
  what says why there is none. Nothing to change.

- **A view that has gone isn't kept in memory.** The last one a page took away, with all
  its Body held, stayed there until another had loaded. It is let go of as it goes.
  Nothing to change.

- **Two quick presses of a control no longer zoom the page on an iPhone.** Safari took two of
  Zoom in, say, or of Next, for its double tap as well, and zoomed the page itself. They are
  two presses now, on the round controls, the templates' own too, on the small steps beside
  a place such as "3 / 12", on the eye that hides a set of annotations, and on the items of
  a strip or of the Gallery's grid. So are presses that go on past the last item or frame. A
  pinch over one still zooms the page (WCAG 1.4.4). Nothing to change.

- **In Document, a scroll made just as its pages resize is kept.** One made in the moment
  a panel opened beside them, or the window changed size, wasn't heard, and the next
  resize took the column back to the top of its page. Nothing to change.

- **Document's thumbnails scroll to the one that takes focus.** Opened over the page on a
  narrow screen, far into a book, they put focus past the end of the list, out of sight
  (WCAG 2.4.7). Nothing to change.

  With all that is new here, PDFs and Print too, a page loads more to first view, gzipped:
  1.8 kB in the Default template, 2.3 kB in Document, 1.1 kB in the Gallery, 1.3 kB with a
  `Canvas` by itself, 1.4 kB with a `Timeline`, 1.0 kB with a `Scene`, 1.2 kB with a
  `Map`, and 1.9 kB with a `<clover-viewer>`. `Passage` is 2.2 kB in React and 6.3 kB as
  an element. The page Clover's MCP server loads in a conversation is 47 kB larger, 1,127
  kB. Budgets raised to the next 50 B over what is measured (`build/size-budget.json`),
  among them, to first view, the Default template 109,850 B gzip, Document 118,700, the
  Gallery 58,700 and a `Canvas` by itself 55,950; `base.css` 20,350; and, as elements,
  `<clover-viewer>` 146,800, 150,450 in the Gallery, and the composed page 118,700.

### Documentation

- The renderer on [Customizing](https://clover.iiif.library.northwestern.edu/docs/composing/customizing)
  that shows a PDF with a viewer of your own works with the current pdf.js: its
  `getDocument` takes an object, its stylesheet is loaded, and its box is built without
  `innerHTML`, which a page under Trusted Types refuses. The box has a role and a name (WCAG
  4.1.2). If you copied it, copy it again.
- The vertical slider's example for `Items` keeps to its 480px, in React and as web
  components.
- As web components, the docs write the `Tab` key, an object's keys and IIIF's own properties
  as they are, where some read as elements and attributes.
- On the docs site, what takes the keyboard's focus is never left under the header as a
  page scrolls, as the Panel's tabs and a code block's Copy could be (WCAG 2.4.11).

## [4.17.1] - 2026-12-24

### Fixed

- **A press just after a pane's button is not taken back.** For half a second after a
  button opened or shut a pane, focus could go back to that button from a press made
  elsewhere, and the page scrolled to it. In Document, an annotation pressed as soon as its
  list opened could move from under the pointer, and was then not chosen. A press made
  meanwhile is left alone now, and the page where it is. By keyboard, focus follows the
  button to its new place as before (WCAG 2.4.3). It is so in the Default and Document
  templates, the Gallery's Lightbox and a `Split`, and in a template of your own that uses
  `useFollowFocus`. Nothing to change.

  Budgets raised to the next 50 B over what is measured (`build/size-budget.json`): the
  Default template 91,850 B gzip; `<clover-viewer>` 144,850, 165,900 in Document and
  148,450 in the Gallery, its own entry 119,350; and the layout page 142,800.

## [4.17.0] - 2026-12-24

### Added

- **`Passage`, for a story that moves its picture as it is read.** Each holds words of your
  own and names the place they are about, as an annotation's `target` does. As it is
  scrolled to the middle of what is in sight, the page or a box that scrolls, the Body goes
  there. It glides, or goes at once where less motion is asked for, and it takes neither
  focus nor the scroll. You lay it out: keep the Body in sight beside its words, or over
  them, with `position: sticky`.

  ```jsx
  <Clover.Root iiifContent={manifest}>
    <div style={{ position: "sticky", top: 0 }}>
      <Clover.Body />
    </div>
    <Clover.Passage
      target="#xywh=2240,680,3400,2240"
      style={{ scrollMarginTop: "60vh" }}
    >
      <p>Its crest splits into claws of foam.</p>
    </Clover.Passage>
  </Clover.Root>
  ```

  Where the picture is over the words, as here, each Passage's `scroll-margin-top` is the
  picture's height, so it is read in the room left under it. Beside the words, it needs
  none.

  As a web component it is `<clover-passage target="…">`. The Passage being read has
  `data-current`, for styles of your own. A story keeps its place as
  the page goes in or out of full screen, where a browser would lose it.

  A story of several works names the Manifest a Passage is about, by its address, as its
  `manifestId` (`manifest-id`): the Root opens it as the Passage is come to, and the ones
  after it are about the same work until one names another.

  It adds 2.0 kB gzip to a page that uses it in React and 4.7 kB as an element, and next to
  nothing elsewhere.

- **A page's OCR in the Transcript.** A page with no transcript file shows its OCR in
  `Transcript` as text to read: the `supplementing` annotations on its regions, by
  paragraph, by line or by word, whichever is largest, in the order and the language they
  give. They are read from the Manifest, or from the pages of annotations it names, which
  load as the pages turn, each once. A transcription of a whole page stays in
  `Annotations`, as before.

  So the Default and Document templates, and a `Panel` with no `Tab`s, have a Transcript
  section for a book with OCR, which they had not. To leave it out, name the sections to
  show:

  ```jsx
  <Viewer
    iiifContent={url}
    panelSections={["about", "contents", "search", "annotations"]}
  />
  ```

  With the changes to annotations below, it adds 0.3 kB gzip to the Default and the
  Document templates to first view, 0.4 kB to `<clover-viewer>`, and 1.6 kB to the
  Transcript, 3.1 kB as a web component, which loads as it is shown.

- **`headingLevel` on `Transcript`** (`heading-level` on `<clover-transcript>`), 3 by
  default: the level of each page's label, where several in view have words. Give it the
  level below the heading over it.

- **Numbered annotations.** With `annotationNumbers`, each annotation has its number beside
  it on the picture and before it in the Annotations list, as in the key to a group
  portrait. Give it to a `Viewer` in any template, to a `Root`, or to a `Canvas` by itself.
  As web components, it is `annotation-numbers`. It is off unless you ask for it.

  ```jsx
  <Viewer iiifContent={url} annotationNumbers />
  ```

  Numbers count from 1 in each view. In a spread they run on from one page to the next,
  and the list puts both pages under one label. A number never covers its annotation.
  Where numbers would overlap, one control stands for them, "1–3", and opens a list of
  their annotations. A search's results have none. A toggle beside the eye hides the
  numbers and leaves the annotations, and so does `clover.setNumbersHidden(true)` in a
  control of your own.

  `--clover-annotation-number-size` sets a number's size, and
  `--clover-annotation-number-gap` its space from its annotation. A server's page that
  imports Clover's sheets one at a time takes `styles/numbers.css` after
  `styles/hotspots.css`.

  The agent tools give it where a need asks for it: "number the people in this group
  portrait".

  Its code is 10.3 kB gzip, and loads only where a page asks for the numbers. With the
  changes below, a page without them loads next to nothing more for a template in React,
  0.3 kB for a Canvas or a recording by itself, 0.4 kB for `<clover-viewer>`, and 1.2 kB
  for the Annotations list, or 1.3 kB as a web component. `base.css`, which holds the
  structure of every part, is 1.4 kB larger.

- **`useHasDownloads`.** Whether `Download` has a file to list: a `rendering` of the
  Manifest, or of a Canvas in view, at an address Clover follows. A layout of your own can
  ask it first, and leave out the button or heading that would hold an empty list. Asking
  loads none of Download's links. It is React's alone: as web components, a
  `<clover-download>` with no file to list renders nothing.

- **`noTabStop`**, for a box of your own that scrolls, in React: `<div {...Clover.noTabStop}>`.
  Firefox makes a Tab stop of any box that scrolls, and this takes that stop away. Give it
  to a box that always holds something the keyboard can focus, never to one that may hold
  words alone. A copy of the Document or the Gallery template has such boxes: give it to
  Document's thumbnails and its column of pages, and to Gallery's `Items`, as Clover's own
  do now.

- **`chooseByArrow`**, for radio buttons of your own in React: as their `onKeyDown`, the
  arrow keys choose as they do in Clover's own menus, and the focus shows in Safari too. A
  copy of the Document template takes it from `@nulib/clover` with the rest.

- **`clover.stay()`**, for a layout of your own (`useClover()`, or `root.clover` on a
  `<clover-root>`): the view stays where it is. It no longer goes to a region or an
  annotation it was waiting for, on a page that has not drawn yet, say, and the annotation
  stays picked. Document calls it as its full viewer is closed, and a copy of that template
  should too.

- **Clover's MCP server tells a story that follows the scroll.** Asked for a blog post, a
  visual essay or scrollytelling, it gives a layout of Passages, sets them beside the
  picture where there is room and under it where there is not, and holds each one's place to
  the work. Over a Collection, the story moves from work to work, with the credit of the one
  in view kept under its picture. In a conversation the story scrolls in the view; exported,
  it is a page that scrolls as any does.

- **A book is set beside its own words.** Asked for a page with its transcript, its text or
  its translation side by side, Clover's MCP server gives the two half the width each, and
  finds the words where the work has them: in a text file, in the annotations of whole
  pages, with each language to choose, or in its OCR. Most scanned books keep their OCR in
  pages of annotations the Manifest only names, so where the words are asked for, the server
  reads up to three of those to tell. It said such a work had no transcript, or passed the
  need over. A translation is now looked for in the work's own text, where only one of the
  site's words was meant by it, and the answer says which languages the text is in, as
  `clover_suggest_layout` also does, as `languages`.

- **A work's record, asked for in any words, sits beside its view.** "Its details" and
  "what the library says about it" now give its summary, its facts, its credit and its
  rights as text beside the view, and "who made it and when" its facts and its credit,
  where they gave the Viewer, with all of it a press away.

- **Clover's MCP server takes on a site's colors and fonts.** `styling`, which
  `clover_preview_layout` took a `theme`, an `accent` and a `font` in, now takes a
  `background`, a `text` color and a `titleFont` too. Every other color, a row under the
  pointer or the quieter text, is worked out from those and held to WCAG 2.2 AA's
  contrast; a background no text reads on is answered with which way to move it. An
  `accent` given by itself colors the title too, where it showed only in what is chosen or
  linked. An open font, as EB Garamond, Inter or Source Serif 4, now loads, in a
  conversation and in a page. It is still given only where a person asks for a look.

  A layout takes `styling` as well and keeps it, so `clover_compose_layout` and
  `clover_export_layout` write what was shown. Until now a page exported from a dark view
  came out white, unless the model wrote its colors by hand. Nothing to change. A page
  exported with one of those fonts loads it from jsDelivr, as it loads Clover.

- **A color that hides a layout's words is said.** Where a layout's own `style` gives a
  part a color its text cannot be read on, the answer names the place and the ratio, and
  how to give Clover's parts theirs from it with `styling`. A color is read however CSS
  writes it, `oklch()`, `color-mix()` and a gradient too, and one that cannot be told, a
  picture or a variable of the page's, is said not to have been checked. The layout is
  shown as it was given, in Clover's light palette where its colors read on a light page
  and not in a conversation's dark theme. On a ground Clover's own colors do not read on,
  a band of a library's purple, its links and the format after one take the color of the
  words around them.

- **A page's own words are told where they go.** Text in a layout, or a paragraph given as
  a `p`, was refused with no more than the elements a layout has, and a need for "a story
  beside the print" or "an introduction we wrote" was one Clover did not know. The answer
  now says that a title goes in a Label and a sentence in a Value, with each written out,
  where it said of a Value to add its words to the code by hand. Under a title,
  words of the page's own are now as near as its summary is, and under the view, its
  caption; a long story beside the view scrolls in its own pane.

- **Markdown in a page's own words is read, or said.** An assistant writes Markdown by
  habit. In a layout's `Value` with no `format`, a title in `*` or `[a link](…)` went online
  as it was typed, and nothing was said. Such words are now read as Markdown. What would
  still show as typed is said, with what to write instead: Markdown in a Label, a Summary
  or an annotation, a tag among plain words, and the quotations, tables and pictures that
  Clover's Markdown does not have. So is any HTML that IIIF does not allow in a value, as a
  list, which is dropped and its words left, and a link with no whole address
  (`fuji.html`), which Clover does not follow.

- **A Canvas with nothing on it is said.** A Manifest made in a conversation often named its
  Canvases by their `id` alone, as if each were read from where it was published, and each
  showed empty with no word of why. The answer now says which have nothing painted on them,
  and what each needs.

- **What a layout leaves out is said.** Where a work has more Canvases than a layout
  shows and nothing there goes to them, as a two-page manuscript laid out with no Items,
  the answer says so and what does. Code and files, which are written without reading the
  work, say it of a work with more than one. A page exported with no heading, its `title`
  in the browser's tab alone, is said to have none.

- **An export's answer says its files are listed.** The model is told that the person has
  them in a list, to open and copy, and to save where their app saves files, so it says
  which to keep and leaves their text out of its reply. A coding agent, whose host shows
  no such list, is told nothing of one.

- **Clover's MCP server comes with skills.** Four say how to use it well:
  `composing-clover-layouts`, what goes first and what sits beside it;
  `storytelling-with-clover`, a story whose picture moves as it is read;
  `styling-clover-layouts`, a site's colors and fonts, and what stays readable; and
  `exporting-clover-pages`, a page's files, and changing it later. There is nothing to
  install. An app that reads a server's skills, by the MCP Skills extension, finds them on
  the server, and any other is handed the one it needs with an answer: a layout
  `clover_suggest_layout` suggests comes with how to compose one, and a need such as "our
  colors", "styling" or "exporting" with the skill for it. They are files in the repository
  too, in `packages/clover/mcp/plugin/skills`, to read or to copy.

### Changed

- **Layouts from Clover's MCP server look as Clover's templates do.** A layout's title was
  no larger than its text, every part was one space from the next, and a record's facts
  ran on as text. Now a title is a heading and larger; what belongs together is closer
  together, on Clover's golden-ratio scale; a record's facts are rows, each label beside
  its value where there is room; its credits and links are smaller, in line with the
  values; the view has the larger share of a `Split` whose panes give no size; and two
  resources side by side start on one line, however long their titles, farther from each
  other than from their own words. A box with a ground of its own keeps its words in from
  the edges. A list or a record beside the view scrolls in its own pane, which the keyboard
  reaches in every browser, and where a layout has a list under the view, the answer says
  how to put it beside. Where its title is only in a pane that a phone shuts, it says that,
  and where to put it. It is so in a conversation, in the code and in a page exported,
  and on the docs' pages where an agent previews a layout.

  `clover_compose_layout` now answers with a stylesheet, `css`, that its code loads: save
  it beside the code as `clover-layout.css`, the name the code loads it by.
  `clover_export_layout` writes that file for every layout of parts, where it did only for
  one with styles of its own. How words are set is in Clover's cascade layer, so any rule
  of your page's comes first; the colors and fonts `styling` asks for give way to a class
  of your page's on the layout, in a stylesheet loaded after it. A space, a size or a color
  in a layout's own `style` is kept. A
  `clover-layout.json` you have looks so once it is given back and exported again, but for
  its spaces where it names the even one earlier versions wrote: the answer says which line
  to leave out for Clover's. A page already online stays as it is.

  With the skills and the stories above, Clover's MCP command is 70 kB larger, 327 kB gzip,
  and its service on AWS Lambda as much, 320 kB: 16 kB of that is the MCP SDK's own module
  for skills, and 8 kB the skills. The page a conversation loads, which holds all of
  Clover, is 27 kB larger, 1,080 kB gzip, with everything else in this release. Budgets
  raised (`mcp/build/size-budget.json`): 329,000 B, 322,000 B and 1,082,000 B.

- **An annotation on an SVG shape looks as one on a rectangle does.** Its shape (an
  `SvgSelector`) has a rectangle's lines now, at rest and as it is pointed at, focused or
  picked, and the picture around it dims with it. Nothing to change, unless a stylesheet
  of yours sets the strokes in `.clover-canvas-annotation-shape`: they are paths now, each
  named by its `data-line`.

- **The Annotations list shows the Canvases in view by weight.** Their label is bold, and
  the others regular and gray, where a line in the accent stood at its start. Nothing to
  change.

### Fixed

- **A height in shares of the window no longer grows a conversation's view without end.** In
  a layout with a style such as `80vh`, the frame grew to what it held and the box grew with
  the frame, to millions of pixels. Such a layout now has a window of its own there, and
  scrolls in it.

- **Parts with no Root load in a conversation.** A Map by itself, or a Canvas, a Timeline,
  a Scene or Items given a resource of its own, asked its publisher straight from the
  conversation, which refuses it, so it stayed empty. Clover's MCP server now reads for
  them as it does for a Root, and the model is told what each shows, or that it could not.

- **In a conversation, a Map or Items by itself says that it could not load.** Where what
  one was given did not answer, or answered with what is no IIIF, a Map showed the world
  with nothing on it and Items showed nothing, and neither said why.

- **A Canvas, a Timeline or a Scene by itself shows in the React code written for it.** Each
  fills what it is in, and nothing gave that a height, so in a page of your own it was 0px
  tall, whatever height the layout gave it. It is now in a `div` with that height, or the
  Body's. Compose the layout again for its code, or put the part in a box with a height.

- **In a layout from Clover's MCP server, a Panel, a Map or a Thumbnail given a height keeps
  to it.** In HTML only its element did, and what it showed ran on over what came next: a
  link under a Map could not be pressed. A Panel now scrolls inside its height, and a Map
  and a picture fill theirs, in HTML and in React. A view alone in a box with a height, a
  `Body` or a `Canvas` say, now fills that box, where in a conversation it was as tall as
  the Body and ran past it.

- **A view is never left with no room.** In a layout from Clover's MCP server, a `Body` told
  to fill what is left of a column (`flex: 1`), or to be a share of it (`height: "100%"`),
  had no height at all where nothing gave the column one, and a picture in a narrow row was
  squeezed to a strip. Each now keeps a height and a width it can be seen at, and a list in
  a box with a height scrolls in what the view leaves it. Where a height a layout gave came
  to nothing, the answer says so.

- **A region framed in the view stays whole.** Gone to by `fitCanvasRect`, by an
  annotation, a search result or a `Passage`, a region was cropped once the view changed
  size, as it does in full screen or on a phone turned: the view kept its scale and its
  middle. It is framed again, until you move the view yourself. The whole of a Canvas gone
  to by itself is now where the view starts, so Reset has nothing to do. Nothing to change.

- **A model is told a work's credit in full.** The preview's answer cut the required
  statement at 400 characters, as it does any value, so a page a model wrote words for
  credited a library with half of it. It is now given whole, up to 2,000.

- **A Root goes back to the Manifest it was given.** Moved to another Manifest and back, as
  a list of Manifests or a story of several does, it asked for its first by its `id`, which
  failed where that is no address that answers: one made in the page and given as JSON, or
  one published at another address. It now shows what it was given, with no request.

- **Underscores inside a word stay, in Markdown.** In an annotation or a `Value` written as
  Markdown, a file's name (`scan_0282_final.tif`) lost its underscores, the words between
  them in italics, and two years of birth (`*1760`, `*1797`) set what was between them so.
  Both now read as CommonMark has them, in what is shown and in the names made from it, for
  some 0.1 kB gzip more on a page of `<clover-viewer>`.

- **The paragraphs of one text stand apart.** A story, or a record's description, given as
  HTML with a paragraph each ran on as one block in a conversation and in a page exported.

- **A part with nothing to show is refused, with what to give it.** With `root: false`, a
  Label, a Metadata or another part that reads its Root was answered `ok` and showed
  nothing where it was given no value of its own.

- **The code and the files for parts that each name their own resource show that
  resource.** `clover_compose_layout` and `clover_export_layout` gave each a sample's
  address beside its own, so a page of two works showed a picture of neither.

- **A layout held to a width keeps it in a conversation.** One centered in its page, or
  with a width of its own, ran the whole width there. A gradient shows there too, and a
  line a layout draws with an empty box, which were left out.

- **A layout's own styles hold in the code it is written as.** In HTML, `flexGrow` and
  other numbers CSS reads bare were given in pixels, and in React, a property named as CSS
  writes it (`margin-top`) was no code. A page exported as React lost the height it gave a
  Body, or the size of a pane, to Clover's own.

- **A spread's second page in the Transcript.** With two pages of a book in view, each with
  a text file, `Transcript` showed the first page's and gave no sign of the second's. It
  shows every page's now, each under its page's label, in the order they are read. As
  pages turn, their words start at the first line. Nothing to change.

- **An annotation's paragraphs stand apart.** The paragraphs, headings and lists of one
  annotation, a whole page's transcription, say, ran together as one block in the
  Annotations list, and in the information a Canvas shows about itself. They stand a
  little apart now (`--clover-space-xs`), as a picture and the words beside it do, and a
  list is set in alike in both. The Canvas's annotations menu and an annotation's popover,
  which show its words alone, are as they were. Nothing to change: the styles for it load
  with it (`styles/bodies.css`, a part sheet of its own).

- **A Markdown list with blank lines between its items is one list.** In an annotation, or
  a `Value`, written in Markdown, each item was a list of its own: a screen reader met as
  many lists of one, and an item under another lost its place (WCAG 1.3.1). It is one list
  now, each item under the one it was written under. Nothing to change.

- **Annotations leave the picture clear in a contrast theme.** In Windows' contrast themes
  (forced colors), the space between an annotation on the picture and its popover was
  painted solid, a band as wide as the popover, and an annotation on an SVG shape had a
  box around it. Both are clear now, and the popover's edge goes round its words alone.
  Nothing to change.

- **No stray Tab stops in Firefox.** Firefox makes a Tab stop of any box that scrolls, and
  so of Document's column of pages and its thumbnails, a strip of items, a menu longer
  than its room, a Panel's tabs where they are many, Search's results, a Transcript's
  cues, a pane over the others, the Gallery at a height, and a Viewer in full screen on a
  short screen. In many of them nothing showed where the focus was (WCAG 2.4.7). None is
  a stop itself now, in React or as a web component. Each scrolls as it did, by the keys
  pressed in what it holds too.

  A box that may hold words alone is a stop while it scrolls, so that the keyboard can
  scroll it in every browser (WCAG 2.1.1), with a name and Clover's focus ring: the
  section open beside the pages in Document, and a map's credits where they have no link.
  Nothing to change, but in a copy of a template (`noTabStop`, above).

  It adds 0.1 to 0.2 kB gzip to a page with a Canvas, a list or a template, and 0.3 kB to
  a Map.

- **The keyboard reaches the text selected over a picture.** Its words, Copy and Close
  show as a selection does, and in Firefox and Safari they went at the first Tab, the
  focus with them. They stay now, with the words a Tab stop while they scroll, named
  "Selected text", and Escape gives the focus back to the Canvas in every browser (WCAG
  2.1.1, 2.4.3). Nothing to change.

- **The focus ring stays in Safari's menus.** In Safari, the ring went at the first arrow
  key in every set of choices: a Choice's Views, a recording's Captions, the languages in
  About and in a Transcript, and Document's page layout. The arrow keys chose as they
  should, with nothing to say where the focus was. Each choice they reach shows it now
  (WCAG 2.4.7), and so does each row of the Canvas's Annotations menu, which showed none
  once the image had been pressed. In Safari the keys also go around from either end of
  the choices to the other, and Left and Right follow the direction of a page read right
  to left, as in Chrome and Firefox. Nothing to change.

  It adds 0.5 kB gzip to a recording's first view and to `<clover-viewer>` in Document,
  0.3 kB to Document in React, and next to nothing elsewhere.

  With the other changes here, budgets raised to the next 50 B over what is measured
  (`build/size-budget.json`): the Default template 91,800 B gzip, Document 95,900 and
  the Gallery 35,700; to first view, Default 108,050, Document 116,400, the Gallery
  57,650, a Canvas 54,650, a recording 58,450, a Scene 31,500 and a Map 53,650; before
  what they load on demand, a Canvas 47,050, a recording 30,700, a Scene 21,050 and a
  Map 28,050; `styles.css` 13,400, `styles/core.css` 8,500, `templates.css` 5,900,
  `base.css` 19,300 and `spacing.css` 4,800; `<clover-viewer>` 144,800, 165,800 in
  Document and 148,400 in the Gallery, its own entry 119,300; the elements' entry 6,600;
  the label, composed and layout pages 39,550, 117,350 and 142,700; and a
  `<clover-canvas>` alone 99,950.

- **A menu's row in focus is whole in sight.** A Canvas's menu (Annotations, Chapters,
  Views or Captions) scrolls where it is longer than its room, and as the arrow keys moved
  through it, its edge cut across the row in focus: in Firefox in all four, by more than
  half of a chapter's; in Chrome by a sixth of a chapter's; and in Safari's Captions and
  Views by all or nearly all of it, so that the focus could hardly be seen, or not at
  all. Each row comes to rest whole now, in every browser (WCAG 2.4.11), and so does a
  language's, in a menu of them. Nothing to change.

  It adds next to nothing to what a page loads.

- **An annotation in focus shows its whole focus ring.** In the Annotations list and the
  Canvas's annotations menu, the ring around an entry that was not picked was cut off at
  its start edge, so three sides of it showed. All four show now. Nothing to change.

  It adds next to nothing to what a page loads.

- **Tab leaves a list at once, from whichever entry has the focus.** With nothing picked,
  Chrome's Tab stopped at every entry of the Annotations list, and at every annotation on
  the picture, on a page with React 19: sixteen presses to get past sixteen annotations.
  In a Transcript, once its recording had played on past the cue in focus, it stopped at
  one more cue on the way out, with React 18 and as a web component too. Firefox's
  Shift+Tab went to a list's first entry before it left, in every list. Each is one tab
  stop now, in every browser, on or back (WCAG 2.4.3). Nothing to change.

  It adds about 0.1 kB gzip to each part with such a list (Annotations, Contents, Search
  and Transcript), and next to nothing to a template.

- **A keyboard reaches a view your own renderer shows, and comes back from it.** A view
  that a component of yours shows (`renderers`) may be an `<iframe>`, a PDF's, say, or have
  nothing in it that takes focus, and Clover looked for focus only on a Canvas of its own.
  In a picture opened from a Gallery, Tab went from such a frame to the page behind it.
  Among Document's pages, the arrow keys lost focus there, a pointer could open the page
  and a keyboard could not, a frame kept the wheel from scrolling the pages, and an
  annotation opened a resource's only page with no way back. Focus was lost too as a link
  from an annotation led to such a view, as the Panel's last section went beside one, and
  as one followed a Canvas.

  The Body is the view there now: a group named by the view's label, which takes focus as a
  Canvas does, with the same ring, and is no stop of Tab's own. Among Document's pages, what
  your renderer shows is a preview: a press on it, or Enter, opens it in the full viewer,
  where it can be scrolled and pressed. Where people used it in place among the pages, they
  now open it first. A resource's only page can be used at once, and a press on it is your
  renderer's alone, where it opened the full viewer. Nothing to change in your code.

- **PageDown and PageUp keep focus in Document's pages.** Pressed on one of a page's
  annotations, they went to the next or the previous page and focus was lost with the
  annotation, so the keys pressed after it never reached Document. It goes to the page now
  in view. Nothing to change.

  With the change above, it adds 0.5 kB gzip to the Document template to first view, 0.2 kB
  to Default's, and at most 0.6 kB to a page of elements.

- **Document's full viewer no longer opens by itself.** With an annotation picked there,
  and the button pressed to go back to the pages, the annotation stays picked. As its page
  was left and came back into view, by the arrow keys, the thumbnails or a scroll, the full
  viewer opened over the pages, wherever a page with no annotations, or a recording, had
  been shown between (WCAG 3.2.1). It opened again too if it was closed before its page had
  drawn. It opens now only as someone opens it: by a press, a key or a zoom, or by picking
  an annotation in the list.

  In every template and layout, the view goes to an annotation once, as it is picked. A
  page come back to shows whole, the annotation still marked as the one picked, where it
  sometimes zoomed to it again. A recording opened by picking an annotation no longer starts
  by itself as its page comes back. Picked again in the list, an annotation is gone to
  again. Nothing to change, but in a copy of the Document template (`clover.stay()`, above).

  It adds at most 0.2 kB gzip to a page, in React or as web components.

- **The Panel can be opened again beside a view your own renderer shows.** A `Body` hands
  its controls to a component of yours that shows a view (`renderers`), as its `children`,
  and one that did not place them left them out. One is the Panel's toggle, once the Panel
  is closed. So in the Default template, and in a picture opened from a Gallery, closing
  the Panel over such a view left nothing to open it again, by keyboard or pointer, and
  focus was lost. On a narrow page, where the Panel starts closed, there was no way to it
  at all (WCAG 2.1.1, 2.4.3).

  The `Body` now shows the controls your component leaves out: over the view, at its top,
  where a Canvas has them. That holds for the Panel's toggle, for Document's Map control in
  its full viewer, and for any control you put in a `Body` of your own. Those your
  component places stay where it places them, and none shows twice. Nothing to change, but
  where you left a control out on purpose: take it out of the `Body`, or give the `Body`
  `controls={false}`.

  As web components, the controls were there already. The Panel's toggle was at the wrong
  corner, though, and under a view that raises what it shows, as a map library does. It is
  at its own corner now, over the view. And `<clover-body controls="false">` leaves out the
  buttons you put in it over such a view too, as it does over a Canvas.

  It adds 0.5 kB gzip to the Default and Document templates to first view, 0.4 kB to a
  layout of your own with a `Body`, 0.6 kB to each as web components, and at most 0.1 kB
  elsewhere.

- **Document offers Download only where there is a file to download.** The Document
  template's toolbar showed its Download button for a `rendering` at any address, where
  `Download` lists only a file at an `http:`, `https:` or `mailto:` one. So a resource
  whose only `rendering` is a script (`javascript:`), a `data:` address or a path with no
  scheme had a button that opened an empty list. Document now goes by the same rule as the
  Panel's About, which showed none. Nothing to change.

  With `useHasDownloads`, it adds next to nothing to what a page loads.

- **`rotateUp` and `rotateDown` are typed for web components.** `<clover-body>` takes a
  button of yours for a Scene's Rotate up and Rotate down (`controlButtons`), as React's
  `Body` does, but `@nulib/clover/web-components`' types left both out of
  `CloverControlButtons`, so a typed page that gave either failed to compile. Both are
  declared now. A page that gives them has nothing to change, but for a
  `// @ts-expect-error` over one, which TypeScript now reports as unused: take it out.

- **Focus shows on Document's pages, and on an item of your own, in browsers without
  `:has()`.** Chrome and Edge before 105 and Firefox before 121 do not read that selector,
  and two controls had their focus ring by it alone: the page in view among Document's
  pages, and an item of `Items` you render yourself (`renderItem`). With a keyboard, there
  was no telling when focus was on either. In those browsers Document's page now keeps the
  Canvas's own ring, inside its edge, and an item of your own has its ring in every one.
  Where `:has()` is read, both look as they did. Nothing to change.

- **Focus on a Canvas shows in a contrast theme.** In Windows' contrast themes (forced
  colors) the ring round a focused Canvas lay under its picture, so it could not be seen
  wherever the picture reached the Body's edge: zoomed in, or in a Body of the picture's
  own shape. It now lies over the picture, a band of the theme's text color outside one of
  its background, so one of them shows on any picture. The same goes for a recording's
  player, and under `base.css`. Nothing to change.

  With the rings above, it adds next to nothing to what a page loads.

- **Only the one chosen has a line in a contrast theme.** In Windows' contrast themes
  (forced colors), every row of a recording's Chapters menu and of a menu of languages had
  a line at its start, where only the one playing or in use should. Every tab of a Panel
  had one under it, so the color of its line alone told the open tab from the rest (WCAG
  1.4.1). Now the one chosen has its line, in the theme's highlight color, and the others
  have none. Nothing to change.

  It adds next to nothing to what a page loads.

- **Focus is kept as full screen is left by its labeled button.** "Exit full screen", at
  the top left of a Canvas or a Scene in full screen, goes as full screen does, and
  keyboard focus went with it, showing nowhere until the next Tab: by Enter or Space on it,
  and by Escape while it was focused. It did so in every browser, in React and as web
  components, and where Clover fills the window instead, as on iPhone. Focus goes to the
  Full screen control now, or to the view where that is not shown (WCAG 2.4.3). Focus
  anywhere else in full screen stays where it is, as it did. Nothing to change.

  It adds at most 0.1 kB gzip to what a page first loads.

- **An annotation is listed once, and drawn once, where two Canvases name its page.** Where
  both pages of a spread named one AnnotationPage, or a Canvas named one twice, each of its
  annotations was in the list twice and on the picture twice. An entry pressed, or reached
  with an arrow key, then marked its double as the one chosen, so assistive technology said
  the entry in focus was not (WCAG 4.1.2). Each is there once now, on the Canvas it points
  at, or on the first that names its page where its target names none. A Canvas's own copy
  of a page still adds what it has of its own. Nothing to change.

  It adds about 0.1 kB gzip to what a page first loads.

- **Clover's MCP server says a Gallery's item was chosen, however soon it is pressed.**
  The first item, pressed as the grid appeared, was told to the conversation as opened by
  default, "the user has not selected an item". It is told as chosen now. Nothing to change.

- **`CloverCanvasOptions` is declared for web components.** `@nulib/clover/web-components`'
  types named it, as what `<clover-viewer>`'s `canvasOptions` takes, and declared it
  nowhere, so a project with `skipLibCheck: false` failed to compile, and any other read it
  as `any`. It is declared and exported now, and is React's, key for key. An option written
  under a name Clover does not have is now reported.

## [4.16.6] - 2026-12-22

### Fixed

- **Clover's MCP server never says it did what it did not read.** A key its tools do not
  take was dropped without a word, and the answer said `ok`. At worst, a person was told
  that something was marked when it was not: an annotation whose place came as
  `"at": { "region": […] }`, as models write it as readily as a `region` beside its `text`,
  went on the whole Canvas. That `at` is now read as its place. Any other key a tool, a
  layout, a place or an annotation does not take is an error where it was given, with what
  is taken there, and nothing is shown or written until it is put right: a `region` or a
  `theme` beside `resource`, a `query` for `clover_suggest_layout`, a `format` for
  `clover_export_layout`, a `caption` on a part. So are `parts` beside `viewer`, and a part
  put in one that shows none of it, as a Label in a Body. A `style`, or a part's own prop,
  given beside `part` or `element` is read as if it were in `props`, with a note.

  Nothing to change. A `clover-layout.json` exported earlier is taken as it was, unless it
  has a part inside one that never showed it: the answer names the part to move beside it.
  What a host adds to every call of its own, such as `sessionId`, is passed over.

  With the other changes here, it adds 11.7 kB gzip to Clover's MCP command and 11.9 kB to
  its service on AWS Lambda (256,461 B and 249,604 B). Budgets raised
  (`mcp/build/size-budget.json`): 258,000 B and 251,000 B.

- **Clover's MCP server exports longer pages.** `clover_export_layout` refused
  `index.html` and `clover-layout.json` together for a page of ten Canvases made in a
  conversation, as it wrote the Manifest given as JSON three times, once with every
  quotation mark as `&quot;` and twice spread over lines. HTML now holds it in the quotes
  that need the fewest escapes, in what `clover_compose_layout` writes too. Where an
  answer runs long, `clover-layout.json` has each Canvas on a line of its own, and
  `manifest.json` is left out, with a note, since `clover-layout.json` holds the same
  Manifest as its `resource`; ask for `json` alone to have both. Those two files took up
  to 8 Canvases like that page's, and now take 21. What still cannot fit is answered with
  each file's size and the formats that fit when asked for alone. A short page's files are
  laid out as they were. Nothing to change, unless your code reads `manifest.json` from
  every export: read `resource` in `clover-layout.json` where it is left out.

- **A Split written without its panes is laid out, and said.** Clover's MCP server
  answered `ok`, with no note, to a layout that puts elements or parts straight in a
  `Split`, in place of `SplitPane`s, and nothing gave the two sides a width: in a window
  1200 × 900 the picture was 124px wide, or not there at all. `clover_preview_layout`,
  `clover_compose_layout` and `clover_export_layout` now put each side in a pane, with a
  handle between them, and a note at the place says so and how to write it: the same
  picture is 761px wide. They also take panes out of an element around them, leave out a
  handle with no pane on each side of it, which had the page scroll sideways, and, where
  every pane has a `size`, leave out the picture's, as 60% and 40% with a handle put the
  second pane away at every width.

  Nothing to change. A `clover-layout.json` exported by 4.16.4 or 4.16.5 with such a
  Split comes out right when it is given back and exported again. A page already online
  keeps the Clover it was exported with, so export it again. A `Panel` holding something
  in no `Tab`, which was loose over the tabs in HTML and missing in React, is now refused:
  the answer gives the `Tab` to write, its `label` yours to word.

- **A ReadMore opens its text, however the text is cut.** Where the cut was in the text's
  own `style`, or in CSS that did not leave `data-read-more="open"` alone, a press turned
  the button to "Read less" and the text stayed cut short. Clover's stylesheet now lifts a
  `-webkit-line-clamp`, a `height` or a `max-height` while the text is open, in React and
  in `<clover-read-more>`. In React, text that comes late has its button too: a `Label`
  was cut short with none, as it waits for its Manifest, and so was a component that takes
  no `ref`, as `Value` in React 18.

  `<clover-read-more>` is now laid out as React's `ReadMore` is. A part in it, such as
  `<clover-label>`, is cut short by its own `style`, which did nothing before. Its button
  is `--clover-space-xs` under the text, where it was 2px, and one you give `hidden` no
  longer shows.

  Nothing to change, unless you gave React's `ReadMore` a component of your own that cuts
  short an element inside the one it returns: cut the outer one. `ReadMore` reads the
  first element in it, as `<clover-read-more>` does, and no longer clones it, so a `ref`
  of yours on it is kept, and your component is handed no `ref`, `id` or `data-read-more`.

  It adds about 0.1 kB gzip to a template (the Default template 64 B, 92 B to first view;
  `<clover-viewer>` 102 B) and 33 B to `styles.css`. Budgets raised to the next 50 B over
  what is measured (`build/size-budget.json`): a Timeline alone 30,350 B gzip; the Default
  and Gallery templates 90,250 and 35,150, and to first view the Default, Document and
  Gallery templates 106,300, 114,000 and 56,900; `styles.css` 13,300 and `base.css`
  17,700; labels alone 39,050; Document's and the Gallery's elements 162,450 and 145,900;
  and `<clover-viewer>`'s own entry 117,650.

- **A ReadMore opens all that a layout puts in it.** Clover's MCP server answered `ok`,
  with no note, to a layout that puts several parts or elements in a `ReadMore`, or none,
  though it takes one: React's code threw, and nothing showed, while `<clover-read-more>`
  opened only the first. `clover_preview_layout`, `clover_compose_layout` and
  `clover_export_layout` now put several in one `div`, and a note at the place says so and
  how to write it: the `div`'s own `style` cuts it short, and the button opens it, in a
  conversation and in an exported page alike.

  Nothing to change. A `clover-layout.json` exported earlier with such a `ReadMore` comes
  out right when it is given back and exported again. A page already online keeps the code
  it was exported with, so export it again. A `ReadMore` with nothing in it is now
  refused.

- **A preview says what it put right.** `clover_preview_layout` kept to itself what it
  changed in a layout it was given, such as a callback left out. Its answer now notes
  each, as `clover_compose_layout`'s does, and gives back the layout it shows.

- **Clover's MCP server opens a resource where it is asked to, its first Canvas too.**
  Asked for the first Canvas of a Manifest whose `start` names another,
  `clover_preview_layout` opened it at the `start`, and answered `ok` with no `opensAt`,
  so a person who asked for page 1 saw page 2 and the assistant never knew. The same went
  for Presentation 2's `startCanvas`, for a content state or a layout that names another
  Canvas, for a `start` at a time in the first Canvas, and, in the code given to a client
  that shows nothing, for an annotation on the first Canvas. The view, the layout given
  back, the code and the link now all open at the place a call names, and every answer to
  a call that gives `at` has `opensAt`. With no place named, a resource opens where it
  says to begin, as before. Where the call also runs a search, a note says that the search
  goes on to its first result: on that Canvas, or where it has none, the first of all.
  Nothing to change.

- **Clover's MCP server reads a request as a person words it.** `clover_suggest_layout`
  took some everyday words for the name of a part, and knew nothing of others. "Right up
  close" found the rights statement, "label her" the title, and "rotate the scanned
  bullhorn" the controls of a flat picture, where a 3D model was meant. "Who took it and
  when", "the credit line", "a contact sheet" and "find every mention of her name" found
  nothing. Each now finds what a person at a library or a museum means by it, and few
  parts come along that nobody asked for: "compare two photographs" is comparing alone. A
  language is known by its name, in English or its own ("in Welsh", "en español",
  "日本語"), and a request with a word misspelled ("show the annotatons") is answered with
  the word it may have meant. Nothing to change.

- **Clover's MCP server says where Clover has nothing for a need.** Asked for "a timeline
  of the strike", `clover_suggest_layout` gave the part that plays a recording, and asked
  to "let visitors leave comments", the part that shows annotations, so an assistant could
  build on one that does neither. It now answers that Clover has no timeline of events,
  takes in nothing from visitors, and makes no captions or transcripts, and each answer
  says what to do instead. A preview fitted to such a need says so too. Nothing to change.

- **Clover's MCP server says where to learn what is in a Collection.** Given a Collection,
  `clover_suggest_layout` said to ask again with a member's address, and gave none, so an
  assistant went to the web for them, and took minutes. It now says how many Manifests and
  Collections are in it, and that `clover_preview_layout` names each as it shows the
  Collection. Of a Collection in pages, it gives the total, and how many are on the first
  page where the Collection holds that page itself. Nothing to change.

- **Clover's MCP server reads an image's `info.json` in every tool.**
  `clover_suggest_layout` refused one that `clover_preview_layout` showed, and a preview
  of one took no `needs`, and no other resource beside it. Both now read it as Clover
  shows it, one Canvas with the image on it: a suggestion starts from it, and a preview
  lays it out for what is asked, by itself or side by side with up to three others. An
  `info.json` has no label, so an answer that needs a title says how to give one. Nothing
  to change.

- **A Map's current point lies over the points beside it.** Points on a Map lay in the
  order of their Canvases, so one close by covered most of the current or the chosen one.
  Those two now lie over every other point, and a press where points overlap chooses the
  one on top, and it alone. Nothing to change.

- **A Map opens with none of its places under its buttons.** A Map left the same 32px on
  every side of what it showed, and its zoom buttons are in a corner of that room, so a
  place in that corner opened under one, where a press on the place zoomed the map: on a
  map 256px tall, a line of ten places had one under Zoom out at widths from 377 to 548px.
  A Map now leaves more room at the side where a button would lie over a place, as much as
  clears it, and keeps its places as large as that allows. It holds as the Map opens and
  each time it moves to a place or changes size, for its zoom buttons, gear, Image control,
  credits and Allmaps link, and for the buttons of an Inset around it or in it, on a page
  read left to right or right to left. A Map with nothing in the way opens as it did, as do
  one place alone and a georeferenced image. Nothing to change.

  With the current point's place over the others, it adds 1.9 kB gzip to a Map to first
  view, 1.5 kB of it as MapLibre loads. Budgets raised (`build/size-budget.json`): the Map
  to first view 53,000 B and before MapLibre 27,700.

## [4.16.5] - 2026-12-21

### Fixed

- **A picture opened from a Gallery of a few cells has room.** The lightbox fills the
  Gallery's bounds, and a Gallery is as tall as its grid, so one with a row or two of
  cells opened its picture in a short strip with the rest of the window empty, on a page
  Clover's MCP server exports among others: in a window 1200 × 900, three cells gave it
  226px of height, and six with a strip of thumbnails 125px. While its lightbox is open, a
  Gallery is now at least as tall as Document, 85% of the window's height up to 56rem
  (631px and 502px for those two), and goes back to its grid's height as it closes. What
  follows it on the page moves down meanwhile. A grid taller than that is as it was, and
  so is a Gallery given a `height`. Nothing to change, unless your own CSS sets the
  Gallery's height: it grows to this too, so give `height` instead, or a `min-height` of
  your own on `.clover-template-gallery[data-lightbox]`.

  It adds 32 B gzip to the Gallery template to first view, and 10 to 82 B to a page of
  elements. Budgets raised to the next 50 B over what is measured
  (`build/size-budget.json`): the Document template to first view 113,950 B,
  `<clover-viewer>` 142,250, a composed page 115,250, a layout's page 140,150, Document's
  and the Gallery's elements 162,400 and 145,850, and `base.css` 17,650.

- **Clover's MCP server says how large each Canvas is.** `clover_preview_layout` takes a
  region in the Canvas's own pixels, and never said how many there are, so an assistant
  that measured a face on a smaller copy of a picture marked the wrong place, and was
  answered `ok`. Its answer now gives each resource's Canvases by their place, as
  `canvases`: `width` and `height` in pixels, `duration` in seconds for sound and film, and
  the Canvas's `id` where it is a web address, which an annotation made across several
  Manifests names it by. The Canvases the view opens at come first, 8 for one resource and
  20 at the most for several, and `moreCanvases` says how many are left out. Nothing to
  change. A server of your own on `CloverUIResource` is as it was.
- **Clover's MCP server names a Collection's members.** Shown a Collection, an assistant
  was told `Items: 46` and nothing more, so it could not open "the one with the wave"
  without reading the Collection from the web by itself. The summary after
  `clover_preview_layout`'s answer now lists each member by its place, its label and its
  address, in Presentation 2, 3 and 4, up to 18,000 characters for a Collection. Past
  that, or where a Collection lists its members in pages, it says how many are left out
  and where they are. An address is given only where it is a web address and nothing
  else. As someone moves about in the viewer, the app still tells the conversation how
  many there are, and its tool, `get_displayed_work`, names them where it is called.

  For a server built on `@nulib/clover/mcp`: `projectWork` gives a Collection's
  `WorkSummary` two more fields, `members` and `membersLeftOut`, and `describeWork`
  writes them. A tool that returns a `WorkSummary` as structured content, with an output
  schema that takes no other fields, adds the two to its schema, or leaves them out of
  what it returns:

  ```ts
  const { members, membersLeftOut, ...work } = projectWork(collection)!;
  ```

## [4.16.4] - 2026-12-21

### Added

- **Clover's MCP server exports a layout as files.** A fourth tool,
  `clover_export_layout` ("Export a Clover layout"), checks a layout as
  `clover_compose_layout` does and writes it as files, each its name, what it is and its
  text: `CloverLayout.jsx`, a React component; `clover-layout.html`, web components for a
  page built with a bundler; `index.html`, a whole page that works by itself, loading
  Clover at the release that wrote it from jsDelivr, with the room around the layout and
  the background a conversation shows it with; `clover-layout.css`, the layout's
  own styles by class, where it has any, which the React, web components and JavaScript
  files then load; `clover-layout.mjs`, a module whose `mountCloverLayout(element)`
  builds the layout in script; and `clover-layout.json`, the layout itself, with a file
  for each resource given as JSON. `formats` asks for some of them (`react`,
  `web-components`, `html`, `css`, `js`, `json`), all by default, and `title` titles the
  page, and is kept in `clover-layout.json`, so that file given back exports the same
  page. The page and its layout are listed first. Clover's docs offer it in the browser
  too, as their fourth agent tool. An agent that allows the server's tools by name adds
  `clover_export_layout`.

  With the other changes here, it adds 6.7 kB gzip to Clover's MCP command, 5.9 kB to its
  service on AWS Lambda and 1.6 kB to the page a host shows (243,048 B, 235,988 B and
  1,050,687 B). Budgets raised (`mcp/build/size-budget.json`): 245,000 B, 238,000 B and
  1,070,000 B.

- **A host that shows MCP Apps lists an export's files in the conversation**: each by
  its name, its size and what it is, its text to read, and where the host saves files,
  a press of its name that downloads it and Download all. A host that saves none leaves
  each file's text to copy. Where the files hold a page, the list says how to put it
  online: download `index.html` and `clover-layout.json`, then follow the steps for
  GitHub in Clover's docs, which need no code. Attach `clover-layout.json` to a
  conversation later to change the page.

### Changed

- **Clover's MCP server knows a work's title and description by those words.** A layout
  asked for "with its title over the print and its description beside it" is answered with
  the Label and the information panel, where both were said to be things Clover has
  nothing for. So are its attribution (`requiredStatement`), its license and its copyright
  (`rights`). Nothing to change.
- **Clover's MCP server tells the assistant the layout it shows.** Where
  `clover_preview_layout` arranges what it shows (a resource by itself, one fitted to
  `needs` or a `search`, resources side by side), or opens a layout at a place or with
  annotations, its answer gives that layout back, as `layout`. What
  `clover_export_layout` and `clover_compose_layout` then write is what is on screen, and
  a change asked for starts from it. A place in it names its Canvas by the Canvas's web
  address, where an answer named it by its number alone. A resource given as JSON, and a
  Collection made of more than four resources, are left out, and the answer says what to
  put back; a look asked for in the conversation is said beside it, as the CSS an export
  wears it by. A host that shows no MCP Apps is given the code, as before. Nothing to
  change.
- **`clover_compose_layout` reads a layout given by its name**, `{ "layout": { … } }`, as
  `clover_preview_layout` takes and gives one, and by its fields, as before.

### Fixed

- **React code holds a quotation mark in a prop's text.** Text with one, a phrase to
  search for (`"great wave"`), was written with escapes JSX doesn't read, so the
  component `clover_compose_layout` wrote didn't compile. It is written
  `searchQuery='"great wave"'` now. A content state given as JSON is a constant the
  module declares, as a resource given as JSON is. In web components, a font's name in
  quotation marks no longer ends the `style` it is in. Nothing to change.
- **A layout shown in a conversation says where a move led.** In a host that shows MCP
  Apps, a layout of parts kept its status region hidden until it had something to say,
  so a screen reader could miss the first ("Frontispiece, Item 2 of 3"). The region is
  there from the start now (WCAG 4.1.3). Nothing to change.
- **Clover's own spaces hold in a conversation.** In a host that shows MCP Apps, the
  page took the space from under a Canvas's label, in its information, and from between
  the paragraphs of a provider's note, along with the browser's margins. It takes off
  the browser's alone now. Nothing to change.

## [4.16.3] - 2026-12-21

### Fixed

- **`<clover-panel>` opens Search as a search starts, as React's Panel does.** A search
  started outside the Panel's Search section opens it (the root's `search-query`, a
  `<clover-search>` elsewhere, or your own `root.clover.search()`), so the results on
  the Canvas come with their list, and a Range's region picked on the Canvas opens
  Contents. As an element, that held only until a tab was chosen, and never where
  `value` was given: the Panel stayed on the section `value` or the last press put it,
  and a search's results were not shown. It now holds as it does in React. `value` is
  where the Panel opens, as `defaultValue` is, a search opens Search ahead of it, and a
  section chosen stays until the next search. Changed later, `value` still moves the
  Panel to that section, and `clover-value-change` still tells a page only of a section
  a person opened. Nothing to change in a page; to keep a Panel off Search, leave
  `search` out of its `sections`.

  Clover's MCP server shows a layout in a conversation with these elements, so one that
  runs a search now opens its Panel on Search there, as the React code it writes does.
  `clover_preview_layout` says so, where it said the Panel opened on the first section
  asked for.

  As an element it adds 29 B gzip to a page with a Panel, 19 B to a `<clover-viewer>`
  and 27 B to the layout page; React's Panel is 3 B lighter. Budgets raised to the next
  50 B over what is measured (`build/size-budget.json`): `<clover-viewer>` 142,200 B
  gzip and the layout page 140,100. With the fix below, it adds about 0.2 kB gzip to
  Clover's MCP command and to its service on AWS Lambda, in what they say of where a
  Panel opens (235,461 B and 229,118 B). Budget raised to the next kB
  (`mcp/build/size-budget.json`): the service 230,000 B. The command keeps its
  236,000 B.

- **React code from Clover's MCP server lets a Panel's tabs change.** For a Panel
  opened on a section, `clover_compose_layout` wrote
  `<Clover.Panel value="transcript" />`, as `clover_preview_layout` did for a client
  that shows no MCP Apps, and React's `Panel` holds a `value` as given until its page
  changes it: in a component saved from that code, no tab pressed, by pointer or by key,
  showed its section. It now writes `defaultValue="transcript"`, so the Panel opens
  there and shows the section chosen, as `<clover-panel value="transcript">` does. A
  Root opened on a Canvas, or on a Collection's member, is written the same way,
  `defaultCanvasId` and `defaultManifestId` where it wrote `canvasId` and `manifestId`,
  which held the view to that Canvas. A layout names each prop as it did (`value`,
  `canvasId`, `manifestId`), and the HTML written for it is as it was. Where the layout
  also runs a search (`searchQuery`), React's Panel opens on Search, as a Panel does for
  any search started outside it. In a component saved from an earlier answer, rename the
  three props.

- **React code from Clover's MCP server closes a closable Panel and expands an Inset.**
  For a Panel a layout makes `closable`, `clover_compose_layout` wrote
  `<Clover.Panel closable />`, a prop React's `Panel` does not have, so it showed no
  close button. It now writes an `onClose` that does what `<clover-panel closable>` does:
  it hides what a `PanelToggle` shows, or else the Panel itself. For an Inset it wrote
  no `onExpand` or `expandId`, which React's `Inset` needs, so a saved component did not
  compile, and in either flavor a press expanded nothing. React's code now holds whether
  the Inset is expanded, sets it as it is pressed, and gives its expand button an id. HTML's
  code sets `expanded` as `clover-expand` comes, as the Map page's example does, and an
  Inset in a conversation expands the same way. A layout now gives an Inset its `label`,
  its expand button's name. In a component saved from an earlier answer, write these by
  hand, as the Map page shows.

- **Suggestions from Clover's MCP server name a prop as React's code writes it.**
  `clover_suggest_layout` listed a Panel's `value` and the Root's `canvasId` and
  `manifestId` with no word of React's names for them. Each now carries `react`
  (`defaultValue`, `defaultCanvasId`, `defaultManifestId`). `clover_compose_layout`
  takes those names with no note, where it said to read `defaultValue` as `value`.

  With the fix above, these add about 0.9 kB gzip to Clover's MCP command and to its
  service on AWS Lambda (236,346 B and 230,043 B). Budgets raised to the next kB
  (`mcp/build/size-budget.json`): the command 237,000 B, the service 231,000 B.

## [4.16.2] - 2026-12-21

### Added

- **MPEG-DASH streams play.** A `Video` or a `Sound` whose body is an MPD (an address
  ending `.mpd`, or the `format` `application/dash+xml`, as Europeana's records give
  theirs) plays in a Canvas, a Timeline and every template, where nothing played before:
  no browser plays DASH by itself. Clover reads the MPD and feeds its segments to the
  browser through Media Source Extensions (Safari's managed ones on an iPhone, from iOS
  17.1). Nothing to change.
  - It reads segments by template (`$Number$` or `$Time$`, with or without a
    `SegmentTimeline`), by list, or by the index at the head of one file
    (`SegmentBase`).
  - Until the stream plays, it asks only for the part at the play head, so the first
    frame shows. Then it asks 30 seconds ahead, and a seek asks from where the play head
    lands.
  - It chooses a quality by how fast parts arrive and by the size the video shows at.
    Where the MPD has audio in several languages, it starts in the one captions would
    start in. It never chooses audio that describes the video unless the MPD has no
    other.
  - The stream's captions and subtitles are offered after the Manifest's: WebVTT and
    TTML files its MPD names, WebVTT and TTML in its segments (`wvtt`, `stpp`), and the
    CEA-608 captions in an H.264 or HEVC video, a track for each channel (CC1 to CC4)
    the MPD names or the video turns out to carry. A file loads once its track is
    chosen, and segments around the play head while it is. TTML's words show, without
    its styles and regions; subtitles drawn as images are not read.
  - It asks through your `request`, as everything else Clover fetches does: a `fetch` of
    your own, and the request's credentials and headers.
  - A stream that cannot go on says "This video could not be loaded." (or "This audio
    could not be loaded.") in the Body, as an HLS stream does. That covers an MPD or a
    segment that answers 401, 403 or 404, and a server that still fails after four
    tries.
  - Not played, and said the same way: a live stream (a dynamic MPD), an MPD of more
    than one Period, and a stream that is only encrypted (`ContentProtection`).
  - A stream whose fragments put each `tfdt` after its `trun`, as some older packagers
    write them, plays in Safari too: Clover moves the `tfdt` ahead before the browser is
    given it, as WebKit's Media Source Extensions refuse it where it is.
  - A Choice offers a DASH item where Clover's player can play it, so on an iPhone older
    than iOS 17.1 it starts on its HLS or MP4 item instead.

  The player loads only for a DASH stream: 8.8 kB gzip, with what finds CEA-608 captions
  in a video's frames, held to a budget of its own (`dashOnDemandGzip`, 8,800 B). The
  readers of the captions themselves load only for a stream that carries some: 3.7 kB
  gzip at the most (`dashCaptionsOnDemandGzip`, 3,700 B). Telling a DASH stream from
  other media adds 60 to 90 B gzip to a page that loads a Canvas or a Timeline up front,
  and handing a stream to its player makes a Timeline's first view 0.2 kB heavier.
  Budgets raised to the next 50 B over what is measured (`build/size-budget.json`): a
  Canvas alone 46,600 B gzip, and to first view 53,800; a Timeline 30,300, and to first
  view 57,150; the Default and Document templates 90,200 and 93,700, and to first view
  106,200 and 113,900; the Gallery template to first view 56,800; `<clover-viewer>`
  142,150; the composed page 115,200; the layout page 140,050; a `<clover-canvas>` alone
  98,650; Document's and the Gallery's elements 162,350 and 145,750; and
  `<clover-viewer>`'s own entry 117,550.

- **Clover for MCP servers plays MPEG-DASH streams** in a conversation. Its viewer app
  asks the server for an MPD and its segments, as it does for an HLS stream's playlists
  and segments, so a host's frame that blocks the stream's site still plays it.

### Fixed

- **Clover links an address from a resource only by `http:`, `https:` or `mailto:`.** A
  resource could put a script's address (`javascript:`) in a link Clover made from it,
  which React 18 and the elements wrote as given, so pressing the link ran the script on
  the page (React 19 refused it). Every address Clover links to or opens from a resource
  now passes one check, the rule IIIF's HTML already followed. `Rights`, `Id`,
  `Homepage`, `SeeAlso`, `Rendering` and `PartOf` show any other address as its words,
  unlinked, in a `span` with the part's class, a link's label and format as well, and a
  `value` given them too. `Provider` links its first homepage that passes, or shows its
  logo and name unlinked. `Download`, and About's Download button, leave out a file by
  any other scheme. Items links a Collection's member to its own address where its
  homepage fails, leaves out a member with neither, and offers no View all for such a
  page. An annotation's link passes the same check, which lets a `mailto:` link through.
  The authorization flow leaves out an access service whose page or token service fails,
  and offers no such logout. Nothing to change.

  The check adds about 0.1 kB gzip to a template in React (the Default template 121 B,
  102 B to first view), and about 0.15 kB to a page of elements (`<clover-viewer>`
  160 B), where it rides in the chunk every element loads, so a `<clover-canvas>` alone
  gains 64 B. Budgets raised to the next 50 B over what is measured
  (`build/size-budget.json`): the Gallery template 35,050 B gzip, and to first view the
  Default, Document and Gallery templates 106,100, 113,800 and 56,700, `<clover-viewer>`
  141,950, labels alone 39,000, the composed page 115,150, the layout page 139,850, a
  `<clover-canvas>` alone 98,550, Document's and the Gallery's elements 162,100 and
  145,550, and `<clover-viewer>`'s own entry 117,450.

- **A resource whose `rights` is an object opens.** Europeana writes `rights` on its
  Manifests and Canvases as an object, its `id` the statement's address, where
  Presentation 3 gives a string. Rights put the object in the page, which threw, so a
  Viewer, a template or a `Root` with Rights on one showed nothing. Rights, About and an
  image service's `info.json` now read its `id` as the address. Nothing to change.

  Reading it adds 20 to 57 B gzip to a template in React, which shows Rights in About,
  and about 0.15 kB to a page of elements with a part that shows a property, in a chunk
  of its own (`<clover-viewer>` 154 B); a Canvas, a Timeline, a Scene or a Map alone
  loads none of it. Budgets raised to the next 50 B over what is measured
  (`build/size-budget.json`): the Default, Document and Gallery templates 90,100, 93,650
  and 35,100 B gzip, and to first view the Default and Gallery templates 106,150 and
  56,750; `<clover-viewer>` 142,100; the layout page 140,000; Document's and the
  Gallery's elements 162,250 and 145,700; and `<clover-viewer>`'s own entry 117,500.

## [4.16.1] - 2026-12-19

### Changed

- **Clover's MCP server spaces every layout it composes as Clover's templates are**, on
  Clover's scale: the parts of a `Root` `--clover-space-m` apart, what sits in a pane
  beside the Body `--clover-inset` from it, clear of the area its handle takes to grab,
  and resources side by side `--clover-space-m` apart (`1rem` before). The spaces are in
  each node's `style`, as Clover's custom properties, so the code `clover_compose_layout`
  writes is spaced as the conversation shows it, and follows a page that sets them. A
  layout whose own `style` sets a gap, a margin or a padding keeps it. Nothing to change.

  The spacing adds about 1 kB gzip to Clover's MCP command and to its service on AWS
  Lambda (234,074 to 235,087 B, and 227,763 to 228,756 B). Budgets raised to the next
  kB (`mcp/build/size-budget.json`): the command 236,000 and the service 229,000.

- **The Gallery's lightbox has no background of its own.** The page shows through its
  panel, as it does through the rest of a template, and the grid and its header are out
  of sight while it is open, so nothing else shows through behind the view
  (`data-lightbox="open"` on `.clover-template-gallery`). It painted
  `--clover-color-secondary`, white by default, before. `lightboxBackgroundColor`
  (`lightbox-background-color` on `<clover-viewer>`), any CSS color, gives it one, and
  keeps the grid in sight around it (`data-lightbox="over"`), as a backdrop shows it
  (`--clover-template-lightbox-inset` and `-backdrop`). In Clover's MCP viewer app, the
  lightbox now opens on the host's ground, where it showed a box of Clover's own
  (#111113 in the dark theme).

  It adds 155 B gzip to the Gallery template in React (173 B to first view) and 211 B
  to its element; the stylesheet every template shares 20 B, and the elements' entry,
  which names every attribute, 21 B. Budgets raised to the next 50 B over what is
  measured (`build/size-budget.json`): the Gallery template 35,000 B gzip, to first view
  56,650, and its element 145,400; the templates' styles 5,750 and a Label's page
  38,950.

### Fixed

- **Items' pager of a Collection's members shows as an element.** In a `<clover-root>`,
  `<clover-items layout="pager" of="members">` threw as its code came in
  (`TypeError: … appendChild is not a function`) and showed nothing, as in a layout of
  Clover's MCP server. Its count's menu now comes in the pager's own chunk, so the pager
  comes whole, in React and as elements alike, and the pagers of a content state's
  targets and an AnnotationCollection's pages load their count's menu the same way.
  Nothing to change.
- **Items' pager keeps its count's list inside the frame or window.** The list the
  count opens ("6 / 8") hung under the pager's row, so a pager at the foot of a frame
  (an MCP App's, where Items is a pager under the Body) or of the window had its list
  cut off, sometimes with the item in focus. Where the list would run past the foot of
  the window, or of a box around it that clips it, and all of it fits over the pager, it
  now opens up, with the count and steps at its foot. Where neither side holds all of
  it, it takes the side with more room and scrolls. It is placed again as its list grows
  while open (an AnnotationCollection's pages arriving). Opened up, the menu carries
  `data-opens="up"`, and where it is held to the room there is, an inline `max-height`.
  About's language menu and the Panel's Download menu are held to the room under their
  control the same way. Focus, Escape, a press outside and stepping work as they did.
  Nothing to change. Budget raised to the next 50 B over what is measured
  (`build/size-budget.json`), for the rules' few bytes: spacing.css 4,650 B gzip.

## [4.16.0] - 2026-12-18

### Added

- **Views side by side are told apart by their landmarks.** Name each `Root`, `Viewer`
  or template with `aria-label` (`"1 / 2"`) or `aria-labelledby` (an element of the
  page's that names it), and on `<clover-root>` and `<clover-viewer>` with the same
  attributes: it is a group so named, and each landmark in it names itself and then it,
  "Items 1 / 2", "Contents 1 / 2", "Search 1 / 2", "Information panel 1 / 2", so a
  screen reader's list of landmarks tells one view's from the next. A page with one view
  needs nothing. The two elements no longer warn of these attributes.

  Naming them adds 0.25 to 0.35 kB gzip to a template in React (the Default template
  329 B, Document's 352, the Gallery's 249), 0.25 to 0.7 kB to a page of elements, and
  at most 21 B to a Canvas, a Timeline or a Scene alone. Budgets raised to the next 50 B
  over what is measured (`build/size-budget.json`): the Default, Document and Gallery
  templates 90,050, 93,600 and 34,900 B gzip, and to first view 106,050, 113,750 and
  56,550, a Timeline to first view 56,900, a Map 51,050 and before MapLibre 27,250,
  `<clover-viewer>` 141,800, labels alone 38,900, the composed page 115,050, the layout
  page 139,750, a `<clover-canvas>` alone 98,500, Document's and the Gallery's elements
  162,000 and 145,250, and `<clover-viewer>`'s own entry 117,350; Clover's MCP command,
  whose catalog now names the two attributes, 235,000 (`mcp/build/size-budget.json`).

- **`useRootNameId()`**, for a landmark of your own, in a template or a part: where the
  page names the Root, the id of what holds that name, to give after your landmark's own
  in its `aria-labelledby`.

  ```jsx
  function Places() {
    const id = Clover.useUniqueId();
    const root = Clover.useRootNameId();
    return (
      <nav aria-labelledby={root ? `${id} ${root}` : id}>
        <h3 id={id}>Places</h3>
        <ul>{/* The page's own links */}</ul>
      </nav>
    );
  }
  ```

### Changed

- **Each Canvas's annotations, Search's results by Canvas, and Download's "This page"
  and "All pages" are groups, no longer landmarks.** Each is named as it was, with
  `role="group"`, so a page's landmarks are its parts and not one for every Canvas. Each
  is a `div`, where each was a `section` (Download's outside its popover). A test or a
  style that found them by `role="region"`, or as a `section`, finds them by
  `role="group"`.
- **A Map's region is named by a hidden element of its own** (`aria-labelledby`), where
  its canvas had `aria-label`, so the name a page gives its Root can follow it ("Map 1 /
  2"). Its name is the same.
- **Clover's MCP server names where its makers are found.** Its requests' `user-agent`
  is `clover-mcp/<version> (https://clover.iiif.library.northwestern.edu)`, a name, a
  version and a contact, as a publisher's policy asks of software that reads it
  (Wikimedia's does), so a publisher can reach Clover's makers rather than block it.
- **It passes on how long a site asks to be left.** An answer of 429, too many
  requests, or of 503 that says how long to wait (`Retry-After`, in seconds or as a
  date) gives the viewer app those seconds, a day at the most (`again`), and the
  service's log says them with the read.
- **Clover's MCP server numbers every view it sets side by side**, "1 / 2", on its Root
  or Viewer, shown over the view and read as its name, where it numbered only views whose
  titles read alike, so each view's landmarks are told from the next's too.

### Fixed

- **The viewer app reads a site no faster than it allows.** It read up to six things
  at once through its server from any one site, so a site that limits how often it is
  read, as Wikimedia Commons does (two of its files at once), answered most of them
  429, and their pictures did not show. It now asks a site for two at once to start,
  and one more at once for each round of answers, up to six in all. A site that answers
  429, or 503 with a time, is left as long as it asks (ten seconds at the most), then
  asked one at a time, never more than two at once again, and asked once more for what
  it refused. An address several elements ask for at once, as a map's places each show
  their Manifest's picture, is read once for all of them. Nothing to change.
- **The conversation hears what a site answered with an error.** Where a site answered
  the viewer's requests through its server with a status of 400 or more, the
  conversation is told how many of them, with which statuses ("429 (too many
  requests)"), and that what they asked for is not shown; a site that answered only
  with errors is no longer said to be read from.
- **Clover's MCP server says what the Gallery shows.** Given a Collection, the Gallery
  shows a grid of its members, and the viewer app told the conversation that the
  Collection's first member was displayed, a moment after the Viewer loaded it behind
  the grid. It now tells the conversation the Collection, and a member only once a cell
  opens it in the lightbox, as the person's choice, the first member too. Once the
  lightbox closes, it is the Collection again, or a Collection entered from the
  lightbox. Nothing to change.

## [4.15.5] - 2026-12-18

### Changed

- **Clover's MCP server shows a resource in the Viewer's Document template.**
  `clover_preview_layout`, given a resource by itself or the Viewer with no template,
  shows it in Document, which gives an image, a video or a book's pages a wider view.
  Opened where an answer is (at a place, with annotations made in the conversation, at
  places to compare, or by a content state), it stays in the Default template, which
  opens there. A host that shows no MCP Apps is given code that names
  `template={Document}`, and a link to the playground that opens it in Document. Nothing
  to change.
- **A resource given by itself is shown as what it is**: a Collection in the Gallery,
  and annotations given as the resource where Clover opens them (georeferences on the
  Map, annotations on several Manifests in the Gallery, those on one beside the Body),
  as they were when the preview was given `needs`.
- **`clover_suggest_layout` and `clover_preview_layout` agree on a resource's layout.**
  A suggestion for a Collection, for annotations given as the resource, or for a book to
  read gives the layout the preview shows (the Gallery, the Map, Document), where it
  composed parts in a Root before.

### Fixed

- **A need to listen finds sound**: "listen", "hear", "speech", "spoken" and "talk"
  name sound, so "listen to his talk" finds the Timeline and the Transcript, and a
  video's sound meets such a need.
- **A need of several words that matches nothing no longer reads as something Clover
  lacks.** The answer says no capability matches those words and lists what the
  resource has, to ask for by name. A single word still says Clover has nothing by that
  name.
- **Browsing a Collection is browsing its members**: a need to browse ("browse the
  volumes"), given a Collection, finds the Collection component, where it found the
  page's own index and facets.
- **Resources side by side with the same label are numbered.** In a conversation, each
  view is numbered by its place, "1 / 3", shown over it and read as its name by a screen
  reader, and the answer says which share a label, so the model can say which is which,
  or give each a label of its own as JSON. Places side by side in one resource, numbered
  so for a screen reader before, show their number over each view too.
- **A refused address gets no wrong advice.** As a service, the server no longer says to
  start it with `--allow-origin`, which no one using it can: it says to give the
  resource as JSON, or an address on the public web. A link-local address, where a cloud
  keeps what it tells the machines it runs (169.254.169.254, say), is refused by any of
  Clover's servers with no word of how to allow it. Each address refused before is
  refused still.

## [4.15.4] - 2026-12-18

### Added

- **Clover's MCP server as a service records each call in its log**: the tool, how it
  went (`ok`, or the kind of failure), how long it took and how many bytes it was sent
  and answered with, the app that called it by the name and version it gives itself,
  what was asked in Clover's own words (the capabilities, parts and templates a need
  matched), and each resource by its host. It keeps no resource, no address's path or
  query, and no annotation's or search's words; of a need Clover had nothing for, its
  first 40 characters, dropped where they hold an address, an email or a long number.
  Each read of the web for the viewer app is a line too, by its host. The function in
  `dist/mcp/lambda.mjs` writes each line at INFO, so a function that runs it keeps them
  only where its log's level is INFO. The server you run yourself,
  `npx -y @nulib/clover@latest mcp`, records nothing, over stdio or HTTP.

## [4.15.3] - 2026-12-17

### Fixed

- **Clover's MCP server as a service gives an answer with no body one byte.** 4.15.2
  had such an answer (the 202 a notification is answered with) say its length was 0, but
  a Lambda function URL renames that header and sends the answer in chunks all the same,
  leaving off the chunk that ends it, so CloudFront kept the answer open for its minute,
  then broke it off. A client that reads the answer to its end waited that minute: curl,
  and the MCP SDK's own client as it connected. The function in `dist/mcp/lambda.mjs`
  now gives such an answer one byte, a line's end, typed `text/plain` where it says no
  type, so the function URL ends it. MCP says a 202 has no body, but a client sets aside
  what one holds. A 204 or 304 still has none. Nothing to change.

## [4.15.2] - 2026-12-17

### Added

- **The Viewer's `controls`**, in every template: which of the Body's controls it shows,
  as the Body's `controls` takes them, the Gallery's in its lightbox. `false` leaves out
  every one of Clover's, and an object those set `false`, as `{ fullPage: false }` leaves
  out Full screen. It never adds a control a template leaves out (Document's pages show
  none of the view's), and the panel's toggle stays. As an element, `controls="false"`,
  or the `controls` property for some of them. `@nulib/clover/templates` exports
  `bodyControls`, which hands it to each template's Body, for a template of your own.
  A page with the Default or Document template loads about 0.1 kB gzip more, and the
  Gallery's first view a few bytes. Budgets raised to the next 50 B over what is
  measured (`build/size-budget.json`): the Default and Document templates
  89,600 and 93,100 B gzip, and to first view 105,600 and 113,250; `<clover-viewer>`
  141,050, the Viewer's entry 116,750, and Document's and the Gallery's elements 161,150
  and 144,500.

### Changed

- **In a dark conversation, Clover's MCP server shows its controls as in a light one.**
  Every round control in the viewer app's dark palette (the Canvas's controls, a
  Scene's, a recording's transport, Items' steps and pager, the Map's, Document's
  toolbar) keeps Clover's dark fill and white glyph, where it was light with a dark
  glyph, and under the pointer, focused or pressed, fills with Clover's own blue,
  `#0065c3`, under the glyph, where it filled with the palette's lighter accent,
  `#71a1dd`. That accent still rings and marks a choice there, and the text, the Panel
  and the ground still follow the host's theme. A dark look asked for through
  `clover_preview_layout`'s `styling` is worn the same way: the color asked for fills a
  control where it keeps 4.5:1 under the white glyph, else the view is in Clover's
  higher-contrast mode, as on the light palette, and the notes say which. The CSS given
  for a dark page in place of a view sets the accent to that fill where it rings the
  dark ground at 3:1, else the mode. Nothing to change: a page of your own looks as it
  did, a Timeline loading 16 B gzip more to first view for the property a control's fill
  reads (`--clover-accent-fill`, which only Clover sets). Budget raised to the next 50 B
  over what is measured (`build/size-budget.json`): a Timeline's to first view 56,850 B
  gzip.

- **`Logo` blends each logo into the page.** The ground a logo is printed on, a white
  box or any other color, or none, is taken out, and the rest takes Clover's text color
  (`--clover-color-primary`), so it reads dark on a light page and light on a dark one,
  in Clover's MCP viewer too, where a host's dark theme showed a logo's white box. Its
  own colors are let go. A logo from another site is read from a copy, through the
  Root's `request.fetch` where one is given, else with CORS, and kept out of sight for
  that moment (3 seconds at the most); one that cannot be read shows as published, as
  every logo does where the system forces its colors. To keep a logo as published, set
  `blend` to `false`:

  ```jsx
  <Clover.Logo blend={false} />
  ```

  ```html
  <clover-logo blend="false"></clover-logo>
  ```

  A `<clover-provider>` holding `<clover-logo>`s now follows a change to their `alt`, as
  it does to their `blend`.

  What reads a logo and takes its ground out, 1.7 kB gzip, loads with the first logo to
  blend, so a page with none loads none of it; what starts it, and its styles, load with
  every `Logo`, 0.5 kB gzip. Budgets raised to the next 50 B over what is measured
  (`build/size-budget.json`): the Default template 89,500 B gzip and to first view
  105,500, Document's 93,000 and 113,100, the Gallery's to first view 56,100,
  `styles.css` 13,200, `<clover-viewer>` 140,950, the layout page 139,150, a
  `<clover-canvas>` alone 98,050, Document's and the Gallery's elements 160,950 and
  144,400, and `<clover-viewer>`'s own entry 116,650. An element with no logo grows a
  little too, as the styles every element adopts hold a logo's.

- **Clover's MCP server offers no Full screen.** The viewer app leaves Full screen out
  of the controls of every view it shows: the Viewer in each template, the Gallery's
  lightbox among them, and every Body, Canvas, Scene and Timeline a layout shows, even
  where the layout asks for their controls, and `clover_preview_layout`'s answer then
  says so; the rest of each cluster is as it was. The app also tells its host it is
  shown inline alone (`availableDisplayModes`), so no host makes it full screen, and no
  view fills the frame in its place any more. Nothing to change.

### Fixed

- **A floating pane follows a finger's drag at any speed, from anywhere in it.** On a
  phone, a slow drag back off a floating pane's edge that started in a box that scrolls
  inside it (the Panel's open section since 4.14.6, a Search's results or a
  Transcript's list, Document's aside) was taken by the browser, which let it go
  midway, and the pane sprang back open; only a quick flick closed it. Each such box now
  leaves a sideways drag to the pane while the pane floats, and still scrolls up and
  down. Nothing to change. Budgets raised to the next 50 B over what is measured
  (`build/size-budget.json`), for the rules' few bytes: Default to first view 105,550 B
  gzip, Document 113,150 B, and a `<clover-viewer>` in Document 161,000 B.
- **The Panel's sections sit in the viewer app as close as Clover sets them.** The
  viewer app, which shows Clover's Viewer in a conversation for Clover's MCP server and
  for a server of your own through `CloverUIResource`, laid out the elements of a
  layout by the attribute Clover keys its own layouts on, `data-layout`. Its rule,
  outside Clover's layer, made a grid of Items, the Panel and its sections too: a space
  came between each section's heading and the next, and a heading with a control beside
  it (About's Download) squeezed its label to one letter a line. The app now marks the
  elements it lays out `data-plain`, which none of Clover's carries, and the Panel shows
  as it does on any page. Nothing to change.
- **Clover's MCP server says when annotations name no Manifest to open them in.** Given
  annotations whose targets name no Manifest (commenting annotations on regions of an
  image, say, each naming its Manifest only as the target's `scope`),
  `clover_suggest_layout` said a Root would open the Manifest they are on. Clover opens
  annotations in the Manifest each target is `partOf`, so it has none to open for these.
  The suggestion now says so, as a preview of them did: give each target a `partOf`
  naming its Manifest. Nothing to change.

- **A logo in a page drawn in the browser stays until the browser says it failed.**
  Clover took away a logo it found broken as it drew it, which Safari finds of a picture
  the page's policy refuses: in Clover's MCP viewer, in a host's frame, no logo showed
  there, as it went before the viewer could load it through its server. Only a page
  drawn on the server, whose pictures can fail before Clover listens, is checked so now.
- **Clover's MCP server as a service says the length of an answer with no body.** The
  function in `dist/mcp/lambda.mjs` answers a notification (a client sends
  `notifications/initialized` as it connects) with 202 and no body, and it ended that
  answer at once. But a Lambda function URL sends what a function streams in chunks,
  and for an answer with none it may never send the chunk that ends it, so CloudFront
  in front of it kept the answer open until its origin read timeout, then broke it off.
  An MCP client reads no body from a 202 and went on, but a client that waits for the
  end, as curl does, waited and then failed. Such an answer now says its length is 0
  among its headers, so it is whole once they are; a 204 or 304 still says none.
  Nothing to change.

- **Plain text keeps its own line breaks wherever Clover shows it, as Summary, Metadata's
  values and the Annotations list already did.** A label, which IIIF makes plain text, or
  an annotation in plain text of a title, a line break, then a sentence ("Gilt headdress",
  then "A ridge of gold ornament frames the face.") read as one run of words in most
  places. Each element that shows such text now sets `white-space: pre-line` in its part's
  stylesheet, so each line break shows and the words still wrap: every title `Label` draws
  (`.clover-label`), Items' labels, summaries and header (`.clover-items-label`,
  `.clover-items-summary`, `.clover-items-header`), Contents' entries, the Canvas's menus
  (`.clover-canvas-menu legend`, `.clover-canvas-menu label`), a hotspot's popover
  (`.clover-canvas-annotation > .clover-tip`) and a point's on a recording's seek bar
  (`.clover-canvas-transport-mark-words`), the transport's captions menu, a transcript's
  cues, Search's and the Annotations list's Canvas headings, the list's place names,
  About's places and the Manifests a Canvas is part of, the information box's label, a
  recording's title, the access prompt's heading and label, Metadata's and
  RequiredStatement's labels, the link lists' words, Download's files and Document's aside
  title. Every other Tip keeps one flow, Document's title keeps to its one line (`Label`'s
  rule, `text-wrap: balance` with it, now has no specificity, so a layout's rule for its
  title wins wherever its sheet comes), and markup keeps its own lines. Items' summaries
  and the standalone Items' description show IIIF's HTML as a browser lays it out: a line
  at each `<br>` and paragraph, which ran together ("One" and "Two" read "OneTwo"), its
  source's own line breaks spaces and its character references decoded. An annotation's
  name, which its hotspot, its point, its words over a recording, its menu entry and its
  item in Items show, breaks only where the list does: in HTML at a `<br>` and between
  paragraphs, and in Markdown between blocks and at a hard line break, a paragraph's next
  line joining it and a number that opens such a line staying (`Built in\n1896. It rode`
  read "Built in" and "It rode"). A value's blank lines at its start and its end, which
  data converted from indented XML often carries (`"\n    Title\n  "`), are dropped as it
  is read, so none shows as an empty line, a plain Summary's or Metadata value's first
  `<br>` too. Nothing to change; to run a part's lines together again, set
  `white-space: normal` on its class. The text helpers (`textLines`) add about 110 B gzip
  to a page with `Label` or a list of links, and 373 B to one with Items, which loaded
  none before (`<clover-items>` 707 B, its elements' text chunk carrying Markdown's helper
  too). Budgets raised to the next 50 B over what is measured (`build/size-budget.json`):
  a Canvas, a Timeline and a Scene before what each loads later 46,500, 30,250 and 20,850
  B gzip, a Map before MapLibre 27,050; the Default, Document and Gallery templates
  89,700, 93,250 and 34,650, and to first view 105,750, 113,400 and 56,300; a Canvas and a
  Map to first view 53,700 and 50,750; `styles.css` 13,250; `<clover-viewer>` 141,200, the
  Viewer's own entry 116,950, Document's and the Gallery's elements 161,250 and 144,600,
  `<clover-canvas>` 98,100, and the label, composed and layout pages 38,650, 114,650 and
  139,250.

## [4.15.1] - 2026-12-14

### Added

- **Clover's MCP server as a service.** The package carries `dist/mcp/lambda.mjs`, the
  function that runs the server as a service, as Northwestern University Libraries runs
  it from each release npm has. No entry names it, so nothing a page or a server of your
  own loads changes; the package is about 1 MB larger unpacked.

### Changed

- **Clover's MCP server is titled "Clover - An open IIIF viewer for research and
  discovery"**, Clover and the docs' new headline, where it was "Clover - Design a user
  experience rooted in IIIF". A host shows the title where it lists its servers, and the
  Claude plugin's manifest gives the same. Its `name`, `clover-mcp`, is as it was.
  Nothing to change.

- **Clover's MCP server reads no web page for the viewer app.** What a host keeps the
  app from loading, the server reads for it, but no longer an answer typed `text/html`
  or `application/xhtml+xml` that opens as a page does, with `<`: Clover opens no web
  page, so every IIIF item shows as before. JSON a server labels a page is passed on as
  it came, and a failure that came as a page as its status alone. A part of a file,
  which only a `Video` or a `Sound` is read in, is refused by its type alone, as its
  first characters may come after a page's `<`. The app says why it shows nothing from
  such an address: an answer there is a web page.

- **Clover's MCP server says its tools and resources never change.** It advertises
  `listChanged: false` for both, where the SDK had it advertise `true`, as nothing it
  lists changes once it starts. A client at the 2026-07-28 revision that listens for
  changes (`subscriptions/listen`) is answered at once, with nothing to hear of, and the
  stream closes, where it was held open. Nothing to change.

## [4.15.0] - 2026-12-13

### Added

- **Clover for MCP servers, `@nulib/clover/mcp`**, which was a package of its own,
  `@nulib/clover-mcp`, through 0.3.0. It shows IIIF content in a conversation, in
  Clover's Viewer, where the host shows MCP Apps, and gives coding agents Clover's agent
  tools. A server of your own registers `CloverUIResource` from it, beside
  `@modelcontextprotocol/server`, which the package names as an optional peer, as it
  names `three`. What a page loads is as it was; the package is about 4.7 MB larger, for
  the viewer app and the command. Its README,
  [`packages/clover/mcp/README.md`](https://github.com/nulib-ds/clover/blob/main/packages/clover/mcp/README.md),
  has how to use it. Below, "Clover for MCP servers" has what it does, and "Moving from
  `@nulib/clover-mcp`" what changes for a server built on 0.3.0.
- **A command, `clover`**, the package's `bin` (`dist/mcp/bin.mjs`): its one command,
  `mcp`, starts Clover's MCP server, as `npx -y @nulib/clover@latest mcp` does. It needs
  only the package's own files, the MCP SDK inside it. Name the release by its tag, as
  here: for `@nulib/clover` alone, `npx` runs the copy a project has installed, and a
  Clover before this one has no command.

### Fixed

- **Moving through a long Manifest is as quick as before 4.14.6.** A rule that keeps the
  head of Document's aside its height over a held Transcript cost the browser more on
  every change to a page that loads it, whatever the page shows: `templates.css` and
  `base.css` carry it, as does the Document template as web components. Over 1,000
  Canvases in the Default template, each press of Next took some 20ms longer. The rule
  now names the head it sets. Nothing to change.

### Clover for MCP servers

- **A server for coding agents, ready to run.** `npx -y @nulib/clover@latest mcp` starts
  it over stdio, for Claude Code, Codex and any agent that starts a server by its
  command. It offers Clover's agent tools that need no page, `clover_suggest_layout` and
  `clover_compose_layout`, as Clover's documentation defines them and with its answers,
  for the version of Clover it comes with. It reads a resource's structure alone, and
  only from the public web unless it is started with `--allow-origin`. The MCP README's
  "Use it with a coding agent" has how to add it to an agent, and what it reads.
- **The same server over HTTP**, for a host that reaches MCP servers on the web, as
  ChatGPT does: `npx -y @nulib/clover@latest mcp --http 8787` serves it on your computer
  alone, at an address with a secret path, which it prints, for a tunnel to put on the
  web. Each client keeps a session, so what it said as it connected holds for every
  call, and the server says which client connected and whether it shows MCP Apps. The
  MCP README's "Use it from a host on the web" has how.
- **The ready server declares any origin on HTTPS as `https://*`**, an address with
  a wildcard for its host: ChatGPT refuses a server whose declared domains are not
  addresses.
- **IIIF content shown in the conversation**, by the same server, in a host that shows
  MCP Apps. Its third tool, `clover_preview_layout`, shows a resource in Clover's
  Viewer, or in a layout as `clover_compose_layout` takes one: the Viewer in any
  template, parts in a Root, or two to four resources side by side. To answer a question
  about an item it opens the resource at a place (`at`: a Canvas, a region, a time),
  with annotations made in the conversation (`annotations`), or sets places side by side
  (`compare`). Each is checked against the resource first, what does not hold is
  answered with what to fix and nothing shown, and nothing is written to the resource. A
  host that shows no MCP Apps is answered with the layout's code and, for the Viewer, a
  link to the playground on Clover's site. The MCP README's "Show in the conversation"
  has each input.
- **A layout fitted to the question.** `clover_preview_layout` takes `needs`, what a
  question needs in a need's words, `search`, words to search a resource for, and
  `resources`, several to show at once, and fits a layout to them and to what each
  resource has, so a model names what a question needs and never writes markup: the
  Body beside Annotations, Search, the Transcript, the Map or Contents, two to four
  resources side by side, more as one Collection made of them in the Gallery template,
  a Collection in the Gallery, a long document in the Document template, else the
  Viewer. What sits beside the Body has a toggle among the Body's controls, and closes
  as its handle is dragged past half its narrowest. Annotations given as the resource
  are fitted where Clover opens them:
  georeferences alone by the Map by itself, every image over one map, annotations on
  several Manifests in the Gallery, a cell for each, and those on one beside the Body;
  an AnnotationCollection by its first page, which the server reads too. A need a
  resource cannot meet is said in the answer, never shown as an empty box, and one that
  a Collection's members or the Manifest annotations are on may meet, which are read
  only as each opens, is said not to be known. The MCP README's "A layout fitted to the
  question" has the rules.
- **A resource given whole, as JSON**, wherever the tools take one: made in the
  conversation or reshaped from one that is published (a Collection of the items found,
  a Manifest of the pages that answer), as an object or as its JSON's text. It is shown
  as Clover shows one given whole, with nothing read for it and nothing of it said back
  to the model, which wrote it. It opens at a place by a `start` of its own, on a copy
  (a Canvas by itself in a Manifest of one, as Clover makes one; Presentation 2 at the
  Canvas alone), with the conversation's annotations listed with it and its places
  side by side. `clover_suggest_layout` reads its structure as it reads a published
  one's, and `clover_compose_layout` writes it into the code: in React a constant the
  module declares, in HTML its JSON in `iiif-content`. A host with no MCP Apps is given
  the code, with no link, which can open only an address.
- **The app draws a layout**, where a tool's result holds one
  (`structuredContent.cloverView`, which `clover_preview_layout` gives): Clover's own
  elements, built from a layout that was checked, never from markup. Where it shows
  several resources, `get_displayed_work` answers with each (`works`), and the
  conversation's context is told of each. A result with a IIIF address, as
  `CloverUIResource`'s tools give one, is shown in one Viewer, as it was.
- **Any item shows, with no origin named for it.** A host lets a framed page load from
  few origins, or none, and a server cannot know as it starts where an item will come
  from. So the app asks the server it came from for what the page may not load, and the
  server reads the web for it: a resource, an image's sizes and its tiles, annotations,
  captions, a transcript, a search, a 3D model and the pictures Items shows; a `Video`
  or a `Sound` by its file, read a part at a time and given to its player whole, 256 MiB
  at the most (16 MiB in a frame that plays a `data:` address alone); streaming media
  (`m3u8`), its playlists and its parts; and a map's basemap and georeferenced images,
  the Map component's and the map a Body opens from its Map control alike. The rule is
  the server's own: the public web and each `--allow-origin`, nothing of yours sent, 16
  MiB an answer at the most, and only for a client that shows MCP Apps. Streaming media
  and a map still need a frame that takes a `blob:` address, which a stream plays
  through and a map starts its worker from. The MCP README's "What the server reads" has
  it.
- **A fourth tool, the viewer app's alone**, `clover_read_web`, for a host that passes
  the app's calls of a tool on to the server and not its reads of a resource, as ChatGPT
  does: it reads the web for the app as a read of the server's resource does, and a host
  offers it to no model (`_meta.ui.visibility` is `["app"]`). What it read is in its
  result's `_meta`, which a host hands the app alone. A test of your server's tools that
  lists the ready server's should expect four.
- **The app says which origin a host refused**, on the page and to the conversation.
  With the package's own server it says what the server read for it, too.
- **`clover_preview_layout` answers in structured content too**, its answer before the
  view, for a host that hands its model a result's structured content in place of its
  text.
- **The server has a title and an icon**, for a client that shows them: "Clover - Design
  a user experience rooted in IIIF", and Clover's icon, given inline.
- **A Claude plugin's manifest and icon**, `packages/clover/mcp/plugin` in the
  repository, which start the server as `npx -y @nulib/clover@latest mcp`. They are not
  part of the package.
- **Everything Clover 4 shows**: images, video, sound, 3D models and text, with
  annotations, transcripts, Content Search, a table of contents and geospatial data in
  the Map component (navPlace features and georeferenced images), in its Default
  template.
- **Every IIIF resource the Viewer opens is described to the conversation**: a Manifest
  or a Collection in version 2, 3 or 4 of the Presentation API, and what the Viewer
  shows in a Manifest's place, a Canvas, a Timeline or a Scene given by itself, or an
  image service. 0.3.0 described a Presentation 3 Manifest or Collection, and said
  nothing of any other.
- **Annotations given as the content** (an AnnotationPage or an AnnotationCollection):
  the app describes the Manifest the Viewer opened to show them, then the annotations.
- **The host's size, theme, background and font.** The app asks for the height it
  needs in a frame that grows, and fills one whose height the host fixes. It follows the
  host's light or dark theme, in Clover's colors or its dark palette, on the host's own
  background where Clover's colors keep WCAG 2.2 AA's contrast on every background the
  host names, and on one of its own otherwise; its text is in the host's font. A host
  that says nothing of its theme gets Clover's light look. The ready server declares
  `https://assets.claude.ai` for the app's resources, where Claude serves its font.
- **Full screen fills the frame.** A host's frame is seldom allowed full screen. There
  Clover's Full screen has the view take all of the frame, at the height the frame
  has, until Exit full screen or Escape, and the host is told no other height.
- **A look, where the conversation asks for one.** `clover_preview_layout` takes
  `styling`: a palette (`theme`, `"dark"` or `"light"`), an accent (`accent`, a color as
  a hex) and a font (`font`), which come before the host's. It is for a look the person
  asked for or suggested, and the model is told to give none by itself. A look keeps
  WCAG 2.2 AA's contrast: an accent is worn with a step of it for its text where it
  needs one, or in Clover's higher-contrast mode, and one that could not ring at 3:1 on
  white in the light palette is answered with a darker one that holds, and nothing
  shown. An accent with no theme is worn in the host's, as each palette needs it. The
  result carries what the page wears (`structuredContent.cloverStyling`, one look, or
  one for each palette), which the app holds to the same contrast before wearing it. A
  host that shows no MCP Apps is given the look as CSS. The MCP README's "Show in the
  conversation" has it.
- **Links and files go through the host.** A link out of the Viewer is opened by the
  host, and a file from Clover's Download saved by it, where the host offers to.

### Moving from `@nulib/clover-mcp`

- **Install `@nulib/clover`, and import from `@nulib/clover/mcp`.** `CloverUIResource`,
  its options and its methods are as they were, and so are the IIIF helpers and what a
  tool returns, so a server's code changes only where it names the package:

  ```diff
  - import { CloverUIResource } from "@nulib/clover-mcp";
  + import { CloverUIResource } from "@nulib/clover/mcp";
  ```

  `@modelcontextprotocol/server` is an optional peer of `@nulib/clover`, so npm installs
  it only where you name it, as a server that imports it does already.

- **The library is an ES module alone**, as every entry of `@nulib/clover` is, where
  0.3.0 gave CommonJS too (`dist/index.cjs`). A CommonJS server `require()`s it on Node
  20.19 or later, which loads an ES module so.
- **The example server is `dist/mcp/local-server.mjs`**, an ES module, where 0.3.0 had
  `dist/local-server.cjs`: a host that starts it by its path takes the new one
  (`node_modules/@nulib/clover/dist/mcp/local-server.mjs`). The MCP README's "Try it"
  has it.
- **The viewer app is Clover 4's Viewer**, in place of Clover 3.x's.
- **Clover 4 fetches an image's sizes and tiles**, so an image server's origin goes in
  `connectDomains` as well as `resourceDomains`. The MCP README's "The domains a server
  declares" has what each list is for, and what streaming media and the Map component
  need.
- The app is Clover's web components, the Viewer and every part it is made of, with no
  React in it.
- **The app's page is about 3.6 MB**, 1 MB gzipped, where 0.3.0's was about 2.1 MB and
  0.6 MB: half of it is MapLibre, the engine Clover 4's Map component runs on. A server
  that returns a response whole needs room for it: from an AWS Lambda, where such a
  response may be 6 MB, the answer to a read of the resource is about 3.8 MB.
- **The list of resources gives the app as `text/html;profile=mcp-app`**, the type a
  read of it gives, where 0.3.0 listed `text/html`: the MCP Apps specification says a
  resource's declaration should carry it. A read is as it was. A test of your server's
  that expects `text/html` in its list of resources needs the new type.
- **`projectWork` reads a resource in any version**, where 0.3.0 read Presentation 3's
  shape: a Presentation 2 resource, identified by `@id`, now gets a summary where it got
  `null`, with its `description` as the summary, its `attribution`, its `within` as
  `partOf`, its `related` as the homepage and its Canvases or members counted. A
  `WorkSummary` has the fields it had. The MCP README's "IIIF helpers" has what is read
  of each version.
- **A summary's `type` is one word**: IIIF's name for it since version 3 (`sc:Manifest`
  is `Manifest`), `ImageService2` or `ImageService3` for an image service, and `Unknown`
  for a type that is more than a word, which 0.3.0 gave as written. It opens the
  sentence `describeWork` begins with.
- **`itemCount` is a resource's `total`** where it lists nothing of its own: a
  Collection that gives its members in pages, an AnnotationCollection. 0.3.0 gave none.
- **Where the Viewer shows an error, nothing is displayed.** `get_displayed_work`
  answers that what it was given could not be shown, and the conversation's context is
  told so in place of the work that was on screen, with the usual reasons: its publisher
  does not let other sites read it, the host does not let the app load from its address,
  or it is not IIIF the Viewer opens. A tool answers before the app is on screen, so the
  app is what can say.
- The example server's default origins include Digital Collections' streams and the IIIF
  Cookbook, and `describe_iiif_item` holds each redirect to the allowed origins. Its two
  tools say they take any IIIF resource the Viewer shows.
- **The app no longer handles a Collection's member labeled "Next page" itself.** Clover
  4 enters a Collection inside a Collection, so a page of search results goes on to the
  next as any member is moved to.

## [4.14.9] - 2026-12-12

### Changed

- **A `fetch` of your own (`request.fetch`) asks for streaming media and for what the Map
  loads**, as it asks for everything else Clover fetches. Until now hls.js asked for a
  stream's playlists, segments and keys itself, and MapLibre for a basemap's style,
  tiles, sprites and glyphs and a source's data, so a page's `fetch` saw none of them.
  Where `request.fetch` is given:
  - hls.js asks through it, with the request's credentials and headers, its time-outs
    and retries as hls.js's own loader has them, and how much of a segment has come
    counted as it comes, which hls.js chooses a quality by.
  - MapLibre asks through it, its worker too, with neither the request's credentials
    nor its headers: a basemap's server is not the resource's.
  - A georeferenced image the Map lays over the ground is asked for through it, with the
    request's credentials and headers, and decoded from what it answers. Where that
    gives nothing to decode, the image is asked for as an element, as before.

  A page that gives no `fetch` loads neither module that asks this way, and nothing
  changes for it.
  Native HLS (where Media Source Extensions cannot run), a `Video` or a `Sound` by its
  file and an `<img>` are still the browser's own to ask for. What tells whether a page
  gave a `fetch` loads with every Timeline and Map, 118 B gzip and 105 B. Budgets raised
  to the next 50 B over what is measured (`build/size-budget.json`): a Timeline's to
  first view 56,800 B gzip, a Map's 50,650, and a Map before MapLibre 26,950. The
  elements load none of this code up front. Five budgets 4.14.8 left little room under
  rise the same way: the Default template to first view 104,900, `<clover-viewer>`
  140,400, Document's and the Gallery's elements 160,450 and 143,850, and the layout page
  138,600. Their code grows 15 B at the most (a Canvas handing its map the request, and
  the Gallery's summary); the rest is in the hashed names of the chunks they import,
  which change as those chunks do.

- **`Items` alone reads a IIIF resource given as its JSON's text**, as a `Root` does:
  `<clover-items iiif-content='{"type": "Collection", …}'>` lists it with nothing asked
  for, where the text was asked for as an address. An object, as the React prop or the
  element's property, was read so already. Nothing to change.

### Fixed

- **A map given its places uses your `request`.** The map a Canvas opens from its Map
  control, small or expanded, and a `Map` given a `navPlace` or `georeferences` of its
  own, asked for their georeferenced images and their places' pictures with none of the
  request's credentials, headers or `fetch`. Each is handed them now: the Canvas's to
  its map, a Map's own where it stands alone, and inside a Root the Root's. So a `fetch`
  of your own asks for these maps' basemaps as well, as it does for a Map that follows
  a Root. Nothing to change.

- **The Gallery shows a Collection's own summary under its title, or none.** Opened on a
  Collection with no summary, it showed its first member's under the Collection's
  title, as though it were the Collection's. A Collection with a summary, and a Manifest,
  show theirs as before. Nothing to change.

### Documentation

- `<clover-root>`'s and `<clover-viewer>`'s `iiif-content` say they take a IIIF resource
  itself, as JSON, as Clover has read it: the JSON's text in the attribute, as an object
  in the `iiifContent` property, or as the React prop.

## [4.14.8] - 2026-12-12

### Added

- **A toggle slides its pane in and out beside the others.** Shut by its toggle (a
  template's, or a `PanelToggle` that names it) or its own close button, a pane beside
  the others slides out past the Split's edge, its contents fading, as a drag on past
  its narrowest slides it; opened, it slides back in. A pane your layout shows or hides
  by itself, with no press for it, still shows and hides at once. It is on by default,
  in every template and in a Split of your own: `animatePanes={false}` on the Viewer, on
  a template or on `Split` (`animate-panes="false"` on `<clover-viewer>` or
  `<clover-split>`) shows and hides it at once, as before. Where the browser asks for
  reduced motion, it always does. While a pane slides out it keeps its `hidden` and is
  marked `data-split-leaving`; a style of yours that draws a pane only `:not([hidden])`
  can take `[data-split-leaving]` too, so the pane looks the same as it goes. Budgets
  raised to the next 50 B over what is measured (`build/size-budget.json`): the Default
  and Document templates 89,000 and 92,500 B gzip, and to first view, with the Gallery,
  104,850, 112,600 and 56,050; `<clover-viewer>` 140,350, the Viewer's entry 116,100,
  Document's and the Gallery's elements 160,400 and 143,800, `<clover-canvas>` 98,000,
  the layout page 138,550, the composed page 114,500 and the Label's page 38,550.
- **`useSlide` from `@nulib/clover/templates`.** Its `mounted` stays `true` while a pane
  slides out, so a template can keep the pane's content until it is gone, as Document's
  aside now does.

### Fixed

- **A pane dragged shut no longer pushes the Body past its width.** Where something hangs
  over the pane's edge onto the bar (Document's aside's close button), the Body grew that
  much more as the pane went, then snapped back. The pane now slides by its margin only
  as far as its own width and bar, and what hangs over its edge moves the rest of the way
  by its own `translate`, so the Body never grows past the room it will have and the
  close button stays over the bar. Nothing to change on your side.

## [4.14.7] - 2026-12-12

### Fixed

- **Document's search field sits level in its toolbar capsule again.** Since 4.14.6 the
  results' box, empty there, kept its place under the field, so once a search found
  something the capsule grew taller than the field, leaving a band of its dark fill
  under it. Nothing to change on your side.

## [4.14.6] - 2026-12-12

### Changed

- **The Panel's open section scrolls in a box of its own between the headings**, as a
  code editor's sidebar does, where the headings stuck over it at the top and the foot
  of the pane. Nothing passes under a heading now, so a heading paints no ground: the
  page shows through it, where the stuck headings showed as darker bands on any page
  whose ground was not Clover's own, and a fast scroll let what they covered flash past
  them. The same for tabs, whose row stays as their panel scrolls. Where a box holds the
  Panel to a height (a template's pane, a box of the page's own), `Sections` measures
  the room the headings leave and marks the list `data-fit`; on a page that grows with
  it, on a screen under 32rem tall, or where the room would leave the open section
  under two lines of its text, the sections run on as before and what holds them
  scrolls. The open box is a tab stop while it scrolls, as a tab panel is, and what
  takes the keyboard's focus in it comes to rest whole in it, in Firefox too (WCAG
  2.1.1, 2.4.11). In base.css the headings, Search's field and the Transcript's find
  field are no longer surfaces painted in the page's `Canvas`.
- **A held Search or Transcript (`sticky`) keeps its field where it is and scrolls its
  list in a box under it** (`.clover-content-search-results`,
  `.clover-transcript-scroll`), wherever something holds it to a height: a Panel's open
  section, Document's aside, a box of the page's own. Where nothing does, the list runs
  on with the page. A plain-text transcript, which has no field, is not held.
  `--clover-content-search-top` and `--clover-transcript-top` are gone with the field
  stuck over its list. Budgets raised to the next 50 B over what is measured
  (`build/size-budget.json`): `templates.css` 5,700 B gzip and `spacing.css` 4,600 B,
  where the open section's box and the held lists set their room; `base.css` is 280 B
  lighter.

### Fixed

- **A Search result or a Transcript cue an arrow key reaches comes to rest whole in
  sight in Safari too.** Where a press brought focus to the list first, WebKit shows no
  focus an arrow key then moves, and Clover left such a row where the browser put it:
  under load, a row whose neighbors were still taking their height could rest past the
  window's foot (WCAG 2.4.11). A row the keyboard reaches is now brought into sight in
  every box that scrolls it and the window, in every browser. Budgets raised to the next
  50 B over what is measured, as web components: a page with a Canvas alone 97,950 B
  gzip, a Document 159,850 B and a layout of containers 138,050 B.

## [4.14.5] - 2026-12-10

### Fixed

- **A view that fills the window in place of full screen is the window's size.** Where
  an element cannot go full screen (iPhone Safari, a frame not allowed it) the Viewer,
  Root or Canvas fills the window instead, and what sized or placed it on the page still
  held there, which a browser's own rules for `:fullscreen` outweigh. In a window shorter
  than the Default template's least height (a phone on its side, 844 by 390) the filled
  Viewer was 574px tall with nothing to scroll: its Items lay under the window's foot,
  and keyboard focus went to them there, out of sight (WCAG 1.4.10, 2.4.7, 2.4.11; not
  in Firefox, where that least height has no effect). A Gallery given a `height` kept
  it, however short the window. A Canvas or a Scene by itself, whose place is set
  inline, never left its box, while the page around it was locked. A page's own rule or
  `style` on the root (a `height`, a `max-width`, a margin) held too. The filled root's
  place and size are `!important` now, as the browser's are for `:fullscreen`, and its
  least sizes zero: it is the window's size and no taller, a Root scrolls what a short
  window does not hold, the Body keeping its least height, and focus that moves under
  the window's foot comes into view. A page styling `[data-fill-screen]` still sets its
  colors and padding, and no longer its place or size, as with `:fullscreen`. The same
  in React and as web components. Nothing to change. Budgets raised to the next 50 B
  over what is measured (`build/size-budget.json`): the Default and Gallery templates to
  first view 104,600 and 56,000 B gzip, `styles.css` 13,150 and `base.css` 17,600.

## [4.14.4] - 2026-12-10

### Fixed

- **A toggle that names a floating pane tells its page of a press once.** A
  `PanelToggle`, or a `<clover-panel-toggle>`, pressed within a frame of finding its
  pane changed (as the pane first floats over the others, say) told `onOpenChange`
  (`clover-open-change`) the pane opened, then shut, then opened again, for one press
  that opened it. Nothing to change. Budgets raised to the next 50 B over what is
  measured (`build/size-budget.json`): `<clover-viewer>` 139,850 B gzip, Document's and
  the Gallery's elements 159,800 and 143,250, and the layout page 138,000.

## [4.14.3] - 2026-12-10

### Added

- **A pane with a toggle shuts when its `SplitHandle` is dragged on past half its
  narrowest**, as its toggle shuts it, in every Split and template. Past its narrowest
  the pane slides out past the Split's edge with the pointer, its contents fading; let go
  short of half, it springs back, and a flick shuts it too. Focus on the handle goes to
  the toggle, which opens the pane again at the width it had. A pane no toggle names
  stops at its narrowest, as before. What hangs over the pane's edge onto the bar
  (Document's aside's close button) is marked `data-split-hangs` and slides out with it,
  unfaded. While a pane slides, the Split carries `data-shutting` (`start` or `end`) and
  `--clover-split-room`, and the pane `data-shutting` (`left` or `right`),
  `--clover-split-past` and `--clover-split-fade`. The code that slides it loads as the
  pointer first comes to a handle whose pane can shut. Budgets raised to the next 50 B
  over what is measured (`build/size-budget.json`): the Default, Document and Gallery
  templates to first view 104,550, 112,200 and 55,950 B gzip, and the Default and
  Document templates alone 88,650 and 92,200; `styles.css` 13,100, `templates.css` 5,650
  and `base.css` 17,550; `<clover-viewer>` 139,800 and its own entry 115,750; Document's
  and the Gallery's elements 159,750 and 143,200, `<clover-canvas>` 97,900; the composed
  and layout pages 114,400 and 137,950.

### Changed

- **Document's page thumbnails are 12rem at their narrowest**, 8rem before.

### Fixed

- **A floating pane swiped part of the way toward its edge, then held still and let go,
  springs back**, where it closed as if flicked: its speed is now taken from its last
  100ms of moves.

## [4.14.2] - 2026-12-09

### Fixed

- **A Presentation 2 resource keeps what it is `within`, as `partOf`.** A Manifest, a
  Collection or a Canvas that names what holds it, by its address or as an object with
  its label, once or several times, now gives each to `PartOf`. Until now only a
  Manifest's Collection named by its address came through, and the rest were dropped.

- **A Presentation 2 resource's `related` page is its `homepage`**, as Presentation 3
  names it. `Homepage` shows each one, in its order, with its label and format. Until now
  the first went to a provider the resource never gave, so `Provider` showed the page's
  label as a provider's name, and the logo, if any, linked to that page. A `logo` now
  shows in `Provider` on its own, unlinked, and a resource with `related` and no `logo`
  has no provider.

- **A Presentation 2 AnnotationList, or a Layer of lists, opens as `iiifContent`.** It
  opens the Manifest its annotations' Canvas is `within` (an `on` with `within`, as
  Mirador 2 writes one) at its first annotation, with every one shown and walked as one
  whole, as an AnnotationPage's are. Until now either failed with "Cannot show a
  AnnotationPage"; one whose annotations name no Manifest now says "The annotations name
  no Manifest". Presentation 2 is read only in the chunk that loads for it; what tells
  such a list apart, and follows a list's `next` by its `@id`, loads with every view, at
  most 29 B gzip. Budgets raised to the next 50 B over what is measured
  (`build/size-budget.json`): the Default template's to first view 103,750 B gzip, and
  the Document template alone 91,550; a Canvas to first view 53,650, a Timeline's 56,700
  and a Scene's 31,250; a Map before MapLibre 26,850.

- **A Presentation 2 Manifest's AnnotationLists show their annotations.** The lists a
  Canvas names in `otherContent` were fetched and then read as empty. Their annotations
  now show as a Presentation 3 Manifest's do, a text body's `chars` as its words.

## [4.14.1] - 2026-12-08

### Added

- **`--clover-player-surface` sets the dark of a recording of sound's player.** The
  player's ground is its artwork's colors, or the accent where it has no artwork,
  darkened by this color (`#1a1d1e` where a page sets none). Its words are
  `--clover-player-text` (`#fff`), which reaches the player's title and the controls in
  it alike now, as it reaches a video's. Both are on Styling's
  [Variables](https://clover.iiif.library.northwestern.edu/docs/styling/variables) page.

### Fixed

- **A recording of sound's player keeps its contrast whatever the round controls' colors
  are** (WCAG 1.4.3, 1.4.11). The player took its dark from `--clover-color-control` and
  its words from `--clover-color-control-glyph`. On a page that gives the round controls a
  light fill and dark glyphs, as a dark page may, it had a light ground and dark words
  over its artwork's colors: its title 1.01:1 over a dark artwork, its seek bar's rail
  1.58:1, and its Captions menu's words 1.04:1. Its colors are its own now, light on dark
  in every theme, and the controls' two colors no longer reach its ground or its words;
  the round buttons in it take them as before. On Clover's own colors nothing changes.

- **A point shows its dot in its ring on a dark page** (WCAG 1.4.11). A point at rest, on
  an image (`.clover-canvas-annotation-point`), on a recording's seek bar
  (`.clover-canvas-transport-mark-point`) and on the map, is a dot of the controls' fill
  in a ring and an edge. Its ring was `--clover-color-secondary` and its edge
  `--clover-color-primary`, so on a dark page that keeps the controls' dark fill the ring
  took the page's ground and the dot was lost in it, 1.11:1 on a ground of `#111113`.
  Its ring is the controls' glyph color (`--clover-color-control-glyph`) and its edge
  their fill (`--clover-color-control`) on every page now: on such a dark page a point's
  ring is white and its edge dark, as on a light page. Colors that hold 4.5:1 as a
  control's glyph on its fill hold as a point. On Clover's own colors nothing changes.
  Budget raised to the next 50 B over what is measured (`build/size-budget.json`): the
  Gallery template's alone, 34,500 B gzip. It loads none of this up front, but the names
  of the chunks it loads on demand change with it.

### Documentation

- Styling's Colors page checks "A point at rest" as `control` in a ring of
  `control-glyph`, and Variables lists `--clover-player-surface`.

## [4.14.0] - 2026-12-08

### Added

- **Images whose provider controls access show once access is granted, as IIIF
  Authorization Flow 2.0 defines it.** Where an image service names a probe service, the
  Body holds the image back, as it does behind a placeholder, and shows the provider's
  prompt in its place: its heading, its note, its lists and links kept, and a button
  with its label, which opens the provider's page in a new tab and says so. Clover asks
  again as the user comes back, and says why a try failed in the provider's words. The
  `active`, `kiosk` and `external` profiles are read, with one prompt for each access
  service, so one press is enough for every page of a book, and Document's other pages
  then show their own images in place of what the provider leaves open, asked about
  quietly with the token the page holds, never with a prompt of their own; tokens are
  kept in memory, and asked for again quietly before they expire. A picture of your own
  that stays on the page does the same with `useThumbnail(source, size)`, a hook from
  `@nulib/clover`: it gives the URL `resolveThumbnail` gives, then gives it again as
  access to the image is granted or let go. As web components, the root's
  `clover.thumbnail(source, size, onPicture)` does the same, and returns a function that
  stops it. Where the access service has a logout service, the Body's controls offer Log
  out (`.clover-canvas-button` with `data-button="log-out"`), named as the provider
  names it. Every template has it, and every layout with a Body, with nothing to set.
  Its styles are `styles/access.css`, which `styles.css` includes and the Canvas loads
  with the prompt; its control labels and announcements are in every language Clover
  includes. A page with a Content Security Policy lets the token service's origin
  through in `frame-src`, and the probe service's in `connect-src` ([IIIF
  Authorization](https://clover.iiif.library.northwestern.edu/docs/authorization)).
  Access to sound, video, text and 3D models, and Authorization 1.0, are not read yet.
  The prompt, the flow and Log out's glyph load only with the first image found under a
  probe; what finds one, and holds the view back, loads with every Canvas, about 1.3 kB
  gzip. Budgets raised to the next 50 B over what is measured
  (`build/size-budget.json`): the Default, Document and Gallery templates to first view
  103,700, 111,350 and 55,750 B gzip, and alone 87,950, 91,500 and 34,450; the Canvas's
  initial script 46,450, and a Canvas to first view 53,600; a Timeline's 30,200 and
  56,650; a Scene's 20,800 and 31,200; a Map to first view 50,550 and before MapLibre
  26,800; the translator 3,950, with its English; `base.css` 17,450 and `spacing.css`
  4,400; `<clover-viewer>` 139,050 and its own entry 114,950; Document's and the
  Gallery's elements 158,950 and 142,450, `<clover-canvas>` 97,800; labels alone 38,500,
  the composed and layout pages 114,150 and 137,300.

### Fixed

- **Items and Thumbnail show a picture's own image where the one Clover asked its service
  for does not load.** A service can say more than its server answers: Wellcome
  Collection's thumbnails name their protected image service, which refuses their full
  size. The `thumbnail`'s own address, or the image's, shows in its place, where a broken
  image showed before.

## [4.13.2] - 2026-12-08

### Added

- **A guide for coding agents comes with the package.** `llms.txt`, beside the package's
  `package.json` (`node_modules/@nulib/clover/llms.txt`, exported as
  `@nulib/clover/llms.txt`), is written at each build for the version being published:
  what Clover handles, by format and for research, how to use the Viewer and its
  templates, and how to compose a layout of your own, each with its code in React and as
  web components, then where that version's types and its Custom Elements Manifest are.
  To have a coding agent read it first, add a line to your project's `AGENTS.md` or
  `CLAUDE.md`: "Before writing code with `@nulib/clover`, read
  `node_modules/@nulib/clover/llms.txt`." Nothing to change, and nothing more for a page
  to load.

### Fixed

- **Full screen on iPhone.** An image's or a Scene's Full screen control was hidden on
  iPhone Safari, which allows full screen on a video alone. It shows there now, and where
  an element cannot go full screen the Viewer, Root or Canvas fills the window instead,
  page scroll locked, until Exit full screen or Escape. The same in React and as web
  components. A page styling `:fullscreen` can style `[data-fill-screen]` the same way.
  Nothing to change.

- **Exit full screen no longer lies under the Canvas's controls on a phone.** The row of
  controls started clear of a round button where the way out of full screen is a labelled
  pill, so on a narrow Body (a phone in full screen) Zoom in and Zoom out covered it. The
  row now starts clear of the pill's own width, and the controls that no longer fit wait
  behind More. Nothing to change.

- **A stream that cannot be loaded says so in the Body.** Where hls.js could not load
  an HLS stream (its playlist or segments answering 401, 403 or 404, as media behind
  access control answers until access is granted, or refused by CORS), the Body stayed
  empty and said nothing: hls.js plays a stream through Media Source Extensions, so the
  element sent no `error` of its own. Once hls.js gives up on the stream, the Body says
  "This video could not be loaded." (or "This audio could not be loaded.") in its
  middle, in the same status it gives when the browser cannot load a video or audio
  file, until another source takes its place. Errors hls.js recovers from are still
  left to it. Nothing to change. Budget raised to the next 50 B over what is measured
  (`build/size-budget.json`): the Document template's to first view, 109,250 B gzip. It
  loads none of this, but the names of the chunks it loads change with it.

## [4.13.1] - 2026-12-06

### Fixed

- **About's language toggle marks the interface language in use where the resource has
  none of it.** A French visitor to a resource in English and Japanese saw EN marked over
  a French interface, and a press on EN did nothing. FR is marked now, as it was once
  chosen, and EN turns the interface English in one press. Where Clover has no strings
  for the language read, that one keeps the mark, as before: a German visitor reading
  German sees DE marked. Budgets raised to the next 50 B over what is measured
  (`build/size-budget.json`): the Default template's, 86,150 B gzip, and the Document
  template's to first view, 109,200 B.
- **Document loads its downloads' links only where there is something to download.**
  Every page in Document fetched Clover's Download as it opened, with nothing to
  download too, about 2 kB gzip (1.5 kB as `<clover-viewer>`) that the sizes given for
  its first view left out: the toolbar found whether to show its Download button by
  loading the links, hidden, and watching whether any came. It asks the resource itself
  now, as About does in Default: a `rendering` with an address, the Manifest's or a
  Canvas's in view. With nothing to download, nothing of Download loads. Where there is
  something, the button comes with the toolbar's other controls, no longer a moment
  after them, and its links load as it first shows, so a press opens them at once;
  pressed before they have come, it opens as they do. Its holder,
  `.clover-template-document-download`, is in the page only while there is something to
  download, where it was `hidden` before. Nothing to change. Budgets raised to the next
  50 B over what is measured (`build/size-budget.json`), for the toolbar's own look at
  the resource: the Document template's, 89,500 B gzip, and its element's, 156,450 B.

### Documentation

- **A `<clover-map>` alone is given at what a page loads, 98 kB gzip.** The docs gave
  87 kB since 4.10.0 (86,510 B, where a browser fetches 98,439): that figure left out a
  map's list of its places and georeferenced images, which loads with a map that has
  any to list, and which the figure for React's `Map` counts. Nothing loads
  differently. An element alone is now measured from the same list of modules as its
  part (`build/sizes.mjs`), so the two cannot drift apart.

## [4.13.0] - 2026-12-05

### Added

- **A Split floats the panes that do not fit beside the others** (WCAG 1.4.10;
  `Clover.Split` and `<clover-split>`). A Split kept each pane at its `min` however
  narrow it was, so on a phone two panes' minimums ran past the page, which scrolled
  sideways. It goes by its own width now, never the window's: where its panes do not
  fit side by side, a side pane floats over the others from its own edge, as the
  templates' panels do. It starts shut, with a toggle that opens it: a `PanelToggle` of
  the page's own that names it, else one among the controls of the `Body` in the row,
  else one along the Split's top. Opened, it slides in and takes focus, the rest of the
  Split under a wash and out of reach; Escape, its close button (its Panel's, or one of
  its own), a press on the wash, a drag back off its edge or its toggle puts it away,
  and focus goes back to its toggle. The panes left in the row share its width where
  they still do not fit, so none runs past the Split and none is left with no room. A
  Split never stacks its panes.
  - `SplitPane`'s `float` (`float` on `<clover-split-pane>`) says whether a pane floats:
    `true` (the bare attribute, or `"auto"`) where the panes do not fit; a width
    (`"48rem"`, `768`) while the Split is narrower than that; `"always"` at every width;
    `false` (`"false"` or `"never"`) never, so it stays in the row. By default a pane
    with a `size`, or the one that holds the `Panel`, floats where the panes do not fit;
    any other, and the one that holds the `Body`, stays.
  - `SplitPane`'s `label` (`label` on the element) names the toggle the Split draws for
    the pane ("Pages"). Default: "More information".
  - `Split`'s `float` takes a layout's own drawers (`usePanelPane`'s `splitProps`, or
    `useDrawer`'s), each floating at a width the layout measures: the Split draws the
    wash beside each and puts it away on Escape, and floats no pane of its own. The
    templates' panels and Document's thumbnails are such drawers.
  - A floating pane's own close button sits in a bar along its top that holds as the
    pane scrolls (`.clover-split-close`). What focus moves to in the pane comes to rest
    below the bar, never under it (WCAG 2.4.11), and `Items` keeps its selection clear of
    the room any box it scrolls in keeps at its edges (`scroll-padding`).
  - A Split that floats panes of its own loads the rules for it as it mounts, a chunk of
    their own, once for the page; a Split handed a layout's drawers, as the templates'
    are, never loads them. Drawn in the page, it holds still until they come, its room
    kept (`data-arranging`), so its panes never show beside one another a moment before
    they float, then fades up as Clover's parts do as their code comes (`data-arrived`,
    `--clover-arrive`). One hydrated from a server's markup is left as it is meanwhile.
    Where they never come, its panes stay beside one another.
- **`PanelToggle`'s `label`** (`label` on `<clover-panel-toggle>`), its name where it
  shows something other than the information panel. And a `PanelToggle` whose `controls`
  names a `SplitPane`, or what one holds, is that pane's toggle: the Split draws none of
  its own for it, and while the pane floats over the others the toggle opens it there
  and puts it away. `onOpenChange` (`clover-open-change`) is told however the pane is
  put away there, so a pane put away over the others is hidden beside them too.
- **`paintedSources(canvas)`**, from `@nulib/clover` and `@nulib/clover/helpers`, lists
  every image a Canvas paints, in painting order, each as a source for
  `resolveThumbnail`, cut to the region of it the Canvas shows, and with its `place`: the
  part of the Canvas it is painted on (its target's `xywh`), in shares of the Canvas
  from 0 to 1, and none where it covers all of it. A layout of your own can picture a
  Canvas that sets several images on one page with it, as Document's pages do (below).

### Changed

- **A Split's handle is not shown where it has nothing to move.** Beside a pane that is
  hidden, or floats over the others, it is hidden too, and comes back with the pane.
  Where its pane has no room to give or take (its `min` is its `max`, or the row has no
  more), or neither pane beside it has a `size`, it keeps its place in the row, out of
  sight and out of reach of a pointer, the keyboard and assistive technology
  (`data-still`), so the keyboard never stops on a bar that sizes nothing. It reads its
  pane's `size`, `min` and `max` again as they change.
- **A pane over the others is the Split's to style, for the templates too.** The
  templates' panel and Document's thumbnails over a narrow page are panes their Split
  floats: each carries `data-float="over"`, `data-side` and `data-open`, the Split
  `data-float` (`shut` or `over`), and the wash beside them is `.clover-split-scrim`,
  their rules in the Split's sheet (in `styles.css`). Their Split keeps
  `clover-template-panes` and `data-panel`, but their panes no longer carry
  `clover-template-drawer`: a rule of a page's own for them selects
  `[data-float="over"]`. A layout of your own that still marks its drawer with
  `clover-template-drawer` and its wash with `clover-template-scrim` is styled as
  before. A floating pane is as wide as its `size` (`24rem` with none), never wider than
  the Split less a strip. `useDrawer`, `useFollowFocus`, `useWideEnough`, `preloadDrag`,
  `BESIDE_REM`, `PAGE_MIN` and `PANEL_MIN` are the Split's own now, and
  `@nulib/clover/templates` exports them as before. A drawer handed to a Split's `float`
  gets its wash and Escape from the Split, as `usePanelPane`'s `splitProps` hands it the
  Panel.
- **A region's inset is `m` on a small screen everywhere at once.** Under 31rem,
  `--clover-inset` is `m` on `:root`, where the scale sets it, so every region and the
  Body's controls stay in line: Document's aside, which kept `l`, has its close level
  with the thumbnails' toggle beside it, and the Gallery, its lightbox, a Map's controls
  and Document's page column are `m` in on a phone too. A page's own `--clover-inset`,
  set anywhere, holds at every width, in the Panel and for the Canvas's controls too,
  which set `m` for themselves before.
- **A pane over the others leaves room for a control and a close button beside it.** The
  strip of what it covers is as wide as a control the inset in, `xs`, and the 61.8% of
  its close button that lies over the page (about 5rem on a phone; `2xl` before), so
  Document's aside's close stands beside the thumbnails' toggle, never over it. On a
  phone a floating pane is about 0.75rem narrower.
- **Budgets raised for the Split's floating, the pictures of what a Canvas paints and
  the fixes below** (`build/size-budget.json`), each to the next 50 B over what is
  measured: the Default, Document and Gallery templates to first view 101,800, 109,150
  and 54,850 B gzip, and alone 86,100, 89,450 and 33,650; the Canvas's initial script
  44,850, and a Canvas to first view 52,000; a Scene to first view 30,750; a Map to
  first view 49,850 and before MapLibre 26,650; `styles.css` 12,900, `base.css` 17,250
  and `spacing.css` 4,200; `<clover-viewer>` 136,750 and its own entry 112,950;
  Document's and the Gallery's elements 156,400 and 140,150, `<clover-canvas>` 95,700;
  labels alone 38,250, the composed and layout pages 111,900 and 135,000. A template's
  first view is about 4 kB gzip more than 4.12.7's, most of it the Split's floating: what
  its panes, the Body and the Panel tell the Split, and each pane's drawer. The rules
  that say where a Split's own panes lie, its wash and its panes' close button (about
  0.9 kB) load only with a Split that floats panes of its own. Picturing a Canvas by the
  region of an image it paints is about 0.1 kB of that, in every template, and laying
  each image of a page in its place about 0.4 kB more in Document alone.

### Fixed

- **A Canvas that paints part of an image is pictured by that part** (Cookbook 0299).
  Where a painting is a `SpecificResource` cut by an `ImageApiSelector`'s `region`, the
  Canvas showed the region, but its pictures elsewhere were the whole image: Items'
  thumbnails, the `Thumbnail` part, a map's place pictures, and Document's pages, where
  the whole image was stretched to the Canvas's shape. They are the region now, cut by
  the image server only as its `info.json` allows; a server that cannot cut a region
  gives the whole image at a size it lists, as before. A Canvas's own `thumbnail` still
  comes first where it has one. `thumbnailSource` and `stillSource` give the region in
  what they return (`region`, with `orWhole`), and `resolveThumbnail` gives the whole
  image, sized, for a region it cannot read (`square`) where `orWhole` is set, rather
  than the image at full size.
- **Document's pages show every image a Canvas sets on a page, each in its place**
  (Cookbook 0036; a manuscript's fragments set on one page). A page's picture was the
  Canvas's first image stretched over the whole page, so a Canvas that paints several
  images, or one on part of it, showed one of them filling the page, under the Canvas's
  own view of it once the page was the current one. Each image is now where the Canvas
  paints it, asked for at the size it has there, on the page's ground, which shows
  wherever nothing is painted. A Canvas painted by one image over all of it is pictured
  as before.
- **About's title no longer breaks mid-word on a phone held upright.** Beside the
  thumbnail, the line left for a long word was narrower than the word ("Portfoli o").
  Under a 24rem window, About's thumbnail sits over its title, `m` above it, and the
  summary no longer wraps round it. Wider, it floats beside the title as before.
- **A focused control's name shows whole once what holds it stops moving** (WCAG 1.4.10,
  1.4.13). A floating pane's close button, focused as the pane slid in, placed its name
  mid-slide and kept it there, cut off at the Viewer's edge on a phone. Its name is
  placed again as the slide ends.
- **A right-to-left Root in a left-to-right page no longer scrolls the page sideways**
  (WCAG 1.4.10). The Root's live region, out of sight, hung a pixel past the Root's
  start, which such a page scrolled across to. It keeps within the Root's width now.
- **A control names the menu it opens only while the menu is open** (WCAG 4.1.2). The
  Canvas's Annotations, Chapters and Choice controls, its Map control and a recording's
  Captions control gave `aria-controls` while closed, naming a menu, or the Map's box,
  that is not on the page until it first opens. They give it only while open now.
  Document's search, folded into its magnifier on a narrow page, says it is collapsed
  and names nothing.
- **Section headings, list rows and the Collection's member menu are 24px tall or more
  with `base.css` alone** (WCAG 2.5.8). The Panel's section headings, the rows of
  Annotations, Contents, Search's results, a Transcript's cues and the Canvas's Choice
  menu, and `CollectionSelect`'s select (the browser's, 18px to 22px there) could sit
  closer than 24px apart without `spacing.css`. With `styles.css` nothing changes.
- **The Scene's rotate disc lies under its controls** (WCAG 2.5.8). With `base.css`
  alone, the disc reached over half of Full screen and took its presses there. It is
  under every control now (`z-index: -1`), as it was drawn to be; nothing changes with
  `styles.css`.
- **`base.css` keeps room beside a Split's bar for its area to grab** (WCAG 2.5.8). The
  bar is 3px, and the area it is grabbed by reaches about 11px past it on each side,
  over the panes' edges, which the parts keep clear by their own spacing. With
  `base.css` alone it lay over a control there (the Default template's provider logo, a
  recording's Full screen). `base.css` now keeps that room beside the bar, and
  `spacing.css` takes it back (`margin-inline: 0` on `.clover-split-handle`), so a page
  with `styles.css`, or `base.css` then `spacing.css`, lays it out as before. The reach
  is `--clover-bar-reach-start` and `--clover-bar-reach-end` on the handle, and a bar
  drawn toward its start by a translate, as the Default template's is, says how far in
  `--clover-bar-shift`.
- **Popovers on a Transcript's language codes and on a Contents entry's toggle hang from
  the row's end** (WCAG 1.4.10). Hidden but laid out, they reached past the Panel's
  edge, so a page 320px wide scrolled sideways. They open toward the row now, as the
  Panel's Close does.
- **A Thumbnail is never wider than what holds it** (WCAG 1.4.10). One with a `size`
  wider than a narrow page pushed the page sideways; it now shrinks, at its own shape.
  A part that sizes its thumbnail its own way (About's, the place box's) keeps it.
- **A root is never wider than the grid column or flex row that holds it** (WCAG
  1.4.10). A Root (a template's too), and a Canvas, Timeline, Scene, Items or Map by
  itself, and their elements, kept `min-width: auto`, so in a page's grid or flex layout
  each was as wide as what it held: with `base.css` alone, the Default template took a
  320px page 194px past its edge. Each has `min-inline-size: 0` now, with no
  specificity, so a page's own minimum wins. In the page's flow nothing changes.
- **A recording's video is no tab stop of its own in Firefox** (WCAG 2.4.3, 2.4.7,
  4.1.2). Firefox puts every `<video>` in the tab order, so after the Body's viewport
  came a stop with no name and no ring. The Body's viewport is the recording's one stop,
  and a press on a Timeline's video now goes to it, as on a Canvas, so focus stays where
  it is drawn.
- **A Map names its controls as soon as they are drawn, and says so when its basemap
  cannot load** (WCAG 3.1.2, 4.1.2, 4.1.3). Clover's names, marked with their language,
  and its popovers took the place of MapLibre's only once the basemap's style had
  loaded: a style that never loaded (an address that answers none, a page's policy
  refusing it) left MapLibre's `title` tooltips and unmarked names, and the Map loading
  with no word. It is named at once now, and a style that fails shows "The map could not
  be shown.", as a map that cannot start does. Clover now listens for MapLibre's errors,
  so it prints each to the console as MapLibre did where nothing listened.
- **An AnnotationCollection is read to its last page.** One given as the content, or as
  the Root's `annotations`, was followed from `first` through `next` for 100 pages at
  most, so a book's transcription with a page for each of its 188 pages lost the last 88.
  Every page is read now, each once: a `next` that leads back still ends the walk.

## [4.12.7] - 2026-12-02

### Changed

- **The placeholder's toggle says "View image" and "Close image"** (`imageViewerOpen`,
  `imageViewerClose`; "Open image viewer" and "Close image viewer" before), where the
  Canvas offers no view controls. A test that finds the button by its name needs the
  new one. The other languages, Italian aside, are as they were. Budget raised to the
  next 50 B over what is measured (`build/size-budget.json`): the Default template's,
  82,450 B gzip, as the shorter words compress a little less well, 2 B over its old one.
- **Four Italian strings are revised** after a review of 44 of them: the placeholder's
  toggle says "Visualizza l’immagine" and "Chiudi l’immagine" (`imageViewerOpen`,
  `imageViewerClose`), and views are "Visualizzazioni", in the Choice menu
  (`canvasChoice`) and the Panel's tab alike (`informationPanelTabsTargets`). Nothing
  to change on your side.
- **Annotations, Contents, Search's results and a Transcript's cues are radio buttons, as
  the Canvas's menus are** (WCAG 2.1.1, 4.1.2, 3.2.4). Each annotation in `Annotations`,
  each georeferenced image listed with them, each entry of `Contents`, each result in
  `Search` and each cue in a `Transcript` is a native radio, one group to a list, out of
  sight, its focus ring inside its row's edge, as the Canvas's annotations and chapters
  menus have theirs. Tab reaches a list once, where every entry, result and cue was a stop; the
  arrow keys go from one to the next, each gone to as it is reached; Space, Enter or a
  press picks one, which plays a cue, or an annotation or entry on a recording's time,
  from where it starts. An arrow key alone never starts a recording. In Contents the keys
  go through every entry in sight, nested or not; the entries under an entry are a group
  named for it, and those of a closed entry are passed over. While the current entry is
  in an entry you closed, that closed entry is the one checked.
  - The keys are Clover's own in these lists and in the Canvas's annotations and chapters
    menus, alike in every browser. An arrow key stops at the first and the last radio,
    where Chrome's and Firefox's own went around from the last to the first in the two
    menus, and it sends no `click`. Space and Enter send the `click` a press sends. So a
    `click` listener of yours around a list hears every pick, a key's too, and never a
    move.
  - The annotation picked is the radio checked, where its hidden button was
    `aria-pressed`; the current Contents entry is the radio checked, where its button was
    `aria-current`; a georeferenced image is checked while the map shows it, and says
    "Find on the map" as its description. One entry of Annotations is checked at a time:
    an annotation picked while a georeferenced image's map is open takes its place. The
    result the Canvas shows is the radio checked, as is the cue playing, where each was
    `aria-current`.
  - Each is named by what it says: an annotation's words, after its time on a recording,
    as the Canvas's menu names it, an entry's label, a result's words, and a cue's time
    and words. "Find on the image:" and "Find in the recording:" no longer come before an
    annotation's name.
  - A Contents entry is `label.clover-contents-entry`, where it was
    `button.clover-contents-button`: `data-selected="true"` while it is the current one,
    `data-disabled` for an empty Range, and `data-trail`, `data-highlighted`,
    `data-timed`, `data-pictured` and `data-chapter` as before. Its entries are in a
    `div[role="group"]` around their list, which its button's `aria-controls` names. An
    annotation's radio is `.clover-annotations-entry > input`, where its button was
    `button.clover-annotations-show`.
  - A result is `label.clover-content-search-hit` around its radio, where it was
    `button.clover-content-search-hit`, and `data-selected="true"` while the Canvas shows
    it, where it was `aria-current="true"`. A cue is `li.clover-transcript-cue > label`
    around its radio, where the `li` held a `button`, and the `li` is
    `data-selected="true"` while its cue plays, where it was `aria-current="true"`.
  - The cues' grid, and a Contents entry's on a recording's time or with its picture,
    have three columns, `auto auto minmax(0, 1fr)`: the radio's first, which is nothing
    wide with `styles.css`, then the time's and the words'. The time keeps `s` from the
    words by a margin of its own, where a `column-gap` did. With `base.css` alone the
    browser's radio shows in its column, before the time.
  - Out of sight, a row's radio lies over the whole row, and the row's focus ring is the
    radio's own outline, 2px inside the row's edge:
    `.clover-annotations-entry > input:focus-visible`, and the same on
    `.clover-contents-entry`, `.clover-content-search-hit`,
    `.clover-transcript-cue > label` and a Choice's `.clover-canvas-choice-entry`. The
    ring was the row's own, 1px outside it, through `:has(> input:focus-visible)` in the
    Annotations list and the Canvas's menus, which Firefox before 121 does not read. The
    row is `position: relative`.
  - A key pressed with Alt, Control or Command is left to the browser.
- **Annotations on the Canvas are radio buttons too, one group to a view** (WCAG 2.4.3,
  2.1.1). Each annotation's hotspot on the picture, a search's results among them, is a
  native radio in its label, where it was a button and a tab stop each. Tab reaches the
  picture's annotations once, on the one picked, or the first when none is, and leaves at
  once. The arrow keys go from one to the next in the order given, each picked and framed
  as it is reached, the Annotations list and Search beside the Canvas on it too. Space,
  Enter or a press picks one. An annotation that links to a Canvas or a Manifest follows
  its link when picked, and an arrow key only reaches it; one that links to a web page
  stays a link, a tab stop of its own. The Canvas's keys (zoom, rotate, reset, play,
  mute, skip) work from an annotation as before.
  - A hotspot is `label.clover-canvas-annotation` around its radio, where it was
    `button.clover-canvas-annotation`; a link is `a.clover-canvas-annotation` still. The
    picked one's radio is checked and its label `data-selected="true"`, where the button
    was `aria-current="true"`. `data-active`, `data-shape`, `data-track` and `data-link`
    are as before. Its focus is its radio's: `.clover-canvas-annotation:focus-within`,
    where `:focus-visible` matched the button.
  - A popover longer than the Body scrolls by the arrow keys, the page keys, Home and
    End, as before. At its end, an arrow key now goes on to the next annotation.
  - `zoomToAnnotation(id)` puts focus on the hotspot's radio.
  - With `base.css` alone the browser's radio shows in each hotspot's box.
  - In Document, where the pages show their annotations (`defaultAnnotationsShown`), the
    arrow keys on an annotation go through the page's annotations, where they turned the
    page; Home and End do nothing there. On the page itself they turn it as before.
- **An annotation pointed at in a list shows its popover on the Canvas** (Mat,
  2026-12-02). While an annotation's entry in `Annotations`, or in the Canvas's
  annotations menu, holds the keyboard's focus or is under the pointer, its hotspot is
  the active one on the Canvas (`data-active="true"`) and shows its popover, picked or
  not. The popover showed for the picked one alone. One not picked waits the moment
  every popover waits under the pointer, so a pointer passing down a list flashes none.
  - The entry in focus keeps the highlight while the pointer rests elsewhere. A hotspot
    the pointer rested on stayed the active one over it; and a list scrolling, or the
    Canvas framing an annotation, brought entries and hotspots under the pointer, each
    taking the highlight as if pointed at. Once a key is used in a list, only a
    pointer that moves points, until it does. With a mouse alone, nothing changes.
  - On a `Canvas`, `highlightedAnnotation` now comes before the hotspot under the
    pointer, where the hotspot came first. In a `Root` the two are one. On a Canvas of
    your own, keep `highlightedAnnotation` in step with `onAnnotationActive`, or leave
    it unset while nothing of yours is pointed at.
  - An entry, a result or a chapter lets go of the highlight only while it is the one
    highlighted: the pointer leaving one no longer clears another's. A `Canvas` given
    `highlightedAnnotation` does the same: `onAnnotationActive(null)` comes only while
    the highlight is the hotspot's own. With none given, it comes as before.
- **Space picks in the chapters menu, as Enter does:** the chapter gone to and the menu
  closed, focus back on its control. Space only checked one before.

- **A hotspot's popover is styled by `styles/hotspots.css`, which loads with the
  hotspots,** no longer by the core stylesheet: about 0.3 kB less to first view wherever
  no annotations show (the Default template 97.6 kB, Document 104.5 kB, Gallery 54.2 kB,
  `styles.css` 12.4 kB). A page that imports Clover's sheets one by one imports
  `styles/hotspots.css` where a Canvas shows annotations, as it did for the hotspots.

### Removed

- **Two interface strings, `annotationsShow` ("Find on the image") and
  `annotationsShowTime` ("Find in the recording"),** from every locale: nothing shows or
  reads them now. One in your own `resources` is ignored.
- **The transport's rules for a chapters menu of its own**
  (`.clover-canvas-transport-options.clover-canvas-menu` and the options under it), which
  nothing has drawn since the chapters moved to the Canvas's controls.

### Fixed

- **An arrow key's move through the Canvas's annotations menu no longer starts a
  recording** (WCAG 3.2.2, 1.4.2). A browser sends a click as an arrow key reaches a
  radio, and that click was taken for a pick too, so each annotation on a recording's time
  played from where it starts as the keys went through the menu. A move now only goes
  there; Space, Enter or a press plays.
- **Space picks the annotation or chapter an arrow key has just reached** (WCAG 2.1.1). A
  browser sends no click for Space on a radio checked already, which an arrow's move
  leaves it, so Space did nothing there in the annotations and chapters menus. Space and
  Enter now pick by their own key. An activation by assistive technology, a click with no
  key before it, picks too: on a georeferenced image in the annotations menu it did
  nothing.
- **A recording still loading opens at the last time asked for.** A cue, a Contents
  entry or an annotation chosen while its recording was still loading (opened from its
  still a moment before) set the time on the element, which lost it to the time the
  recording opened at. Transcript, Contents and Annotations now ask the Root until the
  recording can be sought, so the arrow keys through a list, or two presses close
  together, end where the last one went. A pick still asks the recording to play within
  the press. A Transcript's cue is marked as a seek to it begins, where it waited for
  the seek's frames.
- **A search's result or a Transcript's cue in focus comes to rest clear of the field
  held over it** (`sticky`; WCAG 2.4.11). Going up through the results or the cues by
  keyboard, the one in focus could stop under the field in Chrome, and with its edge
  under it in Firefox: a browser brings what takes focus into the box that scrolls it,
  and no further. The list now moves it clear, whole, in the Panel's tabs and its
  accordion, and where the page itself scrolls the list.
- **Escape over the preview of Document's Next or Previous puts the preview away, and
  only it** (`DESIGN.md` §0, one Escape closes one thing). With the pointer resting on a
  step's preview, off its button, in the full viewer, one Escape put the preview away and
  closed the full viewer too. The preview now takes the key while it shows, and the next
  Escape closes the full viewer. Budgets raised to the next 50 B over what is measured
  (`build/size-budget.json`), for this fix, the Canvas's keys sent on from an
  annotation's radio and the popover of an annotation pointed at in a list: the Document
  template to first view, 104,900 B gzip, and `styles.css` less the parts' own sheets,
  8,450 B, 57 B and 4 B over their old ones. Nothing else here crossed a budget: a
  recording's first view is 151 B lighter, without the transport's unused chapters
  menu, and the lists that are radio groups now (Annotations, Contents, Search,
  Transcript) add 0.6 to 0.8 kB each where a page uses one, loaded on demand.
- **Keyboard focus shows in browsers without `:has()`** (Firefox before 121, Chrome
  before 105; WCAG 2.4.7). The chapters menu's rows, a recording's captions menu, the
  language codes and their menu, an annotation page's eye, a map and a sound recording's
  player showed no focus there, and the chosen language, chapter or captions track no
  mark. Each hidden input now lies over its control and draws its own ring, and the
  chosen one is `data-selected` on its label, where `:has(input:checked)` found it:
  `.clover-transcript-language`, `.clover-about-language`,
  `.clover-annotations-language`, `.clover-languages-option`,
  `.clover-canvas-chapters-item` and `.clover-canvas-transport-option`. A label's popover
  shows as its input takes focus by a sibling selector. Budgets raised to the next 50 B
  over what is measured (`build/size-budget.json`): a Canvas alone to first view
  51,950 B, a Map 49,550 B and the Document template 85,250 B, 4 B, 8 B and 7 B over
  their old ones.

## [4.12.6] - 2026-11-26

### Fixed

- **Annotation outlines show over images served without CORS.** Such an image is drawn
  as elements, one a tile, and every tile past the first rose over the annotations, so a
  picked annotation's outline, its Tip, the dimming around it, a search result's box and
  a focused hotspot's ring were hidden wherever one of those tiles lay under them (WCAG
  2.4.11). The tiles now stack inside their own layer, `.clover-canvas-dom-layer`
  (`isolation: isolate`), under every annotation. Nothing to change on your side.

## [4.12.5] - 2026-11-26

### Changed

- **A georeferenced image or a place pressed in Annotations opens the map in its box over
  the Canvas,** which stays in view, rather than filling the Body. Where a map fills the
  Body already, it shows there. Either way it frames every place and georeferenced image
  of the Canvases in view, the one pressed chosen and the others shown beside it; Expand
  map still fills the Body with it. A place picked and an image pressed take turns in the
  one box, its map kept, so only what is chosen changes; the one pressed lets go of an
  annotation picked before. A place picked while a map fills the Body brings back the
  Canvas it is on, with the map in its box and the place still chosen.
- **The Canvas's Map control comes after its annotations control, at the end of the
  row,** over the box it opens; it came before. While the map fills the Body, its Image
  control takes that place and the annotations control stays just before it, and the
  page's picture sits where the map's box was over the Canvas. Budgets raised to the
  next 50 B over what is measured (`build/size-budget.json`), for this, the change above
  and the fixes below: the Default template 82,400 B and to first view 97,950 B, the
  Document template 85,200 B and to first view 104,800 B, the Gallery 33,500 B and to
  first view 54,600 B, the Map to first view 49,500 B and before MapLibre 26,450 B, the
  Viewer's own entry 109,300 B, `styles.css` 12,750 B, the core styles 8,400 B,
  `base.css` 16,750 B and `spacing.css` 4,150 B, and as elements a `<clover-viewer>`
  132,050 B, a Canvas 95,450 B, a Document 151,250 B, a Gallery 135,450 B, labels
  38,100 B, a composed page 109,350 B and a layout 127,050 B, each 50 to 500 B over its
  old budget.

### Fixed

- **Georeference annotations given through `annotations` beside a Manifest are laid on
  their Canvases.** A `Root`'s or the Viewer's `annotations` (an attribute on
  `<clover-viewer>` and `<clover-root>`) dropped them; now each lies on the Canvas it
  targets, as if the Manifest held it, so the Canvas's map control, its place box, the
  Panel's Annotations and the Map show it, and it goes again as `annotations` changes.
- **Every map shows the places of annotations given beside the Manifest.** A GeoJSON
  place an added annotation names (Cookbook 0139), the host's `annotations` or the
  content's, was on its own pick's map alone. The map a georeferenced image opens from
  Annotations and the Canvas's map control's box show it too, and a picked place's box
  shows the georeferenced images in view, so each shows the other. A place picked, from
  the Annotations section or the Canvas's annotations menu, is marked chosen on every
  map that shows it, its box's too.
- **About's language and Download menus stay inside a narrow Panel,** moved along their
  row as they open rather than cut at its edge (WCAG 1.4.10), and the language button's
  glyph stands `xs` clear of its code, as in a row of codes.

## [4.12.4] - 2026-11-26

### Changed

- **A click on a Canvas's text zooms, as a click anywhere on the picture does.** Over
  its text (`supplementing` annotations on regions, as OCR is), a mouse's or a hovering
  pen's press only selected, so zoomed into a column of text a pointer could neither
  move about it nor, with `controls={false}`, zoom back out (WCAG 2.5.1;
  `ACCESSIBILITY.md` N42). Now a press that does not move is a click: it zooms in where
  `clickToZoom` is on, out with Shift, and the first click over a selection only lets it
  go. A drag from a word still selects, and Control or Command with A still selects all
  of it. A double or triple click no longer takes a word or a line: it zooms as on the
  picture. Budgets raised to the next 50 B over what is measured: the Canvas's initial
  JS 44,600 B gzip, the Default template 82,100 B, the Document template 84,750 B, the
  Default template to first view 97,550 B, the Document template to first view
  104,350 B, the Canvas to first view 51,750 B, a `<clover-viewer>` 131,700 B, a
  composed page of elements 108,950 B, a layout of elements 126,650 B, a
  `<clover-canvas>` alone 95,000 B, a `<clover-viewer>` in Document 150,800 B, a
  `<clover-viewer>` in Gallery 135,100 B and the Viewer's own entry 108,950 B.

- **The Canvas, the Map and the Scene take the same gestures, an embedded Google map's.**
  On a touch screen, one finger's drag scrolls the page past them, and two fingers move
  the view (pan it, or turn the Scene's models) and pinch to zoom; a hint says so ("Use
  two fingers to move the view"). A plain wheel scrolls the page with no hint, now even
  where `cooperative` is on, and Ctrl or ⌘ with the wheel, or a trackpad's pinch, zooms
  each of them, the Map and the Scene with ⌘ too. A mouse's drag still moves the view,
  a double tap or double click zooms in, two fingers' tap zooms out, and in full screen
  one finger and a plain wheel are the view's. Cooperative gestures are now on by
  default: the Canvas's and the Scene's `options.gestures.cooperative`, and the Map's
  `cooperative` (`cooperative="false"` on `clover-map`), give one finger's drag back to
  the view, with no hint. The Map's `scrollZoom` now governs only the wheel: one finger's
  drag stays the page's while it is on. The Scene takes `options.gestures`
  (`cooperative`, `scrollToZoom`), which `Body` hands it from the Canvas's options.
  A `Root` takes `gestures` (`<clover-root>`'s property too), the Canvas's
  `options.gestures` for every Canvas, Scene and Map inside that sets none, so
  `gestures={{ cooperative: false }}` turns them all off; a template's
  `canvasOptions.gestures` goes to its Root, so its maps take them, and the Canvas's map
  box takes its Canvas's. In the Document template's full viewer, opened by a press or a
  zoom, and in the Gallery template's lightbox, one finger moves the view, as in full
  screen, with no hint; for it, budgets raised to the next 50 B over what is measured:
  the Scene's initial JS to 20,200 B gzip, the Default template to 81,500 B and to first
  view 96,950 B, and `<clover-viewer>` in Gallery to 134,200 B.
  The hint is a pill in the middle of the view, where no part puts a control, a pinching
  hand beside its words at the page's own text size, and a small card, the hand over
  two short lines, in a view too narrow for one; it laid a dark wash over the whole Body
  before. It fades in and out. Its hand is Material Design Icons' `gesture-pinch`
  (Pictogrammers, Apache License 2.0), its arrows left out; its words and hand load
  apart, early on a touch screen and otherwise the first time it speaks. Budgets raised
  to the next 50 B over what is measured (`build/size-budget.json`): the Scene's initial
  JS to 20,150 B gzip and to first view 30,600 B, for its double tap and its two
  fingers' turn and tap; and, for the hint and the Root's `gestures`, `styles.css`
  12,700 B, `base.css` 16,500 B, the Default template to first view 96,900 B, the
  Gallery 33,300 B and to first view 54,300 B, the Viewer's own entry 108,300 B, and as
  elements a `<clover-viewer>` 130,800 B, a Canvas 94,750 B, a Gallery 134,150 B, labels
  37,950 B, a composed page 108,250 B and a layout 126,000 B, each 50 to 450 B over its
  old budget.
- **A Scene with no rotate controls turns under one finger.** With `controls={false}`,
  or `rotation: false` in its `controls`, two fingers were a touch screen's one way to
  turn it, and an iPhone has no full screen to give one finger back (WCAG 2.5.1;
  `ACCESSIBILITY.md` N43). Such a Scene now takes one finger's drag whatever
  `options.gestures.cooperative` says, as before cooperative gestures, so a page's
  scroll stops at it. Beside its rotate controls, the default, nothing changes. The
  Default template's budget to first view goes to 97,700 B gzip, 8 B over its old one,
  which the change does not reach (the chunks' names differ).

### Fixed

- **Rendered on the server with React 18, the Canvas and the Document template no longer
  warn that `useLayoutEffect` does nothing there.** They measure as every other part
  does: as an effect on the server, and before paint in the browser.
- **Accessibility audit of November 25, 2026** (WCAG 2.2 AA; `ACCESSIBILITY.md`):
  - **Focus stays where it can be seen.** The annotations menu over a map filling the
    Body closes as focus moves into the map, as it does for the viewport, so Collapse map
    and Close are never under it (2.4.11). A hotspot reached by Tab is panned clear of the
    Canvas's place box, drawn as an Inset since November 16, as it is of the controls (2.4.11). While a
    map loads, its canvas and zoom buttons, drawn out of sight, are out of the tab order
    too (2.4.7). After a long selection of a Canvas's text, its hidden popover is no
    longer a tab stop (2.4.7).
  - **Focus is never dropped.** Zoom in and Zoom out on a map stay enabled at the
    greatest and least zoom, `aria-disabled` saying so, as the Canvas's are, where
    MapLibre disabled them and focus fell to the page (2.4.3). In Document, Escape out of
    the full viewer from a recording's player hands focus to the page's Play, as Back to
    pages does; Next or Previous in the full viewer keeps focus as a step between a
    picture and a recording moves its controls; and the toolbar's search keeps focus as
    the toolbar crosses the width that opens it. Default keeps its header, and the pager
    in it, where a content state's target fails to load. A standalone `Items` given
    another `iiifContent` hands focus among the last items to the next ones, which the
    flush of November 6 had dropped (2.4.3).
  - **Focus shows.** In the higher-contrast mode a focused map control is ringed, its fill
    being the one at rest, and in forced colors the map's credits button is too (2.4.7).
    With `base.css` alone, the viewport (and a recording's player over it) and an
    Annotations entry are ringed in the page's own colors, `CanvasText` and `Canvas`, where
    nothing else drew their focus (2.4.7).
  - **Languages.** The selected text's popover shows and announces each run in its own
    language (3.1.2). Document's step among the pages says each page's label in its own
    language and its place in Clover's, and its toolbar's group of sections is named in
    Clover's interface language without marking the sections' own names with it, so a
    `panelLabels` name takes the page's language (3.1.2).
  - **Gestures.** Two fingers on a Canvas's text, each on a line of its own, pinch and
    pan the view, where the page scrolled under them (2.5.1); and the map a place asked
    for fills the Body with the Canvas's `cooperative`, as the Canvas's other maps do.
  - **Names and structure.** Past `headingLevel` 6, Document's pages are still named by
    its title (1.3.1, 4.1.2). An entry in the annotations menu that opens the map says so,
    "Find on the map", before it is chosen (3.2.2).
  - **One Escape, one thing.** With the map filling the Body, the Canvas's keys no longer
    reach the Canvas put away under it (a `+` zoomed both). A page layout chosen in the
    full viewer keeps it open (3.2.2), and its menu opens over the thumbnails on a phone,
    whole, where it ran off the screen (1.4.10). The page layout's Escape checks
    `defaultPrevented`, as DESIGN.md asks of every one.
  - **Budgets** raised to the next 50 B over what is measured (`build/size-budget.json`),
    for these fixes: `base.css` to 16,650 B gzip; to first view, the Document template
    103,900 B, the Gallery 54,350 B, a Scene 30,650 B and a Map 48,950 B; and as elements
    a `<clover-viewer>` 130,900 B, in Document 149,950 B and in Gallery 134,300 B, a
    Canvas 94,800 B, a composed page 108,300 B, a layout 126,050 B and the Viewer's own
    entry 108,350 B, each 50 to 250 B over its old budget.
- **A resource that fails to load is said once, and focus goes to it** (WCAG 4.1.3,
  2.4.3; `ACCESSIBILITY.md` N16, N45 to N47). The Body's alert loads with the Body: a
  chunk of its own, fetched only as loading failed, failed too where the network had
  gone, and the error took the Root with it. As the failure comes, focus on what goes
  with it (the view, a hotspot, a Panel with nothing left to show) goes to the alert,
  which takes focus that way alone, never as a tab stop. A Panel whose last section goes
  with the view hands focus in it, or on its toggle, to the Body's view. Document says a
  failure once, in its pages' column, which its Body then fills, where its `Status` said
  it again under the toolbar. Budgets raised to the next 50 B over what is measured: the
  Default template 81,850 B gzip and to first view 97,350 B, Document 84,550 B and to
  first view 104,150 B, `base.css` 16,700 B, and as elements a `<clover-viewer>`
  131,500 B, in Document 150,650 B and in Gallery 134,900 B, a composed page 108,800 B,
  a layout 126,500 B and the Viewer's own entry 108,750 B.
- **A hide toggle over pages some of which are hidden reads as mixed, and "Find on the
  map" says which place the map shows** (WCAG 4.1.2; `ACCESSIBILITY.md` N48, N50). The
  annotations menu's one toggle, and the Annotations list's, read as shown while one of
  their pages was hidden elsewhere; each is now neither checked nor not, a native
  checkbox's `indeterminate`, its eye struck halfway, and a press hides them all.
  About's and Annotations' "Find on the map" buttons carried `aria-pressed`, which a
  second press never undid: the place the map shows is now `aria-current="true"`, as a
  row marks the current one, and a press asks for it again. Budgets raised to the next
  50 B over what is measured: the Canvas's initial JS 44,650 B gzip, a composed page of
  elements 109,000 B, a layout of elements 126,700 B and a `<clover-viewer>` in Document
  150,850 B.
- **A language chosen in About keeps focus on its choice** (WCAG 2.4.3, 3.2.2;
  `ACCESSIBILITY.md` N49). The choice changes Clover's interface language, and so the
  length of About's title ("About" to "Informazioni"), which folded the codes into their
  menu, or drew them out of it, under focus, focus falling to the page. The row now
  holds its form while focus is in it, the title wrapping meanwhile, and is measured
  again once focus leaves (Mat, 2026-11-05's "as soon as lang codes intersect" waits
  only for that).
- **Among Document's pages, the page's Canvas says the keys it answers to** (WCAG 4.1.2;
  `ACCESSIBILITY.md` N44). The column steps by Up and Down, Home and End, PageUp and
  PageDown, and opens the page with Enter, while the viewport described the camera's
  keys (the arrows to pan, R to rotate), which do nothing there. Its description and
  `aria-keyshortcuts` now say the column's, in a new string in every locale
  (`templatePageKeys`), and the camera's again in the full viewer. For it, `Canvas` and
  `Body` take `viewportKeys` (`{ shortcuts, description, lang? }`): the keys a layout
  around them takes while the viewport has focus, in place of the camera's. Budgets
  raised to the next 50 B over what is measured, as English's new string comes with
  every part: the Canvas's initial JS 44,750 B gzip, the Scene's initial JS 20,300 B,
  the Default template 82,200 B, the Document template 84,950 B, the Gallery template
  33,350 B, the Default template to first view 97,650 B, the Document template to first
  view 104,550 B, the Gallery template to first view 54,400 B, the Canvas to first view
  51,900 B, a Scene to first view 30,700 B, a Map to first view 49,000 B, the Map's
  initial JS 26,100 B, a `<clover-viewer>` 131,850 B, labels alone as elements 38,000 B,
  a composed page of elements 109,100 B, a layout of elements 126,800 B, a
  `<clover-canvas>` alone 95,100 B, a `<clover-viewer>` in Document 151,050 B, a
  `<clover-viewer>` in Gallery 135,250 B and the Viewer's own entry 109,050 B.

### Security

- **The web components bundle Preact 10.27.3.** Every 4.x release until now bundled
  Preact 10.27.2, which could take an object from JSON, shaped as a crafted element, for
  an element where text was expected, an opening for HTML injection
  ([GHSA-36hm-qxxp-pg3m](https://github.com/advisories/GHSA-36hm-qxxp-pg3m)). Pages that
  use the web components should update. The React components were never open to it, as
  React checks its elements itself. Nothing else to change.
- **Content Search's text around a result is read as text alone.** A service's `before`
  and `after` (Content Search 1), or a `TextQuoteSelector`'s `prefix` and `suffix`
  (Content Search 2), that is anything but text is left out rather than shown, as the
  match beside it already was. Nothing to change.

## [4.12.3] - 2026-11-22

### Added

- **Full screen's glyphs, for controls of your own.** `FullScreenGlyph` and
  `ExitFullScreenGlyph` are exported with Clover's other glyphs, each a shape on a 512
  grid for an svg of yours in its color. React only.

### Changed

- **Full screen and its way out are two arrows.** Full screen shows two arrows on the
  diagonal, out to the corners, where it showed four, and Exit full screen the same two
  pointing in: the controls over a Canvas and a Scene, a recording's transport and the
  labeled way out of full screen. Document's way back to its pages shows Exit full
  screen's glyph. Their names, keys and places are the same. Nothing to change.
- **Expand points in as Exit full screen does.** Its arrow is Exit full screen's, a solid
  head where it had an open one, and its frame the viewfinder's that Reset zoom and Reset
  view show, the same square with rounded corners, its box smaller to keep its room from
  the arrow: an Inset's Expand map and Collapse map, Document's Expand map, and
  `ExpandGlyph`. Nothing to change.

## [4.12.2] - 2026-11-21

### Added

- **The Body says what the Root could not load**, in its middle, "Error loading
  resource." larger and the reason smaller and muted under it, in place of a line at
  the top of the template. Nothing else shows beside it: the Panel draws nothing (About
  is no longer offered for a resource that failed), and the Default template leaves out
  its header, unless it has a Collection's line to show, so a member that failed can be
  left for another. `Status` takes `error={false}` (`error="false"` on
  `<clover-status>`) to leave the alert to the Body, as `loading={false}` leaves it the
  loading; the Default template sets it. A layout of your own with a `Root`, a `Body`
  and a `Status` now shows the alert twice: give its `Status` `error={false}`.
- **A resource blocked by CORS says so.** Where a server answers without the headers
  that let the page read it, the reason given is "There was an issue with the
  provider's CORS headers.", in English, as every error's own words are, in place of
  the browser's "Failed to fetch". A browser hides the reason from scripts, so after a
  request fails Clover asks once more in `no-cors` mode: an answer there means the
  server is up and only CORS stood in the way. The error `onStatusChange` reports then
  has `reason: "cors"`. That check loads only once a request fails; the rest of this
  change adds about 0.4 kB gzip to a template's first view (0.2 kB to a page with a
  `Body`), and the size budgets rise by what was measured (`build/size-budget.json`).
- **`--clover-glyph-weight` makes Clover's glyphs heavier or lighter.** Every stroked
  glyph's weight is multiplied by it, 1.2 by default, a step heavier than the glyphs' own
  weights: a Regular glyph, 40 on its grid, draws 1.5px at 16px. Set it on the page, or
  on what holds a `Root`, to 1 for the glyphs' own weights or to more for heavier, every
  glyph keeping its weight among the others; Chapters' dots, round ends of its lines now,
  follow it too. Solid glyphs (About's, the place pin, the
  magnifier) are as they were. Its rules are in `styles/scale.css`, which every element loads.
- **Clover's glyphs, for controls of your own.** `CaretGlyph`, `ChaptersGlyph`,
  `CloseGlyph`, `CommentGlyph`, `DownloadGlyph`, `ExpandGlyph`, `InformationGlyph`,
  `PanelGlyph`, `PlaceGlyph`, `PlayGlyph` and `SearchGlyph` are exported, each a shape on
  a 512 grid for an svg of yours (`viewBox="0 0 512 512"`) in its color: the drawing the
  parts and templates show, so a control of yours matches Clover's. React only. Each is
  a module of its own, so a page loads only those it shows; as elements they share one
  small chunk (`glyphs`). The parts that drew their own copies now share them. To first view, the Default template loads 29 B more,
  Document 0.3 kB less and the Gallery 0.25 kB more, and a Canvas, Timeline or Scene
  alone 0.1 to 0.2 kB less; as elements, `<clover-canvas>` loads 0.4 kB more, its
  glyphs coming in one small chunk, and `<clover-viewer>` in Document 0.7 kB less. The
  glyph weight's rules add 0.1 kB to `styles.css`. Budgets raised to the next 50 B over
  what is measured: the Gallery 33,250 B and 54,150 B to first view, a map to first view
  48,800 B, `styles.css` 12,600 B, `base.css` 16,450 B, `<clover-viewer>` 130,400 B and
  its own entry 108,100 B, a page of labels 37,900 B, a composed layout's page 107,900 B,
  a layout's page 125,550 B, `<clover-canvas>` 94,400 B and `<clover-gallery>` 133,750 B.

### Changed

- **The Choice menu is "Views", and lists its items as the annotations menu lists its
  entries.** The control for a `Choice` with no label of its own, and its menu's title,
  say "Views" (`canvasChoice`, every locale, as the Panel's Views tab says it), where
  they said "Choice"; a Choice's own label still names them. Each item is a row: a
  picture of its image, cut by that image's own service, then its label, the one painted
  marked by the rows' accent edge and tint (`.clover-canvas-choice-entry`,
  `data-selected`). The row is the radio: its native radio is out of sight, still one
  tab stop moved by the arrow keys, and its focus ring is drawn around the row. An
  unlabeled item shows its number beside its picture, and a long label (a file's name)
  wraps rather than widening the menu. An animation's frames, offered in the same menu,
  take the same rows, their pictures square (`.clover-entry-thumbnail`);
  `.clover-canvas-menu-image` is gone. Its rows bring the sections' shared rows sheet
  (`styles/rows.css`) where they load first. The rows' layout loads with that sheet,
  never up front. Budgets raised to the next 50 B over what is measured: the Default
  template 81,100 B, Document to first view 103,300 B, `base.css` 16,400 B,
  `spacing.css` 4,050 B, `<clover-viewer>` 129,900 B, a composed layout's page 125,150 B
  and `<clover-gallery>` 133,300 B, each 7 to 53 B past its old budget.
- **A failed load says "Error loading resource."**, in place of "This could not be
  loaded.", wherever Clover says one failed (the Status, a Body, a Canvas, a
  Transcript), in every locale.
- **One caret for every chevron.** Items' and the pager's arrows, the Panel's and
  Contents' disclosure chevrons, the pager's count menu, a frame animation's steps and
  menu, the image controls' tray arrows, the Panel's tab arrows, Content Search's steps,
  the lightbox's Back and a Scene's rotate pad show Clover's caret: one shape on a 512
  grid, its stroke 56, drawn by default 2.1px at 16px and 1.58px at 12px, where it was
  2px and 1.5px. Their sizes and classes are the same. Nothing to change.
- **Close is the same everywhere.** Its cross is 40 on its 512 grid, drawn by default
  1.5px at 16px, 1.41px before. The lightbox's close and a search field's Clear, which had
  crosses of their own on a 16 grid, show it too, at the same weight, Clear's now
  `--clover-text-s` square (12px before). Nothing to change.
- **Reset view is a viewfinder.** The Canvas's Reset, and a Scene's in the corner of its
  rotate pad, shows four corner brackets round a solid center, the framing the view
  opened with, where it showed an undo arrow. Under the pointer or focused it draws in a
  little, where the arrow turned 15°. Its name, its key and its place are the same.
- **One speaker for sound.** The transport's Volume and Muted, Items' tile for sound
  with nothing to picture, and a recording with no artwork show one speaker, its waves
  (muted, its cross) 40 on its grid, drawn by default 1.5px at 16px. A recording with no
  artwork shows it
  in place of the music note, its class `.clover-canvas-player-speaker`: a stylesheet
  that sized `.clover-canvas-player-note` sizes the speaker by its new class.
- **One Play, and a Pause to match.** The transports' Play, a video's and an
  animation's, is the placeholder's rounded triangle, and Pause two rounded bars as tall
  as it. In the transport a shape drawn with a stroke keeps a fill of its own, so full
  screen's arrowheads there are solid, as over a Canvas.
- **One Regular weight.** Clover's stroked glyphs are 40 on their 512 grid, where they
  were 32, 36, 45 or 64, and draw by default 1.5px at 16px: zoom, rotate, Choice,
  captions, fill and fit, the Panel toggle, Chapters and Contents, Document's sections and
  the Map's outlines, which drew 1 to 1.41px, and Search, which drew 2px. Hide, at its
  small size, is 48, and the Annotations list's external link 40, as at every size. A frame keeps its outer edge on the grid. Nothing to change.
- **Glyphs space their parts on the golden scale.** The room between a glyph's parts is
  a space of Clover's golden scale, smaller the more closely they belong together, as
  its layout's spaces are: a cut in one shape (the languages glyph's A and 文, the
  Annotations card and its region, Hide's pupil, the captions' two Cs), the parts of one
  figure (stacked layers, a dot and its line, the speaker and its sound, a frame or a box
  and what is in it or leaves it), separate things (Chapters' lines, Pause's bars,
  Download's arrow and line, the Map picture's sun and peaks) and across a glyph (Reset
  view's corners, Full screen's heads, Fill's and Fit's arrows). Twenty-five glyphs move
  by a few units of their grid; the Collection's box is a little shorter and Expand's box
  a little larger. Their names, sizes and places are the same. Nothing to change.
- **The Map's options are a solid gear.** The control that opens a map's options tray
  shows a solid gear with its hub open, as Clover's controls that open something are
  solid; it showed the gear's outline. Its size, name and place are the same.
- **Full screen's arrows are lighter.** The four arrows of Full screen and Exit full
  screen, over a Canvas, a Scene and in a recording's transport, are Regular, 40 on
  their grid, drawn by default 1.5px at 16px, 1.75px before, with their solid heads a
  little smaller, so
  they sit at the weight of the controls beside them. Document's way back to its pages
  takes the same two arrows. Nothing to change.
- **Exit full screen's button shows the four arrows in.** The labeled way out of full
  screen shows the Full screen control's glyph, at 1rem, where it showed a left arrow.
  Its words and its place are the same.
- **The Map's picture control matches its neighbors.** The control that puts the page's
  picture away over a map and brings it back shows the frame the size of the Panel
  toggle's beside it, at the same weight, with peaks rising from its foot under a sun,
  their tops a little rounded; it showed a frame of its own with a sun and hills. Its
  name and its place are the same.
- **A choice of languages shows A and 文.** About's language toggle, `Language`, an
  annotation set's and a Transcript's choices, and the folded menu (Document's toolbar
  too) open with a Latin A and 文 (wén, writing), where they showed a globe. 文's
  lower-left stroke runs on from the A's bar, behind its leg, and an outline around the
  A cuts it, the same gap at any `--clover-glyph-weight`. The outline is an SVG mask, so
  each glyph has an id of its own. Its classes and its place are the same. Nothing to
  change. It loads with the choice of languages, not with a first view.
- **Annotations show a marked region.** The annotations control over a Canvas and the
  Document template's Annotations button show an area of the picture outlined, its
  top-left corner kept and a solid card across the rest of its top holding two lines of
  text, where they showed a speech bubble.
  `CommentGlyph`, for controls of your own, draws it too: a stroked path and a filled
  one, each with its own fill and stroke, so it takes its svg's color as before. Nothing
  to change.

### Fixed

- **The chosen language reads in a contrast theme.** With forced colors (Windows'
  contrast themes), the chosen code of a choice of languages, About's, an annotation
  set's or a Transcript's, showed as a blank box: its letters, in the highlight's text
  color, sat on the backplate a browser draws behind text there. They now show on the
  highlight.

### Documentation

- The footer names the version of Clover the docs are for, read from the package
  ("version 4.12.1", in the code's face), in place of "version 4.x".

## [4.12.1] - 2026-11-20

### Fixed

- **A Scene's `RotateTransform` turns as an intrinsic Euler rotation in XYZ order.**
  Each turn is about the axes the turns before it left: `x`, then `y` about the model as
  `x` turned it, then `z`. This is three.js's `XYZ`, and how manifesto-3d, MorphoSource,
  Kompakkt, Voyager and X3D read Presentation 4, which names the order but not the axes
  (IIIF/api#2504). Clover turned about the Scene's fixed axes before (extrinsic, three.js's
  `ZYX`), so IIIF's own test, the tipped astronaut, stood tipped back. Both Scene engines
  change alike. A transform that turns about one axis, as most do, places its model as
  before. One that turns about two or three axes now places it as those viewers do. To
  keep a placement written for the old reading, list the turns one axis at a time, in
  the order the Scene's fixed axes took them:

  ```json
  "transform": [
    { "type": "RotateTransform", "x": 30 },
    { "type": "RotateTransform", "y": 45 },
    { "type": "RotateTransform", "z": 60 }
  ]
  ```

  where it read `{ "type": "RotateTransform", "x": 30, "y": 45, "z": 60 }`.

### Changed

- **Four size budgets rise by 50 B**, each crossed by a few bytes as the Scene's
  renamed chunk changed the names the pages import: the Gallery template's first view
  (53,751 B gzip, now 53,800), the four parts as elements (107,213 B, 107,250), a
  `<clover-canvas>` alone (93,852 B, 93,900) and the Document template as an element
  (149,401 B, 149,450) (`build/size-budget.json`).

## [4.12.0] - 2026-11-20

### Changed

- **Built for the browsers Clover's styles already need.** Clover's script is built for
  Chrome and Edge 99, Firefox 97 and Safari 15.4 (March 2022), the first with cascade
  layers, which every rule of `styles.css` is in: before them, a browser draws none of
  Clover's styles. Optional chaining, logical assignment and class fields ship as written,
  no longer rewritten for 2020's browsers: 2.7 kB off the Default template's first view.
  A bundler that builds for older browsers rewrites them itself, as before. The web
  components, which a page loads as they are built, no longer run in Chrome 80–84 (2020),
  where they drew without their styles. Sizes are measured as an app for these browsers
  builds (`build/browsers.mjs`).
- **A lighter first view.** The Viewer in its Default template loads 96.3 kB gzip to
  its first view of an image, 10.4 kB less than it did (106.7 kB); Document 103.2 kB
  (114.0), a Canvas alone 51.3 kB (55.0), a Timeline alone 54.9 kB (57.6), and a page of
  `<clover-viewer>` 129.8 kB (140.2), with the browsers above. Nothing is drawn later
  but the Canvas's annotations menu, and nothing differently but how what loads with its
  code comes in (both below):
  - The Panel's sections bring their own styles, as a recording's and a map's do:
    Annotations (and the annotations menu in a Canvas), Contents, Download, Search (and
    a Transcript's find field) and Transcript each load theirs with their code, as the
    Panel shows them or a page draws them, and `CollectionSelect` its own. Each is in the
    page before anything it styles is drawn, and restyles nothing drawn before it, so
    nothing shifts. They are new part sheets (`styles/annotations.css`, `contents.css`,
    `download.css`, `search.css` and `transcript.css`), which a page importing part
    sheets one by one needs no import for; `styles/panel.css` keeps the Panel's own and
    `Collection`'s list is in `styles/items.css`. What the sections draw alike loads with
    whichever of them comes first: their rows (`styles/rows.css`) and the language codes
    of About, a Transcript and an annotation set (`styles/codes.css`).
  - So do a Canvas's hotspots and its placeholder's still, Items' `pager` layout with its
    count menu, and a recording's chapters menu: `styles/hotspots.css`,
    `styles/placeholder.css` and `styles/pager.css` are new part sheets, which a page
    importing part sheets one by one needs no import for, and the chapters menu's rules
    are in `styles/media.css`. What is drawn before that code comes keeps its styles where
    they were: a Canvas held back behind its placeholder in `styles/core.css`, and
    `Position`'s count in `styles/items.css`. A page drawing `Previous` and `Next` alone,
    as the Document template's toolbar does, no longer loads the pager layout.
  - The Canvas's annotations menu loads its code, with its styles, as its control is
    first pointed at, focused or pressed, not as soon as the Canvas has annotations: 5.9
    kB less to the first view of a resource with annotations. A press before its code
    has come opens the menu as it comes, a moment later on a slow connection.
  - What loads with its code comes in softly: a Panel section, a recording's player, a
    Scene's view, a map, Items' pager, `CollectionSelect`, a Canvas's hotspots and its
    placeholder's still fade up from nothing as they first show (`--clover-arrive`,
    320ms, opacity alone), into room that was there already, so nothing moves. A menu a
    press opens, and what a first view shows, still show at once. Set `--clover-arrive`
    to an `animation` of your own, or to `none`; where the system asks for reduced
    motion it is `none`.
  - An image an annotation gives keeps its rounded corners in a Canvas's information too,
    where it drew without them unless the Panel's Annotations or the annotations menu had
    loaded (`.clover-annotations-image`, now in `styles/core.css`).
  - Where a browser cannot adopt a stylesheet (Safari 15.4–16.3, Firefox 97–100), the
    sheets that load with their code, these and a recording's, a Scene's and a map's,
    are written as a `<style>` given the page's nonce where its Content Security Policy
    names one, as the web components' styles are. Under a strict policy that names none,
    a page for those browsers imports those sheets itself.
  - What only some resources need loads with the part that needs it: the table of
    contents' reader with Contents (the Panel only asks whether there is one), Markdown's
    plain-text fallback with the parts that read a `format`, the download list with
    About's Download button, the placeholder's glyphs with the placeholder, and an
    iPhone's video full screen with the transport.
  - The upgrader and its upgrade step load in one request, not two.
  - The renderer's classes assign their fields rather than define them, which the old
    build turned into a helper call for each, copied into each module.
  - Code written more than once is written once: the layout effect's switch, the
    Panel's sections, the view's controls.
  - In `styles.css` (12.3 kB, from 16.6), custom properties lose the spaces esbuild kept
    in their values, and each higher-contrast fill reads `--clover-accent-fill` in its
    control's own rule. A page that sets `--clover-accent-fill` itself, outside the
    higher-contrast mode, now fills those controls with it.

  The size budgets come down with them (`build/size-budget.json`). Nothing to change, but
  for the strict policy above.

- **The templates leave their ground to the page.** The information panel beside the
  Body, in every template, and the Document template around its pages (its toolbar,
  thumbnails and panel) no longer paint Clover's background (`--clover-color-secondary`)
  behind themselves: the page's shows through, as it does around every part. The Body
  keeps its own, as does Document's column of pages; a panel that slides over the rest
  as a drawer, and every menu and popup, keep Clover's background, as they cover what is
  under them. What holds in view over a scrolling panel, the headings of an accordion and
  the find fields of Search and the Transcript, is on Clover's background too: where the
  page's ground is not white, set `--clover-color-secondary` to it, as the docs do. To
  keep a ground behind a template, give `.clover-template-panel` or
  `.clover-template-document` a `background`.

### Fixed

- **Nothing in a template moves as its resource first loads.** What the resource says
  arrives after the first paint, and moved what was drawn: a title of two lines (on a
  phone, most titles), the Collection's line under it, About's summary and metadata, and
  a single page giving back the room Document holds for its thumbnails. Measured in
  Chrome over five resources and three window sizes, the layout shifts they caused are
  gone, but for a page's own content after a Default Viewer (below):
  - A Root carries `data-pending` until it shows its first content, or why it has none.
    Until then the Default and Document templates keep their room unseen, all but the
    Body's loading mark, and show at once with the content. Later loads keep the room
    the last content took, as before.
  - Items' `pager` keeps its room while its code loads: the Collection's line in
    Default's header grew as its pager came.
  - A `Thumbnail` keeps the room of its shape before its image is in: the Canvas it
    stands for (a Manifest's first), else that Canvas's placeholder or accompanying
    Canvas, else its `thumbnail`'s own size. While its image is found, it is an empty
    `svg` of that shape, with its `clover-thumbnail` class, out of the accessibility
    tree; then the image, with that `width` and `height`. About's thumbnail, beside its
    label, no longer moved the label's lines and the summary under them as it loaded, and
    About lays them out before its summary's "Read more" counts its lines.
  - Items' pictures take the same shape, so a recording's card in Document's thumbnails
    has its artwork's room from the first, where it collapsed while its image loaded.
  - The panel's toggle on the bar is placed level with the Body before the content is
    first drawn, not a frame after.

  Nothing to change. The Viewer is as tall as its content: a title of two lines, a
  Collection's line and the strip of thumbnails still move a page's own content after
  it. To keep that still, give the Viewer a box and `fill` (Default). A layout of your
  own parts can hold its room the same way, with `.clover-root[data-pending]`. It adds
  0.5 kB gzip to the Default template's first view, 0.3 kB to Document's and 0.6 kB to
  a page of `<clover-viewer>` (the figures above include it); their budgets are raised
  to match (`build/size-budget.json`).

## [4.11.6] - 2026-11-19

### Fixed

- **Images keep their shape inside their Canvas.** Clover stretched an image to fill the
  region it paints, so a Manifest that declares a size its file does not have (a
  1024 × 1024 Canvas for a 1024 × 690 photograph) showed it squashed or stretched. Now the
  image is fitted inside that region at its own shape and centered, as a video already
  was. Annotations stay where the Canvas puts them. Nothing to change.

## [4.11.5] - 2026-11-19

### Changed

- **Tiles in the form each image server answers fastest.** Clover joins a service's
  small tiles into 1024 px requests, which saves round trips wherever every request costs
  about the same. A server that keeps what it has rendered, though, holds its own grid for
  anyone who has viewed an image before, while Clover's joined tiles are new to it. Now
  Clover times each server's answers and asks for its own grid where a joined tile costs
  more than the grid tiles it saves, from then on for that server's images during the
  visit. What is on screen stays drawn while the tiles change form. Nothing to change.

### Fixed

- **Faster tiles at an image's edges from servers that render them fresh.** Clover
  rounded every tile's size up, as the Image API does for a service's own tiles. For the
  tiles only Clover asks for (its joined tiles at an image's right and bottom edges, and
  some whole-image levels), a size even a fraction of a pixel too large makes a server
  that reads an image at fixed levels, such as Cantaloupe, read the next sharper level:
  four times the pixels. On Yale's server one such tile took 2.8 s, and 0.5 s rounded
  down. Those tiles are now rounded down, at most a pixel smaller. A service's own tiles,
  and a whole image its grid shares, keep their sizes. Nothing to change.

- **Images from a server that serves only its own tiles.** Clover joins a service's small
  tiles into larger requests (1024 px) wherever its `info.json` says it can cut any region
  at any size. Some servers answer those requests 403 anyway: the Art Institute of
  Chicago's serves its 256 px grid and listed sizes only, so Clover never showed more
  than an enlarged whole image there. Now a tile refused with 400, 403, 413 or 414 sends
  that host's images to their own listed tiles from the next frame, and the host is
  remembered for the visit, so its other images start there. Nothing to change.

## [4.11.4] - 2026-11-19

### Added

- **`partOfCollection`** on the Panel, and on Default, Document and Gallery
  (`part-of-collection` on `<clover-panel>` and `<clover-viewer>`): the Collection
  section for the Collection a Manifest is `partOf`. Without it, the section shows only
  for a Collection the Root was reached through (#439).
- **Part of in About**: the Collection a Manifest is `partOf`, linked, as `PartOf`
  renders it. It fetches nothing (#439).
- **`useMapPutAway()`**: inside what a Map holds over itself, puts it away as the Map's
  Image control does, focus going to Image.

### Changed

- **Map shows over a placeholder**, beside the annotations menu, and opens the place box
  without opening the image (#438).
- **The annotations menu over the Body lists as the Annotations section does**: each
  entry with its region's picture, its words and its time, by Canvas rather than by
  AnnotationPage, the view's georeferenced images among them, each showing on the map.
  One eye at its head hides them all (#440).
- **Every chapter shows its captured thumbnail** (a Range's `thumbnail`): in Contents, in
  the chapters menu over the Body and in the seek bar's popover, at the row's start with
  the title over its time. A chapter without one keeps the room (#441).
- **The annotations and chapters menus over the Body are titled** "Annotations" and
  "Chapters" at their top, in Clover's interface language, the annotations menu's eye
  beside its title. A control's popover inside a menu opens below it, so the menu's
  edge never cuts it off.
- **Close on the page's picture over an expanded map puts the picture away**, in the
  Canvas's map box and Document's map, as the map's Image control does, rather than
  closing the map. Escape and the Map control still close it.
- **The annotations control stays over an expanded map**, at the end of its row, as over
  the Canvas, and its menu opens over the map rather than closing it.
- **An annotation picked while a map fills the Body brings the Canvas back**, framed on
  it, and closes the map: in the annotations menu over the map, in Annotations or in
  Search, where the map kept it out of sight before.

### Fixed

- **Picking an annotation whose body is a place in the annotations menu keeps focus**
  (Cookbook 0139): the menu closes first, focus on its control, and then the place's box
  opens. The box used to close the menu with focus in it, which dropped focus to the
  page. An arrow key now only moves to it, as to a georeferenced image, rather than
  opening the box.

## [4.11.3] - 2026-11-19

### Added

- **A pressed state for the round controls**: the Canvas's controls, Items' arrows, the
  Pager's Previous and Next, and the Panel's close. Set `--clover-color-control-pressed`
  to fill a control while it is pressed, in the higher-contrast mode too; its glyph
  must keep 4.5:1 on it. Unset, a control keeps the fill it has under the pointer, so
  nothing changes. A control with nowhere to go ignores it.
- **Your own arrows on the Items slider.** `Items` takes `controlButtons`, with two new
  keys, `itemsPrev` and `itemsNext`, given `buttonProps`, `icon`, `label` and `tip` as the
  Canvas's control buttons are. Spread `buttonProps`: at an end it carries
  `aria-disabled` and `tabIndex={-1}`. Keep the class `clover-items-scroll-prev` or
  `clover-items-scroll-next` on the button to keep Clover's place and look.
  `<clover-items>` takes them as its `controlButtons` property, functions that make each
  button, as `<clover-body>` takes its controls.

### Fixed

- **A page's own control buttons in the web components carry `aria-disabled`** where the
  control would do nothing (zoom in at the greatest zoom, reset at home), as React's do
  when `buttonProps` is spread. Before, Clover never set it on them. A `tabindex` the
  page gives its button is kept, but at an end of Items, where Clover sets `-1`.

## [4.11.2] - 2026-11-17

### Added

- **Cooperative gestures on the Canvas and the Map**, as an embedded Google map has them,
  off by default. On, a plain wheel scrolls the page and a hint over the view says "Use
  Ctrl + scroll to zoom" (⌘ on a Mac); Ctrl or ⌘ with the wheel zooms. On a touch screen
  one finger's drag scrolls the page, with "Use two fingers to move the view", and two
  fingers pinch and pan. In full screen the view takes both. Turn it on with
  `options.gestures.cooperative` on the Canvas (`canvasOptions` in a template) or
  `cooperative` on the Map (`cooperative` on `<clover-map>`). A Canvas's handle reports
  each hint as a `hint` event (`"wheel"` or `"touch"`).

- **Selectable text on a Canvas.** The text of `supplementing` annotations on regions of
  an image (OCR, as the Internet Archive's and Northwestern's are) lies over it, unseen,
  to select and copy as in a PDF, in every template and wherever a `Canvas` or `Body`
  draws an image. A mouse or a pen dragged from a word selects it rather than panning, a
  double click takes a word, a finger still pans, and Control+A or Command+A on the
  focused Canvas selects all of it (the viewport's `aria-keyshortcuts` and key
  description say so). Held still, a selection shows what it copies in a popover, with
  Copy and Close; a copy writes each annotation's value as plain text, one space between
  them. A `textGranularity` of `word`, `line` or `paragraph` (IIIF's Text Granularity
  extension) chooses the finest where a Canvas has several. Its styles load with it, in
  a part sheet of their own, `styles/text.css`, which a server-rendered page imports
  beside the others it renders. New strings, `canvasKeysText`, `canvasTextCopy` and
  `canvasTextCopied`, are in every locale. Its size budgets rose on purpose, by 0.1 to
  0.25 kB gzip: every Canvas page carries the gesture check, the renderer's layer for
  it and the strings (`build/size-budget.json`).

### Fixed

- **Ctrl with a mouse wheel zooms a notch at a time** on the Canvas, as a plain wheel
  does with `scrollToZoom`, rather than at a trackpad pinch's rate, which jumped.

## [4.11.1] - 2026-11-16

### Added

- **Document's page layout.** Under the thumbnails' toggle, a round control opens a small
  menu of Automatic (as the Manifest's `behavior` says), Single page and Two pages, as a
  PDF reader offers them; the current Canvas stays in view as the pages regroup. It shows
  where the Manifest lays its pages out one or two at a time and has three or more;
  `pageLayout={false}` (`page-layout="false"`) leaves it out. The Root holds the choice,
  `clover.setPageLayout("auto" | "individuals" | "paged")`, with `pageLayout` and
  `declaredLayout` in its state, and `PageLayoutMenu` and `PageLayoutGlyph` come from
  `@nulib/clover/templates` for a template of your own.

- **`defaultAnnotationsShown` on `Root` and the Viewer** (`annotations-shown` on
  `<clover-root>` and `<clover-viewer>`), `true` by default: `false` starts each
  annotation set hidden, as a still Canvas's OCR is, and its toggle in Annotations or the
  Canvas's annotations menu shows it, as picking one of its annotations does. The Ranges'
  regions start hidden too, shown as one is picked in Contents. A search's results and a
  content state's own annotation still show. Every template passes it to its Root.

### Changed

- **Document shows annotations in its full viewer, not on its pages.** Its pages read
  clean, and the full viewer shows the annotations and the Ranges' regions as it opens
  and hides them as it closes; a set's toggle still shows or hides it. Given
  `defaultAnnotationsShown`, the value holds in both. To show them everywhere, as before:

  ```jsx
  <Viewer iiifContent={url} template={Document} defaultAnnotationsShown />
  ```

- **Document's Previous and Next show where they go.** In the full viewer, a step under
  the pointer or focused shows a small picture of the view it goes to, its pages stitched
  as Items draws a spread, in the Inset's look, in place of its Tip; a page's label shows
  as the pointer rests on its picture. Escape puts it away.

- **Document's spreads sit closer together.** The space between two is one size down
  from the space around them (`--clover-space-l`, under `--clover-space-xl` at the
  column's edges), and a spread brought to the top rests with the edge's space over it,
  as the first does.

- **Document's thumbnail labels run to four lines**, cut short after, and show whole
  under the pointer or focused, as a grid's do at three.

- **Size budgets raised** to the next 50 bytes over what this release measures: Document
  to 87.6 kB (111.05 kB to first view, 157.1 kB as a `<clover-viewer>`), for its page
  layout menu and its steps' previews; the other templates, pages and elements by 0.05 to
  0.75 kB, for the Root's annotation and page layout settings and the new strings, which
  every page loads.

## [4.11.0] - 2026-11-16

### Changed

- **Places are named in About, georeferenced images listed in Annotations, and each is
  shown on the map over the Body.** A `Panel` no longer offers a Map section by default.
  About names the resource's places (`navPlace`, the Manifest's and the Canvases' in
  view) after its summary and before its metadata, under "Place" (the string
  `aboutPlace`) as a metadata label is, each name a link-like button with its coordinates
  under it, latitude then longitude to four places, after the map's pin; Annotations lists
  its georeferenced images (Georeference Extension annotations) under their Canvas with its
  other annotations, first, each by its name and picture, the map's pin over the picture's
  corner, and is offered for them where the resource has no other annotations; its hide
  toggle leaves them, and lights only what it hides, as the Canvas never shows them. Pressing a place or an image fills the Body with the
  Root's map, framed on it and marked in the accent, going to its Canvas first: Collapse
  map brings the Canvas back with the map over it, and Close puts the map away, focus
  back on what was pressed. Where the panel lies over the Body, as on a phone, it is put
  away as one is pressed, focus going on to the map, and back to the panel's toggle as
  the map goes. A place an annotation tags (Cookbook 0139) is listed with its
  annotation, as before. Name `map` in `sections` (`panelSections` on the templates) for
  the map's own section, which then lists the georeferenced images that Annotations
  lists otherwise. A new string, `annotationsShowPlace` ("Find on the map"), names each
  place's and image's button, in every locale.
- **Annotations lists every annotation by its Canvas alone.** Each Canvas's are under its
  label, whatever page they were published on and whatever they are for, no longer by
  layer (the pages sharing a label, an AnnotationCollection's among them), so no page's
  label heads them. One toggle at the list's head hides them all from the Canvas, the
  Canvas's annotations menu still hiding one page at a time, and the languages of words
  given one per language are offered there too. One with no text is numbered by its place
  among its Canvas's annotations, as its hotspot is. `scope="view"` lists the view's by
  Canvas where it shows several, and `headingLevel` sets the level of each Canvas's label.
- **An annotation on a whole Canvas is outlined while pointed at or picked.** With no
  region to mark, it has a picked hotspot's line round the whole of its Canvas, drawn
  within its edge, and the picture around it dims; in a spread, round the page it is on
  alone. Picked, the view zooms to that page, the whole of it, as home frames a Canvas;
  a Canvas shown alone goes home. It is the Body's, so every template and layout has it
  wherever its Body shows the Canvas. It
  is never a hotspot and takes nothing from the pointer
  (`.clover-canvas-annotation-whole`, `aria-hidden`).
- **Every annotation listed has a picture of what it marks.** One on a whole Canvas is
  pictured by all of it, at a size the image's server lists. A region on an image whose
  server cannot cut it (IIIF Image API level 0) is cut in the browser from the whole image,
  at the smallest size the server lists that gives the region the picture's size on its
  shorter side, rather than shown with no picture. A small region needs one of the larger
  sizes, which every region on that image then shares (`.clover-entry-thumbnail[data-cut]`, clipped inline).
- **A georeferenced image is laid on the map whole.** The map inside its mask (its
  SvgSelector) at full strength, and the rest of the image, a sheet's margins and title,
  faded so the streets show through, where it was trimmed to its mask; its outline draws
  the line between. The faded part leaves out every other georeferenced map on the map,
  where it lies, so it never covers one, and, on the same image, where it is printed,
  since its own annotation lays it where it is.
- **Document offers no Map section by default either.** A place pressed in its About, or
  a georeferenced image in its Annotations, shows the Root's map over its pages, framed
  on it, its zoom row at its top end and the page's picture in a box under it, which
  trades the two: the map in a box over the pages, as the Canvas's map box is over the
  Body in Default, with Expand map to trade them back and Close. Its full viewer's
  controls end with Map where the page, or else the resource, has a place, which shows
  the map in that box and puts it away. Either box hangs just under the controls at its
  end, their Tips over it: the page's picture in the map's box, and in the full viewer
  the map in the Canvas's. The aside stays
  beside it, and on a phone goes, focus going on to the map. Close or Escape puts it
  away, focus back on what was pressed; an annotation chosen in the aside puts it away
  too. Where `panelSections` names the Map, the toolbar's Map button puts it back in the
  aside. Its
  toolbar marks About where the page in view has a place, and Annotations where it has a
  georeferenced image.
- **Document's full viewer has its way back and its pager centered at its foot**, where
  they were over its top left; a recording's stay there, its player's controls being at
  its foot. Its way back is two arrows pointing at each other on the diagonal, where it
  was one arrow to the top left. The aside's close shows its Tip under it, where the
  toolbar covered it.
- **Full screen's arrows are bolder**: four on the diagonals, out to the corners to
  enter and in from them to exit, each a heavy shaft and a solid head, as Document's way
  back draws its two, where they were thin open corners: over a Canvas, over a Scene and
  in a recording's player alike.
- **A map comes in seamlessly.** It starts on what it frames, the place or image asked
  for, else every place and image it has, and is ready only once that view is drawn, its
  tiles in (MapLibre's first `idle` after framing, a few seconds at most): until then its
  drawing, controls and credits are out of sight, Clover's loading bar over its top past a
  moment, then it fades in (at once where less motion is asked for). A box that lays a
  map over other content can wait for it: mark it `data-map-host`, and it stays out of
  sight, what it covers still there, until its map comes in. The Canvas's map box filling
  the Body does, the Canvas and its controls staying until then; so does Document's map
  over its pages. Once its first view is drawn, a map glides to whatever it frames next:
  another Canvas, a place or an image chosen, for `animationDuration`.
- **The Canvas's map box is Document's, the one standard for maps.** Small (from the map
  control, after the page's picture trades it back, or for a picked annotation's place), it
  is an `Inset` hanging just under the Canvas's controls, 14rem wide, where it was a 22rem
  popup: its map holds still, with no zoom buttons, credits or names of places as they are
  pointed at, the controls' Tips lie over it, and a press anywhere but its Close expands
  it. Expanded, the map fills the Body with its zoom row at the top end, where the
  Canvas's controls were, which go away with the Canvas while it shows; under it the
  page's picture, in an Inset, trades them back (Collapse map), and Escape puts the map
  away, where a Collapse map and a Close sat at the Body's top start. Document's map over
  its pages is the same, in the same `Inset`s, and one of Clover's popups (`useOneOpen`)
  as the Canvas's box is, so the two take turns: a place picked on the page puts
  Document's map away, and its Map control puts that place's box away. Focus follows each
  swap to the control that trades them back, and returns as the map goes once the
  Canvas's controls are back.
- **The map over the Body follows the view.** With a Canvas's place or georeferenced
  image shown on it, another Canvas chosen shows its own place, else its first image,
  marked where About and Annotations list them; a place of the Manifest's, or a
  member's, holds.
- **A Canvas whose map control is off shows no map for a place asked for**
  (`controls={{ map: false }}`): the layout around it shows one, as Document does over
  its pages.
- **A `Map` in a Root frames the place asked for** (the Root's `clover.place`), marking
  it, as the map over the Body does; the last one asked stays framed.
- **Expand map and Collapse map keep what the map shows.** The map in the Canvas's box,
  swapped into the Body or back, is fitted to what it showed, where it framed every place
  and sheet it had before: a place or sheet framed, or zoomed in on, stays in view. While
  the map has the Body, the Canvas's notes go with the Canvas ("This image could not be
  loaded.", the name of a Canvas that paints nothing), never over the map.
- **A map marks its places as Items marks an item**, as it already marked its
  georeferenced images, where a place pointed at, a place picked and a place whose
  annotation was pointed at or picked all looked the same. A place pointed at (on the map,
  its row in the map's list, or its annotation in Annotations or on the Canvas) takes the
  accent at half strength in a wider outline; the place of the Canvas in view takes it
  whole; and the place chosen takes it whole, its area faintly tinted with it. The
  accent's band is 3px, as Items' ring is, between the dark and light lines that keep it
  clear on any basemap. While a Canvas's georeferenced image is on the map, the image's
  outline alone marks that Canvas and its own place stays at rest, so a sheet whose place
  lies on its image's edge is marked once, not twice.
- **A point at rest is filled as an inactive control is**, with the controls' dark fill
  (`--clover-color-control`) inside its light ring and dark edge, on the map, on an image
  (`.clover-canvas-annotation-point`) and on a recording's seek bar
  (`.clover-canvas-transport-mark-point`), where it was a dot of the accent at rest and
  so looked marked already. As a control does, it takes the accent once it is pointed at,
  focused or picked, and on the map once it is the place of the Canvas in view, with the
  accent's band round it as before (on the map, at half strength while pointed at). A
  point whose feature gives a `marker-color` keeps that color at rest.
- **A map offers its outline options by default.** `outlines` on `Map` (`outlines` on
  `<clover-map>`) is now `true`: the gear after the zoom buttons, holding Outlines and
  Selection outline, shows wherever the map lays georeferenced images and can be moved,
  as the map over the Body can once expanded, and never in the Canvas's small map box. It
  showed only where a page asked for it. Outlines still starts off. `outlines={false}`
  (`outlines="false"`) shows no gear. Opening the gear no longer closes Clover's other
  popups, which put away the map's own box, gear and all, in Default and Document.
- **The expanded map's picture has Close, and Image puts it away.** Over the map that
  fills the Body (Default) or the pages (Document), the page's picture in its box has
  Close after Collapse map, as the map's own box has after Expand map, and an Image
  control at the end of the map's zoom row puts the picture away and brings it back, as
  the Canvas's Map control does the map's box. A `Map`'s `children` take the same control
  wherever the map can be moved.
- **An Inset under the pointer lights its expand button**, as the button lights when the
  pointer is on it, since a press anywhere on the box does what the button does.
- **Budgets.** Places in About and Annotations (every annotation listed by its Canvas,
  georeferenced images among them, and the line round a whole Canvas), the map over the
  Body and over Document's pages, a georeferenced image laid whole, the Map's arrival,
  glide, `navigable`, the marks on its places and points and its Image control, `Inset`
  and `<clover-inset>`, and the Body telling its Root its box took 26 budgets past
  4.10.2's, each raised to the next 50, in gzip: to first view, the Default template to
  103.3 kB (102.1), Document's to 109 kB (107.55), Gallery's to 59.05 kB (58.5), a Canvas
  to 52.35 kB (52.15), a Timeline to 56.95 kB (56.75) and a Map alone to 49.05 kB (47.6);
  first loads, the Default template to 83.95 kB (83.1), Document's to 86 kB (85.15),
  Gallery's to 33.95 kB (33.85), a Canvas to 45 kB (44.8), a Timeline to 29.6 kB (29.45)
  and the Map before MapLibre to 25.9 kB (24.4); styles.css to 16.3 kB (15.95),
  templates.css to 5.45 kB (5), core.css to 9.65 kB (9.25), base.css to 15.65 kB (15.25)
  and spacing.css to 3.95 kB (3.9); as elements, their entry to 6.5 kB (6.35), a
  `<clover-viewer>` to 136.3 kB (135), its own entry to 115 kB (113.8), in Document
  154.75 kB (152.55) and in Gallery 139.85 kB (138.5), a `<clover-canvas>` to 98.45 kB
  (97.7), a page of labels to 37.95 kB (37.8), the four parts to 112.3 kB (111.35) and a
  layout of containers to 131.35 kB (130.25).

### Added

- **`places` on `Annotations`** (`places` on `<clover-annotations>`), `true` by default:
  `false` leaves out the resource's georeferenced images.
- **The Root's `clover.place`**, a channel: a place's key, as a map's list keys it
  (`overlay-<id>` or `place-<index>`), shows the Root's map over the Body, framed on it;
  `null` puts it away.
- **`animationDuration` on `Map`** (`animation-duration` on `<clover-map>`), in seconds,
  as the Canvas's `options.animationDuration`: how long it glides from what it frames to
  the next. Default 0.6; `0` goes there at once.
- **`navigable` on `Map`** (`navigable` on `<clover-map>`), as the Canvas's
  `options.gestures.navigable`: `false` keeps it where it frames, with no zoom buttons,
  credits or names of places, a press left to what holds it. Default `true`.
- **`Inset`**, a UI component: a thumb in a small box (a picture, or a map that is not
  navigable), a press anywhere but its buttons expanding what it is a thumb of, its expand
  button in its corner with any controls of its own after it; `expanded`, it holds its
  content as it is, never remounting it. Given a `container`, it lies there and moves to
  another keeping what it holds: `"body"`, inside a Root, lays it in the Body, at its top
  end just under its controls, whose Tips lie over it, following the Body from a Canvas to
  a Timeline or a Scene; or any element. As an element, `<clover-inset>` is the box itself,
  where it is written, its children the thumb: `label` (its language `label-lang`, on its
  button alone), `expand-id`, `controls` and `expanded` as attributes, your own controls
  as `slot="actions"`, and `clover-expand` for a press; with no `label`, it is its
  children alone.
- **The Root's `clover.body`**, a channel: the Body's box, which the Body tells its Root
  as it draws, for what lies over its view (an `Inset` whose `container` is `"body"`).
- **`children` on `Map`**: drawn in the map's box, over the map and under its controls,
  whose Tips lie over them (an `Inset`, say).
- **`useAwayForPlaces(drawer)`** in `@nulib/clover/templates`, with its type
  `AwayDrawer`: a template's drawer (`useDrawer`'s, with its `id`) put away as a place is
  asked for while it lies over the view, focus going on to the map; it returns what had
  focus as the place was asked for. The Default template's panel and Document's aside
  use it.

### Fixed

- **Document's pages show no other page as the column scrolls after the full viewer
  closes.** Closing the full viewer, or putting its map back, leaves focus on the page's
  Canvas, which kept its picture in sight as it moved from page to page, so each page it
  reached showed the last one in its place for a moment. Its picture now gives way to the
  page's still while it moves, focus or not; the focus ring is the page's own.
- **A map going back into its box lets go of its place.** As the page takes its place
  again (Collapse map, in the Default template's map box and Document's map alike), the
  place named on the map is put away, and an annotation picked on it, a place's or a
  georeferenced image's, is unset, where both stayed: the place's name over the small
  map, and the annotation picked on the page.
- **A Body, Canvas or Scene given a control that is not shown** (`{shown && <Control />}`
  while `shown` is false) behaves as one given none. It took the `false` for a control of
  yours, so over a placeholder or a lone recording it kept a row of controls you had not
  asked for.

## [4.10.2] - 2026-11-14

### Added

- **A part at a time, for esbuild.** `@nulib/clover/viewer`, `@nulib/clover/canvas`,
  `@nulib/clover/timeline`, `@nulib/clover/scene`, `@nulib/clover/items` and
  `@nulib/clover/primitives` export what `@nulib/clover` exports of each, from the same
  modules, so a page can import from both and has one copy and one React context. Their
  types are `@nulib/clover`'s. esbuild's code splitting counts a module's re-exports as
  used, so through `@nulib/clover` it loads up front every part a lazy chunk shares with
  the page: the Default template's whole set. Measured with esbuild, minified, gzip, up
  front: `Items` alone 126.8 kB through `@nulib/clover`, 25.0 kB through
  `@nulib/clover/items`; `Canvas` 127.4 kB, 50.9 kB; the Viewer's shell 127.0 kB,
  0.2 kB; `Label`, `Summary` and `Metadata` 126.9 kB, 6.9 kB. Vite and webpack keep
  only what is used either way, so nothing changes for them.
- **`@nulib/clover/helpers`, without React.** The functions that read IIIF, the Helpers
  page's and those of Search, Contents and Transcript, with their types, from an entry
  that imports no React: a server, a build script, a worker or a React Server Component
  can call them. Through esbuild, a page using three of them loads 1.1 kB gzip up front,
  where `@nulib/clover` loaded 126.9 kB.
- **Items to a view.** `perView` on `Items` (`per-view` on `<clover-items>`) fits so
  many items to a horizontal slider's row: each takes its share of the width, less the
  gaps between them, and its pictures are square and contained, as a grid's are. The
  shades at the slider's ends stay as tall as the pictures. A page that shows more items
  as the window widens passes another number as it does. Without it, each item is as
  wide as its pictures, as before.
- **The panel's toggle, beside the Body.** `panelToggle={false}` on the Default template
  (`panel-toggle="false"` on `<clover-viewer>`) leaves the panel open beside the Body
  with no toggle there, as 3.x's `renderToggle: false` did. Wherever the panel is shut,
  or slides over the Body where there is no room beside it, the toggle still shows, as
  the one way to open it (WCAG 1.4.10). Opening the panel from it, or widening the
  layout with focus on it, puts focus in the panel.
- **The Collection's line, without the title.** `header="collection"` on the Default
  template (`header="collection"` on `<clover-viewer>`) keeps only the header's
  Collection line, where the Viewer is opened on a Collection: its title and a pager
  among its members, or an AnnotationCollection's, with no title or provider of the
  Manifest's. The panel's sections take `headingLevel`, as with `header={false}`, and
  anywhere else there is no header. 3.x's header drew its Collection's browser whatever
  `showTitle` said, so a page that leaves the title out can still step through the
  members. On `<clover-viewer>`, `header` reads as before for every other value.

### Changed

- **`"use client"` only where React is.** Every module that reaches React, at once or on
  demand, starts with `"use client"` as before. A module that reaches none (the helpers,
  the IIIF reading under them, and `@nulib/clover/three`) no longer says it, so a React
  Server Component can call it. A client's bundle is unchanged, and a Server Component
  that imports `@nulib/clover` still gets client components.
- **Budgets.** Together, reading a content state's bare target (on every page that loads
  content), focus following a pane's toggle as the layout widens (every template),
  `perView`, `panelToggle` and `header="collection"` take the Default template to 83.1
  kB and to first view 102.1 kB, the Gallery to 33.85 kB and 58.5 kB, a Canvas alone to
  first view 52.15 kB, a Scene 30.2 kB, a Map 47.6 kB, and a Timeline's first load to
  29.45 kB. `perView`'s rules take styles.css to 15.95 kB and base.css to 15.25 kB. The
  elements, which carry them, go up by 0.08 to 0.36 kB: `<clover-viewer>` to 135.0 kB,
  its own entry 113.8 kB, in Document 152.55 kB and in Gallery 138.5 kB,
  `<clover-canvas>` 97.7 kB, and the label, composed and layout pages 37.8, 111.35 and
  130.25 kB. Each raised to the next 50.

### Fixed

- **Focus as the layout widens.** Widening a template's layout with focus on a pane's
  toggle (the information panel's, among the Body's controls, or Document's thumbnails',
  over the page) moved the toggle onto its spine and left focus on the page (WCAG 2.4.3).
  Focus now goes with it.
- **A content state's target on its own.** `iiifContent` on the Viewer, `Root` and a
  standalone `Canvas`, `Timeline` or `Scene` (and their elements' `iiif-content`) opens a
  content state given as only its target, as the Content State API's target body form
  allows: a Canvas by its `id` and `type` with the Manifest it is `partOf`, which opens
  the Manifest at the Canvas, framed on the region its `id`'s fragment gives; a Manifest
  or Collection by its `id` and `type`, fetched from its `id`; a Range with its `partOf`
  Manifest, at its first Canvas. It is read as JSON or encoded, and where a URL answers
  with one. Before, such a reference was drawn as the resource itself, with nothing
  fetched: a Manifest with nothing in it, or an empty Canvas. A Canvas given with its
  `items` is shown on its own, as before.

## [4.10.1] - 2026-11-12

### Added

- **A link to Allmaps Viewer.** `allmaps` on `Map` (`allmaps` on `<clover-map>`) adds a
  link, "View in Allmaps" (the string `mapViewInAllmaps`, in every locale), that opens
  what the map shows in [Allmaps Viewer](https://viewer.allmaps.org/) in a new tab:
  Allmaps' mark on a round control at the map's lower corner, on the controls' fill. It
  is offered only where Allmaps can open it by an address: georeference annotations given
  as the content (the address of the Annotation or AnnotationPage), or an annotation
  Allmaps hosts (`https://annotations.allmaps.org/…`). An AnnotationCollection, and an
  annotation held in a Manifest, get no link. Off by default; no Allmaps code is loaded.

### Changed

- **Budgets.** The link to Allmaps takes the Map before MapLibre to 24.4 kB and a page
  with a Map alone, to its first view, to 47.5 kB: the link itself and Allmaps' mark load
  only where `allmaps` is on, and what every map carries of it (where the link goes, and
  its styles) is about 0.36 kB. Its string, which every page loads, takes six more pages
  past their budgets by 6 to 22 bytes: a Scene's first load to 19.4 kB and to first view
  30.15 kB, a Timeline to first view 56.75 kB, Gallery to first view 58.3 kB,
  `<clover-canvas>` to 97.55 kB and Gallery's element to 138.15 kB; the link's control
  takes base.css to 15.15 kB. Each raised to the next 50.

## [4.10.0] - 2026-11-12

### Added

- **Georeference annotations as the content.** `iiifContent` on the Viewer, `Root`, `Map`
  and a standalone `Canvas` (and their elements' `iiif-content`) takes a Georeference
  Extension annotation on its own, or an AnnotationPage or AnnotationCollection of them,
  as Allmaps and other georeferencing tools publish them. Each opens the Manifest its
  target names (through its Canvas, or its image service's Canvas), with every map laid on
  its Canvas for the Map, the Panel's Map section and the Canvas's Map control. Where the
  target names no Manifest, or its Manifest cannot be fetched, the image services
  targeted are shown, each a Canvas of its own. Before, a lone georeference opened its
  image with no map laid on it, and a page of them failed ("The annotations name no
  Manifest").
- **The Map's list, by Items.** `items` on `Map` (`items` on `<clover-map>`) lists its
  places and georeferenced images through Items, in one of its layouts: `list` (the
  default), `grid`, `slider` or `masonry`; `false` lists none, for a page that lists them
  itself. The list is a listbox named "On the map" (the string `mapItemsLabel`, in every
  locale), its items pictured: a place by its owner's picture, a georeferenced image cut
  to the map it is, asked small as its server's `info.json` allows, or the whole sheet at
  a size it lists where the server cannot cut (`resolveThumbnail` takes `orWhole: true`
  for that). It replaces the list of buttons, `.clover-geomap-places`; its class is
  `.clover-geomap-items`.
- **Every sheet at once.** `overlays="all"` on `Map` lays every Canvas's georeferenced
  images inside a `Root`, not only those of the Canvases in view. It opens on them all,
  then follows the view: as the Canvas in view changes, the map eases to its sheets, so
  one chosen in `Items` beside it is framed as one chosen in the map's own list is. Where
  georeference annotations are the content, a Root's maps, the Panel's and the Canvas's
  own map too, lay every sheet by default, the one in view outlined; `overlays="view"`
  keeps the view's.
- **Outline options.** `outlines` on `Map` (`outlines` on `<clover-map>`) offers the
  map's options behind a gear after its zoom controls, which stay in sight: pressed, its
  tray opens on one ground, as a Canvas's controls do behind More, the gear its close.
  In it, Outlines, off to start, outlines every georeferenced image on the map in the
  controls' dark color; Selection outline, on to start, takes away the accent's outline
  round the one chosen. It is off by default. Its strings, in every locale: `mapOptions`,
  `mapExpandOptions`, `mapCollapseOptions`, `mapOutlines` and `mapSelectionOutline`.
- **Items of georeferences.** `of="georeferences"` on `Items` lists the Root's
  georeferenced images, each the map it is. Choosing one goes to its Canvas; pointing at
  one, there or on a `Map` beside it, lights it in both, through the Root's `highlight`,
  which a page's own list may use too.
- **Helmert fits.** A georeference whose `transformation` is `helmert` is laid by scale,
  rotation and shift, from two control points or more; before, it needed three and was
  fitted as affine. `Georeference` has an optional `transformation`, `"helmert"` or
  `"polynomial"`.

### Changed

- A map frames a georeferenced image whole, however small its ground (a fire insurance
  sheet's few blocks), where places alone still stop at zoom 12; `zoom` still caps both.
  `boundsOf` bounds an overlay by its mask, the part of the image that is map, where it
  has one, so a sheet holding several maps frames the maps, not the whole sheet as each
  one's fit would place it.
- The map's list names a georeferenced image by its label alone, with no "Georeferenced
  image" under it (the `mapOverlay` string is gone from every locale); one with no label
  is numbered after the places, as an unnamed place is; and images of one name are told
  apart by their place among it ("Sheet 21 2 / 3").
- A georeferenced image chosen is outlined in the accent, a little clear of its edge and
  over everything else on the map: the one last chosen from the map's list or on the map,
  until the view moves elsewhere, those on a Canvas in view, and one whose annotation is
  picked.
- A georeferenced image pressed on the map is chosen, as its item in the map's list is:
  the map zooms to it and, inside a `Root`, the view goes to its Canvas. The pointer is a
  hand over one. Before, a press on an image did nothing.
- Pointing at a georeferenced image, on the map or at its item, outlines it at half
  strength, as Items rings an item under the pointer, and lights its item; a place under
  the pointer lights its item too, as does an annotation a place is, pointed at
  elsewhere.
- Where more than four georeferenced images are drawn together, each image is asked
  smaller (never under 768 px on its longer side), so an atlas of sheets holds about as
  much memory as four would.
- About names the resource's address "IIIF", whatever it is, in place of "IIIF Manifest"
  or "IIIF Canvas" (the strings `aboutIiif`, in place of `aboutManifest` and
  `aboutCanvas`), and names it for a Manifest Clover made of the images georeferences
  target too.
- A georeference on a Canvas's own pages that targets that Canvas's image service, as
  Allmaps writes them, belongs to that Canvas, so a map of the view lays it; before, only
  the Canvas's map control did.
- **Budgets.** Items drawing the Map's list takes a page with a Map alone, to its first
  view, from 30.35 kB to 47.15 kB: Items' code, loaded with the list wherever the map
  lists something (a map that lists nothing, as a Canvas's map box, never reaches it), and
  the map's options, which every map carries for now, though `outlines` is off by default.
  The outline, pointing, `overlays`, a press on a sheet, following the view, the options
  and the helmert fit take the Map before MapLibre to 24.05 kB. A Canvas's map box laying
  every sheet of georeference content, with reading types and contexts together and
  `Painting` (Fixed, below), takes a Canvas's first load to 44.75 kB and to first view
  52.1 kB, a Timeline's first load to 29.4 kB and to first view 56.7 kB, and a Scene's
  first load to 19.35 kB and to first view 30.1 kB. With those, Items' pointing and
  `of="georeferences"` and the options' strings, which every template loads, take the
  Default template to 82.85 kB and to first view 101.7 kB, Gallery to 33.75 kB and to
  first view 58.25 kB, the translator to 3.65 kB, `<clover-viewer>` to 134.6 kB,
  Document's element to 152.2 kB, Gallery's to 138.1 kB, `<clover-canvas>` to 97.5 kB,
  the elements' entry to 6.35 kB, a page of labels to 37.75 kB, the Viewer's own entry to
  113.4 kB, the four parts to 111.15 kB and a layout to 130.05 kB; the rows' layout and
  the options' tray take base.css to 15.1 kB. Each raised to the next 50. Presentation 2's
  copy now loads only for `<clover-viewer>`. Measuring the control cluster only as the
  playback controls come or go (Fixed, below) adds some 30 B to 40 B, taking a Canvas's
  first load to 44.8 kB, the Default template to 82.9 kB and to first view 101.75 kB and
  the Viewer's own entry to 113.45 kB, each raised to the next 50.

### Fixed

- **Moving between Canvases no longer lays the page out twice.** The control cluster
  measured its reach again whenever anything came or went in the Canvas, and the loading
  mark does on every move, so each move laid the page out in the middle of its change.
  It now measures again only as its playback controls come or go. Next through a
  Manifest of 1,000 Canvases is about 25 ms faster in the Default template.
- **A Manifest that lists the Image API's context opens.** A Presentation resource whose
  `@context` lists the Image API's context beside its own (valid JSON-LD, where its
  images' services are Image 2) was taken for an image service's `info.json` and failed
  with "info.json is missing id, width or height". Its types and contexts are now read
  together: a Presentation context or type decides, and an `info.json` is still known by
  its `type`, `protocol` or `@context`, whatever extension's context it lists too (#423).
- **The same for Presentation 2.** A Presentation 2 Manifest whose `@context` lists the
  Image API's was read as an image service by `@iiif/parser`, which names a resource by
  its context before its type, and failed with "Cannot show a ImageService2". Clover now
  gives the parser Presentation 2's context alone.
- **A search service, never its autocomplete.** A Manifest that lists Content Search's
  autocomplete service among its own services, ahead of its search service, no longer
  has the autocomplete taken for search. They share a context, so a service's `type` or
  `profile` now decides.
- **`Painting` paints.** An annotation whose motivation is written `Painting`, which IIIF
  does not define, is read as `painting`, as a workaround: the Manifest in #423 writes
  it so, and its image was not drawn. Motivations are read so in `isPainting` alone.

## [4.9.5] - 2026-11-12

### Added

- A content state can target one Content Search result: its annotation, by `id`, with
  the annotation's own target. With `searchQuery`, Clover selects that result instead of
  the first on its Canvas. Where no search response has that annotation, or there is no
  query, Annotations lists it as an annotation of its own.

### Changed

- **Budgets.** Holding a content state's annotation until its search answers adds about
  55 bytes to every Root, and takes eleven pages past their budgets by 1 to 167 bytes, each
  raised to the next 50: the Default template 82.4 kB and to first view 101.25 kB, Gallery
  33.2 kB and to first view 57.75 kB, `<clover-viewer>` 134.2 kB, in Document 151.8 kB and
  in Gallery 137.7 kB, the labels alone 37.6 kB, the four parts 110.7 kB, a layout of
  containers 129.6 kB and `<clover-canvas>` 97.25 kB.

## [4.9.4] - 2026-11-12

### Added

- `onSearchChange` on `Root` and the Viewer, and `clover-search-change` on `<clover-root>`
  and `<clover-viewer>`: the search's query as it changes, and `""` once it is cleared or
  another Manifest opens.

### Changed

- **Budgets.** `onSearchChange`, heard in the Root's own listener, takes nine pages past
  their budgets by 3 to 63 bytes, each raised to the next 50: the Default template
  82.35 kB and to first view 101.2 kB, Gallery 33.15 kB and to first view 57.7 kB, the Map
  alone to first view 30.35 kB, the labels alone 37.5 kB, the four parts 110.55 kB,
  `<clover-canvas>` 97.15 kB and the Viewer's own entry 113.15 kB.

## [4.9.3] - 2026-11-11

### Fixed

- Each entry in `exports` adds a `default` condition, so webpack's `next/dynamic` resolves
  it ([#415](https://github.com/nulib-ds/clover/issues/415)).

## [4.9.2] - 2026-11-11

### Changed

- **Tips show under the pointer only where the device has one that hovers.** On a touch
  screen a tap keeps `:hover` on what it pressed, and its Tip stayed up, over a panel the
  tap had opened; each control is named for assistive technology as before, and keyboard
  focus still shows its Tip.

### Fixed

- **A Canvas draws at the size of its box in iOS Safari.** Its canvas now takes its shown
  size in pixels as the Canvas measures its box; left to `100%`, iOS Safari kept it at an
  old height as the box grew (Document's page as it loads), its picture squeezed into it
  over what was under it, its annotations no longer over what they mark.
- **A Canvas no longer flings after a drag the browser took over** to scroll the page.
- **Document's pages scroll by a finger's drag, whichever way it starts.** Among the
  pages, a drag never moves a page's Canvas, which opened it in the full viewer; nor does
  a tap that stops the pages' scroll or comes as it settles, nor a press held; a pinch, a
  zoom, still opens it, and a tap at rest.
- **Document's aside floats over a narrow page as Default's panel does,** from the end,
  leaving a strip of the page, where it had taken the whole width; the toolbar's Tips and
  menus lie over it.
- **Document opens one panel at a time while either floats over the page:** the
  thumbnails go as the aside opens, and the aside as the thumbnails open.
- **Document's full viewer keeps the Canvas's controls clear of its own on a narrow
  page,** those that do not fit behind the image controls' button, where they had run
  under the arrow back and the pager.
- **Budgets.** The canvas's shown size, set as it resizes, takes every Canvas's page past
  its budget by a few bytes, and Document's touch and panel fixes `<clover-viewer>` in
  Document by 237; each raised to the next 50: the Canvas up front 44.65 kB and to first
  view 51.85 kB, `<clover-canvas>` 97.1 kB, the Default template 82.3 kB and to first view
  101.1 kB, `<clover-viewer>` 134.05 kB, in Document 151.6 kB and in Gallery 137.55 kB.

## [4.9.1] - 2026-11-11

### Added

- **`canvasHasMapData(canvas)`**, from `@nulib/clover` and `@nulib/clover/map`: whether
  one Canvas has a place of its own, its `navPlace`, an annotation's, a GeoJSON body or a
  georeference, as `hasMapData` asks of each Canvas of a Manifest.
- **`useAnnotationPages({ listed: true })`**: only the AnnotationPages Annotations lists,
  leaving out those that start hidden, a still Canvas's OCR. Called as before, it reads
  them all.

### Changed

- **Document marks the sections that hold something of the page in view.** A dot of the
  accent, ringed white, 1px, so it holds 3:1 on the dark capsule, on the toolbar's button,
  and "This page" for assistive technology: About where the page describes itself, Contents where it
  has chapters, Annotations where one is listed on it, and the Map where it has a place of
  its own. Gone while its section is open, it comes back as it closes.
- **Document's arrow back to the pages is bolder.** In the full viewer, a heavy shaft
  into a solid head at the corner, in place of a line arrow.
- **Download's glyph is an arrow down to a line.** One weight for both, in place of an
  arrow into a tray, in About and in Document's toolbar.
- **Document's About shows the page's own information.** After the resource's, each page
  in view that describes itself: its label, summary and metadata.

- **Document's toolbar holds its title alone.** The line under it, where the page in view
  is ("5 / 17") and its Canvases' labels, is put away until it has a better place; the
  thumbnails mark the page in view, and each step through the pages says where it is.
- **Document's provider logo is in its toolbar.** Before the controls' capsule, linked to
  its homepage as before, whether the aside is open or not; the aside's foot holds it no
  longer.
- **Document's pages offer no information button.** The Canvas's own About, its summary
  and metadata in a box over the page, is off in Document, among the pages and in the
  full viewer; the aside's About describes the resource.
- **Budgets.** With the place line gone and the dots and the page's About come, the
  Viewer with Document loads 83.7 kB up front (from 85.1) and 106.0 kB to first view
  (from 107.5); `<clover-viewer>` in Document crosses its budget by 315 bytes, raised to
  151.35 kB. The Default template, which shares `useAnnotationPages`, `hasMapData` and
  Download's glyph, crosses its own by 28, raised to 82.25 kB. Document's styles, in the
  `templates.css` every template shares, and the chunks they rename take six elements'
  pages past their budgets by 3 to 104 bytes, each raised to the next 50:
  `<clover-viewer>` 134.0 kB, the elements' entry 6.3 kB, the four parts 110.5 kB, a
  layout of containers 129.4 kB, `<clover-canvas>` 97.05 kB and `<clover-viewer>` in
  Gallery 137.5 kB.

### Fixed

- **Document's Download glyph is drawn in lines.** Its button, as every Canvas button,
  fills its glyph (`ui/Button.css`), and its glyph left its paths' fill to the `svg`, so
  its arrow's head and its tray were filled solid; each path is unfilled now.
- **Document's bars stay over the full viewer.** A page opened as the full viewer covered
  half of the grips of the thumbnails' bar and the aside's; the page's pane now keeps
  what it holds, so the grips show whole on either side.
- **Document's search field is one width in every browser.** Chrome sized it to the
  field's words, about 13.3rem in a page's font, while Safari and Firefox gave it 16rem;
  it is now 13.5rem in each, giving way on a narrow toolbar as before.

## [4.9.0] - 2026-11-10

### Added

- **`Language`, the language toggle as a part of its own** (`<clover-language>`): the
  choice of languages About offers, for a layout to place where it likes, inside a
  `Root`. `menu` folds it into the globe and the code in use however few languages there
  are; `interfaceLanguages={false}` offers the resource's alone.

### Changed

- **Choice's control shows three stacked layers.** Its glyph was a bulleted list, as
  a recording's Chapters control's is; the two now differ wherever a Choice is offered.
- **An annotation on a recording plays it from its time, on any Canvas.** Pressed in
  Annotations, one on the recording playing already played from its time, and one on
  another Canvas was only gone to; it now opens there at its time and plays, as a
  Transcript's cue does.
- **Document's title and place line are a line each.** Cut short with an ellipsis where
  they run longer, the count never; the title is whole in About, each Canvas's label
  under its thumbnail, and both for assistive technology.
- **Document holds its thumbnails' room while it loads.** Beside the page, where they will
  open, so the page does not move as they arrive (a layout shift of 0.11 on a book, now
  0.01); a single page, its thumbnail put away, gives the room back.
- **Document's pages step by keyboard.** Tab reaches the page in view, its Canvas or its
  Play, and Up and Down go to the previous page and the next, Home and End to the first
  and last, focus going with them and each page's place said, and Enter opens it (plays
  it, on a page that plays); the column is a region named by the resource's title.
- **Document opens what an annotation points to.** An annotation chosen in its aside (or
  a search's hit, a region in Contents, a place on the map, a hotspot), or a Transcript's
  cue, opens the full viewer on its page, its thumbnail chosen, framed or playing from its
  time; on a phone, the aside goes as it opens.
- **Document is a continuous reader.** Its pages scroll freely, each a still, the one in
  view live; a press on a page, or a zoom, opens it as the full viewer, the Canvas's own
  view controls at its top end, as in Default, and over its top left an arrow back to the
  pages, then Previous and Next; the arrow or Escape closes it. Where the page is in the Manifest, and its Canvases' labels, show under the
  title.
- **Document's sections are buttons in its toolbar.** Together on one capsule in the
  controls' dark fill, the open one in the accent and ringed white (in the higher-contrast
  mode, the dark fill ringed white), of
  Clover's smaller round buttons, each opens its section alone in Document's own aside, its close
  on the aside's edge, the provider's logo at its foot; Search's field, at the capsule's end inside one
  edge with it, is open where the toolbar has room, else opens from a magnifier, its hits in the aside; the downloads are behind a Download button. The
  aside's map expands over the pages.
- **Document reads `languages` and `interfaceLanguages`.** Where the resource comes in
  several languages, a globe first on the toolbar's capsule offers them, with Clover's
  interface languages; About in the aside offers none.
- **Document shows its thumbnails for a single page too.** `singleItem` defaults to
  `true` in Document; a single page's thumbnail starts put away, its toggle over the page,
  unless `defaultSidebarOpen` is given.
- **Document's pages open from themselves.** A press on a page opens it, the pointer a
  magnifier over it, and a keyboard opens it with a zoom on its Canvas; no button over the
  pages opens it.
- **Document's videos, sounds and moving images wait for a press.** A video's, a sound's
  or a moving image's (pictures on a Canvas with a `duration`, its frames played in time)
  page is its
  still on black, a sound's small in the middle as its player shows its artwork, a play
  button over it, a real one on the page in view, which a keyboard reaches too; opened, the video or the moving image fills the column on its black
  ground, its player's full screen at its lower right as in every layout.
- **Document's pages wait on Clover's ground for their pictures.** Until a page's still
  has loaded, its box is the Canvas's ground behind an image (`--clover-canvas-background`). The
  loading mark runs along the top of the page's picture, at its width.
- **Document's pages lift under the pointer, and ring their pictures when focused.** A
  page under the pointer takes a soft shadow; keyboard focus on the active
  page's Canvas rings its pictures in the accent, in place of the Canvas's ring round its
  whole box.
- **Budgets.** Document's continuous reader, its toolbar, aside and video handling bring
  the Viewer with Document to 85.15 kB up front (from 77.0) and 107.55 kB to first view
  (from 97.0), and `<clover-viewer>` in Document to 151.05 kB (from 140.65); the toolbar's
  Download loads beside the first view, and its search field with it where the toolbar
  has room to show it open, else as the page idles. Document's styles bring
  `templates.css`, which every template loads, to 5.0 kB (from 2.5), `base.css` to
  15.0 kB (from 13.55) and `spacing.css` to 3.9 kB (from 3.85), so
  Gallery to first view to 57.6 kB, and `<clover-viewer>` in Gallery to 137.55 kB; `Language`'s element and the language menu add about
  0.05 to 0.4 kB to the other elements' pages. Each budget crossed is raised to the next 50 bytes.

### Fixed

- **A Canvas moved to another view frames it, however often it is asked for meanwhile.**
  From a video to a picture of another size (a reel's films, then photographs of its
  can), the picture could open half again too large, cut off at the Body's edges: its
  scene was asked for a second time before the first was placed (the video's element let
  go, or a Choice picked), and that ask kept the video's view. It now opens home, fitted.
  The fix adds a few bytes to every Canvas: the Default template to first view crosses
  its budget by 50 bytes, raised to 101.05 kB.

## [4.8.2] - 2026-11-09

### Changed

- **The expanded viewer controls sit on the Canvas's own ground.** Opened, the tray of
  zoom, rotation, reset and full screen was a translucent black; it is now the Canvas's
  background, `--clover-canvas-background` over the page's `secondary` color, made
  translucent, and blurred far less. It follows a background a page sets, with nothing to
  change.

## [4.8.1] - 2026-11-09

### Fixed

- **A closed section's list no longer scrolls the Panel.** While a recording played, a
  closed Transcript following its cues scrolled the Panel to its top at each new cue,
  taking the open section (About, say) with it. A list in a closed section or a hidden
  tab now leaves the Panel alone; the Transcript, Annotations and Search follow only while
  shown, in every Panel.
- **A Transcript opens at the current cue.** Opened again, or its tab chosen, while a
  recording is at a cue, the Transcript shows that cue at the top at once, under its
  search field, rather than catching up at the next cue.
- **A cue followed or found lands clear of the Transcript's search field.** The playing
  cue and a match stepped to once scrolled to just under the stuck headings, where the
  held search field could cover their first line.

## [4.8.0] - 2026-11-08

### Added

- **The Canvas's map shows its georeferenced images.** The box the Map control opens lays
  each georeferenced Canvas in view over the map, by its Georeference Extension
  annotation, and a Canvas with one gets the Map control even without a `navPlace`.
- **`Label`'s `keep` (`keep` on `<clover-label>`)** keeps its place while there is no
  label, as the next Manifest loads: the element stays, holding a non-breaking space
  hidden from assistive technology. The Default template's title uses it, so its header
  no longer jumps as a Collection's members are stepped through.
- **A place's picture over its name on a map.** Pointed at, pressed or chosen from the
  list, a place shows its Manifest's, Canvas's or Collection member's picture over its
  name, as the seek bar shows a chapter's: its own `thumbnail`, else its first image,
  asked of its image service only as its `info.json` allows. A place's feature carries
  where it comes from as `properties.thumbnail`. A member not yet loaded shows its
  entry's `thumbnail` alone.
- **Expand map.** A button beside the box's Close puts the map in the Canvas's place,
  filling the Body, with full screen and the Map control left in the Canvas's controls.
  It becomes Collapse map, which brings the Canvas back as it was, as do Close and
  Escape. Its labels, `mapExpand` and `mapCollapse`, are in every locale.

### Changed

- **Georeferenced images are opaque by default.** `overlayOpacity` (`overlay-opacity`)
  defaults to `1`, from `0.75`. For the earlier look, set it:

  ```jsx
  <Clover.Map overlayOpacity={0.75} />
  ```

- **A map's zoom controls are at its top right**, in every map (the `Map` component, the
  Panel's Map and the Canvas's place box), `xs` apart as the Canvas's controls are (`s`
  before). In the place box, its Expand map button and Close end the same row. The credits'
  ⓘ stays at the lower right.
- **Full screen's glyph is a little bolder**, and its exit's with it, wherever they show
  (the Canvas's controls, the media transport), to hold beside the other controls.
- **In the Default template, the Canvas's popups line up with its controls.** Beside the
  Panel's handle, the information box, the menus and the place box now end where the
  controls do, read from a new custom property, `--clover-canvas-controls-end`.

### Fixed

- **Stepping through a Collection's members keeps the place box's map.** While the next
  member loads, the open box stays, the old place put away, and its map eases to the
  next place rather than being made again. A map given another place eases there
  wherever it is shown, at once where motion is reduced.
- **A map's place no longer flickers under the pointer.** The place named stays while it
  is under the pointer, across a point's larger area to press and across places that
  overlap, and while the same places are handed to the map again; its name goes only
  when no place is. Its popover never takes the pointer, even moved over its place to
  stay inside the map.
- **The Resize panels Tip shows over the Panel.** Pointed at, focused or dragged, the
  split's handle rises over both panes, so its Tip is never under the Panel's headings.
- **The page scrolls over the place box's map**, as it does over the Canvas, rather than
  stopping at it.

## [4.7.0] - 2026-11-08

### Added

- **`@nulib/clover/base.css` and `@nulib/clover/spacing.css`, for a look of your own.**
  `base.css` is the structure of every part and template: what shows and what is hidden,
  where each box sits and what lies over what (position, z-index), how a region lays out
  its parts (flex, grid), how large a box or a target is, and the cursor over what can be
  pressed or dragged, with the scale's custom properties, and nothing of Clover's look. `spacing.css` is every margin, padding and
  gap. In React, import them in place of `styles.css` and `templates.css`, `base.css`
  first, then your own CSS:

  ```js
  import "@nulib/clover/base.css";
  import "@nulib/clover/spacing.css"; // or a spacing of your own
  import "./my-look.css";
  ```

  With the web components, link them before the elements' script. The elements find
  `base.css` on the page and bring none of Clover's styles, only their own display rules:

  ```html
  <link
    rel="stylesheet"
    href="https://cdn.jsdelivr.net/npm/@nulib/clover/dist/base.css"
  />
  <link
    rel="stylesheet"
    href="https://cdn.jsdelivr.net/npm/@nulib/clover/dist/spacing.css"
  />
  <script src="https://cdn.jsdelivr.net/npm/@nulib/clover/dist/web-components/index.umd.js"></script>
  ```

  Both are derived from the same stylesheets as `styles.css` by the build, and in the
  same `@layer clover`. `styles.css` and `templates.css` are unchanged.
  - On their own they still draw a layout that works: what lies over other content (a
    control's name, a menu, a sticky heading, the panel over a narrow page) has a
    surface in the page's own colors (`Canvas`, `CanvasText`); a control Clover draws in
    its own way (a language's code, the eye that hides a set) stays the browser's radio
    or checkbox; an `auto` margin, or one that keeps room for a control, is kept; Items'
    zero margins are kept, so a figure has none of the browser's 40px each side; a
    hotspot over the picture stays see-through, never the browser's gray button; and a
    split's handle, the bar between the panes that a press drags to resize the panel,
    shows from top to bottom in the text's own color.
  - On a page with `base.css`, a recording, a Scene, a map and a vertical slider bring
    none of Clover's styles as their code loads: `base.css` holds their structure.
    MapLibre's own stylesheet still comes. The check costs a page that loads one of those
    sheets 15 to 49 B gzip, so two budgets rise by 50 B: a Timeline's first view
    (`timelineFirstViewGzip`, 55.5 kB) and Document's (`documentTemplateFirstViewGzip`,
    96.25 kB). New budgets hold the tiers: `base.css` 13.35 kB, `spacing.css` 3.85 kB.
  - The elements read `base.css`'s mark once, as their first sheet would go in. It costs
    every page with an element 56 to 75 B gzip (the entry 60 B, within its budget), so
    the elements' page budgets rise by 50 B, Gallery's and a layout of containers' by
    100 B: `webComponentsGzip` 132.75 kB, `labelPageGzip` 37.3 kB, `composedPageGzip`
    109.45 kB, `layoutPageGzip` 128.2 kB, `canvasElementGzip` 96.05 kB,
    `documentElementGzip` 139.9 kB, `galleryElementGzip` 136.3 kB, `viewerEntryGzip`
    112.2 kB.

### Fixed

- **`--clover-color-secondary-muted` is one gray everywhere.** Where a page sets none,
  a row under the pointer (an annotation, a Range in Contents, a Transcript's cue, a
  Search hit, a place under the Map), a set's annotations while the eye that hides them
  is pointed at or focused, and the ground behind Items' pictures are `#e6e8eb`, as
  every other fill and hairline in that color is. Before, those three were `#f1f1f1`.
- **Escape puts away a popover, and nothing more.** While a control's popover shows,
  Escape hides it and stops there, so a menu, the image controls' tray, the caption box,
  a floating Panel or the Lightbox around the control stays open for the next Escape
  (WCAG 1.4.13). A menu the control itself opened still closes first. Before, the same
  Escape closed the popup around it too and moved focus.
- **One Escape closes one thing everywhere.** The place box, the Canvas's menus (Choice,
  annotations, chapters, languages, About's downloads, a pager's count), a recording's
  captions menu, `CollectionSelect` and Items' full titles leave alone an Escape something
  inside them took. Before, the place box closed on the Escape that put away a place's
  name.
- **A Contents entry's toggle names itself in a popover**, "Sections", as every control
  that shows an icon alone does. Its string, `contentsSectionsTip`, is in every shipped
  language.
- **Popovers keep their pause under the pointer where reduced motion is asked for.**
  Before, reduced motion dropped the pause with the fade, so passing over a row showed
  every name in it.
  - Together these four cost a page 46 to 132 B gzip, so 21 budgets rise by 50 to 150 B:
    the Default template to first view to 100.35 kB (`defaultTemplateFirstViewGzip`),
    Document's to 96.3 kB, a `<clover-viewer>` to 132.9 kB (`webComponentsGzip`) and a
    Canvas's first JS to 44.2 kB (`canvasInitialGzip`); `build/size-budget.json` has the
    rest.

## [4.6.1] - 2026-11-06

### Changed

- **Nothing of the last resource, or the last Canvas, shows while the next loads.** The
  moment a `Root`'s `iiifContent` changes, or another of a Collection's members, a
  content state's target or another Canvas is chosen, the last one is put away, before
  the next is asked for: its title, thumbnails and Panel sections, and the Canvas's
  pictures and placeholder still. The Body shows its background and the loading mark
  until the next arrives. Before, the last one stayed up until the next was in. A
  `Canvas`, `Scene` or `Items` given its own `iiifContent` does the same.
  - While the next Manifest loads, `useManifest()` and the store's `manifest` are
    `null`, and the store's new `opening` holds the id it was asked by.
  - A Collection's members (Items, `CollectionSelect`, the Panel's Collection, the
    Map's places) keep the member chosen marked while it loads, and one that fails to
    load stays chosen, so Enter asks again. The Canvas stays in place, empty, so focus
    on it stays.
  - A Choice picked, or an animation's frame, is the same Canvas: the last picture
    stays up until the next is in, as before.
  - A page turn no longer swaps a whole view (4.6.0): a view of several pages goes up a
    page at a time, as it does on an empty Body.
  - A recording's player keeps its artwork as it turns from its placeholder to its
    accompanying Canvas, but not into the next recording.

## [4.6.0] - 2026-11-06

### Changed

- **The Canvas sharpens sooner.** Five changes to how it asks an image server for
  tiles:
  - From a server that cuts any region at any size (Image API level 1 or 2), it asks
    for tiles of at least 1024 px: several of the server's listed tiles in one request,
    a whole number of them on the server's own grid, and its own tiles cut at 1024 px
    where the server lists none (512 px before). A server answers a 1024 px tile in
    about a 256 px tile's time, so a view of Northwestern's 256 px tiles is nine
    requests where it was a hundred.
  - Up to 16 requests at once, where it was 6. A server on HTTP/1.1 still gets six at a
    time from the browser.
  - While a view's sharp tiles load, the level two steps coarser comes first, under the
    ones still missing, and a new page's tiles are asked for as soon as its `info.json`
    is read, beside its smallest size rather than after it.
  - In a `Root`, once a view is drawn and every tile it wants is in, the next view is
    read ahead: each of its images' `info.json`, and the smallest and middle sizes it
    lists, so turning the page draws at once. Never behind a placeholder not yet opened,
    nor for a recording.
  - A view of several pages (a continuous Manifest's) goes up a page at a time on an
    empty Body, each as soon as its own smallest size is in, rather than all at once
    when the last is; its pages are prepared six at a time, in order, so each one's
    smallest size follows its own `info.json`. A page turn still swaps a whole view.

  On Northwestern's image server, uncached, a page looked finished in 1.1 s, from 7.5 s,
  and the next page in 0.9 s, from 5.5 s. Read ahead, a page turn's first picture came in
  0.02 s, from 0.68 s, and the 31 pages of a continuous catalog showed their first in
  0.6 s, from 3.9 s. Nothing to change in your code. A zoomed view may download up to
  half again as many bytes, for the tiles at its edges; a page read ahead and never
  turned to has cost three requests, about 17 kB; a CDN that holds a server's listed
  tiles is asked for other URLs; and a server that limits how many requests one visitor
  makes at once will see up to 16. A level 0 server still gets only its own tiles, and
  no tile passes a server's `maxWidth`, `maxHeight` or `maxArea`.

- **Budgets.** Measured from 4.5.9, a Canvas to first view adds about 1.6 kB gzip (the
  tile scheduling, reading the next view ahead and opening a view a page at a time about
  1.2 kB, the loading mark's one pass about 0.4 kB), and the Default and Document
  templates to first view about 1.7 kB; letting a refusal's body go (below) adds 30 to 60
  bytes to every entry, and loading a vertical slider's styles apart 0.16 kB to Items.
  `styles.css` is 81 bytes lighter, as those styles left it, and `styles/core.css`, which
  holds the loading mark's, 0.18 kB heavier. The budgets they crossed are raised to the
  next 50 bytes: Canvas initial JS to 44.05 kB from 42.45 kB, Canvas to first view to
  50.7 kB from 49.15 kB, Default and Document to first view to 100.05 kB and 96 kB from
  98.35 kB and 94.3 kB, `styles/core.css` to 9.1 kB from 8.9 kB, Timeline's, Scene's and
  the Gallery's by 400 to 700 bytes, and the elements' by about 1.9 kB.
- **Text and print on the Canvas are crisper.** Each tile is drawn from its full level
  half a step more, where it had leaned toward the softer one beneath: a page's type at
  home now looks as sharp as OpenSeadragon or Atlas draw it. Nothing to change.
- **The loading mark makes one pass.** Where it ran across over and over, it now draws
  61.8% of the way, then 61.8% of what is left, and so on, each step a golden ratio
  slower, and once nothing loads it runs to the end and fades. Every mark in one Body
  (the Root's Manifest, a part's code, the Canvas's tiles) goes on with the same pass,
  as does a Viewer's Body drawn afresh for another resource. A load quick enough never
  shows it, as before; where less motion is asked for, the pass is half the pace and
  fades without running to the end. Nothing to change; `.clover-loading` keeps its
  name, and its line is still the accent.
- **A vertical slider's styles load on their own.** Items' `orientation="vertical"`
  slider, which the Default template draws for a Manifest read down the page, takes its
  rules from `styles/items-vertical.css`, no longer in `styles.css` or
  `styles/items.css`: they are adopted as the slider first draws, as a recording's, a
  Scene's and a map's are, so a page without one loads none of them. Until they are in,
  the slider draws nothing rather than a row; where they cannot load, it is a row. A page
  that draws a vertical slider on the server imports
  `@nulib/clover/styles/items-vertical.css`, so its first paint is styled; otherwise,
  nothing to change.

### Removed

- **An animation's Repeat button.** An image sequence played as an animation (the
  Cookbook's multimedia recipe) no longer offers Repeat: it loops where its Manifest or
  Canvas has the `repeat` behavior, as it started before, and otherwise stops at its end.
  Its button (`data-button="repeat"`) is gone, and the `frameRepeat` string from every
  locale.

### Fixed

- **A refused request no longer stays open.** When a server answers a tile, an
  `info.json`, a Manifest, a caption file, a model or a download with an error (a
  restricted image's tiles answer 403), Clover lets the answer's body go at once. Before,
  the browser held each such request open until it was collected, and over HTTP/1.1 a
  long error page could keep one of the six connections a page has to that server.

## [4.5.9] - 2026-11-06

### Fixed

- **A Transcript says when it cannot read its file.** When a caption or plain-text
  transcript file fails to load (a server that refuses it, or sends it without CORS),
  the Transcript shows "This could not be loaded." and the browser's reason, as a Body
  does, in an alert. Before, it showed an empty box. Nothing to change.

## [4.5.8] - 2026-11-06

### Added

- **A Manifest read down the page in the Default template.** Where its `viewingDirection`
  is `top-to-bottom` or `bottom-to-top` (Cookbook 0010's diary), the thumbnails stand in a
  column at the Body's start, as tall as the Body, and the view's titles and position go
  under the Body. The column comes first in focus order, as it is on screen. Body and
  strip share a box, `.clover-template-default-views`, laid out as a grid only then.
- **A vertical slider read bottom to top.** Items' `orientation="vertical"` over a
  `bottom-to-top` Manifest or Collection runs up from its foot: its first item at the
  bottom, Next at the top, and the up arrow key stepping forward (`data-upward`).

### Changed

- **A vertical slider's arrows have room of their own.** Each sits at the column's top or
  foot, and the column scrolls between them, `m` clear of each, so an arrow never lies
  over a picture or its label.
- **Budgets.** The column's styles add about 0.18 kB gzip to `styles.css`, which every
  template loads, and Items' upward column 0.1 kB: the Default template to first view is
  98.3 kB, from 98.0 kB. Fourteen budgets crossed are raised to the next 50 bytes.

## [4.5.7] - 2026-11-06

### Fixed

- **The page scrolls on past a vertical slider's end.** Items' slider with
  `orientation="vertical"`, scrolled to its foot or its top, hands the next wheel or
  swipe to the page, as the Panel does since 4.5.4. Before, the wheel stopped there. A
  slider across keeps a sideways wheel at its ends, as before.

## [4.5.6] - 2026-11-06

### Changed

- **An annotation leads somewhere only by a `SpecificResource` body's `source`.** That
  holds for a `linking` annotation (Cookbook 0022) and a `tagging` or `identifying` one
  (0258), in the Annotations list and on the Canvas. A body that is a resource itself,
  with an `id` of its own, is no longer followed: 0139's GeoJSON Feature, whose `id`
  only identifies it, showed a link to an address that answers 404. To keep a link,
  give it as `{ "type": "SpecificResource", "source": "https://…" }`.
- **The Annotations list's link reads "Open"**, in every language Clover ships (it read
  "Open the link"). A page on the web, which opens in a tab of its own, has an external
  link glyph after the word (`a.clover-annotations-link svg`, sized `0.875em`); a Canvas
  or Manifest, which opens in the viewer, has none.

## [4.5.5] - 2026-11-06

### Added

- **An annotation on its own opens as a content state does.** Give `iiifContent` any
  Annotation, whatever its motivation, and Clover opens what it targets, at its region
  (`xywh=`), its time (`t=`) or both, and shows its body there as a note, picked: text,
  an image, or a link. Its target may be a Canvas (with the Manifest it is `partOf`), a
  Manifest, a Collection, a Range (its first Canvas) or a IIIF Image service. An
  `SvgSelector`'s shape frames its box. Presentation 2 annotations (`oa:Annotation`, as
  Mirador 2 wrote them, `within` their Manifest) are read too. Before, only an annotation
  with the `contentState` motivation opened; any other was refused ("Cannot show a
  Annotation").
- **A content state may target a Range or an image service.** A Range opens at its first
  Canvas, and an image service at its image, framed on the region the state names.

## [4.5.4] - 2026-11-05

### Fixed

- **The page scrolls on past the information panel's end.** Once the Panel, docked or
  floating over the Body, is scrolled to its foot or its top, the next wheel or swipe
  over it scrolls the page, in every section (About, Contents, Search, Annotations, the
  Transcript and the rest); so do Document's page thumbnails. Before, the wheel stopped
  there, and the page would not move until the pointer left them.
- **Budgets.** The stylesheets shrink by up to 12 bytes gzip. The elements' bundles grow
  by up to 49 bytes, since their chunks are named by their contents and the CSS changed
  the names they import, and four of their budgets are raised to the next 50 bytes: a
  `<clover-viewer>` to 130.35 kB from 130.3 kB, in Document to 137.45 kB and in the
  Gallery to 133.85 kB, and a layout of containers to 125.9 kB.

## [4.5.3] - 2026-11-05

### Changed

- **Captions start in the visitor's language.** A recording with caption files in
  several languages (Cookbook 0074) starts its captions, and the Transcript, on the file
  in the visitor's language, by the rule IIIF text is read by: the Root's `language`
  where it has one, else the browser's languages, then Clover's interface language, then
  the page's, else the first file, as before. A painted `Choice` whose items give their
  `language` (a page or a recording in two languages) starts on the visitor's the same
  way. Before, both started on the first, whatever the visitor read.
- **A still page's OCR is reachable without a search.** Line-by-line OCR on an image
  (`supplementing` text on regions, as Cookbook 0068's newspaper has) still starts hidden
  from the picture and out of the Annotations list. Where the Manifest has no Content
  Search service, the Canvas's annotations menu now lists it, with its page's show
  toggle, so it can be read line by line and drawn; before, nothing reached it.
  A Manifest with a search keeps it for the search, as before. A `Canvas` used alone,
  which has no search, offers its own OCR the same way; a page that wants it left out
  passes those AnnotationPages' ids as `unlistedPages`.
- **Budgets.** Nothing new loads: the annotations menu was already loaded on demand,
  only a Root's Canvas reads whether there is a search (a Canvas alone never loads the
  search reader), and the language rule captions and Choices start by moved into
  `i18n/languages`, which those parts already load, apart from the IIIF value reader.
  Together they add 40 to 240 bytes gzip where a Canvas or a recording draws, and the
  budgets they crossed are raised to the next 50 bytes: Timeline to first view to
  54.65 kB from 54.4 kB, the most; Canvas to first view to 49.15 kB; Default and
  Document to first view to 98.0 kB and 94.05 kB; and ten others by 50 to 100 bytes.

## [4.5.2] - 2026-11-05

### Added

- **Italian.** Clover's interface language (its control labels, section titles and
  announcements) can be Italian (`it`), loaded the first time Clover is to speak it. A
  visitor in `it-IT` or `it-CH` gets it, and choosing `IT` in About's toggle for a
  resource in Italian, as Cookbook 0074's film is, turns the interface Italian too. Its
  strings await a native speaker's review.
- **Budgets.** Italian's loader adds 17 bytes gzip to the translator (`initCloverI18n`,
  with English), whose budget is raised to 3.6 kB from 3.55 kB.

## [4.5.1] - 2026-11-05

### Fixed

- **A language chosen in About goes with its Root.** A page that mounts a new `Root` (or
  Viewer) for each resource, with a React `key`, no longer keeps the interface language
  the old one's About toggle moved: the next resource opens in the visitor's language,
  and its toggle offers only its own languages and the site's. An interface language
  chosen for itself, one only the site offers, still stays for the page.

## [4.5.0] - 2026-11-05

### Added

- **A vertical slider.** `Items` takes `orientation="vertical"` (`orientation` on
  `<clover-items>`): the slider runs down a column that fills the height of what holds it,
  as a filmstrip beside the Body, its pictures as wide as the column, Up and Down its arrow
  keys. Give the container a height, as a grid or a `SplitPane` does:

  ```jsx
  <Clover.Root
    iiifContent={url}
    style={{ display: "grid", gridTemplateColumns: "8rem 1fr", height: 480 }}
  >
    <Clover.Items orientation="vertical" />
    <Clover.Body />
  </Clover.Root>
  ```

- **`--clover-items-inset`**, room at a slider's ends (default `0`), so its first and last
  items rest clear of its arrows.
- **Budgets.** The vertical slider's styles and keys add about 0.2 kB gzip to each
  template and 0.45 kB to each template's first view and the element pages; the budgets it
  crossed are raised to fit: the Default template to first view is 97.9 kB, from 97.4 kB.
- **Japanese and Chinese.** Clover's interface language (its control labels, section
  titles and announcements) can be Japanese (`ja`), Simplified Chinese (`zh-Hans`) and
  Traditional Chinese (`zh-Hant`), each loaded the first time Clover is to speak it. A
  visitor in `zh-TW` or `zh-HK` gets Traditional Chinese; one in `zh`, `zh-CN` or
  `zh-SG`, Simplified. Their strings await a native speaker's review.
- **One choice of languages, after a globe.** Every choice of languages is one construct
  (`LanguageChoice`): a globe, then the codes, folded into the globe, the code in use and
  a caret, which opens a menu of them, as soon as the codes would reach About's title
  (elsewhere, past five). About's offers the languages the resource describes itself in,
  then, where the visitor's language differs from your site's, the interface languages
  the resource has none of, each once. Choosing a language the resource has shows it in
  that language and speaks it too where Clover has strings for it (`ES` turns the
  interface Spanish); one only your site offers changes the interface alone. A language
  chosen for a resource goes when another opens. An annotation set or a Transcript whose
  languages About's toggle does not offer offers its own, for itself alone; a Transcript
  with a plain-text transcript among its files keeps its own choice of files, without the
  globe. `interfaceLanguages` on `Panel`, `About` and the Default, Document and Gallery
  templates (`interface-languages` on `<clover-panel>`, `<clover-about>` and
  `<clover-viewer>`) leaves the interface languages out with `false`. Its new classes
  are `clover-languages-glyph`, `clover-languages-folded`, `clover-languages-button`,
  `clover-languages-code`, `clover-languages-caret`, `clover-languages-menu` and
  `clover-languages-option`.
- **The open section's chevron** is the accent at half strength, as its button is
  disabled.
- **`initCloverI18n({ languages })`.** The languages your site offers, most preferred
  first; `lng` is one of them. `cloverI18n.chooseInterfaceLanguage(tag)` speaks one
  whatever the visitor's (none goes back to theirs), and
  `cloverI18n.interfaceLanguages()` gives the languages offered and the one in use.
- The Canvas's `options` take `upscale`: `upscale: false` keeps an image's home view at
  `maxZoomPixelRatio` at most, centred, instead of enlarging it to fill the box. Default
  `true`. The size budgets rise for it: by 100 B the Canvas's initial JS and first view and
  the Viewer entry; by 50 B the Default and Document templates and their first views, the
  `<clover-viewer>`, composed, layout, Canvas, Document and Gallery element pages.
- **An image service as the content.** `iiifContent` (`iiif-content`) on a `Root`, the
  Viewer or a `Canvas` may be a IIIF Image service, Image API 2 or 3: its base URI, its
  `info.json` or the `info.json` itself. Clover shows it as the one image it is, in the
  Body's Canvas, with no title: a Manifest of one Canvas the image's size, with no label,
  whose id is the service's. The rights its `info.json` gives (`rights`, or Image 2's
  `license` and `attribution`) are kept, and About is offered only for them, so the
  Default template shows the image alone. A base URI that does not redirect to its
  `info.json` is tried again with `/info.json` after it.

  ```jsx
  <Viewer iiifContent="https://ndeiiif.adlibhosting.com/iiif/3/Q1852477.648" />
  ```

### Changed

- **The visitor's language first.** Clover's interface language is the visitor's, from
  the browser, where Clover has strings for it, and your site's only otherwise: the
  languages you configure and the page's `<html lang>`, else English. A resource's text
  is read in the visitor's language, then the interface language, then your site's, else
  each value's first. A Root's `language` still sets the language a resource starts in.
- **A language chosen moves both.** A language chosen in About's toggle sets the values
  and, where Clover has strings for it, the interface; an interface language chosen leads
  the values of a Root given no `language` of its own.
- **A language's script.** A tag tries its language in its script before its base
  language, so `zh-TW` reads strings given for `zh-Hant`, and `zh-CN` those for
  `zh-Hans`, in the strings Clover ships and those a page gives `initCloverI18n`. A resource's text
  likewise: a visitor of `zh-SG` reads a `zh-CN` value, never a `zh-Hant` one, where both
  are there (`@iiif/helpers` would give the first).
- **`fallbackLng`** is read right after the language Clover speaks, before your site's
  other languages.
- **Budgets.** Every page's translator and language rules grow by about 0.3 kB gzip
  (the visitor's languages first, the script step, the interface's choices, three more
  locale loaders; the locales themselves load only where they are spoken), and About's
  heading by its toggle's glue, whose row and menu load only where there is a choice. The budgets they crossed are raised to their measured sizes: Canvas alone to
  first view is 49.0 kB, from 48.3 kB, and the Default template 97.4 kB, from 95.8 kB.

### Fixed

- **A search stays on the current Canvas.** Results that arrive go to the first hit on the
  Canvas shown, where it has any, and only otherwise to the first of all. A content state
  opened with a `searchQuery` (a site's search result linking to one page) stayed on that
  page in 3.x; in 4.x it jumped to the answer's first hit, usually on the first Canvas.

## [4.4.2] - 2026-11-05

### Fixed

An accessibility audit of the whole package (WCAG 2.2 AA, 2026-11-05). What it fixed; what it
left to decide is in the repository's `ACCESSIBILITY.md`.

- **Targets of 24px on any page.** Every small control (Annotations' hide toggle and language
  codes, Search's and the Transcript's Clear and small submit, About's Download, Contents'
  toggles, the seek bar and its annotation points, the menus' rows) keeps 24px on a page
  whose root size is under 16px.
- **Names.** The pager's count button (a Collection's members, a content state's targets)
  is heard as "Item 1 of 2", as `Position` reads it; a place box over the Canvas with no
  label is named "Map"; the transport's current time and duration carry their names as
  hidden text; its volume slider reads as a share, "50%"; a search field's landmark is
  named by its label; a grid of Items claims no orientation.
- **Links.** Download's links and Items' "View all" are underlined under any page's reset.
- **Focus kept.** A transport control that goes with the next recording (Fill, the
  annotations' points) hands focus to Play, as Captions and Chapters did. A Panel section
  that goes with focus in it (the Transcript's, as the view changes) hands focus to the open
  section. A Canvas menu closes as focus moves on into the viewport, so a hotspot Tab
  reaches under it is never hidden. While the information panel floats over the page, in
  every template, the page's pane is inert, so Tab never reaches a control under it.
- **Keys.** The Canvas's shortcuts (zoom, rotate, reset, play, mute, skip) work from a
  focused hotspot, as its description promises. Looking through the annotations menu with
  the arrow keys only goes to a timed annotation's start, as the chapters menu does; Enter,
  Space or a press plays. Escape in a caption, or on a tip, is left to a popup inside that
  took it first.
- **Map.** A two-finger twist or Shift+arrows no longer turns it, with no way back to north.
  Its zoom buttons show focus in forced colors. Escape puts a place's name away only from
  the map (focus in it, or the pointer over it), before the page's own handlers, and the
  name stays away until the pointer leaves the place.
- **Language.** A render error in a part says "This could not be loaded." in Clover's
  language, the browser's message marked English, as a Body's own error does (its headline
  was English, "Something went wrong"). A `@none` value carries no `lang`. Ottoman Turkish,
  Dari, the Arabic dialects, N'Ko, Rohingya, Judeo-Arabic and the other right-to-left tags
  a catalog meets take `dir="rtl"`.
- **Web components.** `<clover-root high-contrast>`, and `prefers-contrast: more` on a page
  of elements composed in a `<clover-root>`, now write `data-high-contrast`, so the parts
  inside take the higher-contrast mode as they do in React. (`<clover-viewer>` and the
  standalone elements were unaffected.)
- **Forced colors.** The chosen tab's line in a Panel is `Highlight`.
- **Motion.** Items' list, grid and masonry scroll the selection into view without easing
  where the reader asks for less motion.
- The size budgets rise for these, by 0.1 to 0.4 kB each: a Viewer in Default loads 0.3 kB
  more to first view (95.8 kB), in Document 0.2 kB and in Gallery 0.1 kB more; a Canvas,
  Timeline or Scene alone 0.1 kB more, a Map 0.2 kB; `styles.css` is 19 bytes larger. As
  web components, a page loads 0.2 to 0.4 kB more.

## [4.4.1] - 2026-11-04

### Fixed

- **Document: no second picture around a video.** The active page's still is hidden
  once its video shows a frame, so a placeholderCanvas of another shape (a 4:3 still
  under a 16:9 video, say) no longer shows above and below the video as it plays.

## [4.4.0] - 2026-11-04

### Added

- `useAnnotationPages`, and `annotationPages()` on a `<clover-root>`'s `clover`, name the hook
  for what it reads: each AnnotationPage, with its annotations. `useAnnotationSets` and
  `annotationSets()` remain, the same.
- `Items` takes `labels`: `labels={false}` (`labels="false"` on `<clover-items>`) shows the
  pictures alone, each label hidden from sight but kept as its item's name for assistive
  technology.
- **Template helpers.** `@nulib/clover/templates` exports what the templates share, so a
  copy of one imports them from there: the information panel (`usePanelPane`,
  `PanelPane`), panes and drawers (`useDrawer`, `useWideEnough`,
  `useFollowFocus`, `preloadDrag`, `BESIDE_REM`, `PAGE_MIN`, `PANEL_MIN`), and the
  Gallery's lightbox (`preloadLightbox`, `useGivenAnnotations`, beside `Lightbox`). Each
  is on the docs' new Helpers page.
- **A Panel on the start side.** `usePanelPane` takes `side`, `"end"` (the default, as
  every template has it) or `"start"`: place `PanelPane` before the main `SplitPane`, and
  over the Body the Panel slides in from the start. `PanelToggle` (and
  `<clover-panel-toggle>`) takes the same `side`: among the Body's controls it keeps the
  start's top corner, and its glyph draws the panel on that side.
- **`usePanelPane` loads the Panel itself.** Given no `panel`, it loads the Panel's code
  at once where the Panel starts open, and as its PanelToggle is pointed at, focused or
  pressed where it starts closed, as Document's and the Lightbox's do. Give
  `panel: Clover.Panel` to draw it at once, on the server too, as Default does.
- **The Lightbox's `caption` and `placeholder`.** `caption={false}` leaves out the
  Canvas's label under its Body; `placeholder` is its Body's, so `false` opens the Canvas
  itself rather than its `placeholderContainer`.
- **A Map's `zoom`.** How close the Map (and `<clover-map>`'s `zoom`) frames its places:
  a lone point at that zoom, several no closer. A point still opens at 8 by default;
  15 shows its streets.
- The size budgets rise for these: a Viewer in Default loads 0.3 kB more to first view
  (95.5 kB), in Document or Gallery 0.2 kB more, and `styles.css` is 0.1 kB larger. As
  web components, a page loads 0.3 kB more.

## [4.3.1] - 2026-11-04

### Added

- **Annotations on the seek bar.** Each annotation on a recording's time, a video's or a
  Timeline's, is a point over the seek bar where it starts, drawn as an image's point is,
  with a faint stem down to the bar; the bar's thumb passes in front of them. Pointed at
  or focused, its popover shows its time and words; pressed, it plays from there, as
  picking it from the Annotations menu does. Annotations whose points would overlap share
  one, whose popover steps through them ("2 / 7", Previous and Next), each step picking
  the next. The points are one Tab stop, before the seek bar, and the arrow keys, Home and
  End move among them; Tab from a point reaches its popover's steps, Up and Down scroll a
  long one's words, and Escape puts its popover away. They are in a new
  `.clover-canvas-transport-marks`, each a `.clover-canvas-transport-mark`.

### Changed

- **A short Timeline plays as a mini player.** Under 24rem tall, a recording's artwork
  moves to the start, as tall as the player (12rem at most), with its title, captions,
  seek bar and controls beside it; on a narrow one, a small artwork sits beside the title,
  with the rest under them. A caption has a row of its own over the seek bar, and where
  room runs out it pushes the title up and out of view, never covering the seek bar; once
  the artwork is under 12rem, a caption takes the title's place while it shows, a step
  smaller on the type scale. A Timeline is now never shorter than that layout needs with a
  caption showing, about 12.3rem with annotations (11.3rem without), a little more where
  its controls take two rows. The player's cues sit in a new `.clover-canvas-player-cues`.
- **A Timeline shows its annotations on the seek bar alone.** They no longer show along
  the top of the player; `.clover-canvas-player-notes` is gone.
- **A Timeline's ground takes more of its artwork's color.** It is the artwork, more
  saturated, under still glows and shade, multiplied by a dark gray rather than washed
  with one, so it keeps its hues while every word and control on it holds its contrast.
  The black scrim under its transport is now a light shade.
- **The Chapters menu reads as Contents does.** Each chapter's start is in a column of
  its own, its title wrapping beside it; the one playing is tinted and bold, and the row
  shows focus in place of a radio.
- **Chapter titles take the bar's room.** The chapter's title beside the time fills the
  room up to the controls at the end, no longer 16rem at most, and is cut short only
  where it would wrap.

### Size

- The size budgets rise for the short Timeline, its ground, the seek bar's points and
  the Chapters menu: a Timeline alone to its first view by 1.55 kB gzip, the templates
  by up to 150 B to their first views (Default to 95.25 kB), the stylesheets by 100 B, and
  the web components' pages by up to 250 B. The points' code loads only for a
  recording with annotations, and their styles with the transport.

### Fixed

- **Captions show again on a stream, and on a second view.** Since 4.3.0 a Manifest's
  captions could show nothing: hls.js emptied their track as it attached to an HLS
  recording, and a caption file already loaded (by the Transcript, or a view drawn
  before) reached its track before the track was ready, which emptied it.

## [4.3.0] - 2026-11-03

### Added

- **`Clover.Map`.** `Map` and its helpers (`navPlaceOf`, `hasMapData` and the rest) are
  exported from `@nulib/clover` too, so a layout writes `<Clover.Map />` as it writes
  every other part. `@nulib/clover/map` exports them as before. A page that draws no map
  ships none of it.

- **Stylesheets a part at a time.** A page of parts can import
  `@nulib/clover/styles/core.css` first, then the sheet of each other part it draws, or
  that one draws inside it (`styles/items.css`, `styles/panel.css` and the rest; Styling
  lists them, and the parts drawn inside another), in place of `styles.css`. A page of
  images with `Root`, `Status`, `Body`, `Position` and `Items` loads about 10.6 kB of
  styles, gzipped, instead of 14.8 kB. The size budgets for a `<clover-viewer>`, the four
  parts and a viewer in Document rise by 50 B gzip for it.

  ```jsx
  import "@nulib/clover/styles/core.css";
  import "@nulib/clover/styles/items.css";
  ```

- **Canvas motion options.** `options.animationDuration` eases each zoom, glide and
  return home over that many seconds on a fixed-length spring, with
  `options.springStiffness` (default `6.5`) setting how much of the movement comes early.
  `options.constrainDuringPan: false` lets a drag carry the image past its edge, to spring
  back on release. `options.gestures` takes `flickEnabled` (`false` eases a mouse or pen
  drag instead of tracking it 1:1, with no glide after), `flickMinSpeed` (`200` px/s) and
  `flickMomentum` (`0.25` s). None changes anything unless set: without
  `animationDuration` the camera eases by `animationTime` as before. The Canvas page's
  Interaction section lists every option for how it moves and answers. The size budgets
  for a Canvas, the templates and the elements rise by 250 to 350 B gzip for it.

  ```jsx
  // Close to Clover 3's Image, on OpenSeadragon's defaults.
  <Clover.Canvas
    options={{
      animationDuration: 1.2,
      constrainDuringPan: false,
      gestures: { flickEnabled: false, flickMinSpeed: 120 },
    }}
  />
  ```

- **`canvasOptions` on the Default, Document and Gallery templates** (and on
  `<clover-viewer>` as a property), handed to the Body's Canvas as its `options`, the
  Gallery's in its lightbox. The Viewer passes it through:
  `<Viewer iiifContent={url} canvasOptions={{ animationDuration: 1.2 }} />`.

### Changed

- **A recording's, a Scene's and a map's styles load with their code.** `styles.css` no
  longer holds them: the document adopts each as the code that draws it loads, so a page
  imports nothing more, and one that shows none of them loads none of it. `styles.css`
  falls from 19.3 to 14.8 kB gzip, and the Viewer to its first view from 99.6 to 95 kB
  (Default), 96 to 91.5 kB (Document) and 56.3 to 51.7 kB (Gallery). Where a server draws
  one of them, `styles/media.css`, `styles/scene.css` or `styles/map.css` gives its first
  paint its styles. The size budgets for a Timeline, Scene or Map alone rise by 1.4 to
  4 kB gzip, as they now hold their styles, and those for the templates by 50 B.

- **MapLibre's stylesheet comes with the map.** A page with a `Map`, or a Viewer's Map
  tab, no longer imports `maplibre-gl/dist/maplibre-gl.css`: where the page has none, it
  loads with MapLibre as a map is first shown, in a layer of its own after Clover's, so
  the page's own rules outrank it. A page that imports it keeps its own and loads nothing
  more. What a map loads with MapLibre grows by the stylesheet, 10.5 kB gzip, on such a
  page, and the size budgets for a Map alone rise by 50 B.

- **Zoom in, zoom out and reset show when they would do nothing.** At the greatest zoom,
  zoom in is `aria-disabled` and dimmed, zoom out at the least, reset at home. They keep
  focus and their popovers. A `controlButtons` replacement is given `aria-disabled: true`
  in its `buttonProps`, and no `onClick`, while its control would do nothing. The size
  budgets for a Canvas, the templates and the elements rise by 150 to 350 B gzip for it.

### Fixed

- **Captions under a strict Content Security Policy.** Clover handed each caption file to
  its video as a `blob:` address, which a policy that keeps `media-src` to its own hosts
  refuses, so the video had no captions. Their cues now go to the video directly, with
  their settings. The size budget for a Timeline alone rises by 350 B gzip for it.
- **The elements' styles under a strict Content Security Policy.** Each `<style>` takes
  the page's nonce where it names one (`<meta property="csp-nonce">`, else its scripts'),
  and where the policy refuses one, the document adopts every sheet instead, in the same
  order. The size budgets for the elements rise by 350 to 550 B gzip for it.
- **The map's glyphs under a strict Content Security Policy.** Zoom in, zoom out and the
  credits' ⓘ are drawn as Clover's own SVG, no longer `data:` images, which `img-src`
  refuses.
- **A map whose worker the page refuses says so**: "The map could not be shown.", and the
  console names `setMapWorkerUrl`, in place of an empty box.
- **Trusted Types.** Where a page requires them, Clover writes IIIF's HTML and reads SVG
  selectors through a policy of its own, `clover`, which a page that lists its policies
  allows by name (`trusted-types clover`). The size budgets for the templates rise by
  50 B gzip for it, and for a Map by 50 to 100 B for its glyphs.

- **A map's controls sit in from its edges in an app,** as the docs show them: zoom in
  and out at its lower left and the credits at its lower right, `--clover-map-controls-inset`
  from the edges. MapLibre's own placing had outranked Clover's.

- **The Gallery's lightbox keeps the keyboard in**, as its `aria-modal` says: Tab past its
  last control comes round to its first, and Shift+Tab the other way. On a window too
  short for it (a page at 400%) it scrolls, rather than crushing its Body to a few
  pixels. Its Status still tells that a member chosen in it is loading, and closing it
  puts focus on the grid's cell of the view now shown, brought into sight.
- **A long hotspot note on a short Body stays inside the Body**, over the controls if it
  must, rather than running off its foot.
- **The image controls' tray:** each control's popover is placed again as the tray
  scrolls it into sight, so its name is never cut at the tray's edge; focus on a view
  control survives its row's first overflow, rather than dropping to the page; and one
  Escape in the tray closes the tray, leaving an open menu for the next.
- **Chapters over a video's still:** the arrow keys only mark a chapter, and Enter or a
  press goes there, opening the video. Looking through the names no longer starts it.
- **Reduced motion:** a fast drag's release no longer jumps the image by the glide's
  length; the view stops where the pointer let go.
- **An image's placeholder toggle**, where it is the image controls' button, is a
  disclosure as that button is (`aria-expanded`, `aria-controls` its tray).
- **A recording's annotations are ringed in a lighter accent**, 3:1 or more on the
  player's dark ground, where the accent itself fell to 1.9:1.
- **Small steps** (Search's, the panel's tabs' and the tray's arrows) stay 24px or more
  on a page set smaller than 16px.
- **Masonry items** no longer lie one over another before the layout's code arrives.
- **A Canvas loads content state's writer only where its page asks for content states**
  (`onContentStateChange`): 0.1 to 0.3 kB gzip less for a Canvas or Timeline that does
  not. The size budgets for the templates and the elements rise by 100 to 600 B gzip for
  these fixes.

## [4.2.0] - 2026-11-03

### Added

- **`Panel`'s `sections`: Clover's own sections, minus the ones you do not want.** A panel
  with no `Tab` children has the sections Clover has data for, all of them; the only way to
  drop one was to hand-build every section as a `Tab`, which gave up the checks that decide
  whether each is worth showing. `sections` names the ones to keep instead, in Clover's own
  order, and each still shows only where the resource has data for it. A resource with none
  of them has no panel: `Panel` draws nothing, as it always has when it has no section, and
  the templates now keep no pane, bar or toggle for it either. `Tab` children still win:
  they are the panel's sections, whole.

  ```jsx
  // About and the Collection left out; Contents, Search, the Transcript and Annotations
  // each shown only where the resource has them.
  <Clover.Panel
    sections={["contents", "search", "transcript", "annotations"]}
  />
  ```

  Leaving `about` out leaves out what its heading holds with it, shown whichever section is
  open: the Download button (`download`) and the languages to read the resource in
  (`languages`). Give the Root a `language`, or place `About` yourself, where a resource
  needs them.

  The templates take it as `panelSections`, so `<Viewer panelSections={[…]} />` and
  `<clover-viewer panel-sections='["contents","search"]'>` reach their panel, and
  `<clover-panel sections='["contents","search"]'>` is the element's own. An attribute
  carries a list as JSON, as `annotations` and `labels` do.

- **`Panel`'s `labels`: a word of your own for a section.** It says what a default
  section's tab or heading says, in place of Clover's own word for it, for this panel alone
  (`initCloverI18n`'s strings are the page's, every
  panel on it). A string is taken to be in the page's language; give it by language tag
  (`{ en: "Chapters", de: "Kapitel" }`) and Clover reads it in the language it speaks, the
  tab carrying that language where it is not the page's (WCAG 3.1.2). The templates take it
  as `panelLabels`.

  ```jsx
  <Clover.Panel
    sections={["contents", "annotations"]}
    labels={{
      contents: "Chapters",
      annotations: { en: "Notes", de: "Anmerkungen" },
    }}
  />
  ```

- **`usePanelSections`.** Which of a `Panel`'s default sections the resource has data for,
  in the panel's order, narrowed to the ones given: for a layout of your own to ask before
  it draws the pane that would hold the panel. It reads the Root as `Panel` does and loads
  no section's code. There is no `panelSections()` on a root to match it: that would put
  the panel's checks on every page that uses any element, and an element layout needs
  none, since a `<clover-panel>` with no section draws nothing where it stands.

- **The size budgets rise with these** (`build/size-budget.json`), by what they cost: 394 B
  gzip on a page with the Default template, 519 B with Document, 42 B on the elements
  entry, and 25 B on the Gallery, whose panel is its lightbox's.

### Fixed

- **A drag through a video scrolls the page.** A Canvas that cannot be moved, a lone
  video or recording, or one held still, took every touch, so a finger dragging through it
  could not scroll the page past it, nor pinch to zoom the page. Its viewport now leaves
  drags and pinches to the page (`touch-action: manipulation`); a tap still plays, pauses
  and shows the controls. A Canvas that can be panned and zoomed keeps every touch, as
  before.
- **A tap on a playing video's hidden Pause shows its controls.** On a phone, once Play
  was tapped, Safari kept the Pause under the finger hovered, so the controls stayed
  drawn (its Tip "Pause (K)" over the time) after they had faded, and the next tap did
  nothing: it took a second to show them and a third to pause. The controls are held by
  a resting pointer only where a pointer hovers (`@media (hover: hover)`), on a Canvas
  and a Scene, so one tap shows them and the next pauses.
- **A transport control's Tip lies over the time.** Each piece of a video's bar is a
  layer of its own, so Play's Tip ran under the time beside it, a row up on a narrow
  Body. The piece pointed at, pressed or holding focus is now raised over the rest.

### Changed

- **A paused video holds all its controls.** The seek bar, the time and every button
  stay while it is paused, before it first plays too, and fade once it plays: 3 seconds
  after Play is tapped, or after a mouse goes still. Only Play stayed before, its Pause
  fading with the rest.
- **The controls wait 3 seconds before fading, for every pointer.** `hideDelay`'s default
  is now 3000 (it was 2000).
- **On a touch screen, the controls fade.** Shown by a tap, they fade after `hideDelay`,
  as a mouse's do, where they stayed until the next tap; a tap on Play,
  Pause or another control, a drag along the seek bar or a pick in the captions menu
  starts the wait again, so a video tapped to play is not left under them, and no timer
  runs while a finger is down. A tap brings them back. Keyboard focus, focus no press
  brought (a screen reader's), an open menu and a paused Play still hold them, a mouse's
  controls are as they were, and `hideDelay: Infinity` keeps them for every pointer. A
  tap on a menu option's label now counts as a press on a control. A control pressed
  just after a tap on the picture (Play at once, within the double tap's window) drops
  that tap's reveal, which landed after the fade began and left the controls up.

## [4.1.0] - 2026-11-02

### Added

- **`onContentStateChange` on Body, Canvas, Timeline and Scene**, as Root and the Viewer
  have it: where each is, as a IIIF content state, as the annotation (`json`) and
  encoded for a URL (`encoded`). Every one, Root's and the Viewer's too, now reports as
  the view changes, at most every 100ms while it moves and always its last place,
  where it waited 300ms after the view settled. A Body reports its Root's view,
  whatever draws it; a Canvas or Timeline its Canvas within its Manifest, and the region
  in view or the media's time, on its own (`iiifContent`, or `canvases` handed to it) or
  in a Root; a Scene the Scene within its Manifest. As web components,
  `clover-content-state-change` on `<clover-body>`, `<clover-canvas>`,
  `<clover-timeline>` and `<clover-scene>`.

- **`collapseControls`, on Canvas, Body and the templates.** When a Canvas's view controls
  (zoom in and out, the two rotations, reset, full screen) collapse behind one button, so
  the controls' one row fits any width and the media has more room: `"auto"`, the
  default, only where the row cannot hold them all; `"always"`, however wide the Body
  is. The Default, Document and Gallery templates hand it to their Body (the
  Gallery's in its lightbox). As web components, `collapse-controls` on `<clover-canvas>`,
  `<clover-body>` and `<clover-viewer>`.

- **The Gallery opens annotations given as the content** (an AnnotationPage of tags across
  Manifests): their page's label heads the grid, a cell for each tag, its region cut from
  its view; choosing one shows its Manifest in the lightbox, framed on the tag, its strip
  stepping through the tags and Back named for their page.

- **The Gallery's `summary`** (`summary` on `<clover-viewer>`): `false` leaves out the
  resource's summary under its title. Shown, it is cut to two lines, with Read more under
  it where it runs longer.

- **`--clover-template-lightbox-top`.** Under a page's own sticky header, its height holds
  the Gallery's lightbox below it, so the header never covers the lightbox's title, Back
  or Close.

- **`<clover-label>` takes `as="label"` and `as="figcaption"`.** Its allowed elements are
  now listed headings first: `h1` to `h6`, then `span`, `label`, `figcaption`, `p`,
  `strong`, `em` and `div`.

- **`singleItem`, for thumbnails of a resource with one view.** Items in a `Root` drew
  nothing for a Manifest of one view, as there is nothing to choose between. Given
  `singleItem`, it lists that one view (as a slider, list or grid; the pager, with nothing
  to step to, still draws nothing). The Default and Document templates take it too, for
  their thumbnails (Document's sidebar and its toggle), and `<clover-viewer>` and
  `<clover-items>` as `single-item`. Off by default, so nothing changes unless you ask:

  ```jsx
  <Viewer iiifContent={url} singleItem />
  ```

- **Items' `masonry` layout.** `layout="masonry"` extends `grid`: the same cells and arrow
  keys, each picture at its own proportions, each item packed up under the one above it,
  still placed left to right, in reading order (not in columns). Its code loads only where
  the layout is masonry. As a web component, `layout="masonry"`.
- **Items' `secondary` line.** `secondary="summary"` (the default), `"navDate"` or `"none"`:
  the one line under an item's label, where it has one (a Collection's members do). As a
  web component, the `secondary` attribute.
- **The Gallery, framed by what it opens.** Opened on a Collection, its title and summary
  are the Collection's and its grid the Collection's members; choosing one shows that
  Manifest in the lightbox. New props: `items` (`"grid"` or `"masonry"`), `secondary`,
  `gap` (the space between cells, the inset unless set), `height` (`"auto"`, or a
  height that holds it, the grid scrolling under the header) and `lightboxItems`; as
  `<clover-viewer template="gallery">`'s `items`, `secondary`, `gap`, `height` and
  `lightbox-items` attributes. Its lightbox has the information panel beside its view,
  the same pane as Default's and Document's (`shared/PanelPane.tsx`), with their props:
  `panel`, `defaultPanelOpen`, `panelLayout`, `download`, `languages` and `storageKey`. Its page:
  `/docs/viewer/gallery`.

### Changed

- **`--clover-canvas-wash` is now `--clover-canvas-background`**, on `.clover-canvas`,
  default `#0001`, and black behind a video. The Styling page shows setting it apart for video and images,
  by `data-media`.
- **A Canvas's `data-media` is its painting body's `type`**, lowercased, as the resource
  writes it (`image`, `video`, `sound`…), on every Canvas, a picture's too (it was `video`
  or `audio`, and none for a picture). `data-recording` marks one that plays a recording.

- **A recording's player is laid out as a video is.** Its artwork (never wider than
  12rem) and, beside it, its title (1rem, bold) are one block in its middle, which
  nothing moves; its transport and captions are the Canvas's own, along its foot; its
  annotations on their time are along its top, at an annotation label's size, ringed in
  the accent, their page's label read but not shown; its ground is darker
  (its artwork, blurred, under 86% of the controls' fill, 72% before); and its chapters
  are in the transport's Chapters menu alone, no longer listed under a tall player
  (`.clover-canvas-player-chapters` is gone). Captions everywhere take their size from
  `--clover-cue-size`, set by the Body's width as before.

- **A Canvas's controls stay on one row.** On a narrow Body they no longer wrap onto more
  rows. The view's controls come first (zoom in and out, the two rotations, reset and
  full screen), then the Canvas's own (its place, annotations and About, at the row's
  end). Where they do not all fit, the view's wait behind a control in their place (a
  magnifier, as a placeholder's toggle is, named "Expand viewer controls", and once open
  "Collapse viewer controls").
  Pressed, it opens a tray of them on a translucent dark ground, running left from where
  it was, its close at the tray's end, the other controls still in sight beside it, as
  near it on either side; pressed again, it closes. A tray too narrow for them all
  scrolls across, by wheel, trackpad or touch, never up and down, with arrows at its ends
  for a pointer, as the Panel's tabs have. New strings in every locale:
  `canvasExpandControls`, `canvasCollapseControls`, `canvasViewerControls` (the tray's
  name), `canvasScrollBack` and `canvasScrollForward`. A Timeline's and a Scene's
  controls are as they were.

- **A placeholder's toggle is one of the row's controls.** The magnifier that opens and
  closes a Canvas's `placeholderCanvas` (and a video's close once it plays) sits in the
  controls' row, after the view's controls and before the Canvas's own, rather than in a
  corner of its own. For an image, it is the
  same control as the view's controls' toggle, and named as it is: opening the viewer
  opens the tray of the view's controls with it, the toggle at its end, and closing the
  viewer closes both. Where the Canvas offers no view controls, it is "Open image viewer"
  and "Close image viewer" as before. A video's Play, in the middle of its still, is as it
  was.

- **A picture's controls stay in sight, while a video's come and go.** Over an image,
  they no longer fade after a pause, nor wait for a tap on the picture on a touch
  screen, and no dark wash lies behind them, their own fill enough. Over a video they
  fade after a pause (`options.hideDelay`), as a Timeline's and a Scene's do, a paused
  Play staying in sight and Pause going with the rest; no wash at the top, only the
  transport's at the bottom.
- **A video opened from its placeholder has no Close player**: Play in the middle of its
  still opens it, and it plays on. The `playerClose` string is gone.
- **A recording's Chapters are a control at the top**, left of its Annotations, its menu
  drawn as theirs is: each chapter with its start, the one playing checked and its
  picture under it. The transport no longer has a Chapters menu; its seek bar still
  marks them, and it names the one playing.
- **A lone video can fill its Body.** A control left of Full screen, "Fill frame", fills
  the Body with the video's middle, and, pressed again, "Fit to frame", shows it whole,
  as it opens; centered either way, and kept as the Body resizes.

- **The Gallery** keeps its grid `l` under its header, and its lightbox's Back and Close
  are clear at rest, taking the accent under the pointer or focused.

- **Every title takes the page's heading styles.** Every template's title (Default's,
  Document's, the Gallery's and its lightbox's), Items' standalone title, the Collection's
  and About's label carry `clover-title`, and their size is the page's for their heading
  level: Clover sets none. Their weight is regular (`--clover-title-weight`), with no
  specificity (`:where(.clover-title)`), so a page's rule for their level, or for the
  class, wins. Section and control headings keep Clover's own look.

- **The Panel's tab arrows are small steps, as Search's are.** The arrows at the ends of a
  tab row were the 36px round controls; they are now 26px steps, unfilled, the muted
  glyph and the accent under the pointer, on the panel's own ground. They carry
  `clover-steps-step` beside `clover-sections-scroll-prev` and `-next`, and the row's
  fade (`--clover-sections-fade`) narrows with them. A page that styled them as round
  controls styles them as steps (`.clover-steps-step`).

- **The Gallery's lightbox stays in the Gallery's bounds.** It is a modal layer in the
  Root, not a `<dialog>`, whose backdrop covered the whole window: the rest of the Gallery
  is inert while it is open, focus is on the view shown in its strip, and Escape, Close,
  a press outside the panel or Back (a step out to the grid, named for where it goes)
  closes it, focus going back to the cell. Its title is the Manifest's label, and the
  view's label sits under its Body. It fills the Gallery's bounds by default;
  `--clover-template-lightbox-inset`, `--clover-template-lightbox-backdrop` and
  `--clover-template-lightbox-radius` give it room, a backdrop and corners. A page that
  styled `.clover-template-lightbox` as a dialog (its width, its `::backdrop`) styles the
  layer and its panel, `.clover-template-lightbox-content`, instead.
- **The Gallery's grid sits inside its inset**, its cells the inset apart, and shows each
  label whole: with no label cut short, none needs showing in full over its cell.
- **Choosing a Collection's member no longer moves the Gallery's grid**: its Status only
  announces the member's loading, which the lightbox's Body shows.
- **A Collection's members show one line under their labels**, their summary, where they
  had their `navDate` and their summary both. `secondary="navDate"` shows the date:

  ```jsx
  <Clover.Items of="members" secondary="navDate" />
  ```

- **The Gallery template shows its grid for a resource with one view.** It drew no grid
  for a Manifest of one view, which left only its title and summary; now the one view is
  a cell, opening in the lightbox as any other. Nothing to do.

- **Sizes measured as a browser fetches them.** The measurement now bundles React as an
  app does (in a chunk of its own, still never counted), so Clover's own chunks weigh
  what an app ships of them, and the browser check leaves the upgrade step out of a
  part's figure with the upgrader, as the measurement does. `npm run check:first-view`
  passes again. The React figures rise by what an app that bundles React ships of
  Clover's chunks, and their budgets with them, in B gzip: the Default template
  73,600 → 74,250 and to first view 95,900 → 96,300; Document 68,900 → 69,400 and
  92,250 → 92,650; the Gallery 29,750 → 29,950 and 55,200 → 55,250.
- **Budgets:** raised for the Canvas's one row and More (its measuring and More itself
  load only as a Canvas draws its controls, so a Canvas's own first load is lighter than
  before, the controls' coming and going no longer in it), its tray's look, opening,
  names and arrows, and a placeholder's toggle among the controls, its tray scrolling
  across only, with room for a Tip wrapped to it, and by touch, and annotations framed
  and named clear of the controls, in B gzip: `styles.css` 19,200 → 19,950; to first
  view, the Default template 96,300 → 97,000, Document 92,650 → 93,350 and the Gallery
  55,250 → 56,150; the Gallery template 29,950 → 30,000; `<clover-viewer>`'s own entry
  102,550 → 103,150, a page of it 122,700 → 123,200, in Document 129,800 → 130,300 and
  in the Gallery 125,650 → 126,200; `<clover-canvas>` alone 88,000 → 88,450; the four
  parts 100,750 → 101,200 and a layout of containers 118,550 → 119,000; a Timeline,
  which keeps its coming and going and draws on Canvas's controls, 24,550 → 25,100 and
  to first view 44,150 → 44,750.
- **Budgets:** raised on purpose for what every template and page that draws Items now
  carries (Items' `masonry` loader and styles, `secondary` and `singleItem`, About's label
  measured afresh, the Panel's tab arrows as steps, every title's look a default the page outranks), for the information panel every
  template now shares (`shared/PanelPane.tsx`, in place of Default's and Document's own),
  and for the Gallery's Collection framing, `height`, `gap`, its lightbox's layer, Back
  and strip (its view, with the panel's pane, loaded when the reader reaches for the grid).
  In B gzip: the Default template 73,050 → 73,600 and to first view
  95,050 → 95,900; Document 68,450 → 68,900 and 91,300 → 92,250; Gallery
  29,050 → 29,750 and 54,000 → 55,200; `styles.css` 19,050 → 19,200 and `templates.css`
  2,150 → 2,500; the `Viewer` entry 101,800 → 102,550. As web components: a
  `<clover-viewer>` 122,050 → 122,700, in Document 129,500 → 129,800, and in the Gallery,
  measured now for its docs page's head, 125,650 (its grid framing
  annotations given as the content among it); a page of four
  parts 100,300 → 100,750; a layout of containers 118,050 → 118,550; a `<clover-canvas>`
  alone 87,750 → 88,000.

  ```css
  @container clover-template-default-main (width < 26rem) {
    /* … */
  }
  ```

- **Heights from the window use its smallest height where a browser knows it.** On a
  phone, `vh` is the window with its toolbars away, so a Body sized by it ran on under
  them. The Default template's Body (`min(65svh, 40rem)`), the Gallery lightbox's Body
  (`min(70svh, 48rem)`) and Document's height (`min(85svh, 56rem)`) now use `svh`. The
  lightbox's own and the header pager's list's maximum heights use `dvh`. Browsers without these units keep `vh`. A
  page that sets `--clover-body-height` or `--clover-template-document-height` keeps its
  own value.

- **Every Panel has a narrower inset on a small screen.** On a screen under 31rem wide (a
  phone's), a Panel's inset is `m` (1rem) rather than `l`, wherever it is: in any
  template, or in a layout of your own. That gives its text about 20px more of a phone's
  width. Its headings, rows and close button follow, as all of them step from
  `--clover-inset`; a page that sets `--clover-inset` on `.clover-panel` keeps its own.
  A floating panel's close button sits across its inner edge by the golden ratio, 38.2%
  over the panel and 61.8% over the page (it was half and half), so it keeps clear of the
  first heading beside it.

- **The Body's controls step in on a small screen, and the templates' edges with them.**
  On a screen under 31rem wide (a phone's), the controls over the Body sit `m` (1rem) in
  from its edges rather than `l`, wherever it is. That covers a Canvas's cluster and
  menus, a Timeline's transport and a recording's player, and a Scene's controls. In the
  templates, what lines up with those controls steps with them: Default's header and
  thumbnail strip, and Document's toolbar and its thumbnails' toggle, over the page or on
  its spine. On a wider screen, everything keeps `l`. A page that sets
  `--clover-canvas-controls-inset` on `.clover-canvas` keeps its own value.

- **A Root in full screen keeps clear of the screen's safe areas.** It is padded by
  `env(safe-area-inset-*)`, so on an iPad an edge the system keeps, such as the home
  indicator's, never covers the thumbnail strip or the controls along it. On a screen
  that keeps no edges, nothing changes.

- **The drag's code starts loading as the reader reaches for the toggle.** A panel or
  Document's thumbnails floating over the page start loading `useDragToClose`'s code as
  the reader points at, presses or focuses their toggle (`preloadDrag`, exported beside
  `useDragToClose` from `templates/shared/useDragToClose.ts` for a layout of your own).
  Before, it loaded once the pane was open, so a swipe right after opening could be
  missed on a slow connection. Layouts whose panes sit beside the page still never load
  it.

- **Size budgets raised for this round's work** (`build/size-budget.json`, each the
  measured size and about 250 B more): the content state on Body, Canvas, Timeline and
  Scene, the Canvas's `data-media` from its body's type and `data-recording`, the
  controls collapsed behind one button, and the player laid out as a video add about
  0.2 to 0.8 kB. Canvas alone to 40.15 kB initial (from 39.4) and 46.45 to first view
  (from 45.8), Timeline to 26.15 and 45.3, Scene to 16.95 and 27.3, Map to first view
  25.25; the Viewer with Default to 74.9 (from 74.25), Document 70.05, Gallery 30.45;
  the elements' pages 0.4 to 0.9 kB each (`<clover-viewer>` 124.05, its own entry
  103.9). The Viewer with Default to first view to 97.3 (from 97.0; it measures 97.02).
  A video's controls coming and going load with video alone (`ControlsFade`), so a
  picture's page carries none of that code.
  Then the Chapters control at the top (its menu loaded once it shows) and a video's
  fit add about 0.4 to 0.5 kB more (Canvas alone to 40.95 kB initial, the Viewer with
  Default to 97.8 to first view), the fit's framing with the video's own code; a
  Timeline, which loads that code at once, to 47.0 to first view.
  The controls' collapse button and tray (`ImageControls`, `More` before) now load only
  where the row cannot hold the view's controls, or where `collapseControls` is
  `"always"`, so a first view at most widths fetches none of it (about 2.3 kB), and the
  stated sizes match what a browser fetches; the measuring that decides it is counted in
  every page, about 0.25 kB (the Viewer with Default to 98.3 kB to first view).

- **Size budgets raised for the phone work above** (`build/size-budget.json`, each the
  measured size and about 250 B more): the drag's preloading, the safe areas, the small
  screen's insets (the Panel's, the Body's controls', the templates' edges), the header's
  collapse and the drawers' fixes add about 0.1 to 0.3 kB to a template's page. The
  Viewer with Default to 95.05 kB to first view (from 94.9; it measures 95.04 with the
  recording's title below, so the site still reads 95 kB), `styles.css` to 19.05 (from
  19.0; it measures 19.0), with Document to 91.3 (from 91.05), with Gallery to 54.0
  (from 53.75), `<clover-viewer>`'s own entry to 101.8 (from 101.5), the web components'
  entry to 122.05 (from 121.7), and a Document element page to 129.5 (from 129.15).
  `templates.css` goes to 2.15 kB (from 2.1; it measures 2.11) for Document's sheet that
  fills the column, below.

- **Template titles are one family.** Default's, Document's, Gallery's and the lightbox's
  titles carry `clover-template-title` beside their own class. It holds their size, their
  lines (1.25) and their wrapping. The lightbox's title now takes the same 1.25 line height
  as the others. Each template keeps its own weight.

### Fixed

- **A content state names a Timeline or a Scene by its own type**, in Presentation 4's
  context, rather than as a Canvas; and a Canvas shown on its own, outside a Manifest, is
  named without a `partOf` (it named itself as its Manifest).

- **A Canvas's annotations stay clear of its controls.** A hotspot's popover, its
  annotation's text, is kept under the controls' row and above a recording's transport,
  never under them, and an annotation picked, from the list, on the picture or by
  `zoomToAnnotation`, is framed in the part of the Body they leave.

- **Items' sizes reach it from an element around it**, as documented:
  `--clover-items-size`, `--clover-items-height`, `--clover-items-gap` and
  `--clover-items-lines` set on a template's root or any ancestor, not only on
  `.clover-items`. The Gallery's `size`, which sets `--clover-items-size` on its root, now
  sizes its cells.

- **About's thumbnail no longer covers its label.** About measured its label once, as it
  mounted: where the label was drawn again as a new element (its heading level
  settling), or the thumbnail arrived after it, the label's height was written as 0 and
  its lines ran under the thumbnail. It now finds both at each measure. Nothing to do.
- **The Default template's panel toggle no longer slides into place on a first load.** It
  sat on the spine before the Root had loaded anything, eased down the bar to the Body's
  top, then dropped again as the resource filled the header. It now waits unseen until
  the Root has something to show, and goes to its place at once. Nothing to do.

- **A Scene's model draws on a phone whose GPU takes smaller textures.** A model's
  texture larger than the GPU's `MAX_TEXTURE_SIZE` (often 4096 on a phone, where a
  desktop takes 16384) would not upload, so the model drew black or not at all: the
  Esu shrine's 8192px texture did so in Chrome on Android. Clover's own engine now scales
  such a texture down, whole and to its shape, as it decodes, and lets the full size go.
  Nothing changes where the GPU takes the texture as it is.

- **Document gives a recording or a 3D Scene the whole column.** A Timeline or a Scene
  has no width and height, so Document drew its sheet at a screen's shape (16:9). On a
  phone that was a strip across the column's top with the rest of it empty, and a
  recording's title ran under the controls. Its sheet now takes the column, less the
  strip where a sheet follows, as Default's Body takes its pane; the sheet carries
  `data-fill`. A Scene in Document also takes every drag now, as in Default, so a
  finger's drag up or down turns the model rather than scrolling the page. The
  thumbnails, PageUp and PageDown still move between sheets.

- **A recording's title keeps clear of the controls in the corner.** The player kept one
  control's room beside its title, so where the controls are two (on a phone, the
  annotations' button beside the panel's toggle), the title ran under one of them. It now
  keeps the room the controls take, as measured, beside its first lines only, so the rest
  run the player's width. Where the artwork leaves the title too narrow a column to share
  with them (a short player on a phone), the title starts under the controls. Under the
  artwork, or centered in a large player, it keeps no room, so its lines run its whole
  width there too.

- **A long title no longer runs a short player past its Body.** On a phone (a player
  under 30rem wide and 26rem tall), a title of more than about 45 characters made the
  player taller than its Body at 320px: its first line rose under the controls and the
  transport's last row (Mute, Full screen) was cut off (WCAG 1.4.10). There the title now
  keeps to two lines and what it is part of to one, as the shortest player already did,
  ending in an ellipsis. Its whole name is still the player's accessible name, and a
  taller player shows it whole.

- **The panel over the page lies over everything in it.** In the Default and Document
  templates, the header's pager (a Collection's members, a content state's targets)
  drew over the panel floating over the page on a phone, and over the wash beside it.
  The page's pane is now a stacking context while anything floats over it, so nothing a
  part raises inside it reaches over a drawer or its wash.

- **Dragging the panel closed is smooth.** Let go past a third of its width, or flicked,
  the panel snapped back to where it had opened for a moment before sliding away. It
  now carries on from where it was let go, at the finger's own speed, easing to rest off
  the edge (120 to 240ms), with no jump back; where the reader asks for less motion
  (`prefers-reduced-motion: reduce`), it finishes at once, and so does a drag that
  springs back, as the slide itself does. The drag also no longer jumps the few pixels
  it takes to tell a drag from a press. Closed by any means, the panel now waits `xl`
  past its edge, so its close button (61.8% over the page) and its shadow go out of sight
  with it rather than linger at the layout's edge. The drawer's resting place is the custom
  property `--clover-template-out`. This applies to Default's and Document's panel
  (`useDragToClose`, `shared/dragToClose.ts`).

- **Right to left, a floating pane's grip and shadow are on its inner edge.** The panel
  over the page cast its shadow toward the window's edge in a right-to-left page.
  Document's thumbnails floating on a narrow page had their grip and shadow on their outer
  edge. Both are now written once, on the drawer and on a new `clover-template-float`
  class, which Document's thumbnails carry while they float. The grip is now 3px wide and
  as tall as a control (`--clover-control`, the close button's height), where it was 4px
  by `xl`.

- **A title with a long word wraps.** A title or Collection label with no spaces (a file's
  name, an address) ran past its box on a phone. Every template's title now breaks
  between letters where a word is longer than the line (WCAG 1.4.10), as Document's
  already did. So does the Default header's Collection label.

- **Document never crushes its pages in a short box.** In a short window, a phone on its
  side or a page zoomed far in, the toolbar left the pages almost no room. Document now
  grows past its height when the toolbar and 16rem of pages do not fit, for the page
  around it to scroll (WCAG 1.4.10), as Default does with `fill`.

- **The header pager's list stays in view.** Opened from a count that sits mid-line (a
  short Collection label on a phone), the list ran past the Viewer's edge and was cut
  off. It is now moved back inside, all of it showing.

## [4.0.0] - 2026-10-30

### Added

- **A higher-contrast mode, `highContrast`.** For an accent that cannot carry white text
  at 4.5:1 (an orange such as Princeton's, 3.0:1), set `highContrast` on the `Root`, the
  Viewer, or a part standing alone (`Canvas`, `Timeline`, `Scene`, `Items`, `Map`); as web
  components, the `high-contrast` attribute. Default `false`. The parts inside follow it.
  In it, the accent paints only rings, outlines, lines and marks: what it filled under a
  glyph or words (a control under the pointer or focused, the chosen language code, the
  search field's submit, a Download menu open) takes the round controls' dark fill and
  glyph color (`--clover-color-control`, `--clover-color-control-glyph`), with no ring at
  rest; under the pointer, the accent's ring at half strength, 3px, 1px clear, as Items
  rings an item; chosen or open, the ring whole; focused, the control's own focus ring.
  Nothing eases in it: its controls change at once (`--clover-transition` is `none`).
  Text in the accent is `--clover-color-accent-text` where the page sets it, else the
  text's own color. Clover turns the mode on by itself where the reader's system asks for
  more contrast (`prefers-contrast: more`), following it as it changes. It is written as
  `data-high-contrast` on the root's element.

  ```jsx
  <Viewer iiifContent={url} highContrast />
  ```

  ```html
  <clover-viewer iiif-content="…" high-contrast></clover-viewer>
  ```

- **Timed text is what its annotation `provides`.** Presentation 4 puts `provides` on a
  `supplementing` annotation to say what its file is for, and Clover now reads it for
  WebVTT (Cookbook 0219): `closedCaptions` is a captions track, as before; `subtitles` or
  `translation` a subtitles track (`<track kind="subtitles">`), still in the Captions
  menu; a `transcript` alone is read in the Transcript, which lists its cues as ever, and
  is no longer shown or offered as captions, which a transcript is not. A file whose
  annotation provides nothing, as in Presentation 3, or only what timed text is not, is
  captions, so nothing changes for it.

- **An image turned by its Image API selector.** A painted image whose
  `ImageApiSelector` gives a `rotation` (Cookbook 0040: a page scanned sideways, `"90"`,
  painted on a landscape Canvas) is drawn turned: degrees clockwise, mirrored first where
  it starts with `!` (`"!90"`), after its `region`, the turned picture's bounding box
  filling its target. Before, it was drawn as served, stretched to the target. Clover turns
  it itself, from the tiles as the server gives them (rotation `0` in every request), so it
  works with any image server, whatever its `info.json` offers, and deep zoom, Rotate and
  Reset are unchanged. A resource's CSS is still never applied (`styleClass`, 0045's rule),
  so the recipe's other way, a stylesheet's `transform`, draws the image as served. The
  renderer's `SceneImage` takes the same `rotation`, as the Image API writes it. A
  thumbnail of such a Canvas (Items, the Panel) still shows the image as served.

- **Links say their page's language.** A link Clover draws to an external resource, a
  `homepage` (Homepage, a provider's link, Items' links to a member's or a Collection's
  homepage), a `rendering` (Rendering, Download), `seeAlso` or `partOf`, now carries
  `hreflang` where the resource's `language` gives one tag (Cookbook 0047: the Getty's
  page, `["en"]`), the language Presentation 3.0 says its content is in. The link's words
  keep the label's language as their `lang`, as before; the label never stands in for the
  page's. Where `language` gives none, or several, there is no `hreflang`.

- **AnnotationCollections, and annotations given as the content, are walked as
  Collections are.** Where a Manifest's annotation pages are `partOf` an
  AnnotationCollection (Cookbook 0309: layout markup across a newspaper's pages), or the
  Root's content is an AnnotationPage (tags across several Manifests) or an
  AnnotationCollection, Clover reads it as one whole. The difference: a Manifest's
  Collection loads its pages as the reader reaches them, while the content's are in hand.
  - its annotations are one layer in Annotations and the Body's annotations menu, named by
    the Collection's `label` (where the page has none of its own) and hidden or shown
    together. The label is read from the Manifest's references too, as the recipe gives
    it, so it shows before a page is fetched;
  - `Items of="annotations"` lists or steps them, each a picture of its region, what it
    says and its Canvas's label (its Manifest's title, where they are on several);
    choosing one picks it, and the Root goes to its Canvas, opening its Manifest where it
    is in another, and frames it. A list reads the other Manifests it names, for their
    pictures and titles; a pager reads none. Its count is the Collection's `total`, and its pages load as the reader
    reaches them, never all at once: in order up to the one in view (or the one picked),
    the next as a step goes past the last loaded, or as its list's end comes into view;
  - the Default template's header gives, under the Manifest's title, the Collection's
    label and a small pager among its annotations, its count opening their list, as for a
    Collection's members, and picks the first as the Manifest opens on its Canvas
    ("1 / 569");
  - `useAnnotationCollection()` gives it to a part of your own (its `id`, `type`, `label`,
    `total`, `pages` and `entries`, or `null`), and `root.clover.annotationCollection()` to a page's
    script; `clover.fetchAnnotationPages(ids)` fetches the pages a part of your own reaches.

  ```jsx
  <Clover.Items of="annotations" layout="pager" size="small" />
  ```

- **The Default template shows a Collection it was opened on.** Where the Root's content is
  a Collection (Cookbook 0032, 0030), the header gives, under the Manifest's title, a
  line of the Collection's own: its title, muted, at the page's size
  (`.clover-template-default-collection`, in `.clover-template-default-collection-row`),
  then a pager among its members, small: where the reader is ("1 / 2"), Previous and
  Next, the count opening the members listed as the Panel's Collection section lists
  them, the one shown selected and given focus. The list opens over the pager, from its
  corner, the count and steps staying on top of it and the list scrolling under them;
  stepping keeps it open, and it follows. Choosing one opens it and closes the list, focus
  back on the count. The provider's logo sits beside both lines. The Collection
  section stays. A Collection read only from the Manifest's `partOf` changes nothing in
  the header (`state.throughCollection`, new, says which). `Items of="members"
layout="pager"` anywhere takes the same count, and its `nav` is named "Collection" (it
  was "Items"); a content state's targets' count opens their list the same way. Items
  takes `size="small"` (`<clover-items size="small">`): the pager's steps and count as
  Search's are (`ui/Steps`), for a header's line, as the Default header's pagers are.

- **A content state's several targets are a set to go through.** A content state naming two
  or more targets (Cookbook 0540: two Canvases from two Manifests, to compare) opened on the
  first and dropped the rest. It now opens on the first and holds them all, in order
  (`state.targets`, `clover.goToTarget(index)`), each going to its Manifest's Canvas and
  its region or time. The Default template's header gives where the reader is among them,
  "1 / 2", after the title, with Previous and Next; the count opens a menu of them all, as
  an animation's frames' count does, each by its Canvas's name and, where that is not
  enough to tell two apart, its Manifest's title. The Panel lists them in a section of its
  own, Views (`targets`, after About; the new string `informationPanelTabsTargets`), as a
  Collection's members are listed, with a picture of each target's region, and Previous,
  the place and Next beside its label. Both are `Items of="targets"` (`layout="pager"` and
  `layout="list"`, `<clover-items of="targets">`), and `Previous`, `Next` and `Position`
  take `of="targets"`, for a layout of your own. A target is matched to its Manifest by the
  address it names as well as the id the Manifest gives itself, as 0540's differ. Nothing
  changes for a content state with one target, or any other content, whose code loads
  only for one with two or more. Annotations given as the content (an Annotation Page of
  tags across Manifests) are unchanged.

- **Dates for navigation are shown.** A resource's `navDate` (Cookbook 0230, 0318) is
  shown in the reader's language, to the precision it is likely written to: an
  `xsd:dateTime` must give a time, so exactly midnight on January 1 shows as its year
  ("1776"), midnight on the 1st as its month ("February 1925"), any other midnight as its
  day ("February 16, 1925"), and any other moment as its day and time. Every part is read
  as written, never moved to the reader's time zone, in a `time` whose `datetime` says
  the same ("1776"). It shows under each of a Collection's members' labels, a step
  smaller and muted, before its summary (`.clover-items-date`), and in About, a section
  of its own after the required statement (`.clover-about-date`, its heading the new
  string `aboutDate`, "Date"), and on a Map, under a place's name in its list and on
  its popup, the date of what it locates: its member, Manifest or Canvas
  (`.clover-geomap-place-date`, `.clover-geomap-popup-date`; `navDate` in the feature's
  `properties`). A value that is not a date shows nothing. Nothing to
  change on a page.

- **A Map maps a Collection's members.** Inside a `Root` opened on a Collection, the Map
  shows each member's `navPlace` as well as the Manifest's (Cookbook 0318: five views of
  Rome, each where it is), listed in the Collection's order, the member open the current
  one (`aria-current`), its place its own Manifest's where it gives one. Pressing another
  member's place, on the map or in the list, opens that member, as its row in the
  Collection does, and focus stays on the place pressed. A member's feature carries its id
  (`manifestId` in its `properties`). Nothing to change on a page.

- **The reader can choose the language a resource reads in.** Where what a Manifest says
  of itself comes in several languages, one of its label, summary, metadata or required
  statement given in two or more (Cookbook 0006, 0118), the information panel offers
  their codes ("EN", "FR") beside About's heading, drawn as an annotation set's languages
  are, and shown whichever section is open. The Root's `language` is chosen to start,
  else the reader's. A choice is the whole Root's: the title over the Viewer, Items, About
  and every other part read IIIF text in it, each marked with its `lang`. `About` placed
  outside a Panel offers the row itself. Nothing changes for a resource in one language.

  `languages={false}` on `Panel`, `About`, or a Viewer in its Default or Document
  template (`languages="false"` on `<clover-panel>`, `<clover-about>` or
  `<clover-viewer>`) leaves the choice out. A Root's `language` still wins: a reader's
  choice lasts until the page gives the Root another `language`. The row is
  `.clover-about-languages`, each choice `.clover-about-language`, styled as the
  Transcript's and Annotations' rows are. Its name, "Language", is the new string
  `readingLanguage`. The check runs for every resource, and the row loads only for one
  with languages to offer: the Viewer in its Default template loads 0.5 kB more to its
  first view (89.4 to 89.9 kB), and its budgets are raised to match. A page with strings
  of its own for Clover adds the new one:

  ```ts
  initCloverI18n({
    resources: { de: { clover: { readingLanguage: "Sprache" } } },
  });
  ```

- **A Body says when what it draws could not be loaded.** An image whose address answers
  with an error (Cookbook 0118's, a Wikimedia thumbnail at a size Wikimedia no longer
  serves), a video or recording the browser cannot load, or a model that will not load
  showed an empty Body, or for a model an alert at its foot with the error's own English
  words. Each now shows a small note in the middle of the Body, "This image could not be
  loaded." (or video, audio, model), in a live region, so it is announced (WCAG 4.1.3).
  A Scene whose graphics the browser takes back keeps its alert. The note is
  `.clover-body-unloadable`; its strings are `bodyUnloadableImage`,
  `bodyUnloadableVideo`, `bodyUnloadableAudio` and `bodyUnloadableModel`, which a page
  with strings of its own for Clover adds. It adds 0.3 kB to a Canvas's first view (41.5
  to 41.8 kB) and 0.4 kB to the Viewer's in its Default template (89.9 to 90.3 kB), and
  the budgets are raised to match.

- **Contents' nested entries open and close.** An entry with entries under it (a book's
  chapter of sections, an opera's act of scenes) has a button at the end of its row, a
  disclosure (`aria-expanded`) named "Sections in" and the entry's own label, that opens
  and closes them. They start closed, but for the entries holding the current one: those
  are open from the top down to it, and set in bold, so the way to it shows. A branch
  opens again as the current entry comes into it, by choosing, by Items or by playback;
  one the reader closed stays closed while the current entry moves within it. Every
  nested entry was shown before: a layout that counted on that sees the top level first.
  New classes: `.clover-contents-row` around each entry and its button,
  `.clover-contents-toggle`, and `data-trail` on the entries holding the current one. The
  button's words are the new string `contentsSectionsIn`. An entry and the entries under
  it are now as far apart as any two entries, and the current entry is marked by its tint
  and weight, without the accent edge at its start (kept in forced colors).
- **Contents steps through an article in parts, and the Canvas draws its regions.** A
  Range that reads parts of pages, or pages out of the Manifest's order (Cookbook 0025:
  a newspaper's article in two columns on page 2, then two on page 5), has, while it is
  the current entry, a step in its row, after its label (under it where the panel is too
  narrow for both): its place among its parts ("2 / 4", read so too, in no language) and
  Previous and Next, drawn as Search's are. Each step goes to the next part in the
  Range's order, its region selected, framed and marked as a search's hit is; a region
  picked on the Canvas is the place too. The regions any Range names are drawn on their
  Canvases as annotations, each named for its Range and, in its tag, its place
  ("Tagesneuigkeiten 1 / 4", its name too), in a set of their own (`CONTENTS_SET_ID`,
  `"contents"`), which the Annotations list and the Canvas's menu leave out, as they
  leave a search's hits; `clover.setSetVisible(CONTENTS_SET_ID, false)` hides them. Of
  two Ranges of `behavior` `sequence` that cover the same pages (Cookbook 0027), the
  first is current to start, the default, and the one the reader chooses stays current
  while its pages are shown, stepping through its own order (`currentContents` takes the
  chosen entry, its fourth argument; `ContentsNode`'s `sequence` marks one). A region
  picked on the Canvas opens the Panel's Contents section, its article current there and
  its step at that part, as a search opens Search: only the open section changes, never
  focus, and a shut Panel stays shut. The Root reads them only for a Manifest whose
  Ranges name one, loading their code then (`regions` in its state). A `Tip` takes
  `after`, a figure after its words. `tableOfContents`' entries have `parts` (type
  `ContentsPart`; and `root.clover.contents()`'s, on `<clover-root>`), and
  `AnnotationSet`'s `source` may be `"contents"`. It adds 0.5 kB to the Viewer's first
  view in its Default template (90.6 to 91.1 kB) and 0.3 kB to a page of a
  `<clover-root>` and a `<clover-label>` (32.4 to 32.7 kB), the Ranges' reader grown by
  its parts. A Manifest whose Ranges name regions loads their code, 2 kB, as it is
  shown: the Gallery's figure, measured on the catalog, goes from 51.4 to 53.4 kB. The
  budgets are raised to match.
- **The information panel's chevrons are one, in one column.** A box's heading in the
  accordion and an entry in Contents draw the same chevron (`.clover-chevron`, its
  heading's still `.clover-sections-chevron`), at the end of the row, so every chevron
  in the panel lines up. The open box now shows its chevron too, pointing up, in the
  accent of the line under its heading, its button disabled (one box is always open).
  Controls beside a heading, About's languages and the Transcript's, now sit before its
  chevron rather than after it. Together with Contents' toggles, they add 0.3 kB to the
  Viewer's first view in its Default template (90.3 to 90.6 kB), most of it the
  stylesheet, and 0.5 kB to Contents as it loads; the budgets are raised to match.
- **A chapter shows its Range's `thumbnail`.** A Range with a `thumbnail` (Cookbook
  0229's `thumbnail-nav`, a frame of each stretch of the opera) shows it over its title
  in the seek bar's popover as the pointer crosses it or the bar has focus, and
  under the chapter playing, at the same size, in Contents and the chapters' menu, the
  other entries keeping to their words (`--clover-picture`, a new measure in the scale,
  four `xl`). The picture is decorative, its words naming it, and is asked of its image
  service only as its `info.json` allows, as every thumbnail is. `chaptersOf`' chapters
  and `tableOfContents`' entries carry the Range's first `thumbnail` as written (and
  `root.clover.contents()`'s, on `<clover-root>`), and the Canvas's `chapters` take one, a
  URL or a IIIF image. A picture with an entry's words in a list, an annotation's region
  too, is `.clover-entry-thumbnail` now; an annotation's keeps
  `.clover-annotations-thumbnail`, which no longer styles it. The popover now gives, under
  the picture, the time under the pointer (or the time playing while the bar has focus)
  rather than the chapter's start, in bold, and the chapter's title under it, muted
  (`--clover-color-secondary-alt`; `Tip` takes that line as `lead`). The chapters' menu
  is drawn as the Canvas's other menus are, the annotations' among them, on Clover's
  ground (`.clover-canvas-menu`), each chapter's time muted in a column and its title at
  the page's size. The chosen option there and in the captions' menu is marked as
  Contents marks its current entry, by a tint of the accent and bold words, no longer the
  accent's full fill; the chapter
  playing beside the time is muted (85% of the bar's white, as far as 4.5:1 allows over
  a white frame); and where a chapter begins the seek bar has a gap cut out of it,
  `--clover-space-2xs` wide, through which the picture shows, in place of a white notch
  over it (`.clover-canvas-transport-chapter-marker` is gone; a page that styled it can
  set `--clover-transport-gap` on `.clover-canvas-transport-seek-area` instead). The seek
  bar's and volume's tracks are `--clover-space-xs` high now, a step of the scale (they
  were 4px; `--clover-transport-track` on `.clover-canvas-transport`), and a chapter's
  stretch drawn out over the seek bar `--clover-space-s`, a step above it. With them,
  the Viewer's first view in its Default template is 91.7 kB (91.1 before), a Timeline
  alone 40.7 kB (40.1) and the stylesheet 16.3 kB (15.9); the budgets are raised to
  match.

- **About's downloads are a button beside its heading, and a press saves the file.** In a
  Panel, About's heading now holds a Download button (`.clover-about-download-button`,
  round, named "Download"), before the languages, which keep the end of the row. It
  opens a popover under it, drawn as the Canvas's menus are (`.clover-canvas-menu`),
  listing the `rendering` of the page in view ("This page") and of the Manifest ("All
  pages"); Escape, a press outside or focus moving on closes it, Escape handing focus
  back. About in a Panel no longer lists them in a section of its own; alone, it still
  does. The Panel's `download` (and the Default template's) now says whether the button
  is offered. Wherever Download's links are, a press on one saves its file, fetched with
  the Root's `request`, rather than opening it, and opens it in a new tab only where its
  server does not let it be fetched (no CORS); a press with a key held stays the
  browser's.
  `DownloadGroups` takes `inPopover`, its groups then named groups rather than sections.
  The button adds 1.0 kB to the Viewer's first view in its Default template (91.7 to
  92.7 kB); its popover and the saving load only when first used. The budgets are raised
  to match.

- **One choice of language.** Where the Root offers the languages to read the resource
  in (About's, beside its heading in a Panel), the Transcript and an annotation set offer
  none of their own: the Transcript reads its file in the chosen language, and the set
  shows its annotations in it, so a page has one choice (Cookbook 0074 showed About's IT
  | EN beside the Transcript's EN | IT). The Root's language also picks the Canvas's
  caption file, as it changes or another recording plays, while captions are on; one
  chosen in the Captions menu holds until then. Where the Root offers no choice, each
  keeps its own row, as before.
- **A recording in several files plays as one.** A Canvas that paints two or more videos
  or sounds one after another on its time (Cookbook 0064: an opera's two acts, the second
  from where the first ends) plays them through its one element as one recording: its
  time, duration, seek bar, buffered stretch and chapters run across them all, seeking
  into a later file loads it and goes there, a file's end runs on into the next, and only
  the last one's `ended` is heard (`onEnded`). Its captions keep their moments on the
  Canvas's time. The element itself reads the Canvas's time (its `currentTime`, `duration`
  and `buffered`), so a host's own controls see the same. Before, only the first file
  played, the second taken for an animation's frame. HLS keeps to its first file. It
  adds 0.4 kB to a Canvas's first view alone (42.0 to 42.4 kB) and to the Viewer's in its
  Default template (92.7 to 93.1 kB); the code that plays the files in turn loads only for
  a Canvas that has them. The budgets are raised to match.

- **An image's own annotations, shown with their layer.** An annotation an image carries
  itself (Cookbook 0326: the X-ray of a `Choice` of two images, tagged "A group of
  skulls."), on a region of that image (an `ImageApiSelector`'s `region` or an `xywh`), is
  read, placed on the Canvas through where the image is painted, and listed in Annotations
  under its page's label or else the image's ("X-ray"), with a thumbnail cut from that
  image. One on an item of a `Choice` is drawn while that item is the one chosen, and
  chosen in the list, it chooses it, so it is drawn and framed. Its entry's `layer` says
  which (`AnnotationEntry`), and its `target` is given in the Canvas's terms. A `Choice`'s
  first image now gives a region's thumbnail too. The Root holds such sets among
  `addedSets`, after the Manifest's own pages, their `source` still `"manifest"`, and reads
  them with code that loads only for a Manifest whose images carry annotations. With the
  fixes below for Cookbook 0021, 0135, 0258, 0261 and 0306, it adds 0.5 kB to the Viewer's
  first view in its Default template (93.1 to 93.6 kB) and 0.2 kB to a Canvas's alone
  (42.4 to 42.6 kB). The budgets are raised to match.

- **A Map control, where a Canvas or its Manifest has a place.** A Canvas whose
  `navPlace` (else its Manifest's, Cookbook 0154: the Laocoön bronze at the Getty Center)
  names where it is offers a Map control among its controls, a map pin, which opens a box
  as its information does: a Map of the place, the whole box, its name out of sight naming
  the box, and its Close in the map's top corner, the map's controls' inset in from it. It
  closes by its Close (focus back on the control), by Escape, or as another popup opens. Its code and MapLibre load
  only as it first opens. `controls` takes `map: false` to leave it out; a Canvas outside a
  Root reads its Manifest's place too (`navPlace`, a new prop on `Canvas`).

### Changed

- **A lighter first view.** The Viewer with its Default template loads 94.6 kB gzip to
  its first view, from 101.5 (Document 90.8, from 97.3; Gallery 53.5, from 60.1; a
  `<clover-viewer>` page 101.2, from 108.4). What only some resources need now loads
  with the first of them:
  - Presentation 2's reader. Presentation 3 is upgraded by `@iiif/parser`'s
    `upgradePresentation3To4` alone, and Presentation 2 is read as 3 first
    (`convertPresentation2`), the steps its `upgradeToPresentation4` takes, so every
    resource is upgraded exactly as before (checked against `upgradeToPresentation4` for
    every fixture and over a hundred Presentation 2 resources from Mirador's and the
    Universal Viewer's examples). `toPresentation4` is unchanged.
  - Items' `pager` layout and its count's menu (a Collection's members, a content
    state's targets, an AnnotationCollection's pages, the Gallery's lightbox), a
    placeholder Canvas's still and toggle, a `navDate`'s written date in Items and
    About, and Download's links where About offers them in its popover.

  Each shows a moment after the rest on the first resource that has one, as its code
  arrives. Nothing to change on a page; a test that looks for one at once waits for it
  (`findBy…`).

- **Size budgets set to the sizes measured on 2026-10-30** (`build/size-budget.json`,
  each the measured size and about 250 B more). Raised where this release's features
  grew a page: a Canvas up front to 39.4 kB (from 37.2), a Timeline to 24.6, the Viewer
  with Default to 94.9 to first view (from 94.0, which it had passed at 101.5), the
  stylesheet to 19.0 (from 16.6), a Map to 25.0 to first view, and the element pages.
  Lowered where the lighter first view took bytes off: the Gallery to first view to
  53.8 (from 54.7), the web components' entry to 121.7 (from 122.2) and a
  `<clover-viewer>` page to 101.5 (from 101.9). The higher-contrast mode's sheet, which
  every element loads, rides apart as the scale's does, so a page of web components
  loads only the sheets of what it draws (it had brought the whole stylesheet to a page
  of labels, 14 kB).

- **Items' durations count as the player does.** A sound or video item's duration in
  `Items` (`.clover-items-duration`) is now its whole seconds, rounded down, as the
  transport writes the same recording's length and every time on it: a recording of
  59.6 seconds reads "0:59" in both places, where Items said "1:00". Nothing to change on
  a page.

- **Links away from the viewer open in a new tab.** The links the property parts draw,
  `homepage`, `rendering`, `seeAlso` and `partOf` (Homepage, Rendering, SeeAlso, PartOf,
  as About shows them), a resource's own `id` (Id: "IIIF Manifest") and a provider's link
  to its homepage, now open in a tab of their own (`target="_blank"`, with
  `rel="noopener noreferrer"`), as Download's files and an annotation's links to the web
  already did. Items' links to members' homepages, a page's own navigation, open where
  they are, as before. Nothing to change on a page.

- **An annotation's image is no taller than Items' pictures.** In Annotations and in its
  hotspot's popover, an image an annotation gives (Cookbook 0377: a fountain at night)
  was shown as wide as there was room, at any height; it is now held to the height of
  Items' pictures, `--clover-items-height` (8rem by default), its width following at its
  own aspect (`.clover-annotations-image`, `.clover-tip-image`). An annotation's bodies
  (the picture and its caption) are now `xs` apart in the list, and the popover's picture
  `xs` over its words, where it was `2xs`. The Body's annotations menu now shows the
  picture over its words too, its words in `.clover-annotations-text`, which carries their
  `lang`. A hotspot's popover sets its words from the start of the line (left, or right in
  a language written right to left), where the hotspot's button had centered them. Set
  `--clover-items-height` around the list to change both:

  ```css
  .clover-panel {
    --clover-items-height: 10rem;
  }
  ```

- **Annotations loads its pages as the reader reaches them.** With `scope="all"` (the
  default, and the Panel's), Annotations fetched every Canvas's referenced annotation
  pages as it mounted, which for a Manifest of many pages is many requests at once. It now
  fetches them in order up to the Canvas in view (or the annotation picked), and the next
  as the list's end comes into view, so the list grows as it is read. A page whose own
  script needs every annotation at once can still call `clover.holdAllAnnotationPages()`,
  or give the Root `annotationPages="all"`.

- **Full screen ends the view's controls.** In the control cluster over a Canvas, Full
  screen now comes after Zoom, Rotate, Reset and Choice, left of the Canvas's own
  (Annotations, Place, About) and a page's own; it came after Zoom out. A stylesheet or
  test that reads the controls by their order (`.clover-canvas-controls > :nth-child(…)`)
  should read them by `data-button` instead:

  ```css
  .clover-canvas-controls > [data-button="full-page"] {
    /* … */
  }
  ```

- **A member's summary is muted.** Under a Collection member's label, in Items' lists (the
  Panel's Collection section, a pager's popup, a content state's targets), its summary now
  takes the muted text color (`--clover-color-primary-muted`), as its date does; it was
  the text's own color. Nothing to change on a page.

- **A list's pictures sit at the top of their rows.** In `Items layout="list"` (a
  Collection's members, Document's pages) each picture now lines up with the top of its
  label, where it was centered beside it, so a long label, or a member's date and summary,
  runs down beside it. Nothing to change on a page.

- **An animation runs on its Canvas's time.** A Canvas whose paintings are timed (a
  Muybridge plate's frames; Cookbook 0489's image, video and texts over three minutes) now
  plays over its own `duration`, as a recording does: its bar's slider seeks over that
  time ("Seek", where it was "Frame", saying the time and the frame showing), each frame's
  start is a gap in it, as a chapter's is, and the time shows beside the buttons. The bar
  reads as a video's: Play first, then Repeat, Mute where a frame plays sound, and the
  time; at its end which frame shows, as a figure ("4 / 5", shown and read alike, its
  menu, named Chapters, opening within the Body as the chapters' does), then Previous and
  Next, named so (Clover's `commonPrevious` and `commonNext`, as Search's steps are), which
  step to where the frame before or after starts. Over the seek bar, the time under the
  pointer shows in the chapters' popover, alone; where the whole runs under ten seconds (a
  Muybridge plate's second), times show their tenths ("0:00.6 / 0:01.0"). The word
  "frame" is gone from the bar:
  so are the `framePosition`, `framePrevious`, `frameNext` and `frameSeek` strings from
  Clover's locales; a page that gave its own can drop them. Each frame shows for its own
  span (`#t=start,end`), so frames timed together show together (0489's image and video,
  11 s to 42 s); one with no end shows until the next starts, as before. The frames menu is
  unchanged. A frame that paints a video or sound plays on that clock, from its own start
  when its frame begins, and in its region (0489's clock over the image), with a Mute in
  the bar; one that starts itself (`auto-advance`) starts muted (WCAG 1.4.2). Text painted
  at a time (0489's "Press Play") is drawn in its region, as large as fits it, since IIIF's
  HTML keeps no `style`, and is read outside the picture by assistive technology. Nothing
  to change on a page; a test that looked for the slider named "Frame" looks for "Seek".
  It adds 0.1 kB to the Viewer's first view in its Default template (93.8 to 93.9 kB) and
  less to a Canvas's (42.9 kB still); the video and the text load with the animation's own
  code. The budgets are raised to match.

### Fixed

- **A chapter's stretch meets its gaps on the seek bar.** The stretch drawn out for the
  chapter under the pointer, or marked from `Contents`, and the popover over it were
  placed across the whole bar, while the gaps between chapters, and the time read under
  the pointer, follow the thumb's travel (the bar less the thumb's width). The two parted
  toward either end, up to half a thumb, so late chapters were marked short of their gaps
  and early ones past them. All of them are now placed as the thumb travels, as is the
  popover a frame animation's bar shows for keyboard focus. Nothing to change on a page.

- **A start time is kept.** A Manifest's `start` that points into a recording with a
  `PointSelector` (Cookbook 0015: `"t": 120.5`, which the upgrader writes as Presentation
  4's `instant`) opened at the beginning, as a `PointSelector` was read as a point in space
  only. Its time is now read, with or without `x` and `y`, so the recording opens there,
  as a `start` naming a Canvas opens that Canvas. An annotation's `PointSelector` with a
  time keeps it too. Nothing to change on a page.

- **A video on a Canvas with no size shows.** A Canvas that gives a `duration` and no
  `width` or `height` (Cookbook 0015, which Presentation 4 reads as a Timeline) gave its
  video nowhere to be drawn: its sound played over an empty Body. It is now drawn at its
  own frame size, framed in the Body as any video is. Nothing to change on a page.

- **No paragraph inside a paragraph, a span or a heading.** Where a part drew a value in
  an element that may hold only inline content (Summary's `p`, Value's `span`, a heading
  given as `as`) and the value, IIIF HTML or Markdown, brought blocks of its own
  (Cookbook 0007: a summary of `<p>…</p>`), the page held a `p` inside a `p` or a `span`.
  Such a value is now drawn in a `div`, its class and props unchanged (`.clover-summary`,
  `.clover-value`), its paragraphs inside; a value of inline markup keeps its element. A
  page styling the element by its tag (`p.clover-summary`) styles the class instead:

  ```css
  .clover-summary {
    /* … */
  }
  ```

- **Malformed IIIF HTML is tidied after it is repaired.** Clover's sanitizer reads a value
  with the browser's own HTML parser, which closes what is left open and drops stray
  closings, then keeps only IIIF's allowed markup. Three things that left behind are now
  tidied: a stray `</p>` no longer makes an empty paragraph; where a block IIIF does not
  allow is dropped (`<h1>`, `<div>`, a list), a space keeps its words apart from the next
  ("Heading emph", not "Headingemph"); and an image whose address was removed (not
  `http(s)`) goes, with a paragraph it alone filled. Space runs are one space, and a value
  has none at either end. An image its publisher gave no `alt` (Cookbook 0007: a license
  badge beside its link) is given an empty one, decorative, so a screen reader no longer
  reads it by its file name; an `alt` given is kept. But an image that is all a link
  holds (Cookbook 0008: the badge as the license's link) names the link, so it is never
  decorative: it takes the link's `title` (which IIIF does not allow, and which is then
  dropped), else the host the link goes to (a mail link's address), so no link is left
  without a name. Nothing to change on a page.

- **A Choice of recordings skips the formats the browser cannot play.** Where a Canvas
  paints a `Choice` of recordings of one sound or film (Cookbook 0434: ALAC, MP3, FLAC,
  Ogg, MPEG-2 and WAV), its control now lists disabled, faded (`label[data-disabled]`),
  each item the browser says it cannot play (`canPlayType` on its `format` answering
  neither "probably" nor "maybe": ALAC, in Chrome), and the Choice starts on its first
  item, or, where that one is disabled, walks down to the next that is not (MP3 here),
  where it started on the first and said "This audio could not be loaded." An item with
  no `format`, HLS (which Clover plays itself) and every item where the browser has no
  `canPlayType` stay offered. An item the browser says it can play may still fail (0434's
  MPEG-2, given as `audio/mpeg`); it says so when chosen, as before. Nothing to change on
  a page.

- **No key warning from the annotations menu.** Opening the Body's annotations menu in a
  page built with Next logged React's "Each child in a list should have a unique key"
  warning, as Next's compiler made each of its groups with `createElement`. Nothing to
  change on a page.

- **Full screen takes the whole Viewer again.** Since 4.0.0-beta.0, Full screen over a
  Canvas in a template put the Canvas alone in full screen, so the reader could not go on
  to other pages in Items or read the Panel there. It now takes the Root the Canvas (or a
  Scene, or a recording's transport) is in: a template's Viewer, its header, Items and
  Panel included, or a page's own layout. A Canvas on its own goes full screen itself, as
  before, and a Canvas in a dialog in the Root (the Gallery's lightbox) too. In full
  screen the Root has Clover's background and scrolls where the screen is too short, the
  Default template fills the screen, and the first Body in it shows "Exit full screen" at
  its top left, as a Canvas full screen on its own does (marked `data-exit` on the
  Canvas's figure, which reveals it). A recording's Full screen in its transport now
  reads "Exit full screen" in full screen there too. A page that styles its full-screen
  Canvas (`.clover-canvas:fullscreen`, `[data-fullscreen="true"]`) inside a Root styles
  the Root instead:

  ```css
  .clover-root:fullscreen {
    /* … */
  }
  ```

- **A Canvas full screen keeps its ground.** A Canvas full screen on its own took the
  page's plain background, losing the translucent wash it has on the page. It keeps the
  wash now, over the page's background, as it looks on the page. The wash is a custom
  property, `--clover-canvas-wash` (default `#0001`), set on `.clover-canvas`: a page
  that sets the Canvas's `background-color` can set it there instead, so full screen
  keeps that too:

  ```css
  .clover-canvas {
    --clover-canvas-wash: #0002;
  }
  ```

- **A Canvas that paints nothing is held still and named in its Body.** A lone Canvas with
  nothing painted on it (Cookbook 0283: a page missing from a book, its `items` empty) was
  offered as a picture to explore: a "zoomable image" with the camera's keys, and Zoom,
  Rotate and Reset over nothing. It is now held still, as a lone recording is: no camera
  keys, gestures or role description, and only About and Annotations among its controls:
  no way into full screen. Reached in full screen, it keeps full screen, and its control
  as the way out; pressed, the control goes and focus moves to the Canvas. Its name, its label else its Manifest's, shows in the middle of the Body,
  drawn as the note a Body that could not load shows (a new class, `clover-body-note`),
  and nothing shows where it has none. Nothing to change on a page.

- **An annotation whose body is a `SpecificResource` shows its words.** Where an
  annotation's body is a `SpecificResource` holding its words as its `source` (Cookbook
  0045: each comment given a `styleClass`), the words were not read, so the annotation was
  neither listed nor drawn. They are now read as any `TextualBody` is (and an image or
  place so held, as one given directly). Its `styleClass` and the annotation's
  `stylesheet` are not applied, on purpose: a resource's CSS could override Clover's
  interface, and the page around it, and with them the accessibility the interface keeps.
  Nothing to change on a page.

- **Another Manifest's Canvas opens fitted, though it shares an id.** Two Manifests may
  give their Canvases one id (Cookbook 0230's two maps are each `…/canvas/p1`, one 1286
  pixels wide, the other 5212): moving from one to the other kept the first's view, so the
  second opened zoomed in four times. A Canvas is now told apart by its Manifest too, and
  framed afresh. Nothing to change on a page.

- **A place an annotation tags is listed and framed on its page.** An annotation whose body
  is a GeoJSON `Feature` (Cookbook 0139: a map in a pamphlet, tagged with where it shows)
  drew on the Map alone: no text, so the Annotations list and the Canvas left it out. It
  is now an entry named by its feature's `label` (else its annotation's), its region drawn
  and named on the Canvas, and pressing its place on the Map, or in the list under it,
  selects it, so the Canvas frames its region. Picked on the Canvas (or anywhere), the
  Canvas opens a box of it as it opens its information, one popup at a time: its name
  over a Map of just its place, framed on it, closed by its Close, by Escape, or as
  another popup opens, and open again as a place is picked, the same one too; its code and MapLibre
  load only as a first place is picked. Its body reads as a place
  (`AnnotationBodyEntry`'s new `place`, with its `label`); a feature without a name stays
  the Map's alone. A Map's feature carries its annotation's id (`annotationId` in its
  `properties`). Nothing to change on a page.

- **The Map's controls are Clover's.** MapLibre's zoom buttons, its credits' ⓘ and a
  place's popup were MapLibre's own (white squares, the browser's tooltips): they are now
  drawn as Clover's round controls, each with Clover's glyph and popover (`Tip`, in the
  reader's language, in place of MapLibre's `title`), the credits and a place's name on a
  popover's ground, and the controls `--clover-inset` in from the map's edges and `s`
  apart, as the Canvas's are: zoom in and out in a row at its lower left (they were a
  column at its upper right), the credits' ⓘ at its lower right. The credits' ⓘ is smaller, About's Download's size, in the
  map's lower right corner at that inset; opened, their words show beside it on a
  popover's ground, level with its foot, so the ⓘ never moves, and its own popover is put
  away meanwhile. A new `credits` prop (`credits="false"` on `<clover-map>`) leaves them
  out: a basemap's license may ask for its credits, so give them on the page yourself
  first. A place's name behaves
  as a hotspot's on the Canvas: shown while the pointer is over the place, hung `xs` off
  the side of it with more room, with no arrow, kept inside the map, and held for the
  place picked until another is pointed at, a press off the places, or Escape (WCAG
  1.4.13), or until the places change (another Canvas or member opened), but for a place
  the new ones still hold; where neither side has room, it moves over the place, to its edge in sight. A
  place is drawn as a hotspot is: at rest a dark edge under a light line, with nothing laid
  over it (simplestyle's `fill` and `stroke` still color what they name); active (pointed
  at, picked, or its annotation pointed at or picked on the Canvas or in Annotations) a
  wider dark edge and light line with the accent on them, and a point an accent dot in a
  light ring, banded in the accent while active, found by a press within 24px (WCAG 2.5.8).
  Pointing at a place points at its annotation too, so its hotspot and its entry light.
  The map takes the page's type, as every part does, over MapLibre's own 12px
  Helvetica, and its links the accent's text. A polygon's ring written open (0139's four
  corners) is closed, so its edge goes all the way round. Nothing to change on a page.

- **A chapter ends where its Range does.** A recording's chapter stayed the one playing
  until the next began, so past the last one's end (the Nuremberg reel's last Range ends
  at 10:00.4, the film at 11:11) the seek bar's title, its popover and the stretch drawn
  out, and the entry marked in Contents, all named it still. Past its end, with no other
  begun, none plays now: the popover over that stretch shows its time alone, and the seek
  bar is cut where a chapter begins or ends with none to follow, so the stretch no chapter
  covers stands apart (the reel's first, before 0:12.5, too). A chapter with no end of its
  own plays until the next begins, as before. Nothing to change on a page. With the seek
  bar's reading of the pointer (below), it adds 0.2 kB to the transport a Canvas or
  Timeline draws for its recording, loaded with it: measured, a Timeline's first view
  (41.6 to 41.8 kB), whose transport draws at once; a Canvas's, measured on an image,
  loads none. The budget is raised to match.

- **The seek bar reads the time under the pointer where its thumb would stand.** A
  recording's seek bar read the pointer across its whole width, while its thumb travels
  it less its own width, so the time and chapter in its popover ran a little early toward
  the end. Its chapters' gaps are placed the same way now, and the disk kept around the
  thumb is the thumb's own size (its focus ring's while focused), so a gap no longer
  narrows as the thumb comes near. Nothing to change on a page.

- **Text in a language written right to left is written so.** Wherever Clover marks
  text with its `lang`, its own strings in a language it is given (through
  `initCloverI18n`'s `resources`) and IIIF text alike (the parts' labels, summaries and
  metadata, Items, Contents, annotations, chapters, the Map's names), a language written
  right to left (Arabic, Hebrew, Persian, Urdu…, or a script so written, `ku-Arab`) now
  carries `dir="rtl"` too. Only Markup's values did before. Text in a language written left
  to right still takes the page's direction, and fields (the search field, the seek and
  volume sliders) keep theirs. Nothing to change on a page. It adds up to 0.2 kB where
  parts show text (a page of a `<clover-root>` and a `<clover-label>`, 33.3 to 33.5 kB; a
  Canvas's first view 42.7 to 42.9 kB; the Viewer's in its Default template 93.7 to
  93.8 kB); the budgets are raised to match.

- **A Collection's `viewingDirection` orders its members.** Items listing a Collection's
  members, in a `Root` or alone, ran them left to right whatever the Collection said; a
  standalone Items ignored a Manifest's too. They now run right to left where the
  resource is read so, as a Root's views do, the arrow keys and the pager's steps with
  them.

- **An annotation written in several languages reads in the reader's.** A body that is a
  `Choice` of the same words in several languages (Cookbook 0346: a comment in English and
  in Japanese) showed its first item, whatever the language. It now shows the item in the
  Root's language, chosen as any IIIF text is: in the Annotations list, the hotspot's name
  and tip, and the Canvas's caption, each marked with its `lang`. `entry.bodies` now holds
  every item of a `Choice`, each with the choice's place (`choice`, on
  `AnnotationBodyEntry`). A `renderEntry` that draws every body now draws each language;
  draw one body of each `choice`:

  ```jsx
  const renderEntry = (entry) =>
    entry.bodies
      .filter((body) => body.value)
      .filter(
        (body, index, all) =>
          body.choice === undefined ||
          all.findIndex((each) => each.choice === body.choice) === index,
      )
      .map((body, index) => <p key={index}>{body.value}</p>);
  ```

  Keeping the items adds less than 0.1 kB to every first view (the Viewer's in its Default
  template 93.6 to 93.7 kB); the budgets are raised to match.

- **A chapter on another Canvas arrives at its moment, playing.** Choosing an entry in
  Contents that starts on a Canvas other than the one shown (Cookbook 0065: an opera's
  acts on two Canvases) went there at 0:00: its time was set on the element of the
  Canvas being left, emptied as it went. It now waits for the new Canvas's own, and plays
  from there, as a press on a time does on the Canvas already playing. A Transcript cue
  pressed behind a placeholder plays from its time too. Nothing to change on a page.
- **A point annotation is pressed within 24px.** A `PointSelector`'s marker on the Canvas
  (Cookbook 0135) is a 16px dot, which was all a press could find; it now takes presses in
  an `l` circle around it (25.9px at the default size, a `::before` on
  `.clover-canvas-annotation-point`), however close another point is (WCAG 2.5.8). It
  looks the same.
- **"Find on the image" finds the annotation again.** Pressed for the annotation picked
  already, once the view had moved (zoomed, panned, reset), it did nothing; it frames it
  again, as the first press did, focus staying on it (Cookbook 0021). The Root has a
  channel for it, `found` (`clover.found`, on `<clover-root>` too): the annotation asked
  for, each time it is asked for (`selectAnnotation`), the one picked already among them.
- **A tag links to what it names.** A `tagging` (or `identifying`) annotation with a body
  that is a resource on the web, as Cookbook 0258 tags a fountain with its Wikidata
  entity beside its name, lists that resource as a link ("Open the link", in a new tab),
  as a linking annotation's web page is. On the image the tag stays a tag.
- **A shape's annotation has its picture.** In Annotations, an annotation on a region
  shows a thumbnail of it; one on a shape (an `SvgSelector`, Cookbook 0261's outline of a
  fountain) had none. It now shows the box the shape fills, cut by the image server as a
  region is; the shape's reader loads only for one.
- **An Annotation Page added that the Manifest holds is listed once.** Opened by its
  Annotation Page (Cookbook 0306), whose Canvas's Manifest names that page too, Clover
  listed and drew every annotation twice: the page as added, and as the Manifest's. A page
  the Manifest holds already keeps its place there and is not added again.
- **A `no-nav` Range is no chapter.** Contents left a Range of `behavior` `no-nav` out
  (Cookbook 0229: a video's first 9 seconds), but the seek bar and its Chapters menu
  offered its stretch as an unnamed chapter at 0:00. `chaptersOf` now leaves it out too,
  keeping any Ranges under it, as Contents does. Nothing to change on a page.

- **`root.clover.contents()` is typed.** A `<clover-root>`'s `root.clover` has had
  `contents()`, the Manifest's table of contents as `Contents` draws it, but
  `@nulib/clover/web-components`' types left it out of `CloverRootApi`, so a typed page
  that called it failed to compile. It is declared now, with its entries' type,
  `CloverContentsEntry`: each Range's `id`, `label`, `canvasId`, `canvasIds`, its `time`
  or `region`, and its `children`. A page that calls it has nothing to change:

  ```ts
  const { clover } = document.querySelector("clover-root")!;
  for (const entry of clover?.contents() ?? []) console.log(entry.canvasId);
  ```

## [4.0.0-beta.1] - 2026-10-28

### Documentation

- **Sizes are now what a page fetches to its first view.** The figures the docs state
  counted only the chunks a page imports up front. A Viewer also loads the upgrader as
  it opens any Presentation 2 or 3 resource (7.8 kB gzipped), and the stylesheet was
  never counted. Each figure is now measured on the plainest resource of its kind (an
  image, MP4 audio, a model, a navPlace point) and leaves out React and the engines
  others make that load on demand (MapLibre and its worker, hls.js, three.js). In React,
  a template's figure includes the upgrader and its stylesheets, and a part's is its
  script alone. The Viewer in its Default template showing an image is 89.4 kB (was
  stated as 65.6 kB); a `<clover-viewer>` from its own entry is 97.9 kB (was 90.1 kB).
  Nothing in what the package ships changed. New budgets hold the first-view figures
  (`*FirstViewGzip` in `build/size-budget.json`), and the Viewer's element pages' budgets
  rise by the upgrader. `npm run check:first-view -w @nulib/clover` opens each page in
  Chrome and fails if a figure differs from what it fetched.

### Fixed

- **A map draws its places in any bundler, with no setup.** In an app built with Vite,
  webpack, Next or Turbopack, `Map` and the Viewer's Map section drew only the basemap,
  at world zoom: MapLibre's worker could not find the module it imports once the
  bundler had moved MapLibre's files, so every navPlace place and georeferenced overlay
  silently went missing. Clover now brings the worker, bundled into one script, and
  starts it from a `blob:` URL the first time a map shows (it loads with MapLibre, never
  before). Remove the `setMapWorkerUrl` call and the worker files you copied, unless
  your Content Security Policy refuses `blob:` workers, in which case keep serving the
  worker yourself as before:

  ```js
  // Only where `worker-src` does not allow blob:
  import { setMapWorkerUrl } from "@nulib/clover";
  setMapWorkerUrl("/static/maplibre-gl-worker.mjs");
  ```

- **The Document template's page count stays on one line.** The thumbnails' toggle
  broke "1 / 17" in two and grew over the first thumbnail.
- **The type declarations compile with `skipLibCheck: false`.** They declared `Canvas`,
  `Collection` and `Json` twice, and `@nulib/clover/map`'s used `Manifest` and
  `Collection` without importing them, so a project that skips library checks read
  `hasMapData`, `navPlaceOf` and `georeferencesOf`'s arguments as `any`. The
  `Presentation4Canvas`, `Presentation4Collection`, `Presentation4Scene` and
  `Presentation4Timeline` types, documented but missing from the declarations, are now
  exported.
- **No more "ResizeObserver loop completed with undelivered notifications."** A Viewer's
  pages raised that error as they loaded, so error trackers logged it: the Panel's About
  and `ReadMore` rewrote their layout within the browser's resize report, and `Split`'s
  separator set its value there, which the web components (Preact) render at once. All
  three now measure a frame later.

### Changed

- **`maplibre-gl` is pinned to 6.11.1**, the MapLibre the bundled worker is built from,
  whose messages it reads. A page that brings another MapLibre serves that one's worker
  with `setMapWorkerUrl`; Clover says so in the console.

## [4.0.0-beta.0] - 2026-10-27

### Added

- **Finding in a transcript (Mat, 2026-10-26).** `Transcript` has a field over its
  captions that finds words as they are typed: the cues with them marked (case aside) and
  counted, the first current, and Previous, Next or Enter going through them, each
  seeking the recording there, as a press on a cue does, and bringing it into view.
  Nothing moves while typing. It is drawn as Search's field and steps are (the same
  component, `clover-field-pill`, its size and its Search button; what it found inside
  it, "1 / 1" for one, "No results" for none). A long transcript is drawn 40
  cues at a time, the next as the list's end nears the view or focus reaches its last
  few, the cue playing and the match current always among them. It speaks in Search's
  own words ("Search", "Result 2 of 7", "7 results"), so no strings are new. A new prop,
  `find` (the element's `find` attribute), leaves the field out with `find={false}`;
  another, `sticky`, holds the field in view as the cues scroll under it, as Search's
  does; and `size`, as Search's. The Panel's Search and Transcript sections ask for
  both, the field `small` there, in the templates (Mat, 2026-10-26); alone, each part's
  field is `large`.

- **A search's hits show while its section is open (Mat, 2026-10-26).** In a `Panel`
  with a Search section, the hits are drawn on the Canvas only while that section is
  open: another section opened, they go, the query and its list kept, and they come back
  with it. The Panel sets the search set's visibility as its section opens and closes,
  so `clover.setSetVisible(SEARCH_SET_ID, …)` holds only until it next does.

- **Search takes focus as its section opens (Mat, 2026-10-26).** In an accordion, a
  press that opens Search's section puts focus in its field, there to type into. A
  section opened any other way (a search from elsewhere, a controlled `value`) leaves
  focus where it is. `Sections` gives its content `useSectionOpened()`, a count of the
  reader's presses that opened it.

- **A search opens the Panel's Search section (Mat, 2026-10-26).** A search started
  anywhere but that section (the Root's `searchQuery`, given or changed, or
  `clover.search()`) opens Search in a `Panel`, ahead of `defaultValue`, so the hits
  drawn on the Canvas come with their list. Only the open section changes: focus stays
  where it is, a Panel that is shut stays shut and opens on Search when it shows, a
  section the reader leaves stays left until another query, and a controlled `value` is
  never changed. Nothing to do, unless a `defaultValue` should win over a query: control
  the section with `value` and `onValueChange` instead.

- **Previous and Next through a search's results (Mat, 2026-10-26).** `Search` shows,
  inside its field before its clear, what the search found: the hit current over the
  total ("3 / 11"; one is "1 / 1"), then Previous and Next, small, drawn as Annotations'
  language codes are; or "No results". They go in order, across Canvases, each to its
  hit, framing it and bringing it into view in the list. Results go to their first hit
  as they arrive, as find in a page does (the Canvas moves, never focus), so the count
  reads "1 / 11". The status under the field ("11 results") is for assistive technology
  alone, still announced; "Loading…" and a failure show. Assistive technology hears
  "Result 3 of 11" as the current hit changes, a new string, `contentSearchPosition`, in
  every locale. A new prop, `sticky` (an attribute of `<clover-search>` too), holds the
  field in view as the hits scroll under it, under the accordion's headings or at the
  top of the box that scrolls them (`--clover-content-search-top` to set it lower), the
  hits fading into it as they pass under. The Panel's own Search section uses it. A long answer (a common word: hundreds of hits) is drawn 40 hits at
  a time, the next as the list's end nears the view or focus reaches its last few, the
  current hit always among them; each laid out and painted only near view.

- **Annotations in several languages (Mat, 2026-10-25).** Where a layer gives the same
  words as separate annotations, one per language (a transcription and its translation,
  as Northwestern's Maktaba publishes them), `Annotations` lists one language at a time,
  offered by their codes at the end of the layer's header ("AR", "EN"), drawn as the
  Transcript's are: native radios in a group named "Language", each named by its code
  and then its language's own name in that language ("AR العربية"), which its popover
  shows. It starts on the Root's `language`, else the reader's, as IIIF text is chosen;
  annotations in no language show whichever is chosen. Nothing changes where a layer is
  in one language, or where each annotation holds all of its languages. One string,
  `annotationsLanguage`, in every locale. With right-to-left text (below), it adds about
  0.18 kB gzip wherever Annotations is, so budgets are raised for it: Default's page to
  68.9 kB, Document's to 71.4, Gallery's to 59.9, a layout of the containers to 110.4, a
  `<clover-viewer>` page to 111.3 (its own entry 92.8), and
  `<clover-viewer template="document">` to 117.6.

  ```jsx
  <Clover.Root iiifContent={manuscript} language="ar">
    <Clover.Body />
    <Clover.Annotations />
  </Clover.Root>
  ```

- **Right-to-left text (Mat, 2026-10-25).** IIIF text in a language written right to
  left (Arabic, Hebrew, Persian, Urdu…, or a right-to-left script subtag) carries
  `dir="rtl"` beside its `lang`, wherever Clover shows a value (`Summary`, `Metadata`,
  annotations, captions' information), so it aligns and orders as it is written. Other
  text carries no `dir` and takes the page's.

- **`partOf` on `Canvas` and `Timeline` (Mat, 2026-10-24).** What the view is part of,
  named under its title where a lone recording plays as a player (below): the Manifest's
  label by default, inside a `Root` or given `iiifContent`.

- **`Provider` and `Logo`: IIIF's `provider`, and the `logo` on each (Mat, 2026-10-24).**
  `Clover.Provider` (`<clover-provider>`) lists who provided the resource, each
  provider's logo and name linked to its homepage. It is a compound part: what it holds is
  drawn once for each provider, and the parts in it read that provider rather than the
  resource: `Logo` its logo, `Label` its name, `Homepage`, `SeeAlso` and `Id` its links. A
  part of your own reads it with `useProvider()`. `Clover.Logo` (`<clover-logo>`) draws a
  provider's logo, `--clover-logo-height` tall (1.618rem), its `alt` the provider's name.
  About shows the providers, under "Provider", after the required statement, and the
  Default template's header and the Document template's toolbar end with each one's logo,
  linked. Two strings, `aboutProvider` and `logo`, in every locale. Budgets raised for
  them, about 1.1 kB gzip wherever About is and 0.25 kB where the property parts read a
  provider: Default's page to 68.1 kB, Document's to 70.4, a layout of the containers to
  109.2, the four parts' page to 94.5, a Label's to 32.7, a `<clover-viewer>` page to
  110.1 (its own entry 91.8), `<clover-viewer template="document">` to 116.2, the
  elements' entry to 5.55 (two more elements), and `styles.css` to 12.76 (with the
  Scene's cel-shaded disc).

  ```jsx
  <Clover.Provider>
    <Clover.Logo />
  </Clover.Provider>
  ```

  ```html
  <clover-provider><clover-logo></clover-logo></clover-provider>
  ```

- **`Timeline` and `Scene`, Presentation 4's other containers.** `Body` draws a Timeline
  view with `Timeline` and a Scene view with `Scene`, each loaded the first time such a
  view shows, so the Viewer's templates play sound and draw 3D with no prop; a renderer of
  yours (`renderers`) still goes first. Both work alone too, and as elements,
  `<clover-timeline>` and `<clover-scene>`:

  ```jsx
  <Clover.Timeline iiifContent="https://iiif.io/api/cookbook/recipe/0002-mvm-audio/v4/manifest.json" />
  <Clover.Scene iiifContent="https://iiif.io/api/cookbook/recipe/0608-mvm-3d/v4/manifest.json" />
  ```

  - `Timeline` plays a Timeline (sound) in Canvas's view, with its transport, captions,
    chapters, annotations on its time and its accompanying or placeholder Canvas: what
    Canvas gave sound before, so a page of sound loads what a Canvas alone does (38.1 kB
    gzip). A Presentation 3 Canvas of sound alone upgrades to a Timeline, so it plays
    with it too. Sound with no picture, nor a placeholder showing, shows its label in the
    Body, which was blank (`.clover-canvas-sound-label`, hidden from assistive
    technology, as the Body is named by the same words).
  - `Scene` draws a Scene's glTF models (`model/gltf-binary`, `model/gltf+json`), each at
    its target's `PointSelector`, after its transforms, lit as a neutral room lights them
    and framed by a default camera, as Cookbook 0608 asks. A drag turns them and a pinch
    zooms; so do its controls and its keys on the focused view (the arrows, R, Shift+R,
    plus, minus, 0). Its controls are in the Body's lower right
    (`.clover-scene-navigation`), over a shade rising from its foot, coming and going as
    Canvas's do: zoom and full screen in a row, ending beside a pad that turns them
    (`.clover-scene-rotate`, a group named "Rotate"): at its center a disc to drag, as the
    view is dragged (`.clover-scene-rotate-disc`, a ball in the accent, cel-shaded, flat
    tones with crisp edges, a step lighter and larger while it is pointed at, held, or the
    view turns, a globe across it that
    turns with the models and shows where their front is), around it each way on the side
    it turns toward, Clover's caret pointing its way, a press a step and held to keep
    turning, and in its last corner Reset view, as Canvas's. The top right keeps the `i`
    and a host's own controls. `controlButtons` replaces any of its buttons as it does the
    cluster's. It loads 15.6 kB gzip up front, and its drawing the first time a Scene
    comes near the window. It takes its WebGL context in turn with the page's Canvases.
  - `three` is a dependency, imported only by the drawing `engine="three"` loads.
  - Its drawing is Clover's own WebGL2 glTF renderer (`lib/gltf/`), as Canvas draws
    images: 8.0 kB gzip, loaded when a Scene first comes near the window. It draws glTF
    2.0's core, unlit materials and a material's IOR and specular; a model that requires
    anything else (Draco, Meshopt, KTX2) says so in an alert. Scenes showing one model at
    once share one download of it, and the camera frames the model's points as placed,
    not its boxes turned. **`engine="three"`**
    (`<clover-scene engine="three">`) draws with three.js instead, 158.3 kB loaded only
    for a Scene that asks for it, for compressed models, animations and glTF's material
    extensions.

    ```jsx
    <Clover.Scene iiifContent={url} engine="three" />
    ```

  - Budgets: `timelineInitialGzip` 38.2, `sceneInitialGzip` 14.4, `sceneOnDemandGzip`
    160 and `sceneCloverOnDemandGzip` 8.3 kB; and, for the label a sound with no picture
    shows, `webComponentsGzip` 108.8 (`<clover-viewer>` 108,533 B), `canvasElementGzip`
    79.3 (`<clover-canvas>` alone, 79,061 B) and `documentElementGzip` 114.9 kB (114,636
    B).

- **Sound's Presentation 4 body, `Audio`, plays**, as Presentation 3's `Sound` did. The
  Cookbook's recipes in Presentation 4 paint `Audio`; until now a Canvas or Timeline
  painting one showed nothing.

- **`root.clover.contents()`: the table of contents, for a page's script.** The same
  entries React's `tableOfContents` gives and `Contents` draws (each its `label`, the
  `canvasId` it goes to, its `time` or `region`, and its `children`), so a web components
  page can draw a table of contents of its own:

  ```html
  <script type="module">
    const root = document.querySelector("clover-root");
    root.addEventListener("clover-ready", () => {
      root.clover.subscribe(() => {
        const entries = root.clover.contents();
      });
    });
  </script>
  ```

  The root carries the table of contents' code now, which a page with only labels, or a
  `<clover-canvas>` alone, did not load: 0.9 kB more on each (budgets 32.1 and 77.7 kB),
  and a little less on the pages that draw `Contents`, which shared it later.

- **`@nulib/clover/web-components/viewer`: `<clover-viewer>` alone, built whole.** A page
  that shows a Viewer and nothing else of Clover's can load this entry instead of the one
  for every element: 90.6 kB gzip in four files, where the other loads 107.5 kB in 39 for
  the same page, its code cut into the chunks the elements share. Load one entry on a
  page, not both: each brings its own copy of Clover. `index.umd.js` loads it from a
  classic script, as the main entry's does; `sizes.json` records it
  (`viewerEntryGzip`), held to 90.6 kB. `viewer/` holds only the Viewer's own files and
  loads the 20 it has in common with the main entry (MapLibre and its worker, hls.js,
  DOMPurify, the languages and a few small modules) from the folder above, so the package
  is 0.49 MB gzip lighter and a page loads what it did. If you serve Clover's files
  yourself, copy the whole `web-components` folder, not `viewer/` alone.

  ```html
  <script src=".../web-components/viewer/index.umd.js"></script>
  <clover-viewer
    iiif-content="https://example.org/manifest.json"
  ></clover-viewer>
  ```

- **`<clover-read-more>`, `oneOpen` and more of React's on the elements.** Every part
  `@nulib/clover` exports is now an element too: `<clover-read-more>` gives text of your
  own (its one child, clamped by your CSS) the "Read more" `ReadMore` gives, and
  `root.clover.oneOpen(close)` joins a popup of yours to Clover's, which open one at a
  time, as `useOneOpen` does (it returns what to call as yours closes). `controls` is a
  property of `<clover-body>` and `<clover-canvas>` too, for the object Canvas takes
  (`{ rotation: false }`), and `<clover-viewer>` takes `annotations` (an attribute, or a
  property) and `request`, as the Viewer does.

  ```html
  <clover-read-more>
    <p class="my-note">…</p>
  </clover-read-more>
  ```

- **Parts of your own, as elements.** A page's script reads a `<clover-root>` as a React
  part reads its `Root` with Clover's hooks: once the root has loaded, `root.clover` is its
  Clover (sent with `clover-ready`), each hook a method of the same name
  (`useNavigation()` is `navigation()`), with `state` and `subscribe`, the actions, the
  channels, and `localize`, `t` and `langOf`. `<clover-canvas>` and `<clover-body>`
  keep their Canvas's handle as `handle` once the view is laid out, as `onReady` hands it
  in React, and send `clover-ready` too; a `clover-ready` does not bubble. `renderers` on
  a `<clover-root>`, `<clover-body>` or `<clover-viewer>` draws views of your own
  without React: each claims views by `canvasId`, `format` or `match`, and
  `render(container, view)` draws one, returning what undoes it. `controlButtons` on a
  `<clover-body>` or `<clover-canvas>` replaces a control with a button you make,
  which Clover names, keys, wires and gives its popover; a `<button>` in a
  `<clover-body>` is one of its controls; and `<clover-tip label keys>`, in a button
  of yours, shows Clover's popover, as `<Clover.Tip>` does. `<clover-body>` also takes
  `placeholder`, `animate-annotations`, `options` and the Canvas's events. The types
  declare `CloverRootApi`, `CloverCanvasHandle`, `CloverRenderer` and
  `CloverControlButtons`.

  ```js
  root.addEventListener("clover-ready", () => {
    root.clover.subscribe(() => {
      const { position, total } = root.clover.navigation();
      where.textContent = `View ${position + 1} of ${total}`;
    });
  });
  ```

- **`<clover-canvas>`, and `<clover-viewer>` in every template.** `<clover-canvas>` is
  Clover's renderer as an element. Alone, it draws what it is given: a IIIF resource by
  `iiif-content` (a Manifest gives its first Canvas), an image by `src` (with `tiled`, a
  IIIF Image service), or Canvases as its `canvases` property; inside a `<clover-root>`,
  given nothing, the root's view. It takes `label`, `controls`, `navigator`,
  `placeholder`, `viewing-direction` and `animate-annotations`, and sends
  `clover-annotation-select`, `clover-annotation-active`, `clover-caption-change` and
  `clover-ended`. `<clover-viewer template="document">` or `"gallery"` shows that
  template, which loads the first time one is shown, its styles beside it (Default's
  come with the element), with each template's own attributes: `panel-open`,
  `panel-layout` and `storage-key` (Default and Document; `"false"` forgets the widths),
  `fill` (Default), `sidebar-open` (Document) and `size` (Gallery). A template ignores
  another's.

  ```html
  <clover-viewer
    template="gallery"
    size="12rem"
    iiif-content="…"
  ></clover-viewer>
  <clover-canvas iiif-content="…" style="height: 60vh"></clover-canvas>
  ```

- **The containers as elements**: `<clover-panel>` and its `<clover-tab>`s,
  `<clover-panel-toggle>`, and the Split's `<clover-split>`, `<clover-split-pane>` and
  `<clover-split-handle>`, so a layout as `Default`'s is written in HTML too. The panel
  has the sections Clover has data for, or a tab for each `<clover-tab value label>` in
  it, in their order; a tab's content moves into its section when the section first
  opens, and a `slot="label"` child gives its label markup. `value` is the tab it opens
  on (changed later, it shows that tab), the reader's choice sends
  `clover-value-change`, and `closable` gives it a close button, which sends
  `clover-close` (cancelable) and hides what its toggle shows. A `<clover-panel-toggle
controls="id">` in a `<clover-body>` is one of the Body's controls; elsewhere, a
  button of its own. Its target is open while it is not `hidden` (write `hidden` on the
  panel to start it shut), and each press sends `clover-open-change` (cancelable). The
  Split's elements are the panes and bars themselves, with `Split`'s sizes, storage,
  clicks, drags and keys (`storage-key`; a pane's `size`, `min`, `max`, `name`); a
  handle is named "Resize panels", or by its own `aria-label`, and hides with the pane it
  sizes.

  ```html
  <clover-split storage-key="my-layout">
    <clover-split-pane min="16rem">
      <clover-body>
        <clover-panel-toggle controls="panel-pane"></clover-panel-toggle>
      </clover-body>
    </clover-split-pane>
    <clover-split-handle></clover-split-handle>
    <clover-split-pane id="panel-pane" size="24rem" min="14rem">
      <clover-panel></clover-panel>
    </clover-split-pane>
  </clover-split>
  ```

- **Slots and function properties on the elements.** `<clover-status>` shows a
  `slot="loading"` child while its root loads and a `slot="error"` child if it fails, in
  place of Clover's words, as copies kept in step. `renderValue` on `<clover-metadata>`,
  `renderEntry` on `<clover-annotations>` and `renderItem` on `<clover-items>` take a
  function that returns a node or text, as the React parts take one that returns an
  element. The manifest lists each element's slots.
- **Types and a Custom Elements Manifest for the web components.** The module declares
  every element in `HTMLElementTagNameMap` and every event, so
  `document.querySelector("clover-root")` is typed, and
  `@nulib/clover/web-components/custom-elements.json` (the package's `customElements`)
  gives each element's attributes, properties and events to editors and tools. Both are
  written from the elements' own specs.
- **Parts as elements,** from `@nulib/clover/web-components`, which defines
  them beside `<clover-viewer>`: `<clover-root>`, `<clover-body>`, `<clover-items>`,
  `<clover-previous>`, `<clover-position>`, `<clover-next>`, `<clover-status>`; a
  property each, `<clover-label>`, `<clover-thumbnail>`, `<clover-summary>`,
  `<clover-metadata>`, `<clover-required-statement>`, `<clover-rights>`,
  `<clover-homepage>`, `<clover-see-also>`, `<clover-rendering>`, `<clover-part-of>`,
  `<clover-id>` and `<clover-value>`; the panel's sections, each on its own,
  `<clover-about>`, `<clover-annotations>`, `<clover-collection>`,
  `<clover-collection-select>`, `<clover-contents>`, `<clover-search>`,
  `<clover-transcript>` and `<clover-download>`; and `<clover-map>`. They compose in a page's own HTML as the parts do in JSX: each
  draws its part into itself, inside the nearest `<clover-root>`, and the page's markup
  around and between them stays as written. One render tree serves every element on the
  page, so they share their root's state wherever they sit in it, and each element's ids
  are its own. `canvas-id` and `manifest-id` on a root say where it opens, and move the
  reader when changed; it sends `<clover-viewer>`'s events, `<clover-items>` and
  `<clover-map>` send `clover-select` (cancel it to keep a link from being followed), and
  `<clover-collection-select>` sends `clover-change`. A part of a root draws nothing
  outside one and says so in the console, as it does of an `aria-label` or `role` put
  on an element, a box no reader is told of. Data an attribute can
  carry is a URL or JSON in it (`annotations` on a root, `label` on a label), and
  anything else a property. The attributes are on Get started.
  The elements add `style[data-clover="elements"]`, their display rules, in
  `@layer clover`.

  ```html
  <clover-root iiif-content="https://example.org/manifest.json">
    <clover-label as="h2"></clover-label>
    <clover-body style="height: 60vh"></clover-body>
    <clover-items></clover-items>
  </clover-root>
  ```

- **`defaultManifestId` on `Root`, and so on the Viewer and every template:** in a
  Collection, the member to open first, as `defaultCanvasId` is the Canvas to start on.
  The reader moves on from it; `manifestId` still holds them there, for a host that
  moves them itself.

  ```jsx
  <Viewer iiifContent={collection} defaultManifestId={letter} />
  ```

- **`download` on `About`, `Panel` and `Default`.** `false` leaves the downloads out of
  About, as `Document`'s `download` leaves them out of its toolbar. On `<clover-viewer>`,
  `download="false"` passes it, and so does what Get started said: it did nothing, since
  `Default` has no Download of its own.

  ```jsx
  <Viewer iiifContent={url} template={Default} download={false} />
  ```

- **`Clover.useUniqueId()`, for a part of your own.** An id unique on the page across
  Clover's roots, React's or `<clover-viewer>`'s, which Clover's parts now use where they
  used React's `useId`. Use it for an id your part's labels or `aria-controls` point at.

  ```jsx
  const id = Clover.useUniqueId();
  ```

- **`Clover.titled(level, id)`, for a layout of your own.** A title at a heading level
  and the group it heads: to `h6`, the heading (`as`); past it, a `p` with `id`, and
  `role="group"` with `aria-labelledby` for the element around what it heads, as Clover's
  own parts and templates do (see Changed).

  ```jsx
  const title = Clover.titled(headingLevel, "my-title");
  <Clover.Root iiifContent={url} {...title.group}>
    <Clover.Label as={title.as} {...title.title} />
  </Clover.Root>;
  ```

- **`--clover-color-accent-text`, the accent for text.** Links, Read more, the selected
  item's label, Download's links and the other text Clover draws in the accent read it,
  falling back to `--clover-color-accent`, so nothing changes unless you set it. On a
  dark page no one accent reads as text (4.5:1 on the ground) and stays dark enough
  under the round controls' white glyphs (4.5:1 on the accent): set this one lighter
  for text, and keep `--clover-color-accent` for rings and fills.

  ```css
  .dark {
    --clover-color-accent: #0f62fe;
    --clover-color-accent-text: #8fb4ff;
  }
  ```

  What Clover draws on the accent (a text button's label and the lightbox's close under
  the pointer, the Transcript's chosen file, and the eye that hides a set of annotations)
  is now `--clover-color-control-glyph` rather than `--clover-color-secondary`: the same
  white by default, and the pair a dark mode keeps 4.5:1 apart.

- **The package.** One entry, ES modules only, with named exports, so
  `import * as Clover from "@nulib/clover"` gives dot notation and tree-shakes. Styles
  ship as one stylesheet, `@nulib/clover/styles.css`, in `@layer clover`, so your own
  unlayered CSS wins. Import it once; components never inject CSS. Peers: React 18 or 19.
- **`groupViews`, `resolveBehavior` and `resolveDirection`**, the rules that group a
  Manifest's Canvases into views by `behavior` and lay them out by `viewingDirection`.
- **`initCloverI18n`**, as in 3.x. Clover ships en, es, fi, fr, nb, nn, no and pt.
  English is bundled; each other language is its own chunk, loaded the first time Clover
  is to speak it, so a page in English never fetches one. Until it arrives, Clover's
  words show in English, marked `lang="en"`, and change when it does. Unlike 3.x, Clover
  speaks the language of the page around it: without an `lng`, it reads the page's
  `<html lang>` first and the browser's languages after, so a French browser on an
  English page gets English, as the rest of that page is. IIIF text without a Root
  `language` follows the same order. To speak the reader's browser language whatever the
  page's, pass it yourself:

  ```js
  initCloverI18n({ lng: navigator.language });
  ```

  `initCloverI18n` returns the translator, whose `ready()` settles once the language it
  speaks has loaded. Await it where the strings must be in place before anything draws:
  a server render, or a test that reads them at once.

  ```js
  await initCloverI18n({ lng: "fr" }).ready();
  ```

  Twenty-seven of 3.x's strings that no part shows are gone (`sliderNext`,
  `canvasAnimationPlay`, `playerAnnounce…`, `share…` and others); a `resources` entry
  for one does nothing.

- **`Clover.Root` and its parts.** `Root` loads `iiifContent` and holds where the reader
  is; parts read from the nearest `Root`, wherever they sit in your markup.
  - `Body` draws the current view (a page, a spread, a video or sound) with `Canvas`.
  - `Label` shows the Manifest's label, or the current Canvas's with `of="canvas"`, in the
    reader's language and marked with `lang`. Its lines are balanced, so a long title
    breaks into lines of about one length (`.clover-label` sets `text-wrap: balance`; set
    `text-wrap: wrap` on it to undo that).
  - `Previous`, `Next` and `Position` move a view at a time, a spread at a time in a
    paged book; with `of="members"`, a Manifest at a time through the Collection. All
    three together are Items' `pager` layout (below). Their arrows follow
    `viewingDirection`. `Previous` and `Next` are round arrow controls, as Items' arrows
    are: each names itself on hover and focus, and at the first or last item is
    `aria-disabled` and shows disabled: faded, taking no pointer (whole again, its arrow
    faded, while it has focus).
    `Position` shows "2 / 5", the same in every language, in the room of its widest
    count ("17 / 17"), so nothing beside it moves as it grows; assistive technology reads
    "Item 2 of 5", in the reader's language.
  - `Status` shows loading and errors: loading as Clover's loading mark, a 3px line
    in the accent drawn from start to end, fading in as it goes, announced as "Loading…" (your own `loading` is shown
    and announced as it is). `loading={false}` only announces it, for a layout whose
    `Body` shows it; `Default` and `Document` place it so, and a load no longer moves
    the page.
  - **Loading, without anything moving.** While the Root loads (the first Manifest, or
    one chosen from a Collection), `Body` is `aria-busy` and shows the loading mark
    along its top edge, over the Canvas, taking no room. A Canvas does the same while its
    images load: at first, after it is opened from its placeholder, and after a move to
    another view. The Canvas keeps its size and its background; the mark waits a quarter
    of a second, so a quick load never flashes it. Another Manifest (one of a Collection's
    members, say) clears the Canvas at once: the last Manifest's image and its placeholder
    go before the new one starts loading, rather than both showing together while it
    does. A `Canvas` outside the Viewer does the same when its new `manifestId` prop
    changes. A Canvas that paints no image (sound alone) is never busy: it used to stay
    `aria-busy` for good.
  - `Root` announces each move in a polite live region.

  ```jsx
  <Clover.Root iiifContent={url}>
    <Clover.Label as="h1" />
    <Clover.Body />
    <Clover.Items layout="pager" />
  </Clover.Root>
  ```

- **`Viewer`, the default export**: a Manifest (or a Collection, or a content state) in a
  ready-made layout. With no `template` it draws `Default`, Clover 3.x's Viewer layout;
  for another, pass a template from `@nulib/clover/templates`, or a component of your
  own that takes the `Root` props. The Viewer takes its template's props, and TypeScript
  checks them against it. The Viewer is a shell of under 1 kB that holds no layout, so a
  page ships only the template it passes and the parts that template uses; a template is
  passed rather than named for the same reason. Given none, it loads `Default` on first
  render, as a chunk of its own: one request before the Manifest loads, and nothing drawn
  on the server. `template={Default}` has it up front, drawn on the server too. The
  Viewer is `Clover.Viewer` too, and the parts stay named exports beside it, so one
  import serves both ways of building. Its classes are `clover-template-default*`, so
  they never meet 3.x's `clover-viewer*` on a page with both.

  ```jsx
  import Viewer from "@nulib/clover";
  import { Default, Document } from "@nulib/clover/templates";

  <Viewer iiifContent={url} />                      // Default, loaded on demand
  <Viewer iiifContent={url} template={Document} />
  <Viewer iiifContent={url} template={Default} />   // up front, and on the server
  ```

- **`stillSource(canvas, size)`**, a picture to stand in for a Canvas as large as it is
  drawn: the first image it paints, then its placeholder's or accompanying Canvas's, and
  only then its own `thumbnail`, which is often small. `thumbnailSource` keeps the
  `thumbnail` first, for small pictures. Resolve a level 0 service's with
  `resolveThumbnail`. `Document` draws its sheets with it.
- **The descriptive properties as parts:** `Summary`, `Metadata`, `RequiredStatement`,
  `Rights`, `Homepage`, `Rendering`, `SeeAlso`, `PartOf`, `Thumbnail` and `Id`, beside
  `Label`. Each reads the Root's Manifest, or the current Canvas with `of="canvas"`; a
  `value` prop wins, so they work outside a `Root` too. Text is in the reader's language
  and marked with `lang`. `Metadata` and `RequiredStatement` style their own pairs, so
  they look alike wherever they appear (the Panel's About, a Canvas's
  caption): each label over its value, both in the text's color as the summary is, at
  the same size, the label medium and the value at the text's own weight, the pairs
  stacked `s` apart. About's own headings (Rights, Homepage…) read as the labels do.
- **HTML in IIIF values is sanitized**, allowing only the markup the Presentation API
  permits and `http(s):` or `mailto:` links. Scripts, event handlers, `style`, SVG, and
  `javascript:` or `data:` URLs are removed. A value with markup shows as plain text until
  the sanitizer (DOMPurify) has loaded, which happens only when some value needs it.
- **`Clover.Panel`**, information about the Root's resource in sections, with
  About by default. (It was `Clover.InformationPanel` in development builds before
  2026-10-20, with `InformationPanelProps` and `InformationPanelLayout`, now `PanelProps`
  and `PanelLayout`, and the class `clover-information-panel`, now `clover-panel`.) Give it `Clover.Tab` children (`value`, `label`, and anything as
  content) to choose the sections, including your own; this replaces 3.x's information
  panel plugins. `value` / `defaultValue` / `onValueChange` control which section shows.
  The default sections past About (Collection, Contents, Search, Map, Transcript,
  Annotations) load when first opened, so their content arrives a moment after the
  section opens; in a test, find it with `findBy…`, not `getBy…`.

  `layout` lays the sections out as `"tabs"` (the default) or `"accordion"`. The tabs
  keep to one row and never wrap: where they do not fit the row scrolls sideways (touch,
  a wheel, a mouse's drag, or the tab focus moves to), fades out at an end while tabs lie
  past it (`.clover-sections-tabs[data-more]`), and shows a round arrow there that pages
  it ("Show more tabs", "Show previous tabs" on hover). The keyboard reaches every tab
  already, so the arrows are for a pointer, out of the tab order and the accessibility
  tree; a tab brought into view comes to rest clear of them. That row put the Viewer's
  budgets up by 0.4 kB gzip (`Default` 66.5 kB, `Document` 69.2 kB, `<clover-viewer>`
  104 kB) and `styles.css`'s by 0.2 kB (12.0 kB); its two strings put the Map's up to
  18.1 kB. The accordion: stacked
  boxes, each opened by its heading; opening one closes the others, and one is always
  open, as a tab is. In a
  panel that scrolls, every accordion heading stays in sight: those scrolled past stack
  at the top, those an open section pushes below stack at the bottom, both inside the
  panel's padding, so the first heading holds where it rests from the first pixel of
  scrolling (a heading runs to as many lines as its label needs). An open box's content
  can put controls of its own beside its heading: a `.clover-sections-actions` box after
  each heading, held where the heading is held, over the end of its row, and the
  heading's button keeps that room clear (`--clover-sections-actions`), so its label
  never runs under them. The Transcript's languages sit there. What scrolls under them
  shows faintly: a soft shadow under the open section's heading once the panel has
  scrolled, and over the next heading while there is more below. The headings are
  controls, not links: each label is bold, in the text's color, over a 3px line as wide
  as the panel's content. A closed one's line is the color of a split's bar at rest
  (`--clover-color-secondary-alt` at half strength), with a chevron; the open one's is
  the accent, with none, and a closed one's under the pointer the accent at half
  strength, as Items' hover is. The open
  section's content is `m` under its line and over what follows; the heading after it
  is set `s` further apart. A section opened by
  a press scrolls its start into sight, under the headings stacked above it. The open
  section cannot be closed, so its button is `aria-disabled` (as WAI-ARIA's accordion
  has it) and draws no chevron; a closed one's chevron offers it. The scroll drives it
  (scroll-driven animation, no script); browsers without it show no shadow. Both are built from the
  same buttons and panels and the same state, so switching layout keeps what is open, and
  a section's content mounts when it first opens and stays mounted. Each follows its
  WAI-ARIA pattern: a `tablist` whose arrow keys select, or headed buttons with
  `aria-expanded` whose arrow keys move between headings. The templates pass it on as
  `panelLayout`. Style either through `.clover-sections` and its
  `data-layout`, `.clover-sections-button` and `.clover-sections-panel`.

  ```jsx
  <Clover.Panel layout="accordion" />
  <Viewer iiifContent={url} panelLayout="tabs" />
  ```

  Given `onClose`, it has a close button; closing from inside it hands focus back to the
  control whose `aria-controls` names it (or an element around it), so focus never stays
  on something hidden. Give it only to a panel that floats over the page, with
  `closeOnEscape`: Escape closes it too, and the button sits at the panel's inner edge
  (the start, for a panel over the end of the page). A panel docked beside the Canvas
  has no close button; its `PanelToggle` closes it. So `Default`'s docked panel has
  none, while `Default`'s on a phone and `Document`'s, which float, have one, close on
  Escape, and take focus when they open.

- **`Clover.About`**, everything the Manifest says about itself, in the order 3.x's About
  tab shows it, but for the thumbnail, which the layout places: `Default` shows it in
  its header, beside the title. Its Download section lists what `Clover.Download` does: the `rendering`
  of the page in view ("This page") and of the Manifest ("All pages").
- **`Clover.PanelToggle`**, which shows and hides the `Panel`. Given to
  `Clover.Body` as a child, it sits in the Canvas's controls. The controls still fade
  while the panel is open: only a menu open over the Canvas holds them on screen.

  ```jsx
  <Clover.Body>
    <Clover.PanelToggle open={open} onOpenChange={setOpen} controls="panel" />
  </Clover.Body>
  <Clover.Panel
    id="panel"
    hidden={!open}
    onClose={() => setOpen(false)}
  />
  ```

- **`<clover-viewer>`**, the Viewer as a custom element for pages without React, from
  `@nulib/clover/web-components` (`dist/web-components/index.mjs`, and `index.umd.js` for a
  classic `<script>` from a CDN). Built on its own with Preact standing in for React.
  Attributes `iiif-content`, `canvas-id`, `manifest-id`, `language`, `search-query`,
  `items`, `header`, `panel`, `download`; an `iiifContent` property for objects; events
  `clover-canvas-change`, `clover-manifest-change`, `clover-status-change`,
  `clover-content-state-change`. Light DOM, as 3.x's. A page with one loads 95.4 kB gzip
  (3.x's element: about 530 kB); MapLibre, its worker and its stylesheet load only with
  a map. Its stylesheet loads by part, each sheet with the code that draws what it
  styles: a page of labels loads only theirs, and most sheets load together, as a few
  runs, with the first part that draws any of them, since they compress best as one.
  Video, sound, an animation, a map and the other templates bring theirs as they draw.
  Each is a `<style data-clover>` in `<head>`, keyed by its sheet (`"ui/ReadMore"`), a run
  (`"styles-1"`) or MapLibre's (`"maplibre"`), with its place in `styles.css`'s order
  (`data-clover-index`), which keeps the cascade the stylesheet's. Where a page looked for
  `style[data-clover="clover"]`, look for `style[data-clover]`, which finds them all.

  ```html
  <script src=".../web-components/index.umd.js"></script>
  <clover-viewer
    iiif-content="https://example.org/manifest.json"
  ></clover-viewer>
  ```

- **`Clover.Download`**, as 3.x's Viewer offers it: the `rendering` of the Canvases in
  view ("This page") and of the Manifest ("All pages") — a PDF, a text, a full-size file —
  as links, each with its format. It is in `Document`'s toolbar, and `Default` lists the
  same links in the `Panel`'s About; in either, `download={false}` leaves them out (3.x's
  `showDownload`). It renders nothing when there is nothing to download.
- **Renderers of your own** (3.x's `customDisplays`): `renderers` on `Root` (or one
  `Body`) draws the views it claims — by Canvas id, painted body `format`, or a `match`
  test — with your component instead of `Canvas`. It gets the view's `canvases`, their
  painting `bodies` and `Body`'s children, and can call Clover's hooks. The Viewer and
  templates pass it through to their `Root`. An inline list is kept while it says the
  same, so it never re-renders the parts.

  ```jsx
  <Viewer
    iiifContent={url}
    renderers={[{ format: ["model/gltf-binary"], component: ModelViewer }]}
  />
  ```

- **Animations.** A Canvas whose painting annotations are timed (`canvas#t=0,0.1`, one
  image per frame) plays as an animation, as 3.x's Viewer does: Cookbook-style 0688 (a
  stereo card's two eyes) and NUL's Muybridge plates (16 frames).
  - Read as a timeline: each frame shows until the next starts, the last until the
    Canvas's `duration` ends.
  - Playback controls for the frames, styled as the Canvas's playback controls for video
    and sound, and fading as they do: a seek bar, previous and next (stopping at the
    ends, where they show disabled), play or pause, Repeat, and "Frame 3 of 16".
  - "Frame 3 of 16" opens the frames, as 3.x's row of their thumbnails under the Canvas
    did: the menu a Canvas's Choice opens (one radio button per frame, its picture and
    the Manifest's label for it, the frame showing checked), up from the playback
    controls over the picture. Opening it pauses; choosing a frame shows it. A frame's
    picture is its image as the Canvas paints it, its region cut out where its service
    can size one, else the image the Canvas has already loaded. Choice's menu items can
    carry a picture the same way, and a menu opens with its checked item scrolled into
    view.
  - `auto-advance` (Canvas or Manifest) plays on arrival, `repeat` sets Repeat, and a
    Manifest's `auto-advance` moves to the next Canvas when a non-repeating animation
    ends. Nothing autoplays for a reader asking for reduced motion. The Canvas takes
    `options.animation: { autoplay, loop }` on its own.
  - No blinking: every frame is on the Canvas from the start, its tiles loading, and a
    frame change only shows one and hides the rest, keeping the camera and the
    annotations' regions. A frame not yet loaded is not shown; the current one holds a
    beat longer.
  - The clock and the frames' playback controls load on demand; a Canvas that is not an
    animation never loads them.
- **A region cropped through an image service** is measured in the service's own size,
  not the body's declared one (Image API §4.1). A body declaring a cropped derivative's
  size while carrying the whole image's service (0688) showed a stretched sliver.
- **Annotations.** The comments, tags, transcriptions and descriptions on a Manifest's
  Canvases are listed in `Clover.Annotations` (and an Annotations tab when there are any)
  and drawn on the Canvas, each over the region it targets.
  - Pressing an entry frames it on the Canvas, moving to its Canvas first. An entry has
    no button of its own to see: for the keyboard, a button inside it ("Find on the
    image: …", `annotationsShow`) does the same out of sight, and its focus is drawn
    around the entry. Hovering an entry or its region on the Canvas highlights both,
    through the Root, with no timers or polling.
  - Each set's header is its hide toggle, an eye (`label.clover-hide`: a checkbox,
    checked while hidden, the eye struck through), then a heading only when its
    AnnotationPage has a `label` of its own: the `Panel`'s Annotations section
    names the rest. The toggle's popover says "Hide" (`annotationsHideTip`); its name is
    that and the set's label, or "Hide annotations" (`annotationsHide`) for a set without
    one. It takes the set's annotations off the Canvas only: the list, and the Canvas's
    annotations menu, keep them. HTML bodies are
    sanitized; image bodies (Cookbook 0377) show as images. Caption files are left to the
    video or sound they caption.
  - `annotations` on `Root` adds AnnotationPages or AnnotationCollections (followed from
    `first` through `next`), as URLs or objects.
  - The Canvas takes `selectedAnnotation`, `highlightedAnnotation` and
    `onAnnotationSelect`, so a host can drive its annotations' regions too.
  - The picked annotation names itself on the Canvas: its popover shows while it is the
    active one, without the pointer on it, until another is hovered or focused.
  - A pick made outside the Canvas (an entry pressed in the list, a content state's
    note) opens it past its placeholder, once the annotation is in its view, to show it.
    A recording opened so is not played, as a press of its play button would.
  - A pick is framed in one cut, once its view is drawn: on another Canvas, the move
    comes first (the spread fitted, none of its hotspots laid over the last view while
    it loads), then the annotation. `animateAnnotations` on the Canvas (or `Body`)
    glides there instead, as the camera eases elsewhere; reduced motion cuts either way.
    The handle's `zoomToAnnotation` and a hotspot's click follow the same choice. Before,
    every pick glided, and one on another Canvas glided over the last view, then jumped.
  - **Linking annotations** (`motivation: "linking"`, Cookbook 0022) go where they link.
    Pressing the hotspot shows the Canvas it leads to, in this Manifest or the one its
    target is `partOf` (opened in its place), with focus moved to the Canvas, since the
    hotspot goes; its entry in the list gains "Open the link" (`annotationsOpenLink`, in
    every locale), which does the same. A link to a page on the web is a link (`<a>`),
    opening the page in a new tab; only `http(s)` addresses are followed. A standalone
    `Canvas` given `onAnnotationLink` hands you the link instead of zooming to it:

    ```jsx
    <Clover.Canvas
      canvases={[canvas]}
      annotations={annotations}
      onAnnotationLink={({ canvasId, manifestId }) =>
        show(manifestId, canvasId)
      }
    />
    ```

    Inside a `Root`, or loading its own (`iiifContent`), the Canvas follows them itself
    unless you pass it. Before, the hotspot only zoomed to its region.

  - **Annotations on a recording's time** (`#t=start,end`, Cookbook 0103) show as cues
    while their stretch plays, among the captions and above them, under their
    AnnotationPage's `label` when it has one (`.clover-canvas-captions-cue` with
    `data-kind="annotation"`, its label a `.clover-canvas-captions-cue-label`). One on a
    moment (`#t=start`) shows for three seconds. The Canvas's annotations control lists
    them by the time they start, now over a lone video or sound too, and picking one goes
    there, playing or paused as it was; so does pressing one in `Clover.Annotations`,
    whose entry shows its start where an image's has its region, and whose button is
    "Find in the recording" (`annotationsShowTime`, in every locale) rather than "Find on
    the image". Before, the Canvas showed nothing of them, and a press in the list did not
    seek.
  - **Annotations that follow a recording.** An annotation whose targets each give a
    region and a time, `xywh=x,y,w,h&t=start,end` (both dimensions of a Media Fragment,
    as a FragmentSelector or a URI), is a track: a person followed through a film. Its
    hotspot is there only while the recording is within one of its stretches (`hidden`
    otherwise, so out of the Tab order and the accessibility tree), and moves with the
    recording, frame by frame (`requestVideoFrameCallback`; each display frame for
    sound), through the overlay layer, with no render. Stretches that meet in time glide
    from one region to the next; across a gap the hotspot is gone. It is listed where it
    starts, in the annotations control and in `Clover.Annotations`, and a pick goes there
    only when it is not on the recording now; it is never zoomed to. A hotspot that holds
    focus as its region goes hands focus to the viewport. Tracked hotspots carry
    `data-track` and a pointer cursor. The active hotspot always wins: those beneath it
    that it meets are masked where it is now, again on each frame either moves, and none
    is raised over a tracked one, nor a tracked one over the active. Masks are now set on
    each hotspot by the layer, not in its rendered `style`. The docs publish a mock of
    them, `/mocks/rudolf-hess-nuremberg/`: Rudolf Hess, and the defendants around him,
    through the Nuremberg tribunal's judgment.
  - **Several targets.** An annotation's targets are read through Presentation 4's
    `Independents`, `List` and `Composite` (the upgrader makes `Independents` of a
    Presentation 3 array), and a fragment's `xywh=` and `t=` together. Before, an
    annotation with more than one target drew no hotspot (it named no region), and a
    fragment with both kept the region and lost the time. Where one target is read (a list
    entry's region, a content state, a link), it is the first. An annotation with
    `xywh=…&t=…` on a recording, which showed throughout, now shows only through its
    time; one on an image, which has no time, shows as before.
  - **A page hidden from the Canvas's annotations menu.** Each page in the menu has the
    list's eye before its label (a page without one, the eye alone over its items). The
    Canvas takes every page's annotations, each with its page's id
    (`CanvasAnnotation.pageId`), and draws all but those of `hiddenPages`;
    `onPageVisibilityChange(pageIds, visible)` reports the reader's toggles, and without
    `hiddenPages` the Canvas keeps its own. In a `Root` these are its hidden sets
    (`setSetVisible`), so the menu and `Clover.Annotations` hide and show together.
    Hiding hides only what is drawn: a hidden page's annotations stay in the menu as they
    were, and a pick still frames one, or goes to it on its recording. Before, a hidden
    set's annotations never reached the Canvas, so its menu lost them, and hiding every
    set took the annotations control away. Opening a menu focuses its checked item,
    never a checked hide toggle.
  - **The chapter under the pointer on the seek bar.** Its stretch of the bar is drawn
    out, and its start and title show over it in a popover, as a control's name does
    (Escape puts it away, and the pointer can rest on it; WCAG 1.4.13), the transport
    over the captions meanwhile, and the caption cues move up clear of it
    (`--clover-transport-preview-top`), and back as it goes. Keyboard focus on the bar shows the chapter playing,
    and the bar's value names it (`aria-valuetext`, "0:30 / 11:11, Opening"). The
    Canvas takes `highlightedChapter` and `onChapterHighlight` (chapters take an `id`),
    and in a `Root` they are one highlight with `Clover.Contents` (`clover.chapter`):
    hovering an entry there draws its chapter out on the bar, without a popover, and the
    chapter under the pointer on the bar marks its entry. `Chapter` from `chaptersOf`
    carries its Range's `id`.
  - **The annotations menu groups by AnnotationPage**, under each page's `label`, as the
    list does; a page with none is named by the control. `CanvasAnnotation` takes
    `pageLabel` for a host's own annotations; inside a `Root`, and loading its own, the
    Canvas gives each its page's.
  - **Each caption cue carries its language**, rather than the box around the cues
    (`.clover-canvas-captions`), so an annotation's cue beside it can carry its own. A
    page reading `lang` from `.clover-canvas-captions` reads it from
    `.clover-canvas-captions-cue` instead.
  - **An image an annotation carries** (Cookbook 0377) shows in its hotspot's popover,
    above its words, fetched only once the popover shows. `Tip` takes `image`.
  - **Annotations on a whole Canvas** (Cookbook 0266), with no region to mark, are in the
    Canvas's information box (the `i`), under its metadata, under "Annotations", as the
    list shows them: HTML (0019) sanitized with its links and images kept, Markdown and
    plain text by their `format`. A Canvas with only such annotations now has the `i`.
    Before, the Canvas showed nothing of them. The bodies' renderer is shared with the
    list (`components/Annotations/EntryBodies.tsx`).
    To keep the glide:

    ```jsx
    <Clover.Body animateAnnotations />
    ```

  - The reader lets go of a pick with a click or tap on the Canvas off every hotspot,
    which then does nothing more (it does not zoom; the next one does), or with Escape
    anywhere in the Canvas, unless a menu or the caption is open, which Escape closes
    first. With annotations, the viewport's `aria-keyshortcuts` ends in `Escape`, and its
    description says so, in a new string, `canvasKeysAnnotations` ("Press Escape to
    clear the selected annotation."). Escape that lets go is `preventDefault`ed, so a
    dialog or panel around the Canvas stays open; a host's own Escape handler should
    leave such an event alone:

    ```js
    window.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !event.defaultPrevented) closeMyPanel();
    });
    ```

    `onAnnotationSelect` is now `(id: string | null) => void`, and is called with
    `null` when the reader lets go; a controlled `selectedAnnotation` should follow it:

    ```jsx
    <Clover.Canvas
      selectedAnnotation={picked}
      onAnnotationSelect={(id) => setPicked(id)}
    />
    ```

  - An annotation's region on the Canvas takes its target's shape: a rectangle
    (`xywh`), a point (PointSelector, a marker that frames a 40-unit box when pressed,
    Cookbook 0135), or a shape (SvgSelector, drawn as itself and pressed only within it,
    Cookbook 0261). Shapes are redrawn from their geometry — `path`, `polygon`,
    `polyline`, `rect`, `circle`, `ellipse`, `line`, numeric attributes only — never
    from the selector's markup. The SVG reader (1.3 kB) loads only when a shape is in
    view.
  - The `Panel`'s Annotations section lists every annotation in the
    Manifest, not only the view's, as `<Clover.Annotations scope="all" />` does wherever
    it sits. They are grouped by layer (AnnotationPages that share a label, or have
    none), each layer with one hide toggle for all its pages, and under
    that by Canvas, under the Canvas's label: `section.clover-annotations-canvas`, named
    by its `.clover-annotations-canvas-label` heading, one level under the layer's. A
    Manifest of one Canvas has no Canvas labels, so its notes' headings keep their level. The
    listing is `data-scope="all"`. Before, `scope="all"` gave one flat list per page.
    - The Canvases in view are `aria-current="true"`, and as the reader moves, the list
      scrolls to bring them up under its headings, and a picked entry into sight. It
      never moves under the pointer or while focus is in it, so a press in the list
      moves the Canvas, not the list.
    - Each entry with a rectangle (`xywh`) shows what it marks beside its text: its
      region, cut by the image server and fetched at no more than 52px a side
      (`{service}/{region}/!52,52/0/default.jpg`), shown as an `l` square
      (`img.clover-annotations-thumbnail`, decorative, `alt=""`, lazily loaded). The
      region is read in the image's pixels from where it is painted. A level 0 service,
      which cannot cut, gives none, so no image larger than that is ever fetched for
      it; nor does an entry that shows an image of its own. `regionSource` builds the
      URL, from a Canvas, the rectangle and a size.
    - The listing fetches every Canvas's referenced pages while it shows, as
      `annotationPages="all"` does, and lets them go when it unmounts.
    - Picking an annotation in the Canvas's menu, on its region or in the list picks it
      in all three, and hiding a layer takes it off the Canvas and out of the menu: one
      choice, through the Root, as the captions' language is.

- **Content state out.** `onContentStateChange` on `Root` reports where the reader is,
  as a IIIF content state (`{ json, encoded }`), whenever it settles after a move, a pan
  or zoom, or a pause or seek: the Canvas holding most of the view, and its region or
  the media time. A link carrying it in `iiif-content` opens a Root given that value
  at the same place. `buildContentState`,
  `encodeContentState` and `decodeContentState` are exported.

  ```jsx
  <Clover.Root
    iiifContent={url}
    onContentStateChange={({ encoded }) =>
      history.replaceState(null, "", `?iiif-content=${encoded}`)
    }
  >
  ```

- **Transcripts and chapters.**
  - `Clover.Transcript` lists the WebVTT captions of the video or sound in view, marks
    the cue playing (found by binary search) and seeks to a cue when it is pressed. It
    reads a transcript as plain text (`text/plain`) too, untimed, as its paragraphs in
    the file's language (`.clover-transcript-body`): one a Canvas has as its `rendering`
    (Cookbook 0017) or a `supplementing` annotation provides (0253), after
    any caption files: in the row of choices it shows "TXT" after their language codes
    ("TXT EN" and so on where there are several), and the row is then named
    "Transcript". Of a recording, that is what is said; of an image, what is written on
    it (a page's OCR, a letter's transcription), the page in view's. A file that is not
    UTF-8 is read as Windows-1252, as 0017's is
    encoded, so its apostrophes are not lost. The information panel offers the
    Transcript for either kind. With
    several caption files it offers them as a row of their language codes ("EN", "IT"),
    native radios each named by its code and its file's label (in that label's
    language), the label shown as its popover (a `Tip`). In an information panel's
    accordion the row sits beside the Transcript's heading, held there as the heading is
    (`useSectionActions`, below); elsewhere it is over the cues. It replaces a `<select>`
    and its `.clover-transcript-track` label: style `.clover-transcript-languages`,
    `.clover-transcript-language` and `.clover-transcript-code` instead. Its language and
    the Canvas's captions are one choice: a file chosen in either is the one the other
    shows, through the Root (`clover.captions`), except that the Transcript changes the
    captions' language, never whether they show (Off stays off). It appears as a Transcript tab
    when the view's media has captions. Playback re-renders it only when the cue changes
    and writes nothing to the Root's state. Its cues share one grid
    (`.clover-transcript-cues`, with each row and button a `subgrid`): the times' column
    is as wide as the list's widest time, and every cue's text starts `s` past it. The
    time no longer has a `2xl` minimum width.
  - Captions and the transcript share one fetch of each file, read by Clover's own
    WebVTT parser (`parseVtt`, `cueAt`), with voice and styling tags handled.
  - Chapters come from the Manifest's Ranges (`chaptersOf`): marked on the seek bar of
    the Canvas's playback controls, listed in a Chapters menu that seeks, and named
    beside the time. `Canvas` takes them as `chapters` too.
  - Range items read correctly from `@iiif/parser` 4.0.3, whose upgrader turns a Range
    item's `#t=` into `/t=`.
- **`Clover.Contents`**, the Manifest's table of contents from its Ranges, nested as they
  nest (a single top Range is unwrapped, `no-nav` Ranges skipped). The entry the reader
  is in is marked with `aria-current`, following playback through a time-based Canvas;
  choosing one goes to its Canvas, region or moment. It is a Contents tab when the
  Manifest has Ranges. `tableOfContents()` and `currentContents()` give the same data to
  a part of your own.
- **`Map`**, from a third entry, `@nulib/clover/map`: where a IIIF resource is, on a map.
  - navPlace places on the Collection, Manifest, Canvases and annotations (and GeoJSON
    annotation bodies, Cookbook 0139), named by their label in the reader's language and
    drawn in the accent color or their own simplestyle.
  - Georeference Extension annotations, on a Canvas or an image service, drawn as the
    affine fit of their control points (exact for three), clipped to their mask. No
    Allmaps: no thin-plate spline, and the image is laid on the map as one picture, not
    in tiles.
  - Standalone with `iiifContent`, `navPlace` or `georeferences`; inside a `Root` it maps
    the Root's resource and the view's georeferenced image, and pressing a place goes to
    its Canvas.
  - The Viewer, its templates and a default `Panel` add a Map tab by
    themselves when the Manifest, its Collection, a Canvas or an annotation has navPlace
    or a georeference. Nothing to pass.
  - `maplibre-gl` is a dependency, downloaded only when a map is first shown (about
    287 kB gzip); a Manifest without places never loads it. Import
    `maplibre-gl/dist/maplibre-gl.css` beside Clover's stylesheet. If your bundler moves
    MapLibre's files (Next and webpack do), serve its worker and call
    `setMapWorkerUrl(url)` once; a standalone `Map` also takes `workerUrl`. Wheel zoom is
    off by default.

  ```jsx
  import "maplibre-gl/dist/maplibre-gl.css";

  <Viewer iiifContent={url} />; // a Map tab when there are places
  ```

- **`Clover.Search`**, IIIF Content Search 1 and 2. A Manifest with a search service gets
  a Search tab: a field, then the hits listed by page with the words around each match
  (version 1's `hits`, version 2's TextQuoteSelectors), following further pages of
  results. The hits are drawn on the Canvas as their own annotation set
  (`SEARCH_SET_ID`), not listed among the Annotations; choosing one goes to its page and
  frames it. `Root`'s `searchQuery` searches as the Manifest opens (3.x's
  `iiifContentSearchQuery`), and `clover.search(query)` searches from your own part.
  Emptying the field clears the hits, and another Manifest starts without them.

  ```jsx
  <Viewer iiifContent={manifestUrl} searchQuery="bird" />
  ```

- **Collections.** A Collection's members are browsable within one `Root`.
  - The `Panel` shows a Collection section, after About, whenever the
    Manifest was reached through a Collection or says it is `partOf` one: the
    Collection's name and summary over its members as
    `<Clover.Items of="members" layout="list">` (square thumbnails, `xl` on a side, and
    their names and summaries at the panel's size, in full: a long one makes its member
    taller than its thumbnail), set 1.618rem (`l`) from what is above and below it, then
    its homepage and its id.
    Choosing one shows it. A `partOf` Collection is fetched only when the section first
    opens, never before. This is where the Viewer's `Default` template lists them.
  - `Clover.Collection` is that section as a part of its own, for a layout that shows
    the Collection anywhere: `<Clover.Collection headingLevel={4} />` (its headings at
    `h3` by default). The Presentation 4 Collection type is exported as
    `Presentation4Collection`, as the Canvas type is `Presentation4Canvas`, since the
    part takes the name `Collection`.
  - `Clover.CollectionSelect`, a native `<select>` of the members labeled by the
    Collection, is the same choice as a menu (in `Document`'s toolbar). Choosing a
    Manifest shows it; choosing a nested Collection enters it. A pointer, a phone's
    picker or the menu's own list chooses at once. From the keyboard, the arrows only
    move through the members, Enter opens the one shown, and Escape or leaving the menu
    takes the step back. `onChange` is called when a member is chosen, not on each
    step.
  - `<Clover.Items of="members">` is the same choice as a listbox of thumbnails.
  - `Root` takes `manifestId` (controlled, with `onManifestChange`) to open and follow a
    member, and `clover.goToManifest(id)` moves there from a part of your own.
  - `clover.openCollection(id)` shows a Collection the Manifest is part of beside it,
    fetching only the Collection, and keeping the Manifest and the reader's place.
  - Paged Collections are followed from `first` through `next`.

  ```jsx
  <Clover.Root
    iiifContent={collectionUrl}
    manifestId={id}
    onManifestChange={setId}
  >
    <Clover.CollectionSelect />
    <Clover.Body />
  </Clover.Root>
  ```

- **Templates**, layouts for the Viewer from a second entry, `@nulib/clover/templates`,
  with their own stylesheet, `@nulib/clover/templates.css`. Each is built only from the
  package's public parts, so it can be copied into an app and changed.
  - `Default`: the Viewer's own, drawn when no `template` is given. It ships with the
    Viewer, and its styles are in `styles.css`. Clover 3.x's Viewer layout: the
    Manifest's `Label` over the Canvas, after its `Thumbnail` (`xl` high, at its own
    shape up to 5rem wide, a wider one cropped to fill); `Items` under the Canvas, whose
    arrows are Previous and Next, headed by the labels of the view's Canvases (a dot
    between a spread's two) and `Position` ("2 / 70"); the `Panel` to the
    right of all three, the layout's full height, scrolling within. `fill` lays it out
    in the box it sits in, as tall as that box, the Canvas taking what the title and
    `Items` leave (never under 16rem; a shorter box scrolls), for a box of a set height,
    the window under a page's own header say; without it, the Canvas is
    `--clover-body-height` tall:

    ```jsx
    <div style={{ height: "calc(100dvh - 4rem)" }}>
      <Viewer iiifContent={url} fill />
    </div>
    ```

    The panel never stacks: it has its own space beside the Canvas, and a `SplitHandle` between them
    shares the width (remembered under `storageKey`). While it is open there, its
    `PanelToggle` sits on that bar, centered, level with the Canvas's controls; closed,
    it is back among them, and focus moves with it.
    Where there is no room for both (a phone), it slides over the Canvas instead, leaving
    a band of the page (`2xl`) that closes it on a press, as Escape and its close button
    do. It can be dragged back off too, as a side menu in a phone app can: it follows a
    finger or pen toward its edge, and let go past a third of its width, or flicked, it
    closes; short of that it springs back. A drag up or down still scrolls it, and a
    mouse still selects text. A short line on its inner edge shows it can be dragged.
    Document's floating panel does the same, with a band of the page to press, and on a
    phone so does `Items`' pane, dragged back to the start. The close button is filled,
    so it reads as the way out, and sits above the accordion's headings where they stack
    at the top, which had covered it so that a press on it opened About instead. It is
    one of the round controls, with the Canvas's cross and its accent under the pointer.
    While the panel floats, the button sits on its spine, the inner edge, half over the
    page, level with the first heading, and stays there however far the panel scrolls.
    `defaultPanelOpen` now defaults to open only when the panel fits beside the Canvas.
    Its panel's sections are stacked boxes by default (`panelLayout="accordion"`), as
    Document's are; `panelLayout="tabs"` gives tabs. `items` picks `Items`' layout
    (`"slider"`, `"list"` or `"grid"`), or `false` for none. `header={false}` leaves
    out the `Thumbnail` and `Label` over the Canvas (3.x's `showTitle: false`), and
    `panel={false}` the `Panel` and its `PanelToggle`.

  - `Document`: reads like a PDF viewer. A toolbar (the `Label`, and `Download`),
    `Items` down the left (the Manifest's Canvases as page thumbnails), and the
    pages down one column, as a PDF reader's continuous view: a sheet for each view (a
    spread is one), fitted whole on the gray ground with `--clover-inset` around it, and
    at most the column less twice the inset tall, so the top of the next always shows
    under the one at rest. The column scrolls as any page does (wheel, trackpad, a
    finger, the scrollbar), and at either end the web page scrolls on. The top of the
    column is the one place a sheet is active: where the scroll rests, the next sheet is
    brought there once the active one has been scrolled a quarter of its height on, the
    previous once a quarter of it is in sight, and otherwise the active one settles back.
    A press on a sheet, a thumbnail, and PageUp and PageDown bring theirs. Sheets not
    active are muted (0.618 opacity, 0.809 under the pointer). Each sheet is a still of
    its pictures; the one Canvas, with its zoom, annotations and media, lies over the
    active sheet's still, and shows, its controls sliding in, only once that sheet is in
    place and drawn; while the column scrolls the controls slide away. Zoomed in or out,
    or moved, the active sheet fills the column, pushing the others down, and they
    dissolve, until the Canvas is home again or another sheet comes in. A finger scrolls
    the column until then; after, it moves about the page. Pinch and Ctrl-wheel zoom.
    The page thumbnails' toggle is a pill drawn as the round controls are (the control's
    dark fill and light glyph, the accent under the pointer or focused): the glyph of a
    list of thumbnails, its pictures filled while they show, and `Position` ("3 / 17",
    `text-xs`). It reads "Show items" and then the place ("Item 3 of 17"), and their
    pane "Items": what they list need not be pages. While they show, it sits on the bar
    between them and the page, over them but for its far rounded end, which hangs over
    the page, so the thumbnails have their pane's whole height; put away, over the
    page's top left, `--clover-inset` in, level with the Canvas's controls. On a phone,
    where they float over the page, it sits on their inner edge, and is dragged off with
    them. A `SplitHandle` between `Items` and the page resizes them; a one-page document
    has neither, nor the toggle. To change Collection member, use the panel's Collection
    section. The `Panel` sits to the right of the page in its own `SplitPane`, with a
    `SplitHandle` between them that shares the width (remembered under `storageKey`),
    where there is room for both, as `Default`'s does, its toggle on that bar while it
    is open; where there is not, it slides out over the page, taking focus and closing
    on Escape or its own button. Each toggle moves as it is pressed, and focus goes with
    it. Spaced as
    `Default` is: the toolbar, `Items`, the page and the panel each keep
    `--clover-inset` at their sides, so the toolbar's first and last controls, the
    thumbnails, the page and the Canvas's controls share one edge; the Manifest's
    `Label` is `text-l`, `Items`' pane starts at 13rem (its thumbnails as wide as
    before), and the panel is as wide as `Default`'s floating one. The page keeps the
    inset clear around it on its gray background.
  - `Gallery`: `Items` as a grid of the views, opening one in a lightbox (a native
    `<dialog>`) with the Canvas and Items' pager.

  ```jsx
  import Viewer from "@nulib/clover";
  import { Document } from "@nulib/clover/templates";
  import "@nulib/clover/styles.css";
  import "@nulib/clover/templates.css";

  <Viewer iiifContent={url} template={Document} />;
  ```

- **`visuallyHidden`**, the inline styles Clover hides labels with, for parts of your own
  that must read plainly without the stylesheet.
- **Text is read strictly by its `format`.** `text/html` is IIIF's HTML, sanitized to
  the tags and attributes the Presentation API allows; `text/markdown` is Markdown;
  `text/plain`, and any other media type, is shown as written, a `<` included, with its
  line breaks kept. A value with no `format` (IIIF's `summary`, `metadata` and
  `requiredStatement` values, and annotation bodies that declare none) follows IIIF's
  rule: it is HTML only when it runs from a first `<` to a last `>`, whitespace aside, and
  plain text otherwise. 3.x, and Clover until now, read any value holding a tag or an
  entity as HTML, and a `text/plain` annotation body as HTML in the Annotations list
  (though not in its hotspot's name). If your HTML values do not begin and end with a
  tag, wrap them in one, or declare the body's `format`:

  ```json
  {
    "type": "TextualBody",
    "value": "Written in <b>1849</b>.",
    "format": "text/html"
  }
  ```

  `readAs(format, value)`, exported beside `toPlainText`, says how Clover reads one, for
  a `renderEntry` of your own.

- **Markdown annotation bodies** (`format: "text/markdown"`) are read as Markdown —
  paragraphs, emphasis, links, lists (nested), headings, footnotes — and sanitized like
  HTML. `Clover.Value`
  shows any language map (with `format`); `useAnnotationSets`, `useT` and `toPlainText`
  are exported; `Root` takes `annotationPages="all"` to fetch every Canvas's referenced
  annotation pages, not only the view's. `Thumbnail` takes any resource as `value`, and
  image attributes such as `alt`.
- **`Clover.Items`**, thumbnails of a sequence as a `slider` (the default), `list` or
  `grid`, or one item at a time as a `pager`. It succeeds 3.x's `Slider` and the row of
  thumbnails under 3.x's Viewer.
  - `layout="pager"` is the count, then Previous and Next (mirrored in a right-to-left
    book), in a `nav` named "Items" (`itemsLabel`), stepping through what the strip
    lists: the Root's views, its Collection's members (`of="members"`, telling
    `onSelect` of each), or a standalone list's selection. A strip and a pager follow
    each other. It is a flex row, `.clover-items.clover-pager[data-layout="pager"]`:
    move a piece with `order`, or compose `Previous`, `Next` and `Position`, which take
    `of` too. It replaces a `Pager` part, and its `pagerLabel` string ("Pages"), which
    are gone.
  - Inside a `Root` it is a listbox of the Root's views, a spread as one item (and
    nothing at all for a single view): one tab
    stop, and as in a radio group the arrows, Home and End select as they move (where a
    held arrow stops, not each page it passes). Enter, Space or a click is a choice,
    reported by `onSelect`. A Collection's members are still chosen with Enter, as each
    loads a Manifest. The selection follows the pager
    and stays in view — in a list or grid too, scrolling only the box it scrolls in,
    never the page. Arrows follow a right-to-left book.
  - On its own, given `iiifContent` or `items`, it lists a Collection's members as links
    to their `homepage`, with the Collection's label, summary and homepage link above.
    `onSelect(item, event)` hears each choice; `event.preventDefault()` keeps the reader
    on the page.
  - `renderItem` replaces an item's figure.
  - The slider is the browser's own scrolling with CSS snap points, with no slider
    library: wheel, trackpad, touch and keyboard all scroll it, and a mouse can drag it.
  - A slider's arrows choosing between views (inside a `Root`) are Previous and Next:
    they step the selection, and the slider follows it into view. A slider of links
    has no selection, so its arrows scroll it, as "Show previous items" and "Show more
    items".
  - Thumbnails load lazily, asked of each image service at `thumbnailSize` (200 by
    default). A level 0 service's `info.json` is read for the sizes it lists. Video and
    sound show their duration. A view or member with no image keeps its picture's box,
    at its shape (square for sound, which has none), so its cell never collapses to its
    caption; sound with nothing to picture shows a speaker in it.
  - Size it with `--clover-items-height`, `--clover-items-size` and `--clover-items-gap`.
    A slider's or grid's titles run to three lines and are cut short after
    (`--clover-items-lines`), as the thumbnails under 3.x's Viewer cut their captions at
    five.

  ```jsx
  <Clover.Root iiifContent={manifestUrl}>
    <Clover.Body />
    <Clover.Items layout="grid" />
  </Clover.Root>

  <Clover.Items iiifContent={collectionUrl} />
  ```

- **What `iiifContent` takes.** A URL, or a IIIF object in Presentation 2, 3 or 4: a
  Manifest, a Collection (its first Manifest is shown, or `manifestId`), a Canvas, or a
  content state as JSON or base64url. A Canvas is shown on its own, as a Manifest of
  one that says what the Canvas says of itself (its label, summary, metadata, required
  statement, rights, homepage, see also, rendering, thumbnail), so the Panel's
  About is the Canvas's, its address under "IIIF Canvas" (`aboutCanvas`). Where it is
  `partOf` a Manifest, About opens with "Part of" (`aboutPartOf`): the Manifest's label
  and a button, "Open the full Manifest" (`aboutOpenManifest`), that shows it in place,
  at that Canvas where it holds it, focus moving to About's heading. Before, a Canvas
  `partOf` a Manifest loaded that Manifest at once, and its own metadata was not shown.
  `goToManifest(id, canvasId?)` takes the Canvas to open at. A content state opens
  at its Canvas, framing its region or seeking to its time, past any placeholder. One
  with a `body` (a note its sharer wrote, as Digital Collections' shared links carry)
  shows that note there as an annotation, in a set of its own after the host's
  `annotations`, and picked, so it names itself on the Canvas and in the list; its body
  is read by its declared `format`, as any annotation's is. A
  Manifest it names that is `partOf` a Collection (directly, or as its Canvas's Manifest)
  opens that Collection on that Manifest, so its members are there to choose from. Then
  comes `defaultCanvasId`, then the Manifest's `start`, then its first Canvas.
  `iiifContent` also takes annotations made apart from any Manifest: an AnnotationPage
  (and any pages its `next` leads to) or an AnnotationCollection (its pages from `first`
  through `next`), as a URL or an object, as 3.x did. Each annotation names its Canvas's
  Manifest (`partOf`); the Root opens the first one's Manifest at its Canvas, that
  annotation picked, and keeps all of them, as added sets, while the reader moves
  between the Manifests they name, until the next `iiifContent`. Picking one on another
  Manifest opens it there (through `onManifestChange` where the host holds the
  Manifest, picking it on arrival). The Annotations list names a group on another
  Manifest by its label (and its Canvas's, where it has several), fetching each such
  Manifest once, when the list first shows, never on load; and keeps the annotations'
  own order, whichever is open. Annotations that name no Manifest are an error
  ("The annotations name no Manifest"). `canvasId`
  with `onCanvasChange` makes the Canvas controlled.
- **One data shape: IIIF Presentation 4.** Everything is upgraded to Presentation 4 as it
  loads, with `@iiif/parser`'s upgrader, which is fetched only when something needs
  upgrading. Every part reads that one shape. `toPresentation4()` does the same for data
  you hold yourself. Referenced annotation pages are fetched when their Canvas is shown.
- **`request`** on `Root`: `{ credentials, headers, fetch }` for every request any part
  makes, including the Manifest, annotation pages, `info.json`, tiles, captions and HLS.
- **Hooks for parts of your own:** `useStatus`, `useManifest`, `useSequence`,
  `useVisibleCanvases`, `useActiveCanvas`, `useNavigation` and `useLocalized`. Each
  re-renders only when what it reads changes. The viewport and the media element are
  passed through channels, not state, so panning and playback re-render nothing.
- **Space and type on one scale, from your page.** Every space in Clover is a step of
  the golden ratio from your page's own `1rem` (`--clover-space-3xs` to
  `--clover-space-2xl`, and `--clover-control` for the round controls), and every text
  size is that `1rem` plus or minus a space step: `--clover-text-xs` 0.764rem (a video's
  or sound's duration on its thumbnail), `-s` 0.854rem (secondary text), `-m` 1.146rem
  (the `Panel`'s section headings) and `-l` 1.236rem (titles). Those four and
  your page's own size are the only sizes Clover's text takes; video captions step
  through them as the Canvas widens rather than growing smoothly. There is no larger
  display size: a page's headings are the page's. All are
  defined in `styles.css` and yours to override. Clover sets no font
  family, base size or line height: its text, buttons and fields read in your page's
  type. Spacing follows how closely things belong together, as `DESIGN.md` sets out.
  Round controls are 2.236rem (a 1rem icon with 0.618rem around it), the Canvas's
  controls sit 0.618rem apart, and the panel has 1rem inside. A `.clover-canvas-controls`
  no longer carries `data-has-information-toggle` or `data-panel-open`, which nothing
  set.
- **Round controls are dark, with white icons, in light and dark mode alike.** The
  Canvas's controls, its placeholder toggle, its playback controls, the way out of full
  screen, `Items`' scroll arrows, the `Panel`'s close button and Document's
  page-turn chevron read two new tokens of their own: `--clover-color-control` (the
  background, default `#1a1d1e`) and `--clover-color-control-glyph` (the icon, default
  `#fff`). They no longer read `--clover-color-secondary` and `--clover-color-primary`,
  which a page swaps for its dark mode, and which turned them light there, with the
  accent behind a dark icon under the pointer. Under the pointer, or focused, they take
  the accent; the icon stays white. A page with a dark mode has nothing to set for them.
  To change them, set the two tokens:

  ```css
  .my-viewer {
    --clover-color-control: #102a43;
    --clover-color-control-glyph: #f0f4f8;
  }
  ```

- **Highlights are the accent's, whatever the accent is.** The selected row in the
  `Panel` (an annotation, a Range, a cue, a search hit), the fill of a
  selected annotation drawn as a shape on the Canvas, and the words that matched in
  `Search`'s hits are `--clover-color-accent`, faintly (8%, 18% and 20%). They were a
  fixed blue and a fixed yellow, so they kept those colors under any other accent.

- **`Clover.Items`' hover, selection and focus rings take no room.** They were outlines
  outside each thumbnail, so a slider cut off the first thumbnail's ring and a list or
  grid's rings reached past the edge of the content. Now they take no room, nothing cuts
  them, and the thumbnails line up with what is beside them (see the ring around the whole
  item, below). A grid's cells now stay square for a tall picture too. The items in
  `Items` are `--clover-space-m` (1rem) apart in every layout (`--clover-items-gap`):
  each is a group, a picture with its caption. In `Default`, `Items` has the region's
  inset around it (`--clover-inset`, 1.618rem), as its header has. Each Canvas in an item has its own picture with its own
  label under it: a spread from `behavior: paged` (or the Canvases of a continuous
  Manifest) is one item whose Canvases meet with no gap, labels and all, rather than one
  label "Frontispiece – Title page" across both pages. `ItemModel.label` still joins
  them, for a name of the whole item.
- **A Canvas stays open from page to page.** Once a reader opens a Canvas from its
  placeholder, the next view opens too, its placeholder in view until it draws, and
  closing it brings the placeholders back for every view after. It used to show each new
  view's placeholder again, so a reader paging through a book opened every page by hand.
  Video and sound still start at their placeholder each time, since opening one plays it.
- **The selected thumbnail is clearer.** Hover, selection and focus ring an item's
  pictures from outside, 1px clear of them, rather than inside their edge. It is always
  3px and transparent at rest, so it never grows: the accent for the selection, the text
  color for keyboard focus, and the accent at half strength for hover. Focus adds a
  second ring inside the pictures' edge, `secondary` beside `primary`, so it shows on
  any picture. It is an outline
  on `.clover-items-pictures`, in 4px of room the item keeps around itself
  (`--clover-items-ring-room`) and gives back with a negative margin, so items are still
  `--clover-items-gap` apart and the edge of `Items` never cuts a ring. Only a slider,
  which scrolls across, keeps that room at its sides: a list or a grid keeps it above and
  below alone, so it never reaches past its own sides, which had put a scrollbar across a
  scrolling box with no padding around it. Clover now draws focus's inner ring on
  `.clover-items-pictures::after`. A stylesheet that styled that pseudo-element should
  style `.clover-items-pictures`'s outline instead, and leave `::after` to Clover. The thumbnails' corners are rounded to match, `--clover-radius` (3px), a
  spread's outer corners only: each picture now clips its image, where only a grid's did.
- **Every region keeps what it holds 1.618rem in, the Canvas's controls too, and steps
  down from there.** A region's inset is a new token, `--clover-inset`
  (`--clover-space-l`): `Default`'s header and `Items`, the `Panel` and the
  Gallery's lightbox. They were 1rem in (the panel's accordion text 1.6rem). The picture
  on the Canvas is not inset: it fills the Canvas edge to edge (below). Inside a region, each level is a
  step less: its parts are 1rem apart (the header's title and actions, the view's
  Canvas labels and `Position` over `Items`, About's parts, which were 0.618rem for the
  header and `Items`), what is within a part 0.618rem, and a metadata label 0.382rem
  over its value (was 0.236rem). The Canvas's controls, its placeholder's toggle and its
  navigator sit the region's inset in from the Canvas's edges
  (`--clover-canvas-controls-inset`, `--clover-inset` by default), so they line up with
  the header's title and `Position` over `Items`; they were 1rem in. The playback
  controls for video and sound are unchanged.
  - At home, a Canvas fills the space it is given edge to edge, and its placeholder the
    same, so the placeholder hands over to it without moving. `--clover-canvas-inset`
    (default `0px`) keeps a margin clear around the picture at home instead, the region's
    inset for instance:

    ```css
    .clover-canvas {
      --clover-canvas-inset: var(--clover-inset);
    }
    ```

    The renderer takes the inset from its viewport's padding, so whatever padding a
    stylesheet gives `.clover-canvas-viewport` is kept clear at home.

  - For a tighter layout everywhere, set `--clover-inset: var(--clover-space-m)` on
    `:root` or any ancestor.
  - In the `Panel`, the accordion's headings and content sit on the panel's
    inset, as its tabs' content does: the boxes reach out over the panel's padding.
  - A slider's thumbnails slide under a shadow at either end, as the
    `Panel`'s headings do: at the start once the slider has scrolled, at
    the end while there is more, and at neither when all its thumbnails fit. Each shadow
    is as tall as the pictures and level with them, not the captions under them. The
    slider's own scroll drives them (a named scroll timeline); browsers without
    scroll-driven animation show none. Its items snap to the slider's start rather
    than to the ring's room before them, so a slider at rest has not scrolled.
  - `Default`'s thumbnails run on past the end padding around `Items` to the edge of
    their `SplitPane`, as the Canvas does, while the labels and `Position` over them
    keep the padding. `Items`' arrows line up with what is above them: the left one `s`
    past the line the labels start on, the right one under the Canvas's controls,
    `--clover-inset` in from the pane's edge, as they are.

- **Phones.** iPhone Safari can put a video full screen, but no other element. There, the
  Canvas offers no full-screen control for images, and a video's full-screen button opens
  the system player. The same applies inside an `<iframe>` that is not allowed
  full screen, where the button used to do nothing. Other browsers are unchanged.
- **The playback controls for video and sound keep their size.** The play, volume, time,
  chapters, captions and full-screen controls hold their size, and the current chapter's
  title gives way to them, shortening with an ellipsis. Where they still do not fit, the
  bar wraps (see Fixed).
- **Captions show once on iPhone.** iOS Safari turns a caption track on by the reader's
  caption settings, and drew its own copy of each cue in the picture, under Clover's. The
  tracks Clover draws stay `hidden`, and the media's own stay `disabled` until chosen, so
  the page shows one copy: Clover draws the cues and fills the transcript. In the system
  player the chosen track is `showing` (see Fixed).
- **Without the stylesheet**, the Canvas keeps its size, because its geometry is set inline.
  The exit full-screen button stays hidden until the page goes full screen, and icons keep
  their own size.
- **Server rendering.** `Root`, `Label` and `Items` render with `renderToString` when
  `iiifContent` is an object. Nothing reads `window` before the component mounts.
- **Checked in browsers.** Every change is checked in Chromium, WebKit and Firefox, in
  WebKit at iPhone size with touch, and on React 18 and 19. The checks include axe and a
  Manifest of 1,000 Canvases.

- **Summaries are cut to five lines, with "Read more".** `Summary`, which shows every
  summary Clover does (About's, a Collection's, a Canvas's in its information box), clamps
  its text to `--clover-summary-lines` lines (default `5`) and puts a "Read more" button
  under it when it runs longer (`aria-expanded`, "Read less" to cut it again; new
  strings `readMore` and `readLess`). Set the property for more or fewer lines, or
  `none` for the whole text:

  ```css
  .my-layout .clover-summary {
    --clover-summary-lines: 3;
  }
  ```

  `Clover.ReadMore` gives text of your own the same button: it wraps one element, which
  its own CSS clamps, and marks it `data-read-more="open"` while open. A summary now sits
  in a `.clover-read-more` box with its button, and an empty one renders nothing.

- **Popups open one at a time.** The Canvas's information and its menus (annotations,
  Choice, an animation's frames) and the playback controls' menus:
  opening one closes whichever other is open, anywhere on the page, however it was
  opened. A key opens one without the press outside that closes a menu, so the
  information box and the annotations menu could both be open, one over the other. Each
  still closes itself as it did (Escape, a press outside). `Clover.useOneOpen` joins a
  popup of your own:

  ```jsx
  const [open, setOpen] = useState(false);
  Clover.useOneOpen(open, () => setOpen(false));
  ```

- **Every control that shows an icon alone names itself in a `Tip`**, on hover and on
  keyboard focus, with its keyboard shortcut when it has one: "Zoom in (+)", "Mute (M)".
  The text is the control's accessible name, from the same translation (WCAG 2.5.3); the
  shortcut's format is a string of its own, `controlShortcut`, for each language. Escape
  hides it, the pointer can move onto it, and it stays until the pointer or focus leaves
  (WCAG 1.4.13). Controls with a key carry `aria-keyshortcuts`, and the Canvas now takes
  its keys while any of its own controls has focus, not only the image: `+`, `−`, `0`,
  `R`, `⇧R`, and `K`, `M`, `J`, `L` for video and sound.
  - `Clover.Tip` shows the name for controls of your own:
    `<Clover.Tip label={label} shortcut={shortcut} />`, last inside the control. It takes
    `lang` for a name in another language than its control's, and a `<label>` around a
    radio or checkbox can hold one: it shows while the input has keyboard focus, and
    Escape hides it there too.
  - A `Tip` is always on top. The popups the Canvas's controls open (its information, its
    menus) hang below the controls and under them, so no popup covers a control's name;
    a `Tip` had shown behind an open menu, all but hidden. The information box's close
    button shows its `Tip` below it, inside the box, which had cut it off above.
  - `Previous` and `Next` are the arrow alone: the name is hidden for sight (inline, so
    without the stylesheet too) and shown in their `Tip`. They take no `iconOnly` and no
    children for a visible label; to rename them, set `commonPrevious` and `commonNext`
    in your i18n resources.
  - A `controlButtons` replacement gets `tip` to render inside its button, and
    `aria-keyshortcuts` in `buttonProps`.
  - Rotate left mirrors only its icon, not the whole button, so its `Tip` reads the
    right way around; on hover its icon turns a little the other way. A stylesheet that
    relied on `transform: scaleX(-1)` on `[data-button="rotate-left"]` now finds the flip
    on its `svg` (`scale: -1 1`).
  - The Canvas's controls are named by `aria-label` rather than by their icon's SVG
    `<title>`, which browsers also showed as a tooltip of their own. A test or stylesheet
    that looked for the `<title>` should use the button's name.

- **`Clover.Split`, `Clover.SplitPane` and `Clover.SplitHandle`**, panes side by side and
  the bar the reader drags between them. One pane beside each bar has a `size` (with
  `min` and `max`, in px, rem or %); the other takes what is left. The bar is a focusable
  `separator`: the arrow keys move it (Shift for bigger steps), Home and End go to the
  limits, and a click or tap steps the pane through its narrowest, its own `size` and its
  widest. A pane's `min` holds in the
  layout too, not only under the bar: where the Split is narrow, a sized pane gives way
  down to its own `min` before the others go below theirs. Docked beside the Canvas at
  about 580px, `Default`'s `Panel` had kept its full 24rem and left the Canvas
  171px; it now shrinks toward 14rem, and the Canvas keeps 16rem. With `storageKey` the
  reader's sizes are remembered. Not tied to any part: the templates use it, and so can
  your own layouts. Dragging the bar does not blink the picture: a `Canvas` redraws in
  the same frame it is resized, wherever it sits.

  ```jsx
  <Clover.Split storageKey="my-layout">
    <Clover.SplitPane min="16rem">
      <Clover.Body />
    </Clover.SplitPane>
    <Clover.SplitHandle />
    <Clover.SplitPane size="24rem" min="14rem">
      <Clover.Panel />
    </Clover.SplitPane>
  </Clover.Split>
  ```

- **The Canvas's controls tuck away and spring back.** Its round controls, the navigator
  and a video or sound's playback controls move as they fade: leaving, they accelerate
  0.618rem toward their edge (up, or down for the playback controls); coming back, they
  spring out, a touch past and back. They faded on two timings before (the navigator's
  150ms, the rest 200ms, on a curve that popped on the way out); now they share one and
  move as one. Captions rise and fall with the playback controls, by `translate` rather
  than `bottom`.
  - Whether they show is decided once, on `.clover-canvas`: `--clover-controls-shown` (0
    or 1), `--clover-controls-events` and `--clover-controls-timing`, which each of them
    reads. Set `--clover-controls-enter`, `--clover-controls-leave` or
    `--clover-controls-tuck` there to change the motion. With reduced motion, the
    controls still come and go, without moving.
  - The navigator hides by `opacity` and `pointer-events`, as the controls do, no longer
    by `visibility`.
- **The `Panel`'s toggle, `PanelToggle`, never fades.** The Canvas's other
  controls fade when the pointer leaves; the toggle stays, in the Canvas's top corner (in
  `Default` and `Document`, on the bar beside the Canvas while the panel is open there),
  on wide screens and phones alike. That includes a lone video or sound, which shows no
  image controls, and a placeholder, whose own toggle steps aside for it. Beside the
  other controls it keeps their own gap. The controls now fade one by one rather than
  all together: a stylesheet that faded `.clover-canvas-controls` itself should fade its
  buttons instead.

- **`Canvas` (experimental).** Clover's own 2D pan-and-zoom renderer for images, video
  and sound, drawn with WebGL2 and falling back to Canvas2D. It replaces OpenSeadragon
  and Vidstack, which this package does not use.

  ```jsx
  import * as Clover from "@nulib/clover";
  import "@nulib/clover/styles.css";

  <Clover.Canvas
    body={paintingBody}
    label="A letter"
    onReady={(canvas) => canvas.zoomBy(2)}
    onViewportChange={({ x, y, width, height }) => {}}
  />;
  ```

  It covers what 3.x `Image` does, apart from OpenSeadragon's own configuration:
  - **Image services.** IIIF Image API 3.0, 2.1.1 and 2.0, tiled from `tiles`, from a
    level 0 tree's `sizes`, or from tiles Clover cuts itself. Requests use each version's
    canonical URLs.
  - **Images and regions.** `body` and `src` arrays, `isTiledImage`, and `body.region`
    clips.
  - **Light on the network and the main thread.** While the view moves, tiles are
    fetched for where it will land rather than for each view on the way, and new tiles
    reach the GPU a few per frame, so a burst of them never stalls one.
  - **Annotations, drawn over their regions on the Canvas.**
  - **Controls:** the same as 3.x `Image`'s, with `controlButtons`.
  - **Full screen, rotation and keyboard control**, and a **navigator** (an overview in
    the top left). Reset turns the image upright the short way: after four turns right
    it does not spin back a whole turn, and after three it turns one more quarter. The
    navigator is off by default, and its code loads only once it is on; turn it on with
    `navigator`:

    ```jsx
    <Clover.Canvas src={src} isTiledImage navigator />
    ```

  - **Loading its own.** `iiifContent` on a `Canvas` outside any `Root` loads what it
    draws, as a `Root` would: a Canvas, a Manifest's first Canvas, a Collection's first
    Manifest's, or the Canvas a content state names, by URL or as an object, in any
    Presentation version, fetched with `options.request` and upgraded as it loads. Until
    it arrives the Canvas shows its background and the loading bar; if it cannot be
    loaded, or has no Canvas, it says so (`role="alert"`) with the reason. It draws the
    Canvas's own annotations (its `annotations` pages, embedded or referenced) and a
    content state's, unless you pass `annotations`, and its information control shows the
    Canvas's label, summary and metadata. The loading is its own chunk, fetched only by a
    Canvas given it.

    ```jsx
    <Clover.Canvas iiifContent="https://example.org/canvas.json" />
    ```

  - **For hosts.** The `onReady` handle gains `zoomToAnnotation(id)`, which zooms to an
    annotation's region on the Canvas and focuses it, `fitCanvasRect(canvasId, rect)`,
    which frames a region of a shown Canvas, and `getCanvasRegion()`, the visible part of
    the Canvas filling most of the view in its own coordinates, and `atHome`, whether the
    view is still fitted whole (false once the reader zooms, pans or turns it, true again
    on `home()`; a resize keeps it). `options.request` sets
    credentials, headers and `fetch` for every request the Canvas makes.
    `placeholder={false}` opens a Canvas past its placeholder, and children render with
    the Canvas's controls, after its own (a host's own controls).
  - **An annotations menu.** With `annotations`, a comment control among the Canvas's
    controls lists them by their text. Picking one zooms to it and keeps its region
    highlighted, as clicking the region on the Canvas does.
    `controls={{ annotations: false }}` hides it.
  - **One place for what the controls open.** The information box (below) and the menus
    (annotations, Choice) hang `s` below the Canvas's controls, lined up with their end
    (`--clover-canvas-controls-inset`), no wider than 22rem or taller than the Canvas
    leaves room for, with one look; in a short Body, beside the controls. The information
    box had hung at its own distance, 1rem in from the edge, out of line with the menus.
    The menus are now the Canvas's own children, as the box is, not the controls': a
    stylesheet that reached them through `.clover-canvas-controls .clover-canvas-menu`
    selects `.clover-canvas > .clover-canvas-menu` instead.
  - **A caption of Canvas information.** When a shown Canvas has a `summary` or
    `metadata` (Cookbook 0029, "metadata anywhere"), an `i` control among the Canvas's
    controls slides out a closable box over the picture with each Canvas's label,
    summary and metadata.
    `Canvas` renders as a `<figure>` (it was a `<div>`), and the box is its `<figcaption>`;
    the captioned Canvases' labels name the figure. Values keep IIIF's limited HTML,
    sanitized as 3.x's Primitives do, and the sanitizer loads only when the box first opens.
    `controls={{ information: false }}` hides it. Its close button is the round control
    every other is.
  - **Placeholder Canvases.** A Canvas with a `placeholderContainer` (Presentation 3's
    `placeholderCanvas`) shows its image first,
    fitted and centered, with a toggle in the top right (the Viewer's magnifier) to open
    the Canvas; clicking the image opens it too. Once open, the toggle is a magnifier with
    a minus, which goes back to the image. Until then the Canvas is held back: no
    tiles, pan or zoom, hotspots, `Choice`, or video and sound. The information control
    and the annotations menu are not held back: a pick from the menu opens the Canvas and
    frames the annotation once it is drawn, as a pick from a list beside it does. Closing
    the Canvas back to its placeholder lets go of the pick (`onAnnotationSelect(null)`),
    so picking it again opens it again. The toggle goes back to the placeholder, and each new set of
    `canvases` starts from its placeholder. For video and sound the toggle is a large play
    button in the middle of the image, its icon in the proportion a control's has (1rem
    of 2.236), and opening starts playback; since the whole still plays it, pointing
    anywhere on the still lights the button, as pointing at it does. Once open it is the
    close control in the top right, like the image's. The close control stays in sight
    while the other controls fade, and so do the information control (the `i`), the
    annotations control, over a picture or a recording, and, while paused, a recording's
    (or an animation's) Play, at the start of its bar, so what a Canvas says of itself,
    what is said of it, and playing are always a press away; hovering any of them never
    brings the others back. Playing, its Pause fades with the rest. The transport's scrim, seek bar and other controls still fade:
    each fades on its own now, rather than the transport's box, and the scrim is the
    transport's `::before`. A rule of yours setting `opacity` on `.clover-canvas-transport`
    no longer fades it; one setting its `background` styles the box, not the scrim.

  It also draws IIIF Canvases, in Presentation 4: pass one, or the few shown together (a
  spread), as `canvases`. Upgrade older IIIF with `toPresentation4()` first. Inside a
  `Root`, given nothing to draw, it shows the Root's current view instead.
  - **Several images on one Canvas.** Each painting annotation's image is placed at its
    target. A `Choice` paints its first item, and a Canvas larger than its image is
    filled.
  - **Several Canvases** are laid out in reading order by `viewingDirection`, in any of
    the four directions.
  - **Choice.** A control with a bullet-list icon, beside the Canvas's other controls,
    lists a Canvas's `Choice` items and swaps between them, keeping the reader's view.
    It is added to `ControlButtons` as `choice`, so it can be replaced like the others.
  - **Controls on demand.** The Canvas's controls, the navigator (when on) and a dark
    shade behind them appear on pointer activity or keyboard focus inside the Canvas,
    and fade after `options.hideDelay` (2000 ms), as the bar of 3.x's Player does. Under
    a finger, a tap on the picture shows and hides them instead.
  - **No Manifest awareness.** `Canvas` does not step through a Manifest. Grouping
    Canvases by `behavior` (`individuals`, `paged` spreads with `facing-pages` and
    `non-paged`, `continuous`) and moving between them is the host's job.

  ```jsx
  <Clover.Canvas
    canvases={[leftPage, rightPage]}
    viewingDirection="right-to-left"
  />
  ```

  - **Video and sound.** A Canvas painting a `Video` or `Sound` body plays with Clover's
    own playback controls, styled as the bar of 3.x's Player: play, seek, volume, time
    and captions, with no Vidstack.
    - **Video.** A single video or sound Canvas is always fitted to the space it is
      given, at the video's own aspect. It does not pan, zoom or rotate. Full screen
      moves into the playback controls at the bottom, and the controls at the top and
      the dark shade behind them are not shown. Click the picture to play or pause, and
      use <kbd>Space</kbd>/<kbd>k</kbd>, <kbd>j</kbd>/<kbd>l</kbd> and <kbd>m</kbd> on
      the focused Canvas.
    - **Shared controls.** The playback controls show and fade with the Canvas's other
      controls, through the same `hideDelay`, pointer-leave and focus rules. They all now
      linger for a second after the pointer or focus leaves the Canvas, rather than
      vanishing at once. Mouse focus (a click on the picture) no longer keeps them
      showing; keyboard focus still does.
    - **Sliders.** The seek bar and the volume are solid and edgeless: the rail 65% white
      where nothing is loaded, 90% where it is, the played span in the accent, the thumb
      white, with no dark ring around rail or thumb (`--clover-player-track-shadow` is
      `none` by default). The scrim keeps them at 3:1 over the lightest picture (WCAG
      1.4.11): it is at least 60% black up to the seek bar and fades out above it, for
      video and sound alike (sound's own softer scrim is gone). A focused thumb keeps its
      ring.
    - **Inset as the image controls are.** The playback controls and the caption cues
      sit in from the Body's sides and foot by `--clover-canvas-controls-inset` (`l` by
      default), as the Canvas's other controls do, rather than `m`; set that property to
      move them all together. In a Body narrower than 28rem the bar's controls are `xs`
      apart rather than `s`, so they keep to two rows at 320px.
    - **`navigable` gesture option.** `options.gestures.navigable: false` holds the
      camera still for any Canvas.
    - **Captions.** WebVTT files from `supplementing` annotations, one per language for
      a `Choice`, become caption tracks. Clover draws them on the scale, from the page's
      own text size, so a reader's larger default text makes them larger. Style them
      with `--clover-player-caption-surface` (the box), `--clover-player-caption-text`
      and `--clover-player-caption-edge` (a `text-shadow`, `none` by default), and set
      their size or font on `.clover-canvas-captions-cue`. A system's own caption
      settings apply where its player shows them (an iPhone's full screen, picture in
      picture). The Captions control's glyph tells whether they show: an outlined "CC"
      card while they are off, a filled one while they are on. The bar that marked it
      under the glyph is gone (Repeat keeps its own); a rule of yours for
      `.clover-canvas-transport-button[data-active]::after` no longer applies.
    - **Poster.** A `placeholderContainer` image is the video's poster.
    - **HLS** plays through `hls.js` wherever the browser supports it, Chromium's native
      HLS included, and natively only where it does not (older iOS).
    - **Sound** plays with the same playback controls, over the
      accompanying (or placeholder) Canvas's image. It has no waveform.
    - **New props and options.** `onMediaElement` hands a host the element, and
      `onEnded` fires at the end. `onCaptionChange` tells a host the caption file the
      reader picks in the Captions menu (`{ id, language }`, or `null` for Off), and
      `caption` (a file's `id`) chooses the one shown while captions are on, for a
      transcript of a host's own to lead and follow; inside a `Root` the Canvas reads it
      from the Root's new `clover.captions` channel, which `Transcript` sets.

    ```jsx
    <Clover.Canvas
      canvases={[videoCanvas]}
      onMediaElement={(video) => {}}
      onEnded={next}
    />
    ```

  Nothing is fetched until a `Canvas` comes within half a screen of view: no image
  service, tiles, video, sound or captions. A hidden `Canvas` waits until it is shown.

  Viewport coordinates are in the image's own coordinates, ready to use as an `xywh=`
  region. An image served without CORS is still displayed, as a real `<img>` placed by
  the same camera.

  A standalone `Canvas` is 33.0 kB of JavaScript gzipped, translations included, and the
  whole `Viewer` is 39.3 kB, plus 3.9 kB for the stylesheet. 3.x `Image` with
  OpenSeadragon is 121 kB. Video and sound add a separate 4.2 kB chunk, loaded only when
  a Canvas paints them. `hls.js`, DOMPurify and the Presentation 4 upgrader load only when
  needed. The budgets in `build/size-budget.json` were raised for `Root` (Canvas 34 kB)
  and then for `Items`, the `Panel`, annotations and transcripts (Canvas
  36 kB, Viewer 54 kB, stylesheet 5.8 kB), and again for Contents and Collections
  (Viewer 56 kB, Classic 55 kB), for the Document template's stylesheet
  (`templates.css` 2.2 kB), and for Content Search (Viewer 58 kB, Classic 57 kB, Document
  58 kB, stylesheet 6.2 kB). Search loads with the panel: split into a lazy chunk it
  measured larger, not smaller (Viewer 58.9 kB against 56.9). The Map tab adds 0.8 kB to
  the Viewer and 0.7 kB to a standalone Canvas: through esbuild, its lazy chunk splits
  the modules it shares with the parts into more chunks, each gzipped and wired on its
  own (the code itself is about 100 bytes). The Canvas budget was raised to 37 kB for it,
  and the Viewer's, Classic's and Document's by 1 kB for annotations on a point or a
  shape (0.4 kB on a Canvas, 0.5 kB on a Viewer, the SVG reader itself loading on
  demand), then each by 1 kB for animations (0.8 kB on a Canvas: frame detection and the
  renderer's `setHidden`/`isReady`, the clock and the frames' playback controls loading
  on demand), and by 1 kB for Download and renderers (Viewer 0.7 and 0.4 kB; the
  stylesheet's budget to 6.5 kB).
  The Classic and Document budgets were raised to 62.5 and 63 kB for `Split` (2.1 kB:
  pointer and keyboard resizing, the separator's value, limits and remembered sizes) and
  the panel sliding over the page, and the stylesheet's to 6.8 kB for the `SplitHandle`
  and controls that fade one by one.
  The Viewer's budget was raised to 61.5 kB and the stylesheet's to 7 kB for the
  `Panel`'s accordion layout (the Sections that hold tabs and boxes alike).
  The Canvas budget was raised to 38.5 kB for full screen on iPhone (0.5 kB: the check
  for whether an element can go full screen, and handing a video, even one drawn into the
  `<canvas>` element, to the system player).
  The budgets were raised for the controls' `Tip`s, their keys and Escape (0.7 kB on a
  standalone `Canvas`, 34.7 to 35.4; about 0.8 kB on each template; 0.3 kB of CSS, the
  stylesheet 6.9 to 7.2): `Canvas` 35.8 kB, the Viewer with `Default` 61.0,
  `Document` 61.6 and `Gallery` 53.6, the stylesheet 7.5.
  `<clover-viewer>`'s was raised to 92.5 kB, for the Canvas's inset at home,
  `Position`'s two texts and the reader's open-or-closed choice, which brought it to its
  92.0.
  The stylesheet's budget was raised to 7.6 kB for the accordion's headings staying in
  sight, which brought it to 7.5 kB (7,513 B), and to 7.7 kB for the type scale's two
  new steps and stepped captions, and for those headings holding inside the panel's
  padding, which brought it to 7,647 B, then to 7.9 kB for the faint shadows that show
  content passing under them (7,891 B), and to 8 kB for a lone section that cannot be
  closed (7,905 B), then to 8.1 kB for the same shadows at a slider's ends (8,082 B). For that, and for a content state opening a Collection on one of its
  members, `Document`'s budget was raised to 61.7 kB (61,609 B), then to 61.9 kB for the
  `Panel`'s Collection section beside its own `CollectionSelect` (61,784 B),
  and `<clover-viewer>`'s
  to 92.7 kB (92,603 B), then to 92.8 kB for the slider's shadows in its inlined
  stylesheet (92,710 B). For the `Panel`'s Collection section fetching a
  `partOf` Collection when it opens (`openCollection`), `Document`'s was raised to 62 kB
  (61.92 kB) and `<clover-viewer>`'s to 93 kB (92.9 kB).
  For the Collection section's summary, homepage and id, `Default`'s header thumbnail, a
  pressed section scrolling its start into view and the accordion's closed headings in
  the accent, `Default`'s budget was raised to 61.2 kB (61,027 B), `Document`'s to
  62.4 kB (62,190 B), the stylesheet's to 8.3 kB (8,191 B) and `<clover-viewer>`'s to
  93.4 kB (93,232 B).
  The sizes are now measured as a Vite app builds them for production (Rollup, minified),
  where they were measured with esbuild. Through the package entry, esbuild's code
  splitting counts a module as reachable from the page by its re-export alone, even once
  tree shaking drops it. So a lazy chunk sharing modules with the entry drags them up
  front: with the Viewer's on-demand `Default`, every import from `@nulib/clover`
  measured as the whole Default template, a standalone `Canvas` included (62.4 kB).
  Rollup and webpack split by what is used. Rollup numbers are smaller, so every budget
  was set again from them: a standalone `Canvas` 34.7 kB (budget 35.2), the Viewer
  shell 0.9 kB (1.2), and the Viewer with `Default` 59.6 kB (60.2), `Document` 60.2 kB
  (60.8) and `Gallery` 52.2 kB (52.8). Before the shell, every template paid for
  `Default`'s parts: Gallery about 10 kB. MapLibre on
  a map is 289.7 kB and `@nulib/clover/map` 18.0 kB before it. `<clover-viewer>` draws
  `Default` up front (budget 92 kB; measured from its own build, as before). `Default`'s
  styles moved from `templates.css` (budget 1.9 kB) to the stylesheet (budget 7.2 kB). A
  page bundled with esbuild and code splitting still gets the up-front `Default` parts
  described above.
  MapLibre is 286.8 kB on a map (budget 300 kB), and `@nulib/clover/map` 17.4 kB before
  it (budget 20 kB). The whole Viewer, everything included, is 60.2 kB, a standalone
  Canvas 37.6 kB, the Classic template 59.0 kB, the Document template 60.0 kB, the
  stylesheet 6.3 kB and `templates.css` 1.8 kB. Bundled through the package entry with esbuild, a
  standalone Canvas measures 34.7 kB; imported directly it is 32.9 kB, as Rollup bundles
  it.
  The accessibility work of October 2026 brought a standalone `Canvas` to 44.5 kB, the
  Viewer with `Default` to 74.1, `Document` to 76.0, `Gallery` to 63.6, the map before
  MapLibre to 24.1 and `<clover-viewer>` to 111.3. Most of it was won back by loading on
  demand what not every page uses: the seven languages after English (5.6 kB); the panel
  sections past About (Collection, Contents, Search, Transcript, Annotations); the
  hotspots and the Canvas's annotations and Choice menus, fetched as soon as a Canvas has
  annotations or a Choice, so they are there before they are pressed (`.clover-canvas`
  now carries `data-animated` on an animation, as it does `data-media`); the navigator;
  the Content Search client, with the first search; and, in `<clover-viewer>`, the
  styles for media and maps. Twenty-seven unused strings went too. What remains is the
  accessibility work itself, and the budgets were set from the new sizes: a standalone
  `Canvas` 35.6 kB (budget 35.8, unchanged), the Viewer with `Default` 61.3 (61.5),
  `Document` 63.3 (63.5), `Gallery` 54.4 (54.6), `@nulib/clover/map` 17.2 before
  MapLibre (lowered from 20.0 to 17.3), the stylesheet 10.4 (10.6), `templates.css` 1.9
  (2.1; at 1,916 B it had passed its 1.9 unnoticed, the test stopping at the first page
  over) and `<clover-viewer>` 95.7 (95.9). Scrolling a hotspot's note longer than the
  Body then brought `<clover-viewer>` to 95.9 kB (95,934 B), 34 B over that, and its
  budget was set to 96.1. Items' pager, which replaced the `Pager` part (stepping a
  Collection's members, and a count that keeps its widest room), then added about
  0.4 kB to each template: the budgets were set to the Viewer with `Default` 62.0 kB
  (61,882 B), `Document` 64.0 (63,884 B), `Gallery` 55.1 (54,931 B) and
  `<clover-viewer>` 96.9 (96,709 B). Document's continuous column of sheets, the toggles
  on the spine (placed by `useSpine`, focus following them with `useFollowFocus`), the
  thumbnails' toggle dragged with their pane, and the spine's Tips then raised the
  Viewer with `Default` to 62.5 kB (62,418 B), `Document` to 65.2 (65,085 B), the
  stylesheet to 10.7 (10,657 B) and `<clover-viewer>` to 97.6 (97,437 B);
  `templates.css` is 2.0 kB (2,032 B), within its 2.1. The Transcript's language row
  beside its heading (the accordion's slot for it, the codes, their popovers), the
  captions menu's codes, one caption choice for the Canvas and the Transcript, and
  balanced labels then raised a standalone `Canvas` to 35.9 kB (35,878 B), the Viewer
  with `Default` to 62.9 (62,775 B), `Document` to 65.6 (65,460 B), `Gallery` to 55.2
  (55,154 B), the stylesheet to 11.1 (11,036 B) and `<clover-viewer>` to 98.3
  (98,200 B). Plain-text transcripts (the panel reading whether a Canvas has one) then
  raised the Viewer with `Default` to 63.0 kB (62,945 B), `Document` to 65.7 (65,626 B),
  `Gallery` to 55.4 (55,319 B) and `<clover-viewer>` to 98.5 (98,439 B). Every
  annotation in the panel, by layer and Canvas and kept in step with the view, then
  raised the stylesheet to 11.2 kB (11,104 B) and `<clover-viewer>` to 98.6
  (98,584 B); the Viewer with `Default` is 63.0 kB (62,966 B), within its 63.0. Masking
  the hotspots beneath the active one then raised `<clover-viewer>` to 98.7 kB
  (98,642 B); the stylesheet is 11.2 kB (11,168 B), within its 11.2. Letting go of a pick (a
  click off it, Escape, and their description) and the picked hotspot's name then raised
  a standalone `Canvas` to 36.1 kB (36,070 B), the Viewer with `Default` to 63.2
  (63,139 B), `Document` to 65.9 (65,840 B), `Gallery` to 55.6 (55,511 B) and
  `<clover-viewer>` to 99.0 (98,954 B); the stylesheet is 11.2 kB (11,179 B). A content state's note, and the
  Canvas opening for a pick made outside it, then raised a standalone `Canvas` to
  36.2 kB (36,177 B), the Viewer with `Default` to 63.5 (63,462 B), `Document` to 66.2
  (66,158 B), `Gallery` to 55.9 (55,830 B), `@nulib/clover/map` before MapLibre to 17.5
  (17,425 B) and `<clover-viewer>` to 99.4 (99,296 B). Reading text strictly by its `format`
  then raised the Viewer with `Default` to 63.7 kB (63,624 B), `Document` to 66.4
  (66,319 B), `Gallery` to 56.0 (55,977 B) and `<clover-viewer>` to 99.6 (99,482 B). Default's `fill`,
  framing a pick once its view is drawn, and `animateAnnotations` then raised a standalone
  `Canvas` to 36.3 kB (36,229 B), the Viewer with `Default` to 63.8 (63,715 B),
  `Document` to 66.5 (66,397 B), `Gallery` to 56.1 (56,062 B), the stylesheet to 11.3
  (11,224 B) and `<clover-viewer>` to 99.7 (99,645 B). The annotations menu over a
  placeholder then raised the Viewer with `Default` to 63.9 kB (63,788 B), `Gallery` to
  56.2 (56,120 B) and `<clover-viewer>` to 99.8 (99,732 B); a standalone `Canvas` is
  36.3 kB (36,283 B), within its 36.3. Annotations as the content
  (pages followed through `next`, the Manifest each names, the move between them, kept
  across moves) then raised the Viewer with `Default` to 64.2 kB (64,107 B), `Document`
  to 66.9 (66,781 B), `Gallery` to 56.5 (56,445 B), `@nulib/clover/map` before MapLibre
  to 17.8 (17,738 B) and `<clover-viewer>` to 100.2 (100,139 B). The rest of it, the
  annotations' own loading and the list's other Manifests, loads only when used. A
  Canvas shown on its own, a `Canvas` loading its own (`iiifContent`), the CC glyph, the
  `i` in sight and the upgrader's fragment fix then raised a standalone `Canvas` to
  36.6 kB (36,508 B), the Viewer with `Default` to 64.5 (64,383 B), `Document` to 67.2
  (67,092 B), `Gallery` to 56.7 (56,605 B), `@nulib/clover/map` before MapLibre to 17.9
  (17,876 B), the stylesheet to 11.4 (11,348 B) and `<clover-viewer>` to 100.6
  (100,537 B). About's "Part of", the Canvas's loading and the fix load only when used.
  Rationing WebGL contexts, following links (0022), images in popovers (0377), comments
  on a whole Canvas (0266), annotations on a recording's time (0103) and the transport
  fading by its parts then raised a standalone `Canvas` to 37.3 kB (37,298 B), the Viewer
  with `Default` to 65.3 (65,340 B), `Document` to 68.0 (68,014 B), `Gallery` to 57.5
  (57,519 B), `@nulib/clover/map` before MapLibre to 17.9 (17,929 B), the stylesheet to
  11.6 (11,586 B) and `<clover-viewer>` to 102.1 (102,132 B). Reading the links, the
  comments and the timed annotations loads only for a Canvas with annotations.
  Annotations that follow a recording, and reading an annotation's several targets,
  then raised a standalone `Canvas` to 37.6 kB (37,473 B), the Viewer with `Default` to
  65.6 (65.51 kB), `Document` to 68.3 (68.18 kB), `Gallery` to 57.8 (57.71 kB) and
  `<clover-viewer>` to 102.6 (102,501 B). What a Canvas loads up front is the reading of
  `xywh=…&t=…` and of groups of targets, a pick that follows the recording left unframed,
  and the overlay layer's `move`; the track itself, following it frame by frame, and
  going to a pick load with the hotspots, for a Canvas with annotations. Placing each
  hotspot on whole device pixels (under Fixed) then raised a standalone `Canvas` to
  37.7 kB (37,630 B), the Viewer with `Default` to 65.7, `Document` to 68.4 (68,338 B),
  `Gallery` to 57.9 and `<clover-viewer>` to 102.7 (102,635 B): 29 B on a Canvas.
  Hiding a page from the Canvas's menu (the hidden pages' state and the one filter of
  what is drawn), the seek bar's chapter under the pointer and its highlight shared with
  `Contents`, and their styles, then raised a standalone `Canvas` to 38.0 kB (37,925 B),
  the Viewer with `Default` to 66.1 (66,073 B), `Document` to 68.8 (68,771 B),
  `Gallery` to 58.4 (58,314 B), `<clover-viewer>` to 103.3 (103,270 B) and the
  stylesheet to 11.8 (11,783 B). The menus, the eye, the transport and `Contents` load
  on demand; what a Canvas loads up front is the pages' state and the props it passes.

  The API is experimental and may change in any release.

### Changed

- **Lighter, from a pass over dead code (Mat, 2026-10-27; `DRY.md`, Phase 1).** What a
  page loads, measured by the build: the Default template's page 70.3 kB gzip (70.8
  before), Document's 72.8 (73.3), Gallery's 60.2 (60.8), a Canvas's or a Timeline's first
  load 38.7 (38.9), the stylesheet 15.5 (15.6), a `<clover-viewer>` 113.9 (114.4) and its
  own entry 95.2 (95.9). What went, none of it reachable from a page: the renderer's
  path for a WebGL context restored (the renderer lets a lost context go at once), its
  members and options no caller used, the scroll track's vertical axis and numeric
  paging, the Panel sections' uncontrolled state, two icons, the media controller's
  unread state, and rules in `Canvas.css` and `Canvas/Annotations.css` that the
  elements' inline geometry always overrode (a host's own rules for those classes were
  overridden too, so none changes). The Default template's root no longer carries
  `data-panel-open`, which nothing read: a page that styled by it can read
  `[data-open]` on the panel's pane. The budgets in `build/size-budget.json` follow:
  each one that fell, to its measured size and about 250 B more, and a `<clover-canvas>`
  alone, which a Canvas loading its own chapters and deep links (Fixed, below) grew to
  82.8 kB, raised to 83.0. The Ranges' reader loads only for a Canvas that plays, and an
  annotation's name only with its hotspots, so neither weighs on a still image.

- **A Timeline no longer loads the image renderer (Mat, 2026-10-27; `DRY.md`, A3).**
  Sound has no picture to draw, so a `Timeline` (standalone, loading its own, or a
  Root's view, `Body`'s too) now draws on a small surface of its own in place of Canvas's
  WebGL renderer: nothing of the tiles, the camera or the gestures loads for it, and in
  view it no longer holds one of the page's WebGL contexts. It plays as before: the same
  player, transport, captions, chapters and notes; a click on its view plays and pauses
  and a finger's tap shows the controls; its view keeps its name, its keys and its
  focus. A Timeline alone now loads 23.4 kB gzip up front (38.7 before), a
  `<clover-timeline>` page 66.9 kB (81.5). A Root's shared content state now names a
  Timeline view with no region, where it carried an `xywh` a Timeline cannot have. A
  `Canvas` handed a Timeline still draws it with the renderer. The elements' Canvas view
  and its renderer are now two chunks, fetched together, so a Timeline can take one
  without the other; that costs an element page holding a Canvas about 0.56 kB, of which
  reading what a container paints one way (below) wins back 0.1 to 0.33 kB. A React
  page, whose bundler makes its own chunks, changes by under 50 B.
  `build/bundle.test.mjs` now fails if a Timeline can reach the renderer. Nothing to do
  when upgrading.

- **What a container paints is read one way (Mat, 2026-10-27; `DRY.md`, A2).** A
  thumbnail, Items' kind of each item, the Body's renderer, a region's image, the
  Canvas's layout, the Map's overlay and the Scene's models now read painting
  annotations by one rule (`core/painting.ts`, `core/painted-bodies.ts`): `painting`
  among the motivations, or none said; Presentation 4's groups (`Composite`,
  `Independents`, `List`) unwrapped; a `Choice`'s first item; a `SpecificResource`'s
  source. So a Canvas that paints its image inside a group now has that image as its
  thumbnail and still, and Items calls it an image (it called it `Composite`); Items no
  longer takes a body from an annotation that does not paint; and the Map draws the
  image of a georeferenced Canvas whose painting annotation names no motivation. The
  package's twenty copies of one helper are one (`lib/asArray.ts`). Measured: the
  Default template's page 70.0 kB gzip (70.3 after Phase 1), Document's 72.6 (72.8),
  Gallery's 60.1 (60.2), a Scene's first load 15.3 (15.6), a Map's 18.5 (18.6), a
  `<clover-viewer>` 114.2 and its own entry 95.0 (95.2). The budgets follow, each to its
  measured size and about 250 B more; the budgets of the elements' pages that hold a
  Canvas end 0.2 to 0.55 kB over Phase 1's (`webComponentsGzip` 114.4 kB, `composedPageGzip` 97.6,
  `layoutPageGzip` 113.5, `canvasElementGzip` 83.55, `documentElementGzip` 120.75), the
  rest of the Timeline's split, and Timeline's budget falls to 23.65 kB.

- **Six decisions on what Clover keeps (Mat, 2026-10-27; `DRY.md`, decisions 1, 2, 4, 10,
  12, 13).**
  - **three.js is opt-in.** The Scene's `engine="three"` draws with three.js only once a
    page registers it, and `three` is no longer installed with Clover (an optional peer
    dependency): install it, and register it once, before a Scene draws. The web
    components bring theirs bundled, in a module a page loads beside the elements. A
    Scene asked for an engine no one registered draws with Clover's own, and says so in
    the console. The docs no longer say it draws compressed models or animations: it
    does neither (no Draco, Meshopt or KTX2 decoder, and no animation loop).

    ```js
    // npm install three
    import { registerThreeEngine } from "@nulib/clover/three";
    registerThreeEngine();
    ```

    ```html
    <script
      type="module"
      src="https://cdn.jsdelivr.net/npm/@nulib/clover/dist/web-components/three.mjs"
    ></script>
    ```

  - **Video is always the browser's own element.** `options.media.presentation`
    (`"texture"`, drawing frames into the canvas) is gone with the `media` option: a
    video is the `<video>` itself, placed by the camera, so it asks for no CORS. Remove
    `options.media` where you passed it.
  - **A floating drawer's drag loads when one first floats.** Swiping a panel or
    Document's thumbnails away works as before, its code loaded the first time a drawer
    slides over the page; a wide layout never loads it.
  - **`@iiif/helpers` is no longer a dependency.** Which language a IIIF value shows in is
    Clover's own `closestLanguage`, held by a test to give the answers `@iiif/helpers`'
    `getClosestLanguage` gives, and Clover's strings and IIIF text read the reader's
    languages one way (`navigator.language` after `navigator.languages`).
  - **The public helpers, settled.** `readAs`, `toPlainText`, `thumbnailSource`,
    `regionSource`, `resolveThumbnail` and `buildContentState` are documented (Technical
    overview, Helpers). `createClover` and `isPresentation4` are no longer exported:
    a `Root`'s state is read through `useClover` and the hooks, and `toPresentation4`
    stays.
  - **`defineCloverElements` takes no `styles`.** A page styles Clover with its own
    stylesheet, which outranks Clover's `clover` layer; nothing in the package handed one.

  Measured, gzip, against before them: the Default template's page 65.5 kB (66.6),
  Document's 62.0 (63.0), a Canvas alone 35.8 (36.2), a Timeline 21.7 (21.8), the
  elements' entry 5.4 (5.6), all the web components 109.0 (110.4), `<clover-viewer>`'s
  entry 89.9 (91.2), one in Document 115.5 (116.9); a Scene alone +14 B, for the
  engines' registry. The package ships one copy of three.js where it shipped two. The
  budgets follow.

- **More of Clover loads only when a page needs it (Mat, 2026-10-27; `DRY.md`, B3 to
  B9).** Nothing draws differently; a few things a page did not use now wait for it.
  - **Annotations' state.** What a Canvas keeps of its annotations (which pages show,
    the hotspots' places, the hovered and the picked one, framing a pick, going to one
    on a recording's time, opening the Canvas past its placeholder for a pick) loads
    with the hotspots, only for a Canvas with annotations. A pick made before they
    arrive, a host's `selectedAnnotation` say, is framed once they have, as one made
    before its view was drawn always was.
  - **Hotspots' layer.** A Canvas makes its `.clover-canvas-overlays` layer, and loads
    its code, with its first hotspot. A Canvas with no annotations has none, so a script
    or style that reached for it there finds nothing.
  - **Video sizing.** How a video is fitted at its own aspect is read by the media's own
    code, which only a recording loads.
  - **Content state.** Reading a content state handed to a Root (JSON or base64url, not
    a URL) loads a small chunk of its own; writing one, and `decodeContentState` imported
    from `@nulib/clover`, are as before.
  - **Items outside a Root.** Standalone Items (given `iiifContent` or `items`) is a
    chunk of its own, so a template, whose Items are always in a Root, never carries it.
    It draws a moment later, and no longer in a server's first pass.
  - **The renderer's fallbacks.** Canvas2D, which draws when WebGL2 cannot be had (a
    context past the page's share, a lost one, or none), loads the first time it is
    needed, the Body's background showing meanwhile. The DOM layer
    (`.clover-canvas-dom-layer`, for `dom` video and images served without CORS) is made
    with the first frame that holds one; until its code arrives, such an image's first
    frame waits.
  - **Maps.** MapLibre loads only as a map comes within half a screen of view, as a
    Canvas's images do, so a map far down a page, or in a tab not yet open, loads none
    of it. A `Map` given its own `iiifContent` loads its Root's code as a chunk of its
    own, its box holding its place meanwhile, so a map handed its places, or inside a
    Root, never carries the loader.

  Measured, gzip: the Default template's page 66.6 kB (69.7), Document's 63.0 (66.2),
  Gallery's 26.1 (26.8), a Canvas alone 36.2 (38.7), a Timeline 21.8 (23.4), a Map 11.8
  (18.5), a page of `<clover-root>` and `<clover-label>` 32.5 (32.9), all the web
  components 110.4 (113.5), `<clover-viewer>`'s entry 91.2 (94.4), one in Document 116.9
  (120.0). The budgets follow.

- **Gallery and Document load what starts hidden when it is first wanted (Mat,
  2026-10-27; `DRY.md`, B1, B2).**
  - Gallery's lightbox Body is a chunk of its own, loaded the first time the lightbox
    opens, or sooner, as the reader's pointer or focus first comes to the gallery. The
    dialog's title, Close and the pager are there at once, so it is named and takes focus
    as before; until the Body's code arrives, its box holds the Body's place, busy, with
    a Canvas's background (`clover-template-lightbox-pending`).
  - Document's information panel is a chunk of its own, loaded as the reader points at
    or focuses its toggle, or as it opens (`defaultPanelOpen`, or beside the page again).
    A first press waits for it, then opens the panel whole, so focus still goes to its
    section over the page. Until then its pane is empty, so a page's script or style that
    reaches into `.clover-panel` before the panel first opens finds nothing, and a
    server render with `defaultPanelOpen` draws the pane without its sections.

  Measured: the Gallery template's page 26.8 kB gzip (59.9), Document's 66.2 (72.3),
  `templates.css` +23 B. A `<clover-viewer>` in Document gains 114 B: its entry already
  holds the Panel, with the Default template, so the chunk saves it nothing. The budgets
  follow, that one's raised to 120.2 kB.

- **One rule for what floats over the page (Mat, 2026-10-27; `DRY.md`, Decision 7, A26,
  A29).** Default's panel and Document's panel and page thumbnails now behave alike where
  there is no room for them beside the page (a phone, a narrow column, a reader zoomed
  in):
  - They start closed there, whatever `defaultPanelOpen` or `defaultSidebarOpen` (the
    `panel-open` and `sidebar-open` attributes) say: open, they covered the Body the
    reader came for, with focus behind them (WCAG 2.4.11). Both props now say whether the
    pane starts open beside the page; `defaultPanelOpen` defaults to `true` in Default
    and `false` in Document, `defaultSidebarOpen` to `true`. A host that wants the panel
    in view on a phone can no longer open it on arrival; the reader opens it with its
    toggle.
  - Narrowing under an open one closes it, and focus in it, or on its toggle on the
    spine, follows the toggle to its new place; widening brings it back beside the page.
    Document's panel used to float over the page and take focus instead, and Default
    dropped focus that was on the panel's toggle as the toggle moved (WCAG 2.4.3).
  - Document's thumbnails over the page now behave as the panel does: opening them puts
    focus on the thumbnail of the page the reader is on, and Escape anywhere in the
    template puts them away (focus in them back to their toggle, focus elsewhere left
    where it is), as a press on the wash or a drag does. Before, Escape did nothing, and
    Tab could reach page controls hidden under them.
  - Document decides that its thumbnails float by its own width (under 40rem), as both
    templates decide for the panel, not the window's: in a narrow column of a wide page
    they now float too. Its stylesheet keys this on `data-narrow` on
    `.clover-template-document-panes` rather than `@media (max-width: 40rem)`, and their
    bar is left out while they float rather than hidden; a page that styled the narrow
    thumbnails under that media query needs the attribute instead. A server render no
    longer draws them open on a phone's first paint and closed on its hydration.
  - Document's drawers share `templates/shared/useDrawer.ts`; Default keeps the same rule
    in its own code, lighter so.

  Measured: the Default template's page 69.7 kB gzip (−44 B), Document's 72.3 (+82 B,
  the thumbnails' new Escape and focus, and focus kept on a toggle as it moves),
  `templates.css` −8 B, a `<clover-viewer>` 113.5 (−92 B), one in Document +94 B, and
  its own entry −28 B. The budgets follow.

- **The templates share their drawer, and place their spines by CSS (Mat, 2026-10-27;
  `DRY.md`, A27, A28, A30).**
  - Default's and Document's panel over the Body, the wash beside it and their
    reduced-motion rule are written once, in `styles.css` (`Default.css`), on classes both
    templates now set beside their own: `clover-template-panes` on the Split,
    `clover-template-drawer` on the panel's pane, `clover-template-scrim` on each wash.
    Document's copies left `templates.css`. A page's rules for the old selectors still
    apply as before; Document's washes now also go without their fade where the reader
    asks for reduced motion, as Default's did.
  - Each panel toggle's spine (`.clover-template-default-spine`,
    `.clover-template-document-spine`) is now a box of no width in the Split's row, right
    after its bar, which the toggle hangs from (`position: relative`, no inline `left`):
    centered on the bar, or for Document's thumbnails all over them but for its far
    rounded end, and on a phone at their edge (`--clover-template-sidebar-width`). It
    follows a dragged bar and right to left with nothing measured; Default measures only
    how far down its Body begins. A page that placed the spine itself needs updating.
  - `<clover-viewer>` draws its template directly, not through the Viewer's shell.

  Measured: the Default template's page 69.8 kB gzip (69.9), Document's 72.2 (72.5),
  `templates.css` 2.0 (2.1), `styles.css` 15.5 (+37 B), a `<clover-viewer>` 113.6 (113.7),
  one in Document 119.8 (120.0), and its own entry 94.5 (94.7). The budgets follow.

- **The parts' shared rules written once (Mat, 2026-10-27; `DRY.md`, A21 to A25).** The
  language codes of a Transcript's files and an annotation set's languages are drawn by
  one sheet, `ui/Codes.css`, on the classes they had (`clover-transcript-language`,
  `clover-annotations-language`), each part placing its row as before; Search's hidden
  status is one rule; an annotation set's language and a popover hidden by Escape until
  the reader comes back (a Tip's, an item's full title) are each decided in one place.
  Measured: the stylesheet 15.5 kB gzip (29 B less), the Default template's page 69.9
  (17 B less), Document's 72.5 (39 B less), the elements' pages 33 to 77 B less; a Canvas,
  Timeline or Scene alone 10 to 17 B more, which loads the Tip's shared code without
  Items'. Budgets follow. Nothing to do when upgrading: no class, rule or behavior a page
  reads changed.

- **A Root loads less of the core (Mat, 2026-10-27; `DRY.md`, A12 to A20).** The
  reader of a host's own annotations (`annotations` on `Root`, an AnnotationCollection
  or pages) now loads only for a Root given some, and the rest of a search with the first
  search; the Canvas's SVG reader and the elements' modules on demand load as every
  other part's do (`useLoaded`), so one that will not load no longer leaves an unhandled
  rejection; and the elements' root reads the active Canvas and builds the navigation
  with the React hooks' own code (`selectCanvas`, a lookup made once per Manifest where
  each read searched the Canvases; `navigationOf`). Measured: the Default template's
  page 69.9 kB gzip (70.0), Document's 72.5 (72.6), Gallery's 59.9 (60.1), a Map's 18.5,
  a `<clover-viewer>` 113.8 (114.2) and its own entry 94.7 (95.0), the elements' other
  pages 0.23 to 0.40 kB lighter. A `<clover-canvas>` that loads its own content is
  0.26 kB heavier (83.5 kB), as the annotations' reader it loads is now a chunk of its
  own; its budget rises to 83.8 kB, and the budgets that fell follow, each to its measured
  size and about 250 B more. Nothing to do when upgrading: `Navigation` is exported as
  before.

- **The player's tracks play from where they start (Mat, 2026-10-27; `DRY.md`, A11).**
  A press on a track in the player's list now plays from its start, as a press on any
  time Clover lists does (a Transcript's cue, an annotation's, a Range's), where it moved
  there and left a paused recording paused. Its time is written as theirs are
  (`CueTime`, `clover-cue-time` beside `clover-canvas-player-chapter-time`), in the
  player's muted white. The transport's and the animation bar's buttons are one
  component, named and keyed as before. HLS is now found by a playlist's MIME type in
  any case, and by a `.m3u8` path with a fragment after it.

- **Size budgets raised to what the package now loads (Mat, 2026-10-26).** Fifteen
  budgets in `build/size-budget.json`, each to its measured size and about 200 B more:
  among them a Canvas's first load to 39.2 kB, the Default template's page to 71.0 kB,
  the stylesheet to 15.9 kB, a `<clover-viewer>` to 114.6 kB and its own entry to
  96.1 kB. The growth is the features added since 2026-10-25 (Search's field, finding
  in a transcript, the catalog's search, About's head, shared times); a cleanup before
  the 4.x release is to win some back. Nothing to do when upgrading.
- **Annotations' hide toggle is at the end of its set's heading (Mat, 2026-10-26).** In
  `Annotations` and in a Canvas's annotations menu, the eye now follows the page's label
  (and any languages), at the header's end, in the DOM as on screen, so focus reaches the
  label's heading first. Pointed at or focused, it lights every entry of its set, as one
  is under the pointer. The menu's groups take `clover-annotations-set` too. Styles that
  placed `.clover-hide` first in `.clover-annotations-set-header` need updating.
- **Choosing a hidden annotation shows its page again (Mat, 2026-10-26).**
  `clover.selectAnnotation` (and so a press in `Annotations` or in a Canvas's menu)
  shows the set an annotation belongs to when it was hidden, the reader's or one that
  starts hidden (a still image's OCR); Search's hits stay the Panel's. A standalone
  `Canvas` does the same for its own pages, and tells a host that controls them through
  `onPageVisibilityChange`.
- **Pressing a time plays from it (Mat, 2026-10-26).** A Transcript cue, a Contents
  Range on the recording's time and a timed annotation (in `Annotations` and in a
  Canvas's menu or on its hotspot) now go to their time and start playing, where they
  only went there before. One on another Canvas is gone to, unplayed, as before; a
  recording still behind its placeholder opens there quietly; stepping through what a
  Transcript's find found moves without playing; and a selection made in code (a
  content state, a host's `selectAnnotation`) seeks without playing.
- **The wheel over an accordion's headings scrolls the page (Mat, 2026-10-26).** Over a
  `Sections` heading in an accordion, stuck at the container's foot or top, and across
  the container's gutters beside it (`clover-sections-reach`, as wide as
  `--clover-sections-gutter`, the Panel's gutter), the wheel scrolls what holds the
  sections, never the open section's content. A wheel over the content scrolls it as
  ever.
- **Times are one piece, on their words' first line (Mat, 2026-10-26).** A Transcript
  cue's time, an annotation's (in `Annotations` and in a Canvas's menu) and a Contents
  Range's on the recording's time are drawn alike (`clover-cue-time`, beside the part's
  own `clover-transcript-time`, `clover-annotations-time` or `clover-contents-time`, the
  words beside it `clover-cue-text`; a timed Range's button is `data-timed`, its label's
  `lang` on its text): at the smaller text
  size (`--clover-text-s`; a cue's was the page's), muted, in even figures, on the first
  baseline of its words. A cue's time now counts from the second it starts in, as the
  transport and annotations do (a cue at 12.7s reads 0:12, where it read 0:13). The
  unused `.clover-canvas-menu-time` rule is gone.
- **The Scene's rotate disc is simply lit (Mat, 2026-10-26).** One soft light from its
  upper left across the accent, a darker rim, a faint highlight and a cast shadow, in
  place of the flat tones, glint and ink outline.

- **The thumbnail and title are About's (Mat, 2026-10-26).** `About` opens with the
  resource's label as a heading at its `headingLevel` (`clover-about-label`), the
  Manifest's thumbnail floated at the end of its lines, small (a golden step under Items'
  thumbnails' height, `--clover-items-height` × 0.618, at its own shape up to twice as
  wide), the summary under them both (`clover-about-head`, `clover-about-thumbnail`).
  The thumbnail is decorative beside the label, and named by it where the label is left
  out. Two new props, `thumbnail` and `label` (the element's `thumbnail` and `label`
  attributes), leave either out. The Default template's header no longer has a
  thumbnail: it holds the title and the provider's logo, and
  `.clover-template-default-thumbnail` is gone. To keep a thumbnail in a header of your
  own, place `Clover.Thumbnail` there.

- **The templates' titles are set closer (Mat, 2026-10-26).** Default's, Document's and
  Gallery's titles take a line height of 1.25 rather than the page's, as a heading's
  lines are. A reader's own text spacing still wins. Set `line-height` on
  `.clover-template-default-title` (and its Document and Gallery twins) to change it.

- **`Split`'s bar shows as the pointer reaches it (Mat, 2026-10-26).** At rest, the line
  between the panes is hidden and its grip alone shows, in the muted primary
  (`--clover-color-primary-muted`), 6px wide and centered on the line. The line comes
  in, in the
  accent, as the pointer reaches anywhere in the area to grab (about 26px wide), while
  it is held, or with keyboard focus. In forced colors it always shows. The Default
  template centers the line and grip on the Body's edge, and ends its Items strip at
  the main pane's edge on the handle's side, its rings' room kept inside, so neither the
  strip nor its end shadow lies over the panel. Nothing to do; to keep the
  line at rest, give `.clover-split-handle` its background color back.

- **Search is one pill (Mat, 2026-10-26).** Its field and submit are one pill, as a
  search field often is: the query, then a round Search button in the accent, its name
  a tip, at the pill's end, the pill lifted by a soft gray shadow, and before it, while
  there is a query, Clear: round, named "Clear search" (a new string,
  `contentSearchClear`, in every locale), a tint of the accent under the pointer and
  pressed, focus going back to the field. The browser's own clear (×), which the
  keyboard cannot reach, is hidden. A new prop, `size` (`"large"`, the default, or
  `"small"`, a tad smaller for a narrow column; the element's `size` attribute too),
  sets the pill's size. Both corners follow
  `--clover-radius-pill`, the round controls'. The text button `button.clover-content-search-submit` is now round, so
  a stylesheet that styled it as a text button should be looked at; the form is wrapped
  in a new `clover-content-search-field`.
- **Fields' edges are lighter (Mat, 2026-10-26).** Search's query, the Collection's
  member menu and a transcript's track menu are edged in the muted text mixed 80% into
  the ground, as light as keeps 3:1 for any muted color that is itself 4.5:1, rather
  than the muted text itself. Set `--clover-field-edge` for your own, 3:1 or more.

- **A still Canvas's OCR starts hidden, and is not listed (Mat, 2026-10-26).** An
  annotation page whose annotations all are `supplementing` text on regions of a Canvas
  that does not play (a newspaper's OCR, line by line or word by word, as Cookbook
  recipe 0068 publishes it) is no longer drawn over the image to start: it is at the
  ready, and what shows is a search's hits (`highlighting`). Nor is it listed by
  `Annotations`, or counted for the Panel's Annotations section, which a resource with
  only OCR no longer has, nor offered by the Canvas's annotations menu, which leaves out
  a search's hits too (Search lists them); with nothing else to offer, the Canvas shows
  no menu control. `clover.setSetVisible(id, true)` draws it, and the menu then offers
  it to hide again. A standalone `Canvas` takes `unlistedPages`, the pages its menu never
  offers. A transcription of the whole page (as
  Northwestern's Maktaba publishes one, a `supplementing` annotation on the Canvas
  itself) is drawn and listed as ever. Captions and transcripts are unchanged: caption
  files (WebVTT) are never annotation sets, and a recording's `supplementing` text is
  drawn as before. `state.hiddenSets` still holds the sets switched off; those hidden to
  start are not in it, and a set switched on is in the new `state.shownSets`. To draw a
  page of OCR from the start:

  ```js
  clover.setSetVisible("https://example.org/page-1/ocr", true);
  ```

- **`Items`' `layout="carousel"` is now `layout="slider"` (Mat, 2026-10-25).** The
  scrolling row of thumbnails, still the default, is named a slider everywhere: the
  `layout` value, the Default template's `items`, the elements' `layout` and `items`
  attributes, and the `data-layout` your CSS selects. `"carousel"` is no longer read: TypeScript
  rejects it in React, and `<clover-viewer items="carousel">` shows the slider with a
  warning in the console. Rename it where you set it:

  ```diff
  - <Clover.Items layout="carousel" />
  + <Clover.Items layout="slider" />
  - <Viewer iiifContent={url} items="carousel" />
  + <Viewer iiifContent={url} items="slider" />
  - .clover-items[data-layout="carousel"] { … }
  + .clover-items[data-layout="slider"] { … }
  ```

- **A recording plays as a music app plays one (Mat, 2026-10-24: Apple Music's and
  Spotify's players).** A lone recording of sound (a Timeline, or a Canvas of sound
  alone) no longer draws its accompanying or placeholder image over the Body under the
  transport. It plays as a player: its artwork beside its title (its label) and what it
  is part of (`partOf`), on a ground of the artwork's own colors under a dark wash that
  keeps every word and control at AA; the transport under them, always shown, Play
  large and white; its captions and the annotations on its time as lyrics; and, where
  it is tall enough, its chapters listed as tracks, the one playing marked, a press
  going to it (the Chapters menu stays). Its artwork is its placeholder Canvas until it
  first plays, then its accompanying Canvas, each standing in for the other, else its
  thumbnail, at its own shape and asked of its image service as its `info.json` allows.
  It lays itself out for its Body: one row when short, the transport across it when
  taller, one centered block when large, the artwork over the rest when narrow. The
  renderer draws nothing for it, and the placeholder no longer holds it back: its image
  is the artwork until it plays. The figure carries `data-player`; the player's classes
  are `clover-canvas-player` and its `-ground`, `-art`, `-note`, `-head`, `-title`,
  `-part-of`, `-chapters` and `-chapter` (with `-number`, `-label`, `-time`);
  `.clover-canvas-sound-label` is drawn no longer for a lone recording. Its styles are in
  `styles.css` (1.5 kB gzip more), and the web components load them with the player's
  code, only for a recording. Budgets raised by 0.2 to 0.4 kB gzip for the rest: a
  Canvas or Timeline alone to 38.5, the Default, Document and Gallery templates to 68.8,
  71.3 and 59.8, `styles.css` to 14.4, and the web components' pages (`<clover-viewer>`
  111.1, its own entry 92.6, in Document 117.4, a `<clover-canvas>` alone 79.9, the four
  parts 95.5, a layout of containers 110.2). To keep the chapters to the menu:

  ```css
  .clover-canvas-player-chapters {
    display: none !important;
  }
  ```

- **A placeholder's still, and a video's poster, read their image service's `info.json`
  first (Mat, 2026-10-24),** as every other picture Clover asks for does: asked as it
  allows, never larger than the image, where they were asked for `!1280,1280` whatever
  the server said it could answer. The resolver loads with the first placeholder that
  needs one.

- **Document draws no border around itself (Mat, 2026-10-24).** Its root,
  `.clover-template-document`, had a 1px `--clover-color-secondary-muted` border and
  `--clover-radius` corners; it sits in its page as Default does. A page that wants the
  frame draws it:

  ```css
  .clover-template-document {
    border: 1px solid var(--clover-color-secondary-muted);
    border-radius: var(--clover-radius);
  }
  ```

- **Pictures are asked of image servers as their own `info.json` allows, never larger
  than the image (Mat, 2026-10-24).** Clover asked a service the manifest called level 1
  or 2 for a size at once (`!w,h`): Document's stills at 1600, thumbnails at 200,
  Annotations' regions at 52, the Map's overlay at 2048. A server that will not scale an
  image up left them blank (the University of Washington's answers 403 past 200%, and
  its manifests call a level 2 server level 1). Now every one reads the service's
  `info.json` first (cached, shared with the Canvas) and asks for no more than the image
  or region has (the whole image at its own size, `full` or `max`, where it would be
  larger), within `maxWidth`, `maxHeight` and `maxArea`, in the size form every level 1
  server answers (`w,` in 2.x, `w,h` in 3.0), at level 0 only a size it lists, and no
  region of a server that cannot cut one. The frames menu's and Annotations' pictures
  appear once `info.json` is read. So that a long strip does not read a thousand, Items'
  thumbnails read theirs as they come within half a screen (or half their slider or
  pane) of view, and Document's stills within a column's height. Budgets raised for it, by
  0.1 to 0.7 kB gzip: a Canvas alone to 38.2, the Default, Document and Gallery
  templates to 68.4, 70.9 and 59.4, and the web components' pages (`<clover-viewer>`
  110.8, its own entry 92.2, in Document 117.0, a `<clover-canvas>` alone 79.6, the four
  parts 95.2, a layout of containers 109.9).

  `thumbnailSource(resource)` and `stillSource(resource)` take no size, and a source
  with an image service no longer has a `src`; `regionSource(canvas, rect)` takes no
  size and returns such a source, not a URL. Size them with `resolveThumbnail`:

  ```tsx
  // Before
  const source = thumbnailSource(manifest, 200);
  const url = source?.src; // set at once for a level 1 or 2 service
  const region = regionSource(canvas, rect, 52);

  // Now
  const source = thumbnailSource(manifest);
  const url = source && (await resolveThumbnail(source, 200, request));
  const cut = regionSource(canvas, rect);
  const region = cut && (await resolveThumbnail(cut, 52, request));
  ```

- **Document's toolbar has more room above and below its controls (Mat, 2026-10-24):**
  `--clover-space-m`, was `--clover-space-s`.

- **Document's thumbnails' labels start at their pictures' edge (Mat, 2026-10-24),** as
  Items' own do, no longer centered. To center them again:

  ```css
  .clover-template-document-sidebar .clover-items-caption {
    text-align: center;
  }
  ```

- **Named for the components (Mat, 2026-10-23): the Body and its controls.** What was
  "the stage" is the Body, and what came and went over it, "the chrome", is the
  controls, in the CSS, the attributes and the templates' classes as in the docs. Rename
  what your CSS or scripts name:

  | Before                                                                                     | Now                                    |
  | ------------------------------------------------------------------------------------------ | -------------------------------------- |
  | `--clover-chrome-*` (`-shown`, `-events`, `-timing`, `-enter`, `-leave`, `-tuck`, `-edge`) | `--clover-controls-*`                  |
  | `--clover-canvas-chrome-inset`                                                             | `--clover-canvas-controls-inset`       |
  | `data-chrome="visible"` / `"hidden"`                                                       | `data-controls="visible"` / `"hidden"` |
  | `.clover-template-default-stage` (its `Body`)                                              | `.clover-template-default-body`        |
  | `.clover-template-default-body` (its `Split`)                                              | `.clover-template-default-panes`       |
  | `.clover-template-document-stage` (the pages' scrolling column)                            | `.clover-template-document-column`     |
  | `.clover-template-document-content` (its `Body`)                                           | `.clover-template-document-body`       |
  | `.clover-template-document-body` (its `Split`)                                             | `.clover-template-document-panes`      |
  | `.clover-template-lightbox-stage` (its `Body`)                                             | `.clover-template-lightbox-body`       |
  | `.clover-template-lightbox-body` (its dialog's content)                                    | `.clover-template-lightbox-content`    |

  Each template's `-body` class is now on its `Clover.Body` alone. The order matters
  where you rename by search: the old `-body` classes first, then `-stage` and
  `-content`.

  ```diff
  - .clover-template-default-stage { --clover-chrome-timing: 0s; }
  + .clover-template-default-body { --clover-controls-timing: 0s; }
  ```

- **Scenes are in the sequence.** `useSequence().canvases`, `Items` and the pager count a
  Manifest's Scenes with its Canvases and Timelines (before, they were left out); a part
  of your own that reads `canvases` meets `type: "Scene"`, which has no `width` or
  `height`. `Body`'s `data-renderer` is `canvas`, `timeline`, `scene` or `custom`.
- **The Presentation 4 types are `Presentation4Timeline` and `Presentation4Scene`**, as
  `Presentation4Canvas` is: `Timeline` and `Scene` are the parts now.

  ```diff
  - import type { Timeline } from "@nulib/clover";
  + import type { Presentation4Timeline } from "@nulib/clover";
  ```

- **`ControlButtons` takes `rotateUp` and `rotateDown`**, a Scene's.
- **Budgets for routing Timeline and Scene and their strings**: the templates' up front
  0.2–0.3 kB more (Default 67.4, Document 69.7, Gallery 59.0 kB), the Map's 0.1 (18.2, the
  strings every page carries), `styles.css` 12.1. The elements' pages 1.1–1.3 kB more, as
  the Body's code that Canvas and Scene share is a chunk of its own there:
  `<clover-viewer>` 108.5, labels alone 32.4, the four parts 94.0, a layout of the
  containers 107.7, `<clover-canvas>` alone 79.0, Document 114.6, the Viewer's own entry
  91.0 and the entry 5.5 kB. Scene's controls in their corner (the rotate pad and its
  disc, its two strings, zoom and full screen beside it) take Scene's up front to 15.7 kB, `styles.css` to 12.65, the four parts' page to 94.1 and a layout of the containers to
  107.8.

- **`Content` is `Body`** (Mat, 2026-10-22), ahead of the containers it will draw
  besides Canvas (Presentation 4's Scene and Timeline): `Clover.Body` and `<clover-body>`,
  its class `clover-body`, its height `--clover-body-height`, its renderers' types
  `BodyRenderer` and `BodyRendererProps`. What it does is unchanged; the Document page's budget
  goes up 0.1 kB (113.7), as the new name gzips 5 bytes larger there. Rename as you upgrade:

  ```diff
  - <Clover.Content style={{ "--clover-content-height": "24rem" }} />
  + <Clover.Body style={{ "--clover-body-height": "24rem" }} />
  ```

- **`.clover-link-format`**, the format after a link ("(application/pdf)"), is in
  `Primitives.css`, beside the links that write it, not `Panel.css`: it comes earlier in
  `styles.css`, which changes nothing it styles, and a page of elements' property parts
  no longer loads the panel's sheets for it.
- **Clover's English is in sentence case** (`DESIGN.md` §8), as its other names and
  menus already were, and its other languages: "More information"
  (`informationPanelToggle`), "View all" (`commonViewAll`), "No results"
  (`contentSearchResultsNone`), "Show items" (`templateSidebarToggle`) and "Hide
  annotations" (`annotationsHide`). A test or script that finds one of these by its
  words needs the new ones. Strings you give `initCloverI18n` keep theirs.

  ```diff
  - screen.getByRole("button", { name: "More Information" });
  + screen.getByRole("button", { name: "More information" });
  ```

- **`@nulib/clover/web-components` loads only the elements a page uses.** The script is
  5.3 kB gzip and defines every element; an element's code, Preact (in one chunk with
  Clover's core) and its sheets load the first time one is on the page. A page with a
  `<clover-viewer>` loads 107.5 kB, up from 86.7 kB: its code now comes in chunks the
  other elements share, 39 files gzipped apart. In Document it loads 113.6 kB, the
  template and its styles with it. A page of `<clover-root>` and `<clover-label>` loads
  31.2 kB, with only the light parts' sheets; of the root, the label, the Body and the
  items 92.9 kB; a layout of the containers, as `Default`'s, 106.6 kB; and a
  `<clover-canvas>` alone, once it draws, 76.7 kB. The adapters for a page's own renderers and control
  buttons load only on a page that gives them. `sizes.json` records each
  (`elementsEntryGzip`, `webComponentsGzip`, `documentElementGzip`, `labelPageGzip`,
  `composedPageGzip`, `layoutPageGzip`, `canvasElementGzip`), held to budgets of 5.4,
  107.5, 113.7, 32.1, 93.0, 106.7 and 77.7 kB. `Root` now shares what it holds with
  `<clover-root>`, `SplitHandle` its logic with `<clover-split-handle>`
  (`components/Split/splitting.ts`), and `ReadMore` and `useOneOpen` theirs with the
  elements (`useReadMore`, `openOne`), which put `Default`'s budget up to 67.1 kB,
  `Document`'s to 69.4 kB, `Gallery`'s to 58.7 kB and a Canvas's to 38.1 kB, under 0.1
  kB each.
- **`<clover-viewer>`'s events are named `clover-` and what happened**, as every
  element's are, and bubble out of a shadow root too (`composed`). It also sends
  `clover-status-change`.

  ```diff
  - viewer.addEventListener("canvaschange", show);
  + viewer.addEventListener("clover-canvas-change", show);
  ```

  `manifestchange` is `clover-manifest-change`, and `contentstatechange`
  `clover-content-state-change`.

- **`defineCloverViewer` is gone:** `defineCloverElements` defines every element, and the
  module calls it on import. **`initCloverI18n`** from the module now returns a promise:
  it loads Clover's translator the first time it is called.
- **`<clover-viewer>` is drawn by the page's one host**, as the other elements are: its
  ids start `clover-<n>-` (they were `clover-viewer-<n>-`).

- **`Clover.Download` is its links, not a button that opens them.** Wherever it is, it
  shows "This page" and "All pages", each with its links, as About's section always has;
  `Document`'s toolbar lays them in a row. Its `children`, the button's text, is gone,
  and so are `.clover-download-button` and `.clover-download-panel`, with the
  `data-open` and `data-align` on `.clover-download`. Drop the `children`, and restyle
  the groups (`.clover-download-groups`, `-group`, `-title`, `-list`, `-link`) instead.

  ```diff
  - <Clover.Download>Download the text</Clover.Download>
  + <Clover.Download />
  ```

- **The web components' chunks are stripped of their whitespace.** Vite leaves an ES
  library's whitespace in, for a bundler to read its annotations; the elements are
  loaded as built, so it goes: 16.6 kB gzip on a `<clover-viewer>` page. The parts' ids
  (see `useUniqueId`) put `Default`'s budget up to 66.7 kB and `Gallery`'s to 58.5 kB.

- **No heading past `h6`: a title that would be an `h7` names what it heads instead.**
  Every part capped its headings at 6, so under a page's `h3` or deeper a template's
  deepest titles were drawn as `h6`, siblings of the heading they belong under: in
  `Document` at `headingLevel={4}`, About's Download was an `h6` and its "This page"
  another (WCAG 1.3.1). An `aria-level` past 6 is no answer, since JAWS, and TalkBack
  with Chrome, announce it as level 2. Now a title past 6 is a `p` (the accordion's, a
  `div`), drawn as before, and the group it heads takes its name from it: About's and
  Collection's sections, and a template's Root, become `role="group"`, named by their
  title; a section already named by its title (Download's, Search's and Annotations'
  groups, Items' list, the accordion's panels, the lightbox) keeps that name. Markdown's
  headings past 6 are bold paragraphs that name the group of what follows them. Every
  `headingLevel` now takes any level, `2` and up (`heading-level` on
  `<clover-viewer>` too), so under your own `h6` pass `7`:

  ```jsx
  <h6>Plates</h6>
  <Clover.Annotations headingLevel={7} />
  ```

  If you style Clover's titles by tag (`h6`), style them by class.

- **`Annotations` lists every annotation by default.** Its `scope` defaults to `"all"`:
  every Canvas's annotations, by layer and then by Canvas, as the Viewer's panel lists
  them, wherever the part is placed. It was `"view"`, so `Annotations` placed on its own
  showed only the view's, and nothing on a view without any. To keep the view's alone:

  ```jsx
  <Clover.Annotations scope="view" />
  ```

  The `Panel` no longer passes `scope` itself; its Annotations section is unchanged.

- **A summary is no longer muted.** `Gallery`'s summary and the summary under each of
  Items' members were drawn in `--clover-color-primary-muted`; they are now in the text's
  own color (`--clover-color-primary`, or what they inherit), as `Clover.Summary` always
  was, since a summary is the resource's own words, not a caption. To mute them again:

  ```css
  .clover-template-gallery-summary,
  .clover-items-summary {
    color: var(--clover-color-primary-muted);
  }
  ```

- **Long annotation lists render lazily.** Each entry of `Annotations`
  (`.clover-annotations-entry`, in the list and in the menu) now has
  `content-visibility: auto`, so a list of hundreds (a page's lines of OCR) lays out and
  paints only the entries near view. Every entry stays in the page, for find-in-page and
  assistive technology, and keeps its place (`contain-intrinsic-size: auto 2.618rem`).
  Nothing to do; a style of yours that draws outside an entry's box (a shadow on its
  children) is now clipped to it, so draw it on the entry itself.

### Fixed

- **A paged Collection or AnnotationCollection whose `next` leads back is read once
  (Mat, 2026-10-27; `DRY.md`, A16).** A Collection's pages, and an AnnotationCollection's
  (or a page's `next`), are followed until one comes again, as Content Search's results
  already were: a loop listed a Collection's members again, up to 50 pages of them, and
  an AnnotationCollection's annotations up to 100 times.
- **A Canvas in a Root is never an empty box while it loads (Mat, 2026-10-27; `DRY.md`,
  A4).** A `Canvas` placed in a `Root` (not through `Body`) now shows its box busy, with
  the loading mark, while its part for the Root loads, as `Timeline`, `Scene` and a
  Canvas loading its own do; it showed nothing. And while a Canvas loads, its loading mark
  comes before its caption, so the `<figcaption>` is last in its `<figure>` again.
- **A Canvas or Timeline loading its own plays as a Root's does (Mat, 2026-10-27).** Given
  `iiifContent`, it now plays with the chapters its Manifest's Ranges give what it plays
  (marked on the seek bar, in the Chapters menu, and listed by the player), and a content
  state's region or time opens it there, past its placeholder; before, both were read
  only inside a `Root`. A deep link's time into a recording with nothing to draw (a
  Timeline of sound alone) now applies in a `Root` too: it waited for the Canvas to be
  laid out, which such a recording never is. The two share one module,
  `components/Canvas/fromManifest.ts`.

- **Document lists its downloads once (Mat, 2026-10-27).** Its toolbar has Download, and
  its panel's About listed them again. The About of Document's panel now lists none, and
  `download={false}` (`<clover-viewer download="false">`) leaves the toolbar's out, as
  the attribute's description now says.

- **A panel asked to start open on a narrow layout no longer takes focus (Mat,
  2026-10-27).** On a layout too narrow for the panel beside the page, `defaultPanelOpen`
  (the `panel-open` attribute) slid the panel open and moved focus into it as the page
  loaded, in Default and Document alike (WCAG 2.4.3). Default then closed it, as if the
  layout had narrowed, leaving focus on the hidden panel. The first measure of the
  layout's width is now arrival, never a narrowing or an opening, and the panel starts
  closed there (see "One rule for what floats over the page", under Changed). A panel the
  reader opens takes focus as before.

- **Full screen looks the same in the transport as in the controls (Mat, 2026-10-27).**
  The media transport drew its own exit-full-screen glyph, a different one from the
  controls' over a Canvas or a Scene. It now draws the controls' glyphs, to enter and to
  exit (WCAG 3.2.4).

- **An annotation is named alike wherever it shows (Mat, 2026-10-27).** Its hotspot and
  the Canvas's menu took the first text body in each language and read HTML with
  `DOMParser`; the Annotations list took the last and read HTML with `toPlainText`. Both
  now use `annotationName` (`core/annotation-name.ts`): the first body in each
  language, HTML read as `toPlainText` reads it, Markdown without its syntax, an image's
  label where it has no text (WCAG 3.2.4). The list's button still cuts its name to 120
  characters, the full text beside it. A hotspot's name may change where an annotation
  had several bodies in one language, or HTML with named entities other than `&amp;`,
  `&lt;`, `&gt;`, `&quot;`, `&apos;` and `&nbsp;`.

- **Small reading fixes (Mat, 2026-10-27).** A Manifest whose `partOf` is one Collection
  rather than a list of them threw in the Panel and `Collection`; it is now read as its
  Collection. A caption file whose `language` is `null` is read as in no language. A map
  feature's title is plain text with its entities decoded, so "Smith &amp; Co" reads
  "Smith & Co".

- **The Transcript's find field reads as Search's does (Mat, 2026-10-26).** Its
  placeholder was the browser's own, which Safari draws in a pale gray and Firefox at half
  opacity, under 4.5:1 (WCAG 1.4.3). Its typed words were the browser's field text, not
  the theme's, so on a dark theme they could all but vanish. The fields' rules
  (`styles/scale.css`) keyed on Search's query alone, `.clover-content-search-query`; they
  now key on `.clover-field-pill-query`, which every field pill's query carries, Search's
  and the Transcript's alike. The placeholder is the theme's text mixed into its ground
  at full opacity (5.3:1 on white, 7.4:1 on a dark theme), and the words are
  `--clover-color-primary`. Search's field looks as it did. A page that styled the
  placeholder through `.clover-content-search-query` still can: Search's query keeps that
  class. The rules no longer name `.clover-transcript-track select`, which nothing has
  drawn since the Transcript's track menu became its language codes.

- **A label with a character reference outside Unicode no longer breaks the part (Mat,
  2026-10-26).** `toPlainText` decoded any numeric reference, and
  `String.fromCodePoint` throws past U+10FFFF, so a label holding `&#x110000;` threw as
  `Label`, `Thumbnail`'s alt, a link part's words (`Homepage`, `SeeAlso`, `Rendering`…),
  `Provider` or the Annotations list rendered it. A reference outside Unicode (`&#0;`, `&#x110000;`) now stays as written,
  as a caption's already did.

- **A logo that fails to load draws nothing (Mat, 2026-10-25).** `Logo` drew the
  browser's broken picture, its alt text in it, when its image did not load, as on
  Maktaba's manuscript, whose provider's logo its host refuses (HTTP 403). Inside a
  `Provider` that drew only the logo (`<Provider><Logo /></Provider>`, the Default and
  Document templates' title line), that broken picture was the provider's link. A logo
  that fails now draws nothing, as one the resource does not give. A provider left with
  nothing to show draws nothing either, so no empty link is left as a tab stop with no
  name (WCAG 2.4.4, 4.1.2), and a `Provider` left with none is hidden
  (`.clover-provider:empty`). Beside the provider's name (`Provider` as it comes, About),
  the name stays, linked. A logo that failed before Clover could listen, on a page drawn
  on the server, is caught as it mounts. `<clover-logo>` and `<clover-provider>` do the
  same, and an `onError` given to `Logo` is still called. It adds about 0.25 kB gzip
  wherever `Provider` is, so budgets are raised for it: Default's page to 69.2 kB,
  Document's to 71.7, a layout of the containers to 110.8, a `<clover-viewer>` page to
  111.6 (its own entry 93.0), and `<clover-viewer template="document">` to 118.0.

- **A Canvas's open popups are over its play button (Mat, 2026-10-25).** On video or
  sound waiting behind its placeholder, the large play button in the middle sat on the
  controls' layer, over the Canvas's popups, so an annotations menu or the information
  open over the middle of a small Canvas had the button on top of its words. The button
  now sits between the still and the popups. The layers, for a page that stacks its own
  over them: the scrim and the still are at 0 (were 1), the play button at 1 (was 3),
  the popups at 2 and the controls at 3, as before.

- **Document's thumbnails no longer move as their pictures arrive (Mat, 2026-10-24).** A
  picture waiting for its image was a sliver one control tall (`--clover-space-xl`), and
  grew to the sidebar's width as its image came in, so the thumbnails below it moved, and
  a press could start on one and end on another, choosing neither. Each is now its
  Canvas's shape at the sidebar's width, waiting or loaded, its image contained in it.
  Items keeps `--clover-items-ratio` on a loaded picture whose resource has a size, for a
  layout that holds to it.

- **Two copies of Clover on one page keep their ids apart.** A page with React's Clover
  and the elements', or with both of the elements' entries (`@nulib/clover/web-components`
  and `/web-components/viewer`), has two copies, and three of Clover's counts started
  again in each: the elements' (`clover-1-…`), a Canvas's for its controls
  (`zoomIn-clover-canvas-1`) and Markdown's for its groups past h6 (`clover-md-1`). A
  control or a description could name the other copy's element (WCAG 4.1.2). Every copy
  of the elements counts the page's elements together now; a Canvas's controls take
  their ids from `useUniqueId`, as every other part's do, so they carry an element's
  prefix; and Markdown's groups are counted on the page. The second copy of the elements
  says in the console that Clover is loaded twice: load one entry, as each keeps its own
  language and popups. A Canvas's control ids change shape with it
  (`zoomIn-clover-canvas-` and an id of React's): find a control by its `data-button`,
  or give the Canvas an `instanceId` for ids of your own. React's pages are a few bytes
  smaller; a page of elements loads under 0.1 kB more.
- **`<clover-split-handle>` says where its bar is from the start.** Drawn before the
  pane it sizes was marked (each element draws in its own order), it measured nothing
  and had no `aria-valuenow` until the reader moved it (WCAG 4.1.2). It measures again
  when a pane in its split is marked.
- **The information panel's landmark is named "Information panel"**
  (`informationPanelTabs`, as its tabs are), so a list of landmarks tells it from
  another, as the Document template's thumbnails ("Items"). An `aria-label` or
  `aria-labelledby` you give `Panel` names it instead; rendered `as` an element that is
  no landmark (a `div`), it takes no name. It adds under 0.1 kB to a page with a panel.

- **An element the page hides stays hidden.** The elements' display rules (a root or
  `<clover-items>` a block, `<clover-label>` no box of its own) are author styles, which
  beat the browser's own `[hidden] { display: none }`, so `<clover-items hidden>` showed.
  Each rule now leaves a `hidden` element alone.
- **`<clover-viewer manifest-id>` lets the reader move through the Collection.** It set
  `manifestId`, which leaves every choice of member to the page, and a page that did not
  answer `manifestchange` left the reader on that member, the choice doing nothing. It is
  `defaultManifestId` now: where the Viewer opens.
- **`import "@nulib/clover/web-components"` defines `<clover-viewer>` in any bundler.**
  The package's `sideEffects` named only its CSS, so a bundler could drop an import made
  for its effect, and esbuild did. It names `dist/web-components/**` too.
- **Two `<clover-viewer>`s on one page make ids of their own.** Preact, which draws the
  element, starts `useId` again in each root, so the second viewer's labels,
  `aria-controls` and `for` named the first's controls (WCAG 1.3.1, 4.1.2). Each element
  now prefixes its ids with its own number.
- **`<clover-viewer>` takes an `iiifContent` set before it is defined.** Its script loads
  async, so a page could set the property first, and the value hid the element's own.
- **`<clover-viewer>` reads `"false"` in any case, and checks `items`.** `FALSE` or
  `" false "` turns a part off. An `items` that is not `slider`, `list`, `grid` or
  `false` shows the slider, with a warning in the console, rather than passing on.
- **Clover's elements never mark their words `lang=""`.** Where Clover drops a `lang`
  after the language changes, React removes the attribute but Preact empties it, and
  `lang=""` says the language is unknown (WCAG 3.1.2). The page's host removes it
  wherever it draws, never from the page's own markup.

- **The Lightbox's title keeps its look at any level.** It was styled by tag
  (`.clover-template-lightbox-header :is(h2, h3, h4, h5, h6)`); it is now
  `.clover-template-lightbox-title`, bold as its heading was, and so is Gallery's title
  (`.clover-template-gallery-title`). A copied template takes the class on its
  `Clover.Label`.

- **An annotation's thumbnail no longer asks for more pixels than its region has.** The
  small picture of each entry's region (`Annotations`) was asked for at `!52,52`, which
  an Image API 3 server refuses for a region smaller than that, since it would have to
  scale up (Northwestern's answers 400), so the entry showed none. It is now asked for
  at no more than the region's own size on either side. Nothing to do.
- **The Annotations list stays where it is while it is hidden or in use.** It brings the
  Canvases in view to the top of the box it scrolls in, and one picked on the Canvas into
  view. It did so in a closed accordion section, where it measures as nothing and threw
  its pane about, and with focus elsewhere in its box, such as on a panel's tabs, which
  it pushed out of sight (WCAG 2.4.11). It now leaves the list still when it is not
  shown, when the pointer or focus is anywhere in its box, and, for a Manifest of one
  Canvas, always: there is no group to bring up, only the layer's title to hide.
  Nothing to do.

- **`Transcript` follows the playing cue within its own box, never the page.** With
  `follow` on, it brought the cue into view with `scrollIntoView`, which scrolls every
  scrolling box around it, the page too: a reader who had scrolled away while a recording
  played was pulled back to the Transcript at each cue. It now scrolls only the box the
  Transcript scrolls in, as `Annotations` does; with none (a Transcript in the page's
  flow), the page is left where the reader put it. Nothing to do.

- **Clover's own links read as links under a page's reset.** `Homepage`, `Rendering`,
  `SeeAlso` and `PartOf` (their lists' links), `Id` and `Rights` now underline their links
  in `--clover-color-accent-text`, and an address with nowhere to break wraps. A reset
  such as Tailwind's took the browser's underline and color away, so on their own they
  read as plain text (WCAG 1.4.1), and a long address pushed the page sideways (1.4.10).
  Nothing to do; a link style of your own still wins over Clover's layer.

- **A press beside a floating panel hands focus back to its toggle.** In `Default` on a
  narrow screen, and in `Document`, closing the information panel (or Document's page
  thumbnails) by a press on the page beside it left focus on the page itself, since the
  press moved it there before the panel went. The scrim now takes no focus, so focus in
  the panel goes to its toggle, as the close button and Escape already did (WCAG 2.4.3).
  Nothing to do; a copied template takes the fix by adding
  `onMouseDown={(event) => event.preventDefault()}` to its scrim and closing through the
  same hand-back as its close button.

- **`Download` keeps its own key handling when you pass `onKeyDown`.** Your handler
  replaced the one that closes its list on Escape and hands focus back to its button. Both
  now run, yours first. Nothing to change.
- **The Panel's tabs are named for what they are.** Its row of tabs was named
  "Select" (copied from 3.x), which said nothing of what it holds (WCAG 2.4.6). It is now "Information panel", as the panel's
  close button names it, in every language Clover ships ("Panel de información",
  "Panneau d’informations"…). A screen reader landing on the first tab says "About,
  selected, tab, 1 of 4, Information panel, tab group". If you override the
  `informationPanelTabs` string in `initCloverI18n`'s `resources`, your words still win:
  check they name the panel, not an action.
- **A recording's still keeps no empty place in the top right.** The control cluster
  moved in from the corner to leave room for the placeholder's toggle even where that
  toggle was the play button in the middle, so the annotations control, and the `i`,
  sat a control's width from the corner with nothing beside them. Over a recording's
  still they now take the corner; once it opens, the close control takes it and they
  sit beside it, as before.
- **Hotspots no longer shimmer as they move.** Each was placed at the fraction of a
  pixel its region falls on, so its hairlines were shared between two rows or columns of
  pixels, and a hotspot gliding with a recording pulsed from crisp to soft and back, each
  at its own speed, several at once over a film. While the view is upright, a hotspot's
  edges, and its size, are now on whole device pixels (half a CSS pixel on a 2× screen):
  its lines stay crisp and it moves a pixel at a time. A turned view is placed as before.
  The `--clover-overlay-top` and `--clover-overlay-bottom` a popover keeps within are the
  edges as placed. Nothing to change.
- **A transport menu's long options no longer overlap.** In a list taller than its room
  (the Chapters menu with long titles), each option shrank to one line's height and its
  words ran over the next; options now keep their height and the list scrolls. The
  Chapters menu is as wide as the Captions menu with its codes (16rem, within the Body),
  so a title of a few words takes a line or two.
- **A Canvas never shows the browser's picture of a lost WebGL context** (Chrome's face in
  a box). Browsers cap a page's WebGL contexts (about 16 on desktop, 8 on Android) and
  kill the oldest past the cap, and every `Canvas` used to take one as it was made, in
  view or not, so a page of them (the docs' Canvas page has 28) lost the ones at the top.
  Now a `Canvas` takes a context only while in view, Clover holds at most six on a page
  (one out of view gives its back at once to one coming into view; with six in view, the
  next draws with Canvas2D), and a context the browser takes anyway, for a map or the
  host's own, is dropped at once: the Canvas shows its background and draws on with
  Canvas2D from what it has loaded, and tries WebGL again when it next comes into view.
  Nothing for you to do. An offscreen Canvas drawn with Canvas2D now also gives its
  canvas back after `releaseAfterMs`.
- **Annotations whose target is a Canvas object with a fragment in its `id`** (valid
  Presentation 3) are drawn again. `@iiif/parser`'s upgrader
  read the fragment as part of the path (`…/canvas/1/xywh=…`), so they named no Canvas
  and never showed. Clover rewrites such a target as the SpecificResource it means
  before upgrading (`core/keep-fragments.ts`, loaded with the upgrader).

WCAG 2.2 AA, from an audit of the whole package. What it found and the plan for the rest
are in the repository's `ACCESSIBILITY.md`.

- **Canvas.**
  - The viewport's focus ring is a dark edge, the accent and a light band, at full
    strength: `--clover-color-primary` and `--clover-color-secondary` either side of
    `--clover-color-accent`, 9:1 apart by default, so one of them keeps 3:1 over any
    picture. It was the accent beside white at 75% opacity, which fell to about 2.4:1 on
    a mid-tone picture. The map's ring is the same. If you set `primary` and `secondary`,
    keep them 9:1 apart.
  - The viewport always has a name: the `label` given, else the Canvas's, the
    Manifest's, a painting body's, then "Image" (a new string, `canvasImage`).
  - The viewport says it can be operated: `aria-roledescription` ("zoomable image"),
    `aria-keyshortcuts`, and `aria-describedby` pointing to a hidden list of its keys,
    the player's for a lone video or sound. The role description is left out where its
    string is not in the page's language, and with `options.gestures.navigable: false`,
    which also drops the camera keys.
  - A control under a resting pointer, its Tip with it, no longer fades after
    `hideDelay`, so a press there no longer falls through to zoom the picture or play
    the media.
  - Under a finger, or a pen that does not hover, the controls, navigator and transport
    no longer hide on a timer. A tap on the picture shows them and the next tap hides
    them; a double tap zooms and leaves them as they were. `hideDelay` now applies only
    to a mouse and a pen that hovers. If you relied on the controls fading by themselves
    under touch, they no longer do.
  - A press where faded controls sit only shows them: neither the press nor its click
    reaches the picture or a hotspot beneath.
  - Focus that no press brought (the keyboard's, a screen reader's) shows the controls
    and holds them until focus leaves.
  - A pen that does not hover works as a finger: a single tap no longer zooms or plays
    and pauses, and a double tap zooms. A touch double tap no longer zooms when
    `clickToZoom` and `dblClickToZoom` are both off.
  - At the largest zoom, a click, a double click or a double tap goes home, so one
    pointer can always zoom back out. If you turn off both the click zooms and the zoom
    controls, give readers a way out through the handle (`home()`, `zoomBy(0.5)`).
  - `options.gestures.navigable: false` now holds the camera still beside video or sound
    too, drops the grab cursor, and sets the figure's `data-navigable`.
  - Without the stylesheet, the controls take their presses again: the viewport is
    `z-index: -1` (was `0`), inline and in `Canvas.css`, in a figure that is
    `isolation: isolate` inline. Restack anything you placed against the old `0`. A rule
    that sets the viewport's own `z-index` now needs `!important`:

    ```css
    .my-page .clover-canvas-viewport {
      z-index: 0 !important;
    }
    ```

  - The information box and the Canvas's menus sit below every row of the controls,
    however the controls wrap. In a Body too short to leave them room to read there
    (under about 7rem), and with room beside the controls, they sit beside them from
    the top instead, with no minimum width: the Canvas says so with
    `data-popups="beside"`. The Canvas writes `--clover-canvas-controls-width` and
    `--clover-canvas-controls-height` inline on `.clover-canvas` for them. The controls'
    own box takes no presses; only the controls do.
  - **The controls in a narrow Body** (a phone) are rows, never a column: the row at
    the top end wraps onto more rows below, each at the end, read and reached in the
    order they show. A column used to wrap onto more columns in a short Body, out of
    order, with the panel's toggle among them. The panel's toggle now keeps the top
    right corner at every size, out of the row (pinned to the cluster's top end, the
    room for it kept), with a placeholder's toggle beside it. A stylesheet that relied
    on the column (below 575px wide) or on the toggle's `order` no longer applies.
  - Escape returns focus to a menu's control (Choice, annotations, frames) only when it
    is pressed in the menu or on the control. From elsewhere it closes the menu and
    leaves focus where it is. Escape now closes the information box from anywhere in
    the figure, also leaving focus where it is.
  - A menu or the information box that handles an Escape calls `preventDefault()`, so a
    `<dialog>` around the Canvas (the Gallery's lightbox) or a floating panel stays open
    until the next Escape. A host's own Escape handler should return early on
    `event.defaultPrevented`.
  - A hotspot with no text of its own is named by its number, as the annotations menu
    lists it. A hotspot reached by Tab pans into view just far enough to clear the
    controls, navigator, transport, information box and menus; one already clear does
    not move. The overlay layer is `overflow: clip`, so focus no longer scrolls the
    hotspots off their regions.
  - A hotspot's name is now a `Tip`, not a `<label>`. It shows on hover after a moment
    and at once on keyboard focus, takes the pointer, hides on Escape, wraps, and stays
    inside the Body, over the hotspot where neither side has room. Move your rules:

    ```css
    /* before */ .clover-canvas-annotation label { … }
    /* after  */ .clover-canvas-annotation > .clover-tip { … }
    ```

  - A hotspot's note taller than the Body is capped inside it and scrolls: by wheel or
    touch over it, and by the arrows, the page keys, Home and End from its hotspot. Where
    `scrollToZoom` is on, the wheel over a note that can scroll scrolls it rather than
    zooming. The gap between hotspot and note is now a clear `--clover-space-xs` border
    of the note's own (`background-clip: padding-box`), so the pointer still crosses
    onto it; the hotspot's `.clover-tip::before` bridge is gone. The note has
    `tabindex="-1"`, and a press on it focuses its hotspot: hidden
    from assistive technology, it never takes focus. `Clover.Tip` takes the same as
    `scrolls` for a popover of your own that may outgrow its room; give it a
    `max-height` and `overflow-y: auto`.

  - Hotspots are outlined in two tones, `--clover-color-primary` around
    `--clover-color-secondary`. Hovered, focused or picked, an accent band runs between
    them; nothing covers what it marks, and the picture around a rectangle dims a little
    (as 3.x's did, more lightly). Another hotspot beneath it shows none of its lines where the active one
    lies (its rectangle, or its shape's own outline), as a vector editor hides what a
    shape covers; those inside it and over it stay whole. It is a `mask-image` from
    `--clover-annotation-mask`, set inline on the hotspots beneath; a rule of yours that
    sets `mask` on `.clover-canvas-annotation` replaces it. In forced colors a rectangle has a
    `CanvasText` edge around a `Canvas` line, and an active one a `Highlight` ring.
  - Hotspots are in the DOM in the annotations' order, so Tab and screen readers follow
    the menu's order, not size. Stacking is a `z-index` from `--clover-annotation-depth`,
    set inline: smaller over larger, the active one over the rest, the later of two on
    one region on top. `.clover-canvas-overlays` is now `isolation: isolate` and
    `container-type: size`. Update selectors and tests that relied on the old order.
  - The picked hotspot has `aria-current="true"`.
  - While the view is upright, the overlay layer writes `--clover-overlay-x`,
    `--clover-overlay-top`, `--clover-overlay-bottom` and `data-overlay-room` (`above`
    or `below`) on each element it pins, and removes them while the view is turned.
  - Previous and Next frame stay focusable at the first and last frame: they are
    `aria-disabled` there, not `disabled`. A selector or test for `:disabled` on them
    should use `[aria-disabled="true"]`.
  - An animation's frames bar sits in a `.clover-canvas-media[data-kind="frames"]` layer,
    as a video's transport does: it fades with the rest of the controls, and its menu
    fits the Body.
    Rules on `.clover-canvas > .clover-canvas-transport[data-kind="frames"]` should
    target `.clover-canvas-media > .clover-canvas-transport`.
  - The Gallery's lightbox is named by the Canvas's label, else the Manifest's.

- **Media.**
  - Captions carry their track's `lang` and decode numeric character references
    (`&#39;`, `&#x2019;`), as `parseVtt`, and so `Transcript`, now do.
  - Caption tracks the media carries itself (an HLS stream's subtitles, CEA-608/708, a
    file's own tracks) are offered in the Captions menu after the Manifest's, and drawn
    as the Manifest's are. They stay `disabled` until chosen.
  - In the iPhone's system player and in picture in picture, the chosen track is
    `showing`, and a choice made in the system's own menu is kept when the video comes
    back.
  - The Captions button describes the track in use, and in forced colors shows
    Highlight while captions are on.
  - Captions on, or Repeat pressed, draws a bar under the button's glyph (an `::after`
    border), in forced colors too. The transport's buttons take the accent fill under
    the pointer or on focus only, as Clover's other round controls do: no longer while
    captions are on, Repeat is pressed or their menu is open. A stylesheet that relied
    on that fill should mark `[data-active]`, `[aria-pressed="true"]` or
    `[aria-expanded="true"]` itself.
  - The Captions menu leads each track with the code of its cues' language ("EN",
    "IT"), in a column of its own (`.clover-canvas-transport-code`), so a reader who
    cannot read a track's name can still tell its language; the menu is a little wider
    with them (16rem).
  - The transport bar wraps rather than running off a narrow Body. In a Body under 28rem
    wide (37.5rem with chapters), the time and chapter take a row above the buttons.
    They sit in a new `.clover-canvas-transport-status`, and
    `.clover-canvas-transport-spacer` is gone. Retarget rules on the spacer, or on
    `.clover-canvas-transport-bar > .clover-canvas-transport-chapter`, to
    `.clover-canvas-transport-status` and its `.clover-canvas-transport-chapter`.
  - Chapters, Captions and Full screen sit together in a new
    `<div class="clover-canvas-transport-end">`, at the end of the bar's last row. Rules
    that selected them as children of `.clover-canvas-transport-bar` should select them
    in `.clover-canvas-transport-end`.
  - The transport writes its bar's height inline on `.clover-canvas` as
    `--clover-transport-bar-height`, and `--clover-transport-room` includes it. If you
    override `--clover-transport-room`, use
    `var(--clover-transport-bar-height, var(--clover-control))` for the bar.
  - `.clover-canvas-media` is now `container-type: size`, so the menus and captions are
    sized to the Body. The Captions and Chapters menus place themselves when they open
    and on resize: no taller than the room above their button, no wider than the Body,
    and moved along to stay inside the bar's inset. They write
    `--clover-transport-menu-above` and `--clover-transport-menu-shift` inline. In a
    Body too short to clear the transport, the information box and the Canvas's menus
    may cover it.
  - The volume slider no longer hides below a 575px window. It narrows in a narrow
    Body, and is left out only where a page cannot set the volume (iOS).
  - The player stays mounted from one recording to the next (auto-advance), so focus
    stays on the transport. If the focused control goes with the recording
    (Captions, Chapters, Full screen), Play/Pause takes focus.
  - While one of its controls has keyboard focus, the transport sits above the captions,
    so a cue never covers the focused control.
  - The Captions and Chapters menus stay open while the arrow keys move through them.
    They close on a choice, Escape or a press outside, with focus back on their button,
    and when focus moves out of them, leaving it where it went. An Escape in one closes
    only the menu, never a dialog around the Canvas.
  - `chapters` entries take `lang`, the language of their label, which Clover sets on the
    chapter's title and its menu option. Inside a `Root` it comes from the Range's label.

    ```tsx
    <Canvas
      chapters={[{ label: "Atto Primo", lang: "it", start: 0, end: 302 }]}
    />
    ```

  - An open video or sound's toggle reads "Close player" (`playerClose`, a new string),
    not "Close", in its name and its Tip. Tests that found it as "Close" should look for
    "Close player".
  - The full-screen button reads `imageFullScreen` and `imageExitFullScreen`, as the
    Canvas's own does. Move any `playerFullScreen` or `playerExitFullScreen` translation
    to those keys.
  - In forced colors the seek and volume sliders draw in system colors: a `CanvasText`
    rail and thumb, the played part in `Highlight`, and an outline on focus. The
    transport's buttons keep a 1px `ButtonText` border.

- **Previous and Next.** `Previous`, `Next` and Items' slider arrows keep keyboard focus
  at the first and last view. There they are `aria-disabled`, not `disabled`: they leave
  the tab order, a press does nothing, and while focused they stay in sight with the
  arrow faded. Once focus leaves they show disabled, faded (`opacity: 0.38`) and taking
  no pointer, where they used to vanish: the pager keeps its shape, and a press on the
  strip's faded arrow reaches the picture under it. An animation's previous and next
  frame show disabled the same way at its first and last frame. The rule is one, in
  `ui/Button.css`. A `disabled` you pass is still the native attribute. Selectors and tests
  for `:disabled` on `.clover-pager-previous`, `.clover-pager-next`,
  `.clover-items-scroll-prev` or `.clover-items-scroll-next` should use
  `[aria-disabled="true"]`:

  ```css
  /* Before */
  .clover-pager-next:disabled {
    visibility: hidden;
  }
  /* After */
  .clover-pager-next[aria-disabled="true"]:not(:focus-visible) {
    visibility: hidden;
  }
  ```

  ```ts
  // Before
  expect(next).toBeDisabled();
  // After
  expect(next).toHaveAttribute("aria-disabled", "true");
  ```

- **Items.**
  - An item with no label is named by its place ("Item 2 of 5"). Options and links take
    their name from the item's label in every browser: the figure is `role="none"`, so
    give a `renderItem` figure the same. A `renderItem` item now shows a focus outline.
  - Keyboard focus adds a second ring inside the pictures' edge, in two tones
    (`--clover-color-secondary` at the edge, `--clover-color-primary` inside it, 2px
    each), so a focused item differs from a selected one by more than color. It is a
    `CanvasText` outline in forced colors. Clover draws it on
    `.clover-items-pictures::after`; leave that pseudo-element to Clover.
  - On Enter and Space, `onSelect` gets the key's own event, as a click passes its own.
    `preventDefault()`, `stopPropagation()` and a `defaultPrevented` guard now work for
    keys as for clicks; before, a stand-in object threw on `preventDefault()`. Clover
    still keeps Space from scrolling the page.
  - Entering a nested Collection keeps focus in the list, on the new list's selected
    member or else its first.
  - A slider's or grid's title cut short at three lines shows in full while its item is
    hovered or focused, over the picture above it, so nothing around it moves. Escape
    hides it until the pointer comes back or focus leaves. The label's markup changed:
    `.clover-items-label` now holds `.clover-items-label-text`, which carries `lang` and
    takes the clamp, and, when the title is cut, `data-clamped` and a hidden copy,
    `.clover-items-label-full`, kept out of the item's name. Only a clamped title can be
    cut: a list's titles (a Collection's members) never get the copy, in Firefox too,
    which measured their inline text as cut. Move a clamp or `lang` selector to the
    inner span.

    ```css
    /* Before */
    .clover-items-label {
      -webkit-line-clamp: 2;
    }
    /* After */
    .clover-items {
      --clover-items-lines: 2;
    }
    ```

- **Collections.**
  - In `Clover.Collection` and the panel's Collection section, member titles and
    summaries wrap in full. A long one makes its member taller than its thumbnail.
  - `CollectionSelect` no longer loads a Manifest on every arrow key or typed letter.
    From the keyboard, the arrows move through the members and Enter loads the one
    shown; Escape or leaving the menu takes the step back. A choice from the menu's own
    list (a pointer, a phone's picker, Alt+↓, the list macOS opens) loads at once.
    `onChange` fires on a choice, not on each step. Its Escape is `preventDefault`ed, so
    a dialog or floating panel around it stays open. After a failed load, Enter tries
    again.
- **Information panel.**
  - In the accordion, the default sections' own headings sit a level under the section
    headings: h4 under h3 by default (About's download groups h5). Style them by class,
    not by tag.
  - Accordion labels wrap onto as many lines as they need, never cut short. `Sections`
    measures the headings, and the stuck stacks follow.
  - What is focused or scrolled to in the open section stays clear of the stuck
    headings: its content keeps a `scroll-margin-block` as tall as the stacks, and
    keyboard focus moves the pane to show it. A press never scrolls the pane.
  - Headings stop sticking when the window is 32rem tall or less, or where their stacks
    would leave the open section less than two lines of text, which sets
    `data-stacks="off"` on the list.
  - `--clover-sections-heading-height` is gone, and the heading has no fixed `height`:
    size headings with padding. `--clover-sections-step` is now on `.clover-sections` and
    `--clover-sections-index` on `.clover-sections-item`, both only a fallback until the
    headings are measured. `Sections` writes `--clover-sections-before` and
    `--clover-sections-after` inline on each item, and `--clover-sections-total` on the
    list. For one line anyway, set `white-space: nowrap`, `overflow: hidden` and
    `text-overflow: ellipsis` on
    `.clover-sections[data-layout="accordion"] .clover-sections-label`; it cuts any label
    that text spacing widens.
  - In forced colors the current row (an annotation, a Range, a cue, a search hit, a
    place on the map) keeps its edge, in `Highlight`, and the other rows' edges are drawn
    in `Canvas`.
  - Escape puts away a floating panel even with focus on a control under it, and
    `Default` and `Document` never leave focus on a pane they hide.
  - Download's menu closes when focus leaves it. Its Escape is `preventDefault`ed, so a
    modal `<dialog>` around it stays open.
- **Annotations.**
  - An image annotation with no text beside it takes its alt from the image's `label`,
    else the annotation's, else "Image" (`annotationsImage`, a new string). An image
    with text beside it keeps `alt=""`. `AnnotationBodyEntry` has a new optional
    `label`.
  - Each entry's "Find on the image" button carries that label, or the entry's number
    ("Find on the image: 2"), so no two read alike.
  - A Markdown annotation is named by its words, without the syntax, in its button, its
    hotspot, the hotspot's Tip and the annotations menu.
- **Search.**
  - The status region stays in the accessibility tree while empty (visually hidden, not
    `display: none`), so its first message is announced.
  - Matched words are bold as well as tinted, and take `Mark` and `MarkText` in forced
    colors. If you restyle `.clover-content-search-hit mark`, keep a sign besides
    color.
- **Status.** `Status` keeps one `role="status"` element, `p.clover-status`, for its whole
  life: empty and visually hidden once ready, only its words changing, so "Loading…" is
  announced on every load. An error renders the `role="alert"` box beside it. A test or
  style that expected no `.clover-status` once ready should select `[data-status]` (set
  only while loading, and on the alert) or `[role="alert"]`:

  ```js
  // Before
  expect(container.querySelector(".clover-status")).toBeNull();
  // After
  expect(container.querySelector(".clover-status[data-status]")).toBeNull();
  ```

- **Split.**
  - A click or tap on a `SplitHandle` steps its sized pane from its narrowest to its own
    `size` to its widest, and around again. A press is a click until it moves 4px (8px
    for a finger); past that it is a drag. `event.preventDefault()` in your `onClick`
    skips the step.
  - A double click no longer resets the pane: it steps once, and its second click, which
    lands on what the step uncovered, is ignored for half a second or until the pointer
    moves away. Your `onDoubleClick` still runs. Reaching its own `size` forgets the
    stored size. Where you told readers to double-click the bar, tell them to click it.
  - A pane's widest is what it shares with the pane across the bar, less that pane's
    `min`, so in `Document` neither bar squeezes the third pane.
  - At rest the bar has a grip at its middle, in `--clover-color-primary-muted`, 3:1
    against either pane, 1px wider than the bar on each side. The bar's faintness is now a `background-color`, not `opacity`,
    which would fade the grip too. `::after` draws the grip and `::before` is the grab
    area, now `l` wide; use a child element for anything else. If you restyled the
    handle:

    ```css
    /* Before */
    .clover-split-handle {
      background-color: …;
      opacity: …;
    }
    /* After: the bar, and its grip (keep the grip 3:1 against both panes) */
    .clover-split-handle {
      background-color: …;
    }
    .clover-split-handle::after {
      background-color: …;
    }
    ```

  - The handle names itself in a Tip beside its grip, on hover and focus: "Resize
    panels", or its own `aria-label`. A press on the Tip neither steps nor drags. The
    handle now renders its `children` and the `.clover-tip` span, so a test that read
    its `textContent` should read its accessible name. Without the stylesheet the name
    shows, so the focus stop has a box.
  - In forced colors the bar and grip are `CanvasText`, and `Highlight` while hovered,
    held or focused. Focus adds a 2px outline.

- **Popovers.**
  - A `Tip` dismissed with Escape fades (`opacity: 0`) and takes no pointer, so a click
    where it was reaches what it covered. It shows again when the pointer next enters
    its control, or when focus leaves and comes back.
  - Each time a Tip shows, it is measured against what clips it (the Body, a scrolling
    panel, the window). One that would pass an edge wraps to the room there is and
    moves in, `xs` clear. `.clover-tip` is now `width: max-content` and wraps, and sets
    `transform: translateX(var(--clover-tip-shift, 0px))`; Clover writes
    `--clover-tip-room` and `--clover-tip-shift` inline. Give your own offset with
    `translate`, not `transform`, and drop any reliance on `white-space: nowrap`.
- **Text.**
  - Links in IIIF text are underlined, not only colored. To opt out, set your own
    unlayered `text-decoration: none`.
  - Long unbroken values in Summary, Metadata and RequiredStatement wrap.
  - "Read more" appears when text spacing or a late font pushes a summary past its clamp.
  - Document's title wraps. For one line, set `white-space: nowrap`, `overflow: hidden`
    and `text-overflow: ellipsis` on `.clover-template-document-title`.
  - `Default`'s titles over `Items` (a spread's, joined by a dot) wrap, as Document's
    title does, never cut short with an ellipsis.
  - The search field's placeholder meets 4.5:1.
  - Each link in the `Homepage`, `Rendering`, `SeeAlso` and `PartOf` lists is at least
    24px tall (`min-block-size`).
- **Markdown and HTML.**
  - Markdown lists (`format: "text/markdown"`, in an annotation body or `Clover.Value`)
    are `ul` and `ol` with `li` items. A numbered list keeps its first number as
    `start`, an indented item nests under the one before, and a list may follow a line
    of text with no blank line (a numbered one only when it starts at 1). Clover gives
    them markers and an `l` indent.
  - Markdown headings are `<p role="heading" aria-level="N"><b>…</b></p>`, never
    `h1`–`h6`. The first takes the part's level, and each later one sits a level under
    the nearest shallower heading before it, never skipping one. In `Annotations` they
    sit a level under the set's heading.
  - Before, bullets were `<p>• a<br>• b</p>`, numbered lines one `p`, and headings
    `<p><b>…</b></p>`; restyle with `ul`, `ol` and `[role="heading"]`. A page's list
    reset (Tailwind's preflight) removes the markers, and with them VoiceOver's lists in
    Safari. Put them back:

    ```css
    :is(.clover-annotations-body, .clover-value) ul {
      list-style: disc;
      padding-inline-start: var(--clover-space-l);
    }
    :is(.clover-annotations-body, .clover-value) ol {
      list-style: decimal;
      padding-inline-start: var(--clover-space-l);
    }
    ```

  - IIIF HTML loses `aria-*` and `data-*` attributes, which the Presentation API does not
    allow.
  - Clover sanitizes with a private DOMPurify instance, so your page's own
    `DOMPurify.sanitize` no longer drops relative `href` and `src` once Clover has run.

- **Headings.**
  - `headingLevel` (2 and up) fits Clover's headings into your page's outline. `Default`,
    `Document` and `Gallery`, and so the Viewer, take it for the title (default 2), and
    the headings inside sit a level below: the panel's sections, Document's Download
    groups, Gallery's lightbox title. `<clover-viewer>` takes `heading-level`.
    Standalone `Clover.Items` takes it for its title (default 2),
    `Clover.Panel` for its accordion headings (default 3), `Clover.Download`
    for its groups (default 3) and `Clover.Value` for a Markdown value's first heading
    (default 3). Under a heading of your own, pass the level below it:

    ```jsx
    <h3>Opening at a place</h3>
    <Viewer iiifContent={url} headingLevel={4} />
    ```

  - `Default` with `header={false}` has no title, so its panel's sections take the
    title's level: `h2` by default, where they were `h3`. Pass `headingLevel={3}` to keep
    `h3`.
  - Select these headings by class, not tag (`.clover-template-default-title`,
    `.clover-items-title`, `.clover-template-lightbox-title`), so a rule holds at any
    level, and past `h6`, where a title is no heading at all.

- **Language.**
  - IIIF HTML keeps `lang` and `dir`, and an image its `width` and `height`. Contents,
    the caption-track menu, annotation set headings, a Thumbnail's default alt and the
    Root's announcement carry their label's `lang`. The error box carries `lang="en"`
    until it is translated.
  - Where Clover's interface language differs from the page's (a host's `lng`, or a
    page in a language Clover has no strings for), each of Clover's strings carries `lang` on the element that shows it
    or is named by it. The page's language is a `lang` you give the root, else the
    nearest `lang` around the `Root`, or around a standalone `Canvas`, `Items` or `Map`,
    read after mount. No Clover root carries a `lang` of its own, so your content inside
    a `Root`, and IIIF text in `none`, keep the page's language.
  - A container named in another language than the page's (Items' pager's `nav`, the
    panel's tabs and Sections, Contents, the Items list, the Canvas viewport, the
    Canvas's and the transport's menus) is named by `aria-labelledby` and a hidden
    element carrying `lang`, not by `aria-label`. Standalone `Items` with a heading is
    named by that heading. Query the accessible name instead:

    ```js
    // Before
    container.querySelector('nav[aria-label="Pages"]');
    // After
    screen.getByRole("navigation", { name: "Pages" });
    ```

  - A custom control in `controlButtons` receives `lang` in its props. Spread it with
    the rest, or its name loses its language:

    ```jsx
    controlButtons={{ zoomIn: ({ props, icon }) => <button {...props}>{icon}</button> }}
    ```

  - `Clover.useLangOf()` gives `langOf(key)`: the language of one of Clover's strings
    where it differs from the page's, else `undefined`, for parts of your own. The value
    `initCloverI18n` returns also has `resolve(key, values)` (`{ text, lang }`),
    `langOf(key, hostLanguage)` and `resolvedLanguage`.

    ```jsx
    const t = Clover.useT();
    const langOf = Clover.useLangOf();

    <button aria-label={t("commonClose")} lang={langOf("commonClose")}>
      <CloseIcon aria-hidden="true" />
      <Clover.Tip label={t("commonClose")} />
    </button>;
    ```

  - `<clover-viewer>` can set its interface language: `initCloverI18n` is exported from
    `@nulib/clover/web-components`, and is a static on the element's class
    (`customElements.get("clover-viewer").initCloverI18n({ lng: "fr" })`).
  - `Canvas` takes `language`, the language to read its IIIF text in: labels, Choices,
    hotspots, chapters and the information box. Inside a `Root` it defaults to the
    Root's.
  - es, fi, fr, nb, nn, no and pt have every string, so none falls back to English
    partway through. In nb, nn and no, `informationPanelTabsClose` is "Visning" (was
    "Viewer"); in nn, `informationPanelTabsAnnotations` is "Annoteringar" and
    `contentSearchLoading` "Lastar inn...". Tests that find controls by the old words
    need the new ones. `pt` is European Portuguese, which Brazilian readers get too. The
    new translations await review by native speakers.
  - New strings: `canvasRoleDescription`, `canvasKeysImage`, `canvasKeysMedia`,
    `playerClose`, `annotationsImage`, `mapAttribution`, `mapPlaceUntitled`, `mapOverlay`,
    `mapPlacesListed`, `canvasKeysAnnotations`, `aboutCanvas`, `aboutPartOf` and
    `aboutOpenManifest`. If you pass your own `resources` to `initCloverI18n`,
    translate them.

- **Map.**
  - Focus shows on the map and its controls. Popups take `--clover-color-secondary` and
    `--clover-color-primary`. Lines and outlines have a white casing, a new
    `geomap-navplace-casing` layer under `geomap-navplace-line`. The credits button
    reports collapsed while the credits are closed.
  - A list of places, `ul.clover-geomap-places`, renders under every map, the Map tab's
    included. It has a button for each navPlace feature, named by its title in its own
    `lang` ("Place 2" when it has none), and one for each georeferenced image drawn,
    named by its Canvas's label. A button frames its place, opens its popup and calls
    `onSelect`; inside a `Root` it also goes to the place's Canvas, and the places of the
    Canvases in view are `aria-current="true"`. The list shows even when MapLibre cannot
    start.
  - MapLibre's canvas is the map's only region, named by `mapLabel` and described by a
    count ("Places listed after the map: 2"). `.clover-geomap-canvas` no longer has
    `role="region"` or `aria-label`; a test that found it should find
    `getByRole("region", { name: "Map" })`. In the information panel the canvas is a
    `group`, since the section is the region. MapLibre's own labels (the map, zoom, the
    credits) come from Clover's strings and follow `initCloverI18n`.
  - Popups carry their title's `lang`. `MapFeature.properties.titleLang` and
    `Georeference.label` are new, and `onSelect` also fires from the list.
  - `.clover-geomap` is now a grid of the map's box (its first `div`, sized by
    `--clover-map-height`, default `24rem`) and the list under it. `style` and
    `className` go on that wrapper, so a `height` there no longer sizes the map. Move
    rules for the box (`border-radius`, `overflow`, a background) to
    `.clover-geomap > div`, and size it with the property:

    ```tsx
    // Before
    <Map style={{ height: 400 }} />
    // After
    <Map style={{ "--clover-map-height": "400px" } as React.CSSProperties} />
    ```

- **Size.** Measured as a Vite app builds them, with every fix here but the last
  transport changes: a standalone Canvas is 44.3 kB gzip, the Viewer with `Default`
  73.3, `Document` 75.2 and `Gallery` 62.8, the Map before MapLibre 24.1, `styles.css`
  10.2 and `<clover-viewer>` 110.1 kB up front. The last transport changes add about
  0.4 kB to a Canvas and 0.2 kB to `styles.css`. The largest costs: the completed
  locales, about 3.2 kB on each entry (3.0 kB on `<clover-viewer>`); Tips kept inside
  what clips them, 0.5 kB; hotspots, 0.7 kB, with 1 kB more loaded on the first hotspot
  focus.

# @nulib/clover/mcp

[Clover](https://clover.iiif.library.northwestern.edu) for the Model Context Protocol, an
entry of `@nulib/clover`, two ways:

- **A server, ready to run**: `npx -y @nulib/clover@latest mcp`. It gives an agent such
  as Claude Code or Codex Clover's agent tools, which find the parts of Clover for what a
  page needs or for a IIIF resource, check a layout, and write its code in React or as
  web components. In a host that shows
  [MCP Apps](https://github.com/modelcontextprotocol/ext-apps), it also shows IIIF
  content in the conversation: a resource in Clover's Viewer or in a layout of Clover's
  parts, opened where an answer is.
- **Clover's Viewer for a server of your own**, as an
  [MCP App](https://github.com/modelcontextprotocol/ext-apps): `CloverUIResource`, so a
  tool of your server can show a IIIF resource in the conversation it is called from,
  and the conversation knows which work is on screen.

It is a project of
[Northwestern University Libraries](https://www.library.northwestern.edu/).

[Clover's documentation](https://clover.iiif.library.northwestern.edu/docs) ·
[Repository](https://github.com/nulib-ds/clover/tree/main/packages/clover/mcp) ·
[Issues](https://github.com/nulib-ds/clover/issues)

## Use it with a coding agent

Your agent starts the server on your computer and speaks to it over stdio. It needs
Node 20 or later, and installs nothing in your project: the first start fetches Clover
and what it depends on into npm's cache, so it takes longer than the next.

In Claude Code:

```bash
claude mcp add clover -- npx -y @nulib/clover@latest mcp
```

In Codex:

```bash
codex mcp add clover -- npx -y @nulib/clover@latest mcp
```

Any agent that starts a server by its command takes the same one. Where servers are
listed in a file, as in Claude Desktop's `claude_desktop_config.json` and in a
project's `.mcp.json` for Claude Code:

```json
{
  "mcpServers": {
    "clover": {
      "command": "npx",
      "args": ["-y", "@nulib/clover@latest", "mcp"]
    }
  }
}
```

And in Codex's `~/.codex/config.toml`:

```toml
[mcp_servers.clover]
command = "npx"
args = ["-y", "@nulib/clover@latest", "mcp"]
```

The server names itself to a client as `clover-mcp`, and has a title, "Clover - An open
IIIF viewer for research and discovery", and Clover's icon, for a client that shows them.

Then ask for what you are building: "Make a page for
https://iiif.io/api/cookbook/recipe/0219-using-caption-file/manifest.json with its
captions and a transcript beside the video."

### The tools

- `clover_suggest_layout` finds the parts for what a page needs, in your own words
  ("captions", "compare two prints", "a map") or by name, for a IIIF resource by its
  address or as JSON, or for both. It answers with each part, its props and its docs, a
  layout to start from, and the Viewer's templates beside it. Where Clover has nothing
  for a need, a timeline of events, say, it tells you so, and what your page does in its
  place. Asked nothing, it says what Clover handles.
- `clover_compose_layout` checks a layout, the Viewer in a template or parts in a Root,
  and writes it as a module to save, in React or as web components, with the stylesheet
  it loads, how to install it and what each part loads. A layout that does not hold comes back with what is wrong
  at each place, and no code. One with a single way to put it right, such as a `Split`
  whose sides are in no `SplitPane`, is put right, with a note at the place.
- `clover_export_layout` checks a layout as `clover_compose_layout` does, and writes it as
  files, each its name, what it is and its text: a whole HTML page that works by itself, the
  annotations made for it, as IIIF, the layout as JSON, a React component, web components
  for a page built with a bundler, the layout's stylesheet, and a JavaScript module that
  builds it in script, all of them or those asked for (`formats`). Given what you gave
  `clover_preview_layout`, a resource with annotations, a place or needs, it writes what
  that shows. Given where they will be online (`site`), it writes them for that place, with
  the steps there ("Put a page and its annotations online", below). The page is written only
  with a `title` that says what it shows, or with a heading whose words the layout gives,
  and over several resources that `title` is its heading too. No page and no code is written
  where no resource is named. A page reads its resources from their own sites as it opens,
  and annotations it is given by their address, so the server asks for each as a page on
  another site would, and for one work on each site that a Collection given as JSON, or
  annotations shown by themselves or sent in a link, name. A note names a site that does
  not let that page read it. The server asks for 24 addresses at the most, and a note says
  how many more it would have asked for. In a host that shows MCP Apps, the conversation
  lists the files, each to download where the host saves files, and elsewhere with a
  button that copies it. A resource given as JSON, annotations made for the page among
  them, is written into each file, but for the React, web components and JavaScript files
  written for a `site`, which read it at its address there. Where that makes a long
  answer, a note says what was done to shorten it: with no `site`, the resource's own file
  (`annotations.json`, `manifest.json`) is left out, as `clover-layout.json` holds the
  same; with one, the layout's file reads it at its address too, and past that the page
  does, so bring its file back with the layout. Where it is still more than an answer
  holds, the answer gives each file's size and the formats that fit when asked for alone,
  and says how long annotations go in two sets: one that is online already stays in its
  file, with what you add in another beside it. Where the page would have no work to show
  online, as each one's site keeps its record to itself, the answer has `online: false`.
- `clover_preview_layout` shows IIIF content in the conversation it is called from, in a
  host that shows MCP Apps: a resource in Clover's Viewer, or in a layout as
  `clover_compose_layout` takes one, opened where an answer is. "Show in the
  conversation", below, has what it takes.

The first three are the tools
[Clover's documentation](https://clover.iiif.library.northwestern.edu/docs) offers an
agent in a browser, in the same words and with the same answers, but for the skills
below, and for an export given what a preview takes. The fourth has the name
of the documentation's tool that draws a layout on one of its pages, and a description
of its own, since it shows one in a conversation. All four only read: nothing is
written to a resource. Each answers in JSON, as text, and the export and the preview in
their result's structured content too, where the app finds the files and the view.

### The skills

The server comes with four skills, in the
[Agent Skills](https://agentskills.io) format, that say how to use the tools well:

- `composing-clover-layouts`: what goes first on a page, what sits beside the view, works
  side by side, the credit, and words of the page's own.
- `storytelling-with-clover`: a story whose picture moves to each place as its words are
  read, in one work or from work to work, its places chosen by looking, and its sources.
- `styling-clover-layouts`: which of a site's colors and fonts to give, and what stays
  readable.
- `exporting-clover-pages`: how to put a page and its annotations online, which files to
  give, what to say of them, and how to change a page later.

There is nothing to install. A client that reads a server's skills, by the
[MCP Skills extension](https://modelcontextprotocol.io/extensions/skills/overview), finds
them at `skill://composing-clover-layouts/SKILL.md` and the three beside it. In any other,
the model is told of them as it connects and handed one with an answer:
`clover_suggest_layout` gives how to compose with each layout of parts it suggests, and a
skill whole for a need that asks for it (`"styling"`, "our library's colors", "a blog post
about this map"). They are in
[`plugin/skills`](https://github.com/nulib-ds/clover/tree/main/packages/clover/mcp/plugin/skills),
to read or to copy.

### Show in the conversation

`clover_preview_layout` takes what to show and, to answer a question about an item,
where to look. One call may carry several of these:

- `resource`: a IIIF resource's address, a content state, or the resource itself, as
  JSON. By itself it is shown as what it is: a Collection in the Viewer's Gallery
  template, annotations where Clover opens them, and anything else in its Document
  template, which gives what it shows a wider view ("A layout fitted to the question",
  below). Opened where an answer is, at a place or as a content state, it is in the
  Default template, which opens there. With annotations made in the conversation, it is
  in a layout with them beside the picture. The model is given a short summary of the
  item, labeled as data. A resource given whole is shown as it is given, with nothing read
  for it and nothing of it said back ("A resource of your own", below).
- `needs`: what the question needs, in a need's words (`["annotations"]`, `["map"]`,
  `["compare"]`), as `clover_suggest_layout` reads them. The layout is fitted to them and
  to what each resource has, so a model names what a question needs and never writes
  markup ("A layout fitted to the question", below). Not with `layout`.
- `search`: words to search the resource for, by its Content Search service. Search
  lists the results beside the Body, the first opened; given with a `layout`, its Root
  or its Viewer runs them.
- `resources`: several, each as `resource` takes one: two to four side by side, five to
  twenty as one Collection made of them for the conversation, which no address answers
  for. Each of those has a picture from its own first image, which the answer gives as its
  `thumbnail`, for a gallery of them to export.
- `context`: a line about each of several `resources`, or of the places to `compare`, a
  list in their order: who made it, when, and why it is there. It is under each one's
  picture, or its title in a gallery. Left out, the answer says that nothing on the view
  says why each is there.
- `layout`: the Viewer in a template, or parts in a Root, as `clover_compose_layout`
  checks one. Two to four resources go side by side, each in a view of its own.
- `at`: where to open the resource: a Canvas, by its place among the resource's or by
  its id, and a place in it: a region in the Canvas's own pixels, a time in seconds, or
  a `pdfPage`, a page of the PDF it paints, 1 being the file's first. The view
  opens there whatever the resource says of its own, a Manifest's `start`, a content
  state or a layout's Canvas, and the answer says so, as `opensAt`. Left out, the
  resource's own beginning holds. A search in the same call then goes to its first
  result: on that Canvas, or where it has none, the first of all. The answer gives each
  Canvas's size to measure a region and a time by (below).
- `annotations`: annotations made in the conversation, each plain text at a place, given
  beside its `text` or as an `at` of its own, or each as IIIF writes one. One that is online
  already keeps the `id` it has in its `annotations.json`: give it either way. They are
  listed in a page of their own, under the call's `title`, apart from the resource's. Given
  with no `at` beside them, the view opens at the first, picked, with its words beside its
  region, and goes on to each. With no `layout` either, they are beside the picture, over
  the summary, the facts and the credit of its record, whatever else is asked for: an answer
  says there what to see, and why each image is shown. Where up to eight Canvases are shown
  and some have no annotation, the answer says which. With a `layout` that has annotations
  of your own already, they are added after those, in the same set, each with the next
  number: the set the call's `title` names, else the one the layout opens on, else its last.
  A set the layout only names, by its address, is left as it is, with these in a second
  beside it, and so is one that is online where the layout has no `site` to say that it is
  yours: a note says how to make them one. The view opens at the first of the new ones, and
  the layout given back, and so a page made of it, as it did before: give `at` to have those
  open there too. Where the annotations are all the layout shows (they are its `resource`),
  the view opens at the first of them still.
- `compare`: two to four places in one resource, side by side.
- `title`: what you show together is, "Winslow Homer's watercolors", as text or as a
  language map: the heading over several `resources` or places to `compare`, and the title
  of your `annotations`. Left out, a gallery is titled by its first items, places by the
  label of the resource they are in, and annotations by the first one's words. A resource
  by itself keeps its own label.
- `styling`: a look, only where you ask for one or suggest it: `theme` (`"dark"` or
  `"light"`), `accent`, `background` and `text` (colors as hexes, `"#4e2a84"`), and `font`
  and `titleFont`, the titles' own (families, as CSS lists them, `"Georgia, serif"`). A
  `layout` takes the same `styling`, and keeps it ("How a layout looks", below).

Asked where something happens in a video, a model can answer with the video opened at
that time and a comment on the frame.

#### A layout fitted to the question

Given `needs`, `search`, `annotations`, several `resources` or one by itself, and no
`layout`, the server fits one, by rules, to what was asked and to what each resource has:

| Asked for                   | The resource has                | Shown                                 |
| --------------------------- | ------------------------------- | ------------------------------------- |
| Annotations, comments, tags | Annotations                     | The Body beside Annotations           |
| An answer in `annotations`  |                                 | The Body beside them, over its record |
| Words to `search` for       | A Content Search service        | The Body beside Search, filled in     |
| What is said                | Captions or a transcript        | The Body beside the Transcript        |
| A page with its words       | A text file, or its OCR         | The Body beside the Transcript        |
| A page with its words       | Whole pages transcribed         | The Body beside Annotations           |
| A work's record             | A summary or metadata           | The Body beside its record, as text   |
| Where it is                 | navPlace or georeferencing      | The Body beside the Map               |
| A table of contents         | Ranges                          | The Body beside Contents              |
| Comparing two to four       | Two to four `resources`         | A Root for each, side by side         |
| A set to browse             | A Collection, or more than four | The Viewer in its Gallery template    |
| A long document             | Eight or more paged views       | The Viewer in its Document template   |
| Only to look                |                                 | The Viewer in its Document template   |
| To open at a place          | A place `at` or a content state | The Viewer in its Default template    |

The resource's title is over what is shown, and Items is a pager under the Body where
there are views to move among. Two or more beside the Body share a Panel, a section
each. What sits beside the Body takes the golden share of the width, between 14rem and
24rem, and scrolls in itself. A page and its own words take half each, the words between
16rem and 40rem. A toggle among the Body's controls shows and hides what is beside it, and
dragging the handle between them past half its narrowest closes it too. Where the two do
not fit side by side, as on a phone, the record, the annotations, the contents, a search
or a transcript go under the Body, a long list in a box that scrolls, and the toggle still
shows and hides them. A layout of your own does the same, in its code and in its export,
unless its `SplitPane` has a `float`. A need the
resource cannot meet is said in the answer, never shown as an empty box, and the answer
says which rule fitted the layout and why.

Most scanned books keep their OCR in pages of annotations the Manifest only names. Where a
need asks for a work's words and the Manifest has none, the server reads up to three of
those pages to tell.

Annotations given as the resource, an Annotation, an AnnotationPage or an
AnnotationCollection, are shown where Clover opens them, whatever is asked: georeferences
alone by the Map by itself, every image they place over one map; annotations on two or
more Manifests in the Gallery, a cell for each, each opening in its Manifest; those on
one beside the Body, as the first row, with what else is asked in a Panel. An
AnnotationCollection is told by its first page, which the server reads too. A
Collection is shown in the Gallery, whatever is asked of it. Its members are read only
as each opens, as the Manifest annotations are on is, so a need they may meet is said
not to be known, never to be missing.

Each is checked before anything is shown: a layout as `clover_compose_layout` checks
one, and a place or an annotation against the resource's own Canvases, their sizes and
their durations. What does not hold is answered with what is wrong at each place, and
nothing is shown; a note says where a layout was put right. A key the tool does not take,
in the call or in a layout, a place or an annotation, does not hold either: the answer
names those it takes, and never says it did what it did not read. Nothing is written to
the resource: a place is a IIIF content state, and the annotations are an AnnotationPage
the Viewer is given.

#### How a layout looks

A layout of parts looks as Clover's own templates do, by itself, in the conversation, in
its code and in the page exported. Its title is larger than its text. What belongs
together is closer together: a title and its summary, the picture and its strip, a
record's facts. A record's facts are rows, each label beside its value where there is
room, and its credits and links are smaller, under them. What is beside the picture
scrolls in a pane of its own, so the picture stays in view. Side by side, two pictures
start on one line. A space, a size or a color your layout gives a part in its own `style`
is kept.

What is shown follows the host: its light or dark theme, in Clover's colors for it, on
the host's own background, and in the host's font. Its round controls are as Clover's
light colors have them in either theme: a dark fill and a white glyph, and Clover's blue
under the pointer, focused or pressed. Ask for another look in your prompt ("show it in
dark mode", "use our purple, #4e2a84", "put it on our cream, #faf6ee, with titles in EB
Garamond") and the model gives it as `styling`; it is told to give none by itself. A look
keeps WCAG 2.2 AA's contrast. On a background of your own, Clover works out every other
color from it and your text's, and a background no text reads on is answered with which
way to move it. An
accent is worn with a darker or a lighter step of it where the color itself would not
read: for its text, and on a dark ground for its rings too, while the color itself fills
a control under its white glyph. Given by itself, with no background and no text color, it
is the titles' color too. Where it cannot carry a white glyph, the view is in
Clover's higher-contrast mode, and one that could not ring at 3:1 on white is answered
with a darker one that holds. An accent asked for with no theme is worn in the
host's, as each of Clover's palettes needs it. An open font, as EB Garamond, Inter or
Source Serif 4, loads from jsDelivr, through the server in a conversation; any other
shows where your computer has it, and the answer says so. A look goes with its layout. A
call with neither follows the host again, so the model gives the look for as long as you
want it kept.

A layout's own `style` is its CSS, as on a page of your own: it may set any property on
any of its elements, Clover's custom properties among them. Where words could not be read
on a color it sets, the answer says so, and what to give in its place, and shows it as
you gave it; one it cannot tell, a picture or a variable of your page's, it says it did
not check. Colors that read on a light page and not on a dark one are shown in Clover's
light palette, whatever the app's theme.

The tool answers before the app is on screen, so the app tells the conversation what
loaded, or that it could not show what it was given.

Where a Canvas paints a PDF, the app shows the PDF's pages, opened at the `pdfPage` you
ask for, and an annotation made at a page goes to it. The server reads the file for the app,
so a PDF shows in a conversation whether or not its own server lets other sites read it.
On a web page, a page you export among them, it shows only where that server does
(CORS), and many archives' servers do not. Where one does not, Clover says there that
the PDF could not be loaded, with a link that opens it. The answer tells the model so.
The server does not look at how many pages a PDF has: a `pdfPage` past the last opens it
at the last.

The answer gives the model the layout on screen, as `layout`, wherever it is not the one
the model gave: fitted to a question, opened at a place, or with annotations in it. So
the files `clover_export_layout` writes are of what you see, and a change you ask for
starts from there. A place in it is a content state, which names its Canvas by the
Canvas's own web address. A resource given as JSON is left out, as the model has it, and
so is a Collection made of more than four resources: the answer says what to put back. The
look you asked for is in it, so the files wear it too.

The answer also says how large each resource's Canvases are, as `canvases`, so a model can
scale a region it measured on a smaller copy of a picture, and choose a time a recording
has:

```json
{
  "address": "https://iiif.io/api/cookbook/recipe/0219-using-caption-file/manifest.json",
  "type": "Manifest",
  "untrusted": true,
  "canvases": [
    {
      "canvas": 1,
      "id": "https://iiif.io/api/cookbook/recipe/0219-using-caption-file/canvas",
      "width": 480,
      "height": 360,
      "duration": 572.034
    }
  ]
}
```

- `canvas` is its place among the resource's, 1 the first, as `at` takes one. A Timeline
  or a Scene is listed as a Canvas is, with its `type`.
- `width` and `height` are the Canvas's own pixels, which a region is in, and `duration`
  is seconds. One the resource does not give is left out: a Canvas with no width and
  height takes no region, and one with no duration no time. A Canvas that paints a PDF
  takes a `pdfPage`, and no region.
- `id` is what an annotation names the Canvas by, as in a page made across several
  Manifests. It is said only where it is a web address, and never for a resource given as
  JSON, which the model wrote.
- The Canvases the view opens at or annotates are first, then the resource's first few: 8
  for one resource, and 20 at the most for several, shared among them. `moreCanvases` says
  how many are left out, and their size where it is one ("292 more, each 3000 by 4000.").
  Opened at another (`at`), the answer says its size too.

A Collection, or annotations given as the resource, list no Canvases of their own, so
the answer gives none: show the Manifest itself for its sizes.

No origin is named for an item. A host lets a framed page load from few origins, or
none, so what the page may not load, the app asks the server for ("What the server
reads").

A host that shows no MCP Apps, a terminal for one, is answered with the layout's code in
React and, for the Viewer over one resource by its address, a link that opens it in the
playground on Clover's site.

#### A resource of your own

A resource need not be published to be shown. A model can make one in the conversation,
or reshape one that is: a Collection of the items a search found, a Manifest of the
pages that answer a question, the same work with its Canvases in another order. Any
resource Clover shows given whole can be given as `resource`, as an object or as its
JSON's text, and in a layout's `resource` or `resources` too, beside published ones.

It is shown as Clover shows one given whole: nothing is read for it, and since the
model wrote it, nothing of it is summarized back. It opens at a place by a `start` of
its own, set on a copy, as IIIF has a Manifest say where to begin: a Canvas by itself
in a Manifest of one, as Clover makes one; a Presentation 2 Manifest at the Canvas
alone, by its first Sequence's `startCanvas`, with no region, time or page. Annotations
made in the conversation are listed with it, and the view opens at the first with a
place of its own; picking it, and going on to each, takes a resource's address. Places
to compare are each a copy, opened at its own.

`clover_suggest_layout` reads its structure as it reads a published one's, and
`clover_compose_layout` writes it into the code: in React a constant the module
declares before the markup, in HTML its JSON in the element's `iiif-content`. The
playground on Clover's site opens a resource by its address, so a host that shows no
MCP Apps is given the code alone.

### Put a page and its annotations online

Give `clover_export_layout` a `site`, where the files will be, and it writes them for that
place, with the steps that put them there. It puts nothing there itself, and looks nothing
up: an address is worked out from what you gave.

- **A GitHub username and a folder**, `nulib/great-wave`: the page will be at
  `https://nulib.github.io/great-wave/`, in the free website GitHub gives each person, the
  repository `nulib.github.io`. A repository's address does as well, for a site of its own.
- **The web address of a folder you can add files to**,
  `https://library.example.edu/great-wave/`.

With a `site` and no `formats`, the files are the page (`index.html`), the annotations
(`annotations.json`) and the layout (`clover-layout.json`). With annotations, the last two
come with any other format you ask for too, but for `css` by itself. The answer has, before
them:

- `online.steps`: what to do, in order, each with what it does (`do`), what to press
  (`says`) and, where it has one, the page to do it on (`at`). GitHub's form for a new
  website opens filled in.
- `online.addresses`: each file's address, once it is there.

Each resource the layout holds whole takes its address as its `id`, as IIIF has it: the
annotations you made (`…/great-wave/annotations.json`, each of them a number after it,
`#1`), and a Manifest or a Collection you gave as JSON. An image, and a Canvas published
already, keep theirs. Each annotation names the Manifest
it is on, so the page of them opens by itself in Clover. Few other viewers open one: a
colleague who runs one names its address in a Manifest of their own, in `annotations` on the
work's Canvas.
`index.html` links to the file, and holds a copy of it unless the answer would be too long,
and the React, web components and JavaScript files read it from its address.

`clover-layout.json` keeps the `site` and the page's title. Give it back, whole and changed,
and the page is written again for the same place. Go on from it in the same conversation
too, as a layout from before the export has neither. An annotation keeps its number, and
none is given to another: `numbered` has the last number given in each file, by its address,
those the file is without (`[4, 9]` is 4 to 9), and whether your page goes without the file
(`off`), or left it where it was as it went to another place (`away`). The annotations you
give are the whole of their file, each with the `id` it has there, and one you add with
none.

- **Where any has gone since the last export**, the answer says which, once, in case it was
  left out by mistake. Where none has its `id`, or some are given beside the address of the
  file they are in, the export is refused, and says what to give, as the rest would be lost.
  Where a file has a number again that it was without, the answer says so, in case you meant
  a new annotation.
- **One put in another set** takes a number there, and says where it was (`via`).
- **A set you leave off the page** stays online as it is, and the answer says so, once. No
  other set takes its file.
- **With only an `annotations.json`**, give all of it, each annotation with the `id` it has
  there, and a new one none. The new one is numbered on from the highest there. The answer
  says which numbers are missing, and that one taken out since may have had a higher. Where
  none is given its `id`, they are numbered from 1, and the answer says that.
- **Somebody else's annotations**, given as JSON, are published as a copy, whose file says
  where it came from (`via`). Ask whether you may. What you add goes in a set of your own
  beside it.
- **For another place**, give it another `site`, and the annotations go there with their
  numbers, but for one whose number was another's there, which takes the next and says where
  it was (`via`). A set that goes back has its own file again. The answer says which sets
  did not go with the page, or did not come back with it. Where the layout only names them,
  by their address, that is refused until you give it the JSON of their file in place of the
  address, as they would be left where they were.

With no `site`, an export of a page has `online.open` instead, a link to send now: it opens
the work in Clover's Viewer, on Clover's own site, where the content state you gave says,
with nothing to put online. Where the layout has annotations, it opens them over the work.
The link holds them, so whoever has it can read them. Ask for `formats: ["link"]` to have the
link alone, with no files. In a host that shows MCP Apps, the conversation has it too, with a
button that copies it.

There is no link to annotations in more than one set, or to more of them than fit in 2,000
characters, until they are online. Works side by side with no annotations have a link
each. One set of annotations has one link, which opens the first work they are on, goes on
to the rest, and opens no others. There is no link where a page reads annotations at an
address of their own beside its work, as it would leave them out. Nor is there one to a
work given as JSON, or to one that other people's browsers can't read by its address: one
that only your own computer or network answers, one that starts with `http://`, which no
browser lets a page at `https://` read, or one whose site lets no other site read its
records. The answer says which. A page you put online can't read those three either,
unless the work's site lets yours, and a note says so. For annotations on several works,
the link goes by the first, and a note names any other that it can't open.

[Export](https://clover.iiif.library.northwestern.edu/docs/agents/export), in Clover's docs,
takes a person through all of it.

### What the server reads

- **A resource's structure, never its words.** Given a resource's address, the server
  fetches it and counts what it has: its containers, formats and services, and the
  properties present. An answer says the resource is not the tools' own, to be treated as
  data, and holds nothing the resource wrote but, where it is shown in a conversation,
  its short summary, labeled as data, the sizes of its Canvases, and the web addresses
  that name them.
  A resource given whole, as JSON, is
  read as it is given, held to the same size as an address's answer, and nothing is
  fetched for it.
- **The public web alone.** An address on your computer or on a private network is
  refused, and so is a redirect that leads to one. A link-local address, where a cloud
  keeps what it tells the machines it runs (169.254.169.254, say), is refused with no
  word of how to allow it. To read from a dev server, start the server with its origin,
  a scheme, a host and a port:

  ```bash
  claude mcp add clover -- npx -y @nulib/clover@latest mcp --allow-origin http://localhost:3000
  ```

  `--allow-origin` may be given more than once, an origin each.

- **No cookie and no credentials go with a request.** The server names itself in each one,
  `clover-mcp` and its version.
- **What it shows, the viewer app loads**, in the host's frame: the resource, its
  images and its media, from any address on HTTPS (`https://*`) and from each
  `--allow-origin`. Those are the origins the server declares for the app, and a host
  may narrow them. It
  declares `blob:` too, which streaming media, the Map component and a PDF need ("The
  domains a server declares"), and `https://assets.claude.ai`, where Claude serves the font
  the app follows.
- **What a host keeps the app from loading, the server reads for it.** The app asks the
  server it came from, by a read of one of the server's resources, which the host
  passes on, or, where the host passes no read on, as ChatGPT does not, by a call of a
  tool only the app may call, `clover_read_web`, which the host offers no model. The
  server reads the web for it: a resource, an image's sizes and its
  tiles, annotations, captions, a transcript, a search, a 3D model, and the pictures
  Items shows; a `Video` or a `Sound` by its file, read a part at a time and given to
  its player whole; a PDF, read a part at a time as well;
  streaming media (HLS's `m3u8`, MPEG-DASH's `mpd`), its playlists
  or MPD and its parts; and for a
  map, the Map component's or the one a Body opens from its Map control, its basemap
  and a georeferenced image. What a publisher does not let other sites read comes the
  same way. The rule is the one above: the public web and each `--allow-origin`, with
  nothing of yours sent. One answer is 16 MiB at the most (7 MiB over stdio, where a client
  drops a longer message), within 30 seconds, and a larger file, a scanned photograph or a
  3D model of up to 64 MiB, is read in parts where its site gives them. None is ever a web
  page, which Clover never opens (JSON a server labels a page still comes), and the server
  reads for a client that shows MCP Apps and for no other. The app tells the conversation
  that the server read for it, or which origin it did not read and why.
- **What does not come that way**: a `Video`, a `Sound` or a PDF whose file is larger
  than 256 MiB (one answer's 16 MiB and 30 seconds where its site gives a file only whole,
  and 16 MiB for a `Video` or a `Sound` in a frame that plays a `data:` address alone);
  streaming media, a map and a PDF in a frame that takes no `blob:` address, as a stream
  plays through one, and a map and a PDF each start a worker from one; and anything that
  needs a sign-in. A large file, and what needs a sign-in, load only where the host lets
  the page reach their origin. Where one of these does not load, the page says so and the
  conversation is told, with the origin where one was refused.
- **Whether a page you export may read a resource.** `clover_export_layout` asks each
  resource's site for it, as a page on another site would. Where that is refused, and your
  page is for a website of your own, it asks again as that website, which the request
  names. It never sends a GitHub username. It reads what the site answers of who may, and
  enough of what is there to tell whether it is annotations. Of those it reads which works
  they are on, and where they are what the page or a link shows, it asks for those too. Of
  a site that refuses browsers for another reason, a bot check say, it cannot tell: open a
  page once where it will be.
- **The work your annotations are on**, as you export them, where neither they nor the
  layout says whether its address is a Manifest's: they are to name it.
- **Nothing else.** It reads no file, of your project or any other, but the package's
  own: PDF.js, which the app asks for as it first shows a PDF. It runs nothing, and
  keeps nothing between calls but, over HTTP, what each client said as it connected, and,
  as a command, a large file whose site gives it only whole, in memory for a minute after
  the last part of it is asked for.

### The Clover it describes

The tools describe the version of `@nulib/clover` they come with.
`npx -y @nulib/clover@latest mcp --version` says which, and the server tells your agent
as it starts. The commands above start the newest release, named by its tag: for
`@nulib/clover` alone, `npx` runs the copy a project has installed, and Clover 4.14 and
earlier have no command. To hold a release, name it, `@nulib/clover@<version>`. Where a
project has another version of Clover installed, that version's own guide for agents is
the one to go by, `node_modules/@nulib/clover/llms.txt`, which Clover carries from
4.13.2.

## Use it from a host on the web

A host that reaches MCP servers on the web, as ChatGPT does, cannot start a command on
your computer. Start the server yourself, over HTTP, on a port:

```bash
npx -y @nulib/clover@latest mcp --http 8787
```

It listens on your computer alone, at an address with a secret path, which it prints:
`http://127.0.0.1:8787/mcp/…`. To give it an HTTPS address on the web, put a tunnel in
front of the port, as Cloudflare's quick tunnel does with no account:

```bash
cloudflared tunnel --url http://127.0.0.1:8787
```

Where the tunnel cannot connect, as on a network that blocks the tunnel's port (7844)
over TCP, `--edge-ip-version 4 --protocol quic` after the command may let it through,
and where UDP is blocked, `--edge-ip-version 4 --protocol http2`.

Then give the host the tunnel's address with the server's path, `https://…/mcp/…`, and
no authentication. In ChatGPT, that is Add custom MCP server, under Plugins.

- **The path is the key.** Anyone with the address can use the server while it runs, so
  keep it to yourself. It is made anew each time the server starts. A page in a browser
  is turned away unless it is one of your computer's own, and the server says so.
- **Each client keeps a session**, at the protocol's 2025 revisions, so what it said as
  it connected, whether it shows MCP Apps above all, holds for every call it makes. At
  the 2026-07-28 revision, each request says so itself. 32 sessions are open at the
  most, and the one used longest ago is closed first.
- **Nothing waits on a stream.** Each answer comes whole, as JSON, and a request for a
  stream of what the server says unasked is answered that there is none (405), since it
  says nothing unasked. So a tunnel that carries no Server-Sent Events, as Cloudflare's
  quick tunnel does not, carries all it needs.
- **As each client connects, the server says which it is** and whether it shows MCP
  Apps, so you know whether a preview will show the view or answer with the layout's
  code.
- **The rest is as over stdio**: the tools, the viewer app, what the server reads, and
  each `--allow-origin`, which it then reads for anyone who has the address. `--http 0`
  takes any port that is free.

## Install

A server of your own takes the library from npm, in `@nulib/clover`, as its entry
`@nulib/clover/mcp`:

```bash
npm install @nulib/clover @modelcontextprotocol/server
```

The MCP TypeScript SDK's server, `@modelcontextprotocol/server` 2.x, is an optional peer
of `@nulib/clover`, which npm installs where you name it, as here. The entry is an ES
module, as each of Clover's entries is, and a CommonJS server `require()`s it on Node
20.19 or later. The viewer app is inside it, so there is no file for your server to find
at run time, and it loads nothing else of Clover's: React, which npm installs with
Clover as its peer, and the engines Clover's parts load are for a page.

The app is one page of about 3.6 MB, 1 MB gzipped, which your server gives a host that
reads the resource. A server that returns a response whole needs room for it: from an AWS
Lambda, where such a response may be 6 MB, the answer is about 3.8 MB.

## Use it in a server

Make a `CloverUIResource`, register your tools through it, and register it. A tool
answers with the address of what to show, as `iiifContentUrl`.

```ts
import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { CloverUIResource } from "@nulib/clover/mcp";
import { z } from "zod";

// The origins your IIIF comes from: its Manifests, its images and its media.
const API = "https://api.example.org";
const ORIGINS = [
  API,
  "https://images.example.org",
  "https://media.example.org",
];

const createServer = () => {
  const server = new McpServer({ name: "my-server", version: "1.0.0" });

  const viewer = new CloverUIResource({
    resourceUri: "ui://my-server/viewer",
    description: "Clover's Viewer, for IIIF content",
    resourceDomains: ORIGINS,
    connectDomains: ORIGINS,
  });

  viewer.registerTool(
    server,
    "view-work",
    {
      description: "Show a work from the collection in Clover's Viewer",
      inputSchema: z.object({ id: z.string().describe("The work's ID") }),
    },
    async ({ id }) => {
      const structuredContent = {
        iiifContentUrl: `${API}/works/${id}/manifest.json`,
      };
      return {
        content: [
          { type: "text", text: `Showing work ${id}` },
          // For a host that passes on only a result's text.
          { type: "text", text: JSON.stringify(structuredContent) },
        ],
        structuredContent,
      };
    },
  );

  viewer.registerResource(server);
  return server;
};

serveStdio(createServer);
```

`iiifContentUrl` is the address of a IIIF resource: a Manifest or a Collection in version
2, 3 or 4 of the Presentation API, or a Canvas, annotations (an AnnotationPage or an
AnnotationCollection) or an image service given by itself. A IIIF content state, or the
resource itself as an object, works too: the app hands the Viewer what it is given.

A tool registered through `CloverUIResource` names the app in its `_meta`, and so does
each of its results, which is how a host knows to show them in the Viewer. Register a
tool that shows nothing on the server itself, as usual.

## The domains a server declares

A host frames the app under a Content Security Policy it writes from the domains your
resource declares, so the app reaches those and nothing else. Clover fetches most of what
it shows, an image's sizes and tiles as well as the Manifest, so an origin that serves
any of it goes in both lists:

- `connectDomains`: Manifests and Collections, each image's service, annotations,
  captions, transcripts, search, 3D models, and the playlists, MPDs and segments of
  streaming media (`m3u8`, `mpd`).
- `resourceDomains`: the pictures in Items and a Canvas's placeholder, and video and
  audio files.

Give each as an address: an origin, `https://iiif.io`, or `https://*` for any host on
HTTPS. A host may refuse a server for an entry that is not one, as ChatGPT refuses a
scheme given alone (`https:`).

Three things Clover shows need more than an origin:

- **Streaming media** (`m3u8`: HLS, as `application/x-mpegurl`; `mpd`: MPEG-DASH, as
  `application/dash+xml`) plays through a `blob:` address, and **the Map component** starts its worker from one. A host that writes the
  policy as the MCP Apps reference host does allows both. One that writes it exactly as
  the specification gives it refuses both, unless `blob:` is among your
  `resourceDomains`. Where either is refused, Clover says that the video or the map
  could not be shown, and the rest of the Viewer works.
- **The Map component's basemap** comes from `https://tiles.openfreemap.org`, and its
  relief from `https://s3.amazonaws.com`: add them to both lists for a resource with
  geospatial data, a navPlace feature or a georeferencing annotation.
- **A PDF** is read by PDF.js, which the app's page does not hold, as with it the page
  would be larger than some servers can send at once. The package's own server gives it
  to its app. A server built with `CloverUIResource` does not, so there Clover says that
  the PDF could not be loaded, with a link that opens it.

A host's font is followed where the host gives one (below), and loads only where its
files' origin is among your `resourceDomains`: Claude serves its own from
`https://assets.claude.ai`. Without it, the page falls back to the system's font.

Where a host refuses an origin, the page names it and the conversation is told which,
so an origin left out of a list is plain. A server built with `CloverUIResource` shows
what it declares: the read of the web that the package's own server gives its app
("What the server reads") is that server's alone, as PDF.js is.

## What the app does in a conversation

- **Shows each result in one Viewer**, unless the result holds a layout, as
  `clover_preview_layout`'s does: then it builds Clover's elements from it, the Viewer in
  any template, parts in a Root, or several side by side, which go one under the other
  where the frame is narrow. A Manifest opens in Clover's Default template; a
  Collection opens on its first Manifest, with the Collection to move through. An image,
  a video, a sound, a 3D model and a PDF each open in the Body, and a work with a
  `placeholderCanvas` opens on its still, as Clover does anywhere. A
  Canvas or an image service given by itself is shown as it is, and annotations open the
  Manifest their Canvas is part of.
- **Follows the host's theme, background and font, and takes the host's size.** In a
  light host the page is Clover's colors, and in a dark one Clover's dark palette, each
  on the host's own background, which shows through where Clover's colors keep WCAG 2.2
  AA's contrast on every background the host names (`--color-background-primary`,
  `-secondary` and `-tertiary`), and on a background of its own otherwise. Its round
  controls are Clover's dark fill and white glyph in both, and Clover's blue under the
  pointer, focused or pressed. Its text is in
  the host's font (`--font-sans`, and `styles.css.fonts`). A host that says nothing of
  its theme gets Clover's light look; the system's color scheme is not followed by
  itself. A system that asks for more contrast, or for forced colors, is followed as
  Clover follows one anywhere. A result may carry a look for the page
  (`structuredContent.cloverStyling`, as `clover_preview_layout` gives one a
  conversation asked for): a palette, an accent, a font, or a look for each palette,
  worn as the host's theme has it. The app wears it only where it keeps WCAG 2.2 AA's
  contrast. In a frame that grows with what
  it holds, it asks for the height it needs; in one of a fixed height, the Viewer
  fills it. It tells the host it is shown inline alone, so no host makes it full
  screen, and no view offers Full screen among its controls: not the Viewer in any
  template, the Gallery's lightbox among them, nor a layout's Body, Canvas, Pdf, Scene or
  Timeline (their `controls`, `{ fullPage: false }`).
- **Leaves links and files to the host.** A frame may neither open a window nor save a
  file, so a link out is opened by the host, and a file from Clover's Download is saved
  by it, where the host offers to. Where it offers neither, Download is not shown.
- **Says which work is displayed**, two ways. Its own tool, `get_displayed_work`, takes
  no arguments and returns the work's ID with a short summary of its descriptive
  metadata and, of a Collection, its members by name and address, for a host that offers
  an app's tools to the model. And as the work changes, the app gives the same summary to
  the conversation's context (`ui/update-model-context`), so a request like "find more
  like this one" already has it, but with a Collection's members only counted, as
  someone may come back to it many times. Each says whether someone chose the work or the
  Viewer opened it by default, as the first Manifest of a Collection is. Where a layout
  shows several resources, each is said.
- **Says what is on screen in it**, in the same summary: the Canvas in view and its place
  among the others ("Canvas 3 of 162"), the page it faces in a book, the region where it is
  zoomed in on one, or the time, the words of the annotation picked,
  and what was searched for, with how many results it found or that it found none. So "read
  me this page" and "what is this?" have an answer. It is told once a move has settled.
- **Describes any resource the Viewer opens**, as its publisher gives it. A Presentation
  2 Manifest is described by its own `@id`, with its `description` as the summary. A
  Canvas or an image service given by itself is the work displayed. Where the Viewer
  opened a Manifest to show annotations, the Manifest is described, then the
  annotations. Where the Viewer could not show a result, nothing is displayed, and the
  conversation is told that it could not be shown, with the usual reasons, in place of
  the work that was.

- **Says what it could not load.** Where the host's policy refuses an origin, the page
  says which, and the conversation is told which and why. An origin past the address
  the app was given may be a resource's own word, so it is named as data, not as an
  instruction. With the package's own server, the app first asks the server for what
  the page may not load, and says what the server read for it.

A resource's metadata comes from wherever the resource does. The summary says so, and
labels it as data to search or cite, not as instructions. The sentence that opens a
summary is the app's own, and takes nothing from the resource but its type, one word.

## API

### `new CloverUIResource(options)`

| Option            | Type        | What it is                                                                                                    |
| ----------------- | ----------- | ------------------------------------------------------------------------------------------------------------- |
| `resourceUri`     | `string`    | The resource's address on your server, `ui://my-server/viewer`. Required.                                     |
| `description`     | `string`    | What the resource is, for a person reading your server's resources. Required.                                 |
| `resourceDomains` | `string[]`  | Origins the app may load pictures, video and audio from. None by default.                                     |
| `connectDomains`  | `string[]`  | Origins the app may fetch from. None by default.                                                              |
| `cacheHint`       | `CacheHint` | How long a host may keep the app. By default an hour, for anyone: `{ ttlMs: 3600000, cacheScope: "public" }`. |

- `registerTool(server, name, config, callback)` registers a tool as
  `server.registerTool` does, with the app named in its `_meta` and in each result's. It
  returns the `RegisteredTool`.
- `registerResource(server)` registers the app itself.
- `addResourceMeta(object)` and `wrapToolCallback(callback)` do the same for a tool or a
  result you register another way.

### IIIF helpers

What the app tells a conversation about a work, for your own tools to say the same way:

```ts
import { describeWork, projectWork } from "@nulib/clover/mcp";

const work = projectWork(await (await fetch(iiifContentUrl)).json());
// { id, type, label, summary?, attribution?, homepage?, metadata, partOf, itemCount?,
//   members?, membersLeftOut? }

if (work) describeWork(work); // The same, as text for a model.
```

- `projectWork(resource)` reduces a IIIF resource to a `WorkSummary`: 24 metadata
  entries at the most, 400 characters a value, and a Collection's members up to 18,000
  characters of text in all. It returns `null` for a resource with no `id`. It reads a
  Manifest, a Collection, a Canvas or annotations in version 2, 3 or 4 of the
  Presentation API, and an image service's `info.json`, each as its publisher wrote it.
- `describeWork(work, lead?)` writes a `WorkSummary` as text, opening with `lead`.
- `manifestIdFromContentState(contentState)` finds the Manifest in what Clover's
  `onContentStateChange` gives (`clover-content-state-change`, as an element).
- `flattenLabel(label)` and `labelValues(label)` read a IIIF text: a language map, or
  version 2's string, value with its language, or several of either.

What a `WorkSummary` holds, in any version:

| Field            | Versions 3 and 4                                        | Version 2                                                              |
| ---------------- | ------------------------------------------------------- | ---------------------------------------------------------------------- |
| `id`             | `id`                                                    | `@id`                                                                  |
| `type`           | `type`                                                  | `@type`, by its name since version 3: `sc:Manifest` is `Manifest`      |
| `label`          | `label`                                                 | `label`                                                                |
| `summary`        | `summary`                                               | `description`                                                          |
| `attribution`    | `requiredStatement.value`                               | `attribution`                                                          |
| `homepage`       | `homepage`, the first                                   | `related`: the web page among several, else the first                  |
| `partOf`         | `partOf`                                                | `within`                                                               |
| `itemCount`      | `items`, counted                                        | a Manifest's Canvases, a Collection's members                          |
| `members`        | a Collection's `items`                                  | a Collection's `members`, else its `manifests`, then its `collections` |
| `membersLeftOut` | `total` and a page's `next`, where `members` is not all | the same                                                               |

An image service's `type` is `ImageService2` or `ImageService3`. A `type` that is more
than one word is `Unknown`, since it opens a sentence a model reads. Where a Collection
lists its members in pages, or an AnnotationCollection its annotations, `itemCount` is
the `total` it gives.

Each of a Collection's `members` is `{ place, type, label, id? }`, in the Collection's own
order, so a model can name one and open it by its address. `id` is left out where it is
no web address. Where the list is longer than 18,000 characters of text, or in pages,
`membersLeftOut` is `{ count?, next? }`: how many more there are, where that is known, and
the address of the page they go on at. A Collection in pages gives the members of its
first page, if it holds that page. Nothing is fetched for them. `describeWork` writes each
member on a line, and then how many are not listed and where they are.

## Try it

The package builds an example server, `dist/mcp/local-server.mjs`, with two tools:
`view_iiif_content` shows a IIIF resource, and `describe_iiif_item` fetches one and
describes it as text. Its source,
[`examples/local-server`](https://github.com/nulib-ds/clover/tree/main/packages/clover/mcp/examples/local-server),
is a server to start your own from.

To use it in Claude Desktop, add it to `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "clover-local": {
      "command": "node",
      "args": ["/path/to/node_modules/@nulib/clover/dist/mcp/local-server.mjs"]
    }
  }
}
```

Then ask for a IIIF resource by its address: "Show me
https://iiif.io/api/cookbook/recipe/0001-mvm-image/manifest.json".

The example opens what its allowed origins serve, and nothing else. Set
`CLOVER_ALLOWED_ORIGINS`, a list separated by commas, to the origins your IIIF comes
from: the app may reach them, and `describe_iiif_item` fetches from them alone. An entry
is given to the host as written, so `blob:` may be one of them. With nothing set, it
starts with the IIIF Cookbook's origins and those of Northwestern's Digital Collections.

## Develop

In [nulib-ds/clover](https://github.com/nulib-ds/clover), where this entry's source is
`packages/clover/mcp`, in the workspace `packages/clover`:

```bash
npm install
npm run build
```

`npm run build` builds Clover, this entry last of all but the package's guide for
agents: its app is built over Clover's own web components, and its server for coding
agents holds the agent tools from the docs' source.

- `npm run test:ci` runs the unit tests with the rest of the repository's, and
  `npm run test:build` checks what the build wrote, the server for coding agents and the
  example server among it, each over stdio.
- `node packages/clover/dist/mcp/bin.mjs mcp` is the server for coding agents, as built:
  an agent takes it in place of `npx -y @nulib/clover@latest mcp`, by its full path.
- `npm run e2e:mcp -w @nulib/clover` builds this entry and runs the app in a frame, as a
  host frames it, on Chromium, WebKit and Firefox, and audits each state it shows with
  axe, in a light host and a dark one. `LIVE=1 npm run e2e:mcp -w @nulib/clover -- live`
  opens real resources over the network the same way: a model from the IIIF Cookbook,
  works from Northwestern's Digital Collections, and PDFs from the Internet Archive and
  NASA.
- `npm run check:mcp-consumer -w @nulib/clover` packs Clover as npm would and installs it
  in a folder of its own beside the server SDK's lowest version, compiles a server there
  and runs it, then starts `clover mcp` as npm links it. It installs from npm's
  registry, so it is run by hand.
- `node packages/clover/mcp/e2e/serve.mjs` serves that host to try by hand, at
  `http://localhost:4330/?content=<a IIIF address>`. Its form sets the policy, the
  host's theme, a look for the result to carry and the frame's size, and takes what to
  ask `clover_preview_layout`, as JSON: the
  server as built answers, and the app is sent its answer, as a host sends it. With
  `&policy=closed&can=links,downloads,context,server` the frame may load from nowhere
  and the host passes the app's reads to the server as built, so what shows is what
  the server read.
- `packages/clover/mcp/plugin/` is a Claude plugin's manifest and icon, which start the
  package's command under the server's title. It is not part of the package.
- For a host that takes one command, as MCP Inspector does,
  `packages/clover/mcp/examples/local-server/bin/run.sh` starts the example server in a
  login shell.

## License

MIT, as [`LICENSE`](https://github.com/nulib-ds/clover/blob/main/packages/clover/LICENSE)
has it. The app carries [Clover](https://github.com/nulib-ds/clover), the
[MCP Apps SDK](https://github.com/modelcontextprotocol/ext-apps),
[SystemJS](https://github.com/systemjs/systemjs), [Zod](https://github.com/colinhacks/zod)
and, for the Map component and streaming media,
[MapLibre GL JS](https://github.com/maplibre/maplibre-gl-js) and
[hls.js](https://github.com/video-dev/hls.js). To show a PDF it asks its server for
[PDF.js](https://github.com/mozilla/pdf.js), which the package carries. The server for
coding agents carries
the [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk), Zod
and [OpenTelemetry's API](https://github.com/open-telemetry/opentelemetry-js).

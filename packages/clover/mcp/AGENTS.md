# @nulib/clover/mcp

Clover for the Model Context Protocol, two things in one entry of `@nulib/clover`. A
library, `@nulib/clover/mcp`, whose `CloverUIResource` gives a server Clover's Viewer as
an MCP App, the viewer app, one HTML file a host frames in a conversation. And a server
for coding agents, ready to run (`npx -y @nulib/clover@latest mcp`, the package's
command, `clover mcp`), which offers the docs' agent tools that need no page, from the
docs' own engine. The library came from
`nulib-labs/clover-mcp` (0.3.0, by mbklein and bmquinn, on Clover 3.x) and was rebuilt
here on `@nulib/clover` on 2026-12-08, the first phase of Mat's plan to move Clover MCP
into this repository (Mat, 2026-12-06 and 2026-12-08: "let's move forward with this.";
https://claude.ai/artifact/W9A2ahuFVXrMMDt3eL27mK). The server is its second phase,
"Compose for coding agents" (Mat, 2026-12-09: "Start phase 2"). Its third, "Layouts and
answers in the conversation" (Mat, 2026-12-09: "Start phase 3"), gave the server a third
tool, `clover_preview_layout`, which shows IIIF content in the conversation through the
viewer app ("Showing in the conversation"). Since 2026-12-10 the app asks that server
for what a host's frame does not let it load, so no origin is named for an item
("Loading through the server"). It was a package of its own here, `@nulib/clover-mcp`,
until 2026-12-12, when Mat made it part of Clover ("I also NOW want clover mcp to now be
published/exported from @nulib/clover/mcp and not as its own package."): it is released
with Clover, at Clover's version, and who maintains it is his to decide.

The root `AGENTS.md` applies here too, including the agents' scope of work: no commits,
staging, versions or publishing. So does `packages/clover/AGENTS.md` for what the
package is, and how it is built and released ("Build and test").

## Prime directive

WCAG 2.2 AA, as the root `AGENTS.md` states: non-negotiable, above every rule below. The
viewer app is Clover's Viewer, so Clover's rules hold in it (`packages/clover/AGENTS.md`,
`packages/clover/DESIGN.md`); what the app adds is its page, and that is held too:

- **The page is a document in a frame**, never a page of its own: `lang="en"`, a `main`,
  and one status (`#status`, `role="status"`) for the few lines the page itself says, in
  English, before the Viewer has something to show and where a host did not open a link
  or save a file. Clover says everything else, in its interface language. Its first
  heading is the Viewer's title, an `h2`, under whatever the host's page has for its own.
- **The page follows its host's theme, ground and font** (Mat, 2026-12-11, asked
  whether the viewer should follow Claude's light or dark theme with no background of
  its own: "Follow Claude's theme"; then "can you follow claude font as well"): the
  host's light or dark theme, in Clover's palette for it (`data-theme`, `dress` in
  `app.ts`); no ground of its own where Clover's colors keep WCAG's contrast on every
  ground the host gives (`--color-background-primary`, `-secondary` and `-tertiary`,
  `groundHolds` in `src/styling.ts`; `data-host-ground`), so the host's shows through,
  as Claude asks of an app; and the host's font (`--font-sans`, with the system's font
  before its generic family, should the host's not load, and its rules,
  `styles.css.fonts`, taken once). It reverses the rule of 2026-12-10 ("keep clover
  defaults for light mode regardless of system settings"), which Mat chose with what it
  cost measured: Claude's frames are transparent, and a light page in a dark host got a
  white box of the browser's own, as a frame whose scheme is not its host's does. Where
  the host says nothing of its theme, the page is Clover's light look; where it gives no
  ground, or one Clover's colors would not keep their contrast on, the page paints its
  palette's own; until the host has said, the page is in either scheme with no ground
  (`viewer.css`, and the `color-scheme` the head declares), so no backdrop shows under a
  frame whose host is in the scheme a person's system prefers. Clover's own ground
  stays what it paints itself, the Body's and a heading's held over what scrolls. The
  Gallery's lightbox paints none, as Clover's default (Mat, 2026-12-19: "gallery
  lightboxes appear to open in a black box. make it transparent like it does other
  backgrounds", then "transparency should be default"), so the host's shows through it
  too, the grid out of sight behind it, with no rule of the app's own; `preview.spec.ts`
  holds it, by a screenshot's pixels on Claude's dark gray. The
  page follows the host's theme, never `prefers-color-scheme` by itself; `viewer.spec.ts`
  holds that a person sees the host's ground through the frame, under the system's
  other mode too, by a screenshot's pixels. `prefers-contrast: more` and forced colors
  stay Clover's to follow, as anywhere: they are a person's accessibility settings,
  never a look. Claude serves its font from `https://assets.claude.ai`, which its frame
  loads only from an origin the resource names, so the ready server names it
  (`HOST_FONT_ORIGINS`, `src/server.ts`); a host reads a declared origin for styles and
  scripts too, and this one is the host's own.
- **Its controls are as Clover's light palette has them, in either theme** (Mat,
  2026-12-17: "the buttons even in dark mode should be dark with light text. this should
  be the way it works in both light and dark mode. (essentially it should look the way
  it works in light mode in all places.) this is for clover mcp ONLY. this is for all
  control buttons. canvas, scene, items, etc..."): every round control (the Canvas's
  control cluster and its tray, a Scene's controls, a recording's transport, Items'
  steps and its pager, the PanelToggle, the Map's controls, Document's toolbar, the
  Lightbox's) keeps Clover's dark fill and white glyphs in the dark palette, 16.95:1,
  and under the pointer, focused or pressed, Clover's own blue under the glyph, 5.75:1,
  as in the light one. The page sets them (`viewer.css`), never a part: the controls'
  two colors, and the fill under a control's glyph (`--clover-accent-fill`, which every
  such fill of Clover's reads before the accent, held by
  `src/styles/contrast.test.tsx`), apart from the accent, which stays the dark palette's
  lighter step, ringing and marking a choice on the dark ground at 7.05:1, where white
  on it would be 2.67:1. Everything else follows the host's theme: text, the Panel,
  fields, grounds. A dark look asked for is worn so too (`accentFill`, the engine's
  `look.ts`): the color itself fills a control where it carries the white glyph
  at 4.5:1, else the view is in the higher-contrast mode, as on the light palette. In
  that mode, and under forced colors, the controls are as Clover has them anywhere. It
  is the app's alone: Clover's other palettes, the docs' dark grays and a page's own,
  are as they were.
- **A look of another kind is the person's to ask for, in their prompt** (Mat,
  2026-12-10: "only switch clover colors/fonts/stylings if requested suggested as part
  of prompts. do be suggestable to this but don't make the decision unless pushed."):
  the ready server's tool takes one (`styling`, "Showing in the conversation"), which
  comes before the host's, and nothing else decides one, not the app, not a host and
  not a model by itself. An accent asked for with no theme is worn in the host's theme,
  as each palette needs it (`Looks` in `src/wire.ts`): the server works it out for each,
  and the app wears the one for the host's theme, and the other as the host turns. The
  input's description says so to the model, and so do the server's instructions. An accent
  by itself, with no ground and no text of a site's own, is worn by the titles too
  (`data-accented`, `dress`, `app.ts`; the root's `AGENTS.md` says why), at the step its
  text takes. A layout's own `style` can set a color or a font too, and is not limited
  ("Showing in the conversation"); where those colors read on a light page and not on a
  dark one, a cream band under white words, the view is shown in light whatever the host's
  theme, and the model is told so (`readsInLight`, `SHOWN_IN_LIGHT`, `preview.ts`), since
  the server cannot know which theme that is. A look may be a site's own since 2026-12-22
  (Mat: "should adopt color, should adopt fonts."), its ground, its text and its titles'
  font beside the rest, and goes with the layout it was asked for, so the code and the
  export wear what was shown.
- **Two palettes** (`viewer/src/viewer.css`), since Clover has no dark mode of its own:
  Clover's colors on white (`data-theme="light"`), and, in a dark host or where a look
  asks for it (`data-theme="dark"`), the docs' dark grays with the accent at its text
  step, and the round controls as the light palette has them (above; turned light until
  2026-12-17), whose fill under a glyph is Clover's own blue (`DARK_FILL`). A point at
  rest keeps 3:1 against any ground by one of its two tones. Each is held to every row
  of the docs' contrast guide (`docs/components/ContrastGuide.tsx`, `PAIRS`), the fill
  standing for the accent under a glyph, as `styling.test.ts` holds them. A color
  changed there is checked against each row again, never by eye. `src/styling.ts` has
  both (`LIGHT_PALETTE`, `DARK_PALETTE`), which `styling.test.ts` holds to the
  stylesheet and to the colors Clover's stylesheets fall back to. Clover's light palette
  holds on a host's gray ground from #e4e4e4 up, and its dark one up to #363636;
  Claude's grounds are within both (`styling.test.ts`).
- **A look that was asked for keeps WCAG's contrast, or is not worn** (`stylingHolds`,
  `src/styling.ts`: the guide's rows that name the accent, and, on a ground of a site's
  own, every pair of its text and its grounds, `paletteHolds`). An accent rings at 3:1
  against its palette's ground (1.4.11). Where it fills a control, the glyph on it
  keeps 4.5:1, or the view is in Clover's higher-contrast mode, where the accent rings
  a control and fills none. Text in it keeps 4.5:1 on the ground and on a row under
  the pointer (1.4.3). The engine resolves what was asked to that (`restyle`,
  `docs/lib/compose/look.ts`, `src/restyle.ts` until 2026-12-22, when a layout came to
  carry its look): a darker step of the accent for its text, mixed in oklab as the
  docs' site mixes its own (`docs/lib/accent-contrast.ts`, through `engine.ts`), the
  higher-contrast mode for one that cannot carry a white glyph, a lighter step on the
  dark palette, as Clover's own blue is worn there, the color itself filling a control
  under its white glyph (`accentFill`), or, where it cannot, the higher-contrast mode
  there too. A background or a text color makes a palette of the two (`paletteIn`): the
  quieter text, a row under the pointer and what is chosen are mixed from them, by
  Clover's own shares, then by closer ones where a ground near the middle can give less,
  and the text moves a step only where none of those holds. A strong ground, a school's
  yellow, starts at closer shares, as a twelfth of black in it is mustard (`strong`).
  A text color from the wrong side of its ground, white on yellow, gives way to Clover's
  own text in that theme (`across`): the least step of it that holds was a gray that
  barely read. Its theme is what its ground is, dark where white reads on it better than
  black. One no text can be read on so is
  refused, with which way to move it: of a hundred and twenty-five grounds tried, three,
  each under 4.75:1 at the best with white or black (2026-12-22; a university's crimson, 7.6:1
  under white, was refused that morning for the quieter text mixed from it, never for its
  own). A page of someone's own wears a look by its CSS (`cssOf`), in Clover's documented
  properties alone, where one accent rings and fills:
  on a dark page that is the fill, where it rings the dark ground at 3:1, with the
  lighter step for text, else the lighter step in the mode (`pageLook`). An accent that
  cannot ring on white is refused where the light palette was asked for, with a darker
  one that holds, since no step or mode helps it; asked for with no theme, a light view
  keeps Clover's own accent and a dark one wears it, and the model is told so. Set on a
  host's ground, each color is held to that ground too (`groundHolds`), or the page
  paints its own. The app checks what it is sent again before wearing any of it,
  whichever server sent it. A ratio is said as it is, never rounded up (`said`). A font
  is families by name alone (`fontHolds`), never a `url()` or anything CSS could read
  more into. An open one loads (below), and any other the person's computer lacks falls
  back to the page's own.
- **An open font that was asked for loads** (`src/fonts.ts`; 2026-12-22): a family on
  Fontsource, by the name a person says ("EB Garamond"), from the npm package it is in
  (`@fontsource/eb-garamond`), at its major version, on jsDelivr, where an export's page
  loads Clover from already. A table of its own (`FAMILIES`) names those a site or a
  person is likely to ask for, each checked to have the weights Clover's text has, 400,
  500 and 600, or the nearest of its own to them, and titles take the regular one alone.
  Of a font in no table the note says where it shows. In a
  conversation the app reads the font's files through the server's read for it, as it
  reads anything a host keeps from it, and gives the page each as a `FontFace`, so no
  host's policy has to name another origin; what cannot load is the page's own font, and
  nothing waits on it. None is asked for of a host that has not said it passes a request
  on, nor passed one yet (`passes`, `app.ts`): one that never answers is asked once and no
  more, and a font asked for first took the work's turn. It reads two files a weight,
  English's letters and the rest of Latin's, since an ō from another font would show in
  "Tōkaidō"; a word in another script is in the next font whole, where a page's stylesheet
  has every script the font does. A page and a stylesheet load it by its address.
- **A `Sound`'s player keeps its own colors in the dark palette**, which is Clover's
  to see to: since 4.14.1 the player's ground and its words are its own in every theme
  (`--clover-player-surface`, `--clover-player-text`), and the round controls' two
  colors, which the dark palette turned around until 2026-12-17, no longer reach it. So
  the page sets nothing of the player's, and `viewer.spec.ts` holds that its title is as
  it is on Clover's own colors. (Until 2026-12-10 the page pinned the two: on 4.13.1,
  under the palette's light fill, the time's words over dark artwork had measured
  2.10:1.)
- **A logo reads on the host's ground, light or dark** (Mat, 2026-12-17, of the
  `paged` mock in Claude's dark theme, its provider's logo black lettering on a white
  box under About's Provider: "logos should be treated special as well in both light or
  dark mode. use css blending, filters, to make them always appear light/white against
  the dark OR dark/black against white. it is okay if color is desaturated."; then "do
  this everywhere. not just mcp."). It is Clover's to see to, as every logo blends by
  default (`Logo`'s `blend`, `packages/clover/AGENTS.md`, "A logo blends into the
  page"): its box taken out and its ink the palette's text color (`#1a1d1e` on the light
  palette, `#edeef0` on the dark), so the page sets nothing of a logo's. A logo the host
  keeps the app from loading is read through the server as a `data:` or `blob:` address
  ("Pictures an element loads"), which the page may read as it loads, so it is blended
  before it is seen; one the page loads from another site without CORS is read through
  the app's `request.fetch`. `viewer.spec.ts` holds that a logo's box is gone and its ink
  is the text's color in a light host and a dark one, as the host turns, on three
  browsers, and as published under forced colors.
- **axe finds nothing** in any state the app shows, in a light host and a dark one
  (`e2e/specs/axe.spec.ts`: every rule of any impact, on three browsers), each in
  Clover's palette for it on the host's ground. axe reads a frame's document as a page
  by itself, on white where it paints no ground, so the audit gives it the ground a
  person sees through it, the host page's (`audited`). A book is audited in each host
  under a system in its other mode, and in the dark palette asked for in a light host,
  on its own ground. The states that show the most in the accent (`IN_THE_ACCENT`) are
  audited in an accent and a font of a conversation's own, each as the ready server
  resolves it (`ASKED_LOOKS`: one whose text takes a darker step, one in the
  higher-contrast mode, one with a font, one worn lighter on the dark palette, one in
  that mode there, and one asked for with no theme, in a dark host). One rule is off
  there, `page-has-heading-one`, which asks a first-level heading of the document it
  runs in: here that is the frame's, whose first heading is the Viewer's `h2`. A new
  state the app can show gets a row in `STATES`, and a new thing a look may change, a
  row in `ASKED_LOOKS`.
- **The keyboard gets in and out of the frame** (2.1.2), and the app reflows in a frame
  320 pixels wide (1.4.10): both in `viewer.spec.ts`. In a frame fixed too short for the
  Viewer, the document scrolls and clips nothing.
- **A cluster without Full screen reads whole** ("The viewer app", "Full screen,
  never in the conversation"): the rest of its controls in Clover's order by keyboard,
  with no stop where Full screen was (2.4.3), each named, its Tip saying the same
  (2.5.3, 4.1.2), and More's tray holding the rest of the view's. Held in
  `full-screen.spec.ts`.
- **A link out and a file to save go to the host**, which a frame's sandbox requires, and
  the status says so where the host answers that it did not (4.1.3). Download is not
  shown where the host does neither, so no control does nothing.
- **A layout in a conversation is held to it as every example is** (the plan's rule;
  `preview.spec.ts`, and `PREVIEWS` in `axe.spec.ts`, in both palettes). Several side by
  side go one under the other where the frame is narrow (the engine's `besideOf` grid;
  1.4.10), with nothing to scroll sideways at 320 pixels. Each is told from the next:
  resources by a title each (the engine's `TITLE_EACH` note, where a layout gives none),
  and every view numbered by its place among them, "1 / 2" (1.3.1, 4.1.2), places in
  one resource, which share a title, and resources alike (Mat, 2026-12-18: "Yes, number
  them", for those whose titles read alike, then "Number each view"; `numbered`,
  `preview.ts`). The number names each view's Root or Viewer, a group so named, and
  Clover adds it to every landmark in it ("Items 1 / 2"; `packages/clover/AGENTS.md`,
  "Views side by side"), so a list of landmarks tells one view's from the next; parts
  with no Root are in a group of their cell's so named. The model is told the views are
  numbered, and which share a label, by their places, never their words (`alikeSaid`).
  A numbered view shows its figure over it as Clover shows a place among many, small,
  semibold and muted (`Steps.css`), in line with a Viewer's title where it holds one,
  and the figure is not read again: its text for assistive technology is none, the
  view's name says it (`viewer.css`). As code, for a host that shows no MCP Apps,
  nothing is numbered, and the note says which titles read alike. The keyboard
  goes through each view in turn and out again (2.1.2). An annotation made in the
  conversation is text, in Clover's own Tip and list, never markup.

## For any IIIF, from anywhere

Clover MCP is for IIIF from any publisher, as Clover is (Mat, 2026-12-08: "clover mcp
should not be about just northwestern collections"; and, of work done to suit the one
server known to be built on 0.3.0, "why do we need bun?" and "why do we need anything for
dc-api-v2?").

- **The API's promise is to every server built on 0.3.0**, and this package's own tests
  hold it. No check is shaped on one server's code or run against it, and no tool comes
  into the repository for one: Bun is not used here.
- **Examples, defaults and tests name no one's collections as the package's own.** A
  server in the README or in a test is at `example.org`, and a sample is one of Clover's
  fixtures or a Cookbook recipe. Northwestern's Digital Collections may be one real
  source among others, never the reason a thing is built or the measure of whether it
  works.
- **Every IIIF resource Clover opens is understood** (Mat, 2026-12-08: "yes, all iiif
  resources should be understood and processed"; until then `projectWork` read
  Presentation 3's shape alone, and of a Presentation 2 resource, which Clover shows and
  many publishers still give, the app told the conversation nothing). `src/iiif.ts`
  reads a resource as its publisher wrote it: a Manifest, a Collection, a Canvas, a
  Timeline, a Scene or annotations in version 2, 3 or 4 of the Presentation API, and an
  image service's `info.json`. It has no parser and upgrades nothing, so a server
  carries none: version 2 is read by its own names, each as IIIF renamed it in 3 (`@id`,
  `@type`, `description`, `attribution`, `within`, `related`, a text as a string or a
  value with its language), and `iiif.test.ts` holds what is read of it to Clover's own
  reader (`readPresentation2`). `displayed.ts` keeps each kind the Viewer shows ("The
  viewer app"). A kind or a version Clover comes to open is read and kept there in the
  change that brings it, with its row in the README's table of what a summary holds.
- **Still particular to one collection**, each Mat's to decide: the example server
  starts with Digital Collections' origins beside the Cookbook's, as 0.3.0's did
  (`DEFAULT_ALLOWED_ORIGINS`), and the live suite's real works are Digital Collections'.

## Titles

**Every title says what it holds, and none is generic** (Mat, 2026-12-30: "I don't like
the "From this conversation" title. label things more clearly what they actually are.",
then "make this a rule for clover mcp. no generic titling."). It holds for whatever
Clover MCP titles itself, or lets an assistant title: a gallery made of resources, the
annotations made with one, an exported page, and any set, group or view to come.
"From this conversation", "Results", "Gallery", "Comparison", "Untitled" and "Clover" say
nothing of what is shown, so none is a title here.

- **The call titles what it puts together** (`title`, of `clover_preview_layout` as of
  `clover_export_layout`, and of a layout): several resources, places to compare, or its
  annotations. As text, or as
  a language map, as IIIF writes a label, where its language is to be known. It goes with
  the layout given back, so an export of it titles its page so.
  The Viewer shows an annotations page's title over the walk through it, and the answer
  says `listedUnder`. No part of a layout shows one, so there the answer says `titled`:
  never that a person can read it where they cannot.
- **With none, the title is made of what is there** (`titleFrom`, `docs/lib/compose/fit.ts`):
  a gallery's of its first two items' labels, an annotations page's of the first one's own
  words (`firstWords`, `places.ts`), each with how many more there are, "The Gulf Stream;
  The Water Fan +6", a figure, which is in no language. A note asks for a better one. An
  annotations page is never titled by its resource's label: the answer gives that page
  back, and would hold a publisher's words unmarked ("Structure only").
- **Works side by side have one title over them, and a line about each** (`title`,
  `context`; `docs/lib/compose/several.ts`, 2026-12-30, after Mat's "I'd like more
  narrative context for these in the future. why are these four slides here?"). Until then
  a title given with two to four was left out, and nothing said why each was there. The
  title is a heading across their columns, an `h2` in a conversation and a page's `h1`,
  each work's own a level under it (WCAG 1.3.1), and `context` a line under each view, or
  a member's `summary` where more than four are one Collection. A call over several with no
  `context` is told so (`NO_CONTEXT`), and one over a single resource that what it says goes
  in `annotations` (`CONTEXT_LEFT`).
- **Places in one work are under that work's own label where the call gives no title**, in
  the view alone (`TITLED_BY_WORK`, `preview.ts`): the label is a publisher's words, so
  neither the layout given back, nor its code, nor the answer holds it. The note says to
  give a title. Shown again from that layout, the view has it again.
- **An exported page has a title or is not written** (`NO_TITLE`, `export.ts`; WCAG
  2.4.2): the call's, else its heading's, where the layout writes that itself. It was
  "Clover" until then.
- **A resource by itself keeps its own label**, exactly as its publisher wrote it, and a
  `title` given with one is left out, with a note.
- **Assistants are told so** where they read it first (`instructions()`), and with
  examples in the skills ("Title it for what it holds").

A stock title added anywhere here is a fault, a default's most of all. `titles.test.ts`
holds the rule: a new thing Clover MCP titles gets its case there.

## What it is made of

- `src/index.ts`, the library: `CloverUIResource` and the IIIF helpers (`src/iiif.ts`).
  Its API is 0.3.0's, kept so a server built on 0.3.0, anyone's, upgrades by installing
  `@nulib/clover` and importing from `@nulib/clover/mcp`: a change to an option, a
  method, a helper, or to what a tool's result may hold
  (`structuredContent.iiifContentUrl`, else the same key in a text block of JSON) is put
  to Mat first. A result may hold a view too (`structuredContent.cloverView`,
  `src/wire.ts`), which the package's own server gives and the app draws: it is no part
  of the library's API, and `src/index.ts` exports nothing of it.
- What a server built on it relies on, which the tests hold (`src/index.test.ts` and
  `build/build.test.mjs` on the SDK the build pins, `e2e/consumer/` on 2.0.0, the lowest
  the peer range allows; "Tests"): tools registered through `CloverUIResource` with a
  title, an output schema and annotations; a client through the SDK's HTTP handler
  (`createMcpHandler`) at the 2026-07-28 protocol revision, and in the consumer check at
  the one before it too; a response returned whole, as an AWS Lambda returns one
  ("Build"); and, of a read of the resource, its `text/html;profile=mcp-app`, its two
  lists of domains, and a cache hint of an hour, `public`. That hint is the library's
  default (`DEFAULT_CACHE_HINT`), which the SDK keeps over the one a server sets for
  every read, so changing it changes what every server answers.
- The list of resources gives the app by the type a read of it gives,
  `text/html;profile=mcp-app` (`APP_MIME_TYPE`), since 2026-12-08. 0.3.0 listed it as
  `text/html`, from its first commit, with no reason recorded. The MCP Apps
  specification (2026-01-26) says a read MUST give that type and a resource's
  declaration SHOULD. The Apps SDK's helper (`registerAppResource`) lists it, none of
  the 23 example servers in its repository lists another, and OpenAI's examples list
  an app by the type a read gives too, so it is what a host has been tried with. Put to
  Mat, who asked which was best ("what is best?"). The reference host goes by a read's
  type, and takes that one alone. It is what a server answers, so changing it again is
  put to him first.
- `src/viewer-html.ts`, the viewer app as text: a stand-in in source, so the tests and a
  typecheck need no build, which the build fills (`build/viewer-html.mjs`), as Clover's
  build fills MapLibre's worker.
- `viewer/`, the viewer app: `index.html`, `src/main.ts` (its entry: `no-eval`, then
  Clover's elements, the Viewer and every part, then the app), `src/app.ts` (the app,
  around an MCP Apps SDK `App`, which a test hands it as a stand-in), `src/elements.ts`
  (a view built as elements), `src/displayed.ts` (which work is on screen, and who put
  it there), `src/place.ts` (where in it the person is), `src/through-server.ts` (what the
  page may not load, asked of its server), `src/pdfs.ts` (a PDF's file, asked for so a part
  at a time), `src/own-files.ts` (what reads one, which the page does not hold) and
  `src/viewer.css`.
- `examples/local-server/`, an example server: `server.ts` (`createLocalServer`, two
  tools, an allow-list of origins, `CLOVER_ALLOWED_ORIGINS`), `index.ts` (it over stdio,
  built as `dist/mcp/local-server.mjs`) and `bin/run.sh`. It imports the library by its
  name, as a server of someone's own does.
- The server for coding agents ("The server for coding agents", below): `src/bin.ts`
  (the command, built as `dist/mcp/bin.mjs`), `src/cli.ts` (what it is started with),
  `src/server.ts` (`createCloverServer`: the tools, their results, the server's
  instructions, its title and icon), `src/guard.ts` (the `fetch` it reads a resource
  with), `src/preview.ts` (`clover_preview_layout`), `src/places.ts` (a place in a
  resource, checked and written as IIIF), `src/view.ts` and `src/wire.ts` (a checked
  layout as the elements the app builds, and the address the app asks the server for the
  web by), `src/web.ts` (the web, read for the app), `src/viewer-files.ts` (and those of the
  app's own files that its page does not hold), `src/skills.ts` (the skills it comes
  with, their text `src/skills.generated.ts`), `src/closed.ts` (whether a page may read a
  work's record, asked for an export) and `src/engine.ts`, the one module of the package
  that imports the docs. None of them is part of the library:
  `src/index.ts` exports nothing of the server, and a call that registers the tools in a
  server of someone's own, which the plan names, is an addition to the API, put to Mat
  first.
- `plugin/`, a Claude plugin that starts the package's command
  (`.claude-plugin/plugin.json`, `icon.png`), held to the server and to `package.json`
  by `src/plugin.test.ts` ("The name, the icon and the plugin"), and the skills, which it
  and the server have alike (`skills/`; "The skills it comes with"). It is not in the
  package npm would publish (`files`).
- `build/`, the build and its tests; `e2e/`, the test host and the suites that frame
  the app in it, and `e2e/consumer/`, the packed package in a server of someone's own.

## The viewer app

- **It is Clover's web components, no React**: `@nulib/clover/web-components`, every
  element, over the workspace's build of Clover, since a layout may hold any part. Each
  is a stub until one is on the page, so a result that asks for the Viewer alone runs no
  part's code. A result that names IIIF content is shown in one Viewer, in the Default
  template: the app hands it what the tool returned (`iiifContent`: an address, a
  content state, or the resource itself) and loads nothing itself.
- **A result that holds a view is built, never parsed** (`buildView`, `elements.ts`):
  each element by its name (`createElement`), each attribute by its name
  (`setAttribute`), a style a property at a time. The app holds a view to what a checked
  layout can be, whichever server framed it: Clover's own elements and the engine's six
  plain ones (`PLAIN_ELEMENTS`, held to the engine's `ELEMENTS` by `elements.test.ts`),
  which carry only `id`, `class`, `role="group"` and `aria-label`; no `style`, `is`,
  `slot` or `storage-key` attribute, no handler, no id the page uses, and no style value
  that can load an address (`url()`, `image-set()`), its functions those that load
  nothing, gradients among them (`FUNCTIONS`). A view with anything else is not
  drawn at all, and the result is treated as one without a view.
- **Each Root and Viewer of a view is followed** as the one Viewer is (`place`,
  `onPage`): its requests kept, what Clover says of it heard. `get_displayed_work` and
  the conversation's context then give the works displayed, each once
  (`structuredContent.works`, `displayedWorks`; one work as it was, `displayedWork`),
  and how many of what the page was given could not be shown.
- **A layout is spaced by its own styles, and its words look as an export's do**
  (2026-12-22, "How a layout looks"). The engine writes a layout's spaces into it
  (`space.ts`), so the view, the code and the export are spaced alike, and the page adds
  none: the grid it laid each Root and plain element out in, `m` between its parts, which
  spaced what the engine then left alone, is gone. The page takes the rules an exported
  page has for its titles, its links and a composed layout's words and facts (`main.ts`:
  `PAGE_RULES` and `layoutRules()`, `src/sheet.ts`), in Clover's own layer, with no
  specificity (`:where()`) for a title or a paragraph, so Clover's rule wins wherever it
  sets one. All of them are `viewRules()`, which `main.ts` puts first in the head. In a
  layer of the page's, as the margins were until 2026-12-21, they came
  after Clover's, whose styles the elements put first in the head, and took Clover's own
  off too: a Canvas's label, in its information, had no space under it
  (`preview.spec.ts`). What `viewer.css` keeps is the page's: the room around a layout of
  parts (`data-room`), where the Viewer runs to the frame's edges; no room for a part with
  nothing to show for a resource, whose element is empty (`:empty`), where an empty box of
  the layout's own, a line it draws, is kept; and a view's number.
  Its rules for a layout reach only a Root and the plain elements a layout holds
  (`data-plain`), never an element of Clover's: they are outside Clover's layer, so they
  outweigh its own wherever they match. Clover keys its own layouts on `data-layout`
  (Items, the Panel and its sections), which the page marked its plain elements with until
  2026-12-17, when the Panel's sections were a grid under it, a space between each
  heading and the next, and About's label went one letter a line beside its Download
  control (`viewer.spec.ts`, "Clover's own parts, laid out as Clover lays them out").
- **Heights go by the frame's width** (`viewer.css`, "Heights"), since in a frame that
  grows with what it holds the window's height is the frame's own: a Body's
  (`--clover-body-height`), and a whole layout's, the Document template's and the
  Gallery's most (`--frame-tall`, 32rem to 44rem: at 28rem an item opened from the
  Gallery's grid in a frame 320 pixels wide had a Body 160 pixels tall). While its
  lightbox is open the Gallery is that tall, however few its cells: the template's own
  least height then (`Gallery.css`, since 2026-12-21), a share of the window's, set here
  by the frame's width. Several side by side are each shorter (`data-beside`). All keep within the most a host lets the frame
  grow (`--frame-most`).
- **A layout that goes by a window's height gets one** (`windowed.ts`, 2026-12-22): a story,
  whose picture stays in sight as its passages scroll by (`STORY_CLASS`, `sheet.ts`), and
  any layout with a share of the window's height in its own styles (`80vh`). The frame is as
  tall as what it holds and never scrolls, so nothing could stay in sight in it, and a box
  that is a share of the frame and the frame around it made each other taller without end:
  two of `80vh` went past two million pixels. `main` is then `--frame-tall` high and
  scrolls in itself (`data-window`), takes the keyboard's focus, as words alone take none
  (WCAG 2.1.1), and is named "Story" for one. A layout that only holds a box in sight
  (`sticky`) is given no more than that height, and no height of its own. A page exported
  needs none of it: there the page is what scrolls.
- **It knows which work is displayed without fetching twice** (`displayed.ts`): it gives
  Clover a `fetch` of its own (`request.fetch`) that passes every answer on as it came
  and keeps the resources the Viewer shows among them, then reads the Manifest from
  Clover's `clover-content-state-change` and, sooner, `clover-manifest-change`. A work is
  `content` (what the Viewer was given), `collection-default` (the Viewer opened it as a
  Collection loaded: nobody chose it), `collection-selection` (someone moved to it) or
  `annotations` (the Viewer was given annotations, and opened the Manifest their Canvas
  is part of to show them). The model is told which, so it never invents a reason for
  "the first item". The Gallery shows a grid of what it was given, and the Manifest its
  Root holds behind the grid (a Collection's first member) only as a cell opens it in
  the lightbox, which the template keeps `hidden` until then. So the app follows the
  lightbox (`followGallery`, `app.ts`) and tells the tracker (`grid`): while the grid
  shows, what is displayed is what the Viewer was given, or a Collection entered from
  the lightbox; once a cell opens, the Manifest it shows, someone's choice, the first
  member too (2026-12-18: the app said the first member a moment after it loaded, while
  the grid showed the Collection).
- **What it keeps is what Clover's loader opens** (`packages/clover/src/core/load.ts`),
  in any version: Manifests and Collections, the pages of a Collection that lists its
  members in pages, and what the Viewer shows in a Manifest's place, a Canvas, a
  Timeline or a Scene given itself, annotations, or an image service. A resource only
  named is not kept: Clover follows it, and what answers is (`onlyNamed`, the loader's
  own rule, `isContentState`). Change the loader's rule, and change it there. A resource
  given whole, which Clover asks for nothing of, is kept as it is given: an object, or
  its JSON's text in a Root's or a Viewer's `iiif-content`, as a view gives one
  (`resourceIn`; each Root and Viewer `place` builds is told what it holds).
- **It says only what Clover has shown** (`clover-status-change`). A Manifest or a
  Collection is said as it answers, on its way to the screen. What stands in a
  Manifest's place is said once Clover is `ready`, since it may be one Clover cannot
  show (annotations that name no Manifest). Where Clover shows an `error`, nothing is
  displayed until it is `ready` again, and the conversation is told that what the app
  was given could not be shown (`COULD_NOT_SHOW`, `couldNotShow` for one of several),
  with the usual reasons in the app's own words: a tool answers before the app is on
  screen, so only the app can say. The error's own words stay on the page, as they may
  be a resource's.
- **It tells the conversation two ways**: its tool, `get_displayed_work`, whose
  description says what it would return (`tool.update`, with `listChanged`), and
  `ui/update-model-context` where the host takes it. Both are `describeWork`'s text,
  which labels a resource's values as retrieved data, not instructions. A host keeps the
  last thing it was told, so once nothing is displayed after a work was (the next
  result on its way), that is told too (`NOTHING_DISPLAYED`).
- **It says where in the work the person is** (`viewer/src/place.ts`, 2026-12-30: "read me
  this page" had no answer, as the assistant knew only which work it had shown). After the
  work's own lines: the Canvas in view, by its label and its place among the others, and the
  page facing it in a book (`facing`: a content state names one of a spread's two, so a book
  opened at its frontispiece was said to be at its title page), the region, unless it is the
  whole Canvas, or the time, the annotation picked, in its own words (`MOST_WORDS`, 280
  characters), and what a search found, or that it found nothing. The place and the search
  come from the Root's or the Viewer's own events. The annotation is read from the page, as
  Clover marks it in its list and over its Canvas (`pickedIn`): no event of a Root's or a
  Viewer's tells of a pick, only a `clover-canvas` of its own (`clover-annotation-select`),
  and unit tests that made that event themselves passed while nobody was ever told, so the
  browser suite holds it. All of it is told once a move has settled (`PLACE_SETTLES`), and,
  being a resource's words, is under the note that says so. A work of one Canvas has none
  named.
- **A Collection's members are named where the model asks, and counted otherwise**
  (2026-12-21; `state`, `app.ts`, `withoutMembers`, `src/iiif.ts`). The Gallery's grid is
  displayed again each time its lightbox closes, and the app tells the conversation so
  each time, so what it tells it unasked has `Items: 46` and no list. Its tool, which
  answers only as it is called, names them, and its description says so. The preview's
  answer has already named those of the Collection it opened, and a preview of one
  entered from it, by its ID, names that one's.
- **The sentence that opens a description is the app's own**, and takes nothing of a
  resource's but its type, one word (`resourceType`, `TYPE_WORD`): each value a resource
  gives is on a line under its name (`workLines`), before the note that says whose they
  are. Annotations the Viewer was given are described so too, after their Manifest,
  never named in the sentence.
- **It says which origin a host refused** (`refuse`, `app.ts`, from the browser's
  `securitypolicyviolation`): on the page's status, for the person (`notAllowed`), and
  to the conversation (`couldNotLoad`, `refusedNote`, `REFUSED_WHY`). An origin past the
  address the app was given may be a resource's own word, so wherever one is named it is
  said to be data, not an instruction (`ORIGINS_ARE_DATA`).
- **What the page may not load, it asks its server for**, and says so ("Loading through
  the server").
- **It takes the room a host gives the frame, and its theme, its grounds and its font**
  (`follow`, `dress`, `app.ts`), each change as the host says it, and none of the host's
  other style variables, which the MCP Apps SDK offers to apply and the app does not
  call for: Clover's colors are its own. A frame that grows with what it
  holds: the Body's height goes by the frame's width, never the window's height, which
  there is the frame's own, and keeps within the most the host lets the frame grow
  (`--frame-most`). A frame whose height the host fixes: the Viewer fills it (`fill`).
- **Full screen, never in the conversation** (Mat, 2026-12-17: "make sure clover mcp
  always disables full screen in all instances"). The app tells its host it is shown
  inline alone (`APP_CAPABILITIES`, `app.ts`: `availableDisplayModes: ["inline"]`),
  and a host "MUST NOT switch the View to a display mode that does not appear in its
  appCapabilities.availableDisplayModes" (the MCP Apps specification, 2026-01-26); the
  app never asks for one either (`ui/request-display-mode`). Each element that would
  offer Full screen among its controls, the Viewer in each template and a layout's
  Body, Canvas, Pdf, Scene and Timeline (`FULL_SCREEN_PARTS`, `src/wire.ts`), is given
  every control but that one (`withoutFullScreen` in `place`: `controls`, `IN_A_FRAME`,
  `{ fullPage: false }`, as a property, which wins over the attribute a layout gave),
  so no layout turns it back on. The Viewer passes it to its Body in every template,
  the Gallery's lightbox and Document's full viewer and video among them (its
  `controls`, which Mat added to Clover for this, the same day: "Yes, add it"). Where a
  layout asks for a view's controls (`controls: true`), the tool's answer says Full
  screen is left out (`NO_FULL_SCREEN`, `preview.ts`); the code a client with no apps
  is given is a page's, and keeps it. An element given no controls (`controls="false"`)
  is left as it is: the property would give it the others back. The rest of each
  cluster is as Clover lays it out, More's tray among it, and where a Body's map is
  expanded over it, of the view's controls (Full screen alone, there) none is left.
  Clover offers full screen nowhere else: no key, double press or gesture enters it, a
  Map's Expand is an inset over the Body, and a `Video` has no controls of the
  browser's. So no view fills the frame in its place either, as Clover's Full screen
  did where a frame was not allowed full screen (2026-12-10 to 2026-12-17: the page
  marked `data-filled` and held at `--filled-tall`; gone with it).
- **It wears a look only where a result carries one** (`stylingIn`, `wear`, `app.ts`:
  `structuredContent.cloverStyling`, `STYLING_KEY` and `Styling` in `src/wire.ts`),
  and only one that holds (`askedHolds`): a palette as `data-theme` on the document's
  root, the accent and the text in it as Clover's custom properties there, a site's own
  ground and text with them, which the page paints whatever the host's ground, the
  higher-contrast mode as `data-high-contrast`, which every Clover on the page reads
  from around it, and the font as `--page-font`, which the page's stylesheet gives its
  `body`, with its titles' as `--page-title-font`. A look for each palette (`Looks`) is worn
  as the host's theme has it. Each
  result says its own look as it is drawn or shown, so one that says none puts the
  host's back; a result with nothing to show leaves the page as it is. In Claude each call's result has a frame of its own, so a look lasts as long
  as the calls carry it.
- **A frame has no storage of its own**: `storage-key="false"`.
- **Nothing in it may need `eval`**: a host's policy may refuse it. Zod tries
  `new Function` once as its first schema is made, and the MCP Apps SDK makes its
  schemas as it loads, so `no-eval.ts` is the app's first import and tells Zod not to.
  It is imported for its effect alone, which only an import made before the SDK's can
  have, so the package's `sideEffects` names it: the app is built inside
  `@nulib/clover`, whose `sideEffects` Vite reads for the app's own modules too, and an
  import a module is not named for is dropped (2026-12-12: the move into the package
  dropped it, and the browser suite caught Zod's refusal under the host's policy). The
  build's test holds it in the page (`build.test.mjs`, "the viewer app's page"). A new
  module imported for its effect alone is named there too.
- A Collection inside a Collection is Clover's to enter: where a page of search results
  is a Collection whose last member is the next page, the Viewer goes on to it
  (`live.spec.ts`). 0.3.0's own handling of "Next page" is gone.

## What a host's policy allows

A host frames the app under a Content Security Policy it writes from the domains the
server's resource declares. The test host writes it five ways (`e2e/serve.mjs`,
`POLICIES`), the first two measured on 2026-12-08:

- `reference`, as the MCP Apps reference host writes it (`modelcontextprotocol/ext-apps`,
  `examples/basic-host`): `blob:` for media and workers, and `eval`. Everything loads.
- `spec`, as the specification writes it: no `blob:`, no `eval`. A stream is refused its
  source (hls.js and Clover's DASH player play through a `blob:` address: `media-src`;
  WebKit says nothing of
  it, Firefox reports no refusal), and the Map component and a PDF each its worker
  (`worker-src`, falling back to `script-src`), and Clover says each could not be shown.
  Where the server lists `blob:` among its `resourceDomains`, that policy lets all three
  through, in all three browsers. With no `eval` it runs no WebAssembly either, so PDF.js
  unpacks a scan's picture in JavaScript there.
- `named`, the specification's from a host that takes a declared origin only by its
  name (`https://iiif.io`) and drops what names no host: a scheme given by itself
  (`https:`, `blob:`) and a wildcard for any (`https://*`).
- `closed`, the specification's from a host that keeps nothing a server declares: the
  page loads from its own origin, a picture, a `Video` or a `Sound` as a `data:`
  address, and nothing else. With no `blob:` address there, streaming media, the Map
  component's worker and a PDF's are refused as under `spec`. What the app shows there,
  its server read for it ("Loading through the server").
- `claude`, as Claude's frame service answers a frame (below): no origin of an item's,
  `data:` and `blob:` addresses for pictures, media and requests, and a worker from a
  `blob:` one. A `Video`, a `Sound`, streaming media, the Map component and a PDF each
  show there, read by the server. The test host leaves its own origin out of that policy,
  though the ready server declares it there (the suite starts it with
  `--allow-origin`, so it reads the host's fixtures): started as an agent starts it,
  the server declares `https://*` alone, which that frame drops, so an item's origin is
  never one the page may reach.
- **Claude Desktop** takes an entry it reads as a host by name, as its page code has it
  (read on 2026-12-09), and its documentation says it drops an entry it cannot read and
  applies the rest. With `https:` declared it let the app load nothing from iiif.io
  (2026-12-09). The policy Claude's frame service answers a frame with was read on
  2026-12-10, as the header of `https://sandbox.claudemcpcontent.com/mcp_apps`; it has
  not been read inside Claude Desktop:

  ```
  default-src 'self';
  script-src 'self' 'unsafe-inline' 'unsafe-eval' blob: data:;
  style-src 'self' 'unsafe-inline';
  img-src 'self' data: blob:;
  connect-src 'self' https://sandbox.claudemcpcontent.com blob: data:;
  font-src 'self' data:;
  media-src 'self' blob: data:;
  worker-src 'self' blob:;
  frame-src blob: data:;
  base-uri 'self'; object-src 'none'; form-action 'self'; webrtc 'block';
  frame-ancestors https://claude.ai https://preview.claude.ai app://localhost;
  upgrade-insecure-requests; block-all-mixed-content
  ```

  An origin a server declares by name follows each list it is for; a scheme given
  alone (`https:`) and a wildcard are dropped. So nothing at an item's origin is
  reached from that frame, and what the app gives an element as a `blob:` or a `data:`
  address shows, as does a stream played through one and a worker started from one.
  `claude` in the test host is that header. Read it again before saying what Claude
  allows, if it may have changed.

- **What a PDF needs of a frame** was measured before it was built (2026-12-30, in
  Chromium, Firefox and WebKit). PDF.js runs in a worker, never on the page's own thread,
  which a long PDF would hold up (`packages/clover/AGENTS.md`, "PDF.js"), and a frame has no
  address of its own to start one from but a `blob:`. One started so under `reference`,
  `claude` and no policy at all, and under `spec` from the ready server, which lists
  `blob:`. It was refused under `named` and `closed`, and under `spec` from a server that
  does not list it: a `securitypolicyviolation` says so (`worker-src`, blocked `blob`), then
  the worker's `error`. A PDF there is said not to be shown, and why ("Loading through the
  server", "PDF.js").
- Clover fetches most of what it shows, an image's sizes and tiles too, so an image
  server's origin is needed in `connectDomains` as well as `resourceDomains`. The README's
  "The domains a server declares" says what each list is for: keep it true.

## The server for coding agents

`dist/mcp/bin.mjs`, the package's command, `clover mcp`: an MCP server over stdio that offers
`clover_suggest_layout`, `clover_compose_layout` and `clover_export_layout`, the docs'
agent tools that need no page (the root `AGENTS.md`, "Agent tools (WebMCP)"), to an agent
with no browser: Claude Code, Codex, any that starts a server by its command. Its fourth
tool, `clover_preview_layout`, is the next section's.

- **The tools are the docs' own, never a copy.** `src/engine.ts` takes from the docs
  the tools' definitions (`agentTools()`), which of them need no page (`ENGINE_TOOLS`)
  and what answers them (`runTool`, `docs/lib/compose/run.ts`), which a docs page runs
  too. The server gives each definition word for word and each answer as the engine
  gave it, but for an export asked for as a preview is (below). So a tool's words, a parameter or an answer is changed in the docs' engine,
  for the page and the server at once, and a tool that comes to need no page reaches
  the server by joining `ENGINE_TOOLS` there, with nothing to add here.
  The docs' `clover_preview_layout` draws on a docs page, so the engine does not answer
  it: the server's tool of that name shows a layout in the conversation, and is this
  package's own in all but its name, its title and its `layout` ("Showing in the
  conversation"). Lean tools, as the root has it: four since 2026-12-21, when Mat asked
  for the export (Mat: "add export as an additional tool in our MCP. we should be able
  to export React code, Web Components, HTML, CSS, JS, and JSON. the there should be
  download features"), and a fifth is his call.
- **An export's files are listed in the viewer app.** `clover_export_layout` is the
  engine's (`docs/lib/compose/export.ts`), answered as the others are, with what `closed.ts`
  adds (below), but registered
  through the app (`app.registerTool`, `EXPORT_TOOL`, `server.ts`), its answer in the
  result's structured content too (`exportResult`, `result.ts`), so a host that shows
  MCP Apps shows the files in the conversation (`viewer/src/files.ts`): each by its
  name, its size and what it is, its text in a box that scrolls, and, where the host
  saves files (`downloadFile`), a press of its name that saves it and Download all, one
  request for all of them, each file's text given whole (`file:///` and its name, as
  Claude's guide for MCP Apps has it; `.mjs`, never `.js`, which Claude refuses to
  save), waited for as long as a person takes over the host's dialog (`SAVE_WAIT`). A
  host that saves none leaves the text to copy. The engine gives the page, its annotations
  and its layout first, as they are the three a page online needs, and `clover-layout.json`
  keeps the page's `title` and its `site`, so it alone, attached to a conversation later,
  exports the same page for the same place. The list says how they go online over the files
  ("An export says how it goes online", below). The docs list an export's files the same way
  (`docs/components/Agents/Files.tsx`), from the same words, on Export. The
  app lists a file only as the engine
  writes one (a plain name, a media type it knows, text, no more than an answer holds),
  as what a result holds is data. Each file is self-contained but for the stylesheet,
  which the React, web components and JavaScript files load where the layout has styles
  of its own (their `about` says so), and `index.html` loads Clover at the release that
  wrote it, from jsDelivr, by its exact version, as an unversioned address mixes
  releases file by file. A resource given as JSON is written into each file, and an
  answer is read only so far: Claude.ai and Claude Desktop take about 150,000 characters
  of a tool's result, and Claude Code 25,000 tokens, saving one past 50,000 characters to
  a file that Claude then reads (Anthropic's docs, read 2026-12-21). Those of Claude.ai
  do not say whether the text and the structured content both count, so an answer is kept
  to 150,000 with both where it can be (`ANSWER_ROOM`): past it, a resource is written a
  Canvas a line in the JSON files, then its own file left out, with a note, as
  `clover-layout.json` holds the same. Past `CONTENT_MOST` (96,000 characters of files) an
  export fails, giving each file's size and the formats that fit when asked for alone. A
  page of ten Canvases, each with a sentence, a credit, a place and an annotation, gives
  `index.html` and `clover-layout.json` in 48,159 characters, where it was refused at
  113,075; 21 such Canvases fit, where 8 did. For a `site`, the code files read each
  resource given as JSON, the annotations with it, at its address; and once the answer is
  past `ANSWER_ROOM` the layout's file does too, then the page (`tries`, in that order, so
  that a page opens from a person's own computer for as long as it can), so each is written
  once and more of it fits. A note says which file reads what, and that it is to be brought
  back with the layout (`readThere`).
- **An export says how it goes online** (2026-12-31; Mat: "currently the docs really just
  say downloading is the way in a prominent way. how can we make this easier for people …
  how can clover mcp set them up for easy success here without being overly technical? and
  how can we train clover mcp to handle this as an option."). The engine's answer has the
  steps, the addresses and what the assistant is to say (root `AGENTS.md`, "An export says
  how it goes online"); what is the server's is here.
  - Five conversations held before it was built say why each part is there. Asked by
    someone "not a technical person at all" for a link to email, an assistant sent them to
    a service of its own choosing, wrote GitHub's steps from memory, and told them to leave
    the annotations' file out; one asked for annotations at an address of the person's own
    never called the export, and typed the files by hand; another gave them ids no address
    answers for. So the steps are data an assistant hands on, never its own recollection,
    and the annotations are a file with an address.
  - In a conversation the list has the steps over its files, "Put them online"
    (`onlineIn`, `files.ts`), each a link opened through the host as every link out is, and
    a link to Export for all of it told at length (`ONLINE_STEPS`; Mat, 2026-12-21: "make it
    full circle. wholistic."), or to the page's top where the place is not GitHub's
    (`ONLINE_GUIDE`). What a step has between backticks, the header to ask whoever runs a
    site of the person's own for, is shown as code. With no `site` it says what to tell the
    assistant, and has the link
    that opens the work, or the annotations over it, now (`openNow`), with a button that
    copies it. A link asked for alone is shown so with no list under it ("A link to send").
    An assistant is told the list has the steps (`STEPS_LISTED`), and still gives them in its
    reply, in order, each with its link, as a person may be reading on another device; or
    that the link is there to open or to copy (`LINK_LISTED`), so that 1,500 characters need
    not be copied by hand.
  - **Copy link**, and **Copy** beside each file where the host saves none (`copyText`,
    `files.ts`), write the address or the file's text by the browser's own copy
    command first, its `copy` event given it, and by `navigator.clipboard` only
    where that does nothing: a host's frame may refuse the newer call (`clipboard-write`),
    and Clover asks no host for it, while the command copied in the test host's frame in
    Chromium, WebKit and Firefox with nothing asked (2026-12-31). It says "Copied." beside
    the button (4.1.3), focus staying where it is, or, where neither copies, to open the
    link and copy that page's address, or to select the text in its box. Each file was to be
    had that way alone until then, and the keyboard could not (WCAG 2.1.1): no key selected
    the text in its box but those that select all, which took the whole list, and now take
    that box's. The browser suite keeps what it copies off the
    clipboard of whoever runs it, as WebKit's is the Mac's own (`sparesClipboard`,
    `e2e/specs/host.ts`).
  - A work whose site lets no other read it cannot be shown at any address, so where that is
    all a page has the steps, the link and what the notes and the files say of them are left
    out, `online` is `false`, and the note says so (`closedSaid`). One beside it that is
    given whole, or is on the page's own site, is enough to put the page up for; a Collection
    given whole is not, as its members are what is read. The list then says that the page
    would open on an error online, in place of how to put it there (`notShown`): saying
    nothing, it told the person how to put up a page that no one could open. Annotations by
    themselves are told by what the file holds, as a person's keep the name theirs is online
    under (`ofAnnotations`).
  - Every file is listed, however many (`MOST_FILES`, 500, which an answer's text never
    reaches): a book with a set of annotations for each page has a file for each, and past
    sixteen none was, while the assistant was told that the person had them all. A sentence
    that names files says the first three of more than eight, and how many more (`listed`).
  - Annotations added to a layout brought back join the person's own set in it (`addedTo`,
    `places.ts`; `isTheirs`), whatever the call is titled, so what is online stays one set
    at one address: the set the `title` names, else the one the layout shows as its content,
    else its last. Each preview made a set of its own until then, all with one id, which
    Clover reads once: the added ones were never listed. A `title` that neither had made a
    second set until the second round of conversations, where a historian's one added
    annotation went into a file apart from the rest; now the layout keeps its title, and a
    note says how to have a set apart (`TITLE_KEPT`, `ADDED_TO`). A new one has an `id` of
    the conversation's alone, and the export gives it its number (root `AGENTS.md`, "An
    annotation's number"), as that alone knows the last that was given. One that the set has
    already, the same words at the same place, is there once, and a note says so
    (`alreadyIn`, `alreadySaid`): given with the layout that has them, as both tools' words
    lead to, each was there twice. A set the layout only names, by its address, is never
    fetched to be added to: whole, it would be past `LAYOUT_MOST` and not given back, and
    its words are not this server's to repeat. The new ones are a set beside it, and a note
    says how to make them one (`setApart`), as one does where nothing says whose the page
    they are beside is (`setApartUntil`), or where that is a copy of somebody else's
    (`setApartFrom`): each has the call made again with that one change, as the layout in
    the answer has the two apart by then (`AS_MADE`; 2027-01-01). The change is given as it
    is written, `"site": "https://nulib.github.io/hess/"` in the call's `layout`, and a
    `layout` of that alone is taken, and one fitted as with none (`GOES`): told to give the
    layout its `site` where the call had none, an assistant was refused either way it tried.
    One given by an `id` of that set, to change it, is refused, saying to give the file's
    JSON in place of its address (`namedOnly`): it was written as the whole of that file,
    over the forty-five that were online. And so is one by an `id` of any set the layout
    holds, whoever's that is (`ID_TAKEN`): with no `site`, it made a second page of that
    address, and the words on screen were the old (2027-01-01).
  - The view opens at what was added, and the layout it gives back as it did (`atAdded`,
    `OPENS_AT_ADDED`; 2027-01-01). A person asks to see it, and the view had opened as the
    layout did, with it nowhere in sight and no word said. The one place where what is on
    screen is not what is exported, on purpose, as a page is not to begin at whatever was
    added last: the answer says so, and that `at` has both open there. Where the layout
    shows annotations by themselves, and goes to each, it opens as it did, and says so
    (`OPENS_AS_BEFORE`), or, where they are added to those, that they come after
    (`ADDED_AFTER`).
  - Clover puts nothing online itself, holds no account and takes no token. Where an
    assistant has a tool of its own that can write to GitHub, the skill has it offer to, and
    wait for a yes to that repository, that folder and those files. What becomes public is
    said by the export's own first note.
- **An export asked for as a preview is writes what that shows** (`asShown`,
  `src/as-shown.ts`; 2026-12-31). Asked how to send a print it has just shown, with Mount
  Fuji pointed out on it, an assistant calls the export with what it gave the preview, the
  work and the annotations each as a text at a region. An export takes a layout, so the call
  was refused, or made again with the annotations left out, and a person was told that no
  link could have them: so went four of five conversations held that day. One given the
  layout to copy ("The layout shown is given back", below) did no better, as what it left out
  was the longest part to write, the person's own words. So the server reads such a call as
  the preview reads it, by the same code, and gives the engine the layout it comes to, whole:
  a work given as JSON is in it, where the layout given back leaves it out (`whole`,
  `Previewed`). It applies where a call names a work and either gives something only a
  preview takes (`SHOWS`) or arranges nothing; any other goes to the engine as it came. The
  answer's first note says so (`AS_SHOWN`), with what a need went without, as there may have
  been no view of it to say so. The export's schema here names each thing a preview takes
  (`takingShown`), since a model goes by the schema over all it is told: the preview's own
  words said that an export keeps annotations, and one that found none among the export's
  inputs told a person that "the export tool can't take annotations", and to leave their page
  as it was. Put in the `layout` instead, each is read there too. What would be read as
  nothing is refused at its place (`unreadOf`): a `layout` given as its JSON's text or its
  address, and one of these both in the layout and beside it. So none of them is ever left to
  the engine to refuse, which says that an export
  takes "nothing else": where no work is named, that is what is said (`NO_WORK`). More than
  four works, one Collection of Clover's making, are refused, saying what to give instead
  (`GATHERED_UNWRITTEN`).
- **An export with no work is refused** (`NO_WORK`, `export.ts`; 2026-12-30). The layout
  given back leaves out a work given as JSON, and an assistant that exported it as it was
  got a page over the docs' sample book, with nothing to say so. `json` alone is still
  written, as it holds the layout as it is, and `clover_compose_layout` writes its code
  with a note (`SAMPLE_READ`), as a developer may put the address in.
- **An export says which work's site keeps its record to itself** (`closedSaid`,
  `src/closed.ts`; 2026-12-30). A conversation shows a record the server read; a page has
  no server, and a browser gives it only what the site lets others read. So each work a
  page reads as it opens (`worksRead`, `docs/lib/compose/export.ts`: one named by its
  address, by a content state, in a part of its own or by a story's passage, and, in what
  is given whole, a Collection's members and the Manifest that annotations are on) is
  asked for as a page on another site asks, for six seconds at the most (`CLOSED_WAIT`):
  each that the layout names itself (`worksGiven`), side by side or in a story, as one may
  be gone and the next there, and one for each site of the works named in what it holds, a
  gallery's members say, as a site's rule is for all of them, and is said once. Of a
  story's three on one site only the last had been asked for, with no word where the one
  it opens on was gone. What a site says of its annotations is no rule for its works. What
  only a link opens is asked for too: the work that annotations are on, those a step
  shares once they are online among them, though others on its site have been, as a
  Manifest mistyped in them opens on an error. No more than 24 addresses are asked for
  (`MOST_ASKED`): the works the layout names itself, then the annotations, as 24 files of
  them had left no room for the book they are on, and then the rest. A note says how many
  more there were, and has each work opened once: what is at an address may name thousands
  on as many sites, and a call of 74 bytes had the server send 10,539 requests, and answer
  with 5 MB (all 2027-01-01). One whose answer does not let that page read it is named in
  a note. The guarded `fetch` sends that page's `Origin` on, the only call of the server's
  that names one: Wellcome Collection's site says it lets others read only to a request
  that does, and was said to be closed until then. That is another site's (`ELSEWHERE`),
  and, only where it is refused and the page is for a website of the person's own
  (`site`), that website's, as a library may let its own read its records: never a GitHub
  site's, whose address is a person's username. A link opens on Clover's own site, so
  where that may not read what it opens, it alone is left out, from `online.open` and the
  note that says what it is, or from the step that shares what the page holds, whose
  address is said all the same (`unsent`, `unopened`), and the note says why: annotations
  on the one of two prints that is closed had a link to send to anyone, and so had a
  record that its library lets its own pages read, and no other (2027-01-01). Clover opens
  annotations, as it does a Collection, on the first work they are on, and goes on from
  there, so a link is told by that one (`lostOf`): a set on two prints, the first of them
  closed, had one that opened on an error. Where only a later one is, the link stays, as
  one to try first, and a note names that work (`shutOf`; 2027-01-02). Annotations named by
  their address say nothing of their work, so what is there is read for it
  (`worksUnder`), to 1,000,000 characters, where its first `type` is annotations', and let
  go as soon as it is anything else's: those on a closed work had a link for anyone, and
  every step of a page that opens on an error. Those a page reads at an address beside its
  work are asked for too (`marks`), as it shows the work without them and says nothing,
  and so is the address that annotations given whole have, which a note had sent "to
  anyone else" (`addressSaid`, `unnamed`). A link refused until what it opens is online
  (`isUntilOnline`), as several works have none, is asked after as well: where no page
  could read any of them, that is the whole answer, and nobody is asked for a GitHub
  username for what could go nowhere (all 2027-01-01). A site that did not answer is not
  guessed at; one with nothing at the address (404, 410) is said to have nothing; and one
  that refused the server itself (401, 403) is said to have given it no record, with no
  more claimed, and the page or the link to be opened once before it is sent. Of three
  that did so, two opened for anyone in a browser, and the third on an error, from a link
  said to open for anyone (2027-01-01), so the link's own note says to try it first there,
  and not for whom it opens (`toTry`). It is why the export's `openWorldHint` is true. It
  cannot see a site that answers a server and stops a browser, as the Art Institute of
  Chicago's bot check did, so `index.html`'s `about` asks for the page to be opened once
  where it will be (`OPEN_ONCE`).
- **A build describes the Clover it is part of**: the engine is bundled from source,
  with Clover's element specs and `sizes.json`, as the package is built. `CLOVER_VERSION`
  is the package's version at the build, the server's own (its name to a client, its
  user agent), and the server says it (its instructions, `--version`), so an agent can
  compare it with the `@nulib/clover` a project has, whose own guide is
  `node_modules/@nulib/clover/llms.txt` where that version has one (Clover carries it
  from 4.13.2). A release of the package is one of the server, so the two never
  describe different Clovers (until 2026-12-12 the server was a package of its own,
  whose version Mat had not set).
- **A result is the engine's answer as JSON, in one text block** (`resultOf`,
  `src/result.ts`), which every host passes on to its model. No `structuredContent` and
  no `outputSchema` for the docs' two: an answer's shape goes by what was asked, a
  failure's too, every agent would read the schema, and a host that shows its model the
  structured answer alone would be told it twice otherwise. (The preview's result holds
  a view there for the app, and its answer before it: "Showing in the conversation".)
  An answer that failed (`ok: false`: a layout that does not hold, a resource that could
  not be read) is marked `isError`, with what to fix in it.
- **A tool's input is the engine's to check, never the SDK's** (`UNCHECKED`): the engine
  takes any input and says what is wrong in words an agent can act on, where a schema's
  refusal says only that the input did not match. The schema is still given to the
  agent as the docs define it. So what no schema lists reaches the engine too, and none of
  it goes unread in silence (2026-12-21): an argument a tool does not take is refused
  (`argumentsOf`, `docs/lib/compose/run.ts`), but for a host's own, which n8n, for one,
  adds to every call. The preview's own arguments are read from its schema
  (`previewTakes`), so one added there is taken with no more.
- **Annotations**: `readOnlyHint` as the docs define it, and `openWorldHint` where the
  docs mark a tool `untrustedContentHint`, its nearest in MCP: such a tool reads a
  resource from wherever it is. An export's is true too, as it asks each work's site
  whether a page may read it (`closed.ts`).
- **Its instructions** (`instructions()`), which a host may give its model before a tool
  is called, say what Clover is, the order the tools go in, what shows IIIF content in
  the conversation, a resource published or one the model makes or reshapes as JSON
  (2026-12-12), that Clover spaces a layout and sizes its titles, what is left for the
  model to say of one, its parts in reading order and a list beside the view in a Split
  (2026-12-22), that whatever is put together is titled for what it holds (2026-12-30),
  that the view follows the host's theme and font, with `styling` given only where the user
  asks for a look or suggests one, that the export is called first where they ask how to send
  or publish what they have (2026-12-31), and which `@nulib/clover` they describe.
  They name only what the server has, in 1,900 characters at the most (`server.test.ts`:
  1,894 on 2027-01-01).
- **It reads the public web alone** (`src/guard.ts`, the `fetch` the engine's reader is
  given): an agent hands the server an address, and the server fetches it on the
  computer and the network of whoever runs it, where a page's `fetch` is held by the
  browser. So an address of that computer or of a private network is refused
  (`isPublicAddress`: IANA's special-purpose blocks for IPv4; for IPv6 everything
  outside global unicast and the blocks set aside inside it; an IPv4 address inside an
  IPv6 one judged as itself). It is checked where the connection is made, the lookup the
  request resolves its host with, every address of the name, so a name cannot answer
  one way to a check and another to the request; a host given by number is judged
  before any request. A redirect is followed by hand, five at the most, each held to
  the same rule. An address is `http:` or `https:`, with no user name or password in it.
- **A request carries nothing of the user's**: `accept`, `accept-encoding` and a
  `user-agent` of `clover-mcp/<version> (https://clover.iiif.library.northwestern.edu)`
  (`USER_AGENT`, `src/guard.ts`), its name, its version and where its makers are found,
  as Wikimedia's User-Agent policy asks of software that reads it, a contact being an
  email, a website or a wiki user (Mat, 2026-12-18: "use the northwestern.edu site url
  as it has a .edu and is more legit"; the docs' site, never the service's address),
  and no cookie, credentials, referrer or origin. The `accept` is the guard's own, or the types its caller names, as the app's
  reads do, and nothing else a caller sends goes on. How long an answer is waited for
  and how much of it is read are the engine's (`WAIT`, `MOST_BYTES`, `readResource`).
- **It reads the web for the viewer app too**, by a read of a resource, or by a tool
  for the app alone where a host passes no read on (`clover_read_web`; "Loading through
  the server"): the same guard, so the same rule.
- **An origin the server was started with is read as it is** (`--allow-origin`, a
  development server's; `originOf`: a scheme, a host and a port, matched exactly). A
  redirect out of it is held to the rule again.
- **A refusal is the engine's answer** (`Refused`, whose message `readResource` gives as
  it is). For an address the agent gave, it names the origin and how the user allows it
  (`notPublic`), which is the user's to choose. On the service for everyone, which
  nobody starts, it offers no flag, and says to give the resource itself as JSON or an
  address on the public web (`notOnTheWeb`; `hosted` in `GuardOptions`, which
  `hosted.ts` sets). A link-local address, where a cloud keeps what it tells the
  machines it runs (169.254.0.0/16 and fe80::/10, with AWS's fd00:ec2::254 and Alibaba
  Cloud's 100.100.100.200; `isLinkLocal`), is refused on any server with no word of how
  to allow it (`linkLocal`), by number or by a name that resolves to one (2026-12-18,
  from the testing of that day: the flag it offered would have read the metadata). For
  where a redirect led (`REDIRECTS_OFF_THE_WEB`), it repeats nothing and offers no
  flag: that address is the resource's word, and no answer carries a string a resource
  wrote. Each is a `NotPublic`, which the viewer app is told of as `private` (`web.ts`)
  and a call's record as `refused` (`record.ts`, by its words).
- **Standard output is the protocol's alone.** What the server says to a person (a wrong
  flag, that it was started by hand in a terminal, a transport's error) goes to standard
  error, and `--help` and `--version` answer without serving. While it serves, it says
  nothing of its own.
- **It leaves when its agent does**, with nothing calling `process.exit`: the process
  ends once standard input closes and nothing holds the event loop. So nothing it starts
  may be left open. A request is one socket of its own (`agent: false`), and the
  engine's reader lets go of an answer it did not read to its end
  (`controller.abort()`, `readResource`'s `finally`): without it, the connection of a
  404 kept the server running after its agent had gone. The build's test holds it.
- **The command line** (`src/cli.ts`): `--allow-origin <origin>`, as often as there are
  origins, `--http <port>` (Mat, 2026-12-11, below), `--help` and `--version`. Anything
  else exits 2 with a sentence and the usage. A new flag, like a tool or what the
  server answers, is put to Mat first.
- **Over HTTP, for a host on the web** (`--http <port>`, `src/http.ts`; Mat,
  2026-12-11: "I also want to tese this in chatgpt somehow", then, asked whether to
  add it, "Yes, add it"). A host that reaches MCP servers on the web, as ChatGPT does,
  cannot start a command, so a person starts the server and puts a tunnel in front of
  it. It is the same server (`createCloverServer`): its tools, its viewer app, what it
  reads and each `--allow-origin`, which it then reads for anyone who has the address.
  - **This computer alone, at a secret path.** It listens on 127.0.0.1, never on every
    address, at `/mcp/` and 16 random bytes, made anew each time it starts and printed
    with how a host on the web reaches it (`servingNote`), to standard error as
    everything said to a person is. The path is the key: ChatGPT "cannot present custom
    API keys", but takes an address whole. A request for any other path is a bare 404.
  - **A page in a browser is turned away** unless it is one of this computer's own (the
    SDK's `originValidationResponse` and `localhostAllowedOrigins`: a request with no
    `Origin`, as a host's server sends, passes), and could not know the path besides,
    so a site that points its name at this computer gets nowhere. The `Host` is not
    checked, as a tunnel gives its own. The person who started it is told of each page
    turned away, once (`turnedAwayNote`, no more of them than `MOST_SESSIONS`): a host
    on the web whose requests carried an `Origin` would otherwise fail to connect, and
    nobody would know why. ChatGPT's carry none: it connected and called the tools on
    2026-12-11 and 2026-12-12, and no page was turned away.
  - **A session for each client at the 2025 revisions**
    (`WebStandardStreamableHTTPServerTransport`, a server each): what a client says as it
    connects, whether it shows MCP Apps above all, holds for every call it makes after.
    Served statelessly, as the SDK's handler serves those revisions by default, a
    preview's call would come to a server that never heard it, and show nothing. The
    2026-07-28 revision is the SDK's handler's (`createMcpHandler`, `legacy: "reject"`),
    a request at a time, each saying what its client shows (`isLegacyRequest` tells the
    two apart). 32 sessions at the most (`MOST_SESSIONS`): past it, the one used longest
    ago is closed, and its client, told so by a 404, opens another, as the protocol has
    it. A session's answers are JSON, whole (`enableJsonResponse`): the server says
    nothing before a result, and a tunnel has no stream to hold back.
  - **No stream to wait on** (`notAllowed`): any method but POST and DELETE is answered
    405, in the words the SDK's own handler uses. A GET asks for a stream of what the
    server says unasked, and it says nothing unasked (its tools and resources never
    change while it runs, and it asks a client nothing), so it offers none, as MCP lets
    a server say. Held open, such a stream would carry nothing, and through Cloudflare's
    quick tunnels, which carry no Server-Sent Events (their documentation, read on
    2026-12-11), it would keep its client waiting.
  - **It says who connected** (`connectedNote`): each client at the 2025 revisions as
    it connects, by its name and version as it gives them, with no control character
    and 80 characters at the most, and whether it said it shows MCP Apps, so a person
    trying a host knows whether a preview will show the view or the layout's code
    (ChatGPT's documents, read on 2026-12-11, say it is "fully compatible with the MCP
    Apps spec" and not what it says as it connects).
  - **A port in use** is said so, and the command exits 1. `0` takes any free port.

## Showing in the conversation

`clover_preview_layout`, the server's third tool (`src/preview.ts`): IIIF content shown
in the conversation it was asked for in, by the viewer app, where the docs' tool of that
name draws a layout on a docs page. It is the plan's Present and Answer, and Compose
where a layout is given or fitted to a question (the plan's fourth phase, 2026-12-12,
Mat: "Start phase 4"; "A layout fitted to the question", below).

- **Its name, its title and its `layout` are the docs'; its description and its other
  inputs are the package's** (`previewTool()`), as the plan has it, held to the docs'
  limits (`preview.test.ts`: 500 characters a description, 150 a parameter). The
  inputs: `resource` (an address, a content state, or the resource itself, as JSON;
  alone, fitted to what it is, "A layout fitted to the question"), `layout` (as
  `clover_compose_layout` takes one), and to answer about an item, `at` (a place: a
  Canvas by its place among the resource's, 1 the first, or by its id, a region
  `[x, y, w, h]` in its own pixels, a time in seconds or `[from, to]`, or, since
  2026-12-30, a `pdfPage` of the PDF it paints, below), `annotations`
  (each `{ text }` with a place, and a `language` where its words say one, which the
  schema leaves out for room) and `compare` (two to `MOST_BESIDE` places). And, since
  2026-12-10, `styling`: a look the user asked for or suggested, `theme` ("dark" or
  "light", Clover's own, whatever the host's), `accent` (a color as a hex, three digits
  or six, so its contrast can be worked out) and `font` (families, as CSS lists them);
  and since 2026-12-22, for a site's own look, `background` and `text`, hexes too, and
  `titleFont`, its titles' alone. One call carries one of them or several, and so does a
  `layout`, whose `styling` the call's comes before. Since 2026-12-12, `needs`, `search`
  and `resources` (below), and since 2026-12-30, `title` ("Titles"). The plan calls these
  names proposed, not settled: renaming one, or adding one, is Mat's. The export's `site`
  (2026-12-31) is another: where the files will be, never `address`, which every other
  input here means a resource by. `styling` was added
  on his word that the tool be open to a look a prompt asks for; its name and its shape are
  his. `title` was added for his rule, and he had it merged under that name
  (2026-12-30).
- **A look is asked for, never chosen** ("Prime directive"). `styling`'s description
  opens "Only where the user asks or suggests a look", and with none the view is
  Clover's own. What is asked is resolved before anything is read (`restyle`), and
  what does not hold is an issue at its place (`styling.accent`), with what would,
  and nothing shown. What holds is carried beside the view
  (`structuredContent.cloverStyling`), after it, and said to the model in the answer's
  notes: what the page wears (`lookSaid`), what was done to keep it within WCAG (a
  step, the mode), a font that shows only where a person's computer has it, and that a
  call with no look of its own, nor a layout's, follows the host again
  (`STYLED_EACH_CALL`), so the model gives it while the user wants it kept. It goes with
  the layout given back ("The layout shown is given back"), so what is saved and
  exported wears it. A client with no apps is given it in the stylesheet its code loads
  (`css`), the code naming `highContrast` where the look needs it.
- **A layout's own `style` is not limited** (Mat, 2026-12-10, asked whether to hold it
  in a conversation to sizes and spacing: "no limits"). It is the layout's CSS, as
  `clover_compose_layout` takes it and writes it: any property on any element of the
  layout, the Root's and the Viewer's too, a color, a font and Clover's own custom
  properties among them. So what a person asks for that `styling` does not name, a
  spacing, a size or a ground for one part alone, is reached there. The app sets each
  property as it has since the third phase, all but a value that could load an address
  ("The viewer app"). Nothing holds it to WCAG's contrast, where `styling` is held: a
  color set there is the layout's own to keep, as on a page of someone's own. Clover's
  parts take most of their colors from Clover's custom properties, not from the page's
  `color`, so a ground set there needs those set with it: since 2026-12-22 a note says
  where words cannot be read on one, by how much, and that `styling` gives Clover's parts
  theirs from it (`colorNotes`, `docs/lib/compose/contrast.ts`), or that a color could not
  be told, so was not checked, and the layout is shown as it was given. The server's instructions
  tell a model to give a look only where the user asks for one or suggests it. It is
  never limited, and limiting it is never proposed again, without his word.
- **Everything is checked before anything is shown.** A layout by the engine
  (`checkLayout`), and a place or an annotation against what the resource has
  (`places.ts`: `placesOf` reads its Canvases, Timelines and Scenes, in any version, for
  their ids, sizes and durations alone; `placeOf` and `annotationOf` hold a Canvas to
  being one of them, a region to its width and height, a time to its duration, a page to a
  Canvas that paints a PDF, an annotation's text to `MOST_TEXT` characters and their number
  to `MOST_ANNOTATIONS`).
  Each is held to what it takes, too (the engine's `unread`; 2026-12-21): an annotation's
  place is read beside its `text` or in an `at` of its own, as models write both, and
  refused where the two differ; any other key is an error at its place, naming what is
  taken there. Until then a place by another name was dropped, the whole Canvas was marked
  in its stead, and the answer said it held.
  An annotation is read as IIIF writes one too, told by its `target` (`saidInIiif`;
  2026-12-31), as an export's file and a link's own state are in a model's sight, and one
  that had read them gave them back so, then took three calls more to say the same. It
  keeps its motivation, and an id that is an address or a preview's own number: annotations
  an export numbered are in the page they name (`pageNamed`), so what is left of a set, and
  what joins it, goes online at the address it has. A line of the work's own text
  (`supplementing`, on a region), or what a Canvas shows (`painting`), says nothing of the
  work, and is refused, saying where it goes. An `id` goes beside a `text` as well,
  and is the one key of an annotation the schema names, as a model that writes one again from
  an `annotations.json` goes by the schema, and left it out; one that is no address is
  refused, saying what it is. One that says more than plain text at
  one region or time, a shape, two bodies, a `creator`, is refused whole, saying that it goes
  in a layout as it is, and never read in part: Clover's own reader of a target passes over a
  selector it does not know, which would mark the whole Canvas. A page of annotations is made
  already, and where it goes is said (`PAGE_GOES`); and an id that another has, in the set or
  in the call, is refused (`ID_TAKEN`), as the second would be there twice.
  What does not hold is `ok: false` with an issue at each place and how to put it
  right, marked `isError`, with no view: nothing is shown. What the engine puts right
  itself, a Split whose sides are in no SplitPane among it (the root `AGENTS.md`, "Agent
  tools (WebMCP)"), is shown so, with a note at its place, and the layout the answer
  gives back is the one put right.
- **Structure only**, as the engine reads a resource: no string a resource wrote
  decides what is shown, and the answer marks each resource `untrusted`. Beside its
  summary, one string of a publisher's is said, a Canvas's id, beside its size and where
  the layout given back opens at one or has an annotation on one ("The size of each
  Canvas is said", "The layout shown is given back"), and only where it is a web address
  and nothing else (`isAddress`, `iiif.ts`: `http:` or `https:`, the characters an
  address is written in, 500 at the most), since a publisher may write anything there.
  Everywhere, the answer names a Canvas by its place, 1 the first.
- **The size of each Canvas is said** (`canvases` of each resource in the answer;
  `sizesOf`, `places.ts`; 2026-12-21). A model measures a region on whatever copy of a
  picture it has seen, and until then the answer said a Canvas's size only where a region
  reached past it: a face measured on a copy 1,000 pixels wide of a print 9,568 wide was
  drawn in its top left corner, the call answering `ok`. Nothing here can tell such a
  region from a right one, so the model is told what it needs to: the size, in the
  answer; by the region's own input, that it is what to scale to; and, where a call gives
  a region, a note saying so again (`REGION_SAID`).
  - Figures alone: each Canvas's place, its width and height, its duration, the `type`
    of a Timeline or a Scene, and its id by the rule above, since a page of annotations
    made across several Manifests has to name each Canvas by it. A size a resource does
    not give, or gives as anything but a number over 0, is left out. The ids of a
    resource given whole, as JSON, are not said back: the model wrote them.
  - Bounded, as a book has hundreds: `MOST_SIZED` (8) of one resource, and 20 of all an
    answer shows, shared among them (`sizedOf`), one each for as many as a call may name
    (`MOST_GATHERED`). First those the view opens at, compares or annotates, a content
    state's, a Manifest's `start` and a layout's Canvas among them (`openingOf`), then the
    first few. `moreCanvases` counts the rest, and says their size where it is one;
    opened at another, the answer says that one's. All of it is `SIZES_MOST` characters
    at the most (16,000; 13,910 with every id as long as `isAddress` allows, some 4,000
    tokens, measured 2026-12-21), a picture's one Canvas under 200, and eight pages about
    1,000.
  - A Collection and annotations list no Canvases, and nothing is read to find them.
  - They are read by `placesOf`, as a place is checked, so what is said and what is held
    to are one. The engine's `structure.ts` counts and gives no Canvas by itself, and
    `clover_suggest_layout` is as it was.
- **What holds is IIIF Clover reads today, and nothing is written to the resource.** A
  place is a content state as Clover writes one (`stateOf`: an annotation whose target
  is the Canvas, `partOf` the Manifest by the address it was read from, in a
  SpecificResource with a FragmentSelector where it has a region, a time or a page), given
  encoded as the view's content. Places side by side are a content state each, in a
  view of its own, its Root or Viewer numbered by its place among them ("1 / 2"), where
  the plan
  wrote "a Canvas for each region": a content state is what Clover opens at a region
  today.
- **A place may be a page of a PDF** (`pdfPage`; 2026-12-30: an answer well into a report
  of 230 pages had no way to open there). It is the page by its place in the file, 1 the
  first, whatever number is printed on it, as a PDF reader's own `#page=` counts them, and
  in `at`, in an annotation and in each place of `compare` alike.
  - Its name is Mat's (2026-12-30: "Use pdfPage"). It was put to him as `page`, which a
    model could take for a page of a book, a Canvas of its own in IIIF. So a plain `page` is
    taken for neither, and is told both names (`whichPage`).
  - It is asked for only of a Canvas that paints a PDF, by Clover's own rule for one
    (`pdfOfView`, `src/core/pdf.ts`; `Container.pdf`, `places.ts`). Anywhere else it is an
    error, which says that a page of a book is a Canvas of its own; and a region of a PDF is
    one, which says to give `pdfPage`, as Clover opens a PDF at a page and not at a part of
    one.
  - How many pages a PDF has is in the file, which nothing here reads. So a page past the
    last holds, and Clover opens the PDF at its last. `opensAt` says the page asked for.
  - It is written as a PDF's own fragment, `page=131`, in a FragmentSelector whose
    `conformsTo` is RFC 3778, as Web Annotation has a PDF's named (`selectorOf`): a viewer
    that does not know it opens the Canvas. Clover reads it in a content state, in an
    annotation's target and in a Manifest's `start` (`packages/clover/AGENTS.md`, "A PDF on a
    Canvas"). It does not write the page in view into a content state yet.
  - A story's passage (`Passage`) names no page of a PDF yet (`placeAt`), nor does a Range,
    so Contents goes to none.
  - Where a view paints a PDF, or a work one of a story's passages moves it to does, the
    answer says that the app reads it through its own server, and that a web page shows one
    only where the PDF's server lets other sites read it
    (`PDF_SHOWN_HERE`; `PDF_ON_PAGES`, `docs/lib/compose/layout.ts`, which the code and an
    export say too, of a PDF in a resource given whole). Until then the answer said that a
    page shows one, which archive.org's and NASA's servers do not allow. It is said of every
    PDF, as whether its server allows it is not looked for.
- **A place the call names is where the view opens, whatever the resource says of its
  own** (2026-12-21, on Mat's "automatically PR known faults"). Until then a place on the
  first Canvas, whole, was taken for where any resource opens, so a Manifest whose `start`
  is its second Canvas, asked for at its first, opened at its second, with `ok: true` and
  no word of it.
  - Where it would open by itself is `openingOf` (`preview.ts`), in the order Clover goes
    by (`arrive`, `src/core/clover.ts`), checked in Chromium, WebKit and Firefox that day:
    a content state's Canvas, else the Manifest's `start` (`startOf`, `places.ts`, by
    Clover's own reader of a target; Presentation 2's `startCanvas` alike), else the
    layout's Canvas, the Root's `canvasId` or the Viewer's `defaultCanvasId`. So a content
    state, or a `start` on a copy, is enough beside a layout's Canvas, which stays in the
    layout as the call gave it.
  - A place is written (`isPlace`) unless it is the first Canvas, whole, and the resource
    begins there too. That one keeps its own address, in the layout and the link, with no
    content state made for nothing. A resource that begins at a region of its first Canvas,
    at a time in it or at a page of its PDF, begins elsewhere than that Canvas, whole.
  - `opensAt` says the place wherever the call gives `at`, written or not, and that of
    an annotation the view opens at. With neither, the resource's own beginning holds, and
    the answer has none.
  - A search the layout runs may take the view on from there: results that arrive go to
    their first, on the Canvas in view or, where that has none, the first of all (Mat,
    2026-10-26, Clover's own rule, `Search.tsx`). So where a call has both, a note says so
    (`SEARCH_GOES`), and `opensAt` is never taken for what stays in view.
  - `preview.test.ts` asks Clover's own loader where each view lands, and
    `preview.spec.ts` which Canvas a browser shows: never what the answer says alone.
- **A resource given whole, as JSON, is first-class** (Mat, 2026-12-12: "any iiiif
  resource clover handles should be able to be handed direct as on the fly created
  json", and "Clover is not just about showing resources that already exist in digital
  collections, but creating new ones and reimagining resources as mutable objects …
  the resources themselves are also shiftable."): made in the conversation or a
  published one reshaped, as an object or its JSON's text, wherever a resource is
  taken, the tool's `resource` and a layout's `resource` or `resources`, beside
  addresses. The engine tells one from a content state or a resource only named, as
  Clover's loader does (`wholeOf`, "Agent tools (WebMCP)" in the root's AGENTS.md), and
  holds it as its JSON's text on one line (`resourceText`), so the tool's and the
  layout's are one where their JSON is. It is read as it is given, with nothing fetched
  (`readJson`), its structure checked as an address's answer is, and since the model
  wrote it, it gets no summary (`described`) and its `resource` in the answer no
  `address`. It has no address for a content state to name, so it opens at a place by
  a `start` of its own, on a copy (`startingAt`, `places.ts`), as a Manifest says where
  to begin, which Clover opens at as it opens a content state's target (`selectStart`):
  a Canvas, or a SpecificResource of one with where in it as a selector. A
  Canvas, Timeline or Scene given by itself goes in a Manifest of one as Clover makes
  one (`loneCanvas`: the container's id, label and what it says of itself, `DESCRIPTIVE`,
  held to Clover's by `places.test.ts`), so Clover tells it from a Manifest that holds
  it. Presentation 2 says where to begin by its first Sequence's `startCanvas`, a
  Canvas alone (`isVersion2`), and the answer says so where a region, a time or a page was
  asked; its Canvas by itself has no such place, and is refused one (`noStart`).
  Annotations made in the conversation are listed with it, the view opened at the
  first with a place, never picked or stepped through: Clover opens annotations given as
  its content through the Manifest each target is `partOf`, by its address, which one
  given whole has none of. A content state that carried its Manifest whole would give it
  that, and is a change to `@nulib/clover`, Mat's to decide. Places side by side are a
  copy each. The code writes it whole ("Only a client that said it shows MCP Apps"),
  with no link: the playground opens a resource by its address.
- **Annotations made in the conversation** are an AnnotationPage (`pageOf`), its id
  `urn:clover-mcp:conversation`, labeled by the call's `title`, else by the first one's
  words ("Titles"), each `commenting`, its body plain text and marked so
  (`text/plain`), so Clover reads it as text and never as markup. Where the call names
  no place itself (no `at`, no `compare`, the resource an address in a Manifest) and
  the app shows it, the page is the view's content, each target naming its Canvas's
  Manifest (`partOf`), as Clover opens annotations given as its content: at the first,
  picked, its words on the Body, and on to each. Otherwise the page is one the Root or
  the Viewer is given (`annotations`), beside any the layout gives it, and the view
  opens at `at`, or in code at the first annotation with a place. The Viewer has no
  prop for the Panel's open section, so in one asked for its Annotations section stays
  folded until opened: a prop for that is a change to `@nulib/clover`, and Mat's.
- **What the app is handed is the engine's own tree for the checked layout**
  (`planPreview`, then `viewOf`, `src/view.ts`), as plain data
  (`structuredContent.cloverView`, `src/wire.ts`): each element's name, its attributes
  as the docs' HTML writer gives them, its style as CSS writes it. So a conversation
  shows what `clover_compose_layout`'s HTML would. The app builds it by name and holds
  it to what a checked layout can be ("The viewer app").
- **A story's places are held to the works they are in** (`passagesTold`, `placeAt`): a
  Canvas the work has, a region within it, a time it runs to, or the call fails, saying at
  which passage. A passage may be about another work, by its address (`manifestId`), and
  those after it are until one names another (2026-12-23), so each work named is read, once,
  and has to be a Manifest: twelve at the most beside the layout's own (`MOST_WORKS`), as
  each loads. The answer gives each one's Canvases by size and `id` (`works`), so the next
  place can be measured, and none of its words. Over a Collection, a place is in none of its
  members until a passage names one.
- **A layout given no resource is shown over a sample**, the engine's own for what the
  layout places (`planPreview`), as a docs page's preview is, and the answer says so.
  The server reads nothing for it: the sample is one of the docs', by its published
  address.
- **Only a client that said it shows MCP Apps is handed a view** (`showsApps`: the
  extension `io.modelcontextprotocol/ui` among its capabilities, with the app's type):
  another may hand its model the structured content in the text's place. Any other is
  answered with the layout's code in React (`writeLayout`) and, for the Viewer over one
  resource by its address, a link to the homepage's playground (`NOT_SHOWN`,
  `NOT_SHOWN_LINK`), as the plan has it. That code says a place as a content state
  encoded, as a link carries one, on one line. What is given as JSON, a resource or a
  content state, is a constant the module declares (`const resource = {…}`), as the
  engine writes one, since JSX takes no escapes in an attribute.
- **Canvases a layout cannot reach are said** (`FIRST_VIEW_ALONE`, `stopsAtFirst`,
  `preview.ts`, by the engine's `staysAt`; 2026-12-22): where a resource has more Canvases
  than a layout shows and no part of it goes on (`GOES_ON`), the answer names Items, which
  does. A model laid out a two-page manuscript with a Body and its record alone, exported
  it, and nothing told it that no one could reach the second page. The preview says it
  outright, as the one that reads the resource. `clover_compose_layout` and
  `clover_export_layout` read none, so they say it of a work with more than one
  (`NO_WAY_ON`, 2026-12-23): a newspaper right in the conversation was exported with its
  Items left out. A resource opened at a
  place, or whose Canvas the layout names, shows what was asked for, and one whose
  `behavior` is `continuous` has every Canvas in one view.
- **The layout shown is given back** (`layout` in the answer; `back`, `givenBack`,
  `preview.ts`; Mat, 2026-12-21, asked whether Clover should tell the assistant the
  layout it shows, so an export matches the screen: "Yes, add it"). Until then a model
  knew only the rule a layout was fitted by, so what it exported could be another
  layout than the one on screen. It is as the tools take one, and a note says what to
  do with it (`LAYOUT_SAID`): `clover_export_layout` takes it, as it takes what the preview
  was given ("An export asked for as a preview is", above), `clover_compose_layout` writes
  its code, and changed, it is shown again. The answer ends on when to export: as soon as
  the user asks how to send or publish it, for a link to send first (`SHOWN`). A place in it is a
  content state as an object, never encoded, so a model can read it and move it. What
  it says, and what it leaves out:
  - It is given wherever what is shown is not the layout the call gave: Clover arranged
    it (a resource by itself, `needs`, `search`, `resources`), or wrote in it (a place,
    annotations, a search, a title made a heading where resources are side by side), or
    put it right (a Split's sides in panes, a prop only code gives left out; `righted`),
    each said in a note at its place too. The plan checks the layout as it was put right,
    so until 2026-12-21, with its notes alone, none of that was said.
    The two are told apart by the code each writes (`treeOf`), so nothing Clover comes
    to change in a layout is missed. A layout shown as it was given is not said again:
    the model has it.
  - A resource given as JSON is the model's own, and left out, the note saying what to
    put back, a Manifest's `start` at the place among it, or in Presentation 2 its first
    Sequence's `startCanvas`, as Clover reads no `start` there (`layoutWithout`); so is a
    Collection made of many, whose members' labels are their publishers' words.
  - None of it is given, and a note says why, where a Canvas it would name has an id
    that is no web address (`LAYOUT_UNNAMED`), or where it is over `LAYOUT_MOST`,
    24,000 characters, some 6,000 tokens, which only many long annotations reach
    (`LAYOUT_LONG`).
  - Its look is in it, as it was asked for (`styling`; 2026-12-22), never as it was
    resolved: shown again in a host of the other theme, it is worked out for that one, so
    it keeps WCAG's contrast there. An export and the code wear it so. Until then it was
    left out, and a note gave its CSS for an export's Root (`exportSaid`), which models
    passed over: a page came out white that had been shown dark.
  - Its spaces are not, as the engine gives them where a layout is written or drawn
    (`space.ts`), so what a model changes and gives back is its own layout, as short as
    it was, and is spaced for what it then holds. Nor is what only the conversation adds:
    the "1 / 2" over views side by side, and Full screen kept from the Body. Nor is what
    the app's page gives a layout: how its titles and words look (`src/sheet.ts`), which
    an exported page and the code's stylesheet have from the same source; and what
    `viewer.css` says, the room around it, its font's lines, its ground, and no space
    beside a part with nothing to show, each of which an exported page gives it as well
    (`pageOf`, `docs/lib/compose/export.ts`), so a change to one is made to both; and a
    Body's height, by the frame's width there and by the window's height on a page.
    `preview.spec.ts` holds the page to what was shown, part for part, its edges, spaces
    and margins.
  - A client that shows no MCP Apps is given the code in its place, as before.
- **What the model reads** is text: the answer as JSON (`shows`, each resource with its
  Canvases' sizes, where it opens, what was added, the layout shown, `shown`, notes), then
  each resource's summary as `describeWork` writes it, bounded (24 metadata entries, 400
  characters each, and a Collection's members, below) and labeled as retrieved data. An
  annotation's text is the model's own; a resource's annotation text stays in the viewer,
  for the person, until Mat decides otherwise.
  The answer is in the result's structured content too, before the view
  (`previewResult`: its fields, then the summaries, `SUMMARIES_KEY`, `src/wire.ts`):
  Claude's Code tab hands its model the structured content in the text's place
  (2026-12-09), and without it the model read the view and no word of what was shown.
- **A Collection's members are named** (`membersOf`, `src/iiif.ts`; 2026-12-21, on Mat's
  "automatically PR known faults"): a line each in its summary, by its place, its label
  and its address, so a model asked for "the one with the wave" can open it. Until then a
  summary had `Items: 46` alone, and a model had to read the Collection from the web by
  itself, or was stuck.
  - An address is said only where it is a web address and nothing else (`isAddress`), a
    label is cut at 400 characters and put on one line, so none passes for another
    member, and all of it is above the note that says it is data. A member with no such
    address keeps its place and says it has none.
  - The list is 18,000 characters at the most (`MEMBERS_MOST`), some 6,500 tokens, for
    each resource described, so several Collections in one call are that each. The bound
    is on the text, not the number, as that is what a model reads: the 46 prints of
    Hokusai's Thirty-six Views come to 8,243 characters, some 2,900 tokens, and the
    longest of the ten published Collections measured, 101 members, to 17,035. Past it,
    the summary says how many are left out, and that the Collection's own JSON has them.
  - A Collection in pages gives the members of its first page where it holds that, and
    the address of the next; one that only names its first page, that page's address.
    Nothing is fetched for a summary.
  - `clover_suggest_layout` counts members and says none of their words
    (`docs/lib/compose/structure.ts`), and its answer sends an assistant here for them
    (2026-12-22). The record of a call has none of this.
- **The tool answers before the app is on screen**, so its answer says so (`SHOWN`, which ends
  on what to do once a person asks how to send what they see: call the export first), and
  the app tells the conversation what loaded, or what could not ("The viewer app").
- **The app's reach** (`appOrigins`, `appResources`, `src/server.ts`): what the server
  declares for the app is set as it starts, any origin on HTTPS and each
  `--allow-origin`, and for its pictures, media and workers `blob:` besides, which
  streaming media and the Map component need under a policy written as the
  specification gives it ("What a host's policy allows"). Any origin is `https://*`, an
  address with a wildcard for its host: ChatGPT refused the server while it declared a
  scheme alone, `https:` ("connectDomains entries must be valid URLs", 2026-12-11), and
  took `https://*`; Mat, 2026-12-12, "Yes, add it". A host may narrow what a server
  declares, and Claude Desktop drops `https:` as a whole (2026-12-09), and a wildcard
  alike. The server names no origin for an item, and
  nobody is asked to: what the page may not load, the app asks the server for ("Loading
  through the server").

## Build

`npm run build:mcp -w @nulib/clover` (`build/build.mjs`, then the types, into
`dist/mcp/`), a step of the package's own build, after its web components, which it is
built over, and its sizes, and before its guide; `npm run build` runs it with the rest.

- **One HTML file** (`build/single-file.mjs`), since a host gives the frame that page
  and nothing else: its styles, then every module of the app's build as text in a script
  no browser runs (`type="text/plain"`, `data-file`), SystemJS, and the loader
  (`build/loader.js`). So a browser parses only the modules a view needs: MapLibre, the
  stream player and the 3D engine wait until something asks for them. The modules are in
  SystemJS's format because a module script cannot be made from text without a `blob:`
  or `data:` address, which a host's policy may refuse: the loader runs each as an inline
  script, which a policy that allows the page's own allows.
- **PDF.js is not in it, and comes as a PDF is first shown** (`pdfJsFromServer`,
  `build.mjs`; 2026-12-30). The page holds every module as text, and with PDF.js and its
  data, 33 files of 3,955 kB beside the page's own 3,800 kB, it would pass the 6 MB AWS
  Lambda answers with at once. From 2026-12-23 until then PDF.js was left out whole, and a
  PDF in a conversation was a line saying that it could not be loaded, with Open. Now each
  of those files stays where the web components have it, and the page asks its server for
  those a PDF needs, by name ("Loading through the server", "PDF.js").
  - Its modules the loader runs from the text that comes, as it runs one of the page's
    (`registered`, `loader.js`). They are ES modules, not in SystemJS's format, so the
    loader takes only one that imports others as it runs and gives what it exports in one
    list at its end; the build reads each it could be asked for, and stops at any other.
  - The code of its worker, and of its decoders where the page runs no WebAssembly, is asked
    for by the module that starts it, in place of the worker's address (`PDF_WORKER`). The
    build stops where that is not written as it was.
  - The page and the web components are of one build: each file's name has a hash of what it
    holds, so the page never asks for another version's.
- **The page's own modules are named without a hash** (2026-12-30): each name is written
  wherever its module is imported, and a hash is what gzip can make nothing of. Without them
  the page is some 17 kB smaller, gzipped, which is what made room for what shows a PDF.
- A module's text is written so nothing in it ends its script early (`encodeText`: `~1`
  for a `<` before `/` or `!`, `~0` for a `~`), and the loader reads it back.
- A file Clover names by its address beside a module (MapLibre's worker) joins the page
  too, and the module asks the loader for it as it runs, as a `blob:` address
  (`filesByAddress`, `__cloverMcpAsset`).
- The library is built as an ES module, as every entry of the package is, with the page
  inside it, the server SDK left to the consumer (an optional peer of `@nulib/clover`).
  A CommonJS server `require()`s it, on Node 20.19 or later (0.3.0 gave CommonJS too,
  `dist/index.cjs`, until 2026-12-12). The example server is one ES module beside it,
  which imports `./index.mjs`, with Zod inside it.
- **Sizes** (2026-12-10, over Clover 4.14.4): the page is 3,562.2 kB, 1,028.3 kB
  gzipped; 0.3.0's was about 2,090 kB and 605 kB. Without MapLibre it would be about
  1.7 MB. It grew by some 113 kB, 33 kB gzipped, on 2026-12-09, when it took every
  element of Clover's in place of the Viewer alone, so a layout may hold any part, and
  the code that builds a view; by 8 kB, 3 kB gzipped, on 2026-12-10, with what it asks
  of its server; by 1.3 kB, 0.6 kB gzipped, that day, with the look a result may
  carry; by 42 kB, 14 kB gzipped, as it was built over Clover 4.14.4 in place of
  4.13.1, which had gained authorization and reads more of Presentation 2; by
  0.7 kB, 0.2 kB gzipped, with what a view that fills the frame needs; and by 16.8 kB,
  6.1 kB gzipped, later that day, with what reads a `Video` or a `Sound` through the
  server and what Clover asks through a page's `fetch` for streaming media and the Map
  component. On 2026-12-21, over Clover 4.16.3, it was 3,619.1 kB, 1,050.7 kB gzipped:
  some 13 kB of that with Clover's own player for DASH streams, and 1.6 kB with the list
  of an export's files (`files.ts`). Its budget is `build/size-budget.json` (`pageGzip`:
  1,050,000 B from the first of these, 1,070,000 B with the last, 1,082,000 B on
  2026-12-23, when `Passage`, the stylesheet a layout wears and the window a story scrolls
  in took it from `main`'s 1,071.4 kB to 1,080.0 kB, and 1,129,000 B on 2026-12-26, when
  what Clover has of its own for a painted PDF and for Print, and the faults mended with
  them, took it to 1,127.3 kB, PDF.js left out; 1,131,000 B with a PDF's seek bar, and
  1,134,000 B on 2026-12-30 with where in a work someone is; 1,118,000 B on 2026-12-31,
  when its modules' names lost their hashes and it came to 1,117.3 kB, what shows a PDF in
  it; and 1,120,000 B the next, with the steps that put an export online), held by
  `npm run test:build`, with room for Clover's own growth: it is there to catch a second
  copy of something, or a new dependency. `node build/sizes.mjs` lists what the page is
  made of.
- **A server may have to return the page in one response.** One on AWS Lambda does, and
  AWS holds a response returned at once to 6 MB. The page is escaped twice there, in the
  JSON-RPC answer and then with that answer as a string in the Lambda's own JSON:
  3,763.5 kB (2026-12-10), as the build's test measures it through the SDK's HTTP
  handler. Its budget is `bufferedResponse`, 4,500,000 B, three quarters of that limit:
  past it, find what grew before raising it, since a page over the limit is one such a
  server cannot return at all.
- **The server is one file too**, `dist/mcp/bin.mjs` (`buildBin`, the step's last): an
  ES module that opens with its shebang, with the server SDK (less its default
  validator: "The server's size"), Zod, the docs' engine and what the engine reads of
  Clover inside it, importing only Node's own modules and the
  library beside it (`./index.mjs`, for the app's page, which the package so holds
  once), so `npx` runs it with nothing else to resolve. (npm still installs the peer
  SDK beside
  it, which the library needs and the command does not use: a first `npx` start took
  about 2 seconds here.) PDF.js's files the package holds once too, among the web
  components, and the server reads each from there as the app asks for it. The docs reach
  the build by two aliases, `docs/` and `content/`, as the package's Vitest config and
  `tsconfig.json` have them.
  `content/docs/_meta.ts` takes a type from `nextra`, which would bring Next's types,
  and their changes to the globals, into a typecheck meant for Node, so
  `src/nextra.d.ts` stands in for it (`paths`). `process.env.NEXT_PUBLIC_SITE_URL` is
  defined away, so the server links the published docs whatever a build's environment
  says.
- **The server's size** (2026-12-10, over Clover 4.14.4): 851,764 B, 194.8 kB gzipped
  (194,824 B at gzip's level 9, as the build's test measures it), and it starts in
  about a tenth of a second; 1.8 kB of it, 0.6 kB gzipped, came that day with a part
  of a file read by its range and with where a redirect led a read. That morning it
  was 1,141,262 B and 249.6 kB, 290 kB of
  it Ajv, the SDK's default JSON Schema validator on Node, which the server never
  ran. The SDK would check with it only what a user answers a form the server asks of
  them, and the server asks none: so it gives the SDK a validator of its own
  (`UNCHECKED`, `src/server.ts`, as it does for each tool's input), and its build
  leaves the default out by the SDK's own seam for a runtime
  (`@modelcontextprotocol/server/_shims`, aliased to `build/sdk-shims.mjs`, whose
  validator refuses to be made, so code that comes to need one fails as the server
  starts). The build's test holds that Ajv stays out. How it had grown: 1,075,877 B
  and 228.0 kB on 2026-12-09 before the preview, 1,113,962 B and 238.1 kB with it;
  16 kB for the web read for the app, the preview's answer in structured content, and
  the server's title and icon, a PNG of 4.5 kB that gzip leaves as it is; 11 kB,
  3.9 kB gzipped, for the look a conversation asks for (`look.ts`, `styling.ts`,
  the docs' color math, and what the tool says of each); and 1 kB, 0.3 kB gzipped,
  with Clover 4.14.4, whose authorization the engine tells of. As the file held each
  on 2026-12-09, its comments dropped: the server SDK 306 kB without Ajv, Zod 198 kB,
  the docs' engine 118 kB, Clover's specs and sizes 94 kB, this package's own 41 kB
  (the preview, its places and its view 22 kB of that), the SDK's core 34 kB and
  OpenTelemetry's API 27 kB. On 2026-12-11 it grew to 937,100 B, 214.0 kB gzipped
  (214,006 B), from 851,764 B and 194.8 kB: some 0.8 kB gzipped with following the
  host's theme and font, and some 18.4 kB with serving over HTTP, the SDK's session
  transport some 9 kB of it, its handler for the 2026-07-28 revision some 6 kB more,
  and `http.ts`. On 2026-12-12 it grew to 979,021 B, 224.9 kB gzipped (224,892 B),
  over the budget of 223,000 B then, each piece weighed by leaving it out of the built
  file: the fitter some 4.5 kB gzipped (`fit.ts`, its rules and their answers, and a
  Collection made of resources), arranging what sits beside the Body some 1.1 kB
  (`arrange.ts`), the web read for the app as a tool some 1.6 kB (`clover_read_web`),
  resources given whole as JSON some 0.4 kB, and annotations given as the resource,
  read and suggested for, some 1.3 kB more; nothing of React, the page or the worked
  questions, and one copy of the SDK. Its budget is `binGzip`, 245,000 B, first set at
  234,000 B, some 9 kB over what was measured then: room for the engine to grow with
  Clover, a capability or a prop at a time, as `main` grows it in changes that never touch
  this package, and little enough to catch a second copy of Zod or of the SDK, or a module
  of the docs that brought React or the page with it. Find what joined it before raising
  it, and write down what did under the function, below: what joins one joins both.
- **The function** of the service for everyone ("The service for everyone"),
  `dist/mcp/lambda.mjs` (`buildLambda`), built as the command is (`buildServer`): one
  file with all it needs inside it but the library and PDF.js's files, which the deploy
  puts beside it (`zipOf`, `build/deploy.mjs`). No entry names it, nor
  `hosted.ts` (Mat, 2026-12-14, of its release: "it'll be a patch"), so serving the
  service is NUL's, never an API of the package's. On
  2026-12-13 it was 956,291 B, 218.9 kB gzipped (218,906 B), some 7.6 kB under the
  command, which carries stdio and its command line where the function carries the
  service. Its budget is `lambdaGzip`, for the same reasons as `binGzip`.
  It was 225,476 B gzipped with 4.15.4, and on 2026-12-18 227,015 B, over the 226,000
  B it had then, with the fixes of that day's testing, each module weighed minified
  alone: suggestions that agree with the preview and say what a resource has some
  0.54 kB (`suggest.ts`), the preview fitting a resource given alone and saying which
  resources share a label some 0.41 kB (`preview.ts`), refusals that offer no flag on
  the service or for a link-local address some 0.25 kB (`guard.ts`), and the Document
  lean and a video's sound some 0.15 kB (`fit.ts`). The command grew as much, to
  233,447 B of its 234,000. Views numbered where their titles read alike, the same day,
  took them to 227,139 B and 233,550 B.
  Its requests naming where Clover's makers are found, and passing on how long a site
  asks to be left (`web.ts`), added some 0.25 kB to each, and every view numbered, with
  the Root's and the Viewer's `aria-label` and `aria-labelledby` in the catalog, some
  0.3 kB to the command and 0.37 kB to the function: 227,766 B and 234,078 B, over the
  command's 234,000 B, which was raised to 235,000 B.
  Spacing every layout (4.16.1) took them to 228,756 B and 235,087 B, and their budgets
  to 229,000 B and 236,000 B. On 2026-12-19, React's names for the props that say where
  a part opens (`OPENS_AT`, `catalog.ts`), and where a Panel opens while its layout
  searches, as the fitter and the Panel's spec say it, added some 0.23 kB to each:
  229,124 B, over the function's 229,000 B, which was raised to 230,000 B, and
  235,472 B, within the command's (measured on 4.16.1 with #526 to #528). On 2026-12-21,
  what React's code gives a closable Panel and an Inset (`wireClosers`, `wireInsets`,
  `write.ts`), and React's names in a suggestion's props, added some 0.9 kB to each:
  236,346 B and 230,043 B, over both budgets, which were raised to 237,000 B and
  231,000 B. The export (Mat, the same day: "add export as an additional tool in our
  MCP") and the layout an answer gives back ("The layout shown is given back") took the
  command to 243,048 B and the function to 235,988 B, measured on 4.16.3: the export's
  engine some 4.6 kB (`docs/lib/compose/export.ts`: the files and their notes, and 0.7 kB
  of it the page's room, ground and margins) and its result 0.4 kB (`result.ts`), the
  layout given back and its notes 0.7 kB (`preview.ts`), and 0.7 kB in all of what the
  two need besides. The budgets were raised to 245,000 B and
  238,000 B. A Split's sides put in panes, and a Panel's loose children refused
  (`heldBy`, `panesOf`, `docs/lib/compose/layout.ts`), each with the words that say how to
  write one, added some 1.5 kB to each the same day: 246,283 B and 239,320 B (measured on
  4.16.5), over both, with no trim found that kept them. The budgets are now 247,000 B
  and 240,000 B. Opening at a place the call names wherever the resource
  begins, and saying where a search goes on from it (the same day), added some 0.24 kB to
  each: 246,514 B and 239,560 B, within both. Fitting longer pages in an export's answer
  took them to 247,267 B and 240,327 B, and their budgets to 248,000 B and 241,000 B. On
  2026-12-22, reading a need as a person words it added some 6.6 kB to each, 253,767 B and
  246,923 B: the words themselves some 3.6 kB (`capabilities.ts`), what tells one sense of
  a word from another and knows a language by its name some 2.4 kB (`suggest.ts`), and an
  image's `info.json` and a Collection's members counted some 0.5 kB (`structure.ts`,
  `fit.ts`). The budgets were raised to 255,000 B and 248,000 B. Neither file is minified, so a
  table of words weighs there about a third more than it would minified.
  Saying what goes unread the same day (`unread`, `propsGiven`, `shownBy` and
  `goesInLayout`, `docs/lib/compose/layout.ts`, over half of it; `argumentsOf`, `run.ts`;
  and what is said of a place and of the preview's arguments) added 3.3 kB to each, once
  tables of other words for each key (`bbox` for `region`) were left out, as each message
  lists what is taken: 257,059 B and 250,248 B, over both budgets, which are now 258,000 B
  and 251,000 B. What a ReadMore holds put in one element, or refused where it holds
  nothing (`oneElement`, the same file and day), added some 0.4 kB to each: 257,474 B and
  250,674 B, within both. Its case for a part by itself went the same day, as a ReadMore
  finds one for itself since: 256,461 B and 249,604 B. Layouts that look as Clover's
  templates do, the skills and the stories (2026-12-22 and 23) took the command from
  258.0 kB, `main` as it was then, to 319,094 B, and the function from 251.2 kB to 312,766
  B: the SDK's module for skills some 16 kB (`@modelcontextprotocol/server/ext/skills`),
  the skills themselves 8.2 kB (`skills.generated.ts`), a layout's spaces and its
  stylesheet some 14 kB (`space.ts`, `sheet.ts`, `stylesheet.ts`, `write.ts`), a look, its
  fonts and its contrast some 12 kB (`look.ts`, `color.ts`, `contrast.ts`, `fonts.ts`),
  what a layout is checked for some 7 kB (`layout.ts`, `words.ts`), and what a need is
  read as, fitted to and answered with some 12 kB, each module weighed alone, which comes
  to a little more than they add together. Room for every view, OCR found
  in a book's pages, and each pattern and walk bounded added some 7.5 kB more on the second
  day: 326,881 B and 320,048 B. The budgets were raised to 329,000 B and 322,000 B. What
  the docs' engine says of `Pdf`, of a resource that paints one and of Print (2026-12-25)
  took them to 330,403 B and 323,684 B, and their budgets to 331,000 B and 324,000 B.
  Titles that say what they hold (2026-12-30; "Titles") took them to 331,280 B and
  324,561 B, 877 B each, and their budgets to 332,000 B and 325,000 B.
  A gallery's pictures, found for the tiles that name none (the same day), took them to
  332,185 B and 325,468 B, and their budgets to 333,000 B and 326,000 B.
  Answers laid out beside their images (the same day) took them to 332,912 B and
  326,172 B, and their budgets to 334,000 B and 327,000 B.
  Seven faults put right (the same day) took them to 338,392 B and 331,619 B, and their
  budgets to 339,000 B and 332,000 B: a title and a line about each of several works
  1.1 kB (`several.ts`), a work's site asked whether a page may read it 0.7 kB
  (`closed.ts`), what the preview takes and says of both 0.6 kB, a layout's checks 0.5 kB,
  a file in parts 0.3 kB (`web.ts`), and what Clover has nothing for, what a work has none
  of, and words under the picture the rest. The page took 2.4 kB more (`place.ts`, with
  Clover's rule for a book's spreads, and `through-server.ts`), 1,133,074 B, and its budget
  is 1,134,000 B.
  A Tab's `label` asked for, and a `value` of its own made for each Tab (the same day;
  nulib-ds/clover#540; `NEEDS` and `toldApart`, `docs/lib/compose/layout.ts`), took them to
  339,106 B and 332,321 B, and their budgets to 340,000 B and 333,000 B.
  A PDF shown in a conversation (2026-12-31) took them to 341,081 B and 334,341 B, some 2 kB
  each, and their budgets to 342,000 B and 335,000 B: its page as a place (`places.ts`,
  `preview.ts`), PDF.js's files given to the app (`viewer-files.ts`, `server.ts`, `wire.ts`,
  `record.ts`), and what a web page needs to show one (`layout.ts`). The page went to
  1,117,297 B ("Build"), and its budget is 1,118,000 B.
  Putting a page and its annotations online (the same day, and the next) took them to
  382,091 B and 375,406 B, some 41 kB each, and their budgets to 383,000 B and 376,000 B.
  Weighed alone: the addresses each file's resources take 6.5 kB (`published.ts`), the
  place and the steps there 4.9 kB (`online.ts`), what an export says of both, and the
  shorter answers it tries, 4.3 kB (`export.ts`), a link that carries annotations 1.2 kB
  (`carried.ts`), the skill and when it is given 1.8 kB, annotations joined to a person's
  own set 1.4 kB (`preview.ts`, `places.ts`), and the rest what tells a person's address
  from a library's (`personal-sites.ts`), a work no page may read (`closed.ts`) and a
  layout whose annotations cannot be read (`layout.ts`). What was written after those were
  weighed is some 19 kB: an export read as a preview is, annotations as IIIF writes them,
  whose a page of annotations is, and what keeps a number from going to another, above all
  (`as-shown.ts`, `places.ts`, `annotations.ts`, `published.ts`). The app's page took 1.7
  kB more, the steps over an export's files (`files.ts`) and the order Clover lists
  annotations in, 1,119,030 B, and its budget is 1,120,000 B. Measured on 2026-12-13 on
  Node 24, as Lambda runs it, it loads in 42 ms, and the most one request holds, a file of
  16 MiB read for the viewer app, comes to about 500 MB, which the function's 1,024 MB
  holds.
- The SDKs and SystemJS are pinned exactly: the page is their code, and a build should be
  the same page until someone changes one on purpose.
- A build prints no warning. Zod's misplaced `@__PURE__` mark is filtered, by its code
  and its path alone, with the reason beside it (`onwarn`).
- **It is typechecked as the rest of the repository is** (`tsconfig.json`: `strict`
  off, `strictNullChecks` on, as Clover's and the docs' are), since its program holds
  the docs' engine and the source of Clover's that the engine and the tests read (46
  of Clover's files on 2026-12-10), which are written to those settings. Under
  `strict`, a line Clover gained in 4.14.2 failed here, in a package that change never
  touched. Its `lib` and `target` stay `es2022`, on purpose: what the server carries of
  Clover and of the docs runs on Node 20, so an API past it is to fail here.

## Tests

- **Unit** (`npm run test:ci`, the `clover-mcp` project of the root's Vitest workspace):
  the library, on a recorder and on the SDK's own server over HTTP, the helpers, the app
  over a stand-in `App` (jsdom), and the example server through an MCP client in memory.
  The server for coding agents the same way (`server.test.ts`: its tools word for word,
  its answers the engine's, the agent's cancel), an export asked for as a preview is
  (`as-shown.test.ts`: its schema has all a preview takes, and it writes what each such call
  shows), an annotation as either way of giving one has it (`places.test.ts`), its command
  line (`cli.test.ts`), the
  server over HTTP (`http.test.ts`: its secret path, a client's session holding what it
  said, the 2026-07-28 revision, a page from another site and what is said of it, the session used longest ago
  closed, no stream to wait on, and a client's name shown only as words), the service
  for everyone (`hosted.test.ts`: each request answered by a service of its own, at both
  revisions, a session's id read back, its client's name with it, each call recorded
  with the app it came from, a 2026-07-28 listen closed at once,
  CloudFront's header, the one path, refused origins, said once, 405, and which faults
  are reported; `lambda.test.ts`: an event as a function URL hands it, a header it
  cannot hold left out, a request let go of before the function's time is up, an
  answer streamed past 6 MB, its status and first part out before its last part comes,
  a notification's 202 ended at once, its length said to be 0, and each call a line at
  INFO; `record.test.ts`: what a line keeps of each tool's call and of each read for
  the viewer app, the kind of each failure, and nothing of a person's words, an
  address's path or a resource's text, and the Terraform's queries held to `FIELDS`)
  and
  its guard (`guard.test.ts`: every block of addresses, a name that answers two ways,
  each redirect, what a request carries), over a server of the test's own on 127.0.0.1
  with `node:dns` wrapped, so nothing reaches the network. The preview
  (`preview.test.ts`: its definition within the limits, each job and each way it does
  not hold, the size of each Canvas said, in each version and within its bound, what a
  client with no apps is given), the layout it gives back
  (`preview-layout.test.ts`: for each kind of call, shown again and exported as given,
  the same parts in the same order, with the same attributes and styles, code that
  compiles, what is left out put back as the note says, and none of a publisher's words
  but a Canvas's web address), a place and the conversation's page
  (`places.test.ts`, held to Clover's own readers: `resolveContentState`,
  `loadAnnotationSets`, `loadContent`), the view (`view.test.ts`) and, in the app, the
  builder and what it refuses (`elements.test.ts`) and a view drawn and followed
  (`app.test.ts`). A look (`styling.test.ts`: its shape, each row of contrast it is
  held to, a font, the dark palette held to the page's stylesheet, the light colors to
  Clover's stylesheets, and its ratio to the docs' own; the engine's `look.test.ts`: what
  each thing asked for resolves to, what is refused and with what, and that what it gives
  holds as the app holds it, for 216 accents on each palette and 125 grounds of a site's
  own; `fonts.test.ts`: which fonts load, and from where), and in the app that it
  follows a host's theme, its grounds where Clover's colors hold on them and its font,
  and none of the system's color scheme, wears a look a result carries, and wears none
  that does not hold (`app.test.ts`).
  The web read for the app (`web.test.ts`: what it passes on, what it refuses and the
  word it gives for why, its cap and its wait; `wire.test.ts`: its address, both ways, and
  a file's of the app's own), those files (`viewer-files.test.ts`: PDF.js's by their names,
  and no other), and in the app what is asked of the server and what is said of it
  (`through-server.test.ts`, `app.test.ts`), a `Video` or a `Sound` read in parts
  and given to its element (`media.test.ts`), a PDF read in blocks and answered as a web
  server answers (`pdfs.test.ts`), and each of the app's own files asked for once, and again
  where it did not come (`own-files.test.ts`). The plugin's manifest
  (`plugin.test.ts`). None needs a build.
- **The build's** (`npm run test:build`, `build/*.test.mjs`, after a build): the library
  both ways and its types, the page (it names no other file, holds its modules as text,
  names each of PDF.js's files as the web components have it, is within its budget), its
  loader (`loader.test.mjs`: a module that is not in the page run from the text that comes,
  and asked for again where it did not), the example server over stdio as a host starts it,
  the page it gives being the built one, and that page from a server that answers over HTTP,
  measured as a Lambda returns it. And the server for coding agents as an agent starts it, over
  stdio: the test loads the docs' source through Vite and holds the built server's tools
  and answers to it, at the 2026-07-28 protocol revision and the one before, then what
  it refuses and what it reads once started with an origin, that it writes only the
  protocol to standard output, leaves when its agent does, answers `--help`,
  `--version` and a wrong flag, is within its budget, and carries nothing of the SDK's
  default validator. And over HTTP, as a person starts it for a host on the web: the
  address it prints and nothing on standard output, the view for a client that shows
  MCP Apps, call after call in its session, the app's page, and a port in use. And the
  preview through it: a
  view for a client that says it shows MCP Apps and code for one that does not, at each
  protocol revision, an answer at a place, annotations and places side by side, what
  does not hold, that it shows only what the server may read, and the app's resource
  with what it is allowed. A look: carried only where the call asks for one, resolved,
  and refused with what would hold. And the web read for the app: listed by a template,
  passed on to a client that says it shows MCP Apps and to no other, only what the
  server may read, with why not in a word, and a PDF of 9 MB that its site gives only whole
  passed on in parts, the connection standing. And the app's own files, by each way: every one
  the page names, whole, each within what a Lambda returns at once, and a dozen asked for at
  once with nothing said on standard error. And the service on AWS Lambda, as its
  function URL hands it a request: one file but the library, answering as the deploy
  checks a release, an answer streamed past what Lambda holds at once, and its budget;
  and the deploy itself (`deploy.test.mjs`), over AWS stood in for, with the built
  function as each version it publishes: an address that hangs, a move back that
  fails, and a version that is not one among them; and the function's code as the deploy
  makes it from a release's tarball, run by itself and asked for each of PDF.js's files.
- **In a frame** (`npm run e2e:mcp -w @nulib/clover`, which builds first; Chromium,
  WebKit and Firefox; local only, as the repository's other end-to-end suites are): the
  built app in the test host, `e2e/serve.mjs`, which frames it as the reference host
  does, the host's page on one origin (port 4330) and on another (4331) a sandbox page,
  served with the policy as a header, that writes the app into a frame inside it. A test
  asks the host for a policy, a framing, domains, a theme of the host's own, a look the
  result carries, a size, what the host can do or refuses, and whether its frame may go
  full screen (`Asked`, `e2e/specs/host.ts`), and reads what the app told it it offers
  as it initialized (`sent.capabilities`). The host tells the app its theme with style
  variables and a font's rules, as one that themes its apps does, in every test:
  `viewer.spec.ts` holds the app to taking none of it, in a dark host under a system in
  its dark mode, to wearing a look a result carries (as the page computes it: its
  ground, its font, and the accent on what Items has chosen), and to wearing none that
  does not hold. Every
  resource and picture is answered from disk by routing, with Clover's fixtures, so
  nothing reaches the network. Each other kind and version of resource the Viewer
  opens has one of its own there (`others`: a Presentation 2 Manifest and its
  Collection, a Canvas by itself, annotations, a report painted as a PDF, an image
  service, and one that is not there), told to the conversation in `viewer.spec.ts` (the
  report in `pdf.spec.ts`) and audited in `axe.spec.ts`: a new kind gets one, and a state.
  A test that a module has run, or has not, names it whole (`holds`, `viewer.spec.ts`), and
  finds it first in the page as the host was given it.
- **No Full screen** (`full-screen.spec.ts`): the app told its host it is shown
  inline alone; and in a frame that may go full screen (`fullscreen=1`), where a
  `Sound`'s player would offer it too, no view offers Full screen: the Viewer in its
  Default template, Document's full viewer and its `Video`, and the Gallery's lightbox,
  the answer saying so where a layout asked for the Viewer's controls; a Body over a
  picture, a Scene, a `Video` and the map beside the Map component, a Canvas, a Scene
  and a Timeline over a `Sound` by themselves with their controls asked for, the answer
  saying so, a Body's map expanded over it, and the view's controls behind More. Each
  cluster's stops are held, in order, each named, with its Tip.
- **The preview, from the tool to the frame** (`preview.spec.ts`, and `PREVIEWS` in
  `axe.spec.ts`): the test host is a client of the server as built too. Given `preview`
  (what to ask the tool, as JSON), it reads the app from the server
  (`/resource.json?from=server`), asks `dist/mcp/bin.mjs` over stdio (`/tool.json`, started
  with the host's own origin allowed, and again when the build changes) and sends the
  app the answer as a host does; `apps=0` asks as a client that shows no apps. The
  server reads with requests of its own, which no routing answers, so each resource is
  one of Clover's fixtures as the host serves it (`/iiif/`, `LOCAL`), and what the frame
  asks for besides is routed. Held there: the Viewer in each template, a layout's parts
  one under the next, the page's own elements around them with the style a layout gives
  one, resources and places side by side and stacked at 320 pixels, several works under
  one title with a line about each, what sits beside the Body under it at 320 pixels, an
  annotation picked with its words on the Body, what the conversation is told of the
  Canvas in view, the annotation picked and a search, a video opened at an annotation's time, the
  keyboard through two views, nothing left moving by the clock where the system asks
  for less motion (a list's shade at its end goes by its scroll, so it is not counted),
  the Map component under the specification's policy, what does not hold showing
  nothing, and a
  client with no apps given code. Where a move leads is said in a status region that was
  in the accessibility tree before it (WCAG 4.1.3). And the layout an answer gives back,
  beside what was asked for, opened at an annotation and side by side, is exported as a
  page (`clover_export_layout`, from the same server, Clover from this build in
  jsDelivr's place) and held to the frame: its accessibility tree, line for line but for
  Full screen, and the edges of each title and Body in a window as wide. And a look the
  conversation asked for: none where
  the tool is asked for none, in a dark host; one worn as the server resolved it and
  said to the model, then gone with a call that gives none; one that does not keep
  WCAG's contrast showing nothing; and the page's CSS for a client with no apps. A new
  input or a new kind of view gets a test there and a state in `PREVIEWS`.
- **What the server reads for the page** (`viewer.spec.ts`, "what the page may not
  load, read by the viewer's own server", and two states in `axe.spec.ts`): given
  `can=server` the host says it passes reads on, and passes each to `dist/mcp/bin.mjs`
  (`/read.json`), as it asks the tool. Under `closed`, a book of two pictures the host
  serves itself (`/iiif/pictures.json`, `LOCAL_PICTURES`) shows whole, its Manifest, its
  image and Items' pictures, while the frame finishes no request there. The same book
  with no CORS header (`/closed/`) shows under the reference policy. And what the server
  refuses, a client it reads nothing for and a host that passes nothing on are each
  said, on the page and to the conversation.
- **What an element, a stream's player and the Map component load** (`viewer.spec.ts`,
  "a Video, a Sound, streaming media and the Map component, through the viewer's
  server", and five states in `axe.spec.ts`), under `claude` with reads passed on. A
  `Video` by its file plays from a `blob:` address, at its length and paused, the
  page saying it was loaded through the server, a `media-src` refusal recorded and
  nothing loaded by the frame from the host's media; the same as a `data:` address
  under `closed`; and one opened at an annotation's time. A `Sound`, whose element is
  never in the document, is held to its player's time and the page's line. A file the
  server does not read is said on the page and to the conversation. Streaming media is
  held to the reads of its playlists and its parts, and one whose playlist redirects
  to its parts being asked for beside where the playlist is. And the Map component is
  `ready` over a basemap and a georeferenced image the server read, its list naming
  the navPlace feature and the image laid over the ground. The map a Body opens from
  its Map control is `ready` too, small and expanded. It takes no `styleUrl`, so it
  asks for Clover's own basemap, which is on the web: a read the host passes on
  (`/read.json`) of that basemap's style, or of a tile of its relief, is passed on as
  a read of the host's own basemap instead (`ownBasemapFromThisHost`), which the
  server was started to read, and whatever else is asked of the web is refused and
  fails the test.
- **A PDF** (`pdf.spec.ts`, and five states in `axe.spec.ts`; 2026-12-30), from the tool to
  the frame. The PDFs are the host's own, on a server that sends their asker on to another
  address and lets no other site read them (`/archive/`, `ARCHIVED_PDFS`), as an archive's
  does, and on one open to any (`/media/pdf/`, `OPEN_PDFS`): Clover's test PDFs
  (`src/fixtures/pdf/`), a tagged leaflet of three pages and a scan among them, and a report
  of sixty pages and 6 MB that the host makes (`report.pdf`), so that it is read in six
  parts, and again at 9 MB, given only whole (`/archive/whole/`), which would end the test
  host's own connection over stdio passed on so. Held there: a PDF opened at the page an
  answer is on, by a read and by the tool,
  each part and each of PDF.js's files asked for once; an annotation chosen, beside the
  pages or in the Viewer's Panel, taking the view to its page, focus left on it, within a
  PDF and from one to another; two pages of one PDF compared side by side; the Document
  template opened at a page; every stop of the keyboard by its role and its name, in and
  out again; a PDF its server lets others read, read by the page itself; a scan unpacked by
  WebAssembly under `claude` and by JavaScript under `spec`; and each way a PDF cannot be
  shown said, on the page and to the conversation, with its link to open. Where the view is
  at rest is asked of its status region (`pdfPlace`), before anything is pressed.
- **Clover's own parts, as Clover lays them out** (`viewer.spec.ts`, "Clover's own
  parts, laid out as Clover lays them out"): the docs' catalog in the Viewer, its
  Panel's closed sections each meeting the one before, as Clover sets them (a flex
  column, the room over a heading its own padding), and a section's label on one line
  beside the control by its heading (About's Download, Cookbook 0046). Each fails where
  the page's styles reach Clover's own elements.
- **The media** are the test host's own, since Clover's fixtures paint theirs from
  addresses on the network: each under a Manifest the host makes (`MADE`,
  `e2e/serve.mjs`), its file answered by the range a player asks for, as one seeks
  only where a server answers a range. No test plays any: each is held to being
  loaded and paused. The `Video` (`/iiif/video.json`, `LOCAL_VIDEO`) is the
  repository's own copy of Dickson Greeting (`public/media/video/`, 320 by 240, 17.672
  seconds, VP9 in WebM, which all three browsers read). The `Sound`
  (`/iiif/sound.json`) is two seconds of silence, a WAV the host writes as it is asked
  for, since Playwright's Chromium plays no AAC and the repository's sound is AAC.
  Streaming media (`/iiif/stream.json`) is six seconds of that video, 160 by 120, in
  three parts under a multivariant playlist (`e2e/fixtures/stream/`, 31 kB: VP9 in
  fragmented MP4, which Media Source Extensions take in all three browsers), made
  once with ffmpeg 9.0.2:

  ```bash
  ffmpeg -i public/media/video/dickson_greeting.ogv.120p.vp9.webm -an -t 6 \
    -c:v libvpx-vp9 -b:v 24k -g 50 -keyint_min 50 -row-mt 0 -threads 1 \
    -f hls -hls_time 2 -hls_playlist_type vod -hls_segment_type fmp4 \
    -hls_fmp4_init_filename init.mp4 -hls_segment_filename 'part-%d.m4s' \
    -master_pl_name master.m3u8 video.m3u8
  ```

  `/iiif/stream-moved.json` paints an address that redirects to that playlist, and
  `/iiif/stream-dash.json` (`LOCAL_DASH`) the same three parts as an MPEG-DASH stream,
  under an MPD written by hand (`video.mpd`: a `SegmentTemplate` of three parts of two
  seconds), which the package's end-to-end suite plays too
  (`packages/clover/e2e/specs/stream.spec.ts`).

- **The geospatial data** is the host's own too (`/iiif/places.json`, `LOCAL_PLACES`): a
  Manifest with a navPlace feature, a point, and a Canvas whose image a georeferencing
  annotation lays over the ground; and a basemap for the Map component
  (`/map/style.json`, `LOCAL_BASEMAP`: a raster source, and a GeoJSON source by its
  address, which MapLibre's worker asks for), so no test reaches the servers of
  Clover's own basemap.
- **Live** (`LIVE=1 npm run e2e:mcp -w @nulib/clover -- live`): real resources over the
  network, their origins declared as a server for one collection declares its own: works
  from Northwestern's Digital Collections (its API, its images and its streams), the
  Cookbook's model, and two PDFs no other site may read, as Claude's frame is given them,
  each opened at a page well into it: Douglass's _Narrative_ at the Internet Archive
  (page 25 of 142) and NASA's mission report of Apollo 11 (page 131 of 230). Nothing is
  played, so nothing sounds. Playwright's Chromium has none
  of the codecs those streams use: a `Video`'s stream and a `Sound`'s are checked in
  WebKit and Firefox.
- **As a consumer** (`npm run check:mcp-consumer -w @nulib/clover`, after a build; by
  hand, since it installs from npm's registry): `e2e/consumer/run.mjs` packs the package
  as npm would, installs the tarball in a folder of its own beside the server SDK at the
  lowest version the peer range allows, and there compiles and runs `check.ts`, a server
  shaped as one in use (four tools that show something and one of its own, cache hints,
  a wrapper around each handler, a Node server's compiler options), with a client at the
  2026-07-28 revision and one of the protocol before it. `-- 2.5.0` runs it on another
  SDK version. Run it before a release, and when `src/index.ts` or the peer range
  changes. It then starts the package's command, `clover mcp`, from that folder, as
  `npx` does, and asks it for its tools. On 2026-12-09 it passed on 2.0.0 and on 2.5.0,
  as `@nulib/clover-mcp`.
- The specs are CommonJS, as Playwright loads them (the package's default, as its
  `package.json` names no `type`), and take axe from the tree as Clover's do.
- Not checked here, and to be said so wherever the work is reported: any real host but
  Claude Desktop, and there only what follows. On 2026-12-09, before the app asked its
  server for anything, a Code session there was shown the Viewer, which could load
  nothing from iiif.io. On 2026-12-10, after Mat restarted Claude Desktop on that day's
  build, a Code session there called the tool for the Cookbook's book (0009), with no
  origin named, and the app told the conversation that it displays the Manifest and
  that "The viewer's own server read for it what it shows from https://iiif.io, which
  the page could not load from there itself." Mat saw it, in the dark palette the app
  then took from the host, which is what he asked to be changed. At 11:32 that day he
  restarted it on the build with the look, and a Code session called the tool for the
  same book with no `styling`: it answered that the Viewer was shown, with no look in
  its result, and the app told the conversation again that it displays the Manifest
  and that its server read for it. Mat saw it in Clover's own light look ("Yes, it's
  light"), with Claude Desktop following a system in its dark mode. At 20:29 that day
  he restarted it on the build that reads media and what the Map component loads, and
  a Code session called the tool, with no `styling`, for a `Video` and a `Sound` by
  their files (0003, 0002), for streaming media (a `Video` as `m3u8`) and for the Map
  component in a layout (0154): each answered that it was shown. A view runs only
  while its session is on screen: the app's window showed another session as the last
  three were called, and the server opened no socket and read no byte until Mat
  opened this one (watched from outside it, with `lsof` and `nettop`); and what a view
  tells the conversation reaches a session only with the person's next message. Once
  he had opened it, the Map component showed over Clover's own basemap, its relief and
  its place (he saw it; the server read `tiles.openfreemap.org` and
  `s3.amazonaws.com` for it), the view of streaming media told the conversation that
  the server read for it from the stream's origin, which the server read for 18
  seconds, and a media file was read from `fixtures.iiif.io` in parts, three at once.
  How the `Video` and the `Sound` showed, he has not said. The map the Body opens from
  its Map control did not show, small or expanded ("Loading through the server", "The
  Map component"). At 21:01 he restarted it on the build that hands that map its
  request, and at 23:34, and again at 01:38 the next morning, a Code session called
  the tool for the same layout, which answered each time that it was shown; the app's
  window was hidden both times, the server read nothing in the 15 minutes after the
  first, and what it shows there is not yet known. Not tried there:
  a look asked for with `styling`, which waits for a prompt of his that asks for one;
  a chat rather than a Code session; and, since it was built on 2026-12-30, a PDF. What
  Claude's frame lets one do was read as a header on 2026-12-10, and whether ChatGPT's
  starts a worker is not known: where it starts none, the person is told so, with the
  link. No view offers Full screen since 2026-12-17 ("Full screen, never in the
  conversation"); the suite's frames are not allowed it, as a host's sandbox seldom is,
  but where a test asks (`fullscreen=1`), to hold that no view offers it there either.
  The frames the suite holds are the test host's, by its five policies. A `Video` in
  H.264, as the Cookbook's are, is not in the suite, since Playwright's Chromium has no
  codec for one:
  Cookbook 0219's, opened at an annotation 42 seconds in, picked, with its words on the
  Body, was looked at by hand on 2026-12-09 in Firefox, muted and never played, over
  the network. No server built on 0.3.0 has been run on this version either: what the
  API promises one is held by the tests above.
- The server for coding agents, by hand on 2026-12-09: it answered on Node 20.5.0,
  20.15.0, 22.0.0 and 24.5.0, and read Cookbook recipes over the network (a Manifest, a
  Collection, one by `http:`, one that is not there). Claude Code 2.1.296 started it
  from a configuration given for one run and listed the two tools it then had; no model
  called them there. Claude Desktop has run it from `claude_desktop_config.json` since
  2026-12-09, where a Code session called the third tool and was shown the Viewer.
  Codex has not been tried with it. Say so wherever the work is reported, until it has
  been.

## The name, the icon and the plugin

- **The name** (Mat, 2026-12-13: "Yes, rename it"): Clover, then the homepage's headline
  (`homeHeadline`, `docs/lib/site.ts`, "An open IIIF viewer for research and discovery.",
  "open" since 2026-12-14, Mat: "adress everywhere."), less its period. From 2026-12-09
  it was Clover and the homepage's line, as Mat named it then
  ("I want the plugin to be called `Clover - Design a user experience rooted in IIIF` and
  have the clover icon/logo"), until the line changed on 2026-12-13. A name Mat gives
  stays his to change. It is the server's `title` (`SERVER_TITLE`, `src/server.ts`) and
  the plugin's `displayName` (`plugin/.claude-plugin/plugin.json`). The server's `name`,
  `clover-mcp`, and the plugin's, `clover`, are for programs and stay, as do the
  addresses the app and the server share (`ui://clover-mcp/viewer`, `clover-mcp://web/`),
  which a host may have kept: neither the move into `@nulib/clover` (2026-12-12) nor the
  new title changed them. `src/plugin.test.ts` holds the title to the headline as it is,
  so a change to the headline fails it until Mat says whether the name follows, and the
  manifest to the server, to the package's command and to the holder its `LICENSE`
  names. A new title is a change a host shows: it gets a changelog entry.
- **The icon** is the site's, Clover's Next control (`app/icon.svg`), never a mark of
  its own. `npm run build:icons` draws it as `plugin/icon.png` too (128 pixels, round),
  and the server gives it inline, one PNG as a `data:` address (`SERVER_ICON`,
  `__APP_ICON__`), as Claude's documentation says it takes one: a PNG or a JPEG of 64 to
  128 pixels, under 10 kB, never fetched from an address, an SVG removed.
- **The plugin** (`plugin/`) starts the package's command,
  `npx -y @nulib/clover@latest mcp`, so it runs only once a release of Clover has it, and
  has the server's skills as files (`plugin/skills`), which Claude Code finds by itself. It
  has no `version`, which is Mat's (`claude plugin validate` warns of that alone).
  Nothing lists it and it is installed nowhere: whether a plugin is how Clover MCP is
  given out is his. Not verified: that Claude shows a server's `title` or `icons` for one
  started from `claude_desktop_config.json`, where it is listed by its key.

## Loading through the server

Mat, 2026-12-09, of naming an origin for the app as the server starts: "All items should
be viewable. there should not need to be manual process for allowed origin on items being
opened." So `--allow-origin` is never the answer for an item, and no one is asked to name
one. A server declares the app's origins as a host reads the page, before it knows what
will be shown, Claude Desktop drops the `https:` it declares for any item's sake, and
Claude's documentation says it blocks a framed page from a local server. So what the page
may not load, the app asks its server for, by a read of one of the server's resources,
which a host passes on (`app.readServerResource`). Built on 2026-12-10. Where a host
passes no read on, as ChatGPT's frames did not (2026-12-11), the app calls the same read
as a tool of the server's, for the app alone (`app.callServerTool`; Mat, 2026-12-12, of
that tool: "Yes, add it").

- **The address** (`src/wire.ts`): `clover-mcp://web/<the address, percent-encoded>`,
  with `?accept=` where the page asked for types and `range=` where it asked for a part
  of a file, its first byte and its last (`webUri`, `webRequestOf`). The server lists it
  by a template (`WEB_TEMPLATE`, `WEB_RESOURCE`), so its list of resources is still the
  app alone. A file of the app's own has an address beside it ("PDF.js", below).
- **What the server answers** (`readWeb`, `src/web.ts`): two contents, first what it
  says of the read, as JSON (`WebAnswer`: the status and how many bytes came, or one
  word for why nothing did, `address`, `private`, `large`, `slow`, `unreachable` or
  `page`),
  then the bytes with their type. A GET alone, through the guard: the public web and
  each `--allow-origin`, nothing of the user's sent, 16 MiB at the most
  (`MOST_WEB_BYTES`) and 30 seconds (`WEB_WAIT`). An answer that is not a success is
  passed on as it came, a page's words aside (below). A part of a file is asked of the web as a `Range`, and where
  the web answers with one (206) the answer says which byte it begins at and how many
  the whole file has (`from`, `of`); a part is 16 MiB at the most too, and over stdio
  7 MiB (`MOST_OVER_STDIO`, "A file that comes only whole", below). Where a redirect
  led the read to another address, the answer says which (`at`), and the app gives
  Clover a response that says where it came from (`Response.url`), as the web's own
  does: a playlist names its parts against it. A refusal never says how to allow an
  origin: that is said to whoever runs the server, never to a page.
- **A large file comes in parts where one answer does not hold it** (2026-12-30: a
  photograph of 8.6 MB ended the connection over stdio, and every call after it failed). A
  client lets go of a message past 10 MiB over stdio, so the command says what an answer
  holds there (`MOST_OVER_STDIO`, 7 MiB, which is 9.8 as base64; the server's `holds`), and
  refuses a longer one as `large`. The app then asks for the file in parts of 3 MiB and
  joins them (`inParts`, `viewer/src/through-server.ts`), up to 64 MiB (`MOST_IN_PARTS`),
  over stdio and HTTP alike. Of a site that gives a file only whole, the server reads it
  once and cuts the parts itself (`wholeFiles`, `web.ts`: eight files at the most, a minute
  each), as its own answer holds no more. A file past either limit is refused as before.
- **Only for a client that shows MCP Apps** (`showsApps`, `WEB_FOR_APPS`): any other is
  refused the read, so an agent with no app is given no reader of the web.
- **Never a web page** (Mat, 2026-12-14: "Yes, make them", put to him as the reader,
  served for everyone, would be an open proxy on Northwestern's AWS: any client may say
  it shows MCP Apps, and strangers could browse behind it). An answer typed `text/html`
  or `application/xhtml+xml` that opens with `<`, past white space and a byte order
  mark, is refused, `page`, and no more of it is read than tells it is one
  (`opensWithTag`, `src/web.ts`). Clover opens no web page, so every IIIF item stays
  viewable: JSON never opens with `<`, so JSON a publisher labels a page is passed on
  as it came; a failure that came as a page (a server's own page for a 404) is passed
  on as its status alone, as Clover reads a failure by its status; and what a redirect
  led to is what is judged, as it is what was read. A part of a file, asked for or
  answered (206), is judged by its type alone, as from its second byte on a page opens
  past its `<`, and only media and PDFs are read in parts (2026-12-14, found in
  review, where a range of a page from its second byte came back whole). One rule wherever the
  server reads for the app, over stdio, `--http` or hosted, so the three read alike. The app says
  why in its own words (`NOT_PASSED`, `MEDIA_WHY`, `viewer/src/app.ts`).
- **Clover's requests** (`webOrServer`, `viewer/src/through-server.ts`): the `fetch` the
  app gives Clover tries the web, and where that fails asks the server (`serverAsks`,
  "How fast a site is read"). An origin the server read is asked of the server from then
  on, so a tile costs one request, not two. That is every resource, an image's sizes and its
  tiles, annotations, captions, a transcript, a search and a model. What a publisher
  does not let other sites read (no CORS header) is shown the same way. A search is
  read as any request is, its words in its address and its answer JSON
  (`through-server.test.ts`; checked against Wellcome Collection's on 2026-12-17, by a
  read and by the tool, through the service for everyone). Only a service that answers
  gives results: the docs' mocks' searches (the catalog's, the newspaper's) are answered
  in the docs' pages alone (`MOCK_SEARCH`), the mocks being files on the docs' site, so
  in a conversation each says the search could not be completed, and the server does
  not answer them (Mat, 2026-12-17: "No, live services only").
- **How fast a site is read** (`serverAsks`; 2026-12-18, as Wikimedia Commons answered
  most of a view's pictures 429, too many requests, while each came one at a time from
  a Mac): as a site asks software to read it, every site alike, none named. Six at once
  in all (`MOST_AT_ONCE`, as a browser asks one host), and of one site two to start
  (`SITE_AT_ONCE`, Wikimedia's robot policy's most for its files), one more at once for
  each round of answers it gives in good health (a 5xx says it is struggling), up to
  six, so a large image's tiles still come quickly. An answer of 429, or of 503 that says how long (`again`, the server's word
  for its `Retry-After`, `src/web.ts`), slows the site: none asked of it for as long as
  it says, a second where it says not (`PAUSE`), ten at the most (`MOST_PAUSE`), then one
  at a time, never more than two at once again while the page is open, and what it
  refused asked once more, first, where it asked to be left no longer than that; its
  second answer is the one Clover hears. Only an answer to a read asked since the last
  such answer counts toward asking more. An address asked for again while it is read
  (the same types, the same part of a file) is the same read, for everyone who asked,
  let go only once all of them have: a map shows its Manifest's picture by each of its
  places, which was eleven reads at once of one picture. What came is not kept there:
  `imagesThroughServer` keeps pictures. The conversation hears each site that answered
  with an error, how many of the viewer's requests there and with which statuses, and
  a site is said to be read from only where something came (`answeredWithErrors`,
  `readByServer`, `viewer/src/app.ts`).
- **Pictures an element loads** (`imagesThroughServer`): Items', a placeholder's and a
  provider's logo are `<img>`, which no `fetch` covers. One that fails is asked of the
  server and given to its element as a `data:` address, then as a `blob:` one if that
  does not show, and is out of sight meanwhile (`data-asking-server`, `viewer.css`: its
  box kept, so nothing moves and no broken picture shows). It is heard by its `error`
  event, which WebKit sends a moment after it has marked a picture the policy refuses
  broken, as it is drawn: a part must not take such a picture away before then (Clover's
  `Logo` did, by decoding it, until 2026-12-17, so Safari showed no logo).
- **A `Video` or a `Sound` by its file** (`mediaThroughServer`, `viewer/src/media.ts`;
  Mat, 2026-12-10: "do video, sound, streaming media, and mapping."). A media element
  asks for its own file, which no `fetch` covers. One whose address the page's policy
  refuses (`securitypolicyviolation`, `media-src`, just before the element fails) is
  read through the server a part at a time (`MEDIA_PART`, 4 MiB, three at once) and
  given to its element whole, as a `blob:` address, or as a `data:` one where the
  policy plays that alone (which the page finds out once, with a tenth of a second of
  silence). The file is then the page's whole, so it seeks anywhere. Clover hears
  nothing of the refusal: the element's `error` is kept from it until the server has
  answered, and passed on as it was where the server reads nothing. At the most
  256 MiB as a `blob:` address (`MOST_MEDIA`) and 16 MiB as a `data:` one
  (`MOST_MEDIA_AS_DATA`): past that the page says why, and Clover that the file could
  not be loaded. The page's status says it is loading, then that it was loaded
  through the viewer's server (`loadingMedia`, `loadedMedia`, `mediaNotLoaded`,
  `app.ts`), and that line stays, so the page moves once and not twice. A `Sound`'s
  element is never in the document, as Clover keeps it out, and is followed all the
  same: the page follows `src` itself, on every media element.
- **Streaming media (`m3u8`, `mpd`)**: its player, hls.js for HLS and Clover's own for
  MPEG-DASH (2026-12-19), asks for its playlists or MPD, its parts and its keys through
  the `fetch` Clover is given (`request.fetch`), which is the app's, so each goes as
  Clover's own requests do (`webOrServer`): the web, then the server. That is Clover's
  doing since 2026-12-10 (`Canvas/media/streamLoader.ts`, released in 4.14.9): until
  then hls.js asked for them itself, and a page's `fetch` saw none. The element plays what the player feeds
  it through a `blob:` address, so a frame that plays no `blob:` media (`spec`,
  `closed`) shows no stream, and Clover says so. The app's media module leaves a
  stream's address alone (`STREAM`): its player asks for it, never the element.
- **A PDF** (`pdfsThroughServer`, `viewer/src/pdfs.ts`; 2026-12-30). Clover asks for a PDF
  whole and, where a page is wanted sooner, for parts of it, and each request says that a
  PDF is what it asks for (`Accept`, `src/components/Pdf/file.ts`). They are the app's
  `fetch`'s, so the web is tried, then the server, which is asked for the file in blocks
  (`PDF_BLOCK`, 1 MiB), through `serverAsks` as all else is. Clover is answered as a web
  server that gives parts of a file answers: with the whole, or the part it asked for, as
  the blocks that hold it come. So a PDF larger than one answer shows, and the page an
  answer is on shows before the rest of the file has come. No block of a view's is asked
  for twice.
  - A block is smaller than a media file's part, as nothing of an answer is had until all
    of it has come, and a page needs little of its file.
  - 256 MiB at the most (`MOST_PDF`, a media file's), told by the first block, whose answer
    says how much the file has. A server may give parts and not say so: the file is then
    read on until it has no more (416, which is told to no one as an error). And one may
    give less of a part than it is asked for: the rest of the block is asked for from where
    that ended, so no file is cut short, or refused, for it.
  - Every part is said to be of the address asked for (`Response.url`), wherever a redirect
    led: archive.org sends each request for one file to a host of its choosing, and Clover
    puts no file together from two addresses. Where the page was reading the file from the
    web itself until that failed, it is said to be of the address the web gave it at.
  - One the server never reads (too large, a web page, not on the public web) is answered
    as refused, 403, so Clover says at once that it could not be loaded. One that only
    failed to come is answered as to be asked for again, 503, which Clover does four times
    more, over 15 seconds. Given an error in place of an answer, Clover asks the web why,
    and where a host lets the page reach the PDF's site it would give up on a PDF that the
    site lets no page read.
- **A file that comes only whole** (`wholeFiles`, `src/web.ts`; 2026-12-30). A site may
  answer a request for a part with all of the file, and never say how large it is, as
  Wellcome Collection does of its PDFs (`https://iiif.wellcomecollection.org/pdf/b18035723`,
  10.2 MB). The server reads it, 16 MiB at the most, as of any answer.
  - It has to come within the server's 30 seconds (`WEB_WAIT`), as any answer has: 10.2 MB
    takes a line of 340 kB a second, 16 MiB one of 560. On a slower line it is asked for
    five times, and then could not be loaded, with Open. A block of a file given in parts
    takes one of 35.
  - Over HTTP it passes the whole on, and the app takes it as it came.
  - Over stdio one answer holds 7 MiB of a file at the most (`MOST_OVER_STDIO`, which
    `bin.ts` gives the server as `holds`). The MCP SDK's client there takes no message past
    10 MiB, a file is a third longer as base64, and it hangs up on one: that PDF, passed on
    whole, ended the connection, and everything asked after it in the conversation failed
    (reproduced with client 2.5.0). So a larger file is passed on by the part asked for, as
    a site that gives parts answers (206, `from` and `of`), and kept in memory a minute from
    the last part asked of it, eight such files at once at the most, so its site is asked
    for it once.
  - It is every file the app asks for in parts: a PDF, a `Video` and a `Sound`, and an image
    or a model once it has been refused whole ("A large file comes in parts", above).
  - Nor is the hosted server, which passes such a file on whole, as over any HTTP, and
    keeps nothing from one request to the next. A bridge that gives its answers to a client
    over stdio (`mcp-remote`) may end that connection the same way. Not tried.
- **PDF.js, which reads one** (`src/viewer-files.ts`, `viewer/src/own-files.ts`; the same
  day). The page holds none of it ("Build"). The loader asks for each file of it as a view
  first needs it, by the same two ways, at `clover-mcp://viewer/<the file's name>`
  (`fileUri`; `FILE_TEMPLATE`, `FILE_RESOURCE`), and is answered as a read of the web is:
  what came of it, then the file. Most PDFs take three, 1,424 kB, in answers of 1.9 MB
  together, the largest of them, the worker's, 1,622 kB. A scan's picture may take one more,
  that unpacks it, and Japanese in a font the PDF does not hold, that writing's tables.
  - **Nothing but PDF.js's files, by the names Clover's build gives them** (`fileOf`). Any
    other name, or a path, is refused, `address`, so this is no way to a file of the
    computer, the package or the function. And only to a client that shows MCP Apps.
  - The server reads each from the package's web components, or from beside itself on AWS
    Lambda. A name has a hash of what the file holds, so a page a host kept from an earlier
    release is given that release's file or none (404), never another version's.
  - **Its worker starts from a `blob:` address or not at all** ("What a host's policy
    allows"). Where a frame starts none, or the server did not give PDF.js, its worker or
    the decoders that start with it, which no PDF is shown without (`READS_PDFS`), the page
    and the conversation say which of the two it is (`pdfNotShown`, `NoPdfJs`, `app.ts`),
    and Clover, in the PDF's place, that it could not be loaded, with Open, the host's to
    open. Where the PDF's own site answered with an error, Clover alone says it on the page,
    and the conversation is told the answer beside that the PDF was not shown. Clover asks
    for a worker once, so the first PDF finds out, once PDF.js has come.
- **The Map component**, the same day as media and the same way: MapLibre asks for a basemap's
  style, its tiles, sprites and glyphs and a source's data through `request.fetch`,
  its worker's requests too (`Map/mapRequests.ts`), and a georeferenced image the Map
  lays over the ground is asked for through it and decoded from what it answers
  (`Map/overlayImage.ts`). So a navPlace feature and a georeferencing annotation show
  over Clover's own basemap in a frame that reaches none of the origins they come
  from. Its worker starts from a `blob:` address, so in a frame that starts none
  (`spec`, `closed`) the Map component shows nothing, and Clover says so. The pictures
  in its list are elements, and come as Items' do. Every map Clover shows is handed
  the request, the one a Body opens from its Map control too (`Canvas/PlaceBox`). That
  one had none until the evening of that day, when in Claude Desktop it said it could
  not be shown, small and expanded, beside a Map component that loaded (Mat: "the map
  inset seems to fail -- as well as when expanded. however the map component itself
  seems fine..."): a map given its places asked the web itself, which the frame
  refused. In `@nulib/clover` such a map now takes the request as a prop that is never
  optional (its `AGENTS.md`, "Every request to a server goes through `cloverFetch`").
- **What the conversation is told** (`viewer/src/app.ts`): that the server read for the
  page (`readByServer`), or which origin it did not read and why (`notReadByServer`,
  `NOT_PASSED`), each origin said to be data. A refusal the server may make good is
  held for `SERVER_GRACE`, so the page never says an origin was refused and then shows
  what is there. What is asked for one result is never counted for the next (`turn`).
  A PDF that could not be shown is said as its own view says so, until it shows or goes
  (`UNSHOWN_PDF`), and PDF.js's files are never said to be read: they are no one's work.
- **The tool** (`WEB_TOOL`, `clover_read_web`, `src/wire.ts`): given the address a read
  is given, of the web or of a file of the app's own, as `uri`, it answers with what that
  read holds, in its result's `_meta`
  (`WEB_META_KEY`, `webResult`, `src/web.ts`), which a host hands the app and no model,
  and with a line of text that says nothing of the web. Its `_meta.ui.visibility` is
  `["app"]`, so a host offers it no model, and `instructions()` names it to no agent. It
  refuses a client that has not said it shows MCP Apps, as the resource does, as an
  error with `WEB_FOR_APPS`.
- **Which way the app asks** (`throughHost`, `viewer/src/through-server.ts`): until one
  way has passed an answer of the server's on, the app tries each in turn, one the host
  said it passes on first (`serverResources` for a read, `serverTools` for a call), then
  the read, then the call. A way that passes nothing of the server's on before any answer
  has come by it is not tried again; once one has, it alone is. A way the host said it
  passes on, or that has passed an answer on, is waited for `SERVER_WAIT`; any other,
  `TRIAL_WAIT`.
- **Tried in ChatGPT** (2026-12-12, through a quick tunnel, the app added there again
  at its new address): the Cookbook's book (0009) showed whole, its first view, the
  spread after it and a zoom, every picture by a call of the tool that ChatGPT passed
  on (`backend-api/ps/mcp`), each answered, the result's `_meta` handed to the app
  whole. ChatGPT took `https://*` without refusing the server, but its frame did not
  load iiif.io itself. Its settings list `clover_read_web` beside the other three tools,
  with nothing that says whether its model is offered it: that is not known.
- **A host that never said it passes a request on**, by either way, is asked each way
  once all the same, waited for `TRIAL_WAIT`, and never again if nothing comes (`deaf`):
  the refusal is then said as the browser gave it.
- **Not reached this way**, each said on the page, and what the host refused to the
  conversation: a `Video`, a `Sound` or a PDF whose file is larger than those sizes;
  streaming media, the Map component and a PDF in a frame that takes no `blob:` address; a
  stream in a browser with no Media Source Extensions (an older iPhone's), which
  plays it itself, as an element asks; a stream's part, or any other one answer, over
  16 MiB; and anything that needs a sign-in. Each loads where the host's policy lets
  the page reach its origin.
- **An image whose provider controls access** (IIIF Authorization Flow 2.0, which
  Clover asks for since 4.14.0) shows Clover's own prompt, as on any page. The flow
  opens the provider's page in a new tab and asks for a token in a frame of its own,
  and a host's sandbox or policy may refuse either: Clover then says that the browser
  blocked the new tab, or that access was not granted (`core/auth/check.ts`,
  `flow.ts`). Its advice to allow pop-ups is no help in a frame, where the tab would
  be the host's to open, as a link out is. Not tried in a frame, the test host's or a
  real host's: the suite has no such resource.
- **A server of someone's own** (`CloverUIResource`) has no such resource: the app asks
  once, is refused, and says which origin the host refused, as before. Nor does it give
  PDF.js's files, so a PDF there is its link to open, and why (the README says so). Giving
  the library either read is an addition to its API, and Mat's.
- **Claude Desktop** (18.57950.2: its own code read on 2026-12-10, and one item tried
  there that day, which showed: "Tests", "Not checked here"). Its page tells an app it
  passes reads on to a local server, and its client has said it shows MCP Apps. A
  server in `claude_desktop_config.json` is Claude Desktop's own to run, for a chat and
  for a Code session alike, and a read goes on to it whatever its address. A server that a
  Code session's own Claude Code runs (its configuration, a plugin) is sent only the
  address a tool names for its app: there the app's reads, PDF.js's files too, are refused, and
  a tool an app calls is checked against Claude Code's permissions. A restart reads
  the page again: the one tried on 2026-12-10 said what only that day's build says.
  Not known: whether its frame shows a `data:` or a `blob:` picture (Items' pictures
  were not checked there by data), how large an answer it passes on, and whether it
  reads the page again without a restart once the build changes.
- **Tried by hand** on 2026-12-10, in the test host under `closed`, in Chromium, over
  the network: the Cookbook's book (0009), plain image (0001), Collection (0032), model
  (0608) and its picture of a place (0240), a Presentation 2 Manifest of the Bodleian's
  and a Manifest of etu.wiki's each showed, with nothing declared for it. A `Video`
  and a `Sound` by file (0003, 0002, 0219) did not, as the app then stood, and the
  page and the conversation said which origin was refused.
- **Tried by hand again** that day, once media and the Map component were read this
  way, in the test host under `claude`, over the network, headless, muted and never
  played. The Cookbook's `Video` by its file (0003: 572 seconds, read in 19 parts)
  loaded in WebKit in 19 seconds and in Firefox in 22, and its `Sound` (0002: 33
  minutes, 8 parts) in WebKit in 10; Playwright's Chromium has no codec for either.
  Streaming media, a `Video` of Northwestern's Digital Collections (671 seconds, in
  MPEG-TS), loaded in WebKit and in Firefox in 4 seconds. And the Cookbook's navPlace
  recipe (0154) in a layout with the Map component was `ready` over Clover's own
  basemap in Chromium, WebKit and Firefox in 9 or 10 seconds, its style, tiles and
  glyphs read from two origins nothing declared. Each told the conversation the
  server read for it. In Claude Desktop the four were called that evening ("Tests",
  "Not checked here"), where the map the Body opens from its Map control did not
  show. In the test host, the same way, 0154's said "The map could not be shown.",
  small and expanded, beside a Map component that was `ready`; once Clover handed it
  its request, it was `ready` both ways in Chromium, 89 reads passed on to the server.
- **Two PDFs, over the network** (2026-12-30; `live.spec.ts`), each on a server that lets
  no other site read it, neither of which had shown a page in a conversation that morning.
  In the test host under `claude` and under `spec`, in Chromium, WebKit and Firefox,
  Douglass's _Narrative_ at the Internet Archive (142 pages, 4.9 MB) opened at its page 25
  in 5 or 6 seconds, and NASA's mission report of Apollo 11 (230 pages, 12.5 MB) at its
  page 131 in 8 or 9: Clover needs nearly all of that file to open it. Under `named` and
  `closed` each was its link, with the host said to be why.
- **Mat's to confirm**: that the server reads the web for the app, and with it what a
  publisher does not let other sites read; its 16 MiB and 30 seconds; a media file's
  most, 256 MiB as a `blob:` address and 16 MiB as a `data:` one, and its 4 MiB parts,
  three at once; a PDF's most, the same 256 MiB, and its 1 MiB blocks; the line that stays
  on the page once a file was loaded through the
  server. The tool only the app may call, where a host passes no read on, he agreed to
  on 2026-12-12 ("Yes, add it"), with `https://*` in the declared domains. And in
  `@nulib/clover`, each a choice made to build it: that MapLibre's requests are given
  the page's `fetch` alone, never the request's credentials or headers, as a
  basemap's server is not the resource's; and that a georeferenced image is asked for
  through that `fetch` with the request's own settings.

## A layout fitted to the question

The plan's fourth phase (Mat, 2026-12-12: "Start phase 4"): "The server fits the layout,
by rules, from four things. A model never writes markup." `clover_preview_layout` takes
`needs` (what a question needs, as `clover_suggest_layout` reads needs), `search` (words
to search a resource for) and `resources` (several), and, with no `layout`, fits one.

- **The fitter is the docs' engine's** (`docs/lib/compose/fit.ts`, through `engine.ts`):
  plain data in, a layout out, the rules in its header. Its arrangement is shared with
  `clover_suggest_layout` (`arrange.ts`), so a suggestion and a fitted layout lay out a
  part alike, and a suggestion for a resource whose kind decides its layout (a
  Collection, annotations given as the resource, a book to read) gives the fitter's
  (2026-12-18: the testing of that day found the two answering one resource apart). The
  server reads each resource once, for its structure (`structureRead`, which reads an
  AnnotationCollection's first page too, and, where a need asks for a work's words
  (`asksForWords`) and it says none, up to three of the pages of annotations it names,
  `MOST_SAMPLED`, all with the server's own `fetch`), fits, and keeps what it read for the
  view. What those pages say is counted and never told to the model.
- **The rules are worked questions** (`docs/lib/compose/fit-questions.ts`): for each, a
  question, a resource from the docs' mocks and the layout it gives, held by
  `fit.test.ts`, and drawn live at the widths hosts give on `/test/fit`
  (`docs/components/FitQuestions/`), where Mat judges each before its rule is kept. A
  new rule is a new question there.
- **What is presented is in the Document template, and what answers in Default** (Mat,
  2026-12-18: "MCP should lean toward the Document viewer rather than default for MCP
  responses that do not require composing. There may be exceptions but in general the
  document viewer is better as it gives a wider view for presented images, media,
  etc..."): a resource by itself, or the Viewer named with no template, is in Document
  (`PRESENTING`, `fit.ts`); a view opened at an answer, at a place (`at`), at places to
  compare, by a content state given as the resource, or running a search for an unnamed
  Viewer, is in Default (`ANSWERING`), since Document does not yet open a recording at a
  content state's time, show a picked annotation's words, or open its aside on a search
  its Root runs (each tried in a frame that day). A resource by itself is fitted too, by
  the rules below, but for a Manifest only to look, which says no rule.
- **What an answer says is beside the picture** (2026-12-30; Mat, of an album page shown
  as four images, its reasons given in a layout of parts: "this is a great layout for
  answering questions but I'd like more narrative context for these in the future. why are
  these four slides here?"). Annotations made in the conversation were in Default until
  then, folded at the foot of its Panel, under the whole record, and with a part of the
  record in `needs` they were nowhere, though the answer said they were added: each was
  seen in a picture of the view, and in no answer. They are fitted now (`annotated`,
  `fit.ts`), first beside the Body, over `Summary`, `Metadata` and the credit or the parts of the
  record asked for, or in a Panel opened on them where another section is. A layout, a
  template or the Viewer named is what is shown. Where a view goes to each of up to eight
  Canvases (`SEEN_TOGETHER`) and no annotation is on some, the answer says which
  (`unsaidCanvases`), by figures alone, so that the model can say why each is there: not of
  a `paged` or `continuous` work, which is read through. `annotations`, the server's
  instructions and the composing skill ask for the same. Two limits are the parts' own, and
  Mat's to change: `Annotations` lists a work's own under each Canvas before those added,
  with nothing to say whose each is, so the first of these is picked and in sight, but not
  first.
- **On a phone, what is read goes under the picture** (2026-12-30: the annotations, a
  search's results, the record and its credit were behind the panel's button there, in the
  conversation and on exported pages, with nothing on the page to say so). It is these
  layouts' own rule, not the Split's, which floats a pane that does not fit, or hides it
  behind its toggle, by Mat's decision of 2026-12-04 ("stacking shold not be a thing.
  neither should a split that disappears completely"). `Split` is as it was: a pane after
  the view that holds only what is read, with no `float` of its own (`readUnder`,
  `docs/lib/compose/nodes.ts`), is given `float="never"` and its layout's stylesheet makes a
  column of a row that is too narrow (`UNDER_CLASS`, `src/sheet.ts`), a long list in a box
  of 24rem that scrolls. The panel's toggle still shows and hides it. With the annotations
  listed there, one's label over the picture waits for a pointer or for focus, as it covered
  the top of what it marks, and is in the list, picked.
- **More than four resources are one Collection made of them** (`gatheredOf`,
  `collectionOf`): each member by its address, its label bounded and its picture kept
  where it is on the web, the Collection's id `urn:clover-mcp:collection`, as no address
  answers for it, and its label the call's `title`, else made of its first items'
  ("Titles"), shown in the Gallery, or,
  where a part was asked for, as a CollectionSelect over the layout. A member given as
  JSON has no address to be one by, and is refused, saying to give the Collection whole.
- **Each member of it has a picture wherever its resource has an image** (2026-12-30,
  Mat, of eight watercolors from the Art Institute of Chicago, eight blank tiles: "note
  that thumbs didn't come through on this one"). Clover shows a member by the `thumbnail`
  its Collection gives it, and reads a member only as it opens, so one the resource does
  not name is found here (`tileOf`, `pictureIn`): its first view's `thumbnail` where it
  has an image service, else the first image that view paints, else that `thumbnail` at
  the one size it comes in (the V&A's, 100 pixels wide, were a blur in a tile of 200: seen
  in a picture of an exported gallery, and told by no answer), else, for a recording, its
  placeholder's or its accompanying Canvas's. Each, its own `thumbnail` too, comes with its
  image service where it has one, so Clover asks it for a size that fits. An image painted
  with no service is never given: it may be the full image, as the Cookbook's list has it
  (`scripts/build-cookbook.mjs`). The answer gives each one's `thumbnail` beside its
  address, since a gallery to export is a Collection the model writes: its address and its
  service's, as a Canvas's `id` is given, with IIIF's own names beside them, and none of
  the resource's words. A Collection given whole whose members have none is told so, with
  how many (`tileNotes`, `layout.ts`), by the preview, the code and the export alike;
  nothing is fetched for it, as for anything given whole.
- **Annotations given as the resource are shown where Clover opens them** (Mat,
  2026-12-12: "yes build fit rules", then, judged on `/test/fit`, "keep them"), whatever
  is asked: georeferences alone by the Map by itself (rule `map`), every image over one
  map; on two Manifests or more, the Gallery, a cell for each, each opening in its
  Manifest; on one, the Body beside Annotations. A Collection is the Gallery, whatever
  is asked of it.
- **What sits beside the Body has a toggle, and closes by a drag** (Mat, 2026-12-12:
  "lean into building panes with visible toggles and ones that can be dragged to close
  using the split."): a `<clover-panel-toggle>` among the Body's controls names its
  pane by its `id`, and the Split's handle dragged past half the pane's narrowest shuts
  it, focus going to the toggle. The element keeps whether it is open itself, so the
  view says no more than the layout's HTML; side by side, each copy's pane takes its
  number (`annotations-pane-1`), so each toggle names its own. Its name is Clover's
  "More information", in Clover's interface language (Mat, 2026-12-12: "Keep it"),
  never a `label` of the layout's, which would be in the page's language.
- **Every layout of parts, fitted or given whole, looks as Clover's templates do** ("How
  a layout looks", below): the fitter arranges, and writes no space of its own.
- **What a resource cannot meet is said** (`fitted.unmet`), and so are needs Clover has
  nothing by (`fitted.unknown`, with what each might have meant); the answer's `fitted`
  gives the rule and a sentence of what is shown and why. What Clover reads only as it
  opens it (a Collection's members, the Manifests annotations are on) may meet a need,
  so a note says it is not known to be met, never that it is missing.
- **What its record says goes beside the Body too**, where its details are asked for
  (the worked questions `record` and `record-panel`, 2026-12-22): its summary, its facts
  and its rights, or the one of them asked for, and its credit always, which IIIF has
  whoever shows a work show with it, as text of their own in a pane that scrolls
  (`recordOf`); with a part above, the Panel, whose About says them.
- **A box that scrolls is reached by the keyboard** (WCAG 2.1.1): Clover's lists and the
  Panel take focus themselves, and a box of words alone takes it for them, a group named
  "Details" (`reachable`, `docs/lib/compose/space.ts`), as Safari never gives a box that
  scrolls focus, nor did Chrome before 130. The app gives a plain element `tabindex`
  only as "0" and `role` only as "group" (`ONLY`, `viewer/src/elements.ts`).

Waiting on Mat, each a default chosen to build it: the inputs' names (`needs`,
`search`, `resources`); the other rules, as he judges each on `/test/fit` (he kept the
annotation and Collection rules of 2026-12-12); Document from eight paged views, and
Default where a view opens at an answer (2026-12-18); the
side's golden share (38.2%, 14rem to 24rem); and a CollectionSelect over the layout for
more than four where a part is asked for, where the plan has "a select to move among
them" and its table the Gallery.

## How a layout looks

Mat, 2026-12-22: "I'd like to improve clover mcp's ability to style. this should follow
some of our basic rules from the default, document, and gallery components. it should be
grounded, legible, white space focused. use splits/panes when necessary. should adopt
color, should adopt fonts. there should be obvious hierarchy and relationships between
components. use spacing to suggest this as golden ratio spacing in clover does." Until
then a layout's parts were all `m` apart (Mat, 2026-12-18: "we need to respect the golden
ratio spacing using in document and default templates"), its title no larger than its
text, and a record's facts ran on as text. It is the engine's doing and never a model's to
remember: a model gives the parts, in the order they are read, and Clover makes them look
so, in a conversation, in the code and in an export alike. The root's `AGENTS.md` ("Layouts
look as Clover's templates do") has it whole; what is the server's and the app's:

- **Its spaces are its own** (`spaced`, `docs/lib/compose/space.ts`), written into its
  elements' styles as it is written, so the app has nothing to add but the room around it.
  What belongs together is nearer than what does not, in a `div` of its own. Side by
  side, each view starts where the next one does, however many lines the titles over them
  take: what is over the view is a row of the grid they are all in (`subgrid`). The number
  over each is in room its cell keeps, and no row (`numbered`, `preview.ts`;
  `viewer.css`): with a row of the cell's between the two grids, Firefox left 18 pixels
  too many under each title. A browser without `subgrid` sets each in a column. A grid of
  the layout's own whose boxes each have something over their view is set so too. Side by
  side or one under another, works are farther apart than anything in either. The view's
  pane is the larger where a layout says no size for one.
- **Parts with no Root have a box that stands for it** (`boxed`, the same file), which the
  sheet and a look are found by. In a conversation each loads by itself, so the app gives
  each what it gives a Root (`LOADS_ALONE`, `viewer/src/elements.ts`), the server's `fetch`
  among it: until 2026-12-22 a Map by itself, or a Canvas of its own, never loaded there.
  Such a part sends no word of what it shows, but has it on the page, so the app reads it
  there (`data-status`, `follows`, `app.ts`), never from its address, which may answer and
  have nothing of the kind, a Timeline given a book. Items and a Map alone say nothing of
  it: Items show nothing, and a Map the world with no place on it, drawn and ready. So what
  either was given says it for them as it answers, where it fails or is not IIIF, and the
  page's own line says so too (`NOT_LOADED`). A Root with such a part in it is one view
  still, as tall as one (`data-beside`).
- **Its words are the page's** (`src/sheet.ts`), since a part takes its size from the page
  (Mat, 2026-11-01: "leave size to the page"). It is plain text the app's `main.ts` puts
  first in its head, the engine in an export's page and in a layout's stylesheet, and the
  docs around a layout they draw, so a change to it is made once. All of it is in Clover's
  own layer, and what is a page's to say, a title's size, has no weight there, so a page's
  own rule comes first, and a layout's own `style` before both. An element of Clover's has
  that `style` and shows its words inside, so the sheet has them take its size and its
  color (`sized`, `HEADING_IN`), as React's part has them. It adds nothing to the
  templates: no frame, fill or shadow, no color but the tokens. It never reaches into a
  Panel, nor into the Viewer, whose look is found by a class of its own (`LOOK_CLASS`).
- **A list beside the view goes in a Split**, as the templates have it, and the pane
  scrolls in itself. The server's instructions say so, and an answer's note says where a
  layout has one under the view or in a row beside it, with the Split to write
  (`listNote`, `docs/lib/compose/layout.ts`): said, never changed, as a short list may be
  well where it is.
- **A look is a site's own** where a person asks for one: its ground, its text, its accent
  and its fonts (`styling`, "Showing in the conversation"), each held to WCAG's contrast.
  An open font loads: a page asks jsDelivr for its stylesheet, and the app its files
  through the server (`src/fonts.ts`), so the frame needs no address allowed for it. A font
  that is not open shows where a person's computer has it, and a note says so.
- **What to look at after changing any of it**: the same layout in a conversation, in an
  export and beside the template it is nearest, at 1280, 720 and 390 pixels, light, dark
  and on a site's ground. `space.test.ts`, `stylesheet.test.ts` and `look.test.ts` hold
  what is written, `preview.spec.ts` what a browser makes of it.

## The skills it comes with

Mat, 2026-12-22: "I want to take all findings and document for future usage by users of
clover mcp. build it into the deployed code base", then "the findings should be rules and
developed skills.", "for styling", and "this skills should plugin automatically when
someone uses clover mcp". A finding becomes a rule of the engine's wherever one can hold it
("How a layout looks"), since a model never has to remember that. What is left for a model
to decide is in four skills:

- `composing-clover-layouts`: whether to compose at all or show the Viewer; the parts in
  the order they are read, the title once and first, the picture largest, a record or a
  list beside it in a Split, a way to every Canvas, the credit whole; works side by side;
  where the page's own words go; and what to leave to Clover.
- `storytelling-with-clover` (Mat, the same day: "I'd like one that also does a scrolltelly
  (information load / blog like post)"): a story in passages, each its words and the place
  in the work they are about, which the picture goes to as they are read; the list it is
  given as; places chosen by looking and never guessed; words that hold without the
  picture; and one story across several works.
- `styling-clover-layouts`: what a person says and what to give for it, what stays
  readable, a band of color, fonts by kind, keeping the look from one answer to the next,
  and each fault with how to put it right.
- `exporting-clover-pages`: how far a person wants to go, what to look over first, a link,
  a page online and what to say of it, annotations by themselves, a site they have, which
  files to give, and changing a page later.

- **They come with the server, and there is nothing to install.** `src/skills.ts` gives
  them by the MCP Skills extension (SEP-2640, `io.modelcontextprotocol/skills`, through
  the SDK's own `SkillsExtension`), as resources, `skill://<name>/SKILL.md`, each listed
  with what it is for, so an app that reads a server's skills finds them as it connects.
  On 2026-12-22 the extension's own table of clients had ChatGPT in part, as it builds a
  plugin from a server, and none of Claude's apps. So the server tells a model of them too
  (`instructions`, `server.ts`: their names, when to read one, how to ask for one, and the
  heart of them in a sentence, as half of the first calls Claude made in the test
  conversations were the preview, which hands on none), and hands one over with the answer
  it bears on (`skills` in a suggestion's answer): how to compose with each layout of
  parts, how to tell a story in its place for one that moves its picture, and a skill whole for a need that asks for it, in a person's words ("our library's
  colors") or by a word (`SKILL_WORDS`). How a need asks is the engine's
  (`docs/lib/compose/skills.ts`), the text this server's (`runTool`'s `skills`), handed on
  without its front matter and with each layout on one line (`passedOn`). The plugin has
  the same files where Claude Code looks for a plugin's (`plugin/skills`).
- **The files in `plugin/skills` are the source**, a folder each in the Agent Skills format,
  `SKILL.md` with a `name`, its folder's, and a `description` that says what it is for and
  when to use it. The server carries their text as a module, `src/skills.generated.ts`,
  written by `npm run build:skills -w @nulib/clover` (`build/skills.mjs`) and committed:
  never edit it by hand. It is no part of the build, so a folder changed and not written is
  a failing test and not a silent difference.
- **How they are written**: for a model at work with a person, in plain words, in whole
  sentences, each rule with its reason where it has one, for any library's, museum's or
  archive's material and for no one collection (its layouts' addresses are
  `example.org`'s). A skill says what to give and never how Clover does it. It is read in an
  answer, so it is short: 7,000 characters at the most as one has it, with a layout wherever one says it
  sooner than words.
- **`src/skills.test.ts` holds them to Clover**: the format; the module to the folders;
  each layout checked, and exported with no note; each part, prop, font, file, size and
  `styling` key named in them to what is there; and what a client is given, by the
  extension's own client, its digest verified. `docs/lib/compose/skills.test.ts` holds what
  asks for each, and what does not: the painter's palette and a baptismal font ask for no
  look.
- **What it records** says whether they are asked for: a need that asks for one is in
  `asked` by the skill's name.
- **After changing one, try it with Claude**, the same words with the skills and without,
  and look at what each made at 1280 and 390 pixels. A model reads a rule and still leaves
  out what it does not see a reason for, so what most needs to hold belongs in the engine.

## The service for everyone

Northwestern University Libraries serves the server for everyone, at
`https://clover.iiif.library.northwestern.edu/mcp`, so a person adds Clover to an
assistant with the address alone (Mat, 2026-12-13: "if it is too complex or too many
options, then users will be turned off. if they can connect "oh! I have claude!"-- and
do a simple integration, then we will have a better success"; "clover is already being
hosted in our aws account at NUL. so we shoiuld just continue to go there. we already
use cloudfront there. no need to think through tiers. we'd likely just tack onto our
current plans."; and, of the plan, "do it. make sure we keep it simple and bullet
proof."). It has the fewest moving parts: one Lambda function at one path of the docs'
CloudFront distribution, with a small WAF in front of it (Mat, the same day: "Yes, add
it"), no database and no other service (`terraform/mcp.tf`; `terraform/README.md`,
"Clover's MCP service", which says how it is applied, checked, turned off and rolled
back). Until Mat applies it and the first
deploy runs, the address answers nothing.

- **The service** is `src/hosted.ts`: the ready server, `createCloverServer`, at one
  path, `/mcp`, with no secret in it, and a fresh server for each request, so nothing is
  kept from one request to the next and any of the function's instances answers any
  request. At the 2025 revisions a session's id carries what the client said of itself
  as it connected, whether it shows MCP Apps (`apps.` or `plain.`), then its name and
  version, where it gave a name, then 16 random bytes (`sessionIdFor`), and the next
  request's server is told them, and the revision its client speaks (`client`,
  `clientInfo`, `revision`, `CloverServerOptions`; `clientOfSession`,
  `clientInfoOfSession`), so each call's record names the app it came from ("What it
  records", below). An id made before the name was in it (4.15.3 and earlier) is still
  read; rolled back to such a release, the service reads none with a name, so each
  client opens a session again, once. An id it never made is a session gone (404), so a
  client opens another. At the 2026-07-28 revision each request says it itself (`createMcpHandler`).
  Each answer comes whole, as JSON, as over `--http`. A page in a browser is refused
  unless it is one of the computer's own (`originValidationResponse` with
  `localhostAllowedOrigins()`), with no CORS headers, and a GET is 405. What it reads is
  as the command reads: `guard.ts` and `readWeb`'s limits, the public web alone, a
  refusal offering no flag, which nobody there could give (`hosted`). It says
  that its tools and resources never change (`listChanged: false`, `server.ts`), so a
  2026-07-28 listen (`subscriptions/listen`) is acknowledged and closed at once. Said
  otherwise, as the SDK says by default, the SDK holds a listen open, and each would
  hold a function, one of `mcp_concurrency`, for all of its time (2026-12-14, found in
  review).
- **CloudFront's header.** CloudFront adds `x-clover-from-cloudfront` to each request it
  passes on, a secret Terraform makes, and the service answers 403 to a request without
  it. A function URL is public, and an origin access control cannot sign a POST's body,
  so the header keeps the URL of use through CloudFront alone.
- **The function** is `src/lambda.ts`: the service behind a function URL that streams
  (`RESPONSE_STREAM`, `awslambda.streamifyResponse`), as Lambda holds an answer handed it
  whole to 6 MB, and a read for the viewer app comes to 22 MB. The header's value is its
  environment's `CLOVER_FROM_CLOUDFRONT`; without one it answers 503, and logs why each
  time. It lets go of a request 5 seconds before Lambda would stop it (`deadlineOf`), so
  anything still being answered then ends, and a header the web's `Headers` cannot hold
  (a character past 255) is left out, never failing the request before it is read. An
  answer with no body (the 202 a notification is answered with, a 404) is given one
  byte, a line's end, typed `text/plain` where it says no type (`answerInto`; Mat,
  2026-12-17: "Fix it in 4.15.3"): a function URL sends what streams in chunks, and for
  an answer with none it may never send the chunk that ends it
  (aws/aws-lambda-nodejs-runtime-interface-client#95), so CloudFront waited out its
  minute (`origin_read_timeout`) and broke the answer off, though the function had ended
  it at once. Saying its length was 0 (4.15.2) did not help: the function URL renames
  the header (`x-amzn-remapped-content-length`) and sends the answer in chunks all the
  same. The byte bends MCP's "202 … with no body", but a client sets aside what a 202
  holds. The SDK's own client (`@modelcontextprotocol/client` 2.5) reads it to its end
  first, so its `connect` had waited out the minute too (60.5 s, 2026-12-17). A 204 or
  304 is given none, as HTTP has it. No entry names it ("Build"): whether to export the
  service, for others to serve, is Mat's call.
- **Its faults reach Mat.** A request answered with 500 or more, or one that threw, is
  reported once (`onerror`), with what the SDK said of it; a client's mistake (400, 404,
  406, 415) is not, nor a tool's failure, which is the tool's result. A page turned away
  for its `Origin` is, once for each page an instance turns away, as `--http` says one:
  a host that sends one from its own server would otherwise fail with no trace, as the
  site answers the refusal with its 404 page (below). The function logs
  each as one line, at ERROR. Its alarm counts those lines, the function's errors and
  its throttles, and emails Mat (`mcp.tf`).
- **What it records** (Mat, 2026-12-18: "develop a method for tracking of queries and
  tool calls", then, of the plan, "A log line per call", "Unmatched, cut short", "1
  year", "Dashboard and saved queries"): a line in the function's log for each call,
  at INFO, so Mat sees what is asked, how often and how well (`src/record.ts`). It says
  the tool, its outcome (`ok`, `failed` with the kind of failure, read from the engine's
  own words, `error` or `cancelled`), how long it took, the bytes asked and answered,
  the app by the name and version it gives itself, the revision, whether it shows MCP
  Apps and Clover's release; what was asked in Clover's own words, as the engine reads
  a need (`readNeeds`: a capability, a part, a template), and of a need that matched
  nothing its first 40 characters, dropped where they hold an address, an email or a
  long number (`wordsOf`); each resource by its host alone, never an IP address's, a
  private network's or a name with no dot (`hostOf`), and how many were given as JSON;
  what a layout was made of (its parts by Clover's names, its template, the fit's
  rule) and how many annotations or places it showed, or an export asked for as a preview
  is (`showsOf`), which has its needs too; and for an export, the formats
  asked for, by Clover's words, whether a title was given, never the title, and whether it
  was for a site on GitHub or one of the person's own, never which (`site`). A site at a
  service that gives people them is kept by the service's name alone (`github.io`), and of
  an `annotations.json` (or a numbered one) or a `clover-layout.json`, which Clover writes
  for someone, wherever it is, not even the host (`siteOnly`,
  `docs/lib/compose/personal-sites.ts`). A `manifest.json` at a host of someone's own keeps
  its host, as nothing tells it from a library's, unless the call's own `site` does: what is
  at the place a page is for has none (`resourcesOf`). It never keeps a resource, an
  address's path or query, an annotation's or a search's words, a styling, an IP
  address or anything that tells who asked. Each read of the web for the viewer app is
  a line too, by its host, its status, how long a site asked to be left where it asked
  (`again`), its media type and the bytes it answered with; each of PDF.js's files given to
  it another, by the file's name and no host (`file`, since 2026-12-30, so the dashboard's
  table of reads, which is by host, has them in a row with none);
  and each client that connects at a 2025 revision another. They are kept a year, the
  faults with them (`terraform/mcp.tf`), and read on the dashboard Clover-MCP and in
  the same queries saved in Logs Insights (`terraform/README.md`, "What it records").
  Only the function records (`recorded`, `lambda.ts`, its `record`): the command, over
  stdio or `--http`, records nothing, by default or otherwise. A recorder that throws
  never fails a call (`say`). A new field goes in `FIELDS`: a query of `mcp.tf` that
  names a field not there fails `record.test.ts`, as do any words of a person's that
  reach a line.
- **Its WAF** is a web ACL on the docs' distribution: the addresses `blocked_addresses`
  lists, blocked from the whole site, the service with it; then, looking at `/mcp` alone,
  so the docs site is untouched by them, AWS's IP reputation list, blocking as it sets;
  and a rate per address
  (`mcp_rate_limit`), counted and never blocked, with an alarm, so its line is set from
  real traffic. The rate rule counts on purpose: Claude's and ChatGPT's servers send all
  their users' requests from a few shared addresses, and a limit that blocked would cut
  off every one of their users at once. AWS's core rule set
  (`AWSManagedRulesCommonRuleSet`) is left out on purpose: it blocks a request body over
  8 KB, which a resource handed over whole as JSON may be, and its cross-site scripting
  rules may take a layout's code for an attack. Never add it. Metrics are on; WAF's
  logging and its sampled requests are off, as nothing else keeps the requests.
- **What the site sends** (Mat, 2026-12-14: "Yes, make them"): an alarm on the
  distribution's `BytesDownloaded` past `transfer_alarm_gb` in an hour, emailed as the
  others are, and on while the service is off, as what it watches is the site's; an
  address it leads to goes in `blocked_addresses`. CloudFront counts answers to GET and
  HEAD alone, so it sees none of the service's, which come back to POSTs: those are
  bounded by 16 MiB an answer and `mcp_concurrency`. Since 2026-12-18 the service's log
  says each answer's size (`bytesOut`, "What it records"), and the dashboard sums the
  viewer app's reads by host and status; an alarm on them is put to Mat.
- **Its tags**: `Service = mcp` on each of its resources, which its budget finds its
  costs by, beside the `Component = clover` every AWS resource of Clover's carries, made
  by Terraform or by hand, and none overrides (Mat, 2026-12-14: "be sure we are tagging
  things so I can watch budgets later. `clover` is the tag for all clover things,
  including what already exists.", then "make it a rule for tag to always be `clover`";
  root `AGENTS.md`, `terraform/README.md`, "Tags"). Never `Component` of its own.
- **The timeouts nest**: the service's reads give up at 30 seconds, CloudFront waits 60,
  the function 90.
- **A request is 6 MB at the most**, Lambda's limit for a request to a function, which
  streaming lifts for answers alone. The tools take a resource given whole of up to
  8,000,000 bytes (`MOST_BYTES`, `read-resource.ts`), so one past about 6 MB never
  reaches the service: Lambda answers 413 itself, with no JSON-RPC answer. The tools'
  own words say nothing of it, as they are the same wherever the server runs;
  `terraform/README.md` says it, and that such a resource is for a server run yourself.
- **Its 403s and 404s are the site's.** The docs' custom error responses (`main.tf`) are
  the distribution's, `/mcp` included: CloudFront answers the service's 404 with the
  site's 404 page, its status kept, and its 403 with the same page as a 404. A client
  goes by the status, so a session gone is still one, and it opens another; but the
  JSON-RPC error in such an answer never reaches it. A method the 2026-07-28 revision
  does not know, which the SDK answers with 404 (2.5.0), comes as an address not found,
  not as `MethodNotFound`, and a page turned away, as a 404 too. Checking by hand, read
  the status and the service's log, never the body.
- **The deploy** (`build/deploy.mjs`, `.github/workflows/deploy-mcp.yml`) runs only
  what npm has: after each Release run, the release that run's commit names, once npm
  has it. It publishes the release's two files, with PDF.js's beside them for the viewer
  app to ask for (`zipOf`; one from before 2026-12-30 asks for none), as a version of the
  function, invokes it
  directly as its function URL would (`build/function-url.mjs`), with an `initialize`
  that must say the release and open an `apps.` session and a `tools/list` that must
  list every tool, and only then moves the alias `live`, which the URL answers with. It
  then asks the public address the same, and moves `live` back where it does not
  answer. After a Release run (`--newer`) it deploys only a release newer than the
  newest made live, which `live`'s description records, so a version `live` is moved
  back to by hand holds until the next release; otherwise it asks the version `live` is
  on which release it is, and the public address whether it answers as that release, so
  every Release run checks the service. A version is known by what it answers, never by
  its description: Terraform publishes a version for a change of settings, described as
  the function, and where nothing changed since, AWS gives that version back to the
  deploy as it is. A function turned off (reserved concurrency 0) is left off. A
  version typed by hand that is not one (`v4.15.0`, `4.15`) stops it before anything
  is asked (`parseVersion`); each ask of the public address gives up after 20 seconds
  (`ASK_WAIT`), so `live` is moved back well inside the job's 30 minutes; and where
  moving `live` back fails too, it says both failures and the command that moves it
  back by hand.
- **The deploy's rights are its own** (2026-12-14, found in review). It runs from main
  alone: by hand on main, or after a Release run on main. It runs in the repository's
  `mcp` environment, which only main may deploy to, as a branch could edit the
  workflow's guard away. It takes a role Terraform makes for it, which GitHub's token
  for that environment alone may take, and which can do nothing but deploy the function
  (`terraform/mcp.tf`, `MCP_AWS_ROLE_ARN`). The role's trust names the repository as its
  tokens do, by GitHub's immutable subject: its owner's and its own IDs beside their
  names (`repo:nulib-ds@79535802/clover@407293674`). A trust by names alone never
  matches them, so every deploy would be refused as it signs in, and the names added
  beside it would let in a repository made again under the same name (2026-12-14,
  found in review). The docs' deploy, in `production`, installs packages and builds the
  site, and has no rights to the function: a package's install script there could
  otherwise replace what answers at `/mcp`.
- **A request with CloudFront's header and another value is reported** (`onerror`),
  where one with none is not: the value is a version's setting, so a new value reaches
  CloudFront at an apply and `live` only with the next deploy, and every request is
  refused meanwhile. Reported, the alarm hears of it.
- **In a frame**, the end-to-end suite runs again with the test host a client of the
  built function, served on the computer as its function URL serves it
  (`npm run e2e:mcp:hosted -w @nulib/clover`, `MCP_SERVER=hosted`, `e2e/serve.mjs`).
- **Never apply the Terraform or run the deploy.** Both are Mat's.

## What comes next

A new tool, a tool's name, hosting, and what a model is told of a resource's text are
Mat's decisions, listed in the plan.

Waiting on him from the third phase, each a default chosen to build it: the names of
the answer's inputs (`at`, `annotations`, `compare`); that annotations given with no
place open the view at the first, picked, where the app shows them; places side by side
as content states, each in a view of its own; `structuredContent.cloverView` and its
shape; the view only for a client that says it shows MCP Apps; what the server
declares for the app (`https://*`, each `--allow-origin`, and `blob:` for its resources);
and that the app tells the conversation what could not be shown. And a prop for the
Panel's open section in the Viewer, so annotations made in a conversation could be
listed open: a change to `@nulib/clover`.

Waiting on him from 2026-12-10, each under "Loading through the server": that the
server reads the web for the app, its cap and its wait, a media file's most and its
parts, and the line that stays on the page once a file was loaded through the server.
Done that day on his word
("do video, sound, streaming media, and mapping."), in `@nulib/clover` and not yet
released: Clover hands its stream player and the Map component's MapLibre the `fetch`
it is given, and asks through it for a georeferenced image. The page is built over
the workspace's Clover, so it has both.

Waiting on him from 2026-12-10 too, of the look, each a default chosen to build what he
asked for: the input's name, `styling`, and its things (`theme`, `accent`,
`font`, and since 2026-12-22 `background`, `text` and `titleFont`, for a site's own
look); that a color is given as a hex; that an accent which cannot carry a white
glyph puts the view in Clover's higher-contrast mode, where one that cannot ring on
white is refused; that each call says its own look; `structuredContent.cloverStyling`
and its shape, which the app takes from any server's result, held to contrast; and
that `prefers-contrast: more` and forced colors are still followed. Decided that day:
a layout's own `style` is not limited ("Showing in the conversation"), so what a look
does not name is a layout's `style` to set.

Decided on 2026-12-17, of what waited from 2026-12-10: no Full screen that asks the
host. MCP Apps let an app ask its host for a `fullscreen` display mode
(`requestDisplayMode`), the host's whole window; Mat's word that day was no full screen
in any instance, so the app tells its host it is shown inline alone ("Full screen,
never in the conversation"). Decided the same day: the Viewer's `controls`, which
leaves Full screen out of its templates' controls as `controls` does a Body's (Mat:
"Yes, add it"). The app sets it as it does a layout's parts', so no view fills the frame
any more, and the app's hold on its height while one did is gone.

Waiting on him from 2026-12-10 as well, in Clover itself, on any page: a view that fills
the window in place of full screen keeps the Default template's least height, so in a
window shorter than that (a phone on its side) it runs past the window's foot, with the
page's scroll locked and nothing of its own to scroll (`ExitFullscreen.css` gives it no
`min-height: 0`, which a browser gives an element in full screen). Measured on
2026-12-10 on a bare page of Clover 4.14.4's built elements with no Fullscreen API, in
Chromium and WebKit: in a window 844 by 390 the Viewer was 573 pixels tall, Items' foot
157 pixels under the window's, with nothing to scroll; in one 700 tall it fit. No view of
the app's fills its frame since 2026-12-17; Clover's own fix is a change to its source.

Waiting on him from 2026-12-13, of the service for everyone, each a default chosen to
build it: a ceiling of 10 requests at once (`mcp_concurrency`), where the viewer app
reads up to six things at once through the service, so a second person viewing may be
turned away (the alarm says when); a budget of 20 US dollars a month; that the service
reads the public web, web pages aside, for anyone who asks it, within that ceiling; and
reading a large file in parts, where a read now holds all of it. From 2026-12-14:
whether what the service sends is watched, which no alarm does, as CloudFront's
`BytesDownloaded` counts no answer to a POST: since 2026-12-18 its log says each
answer's size, and its dashboard sums the viewer app's reads ("What it records"); in
dollars, it is among the distribution's costs, under `Component = clover`.
The docs that give the address, for Claude, ChatGPT and Codex, come once Mat has tried
the server there, in a docs update of his own, where every release's come with it (root
`AGENTS.md`, "Releasing"; Mat, 2026-12-14: "still keep ai + mcp out of the menus. I
will handle a docs update after testing the server. we can commit everything else."):
AI + MCP (Build with an agent until 2026-12-18), the homepage's Install, `llms.txt`, the
READMEs and the changelog, the address first and running the server yourself after it. That update is of
2026-12-24 (Mat: "the AI MCP page comes back into view. in menus and for search engines /
agents"): AI + MCP and `llms.txt` name the address, the page with what the server presents, answers and composes and, at
its close, its ways in, and Connect, under it (`/docs/agents/connect`), with each host's
steps, the tools by name and running the server yourself; the homepage's Install is to
follow ("that can come in a followup"), and the READMEs and the changelog wait on his word. Each of that page's conversations shows what the
server answers for it (Mat, 2026-12-18: "make it show results in all cases where
conversations occur"), from the server's own functions: as the page is built,
`preview`, `previewResult` and `callOf` write the summary an assistant is given and the
line kept for a call (`docs/components/Agents/served.ts`), and in the browser the docs
make what `preview` shows, held to it by `docs/lib/agents-shown.test.ts`. So
`preview.ts`, `result.ts` and `record.ts`, and what they import, read no constant the
build defines (`__CLOVER_VERSION__`, `__APP_ICON__`) as they load, only within a call,
as the docs' build defines none; `server.ts`, which does, stays out of the docs.

Waiting on him from 2026-12-30, of PDFs, each a default chosen to build it: that a page
past a PDF's last is not told, as the server never reads the file, and opens at the last;
what the answer, the code and an export say of a web page and a PDF
(`PDF_ON_PAGES`), said of every PDF, since whether its server lets other sites read it is
not looked for; a PDF's most, 256 MiB, and its 1 MiB blocks; and whether a
`CloverUIResource` server is to give PDF.js's files, as it is to read the web. Not built,
and each a change to Clover first: the page in view written into a content state
(`onContentStateChange`), and a Range that names a page of a PDF, for Contents. Nor can a
story's passage name one yet.

Waiting on him from 2026-12-22 and 2026-12-23, of what a model is told of a resource's
text: that a credit is told whole to 2,000 characters (`withWholeCredit`, `CREDIT_MOST`),
where it was cut at 400, as a page's credit came out as its first six words; and whether a
model shown a work is told its chapters and its annotations' words, each with its place.
It is not, as the rule above has it. Of seven test conversations two came to nothing for
want of it: one asked for a walk through a catalog's plates, whose notes say what is on
each, and one for the story of a broadcast, whose chapters give its times. It was written
and tried on 2026-12-23, then taken out, his to decide. The languages of a work's text are
told, by `clover_suggest_layout`, as each is a tag and none of the words.

Waiting on him from 2026-12-31, of putting a page and its annotations online, each a default
chosen to build it: the input's name, `site`; one website on GitHub for every page a person
makes, in place of a repository a page; three files online in place of two; that annotations
a page adds, or a link opens, are listed before the work's own (a change to Clover, for
every page that gives a Root `annotations`); that annotations added to a layout brought back
join the person's own set whatever the call is titled, and that a set it only names by
address has them in a second beside it; that a number is never given twice, and that one
gone from a file is said (`numbered`, in the layout's file); that after an addition the view
opens at it, where the page exported opens as it did; that somebody else's annotations,
given whole, are published as a copy that says so (`via`), once the person says they may;
and `site` in the log's line. And what was thought of and left out, his to ask for: a
Manifest beside the annotations, for the viewers that open only a Manifest (of eight tried,
Clover and Annona alone opened an AnnotationPage by its address); pages Clover hosts, or a
connector that puts them on GitHub for a person; asking GitHub whether a page is there yet;
opening at one annotation by its number (`annotations.json#2`); and more room for the layout
a preview gives back (`LAYOUT_MOST`), which some 35 annotations fill.

Waiting on him from the second phase: the call that registers the tools in a server of
someone's own (an addition to the library's API); a word of the server in the guide
`@nulib/clover` carries, which names no tool on purpose; and notices for the code of
others the page and the server carry, before a release. Done since: a page for the
server in the docs, AI + MCP's "In Claude and ChatGPT" (nulib-ds/clover#504),
hidden at its address until Mat's docs update (Mat, 2026-12-14: "remove ai + mcp from
menus and search index until the end. that should be the final PR. keep all of other
docs changes.", then "this should also include reverting the install section at the
bottom of the homepage.", and, as the server's pull request opened, "I will handle a
docs update after testing the server"). With that update (2026-12-24), the page is in
the menu, the navbar and search, and `llms.txt` has a word of the server after the
page's tools, its address first; the homepage's Install for Claude and ChatGPT is still
to come.

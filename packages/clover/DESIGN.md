# Design: space, type, selectors, words and glyphs

How `@nulib/clover` sizes everything it draws, how its stylesheet is written, how its
words are cased, and how its glyphs are drawn. This is a rule, not a guideline.
`src/styles/scale.test.ts`, `src/styles/colors.test.ts`, `src/styles/scrolls.test.ts`,
`build/tiers.test.mjs`, `src/i18n/locales/locales.test.ts` and
`src/ui/glyphs/weight.test.ts` enforce the parts a test can check; the rest is review.

The aim is natural whitespace. Space between things should say how closely they belong
together, so a reader can see the structure before reading a word. Every value comes
from one scale, and the scale comes from the page Clover sits in.

## 0. Prime directive: WCAG 2.2 AA

Every part, template and style conforms to WCAG 2.2 at Level AA. This outranks every
other rule in this file, every request and every deadline. No look, size budget or
schedule excuses a failure.

- A change that fails a criterion does not ship. Fix it or take it back.
- When a design or a request conflicts with a criterion, conformance wins. Say so, and
  offer the way that conforms.
- Check each change against the criteria it touches: keyboard and focus (2.1.1, 2.1.2,
  2.4.3, 2.4.7, 2.4.11), names, roles and states (4.1.2, 2.5.3), contrast (1.4.3,
  1.4.11), target size (2.5.8), gestures and dragging (2.5.1, 2.5.7), motion (2.2.2,
  2.3.1, `prefers-reduced-motion`), reflow and text spacing (1.4.10, 1.4.12), content on
  hover or focus (1.4.13), status messages (4.1.3), language of parts (3.1.2), consistent
  identification (3.2.4), media (1.2, 1.4.2).
- Every drag has a single-pointer alternative. A keyboard path alone does not meet 2.5.7.
  Two do not yet: an image Canvas pans by drag alone unless its navigator is shown, and
  so does the Map (`ACCESSIBILITY.md`, N25 and N26).
- A control that moves when clicked (a split's bar stepping a pane) moves out from under
  the pointer, so the second click of a double click would land on what it uncovered.
  Let that press go: for a double click's time (500ms), near where the control was,
  until the pointer moves away, so two clicks never do two different things by accident.
  The split's bar does. Two controls a press moves do not yet: the panel's toggle, between
  the Body's controls and the spine while the panel sits beside the Body, and Document's
  thumbnails toggle, between the spine and the page's top corner.
- One Escape closes one thing: the innermost popup where focus is. A popup that handles
  an Escape from inside itself or from its control calls `preventDefault()`, so a modal
  `<dialog>` or floating panel around it stays open. A popup that listens on the
  document listens in the capture phase, so it sees the key before the page's React
  handlers do. Every Escape handler first checks `event.defaultPrevented`. An Escape
  from elsewhere may close a popup, but never moves focus (2.4.3).
- A control with nothing left to do at the end of a sequence (Previous, Next, a
  `Items` slider's arrows, a frame step) is `aria-disabled`, never `disabled`, which would
  drop focus to the page. Its press does nothing, so the press that reaches the end
  keeps focus (2.4.3). At an end the stylesheet fades it, takes it from the pointer, and
  shows it whole while it has keyboard focus. Previous and Next, a slider's arrows and the
  small steps (`ui/Steps`: Search's, a Transcript's, Contents') also leave the tab order
  there (`tabindex="-1"`); a frame step stays in it.
- Headings follow the page's outline (1.3.1). A part or template that renders a heading
  takes `headingLevel` (1 and up; 2 and up on the `<clover-viewer>` and `<clover-items>`
  elements), and the headings inside it are exactly one level below. A part with no title
  gives its own level to whatever takes the title's place. Markdown headings get their
  level from the part around them and never skip one. No heading is ever past `h6`, and
  none is capped there either: a title that would be an `h7` is no heading, and names the
  group it heads instead (`ui/heading.ts`; Mat, 2026-10-21), since an `aria-level` past 6
  reads as 2 in JAWS, and in TalkBack with Chrome. The headings a PDF is tagged with go by
  the `headingLevel` of what shows it (a Body, a Canvas, a `Pdf`), its first level there, and
  by the same rule past `h6` (2026-12-24).
- Mark each word of Clover's interface language (its control labels, section titles and
  announcements), never a container (3.1.2). An element that shows one, or is named by one, carries `lang={langOf(key)}`. A container's name in
  another language is a hidden element's, reached through `aria-labelledby`
  (`useContainerName`). No Clover root sets `lang`, because hosts put their own content
  inside it.
- Color never carries meaning alone, and every default token pair meets its contrast
  ratio: a page's own tokens are the page's responsibility, Clover's defaults are ours.
  The pairs a page must check are in the docs' Colors page
  (`content/docs/styling/colors.mdx`, its contrast guide's `PAIRS`); a part that draws a
  token on a new ground adds its row.
- One thing looks and is named alike wherever it shows (3.2.4): the transport shows the
  controls' full-screen glyphs, and `annotationName` names an annotation in its hotspot,
  the Canvas's menu and the list. Two copies of one pattern made one keep every name,
  state, key and focus move of both. One known failure: a section renamed by the Panel's
  `labels` keeps Clover's name everywhere but its own tab or heading (`ACCESSIBILITY.md`,
  N19).
- What a list leads to is a radio (Mat, 2026-12-02): an annotation, a georeferenced
  image, a chapter and a Contents entry, a search's result and a Transcript's cue, in a
  panel's section, in a menu over the Canvas and on the picture itself, where each
  annotation's hotspot is one. One group to a list, and one to a view's hotspots, so one
  tab stop; the arrow keys go from one to the next and stop at either end, each gone to
  as it is reached, and never start a recording, close a menu or open a popup (3.2.2);
  Space, Enter or a press picks one, with all that follows. The radio is native, out of
  sight over its whole row, its focus ring inside the row's edge, and the one the view
  is on is the one checked. What it leads to is pointed at while its row is under the
  pointer or holds the keyboard's focus: marked on the Canvas, its popover showing.
  `ui/radioPick.ts` is the one place that tells a key's move from a pick, by keys of its
  own in every browser alike: a move sends no click and a pick always sends one, so
  whatever listens for a choice around a list hears picks alone. Nested entries are
  groups named for the entry they are under (`AGENTS.md`, "Radios that lead
  somewhere").
- Focus shows in every browser Clover is built for (2.4.7), those without `:has()` too
  (`build/browsers.mjs`): a hidden input lies over its control and draws the ring itself,
  and what a row or a code shows by its look is a `data-*` state on it, never found
  through `:has()` (`AGENTS.md`, "Focus never needs `:has()`"). A view's ring lies over
  its picture, in forced colors too ("A view's ring lies over what it shows"). A ring is
  behavior, not look, so base.css alone, which has none of Clover's look, keeps each one
  whole (2026-12-23): where a box would cut the browser's own, inside its edge, a dark edge
  and a light band in the page's two colors (`CanvasText`, `Canvas`), never the accent
  (`FOCUSED_VIEWS`, `build/tiers.mjs`). Every radio's arrow keys are Clover's
  (`ui/radioKeys.ts`), as Safari shows no focus its own arrow keys move (`AGENTS.md`,
  "Radios that choose").
- A box that scrolls is no Tab stop where it always holds stops of its own, and is one
  while it scrolls where it may hold words alone, with a role, a name and the focus ring
  (2.1.1, 2.4.7): browsers disagree on which boxes are stops by themselves (`AGENTS.md`, "A
  box that scrolls is settled for the keyboard").
- `e2e/specs/axe.spec.ts` catches some failures. Most need a keyboard, a screen reader
  and a look. Known failures and the plan to clear them are in the repository's
  `ACCESSIBILITY.md`.

## 1. Clover takes its size and type from the page

- **No font family, ever.** Not on a part, not on a button, not anywhere. Type is the
  page's.
- **No base size.** No part sets a `font-size` on itself to restyle its text, and no part
  sets a `line-height` on running text. A one-line control or count takes `1` (Exit full
  screen, the language codes, the steps through matches, a small pager's count), and
  words over the Body take a leading of their own (captions, a sound Canvas's label,
  painted text, a recording's title and what it is part of), as a title does (below). The
  panel, the caption box and the menus the Canvas's controls open read at the page's own
  size and leading (a menu's legend at `text-s`); a recording's captions menu, About's
  Download menu and a Tip take `text-s`.
- **`1rem` is the page's.** Clover's unit is the page's root size, so a reader who
  enlarges text enlarges Clover with it.
- **Controls inherit too.** Browsers give buttons, inputs, selects and textareas their own
  font. One rule in `src/styles/scale.css` hands them the page's inside a Root, Canvas,
  Timeline, Scene, `Pdf`, Items or Map
  (`:where(...) :where(button, input, select, textarea) { font: inherit }`). A ReadMore
  on its own, or a Summary on its own that runs long, is outside it, so its button keeps
  the browser's font. The rule is type, so it ships in styles.css alone: with base.css,
  controls take whatever font the page gives them. It has no specificity, so any part's
  own size wins.
- **A root is never wider than what holds it.** A Root (a template's too), and a Canvas,
  Timeline, Scene, `Pdf`, Items or Map by itself, takes `min-inline-size: 0`
  (`src/styles/scale.css`, no specificity, so a page's own minimum wins), and so does its
  element (`ELEMENT_CSS`, `src/web-components/base.ts`): in a page's grid track or flex
  row it is as wide as the track, never as wide as what it holds, so a narrow page never
  scrolls sideways for it (WCAG 1.4.10; Mat, 2026-12-03). In the page's flow it changes
  nothing. It is a size, so base.css has it too. A new standalone root joins both lists
  (`reflow.spec.ts`, `elements.test.tsx`).
- **Panes never run past what holds them, and never stack** (Mat, 2026-12-04: "stacking
  shold not be a thing. neither should a split that disappears completely"). A `Split`
  goes by its own width, never the window's: where its panes do not fit side by side, a
  side pane (one with a `size`, or the one that holds the Panel, unless its `float` says
  otherwise) floats over the others from its own edge, shut until its toggle opens it,
  and the panes left in the row share the width, their minimums given up. No pane is
  left with no width, and none is shut with no toggle in sight: the page's own, else
  among the Body's controls, else on the Split's edge. A floating pane is a drawer, as a
  template's panel is: it takes focus as it opens, keeps what it covers out of reach
  under a wash, always has a close button, and gives focus back to its toggle (WCAG
  1.4.10, 2.4.3, 2.4.11). A bar with nothing to move is not shown (Mat, 2026-12-04: "we
  should not see the split if it is closed/not moveable"): beside a pane that is shut or
  floating it goes, and where its pane has no room to give or take it keeps its place,
  out of sight and out of reach, so the panes never shift (`AGENTS.md`, "Split";
  `components/Split/floating.ts`).
- **Headings are the page's** (Mat, 2026-11-01: "all headings should behave like
  [this] throughout"). A title Clover draws in the page's outline, a resource's or a
  part's own (every template's title, the Gallery lightbox's, Items' standalone title, the
  Collection's, a content state's in the Views section, About's label), is a heading at
  the level its `headingLevel` gives it, `clover-title` beside its own class. A name shown
  for the eye alone, because the viewport already carries it (a recording's title in its
  player, a sound Canvas's label or an empty Canvas's name in its Body), is `aria-hidden`,
  not a heading, and its part styles it. Its size is the page's for
  that level, never Clover's (Mat, 2026-11-01: "leave size to the page"); the rest of its
  look is only a default, one rule in `styles/scale.css` with no specificity
  (`:where(.clover-title)`): regular weight (`--clover-title-weight`, 400), no margin,
  lines a little closer than running text's, wrapped. So the page's own rule for that
  level (`h3 { … }`) wins, as does one for the class. The one exception is a heading that
  is a template's control or section: the Panel's section titles, About's own
  sub-sections, Search's pages, Annotations' sets and Canvases, Download's groups. Clover
  styles those itself, as a control's look is its own. A new title follows the first rule;
  a new section heading the second.
- **The ground is the page's** (Mat, 2026-11-20: "bg should be transparent (not set).
  only the canvas/body should have one"). No part and no template region paints a
  background behind itself: not the panel beside the Body, nor Document's toolbar,
  thumbnails or panel. Only the Body has one (and Document's column of pages, the ground
  its Bodies sit on). What covers other content is on Clover's background,
  `--clover-color-secondary`, which a page sets to its own ground: a drawer over the
  rest, a menu or popup, the map laid over Document's pages, and what holds in view over
  a scrolling list (an accordion's headings, Search's and the Transcript's find fields). A
  PDF's pages are white on a page of any colors, as the file has them; in forced colors, one
  that has words takes the system's (WCAG 1.4.3).
- **What Print makes is paper** (2026-12-23). Its view is a document of its own, in a tab of
  its own, and takes nothing from the page's theme: black on white, in light and dark alike,
  sans-serif, at the browser's own size, its spaces the scale's, written out, as none of
  Clover's stylesheets is in it (`Download/print.ts`).
- **No shadow root.** Clover's web components render into their own children, light DOM,
  as its React parts render into the page: the page's CSS reaches every part, its font,
  size and custom properties with it, Clover's rules stay in `@layer clover` under the
  page's own (but for the Map's `!important` ones, set to beat MapLibre's stylesheet,
  which beat the page's too: a page changes those through the custom properties they read,
  `--clover-color-control` and `--clover-control`; and the place and size of a root
  filling the window where it cannot have full screen, `[data-fill-screen]`, which a
  page cannot set, as it cannot set `:fullscreen`'s; and what shows an open ReadMore's
  text whole, over the page's own cut, its `style` too), and ids, `aria-*` references and
  the page's `lang` work as they do in React. A shadow root would cut the page's CSS and its
  `aria` references off from the parts (2026-10-21).

## 2. The scale

Every space is a step of the golden ratio (φ ≈ 1.618) from `1rem`. Every step is a
custom property on `:root` in `src/styles/scale.css`. They have no literal fallbacks:
the first of Clover's stylesheets on a page defines them for the rest (styles.css,
base.css, the part sheets' core.css or the web components' own), and a page may
override any of them.

| Token                | Value    | At 16px | Step |
| -------------------- | -------- | ------- | ---- |
| `--clover-space-3xs` | 0.146rem | 2.3px   | φ⁻⁴  |
| `--clover-space-2xs` | 0.236rem | 3.8px   | φ⁻³  |
| `--clover-space-xs`  | 0.382rem | 6.1px   | φ⁻²  |
| `--clover-space-s`   | 0.618rem | 9.9px   | φ⁻¹  |
| `--clover-space-m`   | 1rem     | 16px    | 1    |
| `--clover-space-l`   | 1.618rem | 25.9px  | φ    |
| `--clover-space-xl`  | 2.618rem | 41.9px  | φ²   |
| `--clover-space-2xl` | 4.236rem | 67.8px  | φ³   |

**Type** is the page's `1rem` plus or minus a space step. The steps are the golden cuts
around the page's size: `3xs` and `2xs` either side, so each cuts the gap left by the one
before at the golden ratio (1.236 cuts [1, 1.382], 1.146 cuts [1, 1.236], and 0.854 and
0.764 cut [0.618, 1] the same way). These five sizes are the only ones Clover's text
takes, but for a title, whose size is the page's for its level (§1): no part uses
another, not even a fluid size between two steps (video captions step through them with
container queries instead). Larger display sizes, a page's own headings, belong to the
page and are not packaged.

| Token              | Value    | At 16px | Step    | Use                                                                                                    |
| ------------------ | -------- | ------- | ------- | ------------------------------------------------------------------------------------------------------ |
| `--clover-text-xs` | 0.764rem | 12.2px  | 1 − 2xs | A duration on a thumbnail, a member's date, language codes, a count ("7 / 11"), a field's "No results" |
| `--clover-text-s`  | 0.854rem | 13.7px  | 1 − 3xs | Secondary text: times, formats, captions under thumbnails, menu legends, the strip's Position          |
| (inherited)        | 1rem     | 16px    | 1       | Everything else: text, metadata (its labels medium), the strip's titles                                |
| `--clover-text-m`  | 1.146rem | 18.3px  | 1 + 3xs | A section's heading: the information panel's accordion                                                 |
| `--clover-text-l`  | 1.236rem | 19.8px  | 1 + 2xs | An error's headline, a sound Canvas's label with other Canvases in view, captions in a wide Body       |

**Two derived sizes.** `--clover-control` is a 1rem icon with `s` on every side,
`calc(1rem + 2 * var(--clover-space-s))`, 2.236rem. Every round control is this size but
a recording's Play over its still, `2xl`; a Scene's on a small Body, `max(1.5rem, 24px)`;
and the small ones, `l` (at least 24px), such as Previous and Next beside a count, a
field pill's Clear, About's Download and an annotation set's hide toggle.
`--clover-picture` is four `xl`, `calc(4 * var(--clover-space-xl))`, 10.472rem: a
chapter's picture over the seek bar, and under the chapter playing in Contents and in
the chapters' menu.

**One named step.** `--clover-inset` is a region's inset, `l`; on a small screen (under
31rem) it is `m` (Mat, 2026-10-31), stepped once, on `:root`, so every region and the
Body's controls step together (Mat, 2026-12-05). It is a name for a step, not a new size,
so a region's inset is set in one place, the scale, and everything in a region steps down
from it (§3). No part or template gives it a value of its own (`scale.test.ts`).

**Derived places** are sums of steps, written out with `calc()` so the reasoning shows:

- "Below the cluster": `calc(var(--clover-canvas-controls-inset) + var(--clover-control) + var(--clover-space-s))`.
  That is the cluster's inset, one control and the gap after it. The caption box, the
  place box and the menus the cluster opens sit there, or beside it on a short Body. A PDF's
  first page starts there, by the cluster's own height, measured
  (`--clover-canvas-controls-height`). In full screen the navigator sits as far down, under
  the way out of it.
- `--clover-transport-room` (`Canvas.css`, on `.clover-canvas`) is what the media bar
  takes up: the bar (one control, or its measured height once it wraps,
  `--clover-transport-bar-height`), the seek row (`l`), `xs` between them, the bar's
  inset under it (`--clover-canvas-controls-inset`), the room annotations' points reach
  above the seek row, where there are any (`--clover-transport-marks-room`), and `m`
  clear above. Captions and the caption box clear it.
- `--clover-transport-menu-room` (on `.clover-canvas-transport`) caps a transport menu:
  the Body's height (`100cqb`; `.clover-canvas-media` is a size container) less the
  bar's inset (`--clover-canvas-controls-inset`), a control, the `s` gap and `xs` clear
  of the top. A menu also measures the room above its own button, whichever row the bar
  wrapped it onto, so its first option never sits above the Body.

## 3. Adjacency: the step comes from how closely things belong together

The closer two things are related, the smaller the step between them. A container's
inset is one step larger than the gap between the things it holds. Work from the top
down: decide the outer level first, then step down for each level inside it.

| Relationship                                 | Step  | Examples                                                                                                                                                                                                                                                         |
| -------------------------------------------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A region's inset (`--clover-inset`)          | `l`   | A layout's header and thumbnail strip, each padded all round; the information panel; the Gallery and its lightbox; the picture at home in Document; the cluster's and the transport's inset from the Body                                                        |
| Separate groups in one list                  | `l`   | Annotation sets                                                                                                                                                                                                                                                  |
| A region's parts; a part's inset in a region | `m`   | The strip's header over its thumbnails; About's parts; a tab row over its content                                                                                                                                                                                |
| Items that are each a group                  | `m`   | Thumbnails in any layout of Items (each a picture with its caption); the Gallery's are the inset (`l`) apart unless its `gap` is set; the pages of a spread in a Transcript (each its label, `xs` over its words)                                                |
| Siblings within one part                     | `s`   | Cluster buttons (a Canvas's `xs`); transport buttons (`xs` in a Body under 28rem); the parts of Default's header and of Document's toolbar; a strip's titles and Position; metadata's label-value pairs; a row's inline padding; the map over its list of places |
| Parts of one control or one item             | `xs`  | A thumbnail and its caption; a label and its select; the seek row over the bar; an icon beside a text button's label; a row's block padding; an annotation's picture and its words, and the paragraphs, headings and lists of one text                           |
| Rows of one list                             | `2xs` | Rows of annotations, Ranges, cues and hits; the tabs in their row; an accordion heading over its line                                                                                                                                                            |
| Lines of one caption                         | `3xs` | A thumbnail's label and summary; a map overlay's name over "Georeferenced image"                                                                                                                                                                                 |

A region's content sits `--clover-inset` (`l`, 1.618rem; `m` on a small screen, §2) in
from its edges, whatever the region: a layout's header, its thumbnail strip, the
information panel, the Gallery and its lightbox, and Document's picture at home
(`--clover-canvas-inset`, kept by the renderer and the placeholder alike; elsewhere
`0px`, so the picture fills the Body). So the title, the strip's header and the panel's
first heading all start on the same line. Everything inside a region steps down from its
inset, a step a level: its parts `m` apart (Default's header's and Document's toolbar's
`s`; the Gallery's header `l` over its grid), what is within a part `s`, a thumbnail over
its label `xs`. Something that scrolls past may run on to the region's edge, as the
strip's thumbnails do and a zoomed picture does, but what starts the region keeps the
inset. A box that is its own target (an accordion heading, with its hover) reaches out
over the inset by its own padding, so its text lands on the line rather than a step in.
The controls over the Body (the cluster, the media bar) sit `l` in from its edges
(`--clover-canvas-controls-inset`, the region's inset; `m` on a small screen), so they
line up with the header's title and the strip's Position.

Worked examples, from the top of the Viewer down:

- **A layout** (the Viewer's `Default`): the header and the thumbnail strip are regions,
  each `l` inside all round (`m` on a small screen, under 31rem). Each holds its own
  space, so nothing around them needs a margin. The header's parts, the title and its
  pagers at the start and the provider's logo at the end, are `s` apart. The strip's
  header, the view's page titles at the start and the Position at the end, is `m` over
  its thumbnails, the titles and the Position within it `s` apart. The thumbnails run on
  past the strip's end padding to the pane's edge; its arrows stay inside it.
- **The Body**: the picture at home, and its placeholder, fill the Body edge to edge
  (`--clover-canvas-inset`, `0px`; in Document, the region's inset, `l`).
- **The Canvas's controls**: the cluster sits `l` in from the Body's top and end
  (`--clover-canvas-controls-inset`, `m` on a small screen), with its buttons `xs` apart.
  Each is one `--clover-control`. An image's placeholder toggle takes a control's place in
  the cluster, `xs` from the next; a recording's is Play, `2xl` across, in the middle of
  its still.
- **A PDF**: its pages in one column, `s` apart, each as wide as the Body until it is zoomed.
  They start under the taller of its own row of controls and what the layout has at the
  view's top start, and end above its seek bar, `s` clear of each. Clover gives a page no
  look of its own: a link in it looks as the PDF has it, its border or none, and a selection
  is the accent at 35%, the page's own words showing through, as over the text in a picture.
  A picture that can't be read, or a page that can't be painted, is said in the look of a
  Body's own note (`BodyUnloadable`), `xs` under its page or, where the picture was the whole
  page, over it, in the middle of what is in view.
- **A PDF's seek bar**: one pill over the view's foot, as tall as a control and on the
  controls' own fill, as far in from the view's sides and foot as its controls are from its
  top. In Document's full viewer it is over the way back and the pager, `s` clear. In it, `s`
  apart: the page's place ("3 / 137"), in the room of its widest, so nothing beside it moves
  as the pages pass; the rail; and a page back and on, `3xs` inside its edge. A bar with no
  room for the place leaves it out whole. The rail is a recording's, in the controls' glyph
  color at 75%. The page pointed at shows in a popover over its place on the rail, `s`
  inside: its picture, `3xl` tall at the most and as wide as its own shape makes it, `xs`
  over its name. In a short Body the picture is smaller, so the popover stays whole.
- **The media bar**: `l` in from the Body's sides and bottom
  (`--clover-canvas-controls-inset`, `m` on a small screen), with `xl` of scrim above.
  The seek row is `xs` over the bar, since they are one control. The bar's controls are
  `s` apart (`xs` in a Body under 28rem). In a narrow Body (under 28rem, or 37.5rem with
  chapters, whose title wants room of its own) it is two rows, `xs` apart: the time and
  chapter under the seek row, then the controls, those at the end kept together at the
  end of the last row.
- **The information panel**: `l` inside (`m` on a small screen). A tab is `xs` by `s`,
  the tabs `2xs` apart, and the open tab's content `m` below the row. An accordion box's
  heading is `s` over its label and `2xs` under it, then its 3px line, the boxes `2xs`
  apart (`s` more after the open one); the content is `m` under the line and over what
  follows, as a tab's is under its row, and `s` in; the boxes reach `s` out over the
  panel's `l`, so their text is `l` in, on the title's line. About's parts are `m` apart,
  metadata's pairs `s`, each label right over its value, as About's own headings
  (Rights, Homepage…) are.
  - A Panel's close control (`onClose`) sits `xs` in from the corner. It reaches
    `xs + control = 2.618rem` (`xl`) in, which is `m` past the panel's `l`. So the tab row
    keeps `m` clear for it (`--clover-panel-clear`), and the sums land back on the scale.
    A layout's floating pane hangs it on its inner edge instead, 61.8% over the page
    (Mat, 2026-10-31), and keeps no room for it.
- **Menus over the Canvas**: `xs` inside, options `xs` by `s`, groups `s` apart (the
  annotations menu's `l`, as Annotations' sets are).
- **Items**: each item is a group, so items are `m` apart (in the Gallery, the inset,
  `l`), one step over their insides: a picture `xs` over its label (in a list, beside it,
  `s` away; Document's thumbnails stack theirs), a caption's lines `3xs` apart, in
  `text-s`. An item holds a card per Canvas, and the Manifest's `behavior` decides what
  an item holds: the cards of a spread (`paged`) or of a `continuous` Manifest are one
  item, stitched with no gap (`0`), each with its own label under its own picture.
  Hover, selection and focus ring the pictures, 1px clear of them (a hairline, 3px: the
  accent for the selection, at half strength for hover, the text's color for focus), in
  room the item keeps round itself (in a list or grid, above and below alone) and gives
  back, so the ring never moves the items or is cut by a strip's edge. Focus adds a
  second ring inside the pictures' edge, in two tones (`secondary` at the edge, `primary`
  inside it, 2px each), so it shows on any picture and by more than color.
- **The Map**: the map's box (`--clover-map-height`), and its places `s` under it as
  rows of the panel. An overlay's row is its Canvas's name, with "Georeferenced image"
  `3xs` under it in `text-s`. On the map, a place is marked as an item is (Mat,
  2026-11-15: "we should be consistent"): at rest a dark edge and a light line, 3px in
  all; pointed at (on the map, its row, or its annotation beside it) 7px, the accent's
  3px between light lines at half strength; the place of a Canvas in view, the accent
  whole, as its images are outlined; chosen, whole and its area tinted with the accent
  (8%), as a row chosen in a panel is.
  A point at rest is filled as an inactive control is, with the controls' dark fill
  (`--clover-color-control`) in a light ring and a dark edge, and so is a point on an
  image or on the seek bar (Mat, 2026-11-16: "inactive ones should be more of the dark
  token, look more like inactive buttons"): pointed at, the accent's band round it at
  half strength; current or chosen, the dot the accent, as a control takes it, and its
  band whole. Its ring is the controls' glyph color (`--clover-color-control-glyph`) and
  its edge their fill, never `secondary` and `primary`, which a page swaps for its dark
  mode, where they lost the dot in its ring (2026-12-08; `ACCESSIBILITY.md`, N62): a
  point looks the same on a light page and a dark one, as a control does (Mat,
  2026-12-08: "yes the middle", shown a dark page before, a dark page with the white
  ring and a light page). Each Canvas
  has one mark: while its image is on the map, the image's outline marks it, and its own
  place stays at rest. What it frames has 32px round it, and more at a side only where a
  control there would lie over a place, as much as clears it.
  The current and the chosen point lie over every other point (Mat, 2026-12-21).
- **An annotation's line**: picked, pointed at or focused, a hotspot has, from the outside
  in, a dark edge (3px), the accent's band (2px) and a light line (1px), and the picture
  around it dims a little. An annotation on a whole Canvas has the same line round that
  Canvas, one page of a spread, only while pointed at or picked, drawn within the
  Canvas's edge so the view's edge never cuts it, wherever a Body shows that Canvas, in
  any template or layout (Mat, 2026-11-16). A shape has a rectangle's lines, at rest and
  active, and the picture around it dims as it does round a rectangle (Mat, 2026-12-22:
  "treat this more like rectangles").
- **An annotation's number**, where a page asks for them (`annotationNumbers`): on the
  picture, a control's fill and glyph, `l` across, as Search's round buttons are, round
  but for the corner by its annotation, which is squared, "almost like a comment" (Mat,
  2026-12-22). It is `2xs` from its annotation and never over it, and as far from its
  popover. A point has no box: its number is its marker, that corner on the point, turned
  about it where the Body's edge would cut it off. In a list, the same shape an outline, `s` over its figure, muted, before the
  entry's picture. Both take the accent as their annotation does. The list tells the
  Canvases in view by their label's weight, bold where the rest are regular, with no line
  of its own (Mat, 2026-12-22: "make more subtle").

When a new part does not fit a row of the table, place it by asking what it belongs to,
not by eye.

## 4. Selectors: few, structural, written once

The stylesheet's size is part of the design.

- **One class names a component.** Its insides are selected by structure under it: the
  semantic elements it renders (`.clover-about ul`, `.clover-canvas-menu legend`,
  `.clover-canvas-caption p`). Do not add a class for each element. Keep the classes
  that state a role the HTML cannot, such as `-label` or `-summary`, and the classes
  tests or hosts rely on. A state is an attribute (`aria-current`, `data-*`), never a
  class.
- **Families are written once**, as one `:is()` list over their members, and each member
  keeps only what is its own:

  | Family               | Where              | Members                                                                                                                           |
  | -------------------- | ------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
  | Round controls       | `ui/Button.css`    | the Canvas's cluster and a PDF's, the media transport, Items' arrows, `Previous` and `Next` (Items' pager), the Panel's close     |
  | Field pills          | `ui/FieldPill.css` | Search's and the Transcript's find: the pill, what its query found, Clear and the submit                                          |
  | Rows and their lists | `Panel.css`        | annotations, Ranges, cues, search hits, places on the map (a Range's toggle takes their tint under the pointer)                   |
  | Disclosures          | `ui/Chevron.css`   | a section's button (a tab, or a box's heading), a Contents entry's toggle: their chevron and focus ring                           |
  | Fields               | `styles/scale.css` | a field pill's query (Search's and the Transcript's find), a Collection's menu                                                    |
  | Sliders              | `ui/Rail.css`      | a recording's seek bar and volume, an animation's seek bar and a PDF's: the rail, the thumb and its focus ring                    |
  | Popovers             | `ui/Tip.css`       | every control that shows an icon alone (§7), the Canvas's hotspots, a split's handle                                              |
  | Pictures over words  | `ui/Tip.css`       | an annotation's image in a hotspot's popover, the Annotations list and the Canvas's menu (Cookbook 0377)                          |
  | Controls             | `Canvas.css`       | the Canvas's cluster, navigator, a placeholder's toggle, the media transport, its captions                                        |
  | Language codes       | `ui/Codes.css`     | an annotation set's languages, a Transcript's files, About's languages                                                            |
  | Panes over the page  | `Split.css`        | a pane a Split floats, Default's panel, Document's panel and thumbnails, their washes (`data-float="over"`, `clover-split-scrim`) |

  A family meant to be refined by its members is `:where()`, with no specificity. A
  family that sets a look its members keep is `:is()`.

  In forced colors a row's tint is dropped, and every edge would be drawn in the text
  color, so the other rows' edges are set to `Canvas` and the current row's to
  `Highlight`. The current row stays distinct with no color of Clover's own. A browser
  does so to any see-through border kept for its room, so a menu's rows (Chapters,
  languages) and the line under a Panel's tabs are set the same way
  (`e2e/specs/forced-colors.spec.ts`).

- **A state many parts share is decided once**, as custom properties on the part that
  owns it, and each reads them. The Canvas's controls are shown by a few rules in
  `Canvas.css` (a Canvas whose controls never fade; controls a pointer woke, keyboard
  focus, an open menu or a paused recording; a resting pointer, where a pointer hovers)
  and one in `Player.css` (a player's, always shown), which together set
  `--clover-controls-shown` (0 or 1), `--clover-controls-events` and
  `--clover-controls-timing` on `.clover-canvas`; one rule fades, tucks and spares each
  of the controls from them, and captions lift by the same number. Never repeat the
  state's selector per piece.
- **The controls wait as long for a finger as for a mouse** (WCAG 2.2.1). A picture's
  controls stay in sight (Mat, 2026-11-01), and so do a sound's and a PDF's; a video's and a
  Scene's come and go. A mouse, or a pen that hovers, shows those by moving, and they fade after
  `hideDelay`. Resting on one of them holds them (`:hover`, WCAG 1.4.13), only where a
  pointer hovers (`@media (hover: hover)`), as Safari on iOS keeps `:hover` on what a
  finger last pressed. A finger, or a pen that does not hover, has the same wait, 3
  seconds by default for both (Mat, 2026-11-02: "do them all at 3s"): a tap on the picture
  shows the controls, and the next tap hides them, or the wait; using one (a tap, a drag
  along the seek bar, a menu's pick) starts the wait again, and no timer runs while a
  finger is down. Nothing is lost as they fade, a tap brings them back, and a paused
  recording holds them all, as do the controls that never fade. `hideDelay: Infinity` ends
  the wait for every pointer: they stay until a tap on the picture hides them, or until a
  second after the pointer or focus leaves the viewer. A press where faded controls sit
  only shows them, and goes no further: no zoom, no play, no hotspot. Focus that no press
  brought, and keyboard focus (`:has(:focus-visible)`), hold them. One pointer can always
  zoom back out: at the largest zoom, a click, a double click or a double tap goes home
  (WCAG 2.5.1).
- **The viewport lies beneath everything else in the figure**: `z-index: -1` in an
  isolated figure, inline, never in the stylesheet (`CanvasView`, `SceneView`, `PdfView`). The
  controls, in the flow or positioned, then take their own presses with or without the
  stylesheet (WCAG 2.5.8).
- **A hotspot is as large as its region**, however small: a line of OCR can be a few
  pixels tall at the zoom shown. It meets WCAG 2.5.8 by the Equivalent exception: the
  Canvas's annotations menu lists the view's annotations, each a row at least 24px tall,
  and picking one does what pressing its hotspot does, with two gaps: picking a linking
  annotation (Cookbook 0022) there only frames it (`ACCESSIBILITY.md`, N40), and a
  search's hits are not in the menu, which Search lists instead (N33). A layout that
  turns the menu off (`controls={{ annotations: false }}`) keeps the exception only with
  an `Annotations` list on the page. axe-core's `target-size` rule reports such
  hotspots, as expected. Numbered (`annotationNumbers`), each has a target of 24px or more
  whatever its region: its number, or the control that joins it to others.
- **A toggle that is on** (a transport button's `aria-pressed`; none sets it since Repeat
  went in 4.6.0) shows a mark that hover and focus never draw: a 2px bar under the glyph,
  inset `s` from the sides and `2xs` from the bottom. It is a border, not a fill, because
  forced colors keep a border in the text's color but would paint a fill as the page. The
  accent fill alone is not enough, since hover and focus use it too (WCAG 1.4.1).
  Captions, a menu, and an annotation set's hide toggle, a checkbox, show theirs by their
  glyph instead: the captions card outlined while off and filled while they show, the eye
  struck through while the page is hidden. Any new toggle takes the bar, or a glyph whose
  shape changes with its state.
- **The transport's accent is `--clover-transport-accent`** (`ui/Rail.css`), never the
  page's as it is: its dark is dark on every page, and a page's accent may be as dark. It is
  `--clover-player-accent` where a page gives one, as given; else the page's accent, no
  darker than 3:1 on `#1a1d1e` (WCAG 1.4.11). Its sliders, its buttons, the seek bar's marks
  and the Captions menu take it, and a PDF's seek bar the page's, lightened alike.
- **`button.x`, not `.x`.** One class ties with a reset's `[type="button"]`. The element
  type breaks the tie whichever stylesheet loads last. A PDF's Open is a link among the
  buttons, `a.clover-canvas-button`, and looks as they do: its glyph takes the controls'
  color itself, as a page's own color for its links comes before the one it would inherit
  (WCAG 1.4.11).
- **Everything is in `@layer clover`**, so a page's own unlayered rules win, a reset's
  included (but for the Map's `!important` ones, a filled window's place and size and an
  open ReadMore's text, §1). Where a reset removes a look that
  carries meaning, as with the markers on a Markdown body's lists (and with them
  VoiceOver's list semantics in Safari), the docs give the override, on Styling's Classes
  (`content/docs/styling/classes.mdx`).

## 5. What is not on the scale

Some values are not space between things, and stay as they are:

- **Dimensions**: the Body's height (`--clover-body-height`), panel widths and their
  bounds, thumbnail heights, menu widths, and a target's minimum size (24px, in CSS px
  as WCAG 2.5.8 measures it, such as the link lists' `min-block-size`, and that of Print, a
  button that looks as the files beside it in Download's list do). Use the scale
  where a dimension is really a space; the navigator, for example, is a golden
  rectangle, `2xl + xl` by `2xl`.
- **Hairlines**: a border or outline that shows, and each band of a focus ring, at most
  4px. A ring of several bands runs deeper: the viewport's, the player's, the map's and a
  PDF's column's are 7px. A link in a PDF is ringed outside its box, round each line it
  runs over, in the same three colors but 4px in all, so none of it covers the link's
  words, and as wide however far in the page is (`.clover-pdf-link-ring`). A slider's
  thumb is 12px (`--clover-transport-thumb`), and its rail `xs` tall
  (`--clover-transport-track`; Mat, 2026-10-28), a size on the scale.
- **Motion**: the controls leave on `--clover-controls-leave` (180ms, accelerating
  away), tucked `--clover-controls-tuck` (`s`) toward their edges, and come back on
  `--clover-controls-enter` (340ms, springing out a touch past and back). One pair for all
  of them, so they move as one. Reduced motion sets all three to zero: the controls still
  come and go, without moving. What loads with its code comes in on `--clover-arrive`
  (`scale.css`; Mat, 2026-11-20: "very subtle … to evoke content loading"): 320ms from
  nothing, opacity alone, on the roots of what its code shows, never the room they show
  in, which was there already and keeps still. What a press opens (a menu) and what a
  first view shows come at once. Reduced motion sets it to `none`.
- **Breakpoints**, percentages and viewport units. Breakpoints for a part's layout over
  the Body go by the Body, not the window: container queries on it
  (`.clover-canvas-media`), or, for a Scene's tools and pad, its size as the Scene
  measures it (`data-compact`, under 32rem wide or 24rem tall, gives them smaller cells). An
  inset that steps on a small screen goes by the window instead (under 31rem, once, on
  `:root`, §2; `not all and (min-width: 31rem)`, as Clover's oldest browsers read no range in
  a media query), so every part, and a template's pieces beside them, step at once (Mat,
  2026-10-31: "at smaller viewports"). So does About's thumbnail, over its label rather
  than beside it under a 24rem window (Mat, 2026-12-05), as About's width there is a
  phone's less a floating pane's strip.

## 6. Adding or changing a style

1. Name the component's root class; select its insides by structure.
2. Is it a member of a family? Add it to the family's list and keep only what differs.
   Add its module to the family sheet's owners too (`OWNERS` in
   `build/clover-sheets.mjs`), or its element loses the family's rules.
3. For each space, ask what the two things belong to and take that step (§3). For a
   place, add up steps with `calc()`.
4. Leave its text at the page's size, or use one of the four text steps (`xs`, `s`, `m`,
   `l`). Never set a font family or a size between the steps, and set a line height
   only as §1 allows: `1` on a one-line control or count, a leading of its own for a
   title or words over the Body (1.2 to 1.35), and `inherit` where a library sets its
   own (the Map's credits).
5. A control that shows an icon alone gets a popover (§7).
6. Each declaration lands in a tier of its own (`build/tiers.mjs`): base.css, the
   structure; spacing.css, the margins, paddings and gaps; the rest is the look, in
   styles.css and templates.css, and for a recording, a Scene, a PDF, a map or a vertical
   slider in the sheet that loads with its code. A new property goes in its tier's list.
   Something positioned over other content and filled is a surface (`SURFACES`), or
   needs none (`UNDERLAID`); something over the picture that lets it show through is
   `SEE_THROUGH`; a bar a press drags shows in the text's color, and keeps the room
   its area to grab reaches into beside it (`BARS`, `--clover-bar-reach-start` and
   `-end`), which spacing.css takes back;
   room kept for a control reads `--clover-control`, and a glyph's `fill` or `stroke` in
   the text's color (`currentColor`), `none` or `transparent` shows its shape, so base.css
   keeps a copy of each. Run `node --test build/tiers.test.mjs` after a build.
7. Run `npx vitest run src/styles`. It fails on a literal rem or em in a spacing, inset
   or font-size declaration, on pixel spacing above a 4px hairline, on a font size that
   is not a text step or `inherit`, on any font family, and on a color token that falls
   back to two different literals. Then check the stylesheet's size in
   `npm run test:build`.

## 7. Every control names itself: an accessibility boon

Every control that shows an icon alone shows its name in a popover on hover and on
keyboard focus, with its keyboard shortcut when it has one: "Zoom in (+)", "Mute (M)",
"Play (K)". It is `Tip` (`ui/Tip.tsx`, styled in `ui/Tip.css`), and it is public, so a
control of your own can carry the same.

This is a boon for more readers than any one feature: a sighted reader learns what an
icon does without trying it, a keyboard reader sees where focus is and what it will do,
a speech-input reader sees the words to say to press it, and anyone sees the key that
does it faster.

- **The same words as the accessible name.** The popover says what the control's
  `aria-label` (or its visually hidden name) says, from the same i18n string, or, where
  the name goes on to say which control it is, a word the name holds: an annotation page's
  eye shows "Hide", named "Hide" and the page's label (else "Hide annotations"); a
  Contents entry's chevron shows "Sections", named "Sections in" and the entry; and a
  folded choice of languages shows "Language", named by the code it shows ("EN,
  Language"). So what is seen is what a screen reader reads and what voice control answers
  to (WCAG 2.1, 2.5.3 Label in Name). The format of a name and its key is itself a string,
  `controlShortcut` (`"{{label}} ({{shortcut}})"`), so a language orders and punctuates it
  its own way.
- **Keys are announced too.** The control carries `aria-keyshortcuts` (WAI-ARIA key
  names: `Plus`, `Shift+R`, `K Space`). A popover names a key only once the Canvas
  handles it (`SHORTCUTS` in `ui/Tip.tsx`), and the Canvas takes its keys while any of
  its own controls but an `input` (the seek bar, the volume, a menu's choices) has focus
  (`forwardShortcut`), so the key a popover shows works where the reader is.
- **Content on Hover or Focus (WCAG 2.1, 1.4.13).** It shows on keyboard focus, not on
  hover alone. Escape hides it without moving the pointer or focus, and, while it shows,
  takes the key (`preventDefault()`), so a popup around its control (a menu, the image
  controls' tray, the caption box, a floating Panel, the Lightbox) stays open for the
  next Escape: one Escape closes one thing (§0). A popup its control opened
  (`aria-expanded="true"`) is in front of it, and takes the Escape first. Hidden, it takes no
  pointer, so whatever it covered can be reached, and it shows again when the pointer
  next enters the control. It is hoverable: the gap to the control is bridged, so the
  pointer can move onto it. It stays until the pointer or focus leaves. Under the
  pointer it waits a moment, so passing over a row does not flash every popover in it;
  on focus it shows at once.
- **Not `title`.** A native tooltip shows on hover only, never on focus or touch, cannot
  be dismissed, and is read inconsistently. Clover's controls set no `title`, and their
  icons no SVG `<title>`, which browsers also show as a tooltip.
- **Read once.** The popover is `aria-hidden`; the name and key are the control's.
- **Placed by family**, `xs` from the control: above by default; below a control along
  the top of what it sits on (the cluster, the panel's close, a toolbar); at either end
  of a row, lined up with the
  control's outer edge, so it stays inside the Body; and beside a split's handle, at
  its grip, over the pane after it (a handle is as tall as its layout, so a popover
  above or below would put the name at its far ends). Then, each time it shows, it is
  measured and kept inside what clips it (the Body, a scrolling panel, the window),
  `xs` clear: it wraps to the room there is and moves in from the edge, so text spacing,
  zoom or a longer language never cut a name off (WCAG 1.4.10, 1.4.12).
- **A hotspot's popover** wraps, no wider than the Body, and sits on the side of the
  hotspot with more room, or, where it is numbered, beside its number (Mat, 2026-12-22:
  "can we bring this closer to the number?"). It is kept inside the Body, `xs` from its
  sides, and down clear of the controls over it (Mat, 2026-11-01): `s` under the cluster
  or a navigator, `m` over a recording's transport, else `xs` from the Body's top and
  foot. On a Body too short for that, it may run under the controls, still `xs` inside the
  Body. Where neither side has room, it moves over the hotspot.
  It shows for the active hotspot
  without the pointer on it: the one picked, at once, and one whose entry is pointed at
  or holds the keyboard's focus in a list beside the Canvas or in its menu, after the
  moment a popover waits under the pointer (Mat, 2026-12-02: "keyboard focusing on
  annotation should be treated like a hover. where it highlights annotation in canvas
  and draws the popover"). One at a time.
- **An annotation's words over the Canvas**, in a hotspot's popover or a seek bar mark's,
  are on the controls' own fill, in their glyph color (`--clover-color-control` and
  `--clover-color-control-glyph`), as the buttons around them are, on a light page and a
  dark one (Mat, 2026-12-30: "make it so annotation text background always matches the
  button background in canvas. I don't like the inverted look"). Until then they took the
  page's `primary`, which is light on a dark page. A page that sets the controls' two
  colors keeps them 4.5:1 apart, as they hold text now (WCAG 1.4.3). So a mark's words
  are in the glyph color itself, their time standing out by its weight: a quieter tone
  between the two would be under 4.5:1 wherever a page sets them close to that.
- **Part of its control, not something to press.** A control that acts on press or drag
  ignores presses that start on its `.clover-tip`, and the Tip keeps `cursor: default`,
  as a split's handle does. The Scene's rotate pad does not yet: a press held on a rotate
  button's popover turns the view, and the popover keeps the button's `cursor: pointer`.
- **Plain without the stylesheet.** It reads as text beside the icon: a visible label.
  `Previous` and `Next` show an arrow alone. Each hides its name for sight with an inline
  style, so it stays hidden without the stylesheet too, and adds the popover, so the name
  never shows twice.
- **For a control of your own:** give it the `aria-label` (and `aria-keyshortcuts`), and
  put `<Clover.Tip label={label} shortcut={shortcut} />` inside it, last. On a page of web
  components, `<clover-tip label="…" keys="…">` goes inside it, last (`keys` as
  `aria-keyshortcuts` names the key, `glyph` as the popover shows it).

## 8. Words in sentence case

Every name, button, menu item, tab, heading, title and link Clover shows is in sentence
case: a capital opens it, and inside it marks a proper name, nothing else. "More
information", "View all", "No results", "Show items", "Hide annotations", "Zoom in". The
docs site keeps the same rule for its menus, calls to action and headings (Mat,
2026-10-22; root `AGENTS.md`). `src/i18n/locales/locales.test.ts` checks the second half
for Clover's English: a capital inside a string opens a sentence, a quotation or a
parenthesis, follows a colon, or is a name `PROPER_NAMES` lists. The opening capital,
and every other language, are review.

Sentence case reads as one person speaking to another, and it leaves a capital to mean
something: "Open the full Manifest" names a IIIF resource, where "Show items" asks no
reader to know a part's name.

- **Proper names keep their capitals**, as their owners write them: Clover; IIIF, its
  resource types (`Collection`, `Manifest`, `Canvas`, `Range`) and its specifications
  (the Image API, Content Search, Content State); the IIIF Cookbook; keys (Escape, Shift,
  Space, a letter); acronyms; people, places, institutions, products and languages.
- **A part's name only where the words name the part.** The docs' headings "In the
  Viewer" and "Outside a Root" name components. Clover's own interface speaks to a reader, who
  knows no part's name: "Show items", "Hide annotations".
- **Text from a resource is shown as written.** A label, a summary, a metadata line: never
  recased, in either direction. No Clover style sets words in capitals
  (`text-transform`), so a screen reader, a copy and a page without the stylesheet read
  what is shown.
- **Each language keeps its own conventions.** A translation follows its language's case,
  never English's: the shipped languages use sentence case too, and German would
  capitalize its nouns.
- **A string with a new proper name** adds it to `PROPER_NAMES` in the locales test, which
  lists IIIF's resource types, keys and acronyms.

## 9. Glyphs: one grid, three weights, gaps on the scale

Clover's glyphs follow one system (Mat, 2026-11-21, normalizing its icons: "what helps
with normalization across the clover system … that is most key"), so its controls read as
one family at every size and at any `--clover-glyph-weight`. `AGENTS.md` keeps where each
glyph lives and how each was chosen.

- **One grid.** Every glyph is a shape on a 512 box (`viewBox="0 0 512 512"`). At 1rem a
  unit is 1/512 of the page's size, so the scale's steps fall on the grid: `2xs` is 121,
  `3xs` 75. Every point is a whole unit: a tenth costs bytes for less than a thirtieth of
  a pixel.
- **Three weights.** Regular, 40 on the grid at 1rem and 48 at `text-s`, for every stroked
  glyph; Bold, 56, for chevrons (the caret); Light, 32, for page layouts alone (Mat,
  2026-11-16: "a bit too bold/illegible"). A glyph shown at two sizes keeps one weight:
  Close's cross is the field's Clear, at `text-s` too (Mat, 2026-11-21: "they should use
  one"). `--clover-glyph-weight`
  scales every stroke, 1.2 by default, so Regular is 1.5px at 1rem. The grid's numbers
  stay the glyphs' own weights, and a new weight gets its rule in `styles/scale.css`.
- **Stroked acts, solid opens.** A stroked glyph acts on the view (zoom, rotate, full
  screen, Reset view); a solid one opens something (About, the map, the options' gear,
  the Annotations card over its region). A toggle shows its state by its shape, filled
  while on (the Panel toggle, captions) or struck through (Hide), never by color alone
  (WCAG 1.4.1).
- **A frame keeps its outer edge** as its stroke changes, so a filled twin stays its size
  (the captions' card, the fit's frame, the Panel toggle).
- **One drawing per meaning.** A glyph a part and a template both show is drawn once, in
  `src/ui/glyphs/`, and exported as `…Glyph`. Every chevron is the caret, turned; one
  cross closes and clears; one speaker stands for sound; one box and arrow opens a new
  tab; one pair of arrows goes into full screen and, turned, comes back out, as Document's
  Back to pages does. Glyphs of one family share their parts: Expand points in with Exit
  full screen's arrow, in Reset view's frame, the viewfinder's square and corners.

**Gaps are steps of the scale** (Mat, 2026-11-21: "for all icons. normalize gaps between
strokes. … use gr steps. to increase/decrease gaps for elements that more closely
releated. the same way we handle layout."). The room between a glyph's parts, ink to ink
at the grid's own weights, is a step of the golden scale at the glyph's size, smaller the
more closely the parts belong together, as §3 chooses a layout's: `2xs` and `3xs` on the
grid, and under them two steps no layout needs, φ⁻⁵ and φ⁻⁶, in whole units.

| Relationship        | Gap         | Examples                                                                                                                                                                                                                                                                                                             |
| ------------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Across a glyph      | 121 (`2xs`) | Reset view's corners and its center; Fill's and Fit's arrows                                                                                                                                                                                                                                                         |
| Separate things     | 75 (`3xs`)  | Chapters' lines; Pause's bars; Download's arrow and its line; the Map picture's sun and peaks; Full screen's two arrows tail to tail, and Exit full screen's head to head, across the middle                                                                                                                         |
| Parts of one figure | 46 (φ⁻⁵)    | The layers of Views, Collection and Choice; a transcript's lines; Auto layout's pages; a dot and its line or stem (Chapters, About); the speaker and its waves or cross; a box and its arrow (the external link, Expand); a frame and what is in it (Fill, Fit, Expand, the Map picture); Selection outline's sheets |
| A cut in one shape  | 28 (φ⁻⁶)    | The A and 文 of the languages glyph; the Annotations card and its region; Hide's pupil in its eye; the captions' two Cs; a speaker's waves                                                                                                                                                                           |

A gap may sit a unit off its step, as every point is a whole unit. Glyphs that share a
frame hold what is in it at one height: the captions' Cs and Fill's and Fit's arrows sit
62 from its top and foot, so the three match. A new glyph takes these steps, chosen by
what its parts belong to, as §3's table chooses a space.

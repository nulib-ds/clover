# @nulib/clover

The composable 4.x Clover, used two ways: the ready-made `Viewer` (the default export,
`<Viewer iiifContent={url} template={Document} />`), or parts with dot notation around one
`Clover.Root` (named exports). The Viewer only draws a template, and every template is
built only from the parts. It is an npm workspace of the
repository, set up to publish (see "Publishing" and "Releasing" in the root `AGENTS.md`),
its version Mat's and its publishing the Release workflow's. The repository root is its
documentation site. The
3.x line, `@samvera/clover-iiif`, is kept separately, on the repository's `v3` branch.

The root `AGENTS.md` applies here too, including the agents' scope of work: no commits,
staging, `git mv`, versions or publishing.

## Prime directive

WCAG 2.2 AA, as the root `AGENTS.md` and `DESIGN.md` §0 state: non-negotiable, above
every rule below.

- **The higher-contrast mode** (`highContrast`; Mat, 2026-10-29: for an accent that cannot
  carry white text, never a second accent color). A root (a `Root`, or a part standing
  alone: `CanvasView`, `SceneView`, `MapView`, Items' views) writes `data-high-contrast` on
  its element from `useHighContrast` (`hooks/useHighContrast.ts`): its prop, or the
  reader's `prefers-contrast: more`, followed as it changes. Styles key on the attribute
  around them (`:where([data-high-contrast])`), so the parts inside follow without being
  told, and a page may set it on an element around Clover. Its values are in
  `styles/contrast.css`, which as elements rides apart with the scale's (`APART`,
  `build/clover-sheets.mjs`), as every element loads it: grouped, it brought the whole
  stylesheet to every page (2026-10-30). In it the accent paints only rings, outlines, lines and marks;
  a fill of the accent under a glyph or words takes `--clover-accent-fill` (the controls'
  dark fill), with no ring at rest, `--clover-accent-ring-hover` under the pointer and
  `--clover-accent-ring` while chosen or open, 3px and 1px clear as Items rings an item,
  never over a control's focus ring (`:not(:focus-visible)`). Nothing eases in it (Mat,
  2026-10-29: eased, a ring blinked in from the glyph's color): `--clover-transition` is
  `none` there, and a control with a transition of its own stops it in its mode rule. Text in the accent falls back
  through `--clover-accent-text-fallback`. A new accent fill under a glyph or words reads
  the mode's fill first, `var(--clover-accent-fill, var(--clover-color-accent, #0065c3))`,
  which `contrast.css` sets inside the mode alone, so the one rule serves both (its rings
  in a mode rule beside it), or gives the mode's fill in such a rule, in its part's
  stylesheet: `styles/contrast.test.tsx` fails naming it otherwise, and a fill that is
  decoration alone goes on its `DECORATION` list.
- **What a resource `provides`** (Mat, 2026-10-29: "an important inclusion in
  presentation 4.0 … valuable for accessibility reasons and annotation guidance going
  forward"). Presentation 4 puts `provides` on a `supplementing` annotation to say what
  its file is for, from IIIF's registry of accessibility values (`closedCaptions`,
  `subtitles`, `transcript`, `audioDescription`, `signLanguage`, `alternativeText`,
  `longDescription`…), and clients "should process" it. It is the publisher's own word on
  a resource's accessibility features, so Clover reads it, and every feature that offers
  one of them reads it too: never a file's label, name or extension in its place, and
  never against it. Today WebVTT (Cookbook 0219, `timedTextKind` in `Canvas/layout.ts`):
  `closedCaptions` a captions track; `subtitles` or `translation` a subtitles track; a
  `transcript` alone the Transcript's, never offered as captions, which it is not; nothing
  (Presentation 3), or only what timed text is not, captions, as before. What is not read
  yet, and why it counts, is in `ACCESSIBILITY.md` ("What a resource provides").

## Package rules

- **Vocabulary** (Mat, 2026-10-23), as the root `AGENTS.md` sets it: the Body, never
  "stage"; the controls, never "chrome" (`--clover-controls-*`, `data-controls`,
  `components/Body/`, `useControlsVisibility`, `MediaBody`); a template's `-body` class on
  its `Clover.Body` alone, `-panes` on its `Split`, and Document's scrolling pages its
  column (`.clover-template-document-column`).
- **We build from the leaf-level components out** (Mat, 2026-10-31): never define
  something in a template unless it is specific to that template's UX.
- **Parity between the templates** (Mat, 2026-11-16: "parity between the templates is the
  path"): a behavior is a part's rule, the same in every template and layout of parts
  (an annotation as it relates to the Body: "this should be a rule for annotations as they
  relate to body. not a template specific thing"), never one template's addition. So
  Document's pages in its column that its Body is not on, stills it draws itself, show no
  annotation, a region's or a whole Canvas's line, as Default shows none outside its Body.
- **Specs speak for the docs' agent helpers** (the root `AGENTS.md`, "Agent tools
  (WebMCP)"; Mat, 2026-10-26). The docs read every part, prop and template from the
  element specs (`src/web-components/specs/`) to check and write layouts for agents
  (`docs/lib/compose/`), so keep each spec's words in their patterns: a Viewer prop only
  some templates read opens its description with their names ("Default and Document: …"),
  the Viewer's description names each template with what it is ("Gallery (a grid, …)"),
  and a prop read only alone or only in a Root opens "Alone: …" or "Inside a root: …". A
  new part or template is in the catalog once its spec is;
  `docs/lib/compose/catalog.test.ts` says what else it needs (a line in `capabilities.ts`,
  a docs page).
- **Relative imports only.** Nothing in `src/` imports `src/...`, `docs/...` or
  `@samvera/clover-iiif`; ESLint forbids it. The Vite build throws on any bare import that
  is not a declared dependency or peer, so OpenSeadragon, Radix and the like cannot slip
  in. Code copied from 3.x (fullscreen, hls, i18n, the control cluster) is copied on
  purpose, and the copies may drift.
- **Dependencies:** peers `react` and `react-dom` (18 or 19). Dependencies are
  `@iiif/parser@4` (the Presentation 4 upgrader, loaded on demand, and P4 types),
  `@iiif/presentation-3` (types), and `dompurify`, `hls.js` and `maplibre-gl`, all loaded
  on demand. MPEG-DASH takes none: Clover's own player plays it (`Canvas/media/dash/`,
  "Video and sound"). A PDF takes none either: PDF.js is compiled into the package, so
  `pdfjs-dist` is a devDependency, pinned exactly ("PDF.js", under "Build and test").
  `three` is an optional peer, needed only by a page importing `@nulib/clover/three`
  (Mat, 2026-10-27). `@iiif/helpers` is a devDependency, for
  `i18n/languages.test.ts`'s parity with Clover's `closestLanguage` alone (Mat, 2026-10-27).
  The docs keep helpers 1.x, and the 3.x docs' `@samvera/clover-iiif` parser 2, at the
  root; npm nests the package's own copies under `packages/clover/node_modules`. No Vault:
  it is 19.5 kB gzip. Add a dependency only when a milestone needs it.
- **ES modules only**, one file per source module (`preserveModules`), named exports
  only. Every public export is documented, or not exported (Mat, 2026-10-27, as 4.0 fixes
  the API): the helpers (`toPresentation4`, `readAs`, `toPlainText`, `localize`, the
  thumbnails', the content states', the views' (`groupViews`, `resolveBehavior`,
  `resolveDirection`) and the maps' (`core/geo.ts`, `setMapWorkerUrl`)) and what the
  templates share
  (`templates/shared/`, from `@nulib/clover/templates`) on the docs' Helpers page
  (`content/docs/composing/helpers.mdx`; Mat, 2026-11-04, issue #391: docs reference only what npm
  ships, and "helpers should have its own page"). A
  template imports nothing from `shared/` that `templates/index.ts` does not export
  (`templates.test.tsx` holds it), so a copy swaps `../../parts` for `@nulib/clover` and
  `../shared/…` for `@nulib/clover/templates`, the same for every template; its README
  gives those steps, linking the Helpers page. A Panel sits on the Body's end or start
  (`usePanelPane`'s `side`, Mat, 2026-11-04): `PanelPane` draws its SplitHandle and spine
  after it on the start side, the pane carries `data-side`, `Default.css` slides it in
  from the start over the Body, and its `PanelToggle` takes the same `side`
  (`data-side` on the button), pinned to the controls' start corner (`Canvas.css`), its
  glyph mirrored (`Button.css`). Styling's states table lists both. `createClover` and `isPresentation4` are not exported (a page reads a Root through
  `useClover` and the hooks); `toPresentation4` is.
  `import * as Clover from "@nulib/clover"` gives dot notation and still tree-shakes;
  `build/consumer.test.mjs` asserts that. Never an aggregate object or `Root.Item = …`
  statics. A CommonJS build beside it would let an app load two copies and split the React
  context the parts share.
- **Styles:** colocated `.css` files, listed by hand in `src/styles/clover.css` and built
  into `dist/styles.css` (esbuild), which `build/styles.mjs` wraps in `@layer clover`.
  Keep the aggregate's imports plain: the docs import it from source, and Next 14 reads
  `@import … layer()` as a media query that never matches. Package JS never imports CSS.
  Only the part sheets of what loads as it draws, a recording's, a Scene's, a PDF's, a
  map's, a vertical slider's, the pager's, the Panel's sections' and a Canvas's hotspots' and
  placeholder's (`LAZY_PARTS`, `build/clover-sheets.mjs`; the sections' since Mat,
  2026-11-20: "Yes, move them", the rest that day: "Yes, split them"), come with their
  code instead,
  and `styles.css` leaves them out (the docs, from source, take the list whole): the
  React build (`lazySheets`) has every module that draws what they style (their sheets'
  `OWNERS`) hand its sheet to `ui/adoptSheet.ts`, which the document adopts (a
  constructed sheet, after every other, which a strict CSP allows; a `<style>` where a
  browser cannot adopt one, given the page's nonce, `ui/cspNonce.ts`, as the elements'
  are). A call, never an import for its side effect, which `sideEffects` would let a
  bundler drop. Such a sheet never shifts the layout (Mat, 2026-11-20: "make sure lazy
  loaded css doesn't have any client/run layout shifts"): it styles only what its own
  code draws, which no server's HTML holds (but a Map's box, as a page whose server
  draws a Map imports its sheet), so it is in the page before that code's first paint
  and restyles nothing already drawn; `build/styles.test.mjs` fails on a part that draws
  what it styles, a tie it would flip, a property it reads that another part sets, and
  a server's HTML holding what it styles. What is drawn before that code comes keeps its
  rules up front: the Canvas held back behind a placeholder (`data-placeholder`) and the
  overlay layer the hotspots share with a picture's text (`Canvas.css`), the count a
  header draws where no pager is (`Position.css`), and the pager's room while its code
  loads (`PagerRoom` in `Items.tsx`, `Position.css`): its box unseen, its widest count, a
  count menu's chevron and its two steps, so a header's line neither grows nor wraps as
  the pager comes (a Collection's line did, 2026-11-20). Change the pager's sizes in
  `Pager.css`, and its room's with them.
  A sheet several such parts draw with is a part sheet of its own (`SHARED`; Mat,
  2026-11-20: "Shared sheets"), adopted by each of its owners, so it comes with whichever
  is first: the sections' rows (`Panel/Rows.css`), the language codes (`ui/Codes.css`),
  an annotation's bodies (`Annotations/EntryBodies.css`), in a list and in a Canvas's
  information, and the rail of a recording's sliders, an animation's and a PDF's
  (`ui/Rail.css`; 2026-12-27).
  Never one a first view draws, or a module that draws it from its first paint: the steps
  (`ui/Steps.css`, the Panel's tab row and the Canvas's tray step with its buttons), a
  menu's and a cue's rules (the transport writes them, and every Timeline would carry
  them from its first view), nor one a public part draws with what a page hands it, which
  a server may draw (`ui/Inset.css`). A section's rule that overrides a shared one is
  named by the section's root (`.clover-transcript .clover-transcript-cues`), so it
  wins whichever sheet comes in first, and a template's outweighs a shared one, as such
  a sheet comes after `templates.css`. `build/styles.test.mjs` fails on a module that
  draws what a sheet loaded with its code styles without bringing it (adopting it,
  importing a module that does, or drawn only by modules that do; a class built from a
  prefix, `${part}-languages`, is its template's), and on a tie by a shorthand and its
  longhand (`margin` and `margin-inline-start`), not only by one name. A module that
  imports a helper from one that adopts a sheet brings that sheet: keep the helper
  beside its only reader (`startOf` in `AnnotationMenu.tsx`, apart from the hotspots).
  What such a sheet styles comes in softly as its code comes (Mat, 2026-11-20: "very
  subtle … to evoke content loading … almost the absence of something but with the
  expectation there will be something"): its roots take `animation: var(--clover-arrive)`
  (`styles/scale.css`: 320ms, opacity alone from nothing, the token and its keyframes in
  core, `none` where the system asks for reduced motion), never the room they are drawn
  in, which was there already and keeps still: a Scene's view and controls, never its
  figure, which takes the place of the Body's waiting box (`Body/Pending.tsx`). What a
  press opens shows at once (a menu, About's downloads), and so does what a first view
  draws. `build/styles.test.mjs` fails on a sheet loaded with its code that has no root
  taking it, but those with nothing of their own to show (`ARRIVES_INSIDE`: the vertical
  slider, a picture's text, the rows, a slider's rail).
  A way of drawing a part that is seldom wanted
  can load apart so: the vertical slider's rules ride with
  `Items/vertical/ItemsVertical.ts`, a module of nothing else, which `ItemsView` loads
  itself, drawing nothing until it is in (Mat, 2026-11-06), never under Suspense, whose
  fallback hides what was drawn and whose reveal React holds back up to 300 ms, and the
  pager's with `PagerLayout.tsx`, which Items loads as it draws one (`Previous` and
  `Next` are `Pager.tsx`, which never brings it); such a sheet extends its part's
  (`EXTENDING`, `build/clover-sheets.mjs`), and a sheet both draw with is that part's.
  A template's own
  rules stay in its sheet, as a copied template imports only `@nulib/clover` and
  `@nulib/clover/templates`. A page whose server draws one imports its part sheet too.
  Core never reads what only such a sheet sets: a recording's still draws before its
  transport loads (so `--clover-transport-room` is `Canvas.css`'s). MapLibre's
  stylesheet comes the same way, with MapLibre, where the page has none (the Map,
  below). Color tokens are `--clover-color-*` with literal fallbacks, since a page sets them,
  each token's the same literal everywhere, the default Styling's Variables gives
  (`src/styles/colors.test.ts`). The
  scale's tokens (`--clover-space-*`, `--clover-text-*`, `--clover-control`) are defined
  in `src/styles/scale.css`, first in the list, and need none. Add every new stylesheet to
  the list. The same sheets are built again a part at a time (`dist/styles/<part>.css`,
  `partSheets` in `build/clover-sheets.mjs`): each sheet goes in the part sheet of the
  parts that draw what it styles (`OWNERS`, a `ui/` module standing for its importers),
  else `core.css`. Each is plain `@layer clover`, its sheets in the list's order, and a
  page imports `core.css` first: `build/styles.test.mjs` fails on any tie (same
  specificity and property, the same element) between two other parts, or where core's
  rule comes later in the list, as either would cascade apart from `styles.css`. A new
  `components/` directory gets a line in `PART_SHEETS`; the test fails until it does. A
  part that draws another inside it (the Panel's Collection section draws `Items`) names
  that part's sheet in `DRAWN_INSIDE`, and Styling's table says so; the test fails on one
  missing or stale. Keyframes shared across part sheets go in a sheet of their own, which
  falls to core (`ui/Shade.css`), as an animation whose keyframes are in neither its own
  part sheet nor core fails the test too, as does a container query or a custom property
  read with no fallback given only in another part's sheet. A sheet that loads with its
  code is adopted after `templates.css`, so it may tie with no template's rule either.
  In a browser, `node e2e/check-sheets.mjs --parts` renders each part with the sheets
  Styling gives it (`PARTS` there) and compares every node's computed style with
  `styles.css`'s.
- **The stylesheet in tiers** (Mat, 2026-11-06: "base styling that simply handles z index,
  very basic layout, hidden/nones/absolutes/relatives … spacing/paddings … defined else in
  a spacing.css"): `dist/base.css`, the structure of every part and template, and
  `dist/spacing.css`, every margin, padding and gap, which a page with a look of its own
  imports in place of `styles.css` and `templates.css`, base first. The build derives
  both from the same sheets (`build/tiers.mjs`), by each declaration's property (`BASE`,
  `SPACING`, `LOOK`), so a part's sheet stays one file, written as it always was, and
  nothing is split by hand. A property in no tier fails the build: add it to its list. A
  custom property goes in the lowest tier that reads it, the scale and what a script
  reads in base. `cursor` is base (Mat, 2026-11-07: "if it had a cursor in fully styled,
  keep it for base"). Base.css alone must draw a layout that works (WCAG 2.2 AA): it keeps
  a copy of the spacing and paint that are structure (`structural`: an `auto` margin, a
  margin or padding of a control's room, a zero margin or padding on Items' own elements,
  which undoes a figure's or a list's browser margins (Mat, 2026-11-07: "for items only,
  retain that and override figure defaults"), a glyph's `fill` or `stroke` in
  `currentColor` or none, and the see-through ground of what lies over the picture,
  `SEE_THROUGH`: the hotspots, nothing laid over the picture where they point, and the
  button over a renderer's preview among Document's pages, and what keeps the unseen words
  over a picture or a PDF from a page's own rules, `TextLayer.css`'s and `words.css`'s with
  `!important`), leaves
  to the browser an input the look hides to draw its own way
  (`drawnByTheLook`), and gives what lies over other content a surface in `Canvas` and
  `CanvasText` (`SURFACES`). A new element positioned over others and filled goes in
  `SURFACES`, or in `UNDERLAID` where it needs no surface: `build/tiers.test.mjs` fails
  naming it. What is a surface only in a state (a pane a Split floats over the others, a
  layout's own drawer, a root filling the window) goes in `FLOATING`, by its selector.
  Something over the picture that the look leaves see-through goes in
  `SEE_THROUGH`. Focus that only the look shows is base.css's too, where the browser's own
  ring can't show whole (N82, 2026-12-23; WCAG 2.4.7): what is ringed inside its edge, over
  what it holds, goes in `FOCUSED_VIEWS` by the selector of the positioned element the ring
  lies in, while focus should show there, and base.css has the whole ring; what is ringed
  round its edge, in `FOCUSED_ENTRIES`. Both are in `CanvasText` and `Canvas`, never the
  accent, which is the look's.
  Base.css marks itself (`--clover-stylesheet: base` on `:root`), and
  `ui/adoptSheet.ts` adopts none of the part sheets that load with their code where it
  is, MapLibre's still. The elements' registry (`src/web-components/styles.ts`) reads the
  mark too, once, as the first of Clover's sheets would go in, and brings none of them,
  the elements' own display rules and MapLibre's still: a page links base.css before the
  elements' script, which waits for the page's stylesheets. Never swap them out when the
  mark comes later: base.css replaces Clover's sheets before any is in, so nothing of
  Clover's look is drawn and then taken away (no flash); arriving after the first of
  them is in, it changes nothing. The harness and the
  elements' page show either: `?css=base`, `?css=spacing` (base then spacing,
  `e2e/clover-tiers.mjs`).
- **Space, type and selectors follow `DESIGN.md`.** Every space and text size is a step of
  the golden scale from the page's own 1rem, chosen by how closely things belong together
  (a container's inset one step above the gap between its children). Never set a font
  family or a base size, or a line height on running text (`DESIGN.md` §1 says where one
  is set): Clover reads at the page's type. Select a part's insides by structure under its
  one root class, and write families (round controls, field pills, rows, fields) once. `src/styles/scale.test.ts` fails on any literal rem or em in
  spacing, and on any font family.
- **A box that scrolls is settled for the keyboard** (N77, 2026-12-22). Browsers disagree
  on which are Tab stops by themselves: Firefox makes one of any box that scrolls and has
  no `tabindex`, whatever it holds, Chromium of one with nothing in it to focus, and
  WebKit of none. So each box Clover has scroll is one of two things, and
  `src/styles/scrolls.test.ts` fails on a rule (`overflow: auto`, `scroll`, or one axis
  `hidden` with nothing said of the other) until it says which:
  - **No stop,** where it always holds stops of its own, which reach and scroll all of it:
    `{...noTabStop}` (`ui/noTabStop.ts`), a `tabindex` of -1, or `takeTabStop(element)` for
    an element drawn elsewhere (a Root in full screen, `<clover-split-pane>`, MapLibre's
    credits). Only while it surely holds one: a strip of items, a pane over the others
    (its close button), a Transcript's cues and never its plain words. The keys pressed
    in it scroll it as they did.
  - **A stop while it scrolls,** where it may hold words alone (WCAG 2.1.1): a `tabindex`
    of 0, a role, a name, and Clover's ring inside its edge, all gone while the whole of
    it shows. An accordion's open section (`markScrolls`), the one open in Document
    (`SectionContent.tsx`), the Map's credits with no link in them (`MapView`), a request
    for access taller than the Body, and the words selected over a picture (`TextLayer`).
  - **A press goes by a box that is no stop,** as if it had no `tabindex`. With one there,
    a press on its ground would focus it, and the next Tab go to its first stop, scrolled
    back to it (Chromium, Firefox), in place of on from the spot pressed. So it is gone
    from a `pointerdown` until that press has moved the focus. Never by a listener for
    `mousedown` or `click` on the box: browsers report a box with one as something to
    click, which NVDA reads out ("clickable"), and as an element each listener is on its
    own box (Preact).
  - `@nulib/clover` exports `noTabStop`, for a page's own boxes and because a template
    takes only what the package exports.
  - `e2e/specs/scroll-boxes.spec.ts` brings each to where it scrolls, in Chromium, WebKit
    and Firefox (`text.spec.ts` the words selected over a picture). A new one that is no
    stop goes in its `BOXES`.
- **Plain-layout scaffolding.** Every part must still lay out plainly without the
  stylesheet: semantic HTML in reading order, SVG icons with `width`/`height`
  attributes, and the few functional styles inline (the Body's position and height,
  track overflow, visually hidden text, `hidden` on closed popovers). Everything visual
  goes in the stylesheet. The Canvas's figure, viewport, surface and DOM layers set their
  geometry inline. Without it, WebKit grows the canvas without bound.
  `e2e/specs/plain.spec.ts` checks this layout in every engine.
- **What goes full screen** is the Root a Canvas, Scene or player is in, a template's Viewer
  or a page's own layout, so a reader goes on through the resource there, its Items and
  Panel too; a Canvas on its own goes itself (`getCloverRoot`, `lib/fullscreen.ts`; Mat,
  2026-10-29: a regression of 2026-10-10 had taken the Canvas alone). Not across a
  `<dialog>` in the Root (a page's own modal one), which full screen over it would hide;
  the Gallery's lightbox is a layer in its Root, so the Root goes, the lightbox filling it. A
  control names its state by containment (`useWithinFullscreen`), never by the Canvas
  being the full-screen element (`useFullscreen`). The pill, "Exit full screen", shows on
  the Canvas or Scene full screen itself, or first in the Root that is
  (`useFullscreenExit`, `data-exit`; Mat, 2026-10-29: "we still need that exit
  button"), at its Body's top left. It goes as full screen does, by whatever way out, and
  first hands on the focus it has (WCAG 2.4.3; N79, 2026-12-22): to the Full screen
  control, else to the view, else to what opens the view behind a placeholder's still
  (`NEXT`). It does so at `fullscreenchange`, never in an effect once it is hidden:
  Chromium lets go of an element's focus in the moment it is hidden, inside React's
  commit, so an effect finds none to hand on. Focus anywhere else stays where it is.
  `e2e/specs/full-screen-focus.spec.ts` holds each way out, in full screen and with the
  window filled, in React and as elements. A Root in full screen is on Clover's ground and
  scrolls (`ExitFullscreen.css`), with no padding of its own but the screen's safe areas
  (`env(safe-area-inset-*)`, Mat, 2026-10-31: so an iPad's home indicator never covers
  the strip; nothing where a screen keeps nothing); the Default template
  fills the screen as `fill` fills its box.
- **Full screen** on an image or a Scene is always offered (Mat, 2026-12-03, #472).
  Where `isFullscreenSupported()` says an element cannot have it (iPhone Safari, a frame
  not allowed it), the root fills the window in its place, as OpenSeadragon's full page
  does: `data-fill-screen`, fixed over the window, the page's scroll locked, Escape and
  the way out undoing it (`fillWindow`, `lib/fullscreen.ts`). Its place and size are
  `!important` (`ExitFullscreen.css`), as a browser's own rules for `:fullscreen` are,
  and its least sizes zero (2026-12-10): what sizes or places it on the page gives way
  in full screen and must here, a template's least height (Default's, 574px in a window
  390px tall, with nothing to scroll), a Gallery's fixed one, the place a Canvas or a
  Scene sets inline (one by itself never left its box) and a page's own rule or `style`.
  It is the window's size and no taller, and a Root scrolls what a short window does not
  hold, since the page's own scroll is locked under it (WCAG 1.4.10, 2.4.7, 2.4.11).
  `e2e/specs/fill-screen.spec.ts` holds each thing that fills to it in a short window; a
  new one gets its case there. `ui/ExitFullscreen.test.ts` holds the rule as written,
  where CI runs. It fires
  `fullscreenchange` and `getFullscreenElement()` returns it, so everything that follows
  full screen follows it; a rule written for `:fullscreen` takes `:-webkit-full-screen`
  (Safari's own name for it until 16.4) and `[data-fill-screen]` too. A recording's
  transport offers full screen only where `useFullscreenSupported()` says so, or for a
  video, which assumes support on the server, so hydration matches.
  Where elements cannot go full screen (iPhone), a video goes to the system player: pass `toggleFullscreen(from, (at) => enterNativeFullscreen(video, at))`,
  `lib/videoFullscreen.ts`, which loads with the transport alone. Sound's `<video>` is
  never on the page (the scene does not place it), so `enterNativeFullscreen` places it
  first in its Canvas at full size, under the viewport, until `webkitendfullscreen`. The player is
  handed it a frame later. Handed over at once, a video that has never been laid out shows
  as black. Safari still honors the press. Checked in the iOS 26 Simulator.
- **Class names** are `clover-*`, and never one 3.x uses: both stylesheets load on the
  docs pages, and an app moving to 4.x may load both too. The Viewer's are its template's
  (`clover-template-default*`), not `clover-viewer*`. Before adding a class, grep `src/` for it. Copied 3.x classes were renamed (`clover-canvas-controls`,
  `clover-canvas-button`, `clover-canvas-exit-full-screen`, `clover-canvas-error`), so 3.x
  and 4.x styles never collide on one page.
- **Glyphs are drawn once** (Mat, 2026-11-21: normalizing Clover's icons, "what helps
  with normalization across the clover system … that is most key"): a glyph a part and a
  template both show is a module of its own in `ui/glyphs/`, a bare shape on a 512 grid
  that carries its own fill and stroke, and `parts` exports it as `…Glyph`
  (`Clover.CloseGlyph`), so a template imports it rather than drawing its own, and a page
  may use it in a control of its own (Customizing's Icons). Every chevron is its `Caret`,
  turned by `rotate` (`ui/Caret.tsx` gives it an svg and a size). Close is Regular, 40 at
  1rem and 48 at `text-s`; the caret Bold, 56. A new glyph goes there with its export, a
  `NEVER` reason in `specs/specs.test.ts` (an HTML page writes its svg itself) and its
  name on Customizing's Icons. One module each, as a bundler places a module in a chunk
  whole: grouped, the Gallery's lightbox took every glyph to its first view for its Close
  (about 0.9 kB gzip), and Items' element every glyph for its caret.
- **One Regular weight** (Mat, 2026-11-21, normalizing the icons; `DESIGN.md` §9 holds
  the glyph rules): every stroked glyph is
  Regular, 40 on its 512 grid at 1rem and 48 at `text-s` (Download, Hide; the languages
  glyph keeps 40, below, and one glyph shown at two sizes keeps one weight: the field's
  Clear is Close's own cross at 40, Mat, 2026-11-21: "why are these not the same. they
  should use one."; and the Annotations list's external link is 40 at `text-s` too,
  "these should just be one."); Bold, 56, for chevrons (the caret); the arrows of full
  screen and of Document's way back to its pages Regular, their solid heads a little
  smaller (2026-11-21); Light, 32, for page layouts alone (2026-11-16). Every stroked
  glyph scales by `--clover-glyph-weight` (Mat, 2026-11-21: "Add the setting"), one rule
  a weight in `styles/scale.css`, which every element loads, held by
  `ui/glyphs/weight.test.ts`: a new weight gets its rule there, or, drawn by one glyph
  alone, in that glyph's sheet (the languages glyph's outline, `ui/Codes.css`). It is 1.2 by default, a
  step up the ladder ("increase the default weight of glyphs a step"), so Regular draws
  as 48, 1.5px at 1rem; the grid's numbers stay the glyphs' own weights, and a weight
  named here is one on the grid. A
  frame keeps its outer edge as its stroke changes (Captions' card, the fit's frame, the
  Panel toggle), so a filled twin stays its size. Glyphs that parts share and no template
  shows are in `ui/glyphs/` too, unexported: the speaker (the transport's Volume, a
  recording with no artwork, in place of the music note it showed:
  `.clover-canvas-player-speaker`) and the external link (Annotations' links). The web components' build keeps the two out of its `glyphs` chunk,
  which every first view loads. Items draws its own speaker, the same drawing, held to
  the shared one by `ui/glyphs/Speaker.test.tsx`: imported, it cost every first view with
  Items 42 B gzip, the two seldom sharing a page. One Play (`PlayGlyph`), filled and
  stroked for its round corners, in the transports too, whose rule leaves unfilled only a
  stroked shape with no fill of its own (`Transport.css`); Pause is two rounded bars as
  tall as it shows (`mediaIcons.tsx`).
- **Gaps on the golden scale** (Mat, 2026-11-21: "for all icons. normalize gaps between
  strokes. … use gr steps … the same way we handle layout."): `DESIGN.md` §9 gives the
  steps, 121, 75, 46 and 28 on the grid, the relationship each is for and the glyphs
  that take it, with the rest of the glyph rules. Expand's box is 109 square, so it is 46
  from the arrow as from the frame. Open viewer's plus sits 44 inside its lens, left as
  drawn.
- **Reset view is a viewfinder** (Mat, 2026-11-21: 'think "reset view" -- it about bring
  the user back to the original point', then "for the center in view, I like the
  viewfinder"; an undo arrow before, which read as undoing the last thing and, beside
  Rotate's arrow, as another turn): four corner brackets at Regular (40, their corners a
  frame's) round a solid center (`Reset`, `ui/controlGlyphs.tsx`), the Canvas's and, in
  its rotate pad's corner, the Scene's. Under the pointer or focused it draws in
  (`transform: scale(0.875)`, a pixel a side at 1rem; `Button.css`), where the arrow
  turned 15°, and not while it has nowhere to go.
- **The Map's options gear is solid** (`Gear`, `Map/MapView.tsx`; Mat, 2026-11-21: "I'm
  not sure if this should be outlines. maybe fill?"): it opens a tray, so it is solid, as
  glyphs that open something are. Filled and stroked at Regular with round joins, as
  `PlayGlyph` is, so its teeth keep their round corners and the gear its size at any
  weight; its hub, 100 on the grid, a hole (`evenodd`) that stays open at 16px (64 closed
  to a blob there).
- **The Map's Picture is generic** (`Picture`, `Map/MapView.tsx`; Mat, 2026-11-21: "none
  of these work. we may need to go generic.", then "peaks from the foot. round the peaks
  slightly."): the Canvas (the Panel toggle's box beside it in the map's row, Regular,
  `rx` 40), and in it peaks rising from its foot as one shape with it, their tops and the
  valley between them rounded a little, under a solid sun clear of them. At 16px the
  Canvas holds about 10 by 8 pixels, where peaks and a sun hold and a painting's curves
  blur. The frame is the Canvas on screen, never an object ("the rectangle represents the
  canvas on screen, not a skuemorphic thing"). Tried that day and set aside: a more GLAM
  picture (folio, gallery frame, askew sheet), then Hokusai's Great Wave on the print's
  golden grid, built and taken out ("I just don't think the great wave works"), then
  frames that are things (a museum frame, a picture hung on its wire, an easel) and
  famous artworks on the Canvas (Magritte's pipe and Son of Man, the Mona Lisa, The
  Scream, Mondrian, Warhol's banana and soup can, Koons' Balloon Dog, Dalí's clock),
  which read at 16px as a person, a blob, a battery or a layout grid, or, the pipe, as
  a pipe and not a picture.
- **Annotations are a marked region** (`CommentGlyph`, `ui/glyphs/Comment.tsx`, exported;
  the Canvas's annotations control and Document's Annotations button; Mat, 2026-11-21,
  where a speech bubble was: "I like the marked region idea, but perhaps making it larger
  and having the annotation be in top right with two lines. no need for the jut of the
  speech bubble. the lines should indicate text.", then "make region card in upper right
  even larger. should almost extend to left line.", and of the two ways drawn, "I like
  card to the corner best. make annotation text block in upper right just a tad
  taller."): a region at Regular (40, corners `rx` 40), its top-left corner kept, and
  across the rest of its top a solid card (`rx` 40), 336 by 212, nearly golden, from 28
  past the corner's end to the region's right edge, which stops 28 short of it, a cut in
  one shape on the golden scale (above). The
  card's two lines are holes, wound against it (no `fillRule`) and centered in it, so
  they show the button's own fill at rest and under the pointer. Two paths, each setting its
  own fill and stroke, as the controls' svg fills and strokes in the text color
  (`ui/Button.css`); written with relative commands, its corners arcs and so no line
  join, it costs a first view about what the speech bubble did; drawn first in absolute
  commands, it cost the Default template's first view some 50 B more.
  The speech bubble is gone from Clover's glyphs. Set aside the same day: the card
  reaching the region's left line, the line rising beside it and the corner gone.
- **Languages are A and 文** (`ui/LanguagesGlyph.tsx`, before every choice of
  languages: `LanguageChoice`, `LanguageMenu`, a Transcript's files; Mat, 2026-11-21,
  where a globe was: "a and 文 without a bubble might be best direction. be sure we are
  making their hyper legible"). A plain A, its bar at two thirds of its height, and 文
  (simplified and traditional alike), its strokes fit to the middle lines of PingFang SC
  and Hiragino Sans GB: 丶, 一, 丿 and ㇏, the 丿 within half a unit of the grid and the ㇏
  within a fifth. 文's box is A's height (248), its feet on A's bar line, so it sits 74
  higher ("A down 文 up a bit"). Its 丿 turns level at A's bar where A's right leg crosses
  it ("draw the lower left line of the wen as if it is come from the cross line of the
  A"; "just bring the A and wen closer together"), and an outline of the A cuts it
  ("imagine there is an imaginary outline of the A"): a mask, A's own path stroked 96,
  A's 40 and a gap of 28 each side, a cut in one shape on the golden scale (above), the
  gap kept at any `--clover-glyph-weight` by its rule in `ui/Codes.css`. A mask needs an id, so each glyph takes one (`useUniqueId`):
  every form `useId` makes resolves in `url(#…)` in Chromium, Firefox and WebKit. At 40,
  where text-size glyphs take 48: heavier, the letters' counters close.

## Sections

- `ui/Sections.tsx` is the information panel's body, as `tabs` or `accordion`. Keep the
  two layouts one component: the same buttons, panels, state and mounting rule, with only
  the pattern's differences switched (tablist and `tab` roles with roving focus and
  select-on-arrow; or headings, `aria-expanded`, `region`, arrow keys that only move focus)
  and the layout CSS under `[data-layout]`. A panel keeps its place in the tree across a
  layout switch, so its content does not remount.
- **The panel's disclosures** (Mat, 2026-10-28, the post-Cookbook DRY pass): a section's
  button and a Contents entry's toggle stay two components, as they are two WAI-ARIA
  patterns: an accordion's heading, which is the whole row and moves focus by arrow
  keys, and a disclosure beside an entry that is a button of its own
  (`clover-contents-toggle`, named "Sections in" and the entry). What they share is
  written once: the chevron (`ui/Chevron.tsx`), its size, turn and column
  (`--clover-chevron`, its end `s` in from the panel's edge, where both a heading and a
  section's content are inset) and their focus ring, a family in `ui/Chevron.css`, which
  both load; a toggle takes the rows' tint under the pointer (`Panel.css`'s rows family).
  A new control that opens and closes something in the panel joins that family.
- Tabs keep to one row, never wrapping (Mat, 2026-10-20). The tab list is
  `useScrollTrack`'s viewport (`dragFree`, its tabs the slides), in
  `.clover-sections-tabs` (the rule under the row, the Panel's room for its close
  button) > `.clover-sections-row` (where the arrows sit). While tabs lie past an end
  the box carries `data-more` (`start`, `end`, both), the list is masked to fade there,
  and that end's arrow shows, a round control that pages the row. The arrows are for a
  pointer only: a tab list holds only tabs, and the keyboard reaches every tab already,
  so they are `aria-hidden`, `tabIndex={-1}`, keep focus where it was on a press, and
  name themselves with a `Tip`. The fade and the row's `scroll-padding-inline` are both
  `--clover-sections-fade` (a control and `s`), so a tab brought into view by focus or
  by opening rests clear of them (WCAG 2.4.11). The open tab is brought into view when
  it opens out of sight.
- The `Panel`'s default sections past About are `React.lazy`, each in its own
  `Suspense` (`later`), as the Map's is: `Sections` mounts a section's content only when
  it first opens, so a section never opened is never fetched. Its helpers (whether to
  offer a section) must not import the section's module: `partOfCollection` lives in
  `core/selectors.ts` for that.
- **Which default sections there are** is decided in one place,
  `components/Panel/sections.ts`: `PANEL_SECTIONS`, their order (its own, not exported);
  `HAS`, whether the
  resource holds anything for each (About always; Annotations also for what the resource
  maps, where no Map section is offered); `ASKED_ONLY`, the sections offered only where a
  page names them (the Map, 2026-11-13); and `usePanelSections(sections?)`, one
  read of the Root for each, never one for the list, which a selector returning an array
  would make new every render. `Panel` reads it, and so does every template, through
  `shared/PanelPane.tsx`, which draws no pane, no bar and no toggle where it comes back
  empty, as `Panel` itself draws nothing then. A pane says whether its panel has About
  (`data-about`), which Default's header reads before it tucks the provider's logo away
  under 26rem, since it is About that shows the provider. A new default section is added
  there, with its label key, and nothing it needs may reach a section's own module: the
  checks ride in every page with a template, and `geo-detect` and `Canvas/layout` are
  already among the heaviest of them (a root's `panelSections()` was tried and dropped,
  2026-11-02: 4.6 kB gzip on a page with `<clover-label>` alone).
- A page chooses among them with `Panel`'s `sections` (the templates' `panelSections`),
  which narrows and never reorders, and names one with `labels` (`panelLabels`), for one
  panel where `initCloverI18n` is the page's. A label in one language is the page's own
  words, marked with nothing; given by language tag it is read in the language Clover
  speaks (`languageToRead`) and marked with it where that is not the page's
  (`langWithin`, as `tabLabel` marks the words of Clover's interface language; WCAG 3.1.2). `Tab` children
  win over both.
- The open section scrolls in a box of its own between the headings, as VS Code's
  sidebar does (Mat, 2026-12-12: "Own scroll box"). It replaced Mat's sticky headings,
  stacked at the top and the bottom of their container, whose ground showed as a box on
  any page but Clover's own, and the masks tried that day in its place, which lagged a
  fast scroll: a scroll-driven animation of a mask runs on the main thread (in WebKit
  every one does), while the scroll is the compositor's. Nothing passes under a heading,
  so a heading paints no ground and needs no mask: the page shows through, exact in
  every browser. Labels wrap (`overflow-wrap: anywhere`) and are never cut short (WCAG
  1.4.12), so headings have no fixed height and are measured.
- The room is measured, never assumed. One ResizeObserver in `Sections` watches what
  stays over the open box (each heading, or the tab row) and the box that holds the
  sections (`boxOf`: the nearest ancestor that clips its content, `overflow` auto,
  scroll, hidden or clip, and does not grow with it), and writes to the elements, never
  to state, so measuring renders nothing: each heading's border box on its item
  (`--clover-sections-own`, which the section's own controls read), and, where the room
  leaves the open box two lines of its text, the room on the list
  (`--clover-sections-room`, a border box: `roomIn`, less what lies above the list in
  the box and the padding below it) and `data-fit`. Then the list is a flex column no
  taller than the room, its items `display: contents`, the headings (or the tab row)
  `flex: none`, and the open panel `flex: 0 1 auto; min-height: 0; overflow-y: auto`,
  reaching over the gutters to the container's edges (`--clover-sections-gutter`: the
  information panel's inset less `s` in an accordion, whose boxes reach `s` out, half a
  pixel in, so nothing scrolls sideways), and to its foot under the last heading and in
  tabs. `shows` reads what a box shows with the list made taller than any box (`TALL`,
  put back at once), so a box that grows with its content holds nothing to a height.
  There, on the page, on a short screen (`(max-height: 32rem)`, WCAG 1.4.10) and where
  the room leaves under two lines, the sections run on, and what holds them scrolls.
  The box is found again only outside the observer's callback (at mount and on the
  window's `resize`), and the open box is never observed, only what is in it (a second
  observer, and a MutationObserver for what arrives): observing an ancestor, or
  resizing what is observed, from inside the callback raises ResizeObserver's loop
  error.
- An accordion's open box is a tab stop while it scrolls (`markScrolls`, WCAG 2.1.1), as
  a tab panel always is, and not while all of it shows. What takes the keyboard's focus
  in it comes to rest whole in sight, `s` from the box's edges (`scroll-padding-block`):
  the panel's `onFocus` is `keepFocusClear`, in `Sections.tsx` so the Panel's first view
  loads no more (the web components' build split `ui/bringIntoView.ts` into a chunk of
  its own, some 700 B, when the Panel shared it), the element's own `scrollIntoView`,
  as Firefox moves nothing for an element in sight in part (WCAG 2.4.11). Focus that
  does not show, a press's, moves nothing under the pointer.
- The shades under the open heading (once its box is scrolled) and over the next one
  (while more is below) are the buttons' `::after` / `::before`, scroll-driven
  animations of their opacity alone on the open box's timeline
  (`--clover-sections-open`, through `timeline-scope` on the list, inside `@supports`),
  so they cost no script and a lag shows nothing it should not; keep them that way.
  `Items`' slider casts the same shades at its ends from the frame's `::before` /
  `::after`, reading the viewport's scroll through a named timeline
  (`--clover-items-track`, `timeline-scope` on the frame); its arrows sit above them
  (`z-index: 2`). Both use `@keyframes clover-shade`, in a sheet of its own
  (`ui/Shade.css`), so `core.css` has it for both. The panels are
  `isolation: isolate`, so layered content (a map's controls) stays under the headings
  and their shades. `e2e/specs/sections.spec.ts` (`?scene=panel`) checks all of this in
  every engine.

## Popovers (`ui/Tip.tsx`)

- Every control that shows an icon alone renders `<Tip label shortcut />` last inside it:
  its name, the same string as its `aria-label` (never different words), and its key. Do
  not give a control `title`, or an icon an SVG `<title>`: both make a second, native
  tooltip. DESIGN.md §7 has the rule and the WCAG reasons.
- **An annotation's picture over its words** (Mat, 2026-10-29, Cookbook 0377: "I'm curious
  if these elements are not dry"): a hotspot's popover (`Tip`'s `image`), the Annotations
  list (`EntryBodies.tsx`) and the Canvas's annotations menu (`AnnotationMenu.tsx`) draw
  one look, written once: the picture's size, a family in `ui/Tip.css`, which all three
  load (`.clover-tip-image`, `.clover-annotations-image`), each keeping its corners and
  its gap to the words. Their markup stays three (weighed 2026-10-29): the menu's is a
  radio's `label`, which may hold only phrasing content, so its body is a `span` with the
  annotation's name; the list's holds the annotation's own sanitized markup and links in
  a `div`, its images with their text alternatives; the popover is `aria-hidden`, its
  picture placed again once it loads. They load in three chunks, the menu with the
  hotspots and the list with its panel section, and a component shared by chunks that
  load apart cost each element page more than it took off (as `SummaryText` and a shared
  picture hook did the same day).
- A key goes in `SHORTCUTS` (with `aria-keyshortcuts`' spelling and the glyph shown) only
  once the Canvas handles it, and in `SHORTCUT_KEYS` so `forwardShortcut` sends it from
  the Canvas's controls to the viewport. A new key the viewport does not handle would make
  a popover lie.
- Placement is by family in `ui/Tip.css`. A new row of controls that sits at the top of a
  Body, or at a row's end, needs its selector there.
- Out of sight, a Tip has no size (`ui/Tip.css`, `scale(0)`), so it never widens the page
  (WCAG 1.4.10; N112, 2026-12-24). It has its size again as its control is pointed at or
  focused. Whatever shows one in any other way sets `data-active="true"` on the control,
  as an active hotspot does and the docs' homepage does to Items' Next, or it shows with
  no size.
- Placement listens once per document, in capture, beside Escape's listener (`useTips`):
  `mouseenter` and `focusin` on a control (never `pointerenter`, which Firefox sends
  before it counts the control as hovered, while its Tip has no size to measure) measure
  its child `.clover-tip` against its
  clipping ancestors and write `--clover-tip-room` / `--clover-tip-shift` inline.
  `transitionend` on what holds the focused control measures its Tip again, if shown: a
  pane sliding in with focus already on its close button was measured mid-slide
  (2026-12-05). Any transition, not only a move, as telling them apart weighed more. A Tip's own effect measures
  again only when its words change while it shows.
- A dismissed Tip (`data-tip-hidden`) takes no pointer. It comes back on its control's
  next `pointerenter`, or on blur, never on `pointerleave`: hidden from under a resting
  pointer, it causes that leave itself, so restoring on leave would bring it straight
  back (Firefox, WebKit).
- The viewport lists its own keys too, in `aria-keyshortcuts` and in words in its
  description: `CAMERA_KEYS` and `MEDIA_KEYS` in `CanvasView.tsx`, with the strings
  `canvasKeysImage` and `canvasKeysMedia`. When the viewport starts or stops handling a
  key, change both. The arrows stay out of `SHORTCUT_KEYS`, because controls use them.
  `SHORTCUT_KEYS` is its own list, never derived from `CAMERA_KEYS`, which would make
  `ui/` import the Canvas.

## Split

- The handle at rest is its grip alone, the bar hidden (Mat, 2026-10-26: hidden until
  hovered was tried, then "don't hide the handle"): the grip keeps 3:1 beside either
  pane, so it is always there to find, by a pointer, a finger or a pen; the bar comes in
  under the pointer anywhere in the area to grab, held, or focused. Forced colors show
  both always. The grip is the muted primary, 6px centered on the bar, with no edge
  (Mat: "go with the more muted color"; the controls' fill with a ring was tried), the
  accent when lit; the
  Default template draws the handle back half the bar's width (a transform), so bar and
  grip are centered on the Body's edge, 3px over each side, aligned as they light. With
  the bar unseen at rest, nothing may reach past the main pane into it: Items' strip,
  which elsewhere reaches 4px past its box for its rings, stops at the pane's edge on
  the handle's side there, the room kept as padding (Default.css, by the page's
  direction, never the book's `dir`).
- The handle's logic is `components/Split/splitting.ts`, apart from React: lengths, the
  sizes stored, the panes beside a handle and their limits, a click's steps, the keys,
  and the press that is a click or a drag (`handleGestures`), shared by `SplitHandle` and
  `<clover-split-handle>`, so the two behave as one. Its state is closed over, never an
  object's fields: as a class, its names survived minifying and cost every page with a
  Split 0.15 kB more.
- `Clover.Split`, `SplitPane`, `SplitHandle` (`components/Split/`): one sized pane beside
  each handle (`size`, `min`, `max`), the other takes the rest. Sizes are border boxes
  (`box-sizing: border-box`), as a drag measures them. The handle finds its panes by DOM
  siblings with the `clover-split-pane` class, so anything else in the Split (a scrim) is
  skipped.
- A handle's limits come from the two panes beside it only. Its widest is what they
  share, less the other pane's `min`, never the Split's whole width. Otherwise, with
  three panes, flex squeezes the third pane, the pane never reaches its stop, and
  `aria-valuemax` is wrong.
- The look: a faint 3px bar (the muted secondary mixed toward transparent, with no
  `opacity`, which would fade the grip too), and at its middle a grip in
  `--clover-color-primary-muted`, `xl` long and 1px wider than the bar on each side (Mat:
  flush with the bar, it read as part of the line). The grip, not the bar, identifies the
  control, so it must keep 3:1 beside both panes (WCAG 1.4.11): don't remove it, fade it
  or lighten it. The grab area is `::before`, `l` wide; Document puts it on the page's
  side, off the thumbnails' scrollbar. Forced colors: `CanvasText`, `Highlight` while
  active, and a 2px outline on focus.
- A click or tap steps the sized pane min → own `size` → max and around (WCAG 2.5.7). A
  press turns into a drag only past 4px (8px for touch). A step starts from the size the
  pane was given (stored, or its own), not its measured width, which flex may squeeze
  below it; measuring stalled the cycle. Reaching its own size clears the stored size.
- After a pointer's step, presses outside the bar within 4 slops of where it was are
  swallowed for 500ms, or until the pointer moves away (`holdOff`: window, capture
  phase, pointer, mouse, click and dblclick events). This keeps the second click of a
  double click from pressing what the step uncovered.
- **Dragged on past its narrowest, a pane with a toggle shuts** (Mat, 2026-12-09: "when
  panels are being dragged close, they will hit a certain width and then should shut. it
  should be have similar to how how toggle close works. this should be on all splits at
  the component level"; then "it needs to be smoother", "make sure the button stops move
  once it hits this edge. it should not follow the panel slide in and pop back out.",
  "fade contents out as well.", "the x button should not fade" and "accelerate the fade
  out."). Past its `min`, the pane keeps that width and slides out past the Split's edge
  with the pointer (`--clover-split-past`, a negative margin), so nothing in it reflows,
  the Split clipping it (`overflow: hidden` while its `data-shutting` names the side the
  pane leaves by, `start` or `end`; the pane's own names its side on the screen), and its
  contents fade, gone by half its narrowest past it (`--clover-split-fade` on its
  children, `fadeOf`). Taken on past there (`shutsAt`, `SHUT_SHARE`), or let go moving
  out at `FLICK` or faster (its speed from the last 100ms of moves, `speedAt` in
  `motion.ts`, so a pause before letting go is no flick), it goes on by itself at the
  pointer's speed (`EXIT_EASE`, `exitMs`) and shuts as its toggle shuts it: a layout's
  drawer closes (`close(false)`), else the page's toggle is pressed (`floats.shutter`,
  registered by `floats.toggle` for a toggle that names the pane itself), focus on the
  bar going to the toggle (`floats.follow`; WCAG 2.4.3); once out of the layout, it has
  back the width it had as the press began, which the toggle opens it at (`give`). Let
  go short of that, it springs back (`SLIDE_MS`, `SLIDE_EASE`); where the page asks for
  less motion, it follows the pointer and goes the rest of the way, or back, at once
  (`still`). A pane no toggle names stops at its narrowest, as nothing would open it
  again; for one that has a toggle, the toggle is the drag's single-pointer alternative,
  as a click's step is the resize's (2.5.7). What hangs past the pane's edge onto the bar
  (Document's aside's close button, `hanging`) is marked `data-split-hangs`, never fades,
  and slides out with it, the slide going far enough to take it out of sight
  (`beyond`). While the pane slides, what is held to the Split's edge stays where it will
  be once the pane is shut (`--clover-split-room`, the room the pane beside will have):
  the templates' toggles on the bar, sticky in the Split that `overflow: hidden` makes
  their scroll container, and the Canvas controls and Document's lead by a `max()`; no
  toggle follows the pane out and pops back. The press is `splitting.ts`'s, shared by
  `SplitHandle` and `<clover-split-handle>`; the slide is `shutting.ts`'s (`slide`,
  `glide`, `springBack`, `finish`), a chunk loaded on demand (`loadShutting`) as the
  pointer comes to a handle whose pane can shut (`reach`, on `pointerover`) or presses
  it, the pane held at its narrowest until it arrives, so a page whose panes are never
  dragged shut never loads it. `motion.ts` is shared with a floating pane's drag off its
  edge (`dragToClose.ts`), so the two feel one, and only those two lazy modules import
  it (`LAZY_MODULES`, `build/bundle.test.mjs`).
  - The slide's margin goes only as far as the pane and the bars between it and the pane
    beside (`flushOf`, held as `--clover-split-flush` while it shuts), the pane then out
    of sight, and what hangs over its edge goes the rest of the way by its own
    `transform` (`--clover-split-beyond`, before any the page gave it, which
    `shutting.ts` holds in `--clover-split-own` meanwhile), so the pane beside never
    grows past the room it will have and snaps back (Mat, 2026-12-12: "this does a shift
    jerk back and forth when right panes are closed"). Never the pane's: a `transform`
    would make the pane a stacking context, and the bar would paint over the close button
    (Mat, 2026-12-12: "it should stay on top"). The flush is measured before the slide
    moves the pane.
- **A toggle slides its pane too** (Mat, 2026-12-12: "let's make it so toggles
  closing/opening panes are animated like split drags under the min width. make it a
  prop, but make it default."). A pane beside the others that its `hidden` shuts or opens
  (a layout's drawer, or the page's `PanelToggle`) slides out past the Split's edge, its
  contents fading, or back in, as a drag past its narrowest slides it (`slideToggled` in
  `shutting.ts`, `SLIDE_MS` and `SLIDE_EASE`), turned back midway from where it is.
  `animatePanes` (`animate-panes`, on by default, `animatesPanes`) turns it off, and so
  does reduced motion (`still`); the Viewer and every template take it too (Mat,
  2026-12-12: "both split and all templates") and hand it to their Split as they do
  `storageKey`, Gallery's through its lightbox. A floating pane (`data-float="over"`) slides as a
  floating pane does, and one a drag is shutting is left to the drag. `watchToggles`
  (`splitting.ts`, run by `Split` and `<clover-split>`) watches the Split's panes'
  `hidden`, and slides a pane only where a press was for it just before (`PRESSED_MS`):
  a click on a control that names it (`aria-controls`) or inside it (Document's aside's
  close button). A pane a layout shows or hides by itself (Document's thumbnails as its
  Manifest loads) shows and hides at once, never fetching the chunk: the first view
  loads none of it, which `check:first-view` holds (2026-12-12, #500 failed it). The
  chunk loads as the pointer or focus comes to such a control, or at the first press,
  which then shows at once. While it slides
  out, the pane keeps its `hidden`, so the toggle and assistive technology have it shut
  at once, and is held in the layout by an inline `display` with `!important` (the
  docs' Tailwind sets `[hidden]` to `display: none !important`), `inert`, and marked
  `data-split-leaving`; its own display and `inert` come back after. A rule that draws a
  pane only `:not([hidden])` takes `[data-split-leaving]` too (Document's aside), and a
  template keeps a pane's content until it is out (`useSlide(shown).mounted`).
  A slide ends at once where the layout narrows and floats its pane (2026-12-24):
  `watchToggles` watches `data-float` as it does `hidden`, for a pane still on its way out
  is in sight and `inert`, so it lay over the page, and one opened there was refused the
  focus it asks for as it shows (WCAG 2.4.3). `inert` was lifted only after, by the watch,
  a microtask too late. Held by `e2e/specs/drawer.spec.ts`, with the slide held where it
  starts.
- The Tip (inside the handle, last) carries the name, from `splitHandle` or the handle's
  `aria-label`. Presses on it are ignored (`onTip`), and it has `cursor: default`
  (`ui/Tip.css`).
- A pane that goes from beside the others to over them keeps one tree (the Split stays,
  the pane is positioned over by CSS), so crossing that width never remounts the Canvas.
  The drawer's modules are the Split's own, in `components/Split/`, since the Split
  floats panes itself (below): `useDrawer.ts`, `useSlide.ts` (`useSlide`, `panelFocus`,
  where focus goes in an opened panel, and `useWideEnough`, a layout's own width, not
  the window's, measured before paint; `undefined` until measured, so arriving is never
  read as narrowing), `useFollowFocus.ts`, `useDragToClose.ts` and `dragToClose.ts`.
  `templates/shared/` keeps each name as a one-line re-export, so the templates' imports
  and `@nulib/clover/templates`' exports hold.
- **A Split floats its panes** (Mat, 2026-12-04: "Split floats it"; "split should be the
  smart floating device, not just a template. a template should be able to activate this
  at a breakpoint"; "this is moving beyond being a WC problem"; then "stacking shold not
  be a thing. neither should a split that disappears completely"). Until then a Split
  kept each pane at its `min` at any width, so at 320px two panes' minimums ran past the
  page (N60, WCAG 1.4.10), and `e2e/elements` stacked its `<clover-split>` under 40rem.
  Now, where its panes do not fit side by side, measured on the Split's own width (never
  the window's: a container's breakpoint), its side panes float over the others, each
  from its own edge, as the templates' panels do: shut to start, opened by a toggle,
  sliding in, taking focus, the rest of the Split `inert` under a wash
  (`.clover-split-scrim`), and put away by Escape, its close button, a press on the
  wash, a drag back off its edge or its toggle, focus handed back to the toggle. A Split
  never stacks its panes, never leaves one with no width, and never leaves one shut with
  no toggle. The rules are `components/Split/floating.ts`, apart from React (`arrange`,
  `attach`), run by `Split` and `<clover-split>` alike:
  - They load on demand (Mat, 2026-12-05: "Yes, try it"): `ownFloating.ts` (the rules,
    the wash and a pane's close button, `FloatParts.tsx`) is a chunk of its own, loaded
    once for the page by the first `Split` that floats panes of its own
    (`loadFloating.ts`); a Split handed a layout's drawers (`float`, the templates')
    never loads it, its panes put beside one another without it (`stand`). What a
    floating pane draws reads it there (`ownFloating()`), as no pane floats until it has
    come. Drawn in the page, such a Split holds still while it comes (`data-arranging`,
    `visibility: hidden`, its room kept), then fades up (`data-arrived`,
    `--clover-arrive`); hydrated from a server's markup, it is left as it is (a
    `useSyncExternalStore` read, the server's answer while hydrating); where it never
    comes, its panes stay beside one another. `<clover-split>` imports it statically, as
    an element always floats its own. Keep what a Body, a Panel or a template reads out
    of it (`build/bundle.test.mjs`'s `LAZY_MODULES` holds `floating.ts` and
    `FloatParts.tsx` there).
  - A pane is a side pane where its `float` says so (`SplitPane`'s prop, the element's
    attribute, read by `floatOf`, `splitting.ts`: `true`, a bare attribute or `"auto"`; `false` or
    `"never"`; `"always"`; a width, `"48rem"` or a bare number of pixels). Given none, it
    is one where it holds a Panel or has a `size`, unless it holds a Body. Every other
    pane is a main pane and stays in the row. One pane always stays: where every pane
    would float, the widest that was not told to (else the first).
  - A side pane floats at every width (`"always"`), while the Split is narrower than the
    width it names, or where the panes do not fit: each needs its `min`, else its `size`,
    else a page's or a panel's room (16rem and 14rem, the templates' `PAGE_MIN` and
    `PANEL_MIN`), and each bar 3px. They give way one at a time, the one that needs the
    most room first (of two alike, the later), until the rest fit, so a narrowing layout
    puts its panel away before its thumbnails, as Document does.
  - Where the panes left in the row still do not fit, they share its width in proportion
    to the room each needs (`--clover-split-share`, inline; `data-tight` on the Split),
    their minimums given up and the bars gone; one pane alone takes it all. No minimum
    takes a pane past the Split.
  - A pane the page hides (`hidden`) is out of the row, but a side pane counts shut or
    not, so where it lies never changes as it opens. A pane the page hides stays hidden
    over the others too, with no toggle of the Split's: only a `PanelToggle` of the
    page's that names it opens it there.
  - The edge a pane comes from is the start where the first main pane follows it, else
    the end (`data-side`); `Split.css` mirrors each right to left (`--clover-dir`).
  - A Split measures as it attaches (before paint, unless it has no width yet), a frame
    after each resize (as the handle's value is: Preact renders at once, mid-report), as
    a pane comes, goes or is hidden by the page, and whenever a pane or a part asks
    (`floats.arrange`). Its panes are its children marked `clover-split-pane` and those
    that have asked before they are marked, as a `<clover-split-pane>` asks while it is
    still being drawn: counting only the marked, a `<clover-split>` with no handle
    painted its first frame with every pane beside the others.
- What a Split and the parts in it tell one another is kept by the Split's element
  (`floats.ts`: a `Floats` in a `WeakMap`, found by `floatsOf`, `floatsAround` and
  `floatsChain`), never React context, so `Split` and `SplitPane`, `<clover-split>` and
  its panes, and a Body, a Panel and a `PanelToggle` inside (and their elements, which
  share no component) work as one. It holds what each pane asks (`ask`), what it holds
  at any depth, in a Split of its own too (`hold`: `panel`, `body`, and `closer`, the
  Panel whose close button is the pane's), where the panes lie (`over`, `null` until
  measured, on the server too, every pane beside the others until then; `shares`), each
  floating pane's drawer (`report`, `floaters`), the Bodies that can draw toggles
  (`claim`, `hosts`), and the panes a toggle of the page's names (`toggle`: `toggled`,
  and `named` where it names the pane itself). React reads it with
  `useSyncExternalStore` (`useFloats.ts`). A Body or a Panel outside a Split carries the
  store and its hooks, never the rules.
- Every floating pane has a toggle, so none is out of reach: the page's own
  (`PanelToggle`, `<clover-panel-toggle>`, its `controls` naming the pane or what it
  holds; the Split then draws none for it); else among the controls of the first Body in
  the row that can draw them (`Body.tsx`: not with `controls={false}`, a resource that
  failed, or a renderer of the page's), which draws those of the Splits around its own
  too, out to the first that floats the pane the Body is in; else in a bar along the
  Split's own top (`.clover-split-edge`; `data-edges` gives the bar its own room, so a
  toggle never lies over what a pane holds). Each is the information panel's button
  (`PanelToggleButton`; `FloatToggles.tsx` holds the toggles both flavors draw, and
  `FloatParts.tsx` the wash and the close button), named by its pane's `label`, else "More information". A start
  pane's keeps the Body's start corner and an end pane's its end corner, in every
  direction of text; of several on a side, the outermost is nearest the edge. The Body
  keys the toggles apart from the page's own controls, so neither remounts as the other
  comes. A `<clover-split>` draws no toggle on its edge while a `<clover-body>` in the
  row has still to draw its Body (`awaitsHost`), so a toggle never shows in one place
  and then moves.
- A floating pane always has a control that puts it away. A Panel in it (its nearest,
  `closer`) closes it with its own close button and Escape, a page's `onClose` told
  first and the pane left open where it answers `false`, as a canceled `clover-close`
  leaves it; with no Panel, the pane has a bar along its top holding one
  (`.clover-split-close`, `PaneClose`), sticky, taking its own room. `hold("closer")`
  tells the store's readers of a pane's first Panel and of its last gone, so a Panel
  drawn in a pane already over the others (its code or its resource came late) takes the
  place of the pane's button: without that the pane showed two. Focus on the pane's
  button then goes to the Panel's (`onOwnClose`, read as the render begins, while the
  button is still there; `handOver`; WCAG 2.4.3).
- A `PanelToggle` that names a Split's pane (`useFloaterFor`) opens it over the others
  and puts it away whatever its `open` says, its `aria-controls` naming the pane's `id`
  too, and tells `onOpenChange` (`clover-open-change`) however the pane is put away
  there (Escape, its close button, the wash, a drag), never as the pane comes to float
  or goes back beside the others (`useFloaterTold`). It sets what a render read of the
  pane against the toggle's last press as the render commits, in a layout effect: a
  passive one waits a frame, and a press in that frame was set against the pane as it
  was before it, so the page heard the pane shut and open again as it opened once (a
  flaky test until 2026-12-10, held now by one that presses at once). So a pane put away
  over the others is hidden beside them too, as a template's panel is: the page's own
  state follows in React; a `<clover-split-pane>` hides itself (`named`), and what a
  toggle names inside a pane, the toggle hides.
- The handle is not shown where it has nothing to move (Mat, 2026-12-04: "we should not
  see the split if it is closed/not moveable"). Beside a pane that is `hidden` or floats
  over the others it goes altogether: the handle sets its own `hidden` from `shutBeside`
  (`splitting.ts`), watching its row, and never touches a `hidden` of the page's own;
  `Split.css` hides it before the script has (the pane after it by `:has()`). Where its
  sized pane has no room to give or take, or neither pane beside it has a size
  (`isStill`), it is `data-still`: `visibility: hidden`, its place in the row kept so
  the panes never shift as it comes and goes, out of reach of a pointer, the keyboard
  and assistive technology. Never while it has focus, which would be left on the page: the
  stylesheet hides it, there or in a row too narrow for its panes (`data-tight`), by
  `:not(:focus)` (N116). It reads its limits again after each render (React) and as a
  pane's `size`, `min`, `max`, `hidden` or `data-float` changes, so it comes back as its
  pane is given room.
- Focus, over the others (`useDrawer.ts`, the rule every template's panel has): opening,
  the pane takes focus (`into`: the Panel's selected tab or its open section's heading,
  else its close button; tried for three commits, as the slide takes `hidden` off); put
  away, focus in it, or on a bar beside it as the layout narrows, goes to its toggle, and
  focus elsewhere is left. One follow for all a Split's drawers (`floats.follow`,
  `following()` in `useFollowFocus.ts`). As a floating pane goes back beside the others
  (the Split widened), focus in it stays, and focus that was on what went with the
  floating (its close button) goes to the first control in the pane, else the pane itself
  (`tabindex="-1"` until it blurs), never to the page (WCAG 2.4.3). One Escape closes one
  thing: the first hides a Tip in sight on the focused control (`hideTips`, `ui/Tip.tsx`),
  and the next puts the pane away; on a control with no Tip, the first does.
- A template floats its own drawers, at widths of its own: `Split`'s `float` takes a
  drawer or several (`usePanelPane`'s `splitProps`, `useDrawer`), and the Split then
  floats none of its own, washes the rest while one lies over it and puts each away on
  Escape; the layout marks its panes (`data-float="over"`, `data-side`, `data-open`).
  The look of a pane over the others (its slide, its grip, its shadow, the wash, their
  reduced-motion rule) is `Split.css`'s, once, for every use; a floating pane is as wide
  as its `size` (`--clover-split-over`, `24rem` with none) and never wider than the
  Split less a strip, so some of what it covers stays in sight: the strip holds a control
  the inset in from that edge (Document's thumbnails' toggle) and, `xs` clear of it, the
  61.8% of a close button on the pane's inner edge (Mat, 2026-12-05: at 320px, Document's
  close lay over the toggle beside it; `2xl` before). Names from before the
  Split floated panes still read: `clover-template-panes` with `data-panel="over"`,
  `clover-template-drawer` and `clover-template-scrim`.
- Its tests. The rules and the store: `floating.test.ts`, `floats.test.ts`,
  `splitting.test.ts`. React: `Split.test.tsx` (the handle, over a mocked layout) and
  `Split.floating.test.tsx`; the elements, under Preact:
  `web-components/elements/split-floating.test.tsx` and `containers.test.tsx`. jsdom has
  no layout: mock `HTMLElement.prototype.clientWidth` (and restore that one spy:
  `vi.restoreAllMocks()` undoes the `CanvasRenderer` mock), and since its
  `ResizeObserver` never reports, measure again with `floatsOf(split).arrange?.()`, in
  `act` for React, then `waitFor`, as Preact's updates are never synchronous. A pane
  sliding out stays in the layout for `SLIDE_MS`: wait for `hidden`, never assert it at
  once. jsdom has no `animate`: a test of the slide gives `Element.prototype` one that
  finishes at once, and takes it away after, and awaits `loadShutting()` before its
  drag, which holds at the narrowest until the slide's code has loaded. In browsers, `e2e/specs/split.spec.ts`
  holds the handle in the templates (a drag on past the narrowest among it), and
  `e2e/specs/split-layouts.spec.ts` holds 21 layouts
  (`e2e/split-layouts.ts`, plain data: panes at the end, the start and both, sizes,
  minimums and maximums of every kind, `float` always, never and at a width, no Body, a
  pane the page hides, a toggle of the page's, right to left, a Split in a Split) to
  one set of rules at 320, 600 and 1024px, in both flavors, read by one reader
  (`split-reader.ts`): React by `?scene=split&layout=<key>` (`e2e/SplitScene.tsx`), the
  elements by `e2e/elements/split.html?layout=<key>` (`splitHtml`), on the elements'
  server (port 4323, which the suite starts; restart it after changing a stylesheet).
  The docs show them all at `/test/split`, from the same data.

## Passages

`Passage` (`components/Passage/`, `<clover-passage>`; 2026-12-22, Mat: "I'd like one that
also does a scrolltelly (information load / blog like post)") is some of the page's own
words and the place in the work they are about, its `target`, as an annotation names one. As
it is scrolled to, the Root's view goes there (`clover.goTo`), so a story moves its picture
as it is read. It lays nothing out: the page, or an MCP layout's stylesheet, keeps the Body
in sight.

- **Which is read** is told from the scroll and never by altering it (`passages.ts`). The
  line it is read at is the middle of what is in sight (`readingLine`). One near an end may
  never come to it, so the line goes to the first as the scroll begins and to the last as it
  ends, no sooner than either needs: one that hurried to the foot had the picture at the last
  passage while the words before it were still in the middle, on a phone's page. The one at
  the line, or nearest it, is read (`nearest`), so
  one in sight is chosen over one gone by, on the way back as on the way down. What scrolls
  is the page or the nearest box that does (`scrollerOf`). Where something held at its top
  covers some of it, the picture over its words or a site's header, the page says how much
  in CSS's own word, `scroll-margin-top` on the Passage, and the line keeps to the middle of
  what is left.
- **A story of several works** (2026-12-23) names the Manifest a passage is about, by its
  address (`manifestId`). One that names none is about the one the passage before it is, in
  the page's order (`manifestOf`), and the first about the Root's own. `goToManifest` does
  the moving, so the Root says the work it opens and keeps focus as for any other. It opens
  at the place at once, and glides from there within the work. The Root's own content always
  loads first; a work gone by in a fling is never asked for; and one the reader opens beside
  the story, in a Collection's list, stays until the next passage is come to.
- **The view waits for the reading to settle** (`SETTLE_MS`), so a fling past several goes
  to the last alone. It opens on the first at once, and glides from then on (`glide`, a
  `Target`'s, `core/content-state.ts`), or goes at once where the reader asks for less
  motion (WCAG 2.3.3).
- **The scroll is moved at two times alone**: for focus (below), and as full screen begins
  and ends (`turned`). What scrolls changes in full screen, from the page to the Root and back, and each starts at its top,
  so the words and the view would be back at the first passage. The ones being read are put
  back where they were, until the browser has done (`KEPT_MS`). A phone turned does nothing:
  the browser keeps its place, and the view keeps the region whole (below).
- **What it is in leaves the scroll alone**: Items, which brings the item in view to its
  middle, does nothing in a box that holds a Passage.
- **What the keyboard's focus lands on is never under the picture** (`keepClear`; WCAG 2.4.11,
  N97, 2026-12-24). It is brought clear, at once, of what the passage's `scroll-margin-top`
  says is covered: Chromium takes a link under the picture for one in sight and moves
  nothing, whatever the link's own margin, and no browser looks at its passage's. After a
  press nothing moves, until a key is pressed.
- **It takes nothing over**: focus stays where it is (2.4.3), a move of the reader's own
  is left until the next passage, nothing starts to play, and a recording that is playing is
  left alone (2.2.2). `Root` says each Canvas it moves to, as for any move.
- The one being read has `data-current`, for a page's own styles. Never dim the others: a
  passage in sight is being read too (1.4.3).
- `e2e/specs/passage.spec.ts` holds it in the page and in a box, in both flavors, with the
  keyboard, over its words in a narrow window, with less motion, and across several works.
  A new way to scroll goes there.

## Templates

- `src/templates/<name>/` holds a ready-made layout: `<Name>.tsx`, `<Name>.css` and a
  `README.md` (the docs page imports the README, so it is the documentation). Templates
  are a second entry, `@nulib/clover/templates`, in the same module graph, with their
  own stylesheet, `@nulib/clover/templates.css` (`src/templates/templates.css`).
- **The Viewer** (`components/Viewer/Viewer.tsx`) is a shell (under 1 kB) that only
  picks a template: `template`, or `Default`, loaded with `React.lazy` when none is
  given. It is the default export and `Clover.Viewer`. Never import `Default` (or any
  template or part) statically into it: a bundler cannot tell whether a page passes
  `template`, so every page would ship `Default` and all its parts (Mat: the Viewer shell
  is the lightweight part). `consumer.test.mjs` checks that only the shell loads up
  front. The cost of `<Viewer />` with no template is one request before the Manifest
  loads and nothing drawn on the server; `template={Default}` avoids both, and
  `<clover-viewer>` passes it. A template is passed as a
  component, never named by a string. A named import that is never used is deleted by
  TypeScript, SWC and Babel, so registering templates on import would silently fail, and
  a string cannot type the template's props. `ViewerProps<T>` takes its props from the
  template, so `template={Document}` types `defaultSidebarOpen`.
- `Default`'s CSS is in `styles.css` (`src/styles/clover.css`), not `templates.css`, so
  `<Viewer />` needs one stylesheet. The templates entry exports it with the others.
- A template imports only `react`, `../../parts` (every public part: `src/index.ts` is
  `parts` plus the Viewer) and `../shared/…`. `templates.test.tsx` enforces it, so any
  template can be copied into an app with `../../parts` read as `@nulib/clover`. They
  import `parts`, not `index`: the index reaches `Default` through the Viewer, so
  importing it back would be a cycle. If a template needs something, export it from `parts` first.
  One exception, held by the same test (`HANDED_ON`; 2026-12-04): `shared/useDrawer.ts`,
  `useDragToClose.ts`, `useFollowFocus.ts` and `useSlide.ts` each hold one line, an
  `export *` of the Split's module of that name (`components/Split/`), under the names
  `@nulib/clover/templates` has always exported them by, and nothing else. A copied
  template still imports them from `@nulib/clover/templates`.
- Classes are `clover-template-<name>-*`. What every template shares has a shared class
  beside its own, its rules in `Default.css` (in `styles.css`, which every element page
  with a template loads): `clover-template-title` (every template's title: `text-l`, lines
  at 1.25, wrapped between letters where a word is longer than the line, WCAG 1.4.10;
  each keeps its weight) and `-panes`; `-drawer` and `-scrim` are set still, and read
  by `Split.css` as a pane over the others and its wash are ("The panel over the page").
  The panes' shared sizes, `PAGE_MIN`, `PANEL_MIN` and `BESIDE_REM`, are exported once
  from `components/Split/useSlide.ts` (through `shared/useSlide.ts`), which both load.
- **Default's header collapses by its own width** (Mat, 2026-10-31: "a better job of
  collapsing this header … tuck the logo away"): its main pane is a size container,
  `clover-template-default-main` (an unsized split pane, `flex: 1 1 0`, so containment
  never shrinks it). Under 36rem, the provider's logo keeps to the title's line and the
  Collection's line runs the whole width under them; under 26rem it is tucked away where
  the template has a panel (About shows the provider), and keeps to the title's line where
  it has none. A container is no stacking context (`container-type` no longer contains
  layout), so nothing in the pane changes how it stacks; what floats over it is isolated
  as above.
- **The first load holds still** (2026-11-20, as Mat wants pages to move as little as
  possible while they load). A Root carries `data-pending` until it shows its first
  content, or why it has none (`useRootState`'s `shown`, set with the status; `Root` and
  `<clover-root>` write it). Until then nothing under a template's header is where that
  content will put it (a title of two lines, a Collection's line, a single page giving
  back Document's thumbnails' room), so the panes hold their room unseen, all but the
  Body's loading mark and the status (`Default.css`, on `.clover-template-panes`, for
  every template with panes), as does Document's toolbar (`Document.css`), and show at
  once with the content; the Gallery shows its loading mark alone already. Unseen, never
  removed: `visibility`, so the room stays and Chrome counts no shift. Later loads keep
  the room the last content took. The
  panel's toggle on the spine is placed again as `data-pending` goes (`useSpineTop`'s
  mutation observer, heard before the browser lays the change out; a resize is heard only
  after, by when the toggle had shown where the Body had been). The Viewer's own height
  still follows its content (a title's lines, a Collection's line, the strip), so a
  page's content after it moves unless it gives the Viewer a box and `fill`. Measured with
  every `layout-shift` entry and its sources in a current Chrome, over a React page built
  from `dist` as an app imports it.
- Heights from the window are of its smallest height where a browser knows it (`svh`, in
  an `@supports` beside the `vh` one, as a custom property cannot fall back by itself),
  and a popup's or dialog's maximum of the window as it shows now (`dvh`, after the `vh`
  declaration): a phone's `vh` is the window with its toolbars away. Document grows past
  its height (`min-height: min-content`, its panes 16rem at least) rather than crush its
  pages in a short box (WCAG 1.4.10), as Default does with `fill`.
- Current set: `Default` (3.x Viewer layout, the Viewer's own; `items` picks its
  thumbnails), `Document` (a PDF viewer: thumbnails left,
  the pages down one scrolling column, the panel sliding out right), `Gallery` (grid and lightbox).
  A `Text` template (3.x's Scroll: an article per Canvas, its text by language) was
  removed for now, to settle these three first; it is in the history.
- `Document` draws its views in `document/Sheets.tsx` (Mat, 2026-10-16: less friction, a
  flow like Preview's continuous PDF view; it replaced `usePaging`, a page per wheel
  gesture). Every view is a sheet down one natively scrolling column
  (`.clover-template-document-column`), a still of its pictures (`stillSource`, the
  painted image, or the region of it painted, at about 1600px, never more than it has,
  not the small `thumbnail`,
  its service read only within a column's height of view; a Canvas that sets several
  images on it, or one on part of it, each where the Canvas paints it, at the size it
  has there, on the ground a page keeps until its picture is in, `paintedSources` and
  `Still`'s `Piece`, `data-placed`, 2026-12-05: Mat, of the first image stretched over
  such a page, "looking a little goofy"), each at most the column
  less `2 × --clover-inset` tall, so the next one's picture shows under the one at rest.
  A Timeline's or a Scene's, with no width and height to fit, is that tall (`data-fill`;
  Mat, 2026-10-31: "handling as we do for default", where the Body takes the pane; a
  screen's 16:9 before, a strip across a phone's column).
  No CSS snap: the top of the column is the one place a sheet is active
  (Mat, 2026-10-16), and `Sheets` decides where the scroll rests (`SETTLE_MS`, 200, quiet;
  never while a finger or the scrollbar holds it): past `THRESHOLD` (a quarter of the
  way to the next place, from where it last rested) the next sheet, short of it the
  active one, the previous going up, and brings it to the top. A press on a muted sheet,
  a thumbnail, PageUp/PageDown or a link bring theirs; a reader's own wheel, touch or
  scrollbar press lets a scroll of ours go. Sheets not active are muted (`opacity`; Mat
  may try golden-ratio sizing). The one live `Body` (`Sheets` renders it, the
  template's controls as its children) sits on the active sheet, exactly over its still
  (the Canvas's home fit, the same inset), moved there by `top`, never remounted (Mat: a
  turn simply swaps the content). A page that a renderer of the page's own shows
  (`renderers`) is a preview of it among the pages (`data-preview`; N71, 2026-12-22): its
  Body `inert` under a button of the template's, named as the page and its one stop, so a
  wheel or a finger over it scrolls the column, whatever it shows (a frame would keep
  them), and a press or Enter opens it in the full viewer, where it is live. The button
  takes the pointer itself: Chromium 141 gave another site's frame a wheel through `inert`
  and `pointer-events: none` alike. A resource's only page is live at once, a press on it
  the renderer's. A PDF among the pages (2026-12-24) is the live layer's view as a Canvas
  is, held (`viewportKeys`): its first page still, on the sheet's frame, one stop with the
  pages' keys, until Enter or a press opens it. The rule that lets a Canvas's viewport
  overflow leaves `.clover-pdf` out, or its pages would run down over the sheets below. A
  work that is one PDF opens in the full viewer (D26, Mat, 2026-12-21: it changes his rule
  of 2026-11-09, that a single page waits for a press like any other, for a lone PDF
  alone): `openedFor` (`Document.tsx`), once for each Manifest's id, where there is one
  view and its Body says `data-renderer="pdf"`, so never for a renderer of the page's own.
  It moves no focus. `--clover-canvas-lead-height` is how tall the controls a layout puts
  at the view's top start are, which a PDF's pages start under: Document measures its own,
  and another template with controls there gives its own. The live Body and its controls
  stay hidden (`data-moved`,
  `data-scrolling`; controls through `--clover-controls-shown`) until the sheet is in
  place and the Canvas has drawn it (`data-status` not `loading`, or its placeholder,
  or `REVEAL_MS`), unless focus is in it; then its picture alone gives way (each child of
  its viewport without focus: the surface, a video), as focus on the Canvas is ringed on
  the still's frame, which shows meanwhile (Mat, 2026-11-16: "it happens if a user
  expands and then collapses the viewer and continues to scroll": the full viewer closed,
  or the map put back, leaves focus in the Canvas, and its picture, moved to the next
  sheet before it had drawn there, showed the last one in its place). Zoomed, moved or turned (the handle's
  `atHome`, which a resize keeps, so growing never reads as zooming out), the active
  sheet fills the column (`data-zoomed`), the others dissolve, and the Canvas takes every
  drag; another view or home puts it back. A zoom there is taken for someone opening the
  page, so nothing may zoom a page by itself ("A pick is gone to once", below). A resize
  keeps the active sheet at the top (`pin`). It relies on the Canvas leaving a plain wheel
  alone (`scrollToZoom: false`), so the wheel scrolls the column; at home a finger does too
  (`touch-action: pan-y`), never on a Scene's viewport (`.clover-scene`), whose drag turns
  it, as in Default.
  The toolbar is the `Label` and Download. No pager, no `CollectionSelect` (Mat: the
  panel's Collection section does that). The page thumbnails' toggle is a pill drawn as
  the round controls are, open or shut (control fill, control glyph, accent on hover and
  focus; Mat, 2026-10-16: no light state while open), holding a glyph of a list of
  thumbnails (its pictures filled while open) and `Position` (`text-xs`, keeping no room
  for its widest: nothing sits after the toggle), no thumbnail. Its name starts with its
  Tip's words ("Show items"), then the place. Open, it sits on the thumbnails' spine
  (below), over them but for its far rounded end, which hangs over the page (Mat: the
  bar where that end's curve begins; its start's, the other way around, was tried
  first), so the thumbnails keep their pane's whole height; shut, it sits
  over the page's top left, `--clover-inset` in, level with the Canvas's controls.
  `e2e/specs/document.spec.ts` checks every move with `settled()`, and where the toggle
  sits. The panel slides with `useSlide` (`hidden` once out of sight, so it reads
  plainly without CSS). `Sheets` stays Document's own, never an Items layout or a Body
  renderer: either would put a second listbox of the same views on the page, or make every
  page with Items or a Body carry Sheets' code.
- **Toggles on the spine** (Mat, 2026-10-16). While a pane is open beside the page, its
  toggle sits on the bar between them: `Default`'s and `Document`'s `PanelToggle`,
  centered on the panel's bar, and `Document`'s thumbnails' toggle, over the thumbnails
  but for its far rounded end. It is rendered in the `Split` right after the
  `SplitHandle` (not in the handle, whose `separator` role makes its contents
  presentational; not in a pane, which clips or scrolls it), in a spine: a box of no
  width in the Split's row, which the toggle hangs from, placed by the template's
  stylesheet alone (2026-10-27), so it follows a dragged bar and right to left with
  nothing measured. Default's `useSpineTop` (`shared/useSpine.ts`) writes only
  `--clover-template-spine-top`, the Body's top, level with its controls; Document's is 0. Where the bar is hidden (`Document`'s thumbnails floating over a phone's page), the
  spine sits at their edge (`--clover-template-sidebar-width`), and `useDragToClose`'s
  `alongside` drags it with the pane by the spine's own `transform`; the toggle's is on
  the toggle, inside it. Shut, or
  over the page, the toggle is back among the Canvas's controls (the panel's) or over
  the page's top left (the thumbnails'). Each press moves it, so focus follows with
  `useFollowFocus` (`components/Split/useFollowFocus.ts`, the Split's own since
  2026-12-04; `shared/useFollowFocus.ts` re-exports it), frame by frame rather than
  after a render: React 19 can
  run a stale effect before committing the move (an effect-based version lost focus
  one time in five there), and a Canvas draws its controls a frame later. It focuses the
  control only once focus has gone (on `body`, or in something `hidden`), never taking
  it from somewhere the reader put it. A press while it waits is that too (2026-12-24):
  one on what takes no focus (a list's entry) leaves focus on `body`, which then counts as
  the reader's, or focus taken back scrolled the page and the entry went from under the
  pointer before it was let go. Focus still on what is gone or `hidden` after a press is
  followed even so, without a scroll (WCAG 2.4.3). It waits half a second: a control still to
  come by then (the view's own code has not loaded, or failed to) leaves focus to `otherwise`,
  which `useDrawer` gives as the Body (N117).
- **Panes over the page** (Mat, 2026-10-27): one rule for Default's panel and Document's
  panel and thumbnails. Beside the page, each opens as the host asks (`defaultPanelOpen`,
  `defaultSidebarOpen`), then as the reader chooses. Over it, each starts closed whatever
  the host asks, and closes as the layout narrows under it, focus in it or on its toggle
  following the toggle to its new place (read as the narrowing render begins, before the
  commit takes the toggle off its spine); widening brings it back beside. Opened over the
  page, it takes focus (the panel's open section, the thumbnail of the page the reader is
  on, which its list scrolls to: a pane that slides in takes focus without a scroll, as it
  comes from out of the window; N118); Escape anywhere, the wash, a drag or its toggle puts
  it away, focus in it to the
  toggle and focus elsewhere left there (WCAG 2.4.11). The rule is `useDrawer`
  (`components/Split/useDrawer.ts`, which a pane the Split floats itself runs too, "A
  Split floats its panes"; `shared/useDrawer.ts` re-exports it): a template hands each
  of its drawers to its Split (`Split`'s `float`, in `splitProps`), which washes the
  page beside it and puts it away on Escape, and floats no pane of its own.
  The information panel is one pane for every template, Default's, Document's and the
  Gallery's lightbox's (Mat, 2026-11-01: "an abstracted pane and not recreating the wheel
  for every template"): `shared/PanelPane.tsx`, `usePanelPane` (on `useDrawer`: its toggle,
  the spine's place, its code loaded on reach where `load` is given, the Split's
  `splitProps`) and `<PanelPane>` (the bar, the spine and its toggle, and the pane
  holding the Panel with its close and Escape while it floats, as wide there as its
  `size`, `24rem` by default; the wash is its Split's), its look written once in
  `Default.css` (`clover-template-panel`, `-panel-handle`, `-spine`), in `styles.css`. A
  template places only the toggle among its Body's controls while the panel is not docked,
  and gives the hook its own width (`useWideEnough`) and Body. Document's thumbnails are
  `useDrawer` too, one `useFollowFocus` for both its drawers (two raced: the panel's
  follow took the focus the thumbnails' toggle was owed). Default loads (lazily) on
  Document's page and in `<clover-viewer>`'s entry, so what it takes from `shared/` lands
  there up front too: a helper the templates need goes in a module they all load anyway
  (`panelFocus` in `useSlide.ts`). Document decides where its thumbnails go by its own width
  (`data-narrow` under 40rem), never the window's. The drag is `useDragToClose`
  (`components/Split/useDragToClose.ts`), its code `components/Split/dragToClose.ts`,
  loaded and attached the first time a drawer floats
  (Mat, 2026-10-27: kept, loaded when needed): a wide layout never loads it. It starts
  loading as the reader reaches for a floating pane's toggle (`preloadDrag`: pointed at,
  pressed or focused, read off the layout's `onPointerOver` and `onFocus`, and off the
  Split's own for a pane it floats; Mat, 2026-10-31), so a swipe right after the pane
  opens is never missed. Let go to
  close (Mat, 2026-10-31: "that smooth app feel"), the pane goes the rest of the way at
  the finger's speed, slowing evenly (a quadratic ease out, twice the rest of the way over
  the finger's speed, 120ms to `SLIDE_MS`), on its own `transform`, from where it was let
  go to where its slide ends (`--clover-split-out`), so the slide, as it closes, finds
  that motion running and leaves it be. The drag and the slide are one `transform`, so
  never clear the drag's under the slide (`reset` waits for a drag's way out to finish):
  it did, and the pane jumped back to where it opened before sliding away. A drag follows
  from where it is told to be one, never jumping the slop. A box that scrolls inside a pane that floats (the Panel's open
  section, a held Search or Transcript list, Document's aside and thumbnails) says
  `touch-action: pan-y` itself while the pane floats, in its own sheet: a browser reads
  `touch-action` only as far up as the nearest box that scrolls, so the pane's stops
  there, and a slow drag inside was the browser's, which let it go midway and the pane
  sprang back (from 4.14.6, whose open section scrolls in its own box, to 2026-12-17; Mat:
  "the drag should be smooth and natural feeling regardless of its speed"). A new box
  that scrolls in such a pane takes the same rule. `e2e/specs/mobile.spec.ts` drags as a
  finger does, slowly, through Chromium's own input (CDP touches, the `android` project),
  from inside such boxes; a synthetic `PointerEvent`, as `split-layouts.spec.ts` fires,
  skips `touch-action`, so it never saw this. A real drag in the iOS Simulator checks it too.
- **The panel over the page** (2026-10-27; the Split's since 2026-12-04): a pane over
  the others, the wash beside it and their reduced-motion rule are `Split.css`'s
  (`components/Split/`, in `styles.css`), on `data-float="over"` and
  `clover-split-scrim`, for Default's and Document's drawers and for every pane a Split
  floats itself. They were `Default.css`'s until then, on `clover-template-panes`,
  `clover-template-drawer` and `clover-template-scrim`, names `Split.css` still reads for
  a layout written to the earlier Helpers (only where such a drawer is in it, so the
  templates, which no longer set `clover-template-drawer`, draw nothing that only
  another part's sheet styles: `build/styles.test.mjs`). Not a sheet of the templates'
  own (`templates/shared/Drawer.css` was tried first): every `templates/` sheet but
  Default's rides apart from the elements' shared styles, so it cost each element page
  more than it saved. Never a `<dialog>` either: its top layer covers the window, not
  the Viewer's box, and moving the pane into one remounts it at the snap point. Change
  them there, for every use; a template's own sheet keeps what is its alone. What floats
  lies over everything in the panes under it: while a pane lies over the others, each
  pane under it is a stacking context (`isolation`, under the Split's
  `data-float="over"`, in `Split.css`; Document's `data-narrow` in its own sheet), so
  nothing a part raises in it (the header's pager, at `z-index: 5`, drew over the panel;
  Mat, 2026-10-31) reaches over a drawer or its wash. Only then: docked, the pager's list
  still reaches over the bar beside it.
  On a small screen (under 31rem, a phone's), a region's inset is `m` (Mat, 2026-10-31:
  "trim on phones"), set once, on `:root` (`styles/scale.css`), so every Panel, the
  Canvas's controls (`--clover-canvas-controls-inset`, a Canvas's, a Timeline's and a
  Scene's), the templates' own pieces (Default's header and strip, Document's toolbar,
  its thumbnails' toggle, the spines and the aside with its close) and whatever a page
  composes from the inset step together, their edges in line (Mat, 2026-12-05: Document's
  aside, left at `l`, put its close 10px under the thumbnails' toggle beside it: "make it
  easy/automatic to align things from the composable level so this doesn't occur in the
  future"). No other stylesheet gives `--clover-inset` a value (`scale.test.ts`), and a
  page's own holds at every width. It goes by the window, never a part's own width (Mat,
  2026-10-31: "at smaller viewports"; DESIGN.md §5). A
  container on the Body was tried: beside a docked panel, the Body can be under 31rem, and
  the controls then fell out of line with the panel's toggle on the spine beside them. The
  drawer waits `xl` past its edge (`--clover-split-out`), so its close button,
  61.8% over the page (38.2% over the panel, so it keeps clear of the heading beside it;
  Mat, 2026-10-31), and its shadow leave with it. A pane over the page, the panel or
  Document's thumbnails on a narrow page, or any pane a Split floats
  (`data-float="over"`, `Split.css`), has one surface: a grip and a shadow on its inner
  edge, which it names by its side and the page's direction (`--clover-split-toward`, -1
  or 1, from `--clover-dir`): where the grip lies, which way the shadow falls and where
  the pane waits (`--clover-split-out`) all read it. The docs' build rewrites a
  `:dir(rtl)` as `:lang()` of right-to-left languages, so for the few rules that use it,
  try right to left there with `lang="ar"` as well as `dir`; the package's own build
  keeps `:dir()`.
- **Closing the information panel** is `Panel`'s job, not a template's. Only
  a panel floating over the page gets `onClose` (a close button, and focus handed back to
  the `aria-controls` control) and `closeOnEscape`, which also puts the button at the
  panel's inner edge (`data-floating`: the start, for a panel over the end of the page).
  A docked panel (`Default`'s, beside the Body) gets no `onClose`: its toggle closes it
  (Mat). A floating one (`Default` on a phone, `Document`) also takes focus when it
  opens. Any new layout with a panel does the same. Opened on annotations given as the
  content (an AnnotationPage of tags across Manifests, James Turner's; Mat, 2026-11-01),
  the Gallery's grid is the annotations, titled by their page, and its lightbox's strip
  steps through them, Back named for their page (`shared/givenAnnotations.ts`); an
  AnnotationCollection a Manifest's pages are part of (Cookbook 0309) leaves the grid the
  Manifest's views. `shared/Lightbox.tsx` is not a
  `<dialog>` (Mat, 2026-10-30: its backdrop "should not extend beyond the bounds of the
  template"): a layer in the Root, `role="dialog"` and `aria-modal`, the rest of the Root
  `inert` while it is open (but its announcer), Tab brought round inside it by a guard at
  either end, a stop that only hands focus on (never by the key, which a frame that a
  renderer shows keeps: N71; the last stop inside told by the computed style where a
  browser has no `checkVisibility`, `stopsOf`: N109), focus on the view shown in its strip
  (on Close with `lightboxItems="pager"`; Mat, 2026-11-01) and back to the cell, closing
  on Escape (unless a menu or caption inside took it), Close, a press outside its panel
  or Back: a round control before its title, as Close is after it, named for the level it
  goes back to ("Back to" the Collection's label or the Manifest's; Mat, 2026-11-01: "I do
  not like the breadcrumb. but we want to retain ability to toggle back obviously to the
  level above it"). Its title is the Manifest's label, the view's under its Body (Mat,
  2026-11-01). It fills the layout's bounds unless `--clover-template-lightbox-inset`,
  `-backdrop` and `-radius` give it room; the layout positions it. So a Gallery as tall as
  its grid is, while its lightbox is open, at least as tall as Document
  (`min-height: min(85svh, 56rem)`, in `Gallery.css`; 2026-12-21): three cells in a row
  opened their picture in a strip 226px tall, the window under it empty. That is the
  Gallery's own rule, for every page and every use, never one a page writes for it; a
  frame that sizes by something else sets its own `min-height` (Clover for MCP servers'
  viewer app, its `--frame-tall`). A grid taller than that keeps its height, so nothing on
  the page moves, and one given a `height` keeps that (`e2e/specs/gallery.spec.ts`). Its
  panel paints no
  ground (Mat, 2026-12-19: "transparency should be default"), as a template paints none,
  unless its `backgroundColor` (the Gallery's `lightboxBackgroundColor`), any CSS color,
  gives it one. While it is open it marks the layout `data-lightbox`: `open` with no
  ground, the rest of the layout then out of sight by its opacity, so only the page shows
  through (still inert, keeping its place and scroll, its announcer and Status still
  speaking, 4.1.3); `over` with one, the layout in sight around it, dimmed by a backdrop.
  Set by script before the page paints (a layout effect: Preact's effects run after it),
  never by `:has()`, which the floor's Chrome 99 and Firefox 97 do not read.
- **What starts hidden loads when first wanted** (Mat, 2026-10-27): the Gallery's lightbox
  Body (`shared/LightboxView.tsx`, lazy, a busy box in its place meanwhile) and the
  information panel where it starts shut or out of sight, Document's and the lightbox's
  (`shared/PanelPart.tsx`, loaded by `usePanelPane` when it is given no `panel`, at once
  where it starts open; Mat, 2026-11-04: one hook, no `useLazyPanelPane`): a first press
  waits for it, then opens the pane whole, so focus finds its section). The lightbox's title, Close and
  thumbnails stay up front, so the dialog is named and focus lands on the view in its
  strip at once; its busy box is
  `clover-template-lightbox-pending`, in `Lightbox.css`, so the elements' sheets bring it
  with Gallery. A server render with `defaultPanelOpen` draws Document's pane without its
  sections. Each starts loading as the reader reaches for it (pointer or focus on the
  gallery, on the panel's toggle). A template's lazy piece is a module of its own,
  imported only dynamically: a dynamic import of the parts barrel, which the template
  imports statically, would keep everything. `build/bundle.test.mjs` checks both.
- **The panel's landmark** (`Panel`'s `aside`) is named "Information panel"
  (`informationPanelTabs`, as its tabs are), through `useLandmarkName`, so a list of
  landmarks tells it from another (`Document`'s thumbnails, "Items"). A name the host
  gives it stands, and rendered `as` an element that is no landmark it takes none: ARIA
  forbids naming a generic one.
- **Views side by side** (Mat, 2026-12-18: "Number each view"; `i18n/rootName.tsx`). A
  Root or Viewer the page names (`aria-label`, `"1 / 2"`, or `aria-labelledby`, an
  element of its own), and `<clover-root>` and `<clover-viewer>` so named, is a group
  so named, and each landmark in it names itself and then it ("Items 1 / 2"), so a list
  of landmarks tells one view's from the next (axe's `landmark-unique`). The Root
  provides the name's id (`RootNameContext`: a hidden copy of `aria-label`'s words, or
  the page's own ids), and every landmark Clover draws takes it: Items' pager, Contents,
  Search's field, the Panel and its sections as regions (`useLandmarkName`,
  `useLandmarkLabelledBy`), the Map's canvas, and Document's column and asides
  (`useRootNameId`, public, for a template's own landmarks). A landmark named in
  another language than the page's keeps its words in a hidden span marked with theirs,
  the Root's name after it. A Viewer's element is the group, and its template's Root is
  not named again; a Root drawn `as` a landmark keeps its own role. A new landmark
  takes the Root's name the same way, and what repeats for each Canvas (each Canvas's
  annotations, Search's results by Canvas, Download's lists) is a `div` with
  `role="group"`, never a landmark, and never a named `section`, which axe counts as
  one whatever its role.

## Build and test

- `npm run build -w @nulib/clover` builds `dist/` (Vite, with the entries
  `build/entries.mjs` names: the parts, `templates/index`, `map/index`, `three/index`, a
  part at a time (`PART_ENTRIES`: `viewer`, `canvas`, `timeline`, `scene`, `pdf`, `items`,
  `primitives`) and the helpers; then `build/styles.mjs` for `styles.css` and
  `templates.css`, then `dts-bundle-generator` for each entry's `.d.mts` but a part's,
  whose declarations re-export `index`'s (`build/entry-types.mjs`), so a type is one type
  from either). That script also writes the names `index`'s own declarations lack: the
  bundler drops a rename that comes through `export *`, as `parts.ts`'s `CloverMap as Map`
  does, and TypeScript said that `Clover.Map` does not exist (until 2026-12-30). The root
  `npm run build` runs it all. A new entry goes in `ENTRIES`, `package.json`'s `exports`
  and `build:types`; `bundle.test.mjs` fails on one `exports` does not name, and
  `types.test.mjs` on declarations not written, or that lack a name the entry exports.
- **The guide for coding agents** (2026-12-06): the build's last step, `build:guide`,
  writes `llms.txt` beside `package.json`, which the package publishes (`files`) and
  exports (`@nulib/clover/llms.txt`): what this version handles and how to build with it,
  then its types and its Custom Elements Manifest by their paths in the package. Its
  words are the docs' (`scripts/build-package-guide.mjs` at the repository's root, which
  loads `packageGuide` from `docs/lib/agents.ts`; the root `AGENTS.md`, "What agents and
  crawlers read"), one of the two steps of the build that read outside the package
  (`build:mcp`, below, is the other), and after `build:sizes`, so its sizes are that
  build's. The source still imports nothing of the docs. It is not kept in Git, `clean` removes it, and `build/guide.test.mjs` holds it to
  the build: written, for this version, every file it names there. A new entry point with
  types, or a stylesheet, is named in it with no more; an export of another kind fails
  `docs/lib/agents.test.ts` until the guide names it or leaves it out on purpose. It is
  kept up with what it describes, in the same change (Mat, 2026-12-06: "the guide should
  be maintained like docs and webmcp and seo"; the root `AGENTS.md` says how).
- **Clover for MCP servers** (`mcp/`; Mat, 2026-12-12: "I also NOW want clover mcp to
  now be published/exported from @nulib/clover/mcp and not as its own package."):
  `build:mcp`, after `build:sizes` and before `build:guide`, builds the entry
  `@nulib/clover/mcp` (`dist/mcp/index.mjs` and `index.d.mts`), its example server
  (`local-server.mjs`) and the package's command, `clover mcp` (`bin.mjs`, its `bin`),
  with `mcp/build/build.mjs`, over the web components the build wrote. The command
  bundles the docs' engine, so it reads outside the package as the guide does; `src/`
  still imports nothing of the docs, which ESLint holds it to. Its rules are its own,
  in `mcp/AGENTS.md`. Its checks run with the package's: `test:ci` runs its unit tests
  (`mcp/vitest.config.mjs`), `test:build` its build's (`mcp/build/*.test.mjs`, which
  hold the command to its budget), `typecheck` its project (`mcp/tsconfig.json`), and
  `npm run e2e:mcp` its browser suite. `@modelcontextprotocol/server` is its optional
  peer, as `three` is the Scene's, and its other tools are devDependencies, bundled
  into what the build writes. Its source is inside the package, so Vite reads the
  package's `sideEffects` for its modules too: the one it imports for its effect alone,
  the viewer app's `mcp/viewer/src/no-eval.ts`, is named there, or the build drops it
  (`mcp/AGENTS.md`, "Nothing in it may need `eval`").
- **A part at a time** (2026-11-13, for Canopy, bundled by esbuild): each part entry
  re-exports what `index` exports of its part, from the same modules, so a page importing
  from both has one copy and one React context (`consumer.test.mjs` holds each value to
  `index`'s). `@nulib/clover/helpers` is the functions that read IIIF, React nowhere in
  what it reaches, up front or on demand: a helper it exports never imports React.
- **PDF.js** (2026-12-23). The package carries PDF.js 6.5.438 for every PDF it shows (Mat,
  2026-12-11: "Yes, re-plan"; one engine for every browser, "A PDF on a Canvas", below).
  How it does was the plan's recommendation, settled 2026-12-21 and his to change.
  `pdfjs-dist` is a devDependency pinned exactly: Clover's build compiles it, as a page's
  bundler would neither lower it to Clover's browsers nor add what they lack.
  `build/pdfjs.mjs` (`npm run build:pdfjs`, by itself before the build, the typecheck, the
  end-to-end tests and the docs' `npm run dev`; it does nothing where nothing it reads has
  changed) writes its display code, its worker, its decoders in JavaScript and its data into
  `src/components/Pdf/pdfjs/`, never kept in Git, which the source, both builds, the docs
  and the tests import alike.
  - **Always its modern build**, never its legacy one, whose core-js replaces built-ins on
    the page. What Clover's oldest browsers lack comes from `Pdf/missing.ts`: functions in
    place of the calls in the display code, so a page's globals never change, and globals in
    the worker alone, only where missing (`Pdf/inWorker.ts`). `scan` stops the build at any
    method newer than those browsers that is not covered, or that is called more or fewer
    times than was looked at (`DISPLAY_ALLOWED`, `WORKER_ALLOWED`, each with its reason).
    Its worker and decoders are classic scripts, as Firefox before 114 starts no worker of
    modules.
  - **Clover's changes to PDF.js** are the lists `DISPLAY` and `WORKER`, each found word for
    word, once, or the build stops and says which; each says there why it is made.
    - In the display code: its two globals out, and its worker on the page's own thread, and
      with them its forms and editors (half of it); an id for each document that no other
      copy of PDF.js on the page has; what the oldest browsers get wrong (a running head
      kept from assistive technology by its attribute, an answer's bytes, how far up a
      line's words go); how a file is asked for, by its address's own way (`cloverFetch`,
      `Pdf/file.ts`); and the unhandled error a failed request left beside Clover's own.
    - In the worker, for pictures: the decoders in JavaScript brought to a classic worker; a
      decoder's code asked for through the worker's own line, so closing one PDF never
      leaves another's scans unread; and each picture PDF.js gives up on, which it leaves out
      in silence, told to the page (`onUnread`), the rest of its page painted.
    - In the worker, for words (WCAG 1.3.1, 2.4.4): the words under a link where a page's
      content is scaled or turned; what a mark says its glyphs stand for (`/ActualText`)
      and which language they are in (`/Lang`, `spoken` there: a `lang` in that `switch`
      would hide the page's own, which goes on to each form on it), a mark that can't be
      read saying nothing, where it ended the page's words; the two letters of one glyph
      written right to left; a tag that goes by several names
      before a known one; and no space for a blank with no room.
  - **To upgrade PDF.js**, move the pin, `npm install`, run `npm run build:pdfjs`, and look at
    whatever it stops on: a change that no longer applies is read again in PDF.js's new
    code, never dropped; a new method is given in `missing.ts` (with its test) or allowed
    with its reason; a new character map gets a chunk (`MAPS`). Then `npm run test:build`,
    `pdf-engine.spec.ts` in the three browsers, and, before the upgrade lands and before a
    release that changes the PDF view,
    `npm run check:pdf-floor -w @nulib/clover -- <folder>` with the oldest browsers ("End
    to end", below). A page that serves its own worker copies both files again, which the
    changelog says. A consumer's `npm audit` never names PDF.js, as it is compiled in: its
    advisories come by Dependabot's alerts on this repository, once Mat turns them on (off
    on 2026-12-24), and one that reaches Clover needs a release, and an advisory for
    `@nulib/clover`, both his to publish. What the words go by that PDF.js may change
    is under "A PDF on a Canvas".
  - **`Pdf/engine.ts` is the one module a view imports** for all of PDF.js; its header is its
    guide. PDF.js, its worker and its data load by `import()` as a PDF opens, never with a
    page or with the view's own chunk (`bundle.test.mjs`, `web-components.test.mjs`).
  - **One worker for the page's PDFs** (`Pdf/worker.ts`), started by the first and ended with
    the last, never the page's own thread, and given up on after 30 seconds of silence, which
    the console says once. One that fails as it runs, or keeps a document from closing for
    five seconds (`CLOSING`), is left to the documents that have it: a PDF still opening
    on it, and each after it, gets another. A worker of another version, a page's own copy
    that was not copied again, is an `engine` failure, which the console says too. React's
    build starts it from a `blob:`; the elements' from a file
    beside their modules, `assets/pdfjs-worker-<hash>.js` (`build/pdfjs-files.mjs` puts its
    address in the place of `ownWorker.ts`, so no page's first view carries it); both from
    `setPdfWorkerUrl()`'s address where the page gives one (`core/pdf-config.ts`). An address
    of another origin than `self.origin` starts from a `blob:` that loads it.
    `blobWorkersAllowed` (`core/blob-workers.ts`) asks the page first, for the map's worker
    too.
  - **A PDF's file is asked for by `Pdf/file.ts`**, whole and in parts, as PDF.js wants
    it, each request with an `Accept` that names `application/pdf`. So a page's own `fetch`
    can tell a PDF's requests from the rest, as the MCP viewer app's does to have its server
    read one in blocks (`mcp/AGENTS.md`, "Loading through the server"). It is asked as the
    web is (2026-12-30; until then its file, and one asked for with no credentials, came
    whole before PDF.js was handed it), and where it passes no `Range` on, so that a part
    comes as all of the file, none is asked for after the first (`isOnlyWhole`). PDF.js takes one request that fails for the end of all that waits on it, for as
    long as the PDF is open: a page, every page after it, or the PDF. So it hears of no
    failure that may pass. A request that gets no answer, brings nothing for 30 seconds,
    or is answered 408, 429 or 500 and over is made again from where it broke off, after
    1, 2, 4 and 8 seconds, and PDF.js waits. After that its part is lost: `onLost` tells
    the view, `isLost()` says so still, and `again()` or the page's `online` event asks
    again. A part that the server refuses (403, 416, a whole file, another host) waits for
    the whole file, which comes beside it. A whole file refused is the PDF's end, said at
    once: only where a request got no answer are two more made, one that is stopped as it
    is answered, to tell CORS from a line that is down, and one in case the line was only
    down then.
    - Parts are asked for with `cache: "no-store"`: Chrome's cache asks for one part of an
      address at a time, each once the last is answered, so a part that was slow to come
      held up every page (25 seconds in the proof, and 1 without it).
    - A part that the whole file brings first is let go of. A PDF read as it comes in left
      a line of them, and in Chrome a page scrolled to waited behind it (9 seconds, 40
      into the file, and 1 without it).
    - PDF.js reads several pieces ahead at once, so each read waits for the last.
  - **WebAssembly is asked about once** (`webAssemblyRuns`), by starting a module, since
    Safari lets one compile and refuses its start under a policy without
    `'wasm-unsafe-eval'`, and by starting it twice, since Firefox lets the first through in
    a frame that has its policy from the page that wrote it (`srcdoc`), and none after it,
    so a scan's picture was left out there (2026-12-30). Where it can't run, PDF.js's decoders in JavaScript come with the
    worker.
  - **Its data** (character maps, the Symbol and Dingbats fonts, the JBIG2, CCITT and JPEG
    2000 decoders) is 29 chunks of base64 (`Pdf/data.ts`), loaded as PDF.js asks: every
    bundler loads a chunk of JavaScript, and few a `.wasm` or a font by its name. The other
    fonts a PDF may leave out are the visitor's system's.
  - **The licenses of all of it** are whole in `dist/THIRD-PARTY-NOTICES.txt`, which the same
    script writes, and each file names it at its head (`pdfjs.test.mjs`).
  - **Vitest never loads PDF.js as Clover compiles it**, as PDF.js takes jsdom for Node
    (its worker alone is run, in a thread of Node's, by `build/pdfjs.test.mjs`, for the
    changes a page's words stand on): each
    config has `withoutPdfJs()` (`build/pdfjs-stub.mjs`), and a test that wants an engine
    mocks `Pdf/engine` or the modules under `Pdf/pdfjs/`.
  - **The MCP app's page holds none of it**, being too large with it, and asks its server for
    each file of it by name as a PDF is first shown (2026-12-30; `mcp/AGENTS.md`, "Build" and
    "Loading through the server"), from among the elements' own. So those keep the shape its
    loader runs: a module that imports others as it runs, never at its head, and exports in
    one list at its end. The app's build stops where one does not.
- **`"use client"` only where React is** (`useClient` in `vite.config.mjs`): every module
  that reaches React, at once or on demand, starts with it, as React Server Components
  read it; a module that reaches none (the helpers, the IIIF reading under them, and
  `three/index`) does not, so a server can call it. `bundle.test.mjs` holds both, and `consumer.test.mjs`
  imports the helpers in plain Node with React refused.
- `npm run test -w @nulib/clover`, or the root `npm test`, which runs every Vitest
  project (`vitest.workspace.mjs`): the docs', the package's, the package's again on
  React 18 (`vitest.react18.config.mjs`), and the web components' under Preact. The
  root's React is 19, the docs'; React 18, which the peers still name, is
  `e2e/react18`'s install, shared with the end-to-end harness, every import of React
  aliased to it, Testing Library's too (its ES module build, inlined, as its CommonJS
  build requires the root's React, and two Reacts break every hook). CI installs it
  (`.github/workflows/test.yml`); a checkout without it runs the rest, and says so.
  `src/react.test.tsx` checks each project runs the React it names (`provide`).
- `npm run test:build -w @nulib/clover` checks the built package, so build first.
  `build/bundle.test.mjs` checks the emitted graph (the entries, only package source,
  externals within dependencies and peers, a forbidden list, lazy modules) and the size a
  consumer ships against `build/size-budget.json`. Raise a budget only on purpose, and
  say so in the changelog. Lower one a change shrinks to its measured size and about 250 B
  more, so the win holds, and say so too.
- `npm run budgets -w @nulib/clover` sets every budget beside the size the last build
  recorded in `build/sizes.json`, to the byte, and says which are over, where the test
  stops at the first and rounds to a tenth of a kB. `-- --raise` sets each one over to
  the next 50 B past its size (`build/budgets.mjs`). Build first.
- After the budgets, the test prints what each `<Viewer template={X} />` page is made
  of: the Viewer shell, the parts the template uses, and the template's own code. The
  total is exact; gzip does not add up module by module, so it is split by each group's
  share of the minified code. Do not derive these by subtracting separate builds: Rollup
  chunks each build differently, enough to make a difference negative.
- The one difference recorded is what it means: the part figures (`parts` in
  `sizes.json`, the homepage's Lightweight story's tags and each part's docs page; Mat,
  2026-10-22), what adding a part to a page with a `Root` adds up front, a build of
  `Root` and the part less one of `Root` alone, for every part (`PARTS`), and the same as
  elements (`elementParts`). `build/sizes.mjs` fails rather than record one that is not
  positive. The parts a docs page shows with no `Root` (`ALONE`: `Canvas`, `Timeline`,
  `Scene`, `Pdf`, `Map`, `Value`) are recorded as what a page with each alone loads to its
  first view (`partsAlone`, `elementPartsAlone`).
- The figures the site states are to the first view (Mat, 2026-10-27): what a page
  fetches until it draws the plainest resource of its kind, each `*FirstViewGzip` key
  and the elements' pages. `sizes.mjs` adds the lazy chunks that view loads (`draws`:
  `FIRST_VIEW`, `UPGRADER`; the elements' module keys in `element-size.mjs`), and fails
  if one is gone. An element alone counts the lazy modules its part does, one list for
  both (`FIRST_VIEW`, found in the elements' chunk map by `lazyKeys`): a list of its own
  left out the map's `MapItems` from 2026-11-12 until 2026-12-05, 11.9 kB a browser
  fetched and `<clover-map>`'s figure did not say. React, MapLibre and its worker,
  hls.js, Clover's DASH player (its own figure, `dashOnDemandGzip`, and the readers of a
  stream's own captions, `dashCaptionsOnDemandGzip`), PDF.js (its own too:
  `pdfOnDemandGzip`, its display code, `pdfWorkerGzip`, `pdfDecodersGzip`, and one for each
  kind of its data, `pdfJbig2Gzip`, `pdfJpeg2000Gzip`, `pdfSymbolGzip`, `pdfDingbatsGzip` and
  `pdfCharacterMapsGzip`, the largest chunk of them) and three.js are never counted;
  the upgrader and React's stylesheets count for the templates only. The up-front keys
  stay, as budgets on what a page imports. After a change to what a view loads, run
  `npm run check:first-view -w @nulib/clover` (it needs Chrome, and nothing beyond the
  machine): it builds and opens each page and fails, naming what it fetched, where a
  figure differs. CI runs it too, on every pull request and on `main`, a job of the
  Tests workflow (2026-12-06: run by hand alone, it had let three figures fall under
  what a browser fetches), so a release waits for it. The mocks it opens are answered
  from `public/mocks` at their published addresses, and the Cookbook's recording from
  the package's copy, as the end-to-end suite answers its copies, never from the
  deployed site (Mat, 2026-10-28: "lean on local mocks"); after `npm run build:mocks`,
  it measures what was written. What they name on other hosts gets a stand-in (`answer`,
  `build/first-view.mjs`: one description for every image service, one small picture
  for every image and tile, a second of silence for a recording, a basemap of one
  color), and the browser is started with no way to find another host. A page that asks
  another host for anything else fails the check, which names it: give it a stand-in
  there, never the network.
- The sizes are measured as a Vite app for Clover's browsers (`build/browsers.mjs`) builds
  for production (`build/consumer-bundle.mjs`: Rollup, minified, React bundled in a chunk
  of its own and never counted), not with esbuild. React is bundled, not left external,
  so Clover's chunks reach it as an app's do: external, they read it by name and measured
  a few hundred bytes under what a browser fetches (2026-11-01, found by
  `check:first-view`). The browser check leaves out of a part's figure the upgrader and
  the upgrade step with it (`upgrader-`, `upgrade-`, `keep-fragments-` chunks), which a
  Presentation 4 resource never loads;
  a new chunk of the upgrade's own gets its name there. Through the package entry,
  esbuild's code splitting counts a module as reachable by its re-export alone, even
  once tree shaking drops it, so any lazy chunk (the Viewer's `Default`) drags the
  modules it shares up front. Measured that way, every import from `@nulib/clover`,
  even a lone `Canvas`, is the whole Default template (62 kB). Rollup and webpack (Next)
  split by what is used. It is a real cost for apps bundled with esbuild, not only a
  measuring artifact: such an app imports a part from its own entry
  (`@nulib/clover/canvas`, `/items`…), which reaches that part alone
  (`consumer.test.mjs`'s esbuild app).
- **Share code only where both copies load on one page** (the DRY pass before 4.x,
  measured 2026-10-27). gzip folds a copy within one chunk, and within the one
  stylesheet, so merging there saves tens of bytes; bytes come back by removing logic no
  caller reaches, loading code only when it is needed, or dropping a feature. A page draws
  one view, through one entry router and one Loaded part, so sharing what only different
  pages hold takes no copy off any page and adds the shared piece's prop and field names,
  which minifying keeps, to every page: Canvas's and Scene's frames, Connected and Loaded
  parts, control specs, key decoders, drawing surfaces and wheel stay apart for that
  reason, as do Search's and the Transcript's find (two lazy chunks). Measure a merge
  (`npm run build`, `build/sizes.json`), undo one that does not pay, and hold copies that
  must agree with a test instead (`Body/frame.parity.test.tsx`). Fold small repeats
  (`useIsomorphicLayoutEffect`, `prefersReducedMotion`, `below()`,
  `useUniqueId().replace(…)`) as their files are touched. Measured again on 2026-12-02
  (Mat: "make dry where possible"), against a build of the tree before, and undone: one
  maker of the controls a Canvas and a Scene both draw (a Canvas's initial JS +68 B
  gzip; the frame's parity test now holds their controls too); a `useDisclosure` for a
  popup's open state and `close(restoreFocus)`, nine copies (+43 B on a Canvas); a
  `useChannel` for `useSyncExternalStore(channel.subscribe, channel.get, channel.get)`,
  twelve copies (+25 B); and a hook for what follows a recording's time, three copies in
  three lazy chunks (a chunk of its own on an element's page, +155 B on a
  `<clover-transcript>`'s). Kept, as its copies had come apart and one played a
  recording on an arrow key: `ui/radioPick` ("Radios that lead somewhere", below), a
  chunk of its own for the elements, in no first view: the lists and menus that use it
  load on demand.
- **What sharing does to chunks.** A lazy chunk that imports a helper from the entry makes
  the entry keep and export it, so a helper tree-shaken away comes back up front: split a
  shared module so its lazy-only half stays lazy (`core/painting.ts`'s rules apart from
  `core/painted-bodies.ts`'s walk). A dynamic `import()` of a module also imported
  statically keeps every export of it, even through a one-line re-export. In the
  elements' build a piece several elements share becomes a chunk of its own, which every
  element page pays for. Chunks are named by content hash, so a change renames the chunks
  that import it: element-page differences under about 50 B are noise. A "dead" export
  may be public API: check the CHANGELOG, `parts.ts` and the elements' entry before
  removing one. A lazy part's helper that only it reads goes beside it, never in a
  first-view module it shares (2026-11-19: `core/contents.ts` apart from `ranges.ts`'s
  chapters, `core/markdown-text.ts` from `text.ts`, `Body/placeholderGlyphs.tsx`,
  `lib/videoFullscreen.ts`, `math/cssMatrix.ts`, `Download/hasDownloads.ts` the first
  view's check apart from the list), and where a first-view part only asks whether there
  is any, it asks that alone (`hasContents`, `useHasDownloads`), held to the whole by a test.
  A template asks it of the parts' own hooks, as it imports nothing else: Document's
  toolbar draws its Download button by `useHasDownloads` (the Manifest's `rendering`, or
  a Canvas's in view), public for it since 2026-12-22, and loads the links' code as the
  button first draws, so a resource with nothing to download never loads it. It never
  keeps a copy of a part's rule: Document's own of this one, from 2026-12-05, missed
  `followable` as the links took it (2026-12-19), and showed the button over an empty
  list. Until 2026-12-05 it drew the links, hidden, to see whether there were any, 2 kB
  gzip that every Document's first view fetched and its figure did not count, and its
  button came after the toolbar. Never learn whether a part has anything to show by
  loading it. What paints a container is read by one walk, `paintingsOf`
  (`core/painting.ts`). Where two lazy parts share one, it rides in a chunk they share
  already
  (`Map/overlayItems.ts`'s `pointing`), or the elements' build keeps it with its old
  module (`text` in `build/web-components.config.mjs`).
- **What a loaded chunk gives is taken from its module** (2026-12-24):
  `import("./x").then((module) => module.y())`, `const module = await import(…)` (another
  name where lint refuses `module`), or for `lazy` a default export,
  `lazy(() => import("./x"))`; never `.then(({ y }) => …)` nor
  `const { y } = await import(…)`, which a bundler built on Vite rewrites as an async
  function that takes the name out and hands it on, some 15 to 25 B of gzip each on a
  first view. The cost: such a chunk keeps every export it has, which matters only where
  one is not used. Not where it was tried and cost the elements more:
  `core/watch-thumbnail.ts`'s two uses (`react/useThumbnail.ts`,
  `web-components/elements/api.ts`), which stay as they were.
- **What Print and a PDF's view share with a Canvas** (2026-12-23 and 24).
  `Canvas/textFiles.ts` is apart from `Canvas/layout.ts`, which gives its functions too,
  since the Panel asks it whether there is a Transcript: with Print reading the layout on
  demand, one module of the two put all of it in the first view of a page with a Panel and
  no Canvas (1.7 kB gzip). `Canvas/textUnits.ts` is a chunk of its own, as a Canvas's
  annotations, the Transcript's OCR (`regionWords.ts`) and Print each read it; it is not
  in `LAZY_MODULES`, as `index.mjs` exports the Transcript, which reads it up front. The
  elements' build (`sharedChunk`) keeps together what several of their views load: in
  `layout`, `Canvas/layout.ts`, `Canvas/textFiles.ts` and `scene/regions.ts` (left to
  Rollup, every page with a Canvas loaded 0.4 kB more), and what a PDF's view reads of a
  Canvas's, `core/pdf.ts` and `Canvas/RowFits.tsx`; in `pointer`, what a Canvas, a
  Timeline, a Scene, a Map and a PDF's view share (`ui/controlGlyphs.tsx`,
  `ui/GestureHint.tsx`, `lib/fullscreen.ts`, `lib/pointer.ts`,
  `hooks/useWithinFullscreen.ts`); `sources/imageService.ts` in one of its own; in
  `Button`, what every view draws (`ui/Button.tsx`, `ui/Loading.tsx`); in `BodyAlert`,
  what every view and Items load (`Body/BodyAlert.tsx`, `Body/useNearViewport.ts`); and
  `lib/classnames.ts` in `shared`, as nearly every part joins class names.
  Without the rules for a PDF's, a Viewer's page paid 490 B for an element it has none of,
  and with them 92 B. A manual chunk claims what its modules import that no other has
  claimed, so a rule never names a module of many imports (`ui/BodyUnloadable.tsx` put
  22 kB in a page of labels). Nor does one put what a light element loads beside what it
  doesn't need. The hook that keeps focus, which `<clover-root>` loads (`useKeptFocus.ts`),
  in the `Tip`'s chunk brought the `Tip` and most of the stylesheet into a page of labels,
  15 kB. And a Passage, which asks what is full screen, loads `pointer`, so the hint's sheet
  there goes with the views that show it (`ui/GestureHint` in `OWNERS`,
  `build/clover-sheets.mjs`), as with its own module it brought a Passage every run of
  styles, 14 kB.
- **The browsers Clover is built for** (Mat, 2026-11-20: "Yes, raise it"; Vite's default,
  2020's browsers, until then): Chrome and Edge 99, Firefox 97, Safari 15.4, the first with
  cascade layers, written once in `build/browsers.mjs`, which the package's build, the
  elements', the stylesheets' and the measuring (`consumer-bundle.mjs`, `first-view.mjs`)
  all read. Every rule of Clover's is in `@layer clover`, so a browser before them draws
  none of it, and the script already called what they brought (`Array.prototype.at`,
  `structuredClone`). So `?.`, `??=` and class fields ship as written (3 kB of the Default
  template's first view that the old target rewrote), and an app that builds for older
  browsers rewrites them itself. The renderer's classes still assign their fields
  (`src/lib/renderer/tsconfig.json`, `useDefineForClassFields: false`: they extend nothing
  with accessors, so assigning sets what defining did), as a class elsewhere does in its
  constructor (`ErrorBoundary`, `CloverContentError`): defined, a field with no initializer
  is declared and then assigned again (92 B more), and such an app turns each field into a
  helper call. The elements' classes, `HTMLElement`'s, keep defining theirs.
- **What those browsers can't read** (N91, 2026-12-24; Clover was first opened in Chromium 99,
  Firefox 97 and WebKit 15.4 themselves on 2026-12-23, their download Mat's: "go ahead and
  download / run it."). A browser drops what it can't read of a stylesheet and says nothing,
  so no stylesheet of Clover's needs what one of them lacks. `build/browsers.test.mjs` holds
  the first four here, `e2e/specs/oldest-browsers.spec.ts` tries pages rewritten as they read
  them (`asTheOldest`, as `without-has.spec.ts` does for `:has()`, "Focus never needs
  `:has()`"), and the rest is for whoever writes the rule:
  - **Move, turn and scale with `transform`**, never the `translate`, `rotate` and `scale`
    properties (Chrome's from 104), in a script's `style` too. One `transform` replaces
    another where the properties added up, so where two meet on an element, one rule gives
    both (`rotate(-45deg) scaleX(-1)`), or the part that moves is a custom property the one
    `transform` reads (`--clover-tip-shift`, `ui/Tip.css`: a family of popovers placed another
    way gives the whole of it, its place and the shift).
  - **A share of a container is `var(--clover-box-width, 100cqw)`** (or `-height`, `100cqh`),
    never a bare `cqw`, and its box is named in `BOXES` (`ui/sizeBox.ts`: a Canvas, a map
    and Items' frame), whose `sizeBoxes` writes the size in px where the browser has no
    such unit. It loads there alone, with the stand-in for `inert`, asked for by every
    root and lone part (`needStandIns`, `lib/needStandIns.ts`, from `useRootLanguage`).
    Anything else such a browser lacks goes in `lib/standIns.ts`, so one that has it all
    loads none of it. A box that goes somewhere by its size writes its own: Document's
    column does, in the callback that then goes to its page (`Sheets.tsx`), as a size
    written by code that comes later left it at its top, the page asked for out of sight
    below. A declaration that holds a `var()` always parses, so it is dropped only as it
    computes, with
    no earlier one to fall back to.
  - **Full screen is `:is(:fullscreen, :-webkit-full-screen, [data-fill-screen])`**: Safari's
    own name until 16.4, and the stand-in's.
  - **No range in a media query**: `not all and (min-width: 31rem)` for "under 31rem".
  - **A mixed color never shares a declaration with what must show without it** (WCAG
    1.4.3). `color-mix()` (Chrome 111, Firefox 113, Safari 16.2) takes its whole declaration
    with it: a ground is a `background-color` of its own under the tint, an edge `1px solid`
    with its color apart, and words on Clover's own dark ground have their plain color. A mix
    behind the words of a filled state goes with its words in
    `@supports (color: color-mix(in srgb, red, red))`.
  - **What turns with the line reads `--clover-dir`**, 1 or -1 (`styles/scale.css`, set by
    `[dir]`), never a `:dir(rtl)` twin (Chrome's from 120, Safari's from 16.4). A row that
    keeps one side in either direction names it (`justify-content: right`,
    `ui/ControlCluster.css`).
  - **What a control tells the row beside it of its size** (`--clover-canvas-exit-width`,
    `ui/ExitFullscreen.tsx`) is written in a layout effect as it comes, its observer only
    for later changes: written by the observer alone, it sizes the row again after the
    row's own observers were told, and Safari 15.4 gives the page an error.
  - **Safari 15.4** lays out what a grid lines up by its first line at its full width, in a
    box as wide as its words (`Canvas/ChaptersMenu.css` is flex for it), and takes no height
    from an `aspect-ratio` for what is inside (a grid of Items gives its cell's row,
    `Items.css`).
  - To try the real ones: Playwright 1.20's Chromium 99, Firefox 97 and WebKit 15.4, over a
    built page. That WebKit has container queries half on, where Safari 15.4 has none and
    shows what Chromium 99 shows; and reading every rule of its stylesheets from a script
    crashes its page (nothing of Clover's does). Playwright 1.20 gives nothing for an
    element returned from `evaluate` (ask `!!`), and that WebKit may never answer for a
    page closed after full screen (give the close a limit).
- **Weighed for size and kept** (Mat, 2026-10-27; reopen one only with him): accordion
  headings in sight (since 2026-12-12 the open section scrolls in a box between them,
  and the stacks' measuring and wheel redirect are gone); `useSlide`'s mount and lag states,
  not a CSS slide (`@starting-style`, `transition-behavior: allow-discrete`), which
  browsers before Chrome 117, Safari 17.4 and Firefox 129 would show and hide without
  sliding; Timeline on `CanvasView`, one view for recordings; `Annotations`'
  `scope="view"` with a header and hide toggle per page, never merged by label as
  `scope="all"`'s layers are; `Timeline/Connected.tsx` a chunk of its own, as it carries
  `playerSurface`, which every Body page would carry otherwise; Norwegian's three locale
  files (root `AGENTS.md`, i18n).
- The docs import `@nulib/clover`, `@nulib/clover/templates`, `@nulib/clover/map` and the
  stylesheets, which the root `tsconfig.json` maps to this package's source. Its pages are `content/docs/*` (3.x's in `content/docs/deprecated-versions/`), its demos in
  `docs/components/Clover4/`, and the homepage shows it (`docs/components/Home/`).

### End to end (`e2e/`)

- `npm run e2e -w @nulib/clover` runs Playwright (`e2e/playwright.config.ts`) over a Vite
  harness of the package's source (`e2e/app`, port 4321). The projects are chromium,
  webkit, firefox, `iphone` (WebKit at iPhone 15 size, with touch), `android` (Chromium
  as Chrome on a Pixel 7: its size, density, touch and user agent), `react19` and
  `timing`.
  `timing` runs the timed specs (`TIMED` in the config) in Chromium once every other project
  has finished, alone: run alongside four other browsers they measured the machine.
  The harness never runs the root's React, which is the docs' (19, for Next 16): each
  server aliases React to an install of its own (`harness(react, port)` in
  `e2e/vite.config.mjs`). The main projects run React 18, from `e2e/react18` (port
  4321), and `react19` runs Chromium on React 19, from `e2e/react19` (a second server, on
  port 4322). A third serves the elements' page (`e2e/elements`, port 4323), which
  `split-layouts.spec.ts` and `stream.spec.ts` open. Run `npm ci` in both once; the
  config says which is missing. The unit
  tests' React 18 project uses `e2e/react18` too. Keep the package's peers in step: a
  React it supports is a React a project runs.
  `react.spec.ts` checks that each project runs the React it says. When the root's React
  moved to 19, the projects meant for React 18 ran 19, and only that spec said so, as CI
  runs no end-to-end tests (`.github/workflows/test.yml`); fixed 2026-10-22, with
  `e2e/react18`.
- The harness picks a scene by query:
  `?scene=viewer|items|document|gallery|composed|map|panel` (`document` and `gallery` are
  the Viewer with that template; `map` is a Root's Map on the style its spec routes;
  `panel` is an accordion `Panel` of a site's own long-named Tabs, full of
  links, in a 15rem × 24rem scrolling pane), `&content=`, `&css=0` (no stylesheet, the
  plain layout), `&headers=1` (request settings), `&fetch=1` (a `request.fetch` of the
  page's own, which keeps each address it is asked for on `window.__asked`, so a spec
  can tell what went through it: a stream's playlist, MapLibre's style),
  `&panel=tabs|accordion` and `&lng=`
  (a host's `initCloverI18n({ lng })`, set before anything renders). `composed`
  puts the viewport channel on `window.__viewport`, for gesture specs, and takes
  `&navigator=1`; `items` takes `&perView=`, a slider of so many items to a view.
  `?scene=split&layout=<key>` is one layout of a Split (`e2e/split-layouts.ts`, drawn by
  `e2e/SplitScene.tsx`), the page with no margin of its own, so the Split is as wide as
  the window; the elements' twin is `e2e/elements/split.html?layout=<key>` ("A Split
  floats its panes").
- `specs/fixtures.ts` serves everything from disk, so nothing reaches the network:
  - Cookbook fixtures as `https://fixtures.test/<name>.json`, with the request's Origin
    echoed so credentials work.
  - `generated/<n>.json`, a Manifest of n Canvases.
  - Every image service as a tiled 4096 px level 0 service. A smaller one would cap zoom
    at the fit, and gesture specs would see nothing move.
  - Every image and tile as one small PNG.
- Engine differences are skipped with a reason, never loosened:
  - WebKit blocks third-party cookies.
  - Firefox's Tab at the end of a page leaves the page.
  - Synthetic touch pointers cannot be captured, so the pinch spec stubs
    `setPointerCapture`.
  - Timings are checked in Chromium only.
  - WebKit answers `forced-colors: active` and forces no color, so a contrast theme's
    colors are read in Chromium and Firefox.
  - On macOS every engine opens a select's own list on an arrow key, which the page does
    not see, so `collection.spec.ts`'s arrow-key specs run on Linux and Windows only.
- A spec that acts on code Clover loads as it goes waits for that code to take hold,
  never a fixed time or a single try: a busy machine loads it late. A finger's drag on a
  floating pane (`dragToClose.ts`) presses again until a move is taken, its default
  prevented (`split-layouts.spec.ts`), and a drag on past a pane's narrowest
  (`shutting.ts`) moves again until the pane slides (`slidesAt`, `split.spec.ts`), as the
  pane holds at its narrowest until a move after the code has come. Both missed it now
  and then under load until 2026-12-10.
- `specs/transport.spec.ts` (Chromium only) checks the transport's reflow at 320px and in
  a Body of 640 × 360, 320 × 256 and 320 × 180: the end controls stay together, and the
  menus, the frames menu, the information box and the captions stay in the Body. It
  also checks the on-state mark and the sliders in forced colors, and the tracks a real
  video adds.
- `specs/hotspots.spec.ts` serves its own Manifest of hotspots: nested, under the
  cluster's second control, near the edges. A dismissed popover only fades, so check it
  with the spec's `seen()`, not `toBeHidden()`.
- `specs/numbers.spec.ts` checks the annotations' numbers (`&numbers=1`) over Manifests of
  its own: no two overlap and none covers its annotation, however far the view is zoomed,
  and what joined ones do by pointer, touch and keyboard. In Document, wait for the page's
  Canvas to say `data-status="ready"` before pressing a control over it.
- `specs/language.spec.ts` runs a French browser (`locale: "fr-FR"`) on the harness's
  English page, Chromium only, and reads names from Chromium's own accessibility tree
  (CDP `Accessibility.getFullAXTree`). Clover speaks the French visitor's French there
  and marks it, with or without `&lng=fr` (which chooses it), and offers the page's
  English beside it (Mat, 2026-11-05: the visitor's language first).
- `specs/pdf-engine.spec.ts` opens PDFs through `Pdf/engine.ts` in each browser, where PDF.js
  and its worker run: the unit tests have stand-ins for both. `specs/pdf.spec.ts` tries
  the view. A test that asks whether what is in view moved reads it from a
  `ResizeObserver` made in each frame (`watchPlace`), which hears after the view's own and
  before the paint: from a timer it saw places no frame had shown.
- `npm run check:pdf-floor -w @nulib/clover -- <folder>` (`e2e/pdf-floor.mjs`) checks a
  PDF's view, from the build, in the three current browsers, in each again without what
  the oldest ones lack (`-less`), and in the oldest Clover is built for: Chromium 99,
  Firefox 97 and WebKit 15.4, kept in the folder it is given. It checks each by its hash,
  says which it did not find, and never downloads one. They are years behind on security,
  and open its own pages and nothing else. Run it after a change to PDF.js, its build, the
  view or its words.
- In `specs/plain.spec.ts`, focus without the stylesheet is the browser's own ring, looked
  for around a view once its picture or its pages are in: looked for sooner, it was seen
  before they covered it. A view leaves that ring its room, `--clover-ring-room`: 6px
  where none of Clover's stylesheets is loaded, 0 by `styles/scale.css` where one is
  (N113). A custom property that only an inline style reads is spelled whole in the
  script, as that one is, or `base.css` leaves its definition out (`scriptReads`,
  `build/tiers.mjs`).
- `specs/kept-focus.spec.ts` takes focus from a view of one kind to another, and from one
  resource to the next, in a Body, in a Root with none and in a part by itself, in React and
  as elements, and tells at each turn that it is never on the page (N85). A view of a new
  kind joins its list.
- `specs/oldest-browsers.spec.ts` rewrites a page's stylesheets as the oldest browsers read
  them (`asTheOldest`: no container units or rules, `color-mix()` or `:dir()`), then looks
  for what must be there without them, as `without-has.spec.ts` does for `:has()`.
- `specs/print.spec.ts` serves its own IIIF (`node:http`) and sets no route: with one,
  Playwright's Chromium holds back every picture of a tab that `window.open("")` opened, and
  in Firefox and WebKit a page's routes never answer that tab. The view's `print()` is
  counted, never called: no test opens a print dialog, and Chromium makes no PDF of a page
  that has asked for one. The PDF is Chromium's (`Page.printToPDF`), read with Poppler's
  tools (`brew install poppler`; without them those tests fail).
- The Viewer's information panel starts closed on a phone (the `iphone` and `android`
  projects): call `openPanel(page, isMobile)` (`specs/fixtures.ts`) before choosing a
  tab or section.
- A phone's screen is dense (3× on the iPhone, 2.625× on the Pixel), so a spec that reads
  a screenshot's pixels takes it with `scale: "css"`, or its pixel counts mean less.
- Playwright's WebKit is the desktop engine, and `android` is desktop Chromium emulating
  a phone. iPhone-only behavior (full screen for a video alone, native HLS) is covered by
  unit tests, not by the `iphone` project; Chrome on Android's own (picture in picture,
  TalkBack) needs a device or the Android emulator.
- On a device or the iOS Simulator, Safari loads the harness at `localhost:4321` with a real
  Manifest URL in `&content=`. `&debug=1` adds a fixed readout of the video element, the
  controls and the pointer events that reached the page, because there is no console to
  read. The page mutes every `play()`. In the Simulator, drive the page with real touches
  (`touch_path`, `touch2_path`): the plain `tap` sends a click but no pointer events, so
  the controls never show.
- An open disclosure in the Canvas holds its controls on screen
  (`:has([aria-expanded="true"])`), except the panel toggle (`data-button="panel"`),
  whose panel sits beside the Canvas. Exclude any new toggle whose target is outside the
  Canvas in the same way.
- `src/ssr.test.tsx` runs in Vitest's node environment (`renderToString`).
  `setupTests.ts` skips its DOM stand-ins when there is no `window`. It also gives jsdom a
  desktop's `document.fullscreenEnabled`, which tests of iPhone behavior turn off, and
  sets `<html lang="en">` before each test, as a page declares its language. A test of
  another page language sets its own.

## Languages

- **One home** (Mat, 2026-10-29: "DRY all internationalization rules"): `src/i18n/` holds
  every rule for how Clover chooses a language and marks text with it, for Clover's
  strings and IIIF text alike. The root `AGENTS.md`'s i18n section says how the strings
  are looked up and translated, and how an element is marked; this is the map. Its
  modules split by what loads with what, as "What sharing does to chunks" asks: a rule
  only a part loaded on demand uses never goes in a module every page loads (2026-10-29:
  `languageProps` beside the translator's rules took a lone `Root` 65 B up, `autonym`
  beside `languageCode` every media element page 80 B).
  - `languages.ts`, which the translator and every IIIF value read up front: whose
    languages (`visitorLanguages`, the browser's; `pageLanguage`, the `<html lang>`;
    `readerLanguages`, the order IIIF text is read in: a chosen interface language, the
    visitor's, the interface's, the page's, the interface's given by the translator
    through `readInterfaceLanguagesFrom`, so a `Label` alone never loads the translator;
    Mat, 2026-11-05), what a tag says (`baseLanguage`, the one way to take `pt` from
    `pt-BR`; `scriptLanguage`, `zh-Hant` of `zh-TW`; `sameLanguage`), and which of a set to
    read (`closestLanguage`, IIIF's rule plus the script, held to `@iiif/helpers`' by
    `languages.test.ts`; `languageToRead`, it for a Root's `language` or else in
    `readerLanguages`' order; `startingLanguage`, the one every choice of language starts
    on, About's, the captions' and the Transcript's file, a painted `Choice`'s item: Mat,
    2026-11-05, "all language derived properties … lean to the end user's language",
    here rather than in `core/language-choice.ts`, which re-exports it, so the player and
    the Canvas take it without the IIIF value reader).
  - `direction.ts`, with the parts that draw text: `directionOf` and `languageProps`.
  - `config.ts`: Clover's interface language (its control labels, section titles and
    announcements): the languages configured, the visitor's default, the choices offered
    (`interfaceLanguages()`) and the one chosen (`chooseInterfaceLanguage`), its strings,
    their lookup chain, and `langWithin`, the `lang` text needs on a page in another
    language (it reads the interface language, so it is here).
  - `useCloverTranslation.ts` (`t`, `langOf`), `hostLanguage.ts` (`HostLanguageContext`),
    `useRootLanguage.ts` (a root's reading of the page's language),
    `useContainerName.tsx` (a container named in another language than the page's, and
    `useLandmarkName`, a landmark so named and then by its Root) and `rootName.tsx` (the
    name a page gives a Root, which its landmarks add to theirs).
  - `languageCode.ts` ("EN") and `autonym.ts` ("العربية"), what a language is called,
    only where a choice of languages is offered (the Transcript's files, the Captions
    menu, `ui/LanguageChoice.tsx`), each its own module, as the Captions menu needs only
    the code.
- **What reads IIIF applies them** beside what it reads, and loads with it: `localize`
  and `hrefLangOf` (`core/value.ts`), `bodyInLanguage` and `annotationName`
  (`core/annotation-name.ts`), `descriptionLanguages` (`core/language-choice.ts`), `useReadingLanguages` (`react/readingLanguages.ts`),
  `useInterfaceLanguages`, `useLanguageToggle` and `LanguageToggle` (About's
  language toggle, `components/Panel/LanguageToggle.tsx`), drawn by Clover's one
  construct for a choice of languages, `ui/LanguageChoice.tsx` (A and 文,
  `ui/LanguagesGlyph.tsx`, and the fold, `ui/LanguageMenu.tsx`, its own chunk),
  `languagesOf` (`components/Annotations/languages.ts`). Each chooses through
  `languageToRead`, never a language map made up to borrow `localize`'s choice.
- **Direction.** Text in a right-to-left language or script gets `dir="rtl"` beside its
  `lang` (`languageProps`, through `directionOf`: two patterns, a language's and a
  script's, the script's deciding), and nothing otherwise, so other text takes the
  page's. `Intl.Locale(tag).maximize()` would also find a script a region implies
  (`pa-PK`, `az-IR`), but it changes which text is marked; weighed and left for Mat
  (2026-10-29). The Map's popup marks its DOM by hand with the same helpers, until the
  Map's own DRY pass.

## Data and state

- **Every request to a server goes through `cloverFetch`** (`core/request.ts`), with the
  request's settings, and an answer that is an error has its body let go (`discardBody`)
  before anything throws or returns: unread, the browser holds the request open until it
  is collected, and over HTTP/1.1 a long error page keeps one of the six connections a
  page has to that server (found 2026-11-06 on a restricted Northwestern work, whose
  tiles all answer 403). A new fetch's error path does the same. The engines Clover
  loads ask through it too, where the page gives a `fetch` of its own (`request.fetch`;
  2026-12-10, so a page that answers Clover's requests itself answers these as well):
  hls.js for a stream's playlists, segments and keys, by a loader of Clover's
  (`Canvas/media/streamLoader.ts`, with hls.js's own time-outs and retries), and
  MapLibre for a basemap's style, tiles, sprites and glyphs and a source's data, its
  worker's requests too, by a protocol of the map's own (`Map/mapRequests.ts`). Each
  module loads only for such a page; without a `fetch`, each engine asks as it always
  did. A PDF is asked for through `cloverFetch` too, by PDF.js's own requests, in ranges
  where the server, or the page's `fetch`, answers them (`Pdf/file.ts`; 2026-12-24, and a
  page's `fetch` since 2026-12-30). Clover's DASH player (`Canvas/media/dash/player.ts`, 2026-12-19) is Clover's own
  code, so it asks through `cloverFetch` always, a page's `fetch` or not, with hls.js's
  time-outs and its rule for trying again. MapLibre's requests get the page's `fetch` alone, never the request's
  credentials or headers: a basemap's server is not the resource's. Every map is handed
  the request: one that follows a Root reads the Root's (`useRootMap`), and one given its
  places (`GivenMap`: the Canvas's map box, `Canvas/PlaceBox`, and a Map with a
  `navPlace` or `georeferences` of its own) takes it as a prop that is never optional,
  so nothing that shows a map can leave it out. The Canvas's map box did until
  2026-12-10 (Mat, where a page may load nothing itself: "the map inset seems to fail --
  as well as when expanded. however the map component itself seems fine"), and its
  georeferenced images and its places' pictures had gone without the request's settings
  since it was made.
- **What asks again, asks by a key, never by an object** (2026-12-24), as a page may write
  either in place, a new one at each render: `requestKey` (`core/request.ts`) is a
  request's `credentials` and `headers`, so another `fetch` alone asks for nothing again;
  `contentKey` (`core/load.ts`) is a string itself, else its `id`, its `@id` or all of it.
  Every part that loads its own (`Loaded…`, `StandaloneItems`) and the Root go by both.
- **A Presentation 4 resource is never upgraded, so its lists hold whatever it wrote.**
  Read a list of pages, annotations or bodies through `asArray` (`lib/asArray.ts`), and
  each of what it holds with `?.`: a `null` among them, or one thing where a list goes,
  must never throw on the way to a view (`components/Body/malformed.test.tsx`). What is a
  view (Canvas, Timeline, Scene) is told by `isContainer` (`core/painting.ts`), never by
  `type === "Canvas"` where any of the three will do.
- **What a server drew is what a part draws first in the browser**
  (`src/hydrate.test.tsx`; 2026-12-24): `useCloverSelector` gives a part being taken up
  the state its store began with, and `useLoaded` gives it no code yet, whatever has come
  since. A context round a part that may come late (the page's language, a Split's)
  changes only where there is something to change, and as a transition where it always
  will: React 18 throws away what it has yet to take up as a context above it changes.
- **One shape: Presentation 4.** `core/load.ts` fetches `iiifContent` once (with the
  request settings) and `core/presentation.ts` upgrades it through `@iiif/parser`, as
  its `upgradeToPresentation4()` does, in the steps that function takes
  (`core/upgrade.ts`, loaded with the upgrader; Mat, 2026-10-30, "the upgrader
  normalizes our paradigm"): `keepFragments`, then for Presentation 2 alone
  `convertPresentation2` (its reader of 2, 19.7 kB, loaded only for it, by
  `core/upgrade-2.ts`, which imports nothing of `upgrade.ts`), then
  `upgradePresentation3To4`. Splitting them took 5.1 kB gzip off every template's first
  view. The reader of 2 names a resource by its `profile` and `@context` before its
  `@type`, so it is given 2's context alone (`forReader`; #423). In `upgrade.ts` itself,
  the copy that work needs cost every page that upgrades more than its own chunk does
  (2026-11-12: the web components 138 B, the Viewer's entry 70 B). What the reader of 2
  leaves out or makes up is put right after the upgrade (`keepPresentation2`, held by
  `upgrade-2.test.ts`): `within` is `partOf`; every `related` is a `homepage`, in its
  order; the provider it makes up is kept only for a `logo`, which then shows alone,
  unlinked; and an AnnotationList's annotations take the Manifest their `on` is `within`,
  and their `chars` as a TextualBody's `value`, so a Manifest's own lists show (Mat,
  2026-12-09). An AnnotationList or a Layer given as the content is read by
  `annotationsOf2` (`annotations-content.ts`), each list as a page (`upgradePage`), and
  any list, given or fetched, is read as 2 in the Canvas `upgradePage` holds a page in
  (`readPresentation2`), so no first view carries any of it. `core/presentation.test.ts`
  holds the two to the same Presentation 4, and the
  caller's object unchanged, for every resource the repository holds;
  `build/upgrade-resources.mjs` fetches Mirador's fixtures and the Universal Viewer's
  examples (Mat: "we should be testing against real world presentation 2 resources too")
  for the same test (`CLOVER_UPGRADE_RESOURCES`): on 2026-10-30, 151 resources from many
  institutions, about 100 in Presentation 2, all alike. Run it after an `@iiif/parser`
  upgrade. Every part and `Canvas` read P4 only (`placeholderContainer`,
  `accompanyingContainer`, `Timeline` for sound, `motivation` arrays, `{ id, type }`
  targets). Never add a P2/P3 branch to a part; upgrade at the boundary instead.
  Raw JSON is told apart only there, by its types and contexts together (#423): a type
  IIIF defines (`type`, or Presentation 2's `@type`) decides, and `profile`, `protocol`
  or `@context` count only where the type says nothing. A list of contexts is ordinary
  JSON-LD, never a conflict: a Manifest may list the Image API's for its images'
  services, and an `info.json` an extension's. `core/contexts.test.ts` opens each such
  pairing; a new one goes there. Once upgraded, read `type` alone. `selectSequence` holds Canvases, Timelines and Scenes, each drawn by its own part
  (below, "Timeline and Scene"). Look one up by id with `selectCanvas(manifest, id)` (a
  map made once per Manifest), never a search of the sequence. The React hooks and the
  elements' API read the same selectors (`core/selectors.ts`), and `navigationOf`
  (`core/clover.ts`) builds `Navigation` for both (2026-10-27). Sound's body is `Audio`
  in Presentation 4 and `Sound` as the upgrader keeps Presentation 3's: test it with
  `isSound` (`core/annotations.ts`), never one name.
- `createClover()` (`core/clover.ts`) is one Root's state: a small store (`core/store.ts`)
  holding only `status`, `error`, `manifest`, `collection`, `canvasId` and `target`.
  Per-frame and per-tick values (viewport, media element) go through channels, never the
  store; a test asserts that 60 viewport events write nothing.
- Selectors (`core/selectors.ts`) are memoized on the Manifest object. Never mutate the
  Manifest: `core/pages.ts` embeds a referenced annotation page by copying only the path
  to it. A selector must return the same object for the same input (an empty result is a
  shared constant), or `useSyncExternalStore` loops.
- `target` is a pending deep link (content state, `start`, auto-advance). The connected
  Canvas applies it with `applyTarget` (`Canvas/fromManifest.ts`, as a standalone Canvas
  does) and consumes it: a region once the Canvas is laid out (`fitCanvasRect` returns
  false until then), a time once its media element is made. A PDF's own view consumes one
  that names its Canvas, once it is at the page ("A PDF on a Canvas"). The view it opened keeps its
  placeholder away afterwards. The region stays whole (2026-12-23): the renderer frames it
  again as the view changes size (`fitBounds`' `stays`, `framed`), a phone turned or full
  screen, until the view is moved in any way; before, it kept its scale and its middle,
  and cropped it. All of a Canvas shown alone is `home`, so Reset has nothing to do.
- Content state is decoded by Clover (`core/content-state.ts`), not `@iiif/helpers`
  (14 kB). `groupViews` must match `@iiif/helpers`' `getManifestSequence`;
  `core/sequence.parity.test.ts` checks that with a Vault used only in the test (the
  Vault normalizes in place, so it gets its own copy).
- Parts take `as`, `className` and rest props, render nothing when they have nothing to
  show, and throw a message naming themselves outside a `Root`.
- **Heading levels.** Every part or template that renders a heading takes
  `headingLevel?: number` and never hard-codes `h2` or `h3` (WCAG 1.3.1). It hands
  `level + 1` to the parts inside it: the Panel, Download, the Lightbox, About, and the
  Annotations' Markdown. When a layout drops its title, as `Default` does with
  `header={false}`, it hands its own level to whatever takes the title's place, not the
  level below. Never cap a level at 6, and never write `h${level}`: take the element from
  `ui/heading.ts` (Mat, 2026-10-21). To h6 it is the heading; past 6 it is no heading,
  since JAWS, and TalkBack with Chrome, read an `aria-level` past 6 as 2, and the title
  names the group it heads: `titleTag` where that group is already named by it (a
  section `aria-labelledby` it, Sections' panels), `titled` where it is not (About's and
  Collection's sections, a template's Root, `Clover.titled` publicly). Markdown's
  headings past 6 name the group of what follows them (`core/markdown.ts`), through
  the sanitizer's rules for them (`core/sanitize.ts`). Style a title by its class,
  never its tag.
- **Live regions stay mounted** and change only their words (WCAG 4.1.3). `Status`
  keeps its `role="status"` `<p>` for its whole life, empty and visually hidden once
  ready, with the `role="alert"` box beside it on failure. Search's status is visually
  hidden while empty, never `display: none`. Many screen readers do not announce a
  region inserted with its message already inside it. So too the note over a view that
  can't be loaded (`ui/BodyUnloadable.tsx`, a picture's, a recording's and a PDF's; N101,
  2026-12-23): its status is there from the view's first render, empty, out of sight and
  never `display: none`, and the note's words come into it. What else the note offers, a
  PDF's Open, is its `children`, beside the region and never in it.
- `Body` imports the connected Canvas (`Canvas/Connected.tsx`) directly. `Canvas`
  loads it lazily, so a standalone Canvas does not carry it. A Timeline or Scene view
  `Body` hands to its part's connected module (`Timeline/Connected.tsx`,
  `Scene/Connected.tsx`), each loaded by `useLoaded`, never `React.lazy`, the Body showing
  its loading mark meanwhile ("Focus goes on as what shows changes"): routing them
  costs a template 0.2–0.3 kB, the least two lazy references and a type check take
  (measured 2026-10-23; a static Timeline route measured 29 B more). A host's renderer
  (`renderers`) still goes first.
- **The loading mark** (`ui/Loading.tsx`) makes one pass (Mat, 2026-11-06: "it should
  move once ... get close to the end ... continue moving slower and then finish", "once
  done zip it across"): 61.8% of the way, then 61.8% of what is left, each step a golden
  ratio slower (`clover-loading-pass`, `Loading.css`). The marks of one Body share one
  pass (`ui/loadingPass.ts`): each is given how long it has run
  (`--clover-loading-elapsed`, taken off its delay), and the last to go is left in its
  place a moment (`HANDOVER`) for a mark that takes over, then runs to the end and fades;
  a Body drawn afresh (a Viewer remounting for another resource) takes over a pass whose
  Body has left the page. Its exit is a copy of the mark, so `{busy && <Loading />}` and
  Suspense fallbacks need nothing of their own. Where less motion is asked for, the pass
  is half the pace and only fades.
- **Measuring size.** `build/sizes.mjs` and `bundle.test.mjs` build a consumer's app as
  Vite builds one for production (`build/consumer-bundle.mjs`), never with esbuild ("Build
  and test"): what a page imports, up front (`initialGzip`), and to its first view the
  lazy chunks that view loads (`draws`, found by the modules they hold, as Rollup gives
  some lazy chunks no facade).
- **Annotations.** `core/annotation-sets.ts` reads the Manifest's non-painting pages
  (and `addedSets`, from `core/annotation-collection.ts`, which the core imports on demand,
  only for a Root given `annotations`: keep it out of `clover.ts`'s static imports) into
  sets of entries, memoized on the Manifest. A painted image's own annotations (Cookbook 0326)
  are `core/image-layers.ts`'s, imported likewise, only for a Manifest whose images
  carry some (`paintsLayers`), and held among `addedSets` (`layerSets` in `clover.ts`),
  their sets still `source: "manifest"`. The store holds `annotationId`, `asked` (that
  annotation while the view is still to go to it, "A pick is gone to once", below),
  `hiddenSets` and `addedSets`; hover is
  the `highlight` channel. Selection is controlled on the Canvas (`selectedAnnotation`),
  which frames a new id once its hotspot is placed. Presentation 4 groups several bodies
  in `Independents`/`Composite`/`List`; read bodies through `bodiesOf()`. What a
  container paints is read one way (2026-10-27): the rules in `core/painting.ts`
  (`GROUPS`, `bodiesOf`, `isPainting`) and the walk in `core/painted-bodies.ts`
  (`paintedBodies`: groups, a `Choice`'s first, a `SpecificResource`'s source), apart so
  a Canvas alone defers the walk with its thumbnail. The walk keeps the `region` of an
  image a painting shows (2026-12-05: a `SpecificResource`'s `ImageApiSelector`'s, read by
  `imageApiSelector` as the Canvas's `resolveBody` reads it, else the image's own), and
  a thumbnail or a still asks for that region (`paintedSource`, `core/thumbnail.ts`), so
  a Canvas that paints part of an image (Cookbook 0299) is pictured by that part, never
  the whole image; where the server cannot cut it, the whole image at a size it lists
  (`orWhole`). Where a Canvas sets several images on it, or one on part of it (`#xywh`:
  Cookbook 0036, a manuscript's fragments on one page), `paintedSources`
  (`core/painted-sources.ts`, public, apart from `thumbnail.ts` so a strip never carries
  it) gives every image with its `place`, in shares of the Canvas, and Document's stills
  lay each there (below). A thumbnail is still the first painting alone, shown as all of
  its Canvas (Items, the `Thumbnail` part, a map's place picture, Document's step
  previews): laying those too is Mat's call. One `asArray`, `lib/asArray.ts`.
  `isPainting` reads `painting` in any case (Mat, 2026-11-12: "lowercase the motivation
  as a workaround"), for a resource that writes `Painting` (#423); every other motivation
  is read as IIIF writes it.
  - The `Panel` lists every annotation (Mat, 2026-10-19), as `Annotations` does by
    default (`scope="all"`, since 2026-10-21: handled at the part, so one placed alone
    lists what the panel would, and no template passes it): `AnnotationSheets`, by sheet,
    the Canvas each is on (`sheetsOf`), in sequence order, whatever page each was
    published on and whatever it is for (Mat, 2026-11-16: "don't organize by motivation.
    always just organize by sheet"; by layer, the pages sharing a label, from 2026-10-19),
    so no page's label heads them in the list: one toggle at its head hides all it lists.
    The Canvas's annotations menu lists the view's the same way (Mat, 2026-11-19, #440;
    a page at a time under its label until then): by the Canvas each is on, named where
    the view shows several, its georeferenced images first, one toggle at its head, each
    entry the section's own (`ui/AnnotationEntry.tsx`: `EntryContent`, its time, its
    region's picture, `EntryPicture`, its square holding its room until it arrives, and
    its words, the section's in full by `EntryBodies` and the menu's as plain text by
    `EntryWords`, a radio's `label` holding only phrasing content), each a memoized row.
    The section's entries are radios too ("Radios that lead somewhere", below): an `li`
    holding its radio and, beside it, outside its name, its words in full with their
    links, the radio named by `annotationName` cut to 120 characters, after its time on a
    recording's (`useContainerName`, so a name in another language than the page's is a
    hidden element's), one `name` for the whole list, so the arrow keys go on past a
    Canvas; a press anywhere on the entry but a link picks it.
    A georeferenced image, and an annotation whose body is a place (Cookbook 0139), whose
    box opens over the Canvas as it is picked, a popup that would close the menu with focus
    in it, are picked on a press, Enter or Space alone, the menu closed first, focus on its
    control (WCAG 2.4.3), an arrow key's move only moving to them (3.2.2).
    Every annotation's picture loads through one lazy module, `ui/AnnotationPicture.tsx`,
    never `ui/EntryThumbnail`: the menu loads without a recording's transport, and an
    import of that module from it split it out of the transport's chunk, 0.3 kB more on a
    Timeline's first view (2026-11-19). Later (Mat,
    the same day): "in future we may want to better organize by motivation"; until then,
    nothing in the list sorts or names them by motivation or by page. `scope="view"` is
    the same, the view's Canvases alone. A page's label is its own, else its
    AnnotationCollection's (`pageLabel`; Cookbook 0309, Mat, 2026-10-29: "treat them like
    collections to a degree"), read from the Manifest's reference too (`embedPage` keeps
    what the reference says that the page does not), for the Canvas's menu and the
    Collection's name. As a rule, a page's label is shown as the resource gives it, and
    Clover never assigns one (Mat, 2026-11-19: "rendering label as it comes from manifest
    is allowed. just don't assign it from codebase. treat annotation page labels as they
    come as a rule"); nor do Clover's own words, in code, docs or the interface, call
    annotations notes (the same day: "they are textual annotations targeting the
    canvas"). `selectAnnotationCollection` gives
    the first such Collection, its pages and its entries; `Items of="annotations"` (its own
    chunk, `AnnotationItems.tsx`) lists and steps them, and the Default header names it
    under the title with a pager, as a Collection's members, picking the first as the
    Manifest opens on its Canvas. Pages load as the reader reaches them, never all at once
    (Mat, 2026-10-29: "we don't want to load all"; `usePagesReached`, shared with
    `Annotations`' `scope="all"`): in order up to the view's (or the picked one's), the
    next as a step passes the last loaded or a list's end (`ui/ListEnd.tsx`) comes into
    view. Try it on the `annotation-collection` mock (569 lines on 28 pages). An AnnotationPage (or AnnotationCollection) given as the content, James Turner's
    tags across Manifests, is walked the same way (Mat, 2026-10-29: "let's handle a
    annotation page this way as well"), its sets marked `content` as they load
    (`annotations-content.ts`) and taken first; its annotations are in hand, so only a
    Manifest's Collection loads lazily, and a list reads the other Manifests it names for
    their pictures and titles. What a host adds (`annotations`), then what a link opens,
    is listed and numbered before the Manifest's own sets, its images' last (`addedFirst`,
    `core/annotation-sets.ts`; 2026-12-31: a person's annotations, opened by the address
    an export gives them, or on the page it writes, came after every tag the work's own
    record has). A Canvas or a Timeline alone goes by the same rule (`annotationsOf`,
    `LoadedCanvas.tsx`), but that it asks only whether its own Canvas holds them: a page
    of nothing but the Manifest's own, on two of its Canvases, comes first there. Only
    their stacking is as it was: on the same region they lie over the Manifest's (`added`,
    `CanvasAnnotation`). A page the Manifest holds already stays the Manifest's, and is
    not listed again. A link to one annotation of the Manifest's own stays after them all,
    as it was, so that it moves none of their numbers, and is a set still, so that it
    shows where the others start hidden (`hiddenByDefault`).
    A Manifest of one Canvas gets no Canvas labels or `aria-current` (`grouped`), which
    would only repeat the item and push an annotation's headings a level deeper.
    The Canvases in view are `aria-current`, and told by their label's weight, bold where
    the rest are regular (Mat, 2026-12-22: "don't do a vertical line. make more subtle",
    of the accent's edge they had until then); on a move the list scrolls their group to
    its start, and a picked entry to nearest, within its own scroller (`scrollerOf`,
    never the page), skipped while the pointer is over it or focus in it.
  - Each entry shows its region (`regionSource` in `core/region.ts`, Mat 2026-10-19, as
    3.x drew one). It is its own module, apart from `core/thumbnail.ts`, which every page
    loads for its strip: in there, its import of `parseAnnotationTarget` put about
    0.23 kB on every template's first load. The painted image's service cuts it once its `info.json` is
    read (`resolveThumbnail`), at 52 (twice the `l` square it is shown at) and never more
    than the region has. A service that cannot cut (level 0, as mapsnap's Sanborn sheets'
    is) has it cut here from the whole image (Mat, 2026-11-16: "Those and regions"; none
    from 2026-10-19, to spare the download): `ui/AnnotationPicture.tsx`, lazy, which
    draws every annotation's picture since #440, takes the smallest size the server lists that gives the region
    52 on its shorter side, else the largest, and places it in the square as `cover`
    fills it with a server's cut (`data-cut`, in shares of the square, its clipping inline so it never spills on a page without the stylesheet, and so in no sheet: in core it put 3 to 13 bytes on six budgets). A service-less
    image still gets none. One on the whole Canvas is pictured by all of it, at a size the
    server lists (Mat, the same day: "they do relate to a targeted canvas and or region");
    a point or a stretch of a recording's time, none. Intersect the region with the
    painted image's bounds; never clamp its corner.
  - It needs every Canvas's pages, so it calls `clover.holdAllAnnotationPages()`, which
    returns its release. Do not call `setAnnotationPages("all")` from a part: the Root's
    own effect resets the scope after a child's effect runs.
  - The Canvas's annotations menu, its hotspots and the panel share `annotationId` and
    `hiddenSets` through the store, as the captions' language goes through
    `clover.captions`: nothing of the choice is local to any of them.
  - Hiding a set hides only what the Canvas draws (Mat, 2026-10-20). `Connected` hands
    the Canvas every set's annotations with `pageId`, and the store's `hiddenSets` as
    `hiddenPages`; `CanvasView` filters what it draws and keeps the menu's list whole,
    each page's label before its `HideToggle` (`ui/HideToggle.tsx`: an eye, a checkbox checked
    while hidden, its Tip "Hide", its name "Hide" and the page's label through
    `aria-labelledby`), as the panel's set headers have it. A menu group with a legend is
    named by `aria-labelledby` on its label alone: from its legend's content its name
    would take in the toggle's. A pick of a hidden page's annotation frames it or goes to
    it, and shows its page again (Mat, 2026-10-26: the store's `selectAnnotation`, and a
    standalone Canvas's own `selectAnnotation` for its own pages). The eye is at the
    header's end, after the label and any languages, in the DOM too, so focus follows
    what is seen ("place hide annotation button on right side"); pointed at or focused,
    every entry of its set takes the rows' hover fill (`Annotations.css`, the list's sets
    and the menu's fieldsets both `.clover-annotations-set`). `ControlMenu` focuses a
    checked radio on opening, never the checked eye.
- **Radios that lead somewhere** (Mat, 2026-12-02: "the annotations popover in the canvas
  uses a radio box for navigating annotations. this is the way the annotations component
  should function in general whenever annotations are rendered. likewise, chapters would
  function the same way, except chapters can be nested, so they would need to respect
  this"; then, the same day, "Yes, both", to Search's results and a Transcript's cues,
  and "search results should be handled as radios as well", of the results on the
  Canvas, each a button he could only "work through" a Tab at a time).
  What a list leads to is a native radio, wherever Clover lists it, and on the picture
  too: an annotation and a georeferenced image, in `Annotations`, in the Canvas's
  annotations menu and as its hotspot on the Canvas; a chapter, in Contents and the
  chapters menu; a search's result, in Search and on the Canvas; a cue, in a
  Transcript. One `name` to a list, so it is one tab stop, the arrow keys move through
  it, and assistive technology reads the group, the one checked and its place among them.
  The radio is out of sight (`Rows.css`, one rule for the lists'; `ChaptersMenu.css` for
  the chapters menu's, which loads with a recording), lying over its whole row, its
  focus ring its own outline inside the row's edge ("The radio lies over its row",
  below); with `base.css` alone it is the browser's, in sight (`drawnByTheLook`,
  `build/tiers.mjs`).
  - **`ui/radioPick.ts` is the one place that tells a move from a pick,** and it takes
    the keys from the browser to do it. An arrow key (`preventDefault`) puts focus on the
    next radio of the group, or the one before: those of its `name`, none `disabled`,
    Left and Right by the line's direction, stopping at either end. A key pressed with
    Alt, Control or Command is the browser's, left alone as a button left it (Alt and
    Left goes back a page). `onMove` runs as
    focus lands there (a flag set around that one `focus()`, read by the radio's
    `onFocus`), so focus that comes by Tab or a press moves nothing. Space and Enter are
    taken too and sent as `radio.click()`, once for a key held, Space's own click as the
    key is let go taken with it. So a click is a pick, always, and only a pick: a press,
    Space or Enter, the one checked too, and an activation by assistive technology. Left
    to the browser, an arrow key checks the radio it reaches and says so with a click,
    which all that listens around a list took for a choice (Document closes its aside
    over the page on a click in it, and opens its viewer on a cue's); Chromium sends no
    click for Space on a radio checked already (seen 2026-12-02), which is where a move
    leaves it; no browser sends one for Enter; and WebKit stops at the last radio where
    Chromium and Firefox go around to the first. Spread it on the `input`, with the
    host's `checked` (the one the view is on, never what a key last reached), which it
    gives back as the prop and as `data-checked`: after every click it puts the group's
    check back as the host last drew it, since the browser has checked the radio pressed.
    React does that for a radio whose `checked` it is given; Preact, which draws the
    elements, only as it draws one again, so a pick that changes nothing (a Contents
    entry picked twice, a georeferenced image's, which opens a map) left the browser's
    check where none was meant (`web-components/elements/radios.test.tsx`). What a host
    does as focus comes and goes (a highlight, a long list's next chunk) goes on the row
    around the radio, which hears both, never on the `input` after the spread, where it
    would replace `radioPick`'s own; the highlight is `pointedAt`'s, from the same
    module ("What a row leads to is pointed at", below). Never write the keys by hand in a list again, as
    four copies had come apart (one played a recording on an arrow key, one did nothing
    on Space).
  - **Tab leaves a list from whichever radio has the focus,** on or back (`leaveGroup`, in
    the same module; 2026-12-22): for that one key the group's others are no tab stops
    (`tabindex="-1"`), given back as the focus goes. A browser's own Tab does so only
    while nothing has changed under the focus. In Chromium, checking another radio of the
    group (a cue, as its recording plays on), or writing the focused one's `name`, as
    React 19 does each time it draws one, has the next Tab go to another of them; where
    each it reaches is drawn again in turn, as an annotation is, a list with none checked
    had a stop at every entry. Firefox's Shift+Tab goes to the first of such a list. So
    never give one of these radios a `tabindex`: the key would take it away. A new list
    gets this with `radioPick`, and `leavesAtOnce` (`e2e/specs/fixtures.ts`) presses the
    key in it.
  - **A move goes there; a pick does the rest** (WCAG 3.2.2). `onMove`: the annotation
    framed or its time gone to, the Canvas changed, the chapter's or the cue's start
    sought, with no `play` and no `autoplay`; over a recording's still, a chapter only
    marked. `onPick`: the same, played from there, and a menu that closes on a choice
    closed (chapters), focus back on its control. A search's result has nothing more to
    pick: both go to it, and the pick's click is what a template hears. What opens a
    popup (a georeferenced image's map, a place's box) has no `onMove`: an arrow key only
    moves to it, its radio says "Find on the map" as its description
    (`aria-describedby`) before it is chosen, and it is checked only where it stays in
    sight (the section, while the map shows it; never the menu, which closes).
  - **What listens around a list hears picks alone.** Document's aside notes a click in
    it as a choice made there (`choseInAside`), which puts away the aside over the page
    and the map over the pages as the full viewer opens; a move sends none, so the full
    viewer opens on what a key reaches (the store's `found`) and the aside stays for the
    next key (`e2e/specs/document.spec.ts`). A new listener for choices in a list takes
    the click, never `change`, `focus` or a key of its own.
  - **One checked at a time.** A list's radios share a `name`, so only one can be
    checked: in `Annotations`, the annotation of the list picked, else the georeferenced
    image the map shows (`pickedHere`: a search's result or a Range's region picked is no
    entry of the list, and leaves the image checked); in Search, the result the Canvas is
    on, across its Canvases' groups; in a Transcript, the cue playing, so the check moves
    as the recording plays and focus stays where it is. `data-selected` goes with it, so
    what is seen is what is read.
  - **Nested entries** (Contents): every entry a radio of the one group, in nested lists;
    the entries under an entry in a `div role="group"` named by that entry
    (`aria-labelledby` its label), so their place under it is said as the keys move in;
    those of a closed entry `hidden` and their radios `disabled`, which `radioPick`
    passes over. The entry's toggle stays a button of its own after it ("The panel's
    disclosures", above). The current entry may be another than the one a key reached
    (the deepest that covers the view): focus stays, and the check goes where the view
    is.
  - **Never check a radio that can take no focus.** Tab passes over a group whose
    checked radio is `disabled` or out of sight (WebKit, seen 2026-12-02: the others of
    the group are no stop while one is checked), which puts the whole group out of the
    keyboard's reach (WCAG 2.1.1). So while the current Contents entry is in an entry
    the reader closed, the closed entry in sight that holds it is the one checked (its
    row `data-trail`; the current entry's row keeps `data-selected` for when it shows
    again), and a hotspot that follows a recording is not checked while it is away from
    its moment. With none checked a group is still within reach, at its first radio,
    but Firefox then stops on that one on the way out too: keep one checked, in sight,
    wherever something can stand for the one that is not.
  - **A row that is a grid has a column for its radio** (a cue's label, and a Contents
    entry on a recording's time or with its picture): three columns,
    `auto auto minmax(0, 1fr)`. With base.css alone, where the radio is the browser's
    and in sight (`drawnByTheLook`), it stands in the first, before the time,
    `align-self: start` so it keeps its own height. Out of sight it is no grid item
    (`Rows.css` places it absolutely), so the time takes the first and a column holds
    nothing, nothing wide. The time is `s` from the words by its own margin, never a
    `column-gap`, which would stand beside the empty column too. A cue's words are
    placed in the last column (`grid-column: 3`): its label is a `subgrid`, whose own
    inset is counted only on what stands in its first and last columns, and left to
    fall in the second they ran `s` past it, to the row's edge (measured 2026-12-02).
    A Contents entry is its own grid, so its label falls where it may. Without the
    radio's column the radio took the time's, and the time went past the panel's edge;
    `e2e/specs/tiers.spec.ts` holds both rows. A row that is a flex line or a block (an
    annotation's, a result's, a plain Contents entry) takes its radio in the line.
  - **The radio lies over its row** (review of 2026-12-02; `Rows.css`). Out of sight, it
    is placed over the whole of its row, the row `position: relative`: `inset: 0`, its
    start `3px` out, over the row's own edge there, `appearance: none`, nothing of it
    painted and no press taken (`pointer-events: none`). Two things come of it. Focus is
    the row's whole box, where it was a 13px radio in the row's corner, which is all a
    browser brought into sight. And the focus ring is the radio's own `outline` on
    `:focus-visible`, the accent's, 2px, inside the row's edge as the panel's
    disclosures have theirs (`ui/Chevron.css`). Drawn on the row through
    `:has(> input:focus-visible)`, it showed in no browser without `:has()` (Firefox
    before 121 and Chromium before 105, both among `build/browsers.mjs`'s; WCAG 2.4.7);
    and outside the row's edge it is clipped where a row is painted only near view
    (`content-visibility`: a search's result). What such a box holds is cut at its
    padding's edge, inside its own border, so an annotation's entry, which is the box
    itself, cut its ring off at its start edge: it is painted whole while the focus is in
    it (`:focus-within`, `Annotations.css`; N72, 2026-12-22). A style cannot say so, as
    the outline is there either way: `focus.spec.ts` reads each side from the picture.
  - **Focus never needs `:has()`** (N59, cleared 2026-12-02). Every control that hides
    its native input lets the input lie over it, as a row's radio does, and draw the ring
    itself: the rows, the chapters menu's rows and a recording's captions menu's options
    (2px inside), the languages menu's options, the language codes and an annotation
    page's eye (2px outside, round with them). The state a row or a code shows by its
    look (the one chosen, playing or showing) is `data-selected` on its label, never
    `:has(input:checked)`; a fill or tint shown on focus may still take `:has()`, as the
    ring is there without it. Where an input comes before what shows for its focus, a
    sibling selector finds it: a label's popover (`label:not([data-tip-hidden]) >
input:focus-visible ~ .clover-tip`, `ui/Tip.css`) and a player's copy of the
    viewport's ring (`Player.css`). The map's ring, on the box around MapLibre's canvas,
    has one band on the canvas itself where `:has()` is not read (`@supports not
selector(:has(*))`, `Map.css`), as the field's pill has its query's own ring
    (`FieldPill.css`). And a ring is taken away only where what stands in for it shows
    (N70, 2026-12-22): among Document's pages the accent's ring round the page's pictures
    takes `:has()`, so the Canvas's own goes only inside `@supports selector(:has(*))`
    (`Document.css`); and an item of a page's own (`renderItem`), with no pictures to
    ring, is found by its Items' `data-own`, never by what it lacks (`Items.css`). Each
    rule that hides such an input keeps `opacity: 0` and its offsets in one rule, so
    `base.css` leaves all of it out and the browser's control stays in sight there
    (`drawnByTheLook`): an offset in a rule of its own came into `base.css` and stretched
    the browser's radio across its row. `e2e/specs/without-has.spec.ts`
    reads the page's stylesheets as such a browser does (`asIfNoHas`: a rule needing
    `:has()` dropped, but for an argument of a forgiving `:is()` or `:where()`, and
    `@supports not selector(:has(*))` applied), then takes each control's focus by Tab;
    a new control that hides its input is checked there.
  - **Nor does a rule that places, hides or stacks something** (N86, 2026-12-23; WCAG 2.4.3,
    2.4.7, 2.4.11, 2.5.8): Chrome 99 to 104 and Firefox 97 to 120, both Clover's, drop it, and
    controls lay over one another and over words. The part says what it holds as an attribute,
    which serves every browser alike: a Canvas its corners (`data-corner-start`,
    `data-corner-end`), its marks (`data-marks`) and a map in it (`data-map-in`), an element
    beside a Tip `data-clover-tip`. `:has()` is for what is only plainer without it. Where the
    state is the browser's own (hover, focus), an `@supports not selector(:has(*))` rule stands
    in. `without-has.spec.ts` tries whole pages so too, and its `stops()` says which Tab stop
    something else covers.
  - **Such an attribute on an element focus may go to in the same change is never taken away
    and said again**: hidden for that moment, the element refuses the focus
    (`Map/useMapHost.ts`).
  - **On an element that may be a page's own** (a `<clover-tip>`'s control), an attribute
    Clover sets is named `data-clover-…`: `data-tip` is other tooltip libraries', whose
    controls Clover would have styled, and taken it off them.
  - **A view's ring lies over what it shows** (N70, 2026-12-22; WCAG 2.4.7, 1.4.11). It is
    on an `::after` over the picture, as inset shadows; and in forced colors, where no
    shadow is drawn and a picture keeps its colors, as an outline over a border on that
    same `::after` (`CanvasText` outside `Canvas`, so one shows on any picture). An outline
    on the view itself is painted under whatever is positioned in it: the Canvas's went
    under its picture. A computed style said it was there, so `e2e/specs/focus.spec.ts`
    reads the pixels (`edge.ts`), and `src/styles/rings.test.ts` holds each such ring in
    the stylesheets to it.
  - **A row comes to rest whole in sight** (WCAG 2.4.11; Search's results, a
    Transcript's cues, a Canvas's menu). A browser brings what takes focus only so far,
    each in its own way: Firefox moves nothing for a row in sight in part, so a row's
    edge stayed past its box's; WebKit moves the page only as far as the radio, lying over
    the row, needs, so a row its box then brought in rested under the window's foot where
    the box ran past it (seen 2026-12-12, the harness's Viewer taller than the window). So
    the list's `onFocus` is `keepRowClear` (`ui/bringIntoView.ts`): for the keyboard's
    focus, the row's own `scrollIntoView` (`nearest`), which moves every box that scrolls
    it and the page, as focus itself does, each as far from its edges as its scroll
    padding keeps it (an open section's `keepFocusClear` does the same for whatever takes
    focus in it).
    The keyboard's focus is a list's keys in use (`usingKeys`, `ui/radioPick.ts`), as
    Safari before 18.4 shows no focus an arrow key moved where a press brought it first,
    or focus that shows (Tab's); a press moves nothing under the pointer. It looks again each
    frame for ten (`SETTLING`), while the row holds the focus: a row painted only near
    view (`content-visibility`) takes its own height once it is there, in place of the
    one kept for it, which moves the rows after it, and WebKit under load takes some
    frames to (the row in focus left 14px past the window's foot, seen 2026-12-02 and
    again 2026-12-12, a row above it growing 50ms on). Clover's own scrolls
    (`bringIntoView`, a current cue or a picked entry) never move the page. A new list of
    rows takes `keepRowClear`. So does a menu over the Canvas, which scrolls where it is
    longer than its room (N75, 2026-12-22; `ControlMenu`, for every menu it makes). Its
    rows may be radios that choose, a Choice's images say, whose arrow keys are not among
    a list's keys in use, and whose focus Safari before 18.4 may not show, so the menu
    says itself whether a key brought it (`byKey`: no press since the last one). The
    captions menu (`TransportMenu`) has the least of this, its radio's own
    `scrollIntoView`, as the rest of it put a Timeline's first load over its budgets.
    `e2e/specs/radios.spec.ts` walks Search's results in tabs, in an accordion and on a
    page that scrolls (the harness's `?scene=search`), a Transcript's cues, and four of a
    Canvas's menus at two heights, down and back up, asking at each what lies over the row
    in focus.
  - **What a row leads to is pointed at while the row is** (Mat, 2026-12-02: "keyboard
    focusing on annotation should be treated like a hover. where it highlights annotation
    in canvas and draws the popover"). Under the pointer or holding the keyboard's focus,
    a row says so to the Root (`highlight`; Contents, `chapter`), and the Canvas marks
    the annotation and shows its popover, picked or not ("Letting go of a pick", below),
    a map outlines the image, the seek bar marks the chapter. `pointedAt(held, say)`
    (`ui/radioPick.ts`) is what a row spreads for it, the four handlers written once:
    - While a list's keys are in use, only a pointer that moves points (`pointerCame`,
      which a hotspot's and a menu entry's `onMouseEnter` ask too). A list an arrow key
      scrolls, or a Canvas framing what the key reached, brings one row or hotspot after
      another under a pointer at rest, and each says the pointer has entered it (WebKit
      sent an entry `mouseover`, then a `mousemove`, where the pointer rested, as its
      section opened under it, seen 2026-12-02): taken at their word, they took the
      highlight from the entry in focus. The keys are in use from a key on one of these
      radios, or focus that shows coming to one (Tab's), until the pointer moves. Not by
      `:focus-visible` on what holds the focus: Safari before 18.4 shows none a script
      moved, as an arrow key's is, where a press brought the one before it. The pointer has
      moved when it is somewhere other than where it was last known to be, told from its
      own `mousemove`s (one listener on the document, from the first key) and from what
      it enters; where that is not yet known, what it enters has only come under it. A
      pointer that moves within a row it had come to lie on points at it (the row's
      `onMouseMove`). With no key in use, the pointer is taken at its word, as ever.
    - A row lets go only of what it holds (`held`, its own `data-highlighted`): one the
      pointer or focus leaves does not put away another's. The Canvas keeps to the same
      (`AnnotationState.tsx`'s `activateAnnotation`): where a host holds the highlight
      (`highlightedAnnotation`, a Root's), a hotspot or a menu entry let go tells of it
      (`onAnnotationActive(null)`) only while the highlight is the one it set. In the
      annotations' own code, which loads with them, never the connector's, which is in
      every first view.
    - On the Canvas the Root's highlight comes first, then its own hover, then the pick
      (`AnnotationState.tsx`'s `active`). A hotspot under the pointer says so to the
      Root too, so the two differ only once a list has taken the highlight since, with
      the pointer still at rest on the picture; hover first, the entry in focus never
      showed there.

    A browser driven by a test has no pointer at rest, so `ui/radioPick.test.tsx` and
    `Annotations/Annotations.test.tsx` hold these; `radios.spec.ts` holds that the
    highlight goes with the keys, and that the pointer still points once it moves. It
    moves the pointer as a hand does (`pointAt`: `mouse.move` in steps): a jump says
    only where the pointer is. The unit tests move it between tests (`setupTests.ts`),
    so the keys one test used are not in use in the next.

  - **A long list drawn a chunk at a time** (Search's results, a Transcript's cues):
    focus reaching its last few draws the next chunk (the row's `onFocus`), so the arrow
    keys never run out before the list does.
  - **Tested by the keys themselves.** A unit test fires the arrow key on the radio
    before the one it wants (`arrowTo`, `ui/testing/radios.ts`), then Space, Enter or a
    click; `ui/radioPick.test.tsx` holds the helper, and `e2e/specs/radios.spec.ts` each
    list in Chromium, WebKit and Firefox, where the keys are a browser's.
  - **On the picture** (`Canvas/Annotations.tsx`; N27, settled so). Each hotspot is a
    `label.clover-canvas-annotation`, the box pinned to its region, holding its radio,
    its marker or shape and its popover; one to a page on the web is an `<a>`, a stop of
    its own. The view's hotspots share one `name` (`useUniqueId`, in `Annotations`), so
    Tab reaches the picture's annotations once, on the one picked, else the first, and
    leaves at once, where each was a stop with no way past them. Both `onMove` and
    `onPick` are `onSelect(entry)`: picked, framed, the lists beside the Canvas on it,
    and nothing played, as no placed annotation plays. One that leads to a Canvas or a
    Manifest has no `onMove`, and follows its link on a pick. One that follows a
    recording, away from its moment, is `hidden` and its radio `disabled`, out of the
    group, and not the one checked while it is away ("Never check a radio that can take
    no focus", above). What to keep:
    - A press anywhere on the box is sent to its radio by the box's own `onClick`
      (`preventDefault`, then `focus()` and `click()`), never left to the label: a label
      passes nothing on from a popover that scrolls, whose `tabindex` makes it
      interactive content (jsdom keeps to that; browsers differ), and a press must pick
      once. That `onClick` stops the click there, as the picture's lets go of the pick.
    - A long popover's keys come first (`scrollTip(event, host)`, from the radio's
      `onKeyDown`, before `radioPick`'s): the arrows read on through it while it has
      more to show that way, then go on to the next, and the page keys, Home and End
      scroll it as ever. `scrollTip` takes no key taken already (`defaultPrevented`), as
      the radio's keys come to the box too, and none for a popover Escape has put away
      (`data-tip-hidden`), which shows nothing to scroll.
    - One to a page on the web, a link, says `aria-current="true"` while it is the one
      picked (from the list or the menu), having no check to say so.
    - Document's column takes the Canvas's arrows, Home and End among the pages
      (`Sheets.tsx`'s `onKeyDownCapture`) and leaves a hotspot's radio its own. Where the
      pages show their annotations (`defaultAnnotationsShown`) the column took them, so
      an arrow key on an annotation turned the page (`e2e/specs/document.spec.ts`, the
      harness's `&annotations=1`).
    - The Canvas's keys (zoom, rotate, reset, play, mute, skip) are sent on from a
      hotspot's radio: `forwardShortcut` (`ui/Tip.tsx`) leaves any other `input` alone,
      a field to type in or a menu's radio.
    - Focus is the radio's: `zoomTo` (the handle's `zoomToAnnotation`) focuses it, the
      Tab keyup that keeps a hotspot clear of the controls asks whether the box holds
      the focus, and one that goes from a recording hands focus to the viewport as
      before. Its look is the box's: `:focus-within` (its radio's focus, or a link's
      own) beside `data-active`, and `data-selected` for the popover of the one picked.
    - Its radio is out of sight (`Canvas/Annotations.css`, the hotspots' sheet), and
      with base.css alone the browser's, in sight in its box (`drawnByTheLook`).
    - Tests find a hotspot's radio in the overlay layer and its box around it:
      `hotspot()`, `boxOf()` and `beside()` in `Canvas/index.test.tsx`, `radio()` and
      `hotspot()` in `e2e/specs/hotspots.spec.ts`. A menu's or a list's radio has the
      same name as its hotspot's: scope a query to one or the other.
  - Not one of these radios, and why: the seek bar's points, a toolbar; and a choice with
    nowhere to go, a plain radio (next).

- **Radios that choose** are plain: a Choice's images and an animation's frames, a
  resource's languages, folded or not, and a Transcript's, a page layout, a recording's
  captions. A choice has nowhere to go, so there is no move to tell from a pick: every
  change chooses, and `onChange` says so.
  - **Their arrow keys are Clover's all the same,** never the browser's: `chooseByArrow`
    (`ui/radioKeys.ts`) is their `onKeyDown` (N76, 2026-12-22). A radio that WebKit's own
    arrow keys reach never matches `:focus-visible`, so in Safari the ring went at the
    first of them, in every one of these groups (WCAG 2.4.7). Clover moves the focus and
    asks for it to show (`focus({ focusVisible: true })`: Safari 18.4, Chrome 145,
    Firefox 104; an earlier browser goes by its own rule), then clicks the radio it
    reached, so the change is heard once, as the browser's own key sends it. A press is
    left to the browser, and shows no ring.
  - **They go around** from either end to the other, and Left and Right by the line's
    direction, as WAI-ARIA's radio group does and as Chromium and Firefox did; WebKit
    stopped at the ends and took no notice of the direction. Alt, Control or Command
    leaves the key to the browser.
  - A group is what the browser takes for one: the radios of one name in one form, or in
    none (`groupOf`, which Tab's way out of a list takes too), so a page with a form for
    each item keeps each to its own.
  - `radioPick` takes its arrow keys from the same module (`reachedBy`, `SHOWN`), and
    stops at either end. The two are apart so that a recording's first view loads the keys
    alone: `radioPick` there would put 0.6 kB more on it.
  - `@nulib/clover` exports `chooseByArrow`, for a page's own radios and because a template
    takes only what the package exports (Document's page layout).
  - What a host does on a key goes before `chooseByArrow` in its `onKeyDown`, as the click
    comes within it: the captions' menu notes first that this is no press, so its click
    leaves the menu open.
  - `ui/radioKeys.test.tsx` fails on a radio in Clover's source that takes its keys from
    neither, and `docs/lib/radio-keys.test.ts` on one of the docs site's.
    `e2e/specs/choices.spec.ts` walks each group in Chromium, WebKit and Firefox, and
    reads at each key that the radio reached is checked and shows its ring: a new one goes
    in its `GROUPS`.

- **Hotspot look.** Active (picked, hovered, focused), a rectangle keeps its edges and
  covers nothing it marks; the picture around it dims (`0 0 38vw 38vw #0002`, lighter than
  3.x's `#0003`). The 18% accent tint inside it, and inside a shape, was dropped at
  Mat's request, 2026-10-19: it washed out what the annotation points to. Hotspots beneath the
  active one (`depthOf` below its own) that meet it carry `--clover-annotation-mask`
  (`maskUnder`, Mat 2026-10-19): an SVG drawn in their own world box (a tenth spare each
  side, for a shape's stroke past it) less the active one's rectangle or shape, so it
  holds through zoom and rotation (the overlay layer sizes each box to its world rect and
  rotates it about its center). The layer sets it on each element (`remask`), never in
  the rendered `style`: where both stand still, once per change of active; where either
  follows a recording, again on each frame either moves (`moved`, from `useFollow`), from
  where each is then, and not at all under an active one off the recording. A mask is
  written only when it changes. Those over the active one are never masked: a masked
  hotspot on top would be an unseen target. A point masks nothing; its marker is opaque.
  The active one always wins over a tracked one (Mat, 2026-10-19): none is raised over
  it, and a tracked one is never raised over the active.
- **Annotations' numbers** (`annotationNumbers`, of a Root, so of the Viewer in every
  template, or of a Canvas, whose own wins; off unless asked for; Mat, 2026-12-10 to
  2026-12-22). Tried by hand at `/test/annotation-numbers`.
  - **What has one:** what the Annotations list lists, and nothing else ("only items that
    would be in the "Annotations" component would be numbered"): never a search's results,
    nor the OCR they point into. `core/annotation-numbers.ts` counts them for the picture,
    the Canvas's menu and the list alike, so the three never disagree: from 1 in each
    view, a spread's Canvases counted on together ("each spread should have numbers in the
    view, and also in the annotations list"). One on a whole Canvas, or on a recording's
    time alone, is counted, and has no number on the picture, as it has no hotspot there.
    On the picture a number goes by the annotation as it is placed, never by its id alone
    (`numberPlaced`): a result may have the id of one listed.
  - **"Head by spread":** where they are numbered, the list, and the menu, put a spread's
    annotations under its Canvases' labels as the resource gives them, a dot between
    ("Page 24 · Page 25"), never a title of Clover's making.
  - **On the picture** (`Canvas/numbers/`): as large as Search's round buttons ("this is
    the one we should matching to"), in the controls' colors, `2xs` from its annotation,
    the corner by it squared, "almost like a comment", and never over it, however small
    that is ("the NUMBER circle should never overlap the annotation bounds"). Its side is
    chosen once, as the view opens (`placeNumbers`), so it stays by its box as the view
    moves. A point's marker is its number, that corner on the point, turned about it where
    the Body's edge would cut it off. Its popover opens beside it ("can we bring this
    closer to the number?"). A hotspot reached by Tab brings its number clear of the
    controls too (`panClearOfControls`; WCAG 2.4.11).
  - **None overlaps another:** those that would are one control, "1–3" and a caret, that
    works as a select does (`joinNumbers`, `JoinedNumbers.tsx`; "they should compound to a
    select like interface"), its list the Canvas's menu's rows (`NumberMenu.tsx`), in the
    room the Canvas's own menus have. They join at once, as the view zooms out, and part
    once the zoom rests.
  - **In a list** a number is quieter than the picture's (`.clover-annotations-number`;
    "more subtle like a numbered list"): the same shape as an outline, its figure muted,
    the accent while its entry is picked or pointed at.
  - **A toggle beside every eye hides them**, and not the annotations (`HideToggle`'s
    `numbers`; "it should be wherever the hide annotations are also toggleable"), one
    choice for a Root (`numbersHidden`), kept from one Manifest to the next.
  - **Its name has its number first,** as it is seen (WCAG 2.5.3): the radio's in the
    list, the menu and on the picture, and a link's.
  - **What a page without them loads:** none of `Canvas/numbers/`, a chunk and a sheet of
    its own (`numbers`, `build/clover-sheets.mjs`), nor `NumberMenu` before a joined list
    first opens. So keep its geometry in `numbers/marks.ts`, never in the renderer's
    `math/rect.ts`, which every Canvas loads. Nor add a `numbers.ts` or a `numbers.css`
    beside `Numbers.tsx`: macOS cannot tell them apart.
- **Letting go of a pick** (Mat, 2026-10-19). A tap or click on the Body off every
  hotspot first asks the renderer's `dismiss()` (`setDismiss`, set by `CanvasView` to
  `releaseAnnotation`); if there was a pick it is let go and the tap does nothing more
  (no zoom, no `tap` event). Escape in the figure does the same (WCAG 2.1.1), after the
  caption and any open menu, and is `preventDefault`ed, so hosts' Escape handlers must
  check `defaultPrevented` (the docs' demo panel does). `onAnnotationSelect(null)` reports
  it. The active hotspot's Tip shows without the pointer on it: the one
  picked, at once, and one not picked whose entry is pointed at or in focus in a list
  beside the Canvas or in its menu ("What a row leads to is pointed at", above), after
  the moment every Tip waits under the pointer, so a pointer passing down a list
  flashes none. One at a time, the active one's, so hovering or focusing another takes
  the name over and it never covers a hotspot in focus (2.4.11). Its place and when it
  shows are the hotspots' own sheet's (`Canvas/Annotations.css`), which loads with them,
  never `ui/Tip.css`, which every first view loads: moved there on 2026-12-02, about
  0.3 kB from each first view without annotations. Each rule there is more specific than
  any of `Tip.css`'s it meets, as `styles.css` puts the hotspots' sheet before it and a
  page loads it after. Renderer stubs in tests list `setDismiss`.
- **Moving on puts the last one away first** (Mat, 2026-11-06: "flush the old … the
  first thing. even before the load of the new resource", and "the same should happen
  between canvases too"). A Root's `begin` (`core/clover.ts`) empties the store of the
  last Manifest, its Canvas, target, pick, search and regions before it fetches the
  next: new content (`load`, in a layout effect in `useRootState`, so no frame paints
  the last one) puts away the Collection and the content's own sets and targets too; a
  move within the content (a member, a target) keeps those, and `opening` holds the id
  asked for, which `selectShownId` reads to mark the current member through the load
  (and after a failure, to try again). `CanvasView` clears its surface the moment its
  `canvasKey` changes (a layout effect, before the next scene is asked for), and stays
  mounted, empty, once it has drawn, while `manifestId` is `"loading"`, so focus on it
  stays (2.4.3). A placeholder still is keyed by its picture, and the player's artwork
  is held only within one recording (`useEntryThumbnail`'s `hold`, a key). A Choice or an
  animation's frame is the same Canvas, and stays a swap. A standalone part loading its
  own `iiifContent` (`LoadedCanvas`, Scene's and Pdf's `Loaded`, `StandaloneItems`) drops
  the last one in the render that receives the new one; a view stays, empty, for the
  focus.
- **Picks from outside open the Canvas** (Mat, 2026-10-19). `CanvasView` holds a new
  `selectedAnnotation` as pending until it is among its `annotations` (so after a move to
  its Canvas), then opens the placeholder: images through `imagesOpen`, a recording
  through `mediaOpenedFor` with `quietlyOpened` keeping it from autoplaying. A pick that
  persists across moves does not reopen a placeholder; only a new pick does.
- **Framing a pick** (Mat, 2026-10-19). `CanvasView` places hotspots, and frames a pick,
  only once the Canvases it is handed are the drawn ones (`drawn`: `drawnScene.key ===
canvasKey`, set by `markDrawn` on `open`/`change`). Placement uses the planned scene's
  layout, so before this a move's new hotspots lay over the last view and the camera
  glided in the wrong scene, then jumped at the swap. Framing is a cut
  (`fitAnnotation(world, true)`) unless `animateAnnotations`. A content state with a
  body drops its region from the target, so the pick does the one framing.
- **A pick is gone to once** (N83, 2026-12-22): framed, its recording taken to its time, its
  placeholder opened, as it is picked, and never again for its page coming back to view,
  where it is only marked. A pick stays picked as the view moves on, in every template, and
  Document takes any zoom from home among its pages for someone opening one, so a kept pick
  framed again there opened the full viewer by itself. The Root says what is still to be
  gone to (`asked`): from the pick until the view leaves its Canvas (`isInView`, a spread
  being one view), or is told to stay. The Canvas's own refs (`framed`, `sought`,
  `pendingPick`) are not enough, as `Body` puts the Canvas away for a Timeline or a Scene;
  they serve a Canvas alone, and hold through a view with no annotations, as
  `AnnotationState` stays from the first view with some (`annotated`, `CanvasView`).
  Picked again in a list, it is gone to again (`found`, `refind`). `clover.stay()` ends it
  sooner, and with it a target still to be applied, and what content still loading is to
  open at: Document's `onClose`, its full viewer closed by its button or Escape, never by
  a new document, whose own place is still to be gone to. Whatever goes to a pick reads
  `asked`, never `annotationId`, which only marks it.
- **The upgrader and fragments.** `@iiif/parser`'s upgrader turns an object target with a
  fragment in its id into a path (`…/canvas/1/xywh=…`); `toPresentation4` runs
  `keepFragments` (lazy, with the upgrader) first, rewriting it as a SpecificResource.
  Never upgrade a page that came out of an upgraded resource again: nested pages carry
  no `@context`, so `upgradePage` would take them for Presentation 3 (`LoadedCanvas`
  reads embedded pages with `readPage` for that reason).
- **An annotation is in its set once** (2026-12-23), however many Canvases name its page,
  or one twice: entries read from more than one naming of a page go in through
  `addEntries` (`core/annotation-sets.ts`), never a push, or the list and the picture have
  the annotation twice, one `id` between them, and its double is the radio checked (WCAG
  4.1.2). One whose target names no Canvas is the first's that names its page. An `id` used
  again for another target is another annotation, and stays.
- **The `i` and the annotations control never fade** (Mat, 2026-10-19), as the panel
  toggle and a placeholder's toggle do (`[data-button="information"]`,
  `[data-button="annotations"]`, `[data-button="placeholder"]`, in `Canvas.css`), over a
  picture or a recording. **A paused recording holds every control** (Mat, 2026-11-02:
  "on PAUSE, hold the seek bar/ time/ controls. they should only fade away in 4 seconds
  after play", then 3 for every fade; from 2026-10-19 only its Play stayed): the reveal rule's
  `:has(… > .clover-canvas-transport-bar > [data-button="play"])`, the bar's Play being
  there only while paused. Pressed, Play starts the wait (`useControlsVisibility` reads
  the drawn `--clover-controls-shown` as the press lands, so the timer that ran out
  while paused does not drop them at once). The transport fades by its parts (its
  `::before` scrim, which carries every scrim, sound's too; its seek area; each of its
  bar's children), never its box. A large paused play button in the middle, shown while
  the controls were away, was tried and removed (Mat: it came and went). Captions tell
  their state
  by the glyph, outlined or filled (`CaptionsIcon` `on`), not the transport's bar.
- **What an annotation leads to, carries and covers** (Mat, 2026-10-19; Cookbook 0022,
  0377, 0266, 0019, 0103). Each in the lazy chunks, not a Canvas's first:
  - A `linking` annotation's target is read by `readLink` (`core/link.ts`, apart from
    `core/annotations.ts`, which every Canvas loads): a Canvas (with its `partOf`
    Manifest), a Manifest, or an `http(s)` page, nothing else. Its hotspot follows it
    (`onFollow`, given only when `onAnnotationLink` is): a web page is an `<a>`, a Canvas
    or Manifest a radio whose pick first moves focus to the viewport, since the hotspot
    goes (WCAG 2.4.3). `Connected` and the list's "Open the link" use
    `showLink(clover, link)`;
    `LoadedCanvas` follows within what it loaded, keeping its `CanvasView`, empty (with
    `manifestId="loading"` and no Canvases), while another Manifest loads, so focus stays.
  - Annotations in several languages (Mat, 2026-10-25; Northwestern's Maktaba): where the
    same words come as separate annotations, one per language
    (`languagesOf` in `components/Annotations/languages.ts`: two or more languages, split
    across its annotations, never where each holds them all), the list's head ends with
    their codes (`LanguageChoice`, drawn as the Transcript's, by one sheet, `ui/Codes.css`), one listed at a time:
    the Root's `language` to start, else the reader's (`startingLanguage`, as
    `localize` chooses); annotations in no language show either way. Each radio is
    named by its code and its language's own name (`autonym`, `Intl.DisplayNames`) in
    that language. The choice is the list's alone: the Canvas's caption and menu still
    show every language. The first Canvas coming into view brings the list's head with
    it, so the choice is never scrolled out of sight.
  - An image body shows in the hotspot's `Tip` (`image`), lazy, re-placed on load.
  - A whole-Canvas annotation (no region, point, shape or time; `wholeCanvasOf`) is never a
    hotspot, which would lie over the whole picture and take every press. What follows is
    a rule of the Body's Canvas, as annotations relate to the Body, never a template's
    (Mat, 2026-11-16: "this should be a rule for annotations as they relate to body. not a
    template specific thing."): every template and layout of parts has it wherever its
    Body shows the Canvas, Document's column on the page its Body holds (its other pages
    are stills, which draw no annotation, a region's or a whole page's, until the Body is
    on them). Pointed at or
    picked, it has a line round its Canvas, a picked hotspot's line drawn within the
    Canvas's edge so the view never cuts it, and the dim around it (Mat, 2026-11-16: "if
    an annotation is targeting the canvas and not a specific region. draw the line around
    the whole canvas. think about this for spreads where there are multiple canvases in a
    visible spread"): placed as the scene places its Canvas (`placeWholeCanvas`, through
    the same placer as the hotspots), so in a spread it goes round its page alone; one
    `aria-hidden` element (`WholeOutline`, `.clover-canvas-annotation-whole`) over the
    hotspots, its `pointer-events` none after the overlay layer pins it. Picked, the view
    zooms to its page (Mat, the same day: "Zoom to its page"), as home frames a Canvas:
    the renderer's `fitBounds` in the viewport's padded area (`--clover-canvas-inset`),
    with none of a region's padding and not clear of the controls, which would hold a page
    as tall as its spread at the farthest zoom, cut at its foot; a Canvas shown alone,
    `home`. Framed from the annotations' chunk, so the renderer, on every first view, is
    untouched (it was 4 to 43 bytes over eight budgets). It goes to the caption too
    (`wholeCanvasComments`, in the hotspot chunk, so the `i` it brings shows once that
    loads), rendered in `CaptionDetails` by `EntryBodies` (shared with the list, in
    `components/Annotations/EntryBodies.tsx`, its look in `EntryBodies.css` for both: a
    body from the next, and a text's paragraphs, headings and lists from one another, `xs`
    apart, 2026-12-23) over `readBodies` (`core/annotation-bodies.ts`,
    light, so the caption's chunk does not pull in the selectors). `readLink` is read
    where a link is used (the hotspots, the list's `FollowLink`), never in `readPage`,
    and `showLink` is apart in `core/show-link.ts`: either eager put 0.25 kB on the
    Viewer's first load.
  - A `#t=` annotation is a `TimedAnnotation` (`timeAnnotations`, in the hotspot chunk):
    `MediaBody` shows it among the caption cues while its stretch plays (a moment, three
    seconds), the menu lists it by its start, and a pick seeks (`sought`), never plays.
    Each cue carries its own `lang`, not the captions box. `CanvasAnnotation.pageLabel`
    (its AnnotationPage's) labels its cue; the menu groups by Canvas (#440).
  - An annotation whose targets each give a region and a time, `xywh=…&t=…` (Mat,
    2026-10-19: a person followed through a film), is a track: `PlacedAnnotation.track`,
    its keys in time order (`Canvas/track.ts`, lazy with the hotspots, as is
    `annotationTargets`, which reads every target; `parseAnnotationTarget`, which every
    Canvas loads, reads the first, through Presentation 4's `Independents`, `List` and
    `Composite`). Keys that meet in time glide (`boxAt`); a gap is time it is not there.
    Its hotspot follows the recording in `useFollow`: `requestVideoFrameCallback`'s
    `mediaTime` while a video plays (each display frame for sound), every seek while
    paused, moved by `renderer.overlays.move`, never a render, and `hidden` off its keys;
    one losing focus that way hands it to the viewport (WCAG 2.4.3). It is never framed; a
    pick goes to its start only when it is off the recording (`goToTrack`), from the menu
    or the list. The docs' `rudolf-hess-nuremberg` mock is one.
- **A Canvas as the content** (Mat, 2026-10-19). Shown on its own, never its `partOf`
  Manifest up front: `loneCanvas` (in `core/load.ts`) wraps it as a Manifest of one with
  the Canvas's id (`isLoneCanvas` tells it apart: its id is its one Canvas's) and the
  Canvas's descriptive properties (`DESCRIPTIVE`), `partOf` among them. About's "Part of"
  opens a `partOf` Manifest with `goToManifest(id, canvasId)`, then moves focus to its
  section's heading button (or About, `tabIndex={-1}`), since the button is gone
  (WCAG 2.4.3). A standalone `Canvas` takes `iiifContent` too: `LoadedCanvas.tsx`, lazy
  from `Canvas/index.tsx`, reads it with `loadContent`, as a `Root` does (a Manifest
  gives its first Canvas, a Collection its first Manifest's, a content state the Canvas
  it names, read by `core/content-state-reader.ts`, which `loadContent` loads only for
  one, 2026-10-27; not in `bundle.test.mjs`'s `LAZY_MODULES`, as `decodeContentState`, a
  public export, comes from it statically), showing the loading bar until then and an
  alert (`clover-status`) with the reason if it fails or has no Canvas; never an empty
  box. What a Root's Canvas reads from the Manifest around it, a standalone one reads the
  same way, from `Canvas/fromManifest.ts` (2026-10-27): its chapters from the Ranges
  (`useRangeChapters`), and a content state's region or time (`applyTarget`), which
  opens it past its placeholder. Only a region waits for the Canvas to be laid out
  (`onReady`): a recording with nothing to draw never is, and its time still applies.
- **Annotations as the content** (Mat, 2026-10-19; 3.x did it). `loadContent` hands an
  AnnotationPage/AnnotationCollection (`ANNOTATIONS`) to `core/annotations-content.ts`,
  imported on demand (in `bundle.test.mjs` `LAZY_MODULES`), which reads it with
  `loadAnnotationSets` (a page's `next` followed too) and opens the Manifest of the first
  annotation whose target names one (`manifestOfAnnotation`: the Canvas's `partOf`, the
  first that says so of one on several places, which the upgrader makes a group), or
  the host's `manifestId` among them. `load` sets `stateSets` from the content (these, or
  a content state's own annotation) once per content; `arrive` never resets them, so moves between
  the Manifests they name keep them. `selectAnnotation` on a Canvas not in the Manifest
  leaves the pick `pending` and opens its `partOf` Manifest through `show` (which picks
  it, at its Canvas), or, when the host holds the Manifest, calls `onManifestChange` and
  `show` picks it when the host's change arrives.
  The list's `useElsewhere` fetches the other Manifests (one promise per Root and id)
  only when the list shows, for names and thumbnails; `inOrder` keeps the annotations'
  order whenever any group is elsewhere, so a spread's two Canvases may be apart in it, and
  are gathered under one heading where they are numbered.
- **A content state's own annotation.** `resolveContentState` keeps an Annotation's `body` as
  `annotation` (its own id and target); `loadContent` returns it, and `arrive` makes it a
  set of its own (`${id}#content-state`, `source: "added"`) and picks it, when its
  Canvas is the one opened. The store's `addedSets` is `layerSets`, `hostSets`, then
  `stateSets` (closures in `createClover`), so `loadAnnotations` never drops it. Its body is
  read by its declared `format`: Digital Collections' links write `<em>` in a
  `text/plain` body, which shows as written.
- **A content state's search result** (Mat, 2026-11-12: "target the tenth result for
  Pedals on page 21"; "if that's the case, it should just relegate to an annotation in
  the annotation pane"). A target that is an annotation, by its `id`, holding its own
  target (a Content Search result, as the search answers with it) goes where that target
  is (`resolveTarget`: `pick`, and the annotation itself as `sought`). What becomes of the
  annotation is decided in the two chunks that load for it, never in the store, which
  only holds it between them (`sought`, `settle`): decided in the store, it cost the
  Default template 136 B; held, 56.
  - `follow` (`follow-content.ts`) makes it a set of its own (`${id}#content-state`, made
    there, as `readPage` leaves out an annotation without a body). With a query to search
    for (the Root's `searchQuery`, handed down as `Initial.searching` and
    `LoadContentOptions.searching`) it hands the set on as `Loaded.sought`, for the store
    to hold. With no query it lists it from the start, as `annotationSets`, and picks it.
  - `searchInto` (`search.ts`) settles it as the answer comes: where a response has an
    annotation with its `id`, that result is chosen with the answer (`annotationId`, in
    the same `store.set`), so Search keeps it ("10 / 10", where the page's first result
    would be "9 / 10") and it is listed nowhere else. Where none has, it joins
    `stateSets` (`settle`), listed by Annotations as a content state's own annotation is, and the search goes to its
    first result as ever; where the search found nothing, or failed, it is chosen there.
    Settled once: a later search never moves it.
  - A search with nothing to ask (`clover.search`: no service, an empty query) lists it
    too, the one decision the store makes.
  - `follow` imports neither `readBodies` nor `searchServiceOf`, though it could use both:
    either moves its module into a chunk every Map and element page loads (500 B on a Map
    alone, measured). It reads the annotation's text bodies itself, and leaves the
    service to `clover.search`.
    Clover's own content state output never names the annotation chosen, so none leaks
    into a link.
- **Sanitizer.** `core/sanitize.ts` runs on its own DOMPurify instance
  (`DOMPurify(window)`, made on first use). `dompurify` is external, so a host that
  imports it gets the same default instance. Never call `addHook` or `setConfig` on the
  default export: those leak into the host's own `sanitize` calls. `{ markdown: true }`
  adds only what `markdownToHtml` writes: `ul`, `ol` and `li`; `role="heading"` and
  `aria-level` 1–6 on `p`; and a numeric `start` on `ol`. The hook removes these
  anywhere else. IIIF HTML never gets them.
- **Every address Clover links to or opens from a resource passes `followable`**
  (`core/followable.ts`): `http:`, `https:` or `mailto:`, its scheme read past white
  space, the rule the sanitizer holds IIIF's HTML to (`FOLLOWABLE`, which `sanitize.ts`
  takes). An `href`, a `window.open` or a frame's `src` built from a resource's data
  takes it, never a check of its own: the property parts (`Linked`, `Primitives.tsx`,
  where an address that fails shows its words in a `span`, unlinked; Mat, 2026-12-19),
  Provider's homepage, Download's files (`downloads.ts` and `hasDownloads.ts` alike),
  Items' View all and a Collection's members (their homepage, else their `id`, else left
  out, as an `a` with no `href` takes no focus), annotations' links (`readLink`,
  `readTagSource`), and the authorization flow's services (`describeProbe`, which leaves
  out a service it could not open). React 19 replaces a `javascript:` `href` itself, but
  React 18 and Preact write it as given, so each is tested in all three. It is a module
  of its own, so a React page with no link loads none of it; as elements it rides in the
  shared chunk (`build/web-components.config.mjs`), as a chunk of its own cost each page
  with a link more than the 60 B it adds to one without. An address Clover writes itself
  (Allmaps', a basemap's credit) and an image's or a medium's `src`, which runs no
  script, need none.
- **Print** (`components/Download/print.ts`; Mat, 2026-12-21: the browser's own print, "Save as
  PDF" among its printers, and Download's one button), where the Root's `print` is on, off by
  default, since Clover can't read from a rights statement that a copy is allowed: the last
  row of each of Download's groups with an image to print, This page (where there is
  more than one view) and All pages, so every template offers it alike. The press tells the
  page first (`onPrint`, `clover-print`; cancelled, nothing opens), then opens
  `window.open("")` within the press (never `about:blank`, which Firefox loads over what is
  built meanwhile), then loads `print.ts`.
  - `useHasDownloads` counts it where it is on. `printable` (`Download/printable.ts`) says
    whether Print can make a page of a Canvas, by the rule Print itself goes by: it paints
    an image, and each it paints has a service, or gives a `width` and a `height` of 1,600
    at the most. An offer that can only fail is worse than none. It loads with
    `hasDownloads.ts`, so the answer is known at once: an offer that came and then went
    would take focus with it (WCAG 2.4.3). It reads the Canvas without its layout, which a
    page with no Canvas never loads, and `print.test.ts` runs Print over the Cookbook to
    hold the two alike: change one, and change the other.
  - Where the browser blocks the tab, or gives the page no way into it (a sandboxed frame
    with no `allow-same-origin`, whose tab has an origin of its own), `openTab` gives
    none, and `accessBlocked` is said beside Print. Where `print.ts` never comes, or fails
    as it builds, the tab is closed and `statusError` is said, but not of a tab already
    closed.
  - The view holds a cover (the Manifest's label, else its id, as its title and `h1`; its
    summary, metadata and requiredStatement in one table; rights, providers with their logos,
    homepages, its id; "Not included"), then a sheet for each Canvas with an image to
    print: its label, else its place in figures, its own requiredStatement and rights, and
    every image it starts on, each in its place and turned as it says (of an animation,
    those of its first frame with one). Under them, in the text's color, is the text its
    annotations give, by line where it has lines (`readTextUnits`'s `preferred`; a
    selection takes the finest, the Transcript the coarsest), each once however many of
    its pages give it, and never where no image covers it. White lies over all of it,
    under every picture, as large as the box, so a picture with nothing in places shows
    the one painted under it, and never the words. A Canvas, or an image on one, that says
    no size has no place on paper: it is listed.
  - Each of a value's several is read on its own, and as it is written where it is not HTML
    (`readAs`), so a `<` in plain text stays.
  - Each picture is sized by `picture()`, from its `info.json`, for 1,600px on its page's
    longer side (`PICTURE_SIZE`, the same as Document's stills, `STILL_SIZE` in
    `templates/document/Sheets.tsx`: `print.test.ts` holds the two alike, as a template imports
    nothing of a part's insides). A part no server can cut is asked for whole and cut in the
    view. A static service gives what it lists, else the whole image, as for Document's
    stills. The image by its own address (`itself`), where its service cannot say or its
    picture does not load, only if its own `width` and `height` are within that; else its
    page is not included. Four pages load at a time.
  - Behind a sign-in (Auth 2.0), each picture is asked for with the access the visitor has:
    `awaitAccess` gives a promise where a flow is under way, settled as the probe answers,
    and the picture is then asked for again. Every caller has that promise while the
    answer is under way (`answers`), a second page of the same image too, and one whose
    probe is asked again with a token just had (`askedAgain`). A probe a Body on screen is
    asking for itself is not waited for, as that may wait on the user. A Body has asked
    for the pages it showed alone, so
    without that wait a book printed no others.
  - It is built with `createElement` and `textContent`, never from HTML, every link by
    `followable`, every place and size by `element.style`, and its sheet is made in the view's
    own window: no Trusted Types sink, and nothing a strict `style-src` refuses. A browser that
    makes no sheets (Safari before 16.4, Firefox before 101) takes a `<style>` with the page's
    nonce; where the page gives none, the view opens unstyled there, its words and pictures all
    in it, as Clover's elements do.
  - Chrome and Edge run nothing that a page added once that page has gone, so the view's
    buttons are given the view's own `print` and `close`, by the view's own `forEach` (`does`).
    Give whatever else the view must do later the same way. If the page goes while the view
    still loads, the view stops there in Chromium and Firefox, its Print waiting; its Close
    works.
  - It waits for each picture's `load`, never its `decode()`, and never for an animation frame:
    the view may be behind the page it came from, where Chrome 128 settles no `decode()` until
    it is in front.
  - A letter outside its line's box is not in the file Chrome makes, so each line of covered
    text is measured and set as large as its words fit it, down the page where its place is
    more than twice as tall as it is wide (`vertical-rl`), in whole pixels: Chrome on macOS puts
    a font in the file for each size it finds (a newspaper of two pages, 234 fonts and 2.7 MB;
    in whole pixels, 25 and 0.5 MB). Each has a pixel of room around it, as Chrome cuts at whole
    pixels, and stays 0.2% within its picture's edges, or it shows there as specks.
  - The view's sheet names `Geeza Pro` for what is written right to left, and `Arial` for
    Hebrew and Yiddish: on macOS each has its letters and the space both, and with the space
    from another font a line lies in the file in as many pieces as it has words, from left to
    right.
  - Each picture is in a `span` of its own, the element that is placed: beside words, Firefox
    leaves a picture out of its file's tags.
  - `print.ts` imports nothing of the chunk that loads it (`Download.tsx`, `downloads.ts`); the
    press hands it all it needs (`PrintJob`).
  - Never judge a file's tags by `pdfinfo -struct-text` alone: Poppler (26.11) leaves the rest
    of a tag out after the first marked content nested in it, which Skia writes for text from
    right to left and for a glyph that stands for several letters. PDF.js reads them whole.
- **A strict Content Security Policy** (Mat, 2026-11-03: "do the strict csp"): Clover
  works on a page whose policy allows no `'unsafe-inline'`, no `data:` and no `blob:`, and
  where it requires Trusted Types, in both flavors. `e2e/check-csp.mjs` holds it, in a
  browser: run it after a change that writes HTML, styles, URLs or workers. So:
  - No style attribute in markup and no `<style>` a page cannot allow: styles are files
    (`styles.css`), constructed sheets (`ui/adoptSheet.ts`), or the elements' registry
    (`web-components/styles.ts`), whose `<style>` takes the page's nonce (`cspNonce`)
    and, refused all the same (no `sheet`), gives way to adopted sheets in the same order.
    Inline styles set through the DOM (`style={…}` in the browser, `element.style`) are
    CSSOM, which no policy governs; a server writes them as `style` attributes, which a
    strict policy refuses (a page allows them with `style-src-attr 'unsafe-inline'`; not
    checked in a browser yet).
  - No `data:` or `blob:` address for anything a page shows: a glyph is an inline svg
    (the map's controls too, `MapGlyph`), and a caption file's cues go to its track
    (`addCues`, `Canvas/media/useMediaElement.ts`), never its text as an address. The two
    `blob:` addresses are MapLibre's worker and PDF.js's, asked about first
    (`blobWorkersAllowed`, `core/blob-workers.ts`): refused, the map or the PDF says it
    could not be shown, and the console names `setMapWorkerUrl` or `setPdfWorkerUrl`.
  - WebAssembly, for a PDF's scans, is asked about first too (`webAssemblyRuns`,
    `Pdf/worker.ts`): refused, PDF.js's decoders are JavaScript, about 131 kB gzip more,
    and the browser says so in the console once, as a policy's violation.
  - Print's view opens under its page's policy, in both flavors, and `check-csp.mjs`
    compares it with the one a page without a policy opens (`print`, `elements, print`).
    The policy there names the page's own origin for images: in a tab that a script
    opened, Firefox 148 takes `'self'` for nothing (142 and 163 do not).
  - Every HTML sink (`innerHTML`, `dangerouslySetInnerHTML`, `DOMParser`) takes
    `trusted(html)` (`core/trusted.ts`), Clover's `clover` policy where the page requires
    Trusted Types, and only for what DOMPurify has sanitized or what is parsed inert.
    DOMPurify parses through it too (`TRUSTED_TYPES_POLICY`). The policy makes no script
    URL. MapLibre builds its worker and reads its credits from strings, which a page's own
    default policy must let through: a map under Trusted Types is the page's to allow.
- **Text formats, strictly** (Mat, 2026-10-19). `readAs(format, value)` in
  `core/text.ts` decides: the media type before any `;`, case aside — `text/html` is
  HTML, `text/markdown` Markdown, anything else plain, shown as written. No format: IIIF's
  property-value rule, HTML only from a first `<` to a last `>` (whitespace trimmed).
  `Markup`, the Annotations list's names and the hotspots' names all use it; never test
  a format with a loose regex (`/html/` matched `application/xhtml+xml`). Plain text in
  `Markup` keeps its line breaks as `<br>` and never loads the sanitizer. The Markdown
  converter (`core/markdown.ts`, footnotes included, 1.7 kB gzip, loaded with the
  sanitizer) is Clover's own; no GFM library (Mat: package size). A list goes on past a
  blank line to its next item, as CommonMark's does: until 2026-12-23 each item of one
  spaced out so, as Maktaba's translations are, was a list of its own, un-nested.
  Plain text keeps its own line breaks wherever Clover shows it (Mat, 2026-12-17:
  "respect newlines in plain text"), as `Markup` keeps a plain value's with a `<br>`. A
  label is plain text (IIIF); an annotation's words are `plainTextOf`'s
  (`core/annotation-name.ts`), which breaks only where `EntryBodies` does (HTML at a
  `<br>` and between paragraphs, its source's own line breaks spaces; Markdown between
  blocks and at a hard break, by `markdown.ts`'s rules, held to them by its test); and a
  value shown as its words is `textLines`'s (`core/text.ts`: its markup out, HTML laid
  out as a browser lays it out, `htmlBreaks`). `localize` drops a value's blank lines at
  its start and end (`BLANK_ENDS`, `core/value.ts`), which indented XML leaves and
  `pre-line` would show as empty lines. Each element that shows such text sets
  `white-space: pre-line` in its part's sheet, which wraps its words still, and has its
  row in `styles/plain-lines.test.ts`; a new one gets its own. Not a control's name or
  its Tip, which keep one flow (the Tips that show an annotation, a hotspot's popover and
  a point's on the seek bar, keep its lines), a line a layout keeps to one (Document's
  title, the chapter by the transport's time), text out of sight (`visuallyHidden`'s
  `nowrap`, kept for Document's hidden list of places), a name for assistive technology,
  a native `<option>`, or the words read off a page (the text layer, Search's results),
  whose lines are the page's layout. Markup keeps its markup's lines (the Annotations
  list's words, Summary's HTML).
- **What a value is drawn in** (Mat, 2026-10-29, Cookbook 0007: "make this DRY across
  all primitives"): one rule, in `ui/Markup.tsx`, which every primitive's value and every
  copy of one passes through. A part's element (`as`) holds its value: Summary's `p`,
  Value's `span`, Metadata's and RequiredStatement's `dd` (`MetadataList`), an
  annotation's text a `div` (`Annotations/EntryBodies.tsx`), an animation's text frames
  (`Canvas/FrameAnimation.tsx`). A value that brings blocks of its own (IIIF HTML's `p`,
  Markdown's lists) is never put in an element that may hold only inline content
  (`INLINE_ONLY`: a `p`, a `span`, a heading…): a `div` stands in, its class and props
  kept. Plain text keeps its line breaks as `<br>` in the part's element. A label is
  never markup (IIIF), so Label, the links' words and an image's `alt` are its plain text
  (`toPlainText`). The Canvas's information box draws its summary with a copy of
  Summary's, in the Canvas's `language` (`Body/CaptionDetails.tsx`), held to the same
  markup by `Primitives.test.tsx`: a shared `SummaryText` cost every page with a Summary
  33 B and every primitive element page 250 B (2026-10-29), so it was undone. A new
  primitive passes its value to `Markup` with its element, never a wrapper of its own.
- **Markdown.** `core/markdown.ts` escapes `& < > "` before it writes any markup, so no
  source text can close an attribute. Headings are `p[role=heading][aria-level]`, never
  `h1`–`h6`. Levels come from a stack (each heading goes one level under the nearest
  shallower heading before it), so none is skipped. Names built from a `text/markdown`
  body (an `aria-label`, a hotspot's Tip, a menu label) use `markdownToPlainText` from
  `core/markdown-text.ts`, which is small and synchronous. Never use `toPlainText` on raw
  Markdown. Both read emphasis where CommonMark does (2026-12-23: a file's name,
  `scan_0282_final.tif`, lost its underscores to italics), by the same four patterns in
  each, held to each other by `text.test.ts`, so a name says the words shown.
- **Content state out.** `clover.getContentState()` builds it from the viewport channel
  (ignoring a region left over from the previous view) or the media time. Every part that
  shows a view reports one as `onContentStateChange` (Mat, 2026-11-01: "templates, body,
  canvas, timeline, and scene … dynamically send back at all times what a content state
  object looks like … as both an object or encoded"; the name kept as Root's, released
  in 4.0.0, over "contentStateCallback"), `{ json, encoded }`, through one hook,
  `react/useContentStateOutput.ts`: a part calls what it returns whenever its place may
  have moved, and it reads a moment later, at most every 100ms while it keeps moving and
  always within that of the last change (Mat, 2026-11-01: "the callback is slow", then
  "even faster … I'd prefer every 100ms"; it waited 300ms after the view settled until
  then, and 150ms between), and only when changed; there is no polling anywhere. At ten a
  second, a page writing each into its address (`history.replaceState`) can meet
  Safari's cap of 100 calls in its window during a long pan. Root and Body read the Root (`useRootContentState`: store,
  viewport and media), so a Body covers a renderer of yours and hands the prop to no
  part; CanvasView reads its own drawn Canvases (`canvasRegion`), so Canvas and Timeline
  report alone, loaded or in a Root, but not for `src` or `body`, which name no Canvas;
  SceneView names its Scene (no camera: a content state has none). The templates have it
  as Root's prop. `buildContentState` names a Timeline or a Scene by its type, in
  Presentation 4's context, and a lone Canvas (`loneCanvas`, its Manifest's id its own)
  without a `partOf`. As web components, `clover-content-state-change` (`CONTENT_STATE`,
  `specs/canvas.ts`).
- **Media text.** `core/vtt.ts` parses WebVTT and caches each file's text (`loadVtt`),
  shared by the Canvas's caption tracks and `Transcript`; tests call `clearVttCache()`.
  A transcript as plain text (`canvasTextTranscripts` in `Canvas/layout.ts`: a Canvas's
  `text/plain` `rendering` or supplementing body, as in Cookbook recipes 0017 and 0253,
  a recording's or an image's, Mat 2026-10-19) is the Transcript's too, after the captions, untimed, in
  paragraphs (`loadText`, `paragraphsOf`). In the row it shows "TXT" after the caption files'
  language codes (Mat, 2026-10-19), "TXT EN" where there are several, and any code that
  would show twice shows its label instead. The docs' `transcripts` mock has both kinds. `decodeText` reads UTF-8, else Windows-1252 with its
  0x80–0x9F mapped by hand: Node's decoder reads that label as Latin-1. Only caption
  files take part in the captions' one choice (`clover.captions`). Every WebVTT file is
  timed text (`canvasTimedText`), the Transcript's; what its annotation `provides` makes it
  a caption track or not (`canvasCaptions`, above): a `transcript` alone is read in the
  Transcript and never shown or offered as captions (`isCaptionTrack` in `Transcript.tsx`).
  A page with neither has its OCR there ("A book's words in the Transcript", below).
  `Transcript` follows the media element from the `media` channel (`timeupdate`, `seeked`)
  in component state, never the store. Chapters come from `core/ranges.ts`.
- **Caption languages** (Mat, 2026-10-19). Several caption files are offered by their
  language codes first ("EN", "IT", `i18n/languageCode.ts`), each named by its code and its
  file's label: in the Captions menu the label follows the code; in the Transcript the
  code alone shows, the label its `Tip` (a `<label>` around a radio can hold one), and
  the row sits beside the Transcript's heading in an accordion (`useSectionActions` in
  `ui/sectionContext.ts`, which `Sections` provides: a slot after the heading, held with
  it, its width kept clear in the
  heading's button), never a `<select>`, which got lost in the cues. Captions and the
  Transcript are one choice, both ways, through `clover.captions`: the Canvas's menu
  (`onCaptionChange`) sets it and the Transcript follows; the Transcript sets it and the
  Canvas shows that file (`caption`) while captions show. Off stays off: the Transcript
  never turns captions on. The transport's buttons take the accent only under the pointer
  or on focus, not when on or open: on is the bar under the glyph.
- **The transport's accent** (2026-12-31; nulib-ds/clover#460; `ACCESSIBILITY.md`, N123) is
  `--clover-transport-accent`, set once in `ui/Rail.css` and read by everything on the bar:
  the rails, the thumbs' ring, the buttons' fill and rings, the seek bar's marks and the
  Captions menu's chosen row, never `--clover-color-accent` there (`Rail.test.ts`). It is
  `--clover-player-accent`, read with its fallback and declared nowhere, so a page's value
  reaches the bar as given; else the page's accent through
  `lab(from … max(l, 45, 39 - b * 0.07) a b)`, which keeps its hue and holds it at 3:1 or
  more on the bar's dark (`#1a1d1e`) and 5:1 under white. The second term is for blues,
  which are darker than their lightness says: pure blue was 2.8:1 without it. Asked for in
  `@supports`, so a browser without relative colors (before Chrome 119, Firefox 128, Safari 18) keeps the plain accent. A PDF's seek bar takes the lightened accent and not the
  player's (`--clover-player-accent: initial`, `Pdf.css`), as its pill is the controls'
  fill, which a page may make light. Over a light picture no one color is 3:1 on both the
  scrim and the light rail: the white thumb marks the place there, as it always has.
- **Upstream bug:** `@iiif/parser` 4.0.3's upgrader rewrites a Range item's Canvas id
  `…#t=0,30` as `…/t=0,30` (and `#xywh=` likewise). Read Range items through
  `rangeItemTarget()`, which restores the fragment. It stays after the upgrade: the
  upgrader turns a Presentation 2 range's `canvases` strings into objects, and no rewrite
  before it (as `keepFragments` does for targets) can say that in Presentation 2's shape
  (checked 2026-10-27). Drop it once the parser is fixed.
- **Resolving a picture** (Mat, 2026-10-28: "make this one dry too"). `useEntryThumbnail`
  (`ui/EntryThumbnail.tsx`) is the one hook where an entry's picture loads: an entry's
  (`EntryThumbnail`: Annotations' regions, Contents' current chapter, the chapters'
  menu), a chapter's in the seek bar's popover (`Tip`'s `image`), and a player's artwork
  and ground (`Player.tsx`), which load with the transport and its chapters. An image of
  its own shows at once; a service's once its `info.json` is read. A picture of the words
  beside it goes at once for another's, so none shows under words it is not of; the
  Player holds its last (`hold`), so its speaker never flashes as the artwork turns from the
  placeholder Canvas to the accompanying one. Four keep their own, measured 2026-10-29:
  Items and the `Thumbnail` part (they load where no entry's picture does, and as
  elements a shared hook became a chunk of its own: 180 B more on a page with Items,
  171 B on each primitive's), a Canvas's placeholder stills (every Canvas draws them up
  front, and they load the resolver only when a still needs it), and Document's sheets,
  which follow access with the public `useThumbnail` (`react/useThumbnail.ts`; Mat,
  2026-12-08: "Yes, a hook"), as a template imports only the parts. The two are named
  apart, so neither is imported in place of the other. The merge took a recording's
  first view 45 B down, 123 B as an element.
- **Items** (`components/Items/`) lists `core/items.ts` models, never resources: one
  item per view of a Manifest (a spread is one item), or one per Collection member.
  Inside a `Root` it is a listbox (`ui/useRovingFocus.ts`): its views' selection follows
  focus (`followFocus`, through `onMove`, a held arrow selecting where it stops), while
  `onSelect` stays a choice (Enter, a click), which the Gallery opens on. A Collection's
  members stay manual, since each selection loads a Manifest. Standalone it is a list of
  links (`core/load.ts` `fetchResource`, which does not open a Collection), drawn by
  `StandaloneItems.tsx`, lazy (2026-10-27): no template has Items outside a Root, so
  none carries it. Given `items`, it no longer draws in a server's first pass.
  Thumbnails come from `core/thumbnail.ts`: a service's `info.json` is read first (the
  renderer's cached `fetchInfo`), then the picture asked as it allows (`sizedImageUrl`),
  and only once the item is near (`useNearViewport` against the box that scrolls it), so
  a strip of a thousand reads a strip's worth (`e2e/specs/scale.spec.ts` counts them).
  A painted body with no `type` is a picture only where its `format` is an image's, or it
  has none (2026-12-23): a PDF's file was asked for as a picture.
  Items is the one part for a sequence and where the reader is in it (Mat, 2026-10-16:
  the Pager was to become an abstraction of Items). `layout="pager"` is the count, then
  `Previous` and `Next`, with no thumbnails, over whatever the source lists (views,
  members, a standalone list); each source builds its `Steps` (`stepsOf`) and hands them
  to `ItemsPager`. `Previous`, `Next` and `Position` are the same pieces read from the
  Root (`of`). They live in `Items/Pager.tsx`, which imports no thumbnails or
  `Items.tsx`, so a layout with a pager and no strip carries none of the strip;
  `Position`, and the steps the three read from a Root (`useRootSteps`), in
  `Items/Position.tsx`, so a rail that counts its views carries none of the pager. The
  `pager` layout itself, with its count's menu (`CountMenu`), is a chunk of its own
  (`Items/PagerLayout.tsx`), loaded where one draws (Mat, 2026-10-30: the Default
  template's pagers draw only for a content state's targets, a Collection's members or
  an AnnotationCollection's pages, and its first view carried them, 2 kB, for every
  resource). A source hands it the list its count opens (`menu`), and the layout draws
  the menu, so `Pager`'s boundary waits once (below, "One host per document"; a menu
  loaded apart threw in `<clover-items>`, 2026-12-19). Its count's list keeps itself in
  view (`ControlMenu`'s `inside`, Mat, 2026-10-31): opened where its corner would put it
  past what clips it (a short Collection label on a phone, the count mid-line), it is
  moved back in before it is drawn (WCAG 1.4.10). Down its column too (Mat, 2026-12-19,
  of a before and after: "I like the after"): where its list would run past the foot of
  the window or of a box around it that clips it (a pager under the Body at the foot of
  an MCP App's frame, a header pager at the foot of a short window), it opens up
  (`data-opens="up"`, `Pager.css`), the count and steps at its foot, if all of it fits
  there; else it takes the side with more room, held to that room, and scrolls; and it
  is placed again as its height changes while open (an AnnotationCollection's pages
  arriving), so a focused item is never cut off (2.4.11). About's language menu and the
  Download menu, which have no styles to open up, are held to the room under their
  control. Only the menus that ask are moved: the transport's place themselves
  (`media/placeMenu.ts`). Never import `Pager.tsx` where a strip loads. A step is a selection, as the
  slider's arrows' are (`followFocus`, else `onActivate` for members). Position keeps
  its widest count's room (`.clover-pager-room`, `hidden` without the stylesheet), so
  nothing beside it moves. Its gap is the Canvas cluster's `s`, so a pager over a Body
  lines up with the controls; don't override it in a template. A step with nowhere to go
  shows disabled, never hidden (Mat, 2026-10-16): faded, taking no pointer, whole again
  while focused. One rule in `ui/Button.css` covers the pager's, the strip's and an
  animation's frames' steps; a new Previous or Next joins it. A slider's or grid's title
  is clamped (`--clover-items-lines`, 3) on `.clover-items-label-text`.
  `Items/clamped.ts` watches every title with one ResizeObserver (and the page's styles
  and fonts, for text spacing), and a title cut short gets `data-clamped` and a hidden,
  `aria-hidden` copy, shown over the picture while its item is hovered or focused (WCAG
  1.4.12; Mat chose it over unclamping, 2026-10-16). Its Escape hides the copy until the
  pointer returns or focus leaves (1.4.13). Keep the copy out of the item's name, and
  the item's box the same whether it shows or not.
- **Content Search.** `core/search-service.ts` finds the Manifest's service (type
  `SearchService1`/`2`, or a `search/N/` profile or context, as Presentation 2 has it,
  never autocomplete, which shares search's context; version 2 preferred). `core/search.ts` asks it (following `next`, at most 10 pages)
  and reads both versions into `SearchHit`s and one `AnnotationSet` (`source: "search"`,
  id `SEARCH_SET_ID`) whose annotations are rewritten as Presentation 4 highlighting
  annotations, so the Canvas reads one shape. The store's `search` holds query, status,
  hits and set; `arrive` resets it, and a result for another Manifest (compared by id:
  embedding a page replaces the Manifest object) is dropped. The Canvas draws
  `selectDrawnSets` (annotations plus the search set); the Annotations list does not.
  `clover-search*` classes are 3.x's, so the part's are `clover-content-search*`. The
  client (`core/search.ts`) loads with the first search (`clover.search`), and the
  panel's Search section when first opened. Previous and Next step through the hits in
  order, across Canvases, inside the field before its clear (Mat, 2026-10-26: "place the
  results and next/prev controls inside search … 1 should just be 1 / 1"; the
  Transcript's find the same, through `FieldPill`'s `found`), with the current one's
  place ("2 / 11", read "Result 2 of 11" in a live region), small, as Annotations'
  language codes are (Mat: "make smaller"): `ui/Steps.tsx` (its own sheet,
  `ui/Steps.css`), given the hits as a `StepsModel`; the field is `ui/FieldPill.tsx`
  (`ui/FieldPill.css`), Search's and the Transcript's alike. Search goes to the first
  hit as results arrive (Mat, 2026-10-26: as find in a page does, the Canvas moving and
  never focus, once per answer, a hit already chosen kept), from where the reader is: the
  first on the Canvas shown where it has hits, else the first of all, so a content state
  with a `searchQuery` (a host's search result, opened at its page) keeps its page, and
  one that targets a hit by its `id` keeps that hit (the content state's search hit,
  above).
  None found is "No results"
  in the pill. The status under the field is for assistive technology alone, but while
  loading or failed. (`pager="heading"`, the count beside the section's heading, was
  tried and taken out the same day.) `sticky` holds the field in view, the results scrolling in a box
  of their own under it (`.clover-content-search-results`), wherever something holds the
  part to a height: an open section that fits its room (`data-fit`), Document's aside, a
  box of the page's own; where nothing does, they run on with the page (Mat,
  2026-12-12). The box reaches its container's edges (`--clover-held-reach` at its
  sides, `--clover-held-end` at its foot, set by what holds it), and shades its ends as
  it scrolls (sticky `::before` and `::after` on its own scroll timeline), so the field
  and the results read as one (Mat, 2026-10-26: "modern is the look", which a field
  stuck over the results on the panel's color first said); the pill has a soft gray
  lift. Its Clear (`contentSearchClear`) replaces the
  browser's ×, hidden, which the keyboard cannot reach nor a stylesheet style (Mat: "make
  close more actionable"), focus going back to the field. A long answer is drawn
  `CHUNK` (40) hits at a time (Mat: "lazy load these results"): the next as an
  `IntersectionObserver` sees the list's end near its scroller, or as focus reaches one
  of the last five, so the arrow keys never run out first (its results are radios,
  "Radios that lead somewhere"); the current hit always drawn, so a step
  reaches any; all at once where there is no `IntersectionObserver`. Each hit is
  `content-visibility: auto`, as Annotations' long lists are. `size` (Mat: "default
  should be larger … but allow for small"): `large`, the submit `--clover-control`, or
  `small`, the submit `l` (26px, past 2.5.8's 24); the query `1rem` in both. The Panel's Search
  section asks for both, and shows the search set only while it is open
  (`setSetVisible(SEARCH_SET_ID, …)` as the section opens and closes). The field and its
  submit are one pill, the submit round in the accent on `--clover-radius-pill`; every
  field's edge is `--clover-field-edge`, by default the muted text 80% into the ground
  (3:1 for any 4.5:1 muted color; Mat, 2026-10-26). A search started
  anywhere but the Panel's Search section opens it (Mat, 2026-10-26), ahead of
  `defaultValue`: the Panel holds its open section itself unless `value` is given, and
  moves it to `search` when the store's query changes to one it has not seen. Never
  focus, never a shut Panel (one that mounts after the query opens on Search), never a
  controlled `value`. As an element it is the same (Mat, 2026-12-19: "Match React"):
  `<clover-panel>` gives its Panel `value` as `defaultValue`, never a `value` it holds
  ("The containers"). A press that opens it puts focus in its field (Mat: "search should
  focus when section is expanded"): `useSectionOpened()` (`ui/sectionContext.ts`) counts the
  reader's presses that opened a section, in an accordion only (arrowing through tabs
  never pulls focus).
- **About's head** (Mat, 2026-10-26): the label again, as a heading at About's
  `headingLevel` ("repeat label as a heading"), and the thumbnail floated at the end of
  its lines, the summary under both ("float it right to the side of the label. and above
  summary"), in a `flow-root` head. Small: `--clover-items-height` × 0.618, up to twice
  as wide, cropped past that. `alt=""` beside the label, the label's name without it.
  Tried and taken out the same day ("too much movement"): the thumbnail on About's
  accordion heading, growing as it opened and scrolling back with the words; don't bring
  it back unasked. Under a 24rem window (Mat, 2026-12-05: "at very small widths, we
  should not float the thumb any more"), the thumbnail sits over the label, `m` above it,
  and the summary no longer wraps round it: beside it, a phone's line was narrower than
  a word, which broke ("Portfoli o"). That one is by the window, as About's width there
  is a phone's less a floating pane's strip, and a container query on About would take
  its width from what holds it (`Panel.css`). The Default header has no thumbnail (title and provider). The head is
  a part of its own (`AboutHead`), which writes the label's height and the thumbnail's
  width to About in a layout effect, so before the summary's `ReadMore` counts its lines
  (layout effects run in the tree's order; About's own ran after the summary's, and its
  Read more came a frame late, moving the metadata; 2026-11-20). The thumbnail keeps its
  shape's room before its image is in (`Thumbnail`, below), so the label wraps once.
- **A picture keeps its room** (2026-11-20, as Mat wants pages to move as little as
  possible while they load): `pictureShape` (`core/thumbnail.ts`) is the shape a
  resource's picture has before its image is in: its own size (a Canvas's), the Canvas
  it stands for (a Manifest's first), that one's placeholder or accompanying Canvas (sound
  shows its artwork), and only then its `thumbnail`'s own `width` and `height`, which
  some publishers give as the square the picture fits in (Northwestern's say 300 by 300 of
  a picture 300 by 200). `Thumbnail` is an empty `svg` of that shape (`width`, `height`
  and `viewBox`, so it sizes as the image will, by the same classes; `aria-hidden`) while
  its image is found, then the image with that `width` and `height`; nothing where no
  shape is known. Items' `Picture` takes the same shape, kept once its image is in. A
  new picture of a resource takes its room from it too, never from its image's load.
- `Provider` hides a provider that shows nothing, once a `Logo` in it has said that it has
  none (`NoLogo`; N90): its item by `display: none`, and the list by `data-empty` where
  none is left. It never unmounts one: what a provider holds may change, or come late, so
  it is judged at each of its own commits and, by a `MutationObserver`, at each change of
  what it holds.
- **A logo blends into the page** (`Logo`'s `blend`, on by default; Mat, 2026-12-17:
  "logos should be treated special as well in both light or dark mode. use css blending,
  filters, to make them always appear light/white against the dark OR dark/black against
  white. it is okay if color is desaturated.", first for Clover's MCP viewer, then "do
  this everywhere. not just mcp. add a prop to the logo component that can disable this.",
  "call it `blend`", "make `true` default."). A logo is ink on paper: a box of one color,
  white most often, or nothing. `Provider/blend.ts` reads the paper from the logo's pixels
  (`paperOf`: the edge's middle color where at least half of it is opaque, else white
  under dark ink and black under light), and each logo's own SVG filter (`filterOf`),
  written into the `svg` after its `img`, out of the layout, keeps of each pixel how far
  it is from the paper, its most distant channel, as the share of ink there, in
  `--clover-color-primary`, which `Provider.css` gives the filter's `feFlood`: so the box
  goes whatever its color, and a theme's change needs no script. `mix-blend-mode` could
  not: it takes a white box out only on a light ground, and nothing in a frame of its own
  (an MCP App's) over a ground it cannot see. The `img` wears the filter through its
  `--clover-logo-blend` only once its filter is written, as Firefox hides an element whose
  filter is not there. `blend.ts` loads with the first logo to blend, as its `Logo` mounts
  (`loadBlend.ts`, held lazy by `build/bundle.test.mjs`), so a page with none loads none
  of it and a template's first view, on a resource with no logo, is as light as before.
  Its own pixels are read in its `load` event, before it is painted; where the page may
  not read them (another site's, sent without CORS, as an `img` asks), a copy is, through
  the Root's `request.fetch` where one is given (with none of the request's credentials or
  headers, as a logo is often another site's), else with CORS, the logo out of sight
  meanwhile (`data-blend="reading"`, opacity alone, so a link it names keeps its name) for
  `READ_WAIT` at the most, as it is while the code is still coming. One that cannot be
  read shows as published, never a guess that could make a light logo vanish on white, and
  so does every logo where the system forces its colors, as the browser leaves pictures
  there. The higher-contrast mode keeps the blend, its ink the text's color. A logo that
  fails to load draws nothing (`LogoImage`), as its `error` event tells; only a page
  hydrated from a server's markup, whose pictures can fail before Clover listens, decodes
  one with no size to tell. WebKit refuses to decode a picture the page's policy blocks
  before it sends that event, which took the logos away in Clover's MCP viewer in Safari,
  before it could load them through its server, until 2026-12-17.
- **Cue times** (Mat, 2026-10-26: "make sure cues in vtt transcripts and annotations on
  time use the same component. DRY"): `ui/Cue.tsx`'s `CueTime` and `ui/Cue.css`, the one
  time element wherever a row starts on a recording's time (Transcript cues, annotations
  in the list and the Canvas's menu, the player's tracks: `PlayerChapters`, in the
  player's muted white, a rule a step more specific than `Cue.css`, which loads after
  `Player.css`; Mat, 2026-10-26: "time ranges should be rendered like cues"), `formatTime`
  (`lib/time.ts`, the transport's; whole seconds, rounded down), the words beside it
  `clover-cue-text`, both baseline-aligned in a flex or grid row. The rows themselves stay
  their hosts' (a cue an `li` around its radio's `label`, an entry an `li` with rich
  content and its radio, a menu item and a Contents Range a radio's `label`, a Range on a
  recording's time `data-timed`).
- **Dates and times, one way** (Mat, 2026-10-29: "make sure these helpers are global for
  the whole project"). A date is `core/dates.ts` and `core/dates-format.ts`,
  framework-free: `readDate` reads an `xsd:date` or `xsd:dateTime` as written, every
  part kept at UTC, to the precision given or else to the one a `navDate` is likely
  written to (midnight on January 1 a year, on the 1st a month, any other midnight a
  day, else a moment); then, apart so a page loads them only where there is a date (Mat,
  2026-10-30), `formatDate` shows it in a language (`Intl.DateTimeFormat` at
  `timeZone: "UTC"`, in Clover's interface language, `cloverI18n.language`);
  `dateTimeOf` gives a machine the same (`datetime`, the sitemap, the Cookbook's JSON).
  `ui/NavDate.tsx` draws a `navDate` as a `time`, loaded on demand (`lazy`) by Items and
  About once `readDate` finds one, marked with its language where it is not the page's
  (`langWithin`); the Map's popup builds the same by hand until its own DRY pass. A time
  on a recording is `formatTime` (`lib/time.ts`): the transport, cues, chapters, an
  animation's frames, and Items' durations (their own copy until 2026-10-29, which
  rounded to the nearest second; they now count as the transport does). The two stay
  apart: every Canvas loads `lib/time.ts` up front, and only a place, an item or About
  shows a date (in one module, every player's first view carried the date's rules, 116
  B; on its own, the clock took one more request). The docs read `core/dates.ts` by
  relative path, as `docs/lib/compose/read-resource.ts` reads the content-state reader,
  never a copy: `docs/lib/figures.ts` (the Cookbook's checked day),
  `docs/lib/last-changed.ts` and `scripts/build-cookbook.mjs`. A new date or time
  anywhere in the project goes through these.
- **A press on a time plays** (Mat, 2026-10-26): `playFrom` (`lib/time.ts`) sets the
  time and plays if paused, a refused play left paused; used by a cue's press, a timed
  Range's on the Canvas playing, an annotation's in `Annotations` (on a Canvas in view,
  before `selectAnnotation`) and `CanvasView`'s `selectAnnotation` (menu, hotspot). The
  store's `selectAnnotation` and the effect that seeks a host's pick never play; nor do a
  Transcript find's steps (`seek(cue, false)`), nor an arrow key's move through radios
  (`ui/radioPick`'s `onMove`: `Annotations`' and Contents' `choose(…, false)` and a
  cue's `seek(cue, false)`, which go there with no `autoplay`).
- **A recording that cannot be sought yet is the Root's** (found 2026-12-02, as the arrow
  keys went through a Transcript's cues while its film opened from its still). A
  recording's element is there before it has loaded (`readyState` 0), and a time set on
  it then is lost: `applyTarget` (`Canvas/fromManifest.ts`) sets the time the recording
  was opened at as its metadata arrives, after any set meanwhile, so the keys ended on
  the fourth cue with the film at the second. Transcript's `seek`, and Contents' and
  `Annotations`' `choose`, use the element (`playFrom`, or its `currentTime` for a move)
  only once its `readyState` is past 0. Until then they ask the Root
  (`clover.goTo(canvasId, { time, autoplay })`), as they do for a recording behind its
  still: each ask waits for the metadata in its turn, so the last holds, a pick's
  `autoplay` with it. A pick also asks the element to play, in the press (`playFrom`,
  after the `goTo`): the Root's `autoplay` plays as the metadata arrives, by itself,
  which a browser may refuse (Safari), where a play asked within a press is allowed
  and starts once the recording can. An arrow key's move asks nothing of it. A new
  part that seeks a recording does the same. In tests,
  jsdom's element never loads: one a part may seek is `loadedVideo()`
  (`ui/testing/media.ts`). The e2e harness serves no film, so `radios.spec.ts` says its
  element has loaded (`recording`), or leaves it loading and sends `loadedmetadata`
  itself.
- **A cue is marked as a seek to it begins.** The Transcript follows `timeupdate` and
  `seeking`, when the time is already the one sought. Following `seeked`, the check
  stayed on the cue before until the frames arrived, seconds on a slow connection,
  while focus was on the cue a key had reached. Contents reads the time again as its
  `chosen` entry changes, and the chapters menu sets its own (`setTime`), so both mark
  theirs at once.
- **The wheel over accordion headings** (Mat, 2026-10-26) never scrolls the open box.
  Since the open section scrolls in a box of its own (2026-12-12), no script sees to
  it: the headings are outside that box, so a wheel over one scrolls what holds them,
  else the page, as any wheel does, and a pinch passes as ever.
- **A pane hands the wheel on at its ends** (Mat, 2026-11-05: "once it hits bottom. the
  window should begin to scroll … scrolling up should do the same"): the information
  panel's pane (`clover-template-panel`, and the Panel itself while it floats) and
  Document's thumbnails scroll within with no `overscroll-behavior`, so at their foot or
  top the next wheel or swipe scrolls the page, in every section, as do an open
  section's box and a held part's list, which set none either; so does Items' vertical
  slider (Mat, the same day), as `useScrollTrack` contains a row's overscroll alone
  (`overscroll-behavior-x`). Popups (the Canvas's menus, the pager's list) keep their
  `contain`.
- **Finding in a transcript** (Mat, 2026-10-26: "make vtt transcripts searchable. follow
  the same rules for lazy loading"). `Transcript` (`find`, default true; captions only):
  a `FieldPill`, Search's own, the same props, size and submit (Mat: "this is a generic
  search component"; Enter or the submit going to the match current and then on; in
  Search's own strings, "Search", "Result 2 of 7", "7 results", so no new ones; Mat:
  "use word search so we don't need to write more to i18n") and
  `Steps` over the cues; matches are found as typed, case aside (`toLocaleLowerCase`),
  marked with `mark`, the first current without seeking (nothing moves while typing), a
  step seeking as a press on a cue does. Cues are drawn `CHUNK` (40) at a time as
  Search's hits are, the playing cue and the current match always drawn. Cues share the
  list's columns (`subgrid`), so no `content-visibility` on them: its containment would
  take a cue out of the grid. `size` as Search's; the Panel's Search and Transcript
  sections ask for `small` (Mat: "make small the default size for both … on templates"),
  each part alone `large`. `sticky` holds the field as Search's does, the cues in a box of
  their own (`.clover-transcript-scroll`), the Panel's Transcript section and Document's
  aside asking for it (Mat: "go absolute as well like we do for content search"). A
  plain-text transcript, which has no field and no rows to take focus, is never held:
  it scrolls with what holds it, an open section's box being a tab stop.
- **A book's words in the Transcript** (2026-12-22, for the layout Mat asked for that day,
  "a book/document with transcript side by side"; until then it showed the text of a
  spread's first page alone, with no sign of the second's, and nothing for OCR). It shows
  every Canvas in view that has words, in the order the pages are read (`selectTranscribed`,
  `Transcript/pages.ts`, which the Panel's Transcript section asks too, so the two never
  differ): each a page's own files, with its own choice of them, else its OCR. Where
  several have some, each page's are a group under its Canvas's label (`headingLevel`), as
  Annotations names a Canvas's; one page's alone have no name, in the markup they always
  had. Of several recordings in view only the first's cues show, as only one plays.
  - Its OCR is the sets neither drawn nor listed to start (`selectRegionText`,
    `core/annotation-sets.ts`, made from `selectListedSets`), so no words are both in
    Annotations and in the Transcript: a whole page's transcription, and lines given with
    comments, are Annotations'. It is reading text, never rows (`regionWords.ts`), in the
    order the annotations are in: the coarsest granularity a Canvas gives and no other
    (where a selection takes the finest, "Selectable text"), a paragraph of its own by
    paragraph, a line of its own by line (`pre-line`), and by word, or where nothing says,
    joined with a space while their boxes share a line. Each language is marked (3.1.2).
  - A page of annotations still to load counts as words once the Manifest is known to have
    OCR (`referencedPages`), so the part and the Panel's section stay as pages turn, while
    a page known to have none has no section. The store loads each page of annotations
    once, and a file's text is kept (`loadVtt`), so turning back asks for nothing.
  - As pages turn, the words start at their first line in the box that scrolls them, never
    the page itself (`scrollerOf`), and where they turned while its section was closed, as
    it opens. A recording's follow where it plays.
- **A still Canvas's OCR starts hidden** (Mat, 2026-10-26: "at the ready and are only
  shown if search responds with a highlighting"). A set whose annotations all are
  `supplementing` alone, each on a region and no time (`isRegionText`, `core/annotations.ts`:
  OCR's lines and words), on Canvases with no `duration`, is not drawn to start
  (`startsHidden`, `core/annotation-sets.ts`); the hits a search draws are what show. Nor
  is it listed (`selectListedSets`: Annotations, and the Panel's Annotations section,
  "don't show supplementing annotations in this"), nor offered by the Canvas's menu
  (`selectUnlistedSets`, `unlistedPages`: those, and the search's hits, which Search
  lists; no menu control with nothing left, "applies up here as well"). The Transcript has
  its words to read (above). A whole page's transcription
  (Maktaba's, on the Canvas itself) is there to read: drawn and listed as ever.
  What is drawn and listed as hidden is `selectHiddenSets`: `hiddenSets`, plus those
  that start hidden and are not in `shownSets` (`setSetVisible` keeps both). A Canvas
  alone does the same with its own pages (`CanvasView.tsx`). Never a recording's text,
  and never captions: caption files (WebVTT) are left out of every set (`readBodies`),
  and captions and transcripts are read from the Canvas itself (`layout.ts`).
- **Map** (`<Clover.Map />`: one of the parts, `parts.ts` exporting it and its helpers;
  Mat, 2026-11-03: "export map so Clover.Map works". From `index.ts` instead it cost the
  Viewer's first view about 130 B, as an app's bundler split a template; a build drops
  it where no map is drawn, but source, as the docs and the tests run it, loads it with
  the parts.
  `@nulib/clover/map`, `src/map/index.ts`, a third entry, exports the same for pages that
  import from it; the docs write `Clover.Map`). Keep MapLibre small:
  - `maplibre-gl` is a dependency (Mat: the Viewer shows the map by itself, no prop, so
    the default path must resolve it), imported only inside the Map's mount effect, and
    only once its box comes within half a screen of view (`useNearViewport`, as a
    Canvas's images; Mat, 2026-10-27): a map far down a page, or in a tab not yet open,
    loads none of it. The map keeps its own loading status and alert, not the Body's
    `Loading` and `BodyAlert`, which would change how it looks and add bytes (2026-10-27).
    `bundle.test.mjs` asserts no entry imports it statically, that an app's page that
    draws no map ships none of it (`bundleAsConsumer`: the package's own graph reaches
    `Map` through the parts, as an app's tree shaking does not), and that the Viewer's
    Map tab is a lazy chunk; `@allmaps/*` is on the forbidden list (422 kB gzip). The size table
    has "Map, before MapLibre" and "MapLibre, on a map" (MapLibre's chunks only).
  - **No Map section by default** (Mat, 2026-11-13: "if we have navPlace or georeference
    annotations. no longer render a Map section. INSTEAD, put these annotations in the
    Annotations section. DO NOT OPEN A MAP in the section"; a draft to fine-tune). Where
    `core/geo-detect.ts` finds a georeference (`hasGeoreferences`, a look, not a read),
    Annotations lists the georeferenced images as it lists every annotation, by sheet
    (Mat, 2026-11-16: "make it so georeferencing annotations are handled by Page on other
    items. don't categorize these annotations differently. do leave the map … map icon",
    then "don't organize by motivation. always just organize by sheet"; first, in a list
    apart under no title of Clover's, from 2026-11-13): under their Canvas's label, before
    its annotations. `Annotations/Places.tsx` (lazy, with `core/geo.ts`, through
    `useLoaded`) gives them with their Canvases (`placesOf`) and draws each row
    (`PlaceEntry`), keyed as the map's list keys them (`overlay-<id>`), each its picture
    with the map's pin over its corner (Mat, 2026-11-13: "overlay map icon in corner of
    thumbnail"), marked picked while the map shows it. They are never annotation entries:
    the Canvas never draws them, so the list's toggle leaves them and lights only what it
    hides (`:not(.clover-annotations-place)`), and a list of them alone has none. Places
    (`navPlace`, a resource's property, never an annotation) are About's, after its
    summary and before its metadata, "Place" over them as a metadata label is, never a
    heading that would claim the metadata after it ("move navplace to the About tab. like
    how we have navDate", then "put this after the summary. before metadata";
    `Panel/NavPlaces.tsx`, lazy, where the Manifest or a Canvas in view has one): the
    Manifest's and the view's Canvases', keyed `place-<index>` among the Root's places
    (`navPlaceOf`, as the Root's map reads them), the Collection's own skipped
    (`countPlaces`), and another member's, and an annotation's, which its annotation
    lists. A press goes to the row's Canvas and emits its key on the Root's `place`
    channel; the connected Canvas counts each ask (`askedPlace`) and opens a place box of
    its own (`Canvas/PlaceBox`'s `asked`) swapped from the start, before it paints: the
    Root's map (`useRootMap`, beside `MapView` in `MapView.tsx`, so the box never reaches
    the list), framed on the key by `MapView`'s `focus` (after the view's own framing, so
    a sheet of two maps frames the one asked for), a place marked picked with no popup, as
    its row names it (`markPlace`; Mat, 2026-11-13, "Map over the Body": the popup and its
    picture covered the place).
    Close, Escape or another popup put it away and emit null; the box gives focus back to
    what asked, else, where that went with what held it, to the button whose
    `aria-controls` names that (`backTo`; WCAG 2.4.3), once it has gone (`ui/focusSoon`,
    frame by frame), as the Canvas's controls are out of sight under an expanded map. The
    place box is Document's standard (Mat, 2026-11-15: "default should be treated the same
    as document. this is the standard for maps now"): small, an `Inset` drawn in the
    Canvas, placed by `Inset.css` under its controls (`--clover-canvas-controls-end` where
    a template moves the row's end), Close its action; expanded (`data-swapped`), the map
    fills the Body, its zoom row ending where the Canvas's row did
    (`--clover-map-controls-right`), the page's picture in an Inset in the map's box
    (`Thumbnail` of its `owner`, else the Root's Canvas), no Close, and every child of the
    Canvas but the box out of sight once the map has come in (`Body/Caption.css`), but the
    annotations control, the row's last over the map, its menu opening over it (Mat,
    2026-11-19: "annotations toggle should come over to the map view as well. keep it in
    same location as it is elsewhere"; the map's zoom row ending a control before it); so
    expanded, a box is the Body's view, no popup (`useOneOpen` only while small). An
    annotation picked while one fills the Body, in that menu, Annotations or Search, closes
    it, bringing the Canvas back framed on it (Mat, 2026-11-19: "Bring it back";
    `bringBack` in `CanvasView`, on the menu's pick and as the Root's selection or `refind`
    changes, never as it mounts), rather than trading back into its box, a popup, which
    would close the menu the pick came from, focus with it; a picked annotation's own
    place (`place-of`) goes as another is picked. Each box
    gets its own `swapped`, and focus follows a swap to `swap-<id>`, its Expand map or the
    picture's Collapse map, frame by frame until it takes. Where the panel lies over the
    Body (a phone), `PanelPane` puts it away as a place is asked for, focus to its toggle
    and on to the box's first control as it opens (`useAwayForPlaces`, its asked box
    marked `data-asked`), unless focus has gone elsewhere meanwhile; the Default
    template's first load carries it, so keep it lean (no `?.`). A Panel offers the Map
    section only where `sections` names `map`, and then Annotations lists no georeferenced
    images (`places={!has("map")}`). Document, likewise (`usePanelSections(panelSections)`),
    shows an asked place on its own map over the pages (`ExpandedMap`, `data-asked`): its
    live Canvas, its map control off, answers no
    ask (`CanvasView`: no asked box where `controls.map` is false, the layout around it
    showing the map), and `Clover.Map` follows the Root's `place` (`ConnectedMap`'s
    `useAskedPlace`), so a template needs only its key. Its aside stays beside the map, and
    on a phone goes, focus on to the map (`useAwayForPlaces`, now
    `templates/shared/useAwayForPlaces.ts`, exported from `@nulib/clover/templates` as
    every helper a template imports from `shared/` is, returning what had focus as the
    place was asked for); Close and Escape give focus back to it, else to its section's
    button; an annotation chosen in the aside puts the map away. Its zoom row is at its
    top end, where the Map has it and the full viewer has the Canvas's controls (Mat,
    2026-11-14: "put map controls in top right. like we do for canvas controls."; centered
    at its foot from 2026-11-13). The full viewer's row ends with a Map control of
    Document's own (`mapControl`, a child of the Body, which the Canvas puts in its row;
    the Canvas's own stays off, `controls.map: false`), where the page has map data
    (`canvasHasMapData`), else the Manifest a `navPlace`, as the Canvas's own control
    shows in Default (Mat, 2026-11-14: "add the map icon back if canvas has geo data
    (navplace/georeferencing annotation) this should toggle the inset on/off"): it shows
    the map in its box over the pages (`mapOn`, framed on all it maps, while the resource
    has map data), `aria-expanded` and `aria-controls` on it, and puts it away, focus kept
    on it; Close gives focus back to it. Among the pages the Canvas has none (2026-11-09).
    The map shown is one of Clover's popups (`Clover.useOneOpen(mapShown, putMapAway)`),
    as the Canvas's place boxes are: a place picked on the page (Cookbook 0139) puts it
    away, and it puts that place's box away, focus left where it is (Mat's preview,
    2026-11-15: the two lay in one place, the map's Close under the other; WCAG 2.4.11).
    Either box hangs `s` under the controls at its end, their Tips over it, as over the
    Canvas's own popups (Mat, 2026-11-14: "This is a little too far off the controls
    above it."; clear of the Tips for an hour before): a Tip cannot lie over a box outside
    what holds it (the Canvas's isolated stacking context; the map's box,
    `container-type: size`), so each box lies inside: the page's picture in the map's box
    (the Map's `children`, drawn there, z 1, under MapLibre's controls), and the map, in
    the full viewer, in the Body (its `Inset`'s `container`: `"body"` in the full viewer,
    else the main pane; Mat, 2026-11-14: "Yes, add it"), placed by the Inset there, z 1,
    under the Canvas's popups (z 2) and controls (z 3); the Canvas's own then go under the
    full map, and the full viewer's row, once the map is in (`data-map-in`, which the map
    says on what it covers, `Map/useMapHost.ts`): the Body's
    whole, where a page's renderer shows the page (N78). Templates
    import only React, the parts and `shared/` (`templates.test.tsx`), so a portal is the
    Inset's, never the template's. It
    has no Close of its own over the pages: the page's picture in a box at its top end
    (`Clover.Thumbnail of="canvas"`), Collapse map, trades
    the two ("remove this. in the top right corner, show the image inset into a box. like
    we do on default viewer for the map control overlaying the image. one should be able
    to swap between the two"), with Close after it, as the map's box has after Expand map
    (Mat, 2026-11-16: "include close button here as well"; the Canvas's map box's picture
    too), which puts the picture away, never the map (Mat, 2026-11-19: it "is toggling the
    body and not closing the inset as expected"; `useMapPutAway`), and the map's Image
    control, at the end of its zoom row, puts the picture away and
    brings it back (`held` in `MapView`, for any `children` while the map can be moved;
    "add an image icon above that toggles inset like we do for the map inset on and image
    itself"), as the Canvas's Map control does the map's box. Under the pointer, an Inset
    lights its expand button too ("hovering the inset pane to expand should also make
    focus/hover state the expand button", `Inset.css`): the map in a box over the pages (`inset`, `data-inset`), as
    the Canvas's map box is over the Body in Default, with Expand map and Close, the
    pages in sight; one map throughout (the second child, whatever comes before it), its
    resize keeping its center, the place asked for; focus follows each swap
    (`${id}-map-swap`). It comes in seamlessly (Mat, 2026-11-13: "make the load in
    seamless/smooth ux, even if it takes a millisecond longer"): out of sight
    (`visibility`, by `[data-map-host]:not([data-map-in])`, `Map.css`)
    until its map is ready, the pages still there and in reach with Clover's loading bar
    (`.clover-loading`, in the map, whose own `visibility` shows it) over their top, then
    it fades in, and the pages and the full viewer's own controls go 200ms on, once it
    has (at once where less motion is asked for); the phone's hand-off waits for it to
    take focus (`useAwayForPlaces`, ten seconds). `MapView` starts MapLibre on what it
    frames (`start`: the place or image asked for, else everything, as its framing and
    `focus` effects will), so `load` is of that view, never the world first. The arrival
    is the Map's own (Mat, 2026-11-13: "make the smooth load part of the Map component
    so we don't reinvent things for every composition/template"): ready (`data-status`,
    `onReady`) only at MapLibre's first `idle` after its framing and `focus` effects in
    the same commit (`settled`, with a `triggerRepaint` so one comes, and `DRAWN_BY` if
    none does), its drawing transparent and Clover's loading bar over it until then,
    fading in (`Map.css`); a box laying a map over other content says `data-map-host`
    and waits out of sight, the map's bar showing through (`visibility`, which a child
    can undo, never `opacity`), fading in as its map is ready, and what it covers keyed
    on the same ready (the Canvas, `Body/Caption.css`; Document's pages). Measured on
    0318 in Chrome with the GPU: the fade's 200ms whole, no long task at ready. Headless
    Chromium draws WebGL in software, and its first composite of a map shown reads it
    back (`GLES2::ReadPixels`, 1.2s): measure smoothness in Chrome (`channel: "chrome"`).
    The asked box reports its map's ready (`onReady`) so the Canvas keeps its view's
    controls until then (`away`). After its first view a map glides (`frame`'s duration,
    `animationDuration` in seconds, as the Canvas's `options.animationDuration`; Mat:
    "the animatie/glide should be a prop … name props the same"), never where less
    motion is asked for: the view's images, a place or image chosen or asked for.
  - `navigable` (Mat, 2026-11-13, named as the Canvas's `options.gestures.navigable`):
    false keeps a map where it frames, MapLibre's handlers off (`dragPan`, `scrollZoom`,
    `boxZoom`, `doubleClickZoom`, `keyboard`, `touchZoomRotate`), its canvas out of the
    tab order, its zoom buttons and credits hidden (`data-navigable`), and its own place
    handlers quiet (no names, no choosing), a press its host's. Every small map box is so
    ("in all cases of this map popover, do not show annotation popovers … this map should
    not be zoomable. it should just expand or be closed. and click anywhere by the X to
    close would expand it"; "don't show credit on these small inset maps"): the Canvas's
    (`PlaceBox`, `navigable={swapped}`, a press on it but its buttons swapping it), and
    Document's in its box. Its credits come back as it can be moved: a map kept so for
    good needs its basemap credited on the page.
  - `Inset` (`ui/Inset.tsx`, public in the parts; Mat, 2026-11-14: "we should think about
    this inset a utility component used for many cases. it holds a thumb, and expands
    targeted content"): a thumb in a small box, a press anywhere but its buttons
    expanding it, its expand button (one glyph everywhere: "keep icon consistent for
    expanding the inset"; a frame open at its upper right, a box at its lower left, and an
    arrow from the opening down to the box: "do the opposite icon. one point to bottom
    left.") and its host's controls in its corner, ringed under the pointer
    as Items rings an item ("the outline should be the same as well on hover"), 14rem
    wide at most, its thumb 10rem tall at most, `xs` round it. `expanded`, it holds its
    content plainly in the same shape, so a map in it is never remounted (its content is
    always its first child: a change of shape remounted it). Given a `container`, it
    lies there through a portal into a node of its own (`display: contents`, before a last
    `figcaption`), which it moves from one container to the next, so what it holds is
    never made again; until one is known, it shows nowhere. `"body"` is its Root's Body:
    the Body tells its Root its box as it mounts (`clover.body`, a channel, as `media`
    holds the playing video; a few bytes, as every template's first view has a Body), and
    the Inset, loaded only where it is used, finds the renderer's box in it
    (`:scope > .clover-canvas`, a Canvas's, Timeline's or Scene's, else the Body's own)
    and follows it as the renderer changes (a `MutationObserver` on the Body's children).
    There it places itself unless a page's styles do (`Inset.css`,
    `:is(.clover-body, .clover-canvas) > * > .clover-inset`): its top end, `s` under the
    controls, z 1. As an element, `<clover-inset>` (`elements/inset.tsx`;
    Mat, 2026-11-15: "inset can land in this PR") is native, as `<clover-read-more>` is: the
    element is the box (its `clover-inset` class), the page's children its thumb, its
    expand button (`InsetExpand`, shared with `Inset`) drawn after them with the page's
    `slot="actions"` controls `Placed` after it, its press listener attached at layout; it
    lies where it is written (no `container`), and `<clover-map>` takes no children yet.
    Its label's language is `label-lang`, on its button alone (`lang` on the element would
    mark the page's thumb too), and with no `label` it is its children alone, no box and
    no press, as nothing would be the keyboard's way in. The Body tells `clover.body` the
    last of its Root's Bodies still mounted (`boxesOf`), never null while one is.
  - Never a rule whose last compound has no class, id or attribute to key it (`> :not(…)`,
    `:not(:has(…))`): the browser tests it against every element in every style pass. One
    hiding a swapped Canvas's children cost 45ms a move through 1,000 Canvases (the timing
    spec, 2026-11-15); hide the Canvas itself (`visibility`, which its children inherit)
    and show the box in it, as `Body/Caption.css` and Document's map do. After a `:has()`
    it costs more still: Document's aside's `:has(> [data-sticky]) > :not([data-sticky])`
    slowed every page with `templates.css` or `base.css`, about 50ms a press of Next in the
    timing spec, matching nothing in the Default template, until it named the head it sets
    (4.14.6 to 4.14.9; 2026-12-12).
    Document's two boxes are Insets ("make sure they are using the same component", "it
    should be same wrapping component"): the page's picture over the map, and the map's
    wrapper itself, expanded over the pages and small in its box. Its toolbar marks About
    for a page's place and Annotations for its georeferenced image (`usePageMarks`'s
    `mapped`).
    The full viewer's way back is two arrows pointing at each other on the diagonal
    ("let's do a youtube still expand collapse two arrows pointing at or away from
    eachother diagonallly"), and Full screen the same two arrows: out to enter
    (`FullScreenGlyph`) and in to exit (`ExitFullScreenGlyph`), each a module in
    `ui/glyphs/` and exported, so the way back is Exit full screen's own glyph
    (`Clover.ExitFullScreenGlyph`; Mat, 2026-11-22: "make back to pages and exit full
    screen the same. use back to pages.", then of Full screen, "I like B · Back to pages,
    turned out"; four arrows, one to each corner, from 2026-11-13: "it should be four
    arrows. all directions"). Regular, their solid heads 80 (Mat, 2026-11-21: "this feels
    too bold compared to others"; bold from 2026-11-11), the heads pointing in and the
    tails pointing out 76 apart across the middle (82 until 2026-11-22, off the golden
    scale). Exit full screen's labeled button (`ui/ExitFullscreen.tsx`) and the
    transport show the same two. Expand (`ExpandGlyph`, an Inset's and Document's Expand
    map) points in with Exit full screen's top-right arrow, in Reset view's frame, the
    viewfinder's square and corners (Mat, 2026-11-22: "yes option 2", then "this is good
    design normalization"; an open head and a square-cornered frame before), held to the
    arrow by `ui/glyphs/Expand.test.tsx`.
  - An asked place follows the view (Mat, 2026-11-13: "toggling canvases in expanded map
    mode doesn't toggle map"): `useRootMap`, as the view changes, asks for the new
    Canvas's place, else its first georeferenced image, where what was asked was a
    Canvas's, never as a map first shows; a place of the Manifest's, or a member's,
    holds. Emitted once on the Root's `place`, so the map, About's pressed place and
    Annotations' chosen image move together.
  - About's places (`NavPlaces`): each name a button underlined as About's links are, in
    every state (Mat, 2026-11-13: "don't bold this on click", "normalize"; the place the
    map shows is `aria-current` and the map's mark, never a look of its own), then its
    coordinates, latitude then longitude to four places, its middle for a shape
    (`middleOf`, `core/geo.ts`), after the map control's pin, the pin `primary-muted` at
    half strength ("can this be more muted"; decorative, its row in the contrast guide),
    the figures a step smaller, in `<bdi dir="ltr">` so a page written right to left keeps
    their order.
  - The place box's swap (Expand map, Collapse map) keeps what the map shows: `reframe`
    reads its bounds as it is asked, before MapLibre knows its new size, and its observer
    fits them at the new size (`kept`), where it framed every place and sheet before (Mat,
    2026-11-13). Swapped, the Canvas's own children, its controls, viewport and notes
    (`BodyUnloadable`, `BodyNote`), are hidden with it (`Body/Caption.css`), never over the
    map.
  - Put back in its box (`navigable` turned false), as the page takes its place again in
    Default's map box and Document's map alike, a map lets go of the place it named or
    picked, and the Root of an annotation picked or pointed at on it, a place's or a
    georeferenced image's (`onLetGo`, from `useRootMap`); another annotation picked stays
    (Mat, 2026-11-16: "the toggle back to image after having an open map retains the
    active/focus on the annotation. unset these annotations during this toggle back").
  - The Map section, where named, lazy-loads `RootMap` from
    `components/Map/ConnectedMap.tsx`, beside `ConnectedMap`, the maps that follow a Root
    and list (`MapList`, handed to `MapView` as `List`). `MapView.tsx` (the view, and
    `GivenMap`, which the Canvas's map box draws with) never reaches the list: a module a
    first load holds keeps every export a reachable lazy chunk uses, so a Canvas that
    could reach Items through it carried Items' needs up front (+0.6 kB, 2026-11-12).
    Neither module may import `Root` (the standalone
    `iiifContent` wrapper is `LoadedMap.tsx`, lazy from `Map.tsx`, map entry only, so a
    map handed its places carries no loader): a lazy chunk importing `Root`
    made esbuild hoist `Root` and the core into a standalone Canvas (35.6 → 43.7 kB). It
    shares as little as it can with the parts: it builds its overlay URL itself
    (`components/Map/overlayImage.ts`, imported only to draw an overlay), not through
    `core/thumbnail`. What remains is esbuild's chunk
    overhead, about 0.7 kB on a Canvas.
  - The worker URL is global, as MapLibre's is: `setMapWorkerUrl` (`core/map-config.ts`),
    exported from both entries; a standalone `Map` also takes `workerUrl`.
  - `core/geo.ts` reads navPlace (Collection, Manifest, Canvas, annotation `navPlace`,
    GeoJSON annotation bodies) into flat features (`title`, `canvasId`, simplestyle keys;
    MapLibre stringifies nested properties), and georeferencing annotations into
    `Georeference`s, memoized on the Manifest.
  - Georeferences are drawn the basic way, with no Allmaps: the least-squares affine fit
    of the control points in Web Mercator (exact for three) maps the image's corners, and
    the image (about 2048 px, asked as its `info.json` allows, `overlayImage.ts`, drawn on a
    2D canvas) is a MapLibre `canvas` source under the places. It is asked for through
    the page's `fetch` where the request has one, with the request's settings, and
    decoded from the answer (`createImageBitmap`); else, and where that gives nothing
    to decode, as an element with CORS, as before 2026-12-10. Drawn whole (Mat,
    2026-11-16: "for georeferenced images. show the full image. draw the line. but then
    partially obscure the part outside the line, make it semi transparent"; clipped to its
    SvgSelector mask before): the map inside its mask at full strength, the rest (margins, a
    title) at 38.2% (`BEYOND_MASK`), the outlines drawing the line between. Every other
    map laid is cut out of that faded part where it lies on the ground (Mat, 2026-11-16:
    "if the semi transparent part intersects another georeference point, just mask it
    entirely"), so the fade shows over the streets alone, never over a map (`shareOf`
    undoes the fit by the corners, exact in Web Mercator); and the other maps on its image
    (Sanborn's Sheet 28, two; the same Canvas, else image service, `imageOf`) where they
    are printed, as each is laid where it is by its own overlay and, warped as this one,
    would stand where it is not. Two faded parts meeting over the streets both show. An
    image laid before another is not drawn again: the later lies over it, its map opaque. The drawing is `overlayImage.ts`'s `drawOverlay`, loaded only to lay an image (in `MapView` it put about 130 bytes on the Map's first loads), its image's cross-origin setting handed in, as importing `sendsCredentials` there put it in a chunk every element page shares.
    A `transformation` of `helmert` is fitted as a similarity instead (`helmertTransform`,
    exact for two points, the image's y read mirrored so a scan is never flipped; Mat,
    2026-11-12, for mapsnap's fits); every other is the affine fit.
    Needs CORS on the image. No TPS, no tiled overlay: document, don't add.
  - A map frames an overlay by its mask where it has one (`boundsOf`): a sheet of several
    maps is fitted map by map, and the whole sheet by one inset's fit lands far away.
    Overlays are framed whole, as close as zoom 19 (`OVERLAY_ZOOM`), places alone no
    closer than 12, an outline too, however small, as one asked for from Annotations is
    (Mat, 2026-11-13: "Keep zoom 12", shown the campus's outline 10× farther out than its
    sheet); a `zoom` given caps both.
  - **No place opens under a control** (2026-12-21; `ACCESSIBILITY.md`, N69). A map leaves
    32px round what it frames (`ROOM`), and where that puts a place under one of its
    controls, more at the side the control is on: `roomFor` (`Map/room.ts`, loaded with
    MapLibre) works out where MapLibre would put each place and picks, of the rooms that
    clear every control, the one that frames them largest. The controls' boxes are read as
    they are laid out, never a figure for their size: the zoom row with its gear and Image
    control, the credits' ⓘ, the Allmaps link, and the buttons of an `Inset` the map is in
    or holds. A new control over a map is a `button` or a link in one of `CONTROLS`' boxes,
    or is added there. Each framing of places hands `frame` its features; an image alone
    hands none, so it fits as it did, as a lone point stays in the middle. The first
    framing is made before a tile is asked for, and made again at `idle`, out of sight,
    where a control came since (the credits come with the basemap's sources), so nothing
    moves once a map is `ready`. `reach()` is how far a point's marks go, so a wider mark
    in `addPlaceLayers` widens it.
  - **The current and the chosen point lie over every other** (Mat, 2026-12-21: "make it so
    the active map annotation point is always above other annotation points").
    `addPlaceLayers` lays the points, then a second pair of layers over them (`ACTIVE`,
    `ACTIVE_EDGE`) where only those two have a size, as MapLibre orders a layer's points
    by nothing a feature's state can change. A press is one handler over every layer
    (`CLICKABLE`), which takes the topmost place, so it chooses the point that is seen.
  - Georeferences given as the content (an Annotation alone, or AnnotationPages or an
    AnnotationCollection of them; Mat, 2026-11-12) are never shown as annotations or read as content states:
    `core/georeference-content.ts`, a chunk of its own, reached from the chunks that
    already read such content (`follow-content.ts` for one alone, `annotations-content.ts`
    for pages; `core/load.ts`, which every Viewer loads, carries none of it), opens what
    they target and lays
    each on its Canvas in a page of its own (`#georeferencing-n`), so everything that
    reads a Canvas's georeferences draws it. It opens the Manifest a target names (its
    Canvas's `partOf`, or its image service's Canvas's, as Allmaps writes them), finding
    the Canvas by id, else by the image service it paints; where none is named, or the
    Manifest cannot be fetched, a Manifest made of the Canvases given whole, else of the
    image services targeted (each a Canvas the size the annotation measured, its image the
    full size at full size, which every level delivers, a fallback only). Other
    annotations on the same pages stay sets, as before.
  - Inside a Root the Map overlays the view's Canvases only (memoized, or the map is
    re-framed under the reader on every render); standalone `iiifContent` wraps a Root
    with `annotationPages="all"`. Pressing a feature with a `canvasId` goes there.
  - Under the map, Items lists each feature and each overlay drawn (`MapItems`, lazy
    with Items' code; Mat, 2026-11-12: "Map wouldn't have `list` boolean. it would be
    `items` and the enum or false", then "Items draws it all"): `items`, one of Items'
    layouts (`list` by default, `grid`, `slider`, `masonry`) or `false` for none, as the
    Viewer's `items` is; a listbox named "On the map" (`mapItemsLabel`), never a landmark
    (`as="div"`: the map is the region), its options doing what a click on the map does
    (frame, popup with the title's `lang`, `onSelect`, `goTo`). The one selected is the
    one last chosen, else the first on a Canvas in view (only scope "view", a host's
    Root, passes `current`). A place is named, dated and pictured as its popup is; an
    overlay is named by its label alone, never its kind (Mat, 2026-11-12: "Georeferenced
    image" taken out, its string with it), one with no label numbered after the places,
    several of one name told apart by their place among it, as figures ("Sheet 21 2 / 3")
    (`overlayItems`, which Items' `of="georeferences"` shares). The Canvas's map box
    passes `items={false}`, naming its one place itself; Document's map hides the list
    until focus is in it (`.clover-geomap-items`, Mat, 2026-11-09).
  - On the map, a place is marked as Items marks an item (DESIGN.md §3; Mat, 2026-11-15:
    "try to look at how we do inactive/hover/focused/active treatments elsewhere. we
    should be consistent"), as its images and its list already were: hover, picked and a
    linked annotation had one look, so a place pointed at read as the one chosen. Feature
    states, read by `addPlaceLayers`' `CHOSEN`, `CURRENT` and `POINTED`: the map's own
    `hover` and `picked` (pressed, chosen from the list, asked for), and from React
    (`MapView`'s marks, by `markKey`) `pointed` (its annotation the Root's `highlight`, or
    its row pointed at or focused, `rowPlace`), `chosen` (its annotation picked) and
    `current` (a Canvas in view's own place, or the open member's, never an
    annotation's). Pointed at, the accent at half strength in the wider dark and light
    lines; current, whole; chosen, whole and the area tinted 8%. Every state keeps the dark
    edge and light line, which hold 3:1 over land, park and water whatever the accent; the
    accent alone is 3.1:1 on Liberty's water. The Canvas's map box shows only the view's
    places, so marks none current.
  - A point at rest is filled as an inactive control is (`ui/Button.css`), the controls'
    dark fill (`--clover-color-control`, `control` in `colorsOf`) in its light ring and
    dark edge (Mat, 2026-11-15, shown that its accent dot looked marked beside a place
    truly marked; light for a day, then 2026-11-16: "inactive ones should be more of the
    dark token, look more like inactive buttons"): `POINT` the controls' fill, or its
    feature's `marker-color`, the accent when `WHOLE`, as a control takes it; `POINT_EDGE`
    its dark edge alone at rest, no accent under the dot, and marked the accent's band,
    half while pointed at. An image's point (`Annotations.css`) and the seek bar's are the
    same, the controls' fill at rest and the accent while active. Its ring is the
    controls' glyph color and its edge their fill (`glyph` and `control` in `colorsOf`;
    2026-12-08), never `light` and `dark`, a page's `secondary` and `primary`, which its
    dark mode swaps: the rule below for round controls, with why.
  - One mark for each Canvas (Mat, 2026-11-15): a Canvas whose images the map lays
    (`imaged`, every overlay's Canvas while `overlay` is on) is marked by their outline
    alone, its own place never `current`. Sanborn's Sheet 115 has a place worked out from
    its image's fit, on the image's edge, where the place's band and the image's outline
    stacked into one heavy line. Pointed at or chosen, the place is still marked.
  - `overlays="all"` (Mat, 2026-11-12) lays every Canvas's overlays in a Root, not only
    the view's; standalone, every one already. Pointing is the Root's (`highlight`): an
    overlay pointed at on the map or in its list is emitted, and one emitted elsewhere
    (Items' `of="georeferences"`, a page's own list) is outlined at half strength and its
    item lit; a place's annotation lights its item too. Choosing an overlay in the list
    goes to its Canvas where the Root has it, and so does a press on an overlay on the map
    (`chooseSheet`, the pointer a hand over one; Mat, 2026-11-12: "document how the user
    would click to zoom"). Laying more than the view's, the map opens on them all, then
    follows the view: as the overlays on the Canvas in view change, it eases to them
    (`inViewKey`), so one chosen in Items beside it is framed; laying the view's alone, the
    extent's change frames them already, so the templates' maps are unchanged. So a page
    may list the sheets itself: `items={false}` beside `Items of="georeferences"`, or its
    own list from `georeferencesOf`, `clover.goTo` and `clover.highlight` (the Map page's
    first example, and its "Customize layout"). Where georeference annotations are the
    content (`isGeoreferencedContent`, a symbol `georeferenceContent` sets on the
    Manifest), the Root's maps lay every sheet by default, the Canvas's map box too
    (`PlaceBox`, reading the Root's Manifest, its view's Canvases `current`);
    `overlays="view"` keeps the view's (Mat, 2026-11-12: "in the map inset, we should see
    all items, with the active one selected", "same for in the main view"). A choice made
    on the map gives way as the
    view moves elsewhere (`viewKey`; Mat, 2026-11-12: "clicking one and then hitting next
    shows multiple"), so one sheet is outlined whole.
  - `outlines` (Mat, 2026-11-12: "add ability to toggle on/off annotation outlines,
    default it false. if true, it would show a control", then "can it be a pop out menu
    like Controls are for image canvas? I want more options. maybe do a gear?", "do not
    include the + - in this tray", "add ability to turn off the accent outline on
    selected item as well"): the map's options, behind a gear after the zoom controls, a
    MapLibre control group of its own that React draws into (a portal). The gear is a
    disclosure (`mapExpandOptions`, `mapCollapseOptions`), its tray a group named
    `mapOptions` before it, as a Canvas's tray before More (`Canvas/ImageControls.tsx`,
    whose look `Map.css` repeats), so it never moves and keeps focus; Escape in the tray
    closes it, after the focused option's Tip goes (one Escape closes one thing), and the
    map's own Escape steps in only with a place named or picked. Its toggles take
    `aria-pressed`, pressed drawn as Document's open section is (Mat, 2026-11-12: "treat
    select like we handle the controls on Document top right menu. selected should be
    accent"): the accent, ringed inside in the glyph's white (the ring the cue beside the
    hue, WCAG 1.4.1), focused a two-tone ring round it besides: Outlines (`mapOutlines`), off to start, draws every overlay's edge
    (`OUTLINES`) in the controls' dark color, 1.5px, over the images (each added under it
    however late) and under the places and the accent outline; Selection outline
    (`mapSelectionOutline`), on to start, takes the accent's outline away. A new map
    option joins the tray, offered by a prop of its own or `outlines`. Offered by default
    since 2026-11-16 (Mat: "show that dropdown by default for georeferencing annotations
    that are not points. the option should be shown always. it should only show on the
    full expanded map"), where 2026-11-12 had it off unless asked: `offered` in `MapView`
    takes `outlines` (now default true), `navigable`, `overlay` and an overlay to outline,
    so the map over the Body has it once expanded and the small box never;
    `outlines={false}` shows no gear. Outlines itself still starts off. The tray is none of
    Clover's popups (`useOneOpen`): the map is often held by one, the Canvas's map box or
    Document's map over the pages, which its opening put away, gear and all (2026-11-16,
    found as the gear first showed in Default).
  - `allmaps` (Mat, 2026-11-12: "a view in allmaps button", "integrate allmaps branding",
    then "look at their packages for a logo. keep it an svg if possible and small. let's
    not go the plugin route", "I'd like the logo to be within a map. never on white"): a
    link, "View in Allmaps" (`mapViewInAllmaps`), to Allmaps Viewer
    (`https://viewer.allmaps.org/?url=<address>`), in a new tab, off by default. It is no
    option, so it is not in the gear's tray: a round control of its own at the map's
    lower corner at its start, where a basemap's own mark sits (a MapLibre control group
    React draws into, as the options'), so Allmaps' mark is always over the map and on
    the controls' fill, never on the page's ground. The mark is the one-color logo
    `@allmaps/ui` ships (`allmaps-logo-inverted.svg`, MIT), one path in `MapView.tsx`
    (`AllmapsMark`), in the glyph's color; never Allmaps' two-tone logo, whose white would
    meet a light basemap. Offered only where Allmaps can open what the map shows by an
    address: the document georeference content was read from
    (`georeferencedContentAddress`, `core/geo-detect.ts`: an Annotation's or an
    AnnotationPage's, never an AnnotationCollection's, whose pages are several), else an
    annotation Allmaps hosts (`https://annotations.allmaps.org/`), the one chosen, else
    the first. Another annotation's `id` is no address to count on (mapsnap's answer 404),
    and Allmaps Viewer fetches the address itself, so it must be public, with CORS.
    `@allmaps/*` stays on the forbidden list: no plugin, no Allmaps code.
  - The overlays chosen are outlined in the accent (`OUTLINE`, Mat, 2026-11-12: "draw
    bounds on selected annotations, use accent … as an outline so it is slightly offset",
    then "make sure outline has higher z than other items"): 3px, its middle 2.5px
    outside the mask (else the corners), as Items rings an item, the ring wound so
    MapLibre's `line-offset` falls outside, and over every other layer, each overlay
    added under the places however late its image arrives. Chosen: the last pressed in
    the list, those on a Canvas in view (`current`), one whose annotation is picked.
  - Each overlay's item shows its picture (Items' own, as an annotation's region shows:
    Mat, 2026-11-12, "be responsible and get a small one"), cut to its mask's box as
    shares, else, where the server cannot cut (mapsnap's level 0), the whole sheet at a
    size it lists (`orWhole`, `core/thumbnail.ts`); never a full image without a service.
  - Pointing lights both ways (Mat, 2026-11-12): a place or an overlay under the pointer
    on the map lights its row (`data-highlighted`, the rows' tint; overlays found by
    ray casting their ground, as they are rasters MapLibre cannot query), and an overlay
    pointed at, on the map or at its row (or its row focused), is outlined at half
    strength, as Items rings an item under the pointer (`--clover-accent-ring-hover`).
  - More than four overlays drawn together ask smaller images (`overlaySize`: about four
    at 2048px all told, never under 768px), so an AnnotationPage of sheets never holds hundreds of MB
    of textures. It is the map's text alternative and the keyboard's way
    to its places (WCAG 2.1.1, 1.1.1). Only scope "view" (a host's Root) passes
    `current`: a standalone `iiifContent` map has no view, so it marks no place current.
  - MapLibre's canvas is the map's one region, named `mapLabel` by `aria-labelledby` a
    hidden copy marked with its language (MapLibre's own English `aria-label` taken
    off), and in a Root the page names, then by it ("Map 1 / 2"; "Views side by
    side"). Its `aria-describedby`
    points to a `hidden` count (`mapPlacesListed`), never to the list itself, which would
    read every name run together. `RootMap` passes `landmark={false}`, which makes the
    canvas `role="group"`, because the panel's accordion section is already a region
    named "Map". The canvas's role, name and MapLibre's control labels are set again
    whenever `t` changes.
  - `.clover-geomap` is a grid wrapper: the map's sized box is its first child `div`,
    and `style`/`className` land on the wrapper. Size the map with
    `--clover-map-height`, never `height`.
  - MapLibre's worker comes bundled (`build/maplibre-worker.mjs` fills
    `components/Map/maplibre-worker.ts`), started from a `blob:` URL the first time a map
    shows, unless the page set one with `setMapWorkerUrl`, as a page whose Content
    Security Policy refuses `blob:` workers does (root `AGENTS.md`, "MapLibre's worker").
    The docs set their own (`docs/lib/map-worker.ts`). MapLibre's stylesheet comes the
    same way: loaded with MapLibre where the page has none (`components/Map/sheet.ts`,
    which looks for it on a probe), from a placeholder the React build fills
    (`components/Map/maplibre-sheet.ts`, `lazySheets`), adopted in a layer of its own after
    Clover's (`maplibre`), so it outranks Clover's rules as it does unlayered and a page's
    own rules outrank it. A page's own import, the docs' and the elements' (their registry)
    keep theirs, and nothing more loads. Whatever Clover's rules set that MapLibre's also
    set is `!important` in `Map.css`: the docs read Clover's CSS unlayered, where a rule
    that loses in an app wins (the controls' corners did, until 2026-11-03).
  - Wheel zoom off by default; default basemap as 3.x (Liberty, roads removed,
    hillshade); classes `clover-geomap*` (3.x has `clover-map*`); layer ids `geomap-*`.
  - Tests mock `maplibre-gl` (`components/Map/Map.test.tsx`): the module has no
    `default`, so the Map reads `"Map" in module`.
- **Collections.** The store's `collection` is the Collection the shown Manifest was
  reached through; `core/load.ts` `withMembers()` fills a paged Collection's `items` from
  `first`/`next`. Every pager (that one, `core/annotation-collection.ts`'s,
  `core/search.ts`'s) follows a page at most once: a `next` that leads back ends it. A new
  pager does the same (2026-10-27). `core/annotation-collection.ts`'s has no cap (Mat,
  2026-12-03: "we should not cap this", as 100 pages cut a book's transcription short):
  it reads every page, ended by a `next` that leads back or the caller's `signal`; the
  others keep theirs. `clover.goToManifest(id)` shows a
  member (fetched by `loadManifest`), or `load`s a nested Collection, which then replaces
  `collection` (there is no way back up yet). The content's own Manifest is kept as it came
  (`own`, 2026-12-23), so it is gone back to with no request: its `id` may be no address
  that answers, as one made in the page and given as JSON has none. With a controlled `manifestId` it only asks
  (`onManifestChange`), and `Root` hands the id back through `syncManifest`, as `canvasId`
  does with `syncCanvas`. `defaultManifestId` only opens a member first, and the reader
  moves on from it: an element maps an attribute to it, never to `manifestId`, which held
  the reader on one member of a page that did not answer `clover-manifest-change`.
  `isShown()` treats the Collection just entered as shown, so a host naming it does not
  reload it in a loop. `CollectionSelect` commits a keyboard step only on Enter. Escape
  and blur take the step back, because a Manifest loaded after focus has moved on could
  remove the control focus went to (2.4.3). A choice from the native list commits at
  once; it is told apart from a step by the time since the last stepping key
  (`STEP_TIME`, 100 ms). After a failed load, or a host that ignores
  `onManifestChange`, the guard against asking twice clears, so Enter asks again.
- **Native scroll track** (`ui/useScrollTrack.ts`): CSS scroll snap plus paging, resting a
  slide at an alignment, and mouse dragging that swallows the click ending it. Positions
  come from bounding rectangles and `scrollBy`, so right-to-left needs no special case.
  No carousel or slider library (Embla, `embla-carousel`, is on the forbidden list). 3.x's `useTrack` is a copy.
- Buttons in package CSS are selected `button.x`, not `.x`: a reset's `[type="button"]`
  ties with one class, and the tie goes to whichever stylesheet loads last.
- In `dist/styles.css` every rule is in `@layer clover`, so any unlayered stylesheet beats
  it, a reset included (Tailwind 3's preflight clears button backgrounds). That is the
  intended trade: consumer CSS wins. Keep visual rules robust to a reset.
- Part tests mock the renderer with several listeners per event
  (`components/Root/Root.test.tsx`): the connected Canvas adds its own `change`
  listener, which the single-listener mock in the Canvas tests would overwrite.

## Timeline and Scene

Presentation 4's other containers (2026-10-23), documented on `content/docs/timeline.mdx` and `scene.mdx`, which say what each plays or draws, how it reads for assistive technology, what it loads and what is next.

- **The Body** (`components/Body/`) holds what Canvas, Timeline, Scene and a PDF's view
  share: how the controls come and go (`useControlsVisibility`; an image's and a PDF's
  stay), loading near the window
  (`useNearViewport`), the information caption (`Caption`, `CaptionDetails`), the
  pending box (`Pending`), the alert for what will not load (`BodyAlert`; in its place,
  `NoView`; and for code that will not, `unloadable`: a module of their own, or Rollup
  puts them on every Canvas page) and the glyphs. Pointer helpers are
  `lib/pointer.ts`, shared with the 2D renderer's gestures. A cooperative view leaves a
  finger's drag to the page only where its `touch-action` lets the page pan
  (`pageMayPan`): never in full screen, nor where a template's opened view takes every
  drag, as the Document's full viewer and the Gallery's lightbox do (Mat, 2026-11-23: "1
  finger is fine in the document expanded full viewer as the user opts in to it"; and
  2026-11-24, "Yes, Gallery too"), each its `touch-action: none` in its own stylesheet
  (`Document.css`, `Lightbox.css`). Timeline's, Scene's and a PDF's
  figures are each a `clover-canvas` too (`clover-canvas clover-timeline`,
  `clover-canvas clover-scene`, `clover-canvas clover-pdf`), so `Canvas.css`'s rules for the
  Body (the controls and their reveal, scrim, focus ring, full screen, `getCloverRoot`) are
  theirs; a neutral name waits for Canvas's renaming. `CanvasView`, `SceneView` and `PdfView`
  each write the frame (the figure, the viewport's name, role, keys and focus, the way out of
  full screen, the caption last) themselves: a page draws one of them, so a shared frame
  component only added its props to every page (measured 2026-10-27).
  `Body/frame.parity.test.tsx` holds them to one another (a PDF's since 2026-12-24); change
  them together. A Body part is never an empty box while its
  piece loads: a Root's `Canvas`, as one loading its own, shows `CanvasPending`
  (`Body/Pending.tsx`) meanwhile (2026-10-27).
- **Focus goes on as what shows changes** (WCAG 2.4.3; N85, 2026-12-23).
  `hooks/useKeptFocus.ts` is the one way: focus that was on what goes is given to what follows
  it, or to the alert that says why nothing does, and never to the page.
  `useKeptFocus(shown, had, next)` takes what tells one from the next (`shown`, as an effect's
  dependencies do), whether focus was in the last (`had`, read with `hasFocus` as the render
  that changes it begins, while the last is still there: never in an effect, which is too
  late), and what takes it. It gives in a layout effect, and again in a microtask: Preact
  renders one part at a time, all in one turn, and what had focus may go with a later one. So
  focus is never on the page once a turn is over, and focus a person takes off the view next
  is not brought back, as it was by a passive effect. `giveFocus` gives only where focus is
  free, on the page or waiting on the `.clover-body` or `.clover-root` around, so focus a
  person moved meanwhile stays.
  - A place that shows one view at a time (`CanvasView`, `SceneView`) keeps one `host`, the
    element of whatever shows there that takes focus: the viewport, `NoView`'s alert
    (`instead`), or the boundary's. Each takes it as its `ref`, and `useKeptView(shown, host)`
    does the rest. A view of another kind there adds the component it is drawn by to that
    list, and takes `host`, as a PDF's view and the box it waits in do; a Canvas's list holds
    its `placeholder` too, whose button goes with it. Where a view's code comes on demand, the
    Body waits for that code too, by the same `load` (`useLoaded` fetches it once): in a Canvas
    that has shown nothing yet, nothing can hold the focus meanwhile.
  - A Canvas, Timeline, Scene or Pdf shows its Root's view, what it is handed, or what it
    loads for itself, each by a component of its own. Its shell keeps one `host` for all
    three (`useKeptPart`, 2026-12-24), hands it to each and to the box it waits in, and
    keys its Suspense by which it is, or React keeps the last view, hidden, with the focus
    in it. Preact takes that box off the page in one render and renders what it stood for
    in a later one of the same turn, so the box (`CanvasPending`) gives its focus on as it
    goes.
  - `MediaBody` lays a video's transport and a player's out in two places, so from one to
    the other it is made again: `useKeptFocus` gives focus to its Play (N29, 2026-12-24).
  - The Body holds focus while nothing shows in it: it is a named group with `tabIndex={-1}`
    while it is busy, while a renderer of the page's shows (N71) and where the Manifest has
    nothing to show, and at no other time. `viewIn(body)` is what takes focus in it: an alert
    that can (`[role=alert][tabindex]`; one said over a view, a Scene's, cannot), else the
    viewport, else the Body.
  - What a Body draws with loads by `useLoaded`, never `lazy`: its `import()` ends in
    `.catch(unloadable)`, an alert in the view's place, where a rejected `lazy` throws
    through the Root and takes the page's own content with it. A part loaded by `lazy()`
    where nothing above it is Clover's catches its own failure the same way:
    `.catch(unloadable)` for a view, `.catch(unloadablePart)` for a list or a map
    (`Body/BodyAlert.tsx`).
  - `ErrorBoundary` is told what shows (`shown`), so the next is another try, and `host`, for
    its alert.
  - Focus elsewhere in a Root, on what goes with its resource or its view (a thumbnail, a
    link in the Panel, a view and all), is `hooks/useRootFocus.ts`'s. The Body runs it for
    the resource (`own`), and is where focus waits. The Announcer, the last part of every
    Root, runs it for the view too (2026-12-24): what went gives its focus to the Body's
    view, and with no Body in sight focus waits on the Root's own element: a Gallery's
    grid, Items, a Canvas, a Timeline or a Scene alone in a Root. It comes after every
    other hand-off: a layout's toggle that moves (`useFollowFocus`'s `now`, in a layout
    effect) and Document's own page (`Sheets`) go first. A part never hands focus to the
    Body itself. What takes focus there (`PART`) is a view, an alert or a list's stop of
    that Root's own, never one in a Root inside it, nor one of a part that loads a
    resource of its own, which says so by the class `clover-loaded` (each `Loaded…` part
    puts it on its view, its waiting box and its alert). A part handed what it shows
    (`canvases`, `scene`) is taken for the Root's, as a page may follow the Root with it.
    `giveFocus` gives a Root its `tabindex` for as long as it has focus, and no longer:
    Safari, which focuses no button that is pressed, would give the Root each press. Where
    focus was is read as the store tells
    of the change, before any part renders, since under Preact a part may render, and go,
    before the one that asks; and as its own render begins too, for a Body that came too late
    to hear. It hears the store by `useSyncExternalStore`, as the parts do: a `setState` from
    a subscription renders a task after them, and focus is on the page meanwhile.
  - A page's own nodes in an element (`Placed`, `web-components/elements/nodes.tsx`) lose focus
    as they are moved: `carry` gives it back.
  - Items' options, `Sections`' buttons, the Panel's last section, a recording's Chapters
    control, and a view's controls as its tray's code comes (a still's toggle, which goes into
    it, and the one with focus where More always takes their place; N119) use the same hook.
    A part's own
    hand-off is given in a layout effect, as the hook gives it, never a passive one: a child's
    layout effects run before its parents', so it goes before the view's and the Body's, which
    catch what is left. The templates' panel uses it too: `PanelPane` takes `useKeptFocus`
    and `viewIn` from `useDrawer`, which hands them on to `shared/`, and the view in the
    Root where a layout has no Body. A drawer that goes gives its focus to its toggle, or,
    where that has gone with it, to the Body (`handBack(to, body)`, `Split/useDrawer.ts`).
    Only Document's `Sheets` keeps its own.
  - **`inert` is written as an attribute**, never as the property (N107, 2026-12-24):
    Chrome before 102, Firefox before 112 and Safari 15.4 have none, and
    `lib/inertStandIn.ts` stands in for it there by the attribute alone, a page's own too,
    loaded with what else they lack (`needStandIns`, "What those browsers can't read"). It
    writes `tabindex="-1"` on each stop in what is inert and `aria-hidden` on the part,
    keeps what the page writes on either meanwhile, and puts it back. So a stop is found
    by its `tabIndex` before it is covered or after it is uncovered, never in the same
    turn. An element that holds a shadow tree of the page's own is taken out of Tab's way
    with what is in it, and a pointer still reaches what is covered where nothing lies
    over it. What opened a layer is read before what it covers goes out of sight, in the
    same layout effect (`Lightbox.tsx`): Safari 15.4 lets go of focus on what is hidden as
    it paints. jsdom has no `inert`: `setupBrowser.ts` gives it one, and `withoutInert()`
    (`lib/testing/`) takes it away for a test.
- **Timeline** (`components/Timeline/`) is Canvas's view for a Timeline:
  `Timeline.tsx` renders `CanvasView` with the Timeline as its one Canvas (no
  navigator), `Connected.tsx` renders the connected Canvas for a Root's Timeline view
  and nothing for another, and `iiifContent` goes to `LoadedCanvas` with `of="Timeline"`
  (a Manifest's first Timeline). Each hands the view `playerSurface` (2026-10-27), not
  Canvas's renderer: `CanvasView` draws on the surface its caller makes
  (`Canvas/surface.ts`; `Canvas` and `Body` hand it `rendererSurface`), and reads the
  camera's parts (zoom, rotation and reset, hotspots, the navigator, frames, `onReady`'s
  handle) only from one that `hasCamera`. So a Timeline loads no tiles, camera or gestures
  and holds no WebGL context; `build/bundle.test.mjs` fails if it can reach
  `CanvasRenderer`. Its surface reports `open` and `change` as the renderer does, takes a
  mouse's tap for `tap` (a finger's is the controls'), and shows a video fitted should a
  Timeline paint one. So every audio recipe that played on Canvas plays the same (0002,
  0014, 0103, 0434). A lone recording of sound (`player` in `CanvasView`: a lone Canvas
  whose media is audio, so a Timeline always) plays as a music app plays one (Mat,
  2026-10-24: Apple Music's and Spotify's players), drawn by `MediaBody` in the media
  chunk (`media/Player.tsx`, `Player.css`), the figure `data-player`:
  - its artwork is its placeholder Canvas until it first plays, then its accompanying
    Canvas, each standing in for the other, else its thumbnail (`stillSource`), at its
    own shape (`--clover-player-art-ratio`), never wider than 12rem (Mat, 2026-11-01:
    "it's way too big"), asked as its service's `info.json` allows
    (`resolveThumbnail`, 1,200 px), its alt its Canvas's label; none of it is in the
    scene (`canvasScene`'s `standIns: false`), so the renderer draws nothing;
  - its colors are a pair of its own, light on dark in every theme (2026-12-08;
    `ACCESSIBILITY.md`, N61): its words `--clover-player-text` (`#fff`), the transport's,
    and its dark `--clover-player-surface` (`#1a1d1e`), each read with its fallback and
    declared nowhere, so a page's value reaches the player and the bar in it alike. Never
    a color token, which a page swaps for its dark mode: the pair was the round controls'
    glyph and fill until then, and a page that gives the controls a light fill and dark
    glyphs, which passes every row of the docs' contrast guide, had a light ground and
    dark words over the artwork's colors, its title 1.01:1 over a dark artwork, its seek
    bar's rail 1.58:1 and its Captions menu's words 1.04:1 (the player had declared
    `--clover-player-text` over the menu, which reads it). `Player.test.ts` holds the
    pair and works the ground's cap out from the sheet; `e2e/specs/transport.spec.ts`
    holds it in a browser;
  - its ground is a few pixels of the same artwork (32 px), blurred (`2xl`; Mat,
    2026-11-04: "increase the blur of the bg") and saturated, lit by still radial glows of
    the player's white as soft light (`::before`: "put movement in there (not animated
    movement) with simple gradients to evoke glows"), then multiplied by
    `--clover-player-depth`, the player's dark 82% into its white, shaded with that dark
    between the glows (`::after`; soft light cannot darken a light picture, a
    multiply can) (Mat, 2026-11-04: "a little more vibrant … evoke the thumbnail image a
    bit more", "try not to do any js"; an 86% wash of the dark before, from 2026-11-01's
    "even darker of a bg", which grayed every color): the blend keeps each hue and caps every
    pixel at #444748, so white text holds 9:1, the 80% line 6.6:1, the rail 5:1 and an
    annotation's ring 3.3:1 whatever the picture (no `brightness`: it lifted a light
    picture to white, which the cap then grayed); with no artwork, the accent (23.6%)
    darkened by that dark. The transport's scrim is only a 38.2% shade of the dark
    there ("scale back the black scrim");
  - its title is its name (the viewport's too, so `aria-hidden`), at 1rem and bold, with
    `partOf` under it a step smaller (`--clover-text-s`), `xs` apart (Mat, 2026-11-01;
    the title `--clover-text-l` before) (the Manifest's label, from `Connected` and
    `LoadedCanvas`);
  - the artwork, and beside it the title over its line, centered against it (Mat,
    2026-11-01: "show thumb to the left like we had it before with labels v-aligning with
    it and stacked above each other"), one block in the middle (Mat, 2026-11-01: "I don't like
    the top/bottom layout shift. move the controls to the bottom. make seek bar look
    more like it does for canvas. make vtts read more like that as well. place thumbnail
    and labels in the center still"; a grid of the artwork, the title, the cues as
    lyrics and the transport until then, which moved as a cue came and went, with layouts
    by container queries for short, tall, narrow and large players). The block keeps the
    room under the cluster and, over the transport (`--clover-transport-room`), a cue's
    two lines at the size the Body gives cues (`--clover-cue-size`, set by `MediaBody.css`
    on what the media layer holds), so nothing that shows or hides moves it; the
    artwork takes what height is left. Under 24rem tall, where that comes to 12rem ÷ φ
    (`--clover-player-art-least`, `Canvas.css`), it plays as a mini player (Mat,
    2026-11-04: "push the thumb/labels to the left", "bring the seek bar in to here",
    "the play and lower controls should come with the seek bar"): a grid, the artwork
    at the start as tall as the block (12rem at most), and beside it the title, the
    cues, the seek bar and the bar, the transport's box `display: contents` so its two
    rows are the grid's, its scrim gone; the title and its line clamp to two and one.
    A caption has its own row over the seek bar and pushes the rows over it up and out
    of the Body's top (`align-content: end`; Mat, 2026-11-04: "vtt should push other
    elements out the top. it is most important", "don't cover the seek bar"). Under 15.236rem, where
    the artwork comes under 12rem (with the inset over and under it; Mat, 2026-11-04:
    "make breakpoint dependent on the height/size of the thumb"), a caption showing takes
    the labels' place (`:has()` on the player), out of sight but still read ("just have
    vtt completely push the labels out"), and on a narrow one the artwork's too. Under
    37.5rem wide too, the
    artwork is `2xl` beside the title, the rest under them the Body's width. Under
    15.236rem the captions are a step smaller than the Body's width gives them ("bring it
    down a gr level. the 250 break point should be the trigger"), never under `s`. The
    figure is never shorter than that layout needs with a caption showing ("so active vtt
    doesn't crowd further … it could be rem dependent"): two lines at `m`, their box's
    room, the points' room, the seek bar and the bar, all tokens (`min-height` on
    `[data-player]`, `Canvas.css`, so it holds before the player's styles);
  - Canvas's transport and captions as they are, along its foot, as a video's: the seek
    bar, the bar, the cue's box; always shown (`--clover-controls-shown: 1` on the
    figure); its annotations on their time the seek bar's points alone, never cues (Mat,
    2026-11-04: "remove annotation bar in the top"; along its top, ringed in the accent,
    from 2026-11-01's "bring timeline annotations up" until then), so the top keeps the
    controls' row only; the chapters the transport's Chapters menu's alone (Mat, 2026-11-01: "remove
    this chapter control here. we should just have the regular one"; listed as tracks
    under a tall player until then);
  - the placeholder never holds it back (its still is the artwork, not a gate), and it
    never plays by itself; the viewport keeps the keys and the name, its focus ring
    drawn again over the player (`Player.css`).
    The old `.clover-canvas-sound-label` stays for sound beside a picture. A switch of kind
    (a Canvas view to a Timeline view) remounts the part in the Body.
- **Scene** (`components/Scene/`): `models.ts` reads a Scene's painting annotations into
  `SceneModel`s (a `Model` body, a `Choice`'s first, a `SpecificResource`'s `source` and
  `transform`s in order; the target's `PointSelector`), memoized on the Scene, pure.
  `orbit.ts` is the camera, pure: home in front (`+z`, toward `-z`), a little above,
  fitting the bounding sphere of the models' box, a box of their points as placed
  (`lib/gltf/bounds.ts`, three.js's `setFromObject(…, true)`), never of their own boxes
  turned, which bound far more (a scan's node turned 86° drew 28% smaller); every move (drag, pinch, key, control) goes through
  `turned`/`zoomed`. `gestures.ts` is the viewport's pointers (a plain wheel stays the
  page's, as on Canvas). `engine.ts` is the only module that imports three.js (its
  `WebGLRenderer`, `GLTFLoader` and `RoomEnvironment` for default light), reached only
  through the opt-in entry (Mat, 2026-10-27): `@nulib/clover/three`'s
  `registerThreeEngine()`, or the elements' `web-components/three.mjs`, registers it in
  `Scene/engines.ts` (on `globalThis`, so every Clover build on the page sees it), and
  `SceneView` `import()`s it once a Scene with `engine="three"` is near the window; an
  engine no one registered draws with Clover's and warns once. `engine` is the Scene
  part's own: a Scene that `Body` or the Viewer draws uses Clover's engine. Never import
  three.js anywhere else, and keep `bundle.test.mjs`'s `LAZY_PACKAGES` and `LAZY_MODULES`
  saying so. It draws on demand (a frame per change, coalesced; a resize draws at once),
  never in a loop.
- **Clover's own glTF renderer** (`lib/gltf/`, framework-free as `lib/renderer/` is, and
  no part of it: Canvas stays 2D) is the Scene's drawing by default (Mat, 2026-10-23:
  "engine is clover by default; three.js is an optional engine", lazy):
  `components/Scene/cloverEngine.ts`, the same `SceneEngine` (`drawing.ts`) as
  three.js's `engine.ts`, which only `engine="three"` loads. `three` is an optional peer
  (2026-10-27): only a page importing `@nulib/clover/three` reaches the engine's
  `import("three")`, so only it needs `three` installed; the elements bring theirs
  bundled in `web-components/three.mjs`, one copy for both element builds. `load.ts` reads GLB and glTF JSON (buffers and images by
  address or data URI, fetched with the request's settings; images by
  `createImageBitmap`, unflipped, each scaled down whole to the GPU's `MAX_TEXTURE_SIZE`
  the engine passes, and the full size let go: past it a texture would not upload, and
  the Esu shrine's 8192px one drew black on a 4096 GPU in Chrome on Android, Mat,
  2026-10-31), refusing a required extension it does not draw
  (`EXTENSIONS`), one load shared by the Scenes that ask for a model at once (Chrome fails
  one of two downloads at once of a file too large for its cache,
  `ERR_CACHE_WRITE_FAILURE`; the e2e harness's compare page draws three.js's side after
  Clover's for it); `mat4.ts` is its math (column-major, P4's turns x then y then z);
  `renderer.ts` uploads each buffer view once per target and each primitive as a VAO over
  them as stored, and draws with one program (`shaders.ts`: flags for what a primitive
  has, a white pixel for a missing texture). Its light is a fixed neutral room (sky,
  ground, three lights, three lamps for glossy reflections) and three.js's neutral tone
  mapping, its constants tuned against three.js's room on 0608: change them only by
  rendering both (`?scene=compare` in the e2e harness, `&model=` for another glTF).
- A Scene takes its WebGL context through Canvas's ration (`claimContext` in
  `lib/renderer/backends/contexts.ts`): released while out of view when another needs
  one, taken back (the models loaded again, the camera kept) when it returns; a lost
  context is an alert, never the browser's broken picture.
- Its controls (Mat, 2026-10-23: the rotate controls "not intuitive … a compound control
  larger than existing controls … in the lower right", drawn from other 3D viewers and
  maps): all in the Body's lower right (`.clover-scene-navigation`; the top right keeps
  the `i` and a host's own): zoom and full screen in a row (`.clover-scene-tools`), its
  last button in the pad's empty corner, `s` left of the down arrow, and the rotate pad,
  `RotatePad.tsx`, a group named `sceneRotate`, three controls across, each way to turn in
  the cell on its side, `s` apart as the cluster's are, its glyph Clover's caret (`Caret`,
  every chevron's, `ui/glyphs/Caret.tsx`) pointing its way, around a disc that is a handle to drag
  (`.clover-scene-rotate-disc`; Mat, 2026-10-23: "something you can hold onto and drag …
  the button is the disk"): a drag on it turns the models as one on the Scene does,
  measured against the Scene's height (`span`), and a pinch zooms; a pointer's
  convenience, hidden from assistive technology as Canvas's navigator is, the arrows and
  keys doing all it does. It is a solid ball, a dark shade of the accent (35% of it, black
  mixed in sRGB, which keeps the accent's hue and saturation and lowers only its
  brightness; Mat, 2026-10-23: "saturation and hue should match"), so the arrows in the
  controls' fill stand clear of it, shaded as a sphere by CSS alone: one soft light from
  its upper left across the accent's hue, falling off to a darker rim, a faint highlight,
  a cast shadow, no outline (Mat, 2026-10-26: "slightly less cartoony. keep it simple but
  obviously a sphere"; cel-shaded with an ink line from 2026-10-24), its lit side kept
  dark enough for the globe's white lines at 3:1, brighter (`::before`) while it is pointed at or
  held, while a pad control has keyboard focus, and while the view turns by any means
  (`data-turning` on the corner, set by the Scene's `turn` for 400ms), its glyph a globe
  across the whole ball that turns with the view (`Orientation`, the svg the disc's size:
  an equator as flat as the view is level, a meridian as open as the models are turned,
  each drawn as two halves, the far side's at 30%, and a dot at their front, solid facing
  the reader, faint turned away; the whole fading toward the rim under a CSS mask, so no
  line meets the arrows stark; Mat, 2026-10-23), written by hand on each draw
  (`showOrientation`, no render); its rim divides the gap between its center's control
  room and full screen, across the pad's corner, at the golden ratio
  (`--clover-scene-rotate-rim`, 0.756 controls and 0.874 gaps out). In the pad's last
  corner, `s` right of the down arrow, Reset view (`sceneResetView`), Canvas's reset, its
  glyph and its nudge (Mat, 2026-10-23). Only the buttons and the disc take a press. Its
  cells are the controls' own buttons (`renderControl`, shared with the cluster), so
  `controlButtons` replaces any of them; `Scene.css` undoes `Button.css`'s rotate-left
  mirror and hover nudges for them. A press turns a step (45°, 15° tilt); held 400ms it
  turns on until let go (no click after), a held Enter a step a press. The corner comes
  and goes with the rest of the controls (Mat, 2026-10-23: "not visible by default"),
  tucking down, over the scrim, here rising from the Body's foot as tall as the pad and
  its inset (Mat: "like with canvas … a gradient fade"); resting on one of its buttons or
  the disc holds them, and a tap where they sit faded shows them as a tap on the picture
  does (they are not in `FADING_CONTROLS`, which Canvas's bundle carries); it takes no
  gesture or callout of a phone's, and on a small Body (`data-compact` on the corner,
  under 32rem by 24rem) its cells shrink, never under 24px. The arrows turn the models on
  the focused viewport. Its strings are `sceneModel`, `sceneRoleDescription`, `sceneKeys`,
  `sceneRotateUp`, `sceneRotateDown`, `sceneRotate` and `sceneResetView`.
- Elements: `<clover-timeline>` and `<clover-scene>`
  (`web-components/specs/timeline-scene.ts`), drawn by `part()`, the Body's box in
  `ELEMENT_CSS`. `Scene.css` rides with the Scene's lazy code (`LAZY` and `OWNERS` in
  `build/clover-sheets.mjs`).
- Sizes: `timelineInitialGzip`, `sceneInitialGzip`, `sceneOnDemandGzip` (three.js and
  the engine, what a Scene loads when it first draws) and `sceneCloverOnDemandGzip`
  (Clover's own drawing, the same) in `sizes.mjs` and the budgets.
  Fixtures: the Cookbook's Presentation 4 recipes 0002 and 0608
  (`0002-mvm-audio-v4.json`, `0608-mvm-3d-v4.json`); the Scene's tests mock `./engine`.

## A PDF on a Canvas

A Canvas that paints a PDF shows it (2026-12-24): in the Viewer, a Body and a Canvas, with
nothing to set up, and as `Pdf`, by itself or in a Root. How PDF.js is built and loaded is
"PDF.js", under "Build and test"; the limits a PDF brings with it are in `ACCESSIBILITY.md`,
"A PDF in Clover's own view".

- **Whose decisions these are.** Mat's: a PDF is inline, the same way in every browser,
  never in a frame (2026-12-10: "the pdfs must be inline"; a frame "could cause
  flakiness") and never another way in one of them; a PDF is shown only where a Canvas's
  painting annotation has it, never one that supplements a Canvas, nor Presentation 2's
  `mediaSequences` (the same day); Clover carries PDF.js (2026-12-11: "Yes, re-plan"); the
  view is held to WCAG 2.2 AA, as every part is (2026-12-10); and `Pdf` is a component of
  its own, with a page in the docs (2026-12-22). The plan's own recommendations, settled
  2026-12-21 and his to change: that it mounts inside Canvas, what a Choice does with a
  PDF, that every page's words are made, the nearest first and up to a cap, the two
  strings, and what "PDF.js" says of its data, its fonts and what browsers lack. The names
  (`Pdf`, `<clover-pdf>`, `open` among the controls, `headingLevel` on a Canvas,
  `setPdfWorkerUrl`, the `.clover-pdf-…` classes) are his to change until a release has
  them; the rest below is an agent's. Open: whether prose enlarged in a PDF, which then
  scrolls both ways, fails 1.4.10 (N96, "Decisions needed" in `ACCESSIBILITY.md`).
- **What shows one**: a view of one Canvas whose painting is a PDF and nothing else
  (`pdfOfView`, `core/pdf.ts`), told by its `format` alone, a media type, whatever its `type`
  (`isPdf`). But an `Image` with an image service is that service's picture, whatever its
  `format` says: a server that reads PDFs gives their pages so. The docs' `kindOf`
  (`docs/lib/compose/structure.ts`) says the same, held to `isPdf` by `structure.test.ts`.
  In Presentation 2 the reader types a body by its `format` first, so `upgrade-2.ts` takes
  off a format that is no image's from a `dctypes:Image` with a service. A continuous run,
  a paged pair, and a PDF beside a picture are the Canvas's, as
  before. A page's own renderer for its format goes first (`pickRenderer`).
- **Where it mounts**: inside Canvas (`CanvasView`), so a Body, a Canvas in a Root and one by
  itself all show it, in React and as elements. It is told from what is shown, and kept while
  the next resource loads (`paintsPdf`), or Canvas's image renderer would mount for the wait,
  its focus going with the pages (2.4.3). `useLoaded` brings its code, never `lazy`, and with
  no element round it: an Inset finds a Body's view as the Body's own child, and a boundary
  with no element round it breaks under Preact when it waits again.
  - Its waiting box is a view that can hold focus: a group named "PDF", busy, with the
    viewport's class (`PdfPending`), so focus goes to it at once and on to the pages as they
    come. Canvas's own (`CanvasPending`) holds nothing that can.
  - A load that fails gives a component that throws, for the boundary to say in its place,
    since `useLoaded` keeps a failure to itself. The next Canvas is another try, by `shown`.
  - A Choice of PDFs is the PDF's view's own. So are several that one Canvas paints side
    by side, or beside a Choice: one group of its own, by the Canvas's id, where
    `findChoices` finds none that holds them all. In a mixed one, `canvasOffers`
    (`Canvas/layout.ts`), what `startingChoices` and `ChoiceMenu` go by unless told
    otherwise, keeps a PDF from being the choice it starts on and from being chosen; a
    PDF's own view passes `() => true`, and Print its own. `findChoices` reads an item in
    a SpecificResource as its source, and keeps each item's `service`, which `isPdf`
    reads.
  - A target that names a PDF's Canvas is the PDF's own view's to go to ("The view", below),
    never Canvas's `Connected`'s, which would wait for an image renderer, and none comes. It
    opens past the placeholder.
  - `data-renderer` on the Body says `pdf` only where Canvas shows it (`kind === "Canvas"`):
    over a page's own renderer for PDFs it stays `custom`.
  - Not shown over one: a place's map (`clover.place`), as over a Scene; and a comment on the
    whole Canvas, which is in the Annotations list and not in the view's caption.
- **`Pdf`** (`components/Pdf/Pdf.tsx`) is the PDF's view on its own or in a Root, small and
  static, as `Scene` is a Scene's: it loads on demand `Loaded.tsx` (a Canvas it is handed, else
  what `iiifContent` names) or `Connected.tsx` (its Root's view), each of which brings `PdfView`
  with it. It says one thing in words, that the view's code could not be loaded
  (`unloadable`, `Body/BodyAlert.tsx`), so the translator comes with it. No element is
  round its `Suspense`, which is keyed by whose view it shows (`useKeptPart`, "Focus goes
  on as what shows changes"; `standalone.test.tsx` turns one from its Root's view to its
  own). Its entry is
  `@nulib/clover/pdf` (`src/pdf/index.ts`), with `setPdfWorkerUrl()`.
  - `Loaded.tsx` keeps one view up from first to last, empty and busy between resources, so its
    status says every wait and focus keeps its place; the last resource goes in the very render
    the next is given. Its alert is the Body's (`NoView`).
  - `Connected.tsx` shows nothing for a view that is no PDF; focus that was in it goes on
    by `useRootFocus`. A target that names
    the PDF's Canvas opens it past its placeholder.
- **The view** is `PdfView.tsx`, loaded on demand by what mounts it: a figure in Canvas's
  frame, a column that scrolls (`.clover-canvas-viewport`, the one stop), and its pages in
  it. The figure's `data-media` is the painting body's own type, in lowercase, never
  `pdf`: `text` for most, none for a body with no type.
  `column.ts` runs the pages apart from React: what is in view, what is painted and given back,
  whose words are in the tree, and the place kept as sizes change. A page's box hears only of
  itself (`subscribe(listener, index)`), so a scroll renders no more than the pages that come
  and go.
  - One paint at a time, and one reading beside it, as PDF.js has one worker, each chosen
    as the last ends: the page at the top first, then what else is in view, then the
    screen after, then the screen before. No page holds up another: one that has not come
    after five seconds (`PATIENCE`) waits beside the others (`late`), which have their
    turns, and one scrolled away from is waited for no longer. Its part of the file lost,
    it says so (`UNPAINTED`), until it is painted; other pages coming into view ask for it
    again (`again()`). One that shows, but whose words are lost (`unworded`), as its tags
    can lie far from it in the file, has the status alone say so, with no note over its
    picture. Pages more than two screens away give their canvases back. A canvas takes no
    pointer: a page painted again swaps its own, and a browser gives no `click` for a
    press on what has gone meanwhile, so the page's box takes it.
  - The words of the pages nearest view are in the tree, as many as take 60,000 elements
    (`ELEMENTS_MOST`; D23), and those of any near view however many they take. The
    farthest page's go once the others take as many without it (`worded()`), and no
    sooner: let go first, a page of 60,000, a long table, was the nearest with none at
    once, and was made again at each page turned. It is by elements, not by pages, that a
    browser's memory goes: 6 to 8 kB each. A page has one for each run of its words, a
    line mostly, but a word where a machine read a scan, and one for each tag: about 500
    in a scanned book, and three for each run in a tagged table. Over a scan of 200 pages,
    95,000 runs, Safari's engine held 1 GB, past which it stops the page for a second or
    more, twice a minute, to look for memory; of 80,000 it never did (December 24, 2026).
    In Android's own Chrome each takes about 10 kB, so the most of that scan's words make a
    tab of 700 MB, and a phone of 2.5 GB kept it, as one went to another app and back too
    (an emulator's, December 25, 2026). An iPhone has yet to say.
  - No canvas is past 16,777,216 pixels, the most iOS had before Safari 18 (`paint.ts`,
    `CANVAS_MOST`), and all of one PDF's canvases together are held within a total: 192 MB
    (`CANVASES_MOST`), or eight times the box's own pixels where that is more, as in a
    computer's large window. Safari before 17 had a total of its own, past which a canvas
    has no context and stays blank (`maxActivePixelMemory` in WebKit's source: a quarter
    of the memory a page may use on iOS, 224 MB the least reported; 2,151 MB or more on a
    Mac). WebKit took it out on June 29, 2023 (bug 195325), and says that a page may now
    be closed for want of memory instead. The figure is a guess on the safe side until a
    phone sets it. Zoomed in, a page's picture stops at three times the box's own pixels,
    and is softer yet where the pages kept with it would pass the total (`wholePage`),
    told by the page's size, the box's and how many pages there are, so no page is painted
    again as the column scrolls. The part in view is painted over it as sharp as the
    screen, and is let go once its page is out of view. In forced colors a page that has
    words is painted in the
    system's two, and one that is a picture alone as the file has it (`inSystemColors`; WCAG
    1.4.3).
  - The place is a page and how far down it, never a scroll position, so a zoom, a resize, a
    page of another size and full screen all come back to it. The column writes its scroll only
    where that moves it, as iOS ends a scroll's momentum at any write.
  - Whatever changes a page's size goes through `changeSize`, which notes the place first, and
    the page's box tells the column in the same task, as it takes that size (`sized()`), which
    puts the place back; a zoom does both for every page. A browser tells of a scroll only in
    its next frame, so one made in the frame a page was read in was lost: a Page Down soon
    after a PDF of mixed sizes opened did nothing in Safari and Firefox. So was Find's, right
    after a zoom, in every browser. At its end the column stays there as the pages there
    take their sizes, and End goes on to the end once it rests, as those two aim for where
    the end was as the key was pressed, and as Safari can take it back; Home goes on to
    the start the same way (`bound`, up to `MOST_PUTS` times). Chromium, short of time, can
    drop the key's scroll before it moves (2026-12-27: one press in twelve, made as the pages
    were still being painted), and tells only of its end, so `scrollend` starts that wait as a
    scroll does. The press itself never does: with Shift it is the words selected that it
    takes further, and with a caret in the page (F7) the caret. That hold is over with any
    other key, a pointer, a link or a place gone to (`dropKey`), and never begins where there
    is no further to go. Held by a template, the column takes no key.
  - Sent to a page, by a link or its seek bar, it is held there until it rests
    (`isSending`), or a wheel, a pointer or a key on it moves it. Chromium and Safari go on
    with what is left of a key's scroll from wherever a script puts the box: with End just
    pressed, a link to page 3 left an iPhone's on page 1 (December 27, 2026; N120).
  - **A link leads to a page of it** (`at`; 2026-12-30, for an answer found in a report): a
    content state, a Manifest's `start` or an annotation picked, whose target names one as a
    PDF's own address does, `page=131` (RFC 3778), in its fragment or a FragmentSelector. The
    file's first page is 1, whatever is printed on it. Clover reads it wherever it reads
    `xywh=` and `t=` (`parseAnnotationTarget`, `core/annotations.ts`). In a Root it is the Root's
    `target` until the column is there, which then consumes it (`RootedPdf`); by itself,
    `Loaded.tsx` hands it on. The column is sent there as by its seek bar, once it is open and
    no template holds it still, and to its last page for one past it. Focus stays where it
    was, on the annotation picked, say, so the status says the page (4.1.3). A region or a
    time is nothing of a PDF's: such a target is let go as it opens. Document opens its full
    viewer for one. What Clover writes (`onContentStateChange`) names no page yet, nor does a
    Range lead to one.
  - The column says where it is only after a key has moved it to another page and it has come to
    rest, never for a wheel or a finger, and a page or a picture it can't show once,
    however many there are, and no more once every page shows.
  - Its title (`title.ts`) is the `label` the page gives the view, else the PDF's own, its
    Canvas's, its Manifest's, else its file's name: never the PDF's own where that only repeats
    the end of its address.
  - The pages give their own language to what is in them (`HostLanguageContext`), so Clover's own
    words there, a note or a word of the interface, are marked against the PDF's language and
    not the page's (WCAG 3.1.2).
  - Its focus ring is an element beside the column (`.clover-pdf-ring`), as a box that scrolls
    takes its own away with it.
  - A page's box is `contain: strict` (`PdfPages.tsx`), and never
    `content-visibility: auto`. A page more than a window from view has its words in flow
    (`layRuns()`, `text/layer.ts`): Safari keeps a layer for each run that is positioned
    or stretched, in view or not, and goes through them all at every scroll, key and zoom.
    Each run starts where it did, an inline block that takes no room, put there by its
    margins, so it is read, found and copied from its own place, and says that it has no
    `position` and no `transform`, which a web page may give every `span`. As its page
    comes near or goes, its runs are laid in tasks of about 25 ms, from the last, since a
    browser looks for the next layer after each that gets one. As floats, laid all at
    once, the 5,500 runs of a newspaper's page held Safari's engine for as long as 2.4 s
    as it was turned to, Firefox for 2.0 s and Chromium for 0.7 s, and never more than 0.3
    s now (December 25, 2026); one of 25,000 runs still holds Safari's for about a second.
    Where the page is near view already, its words are laid over their glyphs before they
    go in (`PageWords.tsx`), so once.
  - A page's layer always has a `transform`, by nothing where the PDF doesn't turn the
    page (`TURNED`): as Safari's Find brings words that go over two runs into view, it
    goes by the lines they are in as well, all at the top of a page that is far from view,
    and so stopped short of them (December 25, 2026). In a box with a transform it goes by
    the words alone. Firefox finds such words only while their page is far from view, and
    Chromium never.
  - What places a run is inline, in plain lengths, and as few as will do (`readLayer()`):
    PDF.js's custom properties are read once and taken off, as with them each run took
    Safari nearly twice the memory, and any browser half as much again. Over its glyphs
    all of it is in the run's `transform`, its place too, which a browser would have at a
    whole pixel by its margins, and which `* { margin: 0 !important }` would take.
  - In a stylesheet that loads with a PDF, never a bare tag after `:focus-visible`
    (`.x:focus-visible > span`): Chromium then styles every `span` under whatever takes
    focus. Use a class (`clover-pdf-link-box`).
- **The seek bar** is `PdfSeek.tsx` (2026-12-27), over the view's foot. Mat asked for "a
  subpager of some sort", to go through a PDF's pages "without confusing the items (canvas
  / spreads)", and of four sketches on the real Viewer took this one: "I like the seekbar
  as the strongest . go with it. do not include others." So no field for a page's number,
  no list of pages, and no second strip. It is the view's own, with no prop, so every
  template, a Body, a Canvas and `Pdf` by itself have it alike. The rest is an agent's.
  - In it are the page at the top ("3 / 137", for the eye alone, since the slider says it
    and each page is named by it), a native range input named "Page" (`pdfPage`), and a
    page back and on, so no page needs a drag (WCAG 2.5.7). It is before the column in the
    tree, or every link in view would be between the two.
  - The widest figure keeps its room beside the page's, unseen, by a style of its own and
    never by `hidden`: Tailwind's reset, which the docs have, takes that out of the layout
    over any sheet of Clover's (`!important`, in a layer). The rail moved 9px from under a
    finger there as the figure gained a digit (2026-12-27, on an iPhone).
  - There is none where there is nothing to go through, a PDF of one page or one that
    could not be opened, nor where the pages are not yet the visitor's to move: behind a
    placeholder, and held among Document's (`hasSeek`). `controls={false}` takes it with
    the rest.
  - It moves the column by `turnTo`, and a wheel over it by `wheel` (`column.ts`), and
    focus stays on it; `goTo`, a link's, takes focus to the page. A page it was sent to
    stays the one named where the PDF ends before that can reach the top (`isSent`), until
    the column is scrolled, or the last pages of a PDF could not be told apart. The slider
    says its own page (`aria-valuetext`, the page's label first), so the status says only
    where the buttons go (WCAG 4.1.3).
  - Down and Page Down go on, as the pages run, where a browser's own slider goes back,
    and they stop there: in Document they would turn its pages too.
  - The page pointed at, dragged to or, with the keyboard's focus, gone to, shows in a
    `Tip` over the rail (`data-active`), which Escape puts away and a pointer can rest on
    (WCAG 1.4.13). Its picture is the column's to make (`picture`): from the page's own
    where that is painted (`smaller`, `paint.ts`), else painted small, after the pages in
    view and once the pointer has rested, as PDF.js has one worker. The last 24 are kept
    (`SMALL_MOST`). The view cuts off what is past its top, so in a short Body the picture
    is made smaller, and is left out where there would be too little to see (`PagePicture`).
  - The last page, and a link that takes focus, end clear of it (`--clover-pdf-foot`; WCAG
    2.4.11). A layout with something of its own over the view's foot says how tall it is
    by `--clover-canvas-foot-height`, as Document does for its way back and its pager, and
    the bar lies over that.
  - Its rail, thumb and ring are a recording's and an animation's (`ui/Rail.css`), and so
    is how a place on it is reckoned (`Canvas/media/seekGaps.ts`). On a page written right
    to left its thumb, its fill, its popover and its keys all run from the left, one of the
    two ways N30 (`ACCESSIBILITY.md`) leaves open for a recording's, whose thumb alone runs
    from the right.
- **A page's words** are `text/PageWords.tsx`, one for each page the column says is to
  have its own: PDF.js's text layer (`layer.ts`), the PDF's tags round its words
  (`structure.ts`, `signs.ts`, `tables.ts`), its links (`links.ts`), built apart and put in whole. The
  words never move: an element for a tag has no place of its own, and what places the
  words and keeps them unseen is inline, on each run, so they lie over their glyphs and
  show none of a web page's own colors for a `span`, under `base.css` and with no
  stylesheet too. The layer is the page at one CSS pixel to a unit under one transform
  (`--clover-pdf-scale`), so a zoom costs a transform a page.
  - **A page of few units has more pixels to each** (`sheetOf()`, `layer.ts`; December 25,
    2026): as many, doubled, as make its longer side 400 or more, so 64 where one is
    measured in inches, and 1 for nearly every PDF. A browser starts whatever it
    stretches, and a focus ring's shadow, at a whole pixel, and has letters under a pixel
    or two as tall as nothing: at a pixel to an inch a drag took the words three lines
    away, Chromium's ring round a link was on whole inches, Safari showed none (WCAG
    2.4.7), and a press an inch from a link went to it. What `readLayer`, `readLinks`,
    `addPainted` and `addStructure` place is in the layer's pixels, by the page's `Sheet`,
    never in the PDF's own units.
  - **A link's ring is an element of its own** in each of its boxes
    (`.clover-pdf-link-ring`, `anchorOf`; December 25, 2026), as large as it shows on the
    web page and scaled back down, so its bands are whole pixels: as a shadow on the link
    itself they were parts of the layer's, and three presses into a page Safari showed
    none of the ring, or two of its sides, as Chromium did at the most zoom (WCAG 2.4.7).
    Its place is in its `transform`, as a run's is, and round the outside of a border the
    PDF gives its links, as LaTeX does.
  - **What a web page gives every element**, or every `span`, link or line break, is kept
    from them by `words.css`, each with `!important`, which in a layer is over the page's
    own (December 25, 2026): many a sheet for print makes all text black; a page's
    `::selection` showed the words over the PDF's own, doubled in Safari;
    `a { box-shadow: … }`, a line under each link in older WordPress themes, took the ring
    from a link with focus (WCAG 2.4.7), and so did `a span { visibility: hidden }`, as of
    a tip in each; `overflow: hidden` took words far from view out of a copy, and
    `br { display: none }` its line breaks; `max-width: 100% !important`, a known mend for
    pages too wide for a phone, left the layer no width, and its words and links dead; and
    a line's height, or a direction, an alignment or a size the page forces on all, moved
    them by up to a page, so the layer's own are there too. A page's picture and its words
    have no margin, inline, as one on every `div` moved the picture from under them. An
    important rule in a layer before Clover's is over these, as in Tailwind 4's `base`, so
    the words have no fill either (`-webkit-text-fill-color`, inline on the layer), which
    such a rule for color leaves alone. base.css has all of it (`structural`,
    `build/tiers.mjs`), but no ring of Clover's, so a link with the keyboard's focus keeps
    what the page marks its own by: a shadow, a line in its text's color, an `::after`
    (WCAG 2.4.7). What else a real page's sheet does to them goes there, never inline on
    each, as its property begins (`initial`; Firefox keeps a `0` or a `none` for each run,
    29 MB over a scan of 50 pages), and in its tests in `e2e/specs/pdf.spec.ts`. The one
    exception is the font of words typed on a page, important inline, as how tall their
    lines are says how they are stretched, and a visitor may space all lines out (WCAG
    1.4.12). A picture's text has the same in `Canvas/text/TextLayer.css`, and its tests
    in `text.spec.ts`.
  - **How tall the words are** is measured, never reckoned (`sizeOf`, `fitRuns`,
    `fitPainted`; December 25, 2026): a visitor can have a least size for letters, or all
    text larger, and Firefox has a least of 10 for Thai as it comes. Each run is set on
    lines as tall as its letters, so its height is what they are really set in, and it is
    stretched by that. PDF.js asks once, by a letter it puts in the page's `body`
    (`--min-font-size`), which has one answer for every language, and which
    `body > div { min-height: 100vh }` made as tall as the window: Clover reads none of
    it. Safari's heights are whole pixels, before 16 rounded up too, so one is taken only
    where it is more than 0.6 over what was asked for. Over their glyphs letters are set
    in 4 pixels or more (`LETTERS`), as less can't be pressed; far from view a run has its
    own size, or its visitor's least: at 16 or 24 times it, Find brought no word into view
    once the page was zoomed in.
  - **How wide they are** is in the size their letters are set in: a run's font, made as
    many times larger or smaller as PDF.js reckons the run is to be stretched
    (`--scale-x`), to a quarter of a unit, as a browser keeps a font for each size, and
    its transform does the rest (December 25, 2026). So far from view too, where nothing
    is stretched, each word is about where it will be. At the font's own size, one run in
    ten ended more than 12 units off, on a page 600 wide, and the farthest 37, so Safari's
    Find left a word late in a line out of sight at the side of a PDF zoomed in. PDF.js
    reckons by a canvas in the page, which Chromium spaces as the page spaces every
    element, so Clover holds its spacing (`DISPLAY`), as `words.css` does the runs'.
  - **All a PDF says is its own**: its words and names go in by `textContent` and `setAttribute`
    alone, its addresses through `followable()`, its languages only where they are well formed,
    its styles through CSSOM. Its tags' names are looked up in a `Map` or by an expression, never
    as an object's keys. None of its ids stays in the page.
  - **What a tag becomes** is in `structure.ts`'s `ROLES` and `addStructure`: a section, a
    division and a tag Clover doesn't know are plain. Hn is `headingLevel` + n − 1, and one with
    no level takes it from the parts, articles and sections it is in; past h6 it names the group
    it heads. A list holds items alone, a table rows alone and a row cells alone, whatever the
    PDF has put between, so no role is ever outside the one it needs.
  - **A language is the innermost thing's that names one**: a mark round the words (`lang`
    on each piece in `readingOrder`, then on its run), else the tag, else the document. A
    mark that names a language and no id is still left out of the layer, as it would end a
    line. `languageIn` gives what is said in words' place (a link's name, a header or a
    caption told to the next page) the language they all have. One rule says what a
    language is, for the document too (`languageOf`, `tags.ts`): "French", typed by hand,
    is none.
  - **A table over pages** is one on each: PDF.js gives a page every row, those elsewhere empty.
    The rows elsewhere are left out but for its columns' headers, whose words the page before
    hands on (`carried`, `carryHeaders`), whichever is made first. The corner over a
    column of rows' names is often a plain cell, so a row it opens is still the columns'
    headers, but in a table of two columns only the first row is, as those after it are
    most likely numbers and names. What is handed on is words and numbers, so no page
    keeps another's elements.
  - **What a PDF can say any number of has a most**: a table's columns in all
    (`MOST_COLUMNS`), the headers a cell names (`MOST_HEADERS`), a link's boxes
    (`MOST_BOXES`), the runs of a line looked at for twins (`MOST_IN_LINE`).
    `text/hostile.test.ts` holds them.
  - **A link's words are its name**, so they are hidden beside it, unless they hold a heading, a
    list or a table. Hidden words never hold a link, since a key still reaches it. They
    are marked `data-named` there, as they are read all the same: what asks whether words
    are read goes by `UNREAD` (`tags.ts`), never by `aria-hidden` alone. Its border is the
    PDF's, or none, never the web page's own for its links.
  - **Words never wait for where a link goes** (`PdfLink.to`): PDF.js may load much of the
    file to find a page. Its anchor is there at once, a press before the page is known
    goes there once it is (the last one pressed), one that only its page's number can name
    is hidden until it has it, and one that goes nowhere is taken out, its words read
    again, or as focus leaves it.
  - **What a page has in its picture alone is read too** (`readLinks`, `addPainted`): what is
    typed in a field, chosen in a list, or noted on the page (`FreeText`), and a box as "☑" or
    "☐". It goes in as PDF.js puts in the words a tag names, so a tag can have it, else after its
    label: the words before it on its line, or right over its start. A password is never read,
    nor what the PDF hides or prints alone. Nothing of a form can be filled in or pressed.
  - **A link or a field with no tag goes by the runs round it** (`links.ts`, `byRun`): after the
    last it lies on, else after those before it on its line, else after the whole line over it,
    along each line as that is read, on a turned page too. Runs and links can be thousands
    each: each run's line is worked out once (`lineOf`), a box is held against those near
    it alone, and the web page has its thread back every 50 ms (`SLICE`), so `addPainted`
    and `placeLinks` are awaited, and each `await` in `PageWords` is followed by a look at
    whether the page is still wanted.
  - **The order words are read in** is the tags', and with none the order they are painted, but
    for a line of Hebrew or Arabic, which many PDFs paint from its left (`order.ts`; WCAG
    1.3.2): PDF.js turns the words round within a run and not the runs of a line. `inOrder` has
    the rules, over a line put in one letter for each word or mark (`kindOf`): words from the
    left keep their order among those from the right, and a space or a mark beside them goes the
    line's way, so "9." painted ".9" is read "9.". A line with words of both ways goes the way
    its marks tell, where a comma or a stop has a space only at its left, else as the lines over
    it do, each counting half as much as the next, since PDF.js says nothing of which way a
    paragraph goes. `face` then turns each bracket to open or to close: a PDF mostly has it by
    its shape.
  - **A sign no tag names stays with the words it is by** (`signs.ts`; December 26, 2026), as
    the dots of a contents list, a bullet, an arrow and a tick do. A PDF marks those as no
    part of its words, and Chrome's have what a web page hides in no mark at all. A selection
    goes by the order everything has here: with the dots after the whole list, where all else
    that no tag names goes, a drag that ended on a line's took every line under it.
    - What isn't read goes beside the nearest words on its line, of those painted before it
      and after it. But a number more than two ems off, as a line's in the margin is, stays
      where the page paints it, after the whole: in the midst of a paragraph, it would be
      copied and lit up with the sentence it is level with. So does a page's foot painted
      between two columns, on no line of theirs.
    - What is read, a mark with no letter or number in it, goes in an item or a cell only
      where it can be no other's: a tick read with the wrong one says what isn't so (WCAG
      1.3.1). Else it goes after the whole list, table or paragraph, as words do, in the order
      they are painted, which says nothing false. Nearest to words that no tag names, it stays
      with those, as a formula's signs do with its letters.
    - All that is painted between two items of a list is of one of them, so there it is weighed
      against those two alone. Elsewhere it is against all the words of the page that it is level
      with, within half an em of their lines (`ON_LINE`), as another column's may be nearer to it
      than its own (`nearOf`). Beside them it is level too with its foot where theirs is, as a
      larger icon in a line of words has it (`ON_FOOT`).
    - Not all that is near says where it is (`isBy`): a mark of no width doesn't, as a vowel's
      may be, nor do words set down the page by a sign that isn't, as a column's turned head is
      over the ticks in its rows.
    - With words on both its sides, it goes by the list's others that share a character with it
      that is seen (`sides`, `SEEN`: an emoji has an unseen one that says how it looks), of which
      only those that can be no other's tell, and before words only as far
      from them as another is. Or it is plain: within 0.6 em of words, and more than twice as far
      from those on the other side, with none of its list's others against it (`isPlain`). Where
      the page paints it by words on its line, it is theirs, or no one's for sure.
    - On a line of its own it is no one's, as a divider is, or the stars under a name: nothing
      tells whether it is of the words over it or of those under it.
    - It is a cell's within an em of its words, in a row with as many cells as any, and by no
      empty one: Chrome leaves a cell out of its tags with nothing in it that a tag names.
    - Chrome paints what floats before the words round it, and what is placed, faded or moved
      (`position`, `opacity`, `transform`) after them all, so such a sign may be painted far from
      its own words, with only where it is to go by.
    - Hung beside all its words, as a quotation's mark is, it is heard before the first of
      them, whichever of their lines it is level with, unless it is painted among them, as
      the marks before each line of a letter that is quoted are. What isn't read stays by its
      own line, for a selection.
    - It goes beside all of its words' mark, which may go on over several lines, and never
      between hidden words and what is read for them (`STANDS`). What is read goes outside the
      hidden words, or nobody would hear it. What isn't stays among them, as a contents list's
      dots do in lines that are links. A row of stars in several pieces is one sign.
    - All the signs of a page are measured against so many words and no more (`LOOKS_MOST`),
      as a chart can have thousands of dots. The one they run out on, and the rest, go after the
      whole.
    - A change is measured before it stays, by the signs read with another's words above all. Of
      179 pages that Chrome printed, with hidden signs in lists, cards, menus, tables and
      quotations, 117 have each sign in the item or cell the web page has it in, and 60 have some
      after the whole. In two, a sign with a column of its own (a star, an arrow) is read with
      the cell beside it, in its own row, as Chrome leaves that column out. Of 6,820 more made of
      such pieces at random, in two columns or three, from the left and from the right, three
      have a sign in another's item, each a faded or placed ornament right by the next column's
      words. The rule as it first was, by the words painted next to a sign, had 1,463.
  - **A vowel's mark goes after the letter it lies on** (`pointed`), as Hebrew and Arabic are
    written in Unicode, though many PDFs paint it apart, before its letter and off its line.
    Letters come from PDF.js by the shapes the PDF names (`disableNormalization`), and `plain`
    names them plainly once they are in order: PDF.js does so first, and a letter with its mark
    in one came out mark first.
  - **What a PDF says its glyphs stand for is read in their place** (`/ActualText`, by a mark
    round them; `actual` in `readingOrder`): the first run of them has all the words, as long as
    they all are. PDF.js gives it by a change of Clover's (`WORKER`, "what a mark gives"), so a
    unit test, on PDF.js's published build, hands it over by hand.
  - **Words painted twice in one place are read once** (`onceEach`, `layer.ts`; WCAG
    1.3.1): older programs do so for a bolder look or a shadow. PDF.js may break the two
    into other runs, so a run is one's twin where those it lies on, a tenth of their
    height away at the most, have all its words between them, and in that place: a vowel
    of Hindi's is often painted on its own, within a word that has another. The one a tag
    names stays. A copy painted letter by letter, each letter twice before the next, is
    still read twice.
  - **A space goes between two runs that lie apart** (`spaceRuns`): what ends a line in PDF.js's
    layer is out of the accessibility tree, so the last word of a line and the first of the next
    would be read as one. None goes where the script has none between words (Chinese, Japanese,
    Thai, Lao, Khmer, Burmese and Tibetan; `ANY_UNSPACED`), after a soft hyphen, or within a word
    whose letters change size halfway, as small capitals do and a chapter's first letter
    (`touch`).
  - **Selection** starts from PDF.js's viewer's (`selection.ts`): a blank under the words
    that follows the selection's end, so a drag over a gap doesn't take the page. **Where
    a drag goes on that blank is Clover's** (December 25, 2026). A browser goes by the
    order the page has its words in, in PDF.js's own viewer too: from beside a line
    Chromium started no selection, and Firefox and Safari's engine took all from there to
    the page's end, and one begun on words that went out to the margin and down had none
    of the lines it went by. So it goes from where the press was, or on the blank from the
    words nearest to that, to the words nearest to the pointer. Off the pages, as past the
    edge of their view, it keeps to the nearest of its own PDF, as in a browser's own
    viewer, where a web page's selection would go on into the rest of it. On words one
    begun there goes where the browser has it, and one begun on the blank to the letter
    under the pointer (`placeAt`): Firefox takes up no press on what is selected until it
    is let go of, and by its first move Chromium may have no more than a caret, and not
    where the press was. All of a drag is the browser's where two or three presses begin
    it, which goes on by whole words or lines, where one does with Shift, Control or
    Command on words, and where one does on what is selected, which may be to drag that,
    unless the browser has it start anew. With Shift it is only where the last press was
    on words too, as Firefox has one on the blank elsewhere.
  - **It has the last word on a drag** (`setEnds`, by `setBaseAndExtent`): at each
    `pointermove`, as the pages scroll under it, each time the browser changes the
    selection, and before each frame (`keep`), since Safari's engine looks where the
    pointer is 20 times a second while the button is down, and Chromium at each frame. But
    nothing is selected before a browser has had a press's first move (`isMoved`): those
    two take a press on what is selected for one to drag that, and go by what is selected
    as it first moves. So a press on the blank lets go of what was selected just before
    that, but with Shift: where that goes on to the next page, the blank is among its
    words. On a Mac only one held some 150 milliseconds is taken so, and a test of it
    waits as long. Firefox has a press on what is selected wait until just after its
    `pointerup`, so one on the blank there, or with Shift, ends after that (`isLate`), and
    any other at once, since what a web page makes of a selection as it is let go of
    stays. It says that a drag is on the box it began in, wherever it goes, so what is
    under the pointer is asked of the document. What a script selects has a direction,
    where on a Mac what a mouse selects has none, so there Shift with an arrow moves the
    end that a drag over lines went to. `addRange` gives it none again, but lost the
    selection in Safari's engine as it was let go of, so that is left. The blank still
    lies where the selection is to stop, for the drags that are a browser's own and for a
    finger's handles: on the side of the words where the selection is, after a run it has
    none of, and once there it is not put there again. The next press leaves it there if
    it is on it, since Chromium gives focus by what is under a press, and gave it to
    nothing where that had gone. And it goes only a task after a press's end (`up`), once
    a browser has given the `mouseup` too: an older Firefox (97, the oldest Clover runs
    in) gave none once what the pointer was over had gone, and went on selecting with no
    button held, and in Safari's engine the web page heard none. A test looks at each
    frame of a drag that rests, and aims 2 pixels inside a line, as Firefox has the blank
    half a pixel into it. A page's links let the pointer through to the words while they
    are being selected. Select all in a browser's menu and a right-click on a Mac end with
    no `pointerup` or key, so half a second with no change (`REST`) and `contextmenu` end
    it too.
  - **A copy is the words alone**, a line for each of the page's, or none of Clover's doing
    where nothing is selected, so what was copied before stays, and leaves focus where it
    was: what is left out of it is so by `display`, never `hidden`, for which Chromium
    takes focus from a link at once.
  - **What a finger or a pen selects keeps the blank** for as long as it is there (`settle`;
    December 25, 2026, tried in Android's own Chrome), and only its links go back to being
    pressed. A web page hears nothing there of a selection's handles until they have changed
    it: with the blank gone, a finger that rested on one and then moved took all as far as
    the next heading. It lies by the handle that is held. Taking the one at the start
    changes nothing but the way the selection goes, from its end to its start, so that tells
    it (`isBack`).
  - **An iPhone's handles** are pressed as anything else is, but nothing says which it takes
    up. It is the one whose knob is nearer, a little over the line a selection starts on or
    under the one it ends on (`KNOB`), so the blank goes to that at the press (`putBlank`;
    December 25, 2026, tried in iOS 26's Safari, in the Simulator): by the other, the first
    move had the end cross over all that was selected, and by the lines alone a word of two
    letters had the wrong one. And once a finger is off the words, an iPhone has the end it
    holds on the blank itself, and highlights all of that, a page, so the end goes back to
    the last letter before it, or the start to the first after it (`letterBy`), while the
    finger is down and for `REST` after, as a flick's last change comes once it is up
    (`upAt`). The knobs are measured by those letters themselves (`knobBy`), wherever an end
    was let go of: between two pages, by a space, by a link, or after the last letter of a
    line that wraps, a place has no box to say where it is. By the window's corner, the handle
    seemed the other one the second time it was taken up. Both are for an iPhone and an iPad
    alone, its pencil as a finger (`hasHandles`): Android's Chrome does neither, and may put
    its handles away where a script selects, and a tablet's pen on a Mac has none. A second
    finger's press is none of its own (`isOther`). A hold on a handle that lies over a link
    is the link's, to an iPhone, as it is on any web page.
  - **A key finds no blank** (December 25, 2026): there is none while one with Shift is down
    (`isKeyed`), and what a finger selected has it back once that is let go of. On it the
    end of a selection stopped a time more at each line's end for as long as a key was held,
    at a line's break in a PDF with no tags it went no further, and a key took Safari's
    engine more than twice as long, over a page of 7,200 words. A screen reader may take a
    selection on with no key or press a page hears, as WebKit has VoiceOver do on an iPhone.
    So an end that is on the blank by no finger is never put back: after a finger's press on
    an iPhone the blank goes instead, and else it stays where it is (`isPageBlank`). That is
    tried by a script (`Selection.modify`), and not yet with VoiceOver.
  - **What else a press on the blank goes by** (December 25, 2026). With Shift it goes on
    from the end the selection went from, but in Safari and Chromium on a Mac from the
    farther one, before a selection or after it, as they do from a press on words. What
    two or three presses selected stays whole through each press with Shift after them,
    which goes from the farther end of that (`whole`). With nothing selected, it goes from
    there. A pen's is to scroll until a browser gives a `mousedown` for it too, so what is
    selected stays. Chrome puts elements of its own round the words it translates, so a
    place's run is the one around it (`runOf`), never its parent, or the blank would go
    inside the run and cover that alone; and never one around Clover, as a dialog's root
    has a run's role too. A press's end is heard before a web page can keep it to itself,
    and one whose `mousedown` the page prevents selects nothing, as anywhere else. One
    whose `pointerdown` it keeps to itself, as a slider of its own may, is no press of
    Clover's. In Chromium what is just over a line, up to a sixth of its height, is on its
    words too, and on a Mac a press there goes to the line's start, so only a point on a
    run's own line counts as on them (`isOnLine`), but for the second press of two, by
    which a browser selects a word.
  - **The words nearest to a press** (`nearestTo`, `layer.ts`; December 25, 2026) are in
    its own column. There, a line the press is level with comes first, however far, then
    the nearest over or under it. A line is level within 0.6 of its size, half of what
    most lines are apart; when that was weighed against how far along the line is, a press
    after a short line's end went to the line above one time in five. A PDF says nothing
    of columns, so the run nearest to the press gives the column, with what is beside a
    run counted twice. The column is then the runs before and after that one in the page's
    order, until one goes back up the page as the next column's first line or the next
    cell's does, and those over or under its line, since some pages paint their columns in
    any order. A page of one column comes out as it would without this, except where it
    paints its foot first. By a note in the margin, but some lines over all of it or under
    it, a line of the text that the press is level with counts too (three times the note's
    letters: nearer, as just under the last line of a short column, the column has it). Of
    the line that comes first, the run nearest along it is the one, since a line may have
    words of several sizes, and the larger are level with more.
  - **A run is stretched to its glyphs' length as the page has it** (`fitRuns`), never as a
    canvas measures it: Chromium kerns across a space in the page alone. Inside a run the words
    drift from their glyphs by a few pixels at most, as in every viewer built on PDF.js: each run
    is one text node in the system's font. How high a run lies is by the font its language has on
    the visitor's system, so `readLayer` hands PDF.js the PDF's language with its text.
  - **At PDF.js's next version**, look again at what the words go by that it may change,
    each held by a unit test that opens a real PDF with PDF.js's own build: `TextLayer`'s
    `textDivs`, one for each item with a `str`, in their order; its custom properties
    (`--scale-x` and `--rotate`; `--font-height` goes unread, as it is to a hundredth of a
    unit, near a point on a page measured in inches, and an item's `transform` has it whole)
    and `role="presentation"` on each run;
    `.markedContent` and the ids `p…_mc…` and `pdfjs_internal_id_…`; a page's `view` and
    `userUnit`; of an annotation `overlaidText`, the order of `quadPoints`, `textContent`
    and `textPosition` (where its last line starts, but the first where PDF.js makes a
    note's look itself, its lines 1.35 times its font's height apart, and wrong there for a
    note turned 180 or 270 degrees, which `readLinks` works out), `hasAppearance`,
    and `exportValue` or `buttonValue`; and `disableNormalization`, whose list of letters
    by their shapes `plain` follows (`normalizeUnicode`). Two more no real PDF holds in a
    test: that PDF.js turns round the words of a run from the right and leaves its
    brackets by their shape (`bidi`), and that a mark round words ends their run.

- **Tests.** `components/Pdf/testing/pdf.ts` has a PDF of pages of any sizes whose paints a test
  finishes by hand (`fakePdf`) and a column with sizes in jsdom (`stubColumn`).
  `text/testing/pdf.tsx` has PDF.js's published build for Node, in jsdom, open the kept PDFs
  (`kept`), or one made for the test from its tags (`made`), and `outline` says what a page's
  tree is, a line for each thing assistive technology gets. jsdom computes no layout: where the
  words lie, and what each browser's own tree says, are the end-to-end tests'. The kept PDFs are
  Clover's own (`src/fixtures/pdf/`, whose README says what each has): `make/make.mjs` writes
  them, the same bytes each time (`jpeg2000.pdf` on macOS alone, whose `sips` encodes its
  picture), and `fixtures.test.ts` makes them again.

## Canvas

- `Canvas` (`src/components/Canvas/`, exported as `Canvas`) is Clover's own **2D**
  renderer. It replaces OpenSeadragon (images) and Vidstack (A/V), which 4.x does not use. It is
  2D only. 3D (IIIF Presentation 4 Scenes) is `Scene`'s, a separate component (below),
  so do not add 3D abstractions such as 4×4 matrices or perspective cameras.
- The renderer core is framework-free in `src/lib/renderer/`. `CanvasRenderer` owns the
  camera (`camera/`), frame loop (`loop/`), input (`input/`), loading (`io/`) and painters
  (`backends/`). The React component is a thin host.
- Painters sit behind one `Backend` interface. WebGL2 is primary and Canvas2D is a
  full-fidelity fallback. `DomLayers` positions real `<img>`/`<video>` elements with the same
  camera transform.
- **An image keeps its shape** (Mat, 2026-11-19: "fit to bounds. never let it escape the
  bounds of declared canvas/image. but match aspect ratio to fit and not fill. center."):
  `layoutItems` fits each image inside its `placement` at the shape of its pixels as shown
  (`turn ?? clip`), centered (`containAspect`, `math/rect.ts`, which a video's fit shares),
  so a body or Canvas that declares a size its file does not have (Bergen's 1024 × 1024 for
  a 1024 × 690 photograph) is never stretched. The Canvas stays the source of truth and the
  image exists within it (Mat, 2026-11-19): the world stays the places, the Canvases as
  declared, so annotations keep their Canvas coordinates. Images without places keep their
  declared coordinates.
- **An image is turned by the renderer, never by its server** (Cookbook 0040, 2026-10-29):
  an `ImageApiSelector`'s `rotation` (`resolveBody`, `Canvas/layout.ts`) reaches
  `SceneImage.rotation` as written, and `prepareItem` makes it a `turn`
  (`scene/sceneItem.ts`): the clip turned about its middle, mirrored first after `!`, into
  its bounding box, which is fitted inside `placement`. Tiles are asked unturned (rotation `0`, which
  every server gives, whatever its `info.json` offers), and the turn is one more affine in
  each draw's transform. What reads an item's pixels from the world goes through
  `orientOf`, `shownToPixels` and `itemToWorld`, never `clip` and `rect` alone, so a turned
  item wants the tiles under the view. A resource's CSS never turns it (0045's rule).
- **Selectable text** (Mat, 2026-11-16: "highlight text like a PDF viewer would"; then
  "let's not limit to text granularity … trust it", "string each annotation together.
  do a `space` gap between. no line breaks"). `Canvas/textUnits.ts` reads every
  `supplementing` annotation on an `xywh` region with no time, and any with a
  `textGranularity`, into runs (only the finest granularity a Canvas gives, so lines and
  words are never both taken); `Canvas/text/TextLayer.tsx`, loaded by `AnnotationState`
  the first time a view has some, lays them in the renderer's `WorldLayer`
  (`lib/renderer/overlays/WorldLayer.ts`: one camera transform for the layer, under the
  hotspots), unseen and `aria-hidden`, each run its region's height and stretched to its
  width. A mouse or a hovering pen on it selects (`GestureController`'s `onText`), a
  finger pans; Control or Command with A on the viewport selects all. A copy, and the
  popover a held selection shows (a status, with Copy and Close), join the runs with one
  space. The keyboard reaches the popover by Tab, its words first where they scroll (a
  stop named "Selected text"; N77, 2026-12-22), though as the focus moves Safari lets a
  page's selection go and Firefox makes it a caret, either of which would put it away: so
  focus coming to it puts the selection back in a microtask (`keepSelection`), after the
  browser's change and before `selectionchange`. The focus is back on the viewport before
  the popover goes (`show`), never in an effect's cleanup, whose focus React undoes. Its
  styles are the `text` part sheet, loaded with it, which keeps the runs unseen, selected
  too, and as wide as they are, whatever a web page gives every element or its own
  selection (`!important`; December 25, 2026). The Internet Archive's OCR (word by
  word, no granularity) is the fixture, `src/fixtures/internet-archive/`.
- **A Canvas's annotations' state is in the hotspots' chunk** (Mat, 2026-10-27):
  `Canvas/AnnotationState.tsx` holds which pages show, the placing, hover and pick,
  framing, seeking and the placeholder's quiet open, draws the hotspots, and reports a
  model CanvasView reads (through a ref where a callback outlives a render). New
  annotation behavior goes there, not in CanvasView; CanvasView sees only the model. It
  stays mounted through a view with no annotations, drawing nothing, so what it holds does
  not go with them; the hover does, as each view comes.
- **What a renderer may never need loads when it first does** (Mat, 2026-10-27; and
  2026-10-30, the placeholder's still and toggle, `Canvas/Placeholder.tsx`, lazy in
  `CanvasView`, where only a Canvas with a `placeholderContainer` draws it, 430 B of
  every Canvas page; the Canvas stays held back until it arrives): Canvas2D's code (one
  promise for the page; its canvas waits as `pending`, dropped if the renderer releases
  meanwhile), the DOM layer (with the first frame holding an element) and the hotspots'
  layer (`overlaysOf`, with the first hotspot; `overlays` is `null` until then , never
  absent: `hasCamera` (`Canvas/surface.ts`) tells the renderer from a Timeline's surface
  by `"overlays" in surface`). Their order in the host holds: the canvas, then the DOM
  layer, then the hotspots'. A new layer joins in that order, and loads with what needs
  it. Annotations always draw over paintings (Mat, 2026-11-26: "annotations/outlines
  should always draw over paintings"): every painting is drawn in the canvas or the DOM
  layer, both before the hotspots', and a layer that stacks what it holds (the DOM
  layer's items, by paint order) is a stacking context of its own,
  `isolation: isolate`, so no depth inside it rises over the layers after it (a
  CORS-less image's tiles had hidden the hotspots; `CanvasRenderer.test.ts` holds it).
- **WebGL contexts are rationed** (Mat, 2026-10-19: Chrome's face-in-a-box showed on the
  Canvas page). Browsers cap a page's contexts (about 16, 8 on Android) and kill the
  oldest past it, and Chrome paints a killed one with that picture. So a renderer takes a
  context only while its host is in the window (`inWindow` at construction, then its
  `IntersectionObserver`), never on creation alone; `backends/contexts.ts` holds Clover's
  to `MAX_CONTEXTS` (6) page-wide, freeing the one out of view longest, else handing
  the newcomer Canvas2D; and on `webglcontextlost` the renderer drops the canvas at once
  and draws on with Canvas2D (`acquireBackend(false)`), trying WebGL again on its next
  return to view. Never leave a lost context's canvas in the page.
- Cross-origin pixels without CORS cannot be uploaded to WebGL. They are shown as a DOM
  layer, decided **per item, never per instance**.
- World units are the first image's own pixels (its declared IIIF `width`/`height` when
  known), so `getBounds()` is directly an `xywh=` region.
- Image services: `sources/imageService.ts` parses `info.json` for 3.0, 2.1.1 and 2.0 and
  spells **canonical** request URLs. A level 0 static tree answers to nothing else, which
  is also why a tile covering the whole image uses the region `full`.
- Every other picture Clover asks of an image service (thumbnails, Document's stills,
  Annotations' regions, the frames menu, the Map's overlay) is built there too, from the
  server's own `info.json`, read first (`sizedImageUrl`; Mat, 2026-10-24: "always look at
  info json and build accordingly/strictly"): never more pixels than the image or region
  has (the whole image at its own size, `full` or `max`, where a request would be larger:
  some servers refuse to scale up, the University of Washington's past 200%), within
  `maxWidth`, `maxHeight` and `maxArea`, `w,` (2.x) or `w,h` (3.0), at level 0 only a size
  it lists, and no region from a server that cannot cut. Never a URL templated on the
  service's id from what a manifest declares of it: its profile is not always the
  server's.
  `sources/tilePyramid.ts` builds levels from `tiles`, from `sizes`, or from tiles Clover
  derives itself. A service that cuts any region at any size (level 1 and up) is asked
  for tiles of at least `TILE_FLOOR` (1024 px; 2026-11-06): its smaller listed tiles
  joined, a whole number of them on its own grid (`joinedTile`), and its own cut that
  large where it lists none, each within `maxWidth`, `maxHeight` and `maxArea`; a level 0
  service only ever gets its own tiles. A host that refuses a tile Clover joined or cut
  (400, 403, 413 or 414: the Art Institute of Chicago's CDN serves only its 256 px grid,
  though its `info.json` says level 2; 2026-11-18) gets its own grid: the pyramid's
  `listed` replaces it from the next frame (`CanvasRenderer.refused`, from `TileCache`'s
  `onFailed`), and `sources/refusals.ts` remembers the host for the visit, so
  `resolveItem` builds its next images on the grid. A tile only Clover asks for, joined or
  cut (and a whole-image level its grid does not share), is sized by its region over the
  scale factor rounded down, never up as the Image API reckons a service's own tiles
  (`tile` in `servicePyramid`; 2026-11-19): a server that reads an image at its levels,
  such as Cantaloupe, reads the next sharper one for a size even a fraction of a pixel
  past the scale factor's, four times the pixels (Yale's, fresh: 549 px of a 2195 px
  region at scale factor 4 in 2.8 s, 548 in 0.5 s). The service's own tiles and listed
  sizes keep theirs, as every viewer asks for them alike. A host that answers its own grid far
  faster than joined tiles gets it too (2026-11-19, Mat: "yes, build it"): every load is
  timed (`sources/hostTiles.ts`; past a host's six connections, from when one frees), small
  answers (300 kpx or less) against large tiles (600 kpx or more; a whole image is never
  large, as a server that keeps what it has served sends its listed sizes at once), and
  once it has two of each a host gets its grid where a large answer is slower than 250 ms
  and than `max(2.5, join² / 2)` small ones, `join` the tiles a side Clover joins
  (`TilePyramid.join`); the answer may change twice, then holds.
  `CanvasRenderer.applyHostChoices` swaps an image's pyramid (`listed`, or `joined` back)
  only once nothing is on its way from that host, keeping the old one as
  `SceneItem.previous`, whose tiles in are drawn under the target level and stand in for
  the new tiles they cover, at their scale or finer, coarsest level included, which are not
  asked for (`planFrame`), so the picture never steps back and a view already whole asks
  for nothing. A server answers a 1024 px tile in
  1.1 to 1.4
  times a 256 px one's time (Northwestern's, e-codices' and Wellcome's, measured cold),
  and over HTTP/1.1 a browser sends six at a time, so 256 px tiles made a page's view a
  hundred round trips. Tests of the planner's choices build their pyramid on the
  service's own grid (`servicePyramid(info, 0)`).
- Each frame is decided by `scene/planFrame.ts`, which is pure. Its rectangle math stays
  inline: it runs per tile per frame, where a helper returning a rectangle would allocate
  (2026-10-27). `io/TileCache.ts` follows its required set: abort on supersede, a priority
  window, one retry, a negative cache, and a byte LRU. Tiles are keyed by URL and shared
  across items.
  - While the camera animates, `planFrame` wants the target level for its `destination`
    (where it lands), and for the views on the way only the coarsest level and one
    `IN_FLIGHT_LEVELS` (2) coarser than their target. Planning every in-between view at
    full resolution was 1.8× the tiles on a fast link (M3 benchmark). Draws are always
    of the current view.
  - At rest, under target tiles not yet in memory (`has`: one the upload budget holds
    back counts as in), it wants the level `IN_FLIGHT_LEVELS` coarser too, in
    `MIDDLE_BAND`, ahead of the target: about a sixteenth of the target's tiles, so a view
    needing a hundred sharpens in two steps rather than holding the coarsest level's blur
    (a 12× upscale on Northwestern's 256 px tiles) until the last one lands. It costs
    about a tenth more requests; OpenSeadragon asks for every level between.
  - Tile fetching is the speed a reader sees, and it was measured against OpenSeadragon
    6.1.1 and Atlas 3.3.5 on five servers' pages on 2026-11-06 (a harness of the three
    side by side, a proxy replaying each tile at a set server delay over HTTP/1.1 or
    HTTP/2, and what each drew judged from a screencast). Two waits were Clover's own:
    the cache's window of six requests (`maxInFlight`, 16 since then: OpenSeadragon sets
    no limit, Atlas ¾ of the cores, 4 to 10), and the view's tiles waiting on the
    coarsest. `setImages` now asks for the tiles of the view a new scene opens on as
    soon as every item's `info.json` is read (`landingWants`, kept as `landing` and put
    ahead of each frame's wants until the scene is shown), beside its coarsest rather
    than after them. `open` still waits on the coarsest, so a swap never flashes empty.
    A server on HTTP/1.1 (Northwestern's image server, 2026-11-06) gets six requests at a
    time from the browser whatever the window says.
  - A scene is prepared in its order, `PREPARE_AT_ONCE` (6) images at a time, each one's
    `info.json` and then at once its coarsest tiles before the next is begun (`inTurn`):
    a browser sends a server on HTTP/1.1 six requests at a time in the order asked, so a
    continuous Manifest's 31 `info.json` asked together kept every page's coarsest
    behind them (first page 2.1 s; 0.58 s in turn, 2026-11-06). On an empty Body a scene
    whose every image has a `placement` (as `canvasScene` gives them) goes up an image at
    a time (`placeSoFar`), each as its own coarsest is in, framed for the whole scene with
    the first, the closing step keeping the reader's view; with a scene on screen the
    new one replaces it whole, so a page turn never shows half a spread. Mat, 2026-11-06:
    "integrate Build page-at-a-time opening alongside the prefetch into 402".
  - `prefetch(images, { world })` reads the next view ahead. `CanvasView` hands it a
    Root's next view (`ahead`, from `selectNextCanvases`, `Connected.tsx`) once its own
    is drawn, and the renderer starts it in a frame where nothing moves, nothing loads
    and every wanted tile is in (`ahead`, `readAhead`): each image's `info.json`, into
    the shared info cache, then the coarsest and middle levels of its framed view
    (`landingWants` below `TARGET_BAND`) through `TileCache.prefetch`, which frames never
    abort. Its sharp tiles wait until it is shown; `setImages`, `clear` or a later call
    drops it. Never behind a placeholder still not yet opened (what loads behind one is
    Mat's call, open since 2026-11-06), nor for a recording. Measured: a Northwestern
    page turn's first picture 0.02 s from 0.68 s, every tile 0.72 s from 1.06 s, for
    three requests and 17 kB read for nothing where the page is never turned.
  - The WebGL2 backend samples half a mip level sharper than the GPU would (`LOD_BIAS`,
    `backends/webgl2/shaders.ts`): the planner draws a level at one to two of its pixels to
    a device pixel, where trilinear filtering blended in the level half as sharp, and text
    came out softer than OpenSeadragon and Atlas drew it (62–80% of an ideal Lanczos
    downscale's edge energy against their 75–88%, 2026-11-06). At −0.5 it matches them on
    text and print with little more moiré on a halftone; at −1 it shimmers.
  - `scene/uploadBudget.ts` caps new GPU uploads per frame (`UPLOAD_BUDGET_BYTES`, about
    two 512 px tiles, always at least one). A tile held back reads as missing to the
    planner, which paints the coarser level beneath it, and the frame loop runs again.
    Without it, a burst of tiles cost 10–30 ms in one frame at 4–6× CPU throttling.
    Backends report residency through `has(key)`.
- Controls render into `src/ui/ControlCluster.tsx`, the cluster's box and its hooks
  (copied from 3.x `Image`'s controls), which a Scene's `i` shares: `Canvas/Controls.tsx`
  writes the controls (`renderControl`, with click handlers) and lays them out (below).
  `ControlButtons` (`src/ui/controlButtons.ts`) includes `choice`.
  Labels come from `useCloverTranslation` (`t`), each with `lang={langOf(key)}`: see the
  root AGENTS.md's i18n section. `useClusterReach` (`src/ui/useClusterReach.ts`) writes
  how far the cluster's controls reach, `--clover-canvas-controls-width` and `-height`,
  on `.clover-canvas`, so the information box and the menus clear every row however the
  cluster wraps, and sets `data-popups="beside"` where a short Body leaves them under
  `BELOW_MIN` (112px) below it and `BESIDE_MIN` (128px) beside it (`ControlMenu.css`
  then hangs them from the top, beside the cluster). It measures the controls, not the
  cluster's box, which the pinned panel toggle's room is part of; the box itself takes
  no presses.
- **One row, never wrapped** (Mat, 2026-11-01: "I don't like when controls wrap lines …
  have a (More...) style button"; and, as its column was tried that day, "make it so the
  more expands a row out where other items are, and doesn't extend a line down. there
  should be a back button to see other options. the more should be + / - rotate, reset,
  and fullscreen controls"; it replaces rows that wrapped, 2026-10-20, and the column
  before them). A Canvas's cluster (`data-fit`) spans the Body's width, less its inset,
  the way out of full screen and a navigator, and holds one row at its end. Where the
  Canvas's controls all fit (`Fits`, measured as the Body's width changes and as controls
  come and go, each control's width read while it is laid out), they are the row.
  `Canvas/RowFits.tsx` holds that measuring, drawn with the controls (a Timeline's,
  which wrap, never draw it), for a PDF's row too: a control may be in a wrapper of its own
  there, found by what holds it, not by its `id` on the row's child.
  `Canvas/ImageControls.tsx` holds the button and its tray
  (More until 2026-11-01: Mat, "rename More as ImageControls. load it dynamically. don't
  include it in size"), loaded only where the row cannot hold the view's controls, or
  always (`collapseControls`, a placeholder's toggle), so a first view at most widths
  fetches none of it and the stated sizes leave it out; until it arrives the row holds
  them all. Focus that was on a control as they stopped fitting is handed on once it has
  arrived, and only where it was lost by then, to the page or to what is hidden
  (2026-12-24): moved on meanwhile, to an item or a panel opened over the view, it stays
  (WCAG 2.4.3). Its class names (`clover-canvas-more`…) are as they were.
  The row runs, left to right, the view's (`VIEW`, `Controls.tsx`: zoom in and out, the
  two turns, reset, full screen) and a placeholder's toggle, then Choice and the
  Canvas's own (the place, annotations, the `i`, at the row's end) (Mat, 2026-11-01:
  "make it now so order from right to left is: `i`, annotations, map, then the viewer
  controls"; the Canvas's own led the row for a while that day, and stood after the
  view's in another order before it). Where not all fit, the view's wait behind More
  (`more-<instance>`), in their place, the others keeping their order (Mat, 2026-11-01:
  "let's not cause other items to lose their ordering"); a host's own come after them and
  always keep their places.
  `collapseControls` says when (Mat, 2026-11-01: "only when full but add prop to
  canvas/body/templates to allow implementer to set as `auto` (default) or `always`";
  `moreControls` until later that day: "let's call it Collapse Controls … explain that
  this is for responsive reason and to increase screen space for media viewing"; the
  docs and descriptions say the controls collapse behind one button, never "More",
  which is the component's name in code alone): `"auto"`, where they do not all fit;
  `"always"`, wherever the Canvas offers any (no measuring then). Body hands it to Canvas
  alone (a Timeline's and a Scene's controls take none), and Default, Document
  (`Sheets`) and the Gallery's lightbox (`LightboxView`) to their Body;
  `collapse-controls` on `<clover-canvas>`, `<clover-body>` and `<clover-viewer>`.
  - More is a disclosure (`aria-expanded`, `aria-controls`), named for what it does now,
    "Expand viewer controls" and "Collapse viewer controls" (`canvasExpandControls`,
    `canvasCollapseControls`; Mat, 2026-11-01: "don't label this more controls"; "More
    controls" until then), as an image's placeholder toggle, which is More, is (`more` on
    `PlaceholderToggle`: "it should be the same in both cases"; "View image" where
    the Canvas offers no view controls), its tray the group "Viewer controls"
    (`canvasViewerControls`); its glyph a placeholder's
    toggle's, the magnifier, + to open and − while open (Mat, 2026-11-01: "make icon
    always the placeholder toggle"; an ellipsis, plus-minus, sliders, move arrows, a pad,
    a ring, viewfinders and a picture in one were shown that day). Pressed, by Enter or
    Space too, its tray opens where More was, running left: the view's controls (a group
    "Viewer controls"), then More, the close, at its end (Mat, 2026-11-01: "the close
    should be on the right. and the controls should extend[] to [the] left side of things
    as long as there is room"), in the DOM's order too, focus kept on More as it moves in
    the page; the others stay in sight to its right (Mat, 2026-11-01: "make it so the
    other controls are still visible and don't disappear. just expand the controls to the
    left. let's see but be prepared to revert"; until then the tray took their place), the
    tray taking what room the row has left; `xs` apart, as every control on the row is
    (Mat, 2026-11-01: "normalize control gaps"; "tighter gap on controls"), on one ground
    between and around them all, `3xs` past them (Mat, 2026-11-01: "bringing the deck in
    1 step of padding size"; `2xs` before), into the row's gap at both ends alike, so it
    stands `2xs` from the control before it and the one after, and from the panel's
    toggle on the spine too, the Body's row ending `xs` short of it there (`Default.css`;
    Mat, 2026-11-01: "always have the same gap"); no edge of its own ("get rid of the
    outline. it's a little out of place"; 3px of the accent at half strength before, and
    a soft inset shade before that), the picture behind it blurred ("blur bg behind the
    control toggle deck"; the tray is no header, which stay solid), opening swiftly out of its toggle (`clover-more-open`, its ground drawn out
    and its controls fading in, never moved, as `ImageControls.tsx` measures where they rest,
    220ms, none where less motion is asked for; closing at once), on the controls' own
    dark fill, see-through (40%; "make tray bg even more subtle. aim under 50%"; Mat,
    2026-11-01: "instead of going with bg, going back to a transparent black"; the
    Canvas's own ground for a while that day, "use the bg for the canvas"; Mat,
    2026-11-01: "the more tray popping out shows the zoom/pan controls to be more
    obviously connect[ed] … a semi transparent bg between all"; a Back with a caret, tried
    first, "doesn't make sense"). More, or Escape in the tray, closes it, focus to More.
    The tray stays while its controls are pressed and the picture is moved. Opening, it
    closes the popup open (`useOneOpen`), all of them the others'; one opening leaves it
    be. More's close is where More was, so nothing moves under the pointer (a hold-off for
    a double click's second press, as a split's bar has, went with the tray that took the
    row's place).
  - A tray too narrow for them all (a phone's Body) scrolls across
    (`.clover-canvas-more-list`), never wraps or cuts one off: faded at an end with more
    past it (`data-past`: each such end by its side, for the fade, and by the way the
    controls run, for its arrow, `left prev`, or right to left `left next`, measured from
    the row's own direction; N92, 2026-12-24), room kept under it for the Tips and around
    it for the rings,
    and a control reached by Tab brought clear of the fade (WCAG 2.4.7, 2.4.11). Its
    fades, the reveal and how far it scrolls are reckoned from where its controls end,
    never from what it can scroll, which a shown Tip hanging past them adds to: so
    reckoned, it once scrolled past full screen, into empty ground (Mat, 2026-11-01).
    It scrolls across only (`overflow-y: hidden`, and `scrollTop` put back): a Tip
    wrapped tall in a narrow tray once let a wheel scroll it down, its controls moved up
    and cut off (Mat, 2026-11-01: "see how the icons shift"). Its room is a few lines
    tall, so such a Tip shows whole, the fades never on it. A touch screen's spring past
    an end is left to the browser, never pulled back as it springs. Arrows at its ends,
    as the Panel's tabs have (`clover-steps-step`, `data-step`; Mat, 2026-11-01: "bring
    the next/prev buttons like we have on tabs to the expanded controls deck"), show
    while controls lie past that end and page it for a pointer, never past its
    controls' ends; out of the tab order and the accessibility tree, as the tabs' are,
    since Tab reaches every control and brings it clear of them (the fade is their
    width and `s`). They take the controls' dark fill, so their glyph reads over any
    picture (1.4.11).
  - On a touch screen (`hover: none`), the scrolling tray takes presses itself
    (Safari on iOS scrolls no box whose own `pointer-events` is none, its controls'
    `auto` notwithstanding), so it keeps no room under them, which would take presses
    meant for the picture, and shows no Tips. Tried in the iOS Simulator (Mat,
    2026-11-01: "make sure this thing works in a real world env").
  - A control the change of room takes away hands focus on: to itself where it is drawn
    again, else to More (WCAG 2.4.3).
  - `panClearOfControls` keeps a hotspot clear of each of the cluster's controls, never
    the cluster's box, which spans the Body.
  - The part of the Body clear of the controls (`--clover-canvas-clear-top` and
    `-bottom`, `Canvas.css`: under the cluster, and a navigator, `s` clear as a menu is;
    over a recording's transport) is where a hotspot's Tip is kept
    (`Canvas/Annotations.css`) and a
    picked annotation framed (`fitAnnotation`, which reads it as the hotspots' layer's
    scroll padding, `Annotations.css`), so neither slides under the controls (Mat,
    2026-11-01: "annotations slide under the control deck. this should never happen").
    An open menu may still cover them, as it covers the picture.
  - The panel toggle is out of the row (`position: absolute` at the cluster's top end,
    `padding-right` keeping its room), so it is top right at every size, and in the Body's
    own row too, over a view a page's renderer shows (N78). A Timeline's cluster and a
    Scene's are as they were: rows that wrap.
- IIIF text in the Canvas (the caption's label, Choice's legend and items, the
  placeholder's alt, the viewport's name, hotspots) is read with `localize()` in the
  Canvas's `language` (Connected passes the Root's) and carries its `lang`. The viewport
  holds the hotspots, so a viewport name in another language goes through
  `useContainerName`, never `lang` on the viewport.
- `Canvas` draws the IIIF Canvases it is handed (`canvases`) and nothing Manifest-level.
  It has no stepper, no `behavior`, and no Manifest fetching: which Canvases to show,
  and moving between them, is the host's job.
  - `src/components/Canvas/layout.ts` is pure. Its painted images are scaled into each
    annotation's `#xywh=` target. Several Canvases are laid along the `viewingDirection`
    axis at a common height (in a row) or width (in a column). World units are Canvas
    coordinates.
  - For hosts, `src/core/sequence.ts` (`groupViews`) groups a Manifest into views by
    `behavior`. It is the only sequence implementation. `paged` must match
    `@iiif/helpers`' `getManifestSequence`.
- **A picture's controls stay in sight; a video's come and go** (Mat, 2026-11-01: "let's
  not [have] controls fade back away so that we can better design this", and "I don't
  like controls not being visible on smaller viewports as it requires a mystery click";
  then, that day, "the controls for video on canvas should fade back after a bit of time
  … the play button should always be visible if it is pause … the pause would fade away
  with other parts of bottom control"). `CanvasView` takes its surface's
  `controlsVisibility` (`MakeSurface`, `Canvas/surface.ts`; a Timeline's,
  `Timeline/playerSurface.ts`), else `useControlsVisibility` itself, and hands it the
  figure only where the controls fade, a Timeline's or a video's (`fades`), so a
  picture's figure has no `data-controls` and `Canvas.css` holds
  `--clover-controls-shown: 1` on `.clover-canvas:not([data-controls])`. `fit` (one row,
  the rest behind More) follows the surface alone: a video's stays on one row. Paused,
  every control stays (the rule above); playing, they fade. No scrim from the top over a
  video (Mat, 2026-11-01: "remove the black scrim from the top of video. it should only
  be on the bottom"), only the transport's; none over an image either ("remove the
  shadow/scrim on canvas for images").
- **A video's placeholder toggle is Play alone** (Mat, 2026-11-01: "remove this", of its
  "Close player"): Play in the middle of its still until it opens, and nothing after, no
  way back to the still; focus that was on Play goes to the transport's Pause, else the
  view (`PlaceholderToggle`, WCAG 2.4.3). As it comes, Play takes the focus that waits on
  the view it holds back, which was the last view's: that view is in sight only while it
  has focus (`Canvas.css`, `:not(:focus)`). `playerClose` is gone from the locales.
- **A recording's Chapters are a control at the top**, left of Annotations, beside the
  panel's toggle (Mat, 2026-11-01: "move annotations back up next to panel toggle. to the
  left of it place the chapters toggle. chapterls toggle and annotations should no
  longer be below"; that day Annotations went to the transport and came back, and the
  Chapters menu was the transport's until then). `Controls` draws it (`chapters`,
  `mediaElement`, from `CanvasView`), and its menu, `ChaptersMenu`, is a `ControlMenu`
  as Choice's and Annotations' are, loaded once it shows: each chapter set as Contents
  sets a Range on a recording's time (Mat, 2026-11-04: "render chapters like we do in the
  chapters/structures ranges component"), its start muted in a column and its title
  wrapping beside it, the one playing tinted and bold; where the chapters have captured
  thumbnails, every one is a `ChapterEntry` (`ui/ChapterEntry.tsx`, #441, 2026-11-19), its
  thumbnail at its start and its title over its time, as Contents and the seek bar's
  popover list it, one size for all three (`CHAPTER_THUMBNAIL_SIZE`); the
  row the control (its radio unseen, the row ringed in the accent while it has focus,
  `ControlMenu.css`); a pointer's pick or Enter goes there
  and closes, the arrows move and leave it open. A lone recording draws the row for it.
  Its control gone while it had focus, the row too, focus goes to the transport's Play
  (WCAG 2.4.3). The transport keeps the chapters on its seek bar and the one playing by
  name. It never fades, as Annotations does not.
- **A lone video's fit is a transport control**, left of Full screen (Mat, 2026-11-01:
  "add a toggle to full/contain video. it should always center regardless. contain is
  default. it should act as a toggle with two different icons but be one button"):
  `playerFill` ("Fill frame") while it is fitted, `playerFit` ("Fit to frame") while it
  fills, `FillIcon` and `FitIcon` (`ui/mediaIcons.tsx`). Fitted is home; filled frames
  `fillRect` of its bounds, the part with the Body's shape about the middle, framed
  again on resize and as the next video opens (`CanvasView`).
- The controls follow the Player for a mouse, or a pen that hovers (`isHovering`: a pen
  `pointermove` with `buttons === 0`). `useControlsVisibility` sets
  `data-controls="visible"` on its activity and hides them after `hideDelay`. A finger,
  or a pen not yet seen to hover (`isDirect(pointerType, hovers)`), waits as long, from
  its lift (`hideDelay`, 3 seconds for both; Mat, 2026-11-02: "do them all at 3s";
  WCAG 2.2.1), and no timer runs while it is down. A tap on the picture (the
  viewport) toggles the controls after `TAP_MS`, so the second tap of a double tap is
  left alone, and a tap elsewhere only shows them. Its press lifted, from one of the
  controls (`isInteractive`, a menu option's `label` too, off the picture, so not a
  hotspot) while they were in sight or held by an open menu, or from a drag, the wait
  starts again; a control pressed drops a tap's waiting reveal.
  A press on the picture where faded controls sit (`FADING_CONTROLS`: the cluster's
  children, the navigator, the transport's children) is held in the capture phase on
  the figure: it shows the controls, and neither its pointer events nor its click
  (within `TAP_MS`) reach the picture or a hotspot. Focus that arrives more than
  `PRESS_FOCUS_MS` after any press on the page (the keyboard's, a screen reader's) shows
  the controls and holds them, overriding every timer, until focus leaves or a press
  comes. Focus that "Exit full screen" hands on as it goes (`useFullscreenExit`) holds
  them only if it did there, however long the browser takes to leave after a press on it.
  CSS also shows the controls on keyboard focus (`:has(:focus-visible)`), which
  is required. The media transport uses the same hook. `GestureController` and the hook
  each track pen hover on their own; keep the two rules alike. Do not bring back a timer
  for touch or pen. `Choice` selection is Canvas-level state (`findChoices` /
  `ChoiceSelections` in `layout.ts`), not the host's.
- Video and sound live in `src/components/Canvas/media/`. `MediaBody` is `React.lazy`,
  so its code loads only when a Canvas paints media. Its CSS is in `styles.css` with
  the rest.
  - `useMediaElement` makes the `<video>` imperatively. The renderer moves it into its
    DOM layer, so React must not own it. Sound plays through a `<video>` too, never
    placed in the scene.
  - HLS goes through `hls.js` wherever `Hls.isSupported()`; native HLS only where it is
    not (older iOS). Do not go back to "`canPlayType` says HLS, so play natively":
    Chromium plays HLS natively now, and on that path a video stalled at its first frame.
    Where the page gives a `fetch` (`request.fetch`), hls.js asks through it
    (`streamLoader.ts`, loaded only then); else it asks itself, with the request's
    credentials and headers (`xhrSetup`). Native HLS is the browser's own to ask for.
  - MPEG-DASH (an MPD: an address ending `.mpd`, or `application/dash+xml`) plays
    through Clover's own player, `media/dash/`, loaded only for such a source (Mat,
    2026-12-19: "go with Clover's own DASH player"; the investigation measured Shaka
    Player's DASH build at 189 kB gzip and dash.js at 222 kB). No browser plays DASH by
    itself, so where the player cannot run, nothing plays and the Body says so.
    - `mpd.ts` reads the MPD: a static one of one Period, its sets in the clear (a set
      with `ContentProtection`, a trick mode or an essential property it does not know
      is left out), its segments by `SegmentTemplate` (`$Number$`, `$Time$`, with a
      `SegmentTimeline` or a duration), `SegmentList` or `SegmentBase` (the `sidx` at
      the file's head, `readIndex`), `BaseURL` at every level. Anything else is refused
      with its reason (`a live stream`, `2 periods`…), as a stream that cannot be loaded.
      It reads XML through `trusted()`, as every `DOMParser` in Clover does. Its
      captions and subtitles (`TimedText`) are one track a set, the first of its
      Representations it reads: a WebVTT or TTML file whole, or WebVTT or TTML in MP4
      segments (`wvtt`, `stpp`); and a video set's CEA-608 channels are those its
      `Accessibility` names (`urn:scte:dash:cc:cea-608:2015`: `CC1=eng;CC3=spa`, or
      languages alone, CC1 and CC3 where there are two, as Shaka Player reads them).
      Languages are BCP 47's, where an MPD writes ISO 639-2's (`ita` is `it`,
      `Intl.getCanonicalLocales`).
    - `player.ts` feeds Media Source Extensions, `ManagedMediaSource` first (Safari,
      the iPhone from iOS 17.1), which needs `disableRemotePlayback` and is fed only
      while it asks (`streaming`), one `SourceBuffer` for video and one for audio.
      Until the first `play` it asks only for the segment at the play head, so the
      first frame shows; then 30 seconds ahead, letting go of what is 30 seconds
      behind. A seek aborts what is in flight and asks from the play head, and so does
      a step that finds the play head past what it gave, outside what is buffered:
      WebKit moves the play head a task before it says `seeking`, and the segment after
      the last one given was then asked for behind it (found 2026-12-19 by
      `stream.spec.ts` under load).
    - Each request goes through `cloverFetch` with the request as it is then, a byte
      range as `Range`, and hls.js's time-outs for a segment (a first byte in 10 s, the
      whole in 120 s). It tries again as hls.js does (after a time-out, or any answer
      but a 4xx; after no answer only while the browser is offline), four tries at the
      most, 1, 2, then 4 seconds apart.
    - It chooses the highest quality under 70% of what parts of 16 kB or more arrived
      at (an average weighted to the latest), no wider than the video shows at times
      `devicePixelRatio`; `waiting` halves the estimate. Audio starts in the language
      captions would (`startingLanguage`), never one that describes the video
      (`Role` `description`, or the AudioPurpose `1`) unless no other is offered.
    - It says once that it cannot go on (`failed`), which `useMediaElement` turns into
      `STREAM_FAILED`, as hls.js's fatal errors are. It never imports `useMediaElement`
      or `vtt`: their code comes in by its options (`captions`, `cues`, `request`), so
      its chunk is its own and `dashOnDemandGzip` is what a DASH stream adds. The readers
      of a stream's own captions, `text.ts` (`wvtt`, `stpp`, TTML) and `cea608.ts`, are
      chunks of their own, each loaded the first time a stream needs it and measured
      apart (`dashCaptionsOnDemandGzip`, by `apart` and `after` in `build/sizes.mjs`).
      What they share with the player (`mp4.ts`, `cues.ts`) is in its chunk, which
      Rollup then gives no facade, so the sizes find a lazy chunk with none by the
      modules it holds.
    - Its captions and subtitles are text tracks (`addTextTrack`), after the
      Manifest's, `disabled` until `useCaptionTracks` chooses one (Mat, 2026-12-19:
      "Read them first"). A WebVTT file is read by Clover's reader once its track is
      chosen (`captions`), a TTML file by `ttmlCues`; segments in MP4 while it is chosen,
      the one at the play head and up to 30 seconds ahead once played, one at a time,
      each once by its start, and one that could not be had again after a seek. Every
      cue goes on by `cues` (`addBlocks`), written as WebVTT's are, through `place`: one
      that goes on where another with its words ends, or is given again, lengthens that
      one, and one with an `id` given again (CEA-608's) is that cue, its end and words
      changed. TTML's words alone are read, escaped, its styles and regions not; nor
      subtitles drawn as images.
    - CEA-608: `mp4.ts` reads every H.264 or HEVC segment it appends (`samplesOf`) for
      the pairs of bytes ATSC A/53 puts in an SEI (`captionPairs`), each segment once by
      its start, and `cea608.ts` loads once a segment has some, as most MPDs never say
      that their video carries captions. Segments are read in order, the decoder
      starting afresh where one does not follow the last (a seek); after each, what is
      on screen is given to its end (`flush`), and again, longer, as the next goes on
      with it. A channel the MPD names has its track from the start, in its language;
      one the video turns out to carry gets one, `CC1` to `CC4`, with its first cue. It
      reads pop-on, roll-up and paint-on, every character set, and passes over XDS and
      the text service. A cue is what a channel shows, from a change other than its
      words being written (a caption shown, a roll-up's carriage return, a word taken
      back) to the next, in the words it comes to have; its row is kept, not its colors
      or italics.
    - `playsHere` offers a Choice's DASH item where `playsDash()` (Media Source
      Extensions of either kind): every browser's `canPlayType` answers "" for it.
    - Held by `mpd.test.ts`, `player.test.ts` (a fake `MediaSource` and fetch),
      `mp4.test.ts`, `text.test.ts` and `cea608.test.ts` (their MP4 written by
      `src/fixtures/mp4.ts`), and in a browser by `e2e/specs/stream.spec.ts`, which plays Clover for MCP servers'
      stream fixture under its MPD (`mcp/e2e/fixtures/stream/video.mpd`, VP9, as
      Playwright's Chromium has no H.264), asking for its parts as above, and says each
      failure over HLS and DASH alike; over it, a stream's own captions in each way an
      MPD carries them, chosen from the Captions menu, and CEA-608 in the frames of an
      H.264 fixture of the suite's own (`e2e/media/h264/`, written by ffmpeg, its SEI put
      in as the spec serves each part, through `src/fixtures/mp4.ts`), in the browsers
      that play H.264 (WebKit and Firefox); `e2e/check-csp.mjs` plays it under a strict
      policy that allows `media-src blob:`.
  - A video is a `SceneImage` with `media: { element }`, positioned as the real element
    in the DOM layer, never uploaded (Mat, 2026-10-27: `texture`, which drew frames into
    the canvas, was dropped). So it asks for no CORS. Should a recipe ever need a painting
    over a video, stack it in the DOM layer; if frames are ever uploaded again, use
    `texImage2D`, never `texSubImage2D`, which uploads a video black in Chrome.
  - Annotations on a recording's time are points on its seek bar (`SeekMarks.tsx`, in
    the seek area, so they share the thumb's travel, `alongBar`; Mat, 2026-11-04: "add
    points of annotations in the seekbar … in accent … styled like a point selector would
    be in an image … slightly off the seekbar"; on the rail as "little bumps" for a while,
    then "bring annotations off the seekbar again … a gr step above what seekbar is (the
    gap)": `s` over the rail, the step over its `xs`), each with a faint 3px stem of the
    accent down under the rail to its foot, fading as it goes ("a gradient mask"). Each
    dot is the controls' dark fill in its light ring at rest and the accent once lit or
    picked, as an image's point is (Mat, 2026-11-16: "Light, like the rest", chosen over
    keeping the accent at rest; then, for every point, "inactive ones should be more of the
    dark token, look more like inactive buttons", which also sets them apart from the
    seek bar's light thumb), its ring the controls' glyph color and its edge their fill,
    as an image's point's are (2026-12-08; the round controls' rule, below). The
    dots are drawn under the seek bar's input and their clear buttons over it ("make sure
    seekbar knob is above things"), the buttons lighting their dots (`lit`), and the room
    they reach over the seek bar joins `--clover-transport-room`
    (`--clover-transport-marks-room`, `media/Transport.css`, by the figure's `data-marks`,
    which `SeekMarks` sets), so captions
    and menus clear them: those on its time alone and those that follow its picture
    (`xywh=…&t=…`), of the shown pages, each where it starts (`MediaBody`'s `marking`),
    a video's and a Timeline's alike. Each is a button, named by its time and words, its
    popover (`Tip`) the two, start-aligned as a hotspot's is ("do not center the
    annotation time/label in popover"); pressed, it is picked as from the Annotations
    menu, which plays from its time. One Tab stop, a toolbar named "Annotations" with a
    roving tabindex (arrows, Home, End), before the seek bar's; the seek area's chapter
    popover gives way while the pointer is on a point. Those whose points would overlap,
    within a target's width (`groupMarks`, measured along the bar), are one point (Mat,
    2026-11-04: "we should be able to toggle multiple use the collection/search results
    page on pager in the popover"): its popover shows one at a time with `ui/Steps`
    ("2 / 7", Previous, Next), each step picking the next, so no two targets overlap
    (WCAG 2.5.8). That popover is beside its button in a group, not in it (`Tip` is
    `aria-hidden` and a button holds no buttons), shown on hover and while focus is in
    the group (`Tip.css`), so Tab reaches its steps; Escape from them sends focus back
    to the point before putting it away. It keeps inside the Body as a hotspot's popover
    does ("use similar functionality to what we use on xywh"): a `clamp()` of its point's
    place in the Body (`--clover-mark-x`, measured with the bar) against its own width,
    so a step to longer words stays in, never wider than the Body, its height the room
    over the seek bar (its words scroll, its steps whole), and the media layer lifted
    over the corner controls while it shows (`MediaBody.css`, as for an open menu).
    Nothing written over the picture lies over anything else there, nor says the same
    words twice (2026-12-30, nulib-ds/clover#573: a mark's words lay over the caption that
    says them). The captions stay over a mark's popover as they do over a chapter's
    (`keepCaptionsOver`, `captionsOver.ts`, one for both), and since a press leaves focus
    on its mark, only while the controls show. While its annotation's words are up as a
    caption (`captioned`) the popover gives its time alone; where several share a mark it
    keeps the width of the longest of them, so a step stays under the pointer that pressed
    it. An annotation that follows the picture has its words at its mark, and its own Tip
    waits (`data-mark-shown`). A popover that only a press holds goes as the pointer comes
    to the bar, whose own shows; the keyboard's stays (WCAG 1.4.13). In a Body too small
    for the annotations, the captions and a popover together, the captions still run on
    under it, from their top (`MediaBody.css`). Held by `transport.spec.ts` in Chromium,
    Firefox and WebKit.
  - Captions are fetched with CORS, because a cross-origin track is refused on a video
    without `crossorigin`, and their cues handed to a `<track>` with no address
    (`addCues`; a `blob:` one is refused by a strict `media-src`). Not before two things
    (Mat, 2026-11-04: "I am not seeing the vtt captions"): the track has settled
    (`whenSettled`: with no address it fails to load a moment after its mode leaves
    `disabled`, and empties its cues as it does, so a file `loadVtt` already had came
    back too soon), and, for a stream, hls.js has attached (`attached`), as it empties
    every text track on the element then. `useCaptionTracks`
    lists the Manifest's tracks first, then any the media adds (hls.js, in-band). Clover
    draws the chosen track's cues, so that track is `hidden`. The Manifest's other
    tracks stay `hidden`, and the media's are `disabled`, which stops hls.js loading
    them. A track made by `addTextTrack` starts `hidden` and fires no `change`, so the
    modes are applied again whenever the list grows. While the iPhone's system player
    or picture in picture has the video, the chosen track is `showing`, and that
    player's own menu sets the choice. Do not add a second writer of modes: two fight.
    Checked in the iOS 26 Simulator (2026-10-16): the system player shows the chosen
    track, a choice in its Subtitles menu is kept, and the page shows one copy after. The
    Simulator starts no picture in picture on Home, so check that on a device.
    Tests use `Canvas/testing/textTracks.ts`, whose `add()` makes `hidden` tracks, as
    `addTextTrack` does.
  - `MediaBody` is not keyed by the media: the transport stays mounted from one
    recording to the next, so focus stays on it (WCAG 2.4.3). Per-recording state is
    keyed by `media.id` or `media.src` inside the hooks (the caption choice). Never put a
    `key` back on it. If the focused control goes with the recording (Captions, Chapters,
    Full screen), `Transport` hands focus to Play/Pause, but only while focus was on the
    page itself.
  - `useMediaController` is the headless state; `Transport.tsx` is native range inputs
    and buttons styled as 3.x's Player bar. The transport's and the animation bar's
    buttons are `media/TransportButton.tsx`, the chapter at a time `chapterAt`
    (`Transport.tsx`, the player's too), a caption track's name `captionName`
    (`useMediaElement.ts`, the menu's and the system player's), whether a source is
    HLS `lib/hls.ts`'s one pattern (`lib/hls.test.ts`) (2026-10-27), and DASH
    `lib/dash.ts`'s (`lib/dash.test.ts`, 2026-12-19). Sound has no
    waveform, and `wavesurfer.js` and `@vidstack/react` are on the build's forbidden list.
  - With media, `clickToZoom` is off, and a mouse click or a hovering pen's (renderer
    `"tap"`) plays and pauses. A finger's tap, or a pen's that has not hovered, only
    toggles the controls.
  - The chapter under the pointer on the seek bar (`Transport.tsx`, Mat 2026-10-20) is
    state that changes only as the pointer crosses into another chapter, never per
    move: its stretch drawn out (`.clover-canvas-transport-chapter-span`) and a `Tip`
    over the stretch's middle (`--clover-transport-preview`), keyed by chapter so it
    measures itself into the Body each time; keyboard focus on the bar shows the one
    playing, and `aria-valuetext` names it. The Tip's Escape finds it through
    `controlOf`, which takes any element holding a focused input and its popover, not
    only a label. In a `Root`, `clover.chapter` (a Range's id) is one highlight between
    the seek bar and `Contents`; one from `Contents` draws the stretch only, since a
    popover away from the pointer could not be hovered (WCAG 1.4.13). While the popover
    shows the caption cues stay over it, whichever chapter it is: the transport writes
    how far its top is from the figure's foot (`--clover-transport-preview-top`,
    measured from the popover alone, never the cues, whose glide would skew it), and the
    captions' foot is the larger of their usual room and that, `2xs` clear. Escape's
    `data-tip-hidden` on the seek area puts it back to 0 in CSS. An annotation's popover
    at its mark does the same (`--clover-transport-mark-top`, above).
  - The transport and the caption cues sit `--clover-canvas-controls-inset` in from the
    Body's sides and foot, as the cluster does (Mat, 2026-10-19), never a step of their
    own; below 28rem of the Body's width the bar's controls go `xs` apart so 320px keeps
    two rows. The sliders have no edge: the scrim, at least 60% black up to the seek bar,
    keeps them at 3:1 (WCAG 1.4.11), so never thin it there.
  - The bar wraps instead of clipping (WCAG 1.4.10). `.clover-canvas-media` is a size
    container (`container-type: size`; it is `inset: 0`, so containing its height
    changes nothing), and size rules for the transport read the Body, never the window:
    no `@media` width queries. Below 28rem of the Body's width (37.5rem with a Chapters
    menu), `.clover-canvas-transport-status` (the time and the chapter) takes its own row
    over the buttons. Chapters, Captions and Full screen sit in one
    `.clover-canvas-transport-end`, which never wraps inside itself and is pushed to the
    end of its row, so they are always on the bar's last row. `useBarHeight` writes the
    bar's measured height to the figure as `--clover-transport-bar-height`, which
    `--clover-transport-room` adds up, so captions and the information box clear every
    row. `TransportMenu` places its menu when it opens and on resize: it measures the
    room above its button (`--clover-transport-menu-above`) and shifts the menu along to
    stay inside the bar's inset (`--clover-transport-menu-shift`), never wider than the
    Body less the inset. The menu closes when focus moves to an element outside it, but
    not when focus goes nowhere (Chrome blurs to the page on a press of an option's
    label). While a menu is open or a control has keyboard focus, the transport sits
    over the captions; `Canvas.css` changes that `z-index` at once, never through the
    controls' transition. The volume slider renders only where the page can set the
    volume (`canSetVolume()`; iOS cannot).
  - An animation's frames bar renders inside a `.clover-canvas-media[data-kind="frames"]`
    layer, so it fades with the rest of the controls and its menu is sized against the
    Body (`container-type: size`, `100cqb`).
  - A lone media Canvas (`canvases.length === 1`) is always fitted: `navigable: false`
    on the gestures, `fit: true` on every `setImages`, and the world is the video's rect
    at its intrinsic aspect (`containAspect`). It has no top cluster, scrim or
    navigator; full screen is the last button in the transport. The cluster returns
    only to offer a `Choice`, the `i` or its annotations (those on its time), or to hold
    a host's own controls (the panel toggle), which must never disappear with the image
    controls.
  - A lone Canvas that paints nothing (`empty`: no image, media or animation; Cookbook
    0283's missing page; Mat, 2026-10-29) is held still as a lone recording is: no camera
    keys, gestures (`setGestures({ navigable: false })`) or role description, and its
    cluster only the `i` and its annotations, or none: no way into full screen. Reached
    in full screen, it keeps full screen and its control, named as the way out
    (`fullscreenExit`); pressed, the control goes, and focus moves to the viewport (WCAG
    2.4.3). Its name (`ownName`: its label, else its Manifest's) shows in the middle of
    the Body as `BodyNote`, drawn as `BodyUnloadable`'s note, `aria-hidden` as the
    viewport carries it, and nothing where it has none. A spread with a missing page
    beside a picture stays navigable.
  - Full screen ends the view's controls (`ControlCluster`; Mat, 2026-10-29): after zoom,
    rotation and reset, over every Canvas, Choice and the Canvas's own (the place,
    annotations, the `i`) after them (above), then a host's.
  - Navigability is one value in `CanvasView`:
    `navigable = !mediaOnly && !empty && options.gestures.navigable !== false`. It gates
    `CAMERA_KEYS` and the role description on the viewport, `data-navigable` on the
    figure (grab cursor, `panClearOfControls`), and the `navigable` that `MediaBody`
    passes to `setGestures`. Never let `MediaBody` turn a host's
    `navigable: false` back on.
  - One pointer can always zoom out (WCAG 2.5.1): `GestureController.zoomIn` goes home
    at `atMaxZoom()` on a click, a double click or a double tap. A touch double tap zooms
    only with `clickToZoom || dblClickToZoom`.
  - The viewport is `z-index: -1`, inline (its geometry is never in `Canvas.css`), in a
    figure isolated inline, so without the stylesheet the controls in the flow still sit
    above it (WCAG
    2.5.8). Anything placed in the figure to lie beneath the viewport (sound's `<video>`,
    while the iPhone's system player has it) goes first, at `z-index: -1`.
  - The transport fades with the rest of the controls, through the single reveal rule
    in `Canvas.css`, which holds them all while paused (above). Do not add overrides
    beyond that rule. The
    reveal is `data-controls` (from `useControlsVisibility`: a mouse's activity, lingering
    `LEAVE_DELAY` after leave or blur; a finger's tap on the picture or use of a control,
    for `hideDelay`; focus no press brought), `:has(:focus-visible)`, an open menu,
    a paused recording, or a control, the navigator or the
    transport under a resting pointer (`:hover`, under
    `@media (hover: hover)`: Safari on iOS keeps `:hover` on a finger's last press, which
    held a playing video's controls and split the next tap), so a control never fades,
    Tip and all, while the pointer is on it (WCAG 1.4.13). It is not `:focus-within`: a
    click focuses the viewport and would pin a video's bar.
- The wrapper is a `<figure>`. A shown Canvas with a `summary` or `metadata` (as in
  Cookbook recipe 0029) gets an `i` control (`controls.information`, label "About"). It
  opens `Caption.tsx`, the figure's `<figcaption>`, which must stay its last child.
  - The caption hangs below the cluster's last row, right-aligned, as the Choice and
    annotations menus do. Its z-index is below the cluster's, so zoom and the other
    controls stay usable while it is open. In a short Body (`data-popups="beside"`)
    it sits beside the cluster, from the top.
  - It is content, not a menu: it does not fade with the controls or close on an outside
    press. It closes from its ×, the `i` control, or Escape anywhere in the figure, and
    stays open as the host moves between Canvases that have information. Escape inside
    the caption hands focus back to the `i` control; from elsewhere (CanvasView's
    `onKeyDown`) focus stays where it is, so a hotspot under the caption comes back into
    view (WCAG 2.4.11). Both prevent the keydown, so a dialog around it stays open.
  - The captioned Canvases' labels name the figure through `aria-labelledby`.
  - `CaptionDetails.tsx` is `React.lazy` and renders `Markup` and `MetadataList`
    (`src/ui/Markup.tsx`), whose sanitizer (`src/core/sanitize.ts`, DOMPurify, ~9 kB
    gzip) loads on first open. Keep it out of the entry chunk; `bundle.test.mjs`
    asserts it.
- A shown Canvas with a `placeholderCanvas` opens on `Placeholder.tsx`. This is a still
  (`placeholderStill()` in `layout.ts`) fitted and centered with container units, and a
  toggle (the Viewer's magnifier, then a ×, `PlaceholderToggle`). The toggle is one of
  the row's controls, last of the Canvas's own, after the `i` (Mat, 2026-11-01:
  "placeholder should not be a special case. it should be treated like metadata i and
  annotations"), kept beside More's tray as they are: drawn by `Controls.tsx` from
  the placeholder's own chunk (`React.lazy` in `CanvasView`), never a figure's corner of
  its own, and the row is drawn for it alone where nothing else shows,
  `controls={false}` too, as it is the way in. An image's is More as well (Mat,
  2026-11-01: "the placeholder toggle is the more controls button. it would both open the
  viewer … but also expand the controls at the same time … the placeholder toggle off
  would toggle off the viewer. likewise it would also always turn off controls deck"):
  `placeholderIsMore`, so the view's controls are always behind it, its tray open while
  the view is, the toggle at its end in More's place (More's `toggle`), with no More,
  Escape or `useOneOpen` of the tray's own, and no measuring. A video's is not: its
  view's controls are its transport's.
  - Until it is opened, it holds back everything else: `setImages`, pan and zoom,
    hotspots, `Choice` and `MediaBody`. Two controls stay beside the toggle: the `i`
    control, and the annotations menu (Mat, 2026-10-19), which lists the annotations as
    the planned layout places them (`listedAnnotations`, nothing drawn). A pick from it
    is `held` (not framed), opens the placeholder through the pending pick, and is framed
    by the same effect as a host's pick once the view is drawn.
  - Each new set of `canvases` starts from its placeholder again (`openedFor` keyed by
    `canvasKey`). Reopening re-frames the Canvas (`fit`), as the Viewer remounts OSD.
  - The still lingers, inert, until the renderer's `open` event. `open` fires once the
    coarsest tiles are decoded, so opening never flashes an empty Body.
  - For video and sound, the toggle is a 4rem play button in the center ("think
    YouTube"), drawn by `Placeholder` itself. Opening passes `autoPlay` to `MediaBody`,
    because that press was a press of play. Once open, the toggle is the × in the row.
    Pressed, it goes from one place to the other, and focus it had follows it there
    (WCAG 2.4.3). Safari may refuse
    the deferred `play()`; it is swallowed, leaving the transport ready.
- **IIIF Authorization Flow 2.0** (2026-12-07; images only so far). `src/core/auth/`
  reads it, loading only where a Canvas finds a probe: `probes.ts` and `describe.ts` read
  the services (a probe that names its access service by reference takes the Manifest's
  `services` description, one described in full its own), `flow.ts` makes their requests
  (the probe, the token service in a hidden frame, the access and logout tabs), `check.ts`
  runs the algorithm, one check per probe for the page, and `access.ts` keeps what each
  image's address may show. The renderer finds a probe in an image's `info.json`, read
  from a 401 too where it describes the image (`refusedInfo`, `protectedInfo`), or in the
  body's `service` (`probesOf`, `layout.ts`), and `resolveItem` throws an `AccessError`
  until `accessTo(address)` is granted. The Canvas gathers them (`found`) and is `held`
  while any image it shows waits (a `useSyncExternalStore` of the registry), as behind a
  placeholder: no `setImages`, pan or zoom, hotspots, Choice or `MediaBody`, and no
  controls but its information. It is a part's rule, the Body's, so every template has it.
  - `AccessGate.tsx`, lazy in `CanvasView`, shows one prompt per access service: its
    heading and note before anything opens (the specification's must), in the provider's
    words and languages (`localize`, `languageProps`), its HTML through `Markup` with
    `lists`, so its lists stay; why a try failed only after one; and a button that opens
    the access page in the press itself (`confirm()`, from the loaded chunk, as a browser
    opens a tab only in a gesture), described by "Opens in a new tab.".
  - Nothing in it is timed (WCAG 2.2.1); each step is said in its status but a quiet
    check (4.1.3); granted while focus was on it, focus goes to the view (`onGranted`,
    2.4.3); taller than the Body, its box scrolls and is a tab stop (1.4.10, 2.1.1); its
    keys stop at it, so none moves the view behind it.
  - Log out: the services that granted access by a token and have a logout service are
    reported up (`onLogOuts`) to `Controls`, first of the Canvas's own, `data-button`
    `log-out`, named by the logout service's label. Pressed, `logOut()` runs in the click,
    the token goes, its token service is not asked quietly again until a press
    (`loggedOut`), and the gate takes focus as it asks again.
  - Granted, tiles are asked for with the browser's cookies (`decode.ts`), as an element
    where the server answers any origin; an image refused under a probe is no size
    refusal (`refused()`, `CanvasRenderer.ts`) and no unloadable body. A thumbnail or a
    still from a service under a probe is its fallback, the resource's own picture, until
    access is granted (`resolveThumbnail`), and a URL that fails gives way to it
    (`thumbnailFallback`, in Items and Thumbnail; `usePicture`'s `failed` in Document).
  - A picture made again as access changes (`watchThumbnail`, `core/watch-thumbnail.ts`;
    Document's stills, Mat, 2026-12-07: "yes, fix it here", as its other pages kept their
    fallback after the user was let in): its image's probes are waiting (`awaitAccess`),
    which the flow reads from the first probe a Body watches (`askAwaiting`), each a quiet
    check (`Check.quiet`, `awaitPicture`): its probe asked only with a token the page
    holds for one of its access services (`tryHeld`), now and as one is had (`keep`), or
    with none where a Body's probe of the same services was granted with none (`openTo`),
    never an access service's page and never the user, so a book of many pages asks
    nothing until the user is let in to one. Let go on logout, kept through a token's
    renewal (`expire`), and asked in full once a Body shows its image. Public as a hook,
    `useThumbnail(source, size)` (`react/useThumbnail.ts`), as a template imports only the
    parts, and as web components as the root's `clover.thumbnail(source, size, onPicture)`
    (`elements/api.ts`), its code loaded at its first call (Mat, 2026-12-08: "Yes, a
    hook"): never a function of `@nulib/clover/helpers`, as the elements carry their own
    copy of the authorization state, so a function from that entry would never hear of
    their grants. The hook reads a source by what it holds, so a new object for the same
    image each render asks nothing again, and another image's puts the last one's URL away
    at once. Each in a module of its own (`core/watch-thumbnail.ts`,
    `core/auth/awaiting.ts`, `react/useThumbnail.ts`), never in `thumbnail.ts`,
    `access.ts` or `hooks.ts`, which every page loads: a bundler keeps a module's code
    wherever the module goes, so there they cost Default and every Canvas about 185 B gzip
    that only Document and the flow use.
  - Tested with the flow mocked (`AccessGate.test.tsx`, `core/auth/*.test.ts`), and
    against the docs' mock provider (`docs/mocks/auth/`), which only `npm run dev`
    serves, in the docs' end-to-end suite (`e2e/specs/access.spec.ts`).
  - Not yet: sound, video, text and models (`location`, `substitute`); Items' and
    Thumbnail's pictures made again once granted (each shows a Canvas's `thumbnail`
    first, which a provider leaves open, as Wellcome's is, so only a Canvas with none
    keeps its fallback); and Authorization 1.0.
- **Web components** (`src/web-components/`, `@nulib/clover/web-components`; built
  2026-10-21 to 2026-10-22, its plan and what each phase found in Git's history,
  `WEB-COMPONENTS.md`). Mat, 2026-10-21: React or web components at every level, every
  part a custom element too, composed the same way, so a page builds in HTML the layouts
  it builds in JSX. Every element is `<clover-viewer>` or a part's, drawn by the React
  parts themselves under Preact: one implementation, never a second copy, so a part
  changes once, for both, and keeps its markup, names, states and keys. Its choices were
  the plan's recommendations, taken as the work went (2026-10-21 and 2026-10-22; Mat,
  2026-10-22: "go with recommendations"): Preact, as React would cost about 40 kB more;
  one tree for the page, its parts portaled (below); light DOM, never a shadow root
  (`DESIGN.md` §1); `clover-` events; properties, and JSON attributes for data; one entry
  of lazy stubs for every element, and the Viewer's own; the docs' code generated, with
  twins by hand.
  - **One table per element** (`specs/<name>.ts`, `spec.ts`): its attributes (each the
    prop it sets and how it is read: `string`, `number` with a `min`, `boolean` HTML's
    way with `"false"` in any case turning it off, `data` as a URL or JSON, or a list of
    words in any case, `"false"` among them turning the prop off), the properties it takes
    (what an attribute cannot carry) and its events (each a part's callback). Its docs
    (descriptions, TypeScript types, defaults) are a second export beside it, which no
    page loads; `build/custom-elements.mjs` writes the types (`index.d.mts`:
    `HTMLElementTagNameMap`, `GlobalEventHandlersEventMap`) and the Custom Elements
    Manifest (`custom-elements.json`, the package's `customElements`) from both, and
    fails the build on an attribute, property or event without docs. Keep the docs out
    of a page's script: a separate export beside the spec, or a builder's call marked
    `/* @__PURE__ */` (`specs/primitives.ts`); `DOCS()` collects them for the build. An
    event two elements send with details of their own (`clover-select`, Items' and the
    Map's) is typed as either. A new element is a spec and its docs (`specs/`) and a
    loader in `define.ts`: `part(load, name)` draws a part as it is, with the element's
    props (`elements/part.tsx`); only an element that needs more of its element (the
    root, the Body's box, the viewer) has a module in `elements/`. Its tag is `clover-`
    and the part's name in kebab case (`specs.test.ts` derives it). An attribute is its
    prop's name in kebab case (`iiif-content`, `heading-level`), but React's `defaultX` is
    the element's `x` (`canvas-id`, `manifest-id`, `panel-open`), as an attribute is both
    where it opens and what moves it later: changed later, `canvas-id` and `manifest-id`
    move the reader, while `panel-open` and `sidebar-open` only say how the panes start;
    `tiled` (`isTiledImage`) is the one other exception. A value its type cannot read is
    warned of once and ignored, so the part keeps its default. 3.x defines
    `clover-viewer`, `clover-image`, `clover-slider` and `clover-map`, in light DOM too,
    and a tag takes one definition, so a page runs one version's elements, never both.
  - **An attribute's type** is `string`, `number`, `boolean`, `data` (a URL as written, or
    JSON) or a list of words. **A prop that takes an array or an object is `data`, never a
    list of tokens** (Mat, 2026-11-02): `<clover-panel sections='["contents","search"]'>`,
    not `sections="contents search"`. A token list is HTML's own pattern for its own
    elements (`class`, `rel`, `sandbox`), and the platform never gave a custom element the
    `DOMTokenList` to go with it (W3C 27114, resolved NEEDSINFO); the web components
    around us settled on JSON instead, which is what Lit's default converter writes and
    reads for an array. So `annotations`, `labels` and `sections` all read the same way,
    and `[]` says something `sections=""` cannot. A part whose prop may also be a string
    types it so (`AnnotationsInput`); one whose prop may not guards what arrives, where it
    reads it (`narrow`, `components/Panel/sections.ts`), since an attribute carries
    whatever JSON it was given. Do not add an attribute type for a shape `data` can carry.
  - **Parity** (`specs/specs.test.ts`): every part `parts.ts` exports has an element, or
    a reason why not yet (`LATER`, empty since 2026-10-22, but for `Inset` on 2026-11-14,
    whose `<clover-inset>` came the next day) or not at all (`NEVER`: no part
    since 2026-10-22, `Tip` being `<clover-tip>` and `ReadMore` `<clover-read-more>`; the
    `…Glyph` exports since 2026-11-21, shapes for a React svg). A new
    part fails it until it has either, and an element's slots, like its attributes, fail
    it without docs.
  - **The containers** (`specs/containers.ts`). `<clover-panel>` (`elements/
panel.tsx`) reads its `<clover-tab>` children, watched (`useWatched` in
    `elements/nodes.tsx`, one observer on the element, the same value until what is read
    changes), and draws a `Tab` for each, its value and label as they are: the Panel calls
    one with no value by its place, and names one with no words by its value, in React too
    (nulib-ds/clover#540; until 2026-12-30 the element alone did). A tab's own nodes move
    into its section when the section first opens (`Moved`: the page's nodes, never copies,
    and back when it goes), and a `slot="label"` child is copied into the tab (`Copy`).
    `<clover-tab>` is a `config` element: defined (for its attributes, the types and the
    manifest), never hosted, loading nothing. `value` is where it opens, as React's
    `defaultValue` is, and
    the Panel holds its own section (Mat, 2026-12-19: "Match React"): so a search started
    outside its Search section opens it, and a Range's region picked opens Contents,
    ahead of `value` and after any tab was chosen, as in React. Until then the element
    module held the choice, a `value` React's Panel was given, which no search moved.
    Changed later, `value` moves the Panel to that tab as a press would, through the one
    prop its element hands it besides its own (`moved`, `PanelMoved` in `Panel.tsx`,
    never a prop of React's), and tells the page of no choice: `clover-value-change` is
    a section a person opened. A `value` written again as it is moves nothing, as before.
    `closable`'s close hides what a control's
    `aria-controls` names around the panel, else the panel, unless `clover-close` is
    canceled: a base element's handler returns whether its event was let be.
    `<clover-panel-toggle>` (`elements/toggle.tsx`): its target is open while it is not
    `hidden`, so the page's `hidden` starts it shut and any change by the page is
    followed; in a `<clover-body>` the Body draws it among its controls (the toggle's
    own element draws nothing there), elsewhere it draws its own button. The Split's three
    are `native` (`elements/split.tsx`): the elements are the boxes, taking the classes,
    attributes and inline styles `Split` gives its own, so a handle's panes are its
    siblings, and the handle runs `components/Split/splitting.ts`, as `SplitHandle` does.
    A handle hides with the pane it sizes, and comes back with it, never from a `hidden`
    of the page's. Elements draw in their own order, each as its code arrives, so one that
    reads another (a handle its pane) reads it again when that one is drawn: measured
    once, the handle had no `aria-valuenow` (WCAG 4.1.2; `containers.test.tsx`, "whichever
    element draws first"). ARIA on a `native` element is the page's to give, unwarned.
  - **Standalone, and the templates.** `<clover-canvas>` (`specs/canvas.ts`,
    `elements/canvas.tsx`): alone, what it is given; in a root, given nothing, the root's
    view, as `Canvas` is. Its renderer
    (`LoadedCanvas`) loads when it draws. `onAnnotationLink` is no event of it: given,
    it stops the Canvas showing a link itself. `<clover-pdf>` (`specs/pdf.ts`,
    `elements/pdf.tsx`; 2026-12-24) is `Pdf` the same way; it takes no Manifest's id.
    `<clover-viewer template>`
    (`elements/viewer.tsx`) has Default with the element and Document and Gallery each
    `lazy`, loaded the first time one is shown (a `Suspense` with no fallback). It draws
    its template directly, not through the Viewer's shell; its entry holds Default, and
    with it the Panel, so Document's lazy Panel saves its page nothing, and loading
    Default lazily there would cost the default viewer a request (2026-10-27). `ONLY`
    lists the props only some templates take, by the templates that do: each is handed
    its own and none of another's, which it would pass on to its root's element as an
    attribute. `ONLY` stays a table: moving it into the spec costs the spec what it saves.
    `storage-key="false"` is `storageKey={false}`. A template is offered whole, never
    rebuilt from elements: its geometry (spines, slides, drag to close, the focus that
    follows) is React state over its own DOM.
  - **Parts of your own.** `root.clover` (`elements/api.ts`) is the root's Clover itself,
    through its prototype, as `useClover()` hands a React part (store, actions, channels,
    getters live), with each of Clover's hooks as a method of the same name
    (`navigation()`, `visibleCanvases()`), `state`, `subscribe`, `language`, `localize`,
    `t` and `langOf`. An event's `keeps` (`spec.ts`) makes the element keep its callback's
    first argument as a read-only property: the root's `clover` (its module calls
    `onReady(api)`, and `onReady(null)` when it goes) and the Body's `handle` (`onReady`
    of `Canvas` and `Body`, let go with the Body, `useHandle`). Such an event
    (`clover-ready`) does not bubble, as `load` does not: the Body's ran into its root's
    listener. The handle's methods are not forwarded onto the element: a second way React
    does not have, at 0.25 kB in the entry. A page's renderers (`elements/renderers.tsx`,
    `{ canvasId, format, match, render(container, view) }`) and control buttons
    (`elements/controls.tsx`, a function returning the page's button) are adapted to
    React's, one component per page object (WeakMaps), and load only on a page that gives
    them (`elements/later.ts`), what needs them waiting, so nothing is drawn one way and
    then another. The page's button goes in the cluster right after a hidden mark Clover
    draws there, as do a `<clover-body>`'s own `<button>`s (`Placed`,
    `elements/nodes.tsx`): the cluster's `> *` rules fade each control and take its clicks
    while hidden, and a box of `display: contents` would pass on the clicks rule but not
    the fade. Clover keeps the button's name, keys and state on it, presses the control
    with it, portals its icon (live, the full screen's turns) into a box the page places,
    and its popover into the button, last. `<clover-tip>` (`elements/tip.tsx`) portals
    `Tip` into its parent, since Tip takes its parent for its control; the element shows
    nothing (`ELEMENT_CSS`). `class="clover-canvas-button"` gives a page's button Clover's
    control look, in React too. What a page's script reaches is typed in
    `build/web-components-api.d.ts` (`CloverRootApi`, `CloverRenderer`,
    `CloverControlButtons`, the handle's geometry), structurally, importing nothing of
    React's, so a page of elements needs no React types; `custom-elements.mjs` puts it at
    the head of `index.d.mts`, beside `CloverCanvasHandle`, which it writes from the
    handle's methods' docs. It is kept by hand: each hook `parts.ts` exports for parts of
    your own has its `root.clover` method (`elements/api.ts`), and a method added there, or
    a key added to React's `ControlButtons` (`ui/controlButtons.ts`), gets its line in this
    file in the same change. `web-components.test.mjs` fails until it does (a Scene's
    `rotateUp` and `rotateDown` were left out until 2026-12-22).
  - **React's helpers on the elements.** `<clover-read-more>` (`elements/read-more.tsx`)
    is `ReadMore`'s box, and one hook works both (`useReadMore`, `ui/ReadMore.tsx`): it
    finds the text in the box, the first element that is not its button, marks it there,
    measures it and gives the button. Never by a `ref`, as React's did until 2026-12-22: a
    part waiting for its Manifest had not set it, nor did a Value in React 18, and the
    text was cut short with no button.
    `root.clover.oneOpen(close)` is `useOneOpen` without React (`openOne`, shared): call
    it as a popup of the page's opens; it returns what to call as it closes.
    `root.clover.thumbnail(source, size, onPicture)` is `useThumbnail` without React: it
    hands `onPicture` each URL as access to the image changes, and returns what to call to
    stop (Mat, 2026-12-08: "whatever is most efficient"; kept, as the rule above asks, at
    about 70 B gzip on a page of elements). `controls` is
    a property of `<clover-body>`, `<clover-canvas>`, `<clover-timeline>` and
    `<clover-scene>` too (Canvas's object form), and `<clover-viewer>` takes `annotations`
    and `request`. The docs' transformer (`docs/lib/jsx-to-html.mjs`) refuses a React prop
    an element has no attribute or property for: run it over the docs after adding a prop,
    to find such gaps.
  - **Slots and function properties.** A spec's `slots` are children it reads by their
    `slot`, shown as copies kept in step (`<clover-status>`'s `loading` and `error`);
    hidden where written (`ELEMENT_CSS`), so assistive technology reads one. A function
    property a page gives returns a node or text, which `withNodes` (`elements/nodes.tsx`)
    hands the part as what it draws: `renderValue` (`undefined` keeps Clover's),
    `renderEntry`, `renderItem` (`part(load, name, nodes)` in `define.ts`).
  - A part that reads its root's state (`needsRoot` in its spec) draws nothing outside a
    `<clover-root>`, and the registry says so in the console, once. `aria-label`,
    `aria-labelledby` or `role` on an element is warned of too (`warnOfAria` in
    `base.ts`): the element is a box no reader is told of, and a name on a generic
    element is not allowed (ARIA 1.2). Clover names what it draws itself.
  - **Events** are `clover-` and the callback's name in kebab case (`onCanvasChange` is
    `clover-canvas-change`), bubbling and composed, their `detail` the callback's
    arguments by name (or its first as it is); a cancelable one, canceled by the page,
    prevents the default of the event the part handed the callback last (Items' link).
  - **Lazy stubs.** `index.ts` (the entry, 5.3 kB) defines every element from its
    spec (`base.ts`, `define.ts`): attributes and properties are read at once, a
    property set before the element was defined (its script loads async) is taken in
    `connectedCallback`, and only once one connects do its code, the host and the
    stylesheet load, once for the page, so a page loads only the elements it uses.
    Elements draw as their code arrives (the Body's last, with the Canvas); the
    elements' own display rules are in place before any code loads, so nothing moves. A
    move is told apart from a removal by a microtask. `initCloverI18n` (the export and
    every class's static) loads the translator on first call (`i18n.ts`).
  - **One host per document** (`host.tsx`): a Preact tree rendered into an element the
    page never holds, and a registry of the elements on the page, indexed by root so an
    element's coming re-renders only its own list. Each `<clover-root>` is a provider in
    it (`elements/root.tsx`); each part is drawn into its own element by a portal inside
    its nearest root's provider, so every context reaches it, and a portal adds to an
    element, never replacing what the page wrote in it. A part waits for a root defined
    after it. `<clover-viewer>` is `alone`: drawn by itself even inside a root.
  - Preact's portal draws into a stand-in parent that has no `appendChild`. So a
    `Suspense` boundary with no element of the part's own around it (Items' `Pager` in
    `<clover-items>`) waits only before its children first draw: one that waits again
    puts them back with `appendChild`, which throws
    (`TypeError: … appendChild is not a function`), and the part shows nothing. A lazy
    chunk holds what it draws (the pager's count menu is `PagerLayout`'s), and a piece
    loaded later has its own boundary inside an element (`CountMenu`'s `ControlMenu`).
    `parts.test.tsx` mounts the members pager as an element (2026-12-19).
  - Ids: each element prefixes its own (`clover-<n>-`, `IdPrefixContext`). One tree does
    not make them unique: Preact counts `useId` afresh in each root and each portal, so
    never call `useId` itself (ESLint forbids it; `useUniqueId`, exported for parts of
    your own). Never count ids in a module either: a page with two copies of Clover
    counts twice from 1, as a Canvas's control ids did (`clover-canvas-1`). They are
    `useUniqueId`'s now; what makes ids outside React (Markdown's groups,
    `core/markdown.ts`) counts on the page's global (`Symbol.for`). Each element has an
    error boundary inside its portal (so it catches its effects too): with one tree, an
    error left to rise takes every element down.
  - Preact empties an attribute React removes, and `lang=""` says the language is
    unknown (WCAG 3.1.2): the host's one observer removes it wherever it draws (inside a
    part, or a root's live region), never in the page's own markup.
  - Only an element whose props change re-renders (`useSyncExternalStore` on it;
    `elements.test.tsx` counts draws). 1,200 elements drew in 77 ms (`e2e/elements?many=200`,
    headless Chrome, the dev server; 2026-10-22).
  - `<clover-root>` has no wrapper: it takes `class="clover-root"` and `data-status`
    itself, and its live region (`Announcer`) goes last inside it. It reads the page's
    language where it sits, or its own `lang`. `canvas-id` and `manifest-id` say where
    it opens (`defaultCanvasId`, `defaultManifestId`) and move the reader when changed
    later (`useMoveTo`). `useRootState` (`components/Root/useRootState.ts`) is what `Root`
    holds apart from its element, shared with it: it takes `Root`'s props whole and hands
    back `[context, status, rest]`, so every name is written once (every page with a
    `Root` loads it; split naively, it cost `Default` 0.1 kB more).
  - Display (`ELEMENT_CSS` in `base.ts`, `style[data-clover="elements"]`, in
    `@layer clover`): `<clover-root>`, `<clover-items>`, `<clover-viewer>` and
    `<clover-panel>` are blocks and `<clover-split>` a row; `<clover-body>` and
    `<clover-canvas>` are the box the Body fills, its height from `--clover-body-height`
    (default `60vh`) or its own `style`; `<clover-label>` and `<clover-panel-toggle>` are
    `display: contents`, so what they draw sits in the page as if written there; a tab and
    a status's slots are not shown where written. `<clover-read-more>` is flex, as
    `ReadMore`'s box is (`.clover-read-more`), so a part in it, inline elsewhere, is a box
    its own `style` can cut short, a label too (2026-12-22). A root (`<clover-root>`,
    `<clover-viewer>`, and `<clover-canvas>`, `<clover-timeline>`, `<clover-scene>`,
    `<clover-items>` and `<clover-map>`, which stand alone) takes `min-inline-size: 0`, as
    React's roots do (`DESIGN.md`, "A root is never wider than what holds it"). Every
    rule is `:not([hidden])`: an author's style beats the browser's `[hidden]`, and
    `<clover-items hidden>` showed. So is the rule of a class an element takes where it sets
    a display (`.clover-read-more`). Never let an attribute name a tag
    freely (`as` on `<clover-label>` is a list: `script` would write one).
  - **Styles, by part** (`build/clover-sheets.mjs`). Each sheet of the stylesheet
    (`src/styles/clover.css`'s list, then `src/templates/templates.css`'s, MapLibre's
    first) is a module the elements' build imports beside the modules that draw what it
    styles (`OWNERS`; a sheet not named there is its own module's, `Items.css` with
    `Items.tsx`). It rides in their chunk and registers with the document's registry
    (`addSheet`, `styles.ts`) before anything they draw, and the registry puts it in its
    place by its index in that order (`data-clover-index`), first in `<head>`, so every
    rule keeps its place in the one `clover` layer. Never sublayers: a later sublayer
    beats an earlier one's more specific rule. The elements take no stylesheet from the
    page (`defineCloverElements` has no `styles`; Mat, 2026-10-27): a page styles Clover
    with its own, which outranks the `clover` layer. A page with base.css gets none of
    Clover's sheets (its mark, "The stylesheet in tiers").
    - Where they ride: the light parts' sheets (`APART`: the scale, Label, Primitives,
      ReadMore, Status) in `shared`, so a page of labels or of properties loads only
      those; media's, maps' and the other templates' (`LAZY`) in their lazy code's
      chunks, so they load as those draw; every other sheet in one `styles` chunk, as a
      few runs (`styles-1`…, the sheets between two that load apart, each run one string,
      minified as one), with the first part that draws any of them. Thirty small sheets
      gzip to 19.1 kB apart and to 10.1 kB as one: a sheet in each owner's chunk cost a
      viewer's page 4 kB. `web-components/viewer` builds with `whole`, no sheet apart.
    - Owners: a module that only queries a class (`closest(".clover-tip")`) is none; a
      rule that needs an ancestor's class too needs only the rarer owner (`Default.css`,
      Default's alone, never Items'). The build throws on a sheet with no owner or an
      owner that does not exist. A rule goes in the sheet of what it styles:
      `.clover-link-format` was in `Panel.css`, and a page of property parts loaded the
      panel's runs for it.
    - Check a new part or sheet with `e2e/check-sheets.mjs`: each element alone, its
      nodes' computed styles with its own sheets and with the whole stylesheet, at rest
      and opened, light and `--dark`. A node that changes is a module missing from
      `OWNERS`. On October 22, 2026, 30 pages, none changed.
    - The `shared` chunk never takes what the entry holds (the `index` manual chunk):
      Rollup pulls a manual chunk's unclaimed dependencies into it, so the registry, which
      the host's sheet imports, came into `shared`, and the entry loaded it up front.
    - The tests build with `rules: false`: each sheet's key and place with no CSS, which
      jsdom's selector engine cannot read.
  - **The build** (`build/web-components.config.mjs`) aliases React to Preact
    (`build/preact.mjs`), strips each chunk's whitespace, which Vite leaves in an ES
    library (`minifyWhitespace`), puts what every page with an element loads in one
    `shared` chunk (`sharedChunk`: Preact, the core, the host and `<clover-root>`, all
    the host and the root import statically, nothing loaded on demand; left to Rollup it
    came in a score of small chunks, gzipped apart, which cost a `<clover-viewer>` page
    7 kB; Rollup's `experimentalMinChunkSize` made every page larger), keeps
    `base: "./"` (an absolute base wrote the worker as `/assets/…`, which failed from any
    path but the site root), and writes a chunk map (`.vite/manifest.json`) for
    measuring. `index.umd.js` loads the module from beside itself and says in the
    console when it cannot. The package's `sideEffects` names `dist/web-components/**`,
    so `import "@nulib/clover/web-components"` defines the elements in any bundler.
    PDF.js's worker and its decoders in JavaScript are files beside the modules,
    `assets/pdfjs-worker-<hash>.js` and `assets/pdfjs-decoders-<hash>.js`
    (`build/pdfjs-files.mjs`), one hash for both, as the worker finds the decoders by its own
    name ("PDF.js", under "Build and test").
  - **The Viewer's own entry** (`@nulib/clover/web-components/viewer`,
    `src/web-components/viewer.ts`) defines `<clover-viewer>` alone, for a page that
    shows a Viewer and nothing else of Clover's. `build/web-components-viewer.config.mjs`
    builds it after the main element build (which empties `dist/web-components`), into
    `dist/web-components/viewer/`: the elements' config, with no chunk shared with other
    elements, and its lazy parts (the other templates, the media, the map, the locales)
    still lazy. Such a page loads four files, 90.7 kB gzip, where the main entry loads
    107.3 kB in 39 (`viewerEntryGzip`, `viewerEntryFiles` in `element-size.mjs`, held to
    `size-budget.json`; 2026-10-22). Its loader is the main entry's, copied
    (`viewer/index.umd.js`), and its types `<clover-viewer>`'s alone (`viewer/index.d.mts`,
    written by `custom-elements.mjs`). It shares the main entry's page assets
    (`page-assets.ts`: the deferred style runs and the map's worker), a module never named
    `assets.ts`, since TypeScript then takes `assets.d.ts`, the virtual modules'
    declarations, as its own. The two builds cannot share chunks, so the Viewer's writes
    its own copy of what both use (MapLibre and its worker, hls.js, PDF.js, its worker and
    its data, DOMPurify, the locales, a few small modules); `build/dedupe-viewer.mjs`, run
    right after it, deletes
    each file of `viewer/` with the same name and bytes as one in the folder above (the
    names are content hashes) and points what names it, in `viewer/` and its chunk map, at
    `../` (Mat, 2026-10-27: 20 files, 0.49 MB gzip), and removes a folder it empties. It
    fails the build if a reference is left, and `web-components.test.mjs` follows every
    file the entry names, from `index.mjs` and `index.umd.js` on, failing on one that is
    not there or outside `web-components/`. So `viewer/` works only inside
    `web-components/`, never copied alone, as the
    Glossary's Structure of project tells hosts; its own entry files (`index.mjs`, `index.umd.js`,
    `index.d.mts`) always stay.
  - **Two copies on a page.** Each entry brings its own copy of Clover, so a page loads
    one. Every element comes from one build, so what Clover keeps once (the translator,
    the WebGL contexts' ration, `useOneOpen`, the Tip's listeners) is one for all of them:
    never an entry per element. A page that loads both entries has two hosts, each with
    its own translator, popups, style registry and ration (`backends/contexts.ts`'s
    `holders` is its module's: two copies may hold 12 contexts, past the 8 Android keeps);
    the first to define a tag keeps it (`defineElement`). Their ids must still never meet
    (WCAG 4.1.2), nor those of a page with React's Clover beside the elements': every copy
    counts the page's elements in one count kept on the document
    (`Symbol.for("clover.elements")`, `hostOf` in `host.tsx`), and the second host says
    in the console that Clover is loaded twice (`host.test.tsx`). Checked in Chrome with
    both entries on one page: no id twice, every `aria` reference one element's.
  - **Sizes** (`build/element-size.mjs`, from the chunk map): each page in `PAGES`, the
    files it loads to its first view gzipped one by one (the Viewer's pages with the
    upgrader, `UPGRADER`), recorded in `sizes.json` and held to `size-budget.json`: the
    entry, a `<clover-viewer>` (`webComponentsGzip`), labels alone, the four parts, a
    layout of the containers as Default's (`layoutPageGzip`), a `<clover-viewer>` in
    Document (`documentElementGzip`, its template and the `templates` run, named by their
    keys in the chunk map, which `pageFiles` takes beside tags) and a `<clover-canvas>`
    alone once it draws (`canvasElementGzip`, `LoadedCanvas` with it). Loading per element
    has a price that grows with the elements: Rollup cuts the code the parts share by
    which elements reach it, so a `<clover-viewer>` page loads about 40 files, some 10%
    more gzipped one by one than as one (2026-10-22; Brotli the same), the containers
    sharing Panel, Split and the toggle with Default in chunks of their own. A second
    shared chunk for the light parts, and `experimentalMinChunkSize` at 1, 3 and 8 kB,
    were each tried and made the entry or the pages larger.
  - `build/web-components.test.mjs` asserts Preact not React, that a page of labels
    loads no Canvas or template and a Canvas alone no template (the template known by
    its class, quoted, as its code writes it: its stylesheet has it as a selector, and
    the entry's spec names its props), the sheets each page loads (a page of labels the
    light parts' alone, no run; a viewer the runs, never media's, maps' or the other
    templates', which ride with their code), MapLibre and hls.js deferred, the worker
    relative, the types and the manifest the specs', and each budget. CI builds the
    package and runs these.
  - Tested under Preact, as it ships (`vitest.preact.config.mjs`, the build's aliases,
    DOM Testing Library rather than React's; the package's own project leaves these
    out): `elements/viewer.test.tsx`, `elements/elements.test.tsx`,
    `elements/containers.test.tsx`, `elements/standalone.test.tsx` (a Canvas, Items and
    a Map alone, and the templates), `elements/own.test.tsx` (parts of your own), and
    `elements/upgrade.test.tsx` (a page of its own, for elements defined in any order).
    Every test file of that project ends once Preact has run the effects it has waiting
    (`src/setupPreact.ts`, 2026-12-21): where no frame comes Preact runs them by a 35 ms
    timer of Node's, which outlives the file's jsdom and throws once it is gone
    ("cancelAnimationFrame is not defined"), and Vitest then fails the run with every
    test passing, where a module the last test left loading keeps the file's worker
    there to report it, as `standalone.test.tsx`'s last test does.
    `setupPreact.test.tsx` holds the wait to Preact's timer.
    Each element loads its code as the first of its kind connects, over a second for a
    Body's on a busy machine, which is longer than a test's `findBy…` waits: a test file
    of elements awaits `loadCode()` (`src/web-components/testing/loadCode.ts`,
    2026-12-23) in its `beforeAll`, and what it draws that loads code of its own goes
    there. `viewer.test.tsx`, which holds what loads with what, does without.
    `e2e/elements` is a page of them (two roots, a layout of the containers, the
    standalone elements and templates, and parts of your own), served over the source as the element build makes
    them, by `e2e/vite.elements.config.mjs` (port 4323; `?many=N` adds N roots and
    times them). Its layout of the containers is a `<clover-split>` that floats its
    panel's pane over the Body where they do not fit (it stacked them under 40rem until
    2026-12-04). It is checked by hand (keyboard, the accessibility tree, axe, 320px,
    light and dark); the Playwright specs that open the elements are
    `split-layouts.spec.ts`, on `e2e/elements/split.html`, a page of one Split's layout,
    and `stream.spec.ts`, which puts a `<clover-viewer>`, `<clover-canvas>` or
    `<clover-timeline>` in place of the page's own, and CI runs no end-to-end tests. axe
    reads a page that paints no ground as white, so the page paints its own
    (`background: Canvas`), or a dark mode's text reads as failing 1.4.3.
- **Renderers** (`components/Body/renderers.ts`): `renderers` on `Root` go into the
  context (kept while `sameRenderers`, so an inline array does not change the context
  value), and every `Body` asks `pickRenderer` with the view's Canvases and
  `paintingBodies`. A `format` is compared as a media type, with no case and no
  parameters, on both sides (2026-12-23). A claimed view is the host's component, not
  `ConnectedCanvas`. Keep
  this the one override point: templates and the Viewer reach it through `Root`, never a
  prop of their own. It has no viewport of Clover's, so the Body is the view there (N71,
  2026-12-22): a group named by the view's label, `tabIndex={-1}` (it takes focus, and is
  never a stop of its own), with the Canvas's ring over whatever is shown, as it is while
  no view shows in it (N85, "Focus goes on as what shows changes"). What sends focus
  to the view finds `.clover-body[tabindex]` as it does `.clover-canvas-viewport`: a link
  from an annotation, the Panel's hand-back (`PanelPane`), Document's pages and full
  viewer, and the Body itself as one view follows another. Never wait on a key pressed in
  such a view, which may be a frame: a key goes no further than its own page
  (`e2e/specs/renderers.spec.ts`).
- **The Body's controls over such a view** (N78, 2026-12-22): its children (a template's
  toggle for its Panel, Document's Map, a page's own) are the renderer's to place, as its
  `children`, and the Body shows those it leaves out, so a template never depends on what
  a page's component does with them: a Panel closed beside one that placed none could not
  be opened again. `useHostControls` hands each on in a `Given`, which says as it comes
  and goes whether the renderer shows it, before the page is painted: none shows twice,
  and focus on one goes with it from one place to the other. One its host takes back is
  its host's to follow, as a template follows its toggle to the Panel's edge: focus the
  Body took then would never get there. Told `controls={false}`, the Body shows none, as
  over a Canvas. They lie before the view, in a row of the Canvas's class
  (`.clover-body > .clover-canvas-controls`), so what `ControlCluster.css` and
  `Canvas.css` say of the Panel's toggle names both rows, its room kept by the row's own
  `data-corner-end` or `data-corner-start` (`Panel/PanelToggle.tsx`). A view may raise what
  it shows (a map library's layers), so the row is over any `z-index` of its own, an
  Inset's box in the Body just under it, and the Body isolates while it shows a row, so
  neither rises over the rest of the page. An element's renderer is given none:
  `<clover-body>` shows them all. A Split's toggles are not among them: over such a view
  they stay in the Split's own bar.
- **Animations** (painting annotations at `#t=` times, `layout.ts` `animationFrames`):
  the scene holds every frame (`paintedImages(…, { allFrames })`), all but the selected
  one `hidden`, and `canvasScene().frames` maps each frame to its image ids. Playing is
  `FrameAnimation.tsx`, lazy: its clock calls `renderer.setHidden(ids)`, which flips draw
  flags only (no preparing, no `change`, no re-placed hotspots). Do not play frames by
  changing `setImages` input: each call prepares items again and a 100 ms frame never
  settles (a blank Body). `SceneImage.hidden` is not part of `sameSpec`; `planFrame`
  keeps a hidden item's tiles coming but draws nothing of it. The clock waits on
  `renderer.isReady(id)` (the coarsest level loaded) before showing a frame. Frames read
  as a timeline (until the next start; the last until `duration`). A Manifest's
  `auto-advance` moves on through `onEnded`, as for media. Fixtures: 0688 and NUL's
  Muybridge plate 626 (`src/fixtures/muybridge-626-annie-g-galloping.json`).
- A body cropped by region through a service passes no declared `width`/`height`: the
  region is in the service's coordinates, and a body may declare a derivative's size.
- Hotspots are `Annotations.tsx` `placeAnnotations`: a rectangle (`xywh`), a point (a
  fixed-size marker in a 40-unit box, which is what pressing it frames, as 3.x), or an
  SvgSelector shape. `core/svg-shape.ts` reads a shape's geometry and box with
  `DOMParser`, copying only geometry elements and validated numeric attributes; the
  hotspot redraws them in an `<svg viewBox=box>` and never injects the selector's markup.
  A shape has a rectangle's lines, at rest and active, and dims what is around it as one
  does (Mat, 2026-12-22: "treat this more like rectangles. they should be styled the same,
  both the outline and the hover/focus effects"; `ShapeOutline`): each line is a stroke
  down its edge, twice as wide as it shows and cut to its side of that edge, in the order
  a rectangle's border, outline and shadow lie. What has no inside (a line, an open path;
  `hasInside`, `core/svg-shape.ts`) has a light line down the middle of a dark one. A
  change to a rectangle's lines is a change to a shape's (`Canvas/Annotations.css`).
  The box of a point or shape takes no pointer; only the marker or the shape does. The
  reader is lazy (`useSvgReader.ts`, listed in `bundle.test.mjs` `LAZY_MODULES`): it
  imports nothing, so its chunk shares nothing and costs no esbuild chunk overhead.
- The hotspot layer (`Annotations.tsx`), the SVG reader, the elements' adapters
  (`elements/later.ts`) and the annotations and Choice menus load on
  demand through `hooks/useLoaded.ts`, the one module cache (2026-10-27), asked for as soon as the Canvas has annotations
  or a Choice, not on the press that opens a menu, so they are there before they are
  used; but for the annotations menu, which loads, with its look, as its control is
  first pointed at, focused or pressed (`Button`'s `onPrepare`; Mat, 2026-11-20: "do
  both", taking 5.9 kB off a first view with annotations), a press before it has come
  opening it as it comes. `useSvgReader` lives apart from the layer because `CanvasView` calls it on every
  draw. The navigator (`overlays/Navigator.ts`) loads in `attachNavigator`, the latest
  call winning. Tests reach them with the `open()` / `loaded()` helpers in
  `Canvas/index.test.tsx`.
- A hotspot's Tip, its annotation's words, has `scrolls`: capped at the Body's height, it scrolls
  (WCAG 1.4.10), by wheel or touch over it and, from the hotspot's keys, by `scrollTip`
  in `Canvas/Annotations.tsx` (kept there, out of the Tip every Canvas loads). A scroller
  cuts what passes its edge, so its gap to the hotspot is a clear border in its own box,
  not `::before`; mind both when moving it. It has `tabindex="-1"` and a
  press on it focuses its hotspot (its radio, by the box's `onClick`; a link, by the
  Tip's own), because a scroller may otherwise take focus (Chrome's focusable scrollers)
  and it is `aria-hidden`. `GestureController` leaves the wheel to
  any box in the Body that can scroll that way (`scrollsWithin`).
- Hotspots render in the annotations' given order, which the arrow keys and a screen
  reader follow (WCAG 2.4.3); never sort the DOM by size. A hotspot's name is its `Tip`
  (the same string as its radio's `aria-label`, its number when it has no text), never
  the text of the `label` around its radio, which holds the Tip, hidden from assistive
  technology. The picked one's radio is the one checked, its box `data-selected`;
  `data-active` is only how it looks. Stacking is a `z-index` from
  `--clover-annotation-depth`:
  - Rank is by area, largest lowest. Of two equal areas, one a link or the page adds
    stacks over the Manifest's own (`added`), else the later on top (the sort is stable).
  - The active hotspot goes over all. A hotspot is raised over it only if it lies within
    the active one and already stacks above it at rest.
  - Never raise a twin (same region) over the active hotspot. The pointer would land on
    the twin, which then raises the first, so the two flip on every move. That breaks
    the popover's hover delay and the shared highlight.
- `panClearOfControls.ts` (WCAG 2.4.11) is lazy:
  - It loads on a hotspot's first focus, and runs on the Tab keyup while that hotspot
    still holds the focus (its radio's, or the link's). An arrow key's move picks the
    one it reaches, which frames it clear of the controls already.
  - It imports nothing at run time, and is listed in `bundle.test.mjs` `LAZY_MODULES`.
    Keep it that way: inline it costs about 0.7 kB gzip on every Canvas.
  - A piece of the controls cuts the clear area only once the hotspot is beside it on
    the other axis. This is rechecked after each cut, so a hotspot that is already clear
    never moves. Add any new control over the Body to its `CONTROLS` list.
- While the view is upright, the overlay layer places each element's edges and size on
  whole device pixels (`snap` in `OverlayLayer.position`, Mat 2026-10-20). Placed between
  pixels, a hotspot's hairlines were shared by two, and tracked ones gliding over a film
  pulsed, each at its own speed. Keep it; a turned view is left unsnapped.
- While the view is upright, the overlay layer writes `--clover-overlay-x`,
  `--clover-overlay-top`, `--clover-overlay-bottom` and `data-overlay-room` on each
  pinned element. A hotspot's Tip uses them to clamp itself into the Body with
  `var(--clover-box-width, 100cqw)` and `var(--clover-box-height, 100cqh)` (the layer is a
  size container, and `ui/sizeBox.ts` gives the two where a browser has no such unit).
- A size container costs a page something in Safari before 26.5: with one anywhere, and a
  length in `vh` or `vw`, every `@media` rule on the page, the host's too, stays as it was
  when the window changes size (WebKit bug 307984, seen in 26.0 on 2026-12-24). So one is
  there only while something in it needs it: the two-finger hint, over every Canvas, is one
  only while it has words (`GestureHint.css`). The overlay layer still is, with hotspots.
- Two quick presses of a round control, of a small step or of an annotation set's eye are
  two presses (`touch-action: manipulation`, `ui/Button.css`, `ui/Steps.css` and
  `ui/HideToggle.css`, and the templates' own round buttons; December 25, 2026, tried in
  iOS 26's Safari): an iPhone took them for its double tap as well, and zoomed the web page
  to 1.6 times its size. A step with nowhere to go lets a press through, so what it lies on
  has the same (the strip, `.clover-items-viewport`, or its frame where it runs down the page,
  `.clover-pager`, `.clover-steps`, `.clover-canvas-transport-bar`, the list of the tabs and
  Document's own step), or going on past the last item or frame zoomed the page. A pinch that begins on one is still the
  page's, and so is a finger's drag (WCAG 1.4.4). A map's buttons need none: the page keeps
  its size there without it. A new round button has it by its class, or takes it, and so does
  what a new step lies on (`touch.spec.ts`).
- Round controls are a solid dark fill with white glyphs (`--clover-color-control`,
  `--clover-color-control-glyph`, defaults `#1a1d1e` and `#fff`), in light and dark mode
  alike, and the accent under the pointer or focused. They read no `primary` or
  `secondary`: a page swaps those for its dark mode, which turned the controls light.
  Light controls (the surface's color) and an accent at rest were both tried and
  reverted at Mat's request, as was a translucent 85% rest state. Do not reintroduce
  them.
- A point (an image's, `Canvas/Annotations.css`; the seek bar's, `media/Transport.css`;
  the map's, `addPlaceLayers`) takes those two colors and no other but the accent, for
  the same reason (2026-12-08; `ACCESSIBILITY.md`, N62): its dot the controls' fill at
  rest, its ring their glyph color, its edge the fill, so a point is the dark dot in a
  light ring with a dark edge Mat asked for (2026-11-16) on a light page and a dark one
  (Mat, 2026-12-08: "yes the middle", shown a dark page before, a dark page with the
  white ring and a light page), and a pair that passes as a control's glyph on its fill (4.5:1) passes as a point
  (3:1). Its ring was `secondary` and its edge `primary` until then. On Clover's
  defaults those are the same colors; on a dark page that keeps the controls' dark fill,
  as Styling's Colors page advises and the docs' own does, the ring took the page's
  ground and the dot was lost in it, 1.11:1 where the docs' contrast guide asks 3:1, a
  1px hairline of `primary` all that marked a point over a dark picture.
  `styles/points.test.ts` reads the two sheets, `Map.test.tsx` the map's layers, and
  `e2e/specs/hotspots.spec.ts` and `transport.spec.ts` hold them in a browser. An area's
  or a line's two tones stay `primary` and `secondary`: 9:1 apart whichever is the
  dark one, they need no fill between them.
- Fixtures: `src/fixtures/iiif-image/info.ts` holds the reference server's Göttingen
  `info.json` for 3.0, 2.1 and 2.0, which is the image in Cookbook recipe 0005. The
  Cookbook recipes the tests use are in `src/fixtures/iiif-cookbook/`, as published
  (mostly Presentation 3). Tests read them through `p4()` (`src/fixtures/presentation4.ts`),
  as Clover reads the web.
- Loading is lazy: `useNearViewport` holds back `setImages` and `MediaBody` until the
  Canvas is within half a screen of view, once, and never unloads. Tests install
  `stubViewport()` (`Canvas/testing/viewport.ts`), since the suite's IntersectionObserver
  mock never reports. `holdTray()` (`Canvas/testing/lateTray.ts`) keeps the controls' tray
  on its way for as long as a test needs, as on a slow line.
- Draws happen only in `requestAnimationFrame` and on demand. A hidden tab or preview pane
  never fires rAF, so verify rendering in a visible browser or headless Playwright.
- The one exception is a resize. A ResizeObserver runs after the frame's rAF callbacks
  and before its paint, and changing a canvas's size clears it. So `measure(true)` draws
  at once (`FrameLoop.drawNow()`): routed through `invalidate()`, every step of a
  dragged split handle paints one blank frame.

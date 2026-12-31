# Repository Guidelines

## Prime directive: WCAG 2.2 AA

Everything here, the package and the docs site alike, conforms to WCAG 2.2 at Level AA.
It is non-negotiable. It outranks every other rule in this file, every request and every
deadline.

- Never ship a failure. If a requested change would fail a criterion, say so and propose
  the way that conforms; do not quietly comply.
- Before calling a change done, check the criteria it touches (`packages/clover/DESIGN.md`
  §0 lists the usual ones) with a keyboard and against the accessibility tree.
- Known failures and the plan to clear them are in `ACCESSIBILITY.md`. Fixing one is
  always in scope.
- Presentation 4's `provides` (Mat, 2026-10-29) is how a resource names the
  accessibility features its `supplementing` annotations offer (captions, subtitles, a
  transcript, an audio description…). Clover reads it wherever it offers such a feature,
  and a Presentation 4 mock or example that offers one gives it (`packages/clover/AGENTS.md`,
  "What a resource `provides`"; `ACCESSIBILITY.md`, "What a resource provides").

## Project Structure & Module Organization

- This repository is `nulib-ds/clover`: the package `@nulib/clover` in `packages/clover`
  (an npm workspace, with its own rules in `packages/clover/AGENTS.md`) and its
  documentation site at the root. The root is the site, private, and publishes nothing.
  Clover for MCP servers is part of the package, its entry `@nulib/clover/mcp` and its
  command, `clover mcp`, the server it gives agents, which shows IIIF content in a
  conversation too: its source is `packages/clover/mcp`, with its own rules in
  `packages/clover/mcp/AGENTS.md` ("Packages").
- The documentation site is Next.js 16 (App Router) with Nextra 4 (see "Nextra 4" below):
  its pages are MDX in `content/`, ordered by `_meta.ts` files; its frame is `app/`
  (`layout.tsx`, the page route `[[...mdxPath]]/page.tsx`, `not-found.tsx`); and its
  components, helpers and styles are in `docs/`. The routes only `npm run dev` serves,
  the mocks' live copies and 3.x's search fixture, are `route.dev.ts` route handlers
  under `app/api/` (see "Mocks"); the site has no `pages/`.
  - The docs lead with Clover 4, `@nulib/clover` (`packages/clover`): its pages are
    `content/docs/*` (URLs `/docs/…`), and the homepage shows it. Clover 3.x,
    `@samvera/clover-iiif`, is kept at `content/docs/deprecated-versions/` (URLs
    `/docs/deprecated-versions/…`, `/docs/3.x/…` until 2026-10-30: Mat, a name that holds
    the next earlier version too), one sidebar group titled "Clover 3.x", collapsed, under
    "Deprecated versions" at the bottom. Clover 3.x is deprecated (Mat, 2026-11-03): on
    npm, and in every word the site and the `v3` branch's README say of it. Upgrading
    (`content/docs/upgrading.mdx`, `/docs/upgrading`, first under that separator; Mat,
    2026-11-04) moves a page from 3.x to Clover 4 in steps, as Get started installs:
    the setup's radio cards (`InstallGuide`), then each way's swap and imports, React's
    `options` moved to props, and the other components. Every 3.x notice links there.
    Its page titles end in "(3.x, deprecated)" so a tab and a search result tell the two
    apart and say it is deprecated (Mat, 2026-11-12; "(3.x)" from 2026-10-30), its
    overview's "Clover 3.x (deprecated)" (`earlierTitle`, `docs/lib/site.ts`; the front
    matter keeps "(3.x)", and the menu and the headings their own names).
  - The 3.x pages are for reference, never the standard (Mat, 2026-10-20). They document
    an earlier version: never take their API, behavior, wording or patterns as how
    Clover 4 works or should work. The package's source, its tests, its own AGENTS.md
    and DESIGN.md, and the 4.x pages are the authority. Every 3.x page says so at once
    (Mat, 2026-11-12: "IT SHOULD be immediately clear that this is a deprecated version
    and advice is to not use unless you are supporting an older installation. use 4.x
    docs at /docs instead.") to readers, search engines and agents: a notice opening its
    body, before its title (`docs/components/EarlierVersion.tsx`: "Clover 3.x is
    deprecated", a `note` named so, in the contrast guide's amber, saying not to use it
    unless supporting an older installation, with "Go to Clover 4 docs" to `/docs` and
    Upgrading; the overview has no notice of its own), its "(3.x, deprecated)" title, a
    description opening "Deprecated: for an older installation only. Use Clover 4's docs
    at /docs.", then in its own words (Mat, 2026-11-12: "Lead with Deprecated"; its own
    words first from 2026-10-30, so its search result opened with them), schema.org data (`version: "3.x"`, `creativeWorkStatus: "Deprecated"`
    on the page and on `@samvera/clover-iiif`, and an `abstract`, `earlierAdvice`, saying
    what to use instead), a `deprecated` note in every answer the agent tools give on it
    (`docs/lib/webmcp/run.ts`), and no place in the site's search (Mat,
    2026-11-05: "results for search SHOULD NOT include any of the deprecated 3.x docs";
    Upgrading, a 4.x page, stays): its `main` has no `data-pagefind-body`
    (`app/[[...mdxPath]]/page.tsx`, `docs/lib/site.ts`), while the sitemap, its Markdown
    and `llms.txt` keep it. `llms.txt` (`docs/lib/agents.ts`) tells agents the same. A new 3.x page gets all
    of it from its place under `content/docs/deprecated-versions/`.
  - 3.x's source is not on `main`: it is on this repository's `v3` branch. The 3.x
    pages' live examples import the published `@samvera/clover-iiif` (a devDependency,
    pinned to `4.0.0-rc.2`, the release the pages were written against), through
    `docs/components/DynamicImports/` and the entry points (`/viewer`, `/primitives`,
    `/i18n`…). Its components inject their own styles. Data those pages need lives in
    `docs/fixtures/`.
  - Keep 3.x as a nested group, not flattened with `"display": "children"`: Nextra 2
    keys sidebar items by file name, so a flattened `deprecated-versions/viewer` collides with 4.x's
    `viewer` and drops out of the sidebar.
  - Links inside 3.x pages point within `/docs/deprecated-versions/`. Keep 4.x features out of the 3.x
    pages, and 3.x's API out of the 4.x ones. `Canvas` is documented in 4.x only.
  - The site deploys to S3, behind CloudFront, through GitHub Actions
    (`.github/workflows/deploy-s3.yml`), after the Tests workflow passes on `main`, or
    by hand. The job assumes a role by OIDC (`aws-actions/configure-aws-credentials`,
    `vars.AWS_ROLE_ARN`) and syncs `out/` to `vars.DOCS_BUCKET`, hashed assets first and
    kept a year, the rest revalidated, then invalidates
    `vars.CLOUDFRONT_DISTRIBUTION_ID` where one is set; between the two, it marks the
    text agents read (`*.md`, `*.txt`) as UTF-8, which the upload's type alone does not
    say (2026-11-22: without a charset, a client may read "—" as "â€”"). The build reads
    `DOCS_BASE_PATH` (`next.config.mjs`, empty: CloudFront serves the site at its host's
    root) and `NEXT_PUBLIC_SITE_URL` (canonical links, `docs/lib/site.ts`, from
    `vars.DOCS_SITE_URL`). Without them, a build is for
    `clover.iiif.library.northwestern.edu` at its root. The infrastructure itself is
    `terraform/`, applied by Mat with the production account's Administrator role (its
    Power User role can neither make nor read the IAM roles the MCP service has), as
    `terraform/README.md` says (the response-headers function, made by hand on
    2026-12-10, was imported at the MCP service's first apply, 2026-12-17); a change
    made in AWS by hand is written down there. Every
    AWS resource of Clover's, the docs site's and the MCP service's, made by Terraform or
    by hand, carries the tag `Component = clover`, and nothing overrides it (Mat,
    2026-12-14: "be sure we are tagging things so I can watch budgets later. `clover` is
    the tag for all clover things, including what already exists.", then "make it a rule
    for tag to always be `clover`"), so budgets can follow it: the provider gives it to
    each resource Terraform makes, merged after `var.tags`, which may not name
    `Component`, no resource sets `Component` (the MCP service is told apart by
    `Service = mcp`; `docs/lib/terraform-tags.test.ts` holds it), and anything of Clover's
    made outside Terraform is tagged by hand, as `terraform/README.md` ("Tags") lists it.
    It holds Clover's MCP service too, at `/mcp` on the same distribution
    (`terraform/mcp.tf`, "Packages"). Its
    CloudFront runs two functions, each tested in
    `docs/lib/`: `rewrite.js`, as a request comes in, puts a page's address back to its
    file, and `response-headers.js`, as the answer goes out, tells search engines how to
    treat the copies agents read and the export's text files (below). CORS is open to any origin, for the mocks and fixtures, through the
    managed `Managed-CORS-with-preflight-and-SecurityHeadersPolicy` (2026-11-16; the
    policy without preflight sent browsers no CORS header, `terraform/CORS.md`): check it
    with a browser's headers (`Priority: u=1, i`), never `Origin` alone.
  - The site is a static export, so there are no server redirects. URLs that moved
    (3.x pages from `/docs/…` and `/docs/3.x/…`, 4.x pages from `/docs/4.x/…`, the demo, the Panel's page)
    are in one table, `docs/lib/moved.mjs`, query and hash kept. Each old address a built
    page answers for has a page of its own, written after the build
    (`scripts/build-moved-pages.mjs`; 2026-11-22): an instant redirect (a script, then a
    meta refresh, which search engines take as permanent) with the new page's canonical
    address, so the old address's links count for the new one, where a 404 lost them (the
    iiif.io recipes' `/docs/viewer/demo?iiif-content=…` most of all). Any other is sent
    on by the 404 page (`app/not-found.tsx`, exported as `404.html`, which CloudFront
    serves for any missing path), as is a path whose last segment has a dot (`/docs/3.x`),
    which CloudFront serves as a file. Move a page again, and add its old URL there. A
    3.x page whose name 4.x now uses (`viewer`, `map`) shows the 4.x page, which links to
    its 3.x version.
  - How to compose a layout (`Root`, the parts, the property parts, the information
    panel's `Tab`s, `Split`, hooks, renderers) lives on one page,
    `content/docs/composing.mdx` ("Composing layouts", "Composing" in the menu). Composing is a
    folder (Mat, 2026-11-04: "break this out into two more pages and have the composing
    page be more of a playground like Viewer is for templates"): its index, Composing,
    the live example, What goes where (what goes inside what, and what works alone, a
    sentence each; 2026-11-22, so a person and an agent can tell how a layout nests
    before they try one: `llms.txt` says the same, from `docs/lib/compose/rules.ts`), and
    the `Root`'s props, then Next; under it Glossary
    (`/docs/composing/glossary`: Core components, every part in the Components menu with
    the Primitives a group of its rows, drawn from the menu and each page's description
    by `CoreComponents.tsx`, UI components (Mat, 2026-11-04: "call this UI components
    not helper"), by hand, and the helpers, a table for each of Helpers' groups, Events among them; then
    Structure of project, the package's exports as a file tree (`ProjectStructure.tsx`, a
    nested list; Mat, 2026-11-05: "make this look more like a file tree. let's call it
    Structure of Project", in sentence case), each flavor's notes on loading them and
    their types, and, for web components alone, notes no other page holds, under "Web
    components" (`<div data-code-flavor="web-components">`, so a React page shows no
    empty heading); the web components' detail Get started held, and
    `/docs/web-component`'s forward, are there), Customizing
    (`/docs/composing/customizing`: the Panel, panes side by side, `Value`, `Summary`
    and `ReadMore`, templates, creating custom components (headings, controls,
    renderers) and languages, styles left to Styling (Mat, 2026-11-05: "Guidance for
    styling of Clover is covered in Styling"); its menu name chosen by an agent, to
    rename at will) and Helpers, which holds the hooks. Composing's old anchors go on to their
    sections' pages (`MovedSections.tsx`). Its words say component, hook or helper,
    never "part" (Mat, 2026-11-04). The
    Viewer page covers what the Viewer handles and links there; add composition material
    there, not to the Viewer page. Its first example is live, on the examples' card
    (`ComposeExample.tsx`; Mat, 2026-10-23): a `Root` with `Body` and an aside of parts,
    its code under it in both flavors, each part's lines moved by its grip (dragged, its
    arrow keys, or pressed and then Move up or Move down, Escape letting go; WCAG 2.5.7),
    the title's element picked in the code, the demo following; since 2026-11-04 (Mat: "let's
    show a stronger example", then "use this one … make sure we implement items") over
    Northwestern's manuscript notebook of Enochian calls and texts: a header of the
    title's Label and Summary across the top (Mat: "move title and summary up above",
    "make head stretch across"), its Body and Items under it, and beside those a sidebar
    of its Metadata, RequiredStatement and Rights (Mat: "put the metadata and attribution
    in a sidebar panel pane. simple implementation. but make it look cool", then "move
    rights to under required statement"), a column as tall as they are, with no frame
    ("remove this faux container"), that scrolls (`contain: size`, so a long record never
    stretches them), focusable and named, stacked under them on a narrow page (the Panel's
    Tabs in its place were tried and undone: "na, doesn't work. revert back to the old");
    its values to change (Mat,
    2026-11-04: "give more props to items and body and summary and metadata") the title's
    and the Summary's `as`, the Body's `placeholder`, `controls` and height, and Items'
    `layout` (slider or pager, the two one row tall), its pictures' height (6rem to start;
    "make items thumbs small", 10rem before) and its `labels` (off to start: "can we
    turn off labels for items"), or the pager's `size`, each knob keyed by its component
    (`key`, `docs/lib/live-code.ts`), and no `of`, as the notebook's Canvases have no summary
    or metadata ("remove of"). Every example's code on the
    Composing pages opens with its imports, in both flavors (Mat, 2026-11-04: "include
    imports on all examples"; the web components' a module script of
    `@nulib/clover/web-components`), and a layout of your own takes the resource as
    `iiifContent` (`iiif-content`), never `url` (Mat, same day). How to style one is the section after it,
    Styling, a folder (Mat, 2026-11-07: "break styling page out into multiple sections
    like composing is. landing page should feed into these sections. 3-4 sub page is max.
    preferable 3"; one page from 2026-10-23): its landing page
    (`content/docs/styling/index.mdx`) opens on styles.css's example, the framed Viewer
    with no switch (`sheets={["styles"]}`) and its code, and a note that the base and
    spacing examples are on Base (Mat, 2026-11-08: "keep examples for importing of
    styles.css on main page. note that base and spacing examples can be found on the Base
    page"), then holds the stylesheets and their layer, then Next, link cards to the six
    pages under it, in the menu's order, Base, Colors, Fonts, Spacing, Classes, Variables
    (Mat, 2026-11-07: "new order should be Color, Fonts, Spacing, Classes, Variables"; Base
    first, as the choice the rest build on), as Composing's does; a link to an old section
    goes on to its page (`MovedSections`, `page="styling"`). Base (`styling/base.mdx`; Mat,
    2026-11-08: "styling homepage is getting a little long in the tooth. add a Base section
    under Styling. move these examples"; on the landing page from 2026-11-07, "let's move
    it there", and its own page for an hour before that): base.css and spacing.css, whose
    example (Mat, 2026-11-07: "show me this in a rendered example") is a page of its own in
    a frame, under a Stylesheet switch stepping up from base.css to base.css and
    spacing.css to styles.css
    (`StylesheetExample.tsx`), and under it, in Composed layouts, the same switch over a
    `Root` of Label, Summary, Body, Items and Metadata (`layout="compose"`, the
    `compose-…` pages; Mat, 2026-11-08: "show how base.css can affect sub components if
    used alone in composing"); then Using base.css and A layout that works. Each example
    is a frame, as the docs' pages carry Clover's whole stylesheet and Nextra's reset: six
    pages (`app/examples/stylesheets/[page]`), each
    taking the docs page around it as it opens (Mat, 2026-11-07: "send in the consuming
    page font family and accent color"): its font with its `@font-face` rules, its
    headings as the docs set them (their family, weight and tracking, and a title's size
    and lines for its level in an example; "maybe we are not passing down some other font
    treatments from the docs?"), its accent's light steps and its higher-contrast mode
    (`HOST`), its Viewer's title at the level the frame asks (`?level=`: 3 under the
    contrast guide's `h2`); each
    drawn by the elements from the package's build, which the site publishes at
    `/examples/clover/…` (`app/examples/clover/[...file]`, as `custom-elements.json` is),
    no preview host, so the page still has no frame for an agent's preview. Fonts
    (`styling/fonts.mdx`; Mat, 2026-11-07: "Move fonts and typography to its own page",
    then "let's be plain Just say Fonts"): opening on its font example (`FontExample.tsx`;
    "like on colors, add a viewer with homepage font options above it. document in a
    codeblock html tag change and inheritance"), the framed Viewer in each of the
    homepage's fonts on a switch, starting on the one the site wears, and under it the
    CSS on `html` that Clover's text inherits; then the page's size, the four text sizes
    over the scale calculator's Text, and headings. Spacing (`styling/spacing.mdx`; "break Fonts
    from Spacing give spacing its own page. consider how the calculator of rem can work
    on both pages"): the golden scale over the calculator's Spaces and Controls and
    components (`ScaleCalculator`'s `groups`, "Your page" in each, its framed Viewer
    following), which space goes where (a region's inset, and the smaller spaces inside
    it), and the Body. Colors
    (`styling/colors.mdx`, "Colors and contrast" before): the contrast guide first (Mat, 2026-11-07:
    "make the section more interactive. show color pallettes … make table less text";
    "Every pair" before), `ContrastGuide.tsx`: at its card's top the Default Viewer in
    `styles.css`, framed (the stylesheet example's `styles.html`), dressed in the palette
    as it changes, its page's ground the palette's `secondary` ("show an iframed version
    of default viewer with the styles.css along with injected colors"); Clover's nine
    colors, each to change by a picker or its hex, from a palette on the switch over the
    card (Clover defaults, this site's dark grays, then the homepage's colors by name, as
    the site wears each: "add homepage color options here. spell them out"); and a table,
    Colors, Contrast (never rounded up), Requires and Result, each row drawn small in its
    two colors; a row `highContrast` would pass gets a row under it while it fails (Mat,
    2026-11-07: "add a high contrast exception here as a sub row below. make it clear that
    it would pass if `highContrast` is set"): "With `highContrast`", its elbow from the
    row it answers (`unless` in `PAIRS`): a round control's glyph on `control`, ringed in
    the accent, failing too where the accent cannot ring at 3:1 against `secondary`; or
    text in the accent in the text's color, while no `accent-text` is set (`following`).
    The status says which pass with it. A result is a pill, its mark and word beside its tone: green, lighter as
    the ratio nears what it requires; amber, Just passes, within a tenth of it; red, Fails
    ("make results in this column GREEN or RED … a warning track"), each tone Radix's
    step 9 mixed into the ground under its step 12 (`--green-*`, `--amber-*`, `--red-*`,
    `tokens.css`). Its words never say "pair" (Mat, 2026-11-07: "don't say pair"). Drawn
    on the server with Clover's own colors, so the Markdown keeps every row for audits
    and agents. A new combination Clover draws, or a new color, gets its row in `PAIRS`
    or `TOKENS` there. After the guide, setting colors, the checklist (native checkboxes, `Checklist.tsx`, its items
    strings with their code in backticks, as MDX would make children a paragraph a label
    cannot hold), high contrast, and "Do" and "Don't". Classes
    (`styling/classes.mdx`; Mat, 2026-11-07: "Break out classes from variables. give
    Variables its own page. Fonts, Colors, Classes, Variables"): every public component's
    root class, then the `data-*` states to select by, two tables under "Classes and
    states" (the heading other pages link), read from the package's source (a shared class
    said so: PanelToggle is `.clover-canvas-button` with `data-button="panel"`), every
    class in code with its dot (Mat, 2026-11-08: "place a `.` in front of all classes in
    `code`"); a new component or state a page may select gets its row; then lists in
    Markdown text. Variables (`styling/variables.mdx`), a glossary of every custom property
    a page sets (never those Clover sets as it runs), each table two columns, Variable and
    Purpose (Mat, 2026-11-08: "remove default. make second column generically called
    'Purpose'"), a name in a table's first column whole on its line from 48rem up ("make
    tables show whole variable without wrapping. for sure on desktop views",
    `layout.css`), and a property Clover declares on one element alone saying where to set
    it in its Purpose. A new property a page may set gets its row there. Styling's words
    (Mat, 2026-11-07: "less words. less fluff. get to the point … be concise and let
    examples speak for themselves"): each page says that you can change what it covers,
    without an example for every case; Classes and Variables list theirs objectively;
    a page links where another holds the detail (Colors to Variables' colors, say); and
    nothing Clover does is "drawn", nor its scale's sizes "steps" ("I don't like usage of
    word `draw`… don't say step. say smaller the space between them"). Composing's pages keep no Styles section of their own (Mat, 2026-11-05).
  - Every docs page reads as the Components pages do (Mat, 2026-10-23: "remove breadcrumbs
    EVERYWHERE", "remove sidebars everywhere. style like the Components pages"): no
    breadcrumb and no table of contents (the `docs` folder's `theme` in
    `content/_meta.ts`, which carries to every page in it), the components' title, a lede
    (`docs-lede`) where a page opens by saying what it is (Get started, Composing,
    Styling, i18n, Mocks), and their spacing (`layout.css`, keyed on
    `.nextra-sidebar ~ article`, any page beside the sidebar). Prose, lists, tables, code
    and examples all reach one right edge, the page's width (Mat, 2026-10-23: no reading
    measure; a table spans it too); the lede's lines are a little looser than Nextra's
    fixed 1.75rem gives its size (`max(1.4em, 1.75rem)`; Mat, 2026-10-23: "just a tad");
    running text is the reader's `1rem`, inherited (Nextra sets the root to `1rem`), and
    no font size in the docs' CSS is in pixels, as Clover's are not; it is black, white on
    a dark page (`--nav-text`; Mat, 2026-10-23), the lede and the tables' heads muted.
    Inline code keeps Nextra's own look (Mat, 2026-10-23), its text the running text's. A
    table's groups' names (`scope="rowgroup"`) are a step up from its head, in the text's
    color. The sidebar's list has more room as the window widens (`--docs-room-start`,
    `--docs-room-top`, on `:root`), and the page beside it the same room over it, so their
    tops always match (Mat, 2026-10-23); the open sidebar widens by what its list gains,
    which keeps the width Nextra pins on it. Its Collapse button is drawn as Clover's
    `PanelToggle` (round, the controls' fill and glyph, the accent under the pointer or
    focused, its glyph mirrored for a panel on the left, a mask that forced colors paint;
    Mat, 2026-10-23). One of its folders is open at a time (Mat, 2026-11-07: "when a
    section is opened, others should close"): one opened by a press, or holding the page
    gone to, closes the open folders beside it, each through its own chevron so Nextra's
    state knows, and never as focus moves (`docs/components/SiteEffects.tsx`; Nextra's
    `autoCollapse` stays off, as it hid what had focus); and a folder opens and closes
    at once, with no animation ("don't animate the collapse/expand of sections. just do
    it.", `layout.css`). As a page opens, the sidebar shows its link (Mat, 2026-12-13:
    "clicking ai + mcp bring you to the agents page by sidebar menu is scrolled too far
    down and amke it so other aspect of clover are not visible."): Nextra puts the list
    back where it was on the page before, or centers the link on the first, so a link that
    shows with the list at its top shows the list from its top, and one further down, out
    of view, is centered; a page opened by a press in the sidebar leaves the list where it
    is while its link shows, so it never moves under the pointer (`keepCurrentInView`,
    `SiteEffects.tsx`). A page paints with its folders and the list so, never the page
    before's (Mat, 2026-12-13: "toggle between viewer/composing in head does something
    weird with the submenu in the load/transition."): Nextra keeps which folders were open
    from page to page, so Composing opened from Viewer's page painted with Viewer's folder
    open and settled a frame or two on, its link moving 117px; the folders are pressed
    before the paint (a layout effect), and each list takes its height from its class
    (`layout.css`), where Nextra's timers took a frame, or half a second, to.
  - Every part the homepage shows has a page under "Components" (Mat, 2026-10-20; the
    group named "Root components" on 2026-10-26, "Components" again on 2026-11-01), led
    by Root's own (`content/docs/root.mdx`; Mat, 2026-11-01), light: what it is, one
    example, its most used props, and links to Composing, which holds its props' table,
    and to the parts:
    Body, Canvas, Items, Panel, the Panel's sections (Annotations, Collection with
    CollectionSelect, Contents, Search, Transcript), Download and Map, then Primitives
    (`content/docs/primitives/`, an overview and a page per property part: Label,
    Thumbnail, Summary, Metadata, RequiredStatement, Rights, Homepage, SeeAlso,
    Rendering, PartOf, Id, Provider, Logo, Value). Each reads as Radix Themes' component pages do (Mat,
    2026-10-21): a lede (`docs-lede`), one short paragraph, four lines at the most where
    the docs' window is 968px wide (the lede 613px) and fewer where fewer say it (a
    primitive's is two or three), that says what it is and ends on its use case, a
    sentence saying what to use it for ("An interface that functions similar to a
    streamlined PDF application. Pages scroll in one column, well suited for long
    documents with many pages. Use it to read books, utility applications, and anything
    else that requires comprehensive viewing.", Document's, in Mat's own words; Mat,
    2026-12-02: "for each component at the top, write a use case", "it should be short. 1
    paragraph 3-5 lines.", "make 4 lines now.", then "not every description needs 4
    lines. that's just the max."). A use case never limits a component to one setting:
    one that works by itself (Canvas, Timeline, Scene, Pdf, Items, Map, Value) says
    "by itself or within a wider interface", and one in a Root says what it is for, not where
    it must sit ("components can be used by themself OR in wider interfaces. do not limit this. be
    sure others account for this too."). Each page's `description` carries its use case
    too, and the agent tools answer with it (`docs/lib/compose/use-cases.ts`, held to the
    ledes by its test; "make sure we incoprorate this into meta description and webmcp").
    The ledes are written as Strunk and White would,
    conversationally, with the serial comma ("use oxford comma") and none of an AI's
    habits: never opening on a fragment and a colon ("Reads as a PDF does: a toolbar…"),
    never "own layout", and never a word about 3.x ("use cases should read
    conversationally. use white and strunk. eliminate AI patterns. should not open as
    fragment with a colon. should not say own layout."; "DO NOT REFERENCE 3.x!!! I have
    said this before."). A Clover 4 page's prose never compares Clover with 3.x ("as in
    Clover 3.x"): only its "Previous versions" section names it. The templates' pages,
    the Viewer's, the Root's and the Primitives' overview too. Then one example at the top, "API reference" (what it
    reads and renders, then one table per component, Prop, Type, Default and Description,
    from the source), "Examples" (an `###` each: one sentence and an `<Example>`, the demo
    with its code attached, `ViewerDocs.tsx`), and "Previous versions" where 3.x had it:
    a link and a few words of direction, never a mapping of the differences. No other
    tables, and no table of contents (none on any docs page), so the examples have the
    width. Live examples are
    `<PartDemo part="…" />` (`docs/components/Clover4/PartDemo.tsx`): the part named, its
    props plain values, in a `Root` over a mock (`resource`), with a `Body` above it
    (`body`, or the Body's props) where it follows the view, opened on the Canvas a
    `canvas` names by its label (a mock's ids differ in `npm run dev`); several parts in
    the one `Root` (`parts`, on a line with `row`); a tall part in a box that scrolls
    (`box`), as the templates
    scroll the Panel, the box in the example's code too. The example at the top is live,
    as the homepage's editor is (Mat, 2026-10-22): `<LivePart part="…" knobs={…} />`
    (`docs/components/Clover4/LiveExample.tsx`) names one to three knobs, props whose
    change the demo shows at once (a layout, a size, a switch), as plain data, and the
    reader changes them in its code, both flavors, the demo following (`LiveCode.tsx`,
    its controls `docs/components/CodeValues.tsx`, shared with the homepage's editor; the
    code written by `docs/lib/live-code.ts`). Each prop is written under the attribute
    its element's spec reads it from (one it has none for fails the build), and the
    page's Markdown takes the code as it opens (`data-live-code`,
    `scripts/build-agent-docs.mjs`). A page whose part has no such prop keeps its static
    example: Annotations (its `scope` shows nothing on the catalog's cover), Collection,
    Contents, Download and the property parts but Label, Thumbnail, Summary, Metadata, Id
    and Value. Body opens on the newspaper (`page-transcript`), as the catalog's cover is
    a placeholder, which shows no controls; Canvas offers `placeholder` for the same
    reason. The homepage's tiles link to these pages
    (`DOCS` in `docs/components/Home/PartsLive.tsx`); a new part gets a page and a link.
    `content/docs/panel.mdx` holds the Panel's layouts and keys, its default sections
    and when each shows, `Tab`s, headings, showing and closing it, the open section, its
    props (and `Tab`'s, `PanelToggle`'s, `About`'s), and 3.x's
    `options.informationPanel`; Composing keeps a short section with the `Tab` example
    and links there. Its demos are each in a 24rem box (`box`), so the page stays
    scannable (the catalog's About is long), each `headingLevel` one
    below the heading it sits under. `canvas.mdx` says when to place `Body` rather
    than `Canvas`.
  - Timeline and Scene (2026-10-23) have pages under Components after Canvas
    (`timeline.mdx`, `scene.mdx`), built as the others are, and after their examples what
    a reader of those parts needs besides: Formats (what plays or draws, and the
    Cookbook's recipes that do), Accessibility (written for the person reading the page,
    in plain sentences, never notes or criteria lists; Mat, 2026-10-23), Size, and a short
    "What's next", hints of what is planned. They are official: nothing on them calls them
    a prototype or experimental (Mat, 2026-10-23). They are on no homepage tile (Body's
    covers them), so `DOCS` has no entry for them. A part Body draws with (`BODY_PARTS` in
    `LiveExample.tsx` and `LiveCode.tsx`: Canvas, Timeline, Scene, Pdf) shows alone in a
    `LivePart`, loading its `iiifContent`. Its height is on the `div` around it in React,
    whose part fills what holds it, and on the element itself in HTML, which has one of its
    own, `--clover-body-height`, whatever is around it (`SIZED`, `docs/lib/live-code.ts`;
    2026-12-23: in a shorter box, it lay over what followed). Their resources are the
    `hindenburg` mock and the Cookbook's recipe 0608 (`audio`, `model` in
    `part-demo-resources.ts`, 0608 an
    address): `hindenburg` is the homepage's Recording, Northwestern's Hindenburg
    broadcast with its reel's box as its accompanying Canvas, which Timeline's page uses
    throughout (Mat, 2026-10-24), shown as Timeline's player, its artwork the box. A size in a page's prose is `<Measured size="…" />`
    (`docs/components/Clover4/Measured.tsx`), the build's own figure. Scene's "Customizing
    engine" says Clover's own engine is the default for its size, giving both engines'
    (Mat, 2026-10-23), and shows the two side by side (its three.js side registered as a
    page would, `registerThreeEngine()` in `docs/components/DynamicImports/Scene.tsx`,
    `three` being opt-in; Mat, 2026-10-27): demos side by side are figures in a
    `.docs-compare` row, each captioned over it ("Scene with `clover` as engine."), a name
    in a caption drawn as a part head's is, in the accent, its view's accessible name the
    caption's words (WCAG 2.5.3). "Scene or Body" says Body handles every container the
    Presentation API defines, switching between Canvas, Timeline and Scene as the reader
    moves (Mat, 2026-10-23).
  - Pdf (2026-12-24) has its page after Scene's (`pdf.mdx`), built as theirs are, and
    after its examples: Formats, Accessibility, PDF.js's worker (what a page's policy
    needs, and `setPdfWorkerUrl()`), Size and What's next.
  - Canvas's page has an Interaction section after its examples (Mat, 2026-11-03: "a
    section below for configuration of canvas interaction UX"): a playground of its
    `options` first ("a jsx playground that allows someone to dial this options around"),
    a `LivePart` whose knobs are keys of the object (`options.gestures.scrollToZoom`),
    which React writes `options={{ … }}` and HTML sets by a module script after the
    markup (`entries`, `docs/lib/live-code.ts`), each redrawing the Canvas
    (`remount`, as the renderer reads its options as it mounts); then a table per subject
    in the API reference's form, Option, Type, Default and Description ("make this a
    table like the above APIs"), the one place on a component page with tables outside
    its API reference, the keys a table too, a spring's playground under Easing, and the
    Viewer's `canvasOptions`. A new option gets a row there, and a knob where its change
    shows at once.
  - Every Canvas example whose Canvas has a `placeholderCanvas` has `placeholder` as a
    value to change in its code, `true` to start, but `false` in the Interaction
    section's playgrounds, which open on the view (Mat, 2026-11-03: "make placeholder prop
    toggleable on canvas all canvas examples. make true by default. except on
    interaction, make false"; and "this should have been just a toggleable prop in the jsx
    example for each": never a switch over the card). An image's `src` has none, so
    those examples have no such value. Navigating Canvases (Several Canvases until
    2026-11-03) and, after it, Painting multiple Canvases, two of the catalog's pages side
    by side (Mat, 2026-11-03), are `LiveRecipe`s (`LiveExample.tsx`): React's code is the
    host's own, its script before the markup (`before`) and the Canvases it hands over
    (`expression`), and HTML's its own tree, a root showing the view of one Canvas, as the
    elements take only Presentation 4 Canvases; the demo is `CanvasRecipe`.
  - A component page's head (Mat, 2026-10-22): no breadcrumb (none on any docs page), its
    title set as the homepage's section titles are, with no stroke under it (`layout.css`,
    as every docs page's is), and opposite it, on one line
    (`<div className="docs-title-row">` around the `#` title and `<PartHead part="…" />`,
    `docs/components/Clover4/PartHead.tsx`), the part's name as the reader's flavor writes
    it, as the homepage's tiles name theirs (`.tileName`: the code's face at 0.875rem,
    medium, the text accent; Mat, 2026-10-23), and beside it, on a badge white on
    the accent, as a solid call to action is (`.cta-solid`), its corners the containers'
    (`--radius-4`), what the part adds to a page with a `Root` (or, for `Canvas`, `Map`
    and `Value`, which their pages show alone, what a page with it alone loads), each
    flavor's own (`parts`, `partsAlone`, `elementParts`, `elementPartsAlone` in
    `sizes.json`, through `docs/lib/sizes.ts`), what was measured in words for assistive
    technology. Where the line is too narrow, the two go under the title, and the badge
    under the name. A new part gets its size measured (`PARTS` in `build/sizes.mjs`) and
    its head. The i18n page has one too (`TranslatorHead`; Mat, 2026-11-05: "add a little
    tag in top right for size"): `initCloverI18n()`, and the translator with its English
    (`translatorGzip`, budgeted). Its examples are on a card lifted as the homepage's example viewer is
    (`--card-shadow`): the demo, then its code. A template's demo (a Viewer, on any page,
    an agent's preview of one too) runs to the card's edges, never held in by its room,
    its top corners clipped to the card's (Mat, 2026-11-01: "templates should not be bound
    by padding"): the frame marks it, `data-bleed` (`ViewerDocs.module.css`), so it is out
    there before the Viewer mounts. The code and every other demo keep the card's room.
    A switch over an example (`ExampleSwitch.tsx`: an `OptionsExample`'s values, the Viewer
    page's templates, the Gallery page's resources, the i18n page's languages) sits above its card, outside it, every one
    in one look: a fieldset at the example's start, in the frame every switch has, the
    code switch's too (`.code-switch-frame`, `layout.css`), its hairline the line under the
    header (`--header-edge`, Nextra's own border there, by the properties it reads; Mat,
    2026-12-02: "border here and in other control toggles should match"; `--gray-8` from
    2026-11-01), a group's bound, so it needs no 3:1 of its own (WCAG 1.4.11), its legend set
    into the top edge, its letters a little over the line, small (`--clover-text-xs`) and
    muted (Mat, 2026-11-01: "don't center", "hit the left/right edges of the resource
    label"), the same room inside the edge all around; its choices worked and drawn as the
    code switch is (Mat, 2026-11-01: "work more like the react/wc toggle"): native
    radios, one tab stop, small, the chosen one in the controls' dark fill and holding still under
    the pointer, the others the menus' light gray under it (`--clover-color-secondary-muted`),
    the accent when focused, their corners `--radius-2`, never pills, as every
    `code-switch` on the site, the code switch's at their size too (below); the card `l` under it. Clover's labels and titles drawn as
    headings in an example take the site's size for their level (`tokens.css`, a golden
    step a level), as a page's own do: Clover leaves a title's size to the page.
  - Every code block on the site is drawn as the homepage's editor is (`CodeBlock`,
    `docs/components/CodeBlock.tsx`, through `mdx-components.tsx`'s `pre`, styled in
    `docs/styles/code.css`; Mat, 2026-10-22): its language over it (the fence's, kept as
    `data-lang`), Copy, its lines numbered and wrapped, in the editor's colors: a third
    theme Nextra's highlighter colors every token with (`--shiki-editor`,
    `docs/lib/code-theme.mjs`, `next.config.mjs`), each color a token (`--editor-*`,
    `tokens.css`). It is light on a light page and dark on a dark one, or as an example
    sets it (`editor="dark"`, `CodeArea` in `ViewerDocs.tsx`); the homepage's editor stays
    dark. Light, its colors are Material's light theme's, darkened only as far as 4.5:1
    needs (`--code-light-*`, 5.1:1 on white); in both its tags are the text accent. A
    command (a fence in `bash`, `sh`, `shell`, `zsh` or `console`) is drawn as the homepage's
    install is instead (`docs-terminal`): one block on the editor's black, Copy at its end.
    A fence's marked lines (`{3}` after its language) are what it is about, lit as the
    homepage's editor lights a part pointed at, one rounded block tinted with the accent
    (`--editor-mark`: its 24% dark, 8% light, where 24% would take the text under 4.5:1);
    every line keeps its colors (dimming the rest would take them under 4.5:1), and the
    twin marks the same element's lines (`twinLines`, `code-flavors.mjs`). Mark a part's
    own lines where an example's code holds a `Root` or other parts around it. An
    example's code longer than 25 lines shows its first 20 (Mat, 2026-11-03: "allow
    examples to be clipped and expanded (like a read more) … show the first 20 lines.
    this should be the default"), and a button under them, drawn as Copy is, "Show all
    120 lines" (`aria-expanded`), shows the rest, then "Show fewer lines", focus kept on
    it and it kept in view (`CLIP_LINES`, `ClipContext` from `CodeArea`). Cut on the
    server (`mdx-components.tsx`'s `Pre` counts the lines), so nothing moves as the page
    loads; the lines cut are out of sight and out of the accessibility tree but in the
    HTML, for Copy, the Markdown and search, and whole where scripts do not run (the
    root layout's `noscript`).
  - Use Clover: Get started (`/docs`, a quick start and nothing more; Mat, 2026-10-26:
    "everything should be about a quick start"), Viewer (`/docs/viewer`,
    the templates on it: their old page, `/docs/viewer/templates`, forwards to
    `#templates`), Composing, Styling (the menu's names, short; "Composing" for the page
    titled "Composing layouts"; Mat, 2026-10-23), then i18n (after Styling since
    2026-11-05, "move this under styling") and, at its end, AI + MCP
    (below; Mat, 2026-12-13: "I meant that internationalization and ai + mcp should be
    under use clover. at the bottom.").
    Then IIIF, a section of the menu, holds Content
    State and Authorization (Mat, 2026-12-13: "add a section called IIIF", then "only
    IIIF should have content state and authorization"); Content State was under i18n
    from 2026-11-05 ("Move Content State under i18n"). The Technical group, which held
    i18n, Content State and the Technical overview, went on 2026-11-05 ("this section
    will go away once we move the Structure tree to glossary page"). Helpers (`/docs/composing/helpers`; Mat,
    2026-11-04: "helpers should have its own page", then "Move helpers under composing":
    Composing is a folder, its page the index, Helpers in its menu under it) documents
    every helper a package entry exports: the functions that read IIIF resources
    (`@nulib/clover`), the maps' (`@nulib/clover/map`), Clover's events (each React
    callback and the event its element sends, before Hooks), the hooks, then
    what the templates share
    (`@nulib/clover/templates`) and how to change a template, the same
    four steps for every one, which the templates' READMEs repeat and link to. Written
    as Strunk and White would, conversational, every thing named exactly: by its
    component (Body, Panel, PanelToggle, SplitPane), else IIIF's word or a WAI-ARIA role,
    never "part", "transport" or another opaque generic (Mat, 2026-11-04). Its examples
    are real: a content state annotation that starts Cookbook 0219's _Lunchroom Manners_
    42 seconds in ("Content State example"), and "Custom Panel example", an `h3` after the
    Panel's API, its Label an `h4` under it (Mat, 2026-11-04: an `h2` or `h3`, by
    `usePanelPane`): the Manifest's Label over a Split 40rem tall, the
    Panel on the start side as an accordion of About alone (no label or thumbnail of its
    own), and a Body without its Map button over a Map at `zoom={15}`, `s` apart, over the
    `navplace` mock (`HelperExamples.tsx`), each over its code, the code's own lines
    marked. Content State (`/docs/content-state`) is
    what Clover reads and writes as a IIIF content state: `onContentStateChange` on every
    part that shows a view, `{ json, encoded }`, then the object, the encoding, and
    opening one. Its example (`ContentStateExample.tsx`) is a Root, its Body and Items,
    over an image or a video (the catalog, the 1959 football film; its switch "Resource
    type", Image or Video), the callback on the Root (Mat, 2026-11-01: "why is the
    callback here and not on root?"), both forms shown as they come, and a link opening
    the view in the homepage's demo; under it, the chosen one's code. The Technical overview
    (`/docs/technical`, Mat, 2026-10-26) went into Glossary's end on 2026-11-05 (Mat:
    "move this to Glossary, at the very bottom"; its address forwards there), stripped
    first to what no other page said ("strip it down to what doesn't exist elsewhere"):
    Events to Helpers, before Hooks ("near other calls"), What it loads and the Content
    Security Policy out ("I don't think we need this section"), the 3.x table out ("this
    is covered in Upgrading", whose "Replace the other components" names what only it
    did).
    AI + MCP (`/docs/agents`, its title "IIIF MCP server for Claude and ChatGPT", the words
    a person searches with; Build with an agent from
    2026-10-26 until Mat started it over; Mat, 2026-10-26) has its place in the menu, at
    Use Clover's end under Internationalization, as AI + MCP, the name the navbar gives
    it too (Mat, 2026-12-13: "add this page at bottom of menus", then
    "internationalization and ai + mcp should be under use clover. at the bottom"). It was
    hidden from 2026-10-26 (Mat: "let's hide this page for now") until its server had been
    tried in real conversations (Mat, 2026-12-21: "we need some end to end tests. lets hide
    ai/mcp pages for now"), and came back into view with this docs update (Mat, 2026-12-24:
    "the AI MCP page comes back into view. in menus and for search engines / agents, so make
    sure we stop blocking it. […] the main goal of this is to soft release the mcp and
    document for agents/search engines/curious users."): in the menu and the navbar ("The navbar
    is the way into the docs", below), and in search, the sitemap, `llms.txt`, the
    package's guide and the Markdown, with a word of the server in `llms.txt` after the
    page's tools (`serverNote`, `docs/lib/agents.ts`), its address first
    (`docs/lib/mcp-server.ts`). The homepage's Install for Claude and ChatGPT is to
    follow (Mat, 2026-12-24: "do not worry about introducing it on homepage in install yet.
    that can come in a followup."), and the server's address in the READMEs and the
    changelog waits on his word (2026-12-14, "Hold them back"). It is for people who build
    with Clover and people who do not (Mat, 2026-12-24: "the docs needs to be very clear and
    easy to read for both technical users and incoming researchers/users who are not
    developers. setup should not have many options or technical jargon. users should be
    funneled toward specific integrations that fit their use cases. […] in the end a user
    should be able to clearly see the clover mcp and its ai integrations can both assist
    them with their cultural heritage research, building of iiif web applications, learning
    interesting insights, or just discovery of material"; "voice should be cordial and
    conversational like the homepage. sentences structure should be white and strunk."). It
    never says Clover is the first or the only one to do any of it, as others show a IIIF
    viewer in a conversation too (checked 2026-12-24: the Swedish National Archives'
    `ra-mcp`, the University of Basel's for the Rijksmuseum). Mat started the page over on
    2026-12-18 ("I want to
    completely rethink this documentation. it can be somewhat technical but I really want
    the introduction to be a bit more brochure(y) and advertise Clover's AI capabilities.
    center around the three main focuses of webmcp/mcp tools from the plan. blank slate
    the page and start fresh.", then "I also want the above the fold to be exciting and
    showcase the different pathways."). It is one long scroll, as the homepage is, a
    folder whose index is the brochure and whose four pages under it hold the technical
    detail (Mat, the same day: "think about how the homepage is one long scroll. I want
    this page to be like that. there will be subpages for in-depth technical docs.";
    `content/docs/agents/`, three as Styling's rule has it, four since 2026-12-31): Connect
    (`/docs/agents/connect`, "Add Clover to Claude, ChatGPT, or Codex"), Export
    (`/docs/agents/export`, "Put a IIIF page or annotations online"), Build
    (`/docs/agents/build`, "Build IIIF pages with an AI agent") and Privacy (`/docs/agents/privacy`, "What Clover's MCP server
    reads and keeps"), each with Next cards to the others. The index keeps to an outline,
    each thing said once (Mat, 2026-12-19: "build out an outline so that we do not repeat
    things. we can summarize at the end, but shouldn't go heavy there. the whole page can
    be about half as long."): its lede; its three examples, to choose among; what Clover
    does, a story and one example each, Present, Answer, Compose and Export; then where to
    use it, Use Clover MCP, the page's close and its summary. How each way in is set up is
    Connect's and Build's, how what a person makes goes online is Export's, and what the
    server reads and keeps is Privacy's: the index
    links there and says none of it, so it gives the server's address once and no command,
    and has no Next of its own, its close's cards and a call to action to Privacy being
    its links on. A story shows one example at a time, the one chosen, never two beside
    each other, and a new story needs a place in the outline (`agents-page.test.ts` holds
    the stories, an example each, and the setup left to the pages under it). A call the
    page keeps is one it shows, and a copy of a resource one a call reads, so an example
    taken off the page is taken out of `agents-calls.ts`, and its resources' copies with
    it, in the same change (Mat, 2026-12-19, of the examples the outline took off the
    page: "Remove them"; the same test holds both). In a 1280px window it is 10,036px tall
    with Hokusai's example chosen, 8,996px with the Nuremberg trials' and 9,489px with
    James Turner's, with five live results at the most, its close 2,410px of it, the
    cards' scenes 129px of that (8,392px, with five, before the examples and the close's
    cards); until the outline it was 20,564px, with twelve, as it showed the three jobs
    three times over (the stories, then How it works, Ejiri in Suruga Province presented,
    answered and composed in one call, then What to ask, five prompts in turn, each with
    what Clover shows), told each way in as a card and then as a story of its own, with
    Claude's and ChatGPT's steps, both commands and what to install, which Connect and
    Build have, and wrote code three times. A conversation is its thread,
    the whole page but its close (Mat, 2026-12-18: "make it look more fun", then "love
    the idea of a conversation motiff", "dig into that", then "conversation motif do it
    for the whole page. especially up top"; `docs/components/Agents/Talk.tsx`; the close
    until 2026-12-19, below): what a person asks is their message, at its end in the
    accent as a solid call to action is filled; a call their assistant makes is a pill on
    its side, Clover's mark and the tool's title, the mark in the pill's first corner
    however many lines its words take, as far from the top as from the start, so its round
    sits in the corner's curve (Mat, 2026-12-19: "don't center this vertically, offset it
    and absolute position it in left top near the curve"; `--call-inset`, `.callSlot`,
    `Agents.module.css`; centered beside its words until then); and
    what comes back is Clover's, after its mark, in a bubble, or for an answer of more
    than a few words (a turn, `Turn.tsx`: the page's own paragraphs, a call to action, a
    command) with no bubble, as an assistant's answer shows; a command there is on the
    page's ground too, in the editor's light colors on a light page, the one place the
    site's commands are not on the editor's black (`.turn`, `Agents.module.css`). A
    conversation's card is a step off the page's ground, `--gray-2` (Mat, 2026-12-19:
    "make bg here offwhite so that comments/clover components pop"; the page's own white
    until then, with Clover's words in a gray bubble), and all that is said and shown on
    it is on the page's ground with a hairline: a call, Clover's words and what Clover
    shows, so each stands out, and what a person asks is the one solid fill. A
    frame showing an agent's preview keeps the page's ground (`data-previewed`), as every
    docs example has, since Clover's colors are held to it. Each
    conversation shows what comes back (Mat, 2026-12-18: "make it show results in all
    cases where conversations occur"): what Clover shows for a call, live
    (`Result.tsx`, `LiveResult.tsx`: the layout the server would show, made as it makes
    it, `docs/lib/agents-shown.ts`, which `agents-shown.test.ts` holds to the server's own
    `preview`, drawn in a frame as a conversation gives one, `Frame.module.css` and
    `useFrameHeights`, shared with `/test/fit`), or what it writes, written as the page is
    built by the functions the server answers with (`served.ts`, `Answers.tsx`, reading
    each resource from a file of the repository, never the web,
    `docs/lib/agents-read.ts`): a component's code, the build failing where it is not what
    `clover_compose_layout` writes, the summary an assistant is given, and the line the
    server keeps. Each call is in `docs/lib/agents-calls.ts`, and `agents-page.test.ts`
    holds every exchange to an answer and each prompt's addresses to its call's. The page
    has three examples, chosen above its stories (Mat, 2026-12-19: "above this, show three
    examples. 1 hokusai, 2 nuremburg trials, 3, james turner", then "each example should
    adjust the present/answer/compose sections accordingly."; Hokusai's alone that
    morning, "all exaamples on ai mcp page should be the thirty six viewers.", and before
    it a film with its captions, a book searched, a newspaper and the Hindenburg broadcast
    among them): Hokusai's Thirty-six Views of Mount Fuji, as Understory publishes it, a
    Collection of 46 prints and their Manifests (`SERIES`, `PRINTS` in `agents-calls.ts`);
    the Nuremberg trials, the judgment's film as this site's mock gives it (`FOOTAGE`, the
    `rudolf-hess-nuremberg` mock), a Manifest of one Canvas of video with captions, a
    transcript, chapters and annotations that follow Rudolf Hess; and James Turner, an
    AnnotationPage of this site's (`TURNER`, `/annotations/james-turner.json`), 15
    annotations that tag him in photographs of Northwestern's University Archives, across
    12 Manifests of its Digital Collections, two of which the page opens
    (`PHOTOGRAPHS`). Each call reads its own example's resources and no other, as does
    each address a person is shown asking with (`agents-page.test.ts`, which holds each
    count an example gives to its resource's own: 46 prints, 15 annotations on 12
    Manifests, and 1:25, where the film opens). A print's Manifest has one image, its
    label in English and Japanese, a summary, metadata, a required statement, rights and a
    homepage, and no annotations, captions, transcript or search service, and a
    photograph's is alike but for its languages, so what an assistant says of either is an
    annotation made in the conversation: a print's region read from the print itself,
    through the Image API, and a photograph's a sign's, measured on it, its words as the
    photograph's record quotes them, while who is in a photograph is a record's word or the
    AnnotationPage's, never read from a face;
    of the film, the time, and the region over it, that its own annotations follow Hess
    out of the dock. The build reads what a publisher serves from copies kept as each
    answered (`COPIED_ADDRESSES`: the series under `docs/fixtures/thirty-six-views/`, each
    at its address's path, and the photographs' Manifests under
    `docs/fixtures/digital-collections/works/`, by their ids, both out of Prettier's
    reach; `npm run build:agents-fixtures`, `scripts/build-agents-fixtures.mjs`, fetches
    them again), and the film's Manifest and the AnnotationPage from the site's own files
    (`fileOf`, `docs/lib/agents-read.ts`), so a build never waits on the web, while a live
    result reads each publisher as the page shows it, and the site's own files from the
    site it is on (`here`), so a preview shows them before the docs deploy. No picture is
    copied: the examples' are linked from their publishers, as the playground's are. The
    pages' words (Mat, 2026-12-19: "clean up all section language. make it more
    conversational and less robotic. use white and strunk. use IIIF language and frame
    things from a researchers perspective. don't use generic language.", then, of the
    stories' titles and words, "make each of these Apple marketing language. highly human.
    conversational. don't use generic words. don't use fragments. say exactly what it is
    trying to do."): each story speaks to the person asking, as one person to another, in
    whole sentences, its title one too, which says what Clover does there ("Open any
    Manifest right in your conversation.", where "Right in the conversation." was a
    fragment; `agents-page.test.ts`), and names a thing by IIIF's own word for it, a
    Manifest, a Collection, a Canvas, a region, an annotation, an AnnotationPage, or by
    Clover's component, "IIIF resource" only where any of them is meant, never "content"
    or "item"; and what is asked is what a person studying it would ask (where Mount Fuji
    is in The Great Wave, when Rudolf Hess is led out of the dock, what the
    students' signs say). A story's words hold for every example, and a conversation's are its
    example's. What is shown is
    marked as an example (`example()`), mounted near the window, its height kept when let
    go, and no agent's preview takes its place; code is never an example. Each
    conversation plays once
    as it comes into view (`usePlay`): the message pops in, the call's mark works for a
    moment as three dots, then what comes back, all under two seconds; only one wholly
    below the window as the page opens is held back for it, so nothing on screen goes and
    comes again, nothing where scripts do not run or less motion is asked for, and focus
    coming into it first puts it all in place. It opens on the page's own ground, as the
    whole page is but every other card of its close, Use Clover MCP (below), and it has no
    black anywhere above those cards (Mat, 2026-12-18: "present the above the fold even
    more comprehensively. do not use black background."; the code editor's black, as the
    homepage's choice card is, until then): under its title, a lede that says what
    Clover does, as other docs pages' ledes do (Mat, the same day: "move the clover
    presents to a description outside the conversation. it can act like other
    descriptions in docs."), with IIIF in a sentence, for a person who has only heard of it (Present says what a
    Manifest is); under it,
    the examples (`ExamplePicker.tsx`; one chosen before the page's scripts have run is the
    stories' too): three across at every width, a picture of each
    over its name ("Hokusai", "Nuremberg trials", "James Turner") and a few words of IIIF
    on what it is ("Collection of 46 Manifests", "Manifest with video and a transcript",
    "AnnotationPage across 12 Manifests", heard and not seen where a phone leaves them no
    room), worked and drawn as the homepage's formats are (`FormatPicker.tsx`): native
    radios, one tab stop, a group named "Example" and described by the sentence under it,
    "Choose an example, and Present, Answer, and Compose each show it.", so a change
    further down the page is no surprise (WCAG 3.2.2), the chosen one ringed as Clover's
    Items rings an item and its name semibold (1.4.1), the group marked as the
    playground's select is (`example()`), as what it lists is sample material. The choice
    is one for the page
    (`chosen.ts`), lasting the visit and never stored, Hokusai's until one is made and
    where scripts do not run; each story holds every example's conversation, those not
    chosen neither seen nor read (`display: none`, never `hidden`, which the Markdown's
    writer drops), so the page's Markdown keeps all three, each saying which example it is
    of ("Nuremberg trials example. Asked: …"), and only the chosen one's results load.
    One chosen while its conversation is below the window plays as it comes into view, as
    the page's first did. Then the stories (a
    headline over the homepage hero's stroke, "IIIF, wherever you ask.", came in a word
    at a time over them until Mat, 2026-12-18: "we can remove this."). They are told as
    the homepage tells its own (`Story.tsx`): a label in the code's face, in the text
    accent and in capitals, as the homepage's stories' are, set by its style alone, so a
    screen reader and the Markdown read a word (Mat, 2026-12-19: "CAPS this"), then a
    title in the homepage's title size, a whole sentence, its last words under the hero's
    stroke, drawn as they come into view (`Stroke.tsx`, the homepage's `Swoosh`), the
    label the heading's first words ("Present: Open any Manifest right in your
    conversation."), so the outline says which story is which (WCAG 2.4.6); its words at
    the size of the homepage's notes, four or five lines at the most (Mat, 2026-12-19:
    "get this down a bit shorter. about 4-5 lines max.", then "do the same for other
    section body text"; Answer's were seven lines and Compose's eight where he marked
    them, a column 488px wide in a window of 841px): four lines there for each, the
    close's too, five beside the sidebar at its narrowest, which `agents-page.test.ts`
    holds at 240 characters; then a conversation; and where a page under it says
    more, an outlined call to action to it (`More`). First Present ("Open any Manifest
    right in your conversation."), Answer ("Ask a question, and see where the answer is.")
    and Compose ("Describe a layout, and Clover composes it."), the plan's three jobs
    (Mat, 2026-12-07), each a few lines of what Clover does, with a turn of a conversation
    over the example chosen (Mat, 2026-12-18: "above this, do three examples. present.
    answer. compose. do them all around fuji."; `FocusExample.tsx`, `focuses.ts`, its
    titles under the story's `h2`) on an example's card: the question as a person's
    message, the call that answers it, by its tool's title, as the plan's examples say
    what the model calls, what the server shows for it, live (`Result`), and Clover's
    words on it. With Hokusai's, Present gives the Thirty-six Views of Mount Fuji by its
    address, and it opens in the Gallery, Clover's words saying how many prints the
    series has, the Collection's own count, and a second turn asks for one of them as a
    person remembers it, the mountain red, which is finding a work, not only opening one
    (Fine Wind, Clear Morning, from the list of members the server gives; 2026-12-24);
    Answer asks where Mount Fuji
    is in The Great Wave, which opens there with the conversation's annotation; and
    Compose asks
    for a narrative layout by its parts, one print at a time, a pager between them, and
    the story beside each (Mat, the same day: "make it more of a narrative story telling
    item. use fuji again.", then "do this across multiple manifests. be more specific in
    your composition suggestion for layouts. ask to build a narrative layout that walks
    through multiple manifests and tells a story."). The assistant tells it across four
    prints, from the sea to the summit, in a Manifest it makes of them and gives whole,
    each part an annotation on its place in its print, written as the server writes the
    conversation's own (`told`, `toldOf` in `agents-shown.ts`), and Clover sets the print
    in view beside the story's parts, the pager under it walking from one print to the
    next, and goes to each part, and its print, as it is picked. Two follow-ups come after
    it on the same card, each a turn of its own that plays as it comes into view in its
    turn (`then` in `focuses.ts`), so the card shows a layout refined (Mat, the same day:
    "add an inbetween step and this final one. we want to demonstrate refinement."). First
    the person asks to refine it, the story's title over each print's, the pager at the
    top right stepping through the story's parts, and the print the whole width, and the
    assistant gives the story as one page of annotations across the four prints' own
    Manifests, each naming its own (`page`, `pagedOf`), which Items walks as one whole,
    where the Manifest it made keeps a page on each print, in a layout it composes
    (`layout`, `REFINED` in `agents-calls.ts`): a header of the story's title, at Clover's
    larger text size, a little room under it (`xs`), over the print's, muted and of
    regular weight, held in its place as the next loads, and Items as a pager over the
    story's parts at its top right, its list opening over the Body inside the frame (Mat,
    the same day: "move it to top right along with arrows. keep manifest as subheading,
    make heading the narrative title.", "mute this, not bold, add padding under.", "make
    this smaller, more padding on bottom.", "added padding should be under this, not under
    the header.", then "way too much padding"); then the Body across the frame, with no
    pane beside it ("remove this side pane."), going straight to each part as it is
    picked, and opening the next print's Manifest where the story moves on. Then the
    person asks for Next to pan and zoom to each part (Mat, the same day: "add a second
    step, a followup question that asks for animation between each annotation when next
    button is clicked. the focus should pan zoom/toggle between manifests."), and the
    assistant gives the same story and layout, its Body gliding to each part as it is
    picked (`animateAnnotations`, `WALKED`), so each Next glides to the next part, and
    where less motion is asked for goes straight to each. With the Nuremberg trials',
    Present gives the film's Manifest by its address, and it opens in the Viewer, in
    Document, the film ready to play; Answer asks when Rudolf Hess is led out of the dock,
    and the film opens at 1:25, in Default, with the conversation's annotation on its
    region while it lasts; and Compose asks for a layout for reading the judgment as it
    is read, the film beside its transcript, which the fitter gives as a Split, and is
    refined by what is added, the film's chapters, the pane then a Panel of Contents and
    Transcript, two tabs, as a third was cut off in a pane this wide. No film plays until it
    is pressed. With James Turner's, Present gives the AnnotationPage by its address, and
    it opens in the Gallery, a cell for each of its 15 annotations, each opening in its
    photograph's Manifest; Answer asks what the students' signs say on a contact sheet of
    May 3, 1968, which opens on the first, with the conversation's annotation, the second a
    press away; and Compose asks for his story as an article, begun with that sheet and
    ended with his lecture of 1973, whose picture moves from frame to frame as it is read
    and then to another Manifest (`Passage`, `TURNER_STORY`), and is refined by a look asked
    for, white on a library's purple, which the layout's `styling` gives and the whole frame
    wears (Mat, 2026-12-24: "refining them to fit new styling standards. the james turner
    one especially need a little more touch."; which figure he is in a photograph with Dean
    Hinz, and three photographs side by side, until then, each scanned on its mount with a
    color target, and each Manifest a front and a back). What it says is in the
    photographs' records, but for two facts, each linked to its source (the Libraries'
    history of the takeover, and Cornell's obituary of him); a link in what is shown is
    underlined, as in a conversation, which the docs' reset takes away (WCAG 1.4.1), the box
    a story scrolls in is ringed in the look's own text color (`--window-ring`, 1.4.11), and
    the credit comes last, as one so long under the picture left it no height on a phone
    (1.4.10). His picture among the examples is a square of a
    photograph, without its mount. A title in what is shown is of regular weight, as a
    conversation's is (`sheet.ts`), where the docs' own are bold (`Frame.module.css`). Each example's words on what
    is shown say what the story and the question have not, never the question again, and
    only what is shown. The chosen example's Present is the frame an agent's preview takes
    the place of, the first the page shows, and choosing an example puts a preview away,
    so the stories show what was chosen. Then Export, "Share what you made at an address of
    your own." (`#export`; Mat, 2026-12-21: "name this export instead of build"; Build,
    "Let your coding agent write the page.", until then, a coding agent's React page for
    Hokusai's series; "Download any layout as files for your site." from then until
    2026-12-31, when Mat said "currently the docs really just say downloading is the way in
    a prominent way. how can we make this easier for people"), in one exchange
    (`Chat.tsx`), over The Great Wave off Kanagawa whichever example is chosen, as Mat named
    Present, Answer and Compose: a person asks for a page about the print's three boats, put
    online, and says their GitHub username; the calls that answer are Suggest, Preview and
    Export a Clover layout, by their titles; and what comes back is the page, live, in a
    browser's window at the address it will have (`PageOnline.tsx`): the layout the preview
    answers with, as the export writes it for that place (`exportedFor` in `served.ts`,
    `EXPORT_CALLS`). The address, the files' count and the annotations' address said
    under it are the export's own, which `agents-page.test.ts` holds. The window's address
    is words and never a link, as the example's place, `nulib/great-wave`, is no page of
    anyone's. Its words say the two things an export is for, a page at an address, free and
    with no code, and its annotations at one of their own, and that a site a person has
    takes the page as code. The list of files is Export's, the page (below), which a call to
    action leads to. So each tool is at
    work in a story, as the call that answers, but for Write a Clover layout's code, which
    is at work where a card shows a coding agent writing a page (below), as Export took
    Build's place. Then where to use Clover, the page's close, "Use Clover MCP: Use Clover where
    you work." (`#use-clover-mcp`; Mat, 2026-12-18: "add a section header above this.",
    then "Use Clover MCP" and "Use Clover where you work."; after the three examples then,
    and after Build since the outline), its words what MCP is in a sentence, that
    Northwestern University Libraries runs the server for everyone, free and with no
    sign-in, and to start with the card that sounds like you, over the one address to copy (`ServerAddress`, `Ways.tsx`,
    `MCP_ADDRESS`), breaking only at its dots and slashes. Then the places Clover is used,
    a card each, as the homepage's stories near its foot are (Mat, 2026-12-19: "I think we
    need to break out the use clover mcp section a bit more. we don't need to go
    conversation motif for this section. handle it more like the homepage cards near the
    bottom."; `Ways`, `ways.ts`; from 2026-12-18 a conversation, "How do I add Clover?",
    its answers four small cards, `AddClover.tsx`, stacked on his word, "make it stack"):
    lifted off the page as every card is (`--card-shadow`, `--radius-4`), its words the
    golden share of its width and, beside them on alternate sides, its scene (below);
    where the cards' own column is under 36rem the two are one column, the scene over the
    words (a container, so a card goes by the page's column, never the window). They are on the page's ground and the
    code editor's black in turn, the first on the ground, as the homepage's stories are
    (Mat, 2026-12-19: "Alternate black", asked whether they should; all four on the page's
    ground until then, as he had said of the page above the fold, 2026-12-18: "do not use
    black background.", which still holds for all above them): the one black on the page
    (`data-tone`, `Ways.tsx`, `Agents.module.css`). On black a card's title and words are
    the editor's white, and its label the editor's faint text (6.1:1), with no shadow, and on a dark page a hairline inside it, as the
    stories'; its link is outlined as the homepage's choice card's is, its edge the faint
    text's color (6.1:1; WCAG 1.4.11) and under the pointer the accent, its words white
    either way; focused, it keeps the site's ring, whose inner band, the page's ground,
    shows on black on a light page (21:1) and whose outer one, the accent's text step, on
    a dark one (5.5:1 at the least in the accents the site offers, measured that day). A
    card says the job it suits, in the stories' label's face (Mat, 2026-12-19:
    "make it more clear the different options. perhaps show better how each of these could
    benefit a use case."), as its heading's first words; then its title, a whole sentence
    of what to do and where, its action word under the hero's stroke (`mark`; Mat,
    2026-12-21: "we can remove this in the ai/mcp cards. the numbers do not mean much.
    place the clover underlne in the heading under an important action word.", where a
    figure of what setting it up takes had the stroke until then, under the scene, "1
    address", "1 command", the tools a page offers and "1 package", each over a line of
    what it meant); two or three sentences of what Clover does there; and an outlined call
    to action to where it is set up, a part of Connect or of Build: "For research: Add
    Clover to Claude or ChatGPT.", "For building a site: Give Clover to Claude Code or
    Codex.", "For any agent: Let these docs guide your build." ("For trying it first", in
    your browser, until 2026-12-19) and "For your institution's tools: Put the Viewer in
    your own MCP server.", the stroke under "Add", "Give", "guide" and "Put". The
    third says what Mat asked the page to say of the docs (2026-12-19: "explain that
    webmcp is a way for you to use the docs efficiently. clover's docs are highly agent
    capable and should be able to guide builds."): these docs are written for agents as
    much as for people, every page also Markdown under an index that says where to look,
    and with WebMCP an agent asks the page what suits a Manifest where it would otherwise
    read; Build says each in full where the card links (`#these-docs-for-agents`, then In
    your browser). The cards are brief, as the page's close is (Mat, 2026-12-19: "we can
    summarize at the end, but shouldn't go heavy there."): none has a live example of its
    own. Each has a scene (Mat, 2026-12-19: "we need some offset image or media for each
    of these. it can be the iiif resource that was selected above. it should somehow
    relate, may in a diagram."; `WayScene.tsx`, `scene` in `ways.ts`): a small diagram of
    the place the card is about, with the example chosen above in it, so the same
    Manifest, Collection or AnnotationPage is seen in each place Clover is used, and
    another as another is chosen, Hokusai's until one is and where scripts do not run. It
    is made of what the page's conversations are made of: what is asked, the solid bubble;
    a call, Clover's mark and its tool's title on a pill, the title the tool's own; and
    what Clover shows, the example's picture in a frame, the picker's own at the same
    address, so nothing more loads. Any other words are bars. For research it is a
    conversation, with Preview a Clover layout; for building a site a terminal, with Write
    a Clover layout's code and code in the editor's colors, and over its corner the page
    that code makes; for any agent a page of these docs, the four tools over its foot; and
    for an institution's tools a server, two tools of its own
    over Clover's mark and the example, which reaches past the server's edge. A scene says
    nothing its card's words do not, and none of the setup, no address and no command,
    which is Connect's and Build's, so it is decoration: out of the accessibility tree and
    the Markdown (`aria-hidden`), its picture with no text alternative (WCAG 1.1.1),
    nothing in it taking focus, and marked as the picker is (`example()`). Its colors are
    the page's tokens, the editor's on a black card, and where colors are forced its bars
    are `GrayText` and its bubble `Highlight`. The pieces set off from the rest (what is
    asked, what Clover shows, and what lies over another's corner) settle into place as
    their card scrolls in, moved and never faded, only where motion is allowed and a
    browser has scroll-driven animations, and none reaches outside its card. With it a
    card is 13 to 62px taller in a 1280px window, and about 300px taller on a phone, where
    it is over the words, as a card's picture is (measured that day). Each card rises a
    little as it comes into view, by the scroll, never where less motion is asked for, and
    never fades, so its words keep their contrast; reads whole to a screen reader and in
    the Markdown, its scene and its stroke left out; and is plain data (`ways.ts`), held
    to a part of its page, its action word to a word of its title, and its scene to its
    place and its tools' own titles, by `agents-page.test.ts`, while the docs' e2e suite holds each scene to the example
    chosen and out of what is read. Under them, a call to action to Privacy. What the
    server reads and keeps is Privacy's (Mat, 2026-12-18, of its story there: "remove this
    section. we may want to handle this in the privacy page so just move it there for
    now."). The pages say all of it in full, as the docs' pages
    do, each workflow told whole, for a researcher first and a developer after (Mat,
    2026-12-21: "take a second glance at ai mcp docs. refine. make sure things are clear
    to researchers and workflows make sense"): what happens in a conversation comes with
    the words to say there, as a person's message with Copy (`Say.tsx`, there at once,
    never played), and what an app shows is by its own words, in bold, as its maker's
    help gives them, checked there before a page says them. Connect says first who needs
    which way in (research, Claude or ChatGPT; a site, Claude Code or Codex), and that a
    person needs only the one they use, then the address to copy (`ServerAddress`); Claude's
    steps, three, numbered, the
    first a solid call to action that opens
    Claude's form for a custom connector filled in (`AddToClaude.tsx`, `ADD_TO_CLAUDE`;
    `#claude`, where the homepage's Install is to lead), with the plans that have it, what to
    do where Clover doesn't answer, and an organization's own steps (never phones, which
    nobody has tried); ChatGPT's four, the plans its help lists and who may add it there, and
    that Clover is chosen with @ in each message that asks for something new;
    Open your first Manifest, The Great Wave off Kanagawa to paste, then what to ask next,
    that an assistant is told a Manifest's title, summary and metadata, and never what its
    pictures show or a transcript says, so a person looks where it points, that Clover
    searches no library's catalog, and where an address is found (IIIF's own guides to its
    institutions, as each puts it somewhere else), a short Manifest not yet on the web
    attached as its JSON file, with a link to Privacy, which says it goes to the server
    whole; only then Claude Code and Codex, a command each and what to ask
    of it, the tools by title and name, the skills, and last, for the few who need it, the
    server on one's own computer, for a Manifest Northwestern's cannot open, or one a person
    would rather not send through it (Claude Code's and Codex's one command, and
    `--allow-origin` for a Manifest that isn't on the web, without which that server refuses
    it too; Claude Desktop's settings file and a server behind a tunnel are its README's
    alone since 2026-12-24: "setup should not have many options or technical jargon."), never as a way to keep what is shown from the
    assistant, which is told of it either way;
    Export, a page of its own since 2026-12-31 and until then the first part of Build, for
    someone who is not a developer, with no code, command or token (Mat, 2026-12-21: "what
    ever we do, it must be fairly simple. someone who isn't a developer should be able to do
    this. most researchers are smart enough to understand basics as long as steps are simple
    and nontechnical.", then "make it full circle. wholistic. someone show be able to
    understand fully the workflow."). It opens on its degrees, Choose how far to go (Mat,
    2026-12-31: "I also want degrees of export/deploy."), four cards, each what it takes and
    the address it gives, then a part for each: Send a link now, a few annotations carried
    in the link itself; Put a page online, in four stages numbered as Get started's are
    (`docs-steps`), Make your layout in a conversation (a Manifest or a Collection by its
    address, a layout described and changed until it is right), Save the files, which is the
    first of the steps a conversation gives, by its name (an
    account on GitHub, the username said and the address checked letter by letter, then the
    three files a page online needs, as Clover lists them, `ExportedFiles`, how each is
    saved, and `index.html` opened and looked at before it goes online), Put the page online
    with GitHub (the rest of those steps, five, in its words and order, `stepsFor`)
    and Change the page later (`clover-layout.json` and `annotations.json` attached, or saved
    from the page's own address first, changed, exported again for the same place, and
    uploaded over the old files); Share your annotations, what each address is and the annotations online by
    themselves (Mat, 2026-12-31: "in some cases the user may most care about the annotations
    being exported with clover as a vehicle for displaying them"); and Use a site you
    already have, an institution's web space, a page inside another, the page opened from
    its folder, or a developer's app, which is Build's. Take a page down comes last, as what
    is public should be as plain to undo. One website holds every page a person makes,
    `nulib.github.io/great-wave/`, in place of a repository a page, as that website is the
    one GitHub turns Pages on for by itself (303 of the 304 made public on 2026-12-29 had
    it on), so its settings are said only for when a page stays at 404, and then only for a
    website made in these steps: they say how the whole site is published, and one a person
    had before may be built by a workflow, or be on `gh-pages`, which that would turn off. An
    older one may be on `master` too (152 of 292 made from 2015 to 2023), where the upload
    page for `main` is not, so a person is told what they would see. Keeping an email address
    private is the first step, as GitHub
    publishes it with every upload made on its site unless told not to (300 of 348 looked at
    that day), and it and the website are done once. `agents-page.test.ts` holds each degree
    to its part, the stages and what to
    say in each, the files going online and coming back, the steps to the export's own, five
    at the most, and the page to no code, command or token.
    Clover's list of an export's files has those steps over it in a conversation, each with
    its link, and ends them on one to Export at the first of them, Save the files, or to the
    page's top for a place that is not GitHub's (`onlineIn`, `ONLINE_STEPS`, `ONLINE_GUIDE`,
    `packages/clover/mcp/viewer/src/files.ts`), which `agents-page.test.ts` holds to a
    heading Export has; on Export the list shows the files alone (`Files.tsx`: how many, each
    by its name, its size and what it is, its contents shown on a press), as the page says
    the steps itself. It downloads none: they are an example's, right over the words that say
    to press Download all, in a conversation, for one's own (2026-12-31).
    GitHub's own MCP server is not offered as a way in: GitHub's guide says it cannot be
    added to Claude as a custom connector, and elsewhere it takes a token and settings (read
    2026-12-21). Where an assistant has a tool that can put files on GitHub already, the
    skill has it offer to, and wait for a yes.
    Build, for developers, first A layout as code: what to ask for, a table of the files by
    name, every one an export writes (`agents-page.test.ts`), and that a layout exported for
    an address has its code read its resources there. The addresses of its old parts go on
    to Export's (`MovedSections`, `page="build"`). Then
    the guide the package carries and the line that points an agent at it, the docs
    for agents, which says they are written for agents as much as for people and can
    guide a build, from choosing a template to composing a layout, starting at
    `llms.txt`, then the browser's four tools, which opens on WebMCP as how an agent in
    the browser uses these docs efficiently, asking the page a question where it would
    otherwise read for the answer (Mat, 2026-12-19, above), and on what they need, so a
    person without it reads no further, in plain sentences to the
    person using them, each by its title with a question it answers, then what happens on
    the page, never how the tools work ("Agent tools (WebMCP)", below,
    says), and
    `@nulib/clover/mcp`, pointing to its README; Privacy, under its lede, three turns,
    each thing said once: whether Clover sees the conversation (only what the assistant
    sends it; Claude and ChatGPT keep the rest by their own rules), what
    the server reads, with the summary an assistant is given for The Great Wave off
    Kanagawa, as Answer's call shows it, and what it keeps, with the line it keeps for
    that call, its client named as Claude
    names itself (`record.ts`); then what the line never has and when it has a need's
    first 40 characters, that what the server fetches for an app is a line too, Manifests
    that aren't public, where one attached as JSON passes through the server whole, though
    no word of it is kept, and a server one runs oneself records nothing, and the
    tools on these pages, which send the server nothing
    (`packages/clover/mcp/AGENTS.md`, "What it records"). The pages name the tools by
    their titles, "Suggest a Clover layout", "Write a Clover layout's code" and "Preview a
    Clover layout", wherever they speak of one, and give their names once, in Connect's
    table of its tools, for settings that list a server's tools (Mat, 2026-12-18: "name
    the tools but make it human named like the original plan.", which ends 2026-10-26's
    rule that the page never names them;
    `docs/lib/agents-page.test.ts` holds them to the tools, and Connect's steps for Claude
    and ChatGPT to five each with no command, its first Manifest before any).
    `docs/lib/mcp-server.test.ts` holds them to the address, and `llms.txt`'s word of the server sends an agent to
    Connect for each host's steps.
  - Get started (Mat, 2026-10-26) is a quick start: its title, a lede of two lines (what
    Clover is: no renderer named), then Install, in steps (`<div className="docs-steps">`,
    numbered by `layout.css`; not Nextra's `Steps`, which numbers every heading in it, an
    example's Viewer's title too). Its first step, "Choose your setup", offers three
    ways as radio cards (`InstallGuide.tsx`, `RadioCards.tsx`): React, Web components
    (npm) and Web components (CDN), each in a plain sentence (Mat, 2026-10-26: "say this
    less technically"), in step with the code switch (React chooses React's
    code across the docs, either other the web components'); the chosen way's steps
    count on from it. Each way's "Add it to a page" step holds the example
    (`StartExample.tsx`): its two ways in as radio cards, stacked, "Start with the Viewer"
    and "Compose with its parts", each linking the page that goes on with it, then, in the
    page's column, the chosen one live, the Viewer or a `Root` of Label, Body and Items,
    its code under it (its HTML the markup alone, `CodeTree.loaded`, as the steps load the
    elements; React's a whole module, as a component file is), the
    parts' lines moved and their values picked in the docs' editor (`PartsEditor.tsx`,
    Composing's first example's too, working as the homepage's example viewer's editor
    does, in the page's editor colors). Every example on it reads Northwestern's record
    of a street in Corozal (`…/works/3510cac2-…?as=iiif`). Then Next, where to go on, as
    small link cards (`<Related>` and `<RelatedLink href title note />`,
    `docs/components/Related.tsx`; Mat, 2026-10-26: "we will use this type of thing for
    related content/next steps"), the site's one way to list related pages. Where the cards
    are choices, each may say what comes of it at its foot (`gives`), and four go two by two
    (`pairs`; Export's degrees, 2026-12-31). A card to a part of its own page is a plain link,
    as Nextra's own there are, never Next's, which left the keyboard on the card (WCAG 2.4.3;
    2027-01-01), and where any such link stops is clear of the navbar whatever has focus
    (`layout.css`). Nothing another page says (Mat: "don't repeat this from other parts of the
    docs. focus on what we are doing"). JSX code blocks across the site run on past the
    block's edge, scrolling, rather than wrap (`code.css`).
  - The Viewer page reads as Radix Themes' component pages do (Mat, 2026-10-21): the title
    and a lede (`docs-lede`), one example at the top (the Viewer, its code under it, live:
    each template's own knobs, `LiveViewerExample`, kept as the reader switches; Mat,
    2026-10-22; and over its card the template's switch, as every example's switch is
    (`ExampleSwitch`; Mat, 2026-11-01; under the code from 2026-10-23), the code naming the
    template, even `template={Default}`, as a choice too, each moving the other, focus kept
    on the code's choice as its template's code replaces it; Mat, 2026-10-23; and `wide`: an example may
    reach past the page's column into the room a wide window adds at its sides,
    `--docs-bleed`, never by default, Mat, 2026-10-23), then "API reference" (the Viewer's
    props, then each template's: Prop, Type, Default, Description), then "Examples", an
    `h3` each with one sentence, a live example and its code. Its examples are
    `ViewerExample` and `OptionsExample` (`docs/components/Clover4/ ViewerDocs.tsx`): a
    Viewer over one of the homepage's resources (`resources` in `playground-config.ts`,
    never a Cookbook recipe; Content Search is the catalog's, its words read by machine
    and searchable since 2026-10-26), mounted only near the window (a browser keeps
    only so many WebGL contexts), in a hairline frame with little room at its sides, its
    code attached under it. The page has no table of contents, so its prose, tables and
    examples have the width, to one right edge (Mat, 2026-10-23), and its sections more
    room (`layout.css`).
  - Each template has a page of its own under the Viewer, in the menu under it: Default,
    Document and Gallery (`/docs/viewer/default`, `/document`, `/gallery`; Mat, 2026-10-30
    for Gallery, 2026-11-01 for the other two), built as the Viewer's is: a live example
    (`LiveViewerExample`, that template's knobs, with no template switch under its code:
    there is one template to show; Mat, 2026-11-01), its head as a component's (`TemplateHead`,
    `PartHead.tsx`; Mat, 2026-11-01): the Viewer in that template as the reader's code
    writes it (Default's with no `template`, `<Viewer />`; Mat, 2026-12-02: "we do not
    need to say template prop here") and, on the badge, what a page with it loads to its first view, styles
    included (`templateLoads`, `templateElementLoads` in `docs/lib/sizes.ts`), what it lays out and its props' table,
    then examples (`ViewerExample`, whose `vars` set custom properties on the Viewer's
    root). The Gallery's opens on its catalog's Manifest, switched at the card's top to
    the Collection it is in, and to James Turner's AnnotationPage (Mat, 2026-11-01), a path
    to a file of the site's own (`/annotations/james-turner.json`), fetched from the site
    it is on (so a preview shows it before the docs deploy) and written in the code as its
    published address (`LiveViewerExample`'s `resources`, a docs example's switch, never
    the template's; Mat, 2026-11-01: "highlight how gallery can be used in both levels"). An example of what one template alone reads is on its page; the Viewer page
    keeps what every template, or Default and Document both (Panel layout), read. The
    Viewer page's table for each template lists the same props and links to its page.
  - The Default template's walk-through (`/docs/viewer/default`, region by region, its code
    quoted from the package by `SourceFile`) was taken down on 2026-10-22 (Mat: kept in
    Git's history, to become the example in a guide to making templates); since
    2026-11-01 its address is the Default template's page.
  - A Viewer or standalone `Items` on a docs page takes the `headingLevel` one below the
    heading it sits under (`docs/components/Clover4/Demos.tsx`: 3 under an `h2`, 4 under
    an `h3`), so the page's outline stays true. Move a demo, and check its level. The DC
    item mock's Explore Further rows take 3.
  - The homepage is Clover 4's demo (Mat, 2026-10-20): its playground opens what
    `?iiif-content=` names, and searches it for `?q=` (Mat, 2026-11-12: "helpful for
    sharing link examples"). Each search in its Viewer (`onSearchChange`) is written back
    to the address, never to state, so the Viewer is not drawn again, and a template
    switch keeps it while another resource drops it. A link naming no template (`?t=`)
    opens a GlamScribe Manifest (from `glamscribe.com` or its subdomains, by a content
    state's root or the address itself) in Document (Mat, 2026-12-03: "the default viewer
    should instead be Document"): the type a content state declares, else the resource's
    own, read before the Viewer opens, so it opens once (`PUBLISHER_TEMPLATES`,
    `docs/lib/link-template.ts`, where another publisher's rule goes); the link the
    playground writes for such a resource names Default too (`t=default`), so it holds.
    iiif.io's recipe pages link to
    `…/docs/viewer/demo?iiif-content=<manifest>`, the demo's old address, which the 404
    table forwards to the homepage with its query: never drop that forward. The
    Cookbook's recipes are listed on the homepage, in its Viewing field, tucked away at
    its end, and in its Natural story's select (below); the page that listed them,
    `/docs/cookbook` ("IIIF Cookbook" under Use Clover), was taken down on 2026-10-25
    (Mat: "we can now remove this page and any components that are unique to it"), and
    its address forwards to the homepage. `/docs/viewer/progress` is
    unlisted (hidden in the sidebar, out of search): each recipe's status in 4.x beside
    3.x, and what is missing. Its data is `docs/components/CookbookRecipes/progress4.ts`;
    when a recipe starts working, or stops, record it there with the date.
  - The site writes of Clover 4 as released (Mat, 2026-10-22: "assume we are live
    already"): it has no banner, and nothing a reader or an agent meets says Clover 4 is
    unreleased or still to come ("in development", "not on npm yet", "until Clover 4 is
    released").
  - The homepage (`docs/components/Home/`) opens, `l` under the navbar and `2xl` over the
    resource field (Mat, 2026-10-25: swapped, so the field has room), with its headline, "An open IIIF viewer for /
    research and discovery." (two lines, its stroke under "research and discovery"; Mat, 2026-12-13: "I may want to invert these two. and add words research and discovery", "I need the h1 to use words viewer", "'iiif viewer' is common verbiage I want to zero in on", then "highlight reseearch and discovery"; "open" since 2026-12-14, Mat: "adjust header to be "An open IIIF viewer..."", then "adress everywhere."; "A viewer as distinctive / as your collections.", its stroke under "distinctive", until then) (`Hero.tsx`, the page's `h1`), standing out (Mat, 2026-10-25), a tad less since 2026-12-14 (Mat: "make this slightly smaller in font size. just a tad..."; 8vw to 5.236rem until then): 7.4vw, so each line keeps to one from 320px up, to 4.854rem, under `.hero .headline` so the docs pages' title rule (`.nextra-sidebar ~ article > main h1`, which matches the homepage too, its sidebar only hidden) never holds it small, and one sentence, on one line where it fits
    (Mat, 2026-10-20; his rewording, 2026-10-22: one verb, no commas, IIIF given a role and never a tack-on): "Design a user experience as distinctive as your collections." (Mat, 2026-12-13, the headline's earlier promise, carried with it wherever the brand speaks: "Yes, carry them"; "Design a user experience rooted in IIIF." until then, "with Clover" taken off on 2026-10-25; the homepage's description then names Clover, `homeDescription`). Its size is set by the headline's, over 2.618 (`clamp(var(--text-lg), 2.8vw, 1.854rem)`, a tad less with it on 2026-12-14; Mat, 2026-10-25: "make relative to hero size. try to keep one line"), never under the stories' words at their smallest (`--text-lg`, 1.125rem, `--text-lede`'s floor; Mat, 2026-10-25), balanced over two lines on the narrowest phones; nothing after it (its "Docs →" link was removed, 2026-10-25). It has two halves: the templates live under it
    (`docs/components/Playground/`), and below them the same resource shown one IIIF
    property at a time by the components the templates are made of (`Parts.tsx` and
    `PartsLive.tsx`), with no heading of its own in sight. The playground's `h2`, "Try the templates", is
    hidden, over its Viewer's title (`headingLevel` 3) (Mat, 2026-10-21); the parts' is
    "…or build your own.", below. Between the two, under the playground's Viewer, is the
    choice (Mat, 2026-10-23: "it needs to be two. but they need to communicate"): two
    halves on one card on the code editor's black, as "Why Clover"'s black stories are
    (Mat, 2026-10-25: "would it help if we went black here and didn't float text over
    bg?"; the `--code-*` tokens, its words white and its notes the faint text, 6.1:1; a
    hairline inside it on a dark page), a hairline between the halves (across them when
    stacked), its corners `--radius-4`, no shadow. Before it, the two floated on the
    page's ground with hand-drawn gray arrows from each title, to the Viewer and to the
    tiles (`ChoiceArrows.tsx`, 2026-10-23 to 2026-10-25, removed with the card: "the
    weakest part of the whole page"), and a black card under the template alone was
    tried on 2026-10-23, "too much is going on". Their titles are one sentence across
    them, set as the section intros' are, "Use a template…" and "…or build your own.",
    its last words under the hero's stroke (Mat, 2026-10-23: two titles side by side,
    "Ready when you are." and "IIIF building blocks.", competed, as did labels over
    them). First: its title (an `h3`), its note, "Demo each in the Viewer above." (Mat,
    2026-10-27), then, side by side and as tall, the template's menu, drawn as a dropdown is (Mat,
    2026-10-23: "an obvious dropdown"; on the card, its edge the card's 3:1 one
    (`--pg-edge`, 5.6:1 on black), its words white, no lift, the name and a chevron in
    it, the accent's edge under the pointer, as wide as the longest name, so it holds
    still; named "Default template", its visible name first, WCAG 2.5.3), and Get
    started (`/docs`, the solid one). Then: the parts' `h2` (`#parts`, where a chip's
    resource sends focus), its note "IIIF building blocks that snap together.", and "See all (the count)
    components" (`/docs/body`, the parts counted, `counts.ts`; Mat, 2026-10-25), outlined in the card's
    edge, its words white, its edge the accent under the pointer (the accent's text step
    falls under 4.5:1 on black). Each half's title and note sit in the section intros'
    own grid (`intro.text`), so their sizes and gaps are those of "Thoughtful and
    flexible." (Mat, 2026-10-23: "match gaps/fontsize"). Side by side while their words
    fit (Mat, 2026-10-25: "these stack too early"): the template's half never narrower
    than its words and its two calls to action on one line: from 64rem, where the example
    viewer is held, the parts' own columns, the card's hairline in the middle of their
    gap and each half's words in from it by more as the window widens, 1.618rem at
    1025px to the card's own padding (Mat, 2026-10-25: "increase padding left/right at
    wide viewports"); under it, half and half
    (Mat, 2026-10-25: "it should just go 50/50 once the floating viewer goes away"); the
    building blocks' note wrapping before its title would; one above the other under
    48rem, each half centered. The
    room over the card is `l` to `xl`, and under it `2xl` (`Parts.module.css`'s
    `.section`). Viewer
    documentation is not offered there (Mat, 2026-10-23); the navbar's links lead into the
    docs (Mat, 2026-12-13). No figure and no code. The parts follow the playground: `Homepage` holds the resource the playground reports
    (`onResourceChange`) and hands it down, and the section's chips put another of the
    playground's resources in its Viewer (`pickResource`). A member the reader opens
    from the Collection's tile goes up to the playground too (Root's `onManifestChange`,
    `openContent`: ours by its key, else the reader's own), so the Viewing field and the
    Viewer show it (Mat, 2026-10-25); the parts' Root, already showing it, is kept rather
    than drawn again, so focus stays on the member chosen (WCAG 2.4.3).
  - After the parts, "Why Clover" tells six stories, one at a time: Adaptable, Accessible,
    Seamless, Composable, Lightweight, Natural, on the page's ground and the code editor's
    black in turn, Adaptable on the ground so Accessible keeps its black (Mat, 2026-10-20
    and 2026-10-25). Adaptable (Versatile until 2026-10-25; its title "Multimodal first.", short enough for one line at every width) is about formats: in its figures' column, a thumbnail of
    each (Image, Audio & video, 3D model, Text: the playground's Prints, Footage, Model and Manuscript; Mat, 2026-10-25; the Prints since 2026-12-21, which open on The Great Wave off Kanagawa, its thumbnail, Mat: "make this this the great wave", the Catalog until then), native radios, one tab stop, drawn as Clover's Items draws its items (the accent's 3px ring 1px clear when chosen, half of it under the pointer, its name in the text accent; focus in the text's color with a two-tone ring inside)
    (`FormatPicker.tsx`), each opening its resource in the playground and so in the held
    viewer; two by two beside the words, a row of four under them where the story stacks (Mat, 2026-10-25: "the examples get VERY large"); its line goes to Body (`data-point="body"`). Some resources start the held viewer their own way (`STARTS` in `PartsLive.tsx`; Mat, 2026-10-25): the Footage with its annotations under its Body (the other examples' 240) in place of Items, Summary and Metadata, in a box of one height for every resource, so the viewers match, the Other Defendants page put away, "Hess is led out of the dock" picked, and its film playing, muted, once in view (never where the reader asks for reduced motion); the Manuscript (Maktaba's, the Text) with its annotations under its Body likewise, in the reader's language to start, English here, Arabic a press away (Mat, 2026-10-25; the Annotations page's example starts in Arabic, its Root's `language`); a story whose part such a viewer lacks draws its line to the viewer as a whole (`StoryLines.tsx`). A pick holds the story where it is
    in the window, frame by frame, while the parts above it load again, with the browser's
    scroll anchoring off and the page's height kept meanwhile (Safari has no anchoring, and
    Firefox's loses its anchor as the tiles empty). Set apart from the parts by size, not colors of
    its own; its accent is `--accent-9` itself, never a shade or a fill: the hero's marker stroke under every figure, the figures themselves in the text's color (black on the page's ground; on black, white, `--code-bright`, never the editor's tinted text; Mat, 2026-10-20 and 2026-10-21). Its
    words are Apple-style marketing, by way of Strunk and White: plain and conversational,
    as one person speaking to another, never terse bursts (Mat, 2026-10-21); titles short, each ending in a period,
    US English, every claim one Clover keeps. A size is what a reader's browser loads,
    never what a page "ships" (jargon; Mat, 2026-10-21), and only for what draws something:
    no figure for the Viewer before its template. It is what loads to the first view
    (Mat, 2026-10-27: "to first view", never "from", which sells a used car), on the
    plainest resource of its kind (an image for the Viewer): React and the engines others
    make that load on demand (MapLibre and its worker, hls.js, three.js, PDF.js) never counted;
    the upgrader and, in React, the stylesheets counted for a template only, a part's
    React figure its script alone, with the styles its code adopts (a recording's, a
    Scene's, a map's) (`build/sizes.mjs`, held to a browser by
    `npm run check:first-view -w @nulib/clover`). Its unit is shown as written, "kB",
    never lowercased, and its figure rounded, never in tenths: "89 kB", a whole number, or
    under 1 kB its tenth, "0.5 kB", with no "~" (`kB` in `docs/lib/sizes.ts`; Mat,
    2026-10-27). OpenSeadragon goes unmentioned in Clover
    4's copy (Mat, 2026-10-21). Every figure is the code's own: sizes from
    `sizes.json` (measured by the package's build), the parts counted from the
    Components menu (`counts.ts`), the Cookbook's counts and date from `progress4.ts`,
    all through `docs/lib/figures.ts`, which what agents read shares (`llms.txt`, the
    structured data), so the two never disagree. Never write a figure into the copy.
  - It sits in the parts' grid, beside the held example viewer (`Homepage` passes it to
    `Parts` as children; the Root draws no box). `StoryLines.tsx` drives it from the
    scroll, only where the viewer is held: one 3px line from the story at the middle to
    the part it names (`data-point`, or `viewer` for the frame); `data-lit` on that part
    and on the tiles crossing the middle (not the Thumbnail's, beside the Label: `quiet`,
    `data-quiet`; Mat, 2026-10-27); Lightweight (`data-weigh`) draws its line to
    the viewer's middle and lights every part it shows, each tag giving, after the
    part's name, what it adds to a page with a `Root` (`sizes.json`'s `parts`, measured by
    `build/sizes.mjs`, through `docs/lib/sizes.ts`; `data-weighed` on the viewer; in words
    for assistive technology in the story, the parts its tags show, so no Thumbnail), its one figure the Viewer's in its Default template, to first view,
    captioned "Engineered lean", a little asterisk after its number and, last of the story's
    words, the note it marks, its asterisk then "Viewer default template size." ("default"
    lowercase on purpose: the Viewer's default template said plainly, never the Default
    template's name), the two asterisks alike, semibold at `--text-lg`, muted as the note
    is, each its top on the capitals beside it (`--mark-cap`), the note's clear of its
    first word (the story's `note`; Mat, 2026-10-30: "All the Viewer needs" before, from
    2026-10-22); Accessible (`data-turn`) shows the viewer's
    inspector (`AccessibilityTree.tsx`: WCAG checks measured on the viewer (names and
    ARIA, the keyboard, targets, contrast and text size, captions, language, motion),
    each with its mark, in the standard's order (1.1.1, 1.2.2…), then an ARIA snapshot with tab stops,
    the card as tall as both need where the window has room under the held viewer,
    focus anywhere in the viewer's column giving it up; Mat, 2026-10-22) and Natural (`data-recipe`; Coverage until 2026-10-25, renamed so its label is an adjective as the others' are, "Native" set aside as it can read as about people, its words of Clover itself, never "we", saying "IIIF" once: "Clover builds on open specifications from the ground up." (active, never "comes from"), then "Code and components are designed in parity with IIIF, handling **62** recipes in the cookbook." (Mat, 2026-10-30: his words, never "every", which the Lightweight story opens with; reworded, as "designed natively to open specifications" read "to open" as a verb) (never "it's" or "its", and no range of recipes; the figure in the sentence, `cookbook.handled`, bold with the figures' stroke under it, `.inlineFigure`, rather than in a column of its own, the card one column, `data-single`; Mat, 2026-10-25: "instead of going columns for this card. put the 62 in line in the sentence … bold the number and underline it"), with no date and the link the one word "cookbook", to the IIIF Cookbook itself, `https://iiif.io/api/cookbook/` (Mat, 2026-10-25); its title "Reads the IIIF cookbook.", "cookbook" lowercase there and in its words (Mat, 2026-10-25, an exception to the IIIF Cookbook's capitals elsewhere), IIIF's logo for the word, in its own colors and proportions (never squeezed), sized a little past where its stems match the title's weight (0.786em, as its colors on black read smaller), on the title's baseline, `aria-hidden`, the word read in its place (beside or over the figure was tried and undone), `docs/components/Home/IIIFLogo.tsx`, a copy of the 3.x badge's, which goes with the 3.x pages; Mat, 2026-10-25) a Cookbook recipe (0032, a
    Collection, read by Label, Body, Metadata and Collection, all outlined but Metadata;
    Mat, 2026-10-21; for this example alone, the Collection held in from its outline, its
    address on one line, and its members given thumbnails from their own images at a size
    each `info.json` prescribes, its `sizes` else a level of its tiles,
    `recipeThumbnails.ts`; Mat, 2026-10-22), each crossfading with the viewer (no flip), inert, and given
    up when focus comes to the viewer (2.4.7). Under Natural's words, across its foot as
    Composable's code is (Mat, 2026-10-25: "put it underneath the marketing language like
    we do for the jsx editor on composable"), the playground's own select, the same
    `ResourceField` (Mat, 2026-10-25: "just use the same select as above. it will need
    dark capability. the arrow should point up. try to keep it dry between the two";
    `RecipeSelect.tsx`): `of="recipes"`, the Cookbook's recipes alone, from the curated
    `cookbook` Collection (Mat: "use a IIIF Collection that we can curate"), read while
    the page is idle, named "Viewing" ("Viewing IIIF Cookbook recipe" to hear), showing
    the recipe up top, else the one the example viewer reads (0032), staged (`staged`;
    Mat, 2026-10-25: "stage the 0032 manifest in the select. do not have it be
    submitted"): in the field and marked in its list, never in `?iiif-content=` until the
    reader chooses it or presses Open, which opens what the field shows; `toward="up"`, Open's caret pointing up; in the site's
    dark palette (`dark` around it), the select carrying its own edge and lift
    (`--pg-edge`, `--pg-lift` on `.resourcePicker`), so it is the same select anywhere.
    Choosing one opens it in the playground's Viewer up top (Mat: "load in the viewer up
    top, not JUST swap out the side bar") and takes the reader up to it (Mat: "make this
    change/submit navigate the user top"): the page to its top, smoothly where motion is
    allowed, and focus to the playground's field, which shows it now (2.4.3, 2.4.11). Its field shows the recipe up top, chosen there or in the
    playground's field, so the two are one choice. While focus is in it the story is
    lifted (`z-index`), so its list lies over what follows. The held viewer's recipe face
    reads 0032, always, whatever the playground shows (Mat, 2026-10-25: "it should remain
    as the 0032 collection always"), and keeps it past the story to the page's foot, only
    its line ending there (`StoryLines`, which follows the Collection part as the face
    draws). The select shows at every width: what it opens is up top, the Viewer, which is there
    when the columns stack too. Seamless (`data-brand`) previews Northwestern
    purple without keeping it, on what is in view as it begins (the navbar, the viewer,
    the stories and their line, the tiles and chips on screen; `previewPageTheme`'s
    elements, marked `data-page-theme` so the accent's steps mix again there,
    `tokens.css`), which looks site-wide and spares the page a restyle of every element
    (about 2,400, 15ms) mid-scroll (Mat, 2026-10-21) (never the font, which would shift
    the layout; not on a dark page, where it would fail 1.4.3); it points at the
    thumbnails (`items`), whose Next shows meanwhile as the pointer would find it, in the
    accent with its name showing (`data-hovered`, shown only, nothing focused or pressed;
    Mat, 2026-10-21); Composable (`data-compose`) has the
    example viewer's own code editor (a portal into `data-composer`) change the layout
    Mat set (Body first at 400, then Label, Summary, Items larger), the code
    crossfading with its new lines lit at a fixed 15 lines, the viewer fading out and in
    around it, and puts it back after. Each change starts with its story's line (Mat,
    2026-10-21: in sync) and waits `BAND` past its edge before undoing; the line draws in
    from the moment its end can be shown (a part on a face the viewer is turning to is
    looked for each frame), and the page's foot ends the last story too, its line fading
    (`data-gone`), still drawn to it, and its change undone, but for Natural's recipe,
    which the viewer keeps past it (Mat, 2026-10-25: "do not reset the side floating
    viewer … after the Natural story"). Where the viewer is held, a
    story's figure strokes draw as its line reaches it too (`data-drawn`), and elsewhere
    once they come into view past a point; every stroke draws once and stays drawn until
    the page loads again, never by the scroll's own position (`Swoosh.tsx`; Mat, 2026-10-22). Seamless has the site's Font family and Color (`BrandPicker.tsx`),
    which set the whole site and are remembered (`page-theme.ts`), Princeton's orange ahead
    of Texas A&M's maroon (Mat, 2026-10-29), then Tulane's green, McGill red after it, and
    UNC's Carolina blue last, in place of UCLA's (Mat, 2026-11-11), and under the colors High contrast, a native
    checkbox (Mat, 2026-10-29), the site's higher-contrast mode, remembered too: on the
    document root as `data-high-contrast`, which the site's solid fills read (`--solid-*`,
    `tokens.css`) and every Clover on the page follows, as its styles key on the attribute
    around it. It is held on, checked and disabled with the reason under it, while the accent
    cannot carry white text at 4.5:1 (`carriesWhite`, `docs/lib/accent-contrast.ts`:
    Princeton's orange, McGill red, Carolina blue) or the reader's system asks for more contrast. In the column the
    other stories give their figures, and under its words its figures, smaller and side by
    side, then the CSS a page would write (Mat, 2026-10-21): `1rem` ("Inherited sizing") and `CSS` ("Variables for
    styling"), a word, never a count (Mat, 2026-10-21). The navbar has no settings (its
    gear was removed on 2026-10-20), appearance being in the footer, and no Documentation
    link (Mat, 2026-10-21); its one control is the search, and its links the way into the
    docs (Mat, 2026-12-13; below), the code switch being under each docs page's
    description.
  - Scrolling there stays smooth (Mat, 2026-10-20: "everything should VERY SMOOTH"; and
    2026-10-21: "really dial in the smoothness"). Keep it so: nothing the scroll drives
    re-renders React (lights are `data-lit`, written by `StoryLines`; the rest are a
    handful of state changes, each once per story); nor does the page scrolling under a
    resting pointer: a part's hover (`point`, `Tile`) takes the pointer's moves, not what
    passes under it (`docs/lib/scrolling.ts`), and a tile's list in a box of its own
    (`.scroll`) (as tall as a third of the window, 8rem to 15rem; a Collection's 14rem to 24rem; Mat, 2026-10-25: never dominating a small window where a drag would be captured) lets the wheel pass to the page until the reader points into it or
    focuses in it (`data-armed`), so a trackpad's gesture is never spent on a box the
    page brought under the pointer; `Tile`, the viewer's parts, `ViewerCode`,
    `RecipeFace` and `AccessibilityTree` are memoized on what they show; animations are opacity or transform only (no `background-color` or
    `clip-path`, which the main thread redraws every frame); the recipe and the
    inspector's snapshot load while the page is idle, never mid-scroll; a change of the
    viewer renders as a React transition; no `:has()` on the page's root or its
    ancestors (attributes instead: `data-bar-stuck` and
    `docs/lib/full-width.ts`'s rules); no view transitions (their snapshot costs frames).
    Nothing a story begins or ends restyles more than a few hundred elements in one frame
    (Mat, 2026-10-24: "sluggish" as the Accessible and Composable stories met Seamless,
    whose preview went on and off over 1,500 elements at once): Seamless's preview reaches
    only what is on screen (the viewer's face shown, the stories and their line, the
    tiles the fold shows), and goes on and off about 400 elements a frame, a frame after
    the story's own change (`previewPageTheme`, `page-theme.ts`); and no inherited
    property (`pointer-events`, `visibility`, a custom property) is set on a large
    subtree as a story changes (the turned viewer's front is kept from the pointer by an
    empty layer over it, `.flip::after`, not `pointer-events` on it).
    Measure with a scroll in a current Chrome (`npx playwright` with
    `channel: "chrome"`), since Playwright's bundled Chromium is slower to restyle, and
    on a production build (`next dev`'s React adds some 16ms to each story's change),
    built in a copy of the tree with `node_modules` cloned (`cp -c`), so a running
    `npm run dev` is untouched, by wheel (as a trackpad scrolls) at Mat's size too, about
    1876 × 1960, with a Chrome trace: `UpdateLayoutTree`'s element count says how much
    restyled, and invalidation tracking
    (`disabled-by-default-devtools.timeline.invalidationTracking`) says why. There, on
    October 21, 2026, main-thread tasks were 1.7ms at the median, the Seamless story's
    restyle 6ms, and the only long frames the headless browser's own software raster; on
    October 24, no task at a story's edge was over 9.2ms (15.7 before), the preview's
    frames 5 to 7ms, the longest the Composable story's own change (9ms, React's part
    3 to 4ms), and no frame of 802 over 16.8ms.
  - That section is one `Root` for that resource. On the left its parts make a small
    viewer, held in view (by its foot, once taller than the window), and held so that
    at the page's end its foot meets the npm block's (Install's, where the grid ends;
    lower on a window too tall for the page to scroll so far, `--assembled-end`); where
    the columns stack (64rem and under) it is not shown at all, nor its code (Mat,
    2026-10-25: "should just go away when the columns stack"), with
    no caption (it
    is a region named "Example Viewer" for assistive technology; never `<Clover.Root />`),
    its parts in the order its code gives them, from the Label, with no Thumbnail (Mat,
    2026-10-27: moved to the title's right, then taken out; its tile stays), for every
    resource (`VIEW_DEFAULTS` and `STARTS`). The code control under it opens that code
    below, as an editor (Prism's Material colors on black, `--code-*` in
    `docs/styles/tokens.css`): its `Root` and parts as written. Its values are live
    (Body's `height` a number to type, step or drag, its `controls` a switch, Items'
    `layout` a menu), each part's lines drag into another order (by mouse anywhere on
    them, by touch from the grip, by keyboard with the grip's arrow keys), and the viewer
    follows, so the code is always what it shows; a part's lines outline the part as its
    tile does. A press on a part's lines (or focus on its grip) picks it, and the editor's
    head offers Move up and Move down for it, so no move needs a drag (WCAG 2.5.7);
    Escape lets it go. Escape also puts away a part's name tag in the viewer (1.4.13), and
    focus landing on a part of the held viewer above the window lets it go until focus
    leaves (2.4.11). Every target in it is 24px or inline in the code (2.5.8). On the right each
    part is a tile, live, an `article` named by its heading (never a `section`: as regions,
    the page's landmarks ran to dozens), named as it is written (`<Clover.Label />`), with what it reads
    (a property, `items` alone for Items; for `Body`, "Canvas, Scene, or Timeline", what it
    is for, kept on purpose before a `Scene` draws; Mat, 2026-10-23), and nothing more: no fact from the resource
    beside them (Mat, 2026-10-23). Pointing at a tile outlines the part in the viewer.
    A tile's head is the link to the part's page, its name's, an arrow in its top right
    corner, muted, saying so: the same place from the corner on every tile, 1rem in from
    its edge and on its name's line, however the words wrap; pointed at or focused
    (`data-on`), its name underlines and its arrow takes the accent and steps forward (a
    transform), as its edge takes the accent (Mat, 2026-10-23: obvious and light; an accent
    band across the head was tried and found too heavy). Focused, its ring is the page's
    controls' (the accent, 2px). Where the tiles are under 47.5rem wide (a container
    query), the third and the two thirds beside it share their row in halves, as a third
    is then too narrow for a name, which never breaks, and its arrow. A part the resource gives
    nothing to is a chip at the end, under the last tile, inside what "More components" shows
    (Mat, 2026-10-24), naming what it would read and the playground resource
    that has it (`SHOWN_IN`). Every value shown is the resource's own: no illustrations,
    made-up figures or copy. Golden-ratio spaces, hairline edges, no gray fills.
    The tiles run (Mat, 2026-10-23): Label and Thumbnail, Body, Items, Summary, Metadata,
    RequiredStatement, Annotations beside Contents (either alone across the row), Search across its row after them (Mat, 2026-10-26; its Root answers the mocks' searches, `MOCK_SEARCH`), the
    Collection, then the rest. Provider (its logo and name, linked) is among the rest, after Rights (Mat, 2026-10-24). From halfway through the Collection's tile (its middle,
    measured, `--fold-at`, the fade centered there) to the end, the chips too, they fade
    out, a preview only, inert, under "More components", at the tiles' end (Mat, 2026-10-25; "Show all" before): pressed, it
    shows them all and goes, focus moving to the first of them (2.4.3), and they stay shown
    for another resource; a chip for a folded part shows them all too. Without a Collection the fold
    starts halfway through the first tile after it, and fewer than three such tiles do not
    fold (`FOLD_FROM`).
  - The playground shows how far one Viewer stretches: any layout with any kind of
    resource. Two pickers, each changing the Viewer without the other. Over it, centered,
    the resource (`ResourceField.tsx`): one field, its label, "Viewing" (named "Viewing IIIF resource", the rest visually hidden, WCAG 2.5.3; Mat, 2026-10-25; "Select…" before), in one pill, as Airbnb's search is (Mat, 2026-10-25: "more compact and friendly"):
    the resource's thumbnail, round, then the label (its `<label>`, semibold) over the field
    (its name, muted), the list's chevron, and Open at its end, a round accent button with
    Items' caret (the site's round buttons agree; Mat, 2026-10-25), named "Open", for the address or content state of the reader's own, with ours listed under it,
    the list as wide as the whole select (its label, the field and Open; Mat, 2026-10-22) (`resources`
    in `playground-config.ts`, in this order (Mat, 2026-10-26): Hokusai's Thirty-six
    Views of Mount Fuji, a Collection on Understory, first and the resource every
    template opens on until another is chosen (Mat, 2026-12-21: "make thirty six views
    the first and default item example"; second from 2026-11-21, after the catalog, which
    Default and Document opened on, the masks Gallery's), a catalog, the footage, a
    Collection (the masks), a model in 3D, etu.wiki's calligraphy in four
    languages (Mat, 2026-11-08), a recording, a manuscript in Arabic (Maktaba's), a
    postcard, a photo, a film, a map…), each by its thumbnail, its own label, and a few words of IIIF,
    never of the material (`description`; Mat, 2026-11-08): its type, then the features it
    has, in lowercase but for the first word and proper names (Mat, 2026-11-08: "lower
    case subtitles unless truly proper", so not IIIF's types), "Manifest with paged
    canvases, annotations, structures and ranges, and content search", only what the
    resource has. The Cookbook's recipes keep their folders' names. The
    list's first item, always, is "View your own" (a dashed slot with a plus, as the old
    "Your own" tile was), which empties the field for an address. Each of the reader's
    own joins the list as they open it, after that, by its root `label` and
    `thumbnail` (never a Canvas's or member's) over its address, so they can switch
    between theirs and ours; held in memory only, never stored, gone with the page. Last,
    tucked away (Mat, 2026-10-25: "list all but place them inside of a category that is
    tucked away at the bottom of the list"), "IIIF Cookbook recipes", IIIF's logo in its
    slot, a hairline over it: chosen, it reads the recipes (the curated `cookbook`
    Collection's members, never fetched until asked for) and shows every one under it
    in one group (WAI-ARIA's grouped listbox, named for them), the list kept open, the
    first recipe marked and the count said in a status (4.1.3); chosen again, it hides
    them. Each is listed by its title as the Cookbook writes it, its folder's name on
    iiif.io under it ("0047-homepage"; Mat, 2026-10-25), and its thumbnail, else its
    number in the empty slot. Shown, typing narrows
    them with ours; they stay shown while a recipe is in the Viewer, and fold away again
    as anything else opens there, so ours stand apart (Mat, 2026-10-25: "toggling to a non
    recipe causes the two groups to come back together"). A recipe opens as the reader's own
    does (`?iiif-content=` its address), but the field shows it as the recipe, never
    adding it to the reader's own: so a link from a recipe's page on iiif.io arrives
    titled, its category open. A recipe in the Viewer is said plainly in the field (Mat,
    2026-10-25: "strongly hint they are viewing a recipe"): IIIF's logo set into the pill's top edge, in its middle, clear of the thumbnail, as a fieldset's legend is: the edge breaks around it on the page's ground, with no disc, edge or shadow of its own (Mat, 2026-10-25: "meshes better with the select"; held under the navbar, a little lower, so all of it shows), and after the title its folder's name on iiif.io, in the code's face, a
    size smaller and the title's muted gray (lighter would fail 1.4.3), on the title's
    baseline (Mat, 2026-10-30), the field as wide
    as the title where a browser sizes it so (`field-sizing`; else the name at the line's
    end), the name giving way first and never below its number, and on a narrow field
    (a container query) its number alone; the field described by it ("IIIF Cookbook recipe
    0029-metadata-anywhere"); gone while the reader types. The playground's field only.
    A content state of the reader's in the Viewer is said the same way (Mat, 2026-11-08:
    "add some content state meta info to the right here (styled like how we do the IIIF
    Cookbook recipe titles). Should say canvas 1/12 or time, region"): after its root's
    label, where it opens, the place of its Canvas among the Manifest's `items` where
    there are several ("Canvas 3 / 12", IIIF's word for what it names), its time ("1:25")
    and its region (`xywh=…`, as written), a dot between them (heard whole, in commas), giving
    way to the title but never below its first part, and on a narrow field that part's
    figures alone ("3 / 12"); the field described by it ("IIIF content state Canvas 3 /
    12, 1:25"). Its root is found inside a SpecificResource's `source` too, as Clover
    writes one for a time or a region (`rootAddress`, `contentStateNote`,
    `docs/lib/resource-content.ts`). The recipes are read through `readRecipes`
    (`recipeCatalog.ts`), here and by the Natural story, from the `cookbook` mock, a IIIF
    Collection curated in `docs/mocks/cookbook/index.mjs` (Mat, 2026-10-25), so what it
    lists is what both list. What it lists is `docs/mocks/cookbook/recipes.json`, written
    by `npm run build:cookbook` (`scripts/build-cookbook.mjs`) from `cookbookSections.ts`
    and `resourceFor`: it reads each resource, leaves out (and says) one that does not
    answer, keeps its type (a Manifest or a Collection), finds its
    thumbnail (its own, its first Canvas's or member's, else its first image's service at
    a size its `info.json` allows, `docs/lib/iiif-image-sizes.ts`; an image without a
    service is never taken, being perhaps the full image), and says which recipes
    iiif.io's index lists that `cookbookSections.ts` does not, or the other way about.
    Run it when the Cookbook changes, then `npm run build:mocks`. The
    field shows the label of the one in the Viewer, never our word for its kind (`name`,
    which only the parts' chips use). It is a WAI-ARIA editable combobox: typing narrows the
    list, Down and Up open and move through it, Enter opens the one marked or what is
    typed, Escape closes the list and then puts the field back; focus stays in the field.
    A press anywhere on the pill but its chevron and Open (the thumbnail, the label, the
    field, the room between them) lists ours, focus going to the field without a scroll,
    which the bar held under the navbar would otherwise make (Mat, 2026-10-30), so the
    pointer is a hand everywhere on it, its label too, but directly on the field's words,
    where the text's cursor is, the field only as wide as its words (`field-sizing`; where
    a browser cannot size it so, the hand until the reader types), and under the
    pointer the pill is ringed as Items rings an item (`Items.css`: 3px, 1px clear, the
    accent at half strength; not over Open, nor while focused; Mat, 2026-10-30). The list
    opens on a surface around the pill, `m` around it (less where the window has less
    room beside the pill, a phone with the bar held, so the surface's edge and corners
    are always whole, `xs` in from the window's; Mat, 2026-10-31: "the whole left/right
    edge or none at all"), as the Default template's header
    pager opens around its count (`Pager.css`; Mat, 2026-10-30: "wrap around the select as
    if it is a part of it"): the pill over it, its shadow on it, and the list under the
    pill, scrolling within, its options fading out as they pass under the pill and in at
    the surface's foot (a mask over the list's room at its ends, where nothing rests;
    Mat, 2026-10-30: "as if it is moving under and disappearing", never a shade). A press
    selects the label, in the browser's own highlight, so it is plain that typing
    replaces it (Mat, 2026-11-08: unselected "it's confusing", reversing 2026-10-30, when
    a highlight was found hard to read): the first thing typed, pasted, dropped or
    dictated into it takes its place, even with the caret moved off the selection, and a
    deletion empties it (`beforeinput`).
    On a touch screen a press lists ours and brings no keyboard (`inputMode="none"` while
    it shows one of ours; Mat, 2026-10-21); "View your own" brings the keyboard, for an address, by focusing the field again
    within the press.
    Its edge, and the Template button's, is 3:1 (`--pg-edge`): controls only, while the
    Viewer and the parts' tiles keep their hairlines (Mat, 2026-10-16; the tiles at 3:1
    was tried and put back). Under the Viewer, in the template card, the template's
    dropdown listing the templates by name. No drawings of the layouts, no
    fills of light gray, spaces on Clover's golden-ratio scale. Each template shows with its own defaults: no props, no generated code (a
    Customize drawer with both was removed on purpose). The section is wider than the
    reading sections but held off the screen's edges; the Viewer keeps one height for
    every pairing, with a hairline edge and a small, soft gray shadow (never the accent).
    Keep the playground itself about layout and UX: names and those few words, no
    marketing lines; the marketing is in the choice under it and in Why Clover.
  - The homepage's titles and the words under them are two sizes, wherever they are (Mat,
    2026-10-25: "make sure we continue the same weight/size throughout … simplify our
    styling so that we are not building so many variants"): every title, a section
    intro's, the choice's halves and the stories' cards, is `--text-title`, bold, set by
    the window and never by the box it is in; every note and story's words are
    `--text-lede` (`tokens.css`). A new card or section takes
    these, never a size of its own. The hero's headline and its sentence (sized by the
    headline since 2026-10-25), the mono labels and the figures are their own.
  - The homepage's two sections after the parts open alike, with `SectionIntro`
    (`docs/components/Home/SectionIntro.tsx`): no rule over it and room around it (Mat,
    2026-10-21), a title ending in a period under the hero's stroke, one short note (`--text-lede`, as the hero's sentence and the choice's), and one call to action (`cta-solid` or `cta-outline`,
    `tokens.css`), under the note, always (Mat, 2026-10-25: "place it under the description paragraph"),
    all of it centered under 64rem, where the example viewer is no longer held (Install's
    command then its own width, 24rem at most, beside its button, the pair centered). The parts' is the choice's right half, above. Why Clover (titled "Thoughtful and flexible.", Mat, 2026-10-22; "Read the
    docs", solid in the accent since 2026-10-25; its note one conversational sentence of why, the full spectrum of user experience,
    every visitor, layout and IIIF resource, never "intention", a colon, or the title's words, never the stories in brief, which would say them twice; Mat, 2026-10-22) and Install ("Install is easy.", "Get started"), the last in the gap after Natural, beside the
    held viewer, the grid ending with its npm block (its Copy drawn as the example viewer's
    editor's is, `.installCopy`; the block beside its button, `SectionIntro`'s `beside`, as
    tall as it, and under it where the column is narrow; Mat, 2026-10-22), and a few rem under it, no more
    (`4.236rem`, the page's own; Nextra's empty room under the article hidden on full
    pages, `full-width.ts`), before the footer (Mat, 2026-10-21). Install's switch for
    npm, Claude and ChatGPT (2026-12-13) comes with Mat's docs update, once he has tried
    Clover's MCP server at its address (Mat, 2026-12-14: "this should also include
    reverting the install section at the bottom of the homepage.", then "I will handle a
    docs update after testing the server").
  - The footer (`docs/components/SiteFooter.tsx`, inside Nextra's `Footer`, styled in
    `layout.css`; Mat, 2026-10-20 and 2026-10-21) is one column on the page's white
    (`--color-background`), set off by white space alone, no line over it, its text at
    the sidebar's size (1rem) and black (`--nav-text`), but who made it and the legal line
    muted (`--gray-11`: 5.9:1 on white, 9:1 on the dark ground; Mat, 2026-10-21): the wordmark,
    then what Clover is in the homepage hero's words, a sentence a line (the headline's
    in bold, a step up, `1.618rem`, balanced where it takes two lines, Mat, 2026-10-22; the sentence at `--text-lede`, muted as the hero's is), then one paragraph in
    Mat's words, whose project Clover is (Academic Innovation at Northwestern University
    Libraries; Mat, 2026-10-22), since when (2021) and at which version (the package's
    own, read from its `package.json`, "version 4.12.1"; Mat, 2026-11-20; "version 4.x"
    before), and how widely it is used and built on, a variety of implementations and the institutions that contributed, never a person
    (Mat, 2026-10-21: people are credited elsewhere; its maturity shown, never claimed),
    its "more" linking to the repository's contributors; the two across 61.8% of the
    footer's width (all of it on a phone). No history, and no titles. Under it, `3xl`
    away, that it is MIT licensed and fully open source, the holder as `LICENSE` names
    it: Northwestern University Libraries, © 2027, and the site's links (Code, the repository,
    Slack, named so alone and opening `#clover-iiif` on IIIF's Slack, `https://iiif.slack.com/archives/C090ZBQCL77`, Mat,
    2026-10-22 and 2026-10-25, and License;
    never the earlier version, Mat, 2026-10-21), with the
    appearance after them (Light, Dark or System, `ThemeSwitch.tsx`, Nextra's `Select`) on
    every page (Mat, 2026-10-21). Nextra's own switch is off (`darkMode={false}`), so
    none is in the sidebar's foot (its Collapse button at its start, the sidebar open or
    collapsed, with no rule over it; Mat, 2026-10-23), the phone's menu
    or a band over the footer. Keep each fact the record's.
  - The wordmark (`docs/components/Logo.tsx`, the navbar's and the footer's) is the text's
    color, the hero's stroke always under it (Mat, 2026-10-21: no longer drawn on hover),
    sized and set in `em` of the wordmark's height as the marks are (`--wordmark-height`),
    never a fade or a fill. Every stroke on the site is one shape,
    `--swoosh` (`tokens.css`), set one way (Mat, 2026-10-21): 0.42em tall, its ink from
    0.1em to 0.25em under the letters' foot, a little off them, crossing only what
    descends. The hero's mark (`.mark::after`), the marks and figures drawn as they come into view
    (on `.figureMark`, inline, so they sit as the marks do: `Swoosh.tsx`'s spans) and the
    wordmark keep that; measure a new one against them. A stroke draws from one end to
    the other, as a pen draws it, never stretched (Mat, 2026-10-22): a window slides
    open over ink that slides back as far, both transforms, so it holds still. A stroke never draws again for a color: its ink eases to a new accent (a registered `--stroke-ink`, 480ms, none where the reader asks for reduced motion; Mat, 2026-10-25).
  - The site's icon (Mat, 2026-10-30) is Clover's Next control, as Items' Next and the
    playground's Open draw it: the accent's round fill and its white caret, the caret
    larger and heavier so it holds in a 16px tab. `app/icon.svg` is its source, and
    `npm run build:icons` (`scripts/build-icons.mjs`) draws `app/favicon.ico` (16, 32 and
    48px) and `app/apple-icon.png` (180px, square, the accent to its edges) from it, and
    Clover for MCP servers' icon, `packages/clover/mcp/plugin/icon.png` (128px, round;
    2026-12-09); run it after changing the SVG, and commit all four. Tried and set aside
    on 2026-10-30: the wordmark's C on the accent (it read as a crescent moon) and the
    stroke across a black tile (at 16px, the "thin blue line" symbol).
  - The READMEs' hero (Mat, 2026-11-11: "evoke clover's modular capabilities across media
    types … think hero landing page graphic/superbowl commercial"; "make it look more flat
    at 0deg with a slight perspective as if I am looking up at it straight on. the items
    should appear as if they [are] exploding out of the screen"; then, annotating it,
    "make the bike catalog the main thing", "the main one should look like the viewer",
    the Esu Scene and the Hess Canvas beside it as options, "obvious they are different
    mediums"; then "too much going on, remove the left stuff … make things explode out
    still!!! fun!! superbowl. think back to the first graphic with the 3d look"; then
    "make it explode more", "tuck scene and Canvas a little underneath the right side of
    viewer"): a Viewer, straight on and seen from a little below, as the Default template
    lays out the White bicycle catalog, a `paged` book, on the spread of Page 24 and
    Page 25 with Page 24's Now annotation picked ("use page 24 and 25 now and then
    instead"; Page 3 and Page 4 before), blown apart, every page, word and region read from
    the `paged` mock. Its parts are blocks on a Root, white faces and the accent's sides, as
    the first draft drew them; it shows flat for a beat, gathers itself, then they spring
    off the Root and away from its middle, the Label nearest so it rises clear, past
    their places and back, with a ring, speed lines behind them and sparks, the Root
    reaching up under the Label as they go ("the base under body annotations items and
    metadata should extend under label as well"), at half strength ("make root base
    underneath about 50% translucent"). Its Label is the catalog's own title
    ("make title the same title we use for the bike catalog"), typed in, close over the
    Body and Annotations, its block thinner so its underside shows no deeper than the
    Body's ("this label should be closer to the body and annotations"; "make extruded
    blue part less deep. like it is for body"); its Body (`<Body />`: "in the main viewer
    change the 'Canvas' label to 'Body'", undoing that morning's "make body on bike be
    `Canvas`") shows the spread ("make sure the spreads of a `paged` canvases are showing
    in both items and the Canvas"), zoomed in on Page 24 as a picked annotation brings
    its region into view ("zoom the canvas in a bit"), the page meeting the Body's left
    edge ("nudge the image spread over so it fill this space"; Mat, 2026-11-12), its
    annotations framed as Clover
    frames them ("draw annotation for Now more close to how it is in our content"): Then
    at rest, Now picked, from the outside in a dark edge, the accent's band and a light
    line, each twice Clover's width so it shows at this size, nothing over what it marks
    and the picture around it dimmed a little; by Now's edge, below Then's picture, its
    Tip, a block standing out of the Body, Now's words in regular weight on Clover's
    control fill as its Tip shows them ("have an extruded label for the annotation body on
    the canvas"; "Now should not be bold"); its zoom buttons discs in a row at its top
    right, as the control cluster lays them out. Items shows the views as Clover pairs the
    catalog's Canvases (`groupViews`), Page 20 and Page 21 to Page 28 and Page 29, each
    page's label under it, Page 24 and Page 25 chosen, their labels in the accent's text,
    between its previous and next, discs as the zoom buttons are, in the control fill
    ("this should be black, I think. and make it extrude like the + - buttons"). Its Panel
    holds Annotations, as Clover lists them, under Page 24, each its picture and its words
    in regular weight, Now chosen, a line from Now to its Tip on the Body, dimmed, in the
    text's color ("draw the line from NOW in right to annotation in viewer canvas"; "still
    show the annotation line somehow"; "dim this line. make translucent black and not
    blue"), and About, the record's own Metadata. Each
    part's block is named in its edge, but the Root's ("just remove the root label").
    Every word, the names too, is Google Sans Flex, the site's, embedded so it holds in
    an image ("make sure fonts are google sans", then "Switch to Google Sans" for the
    names, in the code's face until then), each name's pill as wide as the script measures
    it in a browser (`measureNames`). From under its right side slide the other media,
    blocks of their own: a Canvas (the Nuremberg footage, a play disc in its lower left,
    Hess annotated; no film strip) and a Scene (the Esu shrine, standing out of it), with
    no badge naming their medium ("the element should speak for itself"). Annotations
    are the accent's, never green or amber ("make annotations use accent color").
    Nothing floats free of the Viewer: no stray Now annotation, no flying pages ("remove the stray
    annotation below",
    "remove the random stray thumbs"), and no Timeline, Hindenburg, language toggle, or
    the languages, accessibility terms and tests that once floated at its left ("remove
    timeline altogether and hinderburg"; "remove the internationalization piece";
    "remove the left stuff"), no pointer at the play disc ("remove the cursor"), and no
    wordmark: the root README titles itself `# Clover` under the picture ("remove logo,
    just do an h1 as `# Clover` below the graphic"; Mat, 2026-11-12).
    `npm run build:readme-hero` (`scripts/build-readme-hero.mjs`) draws it into
    `.github/assets/` through a pinhole camera of its own, in the site's tokens; change the script and run
    it, never the SVGs. The fixtures' pictures are taken once into
    `.github/assets/fixtures/` at sizes their servers list (`--fetch` takes them again),
    each no larger than the READMEs show it on a 2× screen (Mat, 2026-11-11: "use smaller
    images if possible"; `FIXTURE`), since every change to the picture adds its four SVGs
    to the history again; the shrine is drawn by three.js through the same camera, and
    drawn again when the camera, the frame or its scale changes. Running the script
    unchanged writes the same bytes, and nothing else runs it: building or releasing
    Clover leaves the SVGs alone. The catalog's pages carry Northwestern's "Further
    distribution … not permitted" attribution, as the card pictures' rule (2026-10-16)
    records, and the shrine is © Northwestern; a README that shows them is Mat's call
    (2026-11-11: committing the SVGs puts the catalog's scans in the repository, the
    shrine's model being there already). It plays once,
    under 5 seconds (WCAG 2.2.2), and each
    README's `<picture>` picks it by `prefers-color-scheme`, and its still copy (`-still`)
    by `prefers-reduced-motion`, which an image's own styles cannot be relied on to see.
    The package's README links them absolutely, from `main`. The script writes the
    READMEs' alt (`ALT`), which names every word the picture shows, and the credit,
    each README's last line, under its License (`CREDIT`; Mat, 2026-11-11).
  - Every card, container, call to action and code block on the site has one radius,
    `--radius-4` (12px), Nextra's code blocks, callouts and search field too
    (`layout.css`); what sits inside one takes a smaller step (`--radius-2`,
    `--radius-3`), so the corners nest, and pills stay pills (Mat, 2026-10-22: "keep
    consistency"). Every card lifted off the page has one shadow, `--card-shadow` (a
    hairline edge and a soft gray shadow, `--card-lift` on its own), the same on the
    homepage and in the docs (Mat, 2026-10-22).
  - Headers are solid, never frosted or translucent: the navbar (`docs/styles/layout.css`
    overrides Nextra's blur) and the playground's bar. On a screen at least 36rem tall,
    a phone's too (Mat, 2026-10-30; from 48rem wide only until then, as with the navbar it
    takes much of a phone's height), but not a short one (a phone turned, a window zoomed
    far in), it holds under the navbar as its lower half, a little up under it (0.382rem);
    while its list is open it is lifted over the navbar (Nextra's `z-30`), so the list's
    surface wraps the pill whole, over the navbar's foot (Mat, 2026-10-30), and the
    phone's menu (`z-20`), taking focus, closes the list and covers the bar again: while
    the playground's Viewer and then the parts pass under, the navbar's edge moves to the
    bar's foot, the field runs as wide as the navbar's content, the wordmark to the
    repository's icon, never past it (Mat, 2026-10-25: "only the viewer container can do
    this"; at rest it keeps 1rem from the Viewer's edges), and the bar's foot rides on the first story's top (Adaptable,
    `data-bar-until`) as it leaves (Mat, 2026-10-25: "keep this sticky … all the way
    through the component examples"); as it slides up under the navbar, and on past it
    (`data-bar-under` on the root, written by `useStuck`), the navbar takes the bar's edge
    back, the same line and shadow, in place of its border (Mat, 2026-10-30: "match other
    similar ones"). Its box reaches there: a spacer after the Viewer
    (`.reach`) as tall as from the Viewer's foot to the story, and the same room taken
    back as the box's negative margin, both written by `useStuck` only when they change,
    never as a custom property (the Viewer would inherit it). While it is held, the
    example viewer beside the tiles is held under it (`html[data-bar-stuck] .assembled`,
    `--bar-height`), and goes up to its place as the bar leaves. `useStuck` writes
    `data-stuck` to the bar directly, not to state, so this never re-renders the Viewer.
    While the bar can hold, `useStuck` sets the page's `scroll-padding-top` to the navbar
    and the bar, measured, so a control that takes focus in the Viewer comes into view
    below the bar (WCAG 2.4.11).
  - The navbar is the way into the docs (Mat, 2026-12-13: "I want to rework this area up
    here as an entry point to docs. I want to see Viewer Composing AI + MCP as three
    primary items. search can tuck away a bit more and expand if someone clicks into
    it."): after the wordmark, its link home, links at the row's end ("align menu items
    right"), `l` apart (Mat, 2026-12-13: "do bring in the gap now that we don't have the
    rectangle box."), Viewer (`/docs/viewer`), Composing (`/docs/composing`) and AI + MCP
    (`/docs/agents`, named so in the menu and as its heading; the third since its pages came
    back into view, 2026-12-24),
    then, `xl` after them ("more gap between search and last menu item"), the search, and `m` after
    it the repository's link (`docs/components/SiteNav.tsx`; `SITE_NAV` in
    `docs/lib/site-nav.ts`, whose test holds each link to a page). They are in Nextra's
    logo slot, the navbar's first, so the keyboard meets them in the order they are seen
    (WCAG 2.4.3). Each is the muted gray (`--gray-11`), and the text's color pointed at,
    focused, or where its section is shown (`aria-current`: `page` on its page, `true` on
    one under it), which is semibold too, as the menu's current page is (1.4.1; Mat,
    2026-12-13: "Keep semibold"), each as wide as its words are semibold, so nothing in
    the row moves as the page changes, and 24px tall at the least (2.5.8). One line, in
    the wordmark's stroke's gradient, the accent from 30% to all of it, 2px, lies under
    the current link's words (Mat, 2026-12-13: "make overlay a gradient like the line that
    goes under logo", then "just do an underline instead of a rectangle box bg. keep the
    live motion.", in place of a fill of that gradient and, before it, Clover's light
    gray, earlier that day), and moves to the link pointed at, or focused by the keyboard,
    and back as it is let go, and from link to link as the page shown moves from one
    section to another ("if hover occus, the active underline should move. the unhovered
    one should be styled like the one that moves. essentially, there should only be one
    underline and it can move."). It worms ("it should move between the items as if it is
    alive and worming its way across"): its end toward the next link goes first and the
    other follows 100ms on, each in 240ms on the easing of the toggle of work types on
    Northwestern's Digital Collections, `cubic-bezier(0.3, 1, 0.3, 1)` (Mat, 2026-12-13:
    "make the menu up top work like this toggle on northwestern dc", then "the toggle in
    header should still match clover's asthetics. the functionality for the toggle slide
    between should be what you emulate"), so it stretches across, thinning to half, then
    gathers under the link. Where no link is current, it shows at once under the one
    pointed at and fades as the pointer leaves the links; it moves at once where motion is
    reduced. Its faded start is under 3:1 against the navbar in every accent, and all of
    it in Northwestern purple, Texas A&M maroon and Tulane green on a dark page, so the
    weight is what says which page is shown (1.4.11); where colors are forced, the current
    link's line is a border. At rest it is the current link's `::after`, there as the page
    first paints; moving, it is the list's `::before`, placed by custom properties
    `SiteNav` writes, never React's state, which hands it back as it settles there. Under
    48rem they give way to the phone's menu, which holds every page.
    The search waits, tucked, as Clover's small Search button, round, with Clover's glyph
    (`FieldPill`'s `size="small"`: `max(24px, var(--clover-space-l))`, about 26px; "this
    should be ~26px like search button in search compoent"), in the controls' black and
    white glyph, as the sidebar's Collapse button is ("should be black"), light on a dark
    page, where black would vanish, the accent under the pointer, beside the repository's
    link ("place search by github icon"), whose mark is as large ("make this the size of
    a search button in search component") and takes the accent as the search does, under
    the pointer ("make bg here go accent", "on hover") or focused by the keyboard, Clover's
    white glyph set behind its cat. Focused, by a press or the keyboard, it opens
    at once into Clover's field pill, 16rem wide, the button at its end, over the links
    beside it; it tucks away as focus leaves, and once a result is
    chosen (`SiteEffects.tsx`: a pointer's choice hands focus back to the field a frame
    on, which is let go, as a choice by the keyboard leaves it). The phone's menu keeps
    Nextra's own field. The docs' folder shows its pages in its place
    (`display: "children"`, `content/_meta.ts`; "documentation is not a header here. we
    should just immediately be in the next level"), so the phone's menu opens on them, as
    the sidebar does, and Nextra makes no Documentation link; its `title` and `theme`
    still reach every page.
  - The docs' code switch, React or Web components (Mat, 2026-10-21; React by default;
    `docs/components/CodeSwitch.tsx`), is under the description of every Clover 4 docs
    page with code in both flavors (Mat, 2026-12-13: "this would be for inner docs pages
    or sections where react/wc toggle actually adjusts content examples", "let's move this
    out of header for now", then "maybe move it down by the templare toggle. under the
    description. can we do this commonly elsewhere?"; the navbar's from 2026-10-21, then,
    briefly that day, the line under it). The loader that gives each fence its twin puts
    it after the page's `docs-lede` (`withCodeSwitch` in `docs/lib/code-flavors.mjs`, as
    `<PageCodeSwitch />`, `mdx-components.tsx`), so a page gets it from its description; a
    page with none (the unlisted Progress) has none, nor one whose front matter says
    `codeSwitch: false` (Authorization, Spacing and Variables, which hold no code in
    either flavor), nor 3.x's pages, which the loader never reads, their code React's
    alone. `scripts/build-agent-docs.mjs` leaves it out of the Markdown and fails the
    build for a page that shows it with nothing in either flavor, or has code in both
    and no switch, saying which. The homepage has none: its editor and Lightweight's
    figures follow the choice made on a docs page, or `?code=`. It sits `xl` under the
    description and `l` over what follows, as an example's switch sits over its card;
    where one follows it (the Viewer page's template), the two share a line while it holds
    them, the code switch first, as the keyboard meets them (WCAG 2.4.3), their frames'
    feet on one line, and under 30rem one under the other, each across the column. It is
    a pair of native radios, one tab stop, named "Code examples", drawn as the examples'
    switches are, at their size (`ExampleSwitch.tsx`; Mat, 2026-11-01: small semibold
    text, muted until chosen, corners `--radius-2`, never pills), in their frame (Mat,
    2026-12-02: "make reac/web component toggle look like this"; no frame from 2026-11-01
    until then), but with no legend over it (Mat, 2026-12-02, of the navbar's: "make it
    smaller remove key label"; its name for assistive technology alone), its hairline the
    line under the header ("border should be same border underheader"), the chosen one in
    the Viewer's controls' dark fill (light on a dark page), never the accent at rest (it
    drew the eye from the page), the accent under the pointer or focused. The choice is
    the reader's (`docs/lib/code-flavor.ts`): stored, in step across tabs, and set on the
    root as `data-code` before the page paints (`code-flavor-script.ts`, in the root
    layout's head), so CSS shows an example's code in the chosen flavor
    (`data-code-flavor`, `layout.css`) with no flash and no re-render; both flavors stay
    in the HTML, for agents and pages read without scripts. Get started's install choice
    sets it too (`InstallGuide.tsx`). Its whole name has room at every width, a 320px
    phone's too (1.4.10); in the header, a phone showed "React | Web", the rest of the
    name still read (2.5.3), and under 360px the repository's icon gave way.
  - Every radio on the site, a switch's, a card's or a picker's, takes its arrow keys from
    Clover: `chooseByArrow` (`packages/clover/src/ui/radioKeys.ts`; 2026-12-22) as its
    `onKeyDown`, after anything of the site's own that a key does. Left to the browser,
    the keys lose the focus ring in Safari (WCAG 2.4.7; `packages/clover/AGENTS.md`,
    "Radios that choose"). `docs/lib/radio-keys.test.ts` fails on one that does not.
  - Menus, calls to action, headings, titles, tabs and labels are in sentence case, on
    the site as in Clover (`packages/clover/DESIGN.md` §8; Mat, 2026-10-22): "Get
    started", "Composing layouts", "API reference", "Viewer documentation", "On this page"
    (Nextra's table of contents, `toc` in `app/layout.tsx`). Proper names keep their
    capitals: Clover's components and templates where the words name them ("In the
    Viewer"), IIIF, its resource types and specifications (Content Search), the IIIF
    Cookbook, React, people, places and institutions. Words from elsewhere stay as
    written: a resource's label, a Cookbook recipe's title, the Digital Collections
    mock's copy of that site. No style sets a heading, menu item or call to action in
    capitals; the stories' one-word mono labels (`.storyLabel`) are type, not headings,
    AI + MCP's too (Mat, 2026-12-19: "CAPS this"), where a label is its heading's first
    words and its capitals are its style's alone, so the heading reads as it is written.
    The 3.x pages keep the earlier version's own headings; their menu follows the rule.
  - Every Clover 4 page holds its examples in both flavors (2026-10-22). Each `jsx or `tsx
    fence gets its "Web components" twin as the page compiles
    (`docs/lib/code-flavors.mjs`, run by `docs/lib/mdx-code-flavors-loader.cjs`, a loader
    before Nextra's in `next.config.mjs`, as Turbopack takes no plugin functions):
    `jsx-to-html.mjs` turns the JSX into the elements' HTML through their specs, `{url}`
    the frame's resource (`example-urls.mjs`) or else the Cookbook's book, and the two are
    boxed `data-code-flavor`, which `layout.css` shows by the reader's choice. A fence HTML
    cannot say (hooks, state, functions) gets its twin written by hand, `html twin right
after it, or stays React's, shown in both; `jsx react shows to React's readers alone
    (a stylesheet's import). Write a new example so it turns, or give it its twin. Words
    in prose that only look like a prop (an attribute's values, `timeline`, `scene`) go in
    `<span data-code-flavor="both">`, which the turning skips and both flavors show (Mat,
    2026-10-23: values bare, never quoted). So do a key of the keyboard (`Tab` read
    `<clover-tab>` until 2026-12-23) and an object's keys (`canvasId`, 3.x's `options`), and
    a table that gives both flavors' names already goes in a `<div data-code-flavor="both">`.
    IIIF's own properties that are props too (`navPlace`, `viewingDirection`) are never
    turned where bare (`IIIF_PROPERTIES`, `docs/lib/inline-names.mjs`): where one means the
    prop, write both flavors' spans by hand. `docs/lib/example-pages.test.ts` compiles every
    Clover 4 page, and fails on a `Tab` turned outside a Panel's words, a table's row that
    names one event twice, and a view's element whose height is on a box around it. After
    changing those helpers, restart `npm run dev`: Node keeps the modules the loader
    first loaded. A page compiled between the change and the restart keeps what the old ones
    made (Turbopack caches it against the new files): clear `.next/dev` as you restart. A component's "API reference" wraps its React tables in
    `<ApiReference elements="clover-…">` (`docs/components/Clover4/ApiReference.tsx`),
    which draws its elements' tables from their specs, with the page's own Markdown
    components, in the other flavor. A long reference is split into sections, a `###`
    heading and a table each (Canvas's: Resource and accessibility, View and rendering,
    Controls, Annotations, Recordings; Mat, 2026-11-01: "make sure we have headings for
    hierarchy"), with `sections` on its one element's `ApiReference`, which splits that
    element's table the same way, under `####` headings, each row where the React prop
    it stands for is listed; a row whose prop no section lists fails the build, so a new
    prop gets a row in a section. `OptionsExample` shows its chosen value's code by
    CSS (`data-shown`), so the Markdown keeps every value's. `?code=web-components` (or
    `react`) on an address chooses the flavor before the page paints, never stored; the
    homepage's editor writes HTML in that flavor (its lines as many, its values as live);
    the Markdown labels each flavor ("React", "Web components") and keeps each fence's
    language (`mdx-components.tsx`'s `code`), as `llms.txt` says; and the elements'
    manifest is published at `/custom-elements.json` (`app/custom-elements.json/route.ts`,
    from the package's build).
  - Titles and share cards are `pageMetadata` (`docs/lib/site.ts`), the root layout's
    `metadata` and each page's `generateMetadata` (`app/[[...mdxPath]]/page.tsx`): the
    homepage's title is "Clover IIIF – An open IIIF viewer for research and discovery";
    the site's name, which a search result shows over the title, is its publisher's,
    "Northwestern University Libraries", "Clover IIIF" its `alternateName` (the `WebSite`
    data and `og:site_name`, `siteName`; Mat, 2026-11-01: Google had fallen back to the
    parent domain's "Northwestern University"), every title keeping "Clover IIIF"; and the site's
    description says what Clover is, plainly, in Get started's words, in React or as web
    components (Mat, 2026-10-21: so an agent or a search result can tell; plural since
    2026-10-22, when every part became one, never "a web component"; every description of
    Clover, the READMEs' and the packages' too, names both, and only what each does
    today). The hero's headline and line are written once (`homeHeadline`, `homeTagline`
    in `site.ts`), for the hero and the footer, and carried wherever the brand speaks
    (Mat, 2026-10-22): the homepage's description and share text open with the line, then
    say what Clover is, as plainly (`homeDescription`; Mat, 2026-11-08: "Clover is an
    accessible, lightweight viewer and design system in React or as web components.", in
    the words of the repository's About, "Accessible, lightweight IIIF viewer and design
    system in React or as web components. Use a template or compose your own."); its structured data gives them as
    `headline` and `alternativeHeadline`; `llms.txt` (and so `llms-full.txt`) and the
    README carry both. A page takes its `title` (front matter, else its first `h1`,
    Nextra's rule) and its `description`. A page whose menu name alone is too short to
    tell in a tab or a search result takes a fuller `title` ("Default template", "Colors
    and contrast", "CSS classes", "Upgrading from 3.x"), while its menu name (`_meta.ts`)
    and its heading stay short (Mat, 2026-11-08). Every primitive's page is titled so,
    "Label component", "Homepage component" (Mat, 2026-12-10: "do the same for the other
    primitives", then "call it Homepage component"), as Google took "Homepage – Clover
    IIIF" for a home page, titled its sitelink "Clover-homepage" from the element's name and
    gave it the footer's words; a new primitive's page takes one too. The footer's words are
    `data-nosnippet` for the same reason (`SiteFooter.tsx`): every page repeats them. Give
    every page a `description`: agents read it
    in `llms.txt`, the parts' list and the Markdown, and a search result shows it under the
    title, so it is the page's own and at most 155 characters, a component's or a
    template's saying what it is and then its use case ("… Use it for exhibits and
    Collection landing pages."; Mat, 2026-12-02), a 3.x page's with what it
    documents added (Mat, 2026-10-30: `DESCRIPTION_MOST`, held by `docs/lib/site.test.ts`;
    the site's and the homepage's too, so "Accessible, composable and light." is said by
    `aboutClover` alone). Each page's structured data names its publisher and gives its
    breadcrumbs, the site, the menu's folders around it (`trailOf`, `docs/lib/agents.ts`)
    and the page, which a desktop search result shows in place of its address; no page
    draws them. Every page's card picture is a 1200 ×
    630 band of the White catalog's cover, cut by Northwestern's IIIF Image server and
    linked from there, never copied into `public/` (Mat, 2026-10-16: the record's
    attribution does not permit further distribution of its images).
  - Under the navbar on the homepage alone (Mat, 2026-10-22: not on interior pages, whose
    footer says it), a small acknowledgment in the corner, on the page's
    ground with no band or edge of its own (Mat, 2026-10-20; a gray band and hairline
    were tried and taken off, 2026-10-25), at Clover's smallest step (`--clover-text-xs`,
    2026-10-25), muted (`--gray-11`, 2026-10-21; its link too, underlined, 2026-10-25),
    says Clover is a project of
    Northwestern University Libraries, linking the Libraries'
    site (`docs/components/Subheader.tsx`, by `usePathname`, so the static export holds
    it in the homepage's HTML only; styled in `docs/styles/layout.css`). It is
    aligned to the end of the navbar's content, and centered under 48rem (Mat, 2026-10-25),
    over the centered hero. It is not held (Mat, 2026-10-16):
    the root layout's `navbar` renders it after Nextra's `Navbar`, outside the navbar's
    sticky box, so it scrolls away with the page.
  - On the homepage the navbar's content, and that line, line up with the sections'
    1300px (and the shell's padding) at every width (`Home.module.css`); docs pages keep
    Nextra's 90rem, which lines up with their sidebar. Nextra 4 has no `raw` layout: the
    homepage and the `/test/` pages are `full` with the sidebar and the rest turned off
    (`_meta.ts`), and their CSS modules undo the full layout's 90rem and its article's
    padding around them alone (`:has()`), so they span the window as they did.
  - The homepage renders on the server, so a component it imports statically must not
    import `@iiif/helpers` (through `docs/lib/iiif-content`, say). It is an ESM external
    there, which makes the importing module async, and the homepage's import of it is
    then undefined ("Element type is invalid").
  - A page has one `main`, Nextra's: the homepage's shell and the test mocks' pages are
    `div`s inside it.
  - The live examples' sample material is not what the site is about (Mat, 2026-10-25:
    "the important content retrieved from the page is the documentation for the Clover
    app and its marketing material -- NOT THE the rich material being using for
    examples"), but it stays there for everyone, said to be an example ("make sure that
    the examples are accessible, but that they are accurately described as examples. we
    want these examples to remain helpful for agents aiding users"). Every live example's
    demo, never its code, spreads `example()` (`docs/lib/example.ts`): `data-example`,
    `data-nosnippet` (out of search engines' snippets; Google reads it on a `div`, `span`
    or `section`), `data-pagefind-ignore="all"` (out of the docs' search), and, given a
    name, a group so named ("Example"), which a screen reader and an agent reading the
    accessibility tree meet; unnamed where the demo has a name of its own (the held
    "Example Viewer", the 3.x "Example items"), is a control (the select), or sits in a
    named example already (a demo inside `<Example>`, whose frame marks it; never two).
    Where: the docs' example frames (`ViewerDocs.tsx`'s `preview`, `LiveCode.tsx`,
    `ComposeExample.tsx`, `StartExample.tsx`) and an agent's preview in one
    (`AgentPreview.tsx`), `LanguagesDemo`, the 3.x wrappers (`DynamicImports/*`,
    `GermanViewer`, the Cookbook panel, `FeaturedGrid`), the test mocks ("Example page"),
    and on the homepage the playground's Viewer, its select, the held viewer's faces and
    each tile's live part (its head, the part's name and docs link, unmarked). A new live
    example takes it. The agents' Markdown quotes a marked demo under **Example**, saying
    it shows sample IIIF data (`scripts/build-agent-docs.mjs`), and `llms.txt` says the
    same and that the examples are worth using to show a reader how Clover behaves. The
    select renders its options only while open, so no page's HTML holds the samples'
    names. Every page is `noimageindex` (its pictures are the samples'; the site's marks
    are inline), the unlisted and the test mocks `noindex` too (`pageMetadata`'s
    `indexed`), and the share card's alt says it is a sample image from the examples.
    `robots.txt` cannot help on `clover.iiif.library.northwestern.edu` (read only at a host's root);
    on a domain of its own, disallow `/mocks/` and `/test/`. The Mocks page stays as it
    is: its tables are the mocks' addresses and queries, documentation a developer needs.
  - What agents and crawlers read (Mat, 2026-10-21) is built with the site, from what it
    already holds (`docs/lib/agents.ts`: the docs' menu, each page's front matter, and
    `figures.ts`), and, the site being a static export, each is a file:
    `llms.txt` (`app/llms.txt/route.ts`; what Clover is, at a glance with its figures,
    then what it handles (`handlesGuide`, 2026-12-06: the formats it shows, what it has
    for research and the rest, each with its parts, a part linked to its Markdown where it
    is first named, then each IIIF property with its primitive, as the first agent tool
    answers given nothing), how to use the Viewer (`viewerGuide`: each template with what
    it lays out, what it is for and what it loads, and its code), then how to compose a
    layout (`composeGuide`, 2026-11-22: the rules of
    `docs/lib/compose/rules.ts`, read from the catalog where it says them, and a layout's
    code in both flavors, written by `clover_compose_layout`'s own writer, the build
    failing, saying why, if the layout no longer holds; where what only code gives a part
    is documented, Helpers' events and hooks and Customizing; and resources compared, each
    in a Root of its own, side by side), then the docs as their menu lists
    them, each linked to its Markdown, 3.x under "Optional"), `sitemap.xml` (`app/sitemap.ts`, every page but the unlisted and
    `/test/`, with its file's last commit's time, from Git, `docs/lib/last-changed.ts`, as
    the pages' `dateModified` is: Nextra's own `timestamp` was not always the file's, and
    the deploy fetches the whole history for it) and `robots.txt` (`app/robots.ts`; a crawler reads
    one only at a host's root, which the site now has, so it counts). After
    Pagefind, `scripts/build-agent-docs.mjs` writes each of the sitemap's pages as
    Markdown beside its HTML (`/docs/items.md`, converted from the built page, its
    examples' code and tables included, each fence with its language, from its block's
    `data-lang`, and each link's words without the space Nextra's arrow left, front
    matter giving its title, description, address, version and the docs' index,
    `llms.txt`) and `llms-full.txt` (`llms.txt`'s head, every section of it that says
    something, then Clover 4's pages as its menu lists them, each once, in its order:
    `docs/lib/llms-full.mjs`, 2026-12-06, where a section is a list of pages only when
    every line under its title is a link, so one that links pages as it goes, as "What
    Clover handles" and "Use the Viewer" do, is head, and its links add no page),
    and fails the build if `llms.txt` links to a page it could not write, an anchor
    aside, or if a page gives an address as plain text, which the converter escapes
    (`https\://…`), so an agent would copy the backslash with it: an address in a page's
    words is a link or `code` (2026-12-21). So an agent can
    browse them as it began, in Markdown (2026-11-22: "docs that are easy for agents to
    browse and utilize … a huge priority"), a link to a docs page goes to its Markdown
    (`llms.txt` for the homepage), its anchor kept, but a link with a query (a demo); a
    link card (`Related.tsx`) is its title linked, then its note; a table is unpadded,
    its columns' padding having been a third of `llms-full.txt`; and an editor's language
    over its code (`data-code-lang`) is left to the fence. Search engines are told how to
    treat these copies as CloudFront answers (`terraform/response-headers.js`,
    2026-11-22): a page's Markdown names its HTML page as canonical, in a `Link` header,
    so what links to it counts for the page; `llms.txt` and `llms-full.txt`, which no page
    mirrors, are `noindex`, as is every other text file but `robots.txt` (2026-12-10: the
    data Next's export writes beside each page, `/index.txt`, `/docs/timeline.txt`, which a
    search engine could list as a copy of the page, and the mocks' text). Neither keeps an
    agent out. Each page's
    head links its Markdown (`alternate`, `text/markdown`; the homepage's is `llms.txt`).
    The homepage's structured data is Clover itself (`homeData`: the site, its publisher,
    and the software, its features its parts' descriptions, its version the package's and
    its npm page `sameAs` and `installUrl`), each page's an article with the share card's
    picture and the publisher as author too, and its HTML lists the
    parts (`PartsIndex.tsx`, drawn on the server into the parts' placeholder, out of
    sight and out of search) until the live parts take its place, for a reader without
    the page's scripts. Agent-facing words say what Clover does as released
    (`npm install @nulib/clover`; Mat, 2026-10-21: "assume my product will be live").
  - The package carries a guide for coding agents too (Mat, 2026-12-06: "Include an agent
    guide in @nulib/clover"), for an agent in a project that has Clover installed, with
    no browser and no network: `llms.txt` beside its `package.json`
    (`node_modules/@nulib/clover/llms.txt`), `packageGuide` in `docs/lib/agents.ts`. It is
    the site's `llms.txt`'s first sections, from one writer for both (`agentGuides`), so
    the two never disagree: Clover at a glance, what it handles, the Viewer and
    composing, for the version being built; then that version's own API by its paths in
    the package, each entry point's types, the Custom Elements Manifest and the
    stylesheets (read from `exports`, so a new one is named with no more); then the docs'
    own pages, each by its menu name and its page's description, as `llms.txt` lists it
    (`guidePages`: the menu's, but the components', which the guide links where it names
    their parts, the hidden, those out of search and 3.x's), and the tag that holds the docs as they were for
    that version. It names none of the browser's tools. The package's build
    writes it last (`build:guide`, `scripts/build-package-guide.mjs`, after
    `build/sizes.mjs`, so its sizes are that build's), loading the docs' modules through
    Vite as Vitest does, with no dependency added; the package's source (`src/`) still
    imports nothing of the docs. It is never kept in Git (`.gitignore`), `clean` removes it, and
    `files` and `exports` name it (`@nulib/clover/llms.txt`). Held by
    `docs/lib/agents.test.ts` (its sections, the same as `llms.txt`'s, no tool named,
    every part named and linked, every export named or left out on purpose, every page it
    links one the docs have) and by `packages/clover/build/guide.test.mjs` (written by
    the build, for its version, every file it names in the build). The package's README
    says how a project points its agent at it, a line in its `AGENTS.md` or `CLAUDE.md`,
    as AI + MCP does.
  - The guide is kept up as the docs, the agent tools and the site's descriptions are
    (Mat, 2026-12-06: "the guide should be maintained like docs and webmcp and seo. it is
    important to update/refine as features as are added or things shift."), in the change
    that adds the feature or shifts the thing, never after. Most of it follows by itself:
    a part, a template, a format or a feature added as "Built to grow" says ("Agent tools
    (WebMCP)") is in `llms.txt` and the guide alike, a page added to the menu, renamed or
    described anew is listed so, and an entry point or stylesheet added to `exports` is
    named. `agents.test.ts` says what to add where it cannot tell: a part the guide never
    names (its capability), an export it neither names nor leaves out on purpose
    (`LEFT_OUT`, in the test), and a page of the menu with no description, which the
    guide's writer refuses, there and in the package's build. What is written by hand is
    revised with what it describes: `glance()` when how Clover is used, installed, styled
    or loaded changes; the guide's opening and its "In this package" when what the
    package gives an agent to read does; the line that points an agent at it, in the
    package's README and on AI + MCP, when its path does. After a change to
    what it says, build it (`npm run build:guide -w @nulib/clover`) and read
    `packages/clover/llms.txt` through, as a page is read after its words change.
  - Agents' helpers (WebMCP; Mat, 2026-10-25 and 2026-10-26): four tools every docs page
    offers an agent in the reader's browser, about Clover and never the examples' sample
    material, one of them drawing a preview in the page's first example frame. Readers meet
    them on Build, under AI + MCP (`content/docs/agents/build.mdx`), under In your browser,
    and as a card of AI + MCP's close, written for a
    reader with an AI agent in the browser, never as notes on the tools (Mat, 2026-10-26:
    "it reads like notes to a developer"), each by its title (Mat, 2026-12-18: "name the
    tools but make it human named like the original plan."). What they may do and read, their engine and how
    they grow are under "Agent tools (WebMCP)" below.
  - `/test/…` (`content/test/`) holds unlisted mocks of host pages, for trying Clover 4
    where it is meant to live: raw layout, no docs navbar or footer, out of search.
    `/test/dc-item` is a Digital Collections item page (`docs/components/DcItemMock/`),
    filled from the DC API, with the Viewer and `Items` where the site has 3.x's Viewer and
    Slider; `?id=<work id>` opens another work, and a row's works open in the mock.
    `/test/split` (2026-12-04) shows every layout of a Split the package's end-to-end
    suite holds to its rules (`packages/clover/e2e/split-layouts.ts`, 21 of them: panes
    at the end, the start and both, floating where they do not fit, always, never or
    under a width, with no Body, hidden by the page, right to left, one Split in
    another), live, for trying by hand (`docs/components/SplitLayouts/`): each in a box
    as wide as the switch over them says (320, 600 or 1024px, or as its corner is
    dragged), since a Split goes by its own width, never the window's, and under each
    how it should lie there. With React each is the suite's own scene
    (`packages/clover/e2e/SplitScene.tsx`) over the docs' Clover; as web components each
    is a page of its own in a frame (`app/examples/split/[page]`, written by the suite's
    `splitHtml`, its elements the package's build's, so a change to the elements shows
    there after `npm run build`). The docs import those two modules from the package's
    `e2e/`, plain data and a scene, so the page and the suite never drift apart.
    `/test/fit` (2026-12-12) shows the fitter's worked questions
    (`docs/lib/compose/fit-questions.ts`, "Agent tools (WebMCP)"), each fitted as the
    page loads, over the docs' mocks and the site's own files (`/annotations/…`), an
    AnnotationCollection with its first page, by the engine a server fits with, and
    drawn as an agent's preview is (`docs/components/Clover4/DrawnLayout.tsx`), in a box
    as wide as its switch says (360, 640 or 960px, a conversation's frame) or as its
    corner is dragged, with what the frame gives a layout: its room, and heights by its
    width (`docs/components/FitQuestions/`). Mat judges each layout there before its
    rule is kept (the plan's fourth phase).
    `/test/annotation-numbers` (2026-12-10) shows the annotations' numbers over a page of
    each kind that tries them (`docs/components/AnnotationNumbers/`): rectangles, one in
    another, lines of text, a point, a shape, a map's sheet, a spread and a page of 62
    lines, with switches for the numbers, their size and their gap.
- The package builds to `packages/clover/dist/`; the site's static assets are in `public/`.
- Tests are colocated near code as `*.test.ts|tsx`: the package's, and the docs' own
  helpers in `docs/lib/` (the root `vitest.config.mjs`), run together through
  `vitest.workspace.mjs`, with the package's again on React 18
  (`packages/clover/vitest.react18.config.mjs`, its React installed in
  `packages/clover/e2e/react18`; the root's React is 19, the docs'), the web
  components' under Preact, as they ship (`packages/clover/vitest.preact.config.mjs`),
  and Clover for MCP servers' (`packages/clover/mcp/vitest.config.mjs`).
  CI also builds the package and runs `npm run test:build`, the build's own checks and
  budgets, Clover for MCP servers' among them, and in a job of its own `npm run check:first-view -w @nulib/clover`, the sizes
  the site states held to what Chrome fetches (2026-12-06; `packages/clover/AGENTS.md`,
  "Build and test"): both are jobs of the Tests workflow, so a release and the docs'
  deploy wait for each.
  The end-to-end suites run locally only (`npm run e2e`): the package's
  (`packages/clover/e2e/`), then Clover for MCP servers' (`packages/clover/mcp/e2e/`,
  `npm run e2e:mcp -w @nulib/clover`, its viewer app in a host's frame, and what its
  server shows there, which builds that entry first; `npm run e2e:mcp:hosted`, the same
  with the server as the service for everyone, alone), then the docs
  site's (`e2e/` at the root, `npm run e2e:docs`, Chromium over `npm run dev`, a running
  one reused), which checks the agent tools with a stand-in `document.modelContext`.
  Against a build instead: `npm run build:docs` (in a copy of the tree while
  `npm run dev` runs), `node e2e/serve.mjs` (`out/` as Pages serves it, its base path
  taken off), then `DOCS_URL=http://localhost:4400 npm run e2e:docs`.

## Nextra 4

- Pages are server components. An MDX page cannot hand a function to a component (an
  `onClick`, a callback, an `adapt`): move it into a `"use client"` module, as
  `docs/components/ContentState/`, `Examples/HomepageButton.tsx` and
  `Canvas/adapters.ts` do. A docs component that uses hooks, `next/dynamic` or the DOM
  starts with `"use client"`. `next/router` is gone: `useRouter` from `docs/lib/router.ts`
  gives the old `query` (read once the page hydrates, `isReady`), `pathname`, `basePath`
  and `push` / `replace` (`shallow` moves through the history API).
- One route serves every MDX page (`app/[[...mdxPath]]/page.tsx`), so in a build a client
  component one page imports loads on every docs page (2026-12-12: the colors page's
  contrast guide loads on the Rights page). A page's component that imports much, or
  imports what must load later (the agent tools' engine, `docs/lib/compose/`), is
  loaded where it is used: a `"use client"` module that gives it through `next/dynamic`
  (`docs/components/FitQuestions/LoadFitQuestions.tsx`, `DynamicImports/`).
- Front matter is compiled to `export const metadata`: an MDX page never exports another
  `metadata`.
- A folder's own page is its `index.mdx` with `asIndexPage: true` in its front matter, so
  the folder in the sidebar is that page's link. Sidebar titles come from `_meta.ts`
  first, then front matter. The Mocks page is never in the sidebar
  (`content/docs/_meta.ts`): it stays at `/docs/mocks`, linked from the pages whose
  examples use a mock.
- Tabs are `<Tabs.Tab>` (no `Tab` export). Nextra gives each tab a hidden heading named by
  its place among `<Tabs>`' children, so nothing else sits between tabs: a
  `{/* prettier-ignore */}` goes before `<Tabs>`, which Prettier then leaves whole.
  Every panel stays mounted; a tab holding a live demo is `<Tabs.Tab unmount>`, so the
  demo loads when its tab opens.
- Nextra's stylesheet is in cascade layers (Tailwind 4's `theme`, `base`, `components`,
  `utilities`), so the site's unlayered CSS outranks it without `!important`, and
  Clover's `@layer clover`, declared after, outranks it too. Its utilities are
  `x:`-prefixed classes; match them whole, `[class~="x:text-primary-600"]`. A layered
  `!important` beats any unlayered rule: meet it through the custom property it reads.
  Re-check `docs/styles/layout.css`'s fixes (focus ring, hidden sidebar and phone-menu
  links, link colors, the solid navbar, where a link on its own page stops) after a Nextra
  upgrade.
- The ground is the site's `--gray-1` (`Head`'s `backgroundColor`, `app/layout.tsx`), not
  Nextra's #fafafa. Code blocks use Shiki's `github-light-default` and
  `github-dark-default` (`next.config.mjs`), whose colors hold 4.5:1; Nextra's own do
  not.
- Markdown tables render through `ScrollTable` (`mdx-components.tsx`): a box that, while
  the table is wider than the page, is a focusable region named for its section (WCAG
  2.1.1). Nextra's code blocks are focusable themselves.
- Search is Pagefind: `postbuild:docs` indexes the built HTML (`.next/server/app`) into
  `out/_pagefind`, then writes the pages' Markdown (`scripts/build-agent-docs.mjs`). In
  `npm run dev` search answers only after a build, and the Markdown is not there; `llms.txt`,
  the sitemap and `robots.txt` are. Front matter `searchable: false` keeps a page out of
  search, the sitemap and the Markdown, and so out of `llms.txt` and the package's guide,
  even where the menu shows it (`docs/lib/agents.ts`). A 3.x page is out of search alone: the page
  route hands Nextra's wrapper `searchable: false` for it, so its `main` is no Pagefind
  body, and Pagefind indexes only pages that have one; the Markdown builder finds any
  page's `main`.
- Nextra 4.6.1 needs Zod 4.3 (4.4 and later reject its Layout's props, "expected
  nonoptional … at children"): `overrides` in `package.json` hold Nextra's own Zod at
  4.3.6. Drop them with a Nextra release past 4.6.1.
- Nextra's "Copy page" menu is off (`copyPageButton={false}`) until it has been checked
  against WCAG 2.2 AA.

## Build, Test, and Development Commands

- `npm run dev`: start the docs site locally at `http://localhost:3000`.
- `npm run build`: build `@nulib/clover` (Vite-based, writes to `packages/clover/dist/`),
  Clover for MCP servers among it, built over the package's web components
  (`dist/mcp/`, `build:mcp`). The docs' build and the first-view job run the same,
  `npm run build -w @nulib/clover`.
- `npm run build:docs`: build the Next.js docs site. Not while `npm run dev` is running:
  both write to `.next/`, and the build leaves the dev server failing with "Cannot find
  module './NNNN.js'". Stop the dev server first, or after a build clear `.next/` and
  restart it.
- `npm run test`: run unit tests (Vitest/JSDOM), watching. `npm run test:ci` runs them
  once, as CI does.
- `npm run coverage`: run tests with coverage reports (text/json/html).
- `npm run lint`: Prettier check + ESLint 9 (`eslint.config.mjs`, a flat config; Next 16
  has no `next lint`). It lints the package's source, `app/` and `docs/lib/`, as
  `next lint` did, and all of `packages/clover/mcp`. The React Compiler rules of
  eslint-plugin-react-hooks 7 are off (99 hits in code that passed before); turn them on
  deliberately.
- `npm run typecheck`: TypeScript project checks.

## Keep the checks clean

The checks run clean: no errors and no warnings (Mat, 2026-11-23: "make a rule to keep
this clean going forward and resolve as they occur").

- The checks are `npm run lint`, `npm run typecheck`, `npm run test:ci`, `npm run build`,
  `npm run test:build` and `npm run build:docs` (in a copy of the tree while
  `npm run dev` runs). Clean means ESLint reports nothing (`npm run lint` fails on a
  warning, `--max-warnings 0`), and the tests print nothing to stderr: no `act(...)`
  warning, no React warning, no jsdom error, no stray `console` output. A build prints no
  warning of its own (a budget, a chunk, Next's or Vite's).
- A warning a change brings is fixed in that change. One already there is fixed when it
  is found, as part of the work at hand, never left for later. Where the fix is outside
  what was asked (the package's source, when only the docs were to change), say so and
  fix it with Mat's go-ahead.
- Fix the cause, never hide it. A test that warns about `act(...)` waits for what it
  sets off (`findBy…`, `waitFor`, `act`); an unused `eslint-disable` comes out. Turn a
  rule off, or filter a message, only where it doesn't fit the code, with the reason
  beside it.

## Coding Style & Naming Conventions

- Language: TypeScript + React (Next for docs; Preact for the web components' build,
  `packages/clover/build/web-components.config.mjs`: ES modules with a classic-script
  loader).
- Formatting: Prettier (semicolons enabled). Use `npm run prettier:fix` to format.
- Linting: ESLint with `next/core-web-vitals` and `@typescript-eslint` rules.
- Naming: React components in PascalCase, files `*.tsx`; utilities in camelCase `*.ts`.
- Vocabulary (Mat, 2026-10-23: "normalize our language around our defined components"):
  name a thing by the component that draws it, in docs, comments, code and class names
  alike. The box a view is drawn in is the Body, never "stage"; what comes and goes over
  it (the control cluster, the transport, the scrim) are the controls, plural, never
  "chrome", which is the browser's word alone; the playground's box is the Viewer, and
  Document's scrolling pages are its column. A template's `-body` class sits on its
  `Clover.Body` alone (`-panes` on its `Split`). Where `body` would meet a IIIF
  annotation's body, take a fuller name (`bodyBox`, `figure`).
- The docs never call the person on a page "the reader" (Mat, 2026-11-01: "this reads
  oddly"): they say how Clover works, the current Canvas, view or entry, the defined
  language (the Root's `language`, else the browser's, then the interface's, then the
  page's; i18n's
  Languages), the browser's or the system's settings, or what is pressed or chosen; "user"
  only where a person must act (an agent's tools speak of "the user"). "Screen reader"
  stays, and the 3.x pages keep their own words.
- Docs prose says what a thing does, in whole sentences (Mat, 2026-11-12: "these do not
  appear to be concise or conversational and still use generic language"): a component
  page's lede opens on its verb ("Renders the search responses for a IIIF Content Search
  service, which searches the text of a Manifest, and provides a list of results that walks
  the user through its Canvases."), never a colon and a list of nouns ("IIIF Content
  Search of the Manifest: a field, then the hits by Canvas…"). A heading says what it
  means ("Open a Content Search response to a specific result", never "Open on one hit"),
  and so does a name in an example's code (`targetSpecificResult`, never `tenth`). A
  search's matches are "results", as the interface says, never "hits". Search's page
  (`content/docs/search.mdx`) is written so; the other component pages keep their earlier
  wording until Mat asks for the same.
- No page, README, pull request or commit says "ship" of software (Mat, 2026-12-02: "do
  not use th word ship unless you a referring to a floating vessel"): Clover includes a
  language, has a string, comes with a template; a release publishes a change; a browser
  loads a size. The 3.x pages and the changelog's past entries keep their own words.
- Paths: TS path aliases enabled via `vite-tsconfig-paths`.

## Testing Guidelines

- Framework: Vitest with JSDOM and Testing Library (`packages/clover/src/setupTests.ts`).
- Include tests alongside code: `ComponentName.test.tsx`, `util.test.ts`.
- Coverage: v8 provider; reporters text/json/html. Run `npm run coverage`.
- Prefer user-centric tests; avoid brittle DOM snapshots.

## Commit & Pull Request Guidelines

- Branch from `main`; keep PRs focused and small.
- Commits: concise, imperative (“Fix slider scroll behavior”); reference issues `#123`.
- PRs: include description, linked issues, and screenshots/GIFs for UI changes.
- A PR's title is short: 46 characters at the most, the length of "Show manifest title on
  content state requests." (Mat, 2026-11-10), a sentence in the imperative, ending with a
  period ("Refine Document template.").
- A PR's description is slim (Mat, 2026-11-03; nulib-ds/clover#390 is the model): a line
  of what it is, then sections (`##`) of bullets, each item one line, conversational, no
  fluff, and no "Generated with Claude Code" or other agent line at the bottom. Commits
  carry no `Co-Authored-By` trailer for an agent either.
- Every PR's description has a `## Release` section (Mat, 2026-12-06: "when I ask for you
  to release a patch. include that information in the PR under a release section.", then
  "this rule should be all PRs (no release, patch, minor). major must be done manually."):
  what merging it releases. That is no release, or the patch or the minor Mat asked for,
  by its version, which the PR then holds as the commit "Release x.y.z" ("Packages",
  Releasing). A major is Mat's to make by hand, never an agent's in a PR.
- Required: `npm run lint`, `npm run typecheck`, `npm run test:ci`, `npm run build` and
  `npm run test:build` must pass, clean ("Keep the checks clean").
- Update docs (`docs/` or `content/`) when changing public APIs or behavior, and with
  them what agents read of it: `llms.txt`, the guide the package carries and the agent
  tools ("What agents and crawlers read", "Built to grow").

## Agents: scope of work

Agents make code changes. Committing, versioning and releasing are done by a human.

- Do not run `git commit`, `git tag`, `git push`, `npm version`,
  `npm run version:packages` or `npm publish`, and do not stage changes — leave the
  working tree for a human to review and commit.
- Do not assign a version number or edit `version` in `package.json`.
- Leave completed work as unstaged changes and describe what changed.
- A dated decision (Mat, …) stands until Mat changes it. A change that would reverse one
  is put to him, with the reason it was made, never made quietly.

## Changelog

`packages/clover/CHANGELOG.md` follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

- Any change to `packages/clover/src/` that a consumer could notice — a prop, a default,
  a dependency, a class name, rendered output — gets an entry under `## Unreleased`.
- Write entries for the person upgrading: what changed, and what they have to do about it.
  Include a migration snippet when behavior changed.
- Add to `## Unreleased` only. Version headings and dates are added at release time, by
  `npm run version:packages`, which a person runs ("Packages", Releasing), so never
  convert `Unreleased` into a numbered release.
- Docs-only changes are optional, and belong under a `Documentation` heading if included.

## MapLibre's worker (docs)

- MapLibre 6 loads its worker from a real URL resolved against its own module, so a
  bundler that rewrites that module (Next does) breaks it: the basemap still draws but
  every GeoJSON layer silently vanishes. The docs bundle the worker themselves and hand it
  to the package with `setMapWorkerUrl` (`docs/lib/map-worker.ts`).
- The package brings the same worker to its consumers: its build fills
  `src/components/Map/maplibre-worker.ts`, empty in source, with the bundled worker
  (`packages/clover/build/maplibre-worker.mjs`, a plugin in its `vite.config.mjs`), which
  `MapView` starts from a `blob:` URL when the page sets none. It must match the MapLibre
  running, so `maplibre-gl` is pinned exactly in the package's `dependencies`: bump the
  two together.
- `scripts/build-maplibre-worker.mjs` bundles `maplibre-gl-worker.mjs` (it imports
  `maplibre-gl-shared.mjs` by relative path, which a blob URL cannot resolve, so it must
  be bundled rather than copied) into `docs/lib/maplibre-worker.generated.ts`, which is
  gitignored and regenerated by `prebuild:docs`, `predev` and `pretypecheck`. Run
  `npm run build:maplibre-worker` by hand after bumping maplibre-gl.

## PDF.js (docs)

- The docs run the PDF.js the package carries (2026-12-23), from the package's source, where
  it is compiled and never kept in Git (`packages/clover/AGENTS.md`, "PDF.js"):
  `npm run build:pdfjs -w @nulib/clover`, a second or two, and nothing where nothing it reads
  has changed. `npm run dev` and `npm run typecheck` run that first, and `npm run build:docs`
  does through the package's build. A checkout that has none of it yet can't find
  `components/Pdf/pdfjs/…`: run it by hand.
- The docs set no worker of their own for it, as they do for MapLibre: its worker is text in
  a module, started from a `blob:`, which no bundler rewrites.
- The docs' unit tests leave it out, as the package's do (`withoutPdfJs()`,
  `vitest.config.mjs`), since PDF.js takes jsdom for Node.
- `scripts/no-canvas` is an empty package in the place of `@napi-rs/canvas`, which PDF.js
  asks for to paint pages in Node, as Clover never does: about 30 MB for each platform. The
  root names it in `devDependencies`, as npm reads no override for a workspace's dependency.

## Packages

- `packages/clover` is `@nulib/clover`, the composable 4.x Clover, as an npm workspace.
  Its own rules are in `packages/clover/AGENTS.md`.
- `packages/clover/mcp` is Clover for MCP servers, part of `@nulib/clover` (Mat,
  2026-12-12: "I also NOW want clover mcp to now be published/exported from
  @nulib/clover/mcp and not as its own package.", then, of its entry matching the
  others, "Yes, go ahead"; a package of its own here, `@nulib/clover-mcp`, from
  2026-12-08, as Mat had it: 2026-12-06, "propose moving clover mcp entirely to
  @nulib-ds/clover as a package within it", then, of the plan, 2026-12-08, "let's move
  forward with this."). Its entry, `@nulib/clover/mcp`, is an ES module as every entry
  is, with its types, and `@modelcontextprotocol/server` an optional peer, as `three` is:
  `CloverUIResource`, which gives a server Clover's Viewer as an MCP App, the viewer app,
  one HTML file built over the package's own web components, so a tool's result is shown
  in the conversation it was called from. It came from `nulib-labs/clover-mcp` (0.3.0, on
  Clover 3.x), its API kept so a server built on 0.3.0 upgrades by installing
  `@nulib/clover` and importing from `@nulib/clover/mcp`. Since 2026-12-09 (Mat: "Start
  phase 2") it is a server for coding agents too, ready to run, the package's command,
  `npx -y @nulib/clover@latest mcp` (its `bin`, `clover`, `dist/mcp/bin.mjs`, over stdio;
  named by its tag, as `npx` runs a project's own Clover for the name alone, and Clover
  4.14 and earlier have no command): the docs' agent tools that need no page, from the docs' own engine, bundled as it is built ("Agent
  tools (WebMCP)", "One engine, two places"). It serves over HTTP too, on the computer
  that runs it alone and at a secret path, for a host on the web, as ChatGPT is, that
  reaches it through a tunnel (`--http <port>`; Mat, 2026-12-11: "I also want to tese
  this in chatgpt somehow", then "Yes, add it"). And that server shows IIIF content in the
  conversation (Mat, 2026-12-09: "Start phase 3"), in a host that shows MCP Apps: its
  third tool, `clover_preview_layout`, shows a resource in the Viewer or in a layout the
  engine checked, opened at a place, with annotations made in the conversation, or as
  places side by side, each checked against the resource and written as IIIF Clover
  reads, with nothing written to the resource. A resource may be given whole, as JSON,
  made in the conversation or a published one reshaped (Mat, 2026-12-12: "any iiiif
  resource clover handles should be able to be handed direct as on the fly created
  json"; "the resources themselves are also shiftable"), wherever the tools take one
  ("Agent tools (WebMCP)"). The server is titled "Clover - An open IIIF viewer for
  research and discovery", Clover and the homepage's headline (Mat, 2026-12-13: "Yes,
  rename it", and 2026-12-14, "adress everywhere.";
  "Clover - Design a user experience rooted in IIIF" from 2026-12-09, as he named it
  then, the homepage's line after "Clover"), with the site's icon, and a Claude plugin's
  manifest for it is in `packages/clover/mcp/plugin`, installed and listed nowhere. No origin is named for an
  item (Mat, 2026-12-09: "All items should be viewable. there should not need to be
  manual process for allowed origin on items being opened."): what a host keeps the
  viewer app from loading, the app asks that server for, which reads the public web
  for it (2026-12-10; never a web page, Mat, 2026-12-14: "Yes, make them"), a `Video`
  or a `Sound` by its file, streaming media (`m3u8`) and the Map component's basemap
  and georeferenced images among it (Mat, the same day: "do video, sound, streaming
  media, and mapping."); the last two come through
  the `fetch` a page gives Clover, which hls.js and MapLibre ask through since then
  (`packages/clover/AGENTS.md`, "Every request to a server goes through
  `cloverFetch`"). It asks by a read of the server's resource, or, where a host passes
  no read on, as ChatGPT does not, by a tool of the server's that a host offers the app
  alone and no model, `clover_read_web` (Mat, 2026-12-12: "Yes, add it"). What it
  shows follows the host's light or dark theme, in Clover's
  palette for it, on the host's own background where Clover's colors keep WCAG's
  contrast there, and in the host's font (Mat, 2026-12-11: "Follow Claude's theme", then
  "can you follow claude font as well"; Clover's own light look whatever the host, from
  2026-12-10, until then), but for its round controls, which are as Clover's light
  palette has them in either theme (Mat, 2026-12-17: "this is for clover mcp ONLY. this
  is for all control buttons."), and in another look only where the person's
  prompt asks for one or suggests it (Mat, 2026-12-10: "only switch clover
  colors/fonts/stylings if requested suggested as part of prompts. do be suggestable
  to this but don't make the decision unless pushed."): the tool's `styling`, held to
  WCAG's contrast. And Northwestern University Libraries serves it for everyone, at
  `https://clover.iiif.library.northwestern.edu/mcp`, so a person adds Clover to an
  assistant with the address alone (Mat, 2026-12-13: "if it is too complex or too many
  options, then users will be turned off. if they can connect "oh! I have claude!"--
  and do a simple integration, then we will have a better success"; "clover is already
  being hosted in our aws account at NUL. so we shoiuld just continue to go there. we
  already use cloudfront there. no need to think through tiers. we'd likely just tack
  onto our current plans."; then "do it. make sure we keep it simple and bullet
  proof."): one Lambda function at that path of the docs' CloudFront, behind a small WAF
  (Mat, the same day: "Yes, add it"; `terraform/mcp.tf`, which Mat applies), its code
  each release npm has, deployed after the Release workflow and made live only once it
  answers (`.github/workflows/deploy-mcp.yml`), and released as a patch (Mat,
  2026-12-14: "it'll be a patch"). It records a line in its log for each call, what was
  asked in Clover's own words and each resource by its host alone, never a resource or
  a person's words but a need Clover had nothing for, cut short, kept a year and read on
  a dashboard (Mat, 2026-12-18: "A log line per call", "1 year";
  `packages/clover/mcp/AGENTS.md`, "What it records"); the server a person runs records
  nothing. It comes with four skills for the model that uses it, how to compose a layout, tell
  a story with one, give it a site's look and hand it over as files, which reach an assistant with nothing to
  install (Mat, 2026-12-22: "the findings should be rules and developed skills.", "for
  styling", then "this skills should plugin automatically when someone uses clover mcp";
  `packages/clover/mcp/plugin/skills`, and that package's `AGENTS.md`, "The skills it comes
  with"). The docs, `llms.txt`, the READMEs and the changelog
  name that address once Mat has tried the server there, in a docs update of his own
  (Mat, 2026-12-14: "still keep ai + mcp out of the menus. I will handle a docs update
  after testing the server. we can commit everything else."): AI + MCP and
  `llms.txt` name it since that update (Mat, 2026-12-24: "the AI MCP page comes back into
  view. in menus and for search engines / agents"), the READMEs and the changelog on his word. Its rules are in
  `packages/clover/mcp/AGENTS.md`, and a change a server's author or an agent's user
  could notice gets an entry under `## Unreleased` in the package's `CHANGELOG.md`, as
  any change to Clover does. It is released with Clover, at Clover's version, by
  `npm run version:packages` and the Release workflow; its first release is a minor, on
  Mat's word (2026-12-12: "do it with the server release update"). Who maintains it is
  his to decide (the plan, https://claude.ai/artifact/W9A2ahuFVXrMMDt3eL27mK, lists what
  is his). What follows in this section is the rest of `@nulib/clover`'s.
- Publishing (Mat, 2026-10-27: a beta first, 4.0.0 later that week): the package is
  public and ready to publish, but for its `version`, which is Mat's, as publishing is.
  `publishConfig` gives `access: public`; its `tag: beta`, which held the betas off
  `latest`, came out for 4.0.0 (2026-10-30), so a release goes to `latest`. A later
  prerelease takes `npm publish --tag beta` (or `next`), or it becomes `latest`. npm 11's
  "Publishing … with tag latest" notice reads the command line only: the publish itself
  takes `publishConfig`'s tag where one is set. A release is tagged in Git by its package
  and version, `@nulib/clover@4.0.0` (Mat, 2026-10-30), apart from the `v…` tags 3.x and
  `@samvera/clover-iiif`'s release candidates (`v4.0.0-rc.0`, `v4.0.0-rc.2`) left; the
  betas have none. `prepublishOnly`
  builds from clean and runs `test:build`, so no stale `dist/` ships, and `files` leaves
  out the build's chunk maps (`.vite/`) and names `llms.txt`, the guide for coding agents
  the build writes last ("What agents and crawlers read"). Its `exports` name PDF.js's worker
  and its decoders too (`./pdf-worker.js`, `./pdf-decoders.js`), for a page whose policy
  allows no worker from a `blob:`, which copies them to its own site (`setPdfWorkerUrl()`),
  and `dist/THIRD-PARTY-NOTICES.txt` has the licenses of all it carries of PDF.js, whole. Its
  README (`packages/clover/README.md`) is the npm page, its links absolute; its `LICENSE` is
  a copy of the root's, kept the same.
- Releasing (Mat, 2026-12-05: "look into how Canopy handles automated releases. let's do
  something the same here"): a release is a version of the package on `main` that npm
  does not have. A person sets it: `npm run version:packages` (a patch; `-- --minor`,
  `-- --major`, or a version by name, `-- 5.0.0-beta.1`; with `--dry-run` it writes
  nothing) sets `version` in the package's `package.json` and the lockfile and dates the
  changelog, what was under "Unreleased" now under `## [x.y.z] - <today>`. Those three
  files are the commit "Release x.y.z", merged to `main`. Once the Tests workflow passes
  there, the Release workflow (`.github/workflows/release.yml`) does the rest, in two
  jobs: one plans, runs `prepublishOnly` and packs the tarball; the other, the only one
  that can publish, installs nothing, and publishes that tarball by npm's trusted
  publishing (the job's identity in place of a token, with provenance; no npm token in
  the repository's secrets), tags the commit `@nulib/clover@x.y.z` and makes the GitHub
  release "Clover x.y.z", its words the version's section of the changelog. A prerelease
  goes out under its own npm tag (`beta` for `5.0.0-beta.1`, else `next`), a prerelease
  on GitHub too, so `latest` stays a release. Every other push finds nothing to release.
  What the workflow decides is `packages/clover/build/release.mjs` (`version`, `plan`,
  `notes`), plain Node with no dependency, held by `build/release.test.mjs`: it stops,
  publishing nothing, at a version with no section in the changelog or behind npm's
  `latest`, or where the registry or GitHub gives no answer. The tag marks the commit
  npm's version was built from: the run's own, or, for a version already out, the one
  npm's provenance names, so a run that failed after publishing is finished by the next;
  a version published by hand has no provenance, and its tag and GitHub release are left
  to be made by hand. The workflow has no manual run, which would go around the tests: a
  failed run is run again. On npmjs.com the package names the workflow as its trusted
  publisher (`release.yml`; `.github/CONTRIBUTING.md`, "Releasing", has the fields, which
  are Mat's to set). The version stays Mat's: an agent runs `npm run version:packages`
  only on his word, with the bump he names. A patch or a minor he asks for is part of the
  pull request that holds the work (Mat, 2026-12-06: "we should release 4.13.1. make it
  part of the PR."): "Release x.y.z" is a commit of its own there, after the work, so the
  changelog it dates holds all of it, the checks run again on it, and the PR's description
  says so under `## Release`, as every PR's says what it releases ("Commit & Pull Request
  Guidelines"). Merging that PR is the release, and stays Mat's. A major he makes by hand
  ("major must be done manually"). A release is documented in the pull request that
  releases it (Mat, 2026-12-14, choosing a patch for the MCP service for everyone: "it'll
  be a patch. give me a check list of all things that need to happen. before release, I
  always want to properly document"): the docs pages, `llms.txt` and the guide the package
  carries, the READMEs, the AGENTS files and the changelog say what it brings in that pull
  request, never in a later one, but for the address of Clover's MCP server for everyone,
  which Mat names in a docs update of his own once he has tried it there (above).
- The package's source (`packages/clover/src`) never imports the docs or 3.x
  (`@samvera/clover-iiif`): ESLint forbids it, and the package's build rejects undeclared
  imports. Only the 3.x docs pages import 3.x. Clover for MCP servers
  (`packages/clover/mcp`) bundles the docs' engine into its command as it is built ("One
  engine, two places"), through its one module that imports the docs,
  `mcp/src/engine.ts`.
- 3.x is kept on this repository's `v3` branch (3.17.0, `d0f457f`; it was
  `samvera-labs/clover-iiif`'s `main` until the move of 2026-10-28), apart from `main`.
  Code the package copied from it (fullscreen, hls, i18n, the control cluster) may drift.

## i18n

- The docs' i18n page (`content/docs/i18n.mdx`, under Use Clover after Styling since
  2026-11-05, under Technical before; Mat, 2026-10-20) is
  for readers and contributors: the languages shipped, how one is chosen, and adding a
  language, with a demo that switches one Viewer between them (`LanguagesDemo.tsx`).
  Keep it in step with what follows.
- Each call the i18n page gives has a live example (Mat, 2026-12-02: "show example for
  this", of `initCloverI18n({ languages })`, of `chooseInterfaceLanguage`, of the German
  `resources`, "expand de values", and of `ready()`, "include example", whose script adds
  its Viewer once the strings have loaded): `LanguageExample`, the Viewer after the call,
  its code under it in both flavors, the call's lines marked. Each is a page of its own in
  a frame (`app/examples/i18n/[page]`, as Styling's are; what the two share is
  `docs/lib/example-page.ts`), since Clover's translator is one for a page and a call on
  the docs' page would change every example on it. They open The Great Wave off Kanagawa
  from the Mount Fuji Collection (Mat, 2026-12-02: "use a manifest from mt fuji collect
  (great wave)"), labeled in English and Japanese, so About's toggle offers the
  resource's languages beside the site's, and the first example offers Japanese with
  French and English (Mat, 2026-12-02: "include ja as well"). A frame makes the call its web components code
  gives, line for line (`docs/lib/i18n-examples.ts`, held by its test); the German
  strings are some of what the Viewer shows there, the rest left out to show the fallback
  to English. A new call on the page gets its example there.
- Clover translates with its own small translator in `packages/clover/src/i18n/config.ts`
  (a copy of 3.x's). No i18next:
  it was about 20 kB gzip, and Clover used only key lookup, `{{name}}` interpolation,
  fallback and detection.
- Resources keep i18next's shape, `resources[lng][namespace][key]`, with the `clover`
  namespace, so `initCloverI18n({ languages, fallbackLng, resources })` reads as
  i18next's options do.
- Say "Clover's interface language" for the language of its control labels ("Zoom in"),
  section titles ("About") and announcements ("Item 2 of 17"), with examples where it is
  introduced (Mat, 2026-11-05): never "Clover's own words", "Clover's strings" or "UI
  language", so it is not taken for a language code or the visitor's language.
- How Clover chooses (Mat, 2026-11-05; it reverses 2026-10-16's "Clover speaks the
  language of the page around it", P39). The interface: the languages configured
  (`initCloverI18n({ languages })`, `lng` for one), then the page's `<html lang>`, derived
  as the visitor's is ("the others are derived elsewhere"), else
  English; then the visitor's (the browser's, which it takes from the operating system).
  The default is the visitor's first that Clover has strings for, else the first
  configured; where it differs from them, About's one language toggle offers both
  (`LanguageToggle`, `cloverI18n.interfaceLanguages()`), one choice for the page,
  lasting the visit and never stored (Mat, 2026-11-05: "per visit"). For a key it lacks: `fallbackLng`, then the
  languages configured, then English. The resource: its languages offered wherever it has
  two or more; each value in the visitor's language, then the interface's (the default,
  then those configured), then the page's, else its first (`readerLanguages`,
  `languageToRead`). The toggle is Clover's one construct for a choice of languages (Mat, 2026-11-05: "we should
  [not] be seeing multiple `en` values", "show that globe icon whenever we have a toggle
  of multiple langs", "build the globe in. one construct"; `ui/LanguageChoice`): A and 文
  (`ui/LanguagesGlyph`, a globe until Mat, 2026-11-21: "a and 文 without a bubble"),
  then the codes; folded into the glyph and the code in use, a menu (`ui/LanguageMenu`),
  as soon as the codes would reach About's title ("the dropdown should happen as soon as
  lang codes intersect the section label", `fit`, measured on one line against the
  box the heading keeps clear), elsewhere past five. About's offers what the resource describes itself in
  (`useReadingLanguages`), then the interface languages it does not name (`zh-CN` names
  `zh-Hans`), each once; a language the resource has sets the values and the interface
  where Clover has strings for it ("toggling to `es` … should import the `i18n` language
  code map for UI"), one only the site offers the interface alone; the one marked is the
  one a press would leave as it is: the interface language in use where the resource has
  none of it, chosen, or by default where Clover has strings for the language read (Mat,
  2026-12-03: "Yes, mark FR", as a French visitor to an English and Japanese resource saw
  EN marked over a French interface, and EN did nothing), else the language read (a German
  visitor reading German keeps DE); a language chosen for a resource goes when the Root is
  given another, the interface it moved too ("the
  languages set for old resource did not reset"). A choice that changes one section stays
  in it ("in cases where language changes can be isolated to a section. only show the
  lang option to that section"): an annotation set, or a Transcript's caption files,
  follows About's toggle only where it offers each of their languages (`covers`), else
  offers its own, for itself alone. A Transcript with a plain-text transcript among its
  files keeps its own choice of files, with no glyph ("the one exception is when we have
  a TXT transcription along side actual language choices"). Folded, the button shows a
  caret, no edge ("if dropdown, make it obvious", "this hairline is unlike what we do
  elsewhere"), and its menu reads as the Canvas's annotations menu, the page's size, the
  legend small and muted, the language in use in bold with the accent's edge, as an entry
  picked has. The site's languages changing drop an interface choice they no longer
  name ("toggling languages off does not remove them as options"). A Root given no
  `language` follows an interface language chosen; a resource with none of it shows each
  value in its first language, not the visitor's (Mat, 2026-11-06: "let's ignore this
  case. the use can still toggle to `en` if they want to"). The i18n page's resource is the
  homepage's select (`ResourceField`'s `items`, `cookbook={false}`). The i18n page's demo checks the languages a site offers (`ExampleChecks`, a
  grid of native checkboxes drawn as the examples' switch buttons, none checked to
  start), opens a resource (the homepage's select) and writes its code (`LiveLines`).
  A Root's `language` sets where a
  resource starts. `closestLanguage` picks the tag by IIIF's rule as `@iiif/helpers` has
  it, plus a tag in the visitor's language and script before a fallback (`zh-CN` for
  `zh-SG`, never `zh-Hant`), held to `@iiif/helpers` everywhere else by
  `languages.test.ts`. Each tag also tries its language in its script, then its base
  (`zh-TW` → `zh-Hant` → `zh`, `pt-BR` → `pt`).
- Every rule for how Clover chooses a language and marks text with it lives in
  `packages/clover/src/i18n/` (Mat, 2026-10-29: "DRY all internationalization rules"),
  each module loading where its callers do; `packages/clover/AGENTS.md`, "Languages", has
  the map. A new rule goes there, never beside the part that first needs it.
- The chain is made once and read by every string, Items' hundreds of tiles each asking
  (`lookupChain`, `i18n/config.ts`; Mat, 2026-10-27, kept at its cost); it is made again
  only as the strings or settings (`version`), the page's `<html lang>` or the browser's
  languages change. Anything new it reads joins that key.
- Components call `useCloverTranslation()` and use `t` and `langOf`. It re-renders through
  `useSyncExternalStore` when `initCloverI18n` or a choice changes the language or the
  strings.
- Any element that shows a word of Clover's interface language, or is named by one (an `aria-label`, an
  icon button with a `Tip`), carries `lang={langOf(key)}`: the string's language where it
  differs from the page's, and nothing otherwise (WCAG 3.1.2). An element showing text,
  Clover's or a IIIF value's, spreads `{...languageProps(lang)}` (`src/i18n/direction.ts`)
  in place of `lang`, which adds `dir="rtl"` where the language is written right to left
  (Mat, 2026-10-29: "carry this through on labels/text"); a component's own `lang` prop
  (`Tip`, `Button`) stays a prop, and a field (`input`, `textarea`) keeps `lang` alone, its
  direction the reader's typing. A container named by a
  string or a IIIF label (a `nav`, a list, a group) takes its name from
  `useContainerName(text, lang)` (`src/i18n/useContainerName.tsx`), which, where the name's
  language differs from the page's, uses `aria-labelledby` and a hidden element carrying
  `lang`.
- Each Clover root reads the page's language with `useRootLanguage`
  (`src/i18n/useRootLanguage.ts`). The roots are a `Root`, and a `Canvas`, `Items` or `Map`
  outside one. The page's language is a `lang` given to the root, else the nearest `lang`
  around it, read after mount; until it is known, or where the page declares none, the
  interface language stands in. The root provides it through `HostLanguageContext`
  (`src/i18n/hostLanguage.ts`), and `langOf` compares against it. No root carries a
  `lang` of its own, because a root also holds the host's content. A new standalone root
  calls `useRootLanguage`, uses that hook's `langOf` for its interface words, passes its
  `hostLanguage` to `useContainerName`, and wraps its children in
  `HostLanguageContext.Provider`.
- IIIF text carries the `lang` that `localize` gives it. Text in `none` carries no `lang`
  and takes the page's.
- Clover's English is in sentence case (`packages/clover/DESIGN.md` §8), which
  `locales.test.ts` checks; a string with a proper name the test does not know adds it
  to `PROPER_NAMES` there.
- An error's own words, under Clover's "Error loading resource." (`statusError`), are
  English alone, marked `lang="en"`, never an interface string: the browser's message,
  and Clover's own where it can say more ("There was an issue with the provider's CORS
  headers.", `core/request-failure.ts`; Mat, 2026-11-20: "make exception that this is
  english only").
- A key added to `en.json` lands in every locale, translated, in the same change:
  `packages/clover/src/i18n/locales/locales.test.ts` fails otherwise. A word a language
  spells as English does (fr "Collection", "Pause") goes on that test's
  `SAME_AS_ENGLISH` allowlist.
- Add a locale by adding `packages/clover/src/i18n/locales/<tag>.json` and its loader to
  `loaders` in `packages/clover/src/i18n/locales/index.ts`; it must pass the same test.
  English is bundled; every other locale is its own chunk, loaded the first time Clover
  is to speak it (Mat, 2026-10-16: bundled, they cost every page 5.7 kB gzip). Until it
  arrives its strings show in English, marked `lang="en"`, and readers re-render when it
  does. A server render or a test that needs them first awaits `cloverI18n.ready()`
  (`initCloverI18n(...)` returns it).
- Shipped: en, es, fi, fr, it (Mat, 2026-11-05: stubbed, and checked against Cookbook
  0074's Italian and English captions), ja, nb, nn, no (the same strings as nb for now, but its own file:
  Norwegian's three tags, `no`, Bokmål `nb` and Nynorsk `nn`, each keep one, to be
  translated apart; never merge them; Mat, 2026-10-27) and pt (European Portuguese, which
  Brazilian readers get too), zh-Hans and zh-Hant (Mat, 2026-11-05: drafted for
  nulib-ds/clover#321's manifest; Chinese is a file a script, never one `zh`, and a tag
  reaches its script's before its base, `scriptLanguage` in `languages.ts`, so `zh-TW`
  reads `zh-Hant` and `zh-CN` and `zh` read `zh-Hans`). The non-English strings await native review
  (`ACCESSIBILITY.md`, P56).

## Mocks

- Complex, reusable IIIF mocks are published, not kept private to a test. Each has one
  generator in `docs/mocks/<name>/` and three outputs that must agree:
  - static files in `public/mocks/<name>/`, written by `npm run build:mocks`
    (`scripts/build-mocks.mjs`, run with vite-node) and committed, published with the
    docs at `https://clover.iiif.library.northwestern.edu/mocks/<name>/`;
  - a live copy for `npm run dev` under `app/api/mocks/<name>/` (`[...path]/route.dev.ts`,
    below), ids under the dev server and CORS open. In `next dev` its Manifest is given
    at the static path too (`/mocks/<name>/manifest.json`, a rewrite in
    `next.config.mjs`), so the homepage and the demos open the live copy, and files it
    names that are not deployed yet answer;
  - where the static site cannot answer (a search's `?q=`), a `mockFetch` the docs demos
    pass as `request.fetch` (`MOCK_SEARCH`, `docs/lib/mock-search.ts`: the homepage's
    Viewer and held viewer, `PartDemo`, the Viewer's examples and an agent's preview; a
    part shown alone gives none). It passes on what it does not answer, and since
    2026-12-10 a page's `fetch` asks for streaming media and for what the Map loads too
    (`packages/clover/AGENTS.md`, "Every request to a server goes through
    `cloverFetch`"), so those demos' streams and Maps load through it, where a part
    alone loads its own as before. Both were tried on a build of the site that day, in
    three browsers, and the day after the map a Body opens from its Map control, which
    is handed the request since then, on the homepage's Viewer.
- Document every mock on `content/docs/mocks.mdx` (URLs, contents, example answers, how to
  regenerate, rights). `public/mocks` is in `.prettierignore`; regenerate, don't hand-edit.
- `next.config.mjs` applies `output: "export"` only outside `next dev`: an export turns
  API routes off in development too, which had silently broken the 3.x
  `/api/fixtures/content-search` mock.
- A route only `npm run dev` serves (a live copy, the 3.x fixture) is a route handler
  named `route.dev.ts` under `app/api/`: `next.config.mjs` gives `next dev` alone the
  page extension `dev.ts`, so the build never sees it, and the export has no route that
  needs a server (2026-12-12: as Pages Router API routes, Next warned of them on every
  build, and `_buildManifest.js` listed them). The App Router counts only `route.<ext>`;
  the Pages Router counts any file ending in `.ts`, so a rename in `pages/` cannot hide
  one. Turbopack still names `api` among the root's static segments in each page's route
  tree, as it reads them from folders; the build has no route there.
- Current: `content-search`, a two-page newspaper with line and word OCR (`xywh`,
  `textGranularity`) and a Content Search 2.0 service; `georeference`, Northwestern's
  Evanston township map with a stored georeference annotation and no navPlace, so it
  shows the georeference alone (Mat, 2026-11-12: "remove nav place from fixture"; the Map
  page's navPlace example is the `navplace` bus) (static);
  `tagging`, Northwestern's record of a Curtis photogravure, kept as fetched in
  `source.json`, with the words printed on the plate tagged where they sit (Cookbook 0021) and its Caption moved from the Manifest's `metadata` to the Canvas's `summary`
  (static), the playground's Print until 2026-10-26, when a postcard of Deering Library
  took its place (Mat);
  `navplace`, Northwestern's record of a Sullivan slide of a Chicago bus, kept as fetched,
  with a navPlace point at the corner its summary names (static), the playground's
  Photo; `paged`, Northwestern's record of the White Sewing Machine Company's 1896 bicycle
  catalog, a `paged` Manifest kept as fetched, with a `summary` written from its own
  fields and pages (it had none), its double-page plate (Page 15)
  `facing-pages`, so it stands alone and Page 16 and Page 17 share a spread, and Ranges
  for its sections (`structures`, titled only by its printed headings or the covers'
  Canvas labels; some name a region), each plate's "Then" and "Now" tagged and, after
  the word, described as a cataloger would, concisely (Mat, 2026-10-26; "Now – Postman on
  bicycle greets woman in period style white dress on bicycle."), and its
  words read by machine (Mat, 2026-10-26: "transcribe this item and build a iiif search
  endpoint for it"; Apple's Vision framework, `npm run build:paged-ocr`,
  `scripts/ocr-vision.swift`, macOS, each page read at a size its `info.json` lists and
  no image kept, into `ocr.json`, not corrected by hand) as OCR by line and by word and
  a Content Search 2.0 service by word or phrase (static, and live in `npm run dev` under
  `app/api/mocks/paged/`; the docs answer its searches in the browser,
  `docs/lib/mock-search.ts`), the playground's Catalog. Its OCR and search, and the
  newspaper's, are one engine, `docs/mocks/ocr-search.mjs`; `annotation-collection`, a scaled AnnotationCollection
  example (Mat, 2026-10-29: "document it as a scaled annotation collection example"): the
  `paged` catalog's Canvases with each line its OCR read a `tagging` annotation on its box,
  569 on 28 pages, a page of lines referenced from each Canvas, every page `partOf` one
  AnnotationCollection ("Lines of text, read by machine", its `total`, `first` and `last`
  in the Manifest's references too, as Cookbook 0309 advises), and none of `paged`'s own
  annotations or search, for trying pages that load as the reader reaches them (static,
  and live in `npm run dev` under `app/api/mocks/annotation-collection/`, its pages'
  ids under the dev server); `hindenburg`, Northwestern's record of WLS-AM's
  Hindenburg broadcast, kept as fetched, its Canvas of sound given an
  `accompanyingCanvas` painting the reel's box (the record's "enclosure back", its label; Mat,
  2026-10-24), English captions transcribed by speech recognition and corrected by hand
  (`captions.json`, `[unclear]` where a word could not be told; not yet checked by a
  listener), nine chapters titled with the broadcast's own words, and a page of
  `describing` annotations on its time (Mat, 2026-10-24), the playground's Recording and
  Timeline's resource (static, and live in `npm run dev` under
  `app/api/mocks/hindenburg/`, since its captions are its own); `transcripts`, Cookbook 0219's _Lunchroom Manners_ with its
  English captions and, as the Canvas's `rendering` (0017's way), the film's plain-text
  transcript that 0253 provides (static); `page-transcript`, `content-search`'s newspaper
  with each page's own OCR as a plain-text `rendering` in German, a line of the page a
  line of the file (static, and live in `npm run dev` under
  `app/api/mocks/page-transcript/`, since its text files are its own);
  `standalone-canvas`, the one Canvas of Northwestern's record of Borghi's map of the
  British Isles, as 3.x's site publishes it on its own (`source.json`), its `partOf`
  kept, with a Contributor metadata line from the record and Ireland tagged (static);
  `rudolf-hess-nuremberg`, the National Archives' reel of the Nuremberg judgment on
  Commons, made to show Rudolf Hess's distress beside the other defendants (Mat,
  2026-10-19), labeled "Rudolf Hess at Nuremberg Sentencing" (no dates; Mat, 2026-10-26): a "Rudolf Hess" page of three tracked annotations (`xywh=…&t=…`, `tracks.json`)
  and an "Other Defendants" page, English captions from the trial's record
  (`captions.json`, the Russian and French interpretation in the record's English), the
  same words as a plain-text transcript (the Canvas's `rendering`), and chapters titled
  with the archive's description, each with a still of its own in a `thumbnail-nav` Range,
  the leaders `no-nav` (Cookbook 0229; Mat, 2026-10-30) (static, and live in `npm run dev` under
  `app/api/mocks/rudolf-hess-nuremberg/`, since its captions and transcript are its
  own). It is the playground's Footage; `esu-shrine`, Northwestern's Material History
  Lab's scan of an Esu shrine (IBD12-AD-2-1), which the Lab publishes in Smithsonian
  Voyager and not as IIIF, as a Presentation 4 Manifest of one Scene (Mat, 2026-10-23):
  its label, metadata and homepage from the Lab's object page word for word, its
  thumbnail the page's first photograph (the Voyager scene's renderings show its editor's
  box around the model), and its GLB painted at the origin, turned about its upright axis
  to the Voyager scene's opening view, written from that scene as fetched
  (`source.json`). The Lab's server sends no CORS headers, so the model (34.5 MB,
  © 2025 Northwestern University) is kept beside the Manifest, `model.glb`, as it came
  (Mat, 2026-10-23: "download the model so we don't have to worry about cors"):
  `npm run build:mocks` fetches it from the Lab only when it is missing, and the live
  copy (`app/api/mocks/esu-shrine/`) serves that file. The photograph is linked, never
  copied. It is the playground's Model; `cookbook`, the IIIF Cookbook's recipes as one
  Collection, only those on its viewer matrix (`https://iiif.io/api/cookbook/recipe/matrix/`,
  which `npm run build:cookbook` reads; Mat, 2026-10-28), each a member by the resource the Cookbook publishes for it, its title,
  its folder's name on iiif.io as its summary ("0047-homepage", `none`; Mat,
  2026-10-25), its thumbnail and its page on iiif.io (its homepage); a recipe whose page
  shows several resources a member for each, its summary the file's path under the folder
  (`resourcesFor` in `cookbookCatalog.ts`: 0010's top-to-bottom Manifest beside its
  right-to-left one; Mat, 2026-11-06),
  curated in its generator (its words, and `LEFT_OUT`: a resource another recipe owns is
  listed once, so 0466 and 0599 are out), from `recipes.json`, which
  `npm run build:cookbook` writes (static; the homepage's field and Natural story read
  it); `sanborn`, the Library of Congress's Sanborn Fire Insurance Maps of Evanston, Illinois,
  and Northwestern's campus there, georeferenced, in each shape the Georeference
  Extension comes in on its own, apart from any Manifest (Mat, 2026-11-12: "build out
  fixtures for each with georeference … it's the sanborn maps", "lean on this evanston
  example for all cases/mocks. drop the texas ones", then "fill out this example further.
  try to include maps of Northwestern University too … stick to sanborn maps"): a lone
  Annotation (the campus, 1920), an AnnotationPage (1920's 30 sheets from downtown
  through the campus and along the lake; "bring in other related sanborn maps that cover
  this region"; under a label and a summary of its own, which a Root reads as a
  Manifest's: "include a Label for annotationpage and a summary") and an AnnotationCollection of two pages (1899's 21 sheets of the same
  ground, and 1920's), as mapsnap fitted them by machine (centered from downtown through
  the campus, Ridge Avenue to the lake, confidence 0.9 or more; and the campus sheet at
  0.24, which lies where the campus is), on bare
  image services, from two points by `helmert`, each annotation kept as fetched
  (`evanston.json`), every document carrying mapsnap's ODbL (static, and wholly live in
  `npm run dev` under `app/api/mocks/sanborn/`, every file of it rewritten there,
  `WHOLLY_LIVE` in `next.config.mjs`, so the Collection's pages load before they are
  deployed); and four of that 1920 volume's sheets (17, 24, 28 with its two maps, and the
  campus's 115) as a Manifest (`manifest.json`, from `manifest.mjs`; 2026-11-13, never
  called an atlas: Mat, the same day), for trying the Annotations list with places mixed
  in: on each Canvas a page of `georeferencing` annotations (mapsnap's fits, body and
  SvgSelector as fetched, retargeted at the Canvas) and a page of other annotations, labeled "Notes" (`describing`,
  `commenting`, one an English and Spanish Choice, `tagging` printed words and a GeoJSON
  Feature point, Cookbook 0139, and `linking` to the volume at the Library of Congress),
  every region read from the image; a navPlace on the Manifest and on Sheet 115's Canvas,
  worked out from the fits; `auth` (2026-12-07), IIIF Authorization Flow 2.0 as a
  provider offers it, live only (a session needs a server, so no static files): four ways
  in, `clickthrough`, `login` (no credentials: a button logs in as the test reader),
  `kiosk` and `external` (granted on the mock's `network` page), each a Manifest of two of
  `paged`'s pages under the mock's own image services, which answer `info.json` with 401
  and its probe in full until the way in's cookie is set, then fetch the tiles from
  Northwestern; its services described once in the Manifest's `services` and named by
  each probe, as Wellcome Collection's are, its thumbnails open (`app/api/mocks/auth/`,
  walked by `e2e/specs/access.spec.ts`); `pdf` (2026-12-23), a report painted as one PDF,
  Wellcome Collection's record of _Science and the public_ (2000, 137 pages; `b17502792`),
  as its API gave it on November 19, 2026 (`source.json`), with five changes: its ids are
  the mock's; the PDF is painted, as the Universal Viewer reads one, where Wellcome has it
  `supplementing` a Canvas that paints nothing; that Canvas has a size, its pages' own, A4;
  it gives the same file as its `rendering`; and it has the file's label and metadata, its
  own label being "-". The PDF (1.5 MB, CC BY 4.0) is linked, never copied: Wellcome's server
  lets any site read it and answers ranges, but exposes no header that says so, so PDF.js
  takes it whole (static). The package's tests use copies of `page-transcript`, `paged`,
  `rudolf-hess-nuremberg`, `sanborn` and `transcripts`, in
  `packages/clover/src/fixtures/mocks/<name>/`.

## Agent tools (WebMCP)

- Every docs page offers an agent in the reader's browser four tools through WebMCP
  (`docs/lib/webmcp/`, registered by `docs/components/AgentTools.tsx` in the root layout;
  Mat, 2026-10-25 and 2026-10-26): about Clover itself, what it is, what it handles across
  the IIIF specifications and how to build with it, helpers that guide implementation
  first, above all those that compose a Clover example as they go, and never the examples'
  sample material. They are lean (Mat, 2026-10-26: "let's also try to be lean and not
  overload tools") and written to grow with Clover ("Built to grow", below).
  Clover for MCP servers, `@nulib/clover/mcp`, is part of the package since 2026-12-12
  (a package of its own here, `@nulib/clover-mcp`, from 2026-12-08; "Packages"): it
  shows Clover's Viewer in a conversation, and since 2026-12-09 its server for coding
  agents offers the tools that need no page, `clover_suggest_layout`,
  `clover_compose_layout` and, since 2026-12-21, `clover_export_layout`, to an agent with
  no browser, from this engine and never from
  a copy of it ("One engine, two places", below), and a `clover_preview_layout` of its
  own, which shows a layout in the conversation where the docs' draws one on a page.
- What an agent is told first is what Clover handles (Mat, 2026-12-06: "I want agents
  immediately aware of capability", "both about composability but also domain focused
  research and comparison of documents/annotations", "ready to go comprehensive modality
  -- image, audio, video, models, text"): the formats it shows with nothing to set up
  (images, video, sound, 3D models, PDFs and text), then what it has for research
  (annotations and their layers, comparing, transcripts, search, contents, maps, a view to
  cite), then the rest. It is said in that order in the first tool's description, in the words its
  `needs` gives as examples (`needWords`), in what that tool answers given nothing
  (`overview`: `modalities`, `research`, `more`, each IIIF property with its primitive,
  and the Viewer's templates) and in `llms.txt` ("What Clover handles", `handlesGuide`),
  all from one table (`capabilities.ts`, each entry's `group`, `GROUPS`), so an agent
  that has read only a schema, or only `llms.txt`, knows as much. Both ways in are told
  alike (Mat, the same day: "both templates and composing things"): the Viewer with each
  template, what it is for and what it loads ("Use the Viewer", `viewerGuide`), and a
  layout of parts in a Root ("Compose a layout", `composeGuide`). A coding agent with no
  browser (Claude Code, Codex) has `llms.txt`, each page's Markdown and
  `custom-elements.json`, and, in a project with Clover installed, the guide the package
  carries, `node_modules/@nulib/clover/llms.txt` ("What agents and crawlers read"); with
  Chrome DevTools' MCP server it can call a page's tools too, where the browser offers
  WebMCP. Clover for MCP servers' server gives such an agent the first three tools
  themselves ("One engine, two places"). It was released in 4.15.0 (2026-12-13). The
  guide the package carries names its entry, `@nulib/clover/mcp`, with its types, as it
  names every entry; saying more of it there is Mat's to decide. A word of the server in
  `llms.txt`, after the page's tools (`serverNote`), and AI + MCP in its list
  came with the docs update of 2026-12-24, once the server had been tried in real
  conversations (Mat: "the AI MCP page comes back into view. in menus and for search
  engines / agents").
- `clover_suggest_layout` finds the parts for needs, in a reader's words or by name ("3d",
  "captions", "Items"), for a resource's address, or both: each part with its props and
  docs, and a layout to start from; it answers "does Clover handle…?" too. A need may
  name the Viewer, a template, the Root or a part, and what it names comes whole
  (2026-12-06): the Viewer's props, a template's own, the Root's, and a part's with what
  only code gives it (`code`: a renderer or a callback, a prop in React, and in HTML a
  property of its element or an event it sends). A callback comes with its event, the
  event's `detail` as TypeScript writes it (`type`) and what React's callback is given
  (`react`, 2026-12-07: `onReady(handle)`, where the event carries `{ handle }`, which
  `type` alone left to be taken for React's argument). A need that is several things
  ("research", "media", a group's name or one of its `words`) is answered with what it
  covers, each to ask for by name (`covers`), and a kind of material in several entries
  ("newspaper": pages, their text, a search) with each. A need in a user's own clauses is
  found by its words' inflections and by words apart (2026-12-07: `stem` in `suggest.ts`,
  `together` in `capabilities.ts`), so "zoom locked together" is views in step, never an
  image's zoom, and "by collection" a field of the page's index, never the Collection
  part; but browsing a Collection given as the resource is browsing its members, the
  Collection part (`browsedIn`, 2026-12-18). A need of several words that matches
  nothing is answered with what the resource has, to ask for by name, never as a thing
  Clover lacks (`unknownNeed`, 2026-12-18), and "listen", "hear", "speech" and "talk"
  are sound, met by a video's sound too.
  `clover_compose_layout` checks a layout (the Viewer in a template, or parts in a Root, in
  the page's own `div`, `section`, `aside`, `header`, `footer` and `nav`) and writes it as
  a whole module (in React a component, its default export, `CloverLayout`, a file to
  save as it is, 2026-12-07, where it had been a bare statement of markup; in HTML the
  script that loads the elements, then their markup; a preview's code under its frame
  stays a statement, as every docs example's is), with the stylesheet it loads (`css`,
  2026-12-22: how the layout's words look, and its look), its install and each part's docs
  and size, one flavor a call, React
  unless the call asks for `html`; a layout that does not hold gets what is wrong at each
  place and how to put it right, and no code. `clover_export_layout` (Mat, 2026-12-21:
  "add export as an additional tool in our MCP. we should be able to export React code,
  Web Components, HTML, CSS, JS, and JSON. the there should be download features")
  checks a layout as compose does and writes it as files to save, download or commit,
  each its path, its media type, what it is (`about`) and its text (`export.ts`): a
  React component (`CloverLayout.jsx`) and web components for a page built with a
  bundler (`clover-layout.html`), each compose's code; a whole page that works by itself
  (`index.html`), loading Clover by its exact release from jsDelivr, titled by `title`, or
  by its heading where the layout writes that itself, and not written without either
  (`NO_TITLE`, 2026-12-30), with the room around a layout of parts, more of it where
  the window has more, and the ground a conversation shows it with (`pageOf`, `groundOf`;
  2026-12-21: until then a dark layout was a box on a white page), and as there, how its
  titles and words look and its look ("Layouts look as Clover's templates do", below), and
  no space beside a part with nothing
  to show (`emptyRule`, which the stylesheet has too: an element of Clover's with nothing
  in it still takes a gap on each side, where React's part leaves nothing); the layout's
  stylesheet (`clover-layout.css`), how its words look, its look and its own styles by
  class, which comes with the React, web components and JavaScript files, as each loads
  it, and holds their styles in place of inline ones, so a page whose policy refuses
  inline styles takes them (the Viewer in Clover's own look has none, and a note says so
  where one is asked for); a module whose `mountCloverLayout(element)` builds
  the layout in script (`clover-layout.mjs`, never `.js`, which Claude refuses to save);
  and the layout as JSON (`clover-layout.json`), its page's `title` and its `site` with it,
  which the tools take again as it is, so that file alone exports the same page
  (2026-12-21; a page brought back to be changed lost its title until then),
  with a file for each resource given as JSON, named by its type, and `annotations.json`
  for those its annotations are, with every format but the stylesheet by itself. The three
  a page online needs come first, `index.html`, `annotations.json` and
  `clover-layout.json`. `formats` asks for some (`EXPORT_FORMATS`), all by default, or for a
  `site` the page and the layout (`ONLINE`), and `link` among them is no file, but the link
  to send now (below). Where they are to be online is `site`
  ("An export says how it goes online", below). A resource given as JSON is written into each file,
  so a long one is written closely (2026-12-21, when a page of ten Canvases could not
  give its two files at once): in HTML in the quotes that need the fewest escapes, and in
  the JSON files, once the answer is past `ANSWER_ROOM`, a Canvas a line, then, for a
  `site`, read at its address by the layout's file and, only past that, by the page too
  (`readThere`), so that a page opens from a person's own computer for as long as it can,
  and with none, without the resource's own file, which the layout's file holds already, a
  note saying either. With a `site`, annotations always keep their file. Until what a page
  reads there is online, it says it cannot load it, or, where that is only annotations beside
  the work, opens without them and says nothing, so its `about` and the note say which
  (`shown`, `notYet`). Past
  `CONTENT_MOST` it fails, giving each file's size and the formats that fit when asked for
  alone. A page or code over no resource is refused (`NO_WORK`, 2026-12-30: each was
  written over the docs' sample book, unsaid), and `index.html`'s `about` asks for it to be
  opened once where it will be (`OPEN_ONCE`), as only a browser can tell that a work's own
  site refuses a page. Clover for MCP servers lists the files in the conversation, to download where the host saves files
  (its `AGENTS.md`, "An export's files are listed in the viewer app"). All three are
  read-only, the first marked
  `untrustedContentHint`. `clover_preview_layout` draws a layout, or a capability over a
  sample that has it, in the page's first example frame, and knows its page: given
  nothing, a part's page shows its part, and the Viewer's page the Viewer (Mat,
  2026-10-26). It changes that page and nothing else (`readOnlyHint: false`), and a page
  with no frame (Styling) is refused, naming pages that have one.
- An export says how it goes online (2026-12-31; Mat: "how would a layperson do this? how
  can clover mcp set them up for easy success here without being overly technical?").
  Given a `site`, a GitHub username and a folder (`nulib/great-wave`) or a folder's web
  address, its answer has `online`: `steps`, what to do in order, each with what to press
  and, where it has one, its link (`stepsFor`, `online.ts`), and `addresses`, each file's. `online` and
  the notes come before the files, as a long answer is cut at its end. The place is worked
  out and never looked up (`placeOf`), and what no page could be at is refused, saying what
  to ask the user for: a full name or an email in place of a username, one from an example,
  a site's front page, an address with a password or a query, one on a person's own
  computer, and a service that hosts no pages. The first note has the assistant say the
  address, ask whether it is theirs, and give the steps as they are.
  - What the layout holds whole takes its address there as its `id`, as IIIF has what is
    published named (`published.ts`; Mat: "we should always make sure the annotation share
    is available to them at whatever URI they will host. with github, we would know this."):
    a resource its file's; a Canvas an address in the folder, never a fragment, which a
    Canvas's id may not have; anything else in it, the file's and a fragment; and
    annotations `annotations.json#1` and on ("An annotation's number", below). What
    is given whole takes its file's address, a library's Manifest too, but in it only a
    stand-in is replaced (`urn:clover-mcp:…`, an id that is no address, an example's host),
    never a library's own id. An image and a published Canvas keep theirs (`keepsId`), as
    the one is where its tiles are, and the other what its Manifest and its annotations call
    it. An annotation's target names its
    Manifest, so a page of them opens by itself: the one the others name and the layout is
    of, where those are the same, and otherwise nothing, with a note (`unplaced`). The work is
    read for that only where an annotation names none and nothing given says whether the
    layout's address is a Manifest's (`workUnnamed`).
  - An annotation's number may have been cited, so it is never given to another where that
    can be told, and the answer says so where it cannot. Each keeps its own through later
    changes, and the next takes the one after the last ever given, which
    `clover-layout.json` keeps for each file, by its address (`numbered`), so that one taken
    out leaves its own to none. It keeps which numbers a file is without besides (`Numbers`,
    `layout.ts`), so that one gone since the last export is said, and said once: as runs of
    them (`runs.ts`), since one lost past the 500 it kept by themselves was not said
    (2027-01-01). And it keeps whether the page goes without the file (`off`), or left it
    where it was as it went to another place (`away`). So the layout's own file comes with
    annotations for a `site` whatever format is asked for (`keeps`): with a component alone,
    no file said that a fourth had been numbered, and the next was the fourth too
    (2027-01-01). By its address, as every export calls its annotations `annotations.json`:
    kept by that name, a colleague's page took the numbers a person's own had been cited by
    (2027-01-01). A new one has only a stand-in for an `id` until an export numbers it:
    given the next number before that, it took that of one taken out. Where nothing says the
    last given, it goes on from the highest there is, in another set of theirs by now or
    not. In a set never exported, one made in a conversation keeps the number it had there,
    so that exporting a set again as it is changed cites the same one; the last taken out
    and one added would give a number twice, so the answer says to go on from
    `clover-layout.json`, in the same conversation too. An assistant may begin again from
    the words all the same, as two of three did in a round of 2026-12-31, one with the file
    it had made pasted in front of it, and what had been cited as the beard's came to be the
    ear's. So where none of them had a number there before, a note says that they are
    numbered anew, and how to give each the one it has (`anew`, `numberedAnew`); and a page
    begun again, its annotations each with the `id` it has online, takes that page's file
    (`namesOf`), never a second beside it. A file holds the annotations it is given and no
    other, so a note says which of its numbers are missing (`missing`, `numberedOn`), and,
    where nothing says the last given there, that any other online will be gone, and that
    one taken out may have had a higher (`after`). One corrected by its `id` alone was
    written as the whole of its file, and no word said so (2027-01-01). One that has a
    number again by its `id` alone, which the layout says its file was without, is said too
    (`again`, `backAgain`), as an assistant that adds one may write the next number itself.
  - An export that would lose a file's annotations by mistake is refused, with what to give,
    as a note read once the files are made is read too late (2027-01-01): where the layout
    has the numbers of the file, and none of these has one (`begunAgain`), as when an
    assistant writes them again with no `id`, or gives the new one alone; where one is given
    beside the address of the file that it is in (`heldBeside`), which was then the whole of
    that file; and where two of a page have one `id` (`idTwice`). A set the page goes
    without is online still, as an export takes nothing down: that is said, once for each
    place the page is in (`off`, `offPage`), and no new set takes its file, a colleague's
    copy's among them. So is a set that did not go with the page to another place, by its
    address, unless the page's own Manifest has it still: a page went with one of two, and
    no word said that the other was left. And a page that comes back without what it left
    there says so, as what is online there has it still (2027-01-01).
  - A set that grows past what an answer holds stays in its file, by its address, with what
    is added in a set beside it, and the refusal says so (`inSets`, `export.ts`;
    2027-01-01). Told to make two sets of it, as of one that is not online yet, an assistant
    took a third out of the file they had been cited in, and was then refused the address it
    had been told to give. One that moves is exported a half at a time, and the second,
    which had no file there, is not said to be without what the first has in its own
    (`apartFrom`, `published.ts`).
  - Whose a page of annotations is goes by where it is (`ownFiles`, `isTheirs`; 2027-01-01).
    A person's own is in the folder of its `site`, or is a file the layout has the numbers
    of, or is on the same person's site on GitHub, and one with no `id` is the file its
    annotations have their numbers in, where that is one of those (`addressHad`). One whose
    `id` is no web address, a URN, is theirs too, as nobody has it anywhere. Anybody else's,
    given whole for a page of the person's, is a copy, and says so: its file has the address
    it was taken from (`via`, which IIIF's context defines for a page), whatever that page
    says of where it came from itself, a note has the assistant ask whether they may publish
    it (`copied`), and what the person adds, then or later, is a set of its own. Until then
    it was theirs from its first export. With no `site`, one that may be theirs, given whole
    or only named, is never added to, and a preview says what would have it so
    (`maybeTheirs`, `setApartUntil`). Nor does a new file take the name of one before those
    the layout knows, an `annotations.json` where it has the numbers of an
    `annotations-2.json`, as that may be online still (`namesOf`); nor does a set from
    another of the person's pages take the name of one that gave numbers here, unless some of
    its annotations say that they were in it (`mayTake`).
  - One published somewhere else keeps the id it has, and takes no number; a second of the
    same, or one moved from another address, takes one, and says in `via` each address it has
    had. In the person's own folder an `id` is kept only in its own file: put in another set
    of theirs, one takes the next number there, and has its own again if it goes back, as
    its `via` says (`keptIds`; 2027-01-01). A number goes with an annotation only as its
    whole set goes to another address: moved alone, one brought its number into a file that
    had given that to another, and what had been cited as the mast was the mountain. And an
    `id` at nothing an export writes there (`…/annotations/1`), which a model makes up, is
    only a stand-in (`isNowhere`).
  - Given another `site`, a layout's sets go with it, each under the name its file had, with
    the numbers it had, which are kept for the old address too, so that one that goes back
    goes on from them, in the file it had there, whatever it was called since. Of several
    sets with some of what was in one file, it goes to the one with the most (`namesOf`): by
    the name a set had elsewhere, or as one mark of another was in it, a page that went back
    left the address people had cited to a file no change would reach, or gave it to another
    set (2027-01-01). A number that was another's at the address it goes to is not its own
    for having it where it comes from, and it takes the next (`keptIds`): a mast was the
    fourth at a page's first address, a flag at its second, with the mast taken out; and
    back at the first, the flag had what the mast had been cited by (2027-01-01). One that
    it only names, by its address, would be left where it was: with a name one letter off
    put right in `clover-layout.json`, as the export's own note had it, the page went to its
    new address and read a stranger's. So that is refused, saying to give the file's JSON in
    its place, or how to have it read there (`leftBefore`, `leftThere`).
  - The page has a copy of its annotations wherever an answer has room for it, so it works
    from its folder, and a line under what it shows links to them, "…, as IIIF data"
    (`annotationsLine`). A layout brought back that only reads them there keeps that link,
    and the step that shares them (`filesThere`). The React, web
    components and JavaScript files read them at their address, and with no `site` have
    them whole.
  - What a file's `about` says of putting it online is in sentences of its own, so a file
    that would show nothing there is said to be what it is without them (`aboutKept`).
  - With no `site`, there is a link to send now, `online.open`, which opens Clover's Viewer
    on its own site and never the layout, as its note says: to the work, by its address or
    by the content state that says where in it (`linkTo`), or, where the layout has
    annotations, to those over the work, which the link holds, if they are in one set and
    fit in 2,000 characters (`linkCarrying`, `carried.ts`, `LINK_MOST`; Mat: "keep in mind
    that browsers have a 2000 character limit. large annotation pages and manifests would
    easily go beyond things."). A note says what to ask for to go further, and why where
    there is none (`linkOf`, `linkSaid`). `formats` of `link` asks for it alone, with no
    file and no title, and is refused, saying why, where there is none; a page asked for
    alone has it too, as an assistant asks for a page to have something to send. With a
    `site`, the link names their address, so it is as short however many they are. That
    there is a link at all is said where an assistant looks first: in the tool's
    description, the server's instructions and the preview's own answer (`SHOWN`,
    `packages/clover/mcp/src/preview.ts`). Asked "How do I send her this? I don't want to
    sign up for anything.", one that had read none of it said that there was none, and never
    called the export; another offered a page it could not make, at an address GitHub has
    none of. So the last two say to call it first, before any answer. That the folder's name
    is the assistant's to choose, never one more thing to ask, is in what `site` is and in
    the note that a link comes with (`linkSaid`). For several works, one link opens one
    alone, and the answer gives each its own. Annotations that say they have an address,
    where no `site` is given, are said to (`named`), with the link that opens them from it,
    as one that holds them is a copy, and soon an old one: but where that address, or their
    work's, is one that no other site may read, as a server finds out (`unnamed`).
  - What another viewer needs is said beside every file of annotations (`OTHER_VIEWERS`):
    few but Clover open annotations by themselves, so whoever runs it names their address on
    the work's Canvas, in a Manifest of its own (Cookbook 0269). Asked what to send a
    colleague, both models that were said that any viewer opens them (2026-12-31).
  - A work that nobody else's browser reads by its address has no link, and a page of it a
    note (`unreadable`, 2026-12-31): one at `http://`, which no browser lets a page at
    `https://` read, or one that only the person's own computer or network answers for
    (`isNearby`). A conversation shows both, as the server reads them, so nothing on screen
    says that the page would open on an error. It is said once, why and what to give in its
    place (`give`), and asks for nobody's username, as no address would help. Annotations on
    such a work, or for a `site` at `http://`, have their address to share and no link that
    opens them in Clover (`opensOnline`). Those a page reads at such an address beside its
    work are said too (`unmarkedNote`), as it shows the work alone, with no word of them
    (2027-01-01).
  - An address that says whose it is is a person's: Clover's log and its site's counts keep
    a service's name and never the rest (`personal-sites.ts`).
- A need is read as a person says it (2026-12-22, after 180 requests worded by agents who
  had never seen Clover were put to 4.16.5: "a timeline of the strike" came back as the
  part that plays a recording, "right up close" as Rights, and "who took it and when" as
  nothing):
  - A word that asks for a thing counts wherever it is said (`words`). One said of the
    thing itself (a photograph, a book), or with other senses (a pin), counts only where
    the need says nothing else, or names it beside a format (`passing`): "compare two
    photographs" is comparing alone. A word of several senses is told by what else the
    need says (`together`): the bullhorn rotated is a model turned, the page rotated the
    Body's control.
  - Clover's names that are everyday words (Next, Position) are found only as the whole
    need (`ALONE`, `suggest.ts`), and a plural never by a singular that is another word
    ("right there" is no Rights, `PLURAL`). A language is known by its name, in English
    and as it calls itself, both the platform's (`Intl`), with no list kept. A translation
    is of the work's own text, unless the interface or the site is said with it, or its
    captions (2026-12-23): it was the site's languages until then, so a manuscript shown
    beside its English was said to have no place for one.
  - What Clover has nothing for, though one of its own words is in the need, is said to
    be so, with what the page does in its place (`BEYOND`, `capabilities.ts`): a timeline
    of events, what visitors write or send, and captions made by machine. It is an
    answer's `unknown`, so no agent builds on a part that cannot do it.
- A part that reads only its own kind of child holds nothing else (`heldBy`,
  `layout.ts`; 2026-12-21): a Split its SplitPanes and SplitHandles, a Panel its Tabs, as
  `INSIDE` (`catalog.ts`) has them, so a holder it gains is held too. Until then a Split
  of plain elements was answered `ok` with no note, and its picture was 124px wide in a
  window of 1200, or nothing. A Split is put right, with a note at its place that says how
  to write one: each side in a pane, a handle between, the share `SIDE_SHARE` gives on
  what is beside the view, or the width its element asked for, and its panes taken out of
  any element around them; a handle with no pane on each side is left out, and so is one
  size where every pane has one, the view's, as 60% and 40% with a handle never fit. It is
  never refused, so a `clover-layout.json` saved with such a Split comes out whole. A
  Panel holding what is in no Tab is refused, with the Tab to write, as a tab's name is
  the page's to give, as an Inset's is (`NEEDS`). So is a Tab with no `label`, or a blank
  one (nulib-ds/clover#540; 2026-12-30); one with no `value`, or another's, is given its
  own from its label, with a note, as that is none of the page's words (`toldApart`): until
  then React's Panel never opened the first, and had the others open at once. A Split with
  one pane, with no handle, or with no size is left as it is: each lays out.
- A part that takes one element holds one (`oneElement`, `layout.ts`, for what `HOLDS`,
  `catalog.ts`, gives as `"one element"`; 2026-12-22): a ReadMore, whose React part takes
  one child (`React.Children.only`) and whose element marks its first. Several are put
  right, in a `div`, with a note at the place that says how to write it, the cut in the
  `div`'s own `style`, as a layout has no CSS of the page's: a ReadMore opens it there
  since the same day (`ReadMore.css`). Until then several were answered `ok`, and React's
  code threw. A part by itself is one element, and is left as it is, one that waits for the
  resource too. With nothing in it, it is refused. The docs draw a lone child by itself, as
  the code gives it, never in a list of one, at which React's throws too
  (`DrawnLayout.tsx`).
- A story that moves its picture is a list (2026-12-22, Mat: "I'd like one that also does a
  scrolltelly (information load / blog like post)"): a Body, then its Passages, each some
  words of the page's own and the place they are about (`Passage`, `target`), which the
  Body goes to as they are read. The engine sets the two together as the layout is written
  (`told`, `space.ts`): what is from the view to the first Passage in one box, which the
  sheet holds in sight, and the Passages in the next (`STORY_CLASS`, `sheet.ts`), over
  their words in a window under 60rem wide and beside them in a wider one. So a layout
  given back stays the list it was given. A target that is no place as IIIF writes one is
  an error (`PLACE`, `layout.ts`), the server's preview holds each to the resource, its
  Canvas and its size (`placeAt`, `packages/clover/mcp/src/places.ts`), and a note says
  where the Passages are apart from the view, in a Split's pane or before it
  (`storyNotes`). A passage's title is a heading one level under the work's own, and never
  taken for it (`passagesTitled`, `inPassages`). Asked for a story, `clover_suggest_layout`
  starts from one to fill in (`storyToTell`, `arrange.ts`): "…" where its words go, a place
  to change, and the credit. What a need says a story is about is its subject and no part of
  it ("a blog post about this map" brings no Map). A story may move among several works
  (2026-12-23, when one asked for across three prints had no way to be told): a Passage
  names the Manifest it is about (`manifestId`), and those after it keep to that one until
  another is named. So a story asked for over a Collection, or over annotations on several
  works, starts from one that names a work for each passage, with the credit under the
  view, where it is always the work's in sight. One given no resource of its own opens on
  the first work its passages name, and a note says so (`firstWork`, `layout.ts`). What is under the view in a story shares its
  room and stays in sight with it (`HELD_CLASS`, `sheet.ts`): the words under it, the
  work's credit say, have 38.2% of it at the most, half that beside a pager or a strip, and
  scroll in a box of their own, and the view has the rest (`underView`, `HELD_WORDS_CLASS`; 2026-12-24, when a library's credit took
  all of the view's height on a phone). The server's preview reads
  each work a story names, twelve at the most (`MOST_WORKS`), and holds each place to its
  own.
- A resource given whole is held to having something to show (2026-12-23): a Canvas in it
  with nothing painted on it, as one a model names by its `id` alone, as if Clover read it
  from where it was published, is a note at the resource (`wholeNotes`, `layout.ts`),
  never an error, as a page may be blank on purpose. A layout whose view is its first
  Canvas, with nothing that goes to another (`staysAt`), is a note at that view with its
  code and its files (`wayOnNotes`), said of a work with more than one Canvas, as neither
  reads the work; the server's preview, which does, says it outright. JSON that is no
  resource Clover opens is an error, with what it does open (2027-01-01): a page of it
  opened on one.
- Nothing a call gives goes unread in silence (2026-12-21): a key a tool, a layout, a node,
  a place or an annotation does not take is an error at its place, naming what is taken
  there and, where it belongs elsewhere, where it goes (`unread`, `hinted`, `layout.ts`;
  `argumentsOf`, `run.ts`), never a note, which models pass over. So is a part put in one
  that shows none of it (`HOLDS`, `catalog.ts`). Until then each was dropped and answered
  `ok`, and a mark meant for a region went on the whole Canvas. Two are no error: a `style`,
  or a part's own prop, beside `part` or `element` is read as one of its `props`, with a
  note, as it can mean nothing else; and what a host adds to every call of its own (n8n's
  `sessionId`, a name that starts with `_`) is passed over. Annotations a layout is given, a
  Root's or the work itself (`resourceRead`, `layout.ts`), are read as Clover reads them
  (`annotationsRead`, `annotations.ts`; 2027-01-01), held to its own reader by
  `annotations.test.ts`. Where all one lacks is a word IIIF has every one say, a page's
  `type`, an annotation's `type` or `id`, a Presentation 2 list's context, or a page in a
  list is its JSON's text, it is put right. So are its words where no body has them, in a
  preview's `text`, a `value`, a `label` or a `body` that is only text, in one language or
  several, and in each item of a Choice (`worded`), but for a `body` that is an address, an
  ARK or a DOI as much as a web one, as IIIF has it, which a word of a person's own before a
  colon is not (`artist:Hokusai`, `isAddress`): a model that has just given a preview its
  few words writes one so in a page too, and it was published and never listed. One that
  says nothing of what it is on is refused with how IIIF writes it: in a page with a `type`
  it was published with nothing in it. So are an AnnotationCollection with `items` and no
  `first`, and two pages with one address that are not the same (`givenTwice`), as a page
  put right beside the one it was to replace.
- A layout's own words are read as Clover reads them (`words.ts`; 2026-12-23): Markdown only
  in a `Value` whose `format` says so. A model writes Markdown by habit and leaves the
  `format` out, so a `Value` with marks nobody types for anything else (`**`, a work's title
  in `*`, a link, a heading, a list) is given it, with a note. What would still show as
  typed, or be dropped, is a note with what to write instead: Markdown in a part that reads
  none or in an annotation, a tag among plain words, a link with no whole address
  (`fuji.html`, which Clover follows no more than IIIF allows it), what Clover's Markdown has
  not (`NOT_IN_MARKDOWN`) and what IIIF does not allow of HTML (`KEPT_TAGS`), both held by
  `words.test.ts` to the package's own Markdown and sanitizer, each said once however many
  words it is so of.
- Comparing is resources side by side (2026-12-06): a layout takes `resources`, two to
  four addresses (`MOST_BESIDE`: each loads apart, and a browser keeps only so many WebGL
  contexts), in place of `resource`, and is written once for each, in a Root or a Viewer
  of its own, in a grid that stacks where the page is narrow (`besideOf`, `several.ts`;
  WCAG 1.4.10), as many columns as there are works and never a spare one, each moved and
  zoomed apart. `compare` in `capabilities.ts` says what else
  comparing is in Clover (Canvases side by side in one view, a Choice's images, annotation
  sets shown or hidden) and names two samples (`resource` and `beside`, Hokusai's Great
  Wave and Fine Wind, Clear Morning, as Understory publishes them), which a preview of it
  shows. `title` is the heading over them, and `context` a line about each, under its view
  (`several.ts`, 2026-12-30, after Mat's "I'd like more narrative context for these in the
  future. why are these four slides here?"): a person sees what they are together, and why
  each is there. Each is titled, so one is told from the next: side by side, two views read alike
  to assistive technology (each a figure, its controls named the same) until a heading
  tells them apart. A layout of several in Roots with no Label as a heading gets a note
  saying so with its code (`TITLE_EACH`, `layout.ts`); a preview gives its Label a heading
  at its frame's level and says so; the Viewer titles itself. Clover for MCP servers'
  preview numbers each view by its place too, "1 / 2", shown over it and read as its
  name, as it does places in one resource: its Root or Viewer so named, which adds the
  number to each landmark in it ("Items 1 / 2"), so a list of landmarks tells one view's
  from the next, where the titles alone would not (Mat, 2026-12-18: "Yes, number them",
  then "Number each view"; `numbered`, `packages/clover/mcp/src/preview.ts`). A
  suggestion for a need that is comparing starts in that shape (2026-12-07): its layout
  has `resources`, the two samples, with a note to put the resources chosen in their
  place, and no Split, whose panes are one Root's.
- Layouts are fitted to a question (2026-12-12, Mat: "Start phase 4"; the plan's fourth
  phase): `fit.ts`, plain data in, a layout out, from what was asked (a need's words,
  words to search for), what each resource has (`hasOf`), how much there is, and the
  frame (a Split goes by its own width). Its rules are in its header, each a worked
  question in `fit-questions.ts`, held by `fit.test.ts` and drawn on `/test/fit`: the
  Body beside Annotations, Search (its words filled in), the Transcript, the Map or
  Contents where it is asked for and the resource has it, two or more of them in a
  Panel; a page beside its own words, half the width each (`READ_SHARE`, `arrange.ts`;
  Mat, 2026-12-22: "we need one for a book/document with transcript side by side"), the
  words where the resource has them: the Transcript for a text file, Annotations for a
  transcription or a translation of whole pages, and the Transcript for text on regions of
  a page, as OCR is, which it shows since 2026-12-23 (`textSide`);
  its record beside it, as text of its own, where it is asked for (2026-12-22:
  whole, the capability `record`, for "its details" or "what the library says about it",
  or its facts alone, `metadata`, for "who made it and when" or "the catalog record"),
  with its credit always, or in that Panel's About; annotations made to answer the
  question, first beside it whatever else is asked, over that record's summary, facts and credit
  (`annotated`; 2026-12-30, Mat: "why are these four slides here?"; "What an answer says
  is beside the picture", `packages/clover/mcp/AGENTS.md`); two to four resources a Root each,
  side by side, the Body over what was asked for in a box that scrolls; a Collection, or more than four (one Collection made of
  them, `gatheredOf`, `collectionOf`), in the Gallery; a long paged document in
  Document; else the Viewer, in Document where it presents a resource, which gives what
  it shows a wider view, and in Default where it opens at an answer (a place, a content
  state), which Document cannot yet (`PRESENTING`, `ANSWERING`;
  Mat, 2026-12-18: "MCP should lean toward the Document viewer rather than default for
  MCP responses that do not require composing"). Annotations given as the resource
  (2026-12-12, Mat: "yes build fit rules", then, judged on `/test/fit`, "keep them")
  are shown where Clover opens them, whatever is asked: georeferences alone, the Map by
  itself, every image over one map; on two Manifests or more, the Gallery, a cell for
  each, each opening in its Manifest; on one, the Body beside Annotations; an
  AnnotationCollection is told by its first page, which its caller reads
  (`structureRead`). A Collection is the Gallery,
  whatever is asked of it. A need a resource cannot meet is said, never drawn as an
  empty box, by `clover_suggest_layout` too, of any resource it reads (`unmet`, 2026-12-30:
  until then it answered that a map was handled for a work with no place), and one that what
  Clover reads only as it opens may meet (a Collection's
  members, the Manifests annotations are on) is said not to be known, never to be
  missing. One for words of the asker's own, a story's or an introduction's, is said to be
  theirs to write, with the part it goes in (`YOURS`; 2026-12-22), as no resource has them.
  Clover for MCP servers' preview fits with it (`needs`, `search`,
  `resources`, or a resource by itself), and `clover_suggest_layout` gives the fitter's
  layout where a resource's kind decides it (a Collection, annotations, a book to read;
  2026-12-18) and arranges what it places the same way (`arrange.ts`): the title over a
  Split, the Body and Items as a pager in its first pane, what sits beside it in its
  second, the golden share of the width (38.2%, between 14rem and 24rem), scrolling in
  itself. Where the two do not fit, as on a phone, what is there to read goes under the
  Body, a long list in a box that scrolls (`readUnder`, `nodes.ts` and `space.ts`;
  2026-12-30: it was behind the toggle, with nothing on the page to say so). It is a rule
  of the stylesheet these layouts come with, never of `Split`, which floats a pane that
  does not fit or hides it, by Mat's decision of 2026-12-04, and a pane with a `float` of
  its own is left to it. That pane has a toggle among the Body's controls, and its handle dragged past
  half its narrowest shuts it (Mat, 2026-12-12: "lean into building panes with visible
  toggles and ones that can be dragged to close using the split."): a `PanelToggle`
  naming the pane by its `id` (`toggleFor`), whose state React's code holds (`open`,
  `hidden`, `write.ts`; `toggledIds`, `layout.ts`) and HTML's element keeps itself,
  named Clover's "More information", in Clover's interface language (Mat, 2026-12-12:
  "Keep it"). A box that scrolls holds Clover's lists and the Panel, whose radios and tab
  panel take focus, or a work's record, whose words take none, so the box itself does,
  named "Details" (`reachable`, `space.ts`; 2026-12-22: Safari never gives a box that
  scrolls focus, nor did Chrome before 130; WCAG 2.1.1).
  A Panel of sections opens on the first asked for (`value`, `sideOf`), which its element
  takes as where it opens, and which React's `Panel` holds as given until its page
  changes it. A layout has no callbacks, so React's code writes
  a prop that says where a part opens as the part's `defaultX` (`reactProp`,
  `catalog.ts`; 2026-12-19, when a component saved from that code had tabs no press
  changed, by pointer or by key: WCAG 2.1.1): the Panel's `value` as `defaultValue`, and
  the Root's `canvasId` and `manifestId` as `defaultCanvasId` and `defaultManifestId`,
  which as given held the view to one Canvas. Each opens there and leaves the part its
  own state; a layout names each as before, and HTML's attribute is as it was (`value`,
  `canvas-id`, `manifest-id`). `write.render.test.tsx` runs the module React's code is,
  with the package itself, and presses. The flavors opened such a Panel differently
  until that day: React's Panel, holding its own section, opens Search as a search
  runs, a layout's own `searchQuery` too, and Contents as a Range's region is picked
  (Mat, 2026-10-26 and 2026-10-28), where the element, given `value`, stayed on the
  section it named. Put to Mat, he chose "Match React": `<clover-panel>` gives its Panel
  `value` as `defaultValue` too (`packages/clover/AGENTS.md`, "The containers"), so a
  conversation's view opens as the code saved from it does. A fitted Panel still names
  the first section asked for, and the fitter says where a search its layout runs opens
  it, on Search (`OPENED_BY_SEARCH`, `fit.ts`), never "opened on" a section the search
  takes it from. A suggestion names each such prop as React's code writes it too
  (`react` on the prop, `PropInfo`), and the check reads React's name with no note.
  React's code also gives what React's part needs that a layout cannot say (2026-12-21,
  on Mat's "fix all of the remaining issues"): a `closable` Panel, which React's `Panel`
  has no prop for, an `onClose` that does what the element does as it closes, hiding
  what a `PanelToggle` shows, the Panel or a node around it, by that toggle's state, else
  the Panel itself, by state of its own (`wireClosers`, `write.ts`), HTML keeping
  `closable` (`htmlOnly`, `live-code.ts`); and an Inset, which expands only as its page
  says, state of whether it is expanded, set as it is pressed (`onExpand`), and an
  `expandId` where the layout gives none (`wireInsets`), while HTML's code sets the
  attribute as `clover-expand` comes, a module script after the markup, as Map's page
  does (`INSET_SCRIPT`, `CodeTree.after`), and Clover for MCP servers' viewer app does
  the same in a conversation. A layout gives an Inset's `label`, its expand button's
  name (`NEEDS`, `layout.ts`). The docs draw a layout as that code works
  (`docs/components/Clover4/DrawnLayout.tsx`: an agent's preview, `/test/fit`, and what
  AI + MCP shows for a call): each prop by React's name for it (`asReact`, by
  `reactProp`; 2026-12-19, when a tab pressed in a drawn layout showed nothing), and what
  the code holds as state held there, a toggle's pane, a Panel closed and an Inset
  expanded (`useHeld`). What the writer gives React's code next, give it there too; the
  docs' e2e suite presses each (`agent-tools.spec.ts`).
- Layouts look as Clover's templates do, by themselves (Mat, 2026-12-22: "I'd like to
  improve clover mcp's ability to style. this should follow some of our basic rules from
  the default, document, and gallery components. it should be grounded, legible, white
  space focused. use splits/panes when necessary. should adopt color, should adopt fonts.
  there should be obvious hierarchy and relationships between components. use spacing to
  suggest this as golden ratio spacing in clover does."; and 2026-12-18: "we need to
  respect the golden ratio spacing using in document and default templates unless
  explictly told not to. this should just be a skill that clover mcp utlizes by default
  when composing."). The engine does it as a layout is written (`treeOf`, `write.ts`) or
  drawn (`DrawnLayout.tsx`), so a conversation, `/test/fit`, a docs preview, the code an
  agent saves and an export look alike, and a layout given back stays as short as it was
  given. `llms.txt` and the package's guide say so (`composeRules`, `rules.ts`). Four
  parts:
  - Its spaces (`spaced`, `docs/lib/compose/space.ts`, held by `space.test.ts`), each
    Clover's own property, never a figure, in the layout's own styles. How far apart two
    neighbors are is what they are to each other (`between`; `packages/clover/DESIGN.md`
    §3: the closer two things are related, the smaller the space): `xs` one of a record's
    links and the next; none a pager and the view it moves, which keeps room of its own,
    and a record's facts, which are rows; `s` a title and its summary, the page's own words
    and those beside them, a picture and its title, or a layout's own Previous, Position and
    Next, in one row under the view; `m` the view and its strip or its caption, the page's
    own words under it among them, and a title or a summary and the facts under it; `l` one region and the next; `xl` one work and the next, side by side (`besideOf`)
    or one under another, farther than anything of one is from the rest of it. Side by
    side, in a grid of the layout's own too, each view starts where the next does, however
    long the titles over them (`inTwoRows`, two rows of the grid around them, `subgrid`).
    Neighbors nearer than their region is to the next go in a `div` of their own
    (`GROUP_CLASS`), so the code says what belongs together too. The view leads: what sits
    in a pane beside it takes the golden share of the width where no pane says its size
    (`golden`), never the half a Split gives each. What sits in a pane beside the Body is
    `--clover-inset` from it, on its side (`paddingInlineStart` after it,
    `paddingInlineEnd` before it, so a page read right to left turns it), clear of the
    area the bar's handle takes to grab (`Split.css`, WCAG 2.5.8), while the Body runs to
    the bar; a Panel keeps its own inset, and what sits with it in its pane takes the same
    at its sides. A box of words with a ground of its own, a pane or the Root too, keeps
    that inset inside its edges where it is given no padding (`grounded`). A pane of lists,
    of a work's record or of a story the page tells (`STORY`) scrolls in itself, as tall as
    the view beside it, and a description in a box that scrolls is given whole, where
    Clover's Summary shows five lines. A box that scrolls, is
    held to a height or is shown and hidden by a `PanelToggle` is spaced in a `div` inside
    it, as a column would shrink its parts, or keep it shown. Told otherwise, it holds: a
    box whose `style` sets a gap is left as it is, and so is one whose `display` is neither
    flex nor grid; a flex or grid one takes the gap alone; and a margin or a padding is
    kept, and says where a box sits, never how far apart its parts are. What is held in
    sight as the page scrolls, or is as tall as a share of its box, is never put in another
    box (`keepsPlace`). A style's name may be React's or CSS's (`marginTop`, `margin-top`),
    and is read, and written, as either (`reactProperty`, `live-code.ts`). Parts with no
    Root have a box that stands for it (`boxed`), their column, which the stylesheet finds
    their words and their look by (2026-12-22: until then such a layout's code wore
    neither), and each work's title is the Label over its view (`titlesAlone`,
    `layout.ts`). The Viewer spaces its own, in its template.
  - Its words (`packages/clover/mcp/src/sheet.ts`, plain text the engine, the server, the
    viewer app and the docs share): titles of regular weight, a golden step a level; text
    held to a measure, about 75 characters; a record's facts as rows on hairlines, the
    label small, its value beside it on one baseline where there is room; credits and links
    smaller, a row of their own in line with the values over them; no frame, fill or
    shadow. Type is the page's and never a part's (Mat, 2026-11-01: "leave size to the
    page"), so it is a stylesheet in Clover's layer, which any rule of a page's comes
    before, held to the layout by its class (`LAYOUT_CLASS`): `clover-layout.css`, which
    `clover_compose_layout` gives as `css` and its code loads (`CodeTree.sheet`), a page of
    its own having the same rules for its titles (`PAGE_RULES`). A size, a color or a width
    a layout gives a part holds in HTML as in React: there the part's element has it, so
    what the part shows takes its element's (`sized`, `HEADING_IN`). A height is the same:
    a Panel, a Map and a Thumbnail given one have what they show held to it, the Panel
    scrolling inside (`fitting`, `space.ts`; `FITTED_CLASS`), and a view by itself, which
    fills what it is in and in React has no size of its own, goes in a box in React's code
    as in the docs' pages, with the height its element has in HTML (`FILLS`, `catalog.ts`;
    `boxed`, `live-code.ts`): until 2026-12-22 a Canvas in that code was 0px tall. A view
    alone in a box that has a height, the Root too, fills that box, with no other around it
    (`fitting`; 2026-12-23). And none is left with no room (`room.ts`, the rules in its
    header; 2026-12-23, when 34 of 84 everyday ways of placing a view showed no picture, or
    a sliver of one): a view keeps a height where its box gives it none (`VIEW_HEIGHT`), and
    a least one where others leave it little (`VIEW_LEAST`); in a row it leads by the golden
    ratio, and goes over what is beside it where the two do not fit; and a list or words
    beside it in a box held to a height scroll there. A height that came to nothing is a
    note (`roomNotes`), and a view whose class is the page's is marked for the stylesheet
    (`VIEW_CLASS`). What a node is, for both, is `nodes.ts`, where what is asked of a node
    again and again is told once (`once`), as a layout deep enough was asked about so often
    it held a server for minutes: a new question of a node and all in it goes through it. What a
    layout centers is centered whole, though its lines are held to the measure
    (`CENTERED_CLASS`), and what a toggle hides stays hidden, whatever `display` its box
    has. A link the keyboard is on is ringed in its own color (`ringRule`), as a browser's
    own ring may not show on a site's ground (WCAG 1.4.11). What only some layouts need is
    in a file only where its layout has it, by the class the engine marks it with
    (`MARKED_RULES`, `marksIn`). The work's title is a
    heading, `h2` on a page of someone else's and the `h1` of one Clover writes, where the
    layout chose no element for it (`entitled`, `layout.ts`; `titling`, `export.ts`), and a
    page exported with none is said to have none (`UNHEADED`). An
    export's own styles by class leave a Body's, a Split's and a pane's in React's
    `style`, as those parts write their own there and a class would lose to it
    (`STYLED_INLINE`, `export.ts`).
  - A look, only where the person asks for one (Mat, 2026-12-10: "only switch clover
    colors/fonts/stylings if requested suggested as part of prompts."): a layout's
    `styling`, `theme`, `accent`, `background`, `text`, `font` and `titleFont`, resolved
    and held to WCAG's contrast (`look.ts`), and worn by its stylesheet
    (`stylesheet.ts`), one ground around several side by side (`LAYOUTS_CLASS`), and a
    Viewer by a class of its own (`LOOK_CLASS`), so no rule for a layout's words reaches
    into a template. A color asked for by itself, with no ground and no text of its own,
    shows on the work's title (`isAccented`, `stylesheet.ts`; `TITLE_COLOR`, `sheet.ts`;
    2026-12-22, when a library's green colored only its links, and a view with none showed
    no green at all): where a site gives its ground or its text, its titles are in that
    text. On a ground of a layout's own that Clover's colors do not read on, a band of a
    library's purple, its titles, its links and the format after one are in the color of
    the words around them (`coloring`, `space.ts`; `ONE_COLOR_CLASS`), and a part in it
    with a ground of its own, a view, keeps Clover's. A text color from the wrong side of its
    ground, white on yellow, gives way to Clover's own text at its clearest, never to a
    gray that barely reads. What Clover mixes from its palette by a share it checked on its
    own colors alone, a row that is chosen, the words a search found, an annotation's
    edges, takes a color a site's own palette is held to (`paletteRules`). It goes with the
    layout, so what is shown, saved and exported wears it, and the open fonts it names load
    (`packages/clover/mcp/src/fonts.ts`), before the browser's own where one cannot.
  - What it says, and leaves as it is: a color of a layout's own that its words cannot be
    read on, with the parts that keep Clover's colors whatever is around them named
    (`colorNotes`, `contrast.ts`), a color read however CSS writes it (`color.ts`, whose
    test holds it to what Chromium, Firefox and WebKit make of each) and one that cannot be
    told, a picture or a variable of the page's, said not to have been checked; and a list under the view or in a row beside it, which
    takes the view out of sight as it is read, with the Split to write (`listNote`,
    `layout.ts`); and a title only in a pane that floats beside the view, which a phone
    shuts until its toggle is pressed (`TITLE_IN_PANE`). Each is a note with the code. Such colors were chosen for a page, which
    is light: where they read there and not on a dark one, a conversation and the docs
    show the layout in light, whatever their theme (`readsInLight`).
- What a page builds with Clover is answered with Clover, and with what is the page's
  (Mat, 2026-12-07: "fix the tool gaps so agents will lead users to to clover for this
  type of answer", of a research tool that facets many collections, picks items in a
  gallery and compares them; until then "faceted filtering" came back as the Metadata
  part, "search across collections" as Content Search and "multi-select" as Items, with
  no word of what Clover does not do). Three capabilities in `capabilities.ts` say it,
  each for research: `discovery` (Items alone over the resources a page's index gives
  it), `selection` (cards of the page's own, pictured by Thumbnail and titled by Label,
  the choice a checkbox, since Items' items are links: WCAG 4.1.2) and `sync` (views kept
  in step through each Body's handle, checked against the build on 2026-12-07). Each
  says what the page itself does (`page`: the index and its facets, the choice, which
  view leads), so no answer claims it for Clover, and names what only code gives its
  parts for it (`code`, by part: Items' `items`, `renderItem` and `onSelect`, Body's
  `onReady`), which comes whole with the need, a callback with its element's event and
  what React's is given. `llms.txt` and the package's guide say each with its `page`
  after it.
- Cut, and kept out (Mat, 2026-10-26): searching or fetching the docs (`llms.txt`,
  `llms-full.txt` and each page's Markdown give them), listing parts, checking support and
  describing a resource (`clover_suggest_layout` answers all three, and
  `clover_compose_layout`'s errors list a part's props), checking code (an agent composes
  again; a JSX parser in the browser would weigh more than it helps), setting a template
  or opening a resource in the Viewer (a Viewer layout is one compose writes and preview
  draws), reading the Viewer's state (it would hand agents the samples' content), and
  `show_capability` (folded into the preview). Fold a new helper into one of the four, as
  a new input or a new answer; a new tool needs Mat's agreement, as the export had
  (2026-12-21).
- Every agent on the page reads every tool's schema, so each stays small: part, template
  and capability names, never every prop (props come back from `clover_suggest_layout`, or
  in `clover_compose_layout`'s errors). Each description says what its tool is for and
  when to call it, in plain, positive words, and leaves each parameter to its own
  description, as Chrome's best practices for WebMCP advise (as updated 2026-10-30, read
  2026-12-06: precise verbs, raw user input taken as given, checked strictly in code and
  loosely in the schema, the agent trusted rather than walked through steps). The order
  they go in (suggest, compose, export, preview) is "Start here" on the first, and each
  parameter that takes another tool's shape names that tool. The first opens with what
  Clover shows and what it has for research (2026-12-06), and the second gives a layout's
  shape and how it nests (2026-11-22), all within what Chrome advises an agent take (its
  "Secure tools" guide: 500 characters a description, 150 a parameter's, 30 a name; past
  them, agents' guardrails may cut them), held by `tools.test.ts` (`DESCRIPTION_MOST`,
  `PARAMETER_MOST`, `NAME_MOST`). That guide's 1,500 characters an answer is not kept: a
  suggestion runs from about 2,000 characters to 15,000 (2026-12-06), by Mat's own rule.
  Answers are clear before they are small (2026-11-22: "clarity and efficiency", over
  size): a suggestion gives each part it places whole, every prop with
  what it does, so one call is enough to set them, and names what else handles a need
  with its docs; it never says a thing twice (a IIIF property's capability is its part's).
  Each part comes with what it is for (`use`, the use case its docs page's lede ends on),
  and every suggestion offers the Viewer beside its layout, each template with its use
  case, docs and size (`viewer`), so an agent can tell whether a template fits before it
  composes; a Viewer layout's code comes with its template's (Mat, 2026-12-02).
  A tool answers in plain data, which WebMCP serializes as JSON, a failure too (`ok:
false`, and what is wrong, how to fix it), never a thrown error (`run.ts`).
- What a tool says comes from what Clover already states: the element specs, the docs'
  menus, `sizes.json` and the docs' own code writer (`live-code.ts`), so its code, in
  either flavor, is what a reader copies from the docs, and its sizes are the build's
  (`write.test.ts` holds the module `clover_compose_layout` writes). Any text a layout
  gives a prop or a style reads back as it was given, in both (`live-code.test.ts`
  compiles the one and parses the other; 2026-12-21): JSX has no escapes in an
  attribute, so a phrase in quotation marks written as JSON has it broke the component,
  and a font's name in quotes ended HTML's `style`. Kept by hand, each
  small and held by a test that fails saying what to add: `capabilities.ts` (what Clover
  handles, in a reader's words, the parts for each, and a sample from
  `part-demo-resources.ts`), `use-cases.ts` (what each component, template, the Viewer
  and the Root is for, each the sentence its page's lede ends on, which
  `use-cases.test.ts` reads from the page), in `catalog.ts`, `ENTRY`, `INSIDE` and
  `DOCUMENTED_ON`, and in `suggest.ts`, `PANEL_SECTIONS`, the sections a Panel shows by
  itself, held to the package's `PanelSection` (`catalog.test.ts`).
- The engine, `docs/lib/compose/`, is plain modules, no React and no DOM. A page carries
  only the tools' definitions, written on the server from the catalog (`agentTools()`,
  which `app/layout.tsx` hands to `AgentTools.tsx`, and `llms.txt` lists under "Tools for
  agents"), and the code that registers them. What they do (`run.ts`) and the engine load
  on the first call, the preview's renderer (`AgentPreview.tsx`) on the first preview; the
  docs' e2e suite (`e2e/specs/agent-tools.spec.ts`, with a stand-in
  `document.modelContext`) checks that neither loads sooner, so keep it so.
- One engine, two places (2026-12-09). The tools that need no page are the engine's own
  to answer: `docs/lib/compose/run.ts` names them (`ENGINE_TOOLS`) and answers them
  (`runTool`). A docs page calls it (`docs/lib/webmcp/run.ts`, which keeps the preview
  and what else is the page's), and so does the server for coding agents in Clover for
  MCP servers (`packages/clover/mcp/src/engine.ts`, the one module there that imports
  the docs, the engine bundled into its build), so the two never answer differently.
  The server gives each of those tools as it is defined here, word for word, but for what
  an export takes there of a preview (below). So nothing
  in such a tool says where it runs: no browser, page, preview or WebMCP in its name,
  title, description or schema (`tools.test.ts`), and its answers hold on a server too
  (a resource that could not be read says that, read from a web page, it must also
  allow other sites; the note on a resource says the tools do not control it).
  `readResource` takes the `fetch` it reads with: a page's is the browser's, and the
  server's is its own, which keeps to the public web and says why it will not read an
  address by throwing `Refused`, whose message is the answer. The reader lets go of an
  answer it does not read to its end, so a server's process is never held open by one.
  A change to the engine is checked both ways: the docs' tests, and the package's
  (`npm run build`, then `npm run test:build`, which holds the built server's tools and
  answers to the docs' source).
  The server's `clover_preview_layout` is its own tool, with the docs' name, title and
  `layout` (`packages/clover/mcp/src/preview.ts`): it shows a layout in a conversation,
  through the package's viewer app, so its description and its other inputs are the
  package's. It takes from the engine what a page's preview does, and never a copy: the
  check (`checkLayout`), the plan (`planPreview`, whose `frame` is `own` there: a
  conversation's frame is a document by itself, with no heading of a page's over it, so
  titles are as the layout gives them), and the tree a layout's code is written from,
  each attribute as the docs' HTML writer says it and each style as CSS does
  (`htmlValue`, `cssProperty`, `docs/lib/live-code.ts`). So a conversation shows what
  the layout's HTML would, and a change to how a prop is written in HTML reaches both.
  Its answer gives the model that layout back, wherever it is not the one the call gave
  (Mat, 2026-12-21, so what is exported is what is on screen: "Yes, add it"; the
  package's `AGENTS.md`, "The layout shown is given back"). So `clover_compose_layout`
  and `clover_export_layout` read a layout given by its name, `{ layout: {…}, formats }`,
  as one given by its fields (`layoutGiven`, `run.ts`): the preview takes and gives it
  so, its `site` with it (`Kept`, `layout.ts`), which an export writes for, and the preview
  tells a person's own annotations by (`isTheirs`). A docs page's preview gives none back: it draws what it was given, or a sample.
  And an export given what the server's preview takes writes what that shows, on the server
  alone (`packages/clover/mcp/src/as-shown.ts`; 2026-12-31), whose schema for it names each
  (`takingShown`): the one place where the two answer a call apart, on purpose, as a docs
  page has no such preview, and there the engine says where each goes in a layout
  (`goesInLayout`).
  One thing is the server's alone to hand on, its skills, which speak of its own preview.
  The engine knows how a need asks for each (`docs/lib/compose/skills.ts`), and gives it
  whole where its caller has them (`skills`, `RunOptions`), and composing's with each layout
  of parts, or storytelling's in its place where a need is a story (`TELLING`); a docs page has none, and its tool names the docs page that says it.
- A resource is read for its structure alone, and what is read is untrusted
  (`docs/lib/compose/read-resource.ts`, `structure.ts`): an `http:` or `https:` address,
  or a content state as the package decodes one (`core/content-state-reader.ts`), fetched
  without the reader's cookies (`credentials: "omit"`) or the page's address
  (`referrerPolicy: "no-referrer"`; its origin still goes with a request to another site,
  as CORS needs), waited for and read only so far (`WAIT`, `MOST_BYTES`), and stopped by
  the caller's cancel. `structure.ts` is a reader of its own, by `type` and `motivation` in
  Presentation 2, 3 and 4, not `@iiif/parser`: only counts, and tokens checked against
  what IIIF defines, come through, never a string the resource wrote, and past its
  `LIMITS` it says so (`truncated`). Its text is counted too (2026-12-06): captions, and
  the other `supplementing` annotations of text (`texts`: a page's words, a transcription,
  a translation), which with a search service or a plain-text rendering are what `hasOf`
  calls text; and the languages all of it is in, each kept only as the tag of a language
  there is (`languageTag`, 2026-12-23), so an answer can say a book's words are in Arabic
  and English (`languageNames`), and a need for its languages, or for one of them by name,
  is met by the text beside its page. OCR is told apart (`ocr`: `supplementing` alone, on a
  region of a view), as the Transcript shows it. Most libraries' books keep theirs in pages
  of annotations the Manifest only names, so where a need asks for a work's words
  (`asksForWords`, `suggest.ts`) and nothing read of it has any, `structureRead` reads up to
  three of those pages (`MOST_SAMPLED`), from its middle view on, each bounded as the work
  is, and the answer says how many it read (`sampled`; 2026-12-23). Asked for anything else,
  it reads none. Annotations given as the resource are read too (2026-12-12), as Clover's
  loader opens them: an Annotation, an AnnotationPage, or an AnnotationCollection by the
  page it holds or its first page, which `structureRead` reads as the resource was read
  (`firstPageOf`), and no further; their targets counted (`targets`: the Manifests their
  `partOf` names, their views, and those naming none), Presentation 2's AnnotationList
  and Layer as those. An image given by its `info.json` is the one Canvas Clover shows it
  as (2026-12-22), told from a Presentation resource by Clover's own rule
  (`imageServiceOf`, held to `isImageService` by `structure.test.ts`): so the tools read
  every kind of resource a preview shows, and no other, which
  `packages/clover/mcp/src/preview.test.ts` holds. A Collection's members are counted, by
  type (`membersCounted`), those of one in pages from its first page where it holds that
  (`inPages`), and never named, as a label and an address are the publisher's words: the
  answer says that `clover_preview_layout` names them (`membersNamed`, 2026-12-22). Until
  then it said to ask by a member's address and gave none, and an assistant went to the
  web for the records. The answer marks the resource `untrusted: true` and says what it
  did not read.
- A resource may be given whole, as JSON, in place of its address (Mat, 2026-12-12:
  "any iiiif resource clover handles should be able to be handed direct as on the fly
  created json", and "Clover is not just about showing resources that already exist in
  digital collections, but creating new ones and reimagining resources as mutable
  objects"): one made for a page or a conversation, or a published one reshaped, as an
  object or its JSON's text, wherever a tool takes a resource (`clover_suggest_layout`'s
  `resource`, a layout's `resource` and `resources`, the server's preview). What is
  given whole is what Clover's loader shows as it is given, never a content state or a
  resource only named, which the loader follows to its address and the reader reads
  from there (`wholeOf`, held to the loader, as an object and as text, by
  `read-resource.test.ts`). It is read as it is given, with nothing fetched, held to
  `MOST_BYTES`, and its structure read as an address's answer is; an answer has no
  `address` for it and never says its JSON again (`resourceNamed`: "the resource given
  as JSON"). A layout holds it as its JSON's text on one line (`resourceText`,
  `layout.ts`), so the same resource given twice is one, and its code declares it: in
  React a constant the module declares before the markup, `const resource = {…};` laid
  out as Prettier would (`CodeTree.constants`, `literalLines`, `live-code.ts`), named
  `resource1` to `resource4` side by side, and in HTML its JSON in `iiif-content`, which
  the Root's and the Viewer's specs say they take. A content state given as JSON is
  written the same way (`jsonOf`; 2026-12-21), and kept as the object it is in
  `clover-layout.json`, with no file of its own, as there is nothing of it to publish.
  A suggestion for a resource given whole leaves it out of its layout and says so, as
  the agent gave it already.
- A preview is an example, held to WCAG 2.2 AA as every example is. It takes the place of
  the first example frame the page shows, in document order, never one it hides, as Get
  started hides the setups not chosen (`preview-store.ts`), until the reader presses "Show
  this page's example", which brings the page's own back with focus on the frame (2.4.3),
  or leaves the page. It is marked as an example (`example()`), its code under it in both
  flavors (`LiveCode`). A tool never moves focus, and scrolls the page only when asked
  (`reveal`, at once where the reader asks for less motion). The status region
  `AgentTools.tsx` keeps out of sight says as a preview comes and goes (4.1.3), and a
  layout that throws as it is drawn says so rather than taking the page with it. Its
  titles, the Viewer's too, take the level one below the heading its frame sits under
  (`levelUnder`), as the docs' demos take theirs (1.3.1), and the answer says which; so
  does a Body, for the headings of a PDF it may show (2026-12-24).
  The tool answers once the page shows what it says (2026-12-06; Chrome's best practices:
  "Only resolve a tool execution with success when the output matches the application
  state"): `showPreview` gives a promise the frame settles (`previewDrawn`) in the effect
  after each Root or Viewer has said its resource loaded or could not (`onStatusChange`),
  so the page holds it by then; parts alone, which have no such word, as they mount. A
  resource that could not be loaded is `loaded: false`, with why to look for; a layout
  that threw, `ok: false`; one still loading after `DRAWN_WAIT` (4 seconds) or put away
  first is said in a note, the preview left where it is.
- WebMCP is as the W3C Web Machine Learning Community Group's draft has it, which gives
  no date of its own, checked on 2026-12-06 (2026-11-22 before; `register.ts`, and the
  e2e suite's stand-in, `e2e/specs/stand-in.ts`; check both against a later draft):
  `document.modelContext`
  (`navigator`'s left the draft on 2026-05-27; both are looked for, for the polyfills
  written to it), whose `registerTool(tool, { signal })` returns a promise, keeps a tool
  until the signal aborts and rejects a name already taken. The page offers all four or
  none (2026-12-06; Chrome's best practices: "The page must expose either the complete
  tool surface or none of it"; one refused was left out quietly before): they share one
  signal, and a tool refused takes the others back (`registerTools`, which says whether
  all four are there). An agent is kept from them until then, where the browser can
  (`waitForToolsUntil`, in the draft, Chrome from 160, for 10 seconds at the most): a
  script in the page's head asks for the hold as the page is parsed (`TOOLS_READY_SCRIPT`,
  `ready.ts`), and `AgentTools.tsx` lets it go once they are registered or refused
  (`toolsReady`). A name is 1 to 128 of ASCII letters, digits, `_`, `-` and `.`, unique in
  a document (`tools.test.ts`). It needs a secure context, and its `tools` Permissions
  Policy is `'self'` by default. Its hints are `readOnlyHint` and `untrustedContentHint`
  (`consequentialHint` and `debugging` besides, which no tool here needs); a tool's
  `outputSchema` is optional, and none is given, as every answer, a failure too, would have
  to hold to it, and every agent would read it. The declarative API (a form's `toolname`)
  left the draft on 2026-10-08. Chrome offers WebMCP in an origin trial (149 to 162, as
  extended on 2026-09-28), and Edge in its own (to 2027-03-30): their tokens,
  `WEBMCP_ORIGIN_TRIAL` and `WEBMCP_EDGE_ORIGIN_TRIAL`
  (`docs/lib/webmcp/origin-trial.ts`), are empty until Mat registers them
  (https://developer.chrome.com/origintrials, and Microsoft's own portal) for the origin
  the site is served from (`https://clover.iiif.library.northwestern.edu`), and every page
  then gives each as `<meta http-equiv="origin-trial">` (`app/layout.tsx`). A token works
  only on its origin and until it expires, so a move to another host, or a trial
  extended, needs one of its own.
- Built to grow (Mat, 2026-10-26). When Clover grows, the tests named fail until each step
  is done, and what a step adds reaches the tools, `llms.txt` and the guide the package
  carries alike, from the same tables ("What agents and crawlers read"):
  - A new part: its element spec, as every part has, puts it in the catalog. Then a page in
    the docs' menu, or a line in `DOCUMENTED_ON`, and a line in `capabilities.ts`; in
    `INSIDE` if it sits only inside another part, which then holds nothing else; in
    `HOLDS` if it shows what is put in it, in React and as an element alike, as
    `"one element"` where React's part takes one child; in `ENTRY`, with its entry
    point's source in `catalog.test.ts`, if it comes from a new entry point. A property
    part (in the Primitives menu, its `of` reading the Manifest) is named for the IIIF
    property it reads (`RequiredStatement` reads `requiredStatement`). `catalog.test.ts`
    says which is missing. A part with a page of its own gets its use case in
    `use-cases.ts`, the sentence its page's lede ends on (`use-cases.test.ts`).
  - A new template: its word in the Viewer spec's `template`, its name and what it is in
    the spec's description ("Gallery (a grid, …)"), each of its props' descriptions opening
    with its name ("Default and Document: …"), and its sizes measured (`build/sizes.mjs`:
    `<word>TemplateGzip`, and `<word>TemplateFirstViewGzip`, which the catalog reads), and
    as an element (`<word>ElementGzip` in `build/element-size.mjs`'s `PAGES`, Default's being
    `webComponentsGzip`), which its page's head shows beside React's; and its use case
    in `use-cases.ts`, as its page's lede ends.
  - A new element of the page's own a layout may hold (`ELEMENTS`, `layout.ts`): Clover
    for MCP servers' viewer app builds only those it knows (`PLAIN_ELEMENTS`,
    `packages/clover/mcp/viewer/src/elements.ts`), and its test fails until the two are
    alike. A new part needs nothing there: the app loads every element of Clover's.
  - A new prop: its spec's attribute is enough; its description opens "Alone:" or "Inside a
    root:" where it is read in one place only. A prop only code can give (a function) goes
    in the spec's `properties`, and a layout leaves it out with a note. A callback's event
    names what React's is given, in its spec's `detail`; where React's is handed more
    (Items' `onSelect` and a Root's `onPrint`, the event to cancel) or the part has no such
    callback, `IN_REACT` (`catalog.ts`) says so, and `catalog.test.ts` reads each from its part's own props
    (`DECLARED_IN`, where a new element with an event gets its part's source). A prop
    that says where a part opens, which its part holds as given with a `defaultX` beside
    it (a Panel's `value`), goes in `OPENS_AT` (`catalog.ts`), so React's code writes
    its `defaultX`: the same test reads the part's props, and says which to add. A prop
    React's part must be given and a layout can give (an Inset's `label`, a Tab's) goes in
    `NEEDS` (`layout.ts`); what React's part needs that only code gives (a callback),
    the writer gives where it can, as it does a Panel's `onClose` and an Inset's
    `onExpand` (`write.ts`). Which parts need what is read from their types (`NEEDED`,
    `write.test.ts`): one more fails `npm run typecheck` until it is there, said to be
    asked for, written or noted, and the test until it is.
  - A new format or feature: an entry in `capabilities.ts`, with a sample that has it, and
    its `group` where it is a format Clover shows (`modality`) or is for research
    (`research`): the first tool's examples, its answer given nothing and `llms.txt` then
    name it with no more; a new format is named in that tool's description too, by hand,
    within its 500 characters. An entry goes after those that already name its parts, as a
    part's own sample is its first entry's. What is two resources at once names a second
    sample (`beside`), by an address of its own. What the page itself does for it is its
    `page`, never left for an agent to assume of Clover, and what only code gives its
    parts for it is its `code`, each a code prop its part has (`catalog.test.ts`); one
    with a `page` and no sample is listed with a note, never placed. Content of the page's
    own that a layout can give, words in a Value, is its `given`, written as a layout has
    it, which that note then says. What is a prop of the Root's, and so the Viewer's, is
    its `root` (`annotationNumbers`), which every layout that answers the need then sets
    (`withRoot`, `layout.ts`).
  - A new word for a need (`capabilities.ts`): first ask what else a person means by it,
    at a library, a museum or an archive, or of Clover itself ("can I use it with
    WordPress" is no question of rights), as that says where it goes.
    - It asks for the thing wherever it is said ("captions", "contact sheet"): its
      capability's `words`, or a group's, in `GROUPS`.
    - It is the thing itself, or has other senses ("photograph", "pin"): `passing`, found
      only where a need says nothing else.
    - It means it by what else is said ("tick up to four in a gallery to compare"): a rule
      in `together`, one word or phrase from `say`, one from `with`, and none from
      `without`. What `say` finds is then read as nothing else. A word that means
      something else beside the others stays out ("check whether Clover can compare").
    - It is an everyday word for a IIIF property ("title" for `label`): the same three
      lists, in `PROPERTY_WORDS`, by the property's name. "Description" is the record's,
      whose Summary shows it.
    - It asks for what Clover has nothing for, and one of Clover's words is in it ("a
      timeline of the strike"): an entry in `BEYOND`, which says so and what the page does
      in its place. What holds none of Clover's words needs no entry.
    - Each is written once, in its plain form: a need's inflections of it are found
      already ("zoomed", "zooming" and "zooms" are "zoom"), never a plain word as an
      inflection of one listed ("record" is no "recording"). In a rule, a word written
      with its "-ing" or "-ed" is found only so ("filmed" is who made it, never a film). An
      inflection with fewer than four letters before its "-ing" or "-ed" ("moved") is
      written out.
    - A name of Clover's that is an everyday word goes in `ALONE`, and a plural whose
      singular is another word in `PLURAL` (`suggest.ts`). A language needs nothing.
    - `suggest.test.ts` gets the need as a person says it, with what it must find, and one
      that has the word in another sense, with what it must not.
  - A finding about how a layout looks, a fault that a run with an assistant, a review or a
    person turned up: first have the engine do what is right by itself (`space.ts`,
    `sheet.ts`, `look.ts`), or say it at its place in a note (`layout.ts`, `contrast.ts`,
    `export.ts`), as a model never has to remember that. What is left for a model to decide
    goes in a skill, in the section it belongs to, with a layout that shows it where one
    says it sooner than words; then `npm run build:skills -w @nulib/clover`, and Clover for
    MCP servers' `skills.test.ts` holds each layout to the engine, and each part, prop,
    font, file and size named to what is there.
  - A new skill, for how a thing is done well with the tools: its folder
    (`packages/clover/mcp/plugin/skills`), how a person asks for it (`SKILLS`, `skills.ts`,
    with what is not to be taken for it in `skills.test.ts`), and its word, in `SKILL_WORDS`
    and in the server's instructions.
  - A new rule for fitting a layout to a question: a worked question in
    `fit-questions.ts`, which `fit.test.ts` then holds and `/test/fit` draws, judged by
    Mat there before the rule is kept; a part that sits beside the Body, its line in
    `SIDES` (`arrange.ts`). A question whose rule goes by a work's words is read as one
    (`asksForWords`), pages of annotations and all. A rule writes no space of its own, so its worked question's
    layout has none: `spaced` gives what it arranges Clover's as it is written or drawn
    (`space.ts`).
  - Anything that reads a text a call or a resource gives by a pattern, or a node and all in
    it: bounded, with a test that gives it the longest or the deepest and times it, as one
    layout, color or paragraph made for it could hold the server for everyone
    (`color.test.ts`, `words.test.ts`, `nodes.test.ts`, `structure.test.ts`; 2026-12-23).
  - Anything that asks for the addresses a call or a resource names: no more than so many a
    call (`MOST_ASKED`, `packages/clover/mcp/src/closed.ts`), with a test that names
    thousands, as what is at an address is its author's to write, and the server for everyone
    would ask whomever it named (2027-01-01).
  - A new part's place among its neighbors: its line in `KINDS` (`nodes.ts`), if it is
    words, a picture, a view, a record's facts or its links; a region of its own
    otherwise, which `space.test.ts` names. One that fills what it is in, with no size of
    its own in React, goes in `FILLS` (`catalog.ts`), which `catalog.test.ts` reads from
    the elements' styles, and in `SIZED` (`docs/lib/live-code.ts`), which the same test holds
    to it. One that Body shows a view with goes in four more lists, as `Pdf` did (2026-12-24),
    which no test asks for: `BODY_DRAWS` (`catalog.ts`), `BODY_SHOWS` (`fit.ts`), `GROUNDED`
    (`contrast.ts`) and `VIEWS` (`nodes.ts`, and by its element in `stylesheet.ts`). One whose
    element is a box around what it shows, which a layout may give a height, goes in
    `FITTED` (`space.ts`), with its rule in `MARKED_RULES`
    (`sheet.ts`). What its words look like in a layout, if not
    as Clover has them, is a rule in `sheet.ts`, never a style written into a layout.
  - A new thing a look can say: its name in `STYLING_TAKES` and its schema in
    `STYLING_SCHEMA`, what it resolves to, held to WCAG's contrast (`look.ts`,
    `look.test.ts`), its shape on the wire (`wire.ts`, `styling.ts`), its CSS (`cssOf`),
    and what the viewer app's page does with it (`dress`, `app.ts`).
  - A new open font: its name in `FAMILIES` (`packages/clover/mcp/src/fonts.ts`), once its
    package on jsDelivr has answered at each weight written there.
  - A new section a Panel shows by itself: its word in `PANEL_SECTIONS` (`suggest.ts`),
    which `catalog.test.ts` holds to the package's `PanelSection`.
  - A new kind of resource Clover opens: its type in `structureOf` (`structure.ts`), told
    as Clover's loader tells it and held to that by its test, in `CLOVER_OPENS`
    (`read-resource.ts`), and in the server's `OPENS` (`packages/clover/mcp/src/iiif.ts`),
    so a suggestion reads what a preview shows.
  - Something new to find in a resource (a format, a service, a motivation): a count in
    `structure.ts`, or a token checked against what IIIF defines, never a string as the
    resource wrote it, and in `hasOf` (`suggest.ts`) the capability it shows, with its
    evidence in Clover's words. `structure.test.ts`'s resource of marked words must still
    come through clean.
  - A new argument of a tool: its schema, and its name in `TAKES` (`run.ts`), or
    `PREVIEW_TAKES` for the page's preview, as what they do not name is refused
    (`tools.test.ts` holds the two together).
  - A new tool, with Mat's agreement: a name in `TOOL_NAMES`, a definition in
    `agentTools()` (`tools.ts`), its description and schema from the catalog, never lists
    written into it, and a case in `run.ts` that works through the engine
    (`tools.test.ts` fails while a name has no runner). One that needs no page is named
    in `ENGINE_TOOLS` and answered by `runTool` (`docs/lib/compose/run.ts`) instead, and
    the server for coding agents then offers it with no more, so its words say nothing of
    a page ("One engine, two places"). It registers itself, and `llms.txt` lists it. The
    e2e stand-in's `open` waits for the tools by count (four), and the suite's first
    test lists their names, titles and hints, and how many the page had as its hold on
    them ended.
  - A new tool or answer: check it in `e2e/specs/agent-tools.spec.ts`, and say what a
    reader can now ask, in a reader's words, on AI + MCP: a new tool by its title in a
    story where it is at work, as the call that answers, and under Build's In your
    browser, and by its name in Connect's table of its tools
    (`docs/lib/agents-page.test.ts` fails until it does), never how it works.
  - A new example frame: the component that draws a docs example's `figure` takes
    `usePreviewHost()` (`docs/components/Clover4/PreviewHost.tsx`), its `ref` on the
    figure, and draws `<AgentPreview shown={preview} />` in place of its own content while
    `preview` is set.

## Environment & Tooling

- Node: 20.10 or later (`engines` in `package.json`).
- When working with IIIF resources, verify CORS in local examples.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

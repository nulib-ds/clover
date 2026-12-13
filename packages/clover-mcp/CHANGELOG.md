# Changelog

All notable changes to `@nulib/clover-mcp` are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the
project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

`@nulib/clover-mcp` was developed in
[nulib-labs/clover-mcp](https://github.com/nulib-labs/clover-mcp) through 0.3.0, where
its earlier releases are recorded. It is now a package of
[nulib-ds/clover](https://github.com/nulib-ds/clover), beside `@nulib/clover`.

## Unreleased

### Changed

- **The viewer app is Clover 4's Viewer**, `@nulib/clover`, in place of Clover 3.x's.
  `CloverUIResource`, its options and its methods are as they were, and so are the IIIF
  helpers and what a tool returns, so a server's code does not change.
- **Clover 4 fetches an image's sizes and tiles**, so an image server's origin goes in
  `connectDomains` as well as `resourceDomains`. The README's "The domains a server
  declares" has what each list is for, and what streaming media and the Map component
  need.
- **The package's server declares any origin on HTTPS as `https://*`**, an address with
  a wildcard for its host, where a scheme alone, `https:`, was declared before: ChatGPT
  refuses a server whose declared domains are not addresses.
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
  `WorkSummary` has the fields it had. The README's "IIIF helpers" has what is read of
  each version.
- **A summary's `type` is one word**: IIIF's name for it since version 3 (`sc:Manifest`
  is `Manifest`), `ImageService2` or `ImageService3` for an image service, and `Unknown`
  for a type that is more than a word, which 0.3.0 gave as written. It opens the
  sentence `describeWork` begins with.
- **`itemCount` is a resource's `total`** where it lists nothing of its own: a Collection
  that gives its members in pages, an AnnotationCollection. 0.3.0 gave none.
- **Where the Viewer shows an error, nothing is displayed.** `get_displayed_work`
  answers that what it was given could not be shown, and the conversation's context is
  told so in place of the work that was on screen, with the usual reasons: its publisher
  does not let other sites read it, the host does not let the app load from its address,
  or it is not IIIF the Viewer opens. A tool answers before the app is on screen, so the
  app is what can say.
- The example server's default origins include Digital Collections' streams and the IIIF
  Cookbook, and `describe_iiif_item` holds each redirect to the allowed origins. Its two
  tools say they take any IIIF resource the Viewer shows.

### Added

- **A server for coding agents, ready to run.** `npx -y @nulib/clover-mcp` starts it
  over stdio, for Claude Code, Codex and any agent that starts a server by its command.
  It offers Clover's agent tools that need no page, `clover_suggest_layout` and
  `clover_compose_layout`, as Clover's documentation defines them and with its answers,
  for the version of `@nulib/clover` the package was built with. It reads a resource's
  structure alone, and only from the public web unless it is started with
  `--allow-origin`. The README's "Use it with a coding agent" has how to add it to an
  agent, and what it reads.
- **The same server over HTTP**, for a host that reaches MCP servers on the web, as
  ChatGPT does: `npx -y @nulib/clover-mcp --http 8787` serves it on your computer
  alone, at an address with a secret path, which it prints, for a tunnel to put on the
  web. Each client keeps a session, so what it said as it connected holds for every
  call, and the server says which client connected and whether it shows MCP Apps. The
  README's "Use it from a host on the web" has how.
- **IIIF content shown in the conversation**, by the same server, in a host that shows
  MCP Apps. Its third tool, `clover_preview_layout`, shows a resource in Clover's Viewer,
  or in a layout as `clover_compose_layout` takes one: the Viewer in any template, parts
  in a Root, or two to four resources side by side. To answer a question about an item
  it opens the resource at a place (`at`: a Canvas, a region, a time), with annotations
  made in the conversation (`annotations`), or sets places side by side (`compare`).
  Each is checked against the resource first, what does not hold is answered with what
  to fix and nothing shown, and nothing is written to the resource. A host that shows no
  MCP Apps is answered with the layout's code and, for the Viewer, a link to the
  playground on Clover's site. The README's "Show in the conversation" has each input.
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
  only as each opens, is said not to be known. The README's "A layout fitted to the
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
  or a `Sound` by its file, read a part at a time and given to its player whole, 256
  MiB at the most (16 MiB in a frame that plays a `data:` address alone); streaming
  media (`m3u8`), its playlists and its parts; and a map's basemap and georeferenced
  images, the Map component's and the map a Body opens from its Map control alike. The
  rule is the server's own: the public web and each `--allow-origin`, nothing of yours
  sent, 16 MiB an answer at the most, and only for a client that shows MCP Apps.
  Streaming media and a map still need a frame that takes a `blob:` address, which a
  stream plays through and a map starts its worker from. The README's "What the server
  reads" has it.
- **A fourth tool, the viewer app's alone**, `clover_read_web`, for a host that passes
  the app's calls of a tool on to the server and not its reads of a resource, as ChatGPT
  does: it reads the web for the app as a read of the server's resource does, and a host
  offers it to no model (`_meta.ui.visibility` is `["app"]`). What it read is in its
  result's `_meta`, which a host hands the app alone. A test of your server's tools that
  lists the package's server's should expect four.
- **The app says which origin a host refused**, on the page and to the conversation.
  With the package's own server it says what the server read for it, too.
- **`clover_preview_layout` answers in structured content too**, its answer before the
  view, for a host that hands its model a result's structured content in place of its
  text.
- **The server has a title and an icon**, for a client that shows them: "Clover - Design
  a user experience rooted in IIIF", and Clover's icon, given inline.
- **A Claude plugin's manifest and icon**, `packages/clover-mcp/plugin` in the
  repository, which start the package's command. They are not part of the package.
- **The package has a command**, `clover-mcp` (`dist/bin.js`), which needs only the
  package's own files. The library, its exports and its peer dependency are as they
  were.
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
  host that shows no MCP Apps is given the look as CSS. The README's "Show in the
  conversation" has it.
- **Links and files go through the host.** A link out of the Viewer is opened by the
  host, and a file from Clover's Download saved by it, where the host offers to.

### Removed

- The app's own handling of a Collection's member labeled "Next page". Clover 4 enters
  a Collection inside a Collection itself, so a page of search results goes on to the
  next as any member is moved to.
- The example server as CommonJS, `dist/local-server.cjs`. `dist/local-server.js` is an
  ES module.

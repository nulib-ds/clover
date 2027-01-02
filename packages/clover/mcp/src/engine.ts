/*
 * The docs' engine, as this package takes it. Clover's agent tools are defined and
 * answered in the docs (`docs/lib/compose/`, `docs/lib/webmcp/tools.ts`; the root
 * AGENTS.md, "Agent tools (WebMCP)"), from Clover's own source: its element specs, the
 * docs' menus and the sizes its build measures. This module is the one place the package
 * reaches for them, and the build bundles what it names into the server. Nothing of the
 * engine is copied here: a tool's name, its description, its schema and what it answers
 * are the docs' own, so an agent with no browser is told what one on a docs page is.
 */
export { PLACE_TITLE, underBody } from "docs/lib/compose/arrange";
export {
  ELEMENTS,
  type Hints,
  type Issue,
  type Layout,
  MOST_BESIDE,
  PDF_ON_PAGES,
  STYLING_SCHEMA,
  TITLE_EACH,
  annotationsGiven,
  blankTiles,
  checkLayout,
  hinted,
  isViewer,
  nodesOf,
  placesOf as nodePlaces,
  resourceRead,
  staysAt,
  tileNotes,
  unread,
} from "docs/lib/compose/layout";
export {
  type Fitted,
  MOST_GATHERED,
  ANSWERING,
  PRESENTING,
  collectionOf,
  fit,
  gatheredOf,
  indefinite,
  labelOf,
  titleFrom,
} from "docs/lib/compose/fit";
export { planPreview } from "docs/lib/compose/preview";
export {
  CLOVER_OPENS,
  type ReadJson,
  Refused,
  addressOf,
  jsonOf,
  readJson,
  structureRead,
  wholeOf,
} from "docs/lib/compose/read-resource";
export { structureOf } from "docs/lib/compose/structure";
export {
  type EngineTool,
  ENGINE_TOOLS,
  argumentsOf,
  isEngineTool,
  layoutGiven,
  runTool,
} from "docs/lib/compose/run";
/*
 * What a need means, as the engine reads it: what the service records of a call says
 * what was asked in Clover's own words (`record.ts`), never in the agent's.
 */
export {
  type Meaning,
  MOST_NEEDS,
  asksForWords,
  needsWrong,
  readNeeds,
} from "docs/lib/compose/suggest";
// The skills' names, and the shape a suggestion takes their texts in (`skills.ts`).
export {
  SKILL_WORDS,
  type SkillName,
  type SkillTexts,
} from "docs/lib/compose/skills";
export { findPart, findTemplate } from "docs/lib/compose/catalog";
export { saveSheet, treeOf, writeLayout } from "docs/lib/compose/write";
// The files a layout is exported as, which the service records a call's by.
export {
  EXPORT_FORMATS,
  NO_WORK,
  aboutKept,
  addressSaid,
  isUntilOnline,
  toTry,
  unlinked,
  unnamed,
  unsent,
  worksGiven,
  worksRead,
} from "docs/lib/compose/export";
// And where a person says they will be online, read as the export reads it.
export {
  LAYOUT_FILE,
  type Step,
  placeOf,
  unopened,
} from "docs/lib/compose/online";
export { siteOnly } from "docs/lib/compose/personal-sites";
// Annotations a person has already, in a layout brought back: whose, whether the layout
// holds them, and of which work.
export {
  isOwnFile,
  isTheirs,
  manifestsNamed,
  maybeTheirs,
  onlyNamed,
} from "docs/lib/compose/published";
export {
  type CodeNode,
  type CodeTree,
  cssProperty,
  htmlValue,
  pageAddress,
} from "docs/lib/live-code";
export {
  CLOVER,
  DESCRIPTION_MOST,
  NAME_MOST,
  PARAMETER_MOST,
  type ToolDefinition,
  agentTools,
} from "docs/lib/webmcp/tools";
/*
 * A look asked for, resolved (`docs/lib/compose/look.ts`): a conversation's view wears it
 * as a layout's code and its export do.
 */
export { readsInLight } from "docs/lib/compose/contrast";
export { type Restyled, restyle } from "docs/lib/compose/look";
/* And what Markdown is in words Clover shows as they are typed, an annotation's here. */
export { marksIn } from "docs/lib/compose/words";
/*
 * And Clover's own writer of a content state, as a link carries one: the engine reads a
 * content state with Clover's reader, and a place an answer names is written with this.
 */
export { encodeContentState } from "../../src/core/content-state";
// And its reader, which says the Canvas a content state opens at.
export {
  decodeContentState,
  resolveContentState,
} from "../../src/core/content-state-reader";

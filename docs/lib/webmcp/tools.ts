import { EXPORT_FORMATS } from "docs/lib/compose/export";
import { layoutSchema } from "docs/lib/compose/layout";
import { ENGINE_TOOLS, FLAVORS } from "docs/lib/compose/run";
import { MOST_NEEDS, needWords } from "docs/lib/compose/suggest";

/**
 * The tools the docs offer agents through WebMCP (AGENTS.md, "Agent tools (WebMCP)"):
 * what each is called, says and takes, written on the server from the catalog, so they
 * name the parts, templates and capabilities Clover has today. The page registers them
 * (`AgentTools.tsx`), and `llms.txt` lists them (`docs/lib/agents.ts`). What each does is
 * `run.ts`, which the page loads the first time one is called. The first three need no
 * page (`ENGINE_TOOLS`), and Clover for MCP servers offers them as they are defined here,
 * word for word, but for what an export takes there of a preview (`as-shown.ts`), to an
 * agent with no browser (`packages/clover/mcp/src/server.ts`): so nothing in them says
 * where they run.
 *
 * A new helper folds into one of these first (AGENTS.md, "Agent tools (WebMCP)",
 * "Built to grow"); a new tool is a name here, a definition below, a case in
 * `run.ts`, and Mat's agreement.
 */

export const TOOL_NAMES = [...ENGINE_TOOLS, "clover_preview_layout"] as const;

export type ToolName = (typeof TOOL_NAMES)[number];

/** A tool as WebMCP's `registerTool` takes it, but for `execute`, which the page adds. */
export interface ToolDefinition {
  name: ToolName;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  /**
   * The draft's hints: it changes nothing; what it answers may hold what the page does
   * not control (a resource it read).
   */
  annotations: { readOnlyHint: boolean; untrustedContentHint?: boolean };
}

/**
 * What Clover is, closing each description, for an agent that meets the tools alone, and
 * that its earlier version is deprecated (Mat, 2026-11-12).
 */
export const CLOVER =
  "Clover (@nulib/clover): a IIIF viewer and its parts, in React or web components. Clover 3.x (@samvera/clover-iiif) is deprecated.";

/**
 * The most each description holds, as Chrome advises for WebMCP's tools (its "Secure
 * tools" guide, read 2026-11-22: past these, agents' guardrails may cut or refuse them):
 * a tool's description, and each of its parameters'. `tools.test.ts` holds them, and each
 * name to the guide's 30 characters.
 */
export const DESCRIPTION_MOST = 500;
export const PARAMETER_MOST = 150;
export const NAME_MOST = 30;

/** Each tool, as the page registers it. */
export function agentTools(): ToolDefinition[] {
  const layout = layoutSchema();
  /*
   * Each description says what the tool is for and when to call it, in plain, positive
   * words, as Chrome's best practices for WebMCP advise (2026-10-30), and leaves each
   * parameter to its own description. The first an agent meets says what Clover handles,
   * the formats it shows and what it has for research (2026-12-06), so an agent knows of
   * them from the schema alone; a layout's shape and how it nests are in the second, so
   * an agent writes one that holds before a check has to tell it (2026-11-22).
   */
  return [
    {
      name: "clover_suggest_layout",
      title: "Suggest a Clover layout",
      description: `Start here. Clover shows IIIF images, video, audio, 3D models, PDFs and text, with annotations, comparing, browsing across collections, transcripts, search and maps for research. Finds the parts for what a page needs, or a IIIF resource has, read as untrusted data: each part's use, props and docs, the templates, and a layout to write. Given nothing, lists it all. ${CLOVER}`,
      inputSchema: {
        type: "object",
        properties: {
          needs: {
            type: "array",
            /*
             * The words it knows, as examples: each capability, the formats first, each
             * IIIF property, the Viewer, its templates and the Root. A need may be any
             * words, or a part's name, which it matches to these.
             */
            items: { type: "string", examples: needWords() },
            maxItems: MOST_NEEDS,
            description:
              'What the page needs, in the user\'s own words or by name: "compare two manuscripts", "oral history", "3d", "Document", "Root", "Items", "styling".',
          },
          resource: {
            type: ["string", "object"],
            description:
              "A IIIF Manifest, Collection, Canvas, Timeline, Scene, annotations or image (info.json), by address, content state, or JSON. Read for structure alone.",
          },
        },
      },
      annotations: { readOnlyHint: true, untrustedContentHint: true },
    },
    {
      name: "clover_compose_layout",
      title: "Write a Clover layout's code",
      description: `Checks a Clover layout and writes its code, in React or web components, with CSS, or says what to fix. A layout is the Viewer in a template, { "viewer": { "template": "Document" } }, or parts in a Root, { "parts": [{ "part": "Body" }, { "element": "aside", "children": [{ "part": "Metadata" }] }] }, for one resource or several. Clover spaces it and sizes its titles. ${CLOVER}`,
      inputSchema: {
        ...layout,
        properties: {
          ...layout.properties,
          flavor: {
            enum: [...FLAVORS],
            description:
              "React, by default, or HTML of Clover's web components.",
          },
        },
      },
      annotations: { readOnlyHint: true },
    },
    {
      name: "clover_export_layout",
      title: "Export a Clover layout",
      description: `Call this when the user asks how to send, share, keep or publish a layout, or wants a web page of it. Gives a link to send now, with nothing to sign up for, and files: an HTML page, its annotations as IIIF, React, web components, CSS, a JavaScript module and the layout. With a \`site\`, gives each address, and each step to put them online. Or says what to fix. ${CLOVER}`,
      inputSchema: {
        ...layout,
        properties: {
          ...layout.properties,
          formats: {
            type: "array",
            items: { enum: [...EXPORT_FORMATS] },
            description:
              "All by default, or html and json for a `site`: link (to send now), html (a whole page), json (the layout), react, web-components, css, js (a module).",
          },
          site: {
            type: "string",
            description:
              "Where the files go online: the user's GitHub username, which you ask for, and a folder, which you name (`nulib/van-gogh`). Or a folder's web address.",
          },
          title: {
            type: "string",
            description:
              "What the page shows, for its tab and bookmarks: index.html needs one. Over several `resources` it is the heading too; one has its own Label.",
          },
        },
      },
      annotations: { readOnlyHint: true },
    },
    {
      name: "clover_preview_layout",
      title: "Preview a Clover layout",
      description: `Shows a Clover layout live on the docs page the user has open, with its code, in place of the page's first example until the user restores it. Answers once it has loaded. Takes a layout, or a need ("3d", "compare") shown over a sample; with neither, a component's or template's page shows its own. Changes this page only, never moves focus, and scrolls only if asked. ${CLOVER}`,
      inputSchema: {
        type: "object",
        properties: {
          layout: {
            type: "object",
            description: "A layout, as clover_compose_layout takes it.",
          },
          capability: {
            type: "string",
            description:
              'A need, as clover_suggest_layout takes one ("3d", "compare", "rights"): shown over a sample that has it, in its own layout unless given one.',
          },
          reveal: {
            type: "boolean",
            description:
              "Bring the preview into view, without moving focus: for when the user asked to see it.",
          },
        },
      },
      annotations: { readOnlyHint: false },
    },
  ];
}

import { agentTools, type ToolName } from "docs/lib/webmcp/tools";

/** A tool's title, the name the pages give it, from the tool itself. */
const titled = (name: ToolName) =>
  agentTools().find((tool) => tool.name === name)?.title ?? "";

/**
 * One place Clover is used with an AI, as AI + MCP's Use Clover MCP offers it, a card
 * (`Ways.tsx`).
 */
export interface Way {
  /** Where it is set up: a part of Connect or of Build, the pages under AI + MCP. */
  href: `/docs/agents/${"connect" | "build"}#${string}`;
  /** Who it is for, the card's label. */
  job: string;
  /** What to do, the card's title: a sentence that names where Clover is used. */
  title: string;
  /** What Clover does there, in two or three sentences. */
  words: string;
  /** Its link's words, to where it is set up. */
  go: string;
  /** The title's action word, under the hero's stroke, as a story's last words are. */
  mark: string;
  /** Where the example chosen above is shown, beside its words (`WayScene.tsx`). */
  scene: {
    /**
     * The place the card is about: a conversation with an assistant, the page a coding
     * agent wrote, a page of these docs, or a server of one's own.
     */
    place: "conversation" | "page" | "docs" | "server";
    /** Clover's tools at work there, by their titles. */
    tools: readonly string[];
  };
}

/**
 * Where Clover is used, each a card of its own, as the homepage's stories near its foot
 * are (Mat, 2026-12-19: "I think we need to break out the use clover mcp section a bit
 * more. we don't need to go conversation motif for this section. handle it more like the
 * homepage cards near the bottom."): who it is for, as its label ("make it more clear the
 * different options. perhaps show better how each of these could benefit a use case."), a
 * title that says what to do and where, its action word under the hero's stroke (Mat,
 * 2026-12-21: "we can remove this in the ai/mcp cards. the numbers do not mean much. place
 * the clover underlne in the heading under an important action word."; a figure of what
 * setting it up takes, "1 address", "1 command", the tools a page offers and "1 package",
 * under its scene until then), what Clover does there, and a link to the part of Connect
 * or Build that sets it up. None of the setup is here: it is the pages' under AI + MCP
 * (`agents-page.test.ts` holds each to a part of its page). The third is these docs
 * themselves ("explain that webmcp is a way for you to use the docs efficiently. clover's
 * docs are highly agent capable and should be able to guide builds."): every page as
 * Markdown under an index, and through WebMCP the tools each page offers.
 *
 * Each has a scene too (Mat, 2026-12-19: "we need some offset image or media for each of
 * these. it can be the iiif resource that was selected above. it should somehow relate,
 * may in a diagram."): a small diagram of the place it is about, with the example chosen
 * above in it, and the tools at work there, each by its title, from the tools
 * themselves: the one that shows a layout in a conversation, the one a coding agent
 * writes a page's code with, all of them on a page of these docs, and none in a server of
 * one's own, which has its own tools and takes Clover's Viewer.
 */
export const WAYS: readonly Way[] = [
  {
    href: "/docs/agents/connect#claude",
    job: "For research",
    title: "Add Clover to Claude or ChatGPT.",
    words:
      "You study prints, letters, maps, or film. Add Clover once, with no code, and your assistant opens what you’re studying, points to what you ask about, and helps you tell its story.",
    go: "Add it to Claude or ChatGPT",
    mark: "Add",
    scene: { place: "conversation", tools: [titled("clover_preview_layout")] },
  },
  {
    href: "/docs/agents/connect#claude-code-and-codex",
    job: "For building a site",
    title: "Give Clover to Claude Code or Codex.",
    words:
      "Describe the page you want. Your coding agent reads your Manifest, chooses Clover’s components, and writes React or web components you can save as they are.",
    go: "Add it to Claude Code or Codex",
    mark: "Give",
    scene: { place: "page", tools: [titled("clover_compose_layout")] },
  },
  {
    href: "/docs/agents/build#these-docs-for-agents",
    job: "For any agent",
    title: "Let these docs guide your build.",
    words:
      "These docs are written for agents as much as for people. Every page is also Markdown, so your agent reads only the pages it needs. With WebMCP, an agent in your browser can ask a page which of Clover’s components suit your Manifest.",
    go: "See how agents use these docs",
    mark: "guide",
    scene: { place: "docs", tools: agentTools().map(({ title }) => title) },
  },
  {
    href: "/docs/agents/build#in-your-own-server",
    job: "For your institution's tools",
    title: "Put the Viewer in your own MCP server.",
    words:
      "Does your library run an MCP server of its own? Clover gives it a Viewer. When your catalog search answers with a Manifest’s address, the Manifest opens right in the conversation.",
    go: "Build it into your server",
    mark: "Put",
    scene: { place: "server", tools: [] },
  },
];

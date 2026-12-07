/**
 * Telling an agent the docs' tools are on their way (AGENTS.md, "Agent tools (WebMCP)").
 * The page registers them once it has hydrated (`AgentTools.tsx`), a moment after it
 * arrives, so an agent that read the tools as the page loaded would find none.
 * `document.modelContext.waitForToolsUntil(promise)` (the draft's, and Chrome's from 160)
 * keeps the document's tools not ready until its promise settles, or the browser's own
 * limit passes (10 seconds in Chrome). A script in the page's head holds them so
 * (`TOOLS_READY_SCRIPT`), and the page lets go once they are registered, or found not to
 * be (`toolsReady`). Apart from `register.ts`, so the root layout, a server module, reads
 * the script alone.
 */

/** Where the head's script leaves what lets go of its hold, for the page to call. */
export const TOOLS_READY_KEY = "__cloverToolsReady";

/**
 * Run in the page's head, after the origin trials' tokens, which turn WebMCP on. Where
 * the browser has no WebMCP, or none of this method, it does nothing; where the document
 * may not use tools (its Permissions Policy), the method throws, and nothing is lost.
 */
export const TOOLS_READY_SCRIPT = `(function(){try{var m=document.modelContext;if(m&&typeof m.waitForToolsUntil==="function")m.waitForToolsUntil(new Promise(function(r){window[${JSON.stringify(TOOLS_READY_KEY)}]=r}))}catch(e){}})()`;

/** The tools are registered, or will not be: an agent waits for them no longer. Once. */
export function toolsReady(scope: object = globalThis) {
  const held = scope as Record<string, unknown>;
  const release = held[TOOLS_READY_KEY];
  delete held[TOOLS_READY_KEY];
  if (typeof release === "function") release();
}

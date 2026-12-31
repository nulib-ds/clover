/*
 * A tool's result, as the server hands it to a host: the engine's answer, or a preview
 * with the view the viewer app draws. Apart from the server (`server.ts`), as it imports
 * only types and what the wire says (`wire.ts`), so the docs' AI + MCP page shows the
 * server's own results for its conversations (`docs/components/Agents/served.ts`) with
 * none of the server's build.
 */
import type { CallToolResult } from "@modelcontextprotocol/server";
import type { Previewed } from "./preview";
import { STYLING_KEY, SUMMARIES_KEY, VIEW_KEY } from "./wire";

/**
 * An answer as a tool's result: the engine's own data, as JSON in one text block, which
 * every client reads. An answer that says it failed (`ok: false`: a layout that does not
 * hold, a resource that could not be read) is marked as an error, with what to fix in it,
 * so an agent tries again rather than go on.
 */
export const resultOf = (answer: unknown): CallToolResult => {
  const failed =
    typeof answer === "object" &&
    answer !== null &&
    (answer as { ok?: unknown }).ok === false;
  return {
    content: [{ type: "text", text: JSON.stringify(answer) }],
    ...(failed && { isError: true }),
  };
};

/**
 * Files written for a layout (`clover_export_layout`) as a tool's result: the answer as
 * JSON in one text block, as every answer is, and the same answer in `structuredContent`,
 * where the viewer app finds the files to list, each with a way to save it where the host
 * offers one (`viewer/src/files.ts`). The two say the same, as `previewResult`'s do, so a
 * host that hands its model the structured content in the text's place hands it all. A
 * failure is an answer's alone, with nothing to list.
 */
export const exportResult = (answer: unknown): CallToolResult => {
  const result = resultOf(answer);
  return result.isError || typeof answer !== "object" || answer === null
    ? result
    : { ...result, structuredContent: answer as Record<string, unknown> };
};

/** What a result says of a preview: all but the whole layout, which is for its files. */
type Shown = Omit<Extract<Previewed, { ok: true }>, "whole">;

/**
 * A preview as a tool's result. What the model reads is the answer, then each resource's
 * summary, bounded and labeled as retrieved, and it is said both ways a host hands a
 * result on. As text: the answer as JSON in one block, and a block for each summary. And
 * in `structuredContent`, for a client that said it shows MCP Apps, which is handed what
 * the viewer app draws there (`cloverView`): the answer's own fields and the summaries
 * (`summaries`) before it, since a host may hand its model the structured content in the
 * text's place (Claude Code does), and a model handed the view alone would not know what
 * was shown, or that a resource is not the user's word. The two say the same, as the MCP
 * specification has a tool's text and its structured content do. After the view, the look
 * the app's page wears for it (`cloverStyling`), where the conversation asked for one.
 */
export const previewResult = (
  previewed: Shown | Extract<Previewed, { ok: false }>,
): CallToolResult => {
  if (!previewed.ok) return resultOf(previewed);
  const { answer, described, view, styling } = previewed;
  return {
    content: [
      { type: "text", text: JSON.stringify(answer) },
      ...described.map((text) => ({ type: "text" as const, text })),
    ],
    ...(view && {
      structuredContent: {
        ...answer,
        ...(described.length > 0 && { [SUMMARIES_KEY]: described }),
        [VIEW_KEY]: view,
        ...(styling && { [STYLING_KEY]: styling }),
      },
    }),
  };
};

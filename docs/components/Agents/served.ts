import "server-only";

import {
  CALLS,
  EXPORT_CALLS,
  type CallKey,
  type ExportCallKey,
} from "docs/lib/agents-calls";
import { local } from "docs/lib/agents-read";
import type { Exported, ExportedFile } from "docs/lib/compose/export";
import type { Layout } from "docs/lib/compose/layout";
import { runTool } from "docs/lib/compose/run";
import type { Line } from "docs/lib/live-code";

import cloverPackage from "../../../packages/clover/package.json";
import {
  PREVIEW_TOOL,
  preview,
} from "../../../packages/clover/mcp/src/preview";
import { type Identity, callOf } from "../../../packages/clover/mcp/src/record";
import { previewResult } from "../../../packages/clover/mcp/src/result";

/**
 * What AI + MCP's conversations show that is written rather than drawn: the files an
 * assistant exports, the summary an assistant is given and the line the server keeps,
 * each written as the page is built, by the functions Clover's MCP server answers with
 * (`docs/lib/compose/run.ts`, `packages/clover/mcp/src/preview.ts`, `result.ts`,
 * `record.ts`).
 * Their resources are of Hokusai's Thirty-six Views of Mount Fuji, the page's first
 * example, each read from its copy kept as fetched (`local`, `docs/lib/agents-read.ts`),
 * so a build reads nothing from the web, and what the page shows is what the server
 * answers for them.
 */

/**
 * The files `clover_export_layout` writes for a call, through the engine: the layout
 * `clover_suggest_layout` gives for what was asked, exported with the page's title. The
 * build fails where either has nothing to give.
 */
export async function filesOf(key: ExportCallKey): Promise<ExportedFile[]> {
  const { resource, needs, title } = EXPORT_CALLS[key];
  const suggested = (await runTool(
    "clover_suggest_layout",
    { resource, needs },
    { fetch: local },
  )) as { ok: boolean; says?: string; layout?: Layout };
  if (!suggested.ok || !suggested.layout)
    throw new Error(`No suggestion for ${key}: ${suggested.says ?? ""}`);
  const exported = (await runTool(
    "clover_export_layout",
    { ...suggested.layout, title },
    { fetch: local },
  )) as Exported;
  if (!exported.ok)
    throw new Error(
      `No files for ${key}: ${exported.issues.map(({ says }) => says).join(" ")}`,
    );
  return exported.files;
}

/** The call as the server's preview takes it, and what it answers. */
async function previewed(key: CallKey) {
  const input = CALLS[key];
  const started = performance.now();
  const answered = await preview(input, { fetch: local, apps: true });
  if (!answered.ok) throw new Error(`No preview for ${key}: ${answered.says}`);
  return { input, answered, started };
}

/** The summary of each resource an assistant is given with a preview, labeled as data. */
export async function summaryOf(key: CallKey) {
  const { answered } = await previewed(key);
  const [summary] = answered.described;
  if (!summary) throw new Error(`No summary for ${key}.`);
  return summary;
}

/**
 * Who asks, as Claude says of itself to a server it adds (`identityOf` in `record.ts`,
 * whose own test names it so), and the version of Clover that answers.
 */
const CLAUDE: Identity = {
  clover: cloverPackage.version,
  client: "claude-ai",
  clientVersion: "0.1.0",
  revision: "2025-06-18",
  apps: true,
};

/** The line the server for everyone keeps for a preview, as it writes it to its log. */
export async function lineOf(key: CallKey) {
  const { input, answered, started } = await previewed(key);
  return JSON.stringify(
    callOf(
      PREVIEW_TOOL,
      input,
      answered,
      previewResult(answered),
      started,
      CLAUDE,
    ),
  );
}

/** Text as a code block's lines, a line of it a line of the block. */
export const linesOf = (text: string): Line[] =>
  text.split("\n").map((line) => ({
    depth: 0,
    tokens: line ? [{ text: line }] : [],
  }));

/** One line of JSON, its keys, strings, numbers and words each in its color. */
export const jsonLine = (text: string): Line[] => [
  {
    depth: 0,
    tokens: Array.from(
      text.matchAll(
        /("(?:[^"\\]|\\.)*")(\s*:)?|(-?\d+(?:\.\d+)?)|(true|false|null)|([{}[\],:])|(\s+)/g,
      ),
      ([all, string, colon, number, word, mark]) => {
        if (string)
          return colon
            ? [
                { kind: "property" as const, text: string },
                { kind: "punctuation" as const, text: colon },
              ]
            : [{ kind: "string" as const, text: string }];
        if (number) return [{ kind: "number" as const, text: number }];
        if (word) return [{ kind: "keyword" as const, text: word }];
        if (mark) return [{ kind: "punctuation" as const, text: mark }];
        return [{ text: all }];
      },
    ).flat(),
  },
];

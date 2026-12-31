import React from "react";

import type { CallKey, ExportCallKey } from "docs/lib/agents-calls";

import { sizeOf } from "../../../packages/clover/mcp/viewer/src/files";
import { CodeLines } from "./CodeLines";
import { Files, type ShownFile } from "./Files";
import { exportedFor, jsonLine, lineOf, linesOf, summaryOf } from "./served";

/*
 * What comes back in AI + MCP's conversations that is written rather than drawn, each
 * written as the page is built by the functions Clover's MCP server answers with
 * (`served.ts`), so the page's HTML, and its Markdown, hold it: the files an export
 * writes, the summary an assistant is given and the line the server keeps.
 */

/** Each format's language, as a fence names one, for its file's contents. */
const LANGUAGE: Record<string, string> = {
  react: "jsx",
  "web-components": "html",
  html: "html",
  css: "css",
  js: "js",
  json: "json",
};

/**
 * The files `Export a Clover layout` writes for a call, listed as Clover's viewer app
 * lists them in a conversation (`Files.tsx`), each its size as the app says it.
 */
export async function ExportedFiles({ call }: { call: ExportCallKey }) {
  const { files: written } = await exportedFor(call);
  const files: ShownFile[] = written.map(
    ({ path, format, about, content }) => ({
      path,
      about,
      content,
      lang: LANGUAGE[format] ?? "text",
      size: sizeOf(content),
    }),
  );
  return <Files files={files} />;
}

/** The summary of a resource an assistant is given with a preview, as text. */
export async function GivenSummary({ call }: { call: CallKey }) {
  return <CodeLines lang="text" lines={linesOf(await summaryOf(call))} />;
}

/** The line the server for everyone keeps for a preview, as JSON. */
export async function KeptLine({ call }: { call: CallKey }) {
  return <CodeLines lang="json" lines={jsonLine(await lineOf(call))} />;
}

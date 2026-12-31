import { exportLayout, workToRead } from "docs/lib/compose/export";
import {
  type Issue,
  LAYOUT_TAKES,
  SITE_NOTE,
  goesInLayout,
  unread,
} from "docs/lib/compose/layout";
import { readJson, readResource } from "docs/lib/compose/read-resource";
import type { SkillTexts } from "docs/lib/compose/skills";
import { structureOf } from "docs/lib/compose/structure";
import { asksForWords, suggest } from "docs/lib/compose/suggest";
import { compose } from "docs/lib/compose/write";

/**
 * The agent tools the engine answers by itself, with no page to draw on (AGENTS.md,
 * "Agent tools (WebMCP)"): the parts for needs or for a resource, a layout checked and
 * written as code, and the same layout written as files to save, download or commit
 * (Mat, 2026-12-21). A docs page runs them through this (`docs/lib/webmcp/run.ts`), and
 * so does Clover for MCP servers (`packages/clover/mcp/src/server.ts`), which offers them
 * to an agent with no browser: one piece of code, so the two answer alike. A preview is
 * drawn on a page, so the page keeps it.
 */
export const ENGINE_TOOLS = [
  "clover_suggest_layout",
  "clover_compose_layout",
  "clover_export_layout",
] as const;

export type EngineTool = (typeof ENGINE_TOOLS)[number];

export const isEngineTool = (name: string): name is EngineTool =>
  (ENGINE_TOOLS as readonly string[]).includes(name);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

export interface RunOptions {
  /** The caller's cancel, which stops a resource being read. */
  signal?: AbortSignal;
  /**
   * What fetches a resource: a page's own `fetch`, by default. A server gives one that
   * keeps to the addresses it may read.
   */
  fetch?: typeof globalThis.fetch;
  /**
   * The skills a suggestion hands on (`skills.ts`): a server's, which speak of its own
   * preview. A page has none, and is answered with the docs that say it.
   */
  skills?: SkillTexts;
}

/**
 * What a tool that takes a layout was given, the layout read where it is: by itself, as
 * the tool's schema has it, or by its name, `{ layout: { … } }`, as a preview takes one
 * and answers with one (`packages/clover/mcp/src/preview.ts`), so an agent hands on the
 * layout of what is shown as it came. What is given beside it stands before its own.
 */
export function layoutGiven(input: unknown): Record<string, unknown> {
  const given = isRecord(input) ? input : {};
  const { layout, ...beside } = given;
  return isRecord(layout) ? { ...layout, ...beside } : given;
}

/** The flavors code is written in, as `clover_compose_layout` takes them. */
export const FLAVORS = ["react", "html"] as const;

/** What each of those tools takes, as its schema lists it (held by `tools.test.ts`). */
export const TAKES: Record<EngineTool, Record<string, string>> = {
  clover_suggest_layout: { needs: "", resource: "" },
  clover_compose_layout: { ...LAYOUT_TAKES, flavor: "" },
  clover_export_layout: {
    ...LAYOUT_TAKES,
    formats: "",
    title: "",
    site: "",
  },
};

/**
 * What a host adds of its own to every call's arguments, whatever the tool: a name that
 * starts with `_`, the ids it follows a call by, and the two others n8n's MCP client
 * sends, `action` and `chatInput`. Passed over in silence, as the model that wrote the
 * call never sent them and could not take them out. (MCP's own `_meta` is beside the
 * arguments, not among them.)
 */
const HOSTS =
  /^_|^(session|tool_?call|request|conversation|thread|chat|message|trace|run)_?id$|^(action|chatInput)$/i;

/**
 * What a tool was given of what it takes, and an error for each argument it does not
 * (`unread`), but a host's own: a call is never answered as if one had been read. A tool
 * whose schema says what it takes is still sent others, since few hosts hold a call to
 * the schema, and until 2026-12-21 each was dropped: a `query` was answered as if nothing
 * had been asked.
 */
export function argumentsOf(
  tool: string,
  input: unknown,
  takes: Record<string, string>,
  goes?: (key: string) => string | undefined,
): { given: Record<string, unknown>; issues: Issue[] } {
  const names = Object.keys(takes);
  const all = Object.entries(isRecord(input) ? input : {}).filter(
    ([key]) => names.includes(key) || !HOSTS.test(key),
  );
  return {
    given: Object.fromEntries(all.filter(([key]) => names.includes(key))),
    issues: unread(Object.fromEntries(all), "", `\`${tool}\``, takes, goes),
  };
}

/** A layout's tool's arguments, the layout's own among them. */
const layoutArguments = (
  tool: "clover_compose_layout" | "clover_export_layout",
  input: Record<string, unknown>,
) => {
  const inLayout = goesInLayout(input);
  // What a layout's own file keeps for the next export: taken with it, and no argument.
  const { numbered, ...asked } = input;
  const { given, issues } = argumentsOf(tool, asked, TAKES[tool], (key) =>
    // Left by its name where it is no object (`layoutGiven`).
    key === "layout"
      ? 'A layout is an object, by itself or as `layout`: { "parts": [{ "part": "Body" }] }.'
      : inLayout(key),
  );
  return {
    given: numbered === undefined ? given : { ...given, numbered },
    issues,
  };
};

/** An answer; or where the call gives what goes unread, that, with what else is wrong. */
const answered = (
  answer: { ok: true } | { ok: false; issues: Issue[] },
  issues: Issue[],
) =>
  issues.length
    ? { ok: false, issues: [...issues, ...(answer.ok ? [] : answer.issues)] }
    : answer;

/**
 * What one of those tools answers: plain data, a failure too (`ok: false`, with what is
 * wrong and how to put it right), never a thrown error but the caller's own cancel.
 */
export async function runTool(
  name: EngineTool,
  input: unknown,
  { signal, fetch, skills }: RunOptions = {},
): Promise<unknown> {
  switch (name) {
    case "clover_suggest_layout": {
      const { given, issues } = argumentsOf(name, input, TAKES[name]);
      if (issues.length)
        return { ok: false, says: "What is asked for does not hold.", issues };
      if (given.resource === undefined)
        return suggest(given, undefined, undefined, skills);
      // An address, a content state, or the resource itself, given whole as JSON.
      const read = await readResource(given.resource, {
        signal,
        fetch,
        words: asksForWords(given.needs),
      });
      return read.ok ? suggest(given, read, undefined, skills) : read;
    }
    case "clover_compose_layout": {
      // The title of an exported page, which its layout's file has: `checkLayout` says of it.
      const { title, site, ...asked } = layoutGiven(input);
      const { given, issues } = layoutArguments(name, asked);
      const { flavor: named, ...layout } = given;
      const flavor = FLAVORS.find(
        (each) => each === String(named ?? "react").toLowerCase(),
      );
      if (!flavor)
        issues.push({
          level: "error",
          at: "flavor",
          says: "The flavors are react, and html, for Clover's web components.",
        });
      const composed = compose({ ...layout, title }, flavor ?? "react");
      if (composed.ok && site)
        composed.notes.push({ level: "note", at: "site", says: SITE_NOTE });
      return answered(composed, issues);
    }
    case "clover_export_layout": {
      const { given, issues } = layoutArguments(name, layoutGiven(input));
      /*
       * Annotations say which Manifest they are in, so that they open by themselves: read
       * the work, where neither they nor the layout says whether it is one.
       */
      const work = issues.length ? undefined : workToRead(given);
      const read = work && (await readJson(work, { signal, fetch }));
      const manifest =
        read && read.ok && structureOf(read.json)?.type === "Manifest"
          ? work
          : undefined;
      return answered(exportLayout(given, manifest), issues);
    }
  }
}

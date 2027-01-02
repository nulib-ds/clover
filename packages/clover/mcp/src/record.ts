/*
 * What the service for everyone records of what it is asked (Mat, 2026-12-18: "develop
 * a method for tracking of queries and tool calls. it could be analytics or just
 * logging.", then, of the plan for it: a line in the function's log for each call, the
 * words of a need Clover had nothing for kept cut short, kept a year, and a dashboard
 * with saved queries): a line for each call of a tool, each read of the web the viewer
 * app asks for, and each client that connects, so what Clover is asked for, how often,
 * and how well can be read.
 *
 * It is the least that says so. Of a call: the tool, how it went (and of a failure its
 * kind, never its words), how long it took and how much came in and went out; what was
 * asked, in Clover's own words (the capabilities, parts and templates a need named, as
 * the engine reads it); of a need Clover had nothing for, its first words, lowercase and
 * cut short, unless they hold what could tell who asked or where (an address, an email,
 * a long number); the resources by how many, their hosts and their types, never an
 * address or the JSON given, and nothing of a site that names a person (`siteOnly`); of
 * an export, whether it was for a site on GitHub or one of another kind, never which; and
 * what else the call asked for, as a count or a yes (words to search for, a place,
 * annotations, places to compare, a look), never its words. Of a read: its host, or the
 * file of the app's own it gave, what the web answered and how much. Of the client: the
 * name and version it gave itself, the revision of MCP it speaks, and whether it shows
 * MCP Apps. Nothing that tells who asked: no address on the network (the service reads
 * none), no session's id, no words to search for, no annotation's text.
 *
 * Only the service records (`lambda.ts`, which writes each line to its log). A server a
 * person runs on their own computer, over stdio or `--http`, is given no recorder, and
 * records nothing.
 */
import { isIP } from "node:net";
import type {
  CallToolResult,
  ReadResourceResult,
} from "@modelcontextprotocol/server";
import {
  addressOf,
  EXPORT_FORMATS,
  findPart,
  findTemplate,
  layoutGiven,
  type Meaning,
  needsWrong,
  placeOf,
  readNeeds,
  siteOnly,
  wholeOf,
} from "./engine";
import { asRecord } from "./iiif";
import { fileOf, webRequestOf } from "./wire";

declare const __CLOVER_VERSION__: string;

/**
 * How a call went: answered; answered with what does not hold or could not be read
 * (`ok: false`), which the agent is told how to put right; a fault of the server's own;
 * or let go of by the client, or by the function's deadline, before it was answered.
 */
export type Outcome = "ok" | "failed" | "error" | "cancelled";

/**
 * What kind of failure, by the engine's own words for it, never the words themselves:
 * what the call gave does not hold; the layout does not hold; an address the server does
 * not read; the resource answered with an error's status, did not answer in time, could
 * not be reached, was larger than is read, was not JSON, or was not IIIF Clover opens.
 */
export type Failure =
  | "input"
  | "layout"
  | "refused"
  | "status"
  | "timeout"
  | "unreachable"
  | "too-large"
  | "not-json"
  | "not-iiif";

/** Who answered, and who asked, as a client says it of itself. */
export interface Identity {
  /** The version of Clover that answered. */
  clover: string;
  /** The client's name, as it gave it: `claude-ai`, `claude-code`. */
  client?: string;
  clientVersion?: string;
  /** The revision of MCP it speaks: `2025-06-18`. */
  revision?: string;
  /** Whether it said it shows MCP Apps, which decides whether a preview shows a view. */
  apps?: boolean;
}

/** A call of one of the model's tools. */
export interface CallRecord extends Identity {
  event: "call";
  tool: string;
  outcome: Outcome;
  failure?: Failure;
  /** The status a resource answered with, where that is the failure. */
  status?: number;
  /** How many places what was given does not hold, where it is said so. */
  issues?: number;
  /** How long it took to answer, in milliseconds. */
  ms: number;
  /** What the call gave, and what it was answered, in bytes. */
  bytesIn: number;
  bytesOut?: number;
  /** How many needs it gave, and how many Clover had nothing for. */
  needs?: number;
  unmatched?: number;
  /** A preview's: needs the resources cannot meet, which nothing is drawn for. */
  unmet?: number;
  /** How many resources it named, and how many of them were given whole, as JSON. */
  resources?: number;
  json?: number;
  /** IIIF's version of a resource read: 2, 3 or 4. */
  version?: number;
  /**
   * A preview's layout: the fitter's rule for it (`browse`, `compare`, `template`,
   * `map`, `beside`, `read`, `look`), one given (`given`), places compared (`places`), or
   * the Viewer.
   */
  layout?: string;
  /** Whether a preview showed a view in the conversation, or gave code. */
  shown?: boolean;
  /**
   * Whether a preview, or an export asked for as one is, was given words to search for,
   * and a place to open at.
   */
  search?: boolean;
  at?: boolean;
  /** How many annotations it was given, and places to compare. */
  annotations?: number;
  compare?: number;
  /** Whether a preview was asked for a look of its own. */
  styling?: boolean;
  /** The flavor of code a layout was written in, and its template. */
  flavor?: string;
  template?: string;
  /** An export's: the formats asked for, by Clover's words, and whether a title was given. */
  formats?: string[];
  title?: boolean;
  /** And where its files are to be online: on GitHub, or on a site of the person's own. */
  site?: "github" | "own";
  /** What was asked, in Clover's words: capabilities, parts, templates, the Viewer. */
  asked?: string[];
  /** The first words of each need Clover had nothing for, cut short (`wordsOf`). */
  unmatchedWords?: string[];
  /** Where the resources are: each one's host, never its address. */
  hosts?: string[];
  /** What they are, by IIIF's names (`Manifest`, `Collection`). */
  types?: string[];
  /** What a resource has, as Clover's capabilities. */
  has?: string[];
  /** The parts a layout holds. */
  parts?: string[];
}

/** A read of the web the viewer app asked for: by a read of a resource, or a tool. */
export interface ReadRecord extends Identity {
  event: "read";
  via: "resource" | "tool";
  outcome: Outcome;
  /** Why nothing was passed on (`WebRefusal`), or `apps`, for a client with no app. */
  refused?: string;
  status?: number;
  /** How many seconds the web asked to be left before it is asked again (`Retry-After`). */
  again?: number;
  ms: number;
  /** Where it read from: the host alone. */
  host?: string;
  /** Or which file of the viewer app's own it gave (`viewer-files.ts`). */
  file?: string;
  /** What the web answered: its media type, with no parameters, and its bytes. */
  type?: string;
  bytes?: number;
  /** And what the server answered the app with, in bytes. */
  bytesOut?: number;
}

/** A client that said it is ready, as a client of a revision before 2026-07-28 does. */
export interface ConnectRecord extends Identity {
  event: "connect";
}

export type Recorded = CallRecord | ReadRecord | ConnectRecord;

/** What takes each line: the function's log, or a test's list. */
export type Recorder = (line: Recorded) => void;

/**
 * Every field a line may have, as its log's queries name them (`message.<field>`):
 * `record.test.ts` holds the saved queries and the dashboard to these.
 */
export const FIELDS = [
  "event",
  "tool",
  "via",
  "outcome",
  "failure",
  "refused",
  "status",
  "again",
  "issues",
  "ms",
  "bytesIn",
  "bytesOut",
  "clover",
  "client",
  "clientVersion",
  "revision",
  "apps",
  "needs",
  "unmatched",
  "unmet",
  "resources",
  "json",
  "version",
  "layout",
  "shown",
  "search",
  "at",
  "annotations",
  "compare",
  "styling",
  "flavor",
  "formats",
  "title",
  "site",
  "template",
  "host",
  "file",
  "type",
  "bytes",
  "asked",
  "unmatchedWords",
  "hosts",
  "types",
  "has",
  "parts",
] as const;

/** The most a list in a line holds: so a line's fields stay within what its log finds. */
const MOST_LISTED = 24;

/** The most of a need's words kept, where Clover had nothing for it. */
export const MOST_WORDS = 40;

/** What a client's name and version are kept to. */
export const MOST_NAME = 64;
export const MOST_VERSION = 32;

/** IIIF's names for what Clover opens, the only types a line names. */
const TYPES = new Set([
  "Manifest",
  "Collection",
  "Canvas",
  "Timeline",
  "Scene",
  "Annotation",
  "AnnotationPage",
  "AnnotationCollection",
  "ImageService1",
  "ImageService2",
  "ImageService3",
]);

/** A revision of MCP, as the protocol names one: its date. */
const REVISION = /^\d{4}-\d{2}-\d{2}$/;

/** A capability, as the engine names one: `3d`, `information-panel`. */
const CAPABILITY = /^[a-z0-9][a-z0-9-]{0,39}$/;

/** What a fitter's rule or a refusal is called: one lowercase word. */
const WORD = /^[a-z][a-z-]{0,23}$/;

const unique = <T>(list: T[]): T[] => [...new Set(list)];

/** A list of what was given: one thing as a list of one, nothing as none. */
const listOf = (value: unknown): unknown[] =>
  Array.isArray(value)
    ? value
    : value === undefined || value === null
      ? []
      : [value];

const given = (value: unknown): boolean =>
  value !== undefined && value !== null;

/** A client's words, kept: printable ASCII, trimmed, short, and nothing where none is left. */
export const printable = (text: unknown, most: number): string | undefined => {
  if (typeof text !== "string") return undefined;
  const kept = text
    .replace(/[^\x20-\x7e]/g, "")
    .trim()
    .slice(0, most)
    .trim();
  return kept || undefined;
};

/** Bytes of text, as UTF-8 sends them. */
const bytesOf = (text: string): number => Buffer.byteLength(text, "utf8");

/** Milliseconds since `started`, whole. */
const since = (started: number): number =>
  Math.round(performance.now() - started);

/** What a client says of itself, and of the server it reached, as each line carries it. */
export interface Told {
  /** Its name and version, as it gave them (`clientInfo`). */
  clientInfo?: unknown;
  /** The revision of MCP it speaks. */
  revision?: unknown;
  /** Whether it said it shows MCP Apps. */
  apps?: boolean;
}

/** Who answered and who asked, kept to what a line holds. */
export const identityOf = ({ clientInfo, revision, apps }: Told): Identity => {
  const info = asRecord(clientInfo);
  const client = printable(info?.name, MOST_NAME);
  const clientVersion = printable(info?.version, MOST_VERSION);
  const speaks =
    typeof revision === "string" && REVISION.test(revision)
      ? revision
      : undefined;
  return {
    clover: __CLOVER_VERSION__,
    ...(client && { client }),
    ...(clientVersion && { clientVersion }),
    ...(speaks && { revision: speaks }),
    ...(apps !== undefined && { apps }),
  };
};

/**
 * Names that are no host on the public web: a computer's own, a network's own, and those
 * set aside for tests and examples. Such a name says something of where the person who
 * gave it is, and the server reads none of them besides.
 */
const OWN_NETWORK =
  /(?:^|\.)(?:localhost|local|internal|intranet|lan|home|corp|private|test|example|invalid|onion|home\.arpa)$/;

/**
 * A name with an IP address in it, as services that answer for any address name one
 * (`10.0.0.5.nip.io`, `10-0-0-5.sslip.io`): it says as much as the address would.
 */
const HIDES_IP = /(?:^|[.-])\d{1,3}(?:[.-]\d{1,3}){3}(?:[.-]|$)/;

/**
 * Where an address is: its host, with its port where one is given (`iiif.io`), as
 * IIIF's publishers are told apart. Nothing for an address that is no host on the public
 * web: a number (an IP address), a name with one in it, a name with no dot, or a name
 * set aside for a network of its own.
 */
export const hostOf = (address: unknown): string | undefined => {
  if (typeof address !== "string") return undefined;
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return undefined;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return undefined;
  const name = url.hostname.toLowerCase().replace(/\.$/, "");
  if (
    !name.includes(".") ||
    isIP(name.replace(/^\[|\]$/g, "")) ||
    HIDES_IP.test(name) ||
    OWN_NETWORK.test(name)
  )
    return undefined;
  return siteOnly(url)?.slice(0, 253);
};

/**
 * What could tell who asked, or where, in a need's words: an email, an address on the
 * web, a domain's name, a long number (a telephone's, an account's, a postal code), and
 * a service people have sites at, which a name of theirs goes with ("put it on my GitHub,
 * nulib").
 */
const TELLS = [
  /@/,
  /:\/\//,
  /\bwww\./,
  /\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}\b/,
  /\d{5,}/,
  /(?:\d[\s().+-]*){7,}/,
  /\b(?:git ?hub|git ?lab|codeberg|netlify|vercel|neocities|wordpress)\b/,
];

/**
 * The words of a need Clover had nothing for, as a line keeps them (Mat, 2026-12-18:
 * "Unmatched, cut short"): lowercase, on one line, the first `MOST_WORDS` characters;
 * nothing where they hold what could tell who asked, or where (`TELLS`). What is looked
 * through is twice what is kept, so an email or a number the cut would halve is still
 * found, and no more, so a need of any length is looked through as quickly.
 */
export const wordsOf = (need: string): string | undefined => {
  const plain = need
    .slice(0, MOST_WORDS * 4)
    .toLowerCase()
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MOST_WORDS * 2);
  if (!plain || TELLS.some((tell) => tell.test(plain))) return undefined;
  return plain.slice(0, MOST_WORDS).trim();
};

/**
 * A meaning, in Clover's words: a capability, a part, a template, the Viewer, the Root, a
 * skill or a group.
 */
const wordOf = (meaning: Meaning): string =>
  "capability" in meaning
    ? meaning.capability
    : "part" in meaning
      ? meaning.part
      : "template" in meaning
        ? `${meaning.template} template`
        : "viewer" in meaning
          ? "Viewer"
          : "root" in meaning
            ? "Root"
            : "skill" in meaning
              ? meaning.skill
              : meaning.group;

/** What needs asked for, in Clover's words, and the words of those it had nothing for. */
const askedOf = (needs: unknown): Partial<CallRecord> => {
  if (!given(needs) || needsWrong(needs)) return {};
  const list = needs as string[];
  const { meant, unknown } = readNeeds(list);
  const asked = unique(
    meant.flatMap(({ meanings }) => meanings.map(wordOf)),
  ).slice(0, MOST_LISTED);
  const words = unique(
    unknown.flatMap(({ need }) => wordsOf(need) ?? []),
  ).slice(0, MOST_LISTED);
  return {
    needs: list.length,
    ...(unknown.length > 0 && { unmatched: unknown.length }),
    ...(asked.length > 0 && { asked }),
    ...(words.length > 0 && { unmatchedWords: words }),
  };
};

/**
 * The resources a call names, each as a tool takes one: how many, how many whole, as
 * JSON, and the hosts of the others, by their addresses or a content state's. One at the
 * place the page is for (`site`) has none: a layout brought back reads what is long from
 * there, and that place is a person's, never said.
 */
const resourcesOf = (list: unknown[], site?: unknown): Partial<CallRecord> => {
  const named = list.filter((each) => given(each) && each !== "");
  const placed = placeOf(site);
  const theirs = placed.ok ? new URL(placed.place.folder).host : undefined;
  let json = 0;
  const hosts: string[] = [];
  for (const each of named) {
    if (wholeOf(each)) json += 1;
    else {
      const address = addressOf(each);
      const host = hostOf(address);
      if (host && new URL(address!).host !== theirs) hosts.push(host);
    }
  }
  const where = unique(hosts).slice(0, MOST_LISTED);
  return {
    ...(named.length > 0 && { resources: named.length }),
    ...(json > 0 && { json }),
    ...(where.length > 0 && { hosts: where }),
  };
};

/** The types of what was read, by IIIF's names for what Clover opens. */
const typesOf = (list: unknown[]): Partial<CallRecord> => {
  const types = unique(
    list.filter(
      (type): type is string => typeof type === "string" && TYPES.has(type),
    ),
  );
  return types.length > 0 ? { types } : {};
};

/**
 * What a layout holds, by Clover's names: the Viewer's template, or the parts, each as
 * the catalog names it. What the catalog does not know is left out, so nothing of the
 * agent's own words is kept.
 */
const layoutOf = (value: unknown): Partial<CallRecord> => {
  const layout = asRecord(value);
  if (!layout) return {};
  if ("viewer" in layout) {
    const named = asRecord(layout.viewer)?.template;
    const template =
      named === undefined
        ? "Default"
        : typeof named === "string"
          ? findTemplate(named)?.name
          : undefined;
    return template ? { template } : {};
  }
  const parts: string[] = [];
  const walk = (nodes: unknown, depth: number) => {
    if (!Array.isArray(nodes) || depth > 8) return;
    for (const node of nodes) {
      const each = asRecord(node);
      if (!each) continue;
      const name =
        typeof each.part === "string" ? findPart(each.part)?.name : undefined;
      if (name) parts.push(name);
      walk(each.children, depth + 1);
    }
  };
  walk(layout.parts, 0);
  const named = unique(parts).slice(0, MOST_LISTED);
  return named.length > 0 ? { parts: named } : {};
};

/**
 * A failure's kind, by the engine's words for it (`read-resource.ts`, `guard.ts`): the
 * first of these that what it says, or an issue's, holds.
 */
const FAILURES: [RegExp, Failure][] = [
  [/did not answer within/, "timeout"],
  [/could not be read: its server did not answer/, "unreachable"],
  [/ answered \d{3}\./, "status"],
  [/is larger than|more than an answer holds/, "too-large"],
  [/is not JSON|does not parse/, "not-json"],
  [/not a IIIF|which no layout is fitted to/, "not-iiif"],
  [
    /address is read|a user name or a password|this computer or a private network|a link-local address|redirected more than/,
    "refused",
  ],
];

/** Where an export's call is wrong, and its layout is not. */
const BESIDE_A_LAYOUT =
  /^(formats|site|needs|search|at|annotations|compare)(?![\w-])/;

/** What a failed answer says went wrong: its kind, a status, how many issues. */
export const failureOf = (
  tool: string,
  answer: unknown,
): Pick<CallRecord, "failure" | "status" | "issues"> => {
  const said = asRecord(answer) ?? {};
  const issues = listOf(said.issues).flatMap((issue) => {
    const each = asRecord(issue);
    return each ? [each] : [];
  });
  const errors = issues.filter((issue) => issue.level !== "note");
  const texts = [said.says, ...errors.map((issue) => issue.says)].filter(
    (text): text is string => typeof text === "string",
  );
  const counted = errors.length > 0 ? { issues: errors.length } : {};
  for (const [pattern, failure] of FAILURES) {
    const text = texts.find((each) => pattern.test(each));
    if (!text) continue;
    const status = Number(/ answered (\d{3})\./.exec(text)?.[1]);
    return {
      failure,
      ...(failure === "status" && status > 0 && { status }),
      ...counted,
    };
  }
  // A layout written as code or files, but for what an export takes beside one.
  const writes =
    tool === "clover_compose_layout" ||
    (tool === "clover_export_layout" &&
      !errors.every(({ at }) => BESIDE_A_LAYOUT.test(String(at))));
  const layout =
    writes ||
    texts.some((text) => text.startsWith("The layout does not hold")) ||
    errors.some(
      (issue) => typeof issue.at === "string" && issue.at.startsWith("layout"),
    );
  return { failure: layout ? "layout" : "input", ...counted };
};

/** Whether an answer says it failed: `ok: false`. */
const failed = (answer: unknown): boolean => asRecord(answer)?.ok === false;

/** What a call of `clover_suggest_layout` asked for, and what its resource has. */
const suggestOf = (asked: Record<string, unknown>, answer: unknown) => {
  const read = asRecord(asRecord(answer)?.resource);
  const structure = asRecord(read?.structure);
  const has = unique(
    listOf(asRecord(answer)?.has).flatMap((each) => {
      const capability = asRecord(each)?.capability;
      return typeof capability === "string" && CAPABILITY.test(capability)
        ? [capability]
        : [];
    }),
  ).slice(0, MOST_LISTED);
  const version = structure?.version;
  return {
    ...askedOf(asked.needs),
    ...resourcesOf([asked.resource]),
    ...(typeof version === "number" &&
      [2, 3, 4].includes(version) && { version }),
    ...typesOf([structure?.type]),
    ...(has.length > 0 && { has }),
  };
};

/** What a call of `clover_compose_layout` asked for: its flavor and what its layout holds. */
const composeOf = (asked: Record<string, unknown>) => ({
  flavor: asked.flavor === "html" ? "html" : "react",
  ...resourcesOf([asked.resource, ...listOf(asked.resources)], asked.site),
  ...layoutOf(asked),
});

/** The formats an export knows, and the words it takes for one. */
const FORMATS = new Set<string>(EXPORT_FORMATS);
const formatOf = (word: string) =>
  /^web ?components$/.test(word) ? "web-components" : word;

/**
 * What a call says beside a layout of what to show: that it has words to search for and a
 * place, and how many annotations and places to compare, with none of their words.
 */
const showsOf = ({
  search,
  at,
  annotations,
  compare,
}: Record<string, unknown>): Partial<CallRecord> => ({
  ...(typeof search === "string" && search.trim() && { search: true }),
  ...(given(at) && { at: true }),
  ...(Array.isArray(annotations) && { annotations: annotations.length }),
  ...(Array.isArray(compare) && { compare: compare.length }),
});

/**
 * What a call of `clover_export_layout` asked for: the formats, by Clover's words alone,
 * whether the page was titled and what kind of site it is for, never the title or the
 * site, and what its layout holds, or what a preview would show it by (`as-shown.ts`).
 */
const exportOf = (asked: Record<string, unknown>): Partial<CallRecord> => {
  const formats = unique(
    listOf(asked.formats).flatMap((each) => {
      const word =
        typeof each === "string" ? formatOf(each.trim().toLowerCase()) : "";
      return FORMATS.has(word) ? [word] : [];
    }),
  );
  const placed = placeOf(asked.site);
  return {
    ...(formats.length > 0 && { formats }),
    ...(typeof asked.title === "string" &&
      asked.title.trim() !== "" && { title: true }),
    ...(placed.ok && { site: placed.place.github ? "github" : "own" }),
    ...askedOf(asked.needs),
    ...resourcesOf([asked.resource, ...listOf(asked.resources)], asked.site),
    ...showsOf(asked),
    ...layoutOf(asked),
  };
};

/**
 * What a call of `clover_preview_layout` asked for: needs, resources and the rest, each
 * as a count or a yes; and of what it answered, the layout it chose and whether a view
 * was shown.
 */
const previewOf = (asked: Record<string, unknown>, answered: unknown) => {
  const layout = asRecord(asked.layout);
  const answer = asRecord(asRecord(answered)?.answer);
  const fitted = asRecord(answer?.fitted);
  const rule = fitted?.rule;
  return {
    ...askedOf(asked.needs),
    ...(Array.isArray(fitted?.unmet) && { unmet: fitted.unmet.length }),
    ...resourcesOf(
      [
        asked.resource,
        ...listOf(asked.resources),
        layout?.resource,
        ...listOf(layout?.resources),
      ],
      layout?.site,
    ),
    ...(answer && {
      layout:
        typeof rule === "string" && WORD.test(rule)
          ? rule
          : layout
            ? "given"
            : given(asked.compare)
              ? "places"
              : "viewer",
      shown: answer.shown === true,
    }),
    ...showsOf(asked),
    ...(given(asked.styling) && { styling: true }),
    ...typesOf([
      asRecord(answer?.resource)?.type,
      ...listOf(answer?.resources).map((each) => asRecord(each)?.type),
    ]),
    ...layoutOf(layout),
  };
};

/** What a call asked for and was answered, by its tool. */
const detailsOf = (
  tool: string,
  input: unknown,
  answer: unknown,
): Partial<CallRecord> => {
  const asked = asRecord(input) ?? {};
  switch (tool) {
    case "clover_suggest_layout":
      return suggestOf(asked, answer);
    case "clover_compose_layout":
      return composeOf(layoutGiven(asked));
    case "clover_export_layout":
      return exportOf(layoutGiven(asked));
    case "clover_preview_layout":
      return previewOf(asked, answer);
    default:
      return {};
  }
};

/** What a call gave, in bytes, as its JSON. */
const bytesIn = (input: unknown): number => {
  try {
    return bytesOf(JSON.stringify(input ?? {}));
  } catch {
    return 0;
  }
};

/**
 * A call's line, once it is answered: how it went, how long it took, what it was
 * answered, and what it asked for. `answer` is the tool's own (the engine's, or a
 * preview's), `result` what the client was sent.
 */
export const callOf = (
  tool: string,
  input: unknown,
  answer: unknown,
  result: CallToolResult,
  started: number,
  identity: Identity,
): CallRecord => ({
  event: "call",
  tool,
  ...(failed(answer)
    ? { outcome: "failed" as const, ...failureOf(tool, answer) }
    : { outcome: "ok" as const }),
  ms: since(started),
  bytesIn: bytesIn(input),
  bytesOut: bytesOf(JSON.stringify(result)),
  ...identity,
  ...detailsOf(tool, input, answer),
});

/** A call's line, where it was not answered: let go of first, or the server's fault. */
export const thrownOf = (
  tool: string,
  input: unknown,
  cancelled: boolean,
  started: number,
  identity: Identity,
): CallRecord => ({
  event: "call",
  tool,
  outcome: cancelled ? "cancelled" : "error",
  ms: since(started),
  bytesIn: bytesIn(input),
  ...identity,
  ...detailsOf(tool, input, undefined),
});

/** A media type, with no parameters, as a line names one: `image/jpeg`. */
const MEDIA_TYPE = /^[a-z0-9][\w.+-]{0,63}\/[a-z0-9][\w.+-]{0,63}$/;

/**
 * A read's line, once the server has answered the app: what it read from, what the web
 * answered and how much, or why nothing was passed on. The answer's first content is the
 * server's own (`WebAnswer`), and its second, where there is one, the bytes, with the
 * type the web gave them.
 */
export const readOf = (
  via: ReadRecord["via"],
  uri: string,
  read: ReadResourceResult,
  started: number,
  identity: Identity,
): ReadRecord => {
  const [first, second] = read.contents;
  let answer: Record<string, unknown> = {};
  try {
    const text = first && "text" in first ? first.text : undefined;
    answer = asRecord(JSON.parse(text || "{}")) ?? {};
  } catch {
    // Left as nothing said: the line still says the read was answered.
  }
  const refused =
    typeof answer.refused === "string" && WORD.test(answer.refused)
      ? answer.refused
      : undefined;
  const status = typeof answer.status === "number" ? answer.status : undefined;
  const type = second?.mimeType?.split(";")[0].trim().toLowerCase();
  const host =
    refused === "address" || refused === "private"
      ? undefined
      : hostOf(webRequestOf(uri)?.address);
  // One it gave: a name it has no file by is the client's words.
  const file = status === 200 && fileOf(uri);
  // A blob is base64, a byte to a character.
  const out = read.contents.reduce(
    (sum, each) =>
      sum +
      ("text" in each && typeof each.text === "string"
        ? bytesOf(each.text)
        : 0) +
      ("blob" in each && typeof each.blob === "string" ? each.blob.length : 0),
    0,
  );
  return {
    event: "read",
    via,
    outcome:
      refused !== undefined || (status !== undefined && status >= 400)
        ? "failed"
        : "ok",
    ...(refused && { refused }),
    ...(status !== undefined && { status }),
    ...(typeof answer.again === "number" && { again: answer.again }),
    ms: since(started),
    ...identity,
    ...(host && { host }),
    ...(file && { file }),
    ...(type && MEDIA_TYPE.test(type) && { type }),
    ...(typeof answer.bytes === "number" && { bytes: answer.bytes }),
    bytesOut: out,
  };
};

/** A read's line, where the server read nothing: for a client with no app, or let go of. */
export const unreadOf = (
  via: ReadRecord["via"],
  uri: string,
  outcome: "failed" | "cancelled" | "error",
  started: number,
  identity: Identity,
): ReadRecord => {
  const host = hostOf(webRequestOf(uri)?.address);
  return {
    event: "read",
    via,
    outcome,
    ...(outcome === "failed" && { refused: "apps" }),
    ms: since(started),
    ...identity,
    ...(host && { host }),
  };
};

/**
 * A line, written: made only where there is a recorder, and never a call's fault, so
 * one that cannot be made or written is let go of, and the call is answered as before.
 */
export const say = (
  record: Recorder | undefined,
  line: () => Recorded,
): void => {
  if (!record) return;
  try {
    record(line());
  } catch {
    // A line is never worth a call.
  }
};

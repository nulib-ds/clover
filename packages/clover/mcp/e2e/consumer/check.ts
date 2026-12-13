/*
 * A server of someone's own, on the package as npm gives it: `run.mjs` copies this file
 * into a folder where the packed package is installed beside the server SDK, compiles it
 * there with the compiler options beside it (`consumer.tsconfig.json`) and runs it.
 *
 * It is shaped as a server in use is, for any collection: a cache hint for every list
 * and read, four tools that show something, registered through `CloverUIResource`, each
 * with a title, an output schema and annotations, each handler inside a wrapper that
 * logs, a tool of the server's own beside them, and three origins declared for both
 * lists of domains. A client connects through the SDK's HTTP handler, at the 2026-07-28
 * protocol revision and at the one before it.
 */
import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import type { McpRequestContext } from "@modelcontextprotocol/server";
import { CloverUIResource } from "@nulib/clover/mcp";
import * as z from "zod/v4";

/** A collection's API, its image server and its media: any server names its own. */
const ORIGINS = [
  "https://api.example.org",
  "https://images.example.org",
  "https://media.example.org",
];
const API = `${ORIGINS[0]}/v1`;
const RESOURCE_URI = "ui://clover-viewer/mcp-app.html";
const APP = "text/html;profile=mcp-app";
const HOUR = { ttlMs: 3_600_000, cacheScope: "public" } as const;
/** The most an AWS Lambda may return at once, for a server that answers from one. */
const LAMBDA_MOST = 6 * 1024 * 1024;

const iiifContentSchema = z.object({
  iiifContentUrl: z.url().describe("A URL to a IIIF Manifest or Collection"),
});

const annotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};

const logged: string[] = [];
const eras: unknown[] = [];

/** A wrapper as a server puts around its handlers: a handler in, the same one out. */
const withToolLogging = <H extends (...args: any[]) => any>(
  toolName: string,
  handler: H,
): H =>
  ((...args: any[]) => {
    logged.push(toolName);
    return handler(...args);
  }) as H;

/** A view tool's result: the address twice, as structured content and as text. */
const show = (text: string, iiifContentUrl: string) => {
  const structuredContent = { iiifContentUrl };
  return {
    content: [
      { type: "text" as const, text },
      { type: "text" as const, text: JSON.stringify(structuredContent) },
    ],
    structuredContent,
  };
};

/** A page of results, addressed with its query in a token. */
const resultsAt = (path: string, input: Record<string, unknown>) => {
  const { size, page, ...query } = input;
  const address = new URL(`${API}/${path}`);
  address.searchParams.set("token", btoa(JSON.stringify(query)));
  address.searchParams.set("size", String(size));
  address.searchParams.set("page", String(page));
  return address.toString();
};

const viewWorkConfig = {
  title: "View Work",
  description: "View a work in an interactive viewer.",
  inputSchema: z.object({
    work_id: z.string().describe("The ID of the work to view"),
  }),
  outputSchema: iiifContentSchema,
  annotations,
};
const ViewWorkTool = {
  name: "view-work",
  config: viewWorkConfig,
  handler: async ({ work_id }: z.infer<typeof viewWorkConfig.inputSchema>) =>
    show(`${work_id} - "A work"`, `${API}/works/${work_id}/manifest`),
};

const viewCollectionConfig = {
  title: "View Collection",
  description: "View a collection in an interactive viewer.",
  inputSchema: z.object({
    collection_id: z.string().describe("The ID of the collection to view"),
  }),
  outputSchema: iiifContentSchema,
  annotations,
};
const ViewCollectionTool = {
  name: "view-collection",
  config: viewCollectionConfig,
  handler: async ({
    collection_id,
  }: z.infer<typeof viewCollectionConfig.inputSchema>) =>
    show(
      `${collection_id} - "A collection"`,
      `${API}/collections/${collection_id}`,
    ),
};

/** A search's input: optional fields, an enum, numbers with defaults. */
const searchSchema = z.object({
  query: z.string().optional().describe("Words to search for"),
  work_type: z.enum(["Image", "Audio", "Video"]).optional(),
  size: z.number().int().min(1).max(100).default(10),
  page: z.number().int().min(1).default(1),
});
const ViewSearchResultsTool = {
  name: "view-search-results",
  config: {
    title: "View Search Results",
    description: "View the results of a search in an interactive viewer.",
    inputSchema: searchSchema,
    outputSchema: iiifContentSchema,
    annotations,
  },
  handler: async (input: z.infer<typeof searchSchema>) =>
    show("Search results", resultsAt("search", input)),
};

const similarSchema = z.object({
  work_id: z.string().describe("The ID of the work to find others like"),
  size: z.number().int().min(1).max(100).default(10),
  page: z.number().int().min(1).default(1),
});
const ViewSimilarWorksTool = {
  name: "view-similar-works",
  config: {
    title: "View Similar Works",
    description: "View works like another in an interactive viewer.",
    inputSchema: similarSchema,
    outputSchema: iiifContentSchema,
    annotations,
  },
  handler: async ({ work_id, ...rest }: z.infer<typeof similarSchema>) =>
    show("Similar works", resultsAt(`works/${work_id}/similar`, rest)),
};

const VIEW_TOOLS = [
  ViewWorkTool,
  ViewCollectionTool,
  ViewSearchResultsTool,
  ViewSimilarWorksTool,
].map(({ name }) => name);

/** A tool of the server's own, with no app to show its result in. */
const SearchTool = {
  name: "search-works",
  config: {
    title: "Search Works",
    description: "Search works.",
    inputSchema: searchSchema,
    annotations,
  },
  handler: async (input: z.infer<typeof searchSchema>) => ({
    content: [{ type: "text" as const, text: JSON.stringify(input) }],
  }),
};

const createServer = (ctx?: McpRequestContext) => {
  eras.push(ctx?.era);

  const server = new McpServer(
    { name: "consumer", version: "1.0.0" },
    {
      cacheHints: {
        "tools/list": HOUR,
        "resources/list": HOUR,
        "resources/read": HOUR,
      },
    },
  );

  server.registerTool(
    SearchTool.name,
    SearchTool.config,
    withToolLogging(SearchTool.name, SearchTool.handler),
  );

  const uiResource = new CloverUIResource({
    resourceUri: RESOURCE_URI,
    description: "Clover's Viewer",
    resourceDomains: ORIGINS,
    connectDomains: ORIGINS,
  });

  uiResource.registerTool(
    server,
    ViewWorkTool.name,
    ViewWorkTool.config,
    withToolLogging(ViewWorkTool.name, ViewWorkTool.handler),
  );
  uiResource.registerTool(
    server,
    ViewCollectionTool.name,
    ViewCollectionTool.config,
    withToolLogging(ViewCollectionTool.name, ViewCollectionTool.handler),
  );
  uiResource.registerTool(
    server,
    ViewSearchResultsTool.name,
    ViewSearchResultsTool.config,
    withToolLogging(ViewSearchResultsTool.name, ViewSearchResultsTool.handler),
  );
  uiResource.registerTool(
    server,
    ViewSimilarWorksTool.name,
    ViewSimilarWorksTool.config,
    withToolLogging(ViewSimilarWorksTool.name, ViewSimilarWorksTool.handler),
  );

  uiResource.registerResource(server);

  return server;
};

/** The page the library carries, as its resource's handler gives it to any server. */
const carried = async () => {
  const registered: unknown[][] = [];
  new CloverUIResource({
    resourceUri: RESOURCE_URI,
    description: "Clover's Viewer",
  }).registerResource({
    registerResource: (...given: unknown[]) => registered.push(given),
  } as unknown as McpServer);
  const read = registered[0][3] as () => Promise<{
    contents: { text: string }[];
  }>;
  return (await read()).contents[0].text;
};

/** Node's own, declared here: the folder this is compiled in has no types for Node. */
declare const process: { exitCode?: number };

const failed: string[] = [];
let passed = 0;

const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

const expect = (what: string, holds: boolean, got?: unknown) => {
  if (holds) {
    passed += 1;
    console.log(`  ok    ${what}`);
    return;
  }
  failed.push(what);
  const shown = got === undefined ? "" : JSON.stringify(got);
  console.log(`  FAIL  ${what}${shown && `: ${shown.slice(0, 400)}`}`);
};

const bytes = (text: string) => new TextEncoder().encode(text).length;

/** Each answer's size as an AWS Lambda returns one: whole, a string in its own JSON. */
const returned: number[] = [];

/** The 2026-07-28 protocol revision, or the one before it. */
type Era = "modern" | "legacy";

const connect = async (era: Era) => {
  const handler = createMcpHandler(createServer);
  const transport = new StreamableHTTPClientTransport(
    new URL("http://mcp.test/mcp"),
    {
      // The handler takes a Request, where the transport calls `fetch(url, init)`.
      fetch: async (input: string | URL | Request, init?: RequestInit) => {
        const request =
          input instanceof Request ? input : new Request(input, init);
        const response = await handler.fetch(request);
        if (request.method === "POST") {
          returned.push(
            bytes(
              JSON.stringify({
                statusCode: response.status,
                headers: Object.fromEntries(response.headers.entries()),
                body: await response.clone().text(),
              }),
            ),
          );
        }
        return response;
      },
    },
  );
  const client = new Client(
    { name: "consumer-check", version: "1.0.0" },
    {
      versionNegotiation: {
        mode: era === "modern" ? { pin: "2026-07-28" } : "legacy",
      },
    },
  );
  await client.connect(transport);

  return {
    client,
    close: async () => {
      await client.close();
      await handler.close();
    },
  };
};

/** One client's visit: what it is told is there, the app, and each view tool called. */
const visit = async (era: Era, page: string) => {
  console.log(
    era === "modern"
      ? "\nA client at the 2026-07-28 protocol revision"
      : "\nA client of the protocol before it",
  );
  const { client, close } = await connect(era);
  // A cache hint is the 2026-07-28 revision's: the one before has no place for it.
  const hinted = era === "modern";
  /** What a result holds beyond its declared type: the cache hint, `_meta`. */
  const loose = (value: unknown) => value as any;
  const hint = (result: unknown) => [
    loose(result).ttlMs,
    loose(result).cacheScope,
  ];
  const anHour = [HOUR.ttlMs, HOUR.cacheScope];

  const listed = await client.listTools();
  if (hinted) {
    expect(
      "tools/list may be kept an hour, by anyone",
      same(hint(listed), anHour),
      hint(listed),
    );
  }
  expect(
    "lists the five tools, in the order they were registered",
    same(
      listed.tools.map(({ name }) => name),
      [SearchTool.name, ...VIEW_TOOLS],
    ),
    listed.tools.map(({ name }) => name),
  );
  for (const name of VIEW_TOOLS) {
    const tool = loose(listed.tools.find((one) => one.name === name));
    expect(
      `${name} names the app, and keeps its title, annotations and schemas`,
      same(tool?._meta?.ui, { resourceUri: RESOURCE_URI }) &&
        typeof tool?.title === "string" &&
        same(tool?.annotations, annotations) &&
        "iiifContentUrl" in (tool?.outputSchema?.properties ?? {}) &&
        Object.keys(tool?.inputSchema?.properties ?? {}).length > 0,
      tool,
    );
  }
  expect(
    `${SearchTool.name}, the server's own, names no app`,
    loose(listed.tools[0])._meta?.ui === undefined,
    listed.tools[0],
  );

  const resources = await client.listResources();
  if (hinted) {
    expect(
      "resources/list may be kept an hour, by anyone",
      same(hint(resources), anHour),
      hint(resources),
    );
  }
  // By the type a read gives, as the MCP Apps specification says a resource's
  // declaration should. 0.3.0 listed it as `text/html`.
  expect(
    "lists the app alone, by the type a read of it gives",
    same(
      resources.resources.map(({ uri, mimeType }) => [uri, mimeType]),
      [[RESOURCE_URI, APP]],
    ),
    resources.resources,
  );

  const before = returned.length;
  const resource = await client.readResource({ uri: RESOURCE_URI });
  const read = Math.max(...returned.slice(before));
  if (hinted) {
    expect(
      "resources/read may be kept an hour, by anyone",
      same(hint(resource), anHour),
      hint(resource),
    );
  }
  const [app] = resource.contents.map(loose);
  expect(
    "a read gives one content, the app at its address",
    resource.contents.length === 1 &&
      app.uri === RESOURCE_URI &&
      app.mimeType === APP,
    [resource.contents.length, app.uri, app.mimeType],
  );
  expect(
    "the app may reach the three origins, to load from and to fetch from",
    same(app._meta?.ui?.csp, {
      resourceDomains: ORIGINS,
      connectDomains: ORIGINS,
    }),
    app._meta,
  );
  expect(
    "its text is the page the library carries, whole",
    String(app.text).includes("<html") && app.text === page,
    [bytes(String(app.text)), bytes(page)],
  );
  expect(
    `the read is ${read} B as a Lambda returns it, within its ${LAMBDA_MOST} B`,
    read > bytes(page) && read <= LAMBDA_MOST,
    read,
  );

  const calls: [string, Record<string, unknown>, string[]][] = [
    [ViewWorkTool.name, { work_id: "abc" }, [`${API}/works/abc/manifest`]],
    [
      ViewCollectionTool.name,
      { collection_id: "def" },
      [`${API}/collections/def`],
    ],
    [
      ViewSearchResultsTool.name,
      { query: "trains", size: 5, page: 1 },
      [`${API}/search?`, "token=", "size=5", "page=1"],
    ],
    [
      ViewSimilarWorksTool.name,
      { work_id: "abc", size: 5, page: 1 },
      [`${API}/works/abc/similar?`, "token=", "size=5"],
    ],
  ];
  for (const [name, input, parts] of calls) {
    const result = loose(await client.callTool({ name, arguments: input }));
    const address = result.structuredContent?.iiifContentUrl;
    expect(
      `${name} answers with the address, as structured content and as text, and the app`,
      !result.isError &&
        typeof address === "string" &&
        parts.every((part) => address.includes(part)) &&
        same(JSON.parse(result.content?.[1]?.text ?? "null"), {
          iiifContentUrl: address,
        }) &&
        same(result._meta?.ui, { resourceUri: RESOURCE_URI }),
      result,
    );
  }
  expect(
    "each call went through the wrapper around its handler",
    VIEW_TOOLS.every((name) => logged.includes(name)),
    logged,
  );

  const refused = loose(
    await client
      .callTool({ name: ViewWorkTool.name, arguments: { work_id: 7 } })
      .catch((error: unknown) => ({ thrown: String(error) })),
  );
  expect(
    "a call with input its schema refuses is refused",
    Boolean(refused.isError || refused.thrown),
    refused,
  );

  logged.length = 0;
  await close();
};

const page = await carried();
await visit("modern", page);
await visit("legacy", page);

expect(
  "the server was made for requests of both revisions",
  same([...new Set(eras)].sort(), ["legacy", "modern"]),
  [...new Set(eras)],
);

console.log(`\n${passed} passed, ${failed.length} failed`);
if (failed.length > 0) process.exitCode = 1;

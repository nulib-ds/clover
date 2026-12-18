/*
 * Clover's agent tools on an MCP server, for an agent with no browser: a coding agent in
 * a terminal (Claude Code, Codex), or a model in a conversation (Claude Desktop), where
 * the docs offer the same three to an agent in a browser, through WebMCP. Two are the
 * docs' own (`engine.ts`), the ones that need no page (`ENGINE_TOOLS`): each one's name,
 * title, description and schema as the docs define them, and its answer the engine's,
 * as plain data. The third, `clover_preview_layout`, keeps the docs' name and shows in
 * the conversation what the docs' tool draws on a page (`preview.ts`): through the
 * viewer app, which this server gives a host as `CloverUIResource` does for any server.
 */
import {
  type CallToolResult,
  CLIENT_CAPABILITIES_META_KEY,
  CLIENT_INFO_META_KEY,
  fromJsonSchema,
  type JsonSchemaType,
  type JsonSchemaValidator,
  type jsonSchemaValidator,
  McpServer,
  PROTOCOL_VERSION_META_KEY,
  type ReadResourceResult,
  ResourceTemplate,
  type ToolAnnotations,
} from "@modelcontextprotocol/server";
// The library, by its name, as a server of anyone's takes it: built, the file beside
// this one, so the viewer app it carries is in the package once.
import { CloverUIResource } from "@nulib/clover/mcp";
import {
  agentTools,
  type EngineTool,
  isEngineTool,
  pageAddress,
  runTool,
  type ToolDefinition,
} from "./engine";
import { type GuardOptions, guardedFetch } from "./guard";
import { asRecord } from "./iiif";
import { preview, type Previewed, previewTool } from "./preview";
import {
  callOf,
  type Identity,
  identityOf,
  readOf,
  type ReadRecord,
  type Recorder,
  say,
  thrownOf,
  unreadOf,
} from "./record";
import { readWeb, WEB_FOR_APPS, webResult } from "./web";
import {
  APP_MIME_TYPE,
  STYLING_KEY,
  SUMMARIES_KEY,
  VIEW_KEY,
  WEB_TEMPLATE,
  WEB_TOOL,
} from "./wire";

declare const __APP_ICON__: string;
declare const __CLOVER_VERSION__: string;

export const SERVER_NAME = "clover-mcp";

/**
 * The name a person reads, where a host shows one: Clover, then the homepage's headline,
 * less its period (Mat, 2026-12-13: "Yes, rename it"). From 2026-12-09 it was Clover and
 * the homepage's line ("I want the plugin to be called `Clover - Design a user experience
 * rooted in IIIF` and have the clover icon/logo"), until the line changed; the headline
 * says "open" since 2026-12-14 (Mat: "adress everywhere."). A name he
 * gives stays his to change: `plugin.test.ts` holds it to the headline as it is, and the
 * plugin's manifest says the same (`plugin/.claude-plugin/plugin.json`, `displayName`).
 */
export const SERVER_TITLE =
  "Clover - An open IIIF viewer for research and discovery";

/**
 * And its icon: the site's own, Clover's Next control (`app/icon.svg`), as the PNG the
 * icons script draws from it (`plugin/icon.png`, `npm run build:icons`), which the build
 * hands over as a `data:` address. One icon, inline, a PNG of 128 pixels: every client
 * that shows icons reads a PNG, and Claude takes one so, no larger, and fetches none.
 */
export const SERVER_ICON = {
  src: __APP_ICON__,
  mimeType: "image/png",
  sizes: ["128x128"],
};

/**
 * The version of `@nulib/clover` the tools describe and the server is: the one it was
 * built with, as it comes in that package (`@nulib/clover/mcp`).
 */
export const CLOVER_VERSION = __CLOVER_VERSION__;

/** A tool this server offers as the docs define it: the engine answers it with no page. */
export type ServerTool = ToolDefinition & { name: EngineTool };

/** The docs' tools this server offers, as the docs define them. */
export const serverTools = (): ServerTool[] =>
  agentTools().filter((tool): tool is ServerTool => isEngineTool(tool.name));

/** The viewer app, as this server lists it for a host that shows MCP Apps. */
export const UI_RESOURCE_URI = "ui://clover-mcp/viewer";

/**
 * What the viewer app may load from, which a host holds it to: any origin on HTTPS, as
 * the server itself reads the public web, since IIIF comes from anywhere, and each
 * origin the server was started with besides (`--allow-origin`), as it is. Any origin is
 * a wildcard for its host, `https://*`, which a policy reads as any host on HTTPS's own
 * port: ChatGPT takes an entry only where it is an address, and refuses a server that
 * declares a scheme alone (`https:`: "connectDomains entries must be valid URLs",
 * 2026-12-11). A host may narrow what a server declares, as Claude's frames and
 * ChatGPT's drop the wildcard: what the page may not load then, it asks of this server
 * (`web.ts`).
 */
export const appOrigins = (allow: readonly string[] = []): string[] => [
  "https://*",
  ...allow,
];

/**
 * Where Claude serves its font from, which the page follows (Mat, 2026-12-11: "can you
 * follow claude font as well"): its frame loads the font's files only from an origin the
 * resource names (claude.com's "Transparent theming" for MCP Apps), and drops any origin
 * given by a wildcard. Such an origin may serve the page's styles and scripts too, as a host
 * reads the domains a server declares, and this one is the host's own.
 */
export const HOST_FONT_ORIGINS = ["https://assets.claude.ai"];

/**
 * And what its pictures, media, fonts and workers may come from: those, Claude's font,
 * and `blob:`, the kind of address streaming media plays through and the Map component
 * starts its worker from. A host that writes its policy exactly as the MCP Apps
 * specification gives it refuses `blob:` otherwise (the README's "The domains a server
 * declares"), and a `Video` is as often a stream as a file. Only the page itself makes
 * such an address, so it reaches nothing more.
 */
export const appResources = (allow: readonly string[] = []): string[] => [
  ...appOrigins(allow),
  ...HOST_FONT_ORIGINS,
  "blob:",
];

/**
 * What a client is told as it connects, which an agent reads before any tool: what
 * Clover is, the order the tools go in, and which Clover they describe, since `npx`
 * brings the newest server while a project may have an older Clover, whose own guide is
 * then the one to go by, where that version has one (a release carries it from
 * 4.13.2). And that what it shows follows the host's theme and font (Mat, 2026-12-11:
 * "Follow Claude's theme", "can you follow claude font as well"), and another look only
 * the user's word (Mat, 2026-12-10: "only switch clover colors/fonts/stylings if
 * requested suggested as part of prompts. do be suggestable to this but don't make the
 * decision unless pushed."). And that a resource need not be published (Mat, 2026-12-12:
 * "Clover is not just about showing resources that already exist in digital collections,
 * but creating new ones and reimagining resources as mutable objects").
 */
export const instructions = (
  tools: ServerTool[] = serverTools(),
  shows: ToolDefinition = previewTool(),
): string =>
  [
    "Clover (@nulib/clover) is a IIIF viewer and its parts, in React or as web components.",
    `To build a page with it, call ${tools.map((tool) => tool.name).join(", then ")}: the first finds the parts for what the page needs or for a IIIF resource, and the second checks a layout and writes its code.`,
    `To show IIIF content in the conversation, call ${shows.name}: a resource, published or one you make or reshape as JSON, in the Viewer, opened where an answer is, or in a layout.`,
    "The view follows the host's theme and font: give `styling`, or a color or font, only if the user asks or suggests it.",
    `They describe @nulib/clover ${CLOVER_VERSION}. Where a project has another version installed, go by that version's own guide, node_modules/@nulib/clover/llms.txt, if it has one.`,
  ].join(" ");

/** MCP Apps, as a client says it shows them: the extension's name among its capabilities. */
const APPS_EXTENSION = "io.modelcontextprotocol/ui";

/**
 * What a client that shows MCP Apps says of itself, at the least: for a server that did
 * not hear it say so, told what a session's id carries (`hosted.ts`).
 */
export const APPS_CAPABILITIES = {
  extensions: { [APPS_EXTENSION]: { mimeTypes: [APP_MIME_TYPE] } },
};

/** Whether a client's capabilities say it shows MCP Apps, as the extension has one say it. */
export const showsApps = (capabilities: unknown): boolean => {
  const extensions = asRecord(asRecord(capabilities)?.extensions);
  const types = asRecord(extensions?.[APPS_EXTENSION])?.mimeTypes;
  return Array.isArray(types) && types.includes(APP_MIME_TYPE);
};

/*
 * The engine checks what it is given, and says what is wrong and how to put it right,
 * where a schema's check would only refuse. So the schema goes to the client as the docs
 * wrote it, and what a client sends goes to the engine as it came.
 *
 * It is the server's validator too, in place of the SDK's default, which on Node is Ajv:
 * the SDK would check with it only what a user answers a form the server asks of them,
 * and this server asks none. So the command is built without Ajv (`build/sdk-shims.mjs`),
 * 290 kB of it otherwise. A server that comes to ask a form takes a real validator here.
 */
const UNCHECKED: jsonSchemaValidator = {
  getValidator<T>(): JsonSchemaValidator<T> {
    return (input) => ({
      valid: true,
      data: input as T,
      errorMessage: undefined,
    });
  },
};

/**
 * A tool's hints as MCP names them. The docs' are WebMCP's: what reads a resource
 * answers with what the docs do not control (`untrustedContentHint`), which here is a
 * tool that reaches past the server (`openWorldHint`).
 */
const annotationsOf = ({ annotations }: ToolDefinition): ToolAnnotations => ({
  readOnlyHint: annotations.readOnlyHint,
  openWorldHint: annotations.untrustedContentHint === true,
});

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
export const previewResult = (previewed: Previewed): CallToolResult => {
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

/** The web, as the server lists what the viewer app reads through it. */
export const WEB_RESOURCE = {
  name: "web",
  title: "The web, for the viewer app",
  description:
    "What the viewer app could not load itself, read from the public web for it: for a client that shows MCP Apps.",
};

/**
 * And the same read as a tool (Mat, 2026-12-12, of a tool for the app alone: "Yes, add
 * it"), for a host that passes the app's calls of a tool on and no read of a resource,
 * as ChatGPT does: given the address a read is given (`webUri`), and answering with what
 * the read holds, in its result's `_meta` (`webResult`). It is the app's alone: its
 * `visibility` keeps it from a model, and a client that has not said it shows MCP Apps
 * is read nothing, as by the resource.
 */
export const WEB_TOOL_CONFIG = {
  title: "Read the web for the viewer app",
  description:
    "Reads from the public web what the viewer app could not load itself, for a host that passes the app's calls of a tool on and not its reads. The viewer app's alone.",
  inputSchema: {
    type: "object",
    properties: {
      uri: {
        type: "string",
        description:
          "The address, as the viewer app writes one: clover-mcp://web/ and the address on the web.",
      },
    },
    required: ["uri"],
    additionalProperties: false,
  },
};

/** Who may call it: the app, and no model. */
export const APP_ONLY = { ui: { visibility: ["app"] } };

export interface CloverServerOptions extends GuardOptions {
  /** What fetches a resource, in place of the guarded one: a test's stand-in. */
  fetch?: typeof globalThis.fetch;
  /**
   * What the client said of itself as it connected, for a server that did not hear it:
   * a fresh one for each request, told what the session's id carries (`hosted.ts`).
   */
  client?: unknown;
  /** And its name and version (`clientInfo`), and the revision of MCP it speaks. */
  clientInfo?: unknown;
  revision?: string;
  /**
   * What takes a line for each call, each read of the web for the viewer app and each
   * client that connects (`record.ts`): the service's log (`lambda.ts`). Left out, as it
   * is on a person's own computer, nothing is recorded.
   */
  record?: Recorder;
}

/** A request's context, as much of it as the server reads. */
interface Called {
  mcpReq: { signal?: AbortSignal; envelope?: Record<string, unknown> };
}

/**
 * An MCP server with Clover's tools on it: the docs' two, each answered by the engine,
 * and the preview, with the viewer app it shows in; and, for that app alone, the web
 * read for it, as a resource and as a tool.
 */
export const createCloverServer = ({
  allow,
  hosted,
  fetch = guardedFetch({ allow, hosted }),
  client,
  clientInfo,
  revision,
  record,
}: CloverServerOptions = {}): McpServer => {
  const tools = serverTools();
  const shows = previewTool();
  const server = new McpServer(
    {
      name: SERVER_NAME,
      title: SERVER_TITLE,
      version: CLOVER_VERSION,
      description:
        "Clover's agent tools: the parts for what a page needs or a IIIF resource has, a layout checked and written as code, and IIIF content shown in the conversation.",
      // The docs' site, as the engine links its pages.
      websiteUrl: pageAddress(""),
      icons: [SERVER_ICON],
    },
    {
      instructions: instructions(tools, shows),
      jsonSchemaValidator: UNCHECKED,
      /*
       * Nothing it lists changes once it is made, and it says so. Left unsaid, the SDK
       * says a server's tools and resources may change as one is registered, and a
       * client at the 2026-07-28 revision listens for that on a stream kept open
       * (`subscriptions/listen`), which at the address for everyone held a function for
       * the whole of its time (`hosted.ts`). Said so, a listen is acknowledged with
       * nothing to hear of and closed at once.
       */
      capabilities: {
        tools: { listChanged: false },
        resources: { listChanged: false },
      },
    },
  );

  /**
   * What a client said of itself: with the request where the protocol sends it so, as it
   * connected otherwise, and else as the server was told it.
   */
  const clientOf = (context: Called): unknown =>
    context.mcpReq.envelope?.[CLIENT_CAPABILITIES_META_KEY] ??
    server.server.getClientCapabilities() ??
    client;

  /**
   * Who asked, as a line records it (`record.ts`): what the request says of its client,
   * where the protocol sends it so, else what it said as it connected, else what the
   * server was told of it.
   */
  const identity = (context?: Called): Identity =>
    identityOf({
      clientInfo:
        context?.mcpReq.envelope?.[CLIENT_INFO_META_KEY] ??
        server.server.getClientVersion() ??
        clientInfo,
      revision:
        context?.mcpReq.envelope?.[PROTOCOL_VERSION_META_KEY] ??
        server.server.getNegotiatedProtocolVersion() ??
        revision,
      apps: showsApps(
        context
          ? clientOf(context)
          : (server.server.getClientCapabilities() ?? client),
      ),
    });

  /**
   * A tool's handler, with a line for each call where there is a recorder: once it is
   * answered, or once it fails, as the client let go or the server could not answer.
   */
  const recorded =
    <Answer>(
      tool: string,
      answer: (input: unknown, context: Called) => Promise<Answer>,
      resulting: (answered: Answer) => CallToolResult,
    ) =>
    async (input: unknown, context: Called): Promise<CallToolResult> => {
      if (!record) return resulting(await answer(input, context));
      const started = performance.now();
      try {
        const answered = await answer(input, context);
        const result = resulting(answered);
        say(record, () =>
          callOf(tool, input, answered, result, started, identity(context)),
        );
        return result;
      } catch (error) {
        say(record, () =>
          thrownOf(
            tool,
            input,
            context.mcpReq.signal?.aborted === true,
            started,
            identity(context),
          ),
        );
        throw error;
      }
    };

  /**
   * A read of the web for the viewer app, with a line for it where there is a recorder:
   * what the web answered, or that the server read nothing. A client that has not said
   * it shows MCP Apps is read nothing (`null`).
   */
  const readFor = async (
    via: ReadRecord["via"],
    uri: string,
    context: Called,
  ): Promise<ReadResourceResult | null> => {
    const started = performance.now();
    if (!showsApps(clientOf(context))) {
      say(record, () =>
        unreadOf(via, uri, "failed", started, identity(context)),
      );
      return null;
    }
    try {
      const read = await readWeb(uri, {
        fetch,
        signal: context.mcpReq.signal,
      });
      say(record, () => readOf(via, uri, read, started, identity(context)));
      return read;
    } catch (error) {
      say(record, () =>
        unreadOf(
          via,
          uri,
          context.mcpReq.signal?.aborted === true ? "cancelled" : "error",
          started,
          identity(context),
        ),
      );
      throw error;
    }
  };

  // A client that says it is ready, as one of a revision before 2026-07-28 does.
  if (record)
    server.server.oninitialized = () =>
      say(record, () => ({ event: "connect", ...identity() }));

  for (const tool of tools)
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: fromJsonSchema(
          tool.inputSchema as JsonSchemaType,
          UNCHECKED,
        ),
        annotations: annotationsOf(tool),
      },
      recorded(
        tool.name,
        (input, context) =>
          runTool(tool.name, input, {
            fetch,
            signal: context.mcpReq.signal,
          }),
        resultOf,
      ),
    );

  /*
   * The preview, through the viewer app: the tool and each of its results name the app's
   * resource, so a host that shows MCP Apps draws the result in it. What the client said
   * of itself comes with the request where the protocol sends it so, and as it connected
   * otherwise.
   */
  const app = new CloverUIResource({
    resourceUri: UI_RESOURCE_URI,
    description: "Clover's Viewer and its parts, for IIIF content",
    resourceDomains: appResources(allow),
    connectDomains: appOrigins(allow),
  });
  app.registerResource(server);
  app.registerTool(
    server,
    shows.name,
    {
      title: shows.title,
      description: shows.description,
      inputSchema: fromJsonSchema(
        shows.inputSchema as JsonSchemaType,
        UNCHECKED,
      ),
      annotations: annotationsOf(shows),
    },
    recorded(
      shows.name,
      (input, context): Promise<Previewed> =>
        preview(input, {
          fetch,
          signal: context.mcpReq.signal,
          apps: showsApps(clientOf(context)),
        }),
      previewResult,
    ),
  );

  /*
   * And the web, for the app: a host frames it under a policy that may refuse it the
   * web, whatever is declared for it, so what the page could not load it asks of this
   * server, by a read of a resource, which a host passes on (`web.ts`), or by a call of
   * the same read as a tool, where a host passes no read on. It is the app's alone: a
   * client that has not said it shows MCP Apps has no app to ask for it, and a model
   * there is not handed the web by this server.
   */
  server.registerResource(
    WEB_RESOURCE.name,
    new ResourceTemplate(WEB_TEMPLATE, { list: undefined }),
    { title: WEB_RESOURCE.title, description: WEB_RESOURCE.description },
    async (uri, _variables, context) => {
      const read = await readFor("resource", uri.href, context);
      if (!read) throw new Error(WEB_FOR_APPS);
      return read;
    },
  );
  server.registerTool(
    WEB_TOOL,
    {
      title: WEB_TOOL_CONFIG.title,
      description: WEB_TOOL_CONFIG.description,
      inputSchema: fromJsonSchema(
        WEB_TOOL_CONFIG.inputSchema as JsonSchemaType,
        UNCHECKED,
      ),
      annotations: { readOnlyHint: true, openWorldHint: true },
      _meta: APP_ONLY,
    },
    async (input, context): Promise<CallToolResult> => {
      const { uri } = (input ?? {}) as { uri?: unknown };
      const read = await readFor(
        "tool",
        typeof uri === "string" ? uri : "",
        context,
      );
      return read
        ? webResult(read)
        : { content: [{ type: "text", text: WEB_FOR_APPS }], isError: true };
    },
  );

  return server;
};

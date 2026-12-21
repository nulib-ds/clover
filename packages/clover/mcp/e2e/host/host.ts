/*
 * The test host's page: frames the viewer app in a sandbox on another origin, as the MCP
 * Apps reference host does, and speaks the protocol to it through the SDK's `AppBridge`.
 * The page's address says what a host would decide:
 *
 *   content   the IIIF address a tool's result names, shown once the app is ready
 *   preview   what `clover_preview_layout` is asked, as JSON: the ready server answers
 *             it, and its answer is the result the app is sent, in the app it gives
 *   export    what `clover_export_layout` is asked, as JSON, as `preview` is: the app
 *             lists the files the ready server writes
 *   apps      `0`: the server is asked as by a client that has not said it shows MCP Apps
 *   policy    `reference` (the default), `spec`, `named`, `closed`, `claude` or
 *             `none` (`serve.mjs`)
 *   frame     `srcdoc` gives the app's HTML as the frame's `srcdoc`; else it is written
 *   domains   what the server declares, for resources and requests alike (`https:`)
 *   theme     the host's own, `light` (the default) or `dark`: its page's, and what it
 *             tells the app, which follows it, with its grounds as style variables
 *   font      `host`: the host's font is one of its own, "Host Sans", given with its
 *             rules; else it is the system's
 *   styling   a look the result carries for the app's page (`cloverStyling`), as JSON,
 *             with `content`; a preview's is in what it asks, and the server resolves it
 *   height    the frame's height in pixels, fixed; else it grows as the app asks
 *   most      the tallest the frame grows, in pixels
 *   width     the frame's width in pixels; else the page's
 *   can       what the host can do: `links`, `downloads`, `context` (all, by default),
 *             and `server`: it passes a read of a resource on to the ready server, and
 *             says so (not by default: the server then reads what the app asks it for);
 *             `tools`: it passes a call of the ready server's tool on, and says so, as
 *             ChatGPT's frames do, which pass no read on
 *   refuse    `links`: the host answers that it could not open one
 *   fullscreen  `1`: the host's frame may go full screen (`allow="fullscreen"`), and
 *             the app's inside the sandbox's with it; by default neither may, as a
 *             host's frame seldom may
 *
 * A test reads what the app sent from `window.host.sent`, and drives the host through
 * `window.host`.
 */
import {
  AppBridge,
  PostMessageTransport,
  type McpUiAppCapabilities,
  type McpUiHostCapabilities,
  type McpUiHostContext,
} from "@modelcontextprotocol/ext-apps/app-bridge";

declare const __SANDBOX_PORT__: number;

type Size = { width?: number; height?: number };

const query = new URLSearchParams(location.search);
const list = (name: string, fallback: string) =>
  (query.get(name) ?? fallback)
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
const pixels = (name: string) => Number(query.get(name)) || undefined;

const policy = query.get("policy") ?? "reference";
const domains = list("domains", "https:");
const can = new Set(list("can", "links,downloads,context"));
const refuse = new Set(list("refuse", ""));
const theme = query.get("theme") === "dark" ? "dark" : "light";
const ownFont = query.get("font") === "host";
const height = pixels("height");
const most = pixels("most");
const width = pixels("width");
const content = query.get("content");
const preview = query.get("preview");
const exported = query.get("export");
const styling: unknown = query.get("styling")
  ? JSON.parse(query.get("styling")!)
  : undefined;
const apps = query.get("apps") !== "0";
const fullscreen = query.get("fullscreen") === "1";

/** What the app has sent, in the order it came. */
const sent = {
  initialized: false,
  /** What the app told the host it offers, as it initialized (`ui/initialize`). */
  capabilities: undefined as McpUiAppCapabilities | undefined,
  sizes: [] as Size[],
  context: [] as unknown[],
  links: [] as string[],
  downloads: [] as unknown[],
  logs: [] as unknown[],
  /** The server's resources the app asked the host to read. */
  reads: [] as string[],
  /** The server's tools the app asked the host to call, and with what. */
  calls: [] as Array<{ name: string; arguments?: Record<string, unknown> }>,
};

const frame = document.querySelector<HTMLIFrameElement>("#app")!;
const box = document.querySelector<HTMLElement>("#frame")!;
const listed = document.querySelector<HTMLOListElement>("#sent")!;
const answered = document.querySelector<HTMLElement>("#answer")!;
const log = (text: string) => {
  const item = document.createElement("li");
  item.textContent = text;
  listed.append(item);
};

// The page as its address has it: the form's fields, the theme, the frame's size.
for (const field of document.querySelectorAll<
  HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
>("form [name]")) {
  field.value = query.get(field.name) ?? field.value;
}
document.documentElement.dataset.theme = theme;
if (width) box.style.width = `${width}px`;
if (height) frame.style.height = `${height}px`;

// A preview is the ready server's, so the app is the one that server gives.
const resource: {
  text: string;
  _meta: {
    ui: { csp: { resourceDomains: string[]; connectDomains: string[] } };
  };
} = await (
  await fetch(
    preview || exported
      ? "/resource.json?from=server"
      : `/resource.json?domains=${encodeURIComponent(domains.join(","))}`,
  )
).json();
const { csp } = resource._meta.ui;

const capabilities: McpUiHostCapabilities = {
  ...(can.has("links") && { openLinks: {} }),
  ...(can.has("downloads") && { downloadFile: {} }),
  ...(can.has("context") && {
    updateModelContext: { text: {}, structuredContent: {} },
  }),
  ...(can.has("server") && { serverResources: {} }),
  ...(can.has("tools") && { serverTools: {} }),
  logging: {},
  sandbox: { csp },
};

/**
 * The host's own look as one that themes its apps tells it, as Claude documents its own
 * (claude.com's "Transparent theming" for MCP Apps, read 2026-12-11): its grounds and
 * its text as style variables, each a `light-dark()` of its two themes, which the page's
 * scheme resolves; and its font, the system's, or with `font=host` one of its own, a
 * face of the system's Courier New, so it is plain to see and nothing is fetched.
 */
const stylesOf = (): NonNullable<McpUiHostContext["styles"]> => ({
  variables: {
    "--color-background-primary": "light-dark(#ffffff, #30302e)",
    "--color-background-secondary": "light-dark(#f5f4ed, #262624)",
    "--color-background-tertiary": "light-dark(#faf9f5, #141413)",
    "--color-text-primary": "light-dark(#141413, #faf9f5)",
    "--font-sans": ownFont
      ? '"Host Sans", sans-serif'
      : "system-ui, sans-serif",
  } as NonNullable<McpUiHostContext["styles"]>["variables"],
  ...(ownFont && {
    css: {
      fonts:
        '@font-face { font-family: "Host Sans"; src: local("Courier New"); }',
    },
  }),
});

let context: McpUiHostContext = {
  theme,
  styles: stylesOf(),
  displayMode: "inline",
  availableDisplayModes: ["inline"],
  containerDimensions: height ? { height } : most ? { maxHeight: most } : {},
  locale: navigator.language,
  platform: "web",
};

const bridge = new AppBridge(
  null,
  { name: "Clover MCP test host", version: "0.0.0" },
  capabilities,
  { hostContext: context },
);

/**
 * A tool's result as a server gives one, the example server among them: with a look for
 * the app's page beside it, where one is given, as the ready server's carries one.
 */
const resultOf = (iiifContentUrl: unknown, cloverStyling?: unknown) => ({
  content: [
    { type: "text" as const, text: JSON.stringify({ iiifContentUrl }) },
  ],
  structuredContent: {
    iiifContentUrl,
    ...(cloverStyling !== undefined && { cloverStyling }),
  },
});

let asked = false;
/**
 * Sends a tool's result naming `iiifContent`, after its input the first time: in the
 * look the address gives, or the one given here (`null` for none).
 */
const show = async (iiifContent: unknown, look: unknown = styling) => {
  if (!asked) {
    asked = true;
    await bridge.sendToolInput({ arguments: { iiifContent } });
  }
  await bridge.sendToolResult(resultOf(iiifContent, look ?? undefined));
};

type ToolResult = Parameters<AppBridge["sendToolResult"]>[0];

/** What the ready server last answered its tool, as the model is given it. */
const tool = { result: undefined as ToolResult | undefined };

/**
 * Asks the ready server's `clover_preview_layout`, or another of its tools shown in the
 * app, for `input`, and sends the app its answer, as a host does: the input first, then
 * the result, whatever it is.
 */
const ask = async (
  input: Record<string, unknown>,
  name = "clover_preview_layout",
) => {
  const query = new URLSearchParams({
    arguments: JSON.stringify(input),
    apps: apps ? "1" : "0",
    name,
  });
  const result: ToolResult = await (await fetch(`/tool.json?${query}`)).json();
  tool.result = result;
  answered.parentElement!.hidden = false;
  answered.textContent = (result.content ?? [])
    .map((block) => (block.type === "text" ? block.text : `[${block.type}]`))
    .join("\n\n");
  log(
    result.isError
      ? "The tool answered that it failed"
      : `The tool answered${result.structuredContent ? ", with a view" : ""}`,
  );
  await bridge.sendToolInput({ arguments: input });
  await bridge.sendToolResult(result);
  return result;
};

bridge.onsandboxready = () =>
  void bridge.sendSandboxResourceReady({ html: resource.text, csp });
bridge.oninitialized = () => {
  sent.initialized = true;
  sent.capabilities = bridge.getAppCapabilities();
  log("Initialized");
  if (preview) void ask(JSON.parse(preview));
  else if (exported) void ask(JSON.parse(exported), "clover_export_layout");
  else if (content) void show(content);
};
bridge.onsizechange = (size) => {
  sent.sizes.push(size);
  // A frame of a set height keeps it; else it is as tall as the app says, to its most.
  if (height || !size.height) return;
  frame.style.height = `${most ? Math.min(size.height, most) : size.height}px`;
};
bridge.onupdatemodelcontext = async (params) => {
  sent.context.push(params);
  log(`Model context: ${JSON.stringify(params.structuredContent ?? params)}`);
  return {};
};
bridge.onopenlink = async ({ url }) => {
  sent.links.push(url);
  log(`Open link: ${url}`);
  return refuse.has("links") ? { isError: true } : {};
};
bridge.ondownloadfile = async ({ contents }) => {
  sent.downloads.push(contents);
  log(`Download: ${JSON.stringify(contents)}`);
  return refuse.has("downloads") ? { isError: true } : {};
};
bridge.onloggingmessage = (params) => {
  sent.logs.push(params);
};
// A read of one of the server's resources, passed on to the ready server as it is.
if (can.has("server"))
  bridge.onreadresource = async ({ uri }) => {
    sent.reads.push(uri);
    const read = await fetch(
      `/read.json?${new URLSearchParams({ uri, apps: apps ? "1" : "0" })}`,
    );
    if (!read.ok) throw new Error(await read.text());
    return read.json();
  };
// A call of one of the server's tools, passed on to the ready server as it is.
if (can.has("tools"))
  bridge.oncalltool = async ({ name, arguments: given }) => {
    sent.calls.push({ name, arguments: given });
    const called = await fetch(
      `/call.json?${new URLSearchParams({
        name,
        arguments: JSON.stringify(given ?? {}),
        apps: apps ? "1" : "0",
      })}`,
    );
    if (!called.ok) throw new Error(await called.text());
    return called.json();
  };

const host = {
  sent,
  show,
  /** Asks the ready server's tool, and sends the app its answer. */
  ask,
  /** What the server last answered. */
  tool,
  /** Sends a result as it is, whatever it holds. */
  result: (result: ToolResult) => bridge.sendToolResult(result),
  cancel: () => bridge.sendToolCancelled({ reason: "Canceled by the test" }),
  /** The tools the app offers the model. */
  tools: () => bridge.listTools({}),
  call: (name: string, args: Record<string, unknown> = {}) =>
    bridge.callTool({ name, arguments: args }),
  /** Changes the host's context, as a host whose theme or frame changes does. */
  context: (change: Partial<McpUiHostContext>) => {
    context = {
      ...context,
      ...change,
      // A host that changes its theme says its colors with it.
      ...(change.theme && { styles: stylesOf() }),
    };
    if (change.theme) document.documentElement.dataset.theme = change.theme;
    bridge.setHostContext(context);
  },
};

declare global {
  interface Window {
    host: typeof host;
  }
}
window.host = host;

// The frame's window is the same one before and after it loads the sandbox's page.
await bridge.connect(
  new PostMessageTransport(frame.contentWindow!, frame.contentWindow!),
);

const sandbox = new URL(
  `${location.protocol}//${location.hostname}:${__SANDBOX_PORT__}/sandbox.html`,
);
sandbox.searchParams.set("policy", policy);
sandbox.searchParams.set("csp", JSON.stringify(csp));
if (query.get("frame") === "srcdoc")
  sandbox.searchParams.set("frame", "srcdoc");
if (fullscreen) {
  frame.allow = "fullscreen";
  sandbox.searchParams.set("fullscreen", "1");
}
frame.setAttribute("sandbox", "allow-scripts allow-same-origin allow-forms");
frame.src = sandbox.href;

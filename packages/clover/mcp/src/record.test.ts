import { readFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { describe, expect, it, vi } from "vitest";
import { runTool } from "./engine";
import {
  guardedFetch,
  linkLocal,
  notOnTheWeb,
  notPublic,
  REDIRECTS_OFF_THE_WEB,
} from "./guard";
import { PREVIEW_TOOL, preview } from "./preview";
import {
  FIELDS,
  failureOf,
  hostOf,
  identityOf,
  MOST_WORDS,
  readOf,
  type Recorded,
  thrownOf,
  wordsOf,
} from "./record";
import {
  APPS_CAPABILITIES,
  CLOVER_VERSION,
  type CloverServerOptions,
  createCloverServer,
} from "./server";
import { readViewerFile } from "./viewer-files";
import { fileUri, WEB_TOOL, webUri } from "./wire";

const ADDRESS = "https://iiif.example.org/works/abc/manifest.json?token=xyz";

/** A Manifest whose words must never reach a line. */
const MANIFEST = {
  "@context": "http://iiif.io/api/presentation/3/context.json",
  id: ADDRESS,
  type: "Manifest",
  label: { en: ["MARKED label"] },
  summary: { en: ["MARKED summary"] },
  items: [
    { id: `${ADDRESS}/canvas/1`, type: "Canvas", height: 1000, width: 800 },
    { id: `${ADDRESS}/canvas/2`, type: "Canvas", height: 1000, width: 800 },
  ],
};

/** A `fetch` that answers with the Manifest, or a picture for an image's address. */
const answering = () =>
  vi.fn<typeof globalThis.fetch>(async (input) =>
    String(input).endsWith(".jpg")
      ? new Response(new Uint8Array([1, 2, 3, 4]), {
          headers: { "content-type": "image/jpeg; charset=binary" },
        })
      : new Response(JSON.stringify(MANIFEST), {
          headers: { "content-type": "application/json" },
        }),
  );

/** A client on a server that records, each line kept in `lines`. */
const connect = async (options: CloverServerOptions = {}) => {
  const lines: Recorded[] = [];
  const server = createCloverServer({
    fetch: answering(),
    record: (line) => lines.push(line),
    ...options,
  });
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  const client = new Client(
    { name: "test-client", version: "1.0.0" },
    // The SDK's type for a client's capabilities has no word for extensions yet.
    { capabilities: APPS_CAPABILITIES as never },
  );
  await client.connect(clientTransport);
  return {
    client,
    lines,
    close: async () => {
      await client.close();
      await server.close();
    },
  };
};

/** Each call's line, once the client has its answer: the last one recorded. */
const lastOf = (lines: Recorded[]) => lines[lines.length - 1];

describe("What the service records", () => {
  it("keeps the words of a need Clover had nothing for, cut short, and none that tell who or where", () => {
    expect(wordsOf("  Young   Hemingway\nin PARIS ")).toBe(
      "young hemingway in paris",
    );
    expect(wordsOf("a".repeat(100))).toHaveLength(MOST_WORDS);
    expect(wordsOf("1920s maps from 1899")).toBe("1920s maps from 1899");
    for (const telling of [
      "photos of my aunt jane@example.org",
      "https://iiif.example.org/manifest",
      "www.example.org pictures",
      "the collection at example.org",
      "call me at (847) 491-7658",
      "account 12345678",
      "sent to 60208",
      // A service people have sites at goes with a name of theirs.
      "put it on my GitHub, nulib",
      "Git Hub username nulib",
      "nulib on netlify",
      // Found though the cut would halve it.
      `${"x".repeat(MOST_WORDS - 4)} jane@example.org`,
    ])
      expect(wordsOf(telling), telling).toBeUndefined();
    expect(wordsOf("   ")).toBeUndefined();
  });

  it("names a resource by its host alone, and not one on a network of its own", () => {
    expect(hostOf(ADDRESS)).toBe("iiif.example.org");
    expect(
      hostOf("https://iiif.io/api/cookbook/recipe/0001/manifest.json"),
    ).toBe("iiif.io");
    // A site GitHub gives a person is at their name, which is not kept, and neither is
    // any site of a file an export wrote for someone.
    expect(hostOf("https://nulib.github.io/van-gogh/manifest.json")).toBe(
      "github.io",
    );
    expect(
      hostOf("https://people.example.edu/~ahalloran/kalighat/annotations.json"),
    ).toBeUndefined();
    expect(hostOf("https://media.v2.example.org/x")).toBe(
      "media.v2.example.org",
    );
    expect(hostOf("https://IIIF.Example.org:8182/iiif/3/x/info.json")).toBe(
      "iiif.example.org:8182",
    );
    for (const own of [
      "http://192.168.1.5/manifest.json",
      "http://[::1]/manifest.json",
      "http://localhost:3000/manifest.json",
      "http://nas.local/manifest.json",
      "http://printer.home.arpa/manifest.json",
      "https://collections.internal/manifest.json",
      "https://intranet/manifest.json",
      "https://10.0.0.5.nip.io/manifest.json",
      "https://10-0-0-5.sslip.io/manifest.json",
      "ftp://iiif.example.org/manifest.json",
      "not an address",
      undefined,
    ])
      expect(hostOf(own), String(own)).toBeUndefined();
  });

  it("names a Collection's members to the model, and none of them in the line", async () => {
    const collection = {
      "@context": MANIFEST["@context"],
      id: "https://iiif.example.org/collections/MARKED.json",
      type: "Collection",
      label: { en: ["MARKED collection"] },
      items: ["one", "two"].map((name) => ({
        id: `https://elsewhere.example.org/MARKED/${name}/manifest.json`,
        type: "Manifest",
        label: { en: [`MARKED ${name}`] },
      })),
    };
    const { client, lines, close } = await connect({
      fetch: async () =>
        new Response(JSON.stringify(collection), {
          headers: { "content-type": "application/json" },
        }),
    });
    const { content } = await client.callTool({
      name: PREVIEW_TOOL,
      arguments: { resource: collection.id },
    });

    const said = (content as { text?: string }[])
      .map(({ text }) => text)
      .join("\n");
    expect(said).toContain(`1. MARKED one (${collection.items[0].id})`);
    expect(said).toContain(`2. MARKED two (${collection.items[1].id})`);
    expect(JSON.stringify(lastOf(lines))).toContain("iiif.example.org");
    expect(JSON.stringify(lines)).not.toMatch(/MARKED|elsewhere/);
    await close();
  });

  it("keeps a client's name, version and revision to what a line holds", () => {
    expect(
      identityOf({
        clientInfo: { name: "claude-ai\u0000\n", version: "0.1.0" },
        revision: "2025-06-18",
        apps: true,
      }),
    ).toEqual({
      clover: CLOVER_VERSION,
      client: "claude-ai",
      clientVersion: "0.1.0",
      revision: "2025-06-18",
      apps: true,
    });
    const long = identityOf({
      clientInfo: { name: "n".repeat(200), version: "v".repeat(200) },
      revision: "the latest",
    });
    expect(long.client).toHaveLength(64);
    expect(long.clientVersion).toHaveLength(32);
    expect(long).not.toHaveProperty("revision");
    expect(identityOf({ clientInfo: "a string" })).toEqual({
      clover: CLOVER_VERSION,
    });
  });

  it("says what kind of failure an answer is, by the engine's own words", async () => {
    const suggestFrom = async (
      fetch: typeof globalThis.fetch,
      resource: unknown = ADDRESS,
    ) =>
      failureOf(
        "clover_suggest_layout",
        await runTool("clover_suggest_layout", { resource }, { fetch }),
      );
    expect(
      await suggestFrom(async () => new Response("", { status: 404 })),
    ).toEqual({ failure: "status", status: 404 });
    expect(await suggestFrom(async () => new Response("<html>"))).toEqual({
      failure: "not-json",
    });
    expect(
      await suggestFrom(async () => new Response('{"type":"Other"}')),
    ).toEqual({ failure: "not-iiif" });
    expect(
      await suggestFrom(async () => {
        throw new TypeError("fetch failed");
      }),
    ).toEqual({ failure: "unreachable" });
    expect(await suggestFrom(guardedFetch(), "http://127.0.0.1:1/x")).toEqual({
      failure: "refused",
    });
    expect(await suggestFrom(answering(), "{ not json")).toEqual({
      failure: "not-json",
    });
    expect(
      failureOf(
        "clover_suggest_layout",
        await runTool("clover_suggest_layout", { needs: "3d" }),
      ),
    ).toEqual({ failure: "input" });

    // What the engine's reader and the guard say, which these stand-ins do not reach.
    for (const [says, failure] of [
      ["The resource did not answer within 10 seconds.", "timeout"],
      ["The resource is larger than 16 MB, more than this reads.", "too-large"],
      [notPublic("http://10.0.0.1"), "refused"],
      [notOnTheWeb("http://10.0.0.1"), "refused"],
      [linkLocal("http://169.254.169.254"), "refused"],
      [REDIRECTS_OFF_THE_WEB, "refused"],
    ] as const)
      expect(failureOf("clover_suggest_layout", { ok: false, says })).toEqual({
        failure,
      });

    const composed = await runTool("clover_compose_layout", {
      parts: [{ part: "Nothing" }],
    });
    expect(failureOf("clover_compose_layout", composed)).toEqual({
      failure: "layout",
      issues: 1,
    });
    // An export's layout is a layout's failure; its formats or its site, what was given.
    expect(
      failureOf(
        "clover_export_layout",
        await runTool("clover_export_layout", { parts: [{ part: "Nothing" }] }),
      ),
    ).toEqual({ failure: "layout", issues: 1 });
    expect(
      failureOf(
        "clover_export_layout",
        await runTool("clover_export_layout", {
          viewer: {},
          formats: ["pdf"],
        }),
      ),
    ).toEqual({ failure: "input", issues: 1 });
    expect(
      failureOf(
        "clover_export_layout",
        await runTool("clover_export_layout", {
          resource: ADDRESS,
          viewer: {},
          title: "A film",
          site: "Rosa Martinez",
        }),
      ),
    ).toEqual({ failure: "input", issues: 1 });
    // Nor is a place that does not hold, in an export asked for as a preview is.
    expect(
      failureOf("clover_export_layout", {
        ok: false,
        says: "What to show does not hold.",
        issues: [{ level: "error", at: "annotations[0].canvas", says: "9" }],
      }),
    ).toEqual({ failure: "input", issues: 1 });
    expect(
      failureOf("clover_export_layout", {
        ok: false,
        issues: [
          {
            level: "error",
            at: "formats",
            says: "These files would hold 120,000 characters, more than an answer holds (96,000): each writes out the resource given as JSON.",
          },
        ],
      }),
    ).toEqual({ failure: "too-large", issues: 1 });

    const context = { fetch: answering(), apps: true };
    expect(failureOf(PREVIEW_TOOL, await preview({}, context)).failure).toBe(
      "input",
    );
    expect(
      failureOf(
        PREVIEW_TOOL,
        await preview(
          { resource: ADDRESS, layout: { parts: [{ part: "Nothing" }] } },
          context,
        ),
      ),
    ).toMatchObject({ failure: "layout" });
    expect(
      failureOf(
        PREVIEW_TOOL,
        await preview(
          { resources: [ADDRESS, ADDRESS], needs: ["compare"] },
          {
            ...context,
            fetch: async () => new Response("", { status: 503 }),
          },
        ),
      ),
    ).toEqual({ failure: "status", status: 503, issues: 2 });
  });

  it("records a client as it connects, and each call, with what it asked in Clover's words", async () => {
    const { client, lines, close } = await connect();
    expect(lines).toEqual([
      {
        event: "connect",
        clover: CLOVER_VERSION,
        client: "test-client",
        clientVersion: "1.0.0",
        revision: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        apps: true,
      },
    ]);

    await client.callTool({
      name: "clover_suggest_layout",
      arguments: {
        needs: [
          "3d",
          "captions",
          "Items",
          "Gallery template",
          "our library's colors",
          "write to jane@example.org",
          "young Hemingway in Paris",
        ],
        resource: ADDRESS,
      },
    });
    const suggested = lastOf(lines);
    expect(suggested).toMatchObject({
      event: "call",
      tool: "clover_suggest_layout",
      outcome: "ok",
      client: "test-client",
      apps: true,
      needs: 7,
      unmatched: 2,
      unmatchedWords: ["young hemingway in paris"],
      resources: 1,
      hosts: ["iiif.example.org"],
      types: ["Manifest"],
      version: 3,
    });
    expect(suggested).toHaveProperty("ms", expect.any(Number));
    expect(suggested).toHaveProperty("bytesIn", expect.any(Number));
    expect(suggested).toHaveProperty("bytesOut", expect.any(Number));
    expect((suggested as { asked: string[] }).asked).toEqual(
      expect.arrayContaining([
        "3d",
        "transcripts",
        "Items",
        "Gallery template",
        // A skill, asked for in a person's words: whether they are read shows by this.
        "styling-clover-layouts",
      ]),
    );
    expect((suggested as { has: string[] }).has).toEqual(["navigation"]);
    await close();
  });

  it("records a layout by its parts, a preview by what it was given, and nothing of their words", async () => {
    const { client, lines, close } = await connect();

    await client.callTool({
      name: "clover_compose_layout",
      arguments: {
        flavor: "html",
        resource: ADDRESS,
        parts: [
          { part: "Body" },
          {
            element: "aside",
            children: [{ part: "Clover.Metadata" }, { part: "Invented" }],
          },
        ],
      },
    });
    expect(lastOf(lines)).toMatchObject({
      tool: "clover_compose_layout",
      outcome: "failed",
      failure: "layout",
      flavor: "html",
      parts: ["Body", "Metadata"],
      hosts: ["iiif.example.org"],
    });

    await client.callTool({
      name: "clover_compose_layout",
      arguments: { viewer: { template: "document" } },
    });
    expect(lastOf(lines)).toMatchObject({
      outcome: "ok",
      flavor: "react",
      template: "Document",
    });

    // An export by the formats it knows, and that the page was titled, never the title;
    // and by what kind of site it is for, never which: a GitHub username is a person's.
    for (const [site, kind] of [
      ["SECRET-NAME/secret-folder", "github"],
      ["https://secret-name.github.io/secret-folder/", "github"],
      ["https://people.secret.edu/~secret/secret-folder/", "own"],
    ]) {
      await client.callTool({
        name: "clover_export_layout",
        arguments: {
          resource: ADDRESS,
          viewer: { template: "gallery" },
          formats: ["React", "web components", "SECRET FORMAT"],
          title: "SECRET TITLE",
          site,
        },
      });
      const exported = lastOf(lines);
      expect(exported).toMatchObject({
        tool: "clover_export_layout",
        outcome: "ok",
        formats: ["react", "web-components"],
        title: true,
        site: kind,
        template: "Gallery",
        hosts: ["iiif.example.org"],
      });
      expect(JSON.stringify(exported)).not.toMatch(/secret/i);
    }

    // Asked for as a preview is, it is by what it gave, as a preview's line is: how many
    // annotations and never their words, and what a need means in Clover's own.
    await client.callTool({
      name: "clover_export_layout",
      arguments: {
        resource: ADDRESS,
        needs: ["annotations", "SECRET NEED"],
        search: "SECRET WORDS",
        at: { canvas: 1 },
        annotations: [
          { text: "SECRET TEXT", canvas: 1 },
          { text: "SECRET TOO", canvas: 1 },
        ],
        formats: ["link"],
      },
    });
    const shownAs = lastOf(lines);
    expect(shownAs).toMatchObject({
      tool: "clover_export_layout",
      formats: ["link"],
      needs: 2,
      asked: ["annotations"],
      annotations: 2,
      search: true,
      at: true,
      resources: 1,
      hosts: ["iiif.example.org"],
    });
    expect(JSON.stringify(shownAs)).not.toMatch(/SECRET (?:TEXT|TOO|WORDS)/);

    // A layout brought back reads what is long at the place it is for, which is theirs.
    const kept = {
      resource: "https://secret-name.org/secret-folder/manifest.json",
      parts: [{ part: "Body" }],
      title: "SECRET TITLE",
      site: "https://secret-name.org/secret-folder/",
    };
    for (const [name, given] of [
      ["clover_export_layout", kept],
      ["clover_compose_layout", kept],
      [PREVIEW_TOOL, { layout: kept }],
    ] as const) {
      await client.callTool({ name, arguments: given });
      const line = lastOf(lines);
      expect(line, name).toMatchObject({ tool: name, resources: 1 });
      expect(line, name).not.toHaveProperty("hosts");
      expect(JSON.stringify(line), name).not.toMatch(/secret/i);
    }

    await client.callTool({
      name: PREVIEW_TOOL,
      arguments: {
        resource: MANIFEST,
        at: { canvas: 2 },
        annotations: [{ text: "SECRET NOTE", canvas: 1 }],
        styling: { theme: "dark" },
      },
    });
    const previewed = lastOf(lines);
    expect(previewed).toMatchObject({
      tool: PREVIEW_TOOL,
      outcome: "ok",
      resources: 1,
      json: 1,
      layout: "beside",
      shown: true,
      at: true,
      annotations: 1,
      styling: true,
      types: ["Manifest"],
    });
    expect(previewed).not.toHaveProperty("hosts");

    await client.callTool({
      name: PREVIEW_TOOL,
      arguments: { resource: ADDRESS, search: "private words" },
    });
    expect(lastOf(lines)).toMatchObject({
      outcome: "ok",
      search: true,
      layout: expect.stringMatching(/^[a-z]+$/),
      hosts: ["iiif.example.org"],
    });

    // The layout a preview answers with, handed on by its name as it came, is recorded as
    // one given by itself: its parts, its place's host alone, and the rest as it is asked.
    const shown = await client.callTool({
      name: PREVIEW_TOOL,
      arguments: {
        resource: ADDRESS,
        needs: ["about"],
        at: { canvas: 2 },
        annotations: [{ text: "SECRET NOTE", canvas: 2 }],
      },
    });
    expect(lastOf(lines)).not.toHaveProperty("parts");
    const { layout } = shown.structuredContent as { layout: object };
    expect(layout).toMatchObject({ resource: { type: "Annotation" } });
    for (const handed of [{ layout }, layout]) {
      await client.callTool({
        name: "clover_compose_layout",
        arguments: { ...handed, flavor: "html" },
      });
      expect(lastOf(lines)).toMatchObject({
        outcome: "ok",
        flavor: "html",
        parts: expect.arrayContaining(["Label", "Body"]),
        resources: 1,
        hosts: ["iiif.example.org"],
      });
      await client.callTool({
        name: "clover_export_layout",
        arguments: { ...handed, title: "SECRET TITLE", formats: ["html"] },
      });
      expect(lastOf(lines)).toMatchObject({
        outcome: "ok",
        formats: ["html"],
        title: true,
        parts: expect.arrayContaining(["Label", "Body"]),
        resources: 1,
        hosts: ["iiif.example.org"],
      });
    }

    // Nothing of what was given or read: no path, no query, no words of its own.
    const said = JSON.stringify(lines);
    for (const never of [
      "works/abc",
      "token",
      "xyz",
      "MARKED",
      "SECRET",
      "private words",
      "Invented",
      "jane",
    ])
      expect(said, never).not.toContain(never);
    await close();
  });

  it("records each read of the web for the viewer app by its host, and what it answered", async () => {
    const { client, lines, close } = await connect();
    const picture = webUri({
      address: "https://images.example.org/iiif/x/full/max/0/default.jpg",
    });
    await client.callTool({ name: WEB_TOOL, arguments: { uri: picture } });
    expect(lastOf(lines)).toEqual({
      event: "read",
      via: "tool",
      outcome: "ok",
      status: 200,
      ms: expect.any(Number),
      clover: CLOVER_VERSION,
      client: "test-client",
      clientVersion: "1.0.0",
      revision: expect.any(String),
      apps: true,
      host: "images.example.org",
      type: "image/jpeg",
      bytes: 4,
      bytesOut: expect.any(Number),
    });
    await client.readResource({ uri: picture });
    expect(lastOf(lines)).toMatchObject({ via: "resource", outcome: "ok" });
    await close();

    // A site that asked to be asked less: its status, and how long it asked to be left.
    const busy = await connect({
      fetch: async () =>
        new Response("<html><h1>Too many requests</h1></html>", {
          status: 429,
          headers: { "content-type": "text/html", "retry-after": "2" },
        }),
    });
    await busy.client.readResource({ uri: picture });
    expect(lastOf(busy.lines)).toMatchObject({
      event: "read",
      outcome: "failed",
      status: 429,
      again: 2,
      host: "images.example.org",
      bytes: 0,
    });
    await busy.close();

    // The guard's refusal: nothing of where a private address is.
    const guarded = await connect({ fetch: guardedFetch() });
    await guarded.client.readResource({
      uri: webUri({ address: "http://127.0.0.1:1/x.jpg" }),
    });
    const refused = lastOf(guarded.lines);
    expect(refused).toMatchObject({
      event: "read",
      outcome: "failed",
      refused: "private",
    });
    expect(refused).not.toHaveProperty("host");
    await guarded.close();
  });

  it("records a file of the viewer app's own by its name, and none it does not have", async () => {
    const root = await mkdtemp(join(tmpdir(), "clover-record-"));
    const name = "pdfjs-worker-abc.js";
    await writeFile(join(root, name), "export {};");
    const line = async (uri: string) =>
      readOf(
        "resource",
        uri,
        await readViewerFile(uri, [new URL(`${pathToFileURL(root).href}/`)]),
        performance.now(),
        identityOf({}),
      );
    const given = await line(fileUri(name));
    expect(given).toMatchObject({
      event: "read",
      outcome: "ok",
      status: 200,
      file: name,
      type: "text/javascript",
      bytes: 10,
    });
    expect(given).not.toHaveProperty("host");
    // A name it has no file by is the client's own words.
    const missing = await line(fileUri("pdfjs-SECRET.js"));
    expect(missing).toMatchObject({ outcome: "failed", status: 404 });
    expect(JSON.stringify(missing)).not.toContain("SECRET");
    expect(await line("clover-mcp://viewer/SECRET")).toMatchObject({
      outcome: "failed",
      refused: "address",
    });
    await rm(root, { recursive: true });
  });

  it("records a call let go of, and answers whatever a recorder does", async () => {
    expect(
      thrownOf(
        PREVIEW_TOOL,
        { resource: ADDRESS },
        true,
        performance.now(),
        identityOf({}),
      ),
    ).toMatchObject({
      event: "call",
      tool: PREVIEW_TOOL,
      outcome: "cancelled",
      hosts: ["iiif.example.org"],
    });

    const { client, close } = await connect({
      record: () => {
        throw new Error("The log is full.");
      },
    });
    const result = await client.callTool({
      name: "clover_suggest_layout",
      arguments: { needs: ["3d"] },
    });
    expect(result.isError).not.toBe(true);
    await close();
  });
});

describe("The service's log, as Terraform makes it", () => {
  const terraform = readFileSync(
    new URL("../../../../terraform/mcp.tf", import.meta.url),
    "utf8",
  );

  it("keeps the lines a year, at INFO, so none is dropped", () => {
    expect(terraform).toMatch(/application_log_level\s*=\s*"INFO"/);
    expect(terraform).toMatch(/retention_in_days\s*=\s*365/);
  });

  it("asks of each line only for the fields it may have", () => {
    const named = [...terraform.matchAll(/\bmessage\.(\w+)/g)].map(
      ([, field]) => field,
    );
    expect(named.length).toBeGreaterThan(0);
    for (const field of named)
      expect(FIELDS as readonly string[], field).toContain(field);
  });
});

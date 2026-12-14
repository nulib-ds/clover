/*
 * The plugin (`plugin/`): what Claude installs Clover for MCP servers as, a manifest and
 * the icon it names. Held to the server it starts and to the package it is in,
 * `@nulib/clover`, so the three never say different things of one product.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { USAGE } from "./cli";
import { SERVER_ICON, SERVER_TITLE } from "./server";

const read = (path: string) => readFileSync(new URL(path, import.meta.url));

const manifest = JSON.parse(
  read("../plugin/.claude-plugin/plugin.json").toString(),
) as {
  name: string;
  displayName: string;
  description: string;
  author: { name: string };
  license: string;
  icon: string;
  mcpServers: Record<string, { command: string; args: string[] }>;
};
const pkg = JSON.parse(read("../../package.json").toString()) as {
  name: string;
  bin: Record<string, string>;
  license: string;
};

/** Who holds the package's copyright, as its license names them. */
const holder = /^Copyright \(c\) \d{4} (.+)$/m.exec(
  read("../../LICENSE").toString(),
)?.[1];

/** A PNG's signature, then its first chunk, which gives its width and its height. */
const PNG = "89504e470d0a1a0a";
const sizeOf = (png: Buffer) => [png.readUInt32BE(16), png.readUInt32BE(20)];

/** The homepage's headline, as the docs write it once (`homeHeadline`). */
const headline = /export const homeHeadline = "([^"]+)";/.exec(
  read("../../../../docs/lib/site.ts").toString(),
)?.[1];

describe("the plugin", () => {
  it("is called what the server is, in the words it was given", () => {
    // Mat, 2026-12-13: Clover, then the homepage's headline ("Yes, rename it"; its line
    // from 2026-12-09; "open" in it from 2026-12-14, "adress everywhere."). Change the
    // headline in the docs, and this says the name still carries the old one: a name he
    // gives is his to change.
    expect(headline).toBe("An open IIIF viewer for research and discovery.");
    expect(SERVER_TITLE).toBe(`Clover - ${headline?.replace(/\.$/, "")}`);
    expect(manifest.displayName).toBe(SERVER_TITLE);
  });

  it("has a name Claude takes for one: kebab-case, and none of its own", () => {
    expect(manifest.name).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(manifest.name).not.toMatch(/^(claude|anthropics?|cc-plugin)-/);
    expect(manifest.displayName).not.toMatch(/claude|anthropic/i);
  });

  it("names Clover's icon, the one its server gives a client", () => {
    expect(manifest.icon).toBe("./icon.png");
    const icon = read("../plugin/icon.png");
    expect(icon.subarray(0, 8).toString("hex")).toBe(PNG);
    // As large as Claude takes a server's, and well within what it takes: 10 kB.
    expect(sizeOf(icon)).toEqual([128, 128]);
    expect(icon.length).toBeLessThan(10_000);
    expect(SERVER_ICON).toEqual({
      src: `data:image/png;base64,${icon.toString("base64")}`,
      mimeType: "image/png",
      sizes: ["128x128"],
    });
  });

  it("starts the package's command, as its usage writes it", () => {
    expect(Object.keys(manifest.mcpServers)).toEqual(["clover"]);
    const { command, args } = manifest.mcpServers.clover;
    expect(pkg.bin).toEqual({ clover: "./dist/mcp/bin.mjs" });
    // From the release, by its tag: named alone, npx would run a project's own Clover.
    expect([command, ...args]).toEqual([
      "npx",
      "-y",
      `${pkg.name}@latest`,
      "mcp",
    ]);
    expect(USAGE).toContain(`-- ${[command, ...args].join(" ")}`);
  });

  it("says whose it is as the package's license does", () => {
    expect(holder).toBe("Northwestern University Libraries");
    expect(manifest.author.name).toBe(holder);
    expect(manifest.license).toBe(pkg.license);
    expect(manifest.description).toMatch(/^Build with Clover, a IIIF viewer/);
  });
});

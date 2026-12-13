/*
 * `@nulib/clover/mcp` as a server of someone's own gets it. This packs `@nulib/clover`
 * as npm would, installs the tarball in a folder of its own beside the server SDK at the
 * lowest version the package's peer range allows (2.0.0, which a server may well lock,
 * where the package's other tests run on the version its build pins), then compiles
 * `check.ts` there, with a Node server's compiler options, and runs it. Then it starts
 * the package's command, `clover mcp`, the ready server, as npm links it there, and asks
 * it for its tools.
 *
 * It installs from npm's registry, so it is run by hand, after a build:
 *
 *   npm run check:mcp-consumer -w @nulib/clover
 *   npm run check:mcp-consumer -w @nulib/clover -- 2.5.0     on another SDK version
 *   npm run check:mcp-consumer -w @nulib/clover -- --keep    and leave the folder
 */
import { execFileSync, spawn } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
/** `@nulib/clover`'s own folder, which npm packs. */
const root = resolve(here, "../../..");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const npm = process.platform === "win32" ? "npm.cmd" : "npm";

const SERVER = "@modelcontextprotocol/server";
const CLIENT = "@modelcontextprotocol/client";
/** A Zod within the range the SDK takes, pinned so every run is the same. */
const ZOD = "4.3.6";

const asked = process.argv.slice(2);
const keep = asked.includes("--keep");

/** The lowest version the peer range allows: `^2.0.0` allows 2.0.0. */
const lowest = () => {
  const range = pkg.peerDependencies[SERVER];
  const [, version] = /^[\^~]?(\d+\.\d+\.\d+)$/.exec(range) ?? [];
  if (!version) {
    throw new Error(
      `The peer range for ${SERVER}, ${range}, names no lowest version: ` +
        "give one, `-- 2.0.0`.",
    );
  }
  return version;
};

const sdk = asked.find((word) => !word.startsWith("--")) ?? lowest();

if (!existsSync(join(root, "dist/mcp/index.mjs"))) {
  throw new Error(
    "dist/mcp/ is missing: run `npm run build -w @nulib/clover` first.",
  );
}

/** A command's output, its errors shown as they come. */
const output = (command, words, cwd) =>
  execFileSync(command, words, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });

/**
 * The tools a server offers over stdio, asked as an agent's client asks: it is started,
 * greeted, asked, and left, and has to leave by itself.
 */
const toolsOf = (command, words, cwd) =>
  new Promise((offered, failed) => {
    const child = spawn(command, words, {
      cwd,
      stdio: ["pipe", "pipe", "inherit"],
    });
    const say = (message) =>
      child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
    let out = "";
    let tools;
    child.on("error", failed);
    child.stdout.on("data", (chunk) => {
      out += chunk;
      const lines = out.split("\n");
      out = lines.pop();
      for (const line of lines.filter(Boolean)) {
        const { id, result } = JSON.parse(line);
        if (id === 1) {
          say({ method: "notifications/initialized" });
          say({ id: 2, method: "tools/list" });
        } else if (id === 2) {
          tools = result.tools.map((tool) => tool.name);
          child.stdin.end();
        }
      }
    });
    child.on("exit", (code) =>
      code === 0 && tools
        ? offered(tools)
        : failed(new Error(`The server left with ${code}, its tools unsaid.`)),
    );
    say({
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "consumer", version: "1.0.0" },
      },
    });
  });

const folder = mkdtempSync(join(tmpdir(), "clover-mcp-consumer-"));

try {
  const [{ filename, size }] = JSON.parse(
    output(
      npm,
      ["pack", "--json", "--loglevel=error", "--pack-destination", folder],
      root,
    ),
  );
  console.log(
    `${pkg.name} ${pkg.version} as npm packs it (${filename}, ${size} B), ` +
      `beside ${SERVER} ${sdk}`,
  );

  writeFileSync(
    join(folder, "package.json"),
    JSON.stringify({ name: "consumer", private: true, type: "module" }),
  );
  copyFileSync(join(here, "check.ts"), join(folder, "check.ts"));
  copyFileSync(
    join(here, "consumer.tsconfig.json"),
    join(folder, "tsconfig.json"),
  );
  // No package's install script runs: the check needs their files alone.
  output(
    npm,
    [
      "install",
      "--no-audit",
      "--no-fund",
      "--ignore-scripts",
      "--loglevel=error",
      `./${filename}`,
      `${SERVER}@${sdk}`,
      `${CLIENT}@${sdk}`,
      `zod@${ZOD}`,
    ],
    folder,
  );

  // The repository's TypeScript: a type that no longer holds on this SDK stops here.
  const tsc = createRequire(import.meta.url).resolve("typescript/bin/tsc");
  execFileSync(process.execPath, [tsc, "-p", folder], { stdio: "inherit" });
  execFileSync(process.execPath, [join(folder, "out/check.js")], {
    cwd: folder,
    stdio: "inherit",
  });

  // The package's command, as npm links it for the folder: `clover mcp`, the ready
  // server. It has the MCP SDK it was built with inside it, so it runs beside whichever
  // is installed.
  const command = join(
    folder,
    "node_modules/.bin",
    process.platform === "win32" ? "clover.cmd" : "clover",
  );
  const version = output(command, ["mcp", "--version"], folder).trim();
  if (version !== `${pkg.name} ${pkg.version}`) {
    throw new Error(`The command said "${version}" for its version.`);
  }
  const tools = await toolsOf(command, ["mcp"], folder);
  if (!tools.includes("clover_suggest_layout")) {
    throw new Error(`The command offers ${tools.join(", ") || "no tool"}.`);
  }
  console.log(
    `\n${version}: the command starts beside ${SERVER} ${sdk}, offers ` +
      `${tools.join(" and ")}, and leaves when its client does`,
  );
} catch (error) {
  // A command that failed has said why: its own exit code is enough.
  if (typeof error?.status !== "number") throw error;
  process.exitCode = error.status || 1;
} finally {
  if (keep) console.log(`\nKept: ${folder}`);
  else rmSync(folder, { recursive: true, force: true });
}

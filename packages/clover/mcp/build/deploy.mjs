/*
 * Deploys Clover for MCP servers as Northwestern University Libraries' service for
 * everyone, https://clover.iiif.library.northwestern.edu/mcp, once a release reaches
 * npm (`.github/workflows/deploy-mcp.yml`, after the Release workflow, or by hand):
 *
 *   node mcp/build/deploy.mjs <function> [version] [--again | --newer]
 *
 * The function runs only what npm has: the release's own `dist/mcp/lambda.mjs`, the
 * library beside it, and PDF.js's files, which the viewer app asks its server for
 * (`src/viewer-files.ts`), from its tarball. Each step stops the deploy where it fails,
 * and the version the function URL answers with, its alias `live`, moves only once the
 * new one has answered:
 *
 * 1. The release: the version given (the one a Release run's commit names), else npm's
 *    `latest`, waited for until npm has it, as it may take a minute after a publish. A
 *    version typed by hand that is not one (`v4.15.0`, `4.15`) stops the deploy first.
 * 2. A function turned off, its reserved concurrency 0, is left off.
 * 3. After a Release run (`--newer`), only a release newer than the newest made live,
 *    which `live`'s description records, is deployed: so a version `live` is moved back
 *    to by hand holds until the next release. Where nothing is newer, the version `live`
 *    is on is asked directly which release it is (its description may be Terraform's,
 *    where Terraform published it for a change of settings), the public address whether
 *    it answers as that release, and the deploy ends: so every Release run checks the
 *    service through CloudFront.
 * 4. Where `live` answers as the release already, the public address is asked too, and
 *    the deploy ends. Asked `--again`, as a run by hand may be, it deploys all the same,
 *    to bring a change of the function's settings to `live`.
 * 5. Those files, from the tarball `npm pack` fetches and checks, as the function's
 *    code, published as a version of its own, described as the release.
 * 6. That version invoked directly, as its function URL would hand it a request, with
 *    CloudFront's header: an `initialize`, which must say the release and open a
 *    session, then `tools/list` in that session, which must list every tool.
 * 7. Then `live` moved to it, its description naming the newest release made live, and
 *    the public address asked the same through CloudFront, each ask given up after
 *    `ASK_WAIT`. Where it does not answer as the release, `live` is moved back, its
 *    description too, and the deploy fails; where that move fails too, the deploy says
 *    both, and how to move `live` back by hand.
 *
 * What it needs of AWS, as the deploy's own role is given it (`terraform/mcp.tf`, which
 * the workflow takes in the repository's `mcp` environment alone): on the function and
 * its versions, `lambda:GetFunctionConcurrency`, `GetAlias`, `GetFunction`,
 * `GetFunctionConfiguration`, `UpdateFunctionCode`, `PublishVersion`, `InvokeFunction`
 * and `UpdateAlias`.
 */
import { execFile as execFileCallback } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { compareVersions, parseVersion } from "../../build/release.mjs";
import {
  FROM_CLOUDFRONT,
  functionUrlEvent,
  readStreamed,
} from "./function-url.mjs";

const execFile = promisify(execFileCallback);

/** The address for everyone, through CloudFront. */
export const PUBLIC_URL = "https://clover.iiif.library.northwestern.edu/mcp";

/** The alias the function URL answers with. */
export const ALIAS = "live";

/** The environment's name for the value of the header CloudFront adds (`src/lambda.ts`). */
export const SECRET_VARIABLE = "CLOVER_FROM_CLOUDFRONT";

/**
 * The tools a release must list to be made live: those every release with the function
 * lists. One a later release adds is not named here, so the deploy can still bring back
 * an earlier release; one a release takes away comes out (the deploy's test fails until
 * it does).
 */
export const TOOLS = [
  "clover_suggest_layout",
  "clover_compose_layout",
  "clover_preview_layout",
  "clover_read_web",
];

/** A version's description, which names its release. */
export const describedAs = (version) => `@nulib/clover ${version}`;

/** `live`'s description: the newest release a deploy has made live. */
export const madeLive = (version) =>
  `The newest release made live: ${describedAs(version)}`;

/** The release a description names at its end, or null where it names none. */
export const releaseIn = (description) =>
  /@nulib\/clover (\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)$/.exec(
    description ?? "",
  )?.[1] ?? null;

/** The revision the checks speak: one the service answers in sessions with no memory. */
const PROTOCOL = "2025-06-18";

/** What a check says of itself as it connects: a client that shows MCP Apps. */
const INITIALIZE = {
  id: 1,
  method: "initialize",
  params: {
    protocolVersion: PROTOCOL,
    capabilities: {
      extensions: {
        "io.modelcontextprotocol/ui": {
          mimeTypes: ["text/html;profile=mcp-app"],
        },
      },
    },
    clientInfo: { name: "clover-deploy", version: "1.0.0" },
  },
};

/**
 * What a version answers, read as its function URL reads it: the bytes it wrote, its
 * status and headers ahead of its body, or, where Lambda handed back its answer whole,
 * that answer.
 */
export const readAnswer = (bytes) => {
  try {
    const { status, headers, body } = readStreamed(bytes);
    return { status, headers, text: body.toString("utf8") };
  } catch (streamed) {
    let whole;
    try {
      whole = JSON.parse(bytes.toString("utf8"));
    } catch {
      throw streamed;
    }
    if (typeof whole?.statusCode !== "number") throw streamed;
    return {
      status: whole.statusCode,
      headers: whole.headers ?? {},
      text: whole.isBase64Encoded
        ? Buffer.from(whole.body ?? "", "base64").toString("utf8")
        : (whole.body ?? ""),
    };
  }
};

/**
 * A JSON-RPC message posted through `ask(message, headers)`, which gives back the
 * answer's status, headers and text: the answer's headers and JSON, where it is a 200.
 */
const posting =
  (ask) =>
  async (message, headers = {}) => {
    const {
      status,
      headers: answered,
      text,
    } = await ask({ jsonrpc: "2.0", ...message }, headers);
    if (status !== 200)
      throw new Error(
        `It answered ${message.method} with ${status}: ${text.slice(0, 300)}`,
      );
    return { headers: answered, answer: JSON.parse(text) };
  };

/** The release a server says it is as a client connects, asked through `ask`. */
export const releaseSaid = async (ask) => {
  const said = (await posting(ask)(INITIALIZE)).answer.result?.serverInfo
    ?.version;
  if (typeof said !== "string")
    throw new Error("It says no version as a client connects.");
  return said;
};

/**
 * A release's answers checked, asked through `ask` as `posting` takes it. The
 * `initialize` must say the release and open a session for a client that shows MCP
 * Apps, and `tools/list` in it must list every tool.
 */
export const checkAnswers = async (ask, version) => {
  const post = posting(ask);
  const opened = await post(INITIALIZE);
  const server = opened.answer.result?.serverInfo;
  if (server?.version !== version)
    throw new Error(
      `It says it is ${server?.name} ${server?.version}, not ${describedAs(version)}.`,
    );
  const session = opened.headers["mcp-session-id"] ?? "";
  if (!session.startsWith("apps."))
    throw new Error(
      `It opened no session for a client that shows MCP Apps (${session || "none"}).`,
    );
  const listed = await post(
    { id: 2, method: "tools/list" },
    { "mcp-session-id": session, "mcp-protocol-version": PROTOCOL },
  );
  const names = (listed.answer.result?.tools ?? []).map(({ name }) => name);
  const missing = TOOLS.filter((name) => !names.includes(name));
  if (missing.length > 0)
    throw new Error(`It does not list ${missing.join(", ")}.`);
};

/** The headers every check sends, as a client of the service sends them. */
const ASKING = {
  "content-type": "application/json",
  accept: "application/json, text/event-stream",
};

/** Asks a version directly, as its function URL would hand it a request from CloudFront. */
export const askVersion = (invoke, secret) => async (message, headers) =>
  readAnswer(
    await invoke(
      functionUrlEvent({
        headers: { ...ASKING, [FROM_CLOUDFRONT]: secret, ...headers },
        body: JSON.stringify(message),
      }),
    ),
  );

/**
 * How long one ask of the public address may take, its answer read whole, in
 * milliseconds: an address that hangs fails its tries in time, so `live` is moved back
 * well before the workflow's time is up.
 */
export const ASK_WAIT = 20_000;

/** Asks the public address, as a client does, giving up after `wait`. */
export const askAddress =
  (fetch, url, wait = ASK_WAIT) =>
  async (message, headers) => {
    const response = await fetch(url, {
      method: "POST",
      headers: { ...ASKING, ...headers },
      body: JSON.stringify(message),
      signal: AbortSignal.timeout(wait),
    });
  return {
    status: response.status,
    headers: Object.fromEntries(response.headers),
    text: await response.text(),
  };
};

/**
 * Deploys a release to the function, as the steps above say: `aws(args)` runs the AWS
 * CLI and gives its JSON, `invoke(qualifier, event)` what a version writes for an event,
 * `npmHas(version)` whether npm has the release, `pack(version)` the path of a zip of
 * the function's files, and `fetch` asks the public address. Says what it did, and throws
 * where it stopped.
 */
export const deploy = async (
  {
    name,
    version,
    again = false,
    newer = false,
    url = PUBLIC_URL,
    tries = 6,
    pause = 5000,
    askWait = ASK_WAIT,
    npmTries = 40,
    npmPause = 15_000,
  },
  { aws, invoke, npmHas, pack, fetch, wait, say = () => {} },
) => {
  // A version typed by hand is checked before anything is asked of AWS or npm.
  parseVersion(version);
  const off = await aws([
    "lambda",
    "get-function-concurrency",
    "--function-name",
    name,
  ]);
  if (off?.ReservedConcurrentExecutions === 0)
    return "The function is turned off (its reserved concurrency is 0): nothing is deployed.";

  for (let tried = 1; !(await npmHas(version)); tried += 1) {
    if (tried >= npmTries)
      throw new Error(`npm does not have ${describedAs(version)}.`);
    await wait(npmPause);
  }

  /** A version's settings, the value of CloudFront's header among them. */
  const settingsOf = (qualifier) =>
    aws([
      "lambda",
      "get-function-configuration",
      "--function-name",
      name,
      "--qualifier",
      qualifier,
    ]);
  /** A version, asked directly with the value of CloudFront's header it was given. */
  const versionAsked = async (qualifier) => {
    const secret = (await settingsOf(qualifier)).Environment?.Variables?.[
      SECRET_VARIABLE
    ];
    if (!secret)
      throw new Error(`Version ${qualifier} has no ${SECRET_VARIABLE}.`);
    return askVersion((event) => invoke(qualifier, event), secret);
  };
  /** The public address, asked until it answers as a release, or what it said last. */
  const addressFails = async (release) => {
    let failed;
    for (let tried = 1; tried <= tries; tried += 1) {
      try {
        await checkAnswers(askAddress(fetch, url, askWait), release);
        return null;
      } catch (error) {
        failed = error;
        if (tried < tries) await wait(pause);
      }
    }
    return failed;
  };

  const alias = await aws([
    "lambda",
    "get-alias",
    "--function-name",
    name,
    "--name",
    ALIAS,
  ]);
  const before = alias.FunctionVersion;
  const recorded = alias.Description ?? "";
  const newest = releaseIn(recorded);
  /** `live`'s description once the release is live: the newer of it and the newest. */
  const record = madeLive(
    newest && compareVersions(newest, version) > 0 ? newest : version,
  );
  /** `live` moved to a version, its description saying what. */
  const move = (to, description) =>
    aws([
      "lambda",
      "update-alias",
      "--function-name",
      name,
      "--name",
      ALIAS,
      "--function-version",
      to,
      "--description",
      description,
    ]);

  if (newer && newest && compareVersions(version, newest) <= 0) {
    let holds;
    try {
      holds = await releaseSaid(await versionAsked(before));
    } catch (error) {
      throw new Error(
        `\`live\` is on version ${before}, which does not say what release it is: ${error.message}`,
      );
    }
    const failed = await addressFails(holds);
    if (failed)
      throw new Error(
        `${url} does not answer as ${describedAs(holds)}, which \`live\` holds as version ${before}: ${failed.message}`,
      );
    return `Nothing newer than ${describedAs(newest)} to deploy. \`live\` holds ${describedAs(holds)}, as version ${before}, and ${url} answers as it.`;
  }

  /** Whether a version answers as the release: anything else, a fault too, is a no. */
  const answersAsRelease = async (qualifier) => {
    try {
      await checkAnswers(await versionAsked(qualifier), version);
      return true;
    } catch {
      return false;
    }
  };
  if (!again && (await answersAsRelease(before))) {
    const failed = await addressFails(version);
    if (failed)
      throw new Error(
        `Version ${before} answers as ${describedAs(version)}, but ${url} does not: ${failed.message}`,
      );
    if (recorded !== record) await move(before, record);
    return `${describedAs(version)} is live already, as version ${before}, and ${url} answers as it.`;
  }

  const zip = await pack(version);
  const updated = await aws([
    "lambda",
    "update-function-code",
    "--function-name",
    name,
    "--zip-file",
    `fileb://${zip}`,
  ]);
  await aws(["lambda", "wait", "function-updated-v2", "--function-name", name]);
  const next = (
    await aws([
      "lambda",
      "publish-version",
      "--function-name",
      name,
      "--code-sha256",
      updated.CodeSha256,
      "--description",
      describedAs(version),
    ])
  ).Version;
  await aws([
    "lambda",
    "wait",
    "published-version-active",
    "--function-name",
    name,
    "--qualifier",
    next,
  ]);
  say(`Published ${describedAs(version)} as version ${next}.`);

  try {
    await checkAnswers(await versionAsked(next), version);
  } catch (error) {
    throw new Error(
      `Version ${next} did not answer as ${describedAs(version)}, so \`live\` stays on version ${before}: ${error.message}`,
    );
  }
  say(`Version ${next} answers as ${describedAs(version)}.`);

  await move(next, record);
  const failed = await addressFails(version);
  if (!failed)
    return `${describedAs(version)} is live at ${url}, as version ${next}.`;
  try {
    await move(before, recorded);
  } catch (error) {
    // Both, or the next run would take version `next` for the release made live.
    throw new Error(
      `${url} did not answer as ${describedAs(version)} (${failed.message}), and moving \`live\` back to version ${before} failed (${error.message}), so it is still on version ${next}. Move it back by hand: aws lambda update-alias --function-name ${name} --name ${ALIAS} --function-version ${before} --description ${JSON.stringify(recorded)}`,
    );
  }
  throw new Error(
    `${url} did not answer as ${describedAs(version)}, so \`live\` is back on version ${before}: ${failed.message}`,
  );
};

/** A command's output, as text. */
const run = async (command, args, options = {}) =>
  (await execFile(command, args, { maxBuffer: 64 * 1024 * 1024, ...options }))
    .stdout;

/** The AWS CLI, its answer as JSON, or nothing where it says nothing. */
const awsCli = async (args) => {
  const out = (await run("aws", [...args, "--output", "json"])).trim();
  return out ? JSON.parse(out) : null;
};

/** What a version writes for an event, invoked directly. */
const invokeWith = (name) => async (qualifier, event) => {
  const dir = await mkdtemp(join(tmpdir(), "clover-invoke-"));
  try {
    const payload = join(dir, "event.json");
    const answer = join(dir, "answer");
    await writeFile(payload, JSON.stringify(event));
    const invoked = await awsCli([
      "lambda",
      "invoke",
      "--function-name",
      name,
      "--qualifier",
      qualifier,
      "--payload",
      `fileb://${payload}`,
      answer,
    ]);
    const bytes = await readFile(answer);
    if (invoked?.FunctionError)
      throw new Error(
        `It failed (${invoked.FunctionError}): ${bytes.toString("utf8").slice(0, 300)}`,
      );
    return bytes;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
};

/** Whether npm has a version of the package. */
const npmHasVersion = async (version) => {
  try {
    const said = await run("npm", [
      "view",
      `@nulib/clover@${version}`,
      "version",
    ]);
    return said.trim() === version;
  } catch {
    return false;
  }
};

/** What the function is: itself, and the library it imports. */
const FUNCTION = ["dist/mcp/lambda.mjs", "dist/mcp/index.mjs"];
/** PDF.js, as the web components have it: its modules, and what its worker runs. */
const PDFJS = /^dist\/web-components\/(assets\/)?pdfjs-[\w-]+\.m?js$/;

/**
 * A release's files that the function needs, from its tarball, zipped side by side as the
 * function's code: the path of the zip, in `dir`. A release from before the viewer app
 * showed a PDF asks for none of PDF.js, and may have none.
 */
export const zipOf = async (tarball, version, dir) => {
  const carried = (await run("tar", ["-tzf", tarball]))
    .split("\n")
    .map((file) => file.replace(/^package\//, ""));
  const missing = FUNCTION.filter((file) => !carried.includes(file));
  if (missing.length > 0)
    throw new Error(
      `@nulib/clover ${version} does not carry ${missing.join(", ")}: no release from before the service has the function.`,
    );
  const files = [...FUNCTION, ...carried.filter((file) => PDFJS.test(file))];
  await run("tar", [
    "-xzf",
    tarball,
    "-C",
    dir,
    ...["package.json", ...files].map((file) => `package/${file}`),
  ]);
  const { version: packedVersion } = JSON.parse(
    await readFile(join(dir, "package/package.json"), "utf8"),
  );
  if (packedVersion !== version)
    throw new Error(`npm gave @nulib/clover ${packedVersion}, not ${version}.`);
  const zip = join(dir, "function.zip");
  await run("zip", [
    "-j",
    "-X",
    "-q",
    zip,
    ...files.map((file) => join(dir, "package", file)),
  ]);
  return zip;
};

/** That zip, of the tarball npm has (`npm pack` checks it against the registry's record). */
export const packWith = (dir) => async (version) => {
  const packed = JSON.parse(
    await run("npm", [
      "pack",
      `@nulib/clover@${version}`,
      "--pack-destination",
      dir,
      "--json",
    ]),
  );
  return zipOf(join(dir, packed[0].filename), version, dir);
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const flags = args.filter((arg) => arg.startsWith("--"));
  const [name, given, ...more] = args.filter((arg) => !arg.startsWith("--"));
  if (
    !name ||
    more.length > 0 ||
    flags.some((flag) => flag !== "--again" && flag !== "--newer")
  ) {
    console.error(
      "Usage: node mcp/build/deploy.mjs <function> [version] [--again | --newer]",
    );
    process.exit(2);
  }
  const version =
    given ||
    (await run("npm", ["view", "@nulib/clover", "dist-tags.latest"])).trim();
  const dir = await mkdtemp(join(tmpdir(), "clover-deploy-"));
  try {
    const done = await deploy(
      {
        name,
        version,
        again: flags.includes("--again"),
        newer: flags.includes("--newer"),
      },
      {
        aws: awsCli,
        invoke: invokeWith(name),
        npmHas: npmHasVersion,
        pack: packWith(dir),
        fetch: globalThis.fetch,
        wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
        say: (line) => console.log(line),
      },
    );
    console.log(`::notice::${done}`);
  } catch (error) {
    console.log(`::error::${error.message}`);
    process.exitCode = 1;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

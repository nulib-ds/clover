/*
 * The deploy (`deploy.mjs`), held to what it promises: a release that does not answer
 * never replaces one that does, a function turned off stays off, a release is deployed
 * only once npm has it, the public address failing moves `live` back, in time where it
 * hangs, and says so where the move back fails too, a version that is not one stops it
 * first, and after a Release run only a release newer than the newest made live is
 * deployed, so a version `live` is moved back to by hand holds, known by the release it
 * says it is. AWS is a stand-in, and the version it publishes of this release is the
 * function this build wrote (`dist/mcp/lambda.mjs`), invoked as Lambda invokes it. Run
 * `npm run build -w @nulib/clover` first.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  ASK_WAIT,
  deploy,
  describedAs,
  madeLive,
  readAnswer,
  releaseIn,
  TOOLS,
} from "./deploy.mjs";
import {
  DELIMITER,
  FROM_CLOUDFRONT,
  functionUrlEvent,
  invoke,
  readStreamed,
  standInRuntime,
} from "./function-url.mjs";

const built = fileURLToPath(
  new URL("../../dist/mcp/lambda.mjs", import.meta.url),
);
const { version } = JSON.parse(
  readFileSync(new URL("../../package.json", import.meta.url), "utf8"),
);
const SECRET = "known-to-cloudfront-alone";
const NAME = "clover-mcp";
const URL_SAID = "https://clover.iiif.library.northwestern.edu/mcp";
/** What Terraform describes `live` as, before any deploy. */
const TERRAFORM_SAID = "Moved by the deploy alone";
/** What Terraform describes a version as, where it published one for a change of settings. */
const FUNCTION_SAID = `Clover for MCP servers, at ${URL_SAID}`;

/** The function this build wrote, as Lambda loads it. */
let handler;

before(async () => {
  assert.ok(
    existsSync(built),
    "dist/mcp/lambda.mjs is missing: run `npm run build -w @nulib/clover`",
  );
  globalThis.awslambda = standInRuntime();
  process.env.CLOVER_FROM_CLOUDFRONT = SECRET;
  ({ handler } = await import(built));
  delete process.env.CLOVER_FROM_CLOUDFRONT;
});

/** This build's function, as a version of it answers. */
const thisBuild = (event) => invoke(handler, event);

/** What a function streams: its status and headers, then its body. */
const streamed = (statusCode, headers, body) =>
  Buffer.concat([
    Buffer.from(JSON.stringify({ statusCode, headers })),
    DELIMITER,
    Buffer.from(body),
  ]);

/**
 * A release that is not this build, as another answers the checks: its own version and
 * a session for a client that shows MCP Apps, then every tool.
 */
const releaseOf = (said) => async (event) => {
  const { id, method } = JSON.parse(event.body);
  return streamed(
    200,
    {
      "content-type": "application/json",
      "mcp-session-id": "apps.AAAAAAAAAAAAAAAAAAAAAA",
    },
    JSON.stringify({
      jsonrpc: "2.0",
      id,
      result:
        method === "initialize"
          ? { serverInfo: { name: "clover-mcp", version: said } }
          : { tools: TOOLS.map((name) => ({ name })) },
    }),
  );
};

/** The placeholder Terraform leaves until the first deploy, which answers only 503. */
const placeholder = async () =>
  streamed(
    503,
    { "content-type": "application/json" },
    '{"jsonrpc":"2.0","error":{"code":-32000,"message":"Service unavailable."},"id":null}',
  );

/** An answer as the stand-in's function URL reads it, as the web's `Response`. */
const responseOf = (bytes) => {
  const { status, headers, body } = readStreamed(bytes);
  return new Response(status === 202 ? null : body, { status, headers });
};

/**
 * AWS, standing in: one function, its versions and `live`; its first version answering
 * as `live` says (an older release, unless told otherwise), described as `described`
 * says and holding the code of the release `code` names, where it holds one a deploy
 * packed; the versions Terraform published after it, `published`, each as those three
 * say; `live` on the first, described as `recorded` says; each version the deploy
 * publishes answering as `publishes` says of the release it packed (this build, for
 * this release), but where nothing changed since the latest version, which AWS gives as
 * it is, as AWS does; and what was asked of it, in order. Its public address is
 * CloudFront's: the version `live` names, or, where it is down, a 502. npm has the
 * release as `npm` says, by how many times it was asked.
 */
const standInAws = ({
  concurrency,
  live = releaseOf("4.0.0"),
  described = describedAs("4.0.0"),
  code,
  published = [],
  recorded = TERRAFORM_SAID,
  publishes = (packed) => (packed === version ? thisBuild : releaseOf(packed)),
  down = false,
  npm = () => true,
} = {}) => {
  const versions = [{ answering: live, described, code }, ...published];
  const byVersion = (key) =>
    new Map(versions.map((held, at) => [String(at + 1), held[key]]));
  const state = {
    answering: byVersion("answering"),
    described: byVersion("described"),
    code: byVersion("code"),
    live: "1",
    description: recorded,
    asked: [],
    packed: [],
    waited: [],
    npmAsked: 0,
  };
  const option = (args, flag) => args[args.indexOf(flag) + 1];
  const aws = async (args) => {
    const command = args[1];
    state.asked.push(command);
    switch (command) {
      case "get-function-concurrency":
        return concurrency === undefined
          ? {}
          : { ReservedConcurrentExecutions: concurrency };
      case "get-alias":
        return {
          Name: "live",
          FunctionVersion: state.live,
          Description: state.description,
        };
      case "get-function-configuration": {
        const qualifier = option(args, "--qualifier");
        assert.ok(state.answering.has(qualifier), `no version ${qualifier}`);
        return {
          Description: state.described.get(qualifier),
          Environment: { Variables: { CLOVER_FROM_CLOUDFRONT: SECRET } },
        };
      }
      case "update-function-code":
        return { CodeSha256: "sha" };
      case "wait":
        return null;
      case "publish-version": {
        const packed = state.packed.at(-1);
        const latest = String(state.answering.size);
        if (state.code.get(latest) === packed)
          return { Version: latest, Description: state.described.get(latest) };
        const next = String(state.answering.size + 1);
        state.answering.set(next, publishes(packed));
        state.described.set(next, option(args, "--description"));
        state.code.set(next, packed);
        return { Version: next, Description: option(args, "--description") };
      }
      case "update-alias":
        state.live = option(args, "--function-version");
        state.description = option(args, "--description");
        return {};
      default:
        throw new Error(`Not stood in for: ${command}`);
    }
  };
  return {
    state,
    deps: {
      aws,
      invoke: (qualifier, event) => {
        assert.ok(state.answering.has(qualifier), `no version ${qualifier}`);
        return state.answering.get(qualifier)(event);
      },
      npmHas: async () => npm(++state.npmAsked),
      pack: async (packing) => {
        state.packed.push(packing);
        return "/tmp/function.zip";
      },
      fetch: async (_url, init) => {
        if (down) return new Response("Bad gateway", { status: 502 });
        return responseOf(
          await state.answering.get(state.live)(
            functionUrlEvent({
              headers: { ...init.headers, [FROM_CLOUDFRONT]: SECRET },
              body: init.body,
            }),
          ),
        );
      },
      wait: async (ms) => {
        state.waited.push(ms);
      },
    },
  };
};

/** How many times the deploy asked AWS a thing. */
const times = (state, command) =>
  state.asked.filter((asked) => asked === command).length;

describe("the deploy", () => {
  it("publishes the release from npm, checks it, and only then moves `live` to it", async () => {
    const { state, deps } = standInAws();
    assert.equal(
      await deploy({ name: NAME, version }, deps),
      `@nulib/clover ${version} is live at ${URL_SAID}, as version 2.`,
    );
    assert.deepEqual(state.packed, [version]);
    assert.equal(state.live, "2");
    assert.equal(state.described.get("2"), describedAs(version));
    assert.equal(state.description, madeLive(version));
    assert.ok(
      state.asked.indexOf("publish-version") <
        state.asked.indexOf("update-alias"),
    );
    assert.equal(times(state, "update-alias"), 1);
  });

  it("deploys over the placeholder Terraform leaves, which answers nothing", async () => {
    const { state, deps } = standInAws({ live: placeholder, described: "" });
    await deploy({ name: NAME, version, newer: true }, deps);
    assert.equal(state.live, "2");
    assert.equal(state.description, madeLive(version));
  });

  it("leaves a function turned off as it is", async () => {
    const { state, deps } = standInAws({ concurrency: 0 });
    assert.match(await deploy({ name: NAME, version }, deps), /turned off/);
    assert.deepEqual(state.asked, ["get-function-concurrency"]);
    assert.deepEqual(state.packed, []);
  });

  it("waits for npm to have the release, and stops where it never does", async () => {
    const late = standInAws({ npm: (asked) => asked >= 3 });
    await deploy({ name: NAME, version, npmPause: 15 }, late.deps);
    assert.deepEqual(late.state.waited, [15, 15]);
    assert.equal(late.state.live, "2");

    const never = standInAws({ npm: () => false });
    await assert.rejects(
      deploy({ name: NAME, version: "9.9.9", npmTries: 3 }, never.deps),
      /npm does not have @nulib\/clover 9\.9\.9\./,
    );
    assert.deepEqual(never.state.asked, ["get-function-concurrency"]);
  });

  it("checks a release already live, through CloudFront too, and deploys it again only when asked", async () => {
    const known = {
      live: thisBuild,
      described: describedAs(version),
      recorded: madeLive(version),
    };
    const live = standInAws(known);
    assert.equal(
      await deploy({ name: NAME, version }, live.deps),
      `@nulib/clover ${version} is live already, as version 1, and ${URL_SAID} answers as it.`,
    );
    assert.deepEqual(live.state.packed, []);
    assert.equal(times(live.state, "update-alias"), 0);

    // Live, but not yet recorded as made live: recorded, and `live` left where it is.
    const unrecorded = standInAws({ ...known, recorded: TERRAFORM_SAID });
    await deploy({ name: NAME, version }, unrecorded.deps);
    assert.equal(unrecorded.state.live, "1");
    assert.equal(unrecorded.state.description, madeLive(version));
    assert.deepEqual(unrecorded.state.packed, []);

    const down = standInAws({ ...known, down: true });
    await assert.rejects(
      deploy({ name: NAME, version, tries: 2, pause: 0 }, down.deps),
      /Version 1 answers as @nulib\/clover .*, but https:\/\/clover\.iiif\.library\.northwestern\.edu\/mcp does not: It answered initialize with 502/,
    );
    assert.equal(times(down.state, "update-alias"), 0);

    const again = standInAws(known);
    await deploy({ name: NAME, version, again: true }, again.deps);
    assert.equal(again.state.live, "2");
  });

  it("keeps `live` where it was when the release does not answer as it should", async () => {
    const { state, deps } = standInAws({ publishes: () => thisBuild });
    await assert.rejects(
      deploy({ name: NAME, version: "9.9.9" }, deps),
      /Version 2 did not answer as @nulib\/clover 9\.9\.9, so `live` stays on version 1: It says it is clover-mcp/,
    );
    assert.equal(state.live, "1");
    assert.equal(state.description, TERRAFORM_SAID);
    assert.equal(times(state, "update-alias"), 0);
  });

  it("moves `live` back, and what it says, when the public address does not answer as the release", async () => {
    const { state, deps } = standInAws({ down: true });
    await assert.rejects(
      deploy({ name: NAME, version, tries: 3, pause: 0 }, deps),
      /did not answer as @nulib\/clover .*, so `live` is back on version 1: It answered initialize with 502/,
    );
    assert.equal(state.live, "1");
    assert.equal(state.description, TERRAFORM_SAID);
    assert.deepEqual(state.waited, [0, 0]);
    assert.equal(times(state, "update-alias"), 2);
  });

  it("gives up on each ask of an address that hangs, and moves `live` back in time", {
    timeout: 5000,
  }, async () => {
    const { state, deps } = standInAws();
    let asked = 0;
    // An address that never answers: only the deploy's own time limit ends each ask.
    const hangs = (_url, { signal }) => {
      asked += 1;
      return new Promise((_, failed) =>
        signal.addEventListener("abort", () => failed(signal.reason), {
          once: true,
        }),
      );
    };
    await assert.rejects(
      deploy(
        { name: NAME, version, tries: 2, pause: 0, askWait: 10 },
        { ...deps, fetch: hangs },
      ),
      /did not answer as @nulib\/clover .*, so `live` is back on version 1: .*timeout/,
    );
    assert.equal(asked, 2);
    assert.equal(state.live, "1");
    assert.equal(state.description, TERRAFORM_SAID);
    assert.ok(ASK_WAIT > 0 && ASK_WAIT <= 20_000);
  });

  it("says both failures, and how to move `live` back by hand, where moving it back fails", async () => {
    const { state, deps } = standInAws({ down: true });
    let moved = 0;
    const aws = async (args) => {
      if (args[1] === "update-alias" && ++moved === 2)
        throw new Error("AccessDeniedException");
      return deps.aws(args);
    };
    await assert.rejects(
      deploy({ name: NAME, version, tries: 2, pause: 0 }, { ...deps, aws }),
      (error) => {
        assert.match(
          error.message,
          /did not answer as @nulib\/clover .* \(It answered initialize with 502: Bad gateway\), and moving `live` back to version 1 failed \(AccessDeniedException\), so it is still on version 2\./,
        );
        assert.ok(
          error.message.endsWith(
            `aws lambda update-alias --function-name ${NAME} --name live --function-version 1 --description "${TERRAFORM_SAID}"`,
          ),
          error.message,
        );
        return true;
      },
    );
    assert.equal(state.live, "2");
  });

  it("stops at a version typed by hand that is not one, before asking AWS or npm", async () => {
    for (const typed of ["v4.15.0", "4.15", "latest"]) {
      const { state, deps } = standInAws();
      await assert.rejects(
        deploy({ name: NAME, version: typed }, deps),
        new RegExp(`"${typed}" is not a version`),
      );
      assert.deepEqual(state.asked, []);
      assert.equal(state.npmAsked, 0);
    }
  });

  it("after a Release run, deploys only a release newer than the newest made live", async () => {
    // `live` moved back by hand to 4.0.0, after this release was made live: it holds.
    const back = {
      live: releaseOf("4.0.0"),
      described: describedAs("4.0.0"),
      recorded: madeLive(version),
    };
    const held = standInAws(back);
    assert.equal(
      await deploy({ name: NAME, version, newer: true }, held.deps),
      `Nothing newer than @nulib/clover ${version} to deploy. \`live\` holds @nulib/clover 4.0.0, as version 1, and ${URL_SAID} answers as it.`,
    );
    assert.deepEqual(held.state.packed, []);
    assert.equal(times(held.state, "update-alias"), 0);

    // Held, and its address checked all the same.
    const down = standInAws({ ...back, down: true });
    await assert.rejects(
      deploy(
        { name: NAME, version, newer: true, tries: 2, pause: 0 },
        down.deps,
      ),
      /does not answer as @nulib\/clover 4\.0\.0, which `live` holds as version 1: It answered initialize with 502/,
    );

    // A version that says no release, where one was made live, is no service.
    const empty = standInAws({
      live: placeholder,
      described: "",
      recorded: madeLive(version),
    });
    await assert.rejects(
      deploy({ name: NAME, version, newer: true }, empty.deps),
      /`live` is on version 1, which does not say what release it is: It answered initialize with 503/,
    );

    // A newer release is deployed.
    const next = standInAws({ recorded: madeLive("4.0.0") });
    await deploy({ name: NAME, version, newer: true }, next.deps);
    assert.equal(next.state.live, "2");
    assert.equal(next.state.description, madeLive(version));
  });

  it("brings a change of settings to `live` when asked, in the version Terraform published for it, which then holds", async () => {
    // This release live as version 1, then a change of settings, which Terraform
    // published as version 2, described as the function is. Asked `--again`, as its
    // README says, the deploy finds nothing changed since version 2, and AWS gives it.
    const { state, deps } = standInAws({
      live: thisBuild,
      described: describedAs(version),
      code: version,
      recorded: madeLive(version),
      published: [
        { answering: thisBuild, described: FUNCTION_SAID, code: version },
      ],
    });
    assert.equal(
      await deploy({ name: NAME, version, again: true }, deps),
      `@nulib/clover ${version} is live at ${URL_SAID}, as version 2.`,
    );
    assert.equal(state.described.get("2"), FUNCTION_SAID);
    assert.equal(state.description, madeLive(version));
    assert.equal(
      await deploy({ name: NAME, version, newer: true }, deps),
      `Nothing newer than @nulib/clover ${version} to deploy. \`live\` holds @nulib/clover ${version}, as version 2, and ${URL_SAID} answers as it.`,
    );
  });

  it("by hand, deploys an earlier release and keeps the newest made live, which then holds", async () => {
    const { state, deps } = standInAws({
      live: thisBuild,
      described: describedAs(version),
      recorded: madeLive(version),
    });
    assert.equal(
      await deploy({ name: NAME, version: "4.0.0" }, deps),
      `@nulib/clover 4.0.0 is live at ${URL_SAID}, as version 2.`,
    );
    assert.equal(state.live, "2");
    assert.equal(state.description, madeLive(version));
    assert.equal(
      await deploy({ name: NAME, version, newer: true }, deps),
      `Nothing newer than @nulib/clover ${version} to deploy. \`live\` holds @nulib/clover 4.0.0, as version 2, and ${URL_SAID} answers as it.`,
    );
  });

  it("reads the release a description names, and nothing else", () => {
    assert.equal(releaseIn(madeLive("4.15.0")), "4.15.0");
    assert.equal(releaseIn(describedAs("5.0.0-beta.1")), "5.0.0-beta.1");
    for (const said of [TERRAFORM_SAID, "", undefined, "@nulib/clover next"])
      assert.equal(releaseIn(said), null);
  });

  it("reads a version's answer as streamed, or as Lambda hands back one whole", () => {
    assert.deepEqual(readAnswer(streamed(201, { a: "b" }, "streamed")), {
      status: 201,
      headers: { a: "b" },
      text: "streamed",
    });
    const whole = Buffer.from(
      JSON.stringify({
        statusCode: 200,
        headers: { a: "b" },
        body: Buffer.from("whole").toString("base64"),
        isBase64Encoded: true,
      }),
    );
    assert.deepEqual(readAnswer(whole), {
      status: 200,
      headers: { a: "b" },
      text: "whole",
    });
    assert.throws(
      () => readAnswer(Buffer.from("nothing a function URL reads")),
      /no status and headers/,
    );
  });
});

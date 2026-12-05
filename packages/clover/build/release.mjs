/*
 * What a release of `@nulib/clover` takes, for the person who makes one and for the
 * Release workflow (`.github/workflows/release.yml`), which publishes the version `main`
 * has, once the Tests workflow passes there, if npm does not have it yet.
 *
 *   node build/release.mjs version [--minor | --major | <x.y.z>] [--dry-run]
 *     The package's next version, a patch unless told otherwise: set in the package's
 *     `package.json` and the root's lockfile, with the changelog dated, so what was
 *     under "Unreleased" is under that version and today's date. It commits nothing:
 *     those three files are the release's commit, which a person makes.
 *   node build/release.mjs plan
 *     What releasing the package's version still takes: publishing it, its tag, its
 *     GitHub release. It fails where a version should not go out: one with no section
 *     in the changelog, or one behind npm's `latest`.
 *   node build/release.mjs notes [<x.y.z>]
 *     That version's section of the changelog, which is its GitHub release's words.
 *
 * Plain Node with no dependency, as the job that publishes installs nothing.
 */
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const PACKAGE = "@nulib/clover";

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const repositoryRoot = resolve(packageRoot, "../..");

/** The three files a release's commit changes. */
export const FILES = {
  manifest: resolve(packageRoot, "package.json"),
  lock: resolve(repositoryRoot, "package-lock.json"),
  changelog: resolve(packageRoot, "CHANGELOG.md"),
};

/** A version's Git tag, `@nulib/clover@4.13.0`, and its GitHub release's title. */
export const tagOf = (version) => `${PACKAGE}@${version}`;
export const titleOf = (version) => `Clover ${version}`;

const VERSION =
  /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;

/** A version's numbers, and its prerelease identifiers (`beta`, `1`), none for a release. */
export function parseVersion(version) {
  const match = VERSION.exec(String(version));
  if (!match) {
    throw new Error(
      `"${version}" is not a version: x.y.z, or x.y.z-beta.1 for a prerelease.`,
    );
  }
  const [, major, minor, patch, pre] = match;
  return {
    major: Number(major),
    minor: Number(minor),
    patch: Number(patch),
    pre: pre ? pre.split(".") : [],
  };
}

/** -1, 0 or 1 as `a` comes before, with or after `b`, by Semantic Versioning's order. */
export function compareVersions(a, b) {
  const [left, right] = [parseVersion(a), parseVersion(b)];
  for (const key of ["major", "minor", "patch"]) {
    if (left[key] !== right[key]) return left[key] < right[key] ? -1 : 1;
  }
  // A prerelease comes before its release.
  if (!left.pre.length || !right.pre.length) {
    if (left.pre.length === right.pre.length) return 0;
    return left.pre.length ? -1 : 1;
  }
  const most = Math.max(left.pre.length, right.pre.length);
  for (let index = 0; index < most; index++) {
    const [mine, theirs] = [left.pre[index], right.pre[index]];
    if (mine === theirs) continue;
    // The shorter of two that agree so far comes first, and a number before a word.
    if (mine === undefined) return -1;
    if (theirs === undefined) return 1;
    const [counted, counting] = [/^\d+$/.test(mine), /^\d+$/.test(theirs)];
    if (counted && counting) return Number(mine) < Number(theirs) ? -1 : 1;
    if (counted !== counting) return counted ? -1 : 1;
    return mine < theirs ? -1 : 1;
  }
  return 0;
}

/**
 * The version after `current`: its next patch, minor or major. From a prerelease, the
 * release it leads to is the next one: 4.13.0-beta.1's next minor is 4.13.0.
 */
export function nextVersion(current, bump = "patch") {
  const { major, minor, patch, pre } = parseVersion(current);
  const leading = pre.length > 0;
  if (bump === "major") {
    return leading && !minor && !patch ? `${major}.0.0` : `${major + 1}.0.0`;
  }
  if (bump === "minor") {
    return leading && !patch
      ? `${major}.${minor}.0`
      : `${major}.${minor + 1}.0`;
  }
  if (bump === "patch") {
    return `${major}.${minor}.${leading ? patch : patch + 1}`;
  }
  throw new Error(`"${bump}" is not a bump: patch, minor or major.`);
}

/**
 * The npm tag a version is published under: `latest` for a release; for a prerelease the
 * word it gives (`beta` for 4.13.0-beta.1), else `next`, so `latest` stays a release.
 */
export function distTagOf(version) {
  const [first] = parseVersion(version).pre;
  if (first === undefined) return "latest";
  const word = first.toLowerCase();
  return /^[a-z][a-z-]*$/.test(word) && word !== "latest" ? word : "next";
}

const UNRELEASED = "## Unreleased";
const DATED = /^## \[([^\]]+)\] - (\d{4}-\d{2}-\d{2})$/;
const FENCE = /^\s*(```|~~~)/;

/**
 * The changelog's sections, in its order: each `## ` heading with its line, its version
 * and date where it is a release's (`## [4.13.0] - 2026-12-05`), and what is under it.
 * A heading inside a code fence is an example, not a section.
 */
export function sectionsOf(changelog) {
  const lines = changelog.split("\n");
  const sections = [];
  let fenced = false;
  lines.forEach((line, index) => {
    if (FENCE.test(line)) fenced = !fenced;
    if (fenced || !line.startsWith("## ")) return;
    const dated = DATED.exec(line);
    sections.push({
      heading: line,
      version: dated?.[1] ?? null,
      date: dated?.[2] ?? null,
      line: index,
    });
  });
  return sections.map((section, index) => ({
    ...section,
    body: lines
      .slice(section.line + 1, sections[index + 1]?.line ?? lines.length)
      .join("\n")
      .trim(),
  }));
}

/** A version's section of the changelog, without its heading: its release's notes. */
export function notesFor(changelog, version) {
  const section = sectionsOf(changelog).find(
    (entry) => entry.version === version,
  );
  if (!section) {
    throw new Error(
      `The changelog has no section for ${version} ("## [${version}] - <date>"). ` +
        "`npm run version:packages` sets a version and dates the changelog together.",
    );
  }
  if (!section.body) {
    throw new Error(`The changelog's section for ${version} is empty.`);
  }
  return section.body;
}

/** A section's entries by group, as `[["Added", 2], ["Fixed", 1]]`. */
export function entriesOf(body) {
  const groups = [];
  let fenced = false;
  for (const line of body.split("\n")) {
    if (FENCE.test(line)) fenced = !fenced;
    if (fenced) continue;
    if (line.startsWith("### ")) groups.push([line.slice(4).trim(), 0]);
    else if (line.startsWith("- ") && groups.length) groups.at(-1)[1] += 1;
  }
  return groups;
}

/**
 * The changelog dated for a release: a heading for `version` and `date` set under
 * "Unreleased", so what was unreleased is that version's, and "Unreleased" is empty for
 * what comes next.
 */
export function dateChangelog(changelog, version, date) {
  parseVersion(version);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error(`"${date}" is not a date: YYYY-MM-DD.`);
  }
  const sections = sectionsOf(changelog);
  const unreleased = sections.filter(
    (section) => section.heading === UNRELEASED,
  );
  if (unreleased.length !== 1) {
    throw new Error(`The changelog needs one "${UNRELEASED}" heading.`);
  }
  if (sections.some((section) => section.version === version)) {
    throw new Error(`The changelog already has a section for ${version}.`);
  }
  const last = sections.find((section) => section.version)?.version;
  if (last && compareVersions(version, last) <= 0) {
    throw new Error(
      `${version} is not after ${last}, the changelog's last release.`,
    );
  }
  if (!unreleased[0].body) {
    throw new Error(
      `Nothing is under "${UNRELEASED}": a release's changes are written there first.`,
    );
  }
  const lines = changelog.split("\n");
  lines.splice(unreleased[0].line + 1, 0, "", `## [${version}] - ${date}`);
  return lines.join("\n");
}

/** Throws unless `after` is `before` with the one value `change` sets, and no more. */
function onlyChanged(before, after, change, file) {
  const expected = JSON.parse(before);
  change(expected);
  if (JSON.stringify(expected) !== JSON.stringify(JSON.parse(after))) {
    throw new Error(`Could not set the version in ${file} alone.`);
  }
  return after;
}

/** The package's `package.json` with its `version` set, every other byte as it was. */
export function setManifestVersion(text, version) {
  parseVersion(version);
  const next = text.replace(
    /^(  "version": )"[^"]*"(,?)$/m,
    `$1${JSON.stringify(version)}$2`,
  );
  return onlyChanged(
    text,
    next,
    (manifest) => {
      manifest.version = version;
    },
    "package.json",
  );
}

/** The root's lockfile with the package's `version` set, every other byte as it was. */
export function setLockVersion(text, version) {
  parseVersion(version);
  const key = '\n    "packages/clover": {\n';
  const at = text.indexOf(key);
  const field = '"version": "';
  const start = at < 0 ? -1 : text.indexOf(field, at + key.length);
  if (start < 0) {
    throw new Error("package-lock.json has no entry for packages/clover.");
  }
  const from = start + field.length;
  const next =
    text.slice(0, from) + version + text.slice(text.indexOf('"', from));
  return onlyChanged(
    text,
    next,
    (lock) => {
      lock.packages["packages/clover"].version = version;
    },
    "package-lock.json",
  );
}

const REGISTRY = "https://registry.npmjs.org";
const GITHUB = "https://api.github.com";

const NAME = PACKAGE.replace("/", "%2f");

/**
 * The commit npm says a published version was built from: its provenance, which a
 * trusted publish records, names it. None for a version published by hand, or one whose
 * provenance is another repository's.
 */
async function builtFrom(version, { repository, fetch, registry }) {
  const url = `${registry}/-/npm/v1/attestations/${NAME}@${version}`;
  const response = await fetch(url);
  if (response.status === 404) return null;
  if (response.status !== 200) {
    throw new Error(`${url} answered ${response.status}.`);
  }
  const { attestations = [] } = await response.json();
  for (const { predicateType, bundle } of attestations) {
    if (predicateType !== "https://slsa.dev/provenance/v1") continue;
    try {
      const payload = Buffer.from(bundle.dsseEnvelope.payload, "base64");
      const build = JSON.parse(payload.toString("utf8")).predicate
        .buildDefinition;
      const from = build.externalParameters.workflow.repository;
      const commit = build.resolvedDependencies[0].digest.gitCommit;
      if (
        from === `https://github.com/${repository}` &&
        /^[0-9a-f]{40}$/.test(commit)
      ) {
        return commit;
      }
    } catch {
      // Not a statement this reads: as good as none.
    }
  }
  return null;
}

/**
 * What releasing `version` still takes. `publish`: npm does not have it. `tagging` and
 * `releasing`: its tag or its GitHub release is missing, and can be made. The tag marks
 * the commit npm's version was built from: the one a run publishes from, or, for a
 * version already out, the one its provenance names (`commit`). A version published by
 * hand has none, so its missing tag is left alone, and so is its release, which needs
 * the tag: `left` names them. `head` is the commit a run would publish from: a tag
 * already there for a version npm lacks must be on it.
 */
export async function plan({
  version,
  changelog,
  repository,
  head,
  token,
  fetch = globalThis.fetch,
  registry = REGISTRY,
  github = GITHUB,
}) {
  const prerelease = parseVersion(version).pre.length > 0;
  const tag = tagOf(version);
  // Present, missing, or no answer to go by, which stops the run: a registry in trouble
  // must not read as a version to publish, or as one already out.
  const has = async (url, headers) => {
    const response = await fetch(url, { headers });
    if (response.status === 200) return true;
    if (response.status === 404) return false;
    throw new Error(`${url} answered ${response.status}.`);
  };

  const published = await has(`${registry}/${NAME}/${version}`);
  if (!published) {
    notesFor(changelog, version);
    if (!prerelease) {
      const response = await fetch(`${registry}/-/package/${NAME}/dist-tags`);
      if (response.status !== 200) {
        throw new Error(`npm's tags for ${PACKAGE}: ${response.status}.`);
      }
      const { latest } = await response.json();
      if (latest && compareVersions(version, latest) <= 0) {
        throw new Error(
          `npm's latest ${PACKAGE} is ${latest}: publishing ${version} would take ` +
            "`latest` back to it. Give the package a version after it.",
        );
      }
    }
  }

  const headers = {
    Accept: "application/vnd.github+json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
  const tagged = await has(
    `${github}/repos/${repository}/git/ref/tags/${tag}`,
    headers,
  );
  const released = await has(
    `${github}/repos/${repository}/releases/tags/${tag}`,
    headers,
  );
  if (!published && tagged && head) {
    const url = `${github}/repos/${repository}/commits/refs/tags/${tag}`;
    const response = await fetch(url, {
      headers: { ...headers, Accept: "application/vnd.github.sha" },
    });
    if (response.status !== 200) {
      throw new Error(`${url} answered ${response.status}.`);
    }
    const on = (await response.text()).trim();
    if (on !== head) {
      throw new Error(
        `The tag ${tag} is on ${on.slice(0, 8)}, and this run would publish ` +
          `${version} from ${head.slice(0, 8)}: the tag marks the commit npm's version ` +
          "is built from. Delete the tag, or release from its commit.",
      );
    }
  }
  const commit =
    published && !tagged
      ? await builtFrom(version, { repository, fetch, registry })
      : null;
  const tagging = !tagged && (!published || commit !== null);
  const releasing = !released && (tagged || tagging);
  if (releasing) notesFor(changelog, version);
  const left = [
    !tagged && !tagging && "tag",
    !released && !releasing && "GitHub release",
  ].filter(Boolean);

  return {
    version,
    tag,
    title: titleOf(version),
    distTag: distTagOf(version),
    prerelease,
    publish: !published,
    tagging,
    releasing,
    commit,
    pending: !published || tagging || releasing,
    left,
  };
}

/** The plan as the workflow's steps read it: each a step output, by these names. */
export function outputsOf(planned) {
  return {
    version: planned.version,
    tag: planned.tag,
    title: planned.title,
    dist_tag: planned.distTag,
    prerelease: planned.prerelease,
    publish: planned.publish,
    tagging: planned.tagging,
    releasing: planned.releasing,
    commit: planned.commit ?? "",
    pending: planned.pending,
  };
}

/** The plan in a sentence or two, for the run's log and its summary. */
export function describePlan(planned) {
  const { version, tag, title, distTag, publish, tagging, releasing, left } =
    planned;
  const steps = [
    publish && `publish ${PACKAGE}@${version} to npm as \`${distTag}\``,
    tagging && `tag \`${tag}\``,
    releasing && `make the GitHub release "${title}"`,
  ].filter(Boolean);
  if (steps.length) return `To do: ${steps.join(", ")}.`;
  if (left.length) {
    return (
      `npm has ${PACKAGE}@${version}, but its ${left.join(" and ")} ` +
      `${left.length > 1 ? "are" : "is"} missing. It was published by hand, so nothing ` +
      "says which commit it was built from: make them by hand " +
      "(.github/CONTRIBUTING.md, Releasing)."
    );
  }
  return `Nothing to release: npm has ${PACKAGE}@${version}, tagged and released.`;
}

const read = (file) => readFileSync(file, "utf8");
const here = (file) => relative(process.cwd(), file) || file;

/** Today as YYYY-MM-DD, where the release is made. */
function today() {
  const now = new Date();
  const two = (number) => String(number).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

function versionCommand(args) {
  const dry = args.includes("--dry-run");
  const rest = args.filter((arg) => arg !== "--dry-run");
  const BUMPS = {
    "--patch": "patch",
    "--minor": "minor",
    "-m": "minor",
    "--major": "major",
  };
  if (rest.length > 1 || (rest[0]?.startsWith("-") && !BUMPS[rest[0]])) {
    throw new Error(
      "Usage: npm run version:packages [-- --minor | --major | <x.y.z>] [--dry-run]",
    );
  }
  const manifest = read(FILES.manifest);
  const current = JSON.parse(manifest).version;
  const version = BUMPS[rest[0]]
    ? nextVersion(current, BUMPS[rest[0]])
    : (rest[0] ?? nextVersion(current));
  if (compareVersions(version, current) <= 0) {
    throw new Error(
      `${version} is not after ${current}, the package's version.`,
    );
  }
  const changelog = read(FILES.changelog);
  const date = today();
  // Every file is worked out before any is written: a refusal leaves all three alone.
  const edits = [
    [FILES.manifest, setManifestVersion(manifest, version)],
    [FILES.lock, setLockVersion(read(FILES.lock), version)],
    [FILES.changelog, dateChangelog(changelog, version, date)],
  ];
  if (!dry) for (const [file, text] of edits) writeFileSync(file, text);

  const unreleased = sectionsOf(changelog).find(
    (section) => section.heading === UNRELEASED,
  );
  const entries = entriesOf(unreleased.body)
    .map(([group, count]) => `${count} ${group.toLowerCase()}`)
    .join(", ");
  const tag = distTagOf(version);
  console.log(
    [
      `${PACKAGE} ${current} → ${version}${dry ? " (a dry run: nothing written)" : ""}`,
      `  ${here(FILES.manifest)}: version`,
      `  ${here(FILES.lock)}: the package's version`,
      `  ${here(FILES.changelog)}: "## [${version}] - ${date}" over what was unreleased` +
        (entries ? ` (${entries})` : ""),
      "",
      `Next: commit these three files as "Release ${version}" and merge to main. Once the`,
      `Tests workflow passes there, the Release workflow publishes ${version} to npm` +
        (tag === "latest" ? "," : ` as \`${tag}\`,`),
      `tags ${tagOf(version)} and makes the GitHub release "${titleOf(version)}".`,
    ].join("\n"),
  );
}

async function planCommand() {
  const version = JSON.parse(read(FILES.manifest)).version;
  const planned = await plan({
    version,
    changelog: read(FILES.changelog),
    repository: process.env.GITHUB_REPOSITORY || "nulib-ds/clover",
    // In a workflow, the commit it runs for, which is the one it checks out and builds.
    head: process.env.GITHUB_ACTIONS ? process.env.GITHUB_SHA : undefined,
    token: process.env.GH_TOKEN || process.env.GITHUB_TOKEN,
  });
  const said = describePlan(planned);
  // In a workflow, what is left alone is a warning on the run, not a line in its log.
  const inWorkflow = Boolean(process.env.GITHUB_ACTIONS);
  console.log(inWorkflow && planned.left.length ? `::warning::${said}` : said);
  if (process.env.GITHUB_OUTPUT) {
    const lines = Object.entries(outputsOf(planned)).map(
      ([name, value]) => `${name}=${value}`,
    );
    appendFileSync(process.env.GITHUB_OUTPUT, `${lines.join("\n")}\n`);
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${said}\n`);
  }
}

function notesCommand([version]) {
  const of = version ?? JSON.parse(read(FILES.manifest)).version;
  process.stdout.write(`${notesFor(read(FILES.changelog), of)}\n`);
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const [command, ...args] = process.argv.slice(2);
  const commands = {
    version: versionCommand,
    plan: planCommand,
    notes: notesCommand,
  };
  try {
    if (!commands[command]) {
      throw new Error("Usage: node build/release.mjs version | plan | notes");
    }
    await commands[command](args);
  } catch (error) {
    console.error(
      process.env.GITHUB_ACTIONS ? `::error::${error.message}` : error.message,
    );
    process.exitCode = 1;
  }
}

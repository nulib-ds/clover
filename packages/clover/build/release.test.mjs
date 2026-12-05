/*
 * A release: the version a person sets with the changelog dated, and what the Release
 * workflow then decides to do with it (`build/release.mjs`,
 * `.github/workflows/release.yml`). The registry and GitHub are stood in for here, so
 * nothing is asked of either; the last tests hold the repository's own files to what a
 * release expects of them, at every commit, a release's own included.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  FILES,
  PACKAGE,
  compareVersions,
  dateChangelog,
  describePlan,
  distTagOf,
  entriesOf,
  nextVersion,
  notesFor,
  outputsOf,
  plan,
  sectionsOf,
  setLockVersion,
  setManifestVersion,
  tagOf,
  titleOf,
} from "./release.mjs";

const repository = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const read = (file) => readFileSync(file, "utf8");

const CHANGELOG = [
  "# Changelog",
  "",
  "## Unreleased",
  "",
  "### Added",
  "",
  "- **A new prop.** What it does,",
  "  on two lines.",
  "  - A nested point.",
  "",
  "### Fixed",
  "",
  "- **One fix.**",
  "- **Another**, with an example:",
  "",
  "  ```md",
  "  ## A heading in an example",
  "  - not an entry",
  "  ```",
  "",
  "## [4.12.7] - 2026-12-02",
  "",
  "### Changed",
  "",
  "- **A label.**",
  "",
  "## [4.12.6] - 2026-11-26",
  "",
  "### Fixed",
  "",
  "- **An outline.**",
  "",
].join("\n");

test("the next version is a patch, a minor or a major, and a prerelease leads to its release", () => {
  assert.equal(nextVersion("4.12.7"), "4.12.8");
  assert.equal(nextVersion("4.12.7", "patch"), "4.12.8");
  assert.equal(nextVersion("4.12.7", "minor"), "4.13.0");
  assert.equal(nextVersion("4.12.7", "major"), "5.0.0");
  assert.equal(nextVersion("4.13.0-beta.1", "patch"), "4.13.0");
  assert.equal(nextVersion("4.13.0-beta.1", "minor"), "4.13.0");
  assert.equal(nextVersion("4.13.1-beta.1", "minor"), "4.14.0");
  assert.equal(nextVersion("5.0.0-beta.1", "major"), "5.0.0");
  assert.equal(nextVersion("5.1.0-beta.1", "major"), "6.0.0");
  assert.throws(() => nextVersion("4.12.7", "huge"), /not a bump/);
  assert.throws(() => nextVersion("4.12"), /not a version/);
});

test("versions compare by Semantic Versioning's order", () => {
  const ordered = [
    "4.9.12",
    "4.12.7",
    "4.13.0-alpha",
    "4.13.0-alpha.1",
    "4.13.0-alpha.beta",
    "4.13.0-beta",
    "4.13.0-beta.2",
    "4.13.0-beta.11",
    "4.13.0-rc.1",
    "4.13.0",
    "5.0.0",
  ];
  ordered.forEach((version, index) => {
    assert.equal(compareVersions(version, version), 0);
    for (const later of ordered.slice(index + 1)) {
      assert.equal(
        compareVersions(version, later),
        -1,
        `${version} < ${later}`,
      );
      assert.equal(compareVersions(later, version), 1, `${later} > ${version}`);
    }
  });
});

test("a release goes to npm's latest, a prerelease to a tag of its own", () => {
  assert.equal(distTagOf("4.13.0"), "latest");
  assert.equal(distTagOf("4.13.0-beta.1"), "beta");
  assert.equal(distTagOf("4.13.0-RC.1"), "rc");
  assert.equal(distTagOf("4.13.0-0"), "next");
  assert.equal(distTagOf("4.13.0-latest.1"), "next");
  assert.equal(tagOf("4.13.0"), "@nulib/clover@4.13.0");
  assert.equal(titleOf("4.13.0"), "Clover 4.13.0");
});

test("the changelog's sections are its headings, but one inside a code fence", () => {
  assert.deepEqual(
    sectionsOf(CHANGELOG).map(({ heading, version, date }) => [
      heading,
      version,
      date,
    ]),
    [
      ["## Unreleased", null, null],
      ["## [4.12.7] - 2026-12-02", "4.12.7", "2026-12-02"],
      ["## [4.12.6] - 2026-11-26", "4.12.6", "2026-11-26"],
    ],
  );
  assert.deepEqual(entriesOf(sectionsOf(CHANGELOG)[0].body), [
    ["Added", 1],
    ["Fixed", 2],
  ]);
});

test("a version's notes are its section, without its heading", () => {
  assert.equal(notesFor(CHANGELOG, "4.12.7"), "### Changed\n\n- **A label.**");
  assert.throws(() => notesFor(CHANGELOG, "4.13.0"), /no section for 4\.13\.0/);
  assert.throws(
    () =>
      notesFor(
        "## [4.13.0] - 2026-12-05\n\n## [4.12.7] - 2026-12-02\n",
        "4.13.0",
      ),
    /is empty/,
  );
});

test("dating the changelog puts what was unreleased under the version, and no more", () => {
  const dated = dateChangelog(CHANGELOG, "4.13.0", "2026-12-05");
  assert.equal(
    dated,
    CHANGELOG.replace(
      "## Unreleased\n",
      "## Unreleased\n\n## [4.13.0] - 2026-12-05\n",
    ),
  );
  const [unreleased, release] = sectionsOf(dated);
  assert.equal(unreleased.body, "");
  assert.equal(release.version, "4.13.0");
  assert.equal(release.body, sectionsOf(CHANGELOG)[0].body);
  assert.equal(notesFor(dated, "4.12.7"), notesFor(CHANGELOG, "4.12.7"));
});

test("the changelog is not dated for a release with nothing in it, or out of order", () => {
  const empty = CHANGELOG.replace(
    /## Unreleased[^]*?(?=## \[4\.12\.7\])/,
    "## Unreleased\n\n",
  );
  assert.throws(
    () => dateChangelog(empty, "4.13.0", "2026-12-05"),
    /Nothing is under/,
  );
  assert.throws(
    () => dateChangelog(CHANGELOG, "4.12.7", "2026-12-05"),
    /already has/,
  );
  assert.throws(
    () => dateChangelog(CHANGELOG, "4.12.5", "2026-12-05"),
    /not after 4\.12\.7/,
  );
  assert.throws(
    () => dateChangelog(CHANGELOG, "4.13.0", "December 5"),
    /not a date/,
  );
  assert.throws(
    () =>
      dateChangelog(
        CHANGELOG.replace("## Unreleased", "## Next"),
        "4.13.0",
        "2026-12-05",
      ),
    /needs one "## Unreleased"/,
  );
});

test("the version is set in package.json and the lockfile, every other byte as it was", () => {
  const manifest = [
    "{",
    '  "name": "@nulib/clover",',
    '  "dependencies": {',
    '    "three": "^0.186.1"',
    "  },",
    '  "version": "4.12.7"',
    "}",
    "",
  ].join("\n");
  assert.equal(
    setManifestVersion(manifest, "4.13.0"),
    manifest.replace("4.12.7", "4.13.0"),
  );
  // Another package at the same version, before the package's own entry and after it.
  const lock = [
    "{",
    '  "packages": {',
    '    "node_modules/other": {',
    '      "version": "4.12.7"',
    "    },",
    '    "packages/clover": {',
    '      "name": "@nulib/clover",',
    '      "version": "4.12.7",',
    '      "license": "MIT"',
    "    },",
    '    "packages/clover/node_modules/nested": {',
    '      "version": "4.12.7"',
    "    }",
    "  }",
    "}",
    "",
  ].join("\n");
  assert.equal(
    setLockVersion(lock, "4.13.0"),
    lock.replace('"version": "4.12.7",', '"version": "4.13.0",'),
  );
  assert.throws(
    () => setLockVersion('{\n  "packages": {}\n}\n', "4.13.0"),
    /no entry/,
  );
  assert.throws(
    () => setManifestVersion('{\n  "name": "x"\n}\n', "4.13.0"),
    /alone/,
  );
});

/** A registry and a GitHub that answer from what is said to exist, and note each call. */
function standIn({
  versions = ["4.12.7"],
  latest = "4.12.7",
  tags = {},
  releases = [],
  provenance = {},
  down = null,
} = {}) {
  const asked = [];
  const answer = (status, body = "") => ({
    status,
    json: async () => body,
    text: async () => String(body),
  });
  const statement = (commit, from = "https://github.com/nulib-ds/clover") => ({
    attestations: [
      {
        predicateType:
          "https://github.com/npm/attestation/tree/main/specs/publish/v0.1",
      },
      {
        predicateType: "https://slsa.dev/provenance/v1",
        bundle: {
          dsseEnvelope: {
            payload: Buffer.from(
              JSON.stringify({
                predicate: {
                  buildDefinition: {
                    externalParameters: { workflow: { repository: from } },
                    resolvedDependencies: [{ digest: { gitCommit: commit } }],
                  },
                },
              }),
            ).toString("base64"),
          },
        },
      },
    ],
  });
  const fetch = async (url) => {
    asked.push(url);
    if (down && url.startsWith(down)) return answer(503);
    let match;
    if (
      (match =
        /registry\.test\/-\/npm\/v1\/attestations\/@nulib%2fclover@(.+)$/.exec(
          url,
        ))
    ) {
      const from = provenance[match[1]];
      if (!from) return answer(404);
      return answer(
        200,
        Array.isArray(from) ? statement(...from) : statement(from),
      );
    }
    if (url === "https://registry.test/-/package/@nulib%2fclover/dist-tags") {
      return answer(200, { latest });
    }
    if ((match = /registry\.test\/@nulib%2fclover\/(.+)$/.exec(url))) {
      return answer(versions.includes(match[1]) ? 200 : 404);
    }
    if (
      (match =
        /github\.test\/repos\/nulib-ds\/clover\/git\/ref\/tags\/(.+)$/.exec(
          url,
        ))
    ) {
      return answer(match[1] in tags ? 200 : 404);
    }
    if (
      (match =
        /github\.test\/repos\/nulib-ds\/clover\/commits\/refs\/tags\/(.+)$/.exec(
          url,
        ))
    ) {
      return match[1] in tags
        ? answer(200, `${tags[match[1]]}\n`)
        : answer(422);
    }
    if (
      (match =
        /github\.test\/repos\/nulib-ds\/clover\/releases\/tags\/(.+)$/.exec(
          url,
        ))
    ) {
      return answer(releases.includes(match[1]) ? 200 : 404);
    }
    throw new Error(`Not stood in for: ${url}`);
  };
  return { fetch, asked };
}

const A = "a".repeat(40);
const B = "b".repeat(40);
const DATED = dateChangelog(CHANGELOG, "4.13.0", "2026-12-05");
const planFor = (version, world, more = {}) =>
  plan({
    version,
    changelog: DATED,
    repository: "nulib-ds/clover",
    registry: "https://registry.test",
    github: "https://github.test",
    fetch: standIn(world).fetch,
    ...more,
  });

test("a version npm lacks is published, tagged and released", async () => {
  const planned = await planFor("4.13.0", {}, { head: A });
  assert.deepEqual(outputsOf(planned), {
    version: "4.13.0",
    tag: "@nulib/clover@4.13.0",
    title: "Clover 4.13.0",
    dist_tag: "latest",
    prerelease: false,
    publish: true,
    tagging: true,
    releasing: true,
    commit: "",
    pending: true,
  });
  assert.match(
    describePlan(planned),
    /^To do: publish @nulib\/clover@4\.13\.0 to npm as `latest`, tag /,
  );
});

test("a version npm has, tagged and released, needs nothing", async () => {
  const planned = await planFor("4.12.7", {
    tags: { "@nulib/clover@4.12.7": A },
    releases: ["@nulib/clover@4.12.7"],
  });
  const { publish, tagging, releasing, pending } = planned;
  assert.deepEqual(
    { publish, tagging, releasing, pending },
    {
      publish: false,
      tagging: false,
      releasing: false,
      pending: false,
    },
  );
  assert.match(describePlan(planned), /^Nothing to release/);
});

test("a version is not published without its section in the changelog", async () => {
  await assert.rejects(planFor("4.14.0", {}), /no section for 4\.14\.0/);
});

test("a version behind npm's latest is not published, as it would take latest back", async () => {
  await assert.rejects(
    planFor("4.13.0", { versions: ["4.12.7", "4.14.0"], latest: "4.14.0" }),
    /npm's latest @nulib\/clover is 4\.14\.0/,
  );
});

test("a prerelease is published under its own tag, whatever latest is", async () => {
  const changelog = dateChangelog(CHANGELOG, "5.0.0-beta.1", "2026-12-05");
  const { fetch, asked } = standIn({
    versions: ["4.12.7", "5.0.0"],
    latest: "5.0.0",
  });
  const planned = await plan({
    version: "5.0.0-beta.1",
    changelog,
    repository: "nulib-ds/clover",
    registry: "https://registry.test",
    github: "https://github.test",
    fetch,
  });
  assert.equal(planned.publish, true);
  assert.equal(planned.distTag, "beta");
  assert.equal(planned.prerelease, true);
  assert.ok(!asked.some((url) => url.endsWith("/dist-tags")));
});

test("a published version's missing tag goes on the commit npm's provenance names", async () => {
  const planned = await planFor("4.13.0", {
    versions: ["4.12.7", "4.13.0"],
    latest: "4.13.0",
    provenance: { "4.13.0": B },
  });
  const { publish, tagging, releasing, commit, pending, left } = planned;
  assert.deepEqual(
    { publish, tagging, releasing, commit, pending, left },
    {
      publish: false,
      tagging: true,
      releasing: true,
      commit: B,
      pending: true,
      left: [],
    },
  );
  assert.equal(outputsOf(planned).commit, B);
});

test("a version published by hand, or from elsewhere, is not tagged by guesswork", async () => {
  for (const provenance of [
    {},
    { "4.13.0": [B, "https://github.com/someone/fork"] },
  ]) {
    const planned = await planFor("4.13.0", {
      versions: ["4.12.7", "4.13.0"],
      latest: "4.13.0",
      provenance,
    });
    assert.equal(planned.pending, false);
    assert.equal(planned.commit, null);
    assert.deepEqual(planned.left, ["tag", "GitHub release"]);
    assert.match(
      describePlan(planned),
      /its tag and GitHub release are missing/,
    );
  }
});

test("a published and tagged version gets the GitHub release it lacks", async () => {
  const world = {
    versions: ["4.12.7", "4.13.0"],
    latest: "4.13.0",
    tags: { "@nulib/clover@4.13.0": A },
  };
  const { fetch, asked } = standIn(world);
  const planned = await planFor("4.13.0", world, { fetch });
  const { publish, tagging, releasing, pending } = planned;
  assert.deepEqual(
    { publish, tagging, releasing, pending },
    {
      publish: false,
      tagging: false,
      releasing: true,
      pending: true,
    },
  );
  assert.ok(!asked.some((url) => url.includes("/attestations/")));
});

test("a tag already there for a version npm lacks must be on the commit to publish", async () => {
  const world = { tags: { "@nulib/clover@4.13.0": A } };
  const planned = await planFor("4.13.0", world, { head: A });
  assert.equal(planned.publish, true);
  assert.equal(planned.tagging, false);
  assert.equal(planned.releasing, true);
  await assert.rejects(
    planFor("4.13.0", world, { head: B }),
    /The tag @nulib\/clover@4\.13\.0 is on aaaaaaaa/,
  );
});

test("a registry or a GitHub in trouble stops the plan, and decides nothing", async () => {
  await assert.rejects(
    planFor("4.13.0", { down: "https://registry.test" }),
    /answered 503/,
  );
  await assert.rejects(
    planFor("4.13.0", { down: "https://github.test" }),
    /answered 503/,
  );
});

test("the token goes to GitHub alone", async () => {
  const sent = [];
  const { fetch } = standIn();
  await planFor(
    "4.13.0",
    {},
    {
      token: "secret",
      fetch: (url, options) => {
        sent.push([url, options?.headers?.Authorization]);
        return fetch(url);
      },
    },
  );
  for (const [url, authorization] of sent) {
    assert.equal(
      authorization,
      url.startsWith("https://github.test") ? "Bearer secret" : undefined,
      url,
    );
  }
});

test("the changelog's headings are Unreleased, then each release, the latest first", () => {
  const sections = sectionsOf(read(FILES.changelog));
  assert.equal(sections[0].heading, "## Unreleased");
  const releases = sections.slice(1);
  for (const { heading, version } of releases) {
    assert.ok(
      version,
      `"${heading}" is neither "## Unreleased" nor "## [x.y.z] - YYYY-MM-DD"`,
    );
  }
  releases.slice(1).forEach(({ version }, index) => {
    assert.equal(
      compareVersions(releases[index].version, version),
      1,
      `${releases[index].version} comes before ${version}`,
    );
  });
});

test("the package's version is the changelog's latest release, and the lockfile's", () => {
  const { version } = JSON.parse(read(FILES.manifest));
  const changelog = read(FILES.changelog);
  assert.equal(
    sectionsOf(changelog).find((section) => section.version)?.version,
    version,
    "`npm run version:packages` sets a version and dates the changelog together",
  );
  assert.ok(notesFor(changelog, version));
  assert.equal(
    JSON.parse(read(FILES.lock)).packages["packages/clover"].version,
    version,
  );
  // What a release would write to both files is what they hold.
  assert.equal(
    setManifestVersion(read(FILES.manifest), version),
    read(FILES.manifest),
  );
  assert.equal(setLockVersion(read(FILES.lock), version), read(FILES.lock));
});

test("the workflow reads the plan by the names it is given, and packs the tarball it publishes", () => {
  const file = resolve(repository, ".github/workflows/release.yml");
  assert.ok(existsSync(file), "npm's trusted publisher names release.yml");
  const workflow = read(file);
  const names = Object.keys(
    outputsOf({
      version: "4.13.0",
      tag: "",
      title: "",
      distTag: "",
      commit: null,
    }),
  );
  const named = [...workflow.matchAll(/steps\.plan\.outputs\.([a-z_]+)/g)].map(
    ([, name]) => name,
  );
  assert.ok(named.length > 0);
  for (const name of named)
    assert.ok(names.includes(name), `the plan gives no "${name}"`);
  for (const name of names)
    assert.ok(named.includes(name), `the workflow never reads "${name}"`);
  // npm names a scoped package's tarball by its scope and name: nulib-clover-4.13.0.tgz.
  const tarball = `${PACKAGE.slice(1).replace("/", "-")}-$VERSION.tgz`;
  assert.ok(workflow.includes(tarball), `the workflow publishes ${tarball}`);
  assert.ok(workflow.includes(`npm pack -w ${PACKAGE} `));
  assert.match(
    read(resolve(repository, ".github/CONTRIBUTING.md")),
    /release\.yml/,
  );
});

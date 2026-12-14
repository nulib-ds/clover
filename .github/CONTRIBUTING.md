# Contributing to Clover

## Questions

If you have questions about Clover, be sure to check out the docs where we have several examples and detailed API references that may help you solve your problem.

## How to contribute

There are many ways to contribute to the project. Code is just one possible means of contribution.

- **Feedback.** Tell us what we're doing well or where we can improve.
- **Support.** Please reach out to `@mat` in the [IIIF Slack workspace](https://iiif.slack.com) or submit a new issue in [open issues](https://github.com/nulib-ds/clover/issues).
- **Write.** If you come up with an interesting example, write about it. Post it to your blog and share it with us. We'd love to see what folks in the community build with Clover!
- **Report.** Create issues with bug reports so we can make Clover even better.

## Working on your first Pull Request?

There are a lot of great resources on creating a good pull request. We've included a few below, but don't be shy—we appreciate all contriibutions and are happy to help those who are willing to help us!

- [How to Contribute to a Project on GitHub](https://egghead.io/courses/how-to-contribute-to-an-open-source-project-on-github)

## Preparing a Pull Request

[Pull Requests](https://docs.github.com/en/free-pro-team@latest/github/collaborating-with-issues-and-pull-requests/creating-a-pull-request) are always welcome, but before working on a large change, it is best to open an issue first to discuss it with maintainers.

A good PR is small, focuses on a single feature or improvement, and clearly communicates the problem it solves. Try not to include more than one issue in a single PR. It's much easier for us to review multiple small pull requests than one that is large and unwieldy.

1. [Fork the repository](https://docs.github.com/en/free-pro-team@latest/github/getting-started-with-github/fork-a-repo).

2. Clone the fork to your local machine and add upstream remote:

```sh
git clone https://github.com/<your username>/clover.git
cd clover
git remote add upstream https://github.com/nulib-ds/clover.git
```

1. Synchronize your local `main` branch with the upstream remote:

```sh
git checkout main
git pull upstream main
```

1. Make sure your Node version is 20.10 or later (`engines` in [package.json](../package.json)).

```
node -v
```

1. Install dependencies:

```sh
npm install
```

1. Create a new branch related to your PR:

```sh
git checkout -b my-bug-fix
```

6. Make changes, then commit and push to your forked repository:

```sh
git push -u origin HEAD
```

7. Go to [the repository](https://github.com/nulib-ds/clover) and [make a Pull Request](https://docs.github.com/en/free-pro-team@latest/github/collaborating-with-issues-and-pull-requests/creating-a-pull-request).

8. We will review your Pull Request and either merge it, request changes to it, or close it with an explanation.

## Working locally

The repository is an npm workspace: the package, `@nulib/clover`, is in `packages/clover`, and its documentation site is at the root. Clover for MCP servers, `@nulib/clover/mcp`, is part of the package, its source in `packages/clover/mcp`, built over the package's own build.

### Development

```bash
# install dependencies
npm install

# start Nextra-based docs and see examples in the browser
npm run dev
```

Make your changes and check that they resolve the problem with an example in the docs. We also suggest adding tests to support your change, and then run `npm run test` to make sure nothing is broken.

Lastly, run `npm run build` to ensure that the build runs successfully before submitting the pull request. It builds both packages, `@nulib/clover` first.

## Releasing

A release is a version of `@nulib/clover` on `main` that npm does not have yet. A maintainer sets the version, and the Release workflow does the rest.

1. On a branch from `main`, set the version:

   ```bash
   npm run version:packages
   ```

   It sets the version in `packages/clover/package.json` and `package-lock.json`, and dates the changelog: what was under "Unreleased" goes under the version and today's date. The version is a patch unless you say otherwise (4.12.7 to 4.12.8): add `-- --minor` for new features (4.13.0), `-- --major` for breaking changes (5.0.0), or name a version, `-- 5.0.0-beta.1` for a prerelease. With `--dry-run` it says what it would do and writes nothing.

2. Commit the three files as `Release 4.13.0` and merge to `main`.

3. Once the Tests workflow passes on `main`, the Release workflow (`.github/workflows/release.yml`) builds and checks the package, publishes it to npm, tags the commit `@nulib/clover@4.13.0` and makes the GitHub release "Clover 4.13.0", whose words are that version's section of the changelog. A prerelease goes out under its own npm tag (`beta` for `5.0.0-beta.1`) and is a prerelease on GitHub too.

4. Then the Deploy MCP workflow (`.github/workflows/deploy-mcp.yml`) puts the release on Clover's MCP service, `https://clover.iiif.library.northwestern.edu/mcp`, once npm has it, and makes it live only once it answers. A prerelease stays off the service. How the service is set up, turned off and rolled back is in `terraform/README.md`, "Clover's MCP service".

On every other push the workflow finds nothing to release. It stops, publishing nothing, if the version has no section in the changelog or is behind npm's `latest`. The Deploy MCP workflow then checks that the service answers as the release it has.

### Publishing to npm

The workflow publishes with npm's trusted publishing: npm accepts the workflow's GitHub identity in place of a token, and records where the version was built (its provenance). No npm token is kept in the repository's secrets.

- On npmjs.com, the package's settings name the workflow under **Trusted Publisher**: GitHub Actions, organization `nulib-ds`, repository `clover`, workflow filename `release.yml`, no environment. Under **Allowed actions**, tick **Allow npm publish**, as a trusted publisher may otherwise only `npm stage publish`, and leave **Allow npm dist-tag** unticked. The fields are case-sensitive, and npm checks them only when a publish uses them.
- A new trusted publisher expires unless a publish uses it within 2 days, so add it just before a release.
- Once a trusted publish has worked, set the package's **Publishing access** to "Require two-factor authentication and disallow tokens".

### If a run fails

- Before it publishes (the build, a budget, npm refusing the publish), nothing has gone out. Fix what the run names, then run it again from the Actions tab, or push the fix to `main`. Where npm refuses the publish, the run's "Say why npm refused" step quotes npm's log: a trusted publisher whose fields do not match is the usual cause, and one cannot be edited, so delete it on npmjs.com and add it again.
- After it publishes, the next run finishes the release: it finds the version on npm, reads the commit it was built from in npm's provenance, and adds the tag and the GitHub release that are missing.
- Don't publish a release from your own machine. A version published by hand has no provenance, so the workflow cannot tell which commit to tag and leaves the tag and the GitHub release to you:

  ```bash
  git tag --annotate "@nulib/clover@4.13.0" --message "@nulib/clover 4.13.0" <commit>
  git push origin "refs/tags/@nulib/clover@4.13.0"
  node packages/clover/build/release.mjs notes 4.13.0 > notes.md
  gh release create "@nulib/clover@4.13.0" --repo nulib-ds/clover --title "Clover 4.13.0" --notes-file notes.md --verify-tag --latest
  ```

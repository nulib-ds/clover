import { defineConfig, devices } from "@playwright/test";

/**
 * `@nulib/clover/mcp` end to end: the viewer app as the build makes it, one HTML file,
 * framed and spoken to as a host that shows MCP Apps does (`e2e/serve.mjs`), on Chromium,
 * WebKit and Firefox: `npm run e2e:mcp -w @nulib/clover`, which builds it first, over the
 * package's own build (`npm run build -w @nulib/clover`); and again with the same server
 * as the service on AWS Lambda, `npm run e2e:mcp:hosted -w @nulib/clover`.
 * Every IIIF resource and image is served from disk by routing, with Clover's own
 * fixtures (`packages/clover/e2e/specs/fixtures.ts`), so nothing reaches the network,
 * but `specs/live.spec.ts`, which runs only when asked (`LIVE=1`). Playback stays muted.
 */
export default defineConfig({
  testDir: "specs",
  fullyParallel: true,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  use: { baseURL: "http://localhost:4330", trace: "retain-on-failure" },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        launchOptions: { args: ["--mute-audio"] },
      },
    },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
    {
      name: "firefox",
      use: {
        ...devices["Desktop Firefox"],
        launchOptions: { firefoxUserPrefs: { "media.volume_scale": "0.0" } },
      },
    },
  ],
  webServer: {
    command: "node e2e/serve.mjs",
    cwd: "..",
    url: "http://localhost:4330",
    // A host already running may be a client of the other server: one for the service
    // on AWS Lambda (`MCP_SERVER=hosted`) is always its own.
    reuseExistingServer: !process.env.CI && !process.env.MCP_SERVER,
    timeout: 60_000,
  },
});

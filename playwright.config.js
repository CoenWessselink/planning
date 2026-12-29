import { defineConfig } from "@playwright/test";
const systemChromium = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined;

const testPort = Number(process.env.PLAYWRIGHT_LOCAL_PORT || 8788);
if (!Number.isInteger(testPort) || testPort < 1024 || testPort > 65535) {
  throw new Error("PLAYWRIGHT_LOCAL_PORT must be a non-privileged TCP port");
}
const baseURL = `http://127.0.0.1:${testPort}`;
const testProfile = testPort === 8788 ? 'e2e' : `e2e-${testPort}`;
const prebuilt = process.env.PLAYWRIGHT_PREBUILT === "true";
// Keep older request fixtures and the browser on the same isolated local server.
process.env.CWS_TEST_BASE_URL = baseURL;

export default defineConfig({
  testDir: "./tests/release/e2e",
  // These cases need the complete public website build and its own server.
  // npm run verify runs them through the dedicated website configuration.
  testIgnore: ["**/website-example-project.spec.mjs", "**/website-customer-proof.spec.mjs"],
  timeout: 60_000,
  expect: { timeout: 12_000 },
  fullyParallel: false,
  retries: 0,
  forbidOnly: !!process.env.CI,
  workers: 1,
  reporter: [["list"], ...(process.env.CI ? [["./tests/release/helpers/required-results.mjs"]] : []), ["html", { outputFolder: `playwright-report/${testProfile}`, open: "never" }]],
  outputDir: `playwright-artifacts/${testProfile}`,
  webServer: {
    command: `node scripts/local-pages-server.mjs --profile=${testProfile} --port=${testPort} --reset${prebuilt ? "" : " --build"}`,
    url: baseURL + "/api/health",
    reuseExistingServer: false,
    timeout: 90_000,
    stdout: "pipe",
    stderr: "pipe"
  },
  use: {
    baseURL,
    browserName: "chromium",
    extraHTTPHeaders: { "X-CWS-Local-User-Email": "local-admin@cws.test" },
    ...(systemChromium ? { launchOptions: { executablePath: systemChromium } } : {}),
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off"
  }
});

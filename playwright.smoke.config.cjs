const { defineConfig } = require("@playwright/test");

// Ignore shell URLs so a check can never reuse a developer's live Console.
const url = "http://127.0.0.1:4391";
process.env.CONSOLE_TEST_BASE_URL = url;
process.env.CONSOLE_BROWSER_SMOKE = "1";
const desktop = { width: 2560, height: 1440 };

module.exports = defineConfig({
  testDir: "tests/browser",
  testMatch: /\/(model-operations-inspection|primary-console-maintenance|proposal-usability|remaining-register-navigation|repository-development-coherence|repository-inspection)\.spec\.mjs$/,
  grep: /@smoke\b/,
  forbidOnly: true,
  workers: 1,
  retries: 0,
  reporter: "list",
  expect: { timeout: 6000 },
  use: { browserName: "chromium", viewport: desktop, screen: desktop, deviceScaleFactor: 1, actionTimeout: 8000 },
  webServer: {
    command: "node scripts/start-browser-check.mjs",
    url,
    reuseExistingServer: false,
    env: { NEXT_TELEMETRY_DISABLED: "1" },
  },
});

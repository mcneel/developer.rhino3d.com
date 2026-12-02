// Playwright settings. The specs open their own browser contexts (see lib/stabilize.js newContext),
// one for "before" and one for "after", so only browser choice and run settings are here.
const fs = require('fs');
const path = require('path');
const { defineConfig, devices } = require('@playwright/test');

const plan = JSON.parse(fs.readFileSync(process.env.SITE_TESTS_PLAN, 'utf8'));

const BROWSERS = {
  chromium: devices['Desktop Chrome'],
  firefox: devices['Desktop Firefox'],
  webkit: devices['Desktop Safari'],
};

module.exports = defineConfig({
  testDir: path.join(__dirname, 'specs'),
  outputDir: path.join(plan.workDir, 'results'),
  timeout: 300000, // a test loads both versions up to 3 times
  fullyParallel: true,
  retries: 0, // visual.spec retries itself, with fresh loads of both versions
  workers: plan.workers || undefined,
  reporter: [['line'], ['html', { outputFolder: plan.htmlReportDir, open: 'never' }], ['json', { outputFile: plan.jsonReport }]],
  projects: plan.browsers.map((name) => ({
    name,
    use: { browserName: BROWSERS[name].defaultBrowserType },
  })),
});

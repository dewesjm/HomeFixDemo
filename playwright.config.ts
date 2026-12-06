/* Browser end-to-end tests (e2e/), separate from the Karma rules suite in src/.
   Each test gets a fresh browser context, so localStorage starts empty and the app loads its seed data.
   The dev server is started on its own port for the run; run with `npm run e2e`. */
import { defineConfig, devices } from '@playwright/test';

const PORT = 4321;

export default defineConfig({
  testDir: 'e2e',
  /* tests run at once, each in its own browser context against the one dev server; locally half the CPU cores,
     on the CI runner two */
  fullyParallel: true,
  workers: process.env['CI'] ? 2 : undefined,
  forbidOnly: !!process.env['CI'],
  retries: 0,
  /* tests running at once slow each other down about threefold: a joint flow of about 20s alone takes up to 60s
     here; the longest journeys call test.slow() for three times this limit */
  timeout: 90_000,
  reporter: process.env['CI'] ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    timezoneId: 'UTC',
    locale: 'en-US',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `npx ng serve --port ${PORT} --configuration development`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env['CI'],
    timeout: 180_000,
  },
});

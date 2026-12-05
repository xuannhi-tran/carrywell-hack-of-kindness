import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `pnpm exec next dev --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    // Process env wins over .env.local in Next.js; the DB is the local dev database.
    // E2E always uses the local Docker database, never the hosted one in .env.local.
    env: {
      DEMO_PASSCODE: "e2e-passcode",
      DATABASE_URL: "postgres://postgres:postgres@localhost:54329/carrywell",
      DATABASE_URL_DIRECT: "postgres://postgres:postgres@localhost:54329/carrywell",
    },
  },
});

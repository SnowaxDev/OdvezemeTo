import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT || 4321);
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  fullyParallel: true,
  workers: process.env.CI ? 2 : 3,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: { baseURL: `http://localhost:${PORT}`, trace: "off" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } }],
  webServer: {
    // build musí proběhnout předem (npm run build); preview servíruje dist včetně 404
    command: `node tests/serve-static.mjs ${PORT}`, // statický build (adapter vercel nemá preview)
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});

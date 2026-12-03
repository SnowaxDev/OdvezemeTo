import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT || 4321);
export const API_PORT = Number(process.env.E2E_API_PORT || 4322);
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  fullyParallel: true,
  workers: process.env.CI ? 2 : 3,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: { baseURL: `http://localhost:${PORT}`, trace: "off" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } }],
  webServer: [
    {
      // statický build (npm run build předem); adapter vercel nemá `astro preview`
      command: `node tests/serve-static.mjs ${PORT}`,
      url: `http://localhost:${PORT}/`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      // API formuláře v mock režimu (paměťová DB, úložiště a maily) pro form.spec.ts
      command: `npx astro dev --port ${API_PORT} --ignore-lock`,
      url: `http://localhost:${API_PORT}/kontakt/`,
      env: { MOCK_SERVICES: "1", MOCK_RATE_LIMIT_SCALE: "10" }, // vyšší limity jen v mock režimu (form + admin testy sdílejí server)
      reuseExistingServer: false, // čerstvá paměťová DB = čistý rate limit
      timeout: 120_000,
    },
  ],
});

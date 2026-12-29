import { defineConfig } from "@playwright/test";
import local from "./playwright.config";

// Webbtjänsten: servern, en riktig Postgres (DATABASE_URL) och en låtsas-Claude.
// Kör npm run build:cloud och npm run build:server först.
const database = process.env.DATABASE_URL;
if (!database) throw new Error("Sätt DATABASE_URL till en Postgres för test.");

export default defineConfig({
  testDir: "e2e-cloud",
  timeout: 30_000,
  workers: 1, // alla är samma testanvändare
  use: { ...local.use, baseURL: "http://localhost:5196" },
  webServer: [
    { command: "npx tsx e2e-cloud/fakeClaude.ts", url: "http://localhost:5195", reuseExistingServer: false },
    {
      command: "node dist-server/index.mjs",
      url: "http://localhost:5196/api/health?ready=1",
      reuseExistingServer: false,
      env: { PORT: "5196", DATABASE_URL: database, ANTHROPIC_API_KEY: "test", ANTHROPIC_BASE_URL: "http://localhost:5195" },
    },
  ],
});

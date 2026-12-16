import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";

// Använd en redan installerad Chromium om miljön har en (sätt annars PW_CHROMIUM
// eller kör `npx playwright install chromium`).
const preinstalled = "/opt/pw-browsers/chromium";
const executablePath = process.env.PW_CHROMIUM ?? (existsSync(preinstalled) ? preinstalled : undefined);

export default defineConfig({
  projects: [
    { name: "webbapp", testDir: "e2e", use: { baseURL: "http://localhost:5199" } },
    { name: "artefakt", testDir: "claude-artefact/e2e", use: { baseURL: "http://localhost:5198" } },
    { name: "utan-google", testDir: "e2e-utan-google", use: { baseURL: "http://localhost:5197" } },
    { name: "offline", testDir: "e2e-offline" },
  ],
  timeout: 30_000,
  use: {
    viewport: { width: 1000, height: 900 },
    trace: "off",
    // Falsk kamera, så att kameradialogen kan testas utan riktig hårdvara.
    permissions: ["camera"],
    launchOptions: {
      executablePath,
      args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
    },
  },
  webServer: [
    { command: "npx vite --port 5199 --strictPort", url: "http://localhost:5199", reuseExistingServer: true },
    {
      command: "npx vite --config claude-artefact/vite.config.ts --port 5198 --strictPort",
      url: "http://localhost:5198",
      reuseExistingServer: true,
    },
    {
      command: "npx vite --config vite.utan-google.config.ts --port 5197 --strictPort",
      url: "http://localhost:5197",
      reuseExistingServer: true,
    },
  ],
});

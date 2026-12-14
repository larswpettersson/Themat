import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";

// Använd en redan installerad Chromium om miljön har en (sätt annars PW_CHROMIUM
// eller kör `npx playwright install chromium`).
const preinstalled = "/opt/pw-browsers/chromium";
const executablePath = process.env.PW_CHROMIUM ?? (existsSync(preinstalled) ? preinstalled : undefined);

export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  use: {
    baseURL: "http://localhost:5199",
    viewport: { width: 1000, height: 900 },
    trace: "off",
    // Falsk kamera, så att kameradialogen kan testas utan riktig hårdvara.
    permissions: ["camera"],
    launchOptions: {
      executablePath,
      args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
    },
  },
  webServer: {
    command: "npx vite --port 5199 --strictPort",
    url: "http://localhost:5199",
    reuseExistingServer: true,
  },
});

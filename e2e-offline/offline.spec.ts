import { expect, test } from "@playwright/test";
import { checkCalmToolbar, checkHelpCoversAll, checkNoAi, menuItem, moreItems } from "../e2e/helpers.ts";
import { execSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// Offlineversionen: Themat.html öppnas direkt från disken, utan nätverk.

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const file = path.join(repo, "dist/utan-google/Themat.html");

test.beforeAll(() => {
  if (!existsSync(file)) execSync("npx vite build --config vite.offline.config.ts", { cwd: repo, stdio: "ignore" });
});

test("O-OFFLINE-01: filen fungerar från disken utan nätverk och sparar blocken", async ({ page, context }) => {
  const requests: string[] = [];
  await context.route(/^https?:/, (route) => {
    requests.push(route.request().url());
    return route.abort();
  });
  await context.setOffline(true);
  await page.goto(pathToFileURL(file).href);
  const svg = page.getByTestId("page").first();
  await expect(svg).toBeVisible();
  expect(await moreItems(page)).not.toContain("Från Drive");

  // Handskriftstypsnittet finns i filen.
  expect(await page.evaluate(async () => (await document.fonts.load("20px Caveat")).length)).toBeGreaterThan(0);

  let box = await svg.boundingBox();
  await expect.poll(async () => (box = await svg.boundingBox()) !== null).toBe(true);
  await page.mouse.move(box!.x + 100, box!.y + 120);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(box!.x + 100 + i * 25, box!.y + 120 + i * 2);
  await page.mouse.up();
  const strokes = page.locator('path[data-author="student"]');
  await expect(strokes).toHaveCount(1);
  await page.waitForTimeout(1500);
  await page.reload();
  await expect(strokes).toHaveCount(1);
  // I den nedladdade filen finns ingen nedladdningslänk.
  await menuItem(page, "Inställningar");
  await expect(page.getByRole("dialog", { name: "Inställningar" })).toBeVisible();
  await expect(page.getByRole("link", { name: "ladda ner Themat.html" })).toHaveCount(0);
  expect(requests).toEqual([]);
});

test("K-TOOLBAR-01 / K-HELP-01: lugn verktygsrad på en rad, och Hjälp förklarar alla knappar", async ({ page }) => {
  await page.goto(pathToFileURL(file).href);
  await expect(page.getByTestId("page").first()).toBeVisible();
  await checkCalmToolbar(page);
  await checkHelpCoversAll(page);
  await checkNoAi(page); // K-SET-03: ingen nyckel
});

test("A-HAND-01: Infoga text finns inte, eleven skriver själv", async ({ page }) => {
  await page.goto(pathToFileURL(file).href);
  await expect(page.getByTestId("page").first()).toBeVisible();
  await menuItem(page, "Redigera explanogram");
  const player = page.getByRole("region", { name: "Spela upp" });
  await expect(player.getByRole("button", { name: "Berätta" })).toBeVisible();
  await expect(player.getByRole("button", { name: "Infoga text" })).toHaveCount(0);
});

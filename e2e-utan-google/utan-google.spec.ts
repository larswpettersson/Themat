import { expect, test, type Page } from "@playwright/test";
import { checkCalmToolbar, checkHelpCoversAll, menuItem, moreItems } from "../e2e/helpers.ts";

// Webbappen utan Google: inga Google-knappar eller -inställningar, och blocken
// sparas i en egen databas i webbläsaren.

async function draw(page: Page) {
  const box = (await page.getByTestId("page").first().boundingBox())!;
  await page.mouse.move(box.x + 100, box.y + 120);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(box.x + 100 + i * 25, box.y + 120 + i * 2);
  await page.mouse.up();
}

test.beforeEach(async ({ page }) => {
  // Ett klient-ID från webbappen (samma webbadress) får inte ta fram Google-funktionerna.
  await page.addInitScript(() =>
    localStorage.setItem("themat.settings", JSON.stringify({ googleClientId: "123.apps.googleusercontent.com" })),
  );
  await page.goto("/");
  await expect(page.getByTestId("page")).toHaveCount(1);
});

test("U-UI-01: inga Google-funktioner", async ({ page }) => {
  expect(await moreItems(page)).not.toContain("Från Drive");

  await menuItem(page, "Spara");
  const save = page.getByRole("dialog", { name: "Spara" });
  await expect(save.getByRole("button", { name: "Spara som fil" })).toBeVisible();
  await expect(save.getByRole("button", { name: /Google/ })).toHaveCount(0);
  await expect(save).not.toContainText("Google");
  await save.getByRole("button", { name: "Avbryt" }).click();

  await menuItem(page, "Inställningar");
  const settings = page.getByRole("dialog", { name: "Inställningar" });
  await expect(settings.getByText("Claude API-nyckel")).toBeVisible();
  await expect(settings).not.toContainText("Google");
  await expect(settings.getByRole("link", { name: "ladda ner Themat.html" })).toHaveAttribute("href", "./Themat.html");
});

test("U-STORE-01: blocket sparas i webbläsaren, i en egen databas", async ({ page }) => {
  await draw(page);
  const strokes = page.locator('path[data-author="student"]');
  await expect(strokes).toHaveCount(1);
  await expect
    .poll(() => page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name)), { timeout: 10_000 })
    .toContain("themat-utan-google");
  await page.waitForTimeout(1500); // låt sparningen bli klar
  await page.reload();
  await expect(strokes).toHaveCount(1);
  // Webbappens vanliga databas används inte.
  const names = await page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name));
  expect(names).not.toContain("keyval-store");
});

test("K-TOOLBAR-01 / K-HELP-01: lugn verktygsrad på en rad, och Hjälp förklarar alla knappar", async ({ page }) => {
  await checkCalmToolbar(page);
  await checkHelpCoversAll(page);
});

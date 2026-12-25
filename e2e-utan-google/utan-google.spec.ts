import { expect, test, type Page } from "@playwright/test";
import { checkCalmToolbar, checkHelpCoversAll, fakeSpeech, menuItem, moreItems, spoken } from "../e2e/helpers.ts";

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

test("U-UI-02: ingen röstfråga (ljudet skulle gå till Google eller Apple)", async ({ page }) => {
  await draw(page);
  await page.getByRole("button", { name: "Lasso", exact: true }).click();
  const box = (await page.getByTestId("page").first().boundingBox())!;
  const k = box.width / 794;
  const loop: [number, number][] = [[60, 80], [400, 80], [400, 220], [60, 220], [60, 82]];
  await page.mouse.move(box.x + loop[0][0] * k, box.y + loop[0][1] * k);
  await page.mouse.down();
  for (const [x, y] of loop.slice(1)) await page.mouse.move(box.x + x * k, box.y + y * k, { steps: 5 });
  await page.mouse.up();
  const bar = page.getByTestId("selection-bar");
  await expect(bar.getByRole("button", { name: "Skriv en fråga" })).toBeVisible();
  await expect(bar.getByRole("button", { name: "Säg en fråga" })).toHaveCount(0);
});

test("U-UI-03: tips läses bara upp med en röst som finns på enheten", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("themat.settings", JSON.stringify({ apiKey: "sk-ant-test", readAloud: true })));
  await page.reload();
  await page.route("https://api.anthropic.com/**", (route) =>
    route.fulfill({
      json: {
        id: "msg_test",
        type: "message",
        role: "assistant",
        model: "test",
        content: [
          {
            type: "text",
            text: JSON.stringify({
              seen: "x",
              notes: [{ text: "Vad händer om du testar x = 2?", target: { x: 100, y: 110, w: 200, h: 30 }, markup: "none" }],
            }),
          },
        ],
        stop_reason: "end_turn",
        stop_sequence: null,
        usage: { input_tokens: 10, output_tokens: 10 },
      },
    }),
  );
  await draw(page);

  // Bara en nätverksröst (som "Google svenska"): ingen uppläsning och ingen knapp.
  await fakeSpeech(page, [{ lang: "sv-SE", localService: false }]);
  await page.getByRole("button", { name: "Fråga handledaren" }).click();
  await expect(page.getByTestId("hint")).toHaveCount(1);
  await expect(page.getByTestId("hint-bubble")).toBeVisible();
  await expect(page.getByTestId("hint-speak")).toHaveCount(0);
  expect(await spoken(page)).toEqual([]);

  // En svensk röst på enheten: då läses tipset upp.
  await fakeSpeech(page, [
    { lang: "sv-SE", localService: false },
    { lang: "sv-SE", localService: true },
  ]);
  await page.getByRole("button", { name: "Fråga handledaren" }).click();
  await expect(page.getByTestId("hint")).toHaveCount(2);
  await expect.poll(() => spoken(page)).toEqual(["Vad händer om du testar x = 2?"]);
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

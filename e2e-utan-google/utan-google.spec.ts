import { expect, test, type Page } from "@playwright/test";
import { checkCalmToolbar, checkHelpCoversAll, checkNoAi, fakeSpeech, menuItem, moreItems, spoken } from "../e2e/helpers.ts";
import { listen, soundBlock, spySound } from "../e2e/soundBlock.ts";

// Webbappen utan Google: inga Google-knappar eller -inställningar, och blocken
// sparas i en egen databas i webbläsaren.

async function draw(page: Page, dy = 0) {
  // Sidan kan ritas om just efter starten: vänta tills den har en plats.
  let box = { x: 0, y: 0 };
  await expect.poll(async () => !!(box = (await page.getByTestId("page").first().boundingBox())!)).toBe(true);
  await page.mouse.move(box.x + 100, box.y + 120 + dy);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(box.x + 100 + i * 25, box.y + 120 + dy + i * 2);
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
  // Utan nyckel är AI av (K-SET-03).
  await expect(page.getByRole("button", { name: "Fråga handledaren" })).toHaveCount(0);
  await expect(settings.getByText("Claude API-nyckel")).toHaveCount(0);
  await settings.getByRole("switch", { name: "Använd AI" }).click();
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
  await expect(bar.getByRole("button", { name: "Skriv en beskrivning" })).toBeVisible();
  await expect(bar.getByRole("button", { name: /^Säg/ })).toHaveCount(0);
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
  await expect.poll(() => spoken(page)).toEqual(["Vad händer om du testar x är lika med 2?"]);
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
  await checkNoAi(page); // ingen nyckel
});

test("K-EXPL-08: ingen mikrofon, men beskrivningen går att skriva del för del", async ({ page }) => {
  await page.addInitScript(() => {
    Object.assign(window, { SpeechRecognition: class { start() { throw new Error("mikrofonen får inte användas"); } } });
  });
  await page.reload();
  await expect(page.getByTestId("page")).toHaveCount(1);
  await draw(page);
  await draw(page, 250);
  await page.getByRole("button", { name: "Spela upp" }).click();
  const player = page.getByRole("region", { name: "Spela upp" });
  await player.getByRole("button", { name: "Berätta" }).click();
  const box = page.getByTestId("recorder");
  const field = box.getByRole("textbox", { name: "Beskrivning" });
  await expect(box.getByRole("button", { name: "Tala in" })).toHaveCount(0);
  await field.fill("Det här är linjen. Den lutar nedåt.");
  // Andra delen: fältet töms men behåller markören.
  await box.getByRole("button", { name: "Nästa" }).click();
  await expect(field).toHaveValue("");
  await expect(field).toBeFocused();
  await field.fill("Här är nästa linje.");
  await player.getByRole("button", { name: "Klar med berättandet" }).click();
  const panel = page.getByRole("complementary", { name: "Ordningen" });
  const phrases = panel.getByRole("textbox", { name: "Beskrivning" });
  await expect(phrases).toHaveCount(2);
  await expect(phrases.nth(0)).toHaveValue("Det här är linjen.");
  await panel.getByRole("button", { name: "Steg 2" }).click();
  await expect(phrases).toHaveValue("Här är nästa linje.");
  await panel.getByRole("button", { name: "Steg 1" }).click();
  // Frågerutan i ordningen heter något annat; undertexten syns i uppspelningen.
  await player.getByRole("button", { name: "Spela", exact: true }).click();
  await expect(page.getByTestId("explain-subtitle")).toHaveText("Det här är linjen.");
});

test("K-EXPL-08: på pekskärm visas att tangentbordets mikrofon ska användas", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.getByTestId("page")).toHaveCount(1);
  // En del högst upp och en långt ned på sidan.
  await expect(page.getByTestId("page")).toBeVisible();
  const box = (await page.getByTestId("page").boundingBox())!;
  for (const y of [30, 480]) {
    await page.mouse.move(box.x + 40, box.y + y);
    await page.mouse.down();
    await page.mouse.move(box.x + 140, box.y + y + 5, { steps: 5 });
    await page.mouse.up();
  }
  // På telefonen ligger Spela upp överst under Mer.
  await menuItem(page, "Spela upp");
  await page.getByRole("button", { name: "Berätta" }).click();
  await expect(page.getByTestId("recorder")).toContainText("på tangentbordet och berätta");
  // Rutan täcker aldrig det gula, och det ligger ovanför tangentbordet.
  const visible = async () => {
    const about = (await page.getByTestId("explain-about").boundingBox())!;
    const card = (await page.getByTestId("recorder").boundingBox())!;
    return about.y >= card.y + card.height && about.y + about.height <= 844 * 0.62;
  };
  await expect.poll(visible).toBe(true);
  await page.getByRole("button", { name: "Nästa" }).click();
  await expect(page.getByTestId("recorder")).toContainText("Del 2 av 2");
  await expect.poll(visible).toBe(true);
  // Alla knappar i raden får plats på telefonen.
  const close = (await page.getByRole("button", { name: "Stäng uppspelningen" }).boundingBox())!;
  expect(close.x + close.width).toBeLessThanOrEqual(390);
  await context.close();
});

test("A-HAND-01: Infoga text finns inte, eleven skriver själv", async ({ page }) => {
  await menuItem(page, "Redigera explanogram");
  const player = page.getByRole("region", { name: "Spela upp" });
  await expect(player.getByRole("button", { name: "Berätta" })).toBeVisible();
  await expect(player.getByRole("button", { name: "Infoga text" })).toHaveCount(0);
});

test("U-LJUD-01: sparat ljud i en fil spelas utan att något hämtas från nätet", async ({ page }) => {
  const outside: string[] = [];
  page.on("request", (r) => {
    if (!r.url().startsWith("http://localhost:5197") && !/^(data|blob):/.test(r.url())) outside.push(r.url());
  });
  await spySound(page);
  await page.reload();
  await expect(page.getByTestId("page")).toHaveCount(1);
  await page.getByTestId("notebook-input").setInputFiles(soundBlock());
  await expect(page.getByLabel("Välj block").locator("option:checked")).toHaveText("Block med ljud");
  await page.waitForTimeout(500);
  await listen(page);
  expect(outside).toEqual([]);
});

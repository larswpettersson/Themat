import { expect, type Page } from "@playwright/test";

// Delade hjälpfunktioner för alla testprojekt (webbappen, artefakten, utan Google, offline).

/** Öppna Mer (⋯) och välj ett alternativ. */
export async function menuItem(page: Page, name: string) {
  await page.getByRole("button", { name: "Mer", exact: true }).click();
  await page.getByRole("menu", { name: "Mer" }).getByRole("menuitem", { name, exact: true }).click();
}

/** Namnen på alternativen under Mer. Menyn stängs igen. */
export async function moreItems(page: Page): Promise<string[]> {
  await page.getByRole("button", { name: "Mer", exact: true }).click();
  const menu = page.getByRole("menu", { name: "Mer" });
  const names = await menu.getByRole("menuitem").evaluateAll((els) => els.map((e) => e.textContent!.trim()));
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  return names;
}

/** Namnen (aria-label) på allt man kan trycka på i verktygsraden. */
export const toolbarNames = (page: Page): Promise<string[]> =>
  page
    .locator("header.toolbar")
    .locator("button:visible, select:visible")
    .evaluateAll((els) =>
      els.filter((e) => !e.closest("[role=menu]")).map((e) => e.getAttribute("aria-label") ?? "").filter(Boolean),
    );

/**
 * K-TOOLBAR-01: på en vanlig Chromebook i liggande läge (1366×768) ryms raden på
 * en rad, samma knappar syns med alla verktyg, och inget flyttas när en meny fälls ut.
 */
export async function checkCalmToolbar(page: Page) {
  await page.setViewportSize({ width: 1366, height: 768 });
  const bar = page.locator("header.toolbar");
  const height = async () => (await bar.boundingBox())!.height;
  expect(await height()).toBeLessThanOrEqual(56);

  const positions = () =>
    bar
      .locator("button:visible, select:visible")
      .evaluateAll((els) =>
        els
          .filter((e) => !e.closest("[role=menu]"))
          .map((e) => `${e.getAttribute("aria-label")?.split(":")[0]}@${Math.round(e.getBoundingClientRect().x)}`),
      );
  const before = await positions();
  for (const tool of ["Sudd", "Lasso", "Penna"]) {
    await page.getByRole("button", { name: tool, exact: true }).click();
    expect(await positions()).toEqual(before);
  }
  for (const menu of ["Färg", "Tjocklek", "Mer"]) {
    await bar.getByRole("button", { name: new RegExp(`^${menu}`) }).click();
    await expect(page.getByRole("menu", { name: menu })).toBeVisible();
    expect(await positions()).toEqual(before);
    expect(await height()).toBeLessThanOrEqual(56);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu", { name: menu })).toHaveCount(0);
  }
}

/**
 * K-TOOLBAR-03: raden är en rad på alla bredder. På iPad (från 744) ryms alla
 * knappar utan att scrolla. Smalare än så scrollar raden, och Mer syns ändå.
 */
export async function checkOneRow(page: Page, ai = true) {
  const bar = page.locator("header.toolbar");
  const functions = ["Ångra", "Gör om", "Linjal", ...(ai ? ["Fråga handledaren", "Dämpa tips"] : []), "Zoom", "Spela upp", "Hjälp"];
  for (const width of [1100, 1024, 1000, 901, 820, 768, 744, 507, 375]) {
    await page.setViewportSize({ width, height: 800 });
    expect((await bar.boundingBox())!.height, `${width}`).toBeLessThanOrEqual(56);
    // Ingenting ligger utanför skärmen: det som inte får plats är flyttat till Mer. Raden mäts om strax efter.
    await expect.poll(() => bar.evaluate((el) => el.scrollWidth - el.clientWidth), { message: `${width}` }).toBe(0);
    const more = (await bar.getByRole("button", { name: "Mer", exact: true }).boundingBox())!;
    expect(more.x + more.width, `${width}`).toBeLessThanOrEqual(width);
    const inBar = (await toolbarNames(page)).map((n) => n.split(":")[0]);
    await bar.getByRole("button", { name: "Mer", exact: true }).click();
    const menu = page.getByRole("menu", { name: "Mer" });
    const inMore = await menu.locator(".menu-overflow button").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")!));
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    for (const name of functions) expect([...inBar, ...inMore].filter((n) => n === name), `${name} ${width}`).toHaveLength(1);
    if (width >= 744) expect(inMore, `${width}`).toEqual([]);
    else if (ai || width < 507) expect(inMore.length, `${width}`).toBeGreaterThan(0);
  }
}

/** Slå av eller på Använd AI i Inställningar. */
export async function switchAi(page: Page, on: boolean) {
  await menuItem(page, "Inställningar");
  const dialog = page.getByRole("dialog", { name: "Inställningar" });
  await dialog.getByRole("switch", { name: "Använd AI" }).setChecked(on);
  await dialog.getByRole("button", { name: "Spara", exact: true }).click();
  await expect(dialog).toHaveCount(0);
}

/** K-SET-03: ingen AI-knapp i raden, och Hjälp nämner bara det som finns. */
export async function checkNoAi(page: Page) {
  await expect(page.getByRole("button", { name: /Fråga|Dämpa tips/ })).toHaveCount(0);
  await checkHelpCoversAll(page);
  await page.getByRole("button", { name: "Hjälp", exact: true }).click();
  const help = page.getByRole("dialog", { name: "Hjälp" });
  await help.getByRole("button", { name: "Alla knappar" }).click();
  await expect(help).toContainText("Lägg till beskrivning");
  await expect(help).not.toContainText(/Fråga|En AI tittar|infoga text/);
  await page.keyboard.press("Escape");
}

/** K-HELP-01: Hjälp förklarar varje knapp i raden och under Mer, och Esc stänger. */
export async function checkHelpCoversAll(page: Page) {
  const names = [...(await toolbarNames(page)), ...(await moreItems(page))].map((n) => n.split(":")[0]);
  await page.getByRole("button", { name: "Hjälp", exact: true }).click();
  const help = page.getByRole("dialog", { name: "Hjälp" });
  await expect(help).toBeVisible();
  await help.getByRole("button", { name: "Alla knappar" }).click();
  const text = await help.innerText();
  for (const n of names) expect(text, `Hjälp saknar "${n}"`).toContain(n);
  await page.keyboard.press("Escape");
  await expect(help).toHaveCount(0);
}

/**
 * Låtsas-talsyntes. Det som läses upp hamnar i window.spoken (tomma yttranden,
 * som bara låser upp talsyntesen, räknas inte). voices: röster som finns.
 */
export async function fakeSpeech(page: Page, voices: { lang: string; localService: boolean }[] = []) {
  await page.evaluate((voices) => {
    const spoken: string[] = [];
    (window as unknown as { spoken: string[] }).spoken = spoken;
    class MockUtterance {
      text: string;
      lang = "";
      voice: unknown = null;
      volume = 1;
      constructor(text: string) {
        this.text = text;
      }
    }
    Object.defineProperty(window, "SpeechSynthesisUtterance", { configurable: true, value: MockUtterance });
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: {
        cancel: () => undefined,
        speak: (u: { text: string }) => {
          if (u.text) spoken.push(u.text);
        },
        getVoices: () => voices.map((v, i) => ({ ...v, name: `röst ${i}`, default: i === 0, voiceURI: `r${i}` })),
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      },
    });
  }, voices);
}

export const spoken = (page: Page) => page.evaluate(() => (window as unknown as { spoken: string[] }).spoken);

/**
 * Låtsas-mikrofon och låtsas-röst. window.hear(text, klar) är det som sägs;
 * det som läses upp hamnar i window.said och tar 150 ms. iphone: bara tal som
 * börjar i ett tryck hörs. silent: rösten kommer aldrig igång.
 * slow: talet tar 3 sekunder.
 */
export async function fakeVoice(page: Page, kind: "normal" | "iphone" | "silent" | "slow" = "normal") {
  await page.addInitScript((kind) => {
    const w = window as unknown as Record<string, unknown>;
    let current: { finals: string[]; onresult?: (e: unknown) => void; onend?: () => void } | null = null;
    const listenTo = (r: typeof current) => (current = r);
    w.SpeechRecognition = class {
      finals: string[] = [];
      onresult?: (e: unknown) => void;
      onend?: () => void;
      start() {
        listenTo(this);
      }
      stop() {
        current = null;
        setTimeout(() => this.onend?.(), 20);
      }
    };
    w.hear = (text: string, isFinal: boolean) => {
      const r = current!;
      const all = [...r.finals.map((t) => Object.assign([{ transcript: t }], { isFinal: true })), Object.assign([{ transcript: text }], { isFinal })];
      if (isFinal) r.finals.push(text);
      r.onresult?.({ results: all });
    };
    const said: string[] = [];
    w.said = said;
    w.SpeechSynthesisUtterance = class {
      text: string;
      onstart?: () => void;
      onend?: () => void;
      constructor(text: string) {
        this.text = text;
      }
    };
    let timer = 0;
    let unlocked = false;
    let cancelled = -1000;
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: {
        speaking: false,
        cancel() {
          clearTimeout(timer);
          this.speaking = false;
          cancelled = performance.now();
        },
        speak(u: { text: string; onstart?: () => void; onend?: () => void }) {
          if (!u.text || kind === "silent") return;
          // iPhone: det första talet måste börja i ett tryck, och inget hörs direkt efter cancel().
          if (kind === "iphone") {
            if (window.event?.type === "click") unlocked = performance.now() - cancelled > 50;
            if (!unlocked || performance.now() - cancelled < 50) return;
          }
          said.push(u.text);
          this.speaking = true;
          u.onstart?.();
          timer = window.setTimeout(() => {
            this.speaking = false;
            u.onend?.();
          }, kind === "slow" ? 3000 : 150);
        },
        getVoices: () => [{ lang: "sv-SE", localService: true, default: true, name: "Alma", voiceURI: "a" }],
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      },
    });
  }, kind);
  await page.reload();
  await expect(page.getByTestId("page")).not.toHaveCount(0);
}

export const said = (page: Page) => page.evaluate(() => (window as unknown as { said: string[] }).said);
export const hear = (page: Page, text: string, isFinal = true) =>
  page.evaluate(([t, f]) => (window as unknown as { hear: (t: string, f: boolean) => void }).hear(t as string, f as boolean), [text, isFinal]);

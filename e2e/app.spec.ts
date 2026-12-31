import { readFileSync } from "node:fs";
import { yymmdd } from "../src/google/fileName.ts";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { checkCalmToolbar, checkOneRow, checkHelpCoversAll, fakeSpeech, fakeVoice, hear, said, menuItem, spoken } from "./helpers.ts";
import { deviceVoice, kore, listen, played, soundBlock, soundBlockJson, spySound, storedKeys } from "./soundBlock.ts";

/** Elementets ruta. Väntar tills sidan har ritats klart (annars null direkt efter laddning). */
async function boxOf(l: Locator) {
  let box: Awaited<ReturnType<Locator["boundingBox"]>> = null;
  await expect.poll(async () => (box = await l.boundingBox()) !== null, { timeout: 10_000 }).toBe(true);
  return box!;
}

// End-to-end-tester. Claude-API:et mockas, så inga riktiga anrop görs och
// ingen nyckel behövs. Varje test har krav-ID:n från README:n i namnet.

const TINY_PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAEAAAAAgCAIAAAAt/+nTAAAAOElEQVR4nO3PQQ0AIAwEsAP/nkFFX1sNXqq0s+qL+e8PoLwABgYGBgYGBgYGBgYGBgYGBgYGfncBqVcBP1zQYvsAAAAASUVORK5CYII=";

async function draw(page: Page, from: [number, number], to: [number, number]) {
  const svg = page.getByTestId("page").first();
  const box = (await boxOf(svg));
  const k = box.width / 794;
  await page.mouse.move(box.x + from[0] * k, box.y + from[1] * k);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) {
    const t = i / 10;
    await page.mouse.move(box.x + (from[0] + (to[0] - from[0]) * t) * k, box.y + (from[1] + (to[1] - from[1]) * t) * k);
  }
  await page.mouse.up();
}

/** Mockat svar från Messages API (strukturerad JSON i ett textblock). */
function mockReply(notes: unknown[]) {
  return {
    id: "msg_test",
    type: "message",
    role: "assistant",
    model: "claude-haiku-5-5",
    content: [{ type: "text", text: JSON.stringify({ seen: "x² + y² = 3", notes }) }],
    stop_reason: "end_turn",
    stop_sequence: null,
    usage: { input_tokens: 10, output_tokens: 10 },
  };
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("themat.settings", JSON.stringify({ apiKey: "sk-ant-test" }));
  });
  await page.goto("/");
  await expect(page.getByTestId("page")).toHaveCount(1);
});

test("K-ATTR-01: elevens penndrag får author=student", async ({ page }) => {
  await draw(page, [100, 100], [300, 140]);
  const strokes = page.locator('[data-testid="page"] path[data-author="student"]');
  await expect(strokes).toHaveCount(1);
});

test("K-EDIT-01: sudd tar bort drag, ångra tar tillbaka", async ({ page }) => {
  await draw(page, [100, 100], [300, 100]);
  await page.getByRole("button", { name: "Sudd" }).click();
  await draw(page, [200, 80], [200, 120]);
  await expect(page.locator('path[data-author="student"]')).toHaveCount(0);
  await page.getByRole("button", { name: "Ångra" }).click();
  await expect(page.locator('path[data-author="student"]')).toHaveCount(1);
});

test("K-HINT-01/03/05: handledarens tips hamnar på sidan, taggade, utan att täcka elevens skrift", async ({ page }) => {
  let request: { body: Record<string, unknown>; headers: Record<string, string> } | null = null;
  await page.route("https://api.anthropic.com/**", async (route) => {
    request = { body: route.request().postDataJSON(), headers: route.request().headers() };
    // Målet: elevens rad (sidkoordinater 100–300 × 100–140, gånger skalan ~2)
    await route.fulfill({
      json: mockReply([
        { text: "Hur kan du skriva om så att y står ensamt?", target: { x: 200, y: 190, w: 420, h: 110 }, markup: "circle" },
      ]),
    });
  });

  await draw(page, [100, 100], [300, 140]);
  await page.getByRole("button", { name: "Fråga handledaren" }).click();

  const hint = page.getByTestId("hint");
  await expect(hint).toHaveCount(1);
  await expect(hint).toHaveAttribute("data-author", "ai");
  await expect(hint).toContainText("y står ensamt");

  // Rätt modell, bild + JSON skickas, och elevskrift skiljs från AI-anteckningar.
  expect(request).not.toBeNull();
  const body = request!.body as { model: string; messages: { content: { type: string; text?: string }[] }[] };
  expect(body.model).toBe("claude-haiku-5-5"); // fast på billigaste modellen
  const parts = body.messages[0].content;
  expect(parts.some((p) => p.type === "image")).toBe(true);
  const json = parts.find((p) => p.type === "text" && p.text?.includes("student_regions"));
  expect(json).toBeTruthy();

  // Tipsets text får inte överlappa elevens drag.
  const hintText = (await boxOf(hint.locator("text")));
  const stroke = (await boxOf(page.locator('path[data-author="student"]')));
  const overlap =
    hintText.x < stroke.x + stroke.width &&
    stroke.x < hintText.x + hintText.width &&
    hintText.y < stroke.y + stroke.height &&
    stroke.y < hintText.y + hintText.height;
  expect(overlap).toBe(false);

  // Dämpa-knappen sätter opaciteten till 30 %.
  await page.getByRole("button", { name: "Dämpa tips" }).click();
  await expect(hint).toHaveAttribute("opacity", "0.3");
});

test("K-HINT-06: handledartips ritas in, visas i pratbubbla och läses upp", async ({ page }) => {
  await fakeSpeech(page);
  await page.route("https://api.anthropic.com/**", (route) =>
    route.fulfill({
      json: mockReply([
        {
          text: "Hur gör du för att flytta alla x till en sida?",
          target: { x: 200, y: 190, w: 420, h: 110 },
          markup: "circle",
        },
      ]),
    }),
  );
  await draw(page, [100, 100], [300, 140]);
  await page.getByRole("button", { name: "Fråga handledaren" }).click();

  const hint = page.getByTestId("hint");
  await expect(hint).toHaveCount(1);
  const bubble = page.getByTestId("hint-bubble");
  await expect(bubble).toBeVisible();
  await expect(hint.getByTestId("hint-markup")).toHaveAttribute("pathLength", "1");
  // Från början läses inget upp av sig självt.
  await page.waitForTimeout(200);
  expect(await spoken(page)).toEqual([]);

  // Bubblan ligger under elevens penndrag, så det som skrivs ovanpå syns.
  const order = await page.evaluate(() => {
    const all = [...document.querySelectorAll('[data-testid="hint-bubble"], path[data-author="student"]')];
    return all.map((e) => (e.getAttribute("data-testid") === "hint-bubble" ? "bubbla" : "drag"));
  });
  expect(order).toEqual(["bubbla", "drag"]);

  // Högtalarknappen ligger inuti bubblan.
  const speak = page.getByTestId("hint-speak");
  const b = (await bubble.boundingBox())!;
  const s = (await speak.boundingBox())!;
  expect(s.x).toBeGreaterThanOrEqual(b.x - 1);
  expect(s.x + s.width).toBeLessThanOrEqual(b.x + b.width + 1);
  expect(s.y).toBeGreaterThanOrEqual(b.y - 1);
  await speak.click();
  await expect.poll(() => spoken(page)).toEqual(["Hur gör du för att flytta alla x till en sida?"]);

  // Med automatisk uppläsning påslagen läses nästa tips upp direkt.
  await menuItem(page, "Inställningar");
  const settings = page.getByRole("dialog", { name: "Inställningar" });
  await settings.getByLabel("Läs upp tips automatiskt").check();
  await settings.getByRole("button", { name: "Spara" }).click();
  await page.getByRole("button", { name: "Fråga handledaren" }).click();
  await expect(page.getByTestId("hint")).toHaveCount(2);
  await expect.poll(() => spoken(page)).toHaveLength(2);
});

test("K-HINT-06: utan talsyntes finns ingen högtalarknapp, men texten står kvar i bubblan", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "speechSynthesis", { configurable: true, value: undefined });
    Object.defineProperty(window, "SpeechSynthesisUtterance", { configurable: true, value: undefined });
  });
  await page.reload();
  await page.route("https://api.anthropic.com/**", (route) =>
    route.fulfill({ json: mockReply([{ text: "Vad betyder x här?", target: { x: 100, y: 100, w: 200, h: 40 }, markup: "none" }]) }),
  );
  await draw(page, [100, 100], [300, 140]);
  await page.getByRole("button", { name: "Fråga handledaren" }).click();
  await expect(page.getByTestId("hint")).toHaveCount(1);
  await expect(page.getByTestId("hint-bubble")).toBeVisible();
  await expect(page.getByTestId("hint")).toContainText("Vad betyder x här?");
  await expect(page.getByTestId("hint-speak")).toHaveCount(0);
});

test("K-HINT-07: en pratbubbla flyttas med fingret, och en linje visar vad den beskriver", async ({ page }) => {
  await page.route("https://api.anthropic.com/**", (route) =>
    route.fulfill({ json: mockReply([{ text: "Vad betyder x här?", target: { x: 200, y: 200, w: 300, h: 60 }, markup: "underline" }]) }),
  );
  await draw(page, [100, 100], [300, 140]);
  await page.getByRole("button", { name: "Fråga handledaren" }).click();
  const bubble = page.getByTestId("hint-bubble");
  await expect(bubble).toHaveCount(1);
  await expect(page.getByTestId("hint-line")).toHaveCount(0);
  const markup = await page.getByTestId("hint-markup").getAttribute("d");
  const b = await boxOf(bubble);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", x = 0, y = 0) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
  const x = b.x + 30;
  const y = b.y + 20;
  await touch("touchStart", x, y);
  // Håller man kvar innan man drar ska snabbmenyn inte ta över.
  await page.waitForTimeout(300);
  for (let i = 1; i <= 10; i++) await touch("touchMove", x + i * 20, y + i * 30);
  await touch("touchEnd");
  await expect(page.getByRole("menu", { name: "Snabbmeny" })).toHaveCount(0);
  const after = await boxOf(bubble);
  expect(Math.abs(after.x - b.x - 200)).toBeLessThan(4);
  expect(Math.abs(after.y - b.y - 300)).toBeLessThan(4);
  await expect(page.getByTestId("hint-line")).toHaveCount(1);
  // Understrykningen ligger kvar vid det som beskrivs, och fingret ritade inget.
  expect(await page.getByTestId("hint-markup").getAttribute("d")).toBe(markup);
  await expect(page.locator('path[data-author="student"]')).toHaveCount(1);
  // Ett enda Ångra-steg.
  await page.getByRole("button", { name: "Ångra" }).click();
  expect(Math.abs((await boxOf(bubble)).y - b.y)).toBeLessThan(2);
  await expect(page.getByTestId("hint-line")).toHaveCount(0);
});

/** Lägg in en bild (64×32) som uppgift. */
async function pasteImage(page: Page) {
  await page.evaluate((b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], "uppgift.png", { type: "image/png" }));
    window.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt }));
  }, TINY_PNG);
  await page.getByRole("button", { name: "Använd hela" }).click();
  await expect(page.getByTestId("task-image")).toHaveCount(1);
}

async function fingers(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  return (type: "touchStart" | "touchMove" | "touchEnd", x = 0, y = 0) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
}

async function askHint(page: Page, markup = "underline") {
  await page.route("https://api.anthropic.com/**", (route) =>
    route.fulfill({ json: mockReply([{ text: "Vad betyder x här?", target: { x: 200, y: 200, w: 400, h: 80 }, markup }]) }),
  );
  await draw(page, [100, 100], [300, 140]);
  await page.getByRole("button", { name: "Fråga handledaren" }).click();
  await expect(page.getByTestId("hint")).toHaveCount(1);
}

test("K-HINT-08: krysset i hörnet tar bort pratbubblan i alla verktyg, och Ångra tar tillbaka den", async ({ page }) => {
  await askHint(page);
  const hint = page.getByTestId("hint");
  for (const tool of ["Penna 1", "Sudd", "Lasso"]) {
    await page.getByRole("button", { name: new RegExp(`^${tool}`) }).click();
    const c = await boxOf(page.getByTestId("hint-remove"));
    const touch = await fingers(page);
    await touch("touchStart", c.x + c.width / 2, c.y + c.height / 2);
    await touch("touchEnd");
    await expect(hint, tool).toHaveCount(0);
    await expect(page.locator('path[data-author="student"]')).toHaveCount(1);
    await page.getByRole("button", { name: "Ångra" }).click();
    await expect(hint, tool).toHaveCount(1);
  }
});

test("K-HINT-09: länken och markeringen följer med när objektet flyttas, och försvinner när det raderas", async ({ page }) => {
  await askHint(page);
  const markup = page.getByTestId("hint-markup");
  const bubble = page.getByTestId("hint-bubble");
  const b0 = await boxOf(bubble);
  const m0 = await boxOf(markup);
  await lassoAround(page, [[80, 80], [320, 80], [320, 155], [80, 155], [80, 82]]);
  const svg = await boxOf(page.getByTestId("page").first());
  const k = svg.width / 794;
  await page.mouse.move(svg.x + 200 * k, svg.y + 120 * k);
  await page.mouse.down();
  await page.mouse.move(svg.x + 260 * k, svg.y + 420 * k, { steps: 10 });
  await page.mouse.up();
  const m1 = await boxOf(markup);
  expect(Math.abs(m1.x - m0.x - 60 * k)).toBeLessThan(3);
  expect(Math.abs(m1.y - m0.y - 300 * k)).toBeLessThan(3);
  // Bubblan står kvar, och en linje går till den nya platsen.
  expect(Math.abs((await boxOf(bubble)).y - b0.y)).toBeLessThan(1);
  await expect(page.getByTestId("hint-line")).toHaveCount(1);

  await page.getByRole("button", { name: "Radera", exact: true }).click();
  await expect(page.locator('path[data-author="student"]')).toHaveCount(0);
  await expect(page.getByTestId("hint")).toContainText("Vad betyder x här?");
  await expect(markup).toHaveCount(0);
  await expect(page.getByTestId("hint-line")).toHaveCount(0);
});

test("K-TASK-04: tryck på bilden med lassot och dra i ett hörn med fingret för att skala", async ({ page }) => {
  await pasteImage(page);
  const img = page.getByTestId("task-image").locator("image");
  // Den nya bilden har handtag direkt. Med pennan är de borta, och ett tryck med lassot tar fram dem.
  await expect(page.getByTestId("image-handle-se")).toHaveCount(1);
  await page.getByRole("button", { name: /^Penna 1/ }).click();
  await expect(page.getByTestId("image-handle-se")).toHaveCount(0);
  await page.getByRole("button", { name: "Lasso", exact: true }).click();
  const a = await boxOf(img);
  await page.mouse.click(a.x + a.width / 2, a.y + a.height / 2);
  const touch = await fingers(page);
  const pull = async (corner: string, dx: number, dy: number) => {
    const h = await boxOf(page.getByTestId(`image-handle-${corner}`));
    const [x, y] = [h.x + h.width / 2, h.y + h.height / 2];
    await touch("touchStart", x, y);
    await page.waitForTimeout(250); // håller man kvar ska snabbmenyn inte komma
    for (let i = 1; i <= 8; i++) await touch("touchMove", x + (dx * i) / 8, y + (dy * i) / 8);
    await touch("touchEnd");
  };
  await pull("se", 100, 50);
  const b = await boxOf(img);
  expect(Math.abs(b.width - a.width - 100)).toBeLessThan(3);
  expect(b.width / b.height).toBeCloseTo(a.width / a.height, 1);
  expect(Math.abs(b.x - a.x)).toBeLessThan(1);
  // Övre vänstra hörnet: nedre högra står still.
  await pull("nw", 60, 30);
  const c = await boxOf(img);
  expect(Math.abs(c.width - b.width + 60)).toBeLessThan(3);
  expect(Math.abs(c.x + c.width - b.x - b.width)).toBeLessThan(1);
  // Stannar på sidan.
  await pull("se", 3000, 3000);
  const svg = await boxOf(page.getByTestId("page").first());
  const d = await boxOf(img);
  expect(d.x + d.width).toBeLessThanOrEqual(svg.x + svg.width + 1);
  await expect(page.getByRole("menu", { name: "Snabbmeny" })).toHaveCount(0);
  // Ett Ångra-steg per drag, även om bilden bara trycktes på emellan.
  const undo = page.getByRole("button", { name: "Ångra" });
  await undo.click();
  await undo.click();
  await undo.click();
  expect(Math.abs((await boxOf(img)).width - a.width)).toBeLessThan(1);
});

test("K-TASK-05: en bild i ett sparat block skalas med penna och finger, ensam eller med skriften på", async ({ page }) => {
  await pasteImage(page);
  await page.waitForTimeout(1200); // sparas
  await page.reload();
  const img = page.getByTestId("task-image").locator("image");
  const se = page.getByTestId("image-handle-se");
  const strokes = page.locator('path[data-author="student"]');
  await expect(img).toHaveCount(1);
  await expect(se).toHaveCount(0);
  const cdp = await page.context().newCDPSession(page);
  const pen = async (pts: [number, number][]) => {
    const send = (type: "mousePressed" | "mouseMoved" | "mouseReleased", [x, y]: [number, number]) =>
      cdp.send("Input.dispatchMouseEvent", {
        type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1, pointerType: "pen", force: 0.5,
      });
    await send("mousePressed", pts[0]);
    for (const p of pts.slice(1)) await send("mouseMoved", p);
    await send("mouseReleased", pts.at(-1)!);
  };
  const touch = await fingers(page);
  const drag = async (x: number, y: number, dx: number, dy: number) => {
    await touch("touchStart", x, y);
    for (let i = 1; i <= 8; i++) await touch("touchMove", x + (dx * i) / 8, y + (dy * i) / 8);
    await touch("touchEnd");
  };
  const lasso = page.getByRole("button", { name: "Lasso", exact: true });
  const a = await boxOf(img);
  // En tom del av bilden: ett tryck på ett streck väljer strecket.
  const free: [number, number] = [a.x + a.width - 10, a.y + a.height / 2];

  // Skriv på bilden med pennan. Sedan scrollar fingret, men ett kort tryck markerar bilden ändå.
  await pen([[a.x + 20, a.y + 8], [a.x + 30, a.y + 12], [a.x + 40, a.y + 20]]);
  await expect(strokes).toHaveCount(1);
  await lasso.click();
  // Direkt efter pennan räknas fingret som handen som vilar.
  await page.waitForTimeout(600);
  await touch("touchStart", ...free);
  await touch("touchEnd");
  await expect(se).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(se).toHaveCount(0);
  // Att dra med fingret över bilden markerar den inte.
  await lasso.click();
  await drag(...free, 0, 40);
  await expect(se).toHaveCount(0);

  // Pennan trycker på bilden.
  const now = await boxOf(img); // sidan kan ha scrollat
  await pen([[now.x + now.width - 10, now.y + now.height / 2]]);
  await expect(se).toHaveCount(1);
  await page.keyboard.press("Escape");

  // Pennan trycker på skriften på bilden: bara den väljs.
  await lasso.click();
  await pen([[now.x + 30, now.y + 12]]);
  await expect(page.locator("path.picked")).toHaveCount(1);
  await expect(se).toHaveCount(0);
  await page.keyboard.press("Escape");

  // Ring in skriften och tryck på bilden: båda är valda och skalas, med skriften på samma plats i bilden.
  await lasso.click();
  const b = await boxOf(img);
  const w = await boxOf(strokes);
  const [l, t, r, d] = [w.x - 4, w.y - 4, w.x + w.width + 4, w.y + w.height + 4];
  await pen([[l, t], [(l + r) / 2, t - 6], [r, t], [r, d], [l, d], [l, t + 3]]);
  await expect(page.locator("path.picked")).toHaveCount(1);
  await expect(se).toHaveCount(0);
  await pen([[b.x + b.width / 2, b.y + b.height - 5]]);
  await expect(se).toHaveCount(1);
  // Utan den blå kanten runt valda drag, som är lika bred i alla storlekar.
  const ink = async () => {
    const q = await boxOf(strokes);
    return { x: q.x + 2.5, y: q.y + 2.5, width: q.width - 5 };
  };
  const s0 = await ink();
  const h = await boxOf(se);
  await drag(h.x + h.width / 2, h.y + h.height / 2, 2 * b.width, 2 * b.height);
  const c = await boxOf(img);
  const s1 = await ink();
  const k = c.width / b.width;
  expect(k).toBeGreaterThan(2.8);
  expect(s1.width / s0.width).toBeCloseTo(k, 0);
  expect(Math.abs(s1.x - c.x - (s0.x - b.x) * k)).toBeLessThan(3);
  expect(Math.abs(s1.y - c.y - (s0.y - b.y) * k)).toBeLessThan(3);
  // Ett enda Ångra-steg för båda.
  await page.getByRole("button", { name: "Ångra" }).click();
  expect(Math.abs((await boxOf(img)).width - b.width)).toBeLessThan(1);
  expect(Math.abs((await boxOf(strokes)).width - s0.width)).toBeLessThan(1); // ångrat: inget är valt
});

test("K-EDIT-03: avbryter systemet ett penndrag finns det skrivna kvar, och nästa drag fungerar", async ({ page }) => {
  const strokes = page.locator('path[data-author="student"]');
  const svg = await boxOf(page.getByTestId("page").first());
  await page.mouse.move(svg.x + 100, svg.y + 200);
  await page.mouse.down();
  await page.mouse.move(svg.x + 200, svg.y + 220, { steps: 6 });
  await page.getByTestId("page").first().evaluate((el) => el.dispatchEvent(new PointerEvent("pointercancel", { pointerId: 1, pointerType: "mouse", bubbles: true })));
  await expect(strokes).toHaveCount(1);
  await page.mouse.up();
  await expect(strokes).toHaveCount(1);
  await draw(page, [100, 400], [300, 420]);
  await expect(strokes).toHaveCount(2);
});

test("K-PIE-07: ett stilla finger öppnar snabbmenyn med suddet valt, utan att sudda", async ({ page }) => {
  await draw(page, [100, 300], [400, 300]);
  await page.getByRole("button", { name: "Sudd", exact: true }).click();
  const strokes = page.locator('path[data-author="student"]');
  const svg = await boxOf(page.getByTestId("page").first());
  const k = svg.width / 794;
  const [x, y] = [svg.x + 250 * k, svg.y + 300 * k];
  const touch = await fingers(page);
  const menu = page.getByRole("menu", { name: "Snabbmeny" });
  await touch("touchStart", x, y);
  await expect(menu).toBeVisible();
  await touch("touchEnd");
  await expect(menu).toBeVisible();
  await expect(strokes).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);

  // Ett vanligt suddrag med fingret suddar som förut, även där det började.
  await touch("touchStart", x, y);
  await touch("touchMove", x, y + 30);
  await touch("touchMove", x, y + 60);
  await touch("touchEnd");
  await expect(strokes).toHaveCount(0);
  await page.getByRole("button", { name: "Ångra" }).click();
  await expect(strokes).toHaveCount(1);
  // Och ett snabbt tryck också.
  await touch("touchStart", x, y);
  await touch("touchEnd");
  await expect(strokes).toHaveCount(0);
});

test("K-PIE-08: det valda visas vid kanten, så att Ångra går att svajpa två gånger i rad", async ({ page }) => {
  await draw(page, [100, 100], [300, 140]);
  await draw(page, [100, 200], [300, 240]);
  await draw(page, [100, 300], [300, 340]);
  const strokes = page.locator('path[data-author="student"]');
  await expect(strokes).toHaveCount(3);
  const box = await boxOf(page.getByTestId("page").first());
  const menu = page.getByRole("menu", { name: "Snabbmeny" });
  const done = page.getByTestId("pie-done");
  const flick = async (x: number, y: number, dx: number, dy: number) => {
    await page.mouse.move(x, y);
    await page.mouse.down({ button: "right" });
    await expect(menu).toBeVisible();
    await page.mouse.move(x + dx, y + dy);
    await page.mouse.up({ button: "right" });
  };
  for (const y of [box.y + 420, box.y + 60]) {
    const x = box.x + 400;
    await flick(x, y, -200, 0);
    await expect(done).toHaveText("Ångra");
    const d = await boxOf(done);
    expect(d.y > y + 60 || d.y + d.height < y - 60, "kvittot ligger inte där man tryckte").toBe(true);
    if (y > box.y + 100) {
      // Direkt igen på samma ställe, medan kvittot syns.
      await flick(x, y, -200, 0);
      await expect(strokes).toHaveCount(1);
    }
  }
  await expect(strokes).toHaveCount(0);
  // Man kan skriva rakt genom kvittot.
  await flick(box.x + 400, box.y + 420, 0, -300);
  await expect(done).toHaveText("Penna Svart");
  const d = await boxOf(done);
  await page.mouse.move(d.x + 5, d.y + d.height / 2);
  expect(await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest(".pie-done"), [d.x + 9, d.y + d.height / 2])).toBe(false);
  await expect(done).toHaveCount(0);
});

test("K-PIE-09: snabbmenyn öppnas även på den grå ytan bredvid papperet", async ({ page }) => {
  await page.setViewportSize({ width: 1300, height: 800 });
  await draw(page, [100, 100], [300, 140]);
  const strokes = page.locator('path[data-author="student"]');
  const box = await boxOf(page.getByTestId("page").first());
  const [x, y] = [box.x + box.width + 100, 420];
  const menu = page.getByRole("menu", { name: "Snabbmeny" });

  await page.mouse.click(x, y, { button: "right" });
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);

  // iPad skickar inget contextmenu: bara appens egen mätning.
  await page.evaluate(() => window.addEventListener("contextmenu", (e) => e.stopImmediatePropagation(), true));
  const touch = await fingers(page);
  // Håll stilla och lyft: menyn står kvar.
  await touch("touchStart", x, y);
  await expect(menu).toBeVisible();
  await touch("touchEnd");
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  // Håll stilla och svajp åt vänster i samma gest: Ångra.
  await touch("touchStart", x, y);
  await expect(menu).toBeVisible();
  for (const dx of [20, 60, 100]) await touch("touchMove", x - dx, y);
  await touch("touchEnd");
  await expect(menu).toHaveCount(0);
  await expect(strokes).toHaveCount(0);

  // En snabb scrollning öppnar inget.
  await touch("touchStart", x, y);
  for (const dy of [20, 60, 100]) await touch("touchMove", x, y - dy);
  await page.waitForTimeout(300);
  await expect(menu).toHaveCount(0);
  await touch("touchEnd");

  // Handen vilar bredvid papperet medan pennan skriver.
  const cdp = await page.context().newCDPSession(page);
  const pen = (type: "mousePressed" | "mouseMoved" | "mouseReleased", px: number) =>
    cdp.send("Input.dispatchMouseEvent", { type, x: px, y: 300, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1, pointerType: "pen", force: 0.5 });
  await pen("mousePressed", box.x + 200);
  await pen("mouseMoved", box.x + 260);
  await touch("touchStart", x, y);
  await page.waitForTimeout(300);
  await expect(menu).toHaveCount(0);
  await touch("touchEnd");
  await pen("mouseReleased", box.x + 260);
  await expect(strokes).toHaveCount(1);
});

test("K-PIE-10: nära skärmens kant väljer en liten rörelse ingenting, men en svajp till ett val fungerar", async ({ page }) => {
  await page.setViewportSize({ width: 1300, height: 800 });
  await draw(page, [100, 100], [300, 140]);
  const strokes = page.locator('path[data-author="student"]');
  const menu = page.getByRole("menu", { name: "Snabbmeny" });
  const press = async (x: number, y: number, ...to: [number, number][]) => {
    await page.mouse.move(x, y);
    await page.mouse.down({ button: "right" });
    await expect(menu).toBeVisible();
    for (const [dx, dy] of to) await page.mouse.move(x + dx, y + dy, { steps: 4 });
    await page.mouse.up({ button: "right" });
  };
  for (const [x, dx] of [[20, 10], [20, -10], [1280, -10], [1280, 10]]) {
    await press(x, 400, [dx, 4]);
    await expect(menu).toBeVisible();
    await expect(strokes).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
  }
  // Bort från Ångra och tillbaka till det.
  await press(20, 400, [80, 0], [8, 0], [80, 0], [8, 0]);
  await expect(strokes).toHaveCount(1);
  await page.keyboard.press("Escape");
  await press(1280, 400, [-200, 0]);
  await expect(menu).toHaveCount(0);
  await expect(strokes).toHaveCount(0);
  // Den grå ytan på en iPad på bredden: en blind svajp åt vänster, höger och nedåt väljer rätt.
  await press(96, 400, [130, 0]);
  await expect(strokes).toHaveCount(1);
  await press(96, 400, [-80, 0]);
  await expect(strokes).toHaveCount(0);
  await press(96, 400, [0, 140]);
  await expect(page.getByRole("button", { name: "Sudd", exact: true })).toHaveAttribute("aria-pressed", "true");
});

/** Ring in med lassot (musen), i sidpixlar. */
async function lassoAround(page: Page, loop: [number, number][]) {
  const lasso = page.getByRole("button", { name: "Lasso", exact: true });
  if ((await lasso.getAttribute("aria-pressed")) !== "true") await lasso.click();
  const box = await boxOf(page.getByTestId("page").first());
  const k = box.width / 794;
  await page.mouse.move(box.x + loop[0][0] * k, box.y + loop[0][1] * k);
  await page.mouse.down();
  for (const [x, y] of loop.slice(1)) await page.mouse.move(box.x + x * k, box.y + y * k, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByTestId("selection-bar")).toBeVisible();
  return page.getByTestId("selection-bar");
}

test("K-LASSO-01: ring in och tryck ? så skickas bara det inringade som fokus, sedan är pennan tillbaka", async ({ page }) => {
  let body = "";
  await page.route("https://api.anthropic.com/**", async (route) => {
    body = route.request().postData() ?? "";
    await route.fulfill({
      json: mockReply([{ text: "Vad händer med tecknet här?", target: { x: 200, y: 600, w: 420, h: 110 }, markup: "underline" }]),
    });
  });
  await draw(page, [100, 100], [300, 140]);
  await draw(page, [100, 300], [300, 340]);
  // Det finns bara ett lasso.
  await expect(page.getByRole("button", { name: "Fråga om markering" })).toHaveCount(0);

  // Ring in den nedre raden och tryck ?.
  const bar = await lassoAround(page, [[80, 280], [330, 280], [330, 360], [80, 360], [80, 282]]);
  await bar.getByRole("button", { name: "Fråga om det inringade" }).click();

  await expect(page.getByTestId("hint")).toHaveCount(1);
  await expect(page.getByTestId("lasso")).toHaveCount(0);
  await expect(page.getByTestId("selection-bar")).toHaveCount(0);
  expect(body).toContain('\\"focus\\"');
  const parsed = JSON.parse(body) as { messages: { content: { type: string; text?: string }[] }[] };
  const ctxText = parsed.messages[0].content.find((p) => p.text?.includes("student_regions"))!.text!;
  const ctx = JSON.parse(ctxText.slice(ctxText.indexOf("{"), ctxText.lastIndexOf("}") + 1));
  // Bara utsnittet runt lasson skickas skarpt (plus en liten översikt): raden utanför är inte med.
  expect(ctx.student_regions.map((r: { in_focus: boolean }) => r.in_focus)).toEqual([true]);
  expect(parsed.messages[0].content.filter((p) => p.type === "image")).toHaveLength(2);
  expect(ctx.focus.bbox.x).toBeLessThan(100); // i utsnittets koordinater, nära kanten
  expect(ctx.image_size.w).toBeLessThan(1600);
  expect(ctxText).not.toContain("Elevens fråga");
  // Lasson ritade inget eget drag, och pennan är vald igen.
  await expect(page.locator('path[data-author="student"]')).toHaveCount(2);
  await expect(page.getByRole("button", { name: /^Penna 1/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Penna 1: Svart" })).toBeVisible();
});

test("K-LASSO-03: flera inringningar läggs ihop, Välj alla tar allt, och frågan gäller bara det markerade", async ({ page }) => {
  let body = "";
  await page.route("https://api.anthropic.com/**", async (route) => {
    body = route.request().postData() ?? "";
    await route.fulfill({ json: mockReply([{ text: "Jämför raderna.", target: { x: 200, y: 200, w: 100, h: 50 }, markup: "none" }]) });
  });
  await draw(page, [100, 100], [300, 110]);
  await draw(page, [100, 200], [300, 210]);
  await draw(page, [100, 300], [300, 310]);
  const rects = page.getByTestId("selection-area");
  await lassoAround(page, [[80, 80], [330, 80], [330, 130], [80, 130], [80, 82]]);
  await expect(rects).toHaveCount(1);
  const bar = await lassoAround(page, [[80, 280], [330, 280], [330, 330], [80, 330], [80, 282]]);
  await expect(rects).toHaveCount(2);

  // Rad två ligger mellan rutorna och är inte markerad.
  await bar.getByRole("button", { name: "Fråga om det inringade" }).click();
  await expect(page.getByTestId("hint")).toHaveCount(1);
  const parsed = JSON.parse(body) as { messages: { content: { text?: string }[] }[] };
  const text = parsed.messages[0].content.find((p) => p.text?.includes("student_regions"))!.text!;
  const ctx = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
  expect(ctx.student_regions.map((r: { in_focus: boolean }) => r.in_focus)).toEqual([true, false, true]);
  expect(ctx.focus.areas).toHaveLength(2);

  // Välj alla, och ett tryck bredvid släpper markeringen.
  await lassoAround(page, [[80, 80], [330, 80], [330, 130], [80, 130], [80, 82]]);
  await page.getByTestId("selection-bar").getByRole("button", { name: "Välj alla" }).click();
  await expect(rects).toHaveCount(1);
  expect((await boxOf(rects.first())).height).toBeGreaterThan(200);
  const box = await boxOf(page.getByTestId("page").first());
  await page.mouse.click(box.x + 700, box.y + 700);
  await expect(rects).toHaveCount(0);
  await page.keyboard.press("Control+a");
  await expect(rects).toHaveCount(1);
  await page.keyboard.press("Delete");
  await expect(page.locator('path[data-author="student"]')).toHaveCount(0);
});

test("K-LASSO-02: skriv en fråga om det inringade, och raden ligger på skärmen även vid högerkanten", async ({ page }) => {
  let body = "";
  await page.route("https://api.anthropic.com/**", async (route) => {
    body = route.request().postData() ?? "";
    await route.fulfill({ json: mockReply([{ text: "Vad är 3 · 4?", target: { x: 200, y: 200, w: 100, h: 50 }, markup: "none" }]) });
  });
  // Ett drag ända ut vid högerkanten.
  await draw(page, [600, 200], [790, 240]);
  const bar = await lassoAround(page, [[580, 180], [794, 180], [794, 260], [580, 260], [580, 182]]);
  const vw = page.viewportSize()!.width;
  const b = await boxOf(bar);
  expect(b.x).toBeGreaterThanOrEqual(0);
  expect(b.x + b.width).toBeLessThanOrEqual(vw);
  // Röstfrågan finns där webbläsaren har taligenkänning (Chromium har det).
  await expect(bar.getByRole("button", { name: "Säg en fråga" })).toBeVisible();

  await bar.getByRole("button", { name: "Skriv en fråga" }).click();
  const field = bar.getByRole("textbox", { name: "Din fråga" });
  await expect(field).toBeFocused();
  await field.fill("Varför blir det tolv?");
  const fb = await boxOf(bar);
  expect(fb.x + fb.width).toBeLessThanOrEqual(vw);
  await field.press("Enter");
  await expect(page.getByTestId("hint")).toHaveCount(1);
  expect(body).toContain("Varför blir det tolv?");
  await expect(page.getByRole("button", { name: /^Penna 1/ })).toHaveAttribute("aria-pressed", "true");
});

/** Text ovanpå en förklaringsruta, med en bild bredvid. Ger rutornas plats på sidan. */
async function overlap(page: Page) {
  await askHint(page, "none");
  const svg = await boxOf(page.getByTestId("page").first());
  const k = svg.width / 794;
  const b = await boxOf(page.getByTestId("hint-bubble"));
  const x = (b.x - svg.x) / k;
  const y = (b.y - svg.y) / k;
  await page.getByRole("button", { name: /^Penna 1/ }).click();
  await draw(page, [x + 20, y + 15], [x + 70, y + 15]);
  await draw(page, [x + 90, y + 15], [x + 140, y + 15]);
  return { x, y, w: b.width / k, h: b.height / k, at: (px: number, py: number): [number, number] => [svg.x + px * k, svg.y + py * k] };
}

test("K-LASSO-04: inringning väljer bara skriften, formen är kvar när den dras, och bara det valda följer med", async ({ page }) => {
  const o = await overlap(page);
  const strokes = page.locator('path[data-author="student"]');
  const bubble = page.getByTestId("hint-bubble");
  const [b0, s1, s2] = [await boxOf(bubble), await boxOf(strokes.nth(1)), await boxOf(strokes.nth(2))];
  // En trekant runt det vänstra strecket, ovanpå rutan.
  await lassoAround(page, [[o.x + 10, o.y - 40], [o.x + 84, o.y + 17], [o.x + 10, o.y + 60], [o.x + 10, o.y - 38]]);
  const area = page.getByTestId("selection-area");
  await expect(area).toHaveCount(1);
  await expect(page.locator("path.picked")).toHaveCount(1);
  const a0 = await boxOf(area);
  // Den ritade formen, inte en ruta runt drag eller förklaringsruta.
  expect((((await area.getAttribute("d")) ?? "").match(/L/g) ?? []).length).toBeGreaterThan(8);
  const bar = await boxOf(page.getByTestId("selection-bar"));
  expect(bar.y >= a0.y + a0.height || bar.y + bar.height <= a0.y).toBe(true);

  const svg = page.getByTestId("page").first();
  await page.mouse.move(...o.at(o.x + 40, o.y + 20));
  await expect(svg).toHaveCSS("cursor", "pointer");
  await page.mouse.down();
  await page.mouse.move(...o.at(o.x + 40, o.y + 220), { steps: 8 });
  await page.mouse.up();
  const moved = (await boxOf(strokes.nth(1))).y - s1.y;
  expect(moved).toBeGreaterThan(150);
  // 2,5 px är den blå kanten.
  expect(Math.abs((await boxOf(area)).y - a0.y - moved)).toBeLessThan(4);
  expect(Math.abs((await boxOf(strokes.nth(2))).y - s2.y)).toBeLessThan(1);
  expect(Math.abs((await boxOf(bubble)).y - b0.y)).toBeLessThan(1);
});

test("K-LASSO-05: tryck med lassot väljer en förklaringsruta, och en tom plats skapar inget", async ({ page }) => {
  const o = await overlap(page);
  const bubble = page.getByTestId("hint-bubble");
  const svg = page.getByTestId("page").first();
  const area = page.getByTestId("selection-area");
  const bar = page.getByTestId("selection-bar");
  await page.getByRole("button", { name: "Lasso", exact: true }).click();
  const empty = o.at(60, 480);
  await page.mouse.click(...empty);
  await expect(bar).toHaveCount(0);
  await expect(page.getByTestId("caret")).toHaveCount(0);
  await expect(svg).not.toHaveCSS("cursor", "pointer");

  // Musen: handpekare, välj, dra och släpp.
  const [x, y] = o.at(o.x + 30, o.y + o.h - 8);
  await page.mouse.move(x, y);
  await expect(svg).toHaveCSS("cursor", "pointer");
  await page.mouse.click(x, y);
  await expect(area).toHaveCount(1);
  await expect(page.locator("path.picked")).toHaveCount(0);
  await bar.getByRole("button", { name: "Skriv en fråga" }).click();
  await expect(bar.getByRole("button", { name: "Infoga text" })).toHaveCount(0);
  await expect(bar.getByRole("button", { name: "Lägg till beskrivning" })).toBeDisabled();
  await bar.getByRole("button", { name: "Avbryt" }).click();
  const [b0, a0] = [await boxOf(bubble), await boxOf(area)];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 20, y + 150, { steps: 6 });
  await page.mouse.up();
  expect(Math.abs((await boxOf(bubble)).y - b0.y - 150)).toBeLessThan(3);
  expect(Math.abs((await boxOf(area)).y - a0.y - 150)).toBeLessThan(3);
  await expect(page.getByTestId("hint-line")).toHaveCount(1);
  await page.mouse.click(...empty);
  await expect(area).toHaveCount(0);

  // Fingret: samma sak. Ramen följer med när rutan dras.
  const touch = await fingers(page);
  const [fx, fy] = [x + 20, y + 150];
  await touch("touchStart", fx, fy);
  await touch("touchEnd");
  await expect(area).toHaveCount(1);
  const a1 = await boxOf(area);
  await touch("touchStart", fx, fy);
  for (let i = 1; i <= 6; i++) await touch("touchMove", fx, fy - i * 10);
  await touch("touchEnd");
  expect(Math.abs((await boxOf(area)).y - a1.y + 60)).toBeLessThan(3);
  await bar.getByRole("button", { name: "Radera" }).click();
  await expect(page.getByTestId("hint")).toHaveCount(0);
  await expect(page.locator('path[data-author="student"]')).toHaveCount(3);
});

test("K-LASSO-07: en nästan rak ram blir en rektangel, men inte om den då väljer annan skrift", async ({ page }) => {
  await draw(page, [150, 150], [300, 150]);
  const area = page.getByTestId("selection-area");
  const corners = async () => ((await area.getAttribute("d")) ?? "").split("L").length;
  await lassoAround(page, [[100, 100], [250, 106], [400, 98], [394, 160], [402, 220], [250, 214], [104, 222], [100, 104]]);
  expect(await corners()).toBe(4);
  await expect(page.locator("path.picked")).toHaveCount(1);
  await page.keyboard.press("Escape");
  // Ett streck i en liten grop i kanten: rektangeln skulle ta med det.
  await expect(page.getByRole("button", { name: /^Penna 1/ })).toHaveAttribute("aria-pressed", "true");
  await draw(page, [235, 205], [265, 205]);
  await lassoAround(page, [[100, 100], [400, 100], [400, 220], [280, 220], [275, 190], [225, 190], [220, 220], [100, 220], [100, 104]]);
  await expect(page.locator("path.picked")).toHaveCount(1);
  expect(await corners()).toBeGreaterThan(8);
});

test("K-LASSO-06: en egen beskrivning sparas ord för ord, utan AI", async ({ page }) => {
  let calls = 0;
  await page.route("https://api.anthropic.com/**", (route) => (calls++, route.abort()));
  await draw(page, [100, 100], [300, 100]);
  await draw(page, [100, 350], [300, 350]);
  const bar = await lassoAround(page, [[80, 330], [330, 330], [330, 370], [80, 370], [80, 332]]);
  await bar.getByRole("button", { name: "Skriv en fråga" }).click();
  await bar.getByRole("textbox", { name: "Din fråga" }).fill("Här börjar jag om.");
  await bar.getByRole("button", { name: "Lägg till beskrivning" }).click();
  const panel = page.getByRole("complementary", { name: "Ordningen" });
  await expect(panel.getByTestId("explain-step").nth(1).getByRole("textbox", { name: "Beskrivning" })).toHaveValue("Här börjar jag om.");
  expect(calls).toBe(0);
});

test("K-LASSO-08: en egen beskrivning som skrivs medan handledaren tänker blir kvar", async ({ page }) => {
  let answer = () => {};
  const held = new Promise<void>((r) => (answer = r));
  let asked = 0;
  await page.route("https://api.anthropic.com/**", async (route) => {
    asked++;
    await held;
    const phrases = [{ text: "AI:ns förslag.", regions: ["r1"] }];
    await route.fulfill({ json: { ...mockReply([]), content: [{ type: "text", text: JSON.stringify({ phrases }) }] } });
  });
  await draw(page, [100, 100], [300, 100]);
  await draw(page, [100, 350], [300, 350]);
  const ring: [number, number][] = [[80, 330], [330, 330], [330, 370], [80, 370], [80, 332]];
  let bar = await lassoAround(page, ring);
  await bar.getByRole("button", { name: "Skriv en fråga" }).click();
  await bar.getByRole("button", { name: "Lägg till beskrivning" }).click();
  await expect.poll(() => asked).toBe(1);

  bar = await lassoAround(page, ring);
  await bar.getByRole("button", { name: "Skriv en fråga" }).click();
  await bar.getByRole("textbox", { name: "Din fråga" }).fill("Min egen text.");
  await bar.getByRole("button", { name: "Lägg till beskrivning" }).click();
  const text = page.getByRole("complementary", { name: "Ordningen" }).getByTestId("explain-step").nth(1).getByRole("textbox", { name: "Beskrivning" });
  await expect(text).toHaveValue("Min egen text.");

  answer();
  await expect(page.getByText("Din egen beskrivning är kvar.")).toBeVisible();
  await expect(text).toHaveValue("Min egen text.");
});

test("K-LASSO-09: tas beskrivningen bort medan handledaren tänker står det inte att den är kvar", async ({ page }) => {
  let answer = () => {};
  const held = new Promise<void>((r) => (answer = r));
  let asked = 0;
  await page.route("https://api.anthropic.com/**", async (route) => {
    asked++;
    await held;
    const phrases = [{ text: "AI:ns förslag.", regions: ["r1"] }];
    await route.fulfill({ json: { ...mockReply([]), content: [{ type: "text", text: JSON.stringify({ phrases }) }] } });
  });
  await draw(page, [100, 100], [300, 100]);
  await draw(page, [100, 350], [300, 350]);
  const ring: [number, number][] = [[80, 330], [330, 330], [330, 370], [80, 370], [80, 332]];
  let bar = await lassoAround(page, ring);
  await bar.getByRole("button", { name: "Skriv en fråga" }).click();
  await bar.getByRole("textbox", { name: "Din fråga" }).fill("Min egen text.");
  await bar.getByRole("button", { name: "Lägg till beskrivning" }).click();
  const panel = page.getByRole("complementary", { name: "Ordningen" });
  const text = panel.getByRole("textbox", { name: "Beskrivning" });
  await expect(text).toHaveValue("Min egen text.");

  bar = await lassoAround(page, ring);
  await bar.getByRole("button", { name: "Skriv en fråga" }).click();
  await bar.getByRole("button", { name: "Lägg till beskrivning" }).click();
  await expect.poll(() => asked).toBe(1);
  await panel.getByTestId("explain-step").nth(1).getByRole("button", { name: "Steg 2" }).click();
  await panel.getByRole("button", { name: "Ta bort beskrivningen" }).click();
  await expect(text).toHaveCount(0);

  answer();
  await expect(page.getByText("Beskrivningen togs bort medan handledaren tänkte.")).toBeVisible();
  await expect(page.getByText("Din egen beskrivning är kvar.")).toHaveCount(0);
  await expect(text).toHaveCount(0);
});

/** Ett koordinatsystem med en rak linje, och texten till linjen tätt intill (som i elevens block). */
async function graph(page: Page) {
  await draw(page, [100, 300], [400, 300]); // 0: x-axeln
  await draw(page, [250, 150], [250, 450]); // 1: y-axeln
  await draw(page, [150, 400], [350, 200]); // 2: linjen
  await draw(page, [330, 250], [350, 262]); // 3: text
  const box = await boxOf(page.getByTestId("page").first());
  const k = box.width / 794;
  await page.getByRole("button", { name: "Lasso", exact: true }).click();
  return {
    at: (x: number, y: number): [number, number] => [box.x + x * k, box.y + y * k],
    strokes: page.locator('path[data-author="student"]'),
    picked: page.locator("path.picked"),
    bar: page.getByTestId("selection-bar"),
  };
}

test("K-LASSO-10: ett tryck på ett streck lägger till bara det, och ett tryck till tar bort det", async ({ page }) => {
  const { at, strokes, picked, bar } = await graph(page);
  // Nära strecket räcker.
  await page.mouse.click(...at(120, 305));
  await page.mouse.click(...at(250, 180));
  await page.mouse.click(...at(180, 370));
  await expect(picked).toHaveCount(3);
  await expect(strokes.nth(3)).not.toHaveClass(/picked/);

  // Bara det valda flyttas, fast texten ligger i linjens ruta.
  const [line, text] = [await boxOf(strokes.nth(2)), await boxOf(strokes.nth(3))];
  await page.mouse.move(...at(180, 370));
  await page.mouse.down();
  await page.mouse.move(...at(180, 470), { steps: 5 });
  await page.mouse.up();
  expect((await boxOf(strokes.nth(2))).y - line.y).toBeGreaterThan(60);
  expect(Math.abs((await boxOf(strokes.nth(3))).y - text.y)).toBeLessThan(1);
  await page.getByRole("button", { name: "Ångra" }).click();

  await page.getByRole("button", { name: "Lasso", exact: true }).click();
  await expect(picked).toHaveCount(0);
  if ((await page.getByRole("button", { name: "Lasso", exact: true }).getAttribute("aria-pressed")) !== "true")
    await page.getByRole("button", { name: "Lasso", exact: true }).click();
  await page.mouse.click(...at(120, 300));
  await expect(picked).toHaveCount(1);
  await page.mouse.click(...at(120, 300));
  await expect(picked).toHaveCount(0);
  await expect(bar).toHaveCount(0);
});

test("K-LASSO-10: text som följde med i inringningen går att trycka bort, och frågan gäller bara resten", async ({ page }) => {
  let body = "";
  await page.route("https://api.anthropic.com/**", async (route) => {
    body = route.request().postData() ?? "";
    await route.fulfill({ json: mockReply([{ text: "Vad visar linjen?", target: { x: 200, y: 200, w: 100, h: 50 }, markup: "none" }]) });
  });
  const { at, strokes, picked } = await graph(page);
  const bar = await lassoAround(page, [[80, 130], [420, 130], [420, 470], [80, 470], [80, 132]]);
  await expect(picked).toHaveCount(4);
  await page.mouse.click(...at(340, 256));
  await expect(picked).toHaveCount(3);
  await expect(strokes.nth(3)).not.toHaveClass(/picked/);
  // Den stora ramen är borta: nu syns bara det som är kvar.
  await expect(page.getByTestId("selection-area")).toHaveCount(3);
  await bar.getByRole("button", { name: "Fråga om det inringade" }).click();
  await expect(page.getByTestId("hint")).toHaveCount(1);
  const parsed = JSON.parse(body) as { messages: { content: { text?: string }[] }[] };
  const text = parsed.messages[0].content.find((p) => p.text?.includes("student_regions"))!.text!;
  const regions = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)).student_regions as { in_focus: boolean; strokes: number }[];
  expect(regions.filter((r) => r.in_focus).reduce((n, r) => n + r.strokes, 0)).toBe(3);
  expect(regions.filter((r) => !r.in_focus).reduce((n, r) => n + r.strokes, 0)).toBe(1);
});

test("K-LASSO-10: penna och finger väljer streck, även vid 200 % zoom", async ({ page }) => {
  const { picked } = await graph(page);
  const tap = (type: "pen" | "touch", x: number, y: number) =>
    page.evaluate(
      ([type, x, y]) => {
        const svg = document.querySelector<SVGSVGElement>("svg.page")!;
        svg.setPointerCapture = () => {};
        const r = svg.getBoundingClientRect();
        const at = { clientX: r.left + (Number(x) * r.width) / 794, clientY: r.top + (Number(y) * r.height) / 1123 };
        const init = { pointerId: 9, pointerType: String(type), isPrimary: true, bubbles: true, button: 0, pressure: 0.5, ...at };
        svg.dispatchEvent(new PointerEvent("pointerdown", { ...init, buttons: 1 }));
        svg.dispatchEvent(new PointerEvent("pointerup", { ...init, buttons: 0 }));
      },
      [type, x, y] as const,
    );
  await tap("pen", 120, 304);
  await expect(picked).toHaveCount(1);
  // Handen som vilar bredvid pennan väljer inget. Ett tryck med fingret efteråt gör det.
  await tap("touch", 250, 180);
  await expect(picked).toHaveCount(1);
  await page.waitForTimeout(600);
  await tap("touch", 250, 180);
  await expect(picked).toHaveCount(2);
  const bar = page.getByTestId("selection-bar");
  await bar.getByRole("button", { name: "Zooma" }).click();
  await page.getByRole("menuitem", { name: "200 %" }).click();
  await page.getByRole("button", { name: "Lasso", exact: true }).click();
  await page.waitForTimeout(400);
  await expect(picked).toHaveCount(0);
  await tap("pen", 180, 371);
  await expect(picked).toHaveCount(1);
  // Räckvidden är lika stor på skärmen: på den förstorade sidan är det här för långt bort.
  await tap("pen", 120, 309);
  await expect(picked).toHaveCount(0);
});

test("K-LASSO-11: Duplicera gör en markerad kopia som går att dra, och Ångra tar bort hela", async ({ page }) => {
  const { at, strokes, picked, bar } = await graph(page);
  await page.mouse.click(...at(120, 300));
  await page.mouse.click(...at(250, 180));
  const before = await boxOf(strokes.nth(0));
  await bar.getByRole("button", { name: "Klipp ut och kopiera" }).click();
  await page.getByRole("menuitem", { name: "Duplicera" }).click();
  await expect(strokes).toHaveCount(6);
  await expect(picked).toHaveCount(2);
  await expect(strokes.nth(4)).toHaveClass(/picked/);
  // 2,5 px är den blå kanten, som försvinner från originalet.
  expect(Math.abs((await boxOf(strokes.nth(0))).x - before.x)).toBeLessThan(4);

  // Dra kopian: originalet ligger still.
  const y0 = (await boxOf(strokes.nth(4))).y;
  await page.mouse.move(...at(144, 324));
  await page.mouse.down();
  await page.mouse.move(...at(144, 524), { steps: 5 });
  await page.mouse.up();
  expect((await boxOf(strokes.nth(4))).y - y0).toBeGreaterThan(120);

  await page.keyboard.press("Control+d");
  await expect(strokes).toHaveCount(8);
  await page.getByRole("button", { name: "Ångra" }).click();
  await expect(strokes).toHaveCount(6);
  await page.getByRole("button", { name: "Ångra" }).click();
  await page.getByRole("button", { name: "Ångra" }).click();
  await expect(strokes).toHaveCount(4);
});

/** Välj ett av valen Klipp ut, Kopiera eller Duplicera i raden under markeringen. */
async function copyMenu(page: Page, name: "Klipp ut" | "Kopiera" | "Duplicera") {
  await page.getByTestId("selection-bar").getByRole("button", { name: "Klipp ut och kopiera" }).click();
  await page.getByRole("menuitem", { name }).click();
}

test("K-LASSO-15: lassot är kvar efter Radera, så att man kan radera flera saker i rad", async ({ page }) => {
  const { at, strokes, bar } = await graph(page);
  const lasso = page.getByRole("button", { name: "Lasso", exact: true });
  for (const [x, y, left] of [[120, 300, 3], [250, 180, 2]]) {
    await page.mouse.click(...at(x, y));
    await bar.getByRole("button", { name: "Radera" }).click();
    await expect(strokes).toHaveCount(left);
    await expect(lasso).toHaveAttribute("aria-pressed", "true");
  }
  // Även när det valda kom från en inklistring från pennan.
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Control+c");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Penna 1" })).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Control+v");
  await bar.getByRole("button", { name: "Radera" }).click();
  await expect(strokes).toHaveCount(2);
  await expect(lasso).toHaveAttribute("aria-pressed", "true");
});

test("K-CLIP-01: klipp ut och tryck på en tom plats för att klistra in där", async ({ page }) => {
  const { at, strokes, picked } = await graph(page);
  await page.mouse.click(...at(120, 300));
  await page.mouse.click(...at(250, 180));
  await copyMenu(page, "Klipp ut");
  await expect(strokes).toHaveCount(2);
  const paste = page.getByTestId("paste-button");
  await expect(paste).toHaveCount(0);

  await page.mouse.click(...at(500, 700));
  await paste.click();
  await expect(paste).toHaveCount(0);
  await expect(strokes).toHaveCount(4);
  await expect(picked).toHaveCount(2);
  // Mitten av det inklistrade hamnar där man tryckte.
  const [a, b] = [await boxOf(strokes.nth(2)), await boxOf(strokes.nth(3))];
  const middle = (Math.min(a.x, b.x) + Math.max(a.x + a.width, b.x + b.width)) / 2;
  expect(Math.abs(middle - at(500, 700)[0])).toBeLessThan(6);

  // Ångra tar först bort det inklistrade och sedan tillbaka det urklippta.
  await page.getByRole("button", { name: "Ångra" }).click();
  await expect(strokes).toHaveCount(2);
  await page.getByRole("button", { name: "Ångra" }).click();
  await expect(strokes).toHaveCount(4);
});

test("K-CLIP-02: kopiera med Ctrl+C och klistra in på en annan sida, även i ett annat block", async ({ page }) => {
  await draw(page, [100, 100], [300, 140]);
  const strokes = page.locator('path[data-author="student"]');
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Control+c");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "+ Ny sida" }).click();
  const second = page.getByTestId("page").nth(1);
  await second.scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: "Lasso", exact: true }).click();
  const box = await boxOf(second);
  await page.mouse.click(box.x + box.width / 2, box.y + 200);
  await page.getByTestId("paste-button").click();
  await expect(second.locator('path[data-author="student"]')).toHaveCount(1);
  await expect(strokes).toHaveCount(2);

  // Urklippet följer med till ett nytt block.
  await menuItem(page, "Nytt block");
  await page.getByRole("dialog").getByRole("button", { name: "Börja" }).click();
  await expect(strokes).toHaveCount(0);
  await menuItem(page, "Klistra in");
  await expect(strokes).toHaveCount(1);
});

test("K-CLIP-03: Ctrl+X och Ctrl+V lägger tillbaka på samma plats, och ett tryck på Ctrl+V till flyttar kopian", async ({ page }) => {
  await draw(page, [100, 100], [300, 140]);
  const strokes = page.locator('path[data-author="student"]');
  const before = await boxOf(strokes.first());
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Control+x");
  await expect(strokes).toHaveCount(0);
  await page.keyboard.press("Control+v");
  await expect(strokes).toHaveCount(1);
  expect(Math.abs((await boxOf(strokes.first())).y - before.y)).toBeLessThan(4);
  await page.keyboard.press("Control+v");
  await expect(strokes).toHaveCount(2);
  expect(Math.abs((await boxOf(strokes.nth(1))).y - (await boxOf(strokes.nth(0))).y)).toBeGreaterThan(8);
});

test("K-CLIP-04: Klistra in under Mer är nedtonad tills något är kopierat, och knappen vid trycket försvinner", async ({ page }) => {
  const { at, strokes } = await graph(page);
  await page.getByRole("button", { name: "Mer", exact: true }).click();
  await expect(page.getByRole("menuitem", { name: "Klistra in" })).toBeDisabled();
  await page.getByRole("button", { name: "Mer", exact: true }).click();
  await page.mouse.click(...at(500, 700));
  await expect(page.getByTestId("paste-button")).toHaveCount(0);

  await page.mouse.click(...at(120, 300));
  await copyMenu(page, "Kopiera");
  await expect(strokes).toHaveCount(4);
  await page.mouse.click(...at(500, 700));
  await expect(page.getByTestId("paste-button")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("paste-button")).toHaveCount(0);
  // Esc lämnar lassot, som förut.
  await page.getByRole("button", { name: "Lasso", exact: true }).click();
  await page.mouse.click(...at(500, 700));
  await page.getByRole("button", { name: "Penna 1" }).click();
  await expect(page.getByTestId("paste-button")).toHaveCount(0);
  // Från pennan: markeringen släpps och pennan är tillbaka.
  await page.keyboard.press("Control+v");
  await expect(strokes).toHaveCount(5);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Penna 1" })).toHaveAttribute("aria-pressed", "true");
});

test("K-CLIP-05: har man scrollat bort från den tryckta platsen hamnar det inklistrade på sidan man ser", async ({ page }) => {
  await draw(page, [100, 100], [300, 140]);
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Control+c");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "+ Ny sida" }).click();
  const first = page.getByTestId("page").first();
  const second = page.getByTestId("page").nth(1);
  await first.evaluate((el) => el.scrollIntoView());
  for (const [n, how] of [[1, "mer"], [2, "tangent"]] as const) {
    await first.evaluate((el) => el.scrollIntoView());
    await page.getByRole("button", { name: "Lasso", exact: true }).click();
    const box = await boxOf(first);
    await page.mouse.click(box.x + box.width / 2, box.y + 300);
    await expect(page.getByTestId("paste-button")).toBeVisible();
    await second.evaluate((el) => el.scrollIntoView());
    await expect(second).toBeInViewport({ ratio: 0.5 });
    await page.waitForTimeout(200);
    if (how === "mer") await menuItem(page, "Klistra in");
    else await page.keyboard.press("Control+v");
    await expect(second.locator('path[data-author="student"]')).toHaveCount(n);
    await expect(first.locator('path[data-author="student"]')).toHaveCount(1);
    await page.keyboard.press("Escape");
  }
});

test("K-CLIP-06: efter en inklistring från pennan visar ett tryck på en tom plats Klistra in, med lassot kvar", async ({ page }) => {
  await draw(page, [100, 100], [300, 140]);
  const strokes = page.locator('path[data-author="student"]');
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Control+c");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+v");
  await expect(strokes).toHaveCount(2);
  const box = await boxOf(page.getByTestId("page").first());
  await page.mouse.click(box.x + box.width / 2, box.y + 500);
  await expect(page.getByRole("button", { name: "Lasso", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("paste-button").click();
  await expect(strokes).toHaveCount(3);
  // Esc lämnar lassot, och pennan är tillbaka.
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Penna 1" })).toHaveAttribute("aria-pressed", "true");
});

test("K-CLIP-07: det kopierade märker enhetens urklipp även när sidan inte får skriva dit, och Ctrl+X rör inget bakom en dialog", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.evaluate(async () => {
    await navigator.clipboard.writeText("något äldre");
    navigator.clipboard.writeText = () => Promise.reject(new Error("nekad"));
  });
  await draw(page, [100, 100], [300, 140]);
  const strokes = page.locator('path[data-author="student"]');
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Control+c");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("Kopierat i Themat");

  await menuItem(page, "Spara");
  await expect(page.getByRole("dialog", { name: "Spara" })).toBeVisible();
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await page.keyboard.press("Control+x");
  await page.keyboard.press("Delete");
  await page.keyboard.press("Control+v");
  await expect(strokes).toHaveCount(1);
});

test("K-LASSO-10: ett tryck mitt i en vald ring behåller markeringen, och bredvid släpper den", async ({ page }) => {
  const box = await boxOf(page.getByTestId("page").first());
  const at = (x: number, y: number): [number, number] => [box.x + (x * box.width) / 794, box.y + (y * box.width) / 794];
  await page.mouse.move(...at(380, 300));
  await page.mouse.down();
  for (let i = 1; i <= 30; i++) await page.mouse.move(...at(300 + 80 * Math.cos((i / 30) * 6.28), 300 + 80 * Math.sin((i / 30) * 6.28)));
  await page.mouse.up();
  await page.getByRole("button", { name: "Lasso", exact: true }).click();
  const picked = page.locator("path.picked");
  await page.mouse.click(...at(380, 300));
  await expect(picked).toHaveCount(1);
  await page.mouse.click(...at(300, 300));
  await expect(picked).toHaveCount(1);
  await page.mouse.click(...at(500, 500));
  await expect(picked).toHaveCount(0);
});

test("K-LASSO-11: en kopia av hela sidan syns bredvid originalet", async ({ page }) => {
  await draw(page, [4, 10], [790, 1110]);
  await draw(page, [790, 10], [4, 1110]);
  const strokes = page.locator('path[data-author="student"]');
  const before = await boxOf(strokes.nth(0));
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Control+d");
  await expect(strokes).toHaveCount(4);
  const copy = await boxOf(strokes.nth(2));
  expect(Math.hypot(copy.x - before.x, copy.y - before.y)).toBeGreaterThan(8);
});

test("K-LASSO-11: en kopia som görs i ett pausat explanogram hamnar där man pausade", async ({ page }) => {
  await draw(page, [100, 100], [200, 100]);
  await draw(page, [220, 100], [320, 100]);
  await draw(page, [100, 500], [300, 500]);
  const strokes = page.locator('path[data-author="student"]');
  await page.getByRole("button", { name: "Spela upp" }).click();
  const player = page.getByRole("region", { name: "Spela upp" });
  const time = player.getByRole("slider", { name: "Tidslinje" });
  // Pausa först: står tiden redan på 20 blir dragningen ingen ändring.
  await player.getByRole("button", { name: "Pausa" }).click();
  await time.fill("20");
  await expect(page.locator("path.unplayed")).toHaveCount(2);
  await page.getByRole("button", { name: "Lasso", exact: true }).click();
  const box = await boxOf(page.getByTestId("page").first());
  await page.mouse.click(box.x + (150 * box.width) / 794, box.y + (100 * box.width) / 794);
  await page.keyboard.press("Control+d");
  await expect(strokes).toHaveCount(4);
  // Kopian är uppspelad, och de två som kommer efter pausen är det inte.
  await expect(page.locator("path.unplayed")).toHaveCount(2);
  await expect(strokes.nth(3)).not.toHaveClass(/unplayed/);
});

test("K-HINT-10: det som stämmer får ett R bredvid, och tipset går att ta bort", async ({ page }) => {
  let body = "";
  await page.route("https://api.anthropic.com/**", (route) => {
    body = route.request().postData() ?? "";
    return route.fulfill({
      json: mockReply([{ text: "Ja, det stämmer! Linjen går genom origo.", target: { x: 200, y: 200, w: 400, h: 80 }, markup: "correct" }]),
    });
  });
  await draw(page, [100, 100], [300, 140]);
  await page.getByRole("button", { name: "Fråga handledaren" }).click();
  await expect(page.getByTestId("hint")).toContainText("Ja, det stämmer!");
  const mark = page.getByTestId("hint-markup");
  await expect(mark).toHaveCount(1);
  expect(body).toContain("correct");
  // Bubblan täcker inte R:et.
  const [m, b] = [await boxOf(mark), await boxOf(page.getByTestId("hint-bubble"))];
  expect(m.x + m.width <= b.x || b.x + b.width <= m.x || m.y + m.height <= b.y || b.y + b.height <= m.y).toBe(true);
  // Kvar efter omladdning.
  await page.waitForTimeout(1200);
  await page.reload();
  await expect(mark).toHaveCount(1);
  // Ett tips går inte att duplicera.
  await page.getByRole("button", { name: "Lasso", exact: true }).click();
  const t = await boxOf(page.getByTestId("hint").locator("text"));
  await page.mouse.click(t.x + 10, t.y + t.height / 2);
  const bar = page.getByTestId("selection-bar");
  await expect(bar.getByRole("button", { name: "Klipp ut och kopiera" })).toHaveCount(0);
  await bar.getByRole("button", { name: "Radera" }).click();
  await expect(mark).toHaveCount(0);
});

test("K-HINT-05: sudda över ett tips tar bort det, och lasso + Radera gör det också", async ({ page }) => {
  await page.route("https://api.anthropic.com/**", (route) =>
    route.fulfill({ json: mockReply([{ text: "Vad betyder x här?", target: { x: 200, y: 200, w: 100, h: 50 }, markup: "none" }]) }),
  );
  await draw(page, [100, 100], [300, 140]);
  await page.getByRole("button", { name: "Fråga handledaren" }).click();
  const hint = page.getByTestId("hint");
  await expect(hint).toHaveCount(1);
  const strokes = page.locator('path[data-author="student"]');

  // Sudda tvärs över tipsets text.
  const t = await boxOf(hint.locator("text"));
  await page.getByRole("button", { name: "Sudd", exact: true }).click();
  await page.mouse.move(t.x + 2, t.y + t.height / 2);
  await page.mouse.down();
  await page.mouse.move(t.x + t.width / 2, t.y + t.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(hint).toHaveCount(0);
  await expect(strokes).toHaveCount(1);
  await page.getByRole("button", { name: "Ångra" }).click();
  await expect(hint).toHaveCount(1);

  // Tryck på tipset med lassot och radera.
  await page.getByRole("button", { name: "Lasso", exact: true }).click();
  await page.mouse.click(t.x + 10, t.y + t.height / 2);
  const bar = page.getByTestId("selection-bar");
  await bar.getByRole("button", { name: "Radera" }).click();
  await expect(hint).toHaveCount(0);
  await expect(strokes).toHaveCount(1);
});

test("K-TOOLBAR-02: på smal skärm ligger menyerna helt inne på skärmen", async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 800 });
  for (const [name, role] of [["Mer", "menu"], ["Färg och tjocklek", "dialog"]] as const) {
    await page.locator("header.toolbar").getByRole("button", { name, exact: true }).click();
    const menu = page.getByRole(role, { name });
    await expect(menu).toBeVisible();
    const m = await boxOf(menu);
    expect(m.x, name).toBeGreaterThanOrEqual(0);
    expect(m.x + m.width, name).toBeLessThanOrEqual(700);
    await page.keyboard.press("Escape");
  }
  // Mer längst till vänster : menyn flyttas in.
  await page.evaluate(() => {
    const root = [...document.querySelectorAll("header.toolbar .popover-root")].find((r) => r.querySelector('[aria-label="Mer"]'));
    (root as HTMLElement).style.order = "-1";
  });
  await page.locator("header.toolbar").getByRole("button", { name: "Mer", exact: true }).click();
  const m = await boxOf(page.getByRole("menu", { name: "Mer" }));
  expect(m.x).toBeGreaterThanOrEqual(0);
  expect(m.x + m.width).toBeLessThanOrEqual(700);
});

test("K-TOOLBAR-02: på telefonen går hela menyn Mer att nå, stående och liggande", async ({ page }) => {
  for (const size of [{ width: 397, height: 640 }, { width: 760, height: 330 }]) {
    await page.setViewportSize(size);
    await page.locator("header.toolbar").getByRole("button", { name: "Mer", exact: true }).click();
    const menu = page.getByRole("menu", { name: "Mer" });
    const m = await boxOf(menu);
    expect(m.y).toBeGreaterThanOrEqual(0);
    expect(m.y + m.height).toBeLessThanOrEqual(size.height);
    // Safari på iPhone klipper det som ligger i raden som scrollar, även när det är fast på skärmen.
    expect(await menu.evaluate((el) => el.closest(".toolbar"))).toBeNull();
    // Scrolla med hjulet, som ett finger: sista valet ska gå att få fram.
    await menu.hover();
    await page.mouse.wheel(0, 1000);
    const last = page.getByRole("menuitem", { name: "Inställningar" });
    await expect(last).toBeInViewport({ ratio: 1 });
    await last.click();
    const dialog = page.getByRole("dialog", { name: "Inställningar" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("link", { name: "Skapa röst" }).scrollIntoViewIfNeeded();
    await expect(dialog.getByRole("link", { name: "Skapa röst" })).toBeInViewport();
    await dialog.getByRole("button", { name: "Avbryt" }).click();
  }
});

test("K-TOOLBAR-02: Tab ur menyn utgår från knappen, och menyn hamnar varken i utskriften eller ovanpå en ruta", async ({ page }) => {
  const bar = page.locator("header.toolbar");
  const button = bar.getByRole("button", { name: "Mer", exact: true });
  const menu = page.getByRole("menu", { name: "Mer" });
  await button.click();
  await expect(menu).toBeVisible();
  await page.keyboard.press("Shift+Tab");
  await expect(menu).toHaveCount(0);
  await expect(button).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(menu).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(menu).toHaveCount(0);

  await button.click();
  await page.emulateMedia({ media: "print" });
  await expect(menu).toBeHidden();
  await page.emulateMedia({ media: "screen" });
  await page.keyboard.press("Escape");

  // Med tangentbordet går det att nå raden bakom rutan: menyn ska ligga under den.
  const more = bar.getByRole("button", { name: "Mer", exact: true });
  await more.click();
  await page.getByRole("menuitem", { name: "Inställningar" }).click();
  await expect(page.getByRole("dialog", { name: "Inställningar" })).toBeVisible();
  await more.focus();
  await page.keyboard.press("Enter");
  const m = await boxOf(page.getByRole("menu", { name: "Mer" }));
  const onTop = await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest(".modal-backdrop"), [m.x + m.width / 2, m.y + m.height / 2]);
  expect(onTop).toBe(true);
});

test("K-HINT-04: äldre tips dämpas när nya kommer, och nästa fråga ser dem som AI:ns egna", async ({ page }) => {
  const bodies: string[] = [];
  let n = 0;
  await page.route("https://api.anthropic.com/**", async (route) => {
    bodies.push(route.request().postData() ?? "");
    n++;
    await route.fulfill({
      json: mockReply([{ text: `Tips nummer ${n}`, target: { x: 200, y: 200, w: 100, h: 50 }, markup: "none" }]),
    });
  });
  await draw(page, [100, 100], [300, 140]);
  await page.getByRole("button", { name: "Fråga handledaren" }).click();
  await expect(page.getByTestId("hint")).toHaveCount(1);
  await page.getByRole("button", { name: "Fråga handledaren" }).click();
  await expect(page.getByTestId("hint")).toHaveCount(2);
  await expect(page.getByTestId("hint").first()).toHaveAttribute("opacity", "0.3");
  await expect(page.getByTestId("hint").last()).toHaveAttribute("opacity", "1");
  expect(bodies[1]).toContain('\\"ai_notes\\":[{\\"text\\":\\"Tips nummer 1\\"');
});

test("K-TASK-01: inklistrad bild blir en låst uppgift med author=task", async ({ page }) => {
  await page.evaluate(async (b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], "uppgift.png", { type: "image/png" }));
    window.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt }));
  }, TINY_PNG);
  await expect(page.getByRole("dialog", { name: "Beskär uppgiften" })).toBeVisible();
  await page.getByRole("button", { name: "Använd hela" }).click();
  await page.getByRole("button", { name: /^Penna 1/ }).click();
  const task = page.getByTestId("task-image");
  await expect(task).toHaveAttribute("data-author", "task");

  // Pennan ritar rakt över bilden utan att flytta den (låst i ritläge).
  const before = await task.boundingBox();
  const b = before!;
  const svg = (await boxOf(page.getByTestId("page")));
  const k = svg.width / 794;
  await draw(page, [(b.x - svg.x) / k + 5, (b.y - svg.y) / k + 5], [(b.x - svg.x) / k + 30, (b.y - svg.y) / k + 20]);
  expect(await task.boundingBox()).toEqual(before);
  await expect(page.locator('path[data-author="student"]')).toHaveCount(1);

  // Suddet rör inte uppgiften.
  await page.getByRole("button", { name: "Sudd" }).click();
  await draw(page, [(b.x - svg.x) / k + 5, (b.y - svg.y) / k + 5], [(b.x - svg.x) / k + 30, (b.y - svg.y) / k + 20]);
  await expect(task).toHaveCount(1);
});

test("K-TASK-02: uppgiften skickas separat i full upplösning", async ({ page }) => {
  let body = "";
  await page.route("https://api.anthropic.com/**", async (route) => {
    body = route.request().postData() ?? "";
    await route.fulfill({ json: mockReply([]) });
  });
  await page.evaluate(async (b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], "uppgift.png", { type: "image/png" }));
    window.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt }));
  }, TINY_PNG);
  await page.getByRole("button", { name: "Använd hela" }).click();
  await page.getByRole("button", { name: "Fråga handledaren" }).click();
  await expect(page.getByRole("alert")).toContainText("inget att skriva");
  expect(body).toContain("image/jpeg");
  expect(body).toContain("detta är uppgiften, inte elevens lösning");
});

test("K-PERSIST-01: blocket finns kvar efter omladdning", async ({ page }) => {
  await draw(page, [100, 100], [300, 140]);
  await page.waitForTimeout(700); // automatisk sparning är fördröjd
  await page.reload();
  await expect(page.locator('path[data-author="student"]')).toHaveCount(1);
});

test("K-ERR-01: fel nyckel ger ett begripligt meddelande", async ({ page }) => {
  await page.route("https://api.anthropic.com/**", (route) =>
    route.fulfill({
      status: 401,
      json: { type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } },
    }),
  );
  await page.getByRole("button", { name: "Fråga handledaren" }).click();
  await expect(page.getByRole("alert")).toContainText("API-nyckeln fungerar inte");
});

test("K-TASK-03: Kamera öppnar en kameravy i appen, och bilden går vidare till beskärning", async ({ page }) => {
  await page.getByRole("button", { name: "Infoga uppgift" }).click();
  await page.getByRole("menuitem", { name: "Ta foto" }).click();
  const dialog = page.getByRole("dialog", { name: "Kamera" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Ta bild" })).toBeEnabled();
  await dialog.getByRole("button", { name: "Ta bild" }).click();
  await expect(page.getByRole("dialog", { name: "Beskär uppgiften" })).toBeVisible();
  await page.getByRole("button", { name: "Använd hela" }).click();
  await expect(page.getByTestId("task-image")).toHaveCount(1);
});

test("K-PAGE-02: sidan har ett svagt blått rutnät på 7 mm", async ({ page }) => {
  const grid = page.getByTestId("grid");
  await expect(grid).toHaveCount(1);
  const size = await page.locator("pattern").first().getAttribute("width");
  expect(Number(size)).toBeCloseTo((794 / 210) * 7, 1);
});

test("K-SET-01: inställningarna visar fast modell, inget modellval", async ({ page }) => {
  await menuItem(page, "Inställningar");
  const dialog = page.getByRole("dialog", { name: "Inställningar" });
  await expect(dialog).toContainText("Claude Haiku 5.5");
  await expect(dialog.locator("select")).toHaveCount(0);
});

test("K-SET-02: valet Noggrann skickas som effort high, Snabb är standard", async ({ page }) => {
  const efforts: string[] = [];
  await page.route("https://api.anthropic.com/**", async (route) => {
    efforts.push((route.request().postDataJSON() as { output_config: { effort: string } }).output_config.effort);
    await route.fulfill({ json: mockReply([{ text: "Hej", target: { x: 10, y: 10, w: 50, h: 50 }, markup: "none" }]) });
  });
  await page.getByRole("button", { name: "Fråga handledaren" }).click();
  await expect(page.getByTestId("hint")).toHaveCount(1);
  await menuItem(page, "Inställningar");
  const dialog = page.getByRole("dialog", { name: "Inställningar" });
  await dialog.getByRole("radio", { name: /Noggrann/ }).check();
  await dialog.getByRole("button", { name: "Spara", exact: true }).click();
  await page.getByRole("button", { name: "Fråga handledaren" }).click();
  await expect(page.getByTestId("hint")).toHaveCount(2);
  expect(efforts).toEqual(["low", "high"]);
});

test("K-EDIT-02: Gör om tar tillbaka det som ångrats", async ({ page }) => {
  await draw(page, [100, 100], [300, 140]);
  await page.getByRole("button", { name: "Ångra" }).click();
  await expect(page.locator('path[data-author="student"]')).toHaveCount(0);
  await page.getByRole("button", { name: "Gör om" }).click();
  await expect(page.locator('path[data-author="student"]')).toHaveCount(1);
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+y");
  await expect(page.locator('path[data-author="student"]')).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Gör om" })).toBeDisabled();
});

test("K-PIE-01: snabbmenyn öppnas med högerklick/långt tryck och väljer med en gest", async ({ page }) => {
  const svg = page.getByTestId("page").first();
  const box = (await boxOf(svg));
  const cx = box.x + 300;
  const cy = box.y + 300;
  // Tryck och dra mot ett val, släpp: väljer (en gest).
  await page.mouse.move(cx, cy);
  await page.mouse.down({ button: "right" });
  const menu = page.getByRole("menu", { name: "Snabbmeny" });
  await expect(menu).toBeVisible();
  const eraser = (await boxOf(menu.getByRole("menuitem", { name: "Sudd" })));
  await page.mouse.move(eraser.x + eraser.width / 2, eraser.y + eraser.height / 2, { steps: 5 });
  await page.mouse.up({ button: "right" });
  await expect(menu).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Sudd" })).toHaveAttribute("aria-pressed", "true");
  // Inget penndrag blev kvar av gesten.
  await expect(page.locator('path[data-author="student"]')).toHaveCount(0);

  // Högerklick och sedan tryck på ett val.
  await page.mouse.click(cx, cy, { button: "right" });
  await expect(menu).toBeVisible();
  await menu.getByRole("menuitem", { name: "Penna Röd" }).click();
  await expect(menu).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Penna 3: Röd" })).toHaveAttribute("aria-pressed", "true");

  // Esc stänger utan val.
  await page.mouse.click(cx, cy, { button: "right" });
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
});

test("K-LSEL-01: lasso-markering flyttar och tar bort dina drag", async ({ page }) => {
  await draw(page, [100, 100], [300, 140]);
  await draw(page, [100, 400], [300, 440]);
  await page.getByRole("button", { name: "Lasso", exact: true }).click();
  const svg = page.getByTestId("page").first();
  const box = (await boxOf(svg));
  const k = box.width / 794;
  const at = (x: number, y: number) => [box.x + x * k, box.y + y * k] as const;
  const loop: [number, number][] = [[80, 380], [330, 380], [330, 460], [80, 460], [80, 382]];
  await page.mouse.move(...at(...loop[0]));
  await page.mouse.down();
  for (const p of loop.slice(1)) await page.mouse.move(...at(...p), { steps: 4 });
  await page.mouse.up();
  await expect(page.getByTestId("selection")).toHaveCount(1);

  // Dra markeringen 100 px nedåt.
  const strokes = page.locator('path[data-author="student"]');
  const before = (await boxOf(strokes.nth(1)));
  await page.mouse.move(...at(200, 420));
  await page.mouse.down();
  await page.mouse.move(...at(200, 520), { steps: 5 });
  await page.mouse.up();
  const after = (await boxOf(strokes.nth(1)));
  expect(after.y - before.y).toBeGreaterThan(80 * k);
  expect((await boxOf(strokes.nth(0))).y).toBeLessThan(before.y); // den andra raden rördes inte

  // Radera i raden under markeringen, och Ångra tar tillbaka.
  await page.getByTestId("selection-bar").getByRole("button", { name: "Radera" }).click();
  await expect(strokes).toHaveCount(1);
  await expect(page.getByTestId("selection-bar")).toHaveCount(0);
  await page.getByRole("button", { name: "Ångra" }).click();
  await expect(strokes).toHaveCount(2);
});

/** Två sidor, med ett streck längst ned på den första som är valt med lassot. */
async function chosenAtBottom(page: Page) {
  await page.getByRole("button", { name: "+ Ny sida" }).click();
  const pages = page.getByTestId("page");
  await expect(pages).toHaveCount(2);
  await pages.first().evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().bottom + window.scrollY - 500));
  await draw(page, [100, 1000], [300, 1040]);
  await page.getByRole("button", { name: "Lasso", exact: true }).click();
  const box = await boxOf(pages.first());
  const k = box.width / 794;
  await page.mouse.click(box.x + 200 * k, box.y + 1020 * k);
  await expect(page.locator("path.picked")).toHaveCount(1);
  const on = (i: number) => pages.nth(i).locator('path[data-author="student"]');
  return { pages, on, grab: [box.x + 200 * k, box.y + 1020 * k] as [number, number] };
}

test("K-LASSO-13: det valda dras till nästa sida, som får en ram, och Ångra lägger tillbaka det i ett steg", async ({ page }) => {
  const { pages, on, grab } = await chosenAtBottom(page);
  const was = await on(0).getAttribute("d");
  const receiving = page.locator(".page-slot.receiving");
  await page.mouse.move(...grab);
  await page.mouse.down();
  await page.mouse.move(grab[0] + 50, grab[1] + 40, { steps: 3 });
  await expect(receiving).toHaveCount(0);
  await page.mouse.move(grab[0] + 50, grab[1] + 300, { steps: 6 });
  await expect(receiving.getByTestId("page")).toHaveAttribute("data-page-index", "1");
  await expect(page.getByTestId("selection-bar")).toHaveCount(0);
  // Det syns ovanpå nästa sida medan det dras.
  await expect(page.locator(".page-wrap.carrying .page")).toHaveCSS("overflow", "visible");
  const held = await boxOf(on(0));
  await page.mouse.up();
  await expect(on(0)).toHaveCount(0);
  await expect(on(1)).toHaveCount(1);
  await expect(receiving).toHaveCount(0);
  // Det ligger där det släpptes, är fortfarande valt, och går att dra vidare.
  const dropped = await boxOf(on(1));
  expect(Math.hypot(dropped.x - held.x, dropped.y - held.y)).toBeLessThan(2);
  await expect(on(1)).toHaveClass(/picked/);
  await expect(page.getByTestId("selection-bar")).toBeVisible();
  await page.mouse.move(grab[0] + 50, grab[1] + 300);
  await page.mouse.down();
  await page.mouse.move(grab[0] + 50, grab[1] + 340, { steps: 3 });
  await page.mouse.up();
  expect((await boxOf(on(1))).y - dropped.y).toBeGreaterThan(30);
  await page.getByRole("button", { name: "Ångra" }).click();
  await page.getByRole("button", { name: "Ångra" }).click();
  await expect(on(1)).toHaveCount(0);
  await expect(on(0)).toHaveAttribute("d", was!);
  await page.getByRole("button", { name: "Gör om" }).click();
  await expect(on(1)).toHaveCount(1);
  // Kvar efter omladdning.
  await page.waitForTimeout(1200);
  await page.reload();
  await expect(pages).toHaveCount(2);
  await expect(on(1)).toHaveCount(1);
});

test("K-LASSO-13: Esc avbryter draget, och inget halvvägs sparas", async ({ page }) => {
  const { pages, on, grab } = await chosenAtBottom(page);
  const was = await on(0).getAttribute("d");
  await page.waitForTimeout(1000);
  await page.mouse.move(...grab);
  await page.mouse.down();
  await page.mouse.move(grab[0], grab[1] + 300, { steps: 6 });
  await page.keyboard.press("Escape");
  await expect(on(0)).toHaveAttribute("d", was!);
  await page.mouse.move(grab[0], grab[1] + 250, { steps: 3 });
  await page.mouse.up();
  await expect(on(0)).toHaveAttribute("d", was!);
  await expect(on(0)).toHaveClass(/picked/);
  await expect(on(1)).toHaveCount(0);
  // Laddas sidan om mitt i ett drag ligger strecket där det låg.
  await page.mouse.move(...grab);
  await page.mouse.down();
  await page.mouse.move(grab[0], grab[1] + 300, { steps: 6 });
  await page.waitForTimeout(1200);
  await page.reload();
  await expect(pages).toHaveCount(2);
  await expect(on(0)).toHaveAttribute("d", was!);
});

test("K-LASSO-12/13: nedanför sista sidan skapas en ny, vid kanten scrollar det, och det som sticker ut snäpper in", async ({ page }) => {
  const { pages, on } = await chosenAtBottom(page);
  const main = page.locator("main.pages");
  const at = async (i: number) => boxOf(on(i));
  // Över kanten men med mest kvar: snäpper in på samma sida.
  const first = await at(0);
  const page0 = await boxOf(pages.first());
  const [gx, gy] = [first.x + first.width / 2, first.y + first.height / 2];
  await page.mouse.move(gx, gy);
  await page.mouse.down();
  await page.mouse.move(gx, page0.y + page0.height - 6, { steps: 5 });
  await page.mouse.up();
  const s = await at(0);
  expect(s.y + s.height).toBeLessThanOrEqual(page0.y + page0.height);

  // Håll still vid skärmens underkant: det scrollar förbi sida 2, till en ny.
  await page.mouse.move(s.x + s.width / 2, s.y + s.height / 2);
  await page.mouse.down();
  const over = await main.evaluate((el) => el.scrollHeight - el.clientHeight);
  await page.mouse.move(s.x + s.width / 2, 890, { steps: 8 });
  const add = page.getByRole("button", { name: "+ Ny sida" });
  await expect(add).toHaveClass(/receiving/, { timeout: 10_000 });
  // Det som sticker ut gör inte sidorna högre.
  expect(await main.evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(over);
  await page.mouse.up();
  await expect(pages).toHaveCount(3);
  await expect(on(2)).toHaveCount(1);
  await expect(on(0)).toHaveCount(0);
  const page2 = await boxOf(pages.nth(2));
  expect((await at(2)).y).toBeGreaterThanOrEqual(page2.y);
  await expect(on(2)).toBeInViewport();
  await page.getByRole("button", { name: "Ångra" }).click();
  await expect(pages).toHaveCount(2);
  await expect(on(0)).toHaveCount(1);
});

test("K-LASSO-13: blocket sparas igen om det öppnas på nytt mitt i ett drag, eller om lyftet går förlorat", async ({ page }) => {
  const { pages, on, grab } = await chosenAtBottom(page);
  const was = await on(0).getAttribute("d");
  await page.waitForTimeout(1000);
  /** Kör i appens egen store. */
  const store = (what: "reopen" | "carrying") =>
    page.evaluate(async (what) => {
      const path = "/src/store.ts";
      const { useStore } = await import(/* @vite-ignore */ path);
      const s = useStore.getState();
      if (what === "reopen") await s.openNotebook(s.notebook.id);
      return useStore.getState().carry !== null;
    }, what);
  await page.mouse.move(...grab);
  await page.mouse.down();
  await page.mouse.move(grab[0], grab[1] + 300, { steps: 4 });
  expect(await store("carrying")).toBe(true);
  expect(await store("reopen")).toBe(false);
  await page.mouse.up();
  await expect(on(0)).toHaveAttribute("d", was!);

  // Lyftet kommer aldrig: nästa tryck lägger tillbaka det, och ett andra finger gör det inte.
  await page.mouse.click(...grab);
  await expect(page.locator("path.picked")).toHaveCount(1);
  const send = (name: string, id: number, isPrimary: boolean, y: number) =>
    pages.first().evaluate(
      (svg, [name, id, isPrimary, x, y]) => {
        svg.setPointerCapture = () => undefined;
        svg.dispatchEvent(new PointerEvent(String(name), { pointerId: Number(id), pointerType: "touch", isPrimary: !!isPrimary, bubbles: true, button: 0, buttons: 1, clientX: Number(x), clientY: Number(y) }));
      },
      [name, id, isPrimary, grab[0], y] as const,
    );
  await send("pointerdown", 20, true, grab[1]);
  await send("pointermove", 20, true, grab[1] + 200);
  await send("pointerdown", 21, false, grab[1] - 200);
  expect(await store("carrying")).toBe(true);
  await send("pointerdown", 22, true, grab[1] - 200);
  expect(await store("carrying")).toBe(false);
  await expect(on(0)).toHaveAttribute("d", was!);
});

test("K-LASSO-13: pennan och fingret drar också till nästa sida", async ({ page }) => {
  for (const type of ["touch", "pen"]) {
    const { pages, on, grab } = await chosenAtBottom(page);
    await pages.first().evaluate(
      (svg, [type, x, y]) => {
        svg.setPointerCapture = () => undefined;
        const send = (name: string, py: number) =>
          svg.dispatchEvent(
            new PointerEvent(name, { pointerId: 9, pointerType: String(type), isPrimary: true, bubbles: true, button: 0, buttons: name === "pointerup" ? 0 : 1, pressure: 0.5, clientX: Number(x), clientY: py }),
          );
        send("pointerdown", Number(y));
        for (let i = 1; i <= 6; i++) send("pointermove", Number(y) + i * 50);
        send("pointerup", Number(y) + 300);
      },
      [type, ...grab],
    );
    await expect(on(1)).toHaveCount(1);
    await expect(on(0)).toHaveCount(0);
    if (type === "touch") {
      await page.getByRole("button", { name: /^Penna 1/ }).click();
      await page.evaluate(() => indexedDB.databases().then((dbs) => dbs.forEach((d) => indexedDB.deleteDatabase(d.name!))));
      await page.reload();
      await expect(pages).toHaveCount(1);
    }
  }
});

/** Falsk Google-inloggning och Drive, så att sparandet kan testas utan konto. */
async function mockGoogle(page: Page) {
  const uploads: { method: string; url: string; body: string }[] = [];
  await page.route("https://accounts.google.com/gsi/client", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: `window.google = { accounts: { oauth2: { initTokenClient: (c) => ({
        requestAccessToken: () => setTimeout(() => c.callback({ access_token: "tok", expires_in: 3600 }), 0) }) } } };`,
    }),
  );
  await page.route("https://www.googleapis.com/**", async (route) => {
    const req = route.request();
    const url = req.url();
    const body = req.postDataBuffer()?.toString("latin1") ?? "";
    expect(req.headers()["authorization"]).toBe("Bearer tok");
    if (url.includes("/upload/")) {
      uploads.push({ method: req.method(), url, body });
      const isDoc = body.includes("application/vnd.google-apps.document");
      return route.fulfill({
        json: isDoc ? { id: "doc1", webViewLink: "https://docs.google.com/document/d/doc1/edit" } : { id: "json1" },
      });
    }
    if (url.includes("alt=media")) {
      return route.fulfill({
        json: { id: "nb-drive", title: "fysik_261201_lab", pages: [{ id: "p1", elements: [] }], updatedAt: 1, round: 0, lastAskAt: 0 },
      });
    }
    if (req.method() === "GET" && url.includes("appProperties")) {
      return route.fulfill({ json: { files: [{ id: "json9", name: "fysik_261201_lab.themat.json", modifiedTime: "2026-12-01T10:00:00Z" }] } });
    }
    if (req.method() === "GET") return route.fulfill({ json: { files: [] } }); // ingen mapp än
    if (req.method() === "POST") return route.fulfill({ json: { id: "folder1" } }); // skapa mappen
    return route.fulfill({ status: 204, body: "" });
  });
  return uploads;
}

test("K-SAVE-02: Spara i Google Docs skapar dokument och JSON i mappen Themat med rätt filnamn", async ({ page }) => {
  // Körs efter beforeEach-skriptet och vinner därför vid omladdning.
  await page.addInitScript(() =>
    localStorage.setItem("themat.settings", JSON.stringify({ apiKey: "sk-ant-test", googleClientId: "test.apps.googleusercontent.com" })),
  );
  await page.reload();
  const uploads = await mockGoogle(page);
  await draw(page, [100, 100], [300, 140]);

  await menuItem(page, "Spara");
  const dialog = page.getByRole("dialog", { name: "Spara" });
  await dialog.getByLabel("Ämne").selectOption("matte");
  await dialog.getByLabel("Rubrik").fill("uppgift");
  await expect(dialog.getByTestId("file-name")).toHaveText(/^matte_\d{6}_uppgift$/);
  const name = await dialog.getByTestId("file-name").textContent();
  await dialog.getByRole("button", { name: "Spara i Google Docs" }).click();

  await expect(page.getByRole("status").filter({ hasText: "Sparat i Google Drive" })).toBeVisible({ timeout: 15000 });
  await expect(page.getByRole("link", { name: "Öppna i Google Docs" })).toHaveAttribute("href", /docs\.google\.com/);

  expect(uploads).toHaveLength(2);
  expect(uploads[0].body).toContain(`"name":"${name}"`);
  expect(uploads[0].body).toContain('"parents":["folder1"]');
  expect(uploads[0].body).toContain("wordprocessingml"); // Word-fil som Drive gör om till Google Docs
  expect(uploads[1].body).toContain(`"name":"${name}.themat.json"`);
  expect(uploads[1].body).toContain('"author":"student"');
  // Blocket får rubriken från rutan
  await expect(page.getByLabel("Välj block").locator('optgroup[label="Matte"] option')).toHaveText(/^uppgift · /);
});

test("K-SAVE-03: Från Drive öppnar ett sparat block", async ({ page }) => {
  // Körs efter beforeEach-skriptet och vinner därför vid omladdning.
  await page.addInitScript(() =>
    localStorage.setItem("themat.settings", JSON.stringify({ apiKey: "sk-ant-test", googleClientId: "test.apps.googleusercontent.com" })),
  );
  await page.reload();
  await mockGoogle(page);
  await menuItem(page, "Från Drive");
  await page.getByRole("button", { name: /fysik_261201_lab/ }).click();
  await expect(page.getByLabel("Välj block")).toContainText("Lab · 1 dec.");
});

test("K-SAVE-04: utskrift med filnamnet som förslag", async ({ page }) => {
  await page.evaluate(() => {
    (window as unknown as { printedTitle: string }).printedTitle = "";
    window.print = () => {
      (window as unknown as { printedTitle: string }).printedTitle = document.title;
    };
  });
  await menuItem(page, "Spara");
  const dialog = page.getByRole("dialog", { name: "Spara" });
  await dialog.getByLabel("Ämne").selectOption("fysik");
  await dialog.getByLabel("Rubrik").fill("labb 2");
  await dialog.getByRole("button", { name: "Skriv ut / PDF" }).click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { printedTitle: string }).printedTitle))
    .toMatch(/^fysik_\d{6}_labb-2$/);
});

test("K-SAVE-05: Spara som fil och Öppna fil ger tillbaka blocket med dragen", async ({ page }) => {
  await page.evaluate(() => {
    delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker;
  });
  await draw(page, [100, 100], [300, 140]);
  await draw(page, [100, 200], [300, 240]);
  await menuItem(page, "Spara");
  const dialog = page.getByRole("dialog", { name: "Spara" });
  await dialog.getByLabel("Ämne").selectOption("matte");
  await dialog.getByLabel("Rubrik").fill("ekvationer");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    dialog.getByRole("button", { name: "Spara som fil" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^matte_\d{6}_ekvationer\.themat\.json$/);
  const path = await download.path();

  // Radera blocket lokalt och öppna filen igen.
  page.on("dialog", (d) => void d.accept());
  await menuItem(page, "Radera block");
  await expect(page.locator('path[data-author="student"]')).toHaveCount(0);
  await page.getByTestId("notebook-input").setInputFiles(path);
  await expect(page.locator('path[data-author="student"]')).toHaveCount(2);
  await expect(page.getByLabel("Välj block")).toContainText(/ekvationer · \d/);
});

test("K-FOLDER-01: blocken synkas till en mapp, ett block per mapp och en fil per sida", async ({ page }) => {
  // Den riktiga mappväljaren kan inte styras i ett test, så vi använder webbläsarens privata filsystem.
  await page.addInitScript(() => {
    (window as unknown as { showDirectoryPicker: () => Promise<FileSystemDirectoryHandle> }).showDirectoryPicker =
      async () => (await navigator.storage.getDirectory()).getDirectoryHandle("Themat", { create: true });
  });
  await page.reload();
  await expect(page.getByTestId("page")).toHaveCount(1);
  // Läser mappens innehåll: { blockmapp: { fil: innehåll } }.
  const tree = () =>
    page.evaluate(async () => {
      const root = await (await navigator.storage.getDirectory()).getDirectoryHandle("Themat", { create: true });
      const out: Record<string, Record<string, string>> = {};
      for await (const d of root.values()) {
        if (d.kind !== "directory") continue;
        try {
          const files: Record<string, string> = {};
          for await (const f of (d as FileSystemDirectoryHandle).values()) {
            files[f.name] = await (await (f as FileSystemFileHandle).getFile()).text();
          }
          out[d.name] = files;
        } catch {
          // mappen togs bort medan vi läste: hoppa över
        }
      }
      return out;
    });

  await draw(page, [100, 100], [300, 140]);
  await menuItem(page, "Inställningar");
  await page.getByRole("button", { name: "Välj mapp…" }).click();
  await expect(page.getByTestId("folder-name")).toHaveText("Themat");
  await page.getByRole("button", { name: "Avbryt" }).click();
  await expect.poll(async () => Object.keys(await tree())).toEqual(["Mitt block"]);
  const t = await tree();
  expect(Object.keys(t["Mitt block"]).sort()).toEqual(["block.json", "sida-1.json"]);
  expect(JSON.parse(t["Mitt block"]["sida-1.json"]).elements).toHaveLength(1);

  // Ny sida ger en ny fil, och ett namnbyte byter namn på mappen.
  await page.getByRole("button", { name: "+ Ny sida" }).click();
  await menuItem(page, "Ämne och rubrik");
  const label = page.getByRole("dialog", { name: "Ämne och rubrik" });
  await label.getByRole("button", { name: "Matte" }).click();
  await label.getByLabel("Rubrik").fill("Bråk");
  await label.getByRole("button", { name: "Klar" }).click();
  const name = `matte_${yymmdd(new Date())}_bråk`;
  await expect.poll(async () => Object.keys(await tree())).toEqual([name]);
  await expect
    .poll(async () => Object.keys((await tree())[name] ?? {}).sort())
    .toEqual(["block.json", "sida-1.json", "sida-2.json"]);

  // Ett block som läggs i mappen utifrån (t.ex. från en annan dator) dyker upp efter omladdning.
  await page.evaluate(async () => {
    const root = await (await navigator.storage.getDirectory()).getDirectoryHandle("Themat");
    const dir = await root.getDirectoryHandle("fysik_261201_lab", { create: true });
    const write = async (name: string, data: unknown) => {
      const w = await (await dir.getFileHandle(name, { create: true })).createWritable();
      await w.write(JSON.stringify(data));
      await w.close();
    };
    await write("sida-1.json", { id: "p1", elements: [] });
    await write("block.json", {
      format: "themat-block", version: 1, id: "ext-1", title: "fysik_261201_lab",
      updatedAt: Date.now(), round: 0, lastAskAt: 0, pages: ["sida-1.json"],
    });
  });
  await page.reload();
  await expect
    .poll(async () => (await page.getByLabel("Välj block").locator("option").allTextContents()).sort())
    .toEqual([expect.stringMatching(/^Bråk · /), expect.stringMatching(/^Lab · 1 dec\./)]);

  // Raderas en blockmapp utifrån försvinner blocket ur appen.
  await page.evaluate(async () => {
    const root = await (await navigator.storage.getDirectory()).getDirectoryHandle("Themat");
    await root.removeEntry("fysik_261201_lab", { recursive: true });
  });
  await page.reload();
  await expect(page.getByLabel("Välj block").locator("option")).toHaveCount(1);

  // Radera blocket i appen tar bort mappen.
  page.once("dialog", (d) => void d.accept());
  await menuItem(page, "Radera block");
  await expect.poll(async () => Object.keys(await tree()).includes(name)).toBe(false);
  // Det nya tomma blocket som skapas i stället sparas också i mappen.
  await expect.poll(async () => Object.keys(await tree())).toHaveLength(1);
});

test("K-PAGE-03: en sida kan raderas och tas tillbaka med Ångra", async ({ page }) => {
  await draw(page, [100, 100], [300, 140]); // på sida 1
  await expect(page.locator('path[data-author="student"]')).toHaveCount(1);
  await page.getByRole("button", { name: "+ Ny sida" }).click();
  await expect(page.getByTestId("page")).toHaveCount(2);
  // Tom sida raderas utan fråga.
  await page.getByRole("button", { name: "Radera sida 2" }).click();
  await expect(page.getByTestId("page")).toHaveCount(1);
  // Enda sidan, med innehåll: frågar och tömmer den.
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Radera sida 1" }).click();
  await expect(page.locator('path[data-author="student"]')).toHaveCount(0);
  await page.getByRole("button", { name: "Ångra" }).click();
  await expect(page.locator('path[data-author="student"]')).toHaveCount(1);
});

test("K-ROT-01: Rotera vrider skärmen eller visar kortkommandot", async ({ page }) => {
  await menuItem(page, "Rotera");
  await expect(page.getByRole("status").filter({ hasText: /Ctrl \+ Shift|vreds/ })).toBeVisible();
});

test("K-FS-01: Helskärm-knappen slår på och av helskärm", async ({ page }) => {
  await menuItem(page, "Helskärm");
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true);
  await menuItem(page, "Lämna helskärm");
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(false);
});

test("K-RULER-01: streck längs linjalen blir raka, och den flyttas med musen", async ({ page }) => {
  await page.getByRole("button", { name: "Linjal" }).click();
  const ruler = page.getByTestId("ruler");
  await expect(ruler).toBeVisible();
  await expect(page.getByTestId("ruler-angle")).toHaveText("0°");
  const strokes = page.locator('path[data-author="student"]');

  const svg = page.getByTestId("page").first();
  const box = await boxOf(svg);
  // Inga knappar för färdiga linjer: man ritar längs kanten.
  await expect(ruler.getByRole("button")).toHaveCount(1);

  // Ett snett handritat drag nära kanten blir rakt längs kanten.
  const k = box.width / 794;
  const edgeY = await ruler.evaluate((g) => (g as SVGGElement).getBoundingClientRect().top);
  const startY = (edgeY - box.y) / k - 12;
  await draw(page, [150, startY], [400, startY - 15]);
  await expect(strokes).toHaveCount(1);
  const edge = (await boxOf(strokes.first()));
  expect(edge.height).toBeLessThan(8);
  expect(edge.width).toBeGreaterThan(240 * k);

  // Dra i bandet flyttar linjalen; vredet roterar den.
  const band = (await boxOf(ruler.locator(".ruler-band")));
  const before = await ruler.getAttribute("transform");
  const y0 = edgeY + 30 * k;
  await page.mouse.move(box.x + 720 * k, y0);
  await page.mouse.down();
  await page.mouse.move(box.x + 720 * k, y0 + 80, { steps: 5 });
  await page.mouse.up();
  expect(await ruler.getAttribute("transform")).not.toBe(before);
  expect(band.width).toBeGreaterThan(0);
  await expect(strokes).toHaveCount(1);
  const knob = (await boxOf(ruler.locator(".ruler-knob circle")));
  const kx = knob.x + knob.width / 2;
  const ky = knob.y + knob.height / 2;
  await page.mouse.move(kx, ky);
  await page.mouse.down();
  await page.mouse.move(kx + 40, ky + 120, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByTestId("ruler-angle")).not.toHaveText("0°");

  // Stäng.
  await ruler.getByRole("button", { name: "Stäng linjalen" }).click();
  await expect(ruler).toHaveCount(0);
});

test("K-RULER-02: två fingrar flyttar och roterar linjalen utan att rita", async ({ page }) => {
  await page.getByRole("button", { name: "Linjal" }).click();
  const ruler = page.getByTestId("ruler");
  const svg = page.getByTestId("page").first();
  const box = (await boxOf(svg));
  const k = box.width / 794;
  const top = await ruler.evaluate((g) => (g as SVGGElement).getBoundingClientRect().top);
  const y = top + 25 * k;
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", pts: [number, number][]) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: pts.map(([x, yy], id) => ({ x, y: yy, id, radiusX: 4, radiusY: 4, force: 1 })),
    });
  // Två fingrar på bandet, ena fingret vrids runt det andra.
  const a: [number, number] = [box.x + 300 * k, y];
  await touch("touchStart", [a, [box.x + 500 * k, y]]);
  for (let i = 1; i <= 10; i++) {
    const t = (i / 10) * (Math.PI / 6); // 30°
    await touch("touchMove", [a, [a[0] + 200 * k * Math.cos(t), a[1] + 200 * k * Math.sin(t)]]);
  }
  await touch("touchEnd", []);
  const angle = Number(await ruler.getAttribute("data-angle"));
  expect(angle).toBeGreaterThanOrEqual(27);
  expect(angle).toBeLessThanOrEqual(33);
  await expect(page.locator('path[data-author="student"]')).toHaveCount(0);
  await expect(page.getByRole("menu", { name: "Snabbmeny" })).toHaveCount(0);
});

test("K-PIE-02: långt tryck med pennan lämnar ingen prick när menyn öppnas efter att pennan lyfts", async ({ page }) => {
  const svg = page.getByTestId("page").first();
  await expect(svg).toBeVisible();
  const box = (await boxOf(svg));
  const x = box.x + 300;
  const y = box.y + 300;
  const cdp = await page.context().newCDPSession(page);
  const pen = (type: "mousePressed" | "mouseReleased" | "mouseMoved", dx = 0) =>
    cdp.send("Input.dispatchMouseEvent", {
      type,
      x: x + dx,
      y,
      button: "left",
      buttons: type === "mouseReleased" ? 0 : 1,
      clickCount: 1,
      pointerType: "pen",
      force: 0.5,
    });
  await pen("mousePressed");
  await pen("mouseMoved", 1);
  await pen("mouseReleased", 1);
  const strokes = page.locator('path[data-author="student"]');
  await expect(strokes).toHaveCount(1);
  // Menyn kommer efter lyftet (som på Chromebook): pricken försvinner, och Ångra har inget att ångra.
  await svg.evaluate(
    (el, [cx, cy]) => el.dispatchEvent(new MouseEvent("contextmenu", { clientX: cx, clientY: cy, bubbles: true, cancelable: true })),
    [x, y],
  );
  await expect(page.getByRole("menu", { name: "Snabbmeny" })).toBeVisible();
  await expect(strokes).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Ångra" })).toBeDisabled();

  // En vanlig prick utan meny ligger kvar.
  await pen("mousePressed");
  await pen("mouseReleased");
  await expect(strokes).toHaveCount(1);
});

test("K-PIE-03: på iPad öppnar ett stilla finger snabbmenyn, en stilla penna gör det inte", async ({ page }) => {
  const svg = page.getByTestId("page").first();
  await expect(svg).toBeVisible();
  const box = (await boxOf(svg));
  const x = box.x + 300;
  const y = box.y + 300;
  const cdp = await page.context().newCDPSession(page);
  const pen = (type: "mousePressed" | "mouseReleased" | "mouseMoved", dx = 0) =>
    cdp.send("Input.dispatchMouseEvent", {
      type,
      x: x + dx,
      y,
      button: "left",
      buttons: type === "mouseReleased" ? 0 : 1,
      clickCount: 1,
      pointerType: "pen",
      force: 0.5,
    });
  // iPad skickar inget contextmenu: blockera det, så att bara appens egen mätning kan öppna menyn.
  await page.evaluate(() => window.addEventListener("contextmenu", (e) => e.stopImmediatePropagation(), true));
  const menu = page.getByRole("menu", { name: "Snabbmeny" });

  // Pennan står still en sekund mitt i skrivandet: ingen meny, strecket blir kvar.
  await pen("mousePressed");
  await pen("mouseMoved", 2);
  await page.waitForTimeout(1000);
  await pen("mouseMoved", 30);
  await pen("mouseReleased", 30);
  await expect(menu).toHaveCount(0);
  await expect(page.locator('path[data-author="student"]')).toHaveCount(1);

  // Ett finger som hålls still öppnar menyn (fingret ritar inte när pennan använts).
  const touch = (type: "touchStart" | "touchEnd") =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x: x + 50, y: y + 100, id: 1 }],
    });
  await touch("touchStart");
  await expect(menu).toBeVisible();
  await touch("touchEnd");
  await expect(menu).toBeVisible();
  await expect(page.locator('path[data-author="student"]')).toHaveCount(1);
});

test("K-TOUCH-01: sidan tar själv emot beröring (iOS gester stör inte), knappar i sidan går att trycka på", async ({ page }) => {
  const svg = page.getByTestId("page").first();
  await expect(svg).toBeVisible();
  const box = (await boxOf(svg));
  await page.evaluate(() => {
    const w = window as unknown as { __prevented: boolean[] };
    w.__prevented = [];
    window.addEventListener("touchstart", (e) => w.__prevented.push(e.defaultPrevented));
  });
  const cdp = await page.context().newCDPSession(page);
  const tap = async (x: number, y: number) => {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id: 1 }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  const prevented = () => page.evaluate(() => (window as unknown as { __prevented: boolean[] }).__prevented);

  await tap(box.x + 200, box.y + 200);
  expect(await prevented()).toEqual([true]);

  // Linjalens kryss: beröringen lämnas åt webbläsaren, så att trycket blir ett klick.
  await page.getByRole("button", { name: "Linjal" }).click();
  const btn = (await boxOf(page.getByRole("button", { name: "Stäng linjalen" })));
  await tap(btn.x + btn.width / 2, btn.y + btn.height / 2);
  expect((await prevented()).at(-1)).toBe(false);
  await expect(page.getByTestId("ruler")).toHaveCount(0);

  // Bläddra: webbläsaren scrollar själv.
  await menuItem(page, "Bläddra");
  await tap(box.x + 200, box.y + 600);
  expect((await prevented()).at(-1)).toBe(false);
});

test("K-TOOLBAR-01: lugn verktygsrad på en rad i 1366×768, inget flyttas", async ({ page }) => {
  await checkCalmToolbar(page);
});

test("K-TOOLBAR-04: menyn i lassoraden ligger inne på skärmen även längst ned", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 600 });
  await draw(page, [100, 420], [300, 430]);
  const bar = await lassoAround(page, [[80, 390], [330, 390], [330, 460], [80, 460], [80, 392]]);
  await page.evaluate(() => window.scrollTo(0, 0));
  const button = bar.getByRole("button", { name: "Zooma" });
  const menu = page.getByRole("menu", { name: "Zooma" });
  // Knappen vid nederkanten: menyn ligger ovanför den.
  const b0 = await boxOf(button);
  await page.setViewportSize({ width: 1024, height: Math.ceil(b0.y + b0.height + 12) });
  await button.click();
  await expect(menu).toBeVisible();
  const [m, b] = [await boxOf(menu), await boxOf(button)];
  expect(m.y).toBeGreaterThanOrEqual(0);
  expect(m.y + m.height).toBeLessThanOrEqual(b.y);
});

test("K-TOOLBAR-03: en rad på alla bredder, och felmeddelandet syns under den", async ({ page }) => {
  await checkOneRow(page);
  await page.route("https://api.anthropic.com/**", (route) => route.fulfill({ status: 500, json: {} }));
  await page.setViewportSize({ width: 700, height: 800 });
  await draw(page, [100, 100], [300, 140]);
  // På 700 ligger Fråga under Mer.
  await page.getByRole("button", { name: "Mer", exact: true }).click();
  await page.getByRole("menuitem", { name: "Fråga handledaren" }).click();
  const error = page.getByRole("alert");
  await expect(error).toBeVisible({ timeout: 20_000 });
  await page.evaluate(() => window.scrollTo(0, 600));
  const bar = await boxOf(page.locator("header.toolbar"));
  expect((await boxOf(error)).y).toBeGreaterThanOrEqual(bar.y + bar.height);
  // Även om raden någon gång blir högre.
  await page.addStyleTag({ content: "header.toolbar { min-height: 100px; }" });
  await expect.poll(async () => (await boxOf(error)).y).toBeGreaterThanOrEqual(100);
});

test("K-PEN-01: tre pennor med egen färg och tjocklek, och valet finns kvar efter omladdning", async ({ page }) => {
  const pen = (n: number) => page.getByRole("button", { name: new RegExp(`^Penna ${n}:`) });
  const panel = page.getByRole("dialog", { name: "Färg och tjocklek" });
  const palette = page.getByRole("button", { name: "Färg och tjocklek", exact: true });
  await expect(pen(1)).toHaveAccessibleName("Penna 1: Svart");
  await expect(pen(2)).toHaveAccessibleName("Penna 2: Blå");
  await expect(pen(3)).toHaveAccessibleName("Penna 3: Röd");

  // Ett streck i mellan för att jämföra med.
  await draw(page, [100, 200], [400, 200]);
  const strokes = page.locator('path[data-author="student"]');
  const thickness = (i: number) => strokes.nth(i).evaluate((p) => (p as SVGPathElement).getBBox().height);
  const thin = await thickness(0);

  // Paletten ändrar den senast valda pennan utan att byta verktyg.
  await page.getByRole("button", { name: "Sudd" }).click();
  await palette.click();
  await panel.getByRole("button", { name: "Grön" }).click();
  await panel.getByRole("button", { name: "Tjock" }).click();
  await expect(pen(1)).toHaveAccessibleName("Penna 1: Grön");
  await expect(page.getByRole("button", { name: "Sudd" })).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");

  // Ett tryck tar pennan, ett till öppnar rutan för just den.
  await pen(1).click();
  await expect(panel).toHaveCount(0);
  await draw(page, [100, 400], [400, 400]);
  await expect(strokes.nth(1)).toHaveAttribute("fill", "#15803d");
  expect(await thickness(1)).toBeGreaterThan(thin * 1.4);
  await pen(1).click();
  await expect(panel).toBeVisible();
  await page.keyboard.press("Escape");

  // Snabbmenyns röda penna är penna 3, med sin egen tjocklek.
  const box = await boxOf(page.getByTestId("page").first());
  await page.mouse.click(box.x + 500, box.y + 600, { button: "right" });
  // Snabbmenyns pennor ser ut som i raden, med färg och tjocklek.
  const first = page.getByRole("menuitem", { name: "Penna Grön" }).locator(".pen-mark i");
  await expect(first).toHaveCSS("background-color", "rgb(21, 128, 61)");
  expect((await boxOf(first)).height).toBeGreaterThan(5);
  await page.getByRole("menu", { name: "Snabbmeny" }).getByRole("menuitem", { name: "Penna Röd" }).click();
  await expect(pen(3)).toHaveAttribute("aria-pressed", "true");

  await page.reload();
  await expect(pen(1)).toHaveAccessibleName("Penna 1: Grön");
  await palette.click();
  await panel.getByRole("button", { name: "Återställ" }).click();
  await expect(pen(1)).toHaveAccessibleName("Penna 1: Svart");
});

test("K-PEN-02: egen färg väljs fritt, en ljus ger en varning och turkos går inte att välja", async ({ page }) => {
  const pen = page.getByRole("button", { name: /^Penna 1:/ });
  await page.getByRole("button", { name: "Färg och tjocklek", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "Färg och tjocklek" });
  await panel.getByRole("button", { name: "Lägg till egen färg 1" }).click();
  await panel.getByLabel("Egen färg", { exact: false }).locator("visible=true").last().fill("#facc15");
  await expect(panel.getByRole("alert")).toContainText("ljus");
  await panel.getByRole("button", { name: "Gör mörkare" }).click();
  await expect(panel.getByRole("alert")).toHaveCount(0);
  // Det man skriver under Värden står kvar, och fältet går att tömma.
  await panel.getByText("Värden").click();
  const h = panel.getByLabel("H", { exact: true });
  await h.fill("");
  await expect(h).toHaveValue("");
  await h.pressSequentially("17");
  await expect(h).toHaveValue("17");
  await panel.locator('input[type="color"]').fill("#0f766e");
  await expect(panel.getByRole("button", { name: "Använd", exact: true })).toBeDisabled();
  await panel.locator('input[type="color"]').fill("#facc15");
  await panel.getByRole("button", { name: "Använd ändå" }).click();
  await expect(pen).toHaveAccessibleName("Penna 1: Egen färg");
  await expect(panel.getByRole("button", { name: "Egen färg 1" })).toHaveAttribute("aria-pressed", "true");
});

test("K-TOOLBAR-05: det man väljer under Mer kommer in efter avdelaren, och pennorna ligger still", async ({ page }) => {
  await page.setViewportSize({ width: 507, height: 800 });
  const bar = page.locator("header.toolbar");
  const play = bar.getByRole("button", { name: "Spela upp" });
  await expect(play).toBeVisible();
  const before = (await boxOf(bar.getByRole("button", { name: "Gör om" }))).x;
  await bar.getByRole("button", { name: "Mer", exact: true }).click();
  await page.getByRole("menuitem", { name: "Linjal" }).click();
  await expect(bar.getByRole("button", { name: "Linjal" })).toBeVisible();
  await expect(play).toBeHidden();
  expect((await boxOf(bar.getByRole("button", { name: "Gör om" }))).x).toBe(before);
  // Bläddra syns i raden när det är valt.
  await bar.getByRole("button", { name: "Mer", exact: true }).click();
  await page.getByRole("menuitemcheckbox", { name: "Bläddra" }).or(page.getByRole("menuitem", { name: "Bläddra" })).click();
  await expect(bar.getByRole("button", { name: "Bläddra" })).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(bar.getByRole("button", { name: "Bläddra" })).toBeVisible();
});

test("K-ZOOM-01: zooma med lassot, dubbeltryck och dra, Ctrl + hjul, och tillbaka till 100 %", async ({ page }) => {
  const svg = page.getByTestId("page").first();
  const zoom = page.getByRole("button", { name: "Zoom", exact: true });
  await expect(zoom).toHaveText("100 %");
  const w0 = (await boxOf(svg)).width;
  const pct = async () => Number((await zoom.innerText()).replace(/\D/g, ""));

  // Ring in en liten sak och välj Zooma → Anpassa till området.
  await draw(page, [500, 700], [560, 720]);
  const bar = await lassoAround(page, [[480, 680], [580, 680], [580, 740], [480, 740], [480, 682]]);
  await bar.getByRole("button", { name: "Zooma" }).click();
  await page.getByRole("menu", { name: "Zooma" }).getByRole("menuitem", { name: "Anpassa till området" }).click();
  expect(await pct()).toBeGreaterThanOrEqual(300);
  const stroke = await boxOf(page.locator('path[data-author="student"]').first());
  const vp = page.viewportSize()!;
  expect(stroke.x).toBeGreaterThan(0);
  expect(stroke.x + stroke.width).toBeLessThan(vp.width);
  expect(stroke.y).toBeGreaterThan(0);
  expect(stroke.y + stroke.height).toBeLessThan(vp.height);
  await expect(page.getByTestId("selection-bar")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Penna 1/ })).toHaveAttribute("aria-pressed", "true");

  // Zoom 100 % i snabbmenyn.
  await page.mouse.click(vp.width / 2, vp.height / 2, { button: "right" });
  await page.getByRole("menu", { name: "Snabbmeny" }).getByRole("menuitem", { name: "Zoom 100 %" }).click();
  await expect(zoom).toHaveText("100 %");
  expect(Math.abs((await boxOf(svg)).width - w0)).toBeLessThan(2);

  // Ett procentval: 200 %.
  await lassoAround(page, [[480, 680], [580, 680], [580, 740], [480, 740], [480, 682]]);
  await page.getByTestId("selection-bar").getByRole("button", { name: "Zooma" }).click();
  await page.getByRole("menu", { name: "Zooma" }).getByRole("menuitem", { name: "200 %" }).click();
  await expect(zoom).toHaveText("200 %");
  await zoom.click();
  await expect(zoom).toHaveText("100 %");

  const cdp = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", pts: [number, number][]) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: pts.map(([x, y], id) => ({ x, y, id, radiusX: 4, radiusY: 4, force: 1 })),
    });
  // En penna har använts: då ritar fingrar inte, ett finger scrollar.
  await page.evaluate(() => window.scrollTo(0, 0));
  const box = await boxOf(svg);
  await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: box.x + 50, y: box.y + 50, button: "left", buttons: 1, clickCount: 1, pointerType: "pen", force: 0.5 });
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: box.x + 50, y: box.y + 50, button: "left", buttons: 0, clickCount: 1, pointerType: "pen" });
  const strokes = page.locator('path[data-author="student"]');
  const before = await strokes.count();

  // Två fingrar nyper inte längre.
  const cx = box.x + box.width / 2;
  const cy = box.y + 300;
  await touch("touchStart", [[cx - 75, cy]]);
  await touch("touchStart", [[cx - 75, cy], [cx + 75, cy]]);
  for (let i = 1; i <= 10; i++) await touch("touchMove", [[cx - 75 - 9 * i, cy], [cx + 75 + 9 * i, cy]]);
  await touch("touchEnd", []);
  await expect(zoom).toHaveText("100 %");

  // Dubbeltryck, håll kvar och dra nedåt: zoomar in.
  await page.waitForTimeout(400);
  await touch("touchStart", [[cx, cy]]);
  await touch("touchEnd", []);
  await touch("touchStart", [[cx, cy]]);
  for (let i = 1; i <= 10; i++) await touch("touchMove", [[cx, cy + 20 * i]]);
  await touch("touchEnd", []);
  expect(await pct()).toBeGreaterThanOrEqual(180);
  expect((await boxOf(svg)).width).toBeGreaterThan(w0 * 1.7);
  await expect(strokes).toHaveCount(before);

  // Ett finger drar åt vänster: sidorna scrollar i sidled.
  await page.waitForTimeout(400);
  const main = page.locator("main.pages");
  const left0 = await main.evaluate((m) => m.scrollLeft);
  await touch("touchStart", [[cx + 100, cy]]);
  for (let i = 1; i <= 5; i++) await touch("touchMove", [[cx + 100 - 30 * i, cy]]);
  await touch("touchEnd", []);
  expect(await main.evaluate((m) => m.scrollLeft)).toBeGreaterThan(left0 + 100);
  await expect(strokes).toHaveCount(before);

  // Dubbeltryck med pennan zoomar inte (det blir prickar).
  await zoom.click();
  await expect(zoom).toHaveText("100 %");
  for (let i = 0; i < 2; i++) {
    await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: cx, y: cy + 200, button: "left", buttons: 1, clickCount: 1, pointerType: "pen", force: 0.5 });
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: cx, y: cy + 200, button: "left", buttons: 0, clickCount: 1, pointerType: "pen" });
  }
  await expect(zoom).toHaveText("100 %");

  // Ctrl + hjul (nyp på styrplattan) zoomar sidan.
  await page.mouse.move(cx, cy);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -100);
  await page.keyboard.up("Control");
  await expect(zoom).not.toHaveText("100 %");
});

test("K-ZOOM-02: dubbeltryck med fingret zoomar till 200 % runt platsen, som står still under fingret", async ({ page }) => {
  const svg = page.getByTestId("page").first();
  const zoom = page.getByRole("button", { name: "Zoom", exact: true });
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchEnd", pts: [number, number][]) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id, radiusX: 4, radiusY: 4, force: 1 })) });
  let box = await boxOf(svg);
  // En penna har använts, så fingret ritar inte.
  await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: box.x + 50, y: box.y + 50, button: "left", buttons: 1, clickCount: 1, pointerType: "pen", force: 0.5 });
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: box.x + 50, y: box.y + 50, button: "left", buttons: 0, clickCount: 1, pointerType: "pen" });
  box = await boxOf(svg);
  const k = box.width / 794;
  const [px, py] = [550, 600];
  const tx = box.x + px * k;
  const ty = box.y + py * k;
  await page.waitForTimeout(400);
  for (let i = 0; i < 2; i++) {
    await touch("touchStart", [[tx, ty]]);
    await touch("touchEnd", []);
  }
  await expect(zoom).toHaveText("200 %");
  await page.waitForTimeout(400); // zoomen glider in
  const r = await boxOf(svg);
  const k2 = r.width / 794;
  expect(r.width).toBeGreaterThan(box.width * 1.9);
  // Platsen man tryckte på ligger kvar under fingret: papperet hoppar inte.
  expect(Math.abs(r.x + px * k2 - tx)).toBeLessThan(6);
  expect(Math.abs(r.y + py * k2 - ty)).toBeLessThan(6);
});

test("K-HELP-01: tips vid hovring (inte vid beröring) och Hjälp förklarar alla knappar", async ({ page }) => {
  const eraser = page.getByRole("button", { name: "Sudd" });
  await eraser.hover();
  const tip = page.getByRole("tooltip");
  await expect(tip).toHaveText("Sudd");
  await page.mouse.down();
  await expect(tip).toHaveCount(0);
  await page.mouse.up();

  // Beröring med fingret visar inget tips.
  await page.mouse.move(0, 400);
  const b = await boxOf(page.getByRole("button", { name: "Ångra" }));
  const cdp = await page.context().newCDPSession(page);
  const pt = [{ x: b.x + b.width / 2, y: b.y + b.height / 2, id: 0, radiusX: 4, radiusY: 4, force: 1 }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pt });
  await page.waitForTimeout(600);
  await expect(tip).toHaveCount(0);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });

  await checkHelpCoversAll(page);

  // Knappar utan egen ikon i raden visas i Hjälp som de ser ut där.
  await page.getByRole("button", { name: "Hjälp", exact: true }).click();
  await page.getByRole("button", { name: "Alla knappar" }).click();
  const row = (name: string) => page.locator(".help-list li").filter({ has: page.locator("strong", { hasText: new RegExp(`^${name}$`) }) }).locator(".help-icon");
  await expect(row("Zoom")).toHaveText("100 %");
  await expect(row("Välj block")).toHaveText("Mitt block");
});

test("K-HELP-02: Stäng syns alltid i Hjälp, och allt innehåll går att nå på iPad och telefon", async ({ page }) => {
  await page.getByRole("button", { name: "Hjälp", exact: true }).click();
  const help = page.getByRole("dialog", { name: "Hjälp" });
  const inside = async (name: string | RegExp) => {
    const b = await boxOf(help.getByRole("button", { name }));
    const { width, height } = page.viewportSize()!;
    expect(b.x >= 0 && b.y >= 0 && b.x + b.width <= width && b.y + b.height <= height, `${name} ${width}×${height}`).toBe(true);
  };
  for (const [width, height] of [[1180, 745], [820, 1106], [390, 664], [852, 330]]) {
    await page.setViewportSize({ width, height });
    await help.getByRole("button", { name: "Alla knappar" }).click();
    await inside("Stäng");
    const last = help.locator(".help-list li").last();
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport({ ratio: 1 });
    await inside("Stäng");
    await help.getByRole("button", { name: "Se hur man gör" }).click();
    await help.getByRole("button", { name: /^Raka figurer/ }).click();
    for (const name of ["Stäng", "Alla", "Pausa"]) await inside(new RegExp(`^${name}$`));
    await help.getByRole("button", { name: "Alla", exact: true }).click();
  }
});

test("K-HELP-02: Hjälp går att rulla även när fönstret görs smalt med rutan öppen", async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 1100 });
  await page.getByRole("button", { name: "Hjälp", exact: true }).click();
  const help = page.getByRole("dialog", { name: "Hjälp" });
  await help.getByRole("button", { name: "Alla knappar" }).click();
  await page.setViewportSize({ width: 375, height: 1100 });
  await page.mouse.move(180, 600);
  await page.mouse.wheel(0, 500);
  await expect.poll(() => help.locator(".help-body").evaluate((e) => e.scrollTop)).toBeGreaterThan(0);
});

test("K-HELP-03: explanogrammet i Hjälp läses upp och visar att strecket blir rakt när pennan dröjer", async ({ page }) => {
  await fakeSpeech(page, [{ lang: "sv-SE", localService: true }]);
  await page.getByRole("button", { name: "Hjälp", exact: true }).click();
  const help = page.getByRole("dialog", { name: "Hjälp" });
  await help.getByRole("button", { name: /^Raka figurer/ }).click();
  expect(await spoken(page)).toEqual(["Lyfter du pennan direkt blir böjen kvar som du ritade den."]);
  await expect(help.getByTestId("help-say")).toContainText("Lyfter du pennan direkt");
  await expect(help.getByTestId("help-hold")).toBeVisible({ timeout: 15_000 });
  await expect(help.locator('[data-id="rak-rak"]')).toBeVisible();
  await expect(help.locator('[data-id="kvar"]')).toBeVisible();
  await help.getByRole("button", { name: "Pausa" }).click();
  const said = await help.getByTestId("help-say").innerText();
  await page.waitForTimeout(500);
  await expect(help.getByTestId("help-say")).toHaveText(said);
  await page.keyboard.press("Escape");
  await expect(help).toHaveCount(0);
});

test("K-HELP-04: fokus följer med i Hjälp, Tab stannar i rutan och mikrofonen stängs av", async ({ page }) => {
  const opener = page.getByRole("button", { name: "Hjälp", exact: true });
  await opener.focus();
  await page.keyboard.press("Enter");
  const help = page.getByRole("dialog", { name: "Hjälp" });
  await expect(help.getByRole("button", { name: "Stäng", exact: true })).toBeFocused();
  const film = help.getByRole("button", { name: /^Raka figurer/ });
  await film.focus();
  await page.keyboard.press("Enter");
  await expect(help.getByRole("button", { name: "Pausa" })).toBeFocused();
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press(i % 2 ? "Shift+Tab" : "Tab");
    expect(await page.evaluate(() => !!document.activeElement?.closest(".modal.help"))).toBe(true);
  }
  await help.getByRole("button", { name: "Alla", exact: true }).click();
  await expect(film).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(opener).toBeFocused();
});

test("K-HELP-04: fokus går till Mer när Hjälp öppnades därifrån, och zoomen visas som i raden", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 700 });
  const more = page.locator(".toolbar .popover-root.end > button");
  await more.click();
  await page.getByRole("menuitem", { name: "Hjälp", exact: true }).click();
  const help = page.getByRole("dialog", { name: "Hjälp" });
  await help.getByRole("button", { name: "Alla knappar" }).click();
  await expect(help.locator(".help-icon", { hasText: "%" })).toHaveText("100 %");
  await page.keyboard.press("Escape");
  await expect(more).toBeFocused();
});

test("K-HELP-04: mikrofonen i Berätta stängs av när Hjälp öppnas", async ({ page }) => {
  await fakeVoice(page);
  await page.reload();
  await page.getByRole("button", { name: "Spela upp" }).click();
  await page.getByRole("button", { name: "Berätta", exact: true }).click();
  await page.getByRole("button", { name: "Tala in" }).click();
  await expect(page.getByRole("button", { name: "Stäng av mikrofonen" })).toBeVisible();
  await page.getByRole("button", { name: "Hjälp", exact: true }).click();
  await expect(page.getByRole("button", { name: "Tala in" })).toBeAttached();
});

test("K-AMNE-03: Nytt block frågar efter ämne och rubrik, som står överst på första sidan och i listan även efter omladdning", async ({ page }) => {
  await expect(page.getByTestId("page-header")).toHaveCount(0);
  await draw(page, [100, 100], [300, 140]);
  await menuItem(page, "Nytt block");
  const dialog = page.getByRole("dialog", { name: "Nytt block" });
  // Avbryt skapar inget.
  await dialog.getByRole("button", { name: "Avbryt" }).click();
  await expect(page.locator('path[data-author="student"]')).toHaveCount(1);

  await menuItem(page, "Nytt block");
  await expect(dialog.locator("button[aria-pressed=true]")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Matte" }).click();
  await dialog.getByLabel("Rubrik").fill("Ekvationer");
  await dialog.getByRole("button", { name: "Börja" }).click();
  await expect(dialog).toHaveCount(0);
  const header = page.getByTestId("page-header");
  await expect(header).toHaveText(/^Matte · Ekvationer · \d{1,2} \S+ \d{4}$/);

  // Pennan skriver rakt över raden, och skriften ligger överst.
  const at = (await header.boundingBox())!;
  const sheet = (await page.getByTestId("page").boundingBox())!;
  const y = ((at.y + at.height / 2 - sheet.y) * 794) / sheet.width;
  await draw(page, [40, y], [160, y]);
  await expect(page.locator('path[data-author="student"]')).toHaveCount(1);
  expect(await header.first().evaluate((h) => !!(h.compareDocumentPosition(h.closest("svg")!.querySelector('path[data-author="student"]')!) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);

  // Nya sidor får ingen rad.
  await page.getByRole("button", { name: "+ Ny sida" }).click();
  await expect(page.getByTestId("page")).toHaveCount(2);
  await expect(header).toHaveCount(1);

  const blocks = page.getByLabel("Välj block");
  await expect(blocks.locator('optgroup[label="Matte"] option')).toHaveText(/^Ekvationer · /);
  await expect(blocks.locator("optgroup").last()).toHaveAttribute("label", "Utan ämne");
  await page.waitForTimeout(700);
  await page.reload();
  await expect(header.first()).toHaveText(/^Matte · Ekvationer/);
  await expect(blocks.locator('optgroup[label="Matte"] option')).toHaveText(/^Ekvationer · /);

  // Hjälp ritar knappen med samma namn som i listan, inte filnamnet.
  await page.getByRole("button", { name: "Hjälp", exact: true }).click();
  const help = page.getByRole("dialog", { name: "Hjälp" });
  await help.getByRole("button", { name: "Alla knappar" }).click();
  await expect(help.locator(".help-icon").first()).toHaveText(/^Ekvationer · /);
  await page.keyboard.press("Escape");

  // Senaste ämnet är förvalt, och Hoppa över ger ett block utan.
  await menuItem(page, "Nytt block");
  await expect(dialog.getByRole("button", { name: "Matte" })).toHaveAttribute("aria-pressed", "true");
  await dialog.getByRole("button", { name: "Hoppa över" }).click();
  await expect(header).toHaveCount(0);
  await expect(blocks.locator('optgroup[label="Utan ämne"] option')).toHaveCount(2);

  // I utskriften är raden kvar.
  await blocks.selectOption({ label: (await blocks.locator('optgroup[label="Matte"] option').textContent())! });
  await page.emulateMedia({ media: "print" });
  await expect(header.first()).toBeVisible();
});

test("K-AMNE-04: Ämne och rubrik ändras i blocket som är öppet, med eget ämne, och Spara är ifyllt", async ({ page }) => {
  await draw(page, [100, 100], [300, 140]);
  await menuItem(page, "Ämne och rubrik");
  const dialog = page.getByRole("dialog", { name: "Ämne och rubrik" });
  await dialog.getByRole("button", { name: "Eget ämne" }).click();
  await dialog.getByLabel("Namn på ämnet").fill("Hem- och konsumentkunskap");
  await dialog.getByLabel("Rubrik").fill("Baka bröd");
  await page.keyboard.press("Enter");
  const header = page.getByTestId("page-header");
  await expect(header).toHaveText(/^Hem- och konsumentkunskap · Baka bröd · /);
  await expect(page.locator('path[data-author="student"]')).toHaveCount(1);

  await menuItem(page, "Spara");
  const save = page.getByRole("dialog", { name: "Spara" });
  await expect(save.getByTestId("file-name")).toHaveText(/^hem--och-konsumentkunskap_\d{6}_baka-bröd$/);
  await save.getByRole("button", { name: "Avbryt" }).click();

  // Det egna ämnet finns som knapp för nästa block.
  await menuItem(page, "Nytt block");
  await expect(page.getByRole("dialog").getByRole("button", { name: "Hem- och konsumentkunskap" })).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // Allt går att ta bort igen.
  await menuItem(page, "Ämne och rubrik");
  await dialog.getByRole("button", { name: "Hem- och konsumentkunskap" }).click();
  await dialog.getByLabel("Rubrik").fill("");
  await dialog.getByRole("button", { name: "Klar" }).click();
  await expect(header).toHaveCount(0);
});

test("K-AMNE-05: rutan får plats på telefon och iPad, och ämnet skickas inte till handledaren", async ({ page }) => {
  await menuItem(page, "Nytt block");
  const dialog = page.getByRole("dialog", { name: "Nytt block" });
  for (const [width, height] of [[1180, 820], [820, 1180], [390, 664], [844, 390]]) {
    await page.setViewportSize({ width, height });
    await dialog.getByRole("button", { name: "Börja" }).scrollIntoViewIfNeeded();
    const outside = await dialog.locator("button, input").evaluateAll((els, w) => els.filter((e) => e.getBoundingClientRect().left < 0 || e.getBoundingClientRect().right > w).length, width);
    expect(outside, `${width} px`).toBe(0);
    await expect(dialog.getByRole("button", { name: "Börja" })).toBeInViewport({ ratio: 1 });
  }
  await dialog.getByRole("button", { name: "Religion" }).click();
  await dialog.getByLabel("Rubrik").fill("Hemlig rubrik");
  await dialog.getByRole("button", { name: "Börja" }).click();
  await draw(page, [100, 100], [300, 140]);
  const sent: string[] = [];
  await page.route("https://api.anthropic.com/**", (route) => {
    sent.push(route.request().postData() ?? "");
    return route.abort();
  });
  await page.getByRole("button", { name: "Fråga handledaren" }).click();
  await expect.poll(() => sent.length).toBeGreaterThan(0);
  expect(sent.join()).not.toMatch(/hemlig|religion/i);

  // Bilden till handledaren saknar raden, men i dokumentet är den med.
  const ink = await page.evaluate(async () => {
    const path = "/src/tutor/snapshot.ts";
    const { renderPageCanvas } = await import(path);
    const dark = async (header?: string) => {
      const c: HTMLCanvasElement = await renderPageCanvas({ id: "p", elements: [] }, { w: 794, h: 1123, scale: 1, grid: false, header });
      return c.getContext("2d")!.getImageData(0, 0, 794, 26).data.filter((v, i) => i % 4 === 0 && v < 180).length;
    };
    return [await dark(), await dark("Religion · Hemlig rubrik")];
  });
  expect(ink[0]).toBe(0);
  expect(ink[1]).toBeGreaterThan(100);
});

/** Blocket som det ligger sparat i webbläsarens databas (idb-keyval). */
async function storedNotebook(page: Page) {
  return page.evaluate(
    () =>
      new Promise<Record<string, unknown> & { formatVersion?: number; pages: { elements: Record<string, unknown>[]; erased?: Record<string, unknown>[] }[] }>((resolve, reject) => {
        const req = indexedDB.open("keyval-store");
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const tx = req.result.transaction("keyval", "readonly").objectStore("keyval");
          const all = tx.getAll();
          all.onsuccess = () => resolve(all.result.find((v) => v && typeof v === "object" && "pages" in v));
        };
      }),
  );
}

test("K-FORMAT-01: blocket sparas i det kompakta formatet med tid för varje punkt", async ({ page }) => {
  await draw(page, [100, 200], [400, 260]);
  await expect.poll(async () => (await storedNotebook(page))?.formatVersion, { timeout: 5000 }).toBe(2);
  const stored = await storedNotebook(page);
  const s = stored.pages[0].elements[0];
  expect(s.points).toBeUndefined();
  expect(typeof s.pts).toBe("string");
  expect(typeof s.tms).toBe("string");
  expect(s.t0).toBeGreaterThan(Date.now() - 60_000);
  await page.reload();
  await expect(page.locator('path[data-author="student"]')).toHaveCount(1);
});

test("K-FORMAT-02: suddade drag finns kvar i filen med tidpunkt, och Ångra tar tillbaka", async ({ page }) => {
  await draw(page, [100, 200], [400, 200]);
  const strokes = page.locator('path[data-author="student"]');
  await expect(strokes).toHaveCount(1);
  await page.getByRole("button", { name: "Sudd" }).click();
  await draw(page, [250, 180], [250, 220]);
  await expect(strokes).toHaveCount(0);
  await expect.poll(async () => (await storedNotebook(page))?.pages[0].erased?.length ?? 0, { timeout: 5000 }).toBe(1);
  const stored = await storedNotebook(page);
  expect(stored.pages[0].elements).toHaveLength(0);
  expect(stored.pages[0].erased![0].erasedAt).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Ångra" }).click();
  await expect(strokes).toHaveCount(1);
});

test("K-PIE-04: snabbmenyn har 8 val på fasta väderstreck", async ({ page }) => {
  const box = await boxOf(page.getByTestId("page").first());
  const cx = box.x + 400;
  const cy = box.y + 400;
  await page.mouse.click(cx, cy, { button: "right" });
  const menu = page.getByRole("menu", { name: "Snabbmeny" });
  await expect(menu.getByRole("menuitem")).toHaveCount(8);
  const ring = await boxOf(menu.locator(".pie-ring"));
  const mx = ring.x + ring.width / 2;
  const my = ring.y + ring.height / 2;
  const compass = ["Penna Svart", "Penna Röd", "Gör om", "Zoom 100 %", "Sudd", "Lasso", "Ångra", "Penna Blå"];
  for (const [i, name] of compass.entries()) {
    const b = await boxOf(menu.getByRole("menuitem", { name, exact: true }));
    const deg = ((Math.atan2(b.x + b.width / 2 - mx, -(b.y + b.height / 2 - my)) * 180) / Math.PI + 360) % 360;
    const off = Math.abs(((deg - i * 45 + 540) % 360) - 180);
    expect(off, `${name} ska ligga på ${i * 45}°`).toBeLessThan(10);
  }
  for (const name of ["Markera", "Linjal"]) await expect(menu.getByRole("menuitem", { name, exact: true })).toHaveCount(0);
  await page.keyboard.press("Escape");
});

test("K-PIE-05: fingret på knappen Snabbmeny visar menyn där pennan senast var, tills fingret släpps", async ({ page }) => {
  const box = await boxOf(page.getByTestId("page").first());
  const pen = (type: string, x: number, y: number) =>
    page.evaluate(
      ([type, x, y]) => {
        const target = document.elementFromPoint(x as number, y as number) ?? document.body;
        target.dispatchEvent(
          new PointerEvent(type as string, { pointerType: "pen", pointerId: 7, clientX: x as number, clientY: y as number, bubbles: true }),
        );
      },
      [type, x, y] as const,
    );
  const menu = page.getByRole("menu", { name: "Snabbmeny" });
  const btn = page.getByRole("button", { name: "Snabbmeny", exact: true });
  const b = await boxOf(btn);
  const cx = box.x + 400;
  const cy = box.y + 420;
  // Pennan hovrar över sidan.
  await pen("pointermove", cx, cy);

  // Fingret (här musen) trycks ned på knappen: menyn kommer direkt, där pennan är.
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await expect(menu.getByRole("menuitem")).toHaveCount(8);
  const ring = await boxOf(menu.locator(".pie-ring"));
  expect(Math.abs(ring.x + ring.width / 2 - cx)).toBeLessThan(2);
  expect(Math.abs(ring.y + ring.height / 2 - cy)).toBeLessThan(2);
  await expect(btn).toHaveAttribute("aria-pressed", "true");
  // Fingret håller kvar och släpps: menyn försvinner.
  await page.waitForTimeout(400);
  await page.mouse.up();
  await expect(menu).toHaveCount(0);

  // Håll igen och välj Sudd med pennan medan fingret håller.
  await page.mouse.down();
  await expect(menu).toBeVisible();
  const sudd = await boxOf(menu.getByRole("menuitem", { name: "Sudd", exact: true }));
  // Pennan nuddar valet: det väljs direkt, utan att vänta på lyftet (iPad kan avbryta det).
  await pen("pointerdown", sudd.x + sudd.width / 2, sudd.y + sudd.height / 2);
  await expect(menu).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Sudd", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.mouse.up();

  // Ett kort tryck: menyn står kvar. Ett tryck till stänger den.
  await btn.click();
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
});

test("K-PIE-06: en svajp som passerar ett val och släpps utanför menyn väljer det", async ({ page }) => {
  const box = await boxOf(page.getByTestId("page").first());
  const [cx, cy] = [box.x + 400, box.y + 400];
  const menu = page.getByRole("menu", { name: "Snabbmeny" });
  await page.mouse.move(cx, cy);
  await page.mouse.down({ button: "right" });
  await expect(menu).toBeVisible();
  // Rakt ned förbi Sudd i ett enda hopp, långt utanför ringen.
  await page.mouse.move(cx, cy + 300);
  await page.mouse.up({ button: "right" });
  await expect(menu).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Sudd", exact: true })).toHaveAttribute("aria-pressed", "true");

  // Ett tryck utanför, utan svajp, stänger utan att välja.
  await page.mouse.click(cx, cy, { button: "right" });
  await expect(menu).toBeVisible();
  await page.mouse.click(cx, cy + 300);
  await expect(menu).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Sudd", exact: true })).toHaveAttribute("aria-pressed", "true");
});

/** Uppspelningen spelas klart i den väntade ordningen (dragens id), och alla drag är färdigritade. */
async function expectPlayback(page: Page, expected: string[]) {
  const player = page.getByRole("region", { name: "Spela upp" });
  await expect(player).toBeVisible();
  const speed = player.getByRole("button", { name: "Hastighet" });
  while ((await speed.innerText()).trim() !== "1,5×") await speed.click();
  const paths = page.getByTestId("explain-page").locator("path[data-id]");
  await expect
    .poll(
      async () =>
        (await player.getAttribute("data-ended")) === "true" &&
        (await paths.evaluateAll((ps) => ps.every((p) => p.getAttribute("data-done") === "true") && ps.map((p) => p.getAttribute("data-id")).join())) ===
          expected.join(),
      { timeout: 15_000 },
    )
    .toBe(true);
}

test("K-EXPL-01: Spela upp visar bara det som står kvar, i skrivordning", async ({ page }) => {
  await draw(page, [100, 100], [400, 100]);
  await draw(page, [100, 400], [400, 400]);
  await draw(page, [100, 700], [400, 700]);
  const written = await page.locator('path[data-author="student"]').evaluateAll((ps) => ps.map((p) => p.getAttribute("data-id")!));
  // Sudda det sista: det ska inte spelas upp.
  await page.getByRole("button", { name: "Sudd" }).click();
  await draw(page, [250, 680], [250, 720]);
  await expect(page.locator('path[data-author="student"]')).toHaveCount(2);

  await page.getByRole("button", { name: "Spela upp" }).click();
  await expectPlayback(page, written.slice(0, 2));
  await page.keyboard.press("Escape");
  await expect(page.getByRole("region", { name: "Spela upp" })).toHaveCount(0);
});

test("K-EXPL-02: handledaren föreslår en logisk ordning, som går att ändra och sparas", async ({ page }) => {
  const bodies: string[] = [];
  await page.route("https://api.anthropic.com/**", async (route) => {
    bodies.push(route.request().postData() ?? "");
    const steps =
      bodies.length === 1
        ? [{ title: "Svaret", regions: ["r2"] }, { title: "Uppgiften", regions: ["r1"] }]
        : [{ title: "Uppgiften", regions: ["r1"] }, { title: "Svaret", regions: ["r2"] }];
    await route.fulfill({ json: { ...mockReply([]), content: [{ type: "text", text: JSON.stringify({ steps, message: "" }) }] } });
  });
  await draw(page, [100, 100], [400, 100]);
  await draw(page, [100, 500], [400, 500]);
  const written = await page.locator('path[data-author="student"]').evaluateAll((ps) => ps.map((p) => p.getAttribute("data-id")!));

  await page.getByRole("button", { name: "Spela upp" }).click();
  const player = page.getByRole("region", { name: "Spela upp" });
  await player.getByRole("button", { name: "Föreslå ordning" }).click();
  await expect.poll(() => bodies.length).toBe(1);
  expect(bodies[0]).toContain("explanogram");
  await expectPlayback(page, [written[1], written[0]]);
  await expect(player.getByTestId("explain-title")).toHaveText("Uppgiften");

  // Ordningen finns kvar efter omladdning.
  await page.waitForTimeout(1200);
  await page.reload();
  await page.getByRole("button", { name: "Spela upp" }).click();
  await expectPlayback(page, [written[1], written[0]]);

  // Ordningen: en kommentar går med till nästa förslag.
  await player.getByRole("button", { name: "Ordningen" }).click();
  const panel = page.getByRole("complementary", { name: "Ordningen" });
  await panel.getByRole("textbox", { name: "Kommentar till förslaget" }).fill("Uppgiften först");
  await panel.getByRole("button", { name: "Nytt förslag" }).click();
  await expect.poll(() => bodies.length).toBe(2);
  expect(bodies[1]).toContain("Uppgiften först");
  expect(bodies[1]).toContain("current_order");
  await expectPlayback(page, written);

  // Välj ett steg: det markeras på sidan, och går att flytta och döpa om.
  const rows = panel.getByTestId("explain-step");
  await panel.getByRole("button", { name: "Uppgiften" }).click();
  await expect(page.getByTestId("selection-area")).toHaveCount(1);
  await panel.getByRole("textbox", { name: "Rubrik" }).fill("Frågan");
  await panel.getByRole("textbox", { name: "Rubrik" }).press("Enter");
  await panel.getByRole("button", { name: "Flytta ned" }).click();
  await expect(rows.nth(0)).toContainText("Svaret");
  await expect(rows.nth(1)).toContainText("Frågan");
  await player.getByRole("slider", { name: "Tidslinje" }).fill("0");
  await player.getByRole("button", { name: "Spela", exact: true }).click();
  await expectPlayback(page, [written[1], written[0]]);

  // Dra steget i handtaget: tillbaka överst.
  const grip = await boxOf(rows.nth(1).locator(".explain-grip"));
  const top = await boxOf(rows.nth(0));
  await page.mouse.move(grip.x + 8, grip.y + 10);
  await page.mouse.down();
  await page.mouse.move(grip.x + 8, top.y + 5, { steps: 5 });
  await page.mouse.up();
  await expect(rows.nth(0)).toContainText("Frågan");

  // Ta bort förslaget: skrivordningen utan rubriker. Ångra tar tillbaka det.
  await panel.getByRole("button", { name: "Ta bort förslaget" }).click();
  await expect(panel).not.toContainText("Frågan");
  await page.getByRole("button", { name: "Ångra" }).click();
  await expect(rows.nth(0)).toContainText("Frågan");
});

test("K-EXPL-03: steg som tas bort döljs bara i uppspelningen och går att visa igen", async ({ page }) => {
  // Tre ställen långt från varandra: tre steg.
  await draw(page, [100, 100], [300, 100]);
  await draw(page, [100, 350], [300, 350]);
  await draw(page, [100, 600], [300, 600]);
  const strokes = page.locator('path[data-author="student"]');
  const ids = await strokes.evaluateAll((ps) => ps.map((p) => p.getAttribute("data-id")!));
  await page.getByRole("button", { name: "Spela upp" }).click();
  const player = page.getByRole("region", { name: "Spela upp" });
  await player.getByRole("button", { name: "Ordningen" }).click();
  const panel = page.getByRole("complementary", { name: "Ordningen" });
  const rows = panel.getByTestId("explain-step");
  await expect(rows).toHaveCount(3);

  // Kryssa för två steg: båda markeras på sidan, med samma rad som lassot ger.
  await panel.getByRole("checkbox", { name: "Markera Steg 1" }).check();
  await panel.getByRole("checkbox", { name: "Markera Steg 2" }).check();
  await expect(page.getByTestId("selection-area")).toHaveCount(2);
  await expect(page.getByTestId("selection-bar")).toBeVisible();
  await panel.getByRole("checkbox", { name: "Välj alla" }).check();
  await expect(page.getByTestId("selection-area")).toHaveCount(3);
  await panel.getByRole("checkbox", { name: "Markera Steg 3" }).uncheck();
  // Raden ligger bredvid ordningen, eller ovanför den på smal skärm. Aldrig över den.
  for (const size of [{ width: 1366, height: 768 }, { width: 820, height: 1180 }]) {
    await page.setViewportSize(size);
    await expect
      .poll(async () => {
        const b = await boxOf(page.getByTestId("selection-bar"));
        const p = await boxOf(panel);
        return b.x + b.width <= p.x || b.y + b.height <= p.y;
      })
      .toBe(true);
  }

  await panel.getByRole("button", { name: "Ta bort 2 steg" }).click();
  await expect(rows).toHaveCount(1);
  // Skriften finns kvar på sidan.
  await expect(strokes).toHaveCount(3);
  await player.getByRole("slider", { name: "Tidslinje" }).fill("0");
  await player.getByRole("button", { name: "Spela", exact: true }).click();
  await expectPlayback(page, [ids[2]]);

  await panel.getByRole("button", { name: /Borttagna steg \(2\)/ }).click();
  await expect(rows).toHaveCount(3);
  await player.getByRole("slider", { name: "Tidslinje" }).fill("0");
  await player.getByRole("button", { name: "Spela", exact: true }).click();
  await expectPlayback(page, ids);
});

test("K-EXPL-04: pausad visas resten blekare, och det man skriver spelas upp precis där man pausade", async ({ page }) => {
  // Två drag i samma steg, och ett tredje långt ned.
  await draw(page, [100, 100], [200, 100]);
  await draw(page, [220, 100], [320, 100]);
  await draw(page, [100, 500], [300, 500]);
  const strokes = page.locator('path[data-author="student"]');
  const faded = page.locator("path.unplayed");
  const ids = () => strokes.evaluateAll((ps) => ps.map((p) => p.getAttribute("data-id")!));
  await page.getByRole("button", { name: "Spela upp" }).click();
  const player = page.getByRole("region", { name: "Spela upp" });
  const time = player.getByRole("slider", { name: "Tidslinje" });

  // I början: allt finns kvar, men blekare. Verktygen syns bara när det är pausat.
  // Först en bit in: står reglaget redan på 0 händer inget när det dras dit.
  await time.fill("20");
  await time.fill("0");
  await expect(page.getByTestId("explain-page")).toHaveCount(0);
  await expect(strokes).toHaveCount(3);
  await expect(faded).toHaveCount(3);
  for (const name of ["Berätta", "Ordningen", "Föreslå ordning", "Klar"]) await expect(player.getByRole("button", { name })).toBeVisible();
  await expect(player.getByRole("button", { name: "Infoga text" })).toHaveCount(0);

  // Knapparnas tips syns ovanför raden, inne på skärmen.
  await player.getByRole("button", { name: "Hastighet" }).hover();
  const tip = await boxOf(page.getByRole("tooltip"));
  expect(tip.y + tip.height).toBeLessThanOrEqual(page.viewportSize()!.height);

  // Efter det första draget, mitt i steget.
  await time.fill("20");
  await expect(faded).toHaveCount(2);
  await expect(player.getByTestId("explain-where")).toHaveText("Pausad i steg 1 av 2. Det du skriver läggs in här.");

  // Snabbmenyn fungerar som vanligt, och två nya drag behåller sin ordning.
  const box = await boxOf(page.getByTestId("page").first());
  await page.mouse.click(box.x + 400, box.y + 300, { button: "right" });
  await page.getByRole("menu", { name: "Snabbmeny" }).getByRole("menuitem", { name: "Penna Blå" }).click();
  await draw(page, [350, 100], [450, 100]);
  await draw(page, [470, 100], [570, 100]);
  await expect(strokes).toHaveCount(5);
  await expect(faded).toHaveCount(2);
  const [a, b, c, x, y] = await ids();

  // Ångra och gör om: man står kvar på rätt plats.
  await page.getByRole("button", { name: "Ångra" }).click();
  await expect(strokes).toHaveCount(4);
  await expect(faded).toHaveCount(2);
  await page.getByRole("button", { name: "Gör om" }).click();
  await expect(strokes).toHaveCount(5);

  await time.fill("0");
  await player.getByRole("button", { name: "Spela", exact: true }).click();
  await expectPlayback(page, [a, x, y, b, c]);
  await expect(player.getByTestId("explain-where")).toHaveText("I slutet. Det du skriver läggs in sist.");

  // Att börja skriva direkt på sidan pausar, och strecket infogas där.
  await time.fill("0");
  await player.getByRole("button", { name: "Spela", exact: true }).click();
  await expect(page.getByTestId("explain-page")).toHaveCount(1);
  await expect(player.getByRole("button", { name: "Berätta" })).toHaveCount(0);
  await expect(page.getByTestId("explain-page").locator("path")).not.toHaveCount(0);
  await draw(page, [350, 300], [500, 300]);
  await expect(page.getByTestId("explain-page")).toHaveCount(0);
  await expect(strokes).toHaveCount(6);
  const all = await ids();
  await time.fill("0");
  await player.getByRole("button", { name: "Spela", exact: true }).click();
  await expect(player.getByRole("button", { name: "Pausa" })).toHaveCount(0, { timeout: 15_000 });
  const order = await page.getByTestId("explain-page").locator("path[data-id]").evaluateAll((ps) => ps.map((p) => p.getAttribute("data-id")));
  expect(order).toHaveLength(6);
  expect(order.at(-1)).toBe(c);
  expect(order.indexOf(all[5])).toBeGreaterThan(0);

  await player.getByRole("button", { name: "Klar" }).click();
  await expect(player).toHaveCount(0);
  await expect(faded).toHaveCount(0);
});

test("K-EXPL-18: ett steg som är borttaget ur uppspelningen blir inte blekt när det är pausat", async ({ page }) => {
  for (const y of [100, 400, 700]) await draw(page, [100, y], [300, y]);
  await menuItem(page, "Redigera explanogram");
  const player = page.getByRole("region", { name: "Spela upp" });
  const panel = page.getByRole("complementary", { name: "Ordningen" });
  await panel.getByRole("button", { name: "Steg 2", exact: true }).click();
  await panel.getByRole("button", { name: "Ta bort steget" }).first().click();
  await expect(panel.getByTestId("explain-step")).toHaveCount(2);
  await player.getByRole("slider", { name: "Tidslinje" }).fill("20");
  const ids = await page.locator('path[data-author="student"]').evaluateAll((ps) => ps.map((p) => p.getAttribute("data-id")));
  await expect(page.locator("path.unplayed")).toHaveCount(1);
  await expect(page.locator("path.unplayed")).toHaveAttribute("data-id", ids[2]!);
});

test("K-EXPL-16: Redigera explanogram öppnar pausat i slutet, och ett steg i ordningen visar var man är", async ({ page }) => {
  await draw(page, [100, 100], [300, 100]);
  await draw(page, [100, 500], [300, 500]);
  await menuItem(page, "Redigera explanogram");
  const player = page.getByRole("region", { name: "Spela upp" });
  const panel = page.getByRole("complementary", { name: "Ordningen" });
  const strokes = page.locator('path[data-author="student"]');
  const faded = page.locator("path.unplayed");
  await expect(panel.getByTestId("explain-step")).toHaveCount(2);
  await expect(player.getByRole("button", { name: "Spela", exact: true })).toBeVisible();
  await expect(player.getByTestId("explain-where")).toHaveText("I slutet. Det du skriver läggs in sist.");
  await expect(faded).toHaveCount(0);

  // Steg 1: det andra steget blir blekare, och det nya hamnar sist i det första.
  await panel.getByRole("button", { name: "Steg 1", exact: true }).click();
  await expect(faded).toHaveCount(1);
  await expect(player.getByTestId("explain-where")).toContainText("Pausad i steg 1 av 2.");
  await page.getByRole("button", { name: /^Penna 1/ }).click();
  await draw(page, [350, 100], [400, 100]);
  await expect(faded).toHaveCount(1);
  const [a, b, x] = await strokes.evaluateAll((ps) => ps.map((p) => p.getAttribute("data-id")!));
  await player.getByRole("slider", { name: "Tidslinje" }).fill("0");
  await player.getByRole("button", { name: "Spela", exact: true }).click();
  await expectPlayback(page, [a, x, b]);
  await page.keyboard.press("Escape");
  await expect(player).toHaveCount(0);
});

test("K-EXPL-05: berätta en del i taget utan att markera något, och hör det direkt med undertext", async ({ page }) => {
  await fakeVoice(page, "iphone");
  await draw(page, [100, 200], [300, 200]);
  await draw(page, [100, 450], [300, 450]);
  await page.getByRole("button", { name: "Spela upp" }).click();
  const player = page.getByRole("region", { name: "Spela upp" });
  await expect(player.getByRole("button", { name: "Stäng av rösten" })).toBeDisabled();
  // Dubbel hastighet gäller bara när man lyssnar.
  await player.getByRole("button", { name: "Hastighet" }).click();
  await player.getByRole("button", { name: "Berätta" }).click();
  // Första delen ritas, blir gul och väntar.
  const box = page.getByTestId("recorder");
  const field = box.getByRole("textbox", { name: "Beskrivning" });
  const shown = page.getByTestId("explain-page").locator("path");
  await expect(box).toContainText("Del 1 av 2");
  await expect(field).toBeFocused();
  await expect(shown).toHaveCount(1);
  await page.waitForTimeout(1200);
  await expect(shown).toHaveCount(1);
  await expect(page.getByTestId("explain-about")).toBeVisible();
  await field.fill("Det här är 3x + 5 = 20. Det är rakt.");
  await box.getByRole("button", { name: "Nästa" }).click();
  await expect(box).toContainText("Del 2 av 2");
  await expect(shown).toHaveCount(2);
  await expect(field).toHaveValue("");
  await expect(field).toBeFocused();
  await field.fill("Sedan ett till.");
  // Tillbaka för att ändra: texten är kvar.
  await box.getByRole("button", { name: "Förra" }).click();
  await expect(field).toHaveValue("Det här är 3x + 5 = 20. Det är rakt.");
  await box.getByRole("button", { name: "Nästa" }).click();
  await expect(field).toHaveValue("Sedan ett till.");
  await box.getByRole("button", { name: "Klar och lyssna" }).click();

  // Allt spelas upp direkt: undertexten som skriven, rösten i ord (K-EXPL-11).
  const subtitle = page.getByTestId("explain-subtitle");
  await expect(subtitle).toHaveText("Det här är 3x + 5 = 20.");
  await expect(page.getByTestId("explain-about")).toBeVisible();
  await expect(subtitle).toHaveText("Sedan ett till.");
  const all = ["Det här är 3 x plus 5 är lika med 20.", "Det är rakt.", "Sedan ett till."];
  await expect.poll(() => said(page)).toEqual(all);
  await expect(player).toHaveAttribute("data-ended", "true");
  // Texterna finns vid sina steg i ordningen.
  await player.getByRole("button", { name: "Ordningen" }).click();
  const panel = page.getByRole("complementary", { name: "Ordningen" });
  await panel.getByRole("button", { name: "Steg 2" }).click();
  await expect(panel.getByRole("textbox", { name: "Beskrivning" })).toHaveValue("Sedan ett till.");
  // Berätta börjar vid det valda steget, med texten som finns.
  await player.getByRole("button", { name: "Berätta" }).click();
  await expect(box).toContainText("Del 2 av 2");
  await expect(field).toHaveValue("Sedan ett till.");
  await player.getByRole("button", { name: "Klar med berättandet" }).click();

  // Kvar efter omladdning, utan att något läses dubbelt.
  await page.waitForTimeout(1200);
  await page.reload();
  await page.getByRole("button", { name: "Spela upp" }).click();
  await expect.poll(() => said(page)).toEqual(all);
  await expect(player).toHaveAttribute("data-ended", "true");
  await player.getByRole("button", { name: "Spela", exact: true }).click();
  await expect.poll(() => said(page)).toEqual([...all, ...all]);
  await expect(player).toHaveAttribute("data-ended", "true");

  // Utan röst: bara undertext.
  await player.getByRole("button", { name: "Stäng av rösten" }).click();
  await player.getByRole("button", { name: "Spela", exact: true }).click();
  await expect(subtitle).toHaveText("Sedan ett till.", { timeout: 10_000 });
  expect(await said(page)).toHaveLength(6);
});

test("K-EXPL-08: egen mikrofonknapp i webbappen; det som sägs hör till delen där det började", async ({ page }) => {
  await fakeVoice(page);
  for (const y of [200, 450, 700]) await draw(page, [100, y], [300, y]);
  await page.getByRole("button", { name: "Spela upp" }).click();
  // Bara de två sista är markerade.
  await lassoAround(page, [[80, 420], [330, 420], [330, 730], [80, 730], [80, 422]]);
  await page.getByRole("button", { name: "Berätta" }).click();
  const box = page.getByTestId("recorder");
  const field = box.getByRole("textbox", { name: "Beskrivning" });
  await expect(box).toContainText("Del 1 av 2");
  await box.getByRole("button", { name: "Tala in" }).click();
  await hear(page, "Den mittersta", false);
  await expect(box.getByRole("status")).toContainText("Den mittersta");
  // Nästa mitt i frasen: den hör ändå till del 1.
  await box.getByRole("button", { name: "Nästa" }).click();
  await hear(page, "Den mittersta linjen");
  await expect(field).toHaveValue("");
  await page.waitForTimeout(700);
  await hear(page, "Den nedersta");
  await expect(field).toHaveValue("Den nedersta");
  await hear(page, "är sist", false);
  // Klar innan sista ordet hunnit bli färdigt.
  await box.getByRole("button", { name: "Klar och lyssna" }).click();
  await expect.poll(() => said(page)).toEqual(["Den mittersta linjen", "Den nedersta är sist"]);
});

test("K-EXPL-07: förslag på text i rutan, med Haiku, som går att ändra", async ({ page }) => {
  let body = "";
  await page.route("https://api.anthropic.com/**", async (route) => {
    body = route.request().postData() ?? "";
    const phrases = [{ text: "Jag börjar med ett streck.", regions: ["r1"] }];
    await route.fulfill({ json: { ...mockReply([]), content: [{ type: "text", text: JSON.stringify({ phrases }) }] } });
  });
  await draw(page, [100, 200], [300, 200]);
  await draw(page, [100, 450], [300, 450]);
  await page.getByRole("button", { name: "Spela upp" }).click();
  await page.getByRole("button", { name: "Berätta" }).click();
  const box = page.getByTestId("recorder");
  await box.getByRole("textbox", { name: "Beskrivning" }).fill("Det här är första raden.");
  await box.getByRole("button", { name: "Nästa" }).click();
  await box.getByRole("button", { name: "Förslag" }).click();
  await expect(box.getByRole("textbox", { name: "Beskrivning" })).toHaveValue("Jag börjar med ett streck.");
  // Bara delen som visas är med, och det som redan sagts ska inte upprepas.
  expect(body).not.toContain('\\"r2\\"');
  expect(body).toContain("Redan sagt om andra delar");
  expect(body).toContain("Det här är första raden.");
  expect(body).toContain("en enda fras");
  await expect(box.getByRole("button", { name: "Förslag" })).toBeDisabled();
  expect(JSON.parse(body).model).toContain("haiku");
});

test("K-EXPL-09: hörs ingen röst får man veta det, och kan försöka igen", async ({ page }) => {
  await fakeVoice(page, "silent");
  await draw(page, [100, 100], [300, 100]);
  await page.getByRole("button", { name: "Spela upp" }).click();
  const player = page.getByRole("region", { name: "Spela upp" });
  await player.getByRole("button", { name: "Berätta" }).click();
  await page.getByTestId("recorder").getByRole("textbox", { name: "Beskrivning" }).fill("Ett långt streck som jag ritade alldeles nyss");
  await player.getByRole("button", { name: "Klar med berättandet" }).click();
  await expect(page.getByText("Beskrivningen är sparad")).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Ordningen" }).getByRole("textbox", { name: "Beskrivning" })).toHaveValue(
    "Ett långt streck som jag ritade alldeles nyss",
  );
  await player.getByRole("button", { name: "Spela", exact: true }).click();
  await expect(page.getByTestId("explain-subtitle").getByRole("alert")).toContainText("Rösten hörs inte");
  await expect(player).toHaveAttribute("data-ended", "true");
  await player.getByRole("button", { name: "Försök med rösten igen" }).click();
  await expect(player.getByRole("button", { name: "Pausa" })).toBeVisible();
});

test("K-EXPL-12: appen lär sig röstens tempo och minns det", async ({ page }) => {
  await fakeVoice(page, "slow");
  await draw(page, [100, 100], [300, 100]);
  await page.getByRole("button", { name: "Spela upp" }).click();
  const player = page.getByRole("region", { name: "Spela upp" });
  await player.getByRole("button", { name: "Berätta" }).click();
  await page.getByTestId("recorder").getByRole("textbox", { name: "Beskrivning" }).fill("Ett streck, helt rakt");
  await page.getByTestId("recorder").getByRole("button", { name: "Klar och lyssna" }).click();
  await expect(player).toHaveAttribute("data-ended", "true");
  // Rösten tog längre tid än gissat.
  const pace = await page.evaluate(() => JSON.parse(localStorage.getItem("themat.pace")!)[""] as number);
  expect(pace).toBeGreaterThan(1.1);
  expect(pace).toBeLessThan(2);
  const slider = player.getByRole("slider", { name: "Tidslinje" });
  const before = Number(await slider.getAttribute("max"));
  await page.waitForTimeout(1200);
  await page.reload();
  await page.getByRole("button", { name: "Spela upp" }).click();
  await expect.poll(async () => Number(await slider.getAttribute("max"))).toBeGreaterThan(before);
});

test("K-EXPL-12: pausar man innan rösten är klar läses frasen om", async ({ page }) => {
  await fakeVoice(page, "slow");
  await draw(page, [100, 100], [300, 100]);
  await draw(page, [100, 450], [300, 450]);
  await page.getByRole("button", { name: "Spela upp" }).click();
  const player = page.getByRole("region", { name: "Spela upp" });
  await player.getByRole("button", { name: "Berätta" }).click();
  const box = page.getByTestId("recorder");
  await box.getByRole("textbox", { name: "Beskrivning" }).fill("Ett");
  await box.getByRole("button", { name: "Nästa" }).click();
  await box.getByRole("textbox", { name: "Beskrivning" }).fill("Två");
  await box.getByRole("button", { name: "Klar och lyssna" }).click();
  const first = async () => (await said(page)).filter((x) => x === "Ett").length;
  await expect.poll(first).toBe(1);
  // Frasen är beräknad till under en sekund, men rösten tar tre.
  await page.waitForTimeout(1500);
  await player.getByRole("button", { name: "Pausa" }).click();
  await player.getByRole("button", { name: "Spela", exact: true }).click();
  await expect.poll(first).toBe(2);
  await expect(page.getByTestId("explain-subtitle")).toHaveText("Två", { timeout: 10_000 });
});

test("K-EXPL-13: hastigheten växlar i fyra steg, och frasen läses om i den nya farten", async ({ page }) => {
  await fakeVoice(page, "iphone");
  // Långsam röst som minns farten den fick.
  await page.addInitScript(() => {
    const w = window as unknown as { rates: number[]; speechSynthesis: { speak(u: unknown): void } };
    w.rates = [];
    const s = w.speechSynthesis;
    const speak = s.speak;
    let timer = 0;
    s.speak = function (u) {
      const real = u as { text: string; rate: number; onstart?: () => void; onend?: () => void };
      clearTimeout(timer);
      const heard = (window as unknown as { said: string[] }).said.length;
      const end = real.onend;
      real.onend = undefined;
      speak.call(this, u);
      if ((window as unknown as { said: string[] }).said.length === heard) return;
      w.rates.push(real.rate);
      timer = window.setTimeout(() => end?.(), 4000 / real.rate);
    };
  });
  await page.reload();
  await draw(page, [100, 100], [300, 100]);
  await page.getByRole("button", { name: "Spela upp" }).click();
  const player = page.getByRole("region", { name: "Spela upp" });
  await player.getByRole("button", { name: "Berätta" }).click();
  const box = page.getByTestId("recorder");
  await box.getByRole("textbox", { name: "Beskrivning" }).fill("Ett");
  await box.getByRole("button", { name: "Klar och lyssna" }).click();
  const rates = () => page.evaluate(() => (window as unknown as { rates: number[] }).rates);
  await expect.poll(rates).toEqual([1]);

  const speed = player.getByRole("button", { name: "Hastighet" });
  await expect(speed).toHaveText("1×");
  // Flera snabba tryck ger bara en omläsning, i den sista farten.
  await speed.click();
  await expect(speed).toHaveText("1,25×");
  await speed.click();
  await expect(speed).toHaveText("1,5×");
  await expect.poll(rates).toEqual([1, 1.5]);
  await speed.click();
  await expect(speed).toHaveText("0,75×");
  await expect.poll(rates).toEqual([1, 1.5, 0.75]);
  await expect(player.getByRole("alert")).toHaveCount(0);
  await speed.click();
  await expect(speed).toHaveText("1×");
  // Pausar man innan omläsningen börjar är det tyst.
  await player.getByRole("button", { name: "Pausa" }).click();
  await page.waitForTimeout(700);
  expect(await rates()).toEqual([1, 1.5, 0.75]);
});

test("K-EXPL-10: välj röst i inställningarna och prova den", async ({ page }) => {
  await fakeVoice(page);
  await menuItem(page, "Inställningar");
  const dialog = page.getByRole("dialog", { name: "Inställningar" });
  await dialog.getByRole("button", { name: "Lyssna på Alma" }).click();
  await expect(dialog.getByRole("status")).toContainText("Klar.");
  expect(await said(page)).toHaveLength(1);
  await dialog.getByRole("radio", { name: "Alma" }).check();
  await dialog.getByRole("button", { name: "Spara" }).click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("themat.settings")!).voice)).toBe("a");
  await menuItem(page, "Inställningar");
  await expect(dialog.getByRole("radio", { name: "Alma" })).toBeChecked();
});

test("K-EXPL-06: på en tom sida ritar och berättar man samtidigt", async ({ page }) => {
  await fakeVoice(page);
  await page.getByRole("button", { name: "Spela upp" }).click();
  await page.getByRole("button", { name: "Berätta" }).click();
  const box = page.getByTestId("recorder");
  await expect(box).toContainText("Rita och berätta");
  await box.getByRole("textbox", { name: "Beskrivning" }).fill("Ett streck");
  await box.getByRole("button", { name: "Klar och lyssna" }).click();
  await expect(box.getByRole("alert")).toContainText("Rita något också");
  await draw(page, [100, 450], [300, 450]);
  await box.getByRole("button", { name: "Klar och lyssna" }).click();
  await expect.poll(() => said(page)).toEqual(["Ett streck"]);
});

test("K-EXPL-06: berätta medan man ritar, och ändra, koppla om och ta bort fraser", async ({ page }) => {
  await fakeVoice(page);
  await draw(page, [100, 100], [300, 100]);
  await page.getByRole("button", { name: "Spela upp" }).click();
  const player = page.getByRole("region", { name: "Spela upp" });
  await player.getByRole("button", { name: "Berätta" }).click();
  // Det man ritar under tiden blir en ny del, och flera drag i följd hör ihop.
  const box = page.getByTestId("recorder");
  await expect(box).toContainText("Del 1 av 1");
  await draw(page, [100, 450], [300, 450]);
  await draw(page, [100, 470], [300, 470]);
  await expect(box).toContainText("Del 2 av 2");
  await box.getByRole("textbox", { name: "Beskrivning" }).fill("Nu ritar jag en linje");
  await player.getByRole("button", { name: "Klar med berättandet" }).click();
  const panel = page.getByRole("complementary", { name: "Ordningen" });
  const rows = panel.getByTestId("explain-step");
  await expect(rows).toHaveCount(2);
  const phrase = panel.getByRole("textbox", { name: "Beskrivning" });
  await expect(rows.nth(1).getByRole("textbox", { name: "Beskrivning" })).toHaveValue("Nu ritar jag en linje");
  // Alla knappar vid frasen ligger inne i panelen.
  const trash = await boxOf(panel.getByRole("button", { name: "Ta bort beskrivningen" }));
  const inside = await boxOf(panel);
  expect(trash.x + trash.width).toBeLessThanOrEqual(inside.x + inside.width);

  // Ändra texten.
  await phrase.fill("Här är linjen");
  await phrase.press("Enter");
  await expect(phrase).toHaveValue("Här är linjen");
  // Koppla om till det första strecket: frasen flyttar till steg 1.
  await panel.getByRole("checkbox", { name: "Markera Steg 2" }).uncheck();
  await panel.getByRole("checkbox", { name: "Markera Steg 1" }).check();
  await panel.getByRole("button", { name: "Koppla till det markerade" }).click();
  await expect(phrase).toHaveCount(0);
  await panel.getByRole("button", { name: "Steg 1" }).click();
  await expect(phrase).toHaveValue("Här är linjen");
  // Frasen följer med när steget flyttas.
  await panel.getByRole("button", { name: "Flytta ned" }).click();
  await expect(rows.nth(1).getByRole("textbox", { name: "Beskrivning" })).toHaveValue("Här är linjen");
  await panel.getByRole("button", { name: "Ta bort beskrivningen" }).click();
  await expect(phrase).toHaveCount(0);
  await page.getByRole("button", { name: "Ångra" }).click();
  await expect(phrase).toHaveValue("Här är linjen");
});

test("K-EXPL-07: Lägg till beskrivning med tom ruta ger ett förslag på beskrivning av det markerade, utan lösningar och med Haiku", async ({ page }) => {
  let body = "";
  await page.route("https://api.anthropic.com/**", async (route) => {
    body = route.request().postData() ?? "";
    const phrases = [{ text: "Jag börjar med ett streck.", regions: ["r1"] }];
    await route.fulfill({ json: { ...mockReply([]), content: [{ type: "text", text: JSON.stringify({ phrases }) }] } });
  });
  await draw(page, [100, 100], [300, 100]);
  await draw(page, [100, 350], [300, 350]);
  const bar = await lassoAround(page, [[80, 330], [330, 330], [330, 370], [80, 370], [80, 332]]);
  await bar.getByRole("button", { name: "Skriv en fråga" }).click();
  await bar.getByRole("button", { name: "Lägg till beskrivning" }).click();
  const panel = page.getByRole("complementary", { name: "Ordningen" });
  await expect(panel.getByTestId("explain-step").nth(1).getByRole("textbox", { name: "Beskrivning" })).toHaveValue("Jag börjar med ett streck.");
  const sent = JSON.parse(body);
  expect(sent.model).toContain("haiku");
  expect(JSON.stringify(sent.system)).toContain("Lös inget");
  // Bara det markerade är med.
  expect(body).toContain('\\"r1\\"');
  expect(body).not.toContain('\\"r2\\"');
});

/** Rita genom punkterna och håll kvar pennan. Lyfter inte. Sidans koordinater. */
async function drawAndHold(page: Page, points: [number, number][], ms = 650) {
  const box = await boxOf(page.getByTestId("page").first());
  const at = ([x, y]: [number, number]): [number, number] => [box.x + (x * box.width) / 794, box.y + (y * box.width) / 794];
  await page.mouse.move(...at(points[0]));
  await page.mouse.down();
  for (let i = 1; i < points.length; i++) await page.mouse.move(...at(points[i]), { steps: 6 });
  await page.waitForTimeout(ms);
  return at;
}
const ring = (cx: number, cy: number, rx: number, ry: number) =>
  Array.from({ length: 25 }, (_, i): [number, number] => [cx + rx * Math.cos((i / 24) * 2 * Math.PI) + (i % 3), cy + ry * Math.sin((i / 24) * 2 * Math.PI) - (i % 2)]);
/** Hur högt strecket är på skärmen: ett rakt vågrätt är bara så högt som pennan är tjock. */
const heightOf = async (l: Locator) => (await boxOf(l)).height;

test("K-FIG-01: håll kvar pennan så blir linjen rak, och Ångra ger tillbaka den handritade", async ({ page }) => {
  const strokes = page.locator('path[data-author="student"]');
  const live = page.getByTestId("live-shape");
  const wobbly: [number, number][] = [[100, 200], [200, 206], [300, 197], [400, 204]];
  await drawAndHold(page, wobbly);
  // Syns innan pennan lyfts.
  await expect(live).toHaveCount(1);
  await page.mouse.up();
  await expect(live).toHaveCount(0);
  await expect(strokes).toHaveCount(1);
  expect(await heightOf(strokes)).toBeLessThan(5);
  await page.getByRole("button", { name: "Ångra" }).click();
  await expect(strokes).toHaveCount(1);
  expect(await heightOf(strokes)).toBeGreaterThan(7);
  await page.getByRole("button", { name: "Ångra" }).click();
  await expect(strokes).toHaveCount(0);

  // Utan att hålla kvar händer inget, inte heller med ett V eller ett litet streck.
  await drawAndHold(page, wobbly, 0);
  await page.mouse.up();
  expect(await heightOf(strokes)).toBeGreaterThan(7);
  for (const pts of [[[100, 300], [130, 380], [160, 300]], [[100, 450], [125, 452]]] as [number, number][][]) {
    await drawAndHold(page, pts);
    await expect(live).toHaveCount(0);
    await page.mouse.up();
  }
  await expect(strokes).toHaveCount(3);

  // En paus mitt i ett streck: det som ritas sedan kapas inte.
  const at = await drawAndHold(page, [[100, 600], [300, 600]]);
  await expect(live).toHaveCount(1);
  await page.mouse.move(...at([300, 700]), { steps: 8 });
  await expect(live).toHaveCount(0);
  await page.mouse.up();
  expect(await heightOf(strokes.nth(3))).toBeGreaterThan(70);
});

test("K-FIG-01: linjen rättas fast pennan darrar och glider medan den hålls still", async ({ page }) => {
  await drawAndHold(page, [[100, 200], [200, 206], [300, 197], [400, 204]], 0);
  const box = await boxOf(page.getByTestId("page").first());
  const [x, y] = [box.x + (400 * box.width) / 794, box.y + (204 * box.width) / 794];
  for (let i = 0; i < 18; i++) {
    await page.mouse.move(x + 4 * (i % 2 ? 1 : -1) + i / 4, y + 3 * (i % 3 ? 1 : -1));
    await page.waitForTimeout(40);
  }
  await expect(page.getByTestId("live-shape")).toHaveCount(1);
  await page.mouse.up();
  expect(await heightOf(page.locator('path[data-author="student"]'))).toBeLessThan(5);
});

test("K-FIG-02: rektangel, cirkel och linje ändras med handtag, och skrift har inga", async ({ page }) => {
  const strokes = page.locator('path[data-author="student"]');
  await drawAndHold(page, [[100, 200], [300, 203], [298, 320], [102, 318], [101, 204]]);
  await page.mouse.up();
  await drawAndHold(page, ring(500, 260, 70, 70));
  await page.mouse.up();
  const at = await drawAndHold(page, [[100, 500], [300, 502]]);
  await page.mouse.up();
  await draw(page, [400, 500], [500, 560]);
  await page.getByRole("button", { name: "Lasso", exact: true }).click();
  const handles = page.locator(".shape-handle");
  const pull = async (id: string, dx: number, dy: number) => {
    const b = await boxOf(page.getByTestId(`shape-handle-${id}`));
    const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 6 });
    await page.mouse.up();
  };

  await page.mouse.click(...at([450, 530]));
  await expect(page.locator("path.picked")).toHaveCount(1);
  await expect(handles).toHaveCount(0);
  await page.mouse.click(...at([700, 700]));

  // Rektangeln: motsatt hörn ligger still.
  await page.mouse.click(...at([200, 201]));
  await expect(handles).toHaveCount(5);
  const r0 = await boxOf(strokes.nth(0));
  await pull("se", 60, 40);
  const r1 = await boxOf(strokes.nth(0));
  expect(Math.abs(r1.x - r0.x) + Math.abs(r1.y - r0.y)).toBeLessThan(2);
  expect(Math.abs(r1.width - r0.width - 60)).toBeLessThan(3);
  expect(Math.abs(r1.height - r0.height - 40)).toBeLessThan(3);
  await page.getByRole("button", { name: "Ångra" }).click();
  expect(Math.abs((await boxOf(strokes.nth(0))).width - r0.width)).toBeLessThan(7);

  // Cirkeln: hörnet ändrar radien, sidan gör den till en ellips som går att vrida.
  await page.mouse.click(...at([500, 190]));
  await expect(handles).toHaveCount(8);
  await pull("se", 40, 40);
  const c = await boxOf(strokes.nth(1));
  expect(Math.abs(c.width - c.height)).toBeLessThan(3);
  await pull("e", 50, 0);
  const e = await boxOf(strokes.nth(1));
  expect(e.width - e.height).toBeGreaterThan(40);
  await expect(page.getByTestId("shape-handle-rotate")).toHaveCount(1);
  // Raden täcker inget handtag, inte heller när ellipsen är sned.
  await pull("rotate", 60, 40);
  const bar = await boxOf(page.getByTestId("selection-bar"));
  for (const h of await handles.all()) {
    const b = await boxOf(h);
    expect(b.y + b.height / 2 < bar.y || b.y > bar.y + bar.height || b.x > bar.x + bar.width || b.x + b.width < bar.x).toBe(true);
  }
  // Två valda: inga handtag.
  await page.mouse.click(...at([200, 201]));
  await expect(handles).toHaveCount(0);
  await page.mouse.click(...at([700, 700]));

  // Linjen: dra änden nedåt. Kvar efter omladdning, och går att ändra igen.
  await page.mouse.click(...at([200, 501]));
  await expect(handles).toHaveCount(2);
  await pull("end", 0, 100);
  const l = await boxOf(strokes.nth(2));
  expect(l.height).toBeGreaterThan(80);
  await page.waitForTimeout(1200);
  await page.reload();
  await expect(strokes).toHaveCount(4);
  await page.getByRole("button", { name: "Lasso", exact: true }).click();
  await page.mouse.click(...at([110, 505]));
  await expect(handles).toHaveCount(2);
});

test("K-FIG-03: handen får darra när pennan hålls still, och bara tiden man ritade spelas upp", async ({ page }) => {
  const strokes = page.locator('path[data-author="student"]');
  const lastMs = () =>
    page.evaluate(async (store) => {
      const { useStore } = (await import(/* @vite-ignore */ store)) as { useStore: { getState(): { notebook: { pages: { elements: { times: number[] }[] }[] } } } };
      return useStore.getState().notebook.pages[0].elements.at(-1)!.times.at(-1)!;
    }, "/src/store.ts");
  // Ett kort streck, och en hand som darrar under hela tiden.
  const at = await drawAndHold(page, [[100, 200], [150, 203]], 0);
  const drawn = Date.now();
  for (let i = 0; Date.now() - drawn < 800; i++) {
    await page.mouse.move(...at([150 + 2 * Math.sin(i * 1.7), 203 + 2 * Math.cos(i * 2.3)]));
    await page.waitForTimeout(15);
  }
  await expect(page.getByTestId("live-shape")).toHaveCount(1);
  await page.mouse.up();
  expect(await heightOf(strokes)).toBeLessThan(5);
  expect(await lastMs()).toBeLessThan(600);

  // Helt stilla: tiden man ritade kortas inte.
  const box = await boxOf(page.getByTestId("page").first());
  await page.mouse.move(box.x + 100, box.y + 400);
  await page.mouse.down();
  for (let i = 1; i <= 20; i++) {
    await page.mouse.move(box.x + 100 + i * 10, box.y + 400);
    await page.waitForTimeout(40);
  }
  await page.waitForTimeout(650);
  await expect(page.getByTestId("live-shape")).toHaveCount(1);
  await page.mouse.up();
  expect(await lastMs()).toBeGreaterThan(750);
});

test("K-PALM-01: en hand som landar på papperet medan pennan skriver tar inte bort strecket", async ({ page }) => {
  const strokes = page.locator('path[data-author="student"]');
  const box = await boxOf(page.getByTestId("page").first());
  const cdp = await page.context().newCDPSession(page);
  const pen = (type: "mousePressed" | "mouseMoved" | "mouseReleased", x: number) =>
    cdp.send("Input.dispatchMouseEvent", { type, x: box.x + x, y: box.y + 200, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1, pointerType: "pen", force: 0.5 });
  const touch = await fingers(page);
  // Handen före pennan, och handen efter.
  for (const [n, first] of [[1, true], [2, false]] as const) {
    if (first) await touch("touchStart", box.x + 300, box.y + 400);
    await pen("mousePressed", 100);
    await pen("mouseMoved", 160);
    if (!first) await touch("touchStart", box.x + 300, box.y + 400);
    await page.waitForTimeout(400);
    await expect(page.getByRole("menu", { name: "Snabbmeny" })).toHaveCount(0);
    await pen("mouseMoved", 240);
    await pen("mouseReleased", 240);
    await touch("touchEnd");
    await expect(strokes).toHaveCount(n);
    expect((await boxOf(strokes.nth(n - 1))).width).toBeGreaterThan(130);
  }
});

test("K-LJUD-01: ett block med sparat ljud spelas i rätt fart utan enhetens röst, även efter omladdning, och ljudet raderas med blocket", async ({ page }) => {
  test.slow(); // Ljudet spelas i verklig tid.
  await spySound(page);
  await page.getByTestId("notebook-input").setInputFiles(soundBlock());
  await expect(page.getByLabel("Välj block").locator("option:checked")).toHaveText("Block med ljud");
  // Listan över blocken sparas en stund efter att blocket öppnats.
  await page.waitForTimeout(1000);
  await page.reload();
  await expect(page.getByLabel("Välj block").locator("option:checked")).toHaveText("Block med ljud");
  await page.waitForTimeout(500);
  await listen(page);
  await listen(page);
  expect(await deviceVoice(page)).toEqual([]);

  // Ändras texten stämmer inte ljudet längre: då läser enhetens röst allt, och det sägs varför.
  const altered = JSON.parse(soundBlockJson());
  altered.pages[0].explain.narration[1].text = "En ny mening.";
  await page.getByTestId("notebook-input").setInputFiles({ name: "a.themat.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(altered)) });
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: "Spela upp" }).click();
  await expect(page.getByTestId("explain-subtitle")).toContainText("Texten har ändrats sedan ljudet skapades.");
  await page.getByRole("region", { name: "Spela upp" }).getByRole("button", { name: "Klar", exact: true }).click();

  // Samma fil en gång till ersätter blocket och ljudet.
  const keys = () => storedKeys(page).then((k) => k.filter((x) => x.startsWith("ljud-")));
  const [first] = await keys();
  await page.getByTestId("notebook-input").setInputFiles(soundBlock());
  await expect.poll(async () => { const k = await keys(); return k.length === 1 && k[0] !== first; }).toBe(true);
  page.on("dialog", (d) => void d.accept());
  await menuItem(page, "Radera block");
  await expect.poll(keys).toEqual([]);
});

test("K-LJUD-02: en vuxen skapar, lyssnar på och godkänner ljudet på en egen sida, och det spelas sedan i appen", async ({ page }) => {
  test.slow(); // Ljudet spelas i verklig tid.
  await spySound(page);
  const asked: { text: string; key?: string }[] = [];
  let broken = true;
  await page.route("https://eu-texttospeech.googleapis.com/**", (route) => {
    if (broken) return route.fulfill({ status: 400, json: { error: { message: "x", details: [{ reason: "API_KEY_INVALID" }] } } });
    const body = route.request().postDataJSON();
    expect(body.voice.name).toBe("sv-SE-Chirp3-HD-Kore");
    asked.push({ text: body.input.text, key: route.request().headers()["x-goog-api-key"] });
    return route.fulfill({ json: { audioContent: kore[(asked.length - 1) % 2].mp3 } });
  });
  await page.getByTestId("notebook-input").setInputFiles(soundBlock(false));
  await expect(page.getByLabel("Välj block").locator("option:checked")).toHaveText("Block med ljud");
  // Listan över blocken sparas en stund efter att blocket öppnats.
  await page.waitForTimeout(1000);
  await menuItem(page, "Inställningar");
  await page.getByRole("link", { name: "Skapa röst" }).click();

  await page.getByLabel("Block i webbappen på den här enheten").selectOption({ label: "Block med ljud" });
  const section = page.getByRole("region", { name: "Sida 1" });
  await expect(section.getByRole("button", { name: /Skapa ljud/ })).toBeDisabled();
  await page.getByLabel("Nyckel till Cloud Text-to-Speech").fill("provnyckel");
  await section.getByRole("button", { name: /Skapa ljud/ }).click();
  await expect(section.getByRole("alert")).toContainText("Nyckeln är inte giltig");
  broken = false;
  await section.getByRole("button", { name: /Skapa ljud/ }).click();
  await section.getByRole("button", { name: "Spela allt" }).click();
  await expect.poll(() => played(page).then((p) => p.length), { timeout: 15_000 }).toBe(2);
  await section.getByRole("button", { name: /^Gör om/ }).first().click();
  await expect.poll(() => asked.length).toBe(3);
  expect(asked.map((a) => a.text)).toEqual([kore[0].text, kore[1].text, kore[0].text]);
  expect(asked[0].key).toBe("provnyckel");
  // Inget är sparat förrän det är godkänt.
  expect((await storedKeys(page)).filter((k) => k.startsWith("ljud-"))).toEqual([]);
  await section.getByRole("button", { name: "Godkänn och spara" }).click();
  await expect(section.getByRole("status")).toHaveText("Ljudet är godkänt och sparat.");

  await page.evaluate(() => {
    delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker;
  });
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Spara som fil" }).click()]);
  const file = JSON.parse(readFileSync(await download.path(), "utf8"));
  expect(file.sounds).toHaveLength(1);
  expect(file.sounds[0].id).toBe(file.pages[0].explain.audio);
  expect(JSON.stringify(file)).not.toContain("provnyckel");

  await page.getByRole("link", { name: "Till Themat" }).click();
  await expect(page.getByLabel("Välj block").locator("option:checked")).toHaveText("Block med ljud");
  await page.waitForTimeout(500);
  await listen(page);
  expect(await deviceVoice(page)).toEqual([]);
});

test("K-LJUD-08: en vuxen läser in explanogrammet, gör om en mening och tar bort ljudet, och egen röst märks inte som AI", async ({ page, context }) => {
  test.slow(); // Ljudet spelas in och spelas upp i verklig tid.
  await context.grantPermissions(["microphone"]);
  await spySound(page);
  const sent: string[] = [];
  page.on("request", (r) => {
    if (r.url().startsWith("http") && new URL(r.url()).hostname !== "localhost") sent.push(r.url());
  });
  await page.getByTestId("notebook-input").setInputFiles(soundBlock(false));
  await expect(page.getByLabel("Välj block").locator("option:checked")).toHaveText("Block med ljud");
  // Listan över blocken sparas en stund efter att blocket öppnats.
  await page.waitForTimeout(1000);
  await menuItem(page, "Inställningar");
  await page.getByRole("link", { name: "Skapa röst" }).click();
  await page.getByLabel("Block i webbappen på den här enheten").selectOption({ label: "Block med ljud" });
  const section = page.getByRole("region", { name: "Sida 1" });
  await section.getByRole("radio", { name: "Min egen röst" }).check();
  const rows = section.getByRole("listitem");
  const rec = (i: number) => rows.nth(i).getByRole("button", { name: /^Spela in/ });
  const read = async (i: number) => {
    await rec(i).click();
    await expect(rows.nth(i)).toContainText("Läs nu.");
    // Knappen byter aldrig text, och bara en mening i taget läses in.
    await expect(rec(i)).toHaveText("Spela in");
    await expect(rec(i)).toHaveAttribute("aria-pressed", "true");
    await expect(rec(1 - i)).toBeDisabled();
    await page.waitForTimeout(1500);
    await rec(i).click();
    await expect(rows.nth(i)).toContainText("Inspelad,");
  };
  await read(0);
  await expect(section).toContainText("1 av 2 meningar inspelade");
  await expect(section.getByRole("button", { name: "Godkänn och spara" })).toHaveCount(0);
  await read(1);
  await read(0); // gör om
  await rows.nth(0).getByRole("button", { name: /^Lyssna/ }).click();
  await expect.poll(() => played(page).then((p) => p.length)).toBe(1);

  // Avbryts inspelningen är den gamla kvar.
  await rec(1).click();
  await expect(rows.nth(1)).toContainText("Läs nu.");
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
    Object.defineProperty(document, "hidden", { configurable: true, value: false });
  });
  await expect(section.getByRole("alert")).toContainText("Inspelningen avbröts");
  await expect(rows.nth(1)).toContainText("Inspelad,");

  const sounds = () => storedKeys(page).then((k) => k.filter((x) => x.startsWith("ljud-")));
  expect(await sounds()).toEqual([]);
  await section.getByRole("button", { name: "Godkänn och spara" }).click();
  await expect(section.getByRole("status")).toHaveText("Ljudet är godkänt och sparat.");
  expect(await sounds()).toHaveLength(1);
  // Det sparade ljudet hörs: låtsasmikrofonens pip finns i varje mening.
  const peaks = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const open = indexedDB.open("keyval-store");
      open.onsuccess = () => resolve(open.result);
    });
    const file = await new Promise<{ parts: { mp3: string }[] }>((resolve) => {
      const get = db.transaction("keyval").objectStore("keyval").getAll(IDBKeyRange.bound("ljud-", "ljud-\uffff"));
      get.onsuccess = () => resolve(get.result[0]);
    });
    db.close();
    return Promise.all(
      file.parts.map(async (p) => {
        const audio = await new OfflineAudioContext(1, 1, 24_000).decodeAudioData(Uint8Array.from(atob(p.mp3), (c) => c.charCodeAt(0)).buffer);
        return audio.getChannelData(0).reduce((m, s) => Math.max(m, Math.abs(s)), 0);
      }),
    );
  });
  expect(peaks).toHaveLength(2);
  for (const peak of peaks) expect(peak).toBeGreaterThan(0.5);

  await page.getByRole("link", { name: "Till Themat" }).click();
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: "Spela upp" }).click();
  await expect(page.getByTestId("explain-subtitle")).toBeVisible();
  await expect.poll(() => played(page).then((p) => p.length), { timeout: 15_000 }).toBeGreaterThan(0);
  await expect(page.getByTestId("explain-subtitle")).not.toContainText("AI-genererad");
  expect(await deviceVoice(page)).toEqual([]);

  // Ta bort ljudet: texten är kvar.
  await page.goto("/rost.html");
  page.on("dialog", (d) => void d.accept());
  await page.getByLabel("Block i webbappen på den här enheten").selectOption({ label: "Block med ljud" });
  await expect(section.getByRole("radio", { name: "Min egen röst" })).toBeChecked();
  await section.getByRole("button", { name: "Ta bort ljudet" }).click();
  await expect(section).toContainText("0 av 2 meningar inspelade");
  await expect.poll(sounds).toEqual([]);
  expect(sent).toEqual([]);
});

test("K-LJUD-08: en inspelning som ångras eller fastnar medan mikrofonen startar stänger mikrofonen", async ({ page, context }) => {
  await context.grantPermissions(["microphone"]);
  // Mikrofonen svarar först när testet säger till, och alla spår sparas.
  await page.addInitScript(() => {
    const w = window as unknown as { tracks: MediaStreamTrack[]; answer: () => void };
    w.tracks = [];
    const get = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (c) => {
      await new Promise<void>((resolve) => (w.answer = resolve));
      const stream = await get(c);
      w.tracks.push(...stream.getTracks());
      return stream;
    };
  });
  const answer = () => page.evaluate(() => (window as unknown as { answer: () => void }).answer());
  const tracks = () => page.evaluate(() => (window as unknown as { tracks: MediaStreamTrack[] }).tracks.map((t) => t.readyState));
  await page.getByTestId("notebook-input").setInputFiles(soundBlock());
  await expect(page.getByLabel("Välj block").locator("option:checked")).toHaveText("Block med ljud");
  await page.waitForTimeout(1000);
  await page.goto("/rost.html");
  await page.getByLabel("Block i webbappen på den här enheten").selectOption({ label: "Block med ljud" });
  const section = page.getByRole("region", { name: "Sida 1" });
  await section.getByRole("radio", { name: "Min egen röst" }).check();
  const rows = section.getByRole("listitem");
  const rec = (i: number) => rows.nth(i).getByRole("button", { name: /^Spela in/ });

  await rec(0).click();
  await expect(rows.nth(0)).toContainText("Startar mikrofonen");
  await rec(0).click();
  await expect(rows.nth(0)).toContainText("Inte inspelad");
  await answer();
  await expect.poll(tracks).toEqual(["ended"]);
  await expect(rows.nth(0)).toContainText("Inte inspelad");

  // Webbläsaren säger aldrig att inspelningen har börjat.
  await page.evaluate(() => (MediaRecorder.prototype.start = () => {}));
  await rec(0).click();
  await answer();
  await expect(section.getByRole("alert")).toContainText("Mikrofonen gick inte att starta", { timeout: 8000 });
  expect(await tracks()).toEqual(["ended", "ended"]);
});

test("K-LJUD-08: osparade inspelningar är kvar när det sparade ljudet med Kore tas bort", async ({ page, context }) => {
  await context.grantPermissions(["microphone"]);
  await page.getByTestId("notebook-input").setInputFiles(soundBlock());
  await expect(page.getByLabel("Välj block").locator("option:checked")).toHaveText("Block med ljud");
  await page.waitForTimeout(1000);
  await page.goto("/rost.html");
  page.on("dialog", (d) => void d.accept());
  await page.getByLabel("Block i webbappen på den här enheten").selectOption({ label: "Block med ljud" });
  const section = page.getByRole("region", { name: "Sida 1" });
  await section.getByRole("radio", { name: "Min egen röst" }).check();
  const row = section.getByRole("listitem").nth(0);
  await row.getByRole("button", { name: /^Spela in/ }).click();
  await expect(row).toContainText("Läs nu.");
  await page.waitForTimeout(1500);
  await row.getByRole("button", { name: /^Spela in/ }).click();
  await expect(row).toContainText("Inspelad,");
  await section.getByRole("button", { name: "Ta bort ljudet" }).click();
  await expect(section.getByRole("button", { name: "Ta bort ljudet" })).toHaveCount(0);
  await expect(row).toContainText("Inspelad,");
  await section.getByRole("radio", { name: "Google Kore" }).check();
  await expect(section.getByRole("button", { name: /^Lyssna/ })).toHaveCount(0);
});

test("K-LJUD-09: egen röst sparas utan telefonens bearbetning och med diskanten kvar, och bakgrundsljud går att dämpa", async ({ page }) => {
  // Låtsasmikrofonen spelar en låg och en hög ton. "strict" klarar inte valen, som en del headset.
  await page.addInitScript(() => {
    const w = window as unknown as { asked: unknown[]; strict: boolean };
    w.asked = [];
    w.strict = false;
    navigator.mediaDevices.getUserMedia = async (c) => {
      w.asked.push(c!.audio);
      if (w.strict && c!.audio !== true) throw Object.assign(new Error(), { name: "OverconstrainedError" });
      const ctx = new AudioContext();
      const out = ctx.createMediaStreamDestination();
      for (const hz of [1000, 13_000]) {
        const o = new OscillatorNode(ctx, { frequency: hz });
        o.connect(new GainNode(ctx, { gain: 0.02 })).connect(out);
        o.start();
      }
      return out.stream;
    };
  });
  await page.getByTestId("notebook-input").setInputFiles(soundBlock(false));
  await expect(page.getByLabel("Välj block").locator("option:checked")).toHaveText("Block med ljud");
  await page.waitForTimeout(1000);
  await page.goto("/rost.html");
  await page.getByLabel("Block i webbappen på den här enheten").selectOption({ label: "Block med ljud" });
  const section = page.getByRole("region", { name: "Sida 1" });
  await section.getByRole("radio", { name: "Min egen röst" }).check();
  const calm = section.getByRole("checkbox", { name: /^Dämpa bakgrundsljud/ });
  await expect(calm).not.toBeChecked();
  const read = async (i: number) => {
    const row = section.getByRole("listitem").nth(i);
    await row.getByRole("button", { name: /^Spela in/ }).click();
    await expect(row).toContainText("Läs nu.");
    await expect(calm).toBeDisabled();
    await page.waitForTimeout(1000);
    await row.getByRole("button", { name: /^Spela in/ }).click();
    await expect(row).toContainText("Inspelad,");
  };
  const asked = () => page.evaluate(() => (window as unknown as { asked: unknown[] }).asked.splice(0));
  const settings = (on: boolean) => ({ channelCount: 1, noiseSuppression: on, autoGainControl: on, echoCancellation: on });
  await read(0);
  expect(await asked()).toEqual([settings(false)]);
  await calm.check();
  await read(1);
  expect(await asked()).toEqual([settings(true)]);
  await calm.uncheck();
  await page.evaluate(() => ((window as unknown as { strict: boolean }).strict = true));
  await read(1);
  expect(await asked()).toEqual([settings(false), true]);

  await section.getByRole("button", { name: "Godkänn och spara" }).click();
  await expect(section.getByRole("status")).toHaveText("Ljudet är godkänt och sparat.");
  // Tonernas styrka i det sparade ljudet: den höga ska vara nästan lika stark som den låga.
  const ratios = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const open = indexedDB.open("keyval-store");
      open.onsuccess = () => resolve(open.result);
    });
    const file = await new Promise<{ parts: { mp3: string }[] }>((resolve) => {
      const get = db.transaction("keyval").objectStore("keyval").getAll(IDBKeyRange.bound("ljud-", "ljud-\uffff"));
      get.onsuccess = () => resolve(get.result[0]);
    });
    db.close();
    return Promise.all(
      file.parts.map(async (p) => {
        const rate = 48_000;
        const audio = await new OfflineAudioContext(1, 1, rate).decodeAudioData(Uint8Array.from(atob(p.mp3), (c) => c.charCodeAt(0)).buffer);
        const x = audio.getChannelData(0).subarray(rate * 0.3, rate * 0.6);
        const level = (hz: number) => {
          let re = 0;
          let im = 0;
          x.forEach((v, i) => {
            re += v * Math.cos((2 * Math.PI * hz * i) / rate);
            im += v * Math.sin((2 * Math.PI * hz * i) / rate);
          });
          return Math.hypot(re, im) / x.length;
        };
        return level(13_000) / level(1000);
      }),
    );
  });
  expect(ratios).toHaveLength(2);
  for (const r of ratios) expect(r).toBeGreaterThan(0.5);
});

test("K-LJUD-09: en nekad mikrofon ger rätt råd, vilken sorts fel webbläsaren än ger", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(Object.assign(new Error(), { name: "NotAllowedError" }));
  });
  await page.getByTestId("notebook-input").setInputFiles(soundBlock(false));
  await expect(page.getByLabel("Välj block").locator("option:checked")).toHaveText("Block med ljud");
  await page.waitForTimeout(1000);
  await page.goto("/rost.html");
  await page.getByLabel("Block i webbappen på den här enheten").selectOption({ label: "Block med ljud" });
  const section = page.getByRole("region", { name: "Sida 1" });
  await section.getByRole("radio", { name: "Min egen röst" }).check();
  await section.getByRole("button", { name: /^Spela in/ }).first().click();
  await expect(section.getByRole("alert")).toContainText("Mikrofonen är inte tillåten.");
});

/** Två sidor som delar ett ljud. */
function twoPages() {
  const nb = JSON.parse(soundBlockJson());
  nb.pages.push({ ...nb.pages[0], id: "p2", elements: nb.pages[0].elements.map((e: object, i: number) => ({ ...e, id: `två-${i}` })), explain: { ...nb.pages[0].explain, steps: [{ ids: ["två-0"] }, { ids: ["två-1"] }], narration: nb.pages[0].explain.narration.map((n: object, i: number) => ({ ...n, ids: [`två-${i}`] })) } });
  return { name: "delat.themat.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(nb)) };
}

test("K-LJUD-08: bara en mikrofon är öppen åt gången, även med flera sidor och efter en ångrad start", async ({ page, context }) => {
  await context.grantPermissions(["microphone"]);
  await page.addInitScript(() => {
    const w = window as unknown as { most: number; slow: boolean };
    w.most = 0;
    w.slow = false;
    const all: MediaStreamTrack[] = [];
    const get = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (c) => {
      const stream = await get(c);
      all.push(...stream.getTracks());
      w.most = Math.max(w.most, all.filter((t) => t.readyState === "live").length);
      if (w.slow) await new Promise((r) => setTimeout(r, 500));
      return stream;
    };
  });
  await page.getByTestId("notebook-input").setInputFiles(twoPages());
  await expect(page.getByLabel("Välj block").locator("option:checked")).toHaveText("Block med ljud");
  await page.waitForTimeout(1000);
  await page.goto("/rost.html");
  await page.getByLabel("Block i webbappen på den här enheten").selectOption({ label: "Block med ljud" });
  const section = (n: number) => page.getByRole("region", { name: `Sida ${n}` });
  const row = (n: number) => section(n).getByRole("listitem").nth(0);
  const rec = (n: number) => row(n).getByRole("button", { name: /^Spela in/ });
  for (const n of [1, 2]) await section(n).getByRole("radio", { name: "Min egen röst" }).check();
  await rec(1).click();
  await expect(row(1)).toContainText("Läs nu.");
  await expect(rec(2)).toBeDisabled();
  await rec(1).click();
  await expect(rec(2)).toBeEnabled();

  // Ångra medan mikrofonen startar, och börja direkt på den andra sidan.
  await page.evaluate(() => ((window as unknown as { slow: boolean }).slow = true));
  await rec(1).click();
  await rec(1).click();
  await rec(2).click();
  await expect(row(2)).toContainText("Läs nu.");
  expect(await page.evaluate(() => (window as unknown as { most: number }).most)).toBe(1);
});

test("K-LJUD-08: tas ljudet bort på en sida är det kvar på en annan sida som delar det", async ({ page }) => {
  await page.getByTestId("notebook-input").setInputFiles(twoPages());
  await expect(page.getByLabel("Välj block").locator("option:checked")).toHaveText("Block med ljud");
  await page.waitForTimeout(1000);
  await page.goto("/rost.html");
  page.on("dialog", (d) => void d.accept());
  await page.getByLabel("Block i webbappen på den här enheten").selectOption({ label: "Block med ljud" });
  const sounds = () => storedKeys(page).then((k) => k.filter((x) => x.startsWith("ljud-")));
  const remove = (n: number) => page.getByRole("region", { name: `Sida ${n}` }).getByRole("button", { name: "Ta bort ljudet" });
  await expect(remove(2)).toBeVisible();
  await remove(1).click();
  await expect(remove(1)).toHaveCount(0);
  await expect(remove(2)).toBeVisible();
  expect(await sounds()).toHaveLength(1);
  await remove(2).click();
  await expect.poll(sounds).toEqual([]);
});

test("K-LJUD-03: ljudet följer med blocket genom mappen till en annan enhet", async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { showDirectoryPicker: () => Promise<FileSystemDirectoryHandle> }).showDirectoryPicker =
      async () => (await navigator.storage.getDirectory()).getDirectoryHandle("Themat", { create: true });
  });
  await page.goto("/");
  await expect(page.getByTestId("page")).toHaveCount(1);
  await page.getByTestId("notebook-input").setInputFiles(soundBlock());
  await expect(page.getByLabel("Välj block").locator("option:checked")).toHaveText("Block med ljud");
  const chooseFolder = async () => {
    await menuItem(page, "Inställningar");
    await page.getByRole("button", { name: "Välj mapp…" }).click();
    await expect(page.getByTestId("folder-name")).toHaveText("Themat");
    await page.getByRole("button", { name: "Avbryt" }).click();
  };
  await chooseFolder();
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const names: string[] = [];
        const root = await (await navigator.storage.getDirectory()).getDirectoryHandle("Themat");
        const dir = await root.getDirectoryHandle("Block med ljud").catch(() => null);
        if (dir) for await (const f of dir.values()) names.push(f.name.replace(/^ljud-.*/, "ljud"));
        return names.sort();
      }),
    )
    .toEqual(["block.json", "ljud", "sida-1.json"]);
  // En annan enhet: tom webbläsare, samma mapp.
  await page.goto("/rost.html");
  await page.evaluate(() => new Promise((done) => {
    const open = indexedDB.open("keyval-store");
    open.onsuccess = () => {
      const tx = open.result.transaction("keyval", "readwrite");
      tx.objectStore("keyval").clear();
      tx.oncomplete = done;
    };
  }));
  await page.goto("/");
  await expect(page.getByTestId("page")).toHaveCount(1);
  await chooseFolder();
  await expect.poll(async () => (await storedKeys(page)).filter((k) => k.startsWith("ljud-")).length).toBe(1);
});

test("K-LJUD-05: ljud som godkänns medan blocket är öppet i en annan flik skriver inte över det som ritas där, och finns kvar efter Ångra", async ({ page, context }) => {
  await page.getByTestId("notebook-input").setInputFiles(soundBlock());
  await expect(page.getByLabel("Välj block").locator("option:checked")).toHaveText("Block med ljud");
  await page.waitForTimeout(1000);
  await draw(page, [100, 500], [300, 510]);
  const tool = await context.newPage();
  await tool.route("https://eu-texttospeech.googleapis.com/**", (route) => route.fulfill({ json: { audioContent: kore[0].mp3 } }));
  await tool.goto("/rost.html");
  await tool.getByLabel("Block i webbappen på den här enheten").selectOption({ label: "Block med ljud" });
  await tool.getByLabel("Nyckel till Cloud Text-to-Speech").fill("provnyckel");
  const section = tool.getByRole("region", { name: "Sida 1" });
  const [before] = (await storedKeys(page)).filter((k) => k.startsWith("ljud-"));
  await section.getByRole("button", { name: /^Gör om/ }).first().click();
  await page.bringToFront(); // En flik som ligger bakom ritar långsamt.
  await draw(page, [100, 600], [300, 610]);
  await section.getByRole("button", { name: "Godkänn och spara" }).click();
  await expect(section.getByRole("status")).toHaveText("Ljudet är godkänt och sparat.");
  await page.bringToFront();
  await draw(page, [100, 700], [300, 710]);
  await page.getByRole("button", { name: "Ångra", exact: true }).click();
  await page.waitForTimeout(1000);
  const sounds = (await storedKeys(page)).filter((k) => k.startsWith("ljud-"));
  expect(sounds).toHaveLength(1);
  expect(sounds[0]).not.toBe(before);
  const stored = () => page.evaluate(
    () =>
      new Promise<{ pages: { elements: unknown[]; explain: { audio: string } }[] }>((resolve) => {
        const open = indexedDB.open("keyval-store");
        open.onsuccess = () => {
          const r = open.result.transaction("keyval").objectStore("keyval").get("nb:ljudblock");
          r.onsuccess = () => (open.result.close(), resolve(r.result));
        };
      }),
  );
  const saved = await stored();
  expect(saved.pages[0].explain.audio).toBe(sounds[0]);
  expect(saved.pages[0].elements).toHaveLength(4);

  // Tas ljudet bort i verktyget kommer det inte tillbaka när appen sparar.
  tool.on("dialog", (d) => void d.accept());
  await section.getByRole("button", { name: "Ta bort ljudet" }).click();
  await expect(section.getByRole("button", { name: "Ta bort ljudet" })).toHaveCount(0);
  await page.bringToFront();
  await draw(page, [100, 400], [300, 410]);
  await expect.poll(async () => (await stored()).pages[0].elements.length).toBe(5);
  expect((await stored()).pages[0].explain.audio).toBeUndefined();
  expect((await storedKeys(page)).filter((k) => k.startsWith("ljud-"))).toEqual([]);
});

for (const audio of ["ljud-nytt", undefined])
  test(`K-LJUD-06: kommer man tillbaka till en vilande sida ${audio ? "hämtas det nya ljudet" : "är det borttagna ljudet borta"}, och det nyss ritade är kvar`, async ({ page }) => {
    await page.getByTestId("notebook-input").setInputFiles(soundBlock());
    await expect(page.getByLabel("Välj block").locator("option:checked")).toHaveText("Block med ljud");
    await page.waitForTimeout(1000);
    // Ljudet byts eller tas bort utan att appen får veta det.
    await page.evaluate(
      (audio) =>
        new Promise<void>((done) => {
          const open = indexedDB.open("keyval-store");
          open.onsuccess = () => {
            const tx = open.result.transaction("keyval", "readwrite");
            const all = tx.objectStore("keyval");
            const r = all.get("nb:ljudblock");
            r.onsuccess = () => {
              r.result.pages[0].explain.audio = audio;
              all.put(r.result, "nb:ljudblock");
            };
            tx.oncomplete = () => (open.result.close(), done());
          };
        }),
      audio,
    );
    await draw(page, [100, 500], [300, 510]);
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
    await draw(page, [100, 600], [300, 610]);
    await expect(page.locator('path[data-author="student"]')).toHaveCount(4);
    await page.waitForTimeout(1000);
    const saved = await page.evaluate(
      () =>
        new Promise<{ pages: { elements: unknown[]; explain: { audio: string } }[] }>((resolve) => {
          const open = indexedDB.open("keyval-store");
          open.onsuccess = () => {
            const r = open.result.transaction("keyval").objectStore("keyval").get("nb:ljudblock");
            r.onsuccess = () => (open.result.close(), resolve(r.result));
          };
        }),
    );
    expect(saved.pages[0].explain.audio).toBe(audio);
    expect(saved.pages[0].elements).toHaveLength(4);
  });

test("K-LJUD-07: går mappen inte att nå försvinner blocket ändå ur appen när det raderas", async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { showDirectoryPicker: () => Promise<FileSystemDirectoryHandle> }).showDirectoryPicker =
      async () => (await navigator.storage.getDirectory()).getDirectoryHandle("Themat", { create: true });
  });
  await page.reload();
  await page.getByTestId("notebook-input").setInputFiles(soundBlock());
  await expect(page.getByLabel("Välj block").locator("option:checked")).toHaveText("Block med ljud");
  await menuItem(page, "Inställningar");
  await page.getByRole("button", { name: "Välj mapp…" }).click();
  await expect(page.getByTestId("folder-name")).toHaveText("Themat");
  await page.getByRole("button", { name: "Avbryt" }).click();
  await page.waitForTimeout(1000);
  // removeBlock läser sin karta ur databasen först: låt den läsningen misslyckas.
  await page.evaluate(() => {
    const get = IDBObjectStore.prototype.get;
    IDBObjectStore.prototype.get = function (key) {
      if (key === "folderMap") throw new DOMException("nej", "NotAllowedError");
      return get.call(this, key);
    };
  });
  page.on("dialog", (d) => void d.accept());
  await menuItem(page, "Radera block");
  await expect(page.getByLabel("Välj block").locator("option", { hasText: "Block med ljud" })).toHaveCount(0);
  await expect(page.getByText("Block med ljud är raderat här, men mappen Themat gick inte att nå.")).toBeVisible();
});

test("K-AMNE-06: utskrift väljer inget ämne åt eleven, och ett gammalt eget namn går att ta bort", async ({ page }) => {
  await page.evaluate(() => (window.print = () => {}));
  await draw(page, [100, 100], [300, 140]);
  const blocks = page.getByLabel("Välj block");
  const before = await blocks.locator("option").allTextContents();
  await menuItem(page, "Spara");
  const save = page.getByRole("dialog", { name: "Spara" });
  await expect(save.getByLabel("Ämne")).toHaveValue("");
  await save.getByRole("button", { name: "Skriv ut / PDF" }).click();
  await expect(page.getByTestId("page-header")).toHaveCount(0);
  expect(await blocks.locator("option").allTextContents()).toEqual(before);

  // Väljer eleven ett ämne gäller det.
  await menuItem(page, "Spara");
  await save.getByLabel("Ämne").selectOption("matte");
  await save.getByRole("button", { name: "Skriv ut / PDF" }).click();
  await expect(page.getByTestId("page-header")).toHaveText(/^Matte · /);

  // Ett block med ett eget namn från förr: namnet står kvar tills eleven tömmer rubriken.
  await page.evaluate(async () => {
    const path = "/src/store.ts";
    const { useStore } = await import(path);
    const { notebook, index } = useStore.getState();
    const { drive: _, ...old } = notebook;
    useStore.setState({ notebook: { ...old, title: "prov_260115" }, index });
  });
  await expect(page.getByTestId("page-header")).toHaveCount(0);
  await menuItem(page, "Ämne och rubrik");
  const dialog = page.getByRole("dialog", { name: "Ämne och rubrik" });
  await expect(dialog.getByLabel("Rubrik")).toHaveValue("prov_260115");
  await dialog.getByLabel("Rubrik").fill("");
  await dialog.getByRole("button", { name: "Klar" }).click();
  await expect(blocks.locator("option:checked")).toHaveText(/^Block \d/);
});

test("K-AMNE-07: ämnet som byts medan blocket sparas i Drive gäller", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("themat.settings", JSON.stringify({ apiKey: "sk-ant-test", googleClientId: "test.apps.googleusercontent.com" })),
  );
  await page.reload();
  const uploads = await mockGoogle(page);
  // Uppladdningen dröjer tills ämnet har bytts.
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  await page.route("https://www.googleapis.com/upload/**", async (route) => {
    await held;
    await route.fallback();
  });
  await draw(page, [100, 100], [300, 140]);
  await menuItem(page, "Spara");
  const save = page.getByRole("dialog", { name: "Spara" });
  await save.getByLabel("Ämne").selectOption("matte");
  await save.getByRole("button", { name: "Spara i Google Docs" }).click();
  await menuItem(page, "Ämne och rubrik");
  const dialog = page.getByRole("dialog", { name: "Ämne och rubrik" });
  await dialog.getByRole("button", { name: "Fysik" }).click();
  await dialog.getByLabel("Rubrik").fill("Fart");
  await dialog.getByRole("button", { name: "Klar" }).click();
  release();
  await expect(page.getByRole("status").filter({ hasText: "Sparat i Google Drive" })).toBeVisible({ timeout: 15000 });
  expect(uploads).toHaveLength(2);
  await expect(page.getByTestId("page-header")).toHaveText(/^Fysik · Fart · /);
});

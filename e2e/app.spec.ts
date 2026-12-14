import { expect, test, type Page } from "@playwright/test";

// End-to-end-tester. Claude-API:et mockas, så inga riktiga anrop görs och
// ingen nyckel behövs. Varje test har krav-ID:n från README:n i namnet.

const TINY_PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAEAAAAAgCAIAAAAt/+nTAAAAOElEQVR4nO3PQQ0AIAwEsAP/nkFFX1sNXqq0s+qL+e8PoLwABgYGBgYGBgYGBgYGBgYGBgYGfncBqVcBP1zQYvsAAAAASUVORK5CYII=";

async function draw(page: Page, from: [number, number], to: [number, number]) {
  const svg = page.getByTestId("page").first();
  const box = (await svg.boundingBox())!;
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
  const hintText = (await hint.locator("text").boundingBox())!;
  const stroke = (await page.locator('path[data-author="student"]').boundingBox())!;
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
  const task = page.getByTestId("task-image");
  await expect(task).toHaveAttribute("data-author", "task");

  // Pennan ritar rakt över bilden utan att flytta den (låst i ritläge).
  const before = await task.boundingBox();
  const b = before!;
  const svg = (await page.getByTestId("page").boundingBox())!;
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
  await page.getByRole("button", { name: "Kamera" }).click();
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
  await page.getByRole("button", { name: "Inställningar" }).click();
  const dialog = page.getByRole("dialog", { name: "Inställningar" });
  await expect(dialog).toContainText("Claude Haiku 5.5");
  await expect(dialog.locator("select")).toHaveCount(0);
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

  await page.getByRole("button", { name: "Spara", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Spara" });
  await dialog.getByLabel("Ämne").selectOption("matte");
  await dialog.getByLabel("Namn").fill("uppgift");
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
  // Blocket får samma namn som filen
  await expect(page.getByLabel("Välj block")).toContainText(name!);
});

test("K-SAVE-03: Från Drive öppnar ett sparat block", async ({ page }) => {
  // Körs efter beforeEach-skriptet och vinner därför vid omladdning.
  await page.addInitScript(() =>
    localStorage.setItem("themat.settings", JSON.stringify({ apiKey: "sk-ant-test", googleClientId: "test.apps.googleusercontent.com" })),
  );
  await page.reload();
  await mockGoogle(page);
  await page.getByRole("button", { name: "Från Drive" }).click();
  await page.getByRole("button", { name: /fysik_261201_lab/ }).click();
  await expect(page.getByLabel("Välj block")).toContainText("fysik_261201_lab");
});

test("K-SAVE-04: utan klient-ID går det att spara via utskrift med filnamnet som förslag", async ({ page }) => {
  await page.evaluate(() => {
    (window as unknown as { printedTitle: string }).printedTitle = "";
    window.print = () => {
      (window as unknown as { printedTitle: string }).printedTitle = document.title;
    };
  });
  await page.getByRole("button", { name: "Spara", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Spara" });
  await expect(dialog.getByRole("button", { name: "Spara i Google Docs" })).toHaveCount(0);
  await dialog.getByLabel("Ämne").selectOption("fysik");
  await dialog.getByLabel("Namn").fill("labb 2");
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
  await page.getByRole("button", { name: "Spara", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Spara" });
  await dialog.getByLabel("Ämne").selectOption("matte");
  await dialog.getByLabel("Namn").fill("ekvationer");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    dialog.getByRole("button", { name: "Spara som fil" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^matte_\d{6}_ekvationer\.themat\.json$/);
  const path = await download.path();

  // Radera blocket lokalt och öppna filen igen.
  page.on("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Inställningar" }).click();
  await page.getByRole("button", { name: "Radera blocket" }).click();
  await expect(page.locator('path[data-author="student"]')).toHaveCount(0);
  await page.getByTestId("notebook-input").setInputFiles(path);
  await expect(page.locator('path[data-author="student"]')).toHaveCount(2);
  await expect(page.getByLabel("Välj block")).toContainText(/matte_\d{6}_ekvationer/);
});

test("K-ROT-01: Rotera vrider skärmen eller visar kortkommandot", async ({ page }) => {
  await page.getByRole("button", { name: "Rotera" }).click();
  await expect(page.getByRole("status").filter({ hasText: /Ctrl \+ Shift|vreds/ })).toBeVisible();
});

test("K-FS-01: Helskärm-knappen slår på och av helskärm", async ({ page }) => {
  await page.getByRole("button", { name: "Helskärm" }).click();
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true);
  await page.getByRole("button", { name: "Lämna helskärm" }).click();
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(false);
});

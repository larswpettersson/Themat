import { expect, test, type Page } from "@playwright/test";

// Artefaktversionen med en låtsad window.claude: sample (handledaren), db och
// user (lagring), mcp (Google Drive) och downloads. Inga riktiga anrop görs.

declare global {
  interface Window {
    __mock: {
      sample: { prompt: string; images: number; opts: Record<string, unknown> }[];
      mcp: { tool: string; input: Record<string, unknown> }[];
      files: Record<string, { name: string; content: string; modified: string; trashed?: boolean }>;
      driveDown?: boolean;
    };
  }
}

/** Låtsad window.claude. Drive-filerna sparas i sessionStorage, så att de finns kvar efter omladdning. */
function installMock() {
  const saved = JSON.parse(sessionStorage.getItem("mockFiles") ?? "{}");
  const m: Window["__mock"] = { sample: [], mcp: [], files: saved, driveDown: sessionStorage.getItem("driveDown") === "1" };
  window.__mock = m;
  const persist = () => sessionStorage.setItem("mockFiles", JSON.stringify(m.files));
  let n = Object.keys(saved).length;
  const fileProps = { fileId: { type: "string" } };
  const schemas: Record<string, unknown> = {
    create_file: {
      type: "object",
      properties: { title: { type: "string" }, mimeType: { type: "string" }, content: { type: "string" } },
      required: ["title"],
    },
    update_file: {
      type: "object",
      properties: { ...fileProps, title: { type: "string" }, mimeType: { type: "string" }, content: { type: "string" } },
      required: ["fileId"],
    },
    trash_file: { type: "object", properties: fileProps, required: ["fileId"] },
    search_files: { type: "object", properties: { query: { type: "string" } } },
    list_recent_files: { type: "object", properties: {} },
    read_file_content: { type: "object", properties: fileProps, required: ["fileId"] },
  };
  const text = (v: unknown) => ({ content: [{ type: "text", text: JSON.stringify(v) }], payload: v });
  const caps: Record<string, unknown> = {
    sample: Object.assign(async () => ({ text: "", truncated: false }), {
      limits: async () => ({ maxPromptBytes: 262144, images: { maxCount: 5, maxInputBytes: 2e7, mediaTypes: ["image/jpeg"] } }),
      json: async (prompt: string, opts: Record<string, unknown>) => {
        m.sample.push({ prompt, images: (opts.images as Blob[]).length, opts: { ...opts, images: undefined } });
        await new Promise((r) => setTimeout(r, 50));
        return {
          seen: "x + 1 = 3",
          notes: [{ text: "Vad händer om du drar bort 1 på båda sidor?", target: { x: 100, y: 100, w: 200, h: 60 }, markup: "underline" }],
        };
      },
    }),
    mcp: {
      listTools: async () => ({ servers: [{ server: "Google Drive", authStatus: "connected", tools: [] }], fileArgs: false }),
      describeTool: async (_s: string, tool: string) => ({ name: tool, description: "", inputSchema: schemas[tool] }),
      callTool: async (server: string, tool: string, input: Record<string, unknown>) => {
        if (m.driveDown) throw { code: "server_not_connected", message: "" };
        if (server !== "Google Drive") throw { code: "server_not_connected", message: "" };
        m.mcp.push({ tool, input });
        const now = new Date().toISOString();
        if (tool === "create_file") {
          const id = `fil${++n}`;
          m.files[id] = { name: String(input.title), content: String(input.content ?? ""), modified: now };
          persist();
          return text({ id, name: input.title });
        }
        if (tool === "update_file") {
          const f = m.files[String(input.fileId)];
          if (!f) throw { code: "tool_error", message: "File not found" };
          if (input.title) f.name = String(input.title);
          if (input.content !== undefined) f.content = String(input.content);
          f.modified = now;
          persist();
          return text({ id: input.fileId });
        }
        if (tool === "trash_file") {
          m.files[String(input.fileId)].trashed = true;
          persist();
          return text({ id: input.fileId, trashed: true });
        }
        if (tool === "search_files" || tool === "list_recent_files") {
          return text({
            files: Object.entries(m.files)
              .filter(([, f]) => !f.trashed)
              .map(([id, f]) => ({ id, name: f.name, modifiedTime: f.modified })),
          });
        }
        if (tool === "read_file_content") {
          const f = m.files[String(input.fileId)];
          if (!f) throw { code: "tool_error", message: "not found" };
          return { content: [{ type: "text", text: f.content }], payload: JSON.parse(f.content) };
        }
        throw { code: "tool_error", message: "okänt verktyg" };
      },
    },
  };
  window.claude = { use: async (name: string) => caps[name] ?? null };
}

const liveFiles = (page: Page) =>
  page.evaluate(() => Object.entries(window.__mock.files).filter(([, f]) => !f.trashed).map(([id, f]) => ({ id, ...f })));

async function draw(page: Page, from: [number, number], to: [number, number]) {
  const box = (await page.getByTestId("page").first().boundingBox())!;
  const k = box.width / 794;
  await page.mouse.move(box.x + from[0] * k, box.y + from[1] * k);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) {
    const t = i / 8;
    await page.mouse.move(box.x + (from[0] + (to[0] - from[0]) * t) * k, box.y + (from[1] + (to[1] - from[1]) * t) * k);
  }
  await page.mouse.up();
}

test.describe("med Claude", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(installMock);
    await page.goto("/");
    await expect(page.getByTestId("page")).toHaveCount(1);
  });

  test("A-TUTOR-01: handledaren svarar via Claude utan API-nyckel", async ({ page }) => {
    await draw(page, [100, 120], [300, 130]);
    await page.getByRole("button", { name: "Fråga handledaren" }).click();
    await expect(page.getByTestId("hint")).toHaveCount(1);
    const calls = await page.evaluate(() => window.__mock.sample);
    expect(calls).toHaveLength(1);
    expect(calls[0].images).toBe(1);
    expect(calls[0].opts.modelTier).toBe("quick");
    expect(calls[0].prompt).toContain("handledare");
    expect(calls[0].prompt).toContain('"notes"');
    expect(calls[0].prompt).toContain('"student_regions":[{');
  });

  test("A-UI-01: bara Google Drive som lagring, inga andra sparval", async ({ page }) => {
    for (const name of ["Kamera", "Rotera", "Spara", "Öppna fil", "Från Drive"]) {
      await expect(page.getByRole("button", { name, exact: true })).toHaveCount(0);
    }
    await page.getByRole("button", { name: "Inställningar" }).click();
    const dlg = page.getByRole("dialog", { name: "Inställningar" });
    await expect(dlg.getByText("Claude API-nyckel")).toHaveCount(0);
    await expect(dlg.getByText("Google klient-ID")).toHaveCount(0);
    await expect(dlg.getByRole("link", { name: "papperskorgen i Google Drive" })).toHaveAttribute(
      "href",
      "https://drive.google.com/drive/trash",
    );
    await dlg.getByRole("button", { name: "Visa Drive-kopplingens verktyg" }).click();
    await expect(page.getByTestId("drive-diagnostics")).toContainText("update_file");
    await expect(page.getByTestId("drive-diagnostics")).toContainText("trash_file");
  });

  test("A-DRIVE-01: blocket sparas som en fil i Drive, skrivs över och läses in igen", async ({ page }) => {
    await draw(page, [100, 120], [300, 130]);
    await expect(page.getByTestId("save-status")).toHaveText("Sparat i Drive");
    await expect.poll(async () => (await liveFiles(page)).length).toBe(1);
    const [first] = await liveFiles(page);
    expect(first.name).toBe("Mitt block.themat.json");
    expect(JSON.parse(first.content).pages[0].elements).toHaveLength(1);

    // Mer skrift: samma fil skrivs över, ingen ny skapas.
    await draw(page, [100, 300], [300, 330]);
    await expect
      .poll(async () => JSON.parse((await liveFiles(page))[0].content).pages[0].elements.length, { timeout: 10_000 })
      .toBe(2);
    expect(await liveFiles(page)).toHaveLength(1);

    // Byt namn: filen byter namn.
    await page.getByRole("button", { name: "Byt namn" }).click();
    const box = page.getByRole("textbox", { name: "Nytt namn på blocket:" });
    await box.fill("Ekvationer");
    await box.press("Enter");
    await expect.poll(async () => (await liveFiles(page))[0].name, { timeout: 10_000 }).toBe("Ekvationer.themat.json");

    // Ladda om: listan och blocket kommer från Drive.
    await page.reload();
    await expect(page.getByRole("combobox").first()).toContainText("Ekvationer");
    await expect(page.locator('path[data-author="student"]')).toHaveCount(2);
    // Ändring efter omladdning skriver över samma fil.
    await draw(page, [100, 500], [300, 530]);
    await expect
      .poll(async () => JSON.parse((await liveFiles(page))[0].content).pages[0].elements.length, { timeout: 10_000 })
      .toBe(3);
    expect(await liveFiles(page)).toHaveLength(1);
  });

  test("A-DRIVE-02: radera lägger blocket i Drives papperskorg och visar var det finns", async ({ page }) => {
    await draw(page, [100, 120], [300, 130]);
    await expect.poll(async () => (await liveFiles(page)).length).toBe(1);
    await page.getByRole("button", { name: "Radera block" }).click();
    await expect(page.getByText(/papperskorgen i Google Drive och kan hämtas tillbaka/)).toBeVisible();
    await page.getByRole("button", { name: "Avbryt" }).click();
    expect(await liveFiles(page)).toHaveLength(1);
    await page.getByRole("button", { name: "Radera block" }).click();
    await page.getByRole("button", { name: "OK" }).click();
    await expect(page.getByRole("link", { name: "Öppna papperskorgen" })).toHaveAttribute(
      "href",
      "https://drive.google.com/drive/trash",
    );
    const trashed = await page.evaluate(() => window.__mock.mcp.filter((c) => c.tool === "trash_file"));
    expect(trashed).toHaveLength(1);
    await expect(page.locator('path[data-author="student"]')).toHaveCount(0);
  });

  test("A-DRIVE-03: utan Drive-koppling sägs det tydligt att inget sparas", async ({ page }) => {
    await page.evaluate(() => sessionStorage.setItem("driveDown", "1"));
    await page.reload();
    await draw(page, [100, 120], [300, 130]);
    await expect(page.getByText(/Inte sparat i Google Drive\. Google Drive är inte kopplat i Claude/)).toBeVisible();
    await expect(page.getByTestId("save-status")).toHaveText("Inte sparat");
  });
});

test("A-NOCLAUDE-01: utanför Claude säger appen att inget sparas och handledaren saknas", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText(/Inte sparat i Google Drive/)).toBeVisible();
  await page.getByRole("button", { name: "Fråga handledaren" }).click();
  await expect(page.getByText(/Handledaren finns bara när Themat är öppen i Claude/)).toBeVisible();
});

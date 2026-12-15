import { expect, test, type Page } from "@playwright/test";

// Artefaktversionen med en låtsad window.claude: sample (handledaren), db och
// user (lagring), mcp (Google Drive) och downloads. Inga riktiga anrop görs.

declare global {
  interface Window {
    __mock: {
      sample: { prompt: string; images: number; opts: Record<string, unknown> }[];
      db: Map<string, Record<string, unknown>>;
      mcp: { tool: string; input: Record<string, unknown> }[];
      files: Map<string, { name: string; content: string }>;
      downloads: { filename: string; size: number }[];
    };
  }
}

function installMock() {
  const m: Window["__mock"] = { sample: [], db: new Map(), mcp: [], files: new Map(), downloads: [] };
  window.__mock = m;
  const schemas: Record<string, unknown> = {
    create_file: {
      type: "object",
      properties: { title: { type: "string" }, mimeType: { type: "string" }, content: { type: "string" } },
      required: ["title"],
    },
    search_files: { type: "object", properties: { query: { type: "string" } } },
    list_recent_files: { type: "object", properties: {} },
    read_file_content: { type: "object", properties: { fileId: { type: "string" } }, required: ["fileId"] },
    download_file_content: { type: "object", properties: { fileId: { type: "string" } } },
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
    user: { id: async () => "elev1" },
    db: {
      doc: (path: string) => ({
        get: async () => ({ exists: m.db.has(path), data: () => m.db.get(path) }),
        set: async (d: Record<string, unknown>) => void m.db.set(path, d),
        delete: async () => void m.db.delete(path),
      }),
    },
    downloads: {
      save: async (r: { filename: string; data: string }) => {
        m.downloads.push({ filename: r.filename, size: r.data.length });
        return { status: "saved" };
      },
    },
    mcp: {
      listTools: async () => ({ servers: [{ server: "Google Drive", authStatus: "connected", tools: [] }], fileArgs: false }),
      describeTool: async (_s: string, tool: string) => ({ name: tool, description: "", inputSchema: schemas[tool] }),
      callTool: async (server: string, tool: string, input: Record<string, unknown>) => {
        if (server !== "Google Drive") throw { code: "server_not_connected", message: "" };
        m.mcp.push({ tool, input });
        if (tool === "create_file") {
          const id = `fil${m.files.size + 1}`;
          m.files.set(id, { name: String(input.title), content: String(input.content ?? "") });
          return text({ id, webViewLink: `https://drive.google.com/file/d/${id}/view` });
        }
        if (tool === "search_files" || tool === "list_recent_files") {
          return text({
            files: [...m.files].map(([id, f]) => ({ id, name: f.name, modifiedTime: "2026-12-15T08:00:00Z" })),
          });
        }
        if (tool === "read_file_content") {
          const f = m.files.get(String(input.fileId));
          if (!f) throw { code: "tool_error", message: "not found" };
          return { content: [{ type: "text", text: f.content }], payload: JSON.parse(f.content) };
        }
        throw { code: "tool_error", message: "okänt verktyg" };
      },
    },
  };
  window.claude = { use: async (name: string) => caps[name] ?? null };
}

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

  test("A-UI-01: inga funktioner som inte fungerar i Claude visas", async ({ page }) => {
    await expect(page.getByRole("button", { name: "Kamera" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Rotera" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Från Drive" })).toBeVisible();
    await page.getByRole("button", { name: "Inställningar" }).click();
    const dlg = page.getByRole("dialog", { name: "Inställningar" });
    await expect(dlg.getByText("Claude API-nyckel")).toHaveCount(0);
    await expect(dlg.getByText("Google klient-ID")).toHaveCount(0);
    await dlg.getByRole("button", { name: "Visa Drive-kopplingens verktyg" }).click();
    await expect(page.getByTestId("drive-diagnostics")).toContainText("create_file");
    await expect(page.getByTestId("drive-diagnostics")).toContainText("title*");
    await dlg.getByRole("button", { name: "Avbryt" }).click();
    await page.getByRole("button", { name: "Spara", exact: true }).click();
    const save = page.getByRole("dialog", { name: "Spara" });
    await expect(save.getByRole("button", { name: "Skriv ut / PDF" })).toHaveCount(0);
    await expect(save.getByRole("button", { name: "Spara i Google Drive" })).toBeVisible();
  });

  test("A-STORE-01: blocken sparas privat i Claude-kontot och läses in igen", async ({ page }) => {
    await draw(page, [100, 120], [300, 130]);
    await expect
      .poll(() => page.evaluate(() => [...window.__mock.db.keys()].sort()))
      .toEqual(expect.arrayContaining(["data/users/elev1/kv_notebooks", expect.stringMatching(/^data\/users\/elev1\/kv_nb:/)]));
    // Ny sida som läser samma db: blocket finns kvar.
    const saved = await page.evaluate(() => [...window.__mock.db]);
    await page.addInitScript((entries) => {
      window.__mock.db = new Map(entries as [string, Record<string, unknown>][]);
    }, saved);
    await page.reload();
    await expect(page.locator('path[data-author="student"]')).toHaveCount(1);
  });

  test("A-DLG-01: byt namn och radera med rutor på sidan i stället för webbläsarens", async ({ page }) => {
    await page.getByRole("button", { name: "Byt namn" }).click();
    const box = page.getByRole("textbox", { name: "Nytt namn på blocket:" });
    await box.fill("Ekvationer");
    await box.press("Enter");
    await expect(page.getByRole("combobox").first()).toContainText("Ekvationer");
    await page.getByRole("button", { name: "Radera block" }).click();
    await page.getByRole("button", { name: "Avbryt" }).click();
    await expect(page.getByRole("combobox").first()).toContainText("Ekvationer");
    await page.getByRole("button", { name: "Radera block" }).click();
    await page.getByRole("button", { name: "OK" }).click();
    await expect(page.getByRole("combobox").first()).not.toContainText("Ekvationer");
  });

  test("A-DRIVE-01: spara i Google Drive via kopplingen och öppna igen", async ({ page }) => {
    await draw(page, [100, 120], [300, 130]);
    await page.getByRole("button", { name: "Spara", exact: true }).click();
    await page.getByRole("dialog", { name: "Spara" }).getByRole("button", { name: "Spara i Google Drive" }).click();
    await expect(page.getByText(/Sparat i Google Drive/)).toBeVisible();
    const created = await page.evaluate(() => window.__mock.mcp.filter((c) => c.tool === "create_file").map((c) => c.input));
    expect(created[0].title).toMatch(/\.themat\.json$/);
    expect(created[0].mimeType).toBe("application/json");
    expect(JSON.parse(String(created[0].content)).pages).toHaveLength(1);

    // Radera blocket här och hämta det från Drive.
    await page.getByRole("button", { name: "Radera block" }).click();
    await page.getByRole("button", { name: "OK" }).click();
    await expect(page.locator('path[data-author="student"]')).toHaveCount(0);
    await page.getByRole("button", { name: "Från Drive" }).click();
    const dlg = page.getByRole("dialog", { name: "Öppna från Google Drive" });
    await dlg.getByRole("button", { name: /uppgift/ }).click();
    await expect(page.locator('path[data-author="student"]')).toHaveCount(1);
  });

  test("A-FILE-01: spara som fil via Claudes nedladdning", async ({ page }) => {
    await page.getByRole("button", { name: "Spara", exact: true }).click();
    await page.getByRole("dialog", { name: "Spara" }).getByRole("button", { name: "Spara som fil" }).click();
    await expect(page.getByText(/Sparade .*Öppna den igen/)).toBeVisible();
    const d = await page.evaluate(() => window.__mock.downloads);
    expect(d[0].filename).toMatch(/\.themat\.json$/);
  });
});

test("A-NOCLAUDE-01: utanför Claude säger appen att inget sparas och handledaren saknas", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText(/Blocken sparas inte|bara i den här webbläsaren/)).toBeVisible();
  await page.getByRole("button", { name: "Fråga handledaren" }).click();
  await expect(page.getByText(/Handledaren finns bara när Themat är öppen i Claude/)).toBeVisible();
});

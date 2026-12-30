import { expect, test, type Page } from "@playwright/test";
import { checkCalmToolbar, checkHelpCoversAll, checkNoAi, checkOneRow, menuItem, moreItems, switchAi } from "../../e2e/helpers.ts";
import { deviceVoice, listen, soundBlockJson, spySound } from "../../e2e/soundBlock";

// Artefaktversionen med en låtsad window.claude: sample (handledaren), db och
// user (lagring), mcp (Google Drive) och downloads. Inga riktiga anrop görs.

declare global {
  interface Window {
    __mock: {
      sample: { prompt: string; images: number; opts: Record<string, unknown> }[];
      mcp: { tool: string; input: Record<string, unknown> }[];
      files: Record<string, { name: string; content: string; modified: string; trashed?: boolean; mime?: string; parent?: string }>;
      driveDown?: boolean;
      /** Handledaren svarar inte förrän detta är false. */
      hold?: boolean;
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
    // Som den riktiga kopplingen: "content" är ett gammalt base64-fält, update_file ändrar inte innehåll.
    create_file: {
      type: "object",
      properties: {
        title: { type: "string" },
        mimeType: { type: "string" },
        content: { type: "string" },
        textContent: { type: "string" },
        base64Content: { type: "string" },
        contentMimeType: { type: "string" },
        disableConversionToGoogleType: { type: "boolean" },
        parentId: { type: "string" },
      },
      required: ["title"],
    },
    download_file_content: { type: "object", properties: fileProps, required: ["fileId"] },
    trash_file: { type: "object", properties: fileProps, required: ["fileId"] },
    search_files: {
      type: "object",
      properties: { query: { type: "string" }, excludeContentSnippets: { type: "boolean" }, pageSize: { type: "integer" } },
    },
    list_recent_files: { type: "object", properties: {} },
    read_file_content: { type: "object", properties: fileProps, required: ["fileId"] },
  };
  const allowed = new Set<string>();
  const text = (v: unknown) => ({ content: [{ type: "text", text: JSON.stringify(v) }], payload: v });
  const caps: Record<string, unknown> = {
    sample: Object.assign(async () => ({ text: "", truncated: false }), {
      limits: async () => ({ maxPromptBytes: 262144, images: { maxCount: 5, maxInputBytes: 2e7, mediaTypes: ["image/jpeg"] } }),
      json: async (prompt: string, opts: Record<string, unknown>) => {
        m.sample.push({ prompt, images: (opts.images as Blob[]).length, opts: { ...opts, images: undefined } });
        await new Promise((r) => setTimeout(r, 50));
        while (m.hold) await new Promise((r) => setTimeout(r, 20));
        if (prompt.includes("handstil, av hennes egna"))
          return { text: "x=2", message: "", letters: [], drawn: ["x", "=", "2"].map((char) => ({ char, strokes: [[0, 40, 50, 100]] })) };
        const odd = (window as unknown as { odd?: unknown[] }).odd;
        if (prompt.includes("explanogram") && odd?.length) return odd.shift();
        if (prompt.includes("explanogram")) return { steps: [{ title: "Hela uträkningen", regions: ["r1"] }] };
        return {
          seen: "x + 1 = 3",
          notes: [{ text: "Vad händer om du drar bort 1 på båda sidor?", target: { x: 100, y: 100, w: 200, h: 60 }, markup: "underline" }],
        };
      },
    }),
    mcp: {
      listTools: async () => ({ servers: [{ server: "Google Drive", authStatus: "connected", tools: [] }], fileArgs: false }),
      // Som i Claude: ett verktyg beskrivs först när det tillåtits, och det tillåts när det anropas.
      describeTool: async (_s: string, tool: string) => {
        if (!allowed.has(tool)) throw { code: "not_in_manifest", message: "" };
        return { name: tool, description: "", inputSchema: schemas[tool] };
      },
      callTool: async (server: string, tool: string, input: Record<string, unknown>) => {
        if (m.driveDown) throw { code: "server_not_connected", message: "" };
        if (server !== "Google Drive") throw { code: "server_not_connected", message: "" };
        m.mcp.push({ tool, input });
        allowed.add(tool);
        const now = new Date().toISOString();
        if (tool === "create_file") {
          const b64 = (input.base64Content ?? input.content) as string | undefined;
          if (input.textContent !== undefined && b64 !== undefined) throw { code: "tool_error", message: "both" };
          let content = String(input.textContent ?? "");
          if (b64 !== undefined) {
            if (!/^[A-Za-z0-9+/=]*$/.test(b64)) throw { code: "tool_error", message: "The file content is not a valid base64 string." };
            content = new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
          }
          if (!input.contentMimeType) throw { code: "tool_error", message: "contentMimeType required" };
          const id = `fil${++n}`;
          m.files[id] = {
            name: String(input.title),
            content,
            modified: now,
            mime: String(input.contentMimeType),
            parent: input.parentId ? String(input.parentId) : "root",
          };
          persist();
          return text({ id, title: input.title, modifiedTime: now, mimeType: input.contentMimeType });
        }
        if (tool === "trash_file") {
          m.files[String(input.fileId)].trashed = true;
          persist();
          return text({ id: input.fileId, trashed: true });
        }
        if (tool === "search_files" || tool === "list_recent_files") {
          const folders = String(input.query ?? "").includes("vnd.google-apps.folder");
          return text({
            files: Object.entries(m.files)
              .filter(([, f]) => !f.trashed && (f.mime === "application/vnd.google-apps.folder") === folders)
              .map(([id, f]) => ({ id, title: f.name, modifiedTime: f.modified, capabilities: { canTrash: true } })),
          });
        }
        if (tool === "download_file_content") {
          const f = m.files[String(input.fileId)];
          if (!f) throw { code: "tool_error", message: "not found" };
          const blob = btoa(String.fromCharCode(...new TextEncoder().encode(f.content)));
          return {
            content: [
              { type: "resource", resource: { uri: `googledrive://file/${input.fileId}`, mimeType: "application/json", blob } },
              { type: "text", text: JSON.stringify({ id: input.fileId, title: f.name, content: "(file sent separately)" }) },
            ],
            payload: { id: input.fileId, title: f.name, content: "(file sent separately)" },
          };
        }
        if (tool === "read_file_content") {
          // Textversionen: [ och ] skyddas med bakstreck, som hos den riktiga kopplingen.
          const f = m.files[String(input.fileId)];
          if (!f) throw { code: "tool_error", message: "not found" };
          const v = { fileContent: f.content.replace(/[[\]]/g, "\\$&"), title: f.name };
          return text(v);
        }
        throw { code: "tool_error", message: "okänt verktyg" };
      },
    },
  };
  window.claude = { use: async (name: string) => caps[name] ?? null };
  // Som i Claudes ram i Safari: fetch av data:-URL:er stoppas ("Load failed").
  const realFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) =>
    String(input instanceof Request ? input.url : input).startsWith("data:")
      ? Promise.reject(new TypeError("Load failed"))
      : realFetch(input, init);
}

const liveFiles = (page: Page) =>
  page.evaluate(() =>
    Object.entries(window.__mock.files)
      .filter(([, f]) => !f.trashed && f.mime !== "application/vnd.google-apps.folder")
      .map(([id, f]) => ({ id, ...f })),
  );
const folders = (page: Page) =>
  page.evaluate(() =>
    Object.entries(window.__mock.files)
      .filter(([, f]) => f.mime === "application/vnd.google-apps.folder")
      .map(([id, f]) => ({ id, ...f })),
  );

async function draw(page: Page, from: [number, number], to: [number, number], pause = 0) {
  const box = (await page.getByTestId("page").first().boundingBox())!;
  const k = box.width / 794;
  await page.mouse.move(box.x + from[0] * k, box.y + from[1] * k);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) {
    const t = i / 8;
    await page.mouse.move(box.x + (from[0] + (to[0] - from[0]) * t) * k, box.y + (from[1] + (to[1] - from[1]) * t) * k);
    if (pause) await page.waitForTimeout(pause);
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
    // iPad: långt tryck med pennan får inte markera text och visa iOS kopieringsmeny.
    expect(await page.evaluate(() => getComputedStyle(document.body).webkitUserSelect || getComputedStyle(document.body).userSelect)).toBe("none");
    // Infoga uppgift går direkt till bildvalet: ingen kamera i artefakten.
    await expect(page.getByRole("button", { name: "Infoga uppgift" })).not.toHaveAttribute("aria-haspopup");
    const more = await moreItems(page);
    for (const name of ["Rotera", "Spara", "Öppna fil", "Från Drive"]) expect(more).not.toContain(name);
    await menuItem(page, "Inställningar");
    const dlg = page.getByRole("dialog", { name: "Inställningar" });
    await expect(dlg.getByText("Claude API-nyckel")).toHaveCount(0);
    // K-SET-03: AI är på från början, och knappen saknar nyckelfält.
    await expect(dlg.getByRole("switch", { name: "Använd AI" })).toBeChecked();
    await expect(dlg.getByText("Google klient-ID")).toHaveCount(0);
    await expect(dlg.getByRole("link", { name: "papperskorgen i Google Drive" })).toHaveAttribute(
      "href",
      "https://drive.google.com/drive/trash",
    );
    await dlg.getByRole("button", { name: "Visa Drive-kopplingens verktyg" }).click();
    await expect(page.getByTestId("drive-diagnostics")).toContainText("download_file_content");
    await expect(page.getByTestId("drive-diagnostics")).toContainText("trash_file");
  });

  test("K-TOOLBAR-01 / K-HELP-01: lugn verktygsrad på en rad, och Hjälp förklarar alla knappar", async ({ page }) => {
    await checkCalmToolbar(page);
    await checkHelpCoversAll(page);
  });

  test("K-TOOLBAR-03: verktygsraden är en rad på alla bredder", async ({ page }) => {
    await draw(page, [100, 120], [300, 130]);
    await expect(page.getByTestId("save-status")).toHaveText("Sparat i Drive", { timeout: 20_000 });
    await checkOneRow(page);
  });

  test("A-EXPL-01: Föreslå ordning i uppspelningen går via Claude (sample)", async ({ page }) => {
    await draw(page, [100, 120], [300, 130]);
    await page.getByRole("button", { name: "Spela upp" }).click();
    const player = page.getByRole("region", { name: "Spela upp" });
    await player.getByRole("button", { name: "Föreslå ordning" }).click();
    await expect(player.getByTestId("explain-title")).toHaveText("Hela uträkningen");
    const calls = await page.evaluate(() => window.__mock.sample);
    expect(calls).toHaveLength(1);
    expect(calls[0].prompt).toContain("explanogram");
    expect(calls[0].images).toBe(1);
  });

  test("A-EXPL-02: ett svar i fel form ger ett nytt försök, och ett önskemål som inte går säger varför", async ({ page }) => {
    await draw(page, [100, 120], [300, 130]);
    await page.getByRole("button", { name: "Spela upp" }).click();
    const player = page.getByRole("region", { name: "Spela upp" });
    const suggest = player.getByRole("button", { name: "Föreslå ordning" });
    const ask = async (odd: unknown[]) => {
      await page.evaluate((o) => {
        window.__mock.sample = [];
        (window as unknown as { odd: unknown[] }).odd = o;
      }, odd);
      await suggest.click();
      await expect(suggest).toHaveText("Tänker…");
      await expect(suggest).toHaveText("Föreslå ordning");
      return page.evaluate(() => window.__mock.sample.length);
    };
    expect(await ask([{ svar: "nej" }, [{ regions: ["r1"], title: "Utan steps" }]])).toBe(2);
    await expect(player.getByTestId("explain-title")).toHaveText("Utan steps");
    expect(await ask([{ svar: "nej" }, null])).toBe(2);
    await expect(page.getByText("Förslaget gick inte att läsa. Försök igen.")).toBeVisible();
    expect(await ask([{ steps: [], message: "Jag kan bara ändra ordningen." }])).toBe(1);
    await expect(page.getByText("Jag kan bara ändra ordningen.")).toBeVisible();
  });

  /** Claudes diktering och röst. unavailable: svenska stöds inte. */
  async function withVoice(page: Page, unavailable = false) {
    await page.addInitScript((unavailable) => {
      const w = window as unknown as Record<string, unknown>;
      const said: unknown[] = [];
      w.said = said;
      type F = (e: Record<string, unknown>) => void;
      let final: F, state: F;
      w.hear = (text: string) => final({ text });
      const extra: Record<string, unknown> = {
        dictation: {
          start: async (o: { language: string }) => {
            w.language = o.language;
            if (unavailable) throw { code: "unavailable", message: "" };
            state({ state: "listening" });
          },
          stop: async () => state({ state: "idle", reason: "stopped" }),
          onPartial: () => () => undefined,
          onFinal: (f: F) => ((final = f), () => undefined),
          onState: (f: F) => ((state = f), () => undefined),
        },
        tts: {
          languages: async () => ["en", "sv"],
          speak: async (text: string, o: unknown) => {
            said.push([text, o]);
            if (w.ttsError) throw { code: w.ttsError, message: "" };
            await new Promise((r) => setTimeout(r, 100));
            return { playedMs: 100 };
          },
          stop: async () => undefined,
        },
      };
      const original = window.claude!.use;
      window.claude = { use: async (name) => extra[name] ?? original(name) };
    }, unavailable);
    await page.reload();
    await expect(page.getByTestId("page")).toHaveCount(1);
  }

  test("A-VOICE-01: Berätta använder Claudes diktering och uppspelningen Claudes röst, på svenska och i ord", async ({ page }) => {
    await withVoice(page);
    await draw(page, [100, 220], [300, 230]);
    await page.getByRole("button", { name: "Spela upp" }).click();
    await page.getByRole("button", { name: "Berätta" }).click();
    const box = page.getByTestId("recorder");
    await box.getByRole("button", { name: "Tala in" }).click();
    await page.evaluate(() => (window as unknown as { hear: (t: string) => void }).hear("Här är x = 5"));
    await expect(box.getByRole("textbox", { name: "Beskrivning" })).toHaveValue("Här är x = 5");
    await box.getByRole("button", { name: "Klar och lyssna" }).click();
    await expect(page.getByTestId("explain-subtitle")).toHaveText("Här är x = 5");
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { said: unknown[] }).said))
      .toEqual([["Här är x är lika med 5", { voice: "buttery", language: "sv", rate: 1.1 }]]);
    expect(await page.evaluate(() => (window as unknown as { language: string }).language)).toBe("sv");
  });

  /** Enhetens röst, låtsad: device är det den har läst. */
  async function withDevice(page: Page) {
    await page.addInitScript(() => {
      const w = window as unknown as Record<string, unknown>;
      w.device = [];
      w.SpeechSynthesisUtterance = class {
        text: string;
        constructor(text: string) {
          this.text = text;
        }
      };
      Object.defineProperty(window, "speechSynthesis", {
        configurable: true,
        value: {
          cancel: () => undefined,
          speak: (u: { text: string; onstart?: () => void; onend?: () => void }) => {
            (w.device as string[]).push(u.text);
            u.onstart?.();
            setTimeout(() => u.onend?.(), 50);
          },
          getVoices: () => [{ lang: "sv-SE", localService: true, default: true, name: "Alma", voiceURI: "a" }],
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
        },
      });
    });
  }

  test("A-VOICE-04: tipsen läses också med Claudes röst, och ett eget röstval respekteras", async ({ page }) => {
    await withDevice(page);
    await withVoice(page);
    const claude = () => page.evaluate(() => (window as unknown as { said: [string, { voice: string }][] }).said.map((x) => x[1].voice));
    const device = () => page.evaluate(() => (window as unknown as { device: string[] }).device.filter(Boolean).length);
    await draw(page, [100, 220], [300, 230]);
    await page.getByRole("button", { name: "Fråga handledaren" }).click();
    const speak = page.getByTestId("hint-speak").first();
    await speak.click();
    await expect.poll(claude).toEqual(["buttery"]);
    expect(await device()).toBe(0);

    await menuItem(page, "Inställningar");
    const dialog = page.getByRole("dialog", { name: "Inställningar" });
    await expect(dialog.getByRole("radio", { name: "Claude (Buttery)" })).toBeVisible();
    await dialog.getByRole("radio", { name: "Alma" }).check();
    await dialog.getByRole("button", { name: "Spara" }).click();
    await speak.click();
    await expect.poll(device).toBe(1);
    expect(await claude()).toHaveLength(1);
  });

  test("A-VOICE-07: hastigheten ändrar farten på Claudes röst mitt i frasen, inom det den klarar", async ({ page }) => {
    await withVoice(page);
    await page.evaluate(async () => {
      const w = window as unknown as { rates: number[]; said: unknown[] };
      w.rates = [];
      const tts = (await window.claude!.use("tts")) as Record<string, unknown>;
      tts.speak = (...a: unknown[]) => (w.said.push(a), new Promise(() => undefined));
      tts.setRate = async (r: number) => void w.rates.push(r);
    });
    await draw(page, [100, 220], [300, 230]);
    await page.getByRole("button", { name: "Spela upp" }).click();
    await page.getByRole("button", { name: "Berätta" }).click();
    const box = page.getByTestId("recorder");
    await box.getByRole("textbox", { name: "Beskrivning" }).fill("En lång fras om strecket som ritas här på sidan");
    await box.getByRole("button", { name: "Klar och lyssna" }).click();
    const said = () => page.evaluate(() => (window as unknown as { said: unknown[] }).said.length);
    await expect.poll(said).toBe(1);
    for (let i = 0; i < 4; i++) await page.getByRole("button", { name: "Hastighet" }).click();
    expect(await page.evaluate(() => (window as unknown as { rates: number[] }).rates)).toEqual([1.375, 1.5, 0.825, 1.1]);
    // Samma läsning fortsätter.
    expect(await said()).toBe(1);
  });

  test("A-VOICE-06: bara en röst i taget, och enhetens röst startar direkt i trycket", async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as Record<string, unknown>;
      const log: string[] = [];
      w.log = log;
      w.SpeechSynthesisUtterance = class {
        text: string;
        constructor(text: string) {
          this.text = text;
        }
      };
      Object.defineProperty(window, "speechSynthesis", {
        configurable: true,
        value: {
          speaking: false,
          cancel() {
            this.speaking = false;
            log.push("enheten stoppas");
          },
          speak(u: { text: string; onstart?: () => void }) {
            if (!u.text) return;
            this.speaking = true;
            log.push(`enheten läser${window.event?.type === "click" ? " i trycket" : ""}`);
            u.onstart?.();
          },
          getVoices: () => [{ lang: "sv-SE", localService: true, default: true, name: "Alma", voiceURI: "a" }],
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
        },
      });
    });
    const log = () => page.evaluate(() => (window as unknown as { log: string[] }).log.splice(0));
    const dialog = page.getByRole("dialog", { name: "Inställningar" });
    // Utan Claudes röst, som i Claude-appen på iPhone.
    await page.reload();
    await menuItem(page, "Inställningar");
    await dialog.getByRole("button", { name: "Lyssna på Automatisk" }).click();
    expect(await log()).toEqual(["enheten läser i trycket"]);

    await withVoice(page);
    await page.evaluate(async () => {
      const w = window as unknown as { log: string[] };
      const tts = (await window.claude!.use("tts")) as { speak: unknown; stop: unknown };
      tts.speak = () => (w.log.push("Claude läser"), new Promise(() => undefined));
      tts.stop = async () => void w.log.push("Claude stoppas");
    });
    await menuItem(page, "Inställningar");
    await dialog.getByRole("button", { name: "Lyssna på Claude (Buttery)" }).click();
    expect(await log()).toEqual(["Claude läser"]);
    await dialog.getByRole("button", { name: "Lyssna på Alma" }).click();
    expect(await log()).toEqual(["Claude stoppas", "enheten läser i trycket"]);
    await dialog.getByRole("button", { name: "Lyssna på Claude (Buttery)" }).click();
    expect(await log()).toEqual(["enheten stoppas", "Claude läser"]);
  });

  test("A-VOICE-05: kan Claudes röst inte läsa just nu får man veta det och kan försöka igen", async ({ page }) => {
    await withVoice(page);
    await page.evaluate(() => ((window as unknown as { ttsError: string | null }).ttsError = "rate_limited"));
    await draw(page, [100, 220], [300, 230]);
    await page.getByRole("button", { name: "Spela upp" }).click();
    await page.getByRole("button", { name: "Berätta" }).click();
    const box = page.getByTestId("recorder");
    await box.getByRole("textbox", { name: "Beskrivning" }).fill("Ett streck");
    await box.getByRole("button", { name: "Klar och lyssna" }).click();
    const alert = page.getByTestId("explain-subtitle").getByRole("alert");
    await expect(alert).toContainText("Rösten hörs inte");
    await page.evaluate(() => ((window as unknown as { ttsError: string | null }).ttsError = null));
    await page.getByRole("button", { name: "Försök med rösten igen" }).click();
    await expect(alert).toHaveCount(0);
  });

  /** Skriver en beskrivning av ett streck och lyssnar. */
  async function narrateStroke(page: Page, text: string) {
    await draw(page, [100, 220], [300, 230]);
    await page.getByRole("button", { name: "Spela upp" }).click();
    await page.getByRole("button", { name: "Berätta" }).click();
    const box = page.getByTestId("recorder");
    await box.getByRole("textbox", { name: "Beskrivning" }).fill(text);
    await box.getByRole("button", { name: "Klar och lyssna" }).click();
  }
  const saidCount = (page: Page) => page.evaluate(() => (window as unknown as { said: unknown[] }).said.length);

  test("A-VOICE-08: Claudes röst används även när språklistan saknar svenska eller inte går att hämta", async ({ page }) => {
    await withVoice(page);
    await page.addInitScript(() => {
      const original = window.claude!.use;
      window.claude = {
        use: async (name) => {
          const c = await original(name);
          return name === "tts" ? { ...(c as object), languages: () => Promise.reject({ code: "upstream_error" }) } : c;
        },
      };
    });
    await page.reload();
    await narrateStroke(page, "Ett streck");
    await expect.poll(() => saidCount(page)).toBe(1);
  });

  test("A-VOICE-09: ett tillfälligt fel stänger inte av Claudes röst för resten av besöket", async ({ page }) => {
    await withVoice(page);
    await page.evaluate(() => ((window as unknown as { ttsError: string | null }).ttsError = "upstream_error"));
    await narrateStroke(page, "Ett streck");
    await expect.poll(() => saidCount(page)).toBe(1);
    await page.evaluate(() => ((window as unknown as { ttsError: string | null }).ttsError = null));
    await page.getByRole("region", { name: "Spela upp" }).getByRole("button", { name: "Klar", exact: true }).click();
    await page.getByRole("button", { name: "Spela upp" }).click();
    await page.getByRole("region", { name: "Spela upp" }).getByRole("button", { name: "Spela", exact: true }).click();
    await expect.poll(() => saidCount(page)).toBeGreaterThan(1);
    await menuItem(page, "Inställningar");
    await expect(page.getByTestId("voice-status")).toHaveText("Automatisk är Claudes röst Buttery.");
  });

  test("A-VOICE-09b: efter två fel i rad vilar Claudes röst i en minut och försöker sedan igen", async ({ page }) => {
    await page.clock.install();
    await withDevice(page);
    await withVoice(page);
    const device = () => page.evaluate(() => (window as unknown as { device: string[] }).device.filter(Boolean).length);
    const status = async (text: string) => {
      await menuItem(page, "Inställningar");
      await expect(page.getByTestId("voice-status")).toContainText(text);
    };
    await draw(page, [100, 220], [300, 230]);
    await page.getByRole("button", { name: "Fråga handledaren" }).click();
    const speak = page.getByTestId("hint-speak").first();
    await page.evaluate(() => ((window as unknown as { ttsError: string | null }).ttsError = "upstream_error"));
    for (const n of [1, 2]) {
      await speak.click();
      // Enhetens röst läser frasen som Claudes röst inte klarade.
      await expect.poll(device).toBe(n);
      expect(await saidCount(page)).toBe(n);
    }
    // Under vilan läser enhetens röst direkt, även när Claudes röst skulle fungera.
    await page.evaluate(() => ((window as unknown as { ttsError: string | null }).ttsError = null));
    await speak.click();
    await expect.poll(device).toBe(3);
    expect(await saidCount(page)).toBe(2);
    await status("Claudes röst svarar inte just nu");
    // Texten ändras av sig själv när vilan är slut.
    await page.clock.fastForward(61_000);
    await expect(page.getByTestId("voice-status")).toHaveText("Automatisk är Claudes röst Buttery.");
    await page.getByRole("dialog", { name: "Inställningar" }).getByRole("button", { name: "Spara" }).click();
    await speak.click();
    await expect.poll(() => saidCount(page)).toBe(3);
    expect(await device()).toBe(3);
  });

  test("A-VOICE-10: på iPad får Claudes ljudknapp en plats i raden, och rösten läser när den är på", async ({ page }) => {
    await withVoice(page);
    await page.addInitScript(() => {
      const w = window as unknown as Record<string, unknown>;
      const original = window.claude!.use;
      let sound: (e: { drawn: boolean; on: boolean }) => void = () => undefined;
      w.soundOn = () => sound({ drawn: true, on: true });
      const extra = {
        onSound: (f: typeof sound) => ((sound = f), () => undefined),
        soundButton: async (el: Element | null) => ((w.slot = el), true),
      };
      let tts: unknown;
      window.claude = { use: async (name) => (name === "tts" ? (tts ??= { ...((await original(name)) as object), ...extra }) : original(name)) };
    });
    await page.setViewportSize({ width: 820, height: 1180 });
    await page.reload();
    await narrateStroke(page, "Ett streck som ritas här");
    await expect(page.getByTestId("explain-subtitle")).toContainText("Tryck på ljudknappen i raden");
    const slot = page.getByTestId("sound-slot");
    const box = (await slot.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(32);
    expect(box.width).toBeLessThanOrEqual(48);
    // Claude kräver att platsen ligger nära skärmens kant.
    expect(box.y + box.height).toBeGreaterThan(1180 - 120);
    expect(await page.evaluate(() => (window as unknown as { slot: Element }).slot?.className)).toBe("sound-slot");
    expect(await saidCount(page)).toBe(0);

    // Provar man rösten i Inställningar innan ljudet är på står det vad man ska göra.
    await page.evaluate(async () => {
      const w = window as unknown as Record<string, unknown>;
      const tts = (await window.claude!.use("tts")) as Record<string, unknown>;
      w.speak = tts.speak;
      tts.speak = () => Promise.reject({ code: "stopped", message: "" });
    });
    await menuItem(page, "Inställningar");
    const dialog = page.getByRole("dialog", { name: "Inställningar" });
    await dialog.getByRole("button", { name: "Lyssna på Claude (Buttery)" }).click();
    await expect(dialog.getByText("Välj rösten och slå på Claudes ljud")).toBeVisible();
    await dialog.getByRole("button", { name: "Spara" }).click();
    await page.evaluate(async () => {
      const w = window as unknown as Record<string, unknown>;
      ((await window.claude!.use("tts")) as Record<string, unknown>).speak = w.speak;
    });

    await page.evaluate(() => (window as unknown as { soundOn: () => void }).soundOn());
    await expect(page.getByText("Tryck på ljudknappen i raden")).toHaveCount(0);
    const play = page.getByRole("region", { name: "Spela upp" }).getByRole("button", { name: "Spela", exact: true });
    await expect(play).toBeVisible({ timeout: 15_000 });
    await play.click();
    await expect.poll(() => saidCount(page)).toBe(1);

    // Alla knappar får plats även med ljudknappen, när det är pausat.
    await expect(play).toBeVisible({ timeout: 15_000 });
    for (const [width, height] of [[1180, 820], [820, 1180], [390, 844], [360, 740]] as const) {
      await page.setViewportSize({ width, height });
      const outside = await page.getByRole("region", { name: "Spela upp" }).locator("button, .sound-slot").evaluateAll((els, w) => els.filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width === 0 || r.left < 0 || r.right > w || r.bottom > innerHeight || r.top < innerHeight - 160;
      }).length, width);
      expect(outside, `${width} px`).toBe(0);
      if (width > 400) continue;
      // På telefon blir raden inte högre av ljudknappen, och meddelandet vid Infoga text täcks inte.
      const bar = page.getByRole("region", { name: "Spela upp" });
      expect((await bar.boundingBox())!.height, `${width} px`).toBeLessThan(24 + 3 * 42);
      await bar.getByRole("button", { name: "Infoga text" }).click();
      const hint = page.getByTestId("explain-place");
      const [h, b] = [(await hint.boundingBox())!, (await bar.boundingBox())!];
      expect(h.y + h.height, `${width} px`).toBeLessThanOrEqual(b.y);
      await hint.getByRole("button", { name: "Avbryt" }).click();
      await expect(hint).toHaveCount(0);
    }
  });

  test("A-VOICE-02: finns inte svensk diktering går det att skriva i stället", async ({ page }) => {
    await withVoice(page, true);
    await draw(page, [100, 220], [300, 230]);
    await page.getByRole("button", { name: "Spela upp" }).click();
    await page.getByRole("button", { name: "Berätta" }).click();
    const box = page.getByTestId("recorder");
    await box.getByRole("button", { name: "Tala in" }).click();
    await expect(box).toContainText("Diktering på svenska finns inte här");
    await box.getByRole("textbox", { name: "Beskrivning" }).fill("Skrivet i stället");
    await box.getByRole("button", { name: "Klar och lyssna" }).click();
    await expect(page.getByTestId("explain-subtitle")).toHaveText("Skrivet i stället");
  });

  test("A-VOICE-03: i Safari används webbläsarens taligenkänning, i Claude-appen bara tangentbordets", async ({ page }) => {
    await page.addInitScript(() => {
      class Fake {
        onerror?: (e: unknown) => void;
        onend?: () => void;
        start() {
          setTimeout(() => {
            this.onerror?.({ error: "not-allowed" });
            this.onend?.();
          }, 20);
        }
        stop() {}
      }
      Object.assign(window, { SpeechRecognition: Fake });
      if (localStorage.getItem("i-appen")) Object.defineProperty(navigator, "userAgent", { value: "Mozilla/5.0 (iPhone) Claude/1.0" });
    });
    await page.reload();
    await draw(page, [100, 220], [300, 230]);
    await page.getByRole("button", { name: "Spela upp" }).click();
    await page.getByRole("button", { name: "Berätta" }).click();
    const box = page.getByTestId("recorder");
    // Nekas mikrofonen försvinner knappen, men texten går att skriva.
    await box.getByRole("button", { name: "Tala in" }).click();
    await expect(box).toContainText("Mikrofonen är inte tillåten här");
    await expect(box.getByRole("button", { name: "Tala in" })).toHaveCount(0);

    await page.evaluate(() => localStorage.setItem("i-appen", "ja"));
    await page.reload();
    await expect(page.getByTestId("page")).toHaveCount(1);
    await page.getByRole("button", { name: "Spela upp" }).click();
    await page.getByRole("button", { name: "Berätta" }).click();
    await expect(box).toBeVisible();
    await expect(box.getByRole("button", { name: "Tala in" })).toHaveCount(0);
  });

  test("A-HAND-01: Infoga text skriver i handstil där man pausade, med Opus och även lösningar", async ({ page }) => {
    await draw(page, [100, 120], [120, 150]);
    await draw(page, [100, 500], [300, 500]);
    await page.getByRole("button", { name: "Spela upp" }).click();
    const player = page.getByRole("region", { name: "Spela upp" });
    for (const t of ["40", "20"]) await player.getByRole("slider", { name: "Tidslinje" }).fill(t);
    const insert = player.getByRole("button", { name: "Infoga text" });
    const box = (await page.getByTestId("page").first().boundingBox())!;
    const dialog = page.getByRole("dialog", { name: "Infoga text" });

    // Esc ångrar valet av plats, och spelaren är kvar.
    await insert.click();
    await expect(page.getByTestId("explain-place")).toContainText("Tryck där texten ska stå");
    await page.keyboard.press("Escape");
    await expect(insert).toHaveAttribute("aria-pressed", "false");
    await expect(player).toBeVisible();

    await insert.click();
    await page.mouse.click(box.x + 300, box.y + 250);
    await dialog.getByRole("textbox").fill("Lös ekvationen");
    await dialog.getByRole("button", { name: "Infoga" }).click();
    const made = page.locator('path[data-id][data-author="ai"]');
    await expect(made).toHaveCount(3);
    // Trycket ritade inget, och texten står där man tryckte.
    await expect(page.locator('path[data-author="student"]')).toHaveCount(2);
    const at = (await made.first().boundingBox())!;
    expect(Math.abs(at.x - box.x - 300)).toBeLessThan(40);
    // Bara det som kommer efter pausen är blekt.
    await expect(page.locator("path.unplayed")).toHaveCount(1);

    const [call] = await page.evaluate(() => window.__mock.sample);
    expect(call.opts.model).toContain("opus");
    expect(call.opts.modelTier).toBe("complex");
    expect(call.prompt).toContain("även lösningar");
    expect(call.prompt).toContain("Lös ekvationen");

    const ids = await page.locator("path[data-id]").evaluateAll((ps) => ps.map((p) => p.getAttribute("data-id")));
    await player.getByRole("slider", { name: "Tidslinje" }).fill("0");
    await player.getByRole("button", { name: "Spela", exact: true }).click();
    await expect(player).toHaveAttribute("data-ended", "true", { timeout: 15_000 });
    const played = await page.getByTestId("explain-page").locator("path[data-id]").evaluateAll((ps) => ps.map((p) => p.getAttribute("data-id")));
    expect(played).toEqual([ids[0], ids[2], ids[3], ids[4], ids[1]]);
  });

  test("K-SET-03: Använd AI av döljer Fråga handledaren, Föreslå ordning och Infoga text", async ({ page }) => {
    await menuItem(page, "Inställningar");
    const dialog = page.getByRole("dialog", { name: "Inställningar" });
    await dialog.getByRole("switch", { name: "Använd AI" }).click();
    await expect(dialog).not.toContainText("nyckel");
    await dialog.getByRole("button", { name: "Spara", exact: true }).click();
    await checkNoAi(page);
    await menuItem(page, "Redigera explanogram");
    await expect(page.getByRole("button", { name: "Berätta" })).toBeVisible();
    for (const name of ["Infoga text", "Föreslå ordning", "Nytt förslag"]) await expect(page.getByRole("button", { name })).toHaveCount(0);
  });

  test("K-SET-03: rutan Infoga text stängs om AI slås av", async ({ page }) => {
    await draw(page, [100, 120], [120, 150]);
    await menuItem(page, "Redigera explanogram");
    await page.getByRole("button", { name: "Infoga text" }).click();
    const box = (await page.getByTestId("page").first().boundingBox())!;
    await page.mouse.click(box.x + 300, box.y + 250);
    const dialog = page.getByRole("dialog", { name: "Infoga text" });
    await dialog.getByRole("textbox").fill("x = 2");
    await switchAi(page, false);
    await expect(dialog).toHaveCount(0);
    await expect(page.getByTestId("selection-bar")).toHaveCount(0);
    await expect(page.locator('path[data-author="student"]')).toHaveCount(1);
  });

  test("A-HAND-02: Infoga text fungerar på en tom sida", async ({ page }) => {
    await menuItem(page, "Redigera explanogram");
    const player = page.getByRole("region", { name: "Spela upp" });
    await player.getByRole("button", { name: "Infoga text" }).click();
    const box = (await page.getByTestId("page").first().boundingBox())!;
    await page.mouse.click(box.x + 150, box.y + 200);
    const dialog = page.getByRole("dialog", { name: "Infoga text" });
    await dialog.getByRole("textbox").fill("x = 2");
    await dialog.getByRole("textbox").press("Enter");
    await expect(page.locator('path[data-id][data-author="ai"]')).toHaveCount(3);
    await expect(player.getByTestId("explain-where")).toHaveText("I slutet. Det du skriver läggs in sist.");
  });

  /** Två drag av eleven, pausat efter det första (eller vid start), och en Infoga text som väntar på svar. */
  async function askAndWait(page: Page, start = "20") {
    await draw(page, [100, 120], [120, 150]);
    // Långsamt, så att svaret hinner komma medan draget spelas upp.
    await draw(page, [100, 500], [500, 500], 300);
    await page.getByRole("button", { name: "Spela upp" }).click();
    const player = page.getByRole("region", { name: "Spela upp" });
    // Två värden: står reglaget redan på det ena händer inget när det dras dit.
    for (const t of ["40", start]) await player.getByRole("slider", { name: "Tidslinje" }).fill(t);
    await player.getByRole("button", { name: "Infoga text" }).click();
    const box = (await page.getByTestId("page").first().boundingBox())!;
    await page.mouse.click(box.x + 300, box.y + 250);
    await page.evaluate(() => void (window.__mock.hold = true));
    const dialog = page.getByRole("dialog", { name: "Infoga text" });
    await dialog.getByRole("textbox").fill("x = 2");
    await dialog.getByRole("textbox").press("Enter");
    await expect.poll(() => page.evaluate(() => window.__mock.sample.length)).toBe(1);
    return player;
  }
  const answer = (page: Page) => page.evaluate(() => void (window.__mock.hold = false));
  const made = (page: Page) => page.locator('[data-testid="page"] path[data-id][data-author="ai"]');
  /** Vem som skrev dragen, i den ordning de spelas upp. */
  async function playedBy(page: Page) {
    const player = page.getByRole("region", { name: "Spela upp" });
    if (!(await player.isVisible())) await page.getByRole("button", { name: "Spela upp" }).click();
    else {
      await player.getByRole("slider", { name: "Tidslinje" }).fill("0");
      await player.getByRole("button", { name: "Spela", exact: true }).click();
    }
    await expect(player).toHaveAttribute("data-ended", "true", { timeout: 15_000 });
    const ids = await page.getByTestId("explain-page").locator("path[data-id]").evaluateAll((ps) => ps.map((p) => p.getAttribute("data-id")));
    await player.getByRole("button", { name: "Klar" }).click();
    return page.evaluate((all) => all.map((id) => document.querySelector(`path[data-id="${id}"]`)?.getAttribute("data-author")).join(" "), ids);
  }

  test("A-HAND-03: svaret stör inte den som har spelat vidare", async ({ page }) => {
    const player = await askAndWait(page);
    await player.getByRole("button", { name: "Spela", exact: true }).click();
    const time = async () => Number(await player.getByRole("slider", { name: "Tidslinje" }).inputValue());
    // En bit in i det andra draget.
    await expect.poll(time).toBeGreaterThan(700);
    const before = await time();
    await answer(page);
    await expect(page.getByTestId("explain-page").locator("path[data-id]")).toHaveCount(5);
    await expect(player.getByRole("button", { name: "Pausa" })).toBeVisible();
    expect(await time()).toBeGreaterThan(before);
    await expect(player).toHaveAttribute("data-ended", "true", { timeout: 15_000 });
    await expect(page.locator("path.picked")).toHaveCount(0);
    expect(await playedBy(page)).toBe("student ai ai ai student");
  });

  test("A-HAND-04: texten hamnar där man pausade, även om spelaren har stängts", async ({ page }) => {
    const player = await askAndWait(page);
    await player.getByRole("button", { name: "Klar" }).click();
    await answer(page);
    await expect(made(page)).toHaveCount(3);
    // Pennan är kvar, och inget är markerat.
    await expect(page.locator("svg.tool-pen").first()).toBeVisible();
    await expect(page.locator("path.picked")).toHaveCount(0);
    expect(await playedBy(page)).toBe("student ai ai ai student");
  });

  test("A-HAND-05: pausad före det första draget hamnar texten först", async ({ page }) => {
    const player = await askAndWait(page, "0");
    await player.getByRole("button", { name: "Spela", exact: true }).click();
    await expect(player).toHaveAttribute("data-ended", "true", { timeout: 15_000 });
    await answer(page);
    await expect(page.getByTestId("explain-page").locator("path[data-id]")).toHaveCount(5);
    expect(await playedBy(page)).toBe("ai ai ai student student");
  });

  test("A-HAND-06: ett drag som ritas under väntan ligger kvar efter texten, och tiden hoppar inte", async ({ page }) => {
    const player = await askAndWait(page);
    await draw(page, [100, 620], [200, 620]);
    await expect(page.locator('path[data-author="student"]')).toHaveCount(3);
    const time = () => player.getByRole("slider", { name: "Tidslinje" }).inputValue();
    const before = Number(await time());
    await answer(page);
    await expect(made(page)).toHaveCount(3);
    await expect(page.locator("path.picked")).toHaveCount(0);
    // Tiden står efter det nya draget, som nu kommer senare.
    expect(Number(await time())).toBeGreaterThan(before);
    await expect(page.locator("path.unplayed")).toHaveCount(1);
    expect(await playedBy(page)).toBe("student ai ai ai student student");
  });

  test("A-HAND-07: har man bläddrat till en annan sida får verktyget vara kvar", async ({ page }) => {
    await askAndWait(page);
    await page.getByRole("button", { name: "Ny sida" }).first().click();
    await page.getByTestId("page").nth(1).evaluate((el) => el.scrollIntoView({ block: "start" }));
    await answer(page);
    await expect(made(page)).toHaveCount(3);
    await expect(page.locator("svg.tool-pen").first()).toBeVisible();
    await expect(page.locator("path.picked")).toHaveCount(0);
  });

  test("A-HAND-08: Berätta och Ordningen avslutar valet av plats", async ({ page }) => {
    await draw(page, [100, 120], [120, 150]);
    await menuItem(page, "Redigera explanogram");
    const player = page.getByRole("region", { name: "Spela upp" });
    const insert = player.getByRole("button", { name: "Infoga text" });
    await insert.click();
    await player.getByRole("button", { name: "Ordningen" }).click();
    await expect(insert).toHaveAttribute("aria-pressed", "false");

    await insert.click();
    await player.getByRole("button", { name: "Berätta" }).click();
    await draw(page, [100, 300], [300, 300]);
    await expect(page.getByRole("dialog", { name: "Infoga text" })).toHaveCount(0);
    await player.getByRole("button", { name: "Klar med berättandet" }).click();
    await expect(page.locator('[data-testid="page"] path[data-author="student"]')).toHaveCount(2);
  });

  test("A-HAND-09: fingret väljer plats, före och efter att en penna har använts, och kan scrolla dit", async ({ page }) => {
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", x = 0, y = 0) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
    await draw(page, [100, 120], [120, 150]);
    await menuItem(page, "Redigera explanogram");
    const player = page.getByRole("region", { name: "Spela upp" });
    const insert = player.getByRole("button", { name: "Infoga text" });
    const dialog = page.getByRole("dialog", { name: "Infoga text" });
    const svg = page.getByTestId("page").first();
    for (const pen of [false, true]) {
      if (pen) await svg.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const at = { pointerId: 77, pointerType: "pen", bubbles: true, button: 0, clientX: r.x + 300, clientY: r.y + 400 };
        el.setPointerCapture = () => undefined;
        el.dispatchEvent(new PointerEvent("pointerdown", { ...at, buttons: 1, pressure: 0.5 }));
        el.dispatchEvent(new PointerEvent("pointerup", at));
      });
      const strokes = await page.locator('path[data-author="student"]').count();
      await insert.click();
      // Att dra scrollar, och väljer ingen plats.
      const y0 = (await svg.boundingBox())!.y;
      await touch("touchStart", 400, 500);
      for (let i = 1; i <= 10; i++) await touch("touchMove", 400, 500 - i * 12);
      await touch("touchEnd");
      expect((await svg.boundingBox())!.y).toBeLessThan(y0 - 50);
      await expect(insert).toHaveAttribute("aria-pressed", "true");

      await touch("touchStart", 400, 400);
      await touch("touchEnd");
      await expect(dialog).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      expect(await page.locator('path[data-author="student"]').count()).toBe(strokes);
      await page.evaluate(() => window.scrollTo(0, 0));
    }
  });

  test("A-HAND-10: Infoga text väljs som ett verktyg, och raden ändras inte", async ({ page }) => {
    await draw(page, [60, 120], [160, 130]);
    await menuItem(page, "Redigera explanogram");
    const player = page.getByRole("region", { name: "Spela upp" });
    const insert = player.getByRole("button", { name: "Infoga text" });
    const hint = page.getByTestId("explain-place");
    const pen = page.getByRole("button", { name: "Penna", exact: true });
    const layout = () => player.locator("button:not(.explain-place *), small, input").evaluateAll((els) => els.map((e) => {
      const r = e.getBoundingClientRect();
      return [e.textContent, r.x, r.y, r.width, r.height].join(" ");
    }));

    // Utan ordningen ligger meddelandet närmast raden.
    await player.getByRole("button", { name: "Ordningen" }).click();
    // Varken text, storlek eller plats ändras i raden, och meddelandet täcker den inte.
    for (const [width, height] of [[1366, 768], [1180, 820], [1024, 768], [820, 1180], [390, 844], [360, 740]] as const) {
      await page.setViewportSize({ width, height });
      const before = await layout();
      await insert.click();
      await expect(hint).toBeVisible();
      expect(await layout(), `${width} px`).toEqual(before);
      const [h, bar] = [(await hint.boundingBox())!, (await player.boundingBox())!];
      expect(h.y + h.height, `${width} px`).toBeLessThanOrEqual(bar.y);
      expect(h.x).toBeGreaterThanOrEqual(0);
      expect(h.x + h.width).toBeLessThanOrEqual(width);
      await hint.getByRole("button", { name: "Avbryt" }).click();
      await expect(hint).toHaveCount(0);
    }
    await page.setViewportSize({ width: 1366, height: 768 });

    // Ett verktyg i taget är valt. Knappen igen, eller ett annat verktyg, avbryter.
    await expect(pen).toHaveClass(/active/);
    await insert.click();
    await expect(pen).not.toHaveClass(/active/);
    await insert.click();
    await expect(hint).toHaveCount(0);
    await insert.click();
    await pen.click();
    await expect(hint).toHaveCount(0);
    await expect(pen).toHaveClass(/active/);

    // Ramen följer musen, och texten hamnar i den.
    await insert.click();
    const box = (await page.getByTestId("page").first().boundingBox())!;
    await page.mouse.move(box.x + 300, box.y + 250);
    const ghost = (await page.getByTestId("place-ghost").boundingBox())!;
    await page.mouse.click(box.x + 300, box.y + 250);
    await expect(page.getByTestId("place-ghost")).toHaveCount(0);
    const dialog = page.getByRole("dialog", { name: "Infoga text" });
    await dialog.getByRole("textbox").fill("x = 2");
    await dialog.getByRole("textbox").press("Enter");
    const made = page.locator('path[data-id][data-author="ai"]');
    await expect(made).toHaveCount(3);
    const at = (await made.first().boundingBox())!;
    expect(Math.abs(at.x - ghost.x)).toBeLessThan(15);
    expect(Math.abs(at.y - ghost.y)).toBeLessThan(30);

    // Texten är markerad. Ett tryck bredvid släpper den, och pennan är tillbaka.
    await expect(page.locator("path.picked")).toHaveCount(3);
    await page.mouse.click(box.x + 500, box.y + 400);
    await expect(page.locator("path.picked")).toHaveCount(0);
    await expect(pen).toHaveClass(/active/);
  });

  test("A-HAND-11: meddelandet är inte i vägen, och tidslinjen avbryter", async ({ page }) => {
    await draw(page, [60, 120], [160, 130]);
    await menuItem(page, "Redigera explanogram");
    const player = page.getByRole("region", { name: "Spela upp" });
    const insert = player.getByRole("button", { name: "Infoga text" });
    const hint = page.getByTestId("explain-place");
    await insert.click();
    for (const t of ["40", "20"]) await player.getByRole("slider", { name: "Tidslinje" }).fill(t);
    await expect(hint).toHaveCount(0);
    await expect(insert).toHaveAttribute("aria-pressed", "false");

    // Ett tryck på texten i meddelandet når sidan under det.
    await insert.click();
    const h = (await hint.boundingBox())!;
    await page.mouse.click(h.x + 40, h.y + h.height / 2);
    await expect(page.getByRole("dialog", { name: "Infoga text" })).toBeVisible();
  });

  for (const how of ["Klar och Spela upp", "Nytt block"] as const) {
    test(`A-HAND-12: verktyget kommer tillbaka när markeringen försvinner (${how})`, async ({ page }) => {
      const player = await askAndWait(page);
      await answer(page);
      await expect(page.locator("path.picked")).toHaveCount(3);
      if (how === "Nytt block") {
        await menuItem(page, "Nytt block");
        await page.getByRole("button", { name: "Hoppa över" }).click();
      } else {
        await player.getByRole("button", { name: "Klar" }).click();
        await page.getByRole("button", { name: "Spela upp" }).click();
      }
      await expect(page.locator("path.picked")).toHaveCount(0);
      await expect(page.locator("svg.tool-pen").first()).toBeVisible();
    });
  }

  test("K-EXPL-17: alla knappar får plats i raden när det är pausat, på dator, iPad och telefon", async ({ page }) => {
    await draw(page, [60, 120], [160, 130]);
    await menuItem(page, "Redigera explanogram");
    const player = page.getByRole("region", { name: "Spela upp" });
    for (const [width, height, rows] of [[1366, 768, 1], [1180, 820, 1], [1024, 768, 2], [820, 1180, 2], [768, 1024, 2], [390, 844, 3], [360, 740, 3]] as const) {
      await page.setViewportSize({ width, height });
      const outside = await player.locator("button, small").evaluateAll((els, w) => els.filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width === 0 || r.left < 0 || r.right > w || r.bottom > innerHeight;
      }).length, width);
      expect(outside, `${width} px`).toBe(0);
      expect((await player.boundingBox())!.height, `${width} px`).toBeLessThan(24 + rows * 42);
    }
  });

  test("A-DRIVE-01: blocket sparas som en fil i Drive, ersätts och läses in igen", async ({ page }) => {
    test.setTimeout(120_000);
    await draw(page, [100, 120], [300, 130]);
    await expect(page.getByTestId("save-status")).toHaveText("Sparas snart");
    await expect(page.getByTestId("save-status")).toHaveText("Sparat i Drive", { timeout: 20_000 });
    await expect.poll(async () => (await liveFiles(page)).length, { timeout: 20_000 }).toBe(1);
    const [first] = await liveFiles(page);
    expect(first.name).toBe("Mitt block.themat.json");
    // K-FORMAT-01: Drive-filen har det kompakta formatet.
    const stored = JSON.parse(first.content);
    expect(stored.formatVersion).toBe(2);
    expect(typeof stored.pages[0].elements[0].pts).toBe("string");
    // I mappen Themat, som skapades en gång.
    const [folder] = await folders(page);
    expect(folder.name).toBe("Themat");
    expect(first.parent).toBe(folder.id);
    expect(JSON.parse(first.content).pages[0].elements).toHaveLength(1);

    // Mer skrift: en ny fil ersätter den gamla, som hamnar i papperskorgen.
    await draw(page, [100, 300], [300, 330]);
    await expect
      .poll(async () => JSON.parse((await liveFiles(page))[0].content).pages[0].elements.length, { timeout: 30_000 })
      .toBe(2);
    expect(await liveFiles(page)).toHaveLength(1);

    // A-AMNE-01: med ämne och rubrik byter filen namn.
    await menuItem(page, "Ämne och rubrik");
    const box = page.getByRole("textbox", { name: "Rubrik" });
    await page.getByRole("button", { name: "Matte" }).click();
    await box.fill("Ekvationer");
    await box.press("Enter");
    await expect.poll(async () => (await liveFiles(page))[0].name, { timeout: 30_000 }).toMatch(/^matte_\d{6}_ekvationer\.themat\.json$/);

    const trashed = await page.evaluate(() => Object.values(window.__mock.files).filter((f) => f.trashed).length);
    expect(trashed).toBeGreaterThanOrEqual(2);

    // Ladda om: listan och blocket kommer från Drive.
    await page.reload();
    await expect(page.getByRole("combobox").first()).toContainText("Ekvationer");
    await expect(page.getByLabel("Välj block").locator('optgroup[label="Matte"] option')).toHaveCount(1);
    await expect(page.getByTestId("page-header")).toHaveText(/^Matte · Ekvationer · /);
    await expect(page.locator('path[data-author="student"]')).toHaveCount(2);
    // Ändring efter omladdning skriver över samma fil.
    await draw(page, [100, 500], [300, 530]);
    await expect
      .poll(async () => JSON.parse((await liveFiles(page))[0].content).pages[0].elements.length, { timeout: 30_000 })
      .toBe(3);
    expect(await liveFiles(page)).toHaveLength(1);
    // Samma mapp hela tiden, ingen ny efter omladdning.
    expect(await folders(page)).toHaveLength(1);
    expect((await liveFiles(page))[0].parent).toBe((await folders(page))[0].id);
  });

  test("A-DRIVE-02: radera lägger blocket i Drives papperskorg och visar var det finns", async ({ page }) => {
    await draw(page, [100, 120], [300, 130]);
    await expect.poll(async () => (await liveFiles(page)).length, { timeout: 20_000 }).toBe(1);
    await menuItem(page, "Radera block");
    await expect(page.getByText(/papperskorgen i Google Drive och kan hämtas tillbaka/)).toBeVisible();
    await page.getByRole("button", { name: "Avbryt" }).click();
    expect(await liveFiles(page)).toHaveLength(1);
    await menuItem(page, "Radera block");
    await page.getByRole("button", { name: "OK" }).click();
    await expect(page.getByRole("link", { name: "Öppna papperskorgen" })).toHaveAttribute(
      "href",
      "https://drive.google.com/drive/trash",
    );
    const trashed = await page.evaluate(() => window.__mock.mcp.filter((c) => c.tool === "trash_file"));
    expect(trashed).toHaveLength(1);
    await expect(page.locator('path[data-author="student"]')).toHaveCount(0);
  });

  test("A-LJUD-01: en fil med ljud i Drive-mappen: ljudet flyttar till en egen fil, spelas, skickas inte om och raderas med blocket", async ({ page }) => {
    test.slow(); // Ljudet spelas i verklig tid.
    await spySound(page);
    await page.evaluate((content) => {
      const files = JSON.parse(sessionStorage.getItem("mockFiles") ?? "{}");
      files.medljud = { name: "Block med ljud.themat.json", mime: "application/json", content, trashed: false, modifiedTime: new Date().toISOString() };
      sessionStorage.setItem("mockFiles", JSON.stringify(files));
    }, soundBlockJson());
    await page.reload();
    const blocks = page.getByLabel("Välj block");
    await blocks.selectOption({ label: "Block med ljud" });
    const names = async () => (await liveFiles(page)).map((f) => f.name.replace(/^ljud-[^.]*/, "ljud")).filter((n) => /ljud/.test(n)).sort();
    await expect.poll(names, { timeout: 20_000 }).toEqual(["Block med ljud.themat.json", "ljud.themat-ljud.json"]);
    const block = async () => (await liveFiles(page)).find((f) => f.name.startsWith("Block"))!.content;
    await expect.poll(async () => (await block()).includes("mp3"), { timeout: 20_000 }).toBe(false);
    await listen(page);
    await draw(page, [100, 600], [300, 610]);
    await expect.poll(async () => JSON.parse(await block()).pages[0].elements.length, { timeout: 20_000 }).toBe(3);
    expect(await page.evaluate(() => window.__mock.mcp.filter((c) => c.tool === "create_file" && String(c.input.title).startsWith("ljud-")).length)).toBe(1);
    await page.reload();
    await blocks.selectOption({ label: "Block med ljud" });
    await page.waitForTimeout(500);
    await listen(page);
    expect(await deviceVoice(page)).toEqual([]);
    await menuItem(page, "Radera block");
    await page.getByRole("dialog").getByRole("button", { name: /OK|Radera|Ja/ }).click();
    await expect.poll(names, { timeout: 20_000 }).toEqual([]);
  });

  test("A-DRIVE-03: utan Drive-koppling sägs det tydligt att inget sparas", async ({ page }) => {
    await page.evaluate(() => sessionStorage.setItem("driveDown", "1"));
    await page.reload();
    await draw(page, [100, 120], [300, 130]);
    await expect(page.getByText(/Inte sparat i Google Drive\. Google Drive är inte kopplat i Claude/)).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByTestId("save-status")).toHaveText("Inte sparat");
  });
});

test("A-NOCLAUDE-01: utanför Claude säger appen att inget sparas och handledaren saknas", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText(/Inte sparat i Google Drive/)).toBeVisible();
  await page.getByRole("button", { name: "Fråga handledaren" }).click();
  await expect(page.getByText(/Handledaren finns bara när Themat är öppen i Claude/)).toBeVisible();
});

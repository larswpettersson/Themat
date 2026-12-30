import { expect, test, type Page } from "@playwright/test";
import { menuItem } from "../e2e/helpers";
import { listen, soundBlock, spySound } from "../e2e/soundBlock";

const strokes = (page: Page) => page.locator('path[data-author="student"]');

async function draw(page: Page, y: number) {
  const box = (await page.getByTestId("page").first().boundingBox())!;
  await page.mouse.move(box.x + 100, box.y + y);
  await page.mouse.down();
  await page.mouse.move(box.x + 300, box.y + y + 20, { steps: 8 });
  await page.mouse.up();
}
const saved = (page: Page) => page.waitForResponse((r) => r.request().method() === "PUT" && r.status() === 204);

test.beforeEach(async ({ page, request }) => {
  const { notebooks } = (await (await request.get("/api/notebooks")).json()) as { notebooks: { id: string }[] };
  for (const { id } of notebooks) await request.delete(`/api/notebooks/${id}`);
  await page.goto("/");
  await expect(page.getByTestId("page").first()).toBeVisible();
});

test("C-MOLN-01: blocken sparas på servern och finns kvar i en annan webbläsare", async ({ page, browser }) => {
  let put = saved(page);
  await draw(page, 200);
  await put;
  const other = await browser.newPage();
  await other.goto("/");
  await expect(strokes(other)).toHaveCount(1);
  await other.close();
  // Inget i webbläsarens egen databas.
  expect((await page.evaluate(() => indexedDB.databases())).map((d) => d.name)).not.toContain("keyval-store");

  // Nytt block, tillbaka till det första, och radera.
  put = saved(page);
  await menuItem(page, "Nytt block");
  await page.getByRole("button", { name: "Hoppa över" }).click();
  await expect(strokes(page)).toHaveCount(0);
  await draw(page, 300);
  await put;
  const blocks = page.getByRole("combobox").first();
  await expect(blocks.locator("option", { hasText: "Mitt block" })).toHaveCount(1);
  await blocks.selectOption({ label: "Mitt block" });
  await expect(strokes(page)).toHaveCount(1);
  page.on("dialog", (d) => void d.accept());
  await menuItem(page, "Radera block");
  await expect(blocks.locator("option", { hasText: "Mitt block" })).toHaveCount(0);
  await page.reload();
  await expect(strokes(page)).toHaveCount(1);
});

test("C-MOLN-02: handledaren frågas genom servern, och nyckeln finns inte i webbläsaren", async ({ page, request }) => {
  const outside: string[] = [];
  page.on("request", (r) => {
    if (!r.url().startsWith("http://localhost:5196") && !/^(data|blob):/.test(r.url())) outside.push(r.url());
  });
  await draw(page, 200);
  await page.getByRole("button", { name: "Fråga handledaren" }).click();
  await expect(page.locator("svg.page .hint", { hasText: "Vad händer om du delar med två?" })).toHaveCount(1);
  const { key, body } = (await (await request.get("http://localhost:5195")).json()) as { key: string; body: { system: string } };
  expect(key).toBe("Bearer test");
  expect(body.system).toContain("handledare för en elev");
  expect(outside).toEqual([]);

  await menuItem(page, "Inställningar");
  const settings = page.getByRole("dialog", { name: "Inställningar" });
  await expect(settings).toBeVisible();
  await expect(settings.getByText("Claude API-nyckel")).toHaveCount(0);
  await expect(settings.getByTestId("folder-name")).toHaveCount(0);
});

test("C-MOLN-03: utan kontakt med servern försvinner inget", async ({ page }) => {
  await page.route("**/api/notebooks/*", (r) => r.abort());
  await draw(page, 200);
  await expect(page.getByText("Det senaste är inte sparat än")).toBeVisible();
  const put = saved(page);
  await page.unroute("**/api/notebooks/*");
  await put;
  await expect(page.getByText("Det senaste är inte sparat än")).toHaveCount(0);

  // Är servern nere vid start skapas inget nytt block.
  await page.route("**/api/**", (r) => r.abort());
  await page.reload();
  await expect(page.getByText("Ingen kontakt med servern")).toBeVisible();
  await page.unroute("**/api/**");
  await expect(strokes(page)).toHaveCount(1);
  await expect(page.getByRole("combobox").first().locator("option")).toHaveCount(1);
});

test("C-MOLN-04: ett block som inte går att läsa stoppar inte appen, och ligger kvar", async ({ page, request }) => {
  const put = saved(page);
  await draw(page, 200);
  await put;
  const broken = { id: "trasigt", title: "Trasigt", updatedAt: Date.now() + 60_000, formatVersion: 2, pages: [{ id: "p", elements: [{ type: "stroke" }] }] };
  expect((await request.put("/api/notebooks/trasigt", { data: broken })).status()).toBe(204);
  await page.reload();
  await expect(strokes(page)).toHaveCount(1);
  await expect(page.getByText("Gick inte att läsa: Trasigt")).toBeVisible();
  await expect(page.getByRole("combobox").first().locator("option")).toHaveCount(2);

  // Finns inget annat block börjar man på ett nytt.
  const { notebooks } = (await (await request.get("/api/notebooks")).json()) as { notebooks: { id: string }[] };
  for (const { id } of notebooks) if (id !== "trasigt") await request.delete(`/api/notebooks/${id}`);
  await page.reload();
  await expect(page.getByTestId("page").first()).toBeVisible();
  await expect(strokes(page)).toHaveCount(0);
  expect((await request.get("/api/notebooks/trasigt")).status()).toBe(200);
});

test("C-MOLN-05: nekar servern blocket sägs det, och fliken varnar innan den stängs", async ({ page }) => {
  await page.route("**/api/notebooks/*", (r) => r.fulfill({ status: 413, json: { error: "too_large" } }));
  await draw(page, 200);
  await expect(page.getByText("Servern tog inte emot blocket")).toBeVisible();
  const asked = page.waitForEvent("dialog");
  await page.close({ runBeforeUnload: true });
  const dialog = await asked;
  expect(dialog.type()).toBe("beforeunload");
  await dialog.dismiss();
  await expect(strokes(page)).toHaveCount(1);
});

test("C-MOLN-06: sparat ljud ligger på servern, spelas i en annan webbläsare och raderas med blocket", async ({ page, browser }) => {
  const sound = page.waitForRequest((r) => r.method() === "PUT" && r.url().includes("/api/sounds/ljud-"));
  await page.getByTestId("notebook-input").setInputFiles(soundBlock());
  const url = (await sound).url();
  await expect(page.getByLabel("Välj block").locator("option:checked")).toHaveText("Block med ljud");
  const other = await browser.newPage();
  await spySound(other);
  await other.goto("/");
  await other.getByLabel("Välj block").selectOption({ label: "Block med ljud" });
  await other.waitForTimeout(500);
  await listen(other);
  await other.close();
  page.on("dialog", (d) => void d.accept());
  await menuItem(page, "Radera block");
  await expect.poll(async () => (await page.request.get(url)).status()).toBe(404);
});

test("C-MOLN-07: det som ritas medan ett block med ljud raderas skapar inte blocket igen", async ({ page, request }) => {
  await page.getByTestId("notebook-input").setInputFiles(soundBlock());
  await expect(page.getByLabel("Välj block").locator("option:checked")).toHaveText("Block med ljud");
  await page.waitForTimeout(1000);
  // Långsam server.
  await page.route(/\/api\/(sounds|notebooks)\//, async (route) => {
    if (route.request().method() === "DELETE") await new Promise((r) => setTimeout(r, 1500));
    await route.continue();
  });
  page.on("dialog", (d) => void d.accept());
  await menuItem(page, "Radera block");
  for (const y of [200, 300, 400]) {
    await draw(page, y);
    await page.waitForTimeout(600);
  }
  await page.waitForTimeout(3000);
  const { notebooks } = (await (await request.get("/api/notebooks")).json()) as { notebooks: { title: string }[] };
  expect(notebooks.map((n) => n.title)).not.toContain("Block med ljud");
  await expect(page.getByLabel("Välj block").locator("option", { hasText: "Block med ljud" })).toHaveCount(0);
});

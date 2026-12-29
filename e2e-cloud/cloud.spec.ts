import { expect, test, type Page } from "@playwright/test";
import { menuItem } from "../e2e/helpers";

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

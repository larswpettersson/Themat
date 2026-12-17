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
  for (const tool of ["Sudd", "Markera med lasso", "Penna"]) {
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

/** K-HELP-01: Hjälp förklarar varje knapp i raden och under Mer, och Esc stänger. */
export async function checkHelpCoversAll(page: Page) {
  const names = [...(await toolbarNames(page)), ...(await moreItems(page))].map((n) => n.split(":")[0]);
  await page.getByRole("button", { name: "Hjälp", exact: true }).click();
  const help = page.getByRole("dialog", { name: "Hjälp" });
  await expect(help).toBeVisible();
  const text = await help.innerText();
  for (const n of names) expect(text, `Hjälp saknar "${n}"`).toContain(n);
  await page.keyboard.press("Escape");
  await expect(help).toHaveCount(0);
}

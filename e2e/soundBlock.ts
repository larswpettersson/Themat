import { expect, type Page } from "@playwright/test";
import kore from "./data/kore.json" with { type: "json" };

/*
 * Ett block med ett explanogram och sparat ljud, som en fil. Ljudet är Googles
 * eget ljudprov för rösten Kore (sv-SE-Chirp3-HD-Kore, CC BY 4.0), delat i två fraser.
 */
export { kore };

export function soundBlockJson(withSound = true): string {
  const line = (id: string, y: number, t0: number) => ({
    id,
    type: "stroke",
    meta: { author: "student", createdAt: t0 },
    points: Array.from({ length: 20 }, (_, i) => [100 + i * 10, y, 0.5]),
    color: "#1f2937",
    size: 3,
    pressure: false,
    bbox: { x: 97, y: y - 3, w: 196, h: 6 },
    t0,
    times: Array.from({ length: 20 }, (_, i) => i * 25),
  });
  const now = 1_798_000_000_000;
  const strokes = [line("a", 200, now), line("b", 300, now + 2000)];
  return JSON.stringify({
    id: "ljudblock",
    title: "Block med ljud",
    // Nyast, så att blocket öppnas igen efter en omladdning.
    updatedAt: Date.now(),
    round: 0,
    lastAskAt: 0,
    pages: [
      {
        id: "p1",
        elements: strokes,
        explain: {
          by: "time",
          updatedAt: now,
          steps: strokes.map((s) => ({ ids: [s.id] })),
          narration: strokes.map((s, i) => ({ text: kore[i].text, ids: [s.id] })),
          ...(withSound ? { audio: "ljud-fil" } : {}),
        },
      },
    ],
    ...(withSound ? { sounds: [{ id: "ljud-fil", kind: "ai", voice: "Google Kore", parts: kore }] } : {}),
  });
}
export const soundBlock = (withSound = true) => ({ name: "ljud.themat.json", mimeType: "application/json", buffer: Buffer.from(soundBlockJson(withSound)) });

type Spy = { played: { rate: number }[]; device: string[] };

/** Anteckna ljud som spelas till slut, och det enhetens röst säger. Före goto eller reload. */
export const spySound = (page: Page) =>
  page.addInitScript(() => {
    const w = window as unknown as Spy;
    w.played = [];
    w.device = [];
    const play = HTMLMediaElement.prototype.play;
    const seen = new WeakSet<HTMLMediaElement>();
    HTMLMediaElement.prototype.play = function () {
      if (!seen.has(this)) this.addEventListener("ended", () => this.duration > 0.5 && w.played.push({ rate: this.playbackRate }), { capture: true });
      seen.add(this);
      return play.call(this);
    };
    const speak = speechSynthesis.speak.bind(speechSynthesis);
    speechSynthesis.speak = (u) => (u.text && w.device.push(u.text), speak(u));
  });
export const played = (page: Page) => page.evaluate(() => (window as unknown as Spy).played);
export const deviceVoice = (page: Page) => page.evaluate(() => (window as unknown as Spy).device);

/** Spela upp explanogrammet i 1,5 gångers fart, till slutet. */
export async function listen(page: Page) {
  const before = (await played(page)).length;
  await page.getByRole("button", { name: "Spela upp" }).click();
  await expect(page.getByTestId("explain-subtitle")).toContainText("Rösten är AI-genererad (Google Kore).");
  await page.getByRole("button", { name: "Hastighet" }).click();
  await page.getByRole("button", { name: "Hastighet" }).click();
  await expect.poll(() => played(page).then((p) => p.length), { timeout: 15_000 }).toBe(before + 2);
  expect((await played(page)).at(-1)!.rate).toBe(1.5);
  const player = page.getByRole("region", { name: "Spela upp" });
  await expect(player).toHaveAttribute("data-ended", "true", { timeout: 10_000 });
  await player.getByRole("button", { name: "Klar", exact: true }).click();
}

/** Nycklarna i webbappens databas. */
export const storedKeys = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<string[]>((resolve) => {
        const open = indexedDB.open("keyval-store");
        open.onsuccess = () => {
          const db = open.result;
          if (!db.objectStoreNames.contains("keyval")) return db.close(), resolve([]);
          const all = db.transaction("keyval").objectStore("keyval").getAllKeys();
          all.onsuccess = () => (db.close(), resolve(all.result as string[]));
        };
      }),
  );

import { describe as suite, expect, it } from "vitest";
import type { Page, StrokeEl } from "../types";
import { onlyStrokes } from "../tutor/snapshot";
import { phrasesFromReply } from "./describePrompt";
import { activePhrases, describe, partAt, tell, withoutOrder } from "./narration";
import { Narrator } from "./narrator";
import { cueAt, hideSteps, phraseMs, resolve, schedule } from "./order";

const s = (id: string, y: number, t0: number): StrokeEl => ({
  id, type: "stroke", meta: { author: "student", createdAt: t0 }, points: [[100, y, 0.5], [120, y, 0.5]],
  color: "#000", size: 2, pressure: false, bbox: { x: 100, y: y - 1, w: 20, h: 2 }, t0, times: [0, 100],
});
const page = (extra: Partial<Page> = {}): Page => ({ id: "p", elements: [s("a", 100, 0), s("b", 300, 10_000), s("c", 500, 20_000)], ...extra });

suite("beskrivning: fraser och drag (K-EXPL-05, K-EXPL-06)", () => {
  it("nya texter ersätter bara det som sagts om samma del", () => {
    const base = page({ explain: describe(page(), ["a"], [{ text: "A", ids: ["a"] }, { text: "B", ids: ["b"] }]) });
    const next = page({ explain: tell(base, [{ ids: ["b"], text: "Nytt om b. Och mer." }]) });
    expect(activePhrases(next).map((p) => [p.text, p.ids])).toEqual([["A", ["a"]], ["Nytt om b.", ["b"]], ["Och mer.", ["b"]]]);
    // Tömd text tar bort beskrivningen.
    expect(activePhrases(page({ explain: tell(next, [{ ids: ["b"], text: " " }]) })).map((p) => p.text)).toEqual(["A"]);
  });

  it("nästa fras och dess drag väntar tills den förra är uppläst", () => {
    const p = page();
    const phrases = [{ text: "Det här är uppgiften", ids: ["a"] }, { text: "Och svaret", ids: ["b"] }, { text: "Bra", ids: ["b"] }];
    const tl = schedule(p, resolve(p), phrases);
    expect(tl.cues.map((c) => c.text)).toEqual(["Det här är uppgiften", "Och svaret", "Bra"]);
    expect(tl.items[1].start).toBeGreaterThanOrEqual(phraseMs("Det här är uppgiften"));
    expect(tl.cues[1].start).toBe(tl.items[1].start);
    expect(tl.stepStarts[1]).toBe(tl.items[1].start);
    expect(tl.total).toBeGreaterThanOrEqual(tl.cues[2].end);
    expect(cueAt(tl, 10)?.text).toBe("Det här är uppgiften");
  });

  it("beskrivningen följer med när steg döljs och ordningen tas bort, och försvinner med dragen", () => {
    const p1 = page({ explain: describe(page(), ["a", "b"], [{ text: "A", ids: ["a"] }, { text: "B", ids: ["b"] }]) });
    const hidden = page({ explain: hideSteps(p1, [0]) });
    expect(activePhrases(hidden).map((p) => p.text)).toEqual(["B"]);
    expect(activePhrases(page({ explain: withoutOrder(p1) })).map((p) => p.text)).toEqual(["A", "B"]);
    expect(activePhrases({ ...p1, elements: p1.elements.slice(1) }).map((p) => p.text)).toEqual(["B"]);
    // En ny beskrivning av a ersätter bara den gamla av a.
    const p2 = page({ explain: describe(p1, ["a"], [{ text: "Ny", ids: ["a"] }]) });
    expect(activePhrases(p2).map((p) => p.text)).toEqual(["B", "Ny"]);
  });

  it("svaret från AI:n: okända regioner ger inga trasiga kopplingar", () => {
    const box = { x: 0, y: 0, w: 1, h: 1 };
    const regions = [{ id: "r1", box, ids: ["a", "b"] }, { id: "r2", box, ids: ["c"] }];
    expect(phrasesFromReply({ phrases: [{ text: "Ett", regions: ["r1"] }, { text: "Två", regions: ["r9"] }, { text: " ", regions: ["r2"] }] }, regions)).toEqual([
      { text: "Ett", ids: ["a", "b"] },
      { text: "Två", ids: ["b"] },
    ]);
  });
});

suite("berätta en del i taget (K-EXPL-05)", () => {
  it("en fras hör till delen där den började, även om Nästa trycks mitt i den", () => {
    const starts = [{ part: 0, at: 1000 }, { part: 1, at: 5000 }];
    expect([500, 1500, 4900, 5100].map((at) => partAt(starts, at))).toEqual([0, 0, 0, 1]);
  });
});

suite("rösten och pennan följs åt (K-EXPL-05)", () => {
  const p = page();
  const tl = schedule(p, resolve(p), [{ text: "Ett", ids: ["a"] }, { text: "Två", ids: ["b"] }]);
  const run = async (n: Narrator, t: number, frames: number, voice = true) => {
    for (let i = 0; i < frames; i++) {
      t = n.step(tl, t, 100, { voice, rate: 1, now: i * 100 });
      await Promise.resolve();
    }
    return t;
  };

  it("väntar när rösten är långsam och går vidare när den är klar", async () => {
    let finish: (ok: boolean) => void = () => undefined;
    const said: string[] = [];
    const n = new Narrator((text) => {
      said.push(text);
      return new Promise((r) => (finish = r));
    });
    const held = await run(n, 0, 50);
    expect(held).toBeLessThan(tl.cues[1].start);
    expect(said).toEqual(["Ett"]);
    finish(true);
    await Promise.resolve();
    await run(n, held, 10);
    expect(said).toEqual(["Ett", "Två"]);
  });

  it("utan röst, eller när rösten inte fungerar, går tiden som vanligt", async () => {
    const n = new Narrator(() => Promise.resolve(false));
    expect(await run(n, 0, 200)).toBe(tl.total);
    const silent = new Narrator(() => {
      throw new Error("ska inte anropas");
    });
    expect(await run(silent, 0, 200, false)).toBe(tl.total);
  });
});

suite("förslag om bara det markerade (K-EXPL-07)", () => {
  it("utsnittet innehåller inget annat som är skrivet", () => {
    expect(onlyStrokes(page(), ["b"]).elements.map((e) => e.id)).toEqual(["b"]);
  });
});

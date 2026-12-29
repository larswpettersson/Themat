import { describe, expect, it } from "vitest";
import { boundsOfIds, moveToPage, putBack, shiftOnPage, snapInside } from "./carry";
import { activePhrases } from "./explain/narration";
import { resolve } from "./explain/order";
import type { El, HintEl, Page, StrokeEl } from "./types";

const stroke = (id: string, x: number, y: number, t0 = 1): StrokeEl => ({
  id, type: "stroke", meta: { author: "student", createdAt: t0 }, points: [[x, y, 0.5], [x + 50, y + 40, 0.5]], color: "#000", size: 2, pressure: true,
  bbox: { x, y, w: 50, h: 40 }, t0, times: [0, 100],
});
const hint = (id: string, targetIds: string[]): HintEl => ({
  id, type: "hint", meta: { author: "ai", hintGroupId: "g", round: 1, createdAt: 1 }, text: "?", lines: ["?"], box: { x: 300, y: 1000, w: 60, h: 26 },
  target: { x: 100, y: 1000, w: 50, h: 40 }, targetIds, markup: "circle", dimmed: false,
});
const page = (id: string, elements: El[], explain?: Page["explain"]): Page => ({ id, elements, ...(explain ? { explain } : {}) });
const ids = (p: Page) => p.elements.map((e) => e.id);

describe("det valda hamnar helt innanför kanten (K-LASSO-12)", () => {
  const box = { x: 100, y: 100, w: 50, h: 40 };
  it("ligger kvar där det släpps, och snäpper bara in det som sticker ut", () => {
    expect(snapInside(box, 30, -20)).toEqual([30, -20]);
    expect(snapInside(box, -100, -100)).toEqual([-100, -100]);
    expect(snapInside(box, -900, 0)).toEqual([-92, 0]);
    expect(snapInside(box, 900, 2000)).toEqual([794 - 8 - 150, 1123 - 8 - 140]);
  });
  it("det som är större än sidan täcker den", () => {
    const big = { x: 0, y: 0, w: 900, h: 1120 };
    expect(snapInside(big, 50, 0)).toEqual([0, 0]);
    expect(snapInside(big, -500, 0)).toEqual([-106, 0]);
    const [, dy] = snapInside(big, 0, 90);
    expect(dy).toBeGreaterThanOrEqual(0);
    expect(dy + 1120).toBeLessThanOrEqual(1123);
  });
});

describe("byta sida (K-LASSO-14)", () => {
  it("dragen behåller tid och upphovsperson, och räknas inte som suddade", () => {
    const a = stroke("a", 100, 1000, 42);
    const r = moveToPage(page("1", [a, stroke("b", 100, 100)]), page("2", [stroke("c", 0, 0)]), new Set(["a"]), 10, -900);
    expect(ids(r.from)).toEqual(["b"]);
    expect(ids(r.to)).toEqual(["c", "a"]);
    expect(r.from.erased).toBeUndefined();
    expect(r.to.elements[1]).toEqual({ ...a, points: [[110, 100, 0.5], [160, 140, 0.5]], bbox: { x: 110, y: 100, w: 50, h: 40 } });
    expect(r.to.explain).toBeUndefined();
  });

  it("ett tips följer med när allt det handlar om flyttas, annars inte", () => {
    const from = page("1", [stroke("a", 100, 1000), stroke("b", 160, 1000), hint("h", ["a", "b"])]);
    const both = moveToPage(from, page("2", []), new Set(["a", "b"]), 0, -900);
    expect(ids(both.to)).toEqual(["a", "b", "h"]);
    expect(both.to.elements[2]).toMatchObject({ box: { x: 300, y: 100 }, target: { x: 100, y: 100 } });
    const one = moveToPage(from, page("2", []), new Set(["a"]), 0, -900);
    expect(ids(one.from)).toEqual(["b", "h"]);
    expect(ids(one.to)).toEqual(["a"]);
  });

  it("beskrivningen följer med sina drag och läggs sist, och borttagna steg är fortfarande borttagna", () => {
    const from = page("1", [stroke("a", 0, 0), stroke("b", 0, 100), stroke("c", 0, 200)], {
      steps: [{ title: "Först", ids: ["a"] }, { title: "Sedan", ids: ["b"] }],
      narration: [{ text: "A", ids: ["a"] }, { text: "AB", ids: ["a", "b"] }, { text: "B", ids: ["b"] }],
      hidden: [{ title: "Dolt", ids: ["c"], at: 2 }],
      by: "edited",
      updatedAt: 1,
    });
    const to = page("2", [stroke("x", 0, 0)], { steps: [{ ids: ["x"] }], narration: [{ text: "X", ids: ["x"] }], by: "edited", updatedAt: 1 });
    const r = moveToPage(from, to, new Set(["b", "c"]), 0, 0);
    expect(resolve(r.from).map((s) => s.title)).toEqual(["Först"]);
    expect(activePhrases(r.from).map((p) => p.text)).toEqual(["A", "AB"]);
    expect(resolve(r.to)).toEqual([{ ids: ["x"] }, { title: "Sedan", ids: ["b"] }]);
    expect(activePhrases(r.to).map((p) => p.text)).toEqual(["X", "B"]);
    // En sida utan explanogram får inte den gamla sidans övriga fält, till exempel ett sparat ljud.
    const withAudio = { ...from, explain: { ...from.explain!, audio: "ljud" } };
    const fresh = moveToPage(withAudio, page("3", []), new Set(["b"]), 0, 0);
    expect(fresh.to.explain).not.toHaveProperty("audio");
    expect(fresh.from.explain).toHaveProperty("audio", "ljud");
    // Flyttas även det sista draget följer den delade frasen med, och hittar båda.
    const last = moveToPage(r.from, r.to, new Set(["a"]), 0, 0);
    expect(activePhrases(last.to).find((p) => p.text === "AB")?.ids).toEqual(["a", "b"]);
    expect(activePhrases(last.from)).toEqual([]);
  });
});

it("putBack ger tillbaka platserna, men behåller ett tips som kom medan man drog", () => {
  const before = [stroke("a", 100, 100), { ...hint("h", ["a"]), target: { x: 100, y: 100, w: 50, h: 40 } }];
  const moved = shiftOnPage(before, new Set(["a"]), 0, 500).map((e) => (e.type === "hint" ? { ...e, dimmed: true } : e));
  expect(moved[1]).toMatchObject({ target: { y: 600 }, moved: true });
  const back = putBack([...moved, hint("ny", [])], before);
  expect(back[0]).toEqual(before[0]);
  expect(back[1]).toEqual({ ...before[1], dimmed: true, moved: undefined });
  expect(back[2].id).toBe("ny");
  expect(boundsOfIds(back, new Set(["a"]))).toEqual({ x: 100, y: 100, w: 50, h: 40 });
});

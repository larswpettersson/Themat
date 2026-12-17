import { describe, expect, it } from "vitest";
import type { Page, StrokeEl } from "../types";
import { GAP_STEP_MS, GAP_STROKE_MS, regionsOf, resolve, schedule, stepsAsRegions, stepsFromRegions, timeOrder, visiblePoints } from "./order";

function s(id: string, x: number, y: number, t0: number, ms = 100): StrokeEl {
  const points: [number, number, number][] = [
    [x, y, 0.5],
    [x + 10, y, 0.5],
    [x + 20, y, 0.5],
  ];
  return {
    id,
    type: "stroke",
    meta: { author: "student", createdAt: t0 },
    points,
    color: "#000",
    size: 2,
    pressure: false,
    bbox: { x, y: y - 2, w: 20, h: 4 },
    t0,
    times: [0, ms / 2, ms],
  };
}

const page = (els: StrokeEl[], extra: Partial<Page> = {}): Page => ({ id: "p", elements: els, ...extra });

describe("explanogram: ordning (K-EXPL-01)", () => {
  it("skrivordning i steg: ny rad efter paus eller långt bort", () => {
    const p = page([s("c", 100, 300, 10_000), s("a", 100, 100, 0), s("b", 125, 100, 500)]);
    expect(timeOrder(p).map((st) => st.ids)).toEqual([["a", "b"], ["c"]]);
  });

  it("suddade drag kommer aldrig med", () => {
    const p = page([s("a", 100, 100, 0)], { erased: [{ ...s("x", 100, 100, 50), erasedAt: 60 }] });
    expect(resolve(p).flatMap((st) => st.ids)).toEqual(["a"]);
  });

  it("sparad ordning: borttagna hoppas över, nya läggs sist", () => {
    const p = page([s("a", 100, 100, 0), s("b", 100, 300, 10_000), s("n", 400, 600, 20_000)], {
      explain: { steps: [{ title: "Svar", ids: ["b", "gone"] }, { title: "Uppgift", ids: ["a"] }], by: "ai", updatedAt: 1 },
    });
    expect(resolve(p)).toEqual([
      { title: "Svar", ids: ["b"] },
      { title: "Uppgift", ids: ["a"] },
      { ids: ["n"] },
    ]);
  });

  it("tidslinjen följer den inspelade rörelsen och lägger korta pauser emellan", () => {
    const p = page([s("a", 100, 100, 0, 100), s("b", 125, 100, 50_000, 200), s("c", 100, 500, 90_000, 300)]);
    const tl = schedule(p, [{ ids: ["a", "b"] }, { ids: ["c"] }]);
    expect(tl.items.map((i) => i.start)).toEqual([0, 100 + GAP_STROKE_MS, 300 + GAP_STROKE_MS + GAP_STEP_MS]);
    expect(tl.stepStarts).toEqual([0, 300 + GAP_STROKE_MS + GAP_STEP_MS]);
    expect(tl.total).toBe(300 + GAP_STROKE_MS + GAP_STEP_MS + 300);
    expect(visiblePoints(tl.items[0], -1)).toBe(0);
    expect(visiblePoints(tl.items[0], 50)).toBe(2);
    expect(visiblePoints(tl.items[0], 1e9)).toBe(3);
  });

  it("handledarens regioner blir drag, varje region en gång, och tillbaka", () => {
    const p = page([s("a", 100, 100, 0), s("b", 125, 100, 10), s("c", 100, 500, 20)]);
    const regions = regionsOf(p);
    expect(regions.map((r) => r.ids)).toEqual([["a", "b"], ["c"]]);
    const steps = stepsFromRegions(regions, [
      { title: "Svaret", regions: ["r2"] },
      { title: "Början", regions: ["r1", "r2", "okänd"] },
    ]);
    expect(steps).toEqual([
      { title: "Svaret", ids: ["c"] },
      { title: "Början", ids: ["a", "b"] },
    ]);
    expect(stepsAsRegions(regions, steps)).toEqual([
      { title: "Svaret", regions: ["r2"] },
      { title: "Början", regions: ["r1"] },
    ]);
  });
});

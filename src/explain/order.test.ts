import { readExplainReply } from "./prompt";
import { describe, expect, it } from "vitest";
import type { Page, StrokeEl } from "../types";
import { addToStep, currentStep, GAP_STEP_MS, GAP_STROKE_MS, hideSteps, regionsOf, resolve, schedule, showHidden, stepsAsRegions, stepsFromRegions, timeOrder, visiblePoints } from "./order";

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

describe("explanogram: dolda steg och nya drag (K-EXPL-03, K-EXPL-04)", () => {
  const els = [s("a", 100, 100, 0), s("b", 100, 400, 10_000), s("c", 100, 700, 20_000)];
  const ids = (p: Page) => resolve(p).map((st) => st.ids);

  it("döljer steg i omgångar och visar dem igen på sina platser", () => {
    const p0 = page(els);
    const p1 = page(els, { explain: hideSteps(p0, [0]) });
    expect(ids(p1)).toEqual([["b"], ["c"]]);
    expect(regionsOf(p1)).toHaveLength(2);
    const p2 = page(els, { explain: hideSteps(p1, [0]) });
    expect(ids(p2)).toEqual([["c"]]);
    expect(ids(page(els, { explain: showHidden(p2) }))).toEqual([["a"], ["b"], ["c"]]);
    // Alla på en gång.
    const all = page(els, { explain: hideSteps(p0, [0, 1, 2]) });
    expect(ids(all)).toEqual([]);
    expect(ids(page(els, { explain: showHidden(all) }))).toEqual([["a"], ["b"], ["c"]]);
  });

  it("ett nytt drag hamnar i steget man står på, och dolda steg förblir dolda", () => {
    const p1 = page(els, { explain: hideSteps(page(els), [2]) });
    const next = page([...els, s("n", 500, 100, 30_000)], { explain: addToStep(p1, 0, "n") });
    expect(ids(next)).toEqual([["a", "n"], ["b"]]);
  });

  it("det valda steget går före tiden", () => {
    const steps = resolve(page(els));
    const tl = schedule(page(els), steps);
    expect(currentStep({ tl, t: 0, selected: "c" }, steps)).toBe(2);
    expect(currentStep({ tl, t: 0, selected: null }, steps)).toBe(0);
    expect(currentStep({ tl, t: tl.total, selected: "borta" }, steps)).toBe(2);
  });
});

describe("svar på Föreslå ordning i artefakten (A-EXPL-02)", () => {
  it("godtar en lista utan steps, saknade rubriker och id utan r", () => {
    expect(readExplainReply([{ regions: ["r2", 1] }])).toEqual({ steps: [{ title: "", regions: ["r2", "r1"] }], message: "" });
    expect(readExplainReply({ steps: [{ title: null, regions: ["r1"] }] })?.steps).toHaveLength(1);
  });
  it("ett meddelande utan steg är ett svar, men inte något tomt eller trasigt", () => {
    expect(readExplainReply({ steps: [], message: "Det går inte." })).toEqual({ steps: [], message: "Det går inte." });
    for (const raw of [{ steps: [] }, {}, null, "text", { steps: "r1" }]) expect(readExplainReply(raw)).toBeNull();
  });
});

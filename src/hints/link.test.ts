import { describe, expect, it } from "vitest";
import { decodeNotebook, encodeNotebook } from "../notebookFormat";
import { cornerOf, resizeBox, scalableBox, scaleEl } from "../resize";
import { PAGE_H, PAGE_W, type Box, type El, type HintEl, type ImageEl, type Notebook, type StrokeEl } from "../types";
import { followTargets, isLoose, linkTargets } from "./link";

const stroke = (id: string, bbox: Box): StrokeEl => ({
  id,
  type: "stroke",
  meta: { author: "student", createdAt: 1 },
  points: [[bbox.x, bbox.y, 0.5]],
  color: "#000",
  size: 3,
  pressure: false,
  bbox,
});
const image = (box: Box): ImageEl => ({
  id: "i",
  type: "image",
  meta: { author: "task", createdAt: 1 },
  src: "",
  naturalW: 100,
  naturalH: 50,
  box,
});
const hint = (target: Box, targetIds?: string[]): HintEl => ({
  id: "h",
  type: "hint",
  meta: { author: "ai", hintGroupId: "g", round: 1, createdAt: 1 },
  text: "?",
  lines: ["?"],
  box: { x: 500, y: 500, w: 50, h: 30 },
  target,
  ...(targetIds ? { targetIds } : {}),
  markup: "circle",
  dimmed: false,
});
const by = (els: El[], ids: string[], dx: number, dy: number) =>
  els.map((e): El => {
    if (!ids.includes(e.id)) return e;
    if (e.type === "stroke") return { ...e, bbox: { ...e.bbox, x: e.bbox.x + dx, y: e.bbox.y + dy } };
    return { ...e, box: { ...e.box, x: e.box.x + dx, y: e.box.y + dy } };
  });
const h = (els: El[]) => els.find((e): e is HintEl => e.type === "hint")!;

const row = { x: 100, y: 100, w: 100, h: 20 };
const a = stroke("a", { x: 100, y: 100, w: 40, h: 20 });
const b = stroke("b", { x: 160, y: 100, w: 40, h: 20 });
const other = stroke("c", { x: 100, y: 118, w: 40, h: 20 });

describe("tipset hör till ett objekt (K-HINT-09)", () => {
  it("kopplas till dragen i målet, inte till raden som bara nuddas", () => {
    expect(linkTargets([a, b, other], row)).toEqual(["a", "b"]);
  });
  it("kopplas till bilden bara när inget drag finns där", () => {
    const img = image({ x: 0, y: 0, w: 400, h: 200 });
    expect(linkTargets([img, a, b], row)).toEqual(["a", "b"]);
    expect(linkTargets([img], row)).toEqual(["i"]);
    expect(linkTargets([], row)).toEqual([]);
  });
  it("målet följer med hela objektet, även i äldre block utan koppling", () => {
    for (const ids of [["a", "b"], undefined]) {
      const els = [a, b, hint(row, ids)];
      const out = h(followTargets(els, by(els, ["a", "b"], 30, 200)));
      expect(out.target).toEqual({ ...row, x: 130, y: 300 });
      expect(out.moved).toBe(true);
      expect(out.targetIds).toEqual(["a", "b"]);
    }
  });
  it("flyttas en del ramar målet in alla delar", () => {
    const els = [a, b, hint(row, ["a", "b"])];
    expect(h(followTargets(els, by(els, ["b"], 0, 100))).target).toEqual({ x: 100, y: 100, w: 100, h: 120 });
  });
  it("flyttas bubblan med objektet behövs ingen linje; flyttas bara bubblan ligger målet kvar", () => {
    const els = [a, b, hint(row, ["a", "b"])];
    expect(h(followTargets(els, by(els, ["a", "b", "h"], 5, 5))).moved).toBeUndefined();
    const only = h(followTargets(els, by(els, ["h"], 5, 5)));
    expect(only.target).toEqual(row);
    expect(only.moved).toBe(true);
  });
  it("skalas bilden pekar målet på samma ställe i bilden", () => {
    const els = [image({ x: 0, y: 0, w: 200, h: 100 }), hint({ x: 100, y: 50, w: 20, h: 10 }, ["i"])];
    const out = followTargets(els, [image({ x: 10, y: 10, w: 400, h: 200 }), els[1]]);
    expect(h(out).target).toEqual({ x: 210, y: 110, w: 40, h: 20 });
  });
  it("andra tips rörs inte, och länken försvinner först när objektet är borta", () => {
    const tip = hint(row, ["a", "b"]);
    const els = [a, b, other, tip];
    expect(h(followTargets(els, by(els, ["c"], 9, 9)))).toBe(tip);
    expect(isLoose(tip, [b, tip])).toBe(false);
    expect(isLoose(tip, [other, tip])).toBe(true);
    expect(isLoose(hint(row, []), [])).toBe(false);
    expect(isLoose(hint(row), [])).toBe(false);
  });
  it("kopplingen sparas i filen", () => {
    const nb = { id: "n", title: "t", pages: [{ id: "p", elements: [a, hint(row, ["a"])] }], updatedAt: 1, round: 0, lastAskAt: 0 } as Notebook;
    expect(h(decodeNotebook(JSON.parse(JSON.stringify(encodeNotebook(nb)))).pages[0].elements).targetIds).toEqual(["a"]);
  });
});

describe("skala en bild (K-TASK-04)", () => {
  const box = { x: 100, y: 100, w: 200, h: 100 };
  it("motsatta hörnet står still och proportionerna behålls", () => {
    expect(resizeBox(box, "se", 100, 50)).toEqual({ x: 100, y: 100, w: 300, h: 150 });
    const nw = resizeBox(box, "nw", 100, 50);
    expect(nw).toEqual({ x: 200, y: 150, w: 100, h: 50 });
    expect(cornerOf(nw, "se")).toEqual(cornerOf(box, "se"));
  });
  it("skriften behåller sin plats på bilden när allt skalas, och tipsets mål följer med", () => {
    const img = image({ x: 100, y: 100, w: 200, h: 100 });
    const pen = { ...stroke("a", { x: 150, y: 150, w: 20, h: 10 }), points: [[150, 150, 0.5], [170, 160, 0.7]] as [number, number, number][] };
    const from = scalableBox([img, pen, hint(row)])!;
    expect(from).toEqual(img.box);
    const to = resizeBox(from, "se", 200, 100);
    const out = [img, pen].map((e) => scaleEl(e, from, to));
    expect(out[0]).toMatchObject({ box: { x: 100, y: 100, w: 400, h: 200 } });
    expect(out[1]).toMatchObject({ points: [[200, 200, 0.5], [240, 220, 0.7]], size: 6, bbox: { x: 200, y: 200, w: 40, h: 20 } });
    const tip = hint({ x: 150, y: 150, w: 20, h: 10 }, ["a"]);
    expect(h(followTargets([img, pen, tip], [...out, tip])).target).toEqual({ x: 200, y: 200, w: 40, h: 20 });
  });
  it("stannar på sidan och blir aldrig för liten", () => {
    const big = resizeBox(box, "se", 5000, 5000);
    expect(big.x + big.w).toBeCloseTo(PAGE_W);
    expect(big.w / big.h).toBeCloseTo(2);
    expect(resizeBox(box, "sw", 5000, -5000).h).toBeCloseTo(30);
  });
  it("en bild vid eller utanför kanten flyttas in, åt alla håll", () => {
    const starts: Box[] = [
      { x: 770, y: 100, w: 40, h: 40 },
      { x: 900, y: 100, w: 200, h: 100 },
      { x: -300, y: 100, w: 200, h: 100 },
      { x: 100, y: -300, w: 200, h: 100 },
      { x: 100, y: 1200, w: 200, h: 100 },
      { x: 40, y: 40, w: 700, h: 2000 },
    ];
    for (const b of starts)
      for (const c of ["nw", "ne", "sw", "se"] as const)
        for (const d of [-400, -5, 5, 400]) {
          const r = resizeBox(b, c, d, d);
          const what = JSON.stringify({ b, c, d, r });
          expect(r.x, what).toBeGreaterThanOrEqual(0);
          expect(r.y, what).toBeGreaterThanOrEqual(0);
          expect(r.x + r.w, what).toBeLessThanOrEqual(PAGE_W + 0.01);
          expect(r.y + r.h, what).toBeLessThanOrEqual(PAGE_H + 0.01);
          expect(Math.min(r.w, r.h), what).toBeGreaterThanOrEqual(29.9);
          expect(r.w / r.h, what).toBeCloseTo(b.w / b.h);
        }
    // Storleken hoppar inte när man börjar dra.
    expect(resizeBox({ x: 700, y: 100, w: 200, h: 100 }, "se", 1, 1)).toEqual({ x: PAGE_W - 200, y: 100, w: 200, h: 100 });
  });
});

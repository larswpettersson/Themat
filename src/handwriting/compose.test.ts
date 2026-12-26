import { describe, expect, it } from "vitest";
import { boundsOf } from "../geometry";
import type { Pt, StrokeEl } from "../types";
import { composeText, glyphGroups, smoothLine } from "./compose";

let n = 0;
function line(pts: [number, number][], author: "student" | "ai" = "student"): StrokeEl {
  const points = pts.map(([x, y]) => [x, y, 0.5] as Pt);
  const id = `s${n++}`;
  return { id, type: "stroke", meta: { author, createdAt: n }, points, color: "#1d4ed8", size: 3, pressure: true, bbox: boundsOf(points, 1.5), t0: n };
}
const pen = { color: "#000", size: 2 };

// "1", "i" (stapel + prick), "=" (två streck), ett "x" (kryss) och en lång axel.
const one = line([[100, 100], [100, 120]]);
const iStem = line([[120, 108], [120, 120]]);
const iDot = line([[120, 102], [121, 103]]);
const eqA = line([[140, 108], [154, 108]]);
const eqB = line([[140, 114], [154, 114]]);
const xA = line([[170, 108], [180, 120]]);
const xB = line([[180, 108], [170, 120]]);
const axis = line([[50, 400], [600, 400]]);
const page = [one, iStem, iDot, eqA, eqB, xA, xB, axis];

describe("text i sidans handstil (K-HAND-01)", () => {
  it("delar upp skriften i tecken: prickar och dubbelstreck hör ihop, figurer är inte med", () => {
    const g = glyphGroups([...page, line([[200, 100], [200, 120]], "ai")], new Set());
    expect(g.map((x) => x.strokes.map((s) => s.id).sort())).toEqual(
      expect.arrayContaining([[one.id], [iStem.id, iDot.id].sort(), [eqA.id, eqB.id].sort(), [xA.id, xB.id].sort()]),
    );
    expect(g).toHaveLength(4);
  });

  it("numrerar rad för rad från vänster, även när tecknen är olika höga", () => {
    const low = line([[100, 113], [102, 135]]);
    const high = line([[130, 100], [132, 135]]);
    const next = line([[90, 160], [92, 190]]);
    expect(glyphGroups([next, high, low], new Set()).map((x) => x.strokes[0].id)).toEqual([low.id, high.id, next.id]);
  });

  const groups = glyphGroups(page, new Set());
  const of = (s: StrokeEl) => groups.find((g) => g.strokes.includes(s))!;

  it("bygger texten av hennes egna bokstäver, med hennes penna", () => {
    const r = composeText({ text: "1 = x1", letters: [{ group: of(one), char: "1" }, { group: of(eqA), char: "=" }, { group: of(xA), char: "x" }], drawn: [], pen, maxWidth: 700 });
    expect(r.missing).toEqual([]);
    expect(r.strokes).toHaveLength(1 + 2 + 2 + 1);
    expect(r.strokes.every((s) => s.color === "#1d4ed8" && s.size === 3)).toBe(true);
    // Från vänster till höger, och 1 och x står på samma grundlinje.
    const boxes = r.strokes.map((s) => boundsOf(s.points));
    expect(boxes[5].x).toBeGreaterThan(boxes[3].x);
    expect(boxes[0].y + boxes[0].h).toBeCloseTo(boxes[3].y + boxes[3].h, 5);
    // = står mitt på, inte på grundlinjen.
    expect(boxes[2].y).toBeLessThan(boxes[0].y + boxes[0].h - 2);
  });

  it("tecken som saknas ritas av modellens linjer, i samma storlek; hennes egna går före", () => {
    const drawn = [{ char: "7", strokes: [[0, 0, 50, 0, 50, 0, 20, 100]] }, { char: "1", strokes: [[0, 0, 90, 90]] }];
    const r = composeText({ text: "17", letters: [{ group: of(one), char: "1" }], drawn, pen, maxWidth: 700 });
    expect(r.missing).toEqual([]);
    const [a, b] = r.strokes.map((s) => boundsOf(s.points));
    expect(a.w).toBe(0);
    expect(b.h).toBeCloseTo(a.h, 0);
  });

  it("säger till om ett tecken saknas helt, i stället för att hoppa över det", () => {
    const r = composeText({ text: "19", letters: [{ group: of(one), char: "1" }], drawn: [], pen, maxWidth: 700 });
    expect(r.missing).toEqual(["9"]);
  });

  it("orimliga tolkningar används inte", () => {
    // Stapeln 1 som likhetstecken: för hög.
    const r = composeText({ text: "=", letters: [{ group: of(one), char: "=" }], drawn: [], pen, maxWidth: 700 });
    expect(r.missing).toEqual(["="]);
  });

  it("radbryter vid ord och vid \\n, och håller bredden", () => {
    const letters = [{ group: of(xA), char: "x" }];
    const r = composeText({ text: "xxxx xxxx xxxx\nxx", letters, drawn: [], pen, maxWidth: 80 });
    expect(r.w).toBeLessThanOrEqual(80 + 3);
    const rows = new Set(r.strokes.map((s) => Math.round(boundsOf(s.points).y)));
    expect(rows.size).toBe(4);
  });

  it("utan någon skrift ritas allt med pennan som är vald, och trasiga linjer hoppas över", () => {
    const r = composeText({ text: "L", letters: [], drawn: [{ char: "L", strokes: [[], [0, 0, 0, 100, 0, 100, 50, 100]] }], pen, maxWidth: 700 });
    expect(r.strokes).toHaveLength(1);
    expect(r.strokes[0]).toMatchObject({ color: "#000", size: 2 });
  });

  it("en upprepad punkt ger ett skarpt hörn", () => {
    expect(smoothLine([0, 0, 50, 0, 50, 0, 20, 100])).toContainEqual([50, 0]);
  });
});

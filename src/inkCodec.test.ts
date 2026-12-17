import { describe, expect, it } from "vitest";
import { decodeInts, decodePoints, decodeTimes, encodeInts, encodePoints, encodeTimes } from "./inkCodec";
import { decodeNotebook, encodeNotebook } from "./notebookFormat";
import type { Notebook, Pt, StrokeEl } from "./types";

/** Ett handskrivet drag: en mjuk kurva med små steg, som från en penna (cirka 120 Hz). */
function stroke(seed: number, n = 40): StrokeEl {
  let x = 100 + ((seed * 37) % 500);
  let y = 100 + ((seed * 53) % 900);
  const points: Pt[] = [];
  const times: number[] = [];
  for (let i = 0; i < n; i++) {
    x += 2 + 3 * Math.sin(seed + i / 5) + Math.random();
    y += 3 * Math.cos(seed + i / 4) + Math.random();
    points.push([x, y, 0.3 + 0.4 * Math.random()]);
    times.push(Math.round(i * 8.3 + Math.random() * 2));
  }
  return {
    id: crypto.randomUUID(),
    type: "stroke",
    meta: { author: "student", createdAt: 1_765_000_000_000 + seed },
    points,
    color: "#1f2937",
    size: 2,
    pressure: true,
    bbox: { x: 100.123456, y: 200.987654, w: 50.55555, h: 20.11111 },
    t0: 1_765_000_000_000 + seed * 1000,
    times,
  };
}

const notebook = (strokes: StrokeEl[]): Notebook => ({
  id: "nb1",
  title: "Matte",
  updatedAt: 1,
  round: 0,
  lastAskAt: 0,
  pages: [{ id: "p1", elements: strokes }],
});

describe("inkCodec (K-FORMAT-01)", () => {
  it("heltal tur och retur, även negativa och stora", () => {
    const nums = [0, 1, -1, 15, -16, 16, 31, 32, -33, 1000, -123456, 2 ** 40, -(2 ** 40)];
    const s = encodeInts(nums);
    expect(s).toMatch(/^[A-Za-z0-9_-]*$/);
    expect(decodeInts(s)).toEqual(nums);
  });

  it("punkter tur och retur: högst 0,05 px fel, tryck högst 1/255, tid exakt", () => {
    const s = stroke(7);
    const back = decodePoints(encodePoints(s.points, true), true);
    expect(back).toHaveLength(s.points.length);
    back.forEach(([x, y, p], i) => {
      expect(Math.abs(x - s.points[i][0])).toBeLessThanOrEqual(0.05 + 1e-9);
      expect(Math.abs(y - s.points[i][1])).toBeLessThanOrEqual(0.05 + 1e-9);
      expect(Math.abs(p - s.points[i][2])).toBeLessThanOrEqual(1 / 255);
    });
    expect(decodeTimes(encodeTimes(s.times!))).toEqual(s.times);
  });

  it("utan riktigt tryck sparas inget tryck, och det blir 0,5 igen", () => {
    const pts: Pt[] = [
      [10, 20, 0.5],
      [11.5, 22.25, 0.5],
    ];
    expect(decodePoints(encodePoints(pts, false), false)).toEqual([
      [10, 20, 0.5],
      [11.5, 22.3, 0.5],
    ]);
  });

  it("ett block med 200 drag blir minst 5 gånger mindre än version 1", () => {
    const nb = notebook(Array.from({ length: 200 }, (_, i) => stroke(i)));
    // Version 1 hade inga tider; jämför ändå med tiderna med i det nya formatet.
    const v1 = JSON.stringify({ ...nb, pages: nb.pages.map((p) => ({ ...p, elements: p.elements.map((e) => ({ ...e, times: undefined, t0: undefined })) })) });
    const v2 = JSON.stringify(encodeNotebook(nb));
    const ratio = v1.length / v2.length;
    console.log(`200 drag: version 1 ${v1.length} byte, version 2 ${v2.length} byte (${ratio.toFixed(1)} gånger mindre, med tider)`);
    expect(ratio).toBeGreaterThanOrEqual(5);
  });

  it("version 2 tur och retur ger samma block (inom avrundningen), med suddade drag", () => {
    const nb = notebook([stroke(1), stroke(2)]);
    nb.pages[0].erased = [{ ...stroke(3), erasedAt: 1_765_000_001_000 }];
    const stored = JSON.parse(JSON.stringify(encodeNotebook(nb)));
    expect(stored.formatVersion).toBe(2);
    expect(stored.pages[0].elements[0].points).toBeUndefined();
    expect(typeof stored.pages[0].elements[0].pts).toBe("string");
    const back = decodeNotebook(stored);
    expect(back.pages[0].elements).toHaveLength(2);
    expect((back.pages[0].elements[0] as StrokeEl).times).toEqual(nb.pages[0].elements[0].type === "stroke" && nb.pages[0].elements[0].times);
    expect(back.pages[0].erased?.[0].erasedAt).toBe(1_765_000_001_000);
    expect((back as unknown as { formatVersion?: number }).formatVersion).toBeUndefined();
  });

  it("version 1 (punkter som decimaltal) läses oförändrat", () => {
    const nb = notebook([stroke(5)]);
    expect(decodeNotebook(JSON.parse(JSON.stringify(nb)))).toEqual(nb);
  });
});

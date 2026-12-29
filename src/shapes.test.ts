import { describe, expect, it } from "vitest";
import { boundsOf } from "./geometry";
import { decodeNotebook, encodeNotebook } from "./notebookFormat";
import { scaleEl } from "./resize";
import { asShape, beforeHold, dragHandle, findShape, handlesOf, moveStroke, resting, shapePoints, type Frame, type Rest } from "./shapes";
import type { Pt, Shape, StrokeEl } from "./types";

type P = [number, number];
/** Handen darrar: punkterna avviker lite, men inte som brus. */
const hand = (pts: P[], by = 2.5): Pt[] => pts.map(([x, y], i) => [x + by * Math.sin(i / 5), y + by * Math.cos(i / 7), 0.5]);
/** Raka sidor mellan hörnen, med ett överlapp i slutet när formen sluts. */
const path = (corners: P[], n = 20): P[] =>
  corners.slice(1).flatMap(([x, y], i) => Array.from({ length: n }, (_, k): P => [corners[i][0] + ((x - corners[i][0]) * (k + 1)) / n, corners[i][1] + ((y - corners[i][1]) * (k + 1)) / n]));
const closed = (...c: P[]) => path([...c, c[0]]);
const turn = (pts: P[], deg: number, cx = 300, cy = 300): P[] => {
  const a = (deg * Math.PI) / 180;
  return pts.map(([x, y]) => [cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a), cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)]);
};
const oval = (rx: number, ry: number, laps = 1.04): P[] =>
  Array.from({ length: 70 }, (_, i): P => [300 + rx * Math.cos((i / 69) * laps * 2 * Math.PI), 300 + ry * Math.sin((i / 69) * laps * 2 * Math.PI)]);
const stroke = (points: Pt[]): StrokeEl => ({
  id: "a", type: "stroke", meta: { author: "student", createdAt: 0 }, points, color: "#000", size: 2, pressure: false,
  bbox: boundsOf(points, 2), t0: 0, times: points.map((_, i) => i * 10),
});

describe("rättade figurer (K-FIG-01)", () => {
  it("en linje blir rak, och nästan vågrät eller lodrät blir det helt", () => {
    expect(findShape(hand(path([[100, 100], [300, 106]])))).toMatchObject({ kind: "line" });
    const flat = findShape(hand(path([[100, 100], [300, 106]]))) as Extract<Shape, { kind: "line" }>;
    expect(flat.y1).toBe(flat.y2);
    const up = findShape(hand(path([[100, 400], [106, 100]]))) as Extract<Shape, { kind: "line" }>;
    expect(up.x1).toBe(up.x2);
    const slope = findShape(hand(path([[100, 400], [300, 280]]))) as Extract<Shape, { kind: "line" }>;
    expect(slope.y1 - slope.y2).toBeGreaterThan(100);
  });
  it("rektangel och kvadrat, även sneda", () => {
    const rect = findShape(hand(closed([200, 200], [400, 204], [398, 300], [202, 298])));
    expect(rect).toMatchObject({ kind: "rect", angle: 0 });
    const sq = findShape(hand(closed([200, 200], [300, 200], [300, 294], [200, 294]))) as Frame;
    expect(sq.kind).toBe("rect");
    expect(sq.w).toBe(sq.h);
    const tilted = findShape(hand(turn(closed([200, 250], [400, 250], [400, 350], [200, 350]), 30))) as Frame;
    expect(tilted.kind).toBe("rect");
    expect(Math.abs(tilted.angle - 30)).toBeLessThan(6);
    expect(Math.abs(tilted.w - 200)).toBeLessThan(15);
  });
  it("cirkel och ellips, även sned", () => {
    const c = findShape(hand(oval(80, 86))) as Frame;
    expect(c.kind).toBe("ellipse");
    expect(c.w).toBe(c.h);
    expect(findShape(hand(oval(140, 60)))).toMatchObject({ kind: "ellipse", angle: 0 });
    const t = findShape(hand(turn(oval(140, 60), 40))) as Frame;
    expect(t.kind).toBe("ellipse");
    expect(Math.abs(t.angle - 40)).toBeLessThan(8);
  });
  it("darret medan pennan hålls still räknas inte, inte heller på korta linjer", () => {
    for (const len of [40, 80, 120, 200, 300]) {
      const line = hand(path([[100, 100], [100 + len, 100]]), 0.8);
      const still = Array.from({ length: 60 }, (_, i): Pt => [100 + len + 4 * Math.sin(i * 1.7), 100 + 4 * Math.cos(i * 2.3), 0.5]);
      expect(findShape([...line, ...still]), `${len} px`)[len < 200 ? "toBeNull" : "toBeDefined"]();
      const shape = findShape(beforeHold([...line, ...still], line.length)) as Extract<Shape, { kind: "line" }>;
      expect(shape, `${len} px`).toMatchObject({ kind: "line" });
      expect(Math.abs(shape.x2 - 100 - len)).toBeLessThan(2);
    }
  });
  it("en långsamt ritad linje med många täta punkter blir rak", () => {
    // Som Pencil: 240 punkter i sekunden, och varje punkt darrar mer än pennan hinner flytta sig.
    const jitter = (i: number) => ((i * 7919) % 101) / 101 - 0.5;
    for (const deg of [0, 20, 45]) {
      const line = turn(Array.from({ length: 960 }, (_, i): P => [200 + (250 * i) / 959 + 0.8 * jitter(i), 300 + 0.8 * jitter(i * 3 + 1)]), deg);
      expect(findShape(line.map(([x, y]) => [x, y, 0.5])), `${deg}°`).toMatchObject({ kind: "line" });
    }
  });
  it("darr och krokar som gör strecket längre hindrar inte figuren (mätt med Pencil på iPad)", () => {
    // Lars linje: 135 px, avvek 2 % men var 16 % längre än avståndet. Här är darret större än så.
    let seed = 1;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
    const pencil = (pts: P[], n: number): Pt[] => {
      const out: Pt[] = [];
      // Pennan dröjer vid starten, med en liten krok.
      for (let i = 0; i < 100; i++) out.push([pts[0][0] + 3 * rnd(), pts[0][1] + 3 * rnd(), 0.5]);
      for (let i = 0; i < n; i++) {
        const k = (i / n) * (pts.length - 1);
        const [p, q, t] = [pts[Math.floor(k)], pts[Math.floor(k) + 1], k % 1];
        out.push([p[0] + (q[0] - p[0]) * t + 5 * rnd(), p[1] + (q[1] - p[1]) * t + 5 * rnd(), 0.5]);
      }
      return out;
    };
    const longer = (pts: Pt[]) => pts.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);
    const line = pencil([[300, 400], [402, 312]], 280);
    expect(longer(line)).toBeGreaterThan(135 * 1.16);
    expect(findShape(line)).toMatchObject({ kind: "line" });
    expect(findShape(pencil(closed([200, 200], [360, 203], [358, 300], [202, 298]), 900))).toMatchObject({ kind: "rect" });
    expect(findShape(pencil(oval(80, 50), 900))).toMatchObject({ kind: "ellipse" });
    // Fram och tillbaka är fortfarande klotter.
    expect(findShape(pencil([[100, 100], [250, 104], [130, 108], [280, 110]], 600))).toBeNull();
  });
  it("pennan räknas som stilla fast handen darrar och sakta glider, men inte när den ritar", () => {
    const still = (at: (ms: number) => P) => {
      let trail: Rest[] = [];
      let longest = 0;
      for (let ms = 0; ms <= 2000; ms += 8) {
        const [x, y] = at(ms);
        trail = resting(trail, { x, y, at: ms, n: 0 });
        longest = Math.max(longest, ms - trail[0].at);
      }
      return longest;
    };
    expect(still((ms) => [4 * Math.sin(ms / 20), 4 * Math.cos(ms / 27)])).toBe(2000);
    expect(still((ms) => [(14 * ms) / 1000 + Math.sin(ms / 20), 0])).toBeGreaterThan(500);
    expect(still((ms) => [(60 * ms) / 1000, 0])).toBeLessThan(300);
  });
  it("en ring med glipa blir en cirkel, men inte ett C", () => {
    expect(findShape(hand(oval(80, 80, 0.89)))).toMatchObject({ kind: "ellipse" });
    expect(findShape(hand(oval(80, 80, 0.75)))).toBeNull();
  });
  it("skrift, klotter och andra former lämnas ifred", () => {
    const wave: P[] = Array.from({ length: 60 }, (_, i) => [100 + i * 4, 300 + 25 * Math.sin(i / 5)]);
    const V = path([[200, 200], [240, 300], [280, 200]]);
    const L = path([[200, 200], [200, 300], [280, 300]]);
    const triangle = closed([300, 200], [380, 340], [220, 340]);
    const tee = closed([200, 200], [400, 200], [400, 240], [320, 240], [320, 400], [280, 400], [280, 240], [200, 240]);
    const arc: P[] = oval(80, 80, 0.6);
    const eight: P[] = Array.from({ length: 80 }, (_, i) => [300 + 40 * Math.sin((i / 79) * 4 * Math.PI), 300 + 80 * Math.cos((i / 79) * 2 * Math.PI)]);
    for (const [name, pts] of Object.entries({ wave, V, L, triangle, tee, arc, eight, laps: oval(80, 80, 3) })) expect(findShape(hand(pts, 1.5)), name).toBeNull();
    // Mindre än en centimeter.
    for (const pts of [path([[100, 100], [130, 100]]), closed([100, 100], [125, 100], [125, 125], [100, 125]), [[5, 5]] as P[]]) expect(findShape(hand(pts, 0.3))).toBeNull();
  });
});

describe("handtagen på en figur (K-FIG-02)", () => {
  const near = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThan(0.01);
  it("linjens ände flyttas, den andra ligger still, och den hakar i 45°", () => {
    const s: Shape = { kind: "line", x1: 100, y1: 100, x2: 200, y2: 100 };
    expect(dragHandle(s, "end", [212, 100], [262, 130])).toMatchObject({ x1: 100, y1: 100 });
    const snapped = dragHandle(s, "end", [212, 100], [212, 198]) as Extract<Shape, { kind: "line" }>;
    near(snapped.x2 - 100, snapped.y2 - 100);
  });
  it("rektangelns motsatta hörn ligger still, även när den är sned", () => {
    for (const angle of [0, 25]) {
      const s: Shape = { kind: "rect", cx: 300, cy: 300, w: 100, h: 60, angle };
      const out = dragHandle(s, "se", [350, 330], [390, 350]);
      const [a, b] = [shapePoints(s)[0], shapePoints(out)[0]];
      near(a[0], b[0]);
      near(a[1], b[1]);
      expect(out).toMatchObject({ kind: "rect", angle });
    }
  });
  it("cirkelns hörn ändrar radien, och sidan gör den till en ellips", () => {
    const s: Shape = { kind: "ellipse", cx: 300, cy: 300, w: 100, h: 100, angle: 0 };
    const big = dragHandle(s, "se", [350, 350], [380, 370]) as Frame;
    near(big.w, big.h);
    expect(big.w).toBeCloseTo(125);
    const wide = dragHandle(s, "e", [350, 300], [400, 340]);
    expect(wide).toMatchObject({ w: 150, h: 100, cx: 325, cy: 300 });
    // Hörnen på ellipsen behåller proportionerna, och nästan rund blir rund.
    const e2 = dragHandle(wide, "nw", [0, 0], [-30, -20]) as Frame;
    near(e2.w / e2.h, 1.5);
    expect(dragHandle(wide, "e", [0, 0], [-47, 0])).toMatchObject({ w: 100, h: 100 });
  });
  it("vridning, och vilka handtag som finns", () => {
    const s: Shape = { kind: "rect", cx: 300, cy: 300, w: 100, h: 60, angle: 0 };
    expect((dragHandle(s, "rotate", [300, 200], [400, 300]) as { angle: number }).angle).toBeCloseTo(90);
    const ids = (x: Shape) => handlesOf(x).map((h) => h.id).join();
    expect(ids(s)).toBe("nw,ne,sw,se,rotate");
    expect(ids({ ...s, kind: "ellipse", w: 100, h: 100 })).toBe("nw,ne,sw,se,n,s,w,e");
    expect(ids({ ...s, kind: "ellipse", w: 120, h: 100 })).toContain("rotate");
    expect(ids({ kind: "line", x1: 0, y1: 0, x2: 100, y2: 0 })).toBe("start,end");
  });
  it("figuren följer med när strecket flyttas, skalas och sparas", () => {
    const e = asShape(stroke(hand(oval(80, 60))), { kind: "ellipse", cx: 300, cy: 300, w: 160, h: 120, angle: 0 });
    expect(e.times).toHaveLength(e.points.length);
    const same = (s: StrokeEl) => {
      const b = boundsOf(shapePoints(s.shape!));
      const p = boundsOf(s.points);
      for (const k of ["x", "y", "w", "h"] as const) expect(Math.abs(b[k] - p[k])).toBeLessThan(0.2);
    };
    same(moveStroke(e, 30, -20));
    same(scaleEl(e, { x: 200, y: 200, w: 200, h: 200 }, { x: 50, y: 80, w: 100, h: 100 }) as StrokeEl);
    const nb = { id: "n", title: "", pages: [{ id: "p", elements: [e] }], updatedAt: 0, round: 0, lastAskAt: 0 };
    const back = decodeNotebook(JSON.parse(JSON.stringify(encodeNotebook(nb)))).pages[0].elements[0] as StrokeEl;
    expect(back.shape).toEqual(e.shape);
    same(back);
  });
});

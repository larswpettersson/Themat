import { describe, expect, it } from "vitest";
import { pointInPolygon } from "./geometry";
import { correctBox, correctSide, markupPath } from "./hints/markup";
import { areaAround, copyOffset, inSelection, insideChosen, keepOnPage, objectAt, outlineOf, placeBar, placeCopy, selectionBounds, strokeAt, strokesIn, tidyArea, without } from "./selection";
import { askInstruction } from "./tutor/prompt";
import { dragZoom, fitZoom } from "./zoom";
import type { El, StrokeEl } from "./types";

const view = { left: 0, top: 50, right: 1000, bottom: 700 };
const bar = { w: 240, h: 52 };

describe("raden under markeringen", () => {
  it("ligger centrerad under rutan", () => {
    const p = placeBar({ left: 400, right: 600, top: 200, bottom: 300 }, bar, view);
    expect(p).toEqual({ left: 380, top: 308 });
  });
  it("flyttas in från högerkanten", () => {
    const p = placeBar({ left: 900, right: 1100, top: 200, bottom: 300 }, bar, view);
    expect(p.left + bar.w).toBeLessThanOrEqual(view.right - 8);
  });
  it("flyttas in från vänsterkanten", () => {
    const p = placeBar({ left: -100, right: 50, top: 200, bottom: 300 }, bar, view);
    expect(p.left).toBe(8);
  });
  it("hamnar ovanför när det inte finns plats under", () => {
    const p = placeBar({ left: 400, right: 600, top: 500, bottom: 680 }, bar, view);
    expect(p.top).toBe(500 - 52 - 8);
  });
  it("hamnar inne på skärmen när rutan fyller allt", () => {
    const p = placeBar({ left: 0, right: 1000, top: 0, bottom: 2000 }, bar, view);
    expect(p.top).toBeGreaterThanOrEqual(view.top);
    expect(p.top + bar.h).toBeLessThanOrEqual(view.bottom);
  });
});

describe("rutan runt det inringade", () => {
  const stroke = {
    type: "stroke",
    id: "a",
    bbox: { x: 10, y: 20, w: 30, h: 40 },
  } as unknown as El;
  it("använder de markerade dragen", () => {
    expect(selectionBounds([stroke], { ids: ["a"], areas: [[]] })).toEqual(stroke.type === "stroke" ? stroke.bbox : null);
  });
  it("använder inringningen när inget drag är markerat", () => {
    const b = selectionBounds([stroke], { ids: [], areas: [[[100, 100], [200, 100], [150, 180]]] });
    expect(b).toMatchObject({ x: 100, y: 100, w: 100, h: 80 });
  });
});

describe("lassot väljer skrift, och tryck väljer rutor och bilder (K-LASSO-04)", () => {
  const line = (id: string, y: number) =>
    ({ type: "stroke", id, points: [[100, y, 0.5], [140, y, 0.5], [180, y, 0.5]], bbox: { x: 100, y, w: 80, h: 1 } }) as unknown as El;
  const hint = { type: "hint", id: "h", box: { x: 90, y: 90, w: 200, h: 60 } } as unknown as El;
  const image = { type: "image", id: "i", box: { x: 80, y: 80, w: 300, h: 300 } } as unknown as El;
  const els = [image, hint, line("a", 100), line("b", 200)];
  const ring: [number, number][] = [[70, 70], [400, 70], [400, 160], [250, 170], [70, 160]];

  it("inringningen tar bara skriften, även ovanpå en ruta och en bild", () => {
    expect(strokesIn(els, ring)).toEqual(["a"]);
  });
  it("tryck tar rutan före bilden under den, och inget på en tom plats", () => {
    expect(objectAt(els, 150, 120)?.id).toBe("h");
    expect(objectAt(els, 150, 300)?.id).toBe("i");
    expect(objectAt(els, 600, 600)).toBeNull();
  });
  it("hela den ritade formen räknas, både för raden och när man drar", () => {
    const sel = { ids: ["a"], areas: [ring] };
    expect(selectionBounds(els, sel)).toMatchObject({ x: 70, y: 70, w: 330, h: 100 });
    expect(inSelection(sel, 380, 90)).toBe(true);
    expect(inSelection(sel, 380, 300)).toBe(false);
    expect(inSelection({ ids: [], areas: [ring] }, 380, 90)).toBe(false);
  });
});

describe("tryck på ett streck (K-LASSO-10)", () => {
  const stroke = (id: string, pts: [number, number][]): StrokeEl => {
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const [x, y] = [Math.min(...xs), Math.min(...ys)];
    return {
      id, type: "stroke", meta: { author: "student", createdAt: 0 }, points: pts.map(([a, b]) => [a, b, 0.5]),
      color: "#000", size: 2, pressure: false, bbox: { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y },
    };
  };
  // Ett koordinatsystem med en linje, och en bokstav i linjens ruta men inte på den.
  const xAxis = stroke("x", [[100, 300], [200, 300], [300, 300], [400, 300]]);
  const yAxis = stroke("y", [[250, 150], [250, 300], [250, 450]]);
  const slope = stroke("l", [[150, 400], [250, 300], [350, 200]]);
  const letter = stroke("t", [[340, 260], [345, 270], [350, 260]]);
  const els = [xAxis, yAxis, slope, letter];

  it("tar det närmaste strecket och inget längre bort än räckvidden", () => {
    expect(strokeAt(els, 330, 224, 10)?.id).toBe("l");
    expect(strokeAt(els, 345, 262, 10)?.id).toBe("t");
    expect(strokeAt(els, 120, 306, 10)?.id).toBe("x");
    expect(strokeAt(els, 120, 330, 10)).toBeNull();
    expect(strokeAt([stroke("p", [[50, 50]])], 55, 50, 10)?.id).toBe("p");
  });
  it("linjen runt ett snett streck tar inte med bokstaven bredvid", () => {
    const area = outlineOf(slope);
    expect(strokesIn(els, area)).toEqual(["l"]);
    expect(pointInPolygon(250, 300, area)).toBe(true);
    expect(pointInPolygon(345, 265, area)).toBe(false);
  });
  it("en böjd linje, en prick och ett streck som vänder får en hel form", () => {
    const curve = stroke("c", Array.from({ length: 40 }, (_, i) => [100 + i * 5, 300 - ((i - 20) ** 2) / 2]));
    expect(strokesIn([curve], outlineOf(curve))).toEqual(["c"]);
    for (const s of [stroke("p", [[50, 50]]), stroke("v", [[50, 50], [150, 50], [60, 50]])]) {
      expect(outlineOf(s).flat().every(Number.isFinite)).toBe(true);
    }
  });
  it("tas ett streck bort ur en inringning visas bara det som är kvar", () => {
    const ring: [number, number][] = [[80, 140], [420, 140], [420, 460], [80, 460]];
    const sel = { ids: ["x", "y", "l", "t"], areas: [ring], owners: [null] };
    const rest = without(els, sel, letter);
    expect(rest.ids).toEqual(["x", "y", "l"]);
    expect(rest.owners).toEqual(["x", "y", "l"]);
    for (const a of rest.areas) expect(strokesIn(els, a)).not.toContain("t");
    // Ett streck man tryckt på har en egen linje, och resten rörs inte.
    const two = { ids: ["x", "t"], areas: [outlineOf(xAxis), outlineOf(letter)], owners: ["x", "t"] };
    expect(without(els, two, letter)).toEqual({ ids: ["x"], areas: [two.areas[0]], owners: ["x"] });
  });
  it("det som hör ihop och står för sig får en gemensam ruta", () => {
    const word = [stroke("a", [[500, 600], [510, 620]]), stroke("b", [[520, 600], [530, 620]])];
    const page = [...els, ...word];
    const all = { ids: page.map((e) => e.id), areas: [[[0, 0], [794, 0], [794, 1123], [0, 1123]] as [number, number][]], owners: [null] };
    const rest = without(page, all, letter);
    expect(rest.owners).toEqual(["x", "y", "l", null]);
    expect(strokesIn(page, rest.areas[3])).toEqual(["a", "b"]);
  });
  it("kopian hamnar bredvid, och aldrig på originalet även när det fyller sidan (K-LASSO-11)", () => {
    expect(copyOffset({ x: 100, y: 100, w: 50, h: 50 })).toEqual([24, 24]);
    expect(copyOffset({ x: 740, y: 1090, w: 50, h: 30 })).toEqual([-24, -24]);
    expect(copyOffset({ x: 10, y: 100, w: 779, h: 50 })).toEqual([-12, 24]);
    expect(copyOffset({ x: 0, y: 0, w: 794, h: 1123 })).toEqual([12, 12]);
    // I sidans hörn vänder kopian. Nästa kopia ska inte landa på originalet.
    const first = stroke("a", [[740, 1090], [785, 1118]]);
    const [dx, dy] = placeCopy([first], [first]);
    const second = stroke("b", first.points.map(([x, y]) => [x + dx, y + dy]));
    const [dx2, dy2] = placeCopy([first, second], [second]);
    expect([dx + dx2, dy + dy2]).not.toEqual([0, 0]);
  });
  it("mitt i en vald ring räknas som valt, men inte bredvid eller i ett öppet streck (K-LASSO-10)", () => {
    const ring = stroke("o", Array.from({ length: 30 }, (_, i) => [300 + 80 * Math.cos(i / 4.7), 300 + 80 * Math.sin(i / 4.7)]));
    const bow = stroke("u", [[100, 100], [100, 200], [300, 200], [300, 100]]);
    const sel = { ids: ["o", "u"], areas: [] };
    expect(insideChosen([ring, bow], sel, 300, 300)).toBe(true);
    expect(insideChosen([ring, bow], sel, 230, 230)).toBe(false);
    expect(insideChosen([ring, bow], sel, 200, 150)).toBe(false);
    expect(insideChosen([ring, bow], { ids: [], areas: [] }, 300, 300)).toBe(false);
  });
});

describe("R vid det som stämmer (K-HINT-10)", () => {
  it("står till höger om målet, eller till vänster när det inte får plats", () => {
    expect(correctBox({ x: 100, y: 100, w: 50, h: 20 }).x).toBe(160);
    const left = correctBox({ x: 700, y: 100, w: 90, h: 20 });
    expect(left.x + left.w).toBe(690);
    expect(markupPath("correct", { x: 0, y: 0, w: 1, h: 1 }, { x: 100, y: 100, w: 50, h: 20 }, "s")).toMatch(/^M.* M/);
  });
  it("stannar på sidan och väljer en plats utan skrift", () => {
    for (const t of [{ x: 200, y: 1100, w: 80, h: 20 }, { x: 0, y: 0, w: 794, h: 1123 }, { x: 0, y: 500, w: 794, h: 20 }]) {
      const b = correctBox(t);
      expect(b.x >= 0 && b.y >= 0 && b.x + b.w <= 794 && b.y + b.h <= 1123).toBe(true);
    }
    const word = (x: number, y: number): StrokeEl => ({
      id: `${x}`, type: "stroke", meta: { author: "student", createdAt: 0 }, points: [[x, y, 0.5], [x + 40, y + 10, 0.5]],
      color: "#000", size: 2, pressure: false, bbox: { x, y, w: 40, h: 10 },
    });
    const t = { x: 300, y: 300, w: 60, h: 20 };
    expect(correctSide(t, [], [])).toBe("right");
    expect(correctSide(t, [word(375, 305)], [])).toBe("left");
    expect(correctSide(t, [word(375, 305), word(250, 305)], [])).toBe("above");
    expect(correctSide(t, [word(375, 305)], [correctBox(t, "left")])).toBe("above");
  });
  it("handledaren svarar rakt när eleven undrar om något stämmer", () => {
    expect(askInstruction(true, "Är det rätt?")).toContain("säg tydligt om det gör det");
  });
});

describe("en plats i stället för en inringning (K-HAND-02)", () => {
  it("raden ligger vid platsen, och området runt den stannar på sidan", () => {
    const sel = { ids: [], areas: [areaAround([780, 10])], point: [780, 10] as [number, number] };
    expect(selectionBounds([], sel)).toMatchObject({ x: 780, w: 1 });
    for (const [x, y] of sel.areas[0]) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(794);
      expect(y).toBeGreaterThanOrEqual(0);
    }
  });
});

describe("det valda går inte att dra helt utanför sidan (K-LASSO-12)", () => {
  it("en bit är alltid kvar, och det går alltid att dra tillbaka", () => {
    const box = { x: 100, y: 100, w: 50, h: 40 };
    expect(keepOnPage(box, 30, -20)).toEqual([30, -20]);
    expect(keepOnPage(box, -900, 0)).toEqual([-126, 0]);
    expect(keepOnPage(box, 900, 2000)).toEqual([794 - 24 - 100, 1123 - 24 - 100]);
    // Ett äldre block där något redan ligger utanför.
    expect(keepOnPage({ ...box, x: 900 }, 50, 0)).toEqual([0, 0]);
    expect(keepOnPage({ ...box, x: 900 }, -300, 0)).toEqual([-300, 0]);
  });
});

describe("zoom", () => {
  it("dubbeltryck och dra: nedåt zoomar in, uppåt ut, inom 100–400 %", () => {
    expect(dragZoom(1, 200)).toBeCloseTo(2);
    expect(dragZoom(2, -200)).toBeCloseTo(1);
    expect(dragZoom(1, -500)).toBe(1);
    expect(dragZoom(1, 5000)).toBe(4);
  });
  it("anpassa: en liten ruta fyller skärmen, en stor ger 100 %", () => {
    // Sidan är 794 px bred på skärmen vid 100 %.
    expect(fitZoom({ x: 0, y: 0, w: 397, h: 100 }, { w: 794, h: 700 }, 794)).toBeCloseTo(1.7);
    expect(fitZoom({ x: 0, y: 0, w: 794, h: 1123 }, { w: 794, h: 700 }, 794)).toBe(1);
    expect(fitZoom({ x: 0, y: 0, w: 10, h: 10 }, { w: 794, h: 700 }, 794)).toBe(4);
  });
});

describe("fråga om det inringade", () => {
  it("tar med elevens fråga, men inte när den är tom", () => {
    expect(askInstruction(true, "Varför blir det minus?")).toContain('"""Varför blir det minus?"""');
    expect(askInstruction(true, "  ")).not.toContain("Elevens fråga");
    expect(askInstruction(false)).toBe("Titta på sidan och skriv din anteckning.");
  });
});

describe("lassots form rättas till när den nästan är en rektangel eller ellips (K-LASSO-07)", () => {
  type P = [number, number];
  /** Skakig linje: punkterna flyttas lite fram och tillbaka. */
  const shaky = (pts: P[], by: number): P[] => pts.map(([x, y], i) => [x + by * Math.sin(i * 1.7), y + by * Math.cos(i * 2.3)]);
  const line = (corners: P[]): P[] =>
    corners.flatMap(([x, y], i) => {
      const [a, b] = corners[(i + 1) % corners.length];
      return Array.from({ length: 12 }, (_, k): P => [x + ((a - x) * k) / 12, y + ((b - y) * k) / 12]);
    });
  const round = (w: number, h: number): P[] =>
    Array.from({ length: 40 }, (_, i): P => [300 + w * Math.cos(i / 6.4), 300 + h * Math.sin(i / 6.4)]);
  const isBox = (a: P[]) => a.length === 4 && a[0][1] === a[1][1] && a[1][0] === a[2][0];

  it("den vågiga formen runt en uträkning blir en rak rektangel", () => {
    const drawn: P[] = [[36, 33], [62, 43], [150, 32], [250, 22], [366, 18], [361, 60], [365, 110], [378, 180], [392, 235], [411, 256], [390, 255], [300, 235], [220, 229], [130, 236], [70, 245], [36, 246]];
    expect(isBox(tidyArea(drawn))).toBe(true);
  });
  it("en skakig rektangel blir rak, även med få punkter på sidorna", () => {
    expect(isBox(tidyArea(shaky(line([[100, 100], [400, 104], [396, 250], [102, 246]]), 5)))).toBe(true);
    expect(isBox(tidyArea([[100, 100], [400, 104], [396, 250], [102, 246]]))).toBe(true);
  });
  it("en ring och en ellips blir jämna", () => {
    for (const [w, h] of [[80, 80], [200, 70]]) {
      const t = tidyArea(shaky(round(w, h), 4));
      expect(t).toHaveLength(48);
      expect(Math.max(...t.map((p) => p[0])) - 300).toBeGreaterThan(w - 6);
    }
  });
  it("en triangel, ett L och en linje är kvar som de ritades", () => {
    const shapes = [line([[100, 300], [250, 100], [400, 300]]), line([[100, 100], [180, 100], [180, 300], [400, 300], [400, 380], [100, 380]]), [[1, 1], [50, 1], [90, 1]] as P[]];
    for (const s of shapes) expect(tidyArea(s)).toBe(s);
  });
  it("en sned rektangel och en form som korsar sig själv är kvar som de ritades", () => {
    const turned = line([[100, 200], [360, 350], [310, 437], [50, 287]]);
    const eight = Array.from({ length: 60 }, (_, i): P => {
      const v = (i / 60) * 2 * Math.PI;
      return [300 + 150 * Math.sin(v), 300 + 80 * Math.sin(2 * v)];
    });
    for (const s of [turned, eight]) expect(tidyArea(s)).toBe(s);
  });
});

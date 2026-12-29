import { describe, expect, it } from "vitest";
import { boxesOverlap, clusterBoxes, pointInPolygon, strokeHit, strokeInLasso } from "./geometry";
import { dirName } from "./folder";
import { placeHint } from "./hints/placement";
import { wrapText } from "./hints/wrap";
import { markupPath } from "./hints/markup";
import { buildContext } from "./tutor/context";
import { imageTokens, MAX_EDGE, MAX_TOKENS, resizedSize, snapshotSize } from "./tutor/imageSize";
import { layoutNotes } from "./tutor/layout";
import { PAGE_H, PAGE_W, type Box, type Page, type StrokeEl } from "./types";

const measure = (s: string) => s.length * 10; // 10 px per tecken i testerna

function stroke(id: string, box: Box, createdAt = 1): StrokeEl {
  return {
    id,
    type: "stroke",
    meta: { author: "student", createdAt },
    points: [
      [box.x, box.y, 0.5],
      [box.x + box.w, box.y + box.h, 0.5],
    ],
    color: "#000",
    size: 4,
    pressure: false,
    bbox: box,
  };
}

describe("bildstorlek till Claude (K-AI-02)", () => {
  it("matchar dokumentationens exempel för standardnivån", () => {
    expect(resizedSize(1920, 1080, 1568, 1568)).toEqual([1456, 819]);
    expect(resizedSize(1075, 1520, 1568, 1568)).toEqual([924, 1307]);
  });

  it("A4-ögonblicksbilden ryms utan att API:et skalar om", () => {
    const { w, h, scale } = snapshotSize(PAGE_W, PAGE_H);
    expect(scale).toBeGreaterThan(1.9); // tillräckligt skarpt för handstil
    expect(Math.ceil(w / 28) * 28).toBeLessThanOrEqual(MAX_EDGE);
    expect(Math.ceil(h / 28) * 28).toBeLessThanOrEqual(MAX_EDGE);
    expect(imageTokens(w, h)).toBeLessThanOrEqual(MAX_TOKENS);
    expect(resizedSize(w, h)).toEqual([w, h]);
  });
});

describe("radbrytning", () => {
  it("bryter vid maxbredd och behåller egna radbrytningar", () => {
    expect(wrapText("aaa bbb ccc", 70, measure)).toEqual(["aaa bbb", "ccc"]);
    expect(wrapText("rad ett\nrad två", 500, measure)).toEqual(["rad ett", "rad två"]);
  });
  it("ett för långt ord hamnar ensamt på en rad", () => {
    expect(wrapText("x supercalifragilistic y", 50, measure)).toEqual(["x", "supercalifragilistic", "y"]);
  });
});

describe("placering av tips (K-HINT-03)", () => {
  const page = { w: PAGE_W, h: PAGE_H };

  it("hamnar höger om målet när det är ledigt", () => {
    const target = { x: 100, y: 100, w: 120, h: 40 };
    const b = placeHint({ w: 200, h: 60 }, target, [], page);
    expect(b.x).toBeGreaterThanOrEqual(target.x + target.w);
    expect(boxesOverlap(b, target)).toBe(false);
  });

  it("överlappar aldrig hinder när det finns plats", () => {
    const target = { x: 100, y: 100, w: 120, h: 40 };
    const obstacles = [
      { x: 230, y: 40, w: 540, h: 200 }, // höger upptaget
      { x: 0, y: 150, w: 794, h: 60 }, // under upptaget
    ];
    const b = placeHint({ w: 200, h: 60 }, target, obstacles, page);
    for (const o of [target, ...obstacles]) expect(boxesOverlap(b, o)).toBe(false);
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.y).toBeGreaterThanOrEqual(0);
    expect(b.x + b.w).toBeLessThanOrEqual(PAGE_W);
    expect(b.y + b.h).toBeLessThanOrEqual(PAGE_H);
  });

  it("stannar inom sidan även när målet ligger i kanten", () => {
    const b = placeHint({ w: 250, h: 80 }, { x: 700, y: 1080, w: 80, h: 30 }, [], page);
    expect(b.x + b.w).toBeLessThanOrEqual(PAGE_W);
    expect(b.y + b.h).toBeLessThanOrEqual(PAGE_H);
  });
});

describe("geometri", () => {
  it("suddet träffar ett drag nära linjen men inte långt bort", () => {
    const pts: [number, number, number][] = [
      [0, 0, 0.5],
      [100, 0, 0.5],
    ];
    expect(strokeHit(pts, 50, 5, 8)).toBe(true);
    expect(strokeHit(pts, 50, 30, 8)).toBe(false);
  });
  it("närliggande drag slås ihop till en region", () => {
    const groups = clusterBoxes(
      [
        { box: { x: 0, y: 0, w: 10, h: 10 } },
        { box: { x: 15, y: 0, w: 10, h: 10 } },
        { box: { x: 300, y: 300, w: 10, h: 10 } },
      ],
      8,
    );
    expect(groups).toHaveLength(2);
    expect(groups[0].box).toEqual({ x: 0, y: 0, w: 25, h: 10 });
  });
});

describe("kontext till AI:n (K-ATTR-02)", () => {
  const page: Page = {
    id: "p",
    elements: [
      stroke("s1", { x: 100, y: 100, w: 50, h: 20 }, 10),
      stroke("s2", { x: 100, y: 400, w: 50, h: 20 }, 100),
      {
        id: "i1",
        type: "image",
        meta: { author: "task", createdAt: 1 },
        src: "data:image/jpeg;base64,AAAA",
        naturalW: 100,
        naturalH: 50,
        box: { x: 40, y: 20, w: 200, h: 60 },
      },
      {
        id: "h1",
        type: "hint",
        meta: { author: "ai", hintGroupId: "g", round: 1, createdAt: 50 },
        text: "Hur får du y ensamt?",
        lines: ["Hur får du y ensamt?"],
        box: { x: 300, y: 100, w: 200, h: 30 },
        target: { x: 100, y: 100, w: 50, h: 20 },
        markup: "circle",
        dimmed: false,
      },
    ],
  };

  it("håller isär elevens skrift, uppgifter och AI:ns egna anteckningar", () => {
    const ctx = buildContext(page, 2, { w: 1588, h: 2246 }, 50);
    expect(ctx.student_regions).toHaveLength(2);
    expect(ctx.task_images).toEqual([{ id: "i1", bbox: { x: 80, y: 40, w: 400, h: 120 } }]);
    expect(ctx.ai_notes).toHaveLength(1);
    expect(ctx.ai_notes[0].text).toBe("Hur får du y ensamt?");
    // AI-texten får aldrig dyka upp som elevskrift
    expect(JSON.stringify(ctx.student_regions)).not.toContain("ensamt");
  });

  it("markerar drag gjorda efter förra frågan som nya", () => {
    const ctx = buildContext(page, 2, { w: 1588, h: 2246 }, 50);
    expect(ctx.student_regions.map((r) => r.new)).toEqual([false, true]);
  });
});

describe("handledarens svar blir låsta AI-element (K-HINT-01, K-HINT-05)", () => {
  const page: Page = { id: "p", elements: [stroke("s1", { x: 100, y: 100, w: 200, h: 40 })] };
  let n = 0;
  const makeId = () => `id${n++}`;

  it("R:et hamnar inte på en uppgiftsbild bredvid (K-HINT-10)", () => {
    const image = (x: number) => ({ id: "b", type: "image" as const, meta: { author: "task" as const, createdAt: 1 }, src: "", naturalW: 200, naturalH: 120, box: { x, y: 60, w: 200, h: 120 } });
    const side = (elements: Page["elements"]) =>
      layoutNotes([{ text: "Det stämmer", target: { x: 100, y: 100, w: 200, h: 40 }, markup: "correct" }], { id: "p", elements }, 1, 1, measure, makeId)[0].markSide;
    expect(side(page.elements)).toBe("right");
    expect(side([...page.elements, image(305)])).toBe("left");
    // Hela uppgiften på bilden: då finns ingen ledig sida.
    expect(side([{ ...image(20), box: { x: 20, y: 20, w: 500, h: 300 } }])).toBe("right");
  });

  it("skalar om, taggar och grupperar", () => {
    const hints = layoutNotes(
      [
        { text: "Hur kan du få y ensamt?", target: { x: 200, y: 200, w: 400, h: 80 }, markup: "circle" },
        { text: "Vilka x kan du testa?", target: { x: 200, y: 200, w: 400, h: 80 }, markup: "none" },
        { text: "en tredje som ska bort", target: { x: 0, y: 0, w: 10, h: 10 }, markup: "none" },
      ],
      page,
      2,
      3,
      measure,
      makeId,
    );
    expect(hints).toHaveLength(2); // högst två anteckningar
    for (const h of hints) {
      expect(h.meta.author).toBe("ai");
      expect(h.meta.round).toBe(3);
      expect(h.meta.hintGroupId).toBe(hints[0].meta.hintGroupId);
      expect(boxesOverlap(h.box, { x: 100, y: 100, w: 200, h: 40 })).toBe(false);
    }
    expect(hints[0].target).toEqual({ x: 100, y: 100, w: 200, h: 40 });
    expect(boxesOverlap(hints[0].box, hints[1].box)).toBe(false);
  });

  it("ritar en sluten ring runt målet", () => {
    const d = markupPath("circle", { x: 0, y: 0, w: 10, h: 10 }, { x: 100, y: 100, w: 50, h: 20 }, "seed");
    expect(d).toMatch(/^M/);
    expect(markupPath("none", { x: 0, y: 0, w: 1, h: 1 }, { x: 0, y: 0, w: 1, h: 1 }, "s")).toBeNull();
  });
});

import { fileName, slug, yymmdd } from "./google/fileName";

describe("filnamn för sparade block (K-SAVE-01)", () => {
  it("följer ämne_ÅÅMMDD_namn", () => {
    expect(yymmdd(new Date(2026, 11, 14))).toBe("261214");
    expect(fileName("matte", "261214", "uppgift")).toBe("matte_261214_uppgift");
  });
  it("gör namnet säkert men behåller åäö", () => {
    expect(slug("  Prov på Fredag ")).toBe("prov-på-fredag");
    expect(fileName("Fysik", "261214", "kap_3/övn")).toBe("fysik_261214_kap-3-övn");
    expect(fileName("matte", "261214", "")).toBe("matte_261214_uppgift");
  });
});

describe("AI-skriven text i elevens handstil", () => {
  it("räknas aldrig som elevens arbete", () => {
    const mk = (id: string, y: number, author: "student" | "ai") => ({
      id, type: "stroke" as const, meta: { author, createdAt: 1 }, points: [[10, y, 0.5], [50, y, 0.5]] as [number, number, number][],
      color: "#000", size: 2, pressure: false, bbox: { x: 9, y: y - 1, w: 42, h: 2 },
    });
    const ctx = buildContext({ id: "p", elements: [mk("a", 100, "student"), mk("b", 400, "ai")] }, 1, { w: 794, h: 1123 }, 0);
    expect(ctx.student_regions).toHaveLength(1);
    expect(ctx.student_regions[0].bbox.y).toBe(99);
    expect(ctx.ai_written).toEqual([{ bbox: { x: 9, y: 399, w: 42, h: 2 } }]);
  });
});

describe("lasso", () => {
  const square: [number, number][] = [[0, 0], [100, 0], [100, 100], [0, 100]];
  it("punkt i polygon", () => {
    expect(pointInPolygon(50, 50, square)).toBe(true);
    expect(pointInPolygon(150, 50, square)).toBe(false);
  });
  it("drag räknas som inringat om minst hälften är innanför", () => {
    expect(strokeInLasso([[10, 10, 0.5], [90, 90, 0.5]], square)).toBe(true);
    expect(strokeInLasso([[150, 10, 0.5], [190, 90, 0.5], [50, 50, 0.5]], square)).toBe(false);
  });
  it("sammanhanget får focus och in_focus bara med lasso", () => {
    const page: Page = {
      id: "p",
      elements: [stroke("a", { x: 10, y: 10, w: 50, h: 20 }), stroke("b", { x: 10, y: 400, w: 50, h: 20 })],
    };
    const plain = buildContext(page, 2, { w: 1588, h: 2246 }, 0);
    expect(plain.focus).toBeUndefined();
    expect(plain.student_regions[0].in_focus).toBeUndefined();
    const lasso: [number, number][] = [[0, 380], [100, 380], [100, 440], [0, 440]];
    const ctx = buildContext(page, 2, { w: 1588, h: 2246 }, 0, { areas: [lasso], ids: ["b"] });
    expect(ctx.student_regions.map((r) => r.in_focus)).toEqual([false, true]);
    expect(ctx.focus!.bbox).toEqual({ x: 0, y: 760, w: 200, h: 120 });
  });
});

describe("mappnamn", () => {
  it("tar bort tecken som inte får finnas i filnamn men behåller åäö", () => {
    expect(dirName("matte_261215_bråk")).toBe("matte_261215_bråk");
    expect(dirName('a/b:c*?"<>|')).toBe("a-b-c------");
    expect(dirName("  ..dold  ")).toBe("dold");
    expect(dirName("")).toBe("block");
  });
});

describe("linjal", async () => {
  const { edgeStroke, snapAngle, shownAngle, snapsToEdge, toLocal, toPageXY } = await import("./ruler");
  const r = { cx: 400, cy: 500, angle: 30 };

  it("räknar fram och tillbaka mellan sidans och linjalens koordinater", () => {
    const [x, y] = toPageXY(r, 120, -7);
    const [lx, ly] = toLocal(r, x, y);
    expect(lx).toBeCloseTo(120);
    expect(ly).toBeCloseTo(-7);
  });

  it("fastnar vid 0/45/90° bara när vinkeln är nära", () => {
    expect(snapAngle(88)).toBe(90);
    expect(snapAngle(-1)).toBe(0);
    expect(snapAngle(46.5)).toBe(45);
    expect(snapAngle(30)).toBe(30);
    expect(shownAngle(200)).toBe(20);
  });

  it("ett drag längs kanten blir helt rakt", () => {
    const pts = edgeStroke({ cx: 400, cy: 500, angle: 0 }, -100, 100, -2);
    expect(pts[0][0]).toBeCloseTo(300);
    expect(pts.at(-1)![0]).toBeCloseTo(500);
    expect(pts.every((p) => Math.abs(p[1] - 498) < 1e-9)).toBe(true);
  });

  it("drag nära kanten låses, längre bort inte", () => {
    expect(snapsToEdge(-10, false)).toBe(true);
    expect(snapsToEdge(-40, false)).toBe(false);
    expect(snapsToEdge(8, true)).toBe(true);
    expect(snapsToEdge(8, false)).toBe(false);
  });
});

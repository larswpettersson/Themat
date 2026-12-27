import { boundsOf, pointInPolygon, strokeInLasso, unionBox } from "./geometry";
import { bubbleBox } from "./hints/bubble";
import type { Selection } from "./store";
import { PAGE_H, PAGE_W, type Area, type Box, type El, type HintEl, type ImageEl } from "./types";

type Sel = Pick<Selection, "ids" | "areas" | "point">;

/** Höjden på markören där text ska infogas, ungefär en rad. */
export const CARET_H = 30;

export const boxOf = (e: El): Box => (e.type === "stroke" ? e.bbox : e.box);

/** Det som syns av elementet: hela bubblan för en förklaringsruta. */
export const frameOf = (e: El): Box => (e.type === "hint" ? bubbleBox(e.box) : boxOf(e));

/** Rutan runt allt som är markerat: både den ritade formen och det som sticker ut utanför den. */
export function selectionBounds(elements: El[], sel: Sel): Box | null {
  if (sel.point) return { x: sel.point[0], y: sel.point[1] - CARET_H / 2, w: 1, h: CARET_H };
  const set = new Set(sel.ids);
  const boxes = [
    ...sel.areas.filter((a) => a.length > 2).map((a) => boundsOf(a.map(([x, y]) => [x, y, 0.5]))),
    ...elements.filter((e) => set.has(e.id)).map(frameOf),
  ];
  return boxes.length ? boxes.reduce(unionBox) : null;
}

/**
 * Var raden under markeringen ska ligga (skärmkoordinater): under rutan och
 * centrerad, men alltid inne i det synliga området. Får den inte plats under
 * hamnar den ovanför.
 */
export function placeBar(
  box: { left: number; top: number; right: number; bottom: number },
  bar: { w: number; h: number },
  view: { left: number; top: number; right: number; bottom: number },
  gap = 8,
): { left: number; top: number } {
  const maxLeft = Math.max(view.left + gap, view.right - bar.w - gap);
  const left = Math.min(maxLeft, Math.max(view.left + gap, (box.left + box.right) / 2 - bar.w / 2));
  let top = box.bottom + gap;
  if (top + bar.h > view.bottom - gap) {
    const above = box.top - bar.h - gap;
    top = above >= view.top + gap ? above : view.bottom - bar.h - gap;
  }
  top = Math.max(view.top + gap, top);
  return { left, top };
}

/** En ruta som sluten linje. */
export const boxArea = (b: Box, pad = 8): Area => [
  [b.x - pad, b.y - pad],
  [b.x + b.w + pad, b.y - pad],
  [b.x + b.w + pad, b.y + b.h + pad],
  [b.x - pad, b.y + b.h + pad],
];

/** Det handledaren får se runt en plats man tryckt på: raderna ovanför och platsen för texten. */
export function areaAround([x, y]: [number, number]): Area {
  const l = Math.max(0, x - 60);
  const t = Math.max(0, y - 120);
  return boxArea({ x: l, y: t, w: Math.min(PAGE_W, x + 340) - l, h: Math.min(PAGE_H, y + 60) - t }, 0);
}

/** Skriften i området: drag med minst hälften innanför. Bilder och förklaringsrutor väljs med ett tryck. */
export const strokesIn = (elements: El[], area: Area): string[] =>
  elements.flatMap((e) => (e.type === "stroke" && strokeInLasso(e.points, area) ? [e.id] : []));

/** Ligger punkten i det valda området? */
export const inSelection = (sel: Sel | null, x: number, y: number): boolean =>
  !!sel?.ids.length && sel.areas.some((a) => pointInPolygon(x, y, a));

/** Förklaringsrutan eller bilden vid punkten. Rutorna ligger överst. */
export function objectAt(elements: El[], x: number, y: number): HintEl | ImageEl | null {
  const hit = (b: Box) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
  return (
    elements.findLast((e): e is HintEl => e.type === "hint" && hit(bubbleBox(e.box))) ??
    elements.findLast((e): e is ImageEl => e.type === "image" && hit(e.box)) ??
    null
  );
}

/** Så stor del av ytan ska stämma för att den ritade formen ska rättas till. */
const TIDY = 0.85;

const median = (ns: number[]) => ns.sort((a, b) => a - b)[ns.length >> 1];

/** Punkter längs den slutna linjen med lika långt emellan. En snabb penna ger annars få punkter på raka sidor. */
function alongEdge(area: Area, n = 240): Area {
  const len = area.map(([x, y], i) => {
    const [a, b] = area[(i + 1) % area.length];
    return Math.hypot(a - x, b - y);
  });
  const gap = len.reduce((a, b) => a + b, 0) / n;
  if (!gap) return [];
  const out: Area = [];
  let at = 0;
  area.forEach(([x, y], i) => {
    const [a, b] = area[(i + 1) % area.length];
    for (; at < len[i]; at += gap) out.push([x + ((a - x) * at) / len[i], y + ((b - y) * at) / len[i]]);
    at -= len[i];
  });
  return out;
}

/** Hur väl två former täcker varandra: 1 = samma yta. */
function overlap(a: Area, b: Area): number {
  const box = boundsOf([...a, ...b].map(([x, y]) => [x, y, 0.5]));
  const N = 48;
  let both = 0;
  let any = 0;
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) {
      const x = box.x + ((i + 0.5) * box.w) / N;
      const y = box.y + ((j + 0.5) * box.h) / N;
      const inA = pointInPolygon(x, y, a);
      const inB = pointInPolygon(x, y, b);
      if (inA && inB) both++;
      if (inA || inB) any++;
    }
  return any ? both / any : 0;
}

/** Nästan en rektangel blir en rektangel, nästan en ring eller ellips blir en ellips. Annars är formen kvar. */
export function tidyArea(area: Area): Area {
  if (area.length < 3) return area;
  const edge = alongEdge(area);
  if (!edge.length) return area;
  const b = boundsOf(edge.map(([x, y]) => [x, y, 0.5]));
  const [cx, cy] = [b.x + b.w / 2, b.y + b.h / 2];
  // Varje sida ligger där linjen närmast den sidan ligger för det mesta.
  const side: Record<"l" | "r" | "t" | "b", number[]> = { l: [], r: [], t: [], b: [] };
  for (const [x, y] of edge) {
    const [u, v] = [(x - cx) / (b.w || 1), (y - cy) / (b.h || 1)];
    if (Math.abs(u) > Math.abs(v)) side[u < 0 ? "l" : "r"].push(x);
    else side[v < 0 ? "t" : "b"].push(y);
  }
  const shapes: Area[] = [
    Array.from({ length: 48 }, (_, i) => {
      const a = (i / 48) * 2 * Math.PI;
      return [cx + (b.w / 2) * Math.cos(a), cy + (b.h / 2) * Math.sin(a)];
    }),
  ];
  if (Object.values(side).every((s) => s.length)) {
    const [l, r, t, d] = [median(side.l), median(side.r), median(side.t), median(side.b)];
    shapes.push(boxArea({ x: l, y: t, w: r - l, h: d - t }, 0));
  }
  const [best] = shapes.map((shape) => ({ shape, fit: overlap(area, shape) })).sort((p, q) => q.fit - p.fit);
  return best.fit >= TIDY ? best.shape : area;
}

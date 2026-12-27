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

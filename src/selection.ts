import { boundsOf, pointInPolygon, strokeInLasso, unionBox } from "./geometry";
import type { Selection } from "./store";
import type { Area, Box, El } from "./types";

type Sel = Pick<Selection, "ids" | "areas">;

export const boxOf = (e: El): Box => (e.type === "stroke" ? e.bbox : e.box);

/** Rutan runt allt som är markerat. */
export function selectionBounds(elements: El[], sel: Sel): Box | null {
  const boxes = selectionBoxes(elements, sel);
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

/** Ligger elementet i området? Drag: minst hälften. Bilder och tips: mitten. */
export function inArea(e: El, area: Area): boolean {
  if (e.type === "stroke") return strokeInLasso(e.points, area);
  return pointInPolygon(e.box.x + e.box.w / 2, e.box.y + e.box.h / 2, area);
}

/** Rutorna runt det markerade: en för varje inringat område. */
export function selectionBoxes(elements: El[], sel: Sel): Box[] {
  const set = new Set(sel.ids);
  const picked = elements.filter((e) => set.has(e.id));
  const only = sel.areas.length === 1;
  return sel.areas.flatMap((area) => {
    const boxes = picked.filter((e) => only || inArea(e, area)).map(boxOf);
    if (boxes.length) return [boxes.reduce(unionBox)];
    return area.length < 3 ? [] : [boundsOf(area.map(([x, y]) => [x, y, 0.5]))];
  });
}

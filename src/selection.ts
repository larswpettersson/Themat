import { boundsOf, unionBox } from "./geometry";
import type { Selection } from "./store";
import type { Box, El } from "./types";

/** Rutan runt det inringade: de markerade elementen, annars själva inringningen. */
export function selectionBounds(elements: El[], sel: Pick<Selection, "ids" | "points">): Box | null {
  const set = new Set(sel.ids);
  let box: Box | null = null;
  for (const e of elements) {
    if (!set.has(e.id)) continue;
    const b = e.type === "stroke" ? e.bbox : e.box;
    box = box ? unionBox(box, b) : b;
  }
  if (box) return box;
  if (sel.points.length < 3) return null;
  return boundsOf(sel.points.map(([x, y]) => [x, y, 0.5]));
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

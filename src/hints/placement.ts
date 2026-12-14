import { boxesOverlap, clampBox, overlapArea } from "../geometry";
import type { Box } from "../types";

export interface PlacementOptions {
  /** Avstånd mellan anteckning och målet. */
  gap?: number;
  /** Marginal mot sidans kant. */
  edge?: number;
  /** Minsta luft mellan anteckningen och andra element. */
  clearance?: number;
}

/**
 * Hittar en plats för en anteckning av storleken `size` nära `target` som inte
 * överlappar något i `obstacles` (elevens skrift, uppgiftsbilder, tidigare tips).
 *
 * Ordning: först höger om målet (som en lärare i marginalen), sedan vänster,
 * under och över. Går inget av det letar vi i ett rutnät efter den lediga plats
 * som ligger närmast målet. Är sidan helt full väljs platsen med minst överlapp.
 */
export function placeHint(
  size: { w: number; h: number },
  target: Box,
  obstacles: Box[],
  page: { w: number; h: number },
  opts: PlacementOptions = {},
): Box {
  const gap = opts.gap ?? 14;
  const edge = opts.edge ?? 16;
  const clearance = opts.clearance ?? 6;
  const { w, h } = size;
  const bounds: Box = { x: edge, y: edge, w: page.w - 2 * edge, h: page.h - 2 * edge };
  const all = [target, ...obstacles];
  const isFree = (b: Box) => all.every((o) => !boxesOverlap(b, o, clearance));

  const cy = target.y + target.h / 2 - h / 2;
  const candidates: Box[] = [
    { x: target.x + target.w + gap, y: cy, w, h },
    { x: target.x + target.w + gap, y: target.y, w, h },
    { x: target.x - gap - w, y: cy, w, h },
    { x: target.x, y: target.y + target.h + gap, w, h },
    { x: target.x, y: target.y - gap - h, w, h },
  ].map((b) => clampBox(b, bounds));

  for (const c of candidates) if (isFree(c)) return c;

  // Rutnätssökning: närmast målets mitt vinner.
  const tx = target.x + target.w / 2;
  const ty = target.y + target.h / 2;
  const step = 12;
  let best: Box | null = null;
  let bestDist = Infinity;
  for (let y = bounds.y; y + h <= bounds.y + bounds.h; y += step) {
    for (let x = bounds.x; x + w <= bounds.x + bounds.w; x += step) {
      const b = { x, y, w, h };
      const d = Math.hypot(x + w / 2 - tx, y + h / 2 - ty);
      if (d < bestDist && isFree(b)) {
        best = b;
        bestDist = d;
      }
    }
  }
  if (best) return best;

  // Sidan är full: minsta totala överlapp.
  let fallback = candidates[0];
  let least = Infinity;
  for (const c of candidates) {
    const area = all.reduce((sum, o) => sum + overlapArea(c, o), 0);
    if (area < least) {
      least = area;
      fallback = c;
    }
  }
  return fallback;
}

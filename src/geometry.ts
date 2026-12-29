import type { Box, Pt } from "./types";

export function boxesOverlap(a: Box, b: Box, pad = 0): boolean {
  return (
    a.x < b.x + b.w + pad &&
    b.x < a.x + a.w + pad &&
    a.y < b.y + b.h + pad &&
    b.y < a.y + a.h + pad
  );
}

export function overlapArea(a: Box, b: Box): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

export function unionBox(a: Box, b: Box): Box {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return {
    x,
    y,
    w: Math.max(a.x + a.w, b.x + b.w) - x,
    h: Math.max(a.y + a.h, b.y + b.h) - y,
  };
}

/** Omslutande ruta för punkter, utökad med `pad` (t.ex. halva penselbredden). */
export function boundsOf(points: Pt[], pad = 0): Box {
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const [x, y] of points) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return { x: minX - pad, y: minY - pad, w: maxX - minX + 2 * pad, h: maxY - minY + 2 * pad };
}

export function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Avståndet från en punkt till strecket. */
export function distToStroke(points: Pt[], x: number, y: number): number {
  if (points.length === 1) return Math.hypot(points[0][0] - x, points[0][1] - y);
  let best = Infinity;
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1];
    const [bx, by] = points[i];
    best = Math.min(best, distToSegment(x, y, ax, ay, bx, by));
  }
  return best;
}

/** Träffar suddet (cirkel med radie r) ett penndrag? */
export function strokeHit(points: Pt[], x: number, y: number, r: number): boolean {
  if (points.length === 1) return Math.hypot(points[0][0] - x, points[0][1] - y) <= r;
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1];
    const [bx, by] = points[i];
    if (distToSegment(x, y, ax, ay, bx, by) <= r) return true;
  }
  return false;
}

/**
 * Slår ihop rutor som ligger närmare varandra än `gap` till sammanhängande regioner
 * (ungefär "ord" eller "rader" av handskrift). Gör JSON:en till AI:n kort och begriplig.
 */
export function clusterBoxes<T extends { box: Box }>(items: T[], gap: number): { box: Box; items: T[] }[] {
  const parent = items.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      if (boxesOverlap(items[i].box, items[j].box, gap)) parent[find(i)] = find(j);
    }
  }
  const groups = new Map<number, { box: Box; items: T[] }>();
  items.forEach((item, i) => {
    const root = find(i);
    const g = groups.get(root);
    if (g) {
      g.box = unionBox(g.box, item.box);
      g.items.push(item);
    } else {
      groups.set(root, { box: { ...item.box }, items: [item] });
    }
  });
  // Läsordning: uppifrån och ned, sedan vänster till höger.
  return [...groups.values()].sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x);
}

export function clampBox(b: Box, bounds: Box): Box {
  const x = Math.max(bounds.x, Math.min(b.x, bounds.x + bounds.w - b.w));
  const y = Math.max(bounds.y, Math.min(b.y, bounds.y + bounds.h - b.h));
  return { x, y, w: Math.min(b.w, bounds.w), h: Math.min(b.h, bounds.h) };
}

/** Är punkten inuti polygonen? (jämn-udda-regeln) */
export function pointInPolygon(x: number, y: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Ligger ett drag i lasson? Ja om minst hälften av punkterna är innanför. */
export function strokeInLasso(points: Pt[], poly: [number, number][]): boolean {
  if (poly.length < 3 || points.length === 0) return false;
  const step = Math.max(1, Math.floor(points.length / 20));
  let inside = 0;
  let total = 0;
  for (let i = 0; i < points.length; i += step) {
    total++;
    if (pointInPolygon(points[i][0], points[i][1], poly)) inside++;
  }
  return inside * 2 >= total;
}

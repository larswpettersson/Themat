// Linjalen: geometri utan DOM, så att den kan testas.
//
// Linjalen beskrivs av en mittpunkt (cx, cy) och en vinkel i grader, i sidans
// koordinater. I linjalens egna koordinater (lx, ly) går ritkanten längs
// ly = 0 och själva bandet ligger på ly mellan 0 och RULER_H. Streck ritas
// precis utanför kanten (ly < 0).

import { PAGE_H, PAGE_W, type Pt } from "./types";

export interface Ruler {
  pageIndex: number;
  cx: number;
  cy: number;
  /** Grader, medurs på skärmen. */
  angle: number;
  /** Kort streck som håller på att mätas upp: från a till b längs kanten. */
  seg: { a: number; b: number } | null;
}

/** Bandets bredd i sidpixlar (ungefär 2 cm). */
export const RULER_H = 76;
/** Så långt bandet ritas åt båda hållen; sidan klipper resten. */
export const RULER_LEN = 1600;
/** Var knapparna och handtagen sitter, i linjalens koordinater. */
export const RULER_UI = {
  knob: { x: -215, y: 54, r: 18 },
  grip: { y: 13, r: 16 },
  buttonsY: 42,
} as const;

/** En millimeter i sidpixlar (A4 = 210 mm = PAGE_W px). */
export const MM = PAGE_W / 210;
/** Avstånd från kanten där ett penndrag låses till linjalen. */
export const SNAP_OUTSIDE = 28;
/** Pennan får börja så här långt in på bandet och ändå låsas till kanten. */
export const SNAP_INSIDE = 16;

const rad = (deg: number) => (deg * Math.PI) / 180;

/** Från sidans koordinater till linjalens. */
export function toLocal(r: Pick<Ruler, "cx" | "cy" | "angle">, x: number, y: number): [number, number] {
  const c = Math.cos(rad(r.angle));
  const s = Math.sin(rad(r.angle));
  const dx = x - r.cx;
  const dy = y - r.cy;
  return [dx * c + dy * s, -dx * s + dy * c];
}

/** Från linjalens koordinater till sidans. */
export function toPageXY(r: Pick<Ruler, "cx" | "cy" | "angle">, lx: number, ly: number): [number, number] {
  const c = Math.cos(rad(r.angle));
  const s = Math.sin(rad(r.angle));
  return [r.cx + lx * c - ly * s, r.cy + lx * s + ly * c];
}

/** Vinkel 0–360. Fastnar vid jämna 45° när den är nära. */
export function snapAngle(deg: number, tolerance = 2.5): number {
  const a = ((deg % 360) + 360) % 360;
  const k = Math.round(a / 45) * 45;
  return Math.abs(a - k) <= tolerance ? k % 360 : a;
}

/** Vinkeln som den visas: 0–180°, en linje har ingen riktning. */
export function shownAngle(deg: number): number {
  return Math.round(((deg % 180) + 180) % 180);
}

/** Håll linjalens mitt på sidan, så att knapparna alltid syns. */
export function clampCenter(x: number, y: number): [number, number] {
  return [Math.min(Math.max(x, 0), PAGE_W), Math.min(Math.max(y, 0), PAGE_H)];
}

/**
 * Var linjen ly = offset korsar sidans kanter: [tMin, tMax] längs kanten
 * (Liang–Barsky). null om linjen inte går över sidan alls.
 */
export function clipToPage(r: Pick<Ruler, "cx" | "cy" | "angle">, offset: number): [number, number] | null {
  const [x0, y0] = toPageXY(r, 0, offset);
  const ux = Math.cos(rad(r.angle));
  const uy = Math.sin(rad(r.angle));
  let lo = -Infinity;
  let hi = Infinity;
  const edges: [number, number][] = [
    [-ux, x0], // x >= 0
    [ux, PAGE_W - x0], // x <= PAGE_W
    [-uy, y0], // y >= 0
    [uy, PAGE_H - y0], // y <= PAGE_H
  ];
  for (const [p, q] of edges) {
    if (Math.abs(p) < 1e-9) {
      if (q < 0) return null;
      continue;
    }
    const t = q / p;
    if (p < 0) lo = Math.max(lo, t);
    else hi = Math.min(hi, t);
  }
  return lo < hi ? [lo, hi] : null;
}

/** Penndrag längs kanten, från a till b (linjalens x), med jämn bredd. */
export function edgeStroke(r: Pick<Ruler, "cx" | "cy" | "angle">, a: number, b: number, offset: number): Pt[] {
  const n = Math.max(2, Math.ceil(Math.abs(b - a) / 4) + 1);
  const pts: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const [x, y] = toPageXY(r, a + ((b - a) * i) / (n - 1), offset);
    pts.push([x, y, 0.5]);
  }
  return pts;
}

/** Var strecket hamnar: precis utanför kanten, så att det inte ritas under linjalen. */
export const edgeOffset = (penSize: number) => -(penSize / 2 + 1);

/** Ska ett drag som börjar här låsas till kanten? */
export function snapsToEdge(ly: number, isPen: boolean): boolean {
  return ly >= -SNAP_OUTSIDE && ly <= (isPen ? SNAP_INSIDE : 0);
}

/** Ligger punkten på bandet? */
export const onBand = (lx: number, ly: number) => ly >= 0 && ly <= RULER_H && Math.abs(lx) <= RULER_LEN;

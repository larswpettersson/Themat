import { boxesOverlap, strokeHit } from "../geometry";
import { PAGE_H, PAGE_W, type Box, type Markup, type MarkSide, type StrokeEl } from "../types";

// Handritade markeringar (ring, understrykning, pil, R) som SVG-sökvägar.
// Samma sökväg används både i SVG-vyn och när sidan ritas till PNG för AI:n.
// Slumpen är seedad med hintens id så att formen ser likadan ut varje gång.

function rng(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    return ((h >>> 0) % 10000) / 10000;
  };
}

type P = [number, number];
const f = (n: number) => n.toFixed(1);

/** Mjuk kurva genom punkterna (kvadratiska Bézier via mittpunkter). */
function smooth(pts: P[]): string {
  if (pts.length < 3) return `M${pts.map((p) => p.map(f).join(" ")).join(" L")}`;
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2;
    const my = (pts[i][1] + pts[i + 1][1]) / 2;
    d += ` Q${f(pts[i][0])} ${f(pts[i][1])} ${f(mx)} ${f(my)}`;
  }
  const last = pts[pts.length - 1];
  return `${d} L${f(last[0])} ${f(last[1])}`;
}

function circle(t: Box, r: () => number): string {
  const cx = t.x + t.w / 2;
  const cy = t.y + t.h / 2;
  const rx = t.w / 2 + 10;
  const ry = t.h / 2 + 8;
  const start = -Math.PI * 0.7 + r() * 0.5;
  const total = Math.PI * 2 + 0.3 + r() * 0.2; // lite överlapp, som när man ringar in för hand
  const n = 32;
  const pts: P[] = [];
  for (let i = 0; i <= n; i++) {
    const a = start + (total * i) / n;
    const k = (1 + (r() - 0.5) * 0.05) * (1 + 0.05 * (i / n));
    pts.push([cx + rx * k * Math.cos(a), cy + ry * k * Math.sin(a)]);
  }
  return smooth(pts);
}

function underline(t: Box, r: () => number): string {
  const y = t.y + t.h + 5;
  const x0 = t.x - 4;
  const x1 = t.x + t.w + 4;
  const n = Math.max(4, Math.round((x1 - x0) / 25));
  const pts: P[] = [];
  for (let i = 0; i <= n; i++) {
    pts.push([x0 + ((x1 - x0) * i) / n, y + (r() - 0.5) * 3 + (i / n) * 2]);
  }
  return smooth(pts);
}

function nearestOnBox(b: Box, x: number, y: number): P {
  return [Math.max(b.x, Math.min(x, b.x + b.w)), Math.max(b.y, Math.min(y, b.y + b.h))];
}

function arrow(text: Box, t: Box, r: () => number): string {
  const pad = 6;
  const tt = { x: t.x - pad, y: t.y - pad, w: t.w + 2 * pad, h: t.h + 2 * pad };
  const [sx, sy] = nearestOnBox(text, t.x + t.w / 2, t.y + t.h / 2);
  const [ex, ey] = nearestOnBox(tt, text.x + text.w / 2, text.y + text.h / 2);
  const dx = ex - sx;
  const dy = ey - sy;
  const len = Math.hypot(dx, dy) || 1;
  const bend = (0.12 + r() * 0.08) * len;
  const qx = (sx + ex) / 2 - (dy / len) * bend;
  const qy = (sy + ey) / 2 + (dx / len) * bend;
  // Pilspetsens riktning följer kurvans tangent i slutpunkten.
  const ang = Math.atan2(ey - qy, ex - qx);
  const head = 12;
  const a1 = ang + Math.PI - 0.45;
  const a2 = ang + Math.PI + 0.45;
  return (
    `M${f(sx)} ${f(sy)} Q${f(qx)} ${f(qy)} ${f(ex)} ${f(ey)}` +
    ` M${f(ex + head * Math.cos(a1))} ${f(ey + head * Math.sin(a1))} L${f(ex)} ${f(ey)}` +
    ` L${f(ex + head * Math.cos(a2))} ${f(ey + head * Math.sin(a2))}`
  );
}

const R_W = 19;
const R_H = 26;

const R_GAP = 10;
const EDGE = 4;
const SIDES: MarkSide[] = ["right", "left", "above", "below"];

/** R:et på en av sidorna om det som stämmer. null: det får inte plats där på sidan. */
function boxAt(t: Box, side: MarkSide): Box | null {
  const across = side === "right" || side === "left";
  const x = side === "right" ? t.x + t.w + R_GAP : side === "left" ? t.x - R_GAP - R_W : t.x + t.w / 2 - R_W / 2;
  const y = side === "below" ? t.y + t.h + R_GAP : side === "above" ? t.y - R_GAP - R_H : t.y + t.h / 2 - R_H / 2;
  const box = onPage(x, y);
  return (across ? box.x === x : box.y === y) ? box : null;
}

/** Hela R:et inne på sidan. */
const onPage = (x: number, y: number): Box => ({
  x: Math.max(EDGE, Math.min(x, PAGE_W - EDGE - R_W)),
  y: Math.max(EDGE, Math.min(y, PAGE_H - EDGE - R_H)),
  w: R_W,
  h: R_H,
});

/** Platsen för R:et: på den valda sidan om det som stämmer, annars till höger, eller där det får plats. */
export function correctBox(t: Box, side: MarkSide = "right"): Box {
  for (const s of [side, ...SIDES]) {
    const box = boxAt(t, s);
    if (box) return box;
  }
  return onPage(t.x + t.w - R_GAP - R_W, t.y + R_GAP);
}

/** Sidan där R:et krockar minst med elevens skrift och det som redan står där. */
export function correctSide(t: Box, strokes: StrokeEl[], taken: Box[]): MarkSide {
  let best: MarkSide = "right";
  let least = Infinity;
  for (const side of SIDES) {
    const box = boxAt(t, side);
    if (!box) continue;
    const [x, y] = [box.x + R_W / 2, box.y + R_H / 2];
    const n =
      strokes.filter((s) => strokeHit(s.points, x, y, Math.hypot(R_W, R_H) / 2 + s.size / 2)).length +
      taken.filter((b) => boxesOverlap(b, box, 2)).length;
    if (n < least) [best, least] = [side, n];
  }
  return best;
}

/** Ett handskrivet R: stapeln för sig, sedan bågen och benet. */
function correct(t: Box, r: () => number, side?: MarkSide): string {
  const b = correctBox(t, side);
  const at = (x: number, y: number): P => [b.x + x * b.w + (r() - 0.5) * 1.2, b.y + y * b.h + (r() - 0.5) * 1.2];
  const stem = [at(0.22, 0.04), at(0.18, 0.5), at(0.12, 1)];
  const bowl = [at(0, 0.14), at(0.35, 0), at(0.8, 0.02), at(0.98, 0.24), at(0.72, 0.46), at(0.24, 0.54), at(0.5, 0.66), at(0.76, 0.86), at(1, 1)];
  return `${smooth(stem)} ${smooth(bowl)}`;
}

export function markupPath(kind: Markup, textBox: Box, target: Box, seed: string, side?: MarkSide): string | null {
  const r = rng(seed);
  switch (kind) {
    case "circle":
      return circle(target, r);
    case "underline":
      return underline(target, r);
    case "arrow":
      return arrow(textBox, target, r);
    case "correct":
      return correct(target, r, side);
    default:
      return null;
  }
}

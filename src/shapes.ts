import { boundsOf, distToSegment } from "./geometry";
import { MM, snapAngle } from "./ruler";
import { PAGE_H, PAGE_W, type Box, type Pt, type Shape, type StrokeEl } from "./types";

/*
 * Raka figurer. Den som ritar en linje, en fyrkant eller en ring och håller
 * pennan still får en rättad figur. Den är ett vanligt penndrag med fältet
 * shape: punkterna räknas ut från figuren, så att allt annat i appen (sudd,
 * lasso, uppspelning, utskrift) fungerar utan att veta om den.
 */

type XY = [number, number];
export type Frame = Exclude<Shape, { kind: "line" }>;

/** Så länge ska pennan vara still innan figuren rättas. */
export const HOLD_MS = 500;
/** Handen darrar och glider när pennan hålls still. Så här långt får den röra sig under den tiden, i skärmpixlar (drygt 2 mm på iPad). */
const HOLD_SLOP = 12;
/** Tätare punkter än så här räknas inte: där syns darr, och platser där pennan dröjt, mer än strecket. */
const STEP = 4;
/** Kortare än så här rättas inget: det är skrift. */
const MIN_LEN = 10 * MM;
/** Minsta sida när man drar i ett handtag. */
const MIN_SIDE = 12;
/** Så mycket får det ritade avvika från figuren, som andel av dess storlek. */
const OFF_LINE = 0.07;
/** Så långt får en linje gå tillbaka mot starten, som andel av dess längd: mer är klotter. */
const BACK = 0.2;
/** Så många varv får en ring eller fyrkant gå. */
const LAPS = [0.6, 1.5];
const OFF_FRAME = 0.045;
/** Så stor glipa får en ring eller fyrkant ha, som andel av dess storlek. */
const GAP = 0.4;

const rad = (deg: number) => (deg * Math.PI) / 180;
const turn = (x: number, y: number, deg: number): XY => {
  const [c, s] = [Math.cos(rad(deg)), Math.sin(rad(deg))];
  return [x * c - y * s, x * s + y * c];
};
const median = (ns: number[]) => [...ns].sort((a, b) => a - b)[ns.length >> 1];
const mean = (ns: number[]) => ns.reduce((a, b) => a + b, 0) / ns.length;

/** Punkter med lika långt emellan, så att det inte spelar någon roll hur fort man ritade var. */
function evenly(points: Pt[], closed: boolean, n = 160): XY[] {
  const pts = closed ? [...points, points[0]] : points;
  const len = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
  const gap = len.reduce((a, b) => a + b, 0) / n;
  const out: XY[] = [];
  let at = 0;
  len.forEach((l, i) => {
    for (; at < l; at += gap) out.push([pts[i][0] + ((pts[i + 1][0] - pts[i][0]) * at) / l, pts[i][1] + ((pts[i + 1][1] - pts[i][1]) * at) / l]);
    at -= l;
  });
  return out;
}

/*
 * Strecket bedöms aldrig efter hur långt det är. Pencil ger 240 punkter i
 * sekunden, och darret mellan dem lägger lätt till mer än en tiondel.
 */

/** Hur långt tillbaka pennan gick som mest, på väg från a till b. */
function wentBack(points: Pt[], a: Pt, b: Pt): number {
  const chord = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let [far, back] = [0, 0];
  for (const [x, y] of points) {
    const along = ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / chord;
    far = Math.max(far, along);
    back = Math.max(back, far - along);
  }
  return back;
}

/** Hur många varv pennan gick runt mitten. */
function lapsAround(points: Pt[], cx: number, cy: number): number {
  let [at, min, max] = [0, 0, 0];
  for (let i = 1; i < points.length; i++) {
    const [ax, ay, bx, by] = [points[i - 1][0] - cx, points[i - 1][1] - cy, points[i][0] - cx, points[i][1] - cy];
    at += Math.atan2(ax * by - ay * bx, ax * bx + ay * by);
    min = Math.min(min, at);
    max = Math.max(max, at);
  }
  return (max - min) / (2 * Math.PI);
}

function findLine(points: Pt[]): Shape | null {
  const [a, b] = [points[0], points[points.length - 1]];
  const chord = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (chord < MIN_LEN || wentBack(points, a, b) > chord * BACK) return null;
  if (points.some(([x, y]) => distToSegment(x, y, a[0], a[1], b[0], b[1]) > Math.max(3, chord * OFF_LINE))) return null;
  const line = { kind: "line" as const, x1: a[0], y1: a[1], x2: b[0], y2: b[1] };
  const deg = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
  const flat = Math.abs(deg) <= 5 || Math.abs(deg) >= 175;
  if (flat) line.y1 = line.y2 = (a[1] + b[1]) / 2;
  else if (Math.abs(Math.abs(deg) - 90) <= 5) line.x1 = line.x2 = (a[0] + b[0]) / 2;
  return line;
}

/** Rektangeln i vinkeln 0 som ligger närmast punkterna, och hur långt ifrån de är i snitt. */
function fitRect(pts: XY[]): { cx: number; cy: number; w: number; h: number; off: number } | null {
  const b = boundsOf(pts.map(([x, y]) => [x, y, 0]));
  const [mx, my] = [b.x + b.w / 2, b.y + b.h / 2];
  const side: Record<"l" | "r" | "t" | "b", number[]> = { l: [], r: [], t: [], b: [] };
  for (const [x, y] of pts) {
    const [u, v] = [(x - mx) / b.w, (y - my) / b.h];
    if (Math.abs(u) > Math.abs(v)) side[u < 0 ? "l" : "r"].push(x);
    else side[v < 0 ? "t" : "b"].push(y);
  }
  if (Object.values(side).some((s) => !s.length)) return null;
  const [l, r, t, d] = [median(side.l), median(side.r), median(side.t), median(side.b)];
  const [cx, cy, w, h] = [(l + r) / 2, (t + d) / 2, r - l, d - t];
  const off = mean(
    pts.map(([x, y]) => {
      const [dx, dy] = [Math.abs(x - cx) - w / 2, Math.abs(y - cy) - h / 2];
      return dx > 0 || dy > 0 ? Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) : Math.min(-dx, -dy);
    }),
  );
  return { cx, cy, w, h, off };
}

/** Ellipsen i vinkeln 0 som ligger närmast punkterna (minsta kvadratmetoden). */
function fitEllipse(pts: XY[]): { cx: number; cy: number; w: number; h: number; off: number } | null {
  const b = boundsOf(pts.map(([x, y]) => [x, y, 0]));
  const [cx, cy] = [b.x + b.w / 2, b.y + b.h / 2];
  let [xx, xy, yy, sx, sy] = [0, 0, 0, 0, 0];
  for (const [x, y] of pts) {
    const [u, v] = [(x - cx) ** 2, (y - cy) ** 2];
    xx += u * u;
    xy += u * v;
    yy += v * v;
    sx += u;
    sy += v;
  }
  const det = xx * yy - xy * xy;
  const [p, q] = [(sx * yy - sy * xy) / det, (sy * xx - sx * xy) / det];
  if (!(p > 0 && q > 0)) return null;
  const [rx, ry] = [1 / Math.sqrt(p), 1 / Math.sqrt(q)];
  const off = mean(
    pts.map(([x, y]) => {
      const k = Math.hypot((x - cx) / rx, (y - cy) / ry);
      return k ? (Math.abs(k - 1) / k) * Math.hypot(x - cx, y - cy) : Math.min(rx, ry);
    }),
  );
  return { cx, cy, w: 2 * rx, h: 2 * ry, off };
}

function findFrame(points: Pt[]): Shape | null {
  const b = boundsOf(points);
  const size = Math.max(b.w, b.h);
  const [a, z] = [points[0], points[points.length - 1]];
  if (size < MIN_LEN || Math.hypot(a[0] - z[0], a[1] - z[1]) > size * GAP) return null;
  const pts = evenly(points, true);
  let best: (Frame & { fit: number }) | null = null;
  for (let angle = 0; angle < 90; angle += 2) {
    const local = pts.map(([x, y]) => turn(x, y, -angle));
    for (const kind of ["rect", "ellipse"] as const) {
      const f = kind === "rect" ? fitRect(local) : fitEllipse(local);
      if (!f || Math.min(f.w, f.h) < MIN_SIDE) continue;
      const fit = f.off / ((f.w + f.h) / 2);
      if (best && fit >= best.fit) continue;
      const [cx, cy] = turn(f.cx, f.cy, angle);
      best = { kind, cx, cy, w: f.w, h: f.h, angle, fit };
    }
  }
  // Flera varv eller klotter är ingen figur.
  if (!best || best.fit > OFF_FRAME) return null;
  const laps = lapsAround(points, best.cx, best.cy);
  if (laps < LAPS[0] || laps > LAPS[1]) return null;
  let { w, h, angle } = best;
  const { kind, cx, cy } = best;
  if (angle > 80) [w, h, angle] = [h, w, 0];
  else if (angle < 10) angle = 0;
  if (Math.min(w, h) / Math.max(w, h) > 0.87) {
    w = h = (w + h) / 2;
    if (kind === "ellipse") angle = 0;
  }
  return { kind, cx, cy, w, h, angle };
}

/** Var pennan var på skärmen, när, och hur många punkter strecket hade då. */
export type Rest = { x: number; y: number; at: number; n: number };

/**
 * Pennans senaste väg, från det att den började hållas still. Allt som är för
 * långt från där den är nu faller bort, så att en hand som sakta glider inte
 * börjar om från noll.
 */
export function resting(trail: Rest[], now: Rest): Rest[] {
  return [...trail.slice(trail.findLastIndex((p) => Math.hypot(now.x - p.x, now.y - p.y) > HOLD_SLOP) + 1), now];
}

/**
 * Det ritade utan darret medan pennan hölls still: de första n punkterna, och
 * mitten av den senare halvan av resten som slutpunkt. Den tidigare halvan kan
 * vara vägen in, när pennan saktar.
 */
export function beforeHold(points: Pt[], n: number): Pt[] {
  const rest = points.slice(n);
  const end = rest.slice(rest.length >> 1);
  return end.length ? [...points.slice(0, n), [mean(end.map((p) => p[0])), mean(end.map((p) => p[1])), rest[0][2]]] : points;
}

/** Strecket utan punkter som ligger tätare än STEP. Den sista är alltid med. */
function thinned(points: Pt[]): Pt[] {
  const out = [points[0]];
  for (const p of points) if (Math.hypot(p[0] - out[out.length - 1][0], p[1] - out[out.length - 1][1]) >= STEP) out.push(p);
  const last = points[points.length - 1];
  if (out[out.length - 1] !== last) out.push(last);
  return out;
}

/** Figuren som det ritade liknar, eller null: då är strecket kvar som det är. */
export function findShape(points: Pt[]): Shape | null {
  if (points.length < 2) return null;
  const pts = thinned(points);
  return findLine(pts) ?? findFrame(pts);
}

/** Från figurens mitt och vinkel till sidan. */
const toPage = (s: Frame, x: number, y: number): XY => {
  const [dx, dy] = turn(x, y, s.angle);
  return [s.cx + dx, s.cy + dy];
};

/** Punkter från a till b. Tätt i ändarna, annars rundar pennans utjämning av hörnen. */
function along(a: XY, b: XY): XY[] {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const at = [0];
  for (let d = 0; d < len; ) {
    d += Math.min(d, len - d) < 3 ? 0.5 : 4;
    at.push(Math.min(d, len));
  }
  return at.map((d) => [a[0] + ((b[0] - a[0]) * d) / (len || 1), a[1] + ((b[1] - a[1]) * d) / (len || 1)]);
}

export function shapePoints(s: Shape): Pt[] {
  let pts: XY[];
  if (s.kind === "line") pts = along([s.x1, s.y1], [s.x2, s.y2]);
  else if (s.kind === "rect") {
    const c = ([[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]] as XY[]).map(([x, y]) => toPage(s, (x * s.w) / 2, (y * s.h) / 2));
    pts = c.slice(1).flatMap((p, i) => (i ? along(c[i], p).slice(1) : along(c[i], p)));
  } else {
    const n = Math.max(24, Math.ceil((Math.PI * (s.w + s.h)) / 2 / 4));
    pts = Array.from({ length: n + 1 }, (_, i) => {
      const a = (i / n) * 2 * Math.PI - Math.PI / 2;
      return toPage(s, (s.w / 2) * Math.cos(a), (s.h / 2) * Math.sin(a));
    });
  }
  return pts.map(([x, y]) => [x, y, 0.5]);
}

/** Strecket ritat som figuren. ms: hur länge det tar att spela upp, annars som förut. */
export function asShape(e: StrokeEl, shape: Shape, ms = e.times?.at(-1)): StrokeEl {
  const points = shapePoints(shape);
  const { times: _times, ...rest } = e;
  void _times;
  const out: StrokeEl = { ...rest, points, pressure: true, bbox: boundsOf(points, e.size), shape };
  if (ms !== undefined) out.times = points.map((_, i) => Math.round((ms * i) / (points.length - 1)));
  return out;
}

/** Flytta och skala figuren: x → k·x + dx. */
export function mapShape(s: Shape, dx: number, dy: number, k = 1): Shape {
  if (s.kind === "line") return { ...s, x1: s.x1 * k + dx, y1: s.y1 * k + dy, x2: s.x2 * k + dx, y2: s.y2 * k + dy };
  return { ...s, cx: s.cx * k + dx, cy: s.cy * k + dy, w: s.w * k, h: s.h * k };
}

/** Flytta ett streck, med figuren om det är en. */
export const moveStroke = (e: StrokeEl, dx: number, dy: number): StrokeEl => ({
  ...e,
  points: e.points.map(([x, y, p]) => [x + dx, y + dy, p] as Pt),
  bbox: { ...e.bbox, x: e.bbox.x + dx, y: e.bbox.y + dy },
  ...(e.shape ? { shape: mapShape(e.shape, dx, dy) } : {}),
});

/** start och end: linjens ändar. rotate: vridhandtaget. Annars åt vilket håll på ramen handtaget sitter. */
export type Handle = "start" | "end" | "rotate" | "nw" | "ne" | "sw" | "se" | "n" | "s" | "w" | "e";

const DIR: Record<Exclude<Handle, "start" | "end" | "rotate">, XY> = {
  nw: [-1, -1], ne: [1, -1], sw: [-1, 1], se: [1, 1], n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0],
};
/** Handtagen sitter en bit utanför, så att de inte täcker figuren. */
const OUT = 12;
const ROTATE_OUT = 46;
/** Är sidan kortare än så här får bara hörnen handtag. */
const ROOM = 60;

/** Handtagen, och var de sitter på sidan. */
export function handlesOf(s: Shape): { id: Handle; at: XY }[] {
  let out: { id: Handle; at: XY }[];
  if (s.kind === "line") {
    const len = Math.hypot(s.x2 - s.x1, s.y2 - s.y1) || 1;
    const [ux, uy] = [((s.x2 - s.x1) / len) * OUT, ((s.y2 - s.y1) / len) * OUT];
    out = [{ id: "start", at: [s.x1 - ux, s.y1 - uy] }, { id: "end", at: [s.x2 + ux, s.y2 + uy] }];
  } else {
    const ids: (keyof typeof DIR)[] = ["nw", "ne", "sw", "se"];
    if (s.kind === "ellipse" && s.w >= ROOM) ids.push("n", "s");
    if (s.kind === "ellipse" && s.h >= ROOM) ids.push("w", "e");
    const place = (x: number, y: number, by: number) => toPage(s, x * (s.w / 2 + by), y * (s.h / 2 + by));
    out = ids.map((id) => ({ id, at: place(...DIR[id], OUT) }));
    if (s.kind === "rect" || s.w !== s.h) {
      const up = place(0, -1, ROTATE_OUT);
      const onPage = up[0] > 10 && up[0] < PAGE_W - 10 && up[1] > 10 && up[1] < PAGE_H - 10;
      out.push({ id: "rotate", at: onPage ? up : place(0, 1, ROTATE_OUT) });
    }
  }
  // Ett handtag utanför sidan går inte att nå.
  return out.map(({ id, at: [x, y] }) => ({ id, at: [Math.max(8, Math.min(x, PAGE_W - 8)), Math.max(8, Math.min(y, PAGE_H - 8))] }));
}

/** Rutan runt handtagen. */
export const handleBounds = (s: Shape): Box => boundsOf(handlesOf(s).map(({ at: [x, y] }) => [x, y, 0]), 9);

/** Figuren när handtaget har dragits från punkten from till to. s är figuren som den var när man började. */
export function dragHandle(s: Shape, id: Handle, from: XY, to: XY): Shape {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  if (s.kind === "line") {
    const start = id === "start";
    const [ax, ay] = start ? [s.x2, s.y2] : [s.x1, s.y1];
    const [px, py] = start ? [s.x1 + dx, s.y1 + dy] : [s.x2 + dx, s.y2 + dy];
    const len = Math.max(MIN_SIDE, Math.hypot(px - ax, py - ay));
    const a = rad(snapAngle((Math.atan2(py - ay, px - ax) * 180) / Math.PI, 4));
    const [x, y] = [ax + len * Math.cos(a), ay + len * Math.sin(a)];
    return start ? { ...s, x1: x, y1: y } : { ...s, x2: x, y2: y };
  }
  if (id === "rotate") {
    const deg = (p: XY) => (Math.atan2(p[1] - s.cy, p[0] - s.cx) * 180) / Math.PI;
    return { ...s, angle: snapAngle(s.angle + deg(to) - deg(from), 4) };
  }
  if (id === "start" || id === "end") return s;
  const [sx, sy] = DIR[id];
  // Så mycket ramen växer åt handtagets håll.
  const [lx, ly] = turn(dx, dy, -s.angle);
  let w = Math.max(MIN_SIDE, s.w + sx * lx);
  let h = Math.max(MIN_SIDE, s.h + sy * ly);
  if (s.kind === "ellipse") {
    if (sx && sy) {
      // Hörnen behåller proportionerna: en cirkel förblir en cirkel.
      const k = Math.max(MIN_SIDE / Math.min(s.w, s.h), 1 + (sx * lx * s.w + sy * ly * s.h) / (s.w * s.w + s.h * s.h));
      [w, h] = [s.w * k, s.h * k];
    } else if (Math.abs(w - h) < 5) {
      // Nästan rund: en cirkel igen.
      if (sx) w = h;
      else h = w;
    }
  }
  // Motsatt hörn eller sida ligger still.
  const [cx, cy] = toPage(s, (sx * (w - s.w)) / 2, (sy * (h - s.h)) / 2);
  return { ...s, cx, cy, w, h };
}

/** Ramen runt figuren, som hörn. */
export const frameCorners = (s: Frame): XY[] =>
  ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as XY[]).map(([x, y]) => toPage(s, (x * s.w) / 2, (y * s.h) / 2));

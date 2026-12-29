import { boundsOf, clusterBoxes, distToSegment, distToStroke, pointInPolygon, strokeInLasso, unionBox } from "./geometry";
import { bubbleBox } from "./hints/bubble";
import type { Selection } from "./store";
import { PAGE_H, PAGE_W, type Area, type Box, type El, type HintEl, type ImageEl, type Pt, type StrokeEl } from "./types";

type Sel = Pick<Selection, "ids" | "areas" | "point">;

/** Höjden på markören där text ska infogas, ungefär en rad. */
export const CARET_H = 30;

/** Marginalen som infogad text håller till sidans kanter. */
const TEXT_EDGE = 16;

/** Här hamnar text som infogas vid ett tryck: precis där, bara inflyttad om den inte får plats på sidan. */
export const textSpot = ([px, py]: [number, number], w: number, h: number): { x: number; y: number } => ({
  x: Math.max(TEXT_EDGE, Math.min(px, PAGE_W - TEXT_EDGE - w)),
  y: Math.max(TEXT_EDGE, Math.min(py - Math.min(h, CARET_H) / 2, PAGE_H - TEXT_EDGE - h)),
});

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

/** Så mycket av det valda ska alltid gå att se och ta tag i. */
const KEEP = 24;

/** Flytten (dx, dy), men aldrig så långt att det valda hamnar helt utanför sidan. */
export function keepOnPage(box: Box | null, dx: number, dy: number): [number, number] {
  if (!box) return [dx, dy];
  const along = (at: number, size: number, d: number, max: number) => Math.max(Math.min(0, KEEP - at - size), Math.min(d, Math.max(0, max - KEEP - at)));
  return [along(box.x, box.w, dx, PAGE_W), along(box.y, box.h, dy, PAGE_H)];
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

/** Ligger punkten mitt i ett valt streck som går runt, till exempel en ring? */
export const insideChosen = (elements: El[], sel: Sel | null, x: number, y: number): boolean =>
  elements.some((e) => {
    if (e.type !== "stroke" || !sel?.ids.includes(e.id)) return false;
    const [a, b] = [e.points[0], e.points[e.points.length - 1]];
    const closed = Math.hypot(a[0] - b[0], a[1] - b[1]) <= Math.max(e.bbox.w, e.bbox.h) / 4;
    return closed && pointInPolygon(x, y, e.points.map(([px, py]) => [px, py]));
  });

/** Förklaringsrutan eller bilden vid punkten. Rutorna ligger överst. */
export function objectAt(elements: El[], x: number, y: number): HintEl | ImageEl | null {
  const hit = (b: Box) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
  return (
    elements.findLast((e): e is HintEl => e.type === "hint" && hit(bubbleBox(e.box))) ??
    elements.findLast((e): e is ImageEl => e.type === "image" && hit(e.box)) ??
    null
  );
}

/** Strecket närmast punkten, högst r ifrån kanten på det. Vid lika långt gäller det översta. */
export function strokeAt(elements: El[], x: number, y: number, r: number): StrokeEl | null {
  let best: StrokeEl | null = null;
  let near = Infinity;
  for (const e of elements) {
    if (e.type !== "stroke") continue;
    const b = e.bbox;
    if (x < b.x - r || x > b.x + b.w + r || y < b.y - r || y > b.y + b.h + r) continue;
    const d = Math.max(0, distToStroke(e.points, x, y) - e.size / 2);
    if (d <= r && d <= near) {
      best = e;
      near = d;
    }
  }
  return best;
}

/** Så nära strecket går den streckade linjen runt ett streck man tryckt på. */
const OUTLINE = 9;

/** Färre punkter längs samma streck (Ramer–Douglas–Peucker). */
function simplify(points: Pt[], tolerance: number): Pt[] {
  const keep = new Set([0, points.length - 1]);
  const todo: [number, number][] = [[0, points.length - 1]];
  for (let part = todo.pop(); part; part = todo.pop()) {
    const [a, b] = part;
    let far = 0;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const d = distToSegment(points[i][0], points[i][1], points[a][0], points[a][1], points[b][0], points[b][1]);
      if (d > far) [far, at] = [d, i];
    }
    if (far <= tolerance) continue;
    keep.add(at);
    todo.push([a, at], [at, b]);
  }
  return points.filter((_, i) => keep.has(i));
}

/** Linjen runt ett streck. Den följer strecket, så att den inte tar med det som står bredvid ett snett streck. */
export function outlineOf(e: StrokeEl): Area {
  const pad = OUTLINE + e.size / 2;
  const pts = simplify(e.points, 2).filter((p, i, all) => !i || Math.hypot(p[0] - all[i - 1][0], p[1] - all[i - 1][1]) > 0.5);
  if (pts.length < 2 || Math.max(e.bbox.w, e.bbox.h) < 2 * pad) return boxArea(e.bbox, OUTLINE);
  const dirs = pts.slice(1).map((p, i) => {
    const [dx, dy] = [p[0] - pts[i][0], p[1] - pts[i][1]];
    const len = Math.hypot(dx, dy);
    return [dx / len, dy / len];
  });
  const left: Area = [];
  const right: Area = [];
  pts.forEach(([x, y], i) => {
    const a = dirs[Math.max(0, i - 1)];
    const b = dirs[Math.min(dirs.length - 1, i)];
    let [dx, dy] = [a[0] + b[0], a[1] + b[1]];
    const len = Math.hypot(dx, dy);
    // Vänder strecket tvärt finns ingen riktning mitt emellan.
    [dx, dy] = len < 0.2 ? a : [dx / len, dy / len];
    // I ändarna går linjen en bit utanför strecket.
    const out = i === 0 ? -pad : i === pts.length - 1 ? pad : 0;
    left.push([x + dx * out + dy * pad, y + dy * out - dx * pad]);
    right.push([x + dx * out - dy * pad, y + dy * out + dx * pad]);
  });
  return [...left, ...right.reverse()];
}

/** Området runt ett valt element. */
export const areaOf = (e: El): Area => (e.type === "stroke" ? outlineOf(e) : boxArea(frameOf(e)));

/**
 * Markeringen utan ett av strecken. En inringning som har strecket i sig byts
 * mot linjer runt det som är kvar, så att det syns, och handledaren ser, precis
 * vad som är valt.
 */
export function without(elements: El[], sel: Pick<Selection, "ids" | "areas" | "owners">, stroke: StrokeEl): Pick<Selection, "ids" | "areas" | "owners"> {
  const ids = sel.ids.filter((id) => id !== stroke.id);
  const kept = sel.areas.flatMap((area, i) => {
    const owner = sel.owners[i];
    return (owner === null ? strokeInLasso(stroke.points, area) : owner === stroke.id) ? [] : [{ area, owner }];
  });
  const chosen = new Set(ids);
  const bare = elements.filter((e) => {
    if (!chosen.has(e.id) || kept.some((k) => k.owner === e.id)) return false;
    const b = frameOf(e);
    return !kept.some(
      (k) => k.owner === null && (e.type === "stroke" ? strokeInLasso(e.points, k.area) : pointInPolygon(b.x + b.w / 2, b.y + b.h / 2, k.area)),
    );
  });
  // En ruta runt ord och rader som hör ihop. Står något annat i vägen får varje streck sin egen linje.
  for (const c of clusterBoxes(bare.map((e) => ({ box: frameOf(e), e })), 18)) {
    const box = boxArea(c.box);
    if (c.items.length > 1 && strokesIn(elements, box).every((id) => chosen.has(id))) kept.push({ area: box, owner: null });
    else kept.push(...c.items.map(({ e }) => ({ area: areaOf(e), owner: e.id })));
  }
  return { ids, areas: kept.map((k) => k.area), owners: kept.map((k) => k.owner) };
}

/** Så långt flyttas en kopia alltid, så att den syns även när markeringen fyller sidan. */
const COPY_MIN = 12;

/**
 * Hur långt en kopia flyttas: snett nedåt höger, eller åt andra hållet när den
 * annars hamnar utanför sidan. Finns ingen plats alls sticker den ut lite.
 */
export function copyOffset(b: Box, step = 24): [number, number] {
  const along = (at: number, size: number, page: number) => {
    const after = page - at - size;
    if (after >= step) return step;
    if (at >= step) return -step;
    return after >= at ? Math.max(COPY_MIN, after) : -Math.max(COPY_MIN, at);
  };
  return [along(b.x, b.w, PAGE_W), along(b.y, b.h, PAGE_H)];
}

/** Var kopian av from hamnar. Ligger en likadan redan där (originalet, eller en tidigare kopia) går den vidare. */
export function placeCopy(elements: El[], from: El[]): [number, number] {
  const [dx, dy] = copyOffset(from.map(frameOf).reduce(unionBox));
  const a = boxOf(from[0]);
  const near = (p: number, q: number) => Math.abs(p - q) < 1;
  const taken = (x: number, y: number) =>
    elements.some((e) => {
      const b = boxOf(e);
      return e.type === from[0].type && near(b.x, a.x + x) && near(b.y, a.y + y) && near(b.w, a.w) && near(b.h, a.h);
    });
  for (let k = 1; k <= 20; k++) for (const n of [k, -k]) if (!taken(dx * n, dy * n)) return [dx * n, dy * n];
  return [dx, dy];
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

import { boundsOf, unionBox } from "../geometry";
import type { Box, Pt, StrokeEl } from "../types";

/*
 * Text i sidans handstil. Appen delar upp elevens skrift i bokstavskandidater
 * (glyphGroups), modellen säger vilka tecken de är, och composeText bygger den
 * nya texten av dem. Tecken som saknas har modellen ritat som linjer. Ingen DOM här.
 */

/** Drag som troligen är ett tecken tillsammans (i med prick, =, x). */
export interface GlyphGroup {
  strokes: StrokeEl[];
  box: Box;
}

/** Ett tecken som modellen har ritat: varje linje som [x, y, x, y, …]. Grundlinjen är y = 100, versalernas topp y = 0. */
export interface DrawnGlyph {
  char: string;
  strokes: number[][];
}

const MAX_GROUPS = 96;

const inkBox = (s: StrokeEl) => boundsOf(s.points);

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};

/** Bokstavskandidaterna bland elevens drag, i läsordning. De markerade tas med först om det är många. */
export function glyphGroups(strokes: StrokeEl[], selected: Set<string>): GlyphGroup[] {
  const items = strokes.filter((s) => s.meta.author === "student").map((s) => ({ s, b: inkBox(s) }));
  const tall = items.map((i) => Math.max(i.b.h, i.b.w)).filter((h) => h > 6);
  const m = median(tall) || 20;
  // Figurer, axlar och linjer är inte bokstäver.
  const small = items.filter((i) => Math.max(i.b.w, i.b.h) <= m * 3);

  const parent = small.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let i = 0; i < small.length; i++) {
    for (let j = i + 1; j < small.length; j++) {
      const a = small[i].b;
      const b = small[j].b;
      const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const gapY = Math.max(a.y, b.y) - Math.min(a.y + a.h, b.y + b.h);
      // Över varandra (med en liten lucka, som i och =) hör ihop. Bredvid varandra gör det inte.
      if (ox < Math.min(a.w, b.w) * 0.5 || ox < 0) continue;
      // Två lika breda vågräta streck är ett likhetstecken, även med större lucka.
      const flat = (q: Box) => q.w > 5 && q.h < q.w * 0.4;
      const equals = flat(a) && flat(b) && Math.min(a.w, b.w) > Math.max(a.w, b.w) * 0.6 && gapY < Math.max(a.w, b.w) * 0.8;
      if (equals || gapY < m * 0.4) parent[find(i)] = find(j);
    }
  }
  const groups = new Map<number, GlyphGroup>();
  small.forEach((it, i) => {
    const g = groups.get(find(i));
    if (g) {
      g.strokes.push(it.s);
      g.box = unionBox(g.box, it.b);
    } else groups.set(find(i), { strokes: [it.s], box: it.b });
  });
  const all = [...groups.values()].filter((g) => g.box.w <= m * 3 && g.box.h <= m * 3);
  const picked = (g: GlyphGroup) => (g.strokes.some((s) => selected.has(s.id)) ? 0 : 1);
  return readingOrder(all.sort((a, b) => picked(a) - picked(b)).slice(0, MAX_GROUPS));
}

/** Rad för rad, vänster till höger. En rad fortsätter så länge tecknets mitt ligger inom radens höjd. */
function readingOrder(groups: GlyphGroup[]): GlyphGroup[] {
  const mid = (g: GlyphGroup) => g.box.y + g.box.h / 2;
  const rows: { top: number; bottom: number; items: GlyphGroup[] }[] = [];
  for (const g of [...groups].sort((a, b) => mid(a) - mid(b))) {
    const row = rows.at(-1);
    if (row && (mid(g) < row.bottom || g.box.y < mid(row.items[0]))) {
      row.top = Math.min(row.top, g.box.y);
      row.bottom = Math.max(row.bottom, Math.min(g.box.y + g.box.h, mid(row.items[0]) + (row.bottom - row.top)));
      row.items.push(g);
    } else rows.push({ top: g.box.y, bottom: g.box.y + g.box.h, items: [g] });
  }
  return rows.flatMap((r) => r.items.sort((a, b) => a.box.x - b.box.x));
}

/** Tecknets topp och botten över grundlinjen, i versalhöjder. */
function metrics(ch: string): { top: number; bottom: number; flat?: boolean } {
  if ("=≈".includes(ch)) return { top: 0.55, bottom: 0.2, flat: true };
  if ("-–—~".includes(ch)) return { top: 0.4, bottom: 0.35, flat: true };
  if (ch === "·") return { top: 0.4, bottom: 0.3, flat: true };
  if (ch === ".") return { top: 0.08, bottom: 0, flat: true };
  if (ch === ",") return { top: 0.1, bottom: -0.2, flat: true };
  if ("'\"´’”°".includes(ch)) return { top: 1.05, bottom: 0.75, flat: true };
  if ("²³¹".includes(ch)) return { top: 1.25, bottom: 0.7 };
  if ("+×±÷<>≤≥".includes(ch)) return { top: 0.7, bottom: 0.1 };
  if (":".includes(ch)) return { top: 0.55, bottom: 0 };
  if (";".includes(ch)) return { top: 0.55, bottom: -0.2 };
  if ("()[]{}|/√".includes(ch)) return { top: 1.05, bottom: -0.1 };
  if ("acemnorsuvwxzπ".includes(ch)) return { top: 0.6, bottom: 0 };
  if ("gpqy".includes(ch)) return { top: 0.6, bottom: -0.35 };
  if (ch === "j") return { top: 0.9, bottom: -0.35 };
  if ("iåäöéè".includes(ch)) return { top: 0.9, bottom: 0 };
  if (ch === "t") return { top: 0.9, bottom: 0 };
  if ("ÅÄÖÉ".includes(ch)) return { top: 1.3, bottom: 0 };
  return { top: 1, bottom: 0 };
}

const ALIAS: Record<string, string> = { "−": "-", "–": "-", "—": "-", "∙": "·", "⋅": "·", "*": "·", "’": "'", "\u00a0": " " };
export const normalizeText = (t: string): string =>
  [...t.normalize("NFC").replace(/\r/g, "").replace(/\t/g, " ")].map((c) => ALIAS[c] ?? c).join("").trim();

/** Mjuk linje genom punkterna. En upprepad punkt ger ett skarpt hörn. */
export function smoothLine(flat: number[]): [number, number][] {
  const p: [number, number][] = [];
  for (let i = 0; i + 1 < flat.length; i += 2) p.push([flat[i], flat[i + 1]]);
  if (p.length < 2) return p;
  const N = 6;
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < p.length; i++) {
    const [a, b, c, d] = [p[i - 1] ?? p[i], p[i], p[i + 1], p[i + 2] ?? p[i + 1]];
    if (b[0] === c[0] && b[1] === c[1]) continue;
    for (let k = 0; k < N; k++) {
      const t = k / N;
      const f = (j: 0 | 1) =>
        0.5 *
        (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3);
      out.push([f(0), f(1)]);
    }
  }
  out.push(p[p.length - 1]);
  return out;
}

/** Ett tecken klart att sätta ut: x från 0, y från grundlinjen (negativt uppåt), i sidpixlar. */
interface Glyph {
  w: number;
  strokes: { points: Pt[]; times?: number[]; size: number; pressure: boolean; color: string }[];
}

export type NewStroke = Pick<StrokeEl, "points" | "times" | "size" | "pressure" | "color">;

export interface Composed {
  strokes: NewStroke[];
  w: number;
  h: number;
  /** Tecken som varken fanns i elevens skrift eller ritades av modellen. Då ska texten inte användas. */
  missing: string[];
}

/** Vanligaste värdet. */
function mode<T>(xs: T[]): T | undefined {
  const n = new Map<T, number>();
  for (const x of xs) n.set(x, (n.get(x) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0];
}

const DEFAULT_CAP = 22;

/** Bygger texten. Övre vänstra hörnet är 0,0. */
export function composeText(input: {
  text: string;
  letters: { group: GlyphGroup; char: string }[];
  drawn: DrawnGlyph[];
  /** Pennan när det inte finns någon skrift att utgå från. */
  pen: { color: string; size: number };
  maxWidth: number;
}): Composed {
  const text = normalizeText(input.text);
  const letters = input.letters
    .map((l) => ({ ...l, char: normalizeText(l.char) }))
    .filter((l) => [...l.char].length === 1);

  const caps = letters.flatMap(({ group, char }) => {
    const m = metrics(char);
    return m.flat ? [] : [group.box.h / (m.top - m.bottom)];
  });
  const cap = Math.min(60, Math.max(10, median(caps) || DEFAULT_CAP));
  const all = letters.flatMap((l) => l.group.strokes);
  const color = mode(all.map((s) => s.color)) ?? input.pen.color;
  const size = mode(all.map((s) => s.size)) ?? input.pen.size;
  const pressure = all.length > 0 && all.every((s) => s.pressure);

  const glyphs = new Map<string, Glyph[]>();
  const add = (char: string, g: Glyph) => glyphs.set(char, [...(glyphs.get(char) ?? []), g]);

  for (const { group, char } of letters) {
    const m = metrics(char);
    const h = group.box.h;
    let f = 1;
    if (m.flat) {
      if (h > cap * 0.9) continue; // feltolkat: ett streck eller en prick är aldrig så högt
    } else {
      const ratio = h / ((m.top - m.bottom) * cap);
      if (ratio < 0.45 || ratio > 2.2) continue; // troligen feltolkat
      if (ratio < 0.75 || ratio > 1.3) f = 1 / ratio;
    }
    const bottom = m.flat ? (-(m.top + m.bottom) / 2) * cap + h / 2 : -m.bottom * cap;
    const { x, y } = group.box;
    add(char, {
      w: group.box.w * f,
      strokes: [...group.strokes]
        .sort((a, b) => (a.t0 ?? 0) - (b.t0 ?? 0))
        .map((s) => ({
          points: s.points.map(([px, py, p]) => [(px - x) * f, bottom + (py - y - h) * f, p] as Pt),
          times: s.times?.length === s.points.length ? s.times : undefined,
          size,
          pressure: s.pressure,
          color,
        })),
    });
  }
  // Modellens egna linjer bara där hennes egna bokstäver saknas.
  for (const d of input.drawn) {
    const char = normalizeText(d.char);
    if ([...char].length !== 1 || glyphs.has(char)) continue;
    const k = cap / 100;
    const lines = d.strokes.map(smoothLine).filter((l) => l.length && l.every(([a, b]) => Number.isFinite(a) && Number.isFinite(b)));
    if (!lines.length) continue;
    const b = boundsOf(lines.flat().map(([a, c]) => [a, c, 0.5]));
    if (b.h > 250 || b.w > 300) continue;
    add(char, {
      w: b.w * k,
      strokes: lines.map((l) => ({
        points: l.map(([a, c]) => [(a - b.x) * k, (c - 100) * k, 0.5] as Pt),
        size,
        pressure,
        color,
      })),
    });
  }

  const swapCase = (c: string) => (c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase());
  const missing = [...new Set([...text].filter((c) => !/\s/.test(c) && !glyphs.has(c) && !glyphs.has(swapCase(c))))];
  const lineH = cap * 1.8;
  const gap = cap * 0.16;
  const space = cap * 0.5;
  const used = new Map<string, number>();
  const strokes: NewStroke[] = [];
  const next = (c: string): Glyph | undefined => {
    const list = glyphs.get(c) ?? glyphs.get(swapCase(c));
    if (!list) return undefined;
    // Turas om mellan hennes varianter av samma bokstav, som när man skriver.
    const n = used.get(c) ?? 0;
    used.set(c, n + 1);
    return list[n % list.length];
  };

  let line = 0;
  let maxW = 0;
  for (const row of text.split("\n")) {
    let x = 0;
    for (const word of row.split(/ +/).filter(Boolean)) {
      const parts = [...word].map(next).filter((g): g is Glyph => !!g);
      const w = parts.reduce((sum, g) => sum + g.w + gap, -gap);
      if (x > 0 && x + space + w > input.maxWidth) {
        x = 0;
        line++;
      } else if (x > 0) x += space;
      for (const g of parts) {
        if (x > 0 && x + g.w > input.maxWidth) {
          x = 0;
          line++;
        }
        const baseline = line * lineH;
        for (const s of g.strokes) {
          strokes.push({ ...s, points: s.points.map(([px, py, p]) => [px + x, py + baseline, p] as Pt) });
        }
        maxW = Math.max(maxW, x + g.w);
        x += g.w + gap;
      }
      x -= gap;
    }
    line++;
  }
  if (!strokes.length) return { strokes, w: 0, h: 0, missing };
  const b = strokes.map((s) => boundsOf(s.points, s.size / 2)).reduce(unionBox);
  return {
    strokes: strokes.map((s) => ({ ...s, points: s.points.map(([x, y, p]) => [x - b.x, y - b.y, p] as Pt) })),
    w: b.w,
    h: b.h,
    missing,
  };
}

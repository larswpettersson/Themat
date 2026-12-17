import { decodePoints, decodeTimes, encodePoints, encodeTimes } from "./inkCodec";
import type { Box, El, Explain, Notebook, Page, StrokeEl } from "./types";

/**
 * Filformatet för ett block. Version 2 sparar penndragens punkter och tider som
 * kompakta strängar (se inkCodec). Version 1 (utan formatVersion) hade punkterna
 * som decimaltal och läses fortfarande. I minnet ser blocket alltid likadant ut.
 */
export const FORMAT_VERSION = 2;

/** Ett penndrag som det står i filen. */
type StoredStroke = Omit<StrokeEl, "points" | "times"> & { pts: string; tms?: string };
type StoredEl = Exclude<El, StrokeEl> | StoredStroke;
export interface StoredPage {
  id: string;
  elements: StoredEl[];
  erased?: StoredStroke[];
  explain?: Explain;
}
export type StoredNotebook = Omit<Notebook, "pages"> & { formatVersion: number; pages: StoredPage[] };

const r1 = (n: number) => Math.round(n * 10) / 10;
const roundBox = (b: Box): Box => ({ x: r1(b.x), y: r1(b.y), w: r1(b.w), h: r1(b.h) });

function encodeStroke(s: StrokeEl): StoredStroke {
  const { points, times, ...rest } = s;
  const out: StoredStroke = { ...rest, bbox: roundBox(s.bbox), pts: encodePoints(points, s.pressure) };
  if (times?.length === points.length) out.tms = encodeTimes(times);
  return out;
}

function decodeStroke(raw: StrokeEl | StoredStroke): StrokeEl {
  if (!("pts" in raw)) return raw; // version 1
  const { pts, tms, ...rest } = raw;
  const s: StrokeEl = { ...rest, points: decodePoints(pts, raw.pressure) };
  if (tms) s.times = decodeTimes(tms);
  return s;
}

export function encodePage(p: Page): StoredPage {
  const out: StoredPage = {
    id: p.id,
    elements: p.elements.map((e) => (e.type === "stroke" ? encodeStroke(e) : e)),
  };
  if (p.erased?.length) out.erased = p.erased.map(encodeStroke);
  if (p.explain) out.explain = p.explain;
  return out;
}

export function decodePage(raw: StoredPage | Page): Page {
  const out: Page = {
    id: raw.id,
    elements: (raw.elements as (El | StoredEl)[]).map((e) =>
      e.type === "stroke" ? decodeStroke(e as StrokeEl | StoredStroke) : (e as El),
    ),
  };
  if (raw.erased?.length) out.erased = (raw.erased as (StrokeEl | StoredStroke)[]).map(decodeStroke);
  if (raw.explain) out.explain = raw.explain;
  return out;
}

export function encodeNotebook(nb: Notebook): StoredNotebook {
  return { ...nb, formatVersion: FORMAT_VERSION, pages: nb.pages.map(encodePage) };
}

/** Läser version 1 och 2. Kastar inte på okända fält; de följer med. */
export function decodeNotebook(raw: StoredNotebook | Notebook): Notebook {
  const { formatVersion: _v, ...rest } = raw as StoredNotebook;
  void _v;
  return { ...(rest as Omit<StoredNotebook, "formatVersion">), pages: raw.pages.map(decodePage) } as Notebook;
}

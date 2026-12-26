import { boundsOf, boxesOverlap, clusterBoxes, unionBox } from "../geometry";
import type { Lasso, Box, HintEl, ImageEl, Page, StrokeEl } from "../types";

// Bygger den spatiala JSON-beskrivningen som skickas tillsammans med bilden.
// Elevens drag, uppgiftsbilder och AI:ns egna anteckningar hålls strikt isär
// med hjälp av meta.author. Koordinaterna skalas till bildens pixlar.

const scaleBox = (b: Box, s: number, o = { x: 0, y: 0 }): Box => ({
  x: Math.round((b.x - o.x) * s),
  y: Math.round((b.y - o.y) * s),
  w: Math.round(b.w * s),
  h: Math.round(b.h * s),
});

export interface CanvasContext {
  image_size: { w: number; h: number };
  student_regions: { bbox: Box; strokes: number; new: boolean; in_focus?: boolean }[];
  task_images: { id: string; bbox: Box }[];
  ai_notes: { text: string; bbox: Box; target: Box; round: number; dimmed: boolean }[];
  /** Text som AI:n skrivit på sidan i elevens handstil. Inte elevens arbete. */
  ai_written?: { bbox: Box; in_focus?: boolean }[];
  /** Finns bara när eleven har ringat in ett område med lasso. */
  focus?: { bbox: Box; areas?: Box[] };
}

export function buildContext(
  page: Page,
  scale: number,
  imageSize: { w: number; h: number },
  lastAskAt: number,
  lasso?: Pick<Lasso, "areas" | "ids">,
  /** Utsnittets hörn på sidan. Allt utanför utsnittet utelämnas. */
  offset = { x: 0, y: 0 },
): CanvasContext {
  const view: Box = { x: offset.x, y: offset.y, w: imageSize.w / scale, h: imageSize.h / scale };
  const inView = (b: Box) => boxesOverlap(b, view);
  const sb = (b: Box) => scaleBox(b, scale, offset);
  const strokes = page.elements.filter(
    (e): e is StrokeEl => e.type === "stroke" && e.meta.author === "student",
  );
  const images = page.elements.filter((e): e is ImageEl => e.type === "image" && e.meta.author === "task");
  const hints = page.elements.filter((e): e is HintEl => e.type === "hint" && e.meta.author === "ai");

  const focused = new Set(lasso?.ids);
  const regionsFor = (inFocus: boolean) =>
    clusterBoxes(
      strokes
        .filter((s) => focused.has(s.id) === inFocus)
        .map((s) => ({ box: s.bbox, createdAt: s.meta.createdAt, inFocus })),
      18,
    );
  // Det markerade och resten blir aldrig samma region: frågan gäller bara det markerade.
  const regions = [...regionsFor(true), ...regionsFor(false)].sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x);
  const written = clusterBoxes(
    page.elements.flatMap((e) =>
      e.type === "stroke" && e.meta.author === "ai" && inView(e.bbox) ? [{ box: e.bbox, inFocus: focused.has(e.id) }] : [],
    ),
    18,
  );
  const areas = lasso?.areas.map((a) => sb(boundsOf(a.map(([x, y]) => [x, y, 0.5])))) ?? [];

  return {
    image_size: imageSize,
    student_regions: regions.filter((r) => inView(r.box)).map((r) => ({
      bbox: sb(r.box),
      strokes: r.items.length,
      new: r.items.some((i) => i.createdAt > lastAskAt),
      ...(lasso ? { in_focus: r.items.some((i) => i.inFocus) } : {}),
    })),
    task_images: images.filter((i) => inView(i.box)).map((i) => ({ id: i.id, bbox: sb(i.box) })),
    ai_notes: hints.filter((h) => inView(h.box) || inView(h.target)).map((h) => ({
      text: h.text,
      bbox: sb(h.box),
      target: sb(h.target),
      round: h.meta.round,
      dimmed: h.dimmed,
    })),
    ...(written.length
      ? {
          ai_written: written.map((r) => ({
            bbox: sb(r.box),
            ...(lasso ? { in_focus: r.items.some((i) => i.inFocus) } : {}),
          })),
        }
      : {}),
    ...(areas.length
      ? { focus: { bbox: areas.reduce(unionBox), ...(areas.length > 1 ? { areas } : {}) } }
      : {}),
  };
}

/** Regioner av skriften (elevens och AI-skriven) i sidans koordinater – används som hinder vid placering. */
export function studentRegions(page: Page): Box[] {
  const strokes = page.elements.filter((e): e is StrokeEl => e.type === "stroke");
  return clusterBoxes(strokes.map((s) => ({ box: s.bbox })), 8).map((r) => r.box);
}

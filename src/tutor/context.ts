import { boundsOf, boxesOverlap, clusterBoxes, strokeInLasso } from "../geometry";
import type { Box, HintEl, ImageEl, Page, StrokeEl } from "../types";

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
  /** Finns bara när eleven har ringat in ett område med lasso. */
  focus?: { bbox: Box };
}

export function buildContext(
  page: Page,
  scale: number,
  imageSize: { w: number; h: number },
  lastAskAt: number,
  lasso?: [number, number][],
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

  const regions = clusterBoxes(
    strokes.map((s) => ({
      box: s.bbox,
      createdAt: s.meta.createdAt,
      inFocus: lasso ? strokeInLasso(s.points, lasso) : false,
    })),
    18,
  );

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
    ...(lasso ? { focus: { bbox: sb(boundsOf(lasso.map(([x, y]) => [x, y, 0.5]))) } } : {}),
  };
}

/** Regioner av elevens skrift i sidans koordinater – används som hinder vid placering. */
export function studentRegions(page: Page): Box[] {
  const strokes = page.elements.filter((e): e is StrokeEl => e.type === "stroke");
  return clusterBoxes(strokes.map((s) => ({ box: s.bbox })), 8).map((r) => r.box);
}

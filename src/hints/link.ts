import { boxesOverlap, unionBox } from "../geometry";
import type { Box, El, HintEl, ImageEl, StrokeEl } from "../types";

// Vilket objekt ett tips hör till. Tipset minns dragen (eller bilden) det
// beskriver, så att länken och markeringen följer med när objektet flyttas.

/** Så långt utanför målrutan letas det, när handledarens ruta är lite för snäv. */
const NEAR = 16;

const boxOf = (e: El): Box => (e.type === "stroke" ? e.bbox : e.box);

/** Dragen som målet pekar på, annars bilden under det. Tomt: målet är en plats på papperet. */
export function linkTargets(elements: El[], target: Box): string[] {
  const strokes = elements.filter((e): e is StrokeEl => e.type === "stroke");
  const inside = strokes.filter((s) => {
    const x = s.bbox.x + s.bbox.w / 2;
    const y = s.bbox.y + s.bbox.h / 2;
    return x >= target.x && x <= target.x + target.w && y >= target.y && y <= target.y + target.h;
  });
  if (inside.length) return inside.map((s) => s.id);
  const touching = strokes.filter((s) => boxesOverlap(s.bbox, target));
  if (touching.length) return touching.map((s) => s.id);
  const image = elements.findLast((e): e is ImageEl => e.type === "image" && boxesOverlap(e.box, target));
  if (image) return [image.id];
  return strokes.filter((s) => boxesOverlap(s.bbox, target, NEAR)).map((s) => s.id);
}

/** Det tipset beskrev finns inte längre: då ritas varken länk eller markering. */
export const isLoose = (hint: HintEl, elements: El[]): boolean =>
  !!hint.targetIds?.length && !elements.some((e) => hint.targetIds!.includes(e.id));

const same = (a: Box, b: Box) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

const near = (a: Box, b: Box) =>
  Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01 && Math.abs(a.w - b.w) < 0.01 && Math.abs(a.h - b.h) < 0.01;

/** Samma ställe i rutan b som p hade i rutan a. */
const mapInto = (p: Box, a: Box, b: Box): Box => {
  const kx = b.w / a.w;
  const ky = b.h / a.h;
  return { x: b.x + (p.x - a.x) * kx, y: b.y + (p.y - a.y) * ky, w: p.w * kx, h: p.h * ky };
};

function movedTarget(target: Box, before: El[], after: El[]): Box | null {
  const now = new Map(after.map((e) => [e.id, e]));
  const pairs = before.flatMap((e) => {
    const a = now.get(e.id);
    return a ? [{ from: boxOf(e), to: boxOf(a) }] : [];
  });
  if (pairs.every((p) => same(p.from, p.to))) return null;
  const from = pairs.map((p) => p.from).reduce(unionBox);
  const to = pairs.map((p) => p.to).reduce(unionBox);
  const together = pairs.every((p) => near(mapInto(p.from, from, to), p.to));
  // Flyttades eller skalades allt tillsammans gör målet likadant. Annars blir det rutan runt alla delarna.
  return together ? mapInto(target, from, to) : to;
}

/** Låt tipsens mål följa med när element har flyttats eller skalats från before till after. */
export function followTargets(before: El[], after: El[]): El[] {
  const old = new Map(before.map((e) => [e.id, e]));
  return after.map((e) => {
    const was = old.get(e.id);
    if (e.type !== "hint" || was?.type !== "hint") return e;
    // Tips från äldre block får sin koppling första gången något flyttas.
    const targetIds = was.targetIds ?? linkTargets(before, was.target);
    const target = movedTarget(was.target, before.filter((b) => targetIds.includes(b.id)), after);
    const dx = e.box.x - was.box.x;
    const dy = e.box.y - was.box.y;
    if (!target && !dx && !dy) return e;
    const to = target ?? was.target;
    const together = Math.abs(to.x - was.target.x - dx) < 0.01 && Math.abs(to.y - was.target.y - dy) < 0.01;
    return { ...e, targetIds, target: to, ...(together ? {} : { moved: true }) };
  });
}

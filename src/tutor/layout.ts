import { correctBox, correctSide } from "../hints/markup";
import { placeHint } from "../hints/placement";
import { bubbleBox, bubbleSize } from "../hints/bubble";
import { linkTargets } from "../hints/link";
import { wrapText } from "../hints/wrap";
import { boxesOverlap, clampBox, unionBox } from "../geometry";
import {
  HINT_BUBBLE_PAD,
  HINT_LINE_HEIGHT,
  HINT_MAX_WIDTH,
  PAGE_H,
  PAGE_W,
  type Box,
  type HintEl,
  type Page,
  type StrokeEl,
} from "../types";
import { studentRegions } from "./context";
import type { TutorNote } from "./prompt";

const MAX_NOTES = 2;

/**
 * Gör om handledarens svar till låsta AI-element på sidan: skalar målrutan till
 * sidans koordinater, radbryter texten och hittar en plats som inte krockar med
 * elevens skrift, uppgiftsbilder eller tidigare anteckningar.
 */
export function layoutNotes(
  notes: TutorNote[],
  page: Page,
  scale: number,
  round: number,
  measure: (s: string) => number,
  makeId: () => string,
): HintEl[] {
  const pageBox: Box = { x: 0, y: 0, w: PAGE_W, h: PAGE_H };
  const regions = studentRegions(page);
  const strokes = page.elements.filter((e): e is StrokeEl => e.type === "stroke");
  /** Handledarens bubblor och R. */
  const taken: Box[] = page.elements.flatMap((e) =>
    e.type !== "hint" ? [] : e.markup === "correct" ? [bubbleBox(e.box), correctBox(e.target, e.markSide)] : [bubbleBox(e.box)],
  );
  const pictures = page.elements.flatMap((e) => (e.type === "image" ? [e.box] : []));
  const now = Date.now();
  const groupId = makeId();
  const out: HintEl[] = [];

  for (const note of notes.slice(0, MAX_NOTES)) {
    const text = note.text.trim();
    if (!text) continue;
    const t = note.target;
    const target = clampBox(
      { x: t.x / scale, y: t.y / scale, w: Math.max(4, t.w / scale), h: Math.max(4, t.h / scale) },
      pageBox,
    );
    const lines = wrapText(text, HINT_MAX_WIDTH, measure);
    const w = Math.ceil(Math.max(...lines.map(measure))) + 4;
    const h = lines.length * HINT_LINE_HEIGHT + 4;
    // Placera i förhållande till hela raden som målet ingår i, så att en lite för
    // snäv målruta från modellen inte leder till att tipset hamnar mitt i raden.
    const anchor = regions.filter((r) => boxesOverlap(r, target)).reduce(unionBox, target);
    const markSide = note.markup === "correct" ? correctSide(target, strokes, [...taken, ...pictures]) : undefined;
    // Bubblan ska inte täcka R:et.
    if (markSide) taken.push(correctBox(target, markSide));
    const placed = placeHint(
      bubbleSize(w, h),
      anchor,
      [...regions, ...pictures, ...taken],
      { w: PAGE_W, h: PAGE_H },
    );
    const box = { x: placed.x + HINT_BUBBLE_PAD, y: placed.y + HINT_BUBBLE_PAD, w, h };
    taken.push(placed);
    out.push({
      id: makeId(),
      type: "hint",
      meta: { author: "ai", hintGroupId: groupId, round, createdAt: now },
      text,
      lines,
      box,
      target,
      targetIds: linkTargets(page.elements, target),
      markup: note.markup,
      ...(markSide ? { markSide } : {}),
      dimmed: false,
    });
  }
  return out;
}

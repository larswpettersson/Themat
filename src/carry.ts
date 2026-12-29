import { clampHint } from "./hints/bubble";
import { followTargets, linkTargets } from "./hints/link";
import { resolve } from "./explain/order";
import { frameOf } from "./selection";
import { moveStroke } from "./shapes";
import { unionBox } from "./geometry";
import { PAGE_H, PAGE_W, type Box, type El, type Explain, type HintEl, type Page } from "./types";

/*
 * Det valda dras över sidan, eller till en annan sida. Medan det dras ligger
 * det kvar på sin egen sida i blocket och får sticka ut utanför den. Först när
 * det släpps flyttas det, och då hamnar allt innanför kanten på en enda sida.
 */

/** Så långt innanför kanten snäpper det som annars hade stuckit ut. */
const EDGE = 8;

const shift = (b: Box, dx: number, dy: number): Box => ({ ...b, x: b.x + dx, y: b.y + dy });

const shiftEl = (e: El, dx: number, dy: number): El =>
  e.type === "stroke" ? moveStroke(e, dx, dy) : { ...e, box: shift(e.box, dx, dy) };

/** Flytten (dx, dy), ändrad så att rutan hamnar innanför sidans kanter. Det som är större än sidan får täcka den. */
export function snapInside(box: Box, dx: number, dy: number): [number, number] {
  const along = (at: number, size: number, d: number, max: number) => {
    const to = at + d;
    const edge = Math.max(0, Math.min(EDGE, (max - size) / 2));
    if (size > max) return Math.max(max - size, Math.min(0, to)) - at;
    if (to < 0) return edge - at;
    return to + size > max ? max - edge - size - at : d;
  };
  return [along(box.x, box.w, dx, PAGE_W), along(box.y, box.h, dy, PAGE_H)];
}

/** Rutan runt elementen. null om inget av dem finns kvar. */
export function boundsOfIds(elements: El[], ids: Set<string>): Box | null {
  const boxes = elements.filter((e) => ids.has(e.id)).map(frameOf);
  return boxes.length ? boxes.reduce(unionBox) : null;
}

/** Elementen med platserna de hade i before. Det som kommit till sedan dess, till exempel ett nytt tips, är kvar. */
export function putBack(now: El[], before: El[]): El[] {
  const old = new Map(before.map((e) => [e.id, e]));
  return now.map((e) => {
    const was = old.get(e.id);
    if (e.type !== "hint" || was?.type !== "hint") return was ?? e;
    const { box, target, targetIds, moved } = was;
    return { ...e, box, target, targetIds, moved };
  });
}

/** Flytta elementen på sidan. Tipsens mål följer med det de beskriver. */
export function shiftOnPage(elements: El[], ids: Set<string>, dx: number, dy: number): El[] {
  // En förklaringsruta som flyttas ensam får en linje till det den handlar om.
  const alone = elements.every((e) => !ids.has(e.id) || e.type === "hint");
  return followTargets(
    elements,
    elements.map((e) => {
      if (!ids.has(e.id)) return e;
      const to = shiftEl(e, dx, dy);
      return to.type === "hint" && alone ? { ...to, moved: true } : to;
    }),
  );
}

/** Tipset på den nya sidan. Hela bubblan ska få plats där. */
function hintAlong(h: HintEl, targetIds: string[], dx: number, dy: number): HintEl {
  const box = clampHint(h.box, h.box.x + dx, h.box.y + dy);
  const pushed = Math.abs(box.x - h.box.x - dx) > 0.01 || Math.abs(box.y - h.box.y - dy) > 0.01;
  return { ...h, box, targetIds, target: shift(h.target, dx, dy), ...(pushed ? { moved: true } : {}) };
}

/** Explanogrammens steg och beskrivningar när dragen i moved byter sida. De läggs sist på den nya sidan. */
function moveExplain(from: Page, to: Page, moved: Set<string>): { from?: Explain; to?: Explain } {
  if (!from.explain && !to.explain) return {};
  const alive = new Set(from.elements.map((e) => e.id));
  const split = <T extends { ids: string[]; title?: string }>(steps: T[]) => ({
    left: steps.map((s) => ({ ...s, ids: s.ids.filter((id) => !moved.has(id)) })).filter((s) => s.ids.length),
    taken: steps.flatMap((s) => {
      const ids = s.ids.filter((id) => moved.has(id));
      // Rubriken följer med när hela steget gör det.
      return ids.length ? [{ ...s, ids, title: ids.length === s.ids.filter((id) => alive.has(id)).length ? s.title : undefined }] : [];
    }),
  });
  const steps = split(resolve(from));
  const hidden = split(from.explain?.hidden ?? []);
  // En fras följer med när alla dess drag gör det. Annars stannar den hos dragen som är kvar.
  const goes = (ids: string[]) => {
    const here = ids.filter((id) => alive.has(id));
    return here.length > 0 && here.every((id) => moved.has(id));
  };
  const said = from.explain?.narration ?? [];
  const updatedAt = Date.now();
  const all = [...resolve(to), ...steps.taken];
  const narration = [...(to.explain?.narration ?? []), ...said.filter((p) => goes(p.ids))];
  const away = [...(to.explain?.hidden ?? []), ...hidden.taken.map((h) => ({ ...h, at: all.length }))];
  return {
    from: from.explain && { ...from.explain, steps: steps.left, hidden: hidden.left, narration: said.filter((p) => !goes(p.ids)), updatedAt },
    // Bara ordningens ursprung ärvs. Annat, till exempel ett sparat ljud, hör till den gamla sidan.
    to: { ...(to.explain ?? { by: from.explain!.by }), steps: all, hidden: away, narration, updatedAt },
  };
}

/**
 * Flytta elementen från en sida till en annan. (dx, dy) är från platsen på den
 * gamla sidan till platsen på den nya. Allt behåller tid och upphovsperson, och
 * räknas inte som suddat. Ett tips följer med när allt det handlar om gör det.
 */
export function moveToPage(from: Page, to: Page, ids: Set<string>, dx: number, dy: number): { from: Page; to: Page } {
  const gone = new Set(ids);
  const arrived: El[] = [];
  for (const e of from.elements) {
    if (e.type !== "hint") {
      if (ids.has(e.id)) arrived.push(shiftEl(e, dx, dy));
      continue;
    }
    const targetIds = e.targetIds ?? linkTargets(from.elements, e.target);
    const about = from.elements.filter((t) => targetIds.includes(t.id));
    if (!ids.has(e.id) && !(about.length && about.every((t) => ids.has(t.id)))) continue;
    gone.add(e.id);
    arrived.push(hintAlong(e, targetIds, dx, dy));
  }
  const strokes = new Set(from.elements.flatMap((e) => (e.type === "stroke" && gone.has(e.id) ? [e.id] : [])));
  const explain = strokes.size ? moveExplain(from, to, strokes) : {};
  return {
    from: { ...from, elements: from.elements.filter((e) => !gone.has(e.id)), ...(explain.from ? { explain: explain.from } : {}) },
    to: { ...to, elements: [...to.elements, ...arrived], ...(explain.to ? { explain: explain.to } : {}) },
  };
}

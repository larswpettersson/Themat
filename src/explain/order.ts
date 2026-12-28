import { boxesOverlap, clusterBoxes } from "../geometry";
import { spokenText } from "../spoken";
import type { Box, Explain, ExplainStep, Page, Phrase, StrokeEl } from "../types";

/*
 * Explanogrammets ordning och tidslinje. Bara det som står kvar på sidan spelas
 * upp: suddade drag (page.erased) och det som gjorts om kommer aldrig med.
 */

/** Paus som börjar ett nytt steg i skrivordningen. */
const STEP_PAUSE_MS = 3000;
/** Ett drag så här långt från förra steget börjar också ett nytt steg. */
const STEP_DISTANCE = 120;
/** Pauser i uppspelningen. De verkliga pauserna används inte. */
export const GAP_STROKE_MS = 150;
export const GAP_STEP_MS = 800;
/** Drag utan tidsstämplar ritas i den här takten. */
const MS_PER_POINT = 8;
const MAX_STROKE_MS = 3000;

/** Allt som är skrivet på sidan, även text som AI:n skrivit åt eleven. */
export const pageStrokes = (page: Page): StrokeEl[] => page.elements.filter((e): e is StrokeEl => e.type === "stroke");

const startOf = (s: StrokeEl) => s.t0 ?? s.meta.createdAt;
const endOf = (s: StrokeEl) => startOf(s) + (s.times?.at(-1) ?? 0);

/** Skrivordningen, i steg som delas vid längre pauser eller när hon börjar på ett annat ställe. */
export function timeOrder(page: Page): ExplainStep[] {
  const strokes = [...pageStrokes(page)].sort((a, b) => startOf(a) - startOf(b));
  const steps: ExplainStep[] = [];
  let box: Box | null = null;
  let prevEnd = -Infinity;
  for (const s of strokes) {
    const far = box && !boxesOverlap(box, s.bbox, STEP_DISTANCE);
    if (!steps.length || startOf(s) - prevEnd > STEP_PAUSE_MS || far) {
      steps.push({ ids: [] });
      box = null;
    }
    steps.at(-1)!.ids.push(s.id);
    box = box ? union(box, s.bbox) : { ...s.bbox };
    prevEnd = Math.max(prevEnd, endOf(s));
  }
  return steps;
}

function union(a: Box, b: Box): Box {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}

/** Drag som är borttagna ur uppspelningen men finns kvar på sidan. */
export const hiddenIds = (page: Page): Set<string> => new Set(page.explain?.hidden?.flatMap((h) => h.ids));

/** Ta bort steg ur uppspelningen. */
export function hideSteps(page: Page, indexes: number[]): Explain {
  const steps = resolve(page);
  const gone = new Set(indexes);
  // at är platsen när stegen före redan är borta, som om de togs bort ett i taget uppifrån.
  const removed = steps.flatMap((s, i) => (gone.has(i) ? [{ s, i }] : [])).map(({ s, i }, n) => ({ ...s, at: i - n }));
  return {
    ...page.explain,
    steps: steps.filter((_, i) => !gone.has(i)),
    hidden: [...(page.explain?.hidden ?? []), ...removed],
    by: "edited",
    updatedAt: Date.now(),
  };
}

/** Ta tillbaka alla borttagna steg, på platserna de hade. */
export function showHidden(page: Page): Explain {
  const steps: ExplainStep[] = resolve(page);
  // Baklänges: det som togs bort sist läggs tillbaka först.
  for (const { at, ...st } of [...(page.explain?.hidden ?? [])].reverse()) {
    steps.splice(Math.min(at, steps.length), 0, st);
  }
  return { ...page.explain, steps, hidden: undefined, by: "edited", updatedAt: Date.now() };
}

/** Lägg nya drag direkt efter ett annat, i samma steg. after = null: före allt annat. */
export function insertAfter(page: Page, after: string | null, ...ids: string[]): Explain {
  const steps = resolve(page).map((s) => ({ ...s, ids: [...s.ids] }));
  const st = after === null ? steps[0] : steps.find((s) => s.ids.includes(after));
  if (st) st.ids.splice(after === null ? 0 : st.ids.indexOf(after) + 1, 0, ...ids);
  else steps.push({ ids });
  return { ...page.explain, steps, by: page.explain?.by ?? "edited", updatedAt: Date.now() };
}

/** Lägg nya drag sist i ett steg (det som ritas medan man berättar). */
export function addToStep(page: Page, index: number, ...ids: string[]): Explain {
  const steps = resolve(page).map((s) => ({ ...s, ids: [...s.ids] }));
  const st = steps[Math.min(index, steps.length - 1)];
  if (st) st.ids.push(...ids);
  else steps.push({ ids });
  return { ...page.explain, steps, by: page.explain?.by ?? "edited", updatedAt: Date.now() };
}

/**
 * Ordningen som gäller nu: den sparade, utan drag som inte längre finns, och med
 * nya drag sist i skrivordning. Utan sparad ordning: skrivordningen.
 */
export function resolve(page: Page): ExplainStep[] {
  const saved = page.explain;
  if (!saved) return timeOrder(page);
  const alive = new Set(pageStrokes(page).map((s) => s.id));
  const seen = hiddenIds(page);
  const steps = saved.steps
    .map((st) => ({ ...st, ids: st.ids.filter((id) => alive.has(id) && !seen.has(id) && seen.add(id)) }))
    .filter((st) => st.ids.length);
  const rest = timeOrder(page)
    .map((st) => ({ ...st, ids: st.ids.filter((id) => !seen.has(id)) }))
    .filter((st) => st.ids.length);
  return [...steps, ...rest];
}

export const explainOf = (steps: ExplainStep[], by: Explain["by"]): Explain => ({ steps, by, updatedAt: Date.now() });

export interface Scheduled {
  stroke: StrokeEl;
  step: number;
  start: number;
  dur: number;
  /** Punkternas tider från dragets början, i uppspelningens ms. */
  times: number[];
}

export interface Cue {
  text: string;
  start: number;
  end: number;
  /** Dragen frasen hör till. */
  ids: string[];
  /** Steget den läses i. */
  step: number;
}

export interface Timeline {
  items: Scheduled[];
  /** När varje steg börjar. */
  stepStarts: number[];
  /** Fraserna i den ordning de läses upp. Längden är ungefärlig; Narrator rättar till den när rösten läser. */
  cues: Cue[];
  total: number;
}

/** Ungefär hur lång tid en fras tar att läsa upp. */
export const phraseMs = (text: string): number => 500 + 65 * spokenText(text).length;
/** Pausen efter en fras: kort inom ett steg, längre före nästa steg så att man hinner titta. */
export const GAP_PHRASE_MS = 300;
export const GAP_TALK_MS = 600;

/**
 * Tidslinjen: varje drag med sin egen inspelade rörelse, korta pauser emellan.
 * En fras börjar när dess första drag ritas, och inget drag i nästa fras börjar
 * förrän den förra är uppläst. pace: röstens tempo, se pace.ts.
 */
export function schedule(page: Page, steps: ExplainStep[], phrases: Phrase[] = [], pace = 1): Timeline {
  const byId = new Map(pageStrokes(page).map((s) => [s.id, s]));
  const items: Scheduled[] = [];
  const stepStarts: number[] = [];
  const cues: Cue[] = [];
  // Varje drag väntar på högst en fras. Fraser utan egna drag läses efter draget de hör till.
  const owner = new Map<string, number>();
  const after = new Map<string, number[]>();
  phrases.forEach((p, i) => {
    const own = p.ids.filter((id) => !owner.has(id));
    own.forEach((id) => owner.set(id, i));
    if (!own.length && p.ids.length) after.set(p.ids[0], [...(after.get(p.ids[0]) ?? []), i]);
  });
  const started = new Set<number>();
  const cue = (i: number, at: number, step: number) => {
    const last = cues.at(-1);
    const start = Math.max(at, last ? last.end + (last.step === step ? GAP_PHRASE_MS : GAP_TALK_MS) : 0);
    const end = start + phraseMs(phrases[i].text) * pace;
    started.add(i);
    cues.push({ text: phrases[i].text, start, end, ids: phrases[i].ids, step });
    return start;
  };

  let t = 0;
  steps.forEach((st, si) => {
    if (si > 0) t += GAP_STEP_MS - GAP_STROKE_MS;
    let first = true;
    for (const id of st.ids) {
      const s = byId.get(id);
      if (!s) continue;
      const p = owner.get(id);
      if (p !== undefined && !started.has(p)) {
        // Samma paus mellan fraserna även när det är pennan som blir klar sist.
        const pause = !first && cues.length ? GAP_PHRASE_MS - GAP_STROKE_MS : 0;
        t = cue(p, t + pause, si);
      }
      if (first) stepStarts.push(t);
      first = false;
      let times = s.times?.length === s.points.length ? s.times : s.points.map((_, i) => i * MS_PER_POINT);
      const raw = times.at(-1) ?? 0;
      if (raw > MAX_STROKE_MS) times = times.map((x) => (x * MAX_STROKE_MS) / raw);
      const dur = Math.max(times.at(-1) ?? 0, 1);
      items.push({ stroke: s, step: si, start: t, dur, times });
      for (const i of after.get(id) ?? []) cue(i, t + dur, si);
      t += dur + GAP_STROKE_MS;
    }
    if (first) stepStarts.push(t);
  });
  return { items, stepStarts, cues, total: Math.max(0, t - GAP_STROKE_MS, cues.at(-1)?.end ?? 0) };
}

/** Frasen som visas som undertext vid tiden t. Den står kvar tills nästa börjar. */
export const cueAt = (tl: Timeline, t: number): Cue | undefined => tl.cues.findLast((c) => c.start <= t);

/** Hur många punkter av draget som syns vid tiden t (0 = inget, alla = klart). */
export function visiblePoints(it: Scheduled, t: number): number {
  if (t < it.start) return 0;
  if (t >= it.start + it.dur) return it.times.length;
  const local = t - it.start;
  let n = 0;
  while (n < it.times.length && it.times[n] <= local) n++;
  return n;
}

/** Steget som pågår vid tiden t. */
export const stepAt = (tl: Timeline, t: number): number => {
  let i = 0;
  while (i + 1 < tl.stepStarts.length && tl.stepStarts[i + 1] <= t) i++;
  return i;
};

/** Där man står när det är pausat: draget som senast började ritas, och dess steg. null = före allt annat. */
export function pausedAt(tl: Timeline, t: number): { after: string | null; step: number } {
  const last = tl.items.findLast((it) => it.start < t);
  return { after: last?.stroke.id ?? null, step: last?.step ?? 0 };
}

/** Efter vilket drag tiden ska stå. step: sist i dragets steg. "end": efter allt. */
export type Land = "end" | { id: string; step?: boolean };

/** Tiden i en ny tidslinje, så att man står kvar efter samma drag, eller vid land. */
export function moveTime(old: Timeline, t: number, tl: Timeline, land: Land | null): number {
  const after = (it: Scheduled | undefined) => (it ? it.start + it.dur : 0);
  if (land === "end") return tl.total;
  if (land) {
    const it = tl.items.find((i) => i.stroke.id === land.id);
    if (it) return after(land.step ? tl.items.findLast((i) => i.step === it.step) : it);
  }
  if (old === tl) return Math.min(t, tl.total);
  if (t >= old.total) return tl.total;
  const now = new Map(tl.items.map((it) => [it.stroke.id, it]));
  return after(now.get(old.items.findLast((it) => it.start < t && now.has(it.stroke.id))?.stroke.id ?? ""));
}

/** Tiden i en ny tidslinje medan det spelas: samma ställe i samma drag, så att inget ritas om. */
export function keepPlaying(old: Timeline, t: number, tl: Timeline): number {
  const it = old.items.findLast((i) => i.start <= t);
  const now = it && tl.items.find((i) => i.stroke.id === it.stroke.id);
  return Math.min(now ? t + now.start - it.start : t, tl.total);
}

/** Steget man står på: det valda i ordningen, annars det som pågår vid tiden t. */
export function currentStep(at: { tl: Timeline; t: number; selected: string | null }, steps: ExplainStep[]): number {
  const i = at.selected === null ? -1 : steps.findIndex((s) => s.ids.includes(at.selected!));
  return i >= 0 ? i : stepAt(at.tl, at.t);
}

/** Regioner (grupper av drag som hör ihop) som handledaren ordnar. */
export interface Region {
  id: string;
  box: Box;
  ids: string[];
}

/** only: bara de dragen, annars alla som inte är borttagna ur uppspelningen. */
export function regionsOf(page: Page, only?: Set<string>): Region[] {
  const hidden = hiddenIds(page);
  return clusterBoxes(
    pageStrokes(page).filter((s) => (only ? only.has(s.id) : !hidden.has(s.id))).map((s) => ({ box: s.bbox, id: s.id, t: startOf(s) })),
    18,
  ).map((g, i) => ({ id: `r${i + 1}`, box: g.box, ids: g.items.sort((a, b) => a.t - b.t).map((x) => x.id) }));
}

/** Handledarens steg (med regioner) till steg med drag. Regioner som inte nämns hamnar sist via resolve. */
export function stepsFromRegions(regions: Region[], aiSteps: { title?: string; regions: string[] }[]): ExplainStep[] {
  const byId = new Map(regions.map((r) => [r.id, r]));
  const used = new Set<string>();
  return aiSteps
    .map((st) => ({
      title: st.title?.trim() || undefined,
      ids: st.regions.flatMap((rid) => {
        const r = byId.get(rid);
        if (!r || used.has(rid)) return [];
        used.add(rid);
        return r.ids;
      }),
    }))
    .filter((st) => st.ids.length);
}

/** Nuvarande ordning uttryckt i regioner, för att handledaren ska kunna ändra i den. */
export function stepsAsRegions(regions: Region[], steps: ExplainStep[]): { title?: string; regions: string[] }[] {
  const regionOf = new Map(regions.flatMap((r) => r.ids.map((id) => [id, r.id] as const)));
  const used = new Set<string>();
  return steps
    .map((st) => ({
      title: st.title,
      regions: [...new Set(st.ids.map((id) => regionOf.get(id)!).filter((r) => r && !used.has(r)))].map((r) => (used.add(r), r)),
    }))
    .filter((st) => st.regions.length);
}

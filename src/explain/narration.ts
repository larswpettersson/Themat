import type { Explain, ExplainStep, Page, Phrase } from "../types";
import { endsWithShort } from "../spoken";
import { hiddenIds, pageStrokes, resolve, timeOrder } from "./order";

/*
 * Beskrivningen av explanogrammet: fraser som är kopplade till drag. De sparas
 * på sidan, inte i stegen, så att de följer med när ordningen ändras. Ingen DOM här.
 */

/** Fraserna som gäller nu: utan drag som suddats eller tagits bort ur uppspelningen. index = platsen i explain.narration. */
export function activePhrases(page: Page): (Phrase & { index: number })[] {
  const hidden = hiddenIds(page);
  const alive = new Set(pageStrokes(page).flatMap((s) => (hidden.has(s.id) ? [] : [s.id])));
  return (page.explain?.narration ?? []).flatMap((p, index) => {
    const ids = p.ids.filter((id) => alive.has(id));
    return ids.length ? [{ text: p.text, ids, index }] : [];
  });
}

/** Steget en fras hör till: det där dess första drag ritas. */
export const stepOfPhrase = (steps: ExplainStep[], p: Phrase): number => steps.findIndex((s) => p.ids.some((id) => s.ids.includes(id)));

const baseOf = (page: Page): Explain => ({
  by: "time",
  ...page.explain,
  steps: resolve(page),
  updatedAt: Date.now(),
});

/** Ersätt alla fraser. */
export const withNarration = (page: Page, narration: Phrase[]): Explain => ({ ...baseOf(page), narration });

/** Ny beskrivning av några drag. Fraser som bara gällde dem ersätts. */
export function describe(page: Page, ids: string[], phrases: Phrase[]): Explain {
  const about = new Set(ids);
  const keep = (page.explain?.narration ?? []).filter((p) => !p.ids.every((id) => about.has(id)));
  return withNarration(page, [...keep, ...phrases]);
}

/** Har någon ändrat det som sägs om de här dragen? */
export function retold(before: Page, now: Page, ids: string[]): boolean {
  const about = new Set(ids);
  const said = (p: Page) => JSON.stringify((p.explain?.narration ?? []).filter((n) => n.ids.some((id) => about.has(id))));
  return said(before) !== said(now);
}

/** Tillbaka till skrivordningen. Beskrivningen är kvar. */
export function withoutOrder(page: Page): Explain | undefined {
  const narration = page.explain?.narration;
  return narration?.length ? { steps: timeOrder(page), by: "time", narration, audio: page.explain?.audio, updatedAt: Date.now() } : undefined;
}

/** Dela en text i meningar. Punkten i 3.5 och t.ex. avslutar ingen mening. */
export function sentences(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/[^\n]+?(?:[.!?…]+(?=\s|$)|(?=\n)|$)/g)) {
    const part = m[0].trim();
    if (!part) continue;
    if (out.length && endsWithShort(out.at(-1)!)) out.push(`${out.pop()} ${part}`);
    else out.push(part);
  }
  return out;
}

/** Nya texter om några delar. Det som sades om dem förut ersätts, resten är kvar. */
export function tell(page: Page, parts: { ids: string[]; text: string }[]): Explain {
  const about = new Set(parts.flatMap((p) => p.ids));
  const steps = resolve(page);
  // En fras hör till delen där dess första drag ritas.
  const old = new Set(activePhrases(page).flatMap((p) => (steps[stepOfPhrase(steps, p)]?.ids.some((id) => about.has(id)) ? [p.index] : [])));
  const keep = (page.explain?.narration ?? []).filter((_, i) => !old.has(i));
  return withNarration(page, [...keep, ...parts.flatMap((p) => sentences(p.text).map((text) => ({ text, ids: p.ids })))]);
}

/** Delen som visades vid en viss tid. starts: när varje del började visas, sorterad. */
export const partAt = (starts: { part: number; at: number }[], at: number): number =>
  (starts.findLast((s) => s.at <= at) ?? starts[0])?.part ?? 0;

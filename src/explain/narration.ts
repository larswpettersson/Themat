import type { Explain, ExplainStep, Page, Phrase } from "../types";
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

/** Tillbaka till skrivordningen. Beskrivningen är kvar. */
export function withoutOrder(page: Page): Explain | undefined {
  const narration = page.explain?.narration;
  return narration?.length ? { steps: timeOrder(page), by: "time", narration, updatedAt: Date.now() } : undefined;
}

/** En talad eller skriven fras, med klockslag. */
export interface TimedPhrase {
  text: string;
  from: number;
  to: number;
}

/**
 * Koppla fraser till dragen som visades eller ritades samtidigt. Ett drag hör
 * till den första fras som inte var klar när draget började: det som ritas i en
 * paus före en fras hör alltså till frasen. En fras utan egna drag hör till det
 * närmast föregående draget, eller till det första om hon börjar tala innan något syns.
 */
export function linkPhrases(phrases: TimedPhrase[], shown: { id: string; at: number }[]): Phrase[] {
  const strokes = [...shown].sort((a, b) => a.at - b.at);
  if (!strokes.length) return [];
  let next = 0;
  return phrases
    .filter((p) => p.text.trim())
    .map((p) => {
      const ids: string[] = [];
      while (next < strokes.length && strokes[next].at <= p.to) ids.push(strokes[next++].id);
      if (!ids.length) ids.push(strokes[next === 0 ? next++ : next - 1].id);
      return { text: p.text.trim(), ids };
    });
}

/** Dela en skriven text i meningar, med tiden då varje mening kom in. samples: textens längd vid olika tider. */
export function timedSentences(text: string, samples: { len: number; at: number }[]): TimedPhrase[] {
  const when = (len: number) => (samples.find((s) => s.len >= len) ?? samples.at(-1))?.at ?? 0;
  const out: TimedPhrase[] = [];
  // Punkt i tal (3.5) delar inte: efter skiljetecknet ska det vara mellanslag eller slut.
  for (const m of text.matchAll(/[^\n]+?(?:[.!?…]+(?=\s|$)|(?=\n)|$)/g)) {
    const sentence = m[0].trim();
    if (sentence) out.push({ text: sentence, from: when(m.index + 1), to: when(m.index + m[0].trimEnd().length) });
  }
  return out;
}

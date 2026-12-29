import { ai } from "../lib/ai";
import type { AiMedia, AiPart } from "../lib/ports/ai";
import type { Lasso, Page } from "../types";
import { buildContext } from "./context";
import { askInstruction, type Effort, type TutorReply } from "./prompt";
import { snapshot, type SnapImage } from "./snapshot";
import { explainContext, type ExplainReply } from "../explain/prompt";
import { stepsFromRegions } from "../explain/order";
import type { ExplainStep, Phrase } from "../types";
import { describeContext, phrasesFromReply, type DescribeOptions, type DescribeReply } from "../explain/describePrompt";
import type { WriteReply } from "../handwriting/prompt";
import { readReply, writeRequest, type Handwriting } from "../handwriting/request";

export class TutorError extends Error {}

export interface TutorResult {
  /** Svaret, med target omräknat till sidans koordinater. */
  reply: TutorReply;
}

const text = (t: string): AiPart => ({ type: "text", text: t });
const picture = (i: SnapImage): AiPart => ({ type: "image", media: i.media, data: i.base64 });

function dataUrlParts(dataUrl: string): { media: AiMedia; data: string } {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,(.*)$/.exec(dataUrl);
  if (!m) throw new TutorError("Okänt bildformat på uppgiftsbilden.");
  return { media: m[1] as AiMedia, data: m[2] };
}

/**
 * Frågar handledaren om en sida. Skickar (1) en PNG av hela sidan, (2) varje
 * inklistrad uppgift i full upplösning och (3) JSON med elevens skrift, uppgifter
 * och tidigare AI-anteckningar åtskilda. Svaret är strukturerad JSON.
 * Vem som frågar Claude (webbläsaren eller servern) avgörs i src/lib/ai.ts.
 */
export async function askTutor(
  page: Page,
  opts: { apiKey: string; lastAskAt: number; lasso?: Lasso; question?: string; effort?: Effort },
): Promise<TutorResult> {
  const t0 = performance.now();
  const snap = await snapshot(page, opts.lasso?.areas);
  const { main, overview, scale, offset } = snap;
  const context = buildContext(page, scale, { w: main.w, h: main.h }, opts.lastAskAt, opts.lasso, offset);

  const parts: AiPart[] = overview
    ? [
        text("Hela sidan, liten, bara för sammanhanget:"),
        picture(overview),
        text("Utsnitt runt det eleven ringat in (koordinaterna gäller den här bilden):"),
      ]
    : [text("Elevens sida:")];
  parts.push(picture(main));
  for (const img of page.elements.flatMap((e) => (e.type === "image" ? [e] : []))) {
    parts.push(text(`Uppgiftsbild ${img.id} i full upplösning (detta är uppgiften, inte elevens lösning):`));
    parts.push({ type: "image", ...dataUrlParts(img.src) });
  }
  parts.push(
    text(
      `Sidans innehåll (koordinater i pixlar i ${overview ? "utsnittet" : "sidbilden"}, ${main.w}×${main.h}):\n` +
        JSON.stringify(context) +
        "\n\n" + askInstruction(!!opts.lasso, opts.question),
    ),
  );
  const t1 = performance.now();

  const res = await ai.ask({ kind: "tutor", parts, effort: opts.effort }, opts);

  if (res.stop === "refusal") {
    throw new TutorError("Handledaren kunde inte svara på den här sidan. Försök formulera om eller sudda något.");
  }
  if (res.stop === "max_tokens" || !res.output) {
    throw new TutorError("Svaret blev ofullständigt. Försök igen.");
  }
  const reply = res.output as TutorReply;
  const t2 = performance.now();
  console.info(
    `[handledare] bild ${Math.round(t1 - t0)} ms, Claude ${Math.round(t2 - t1)} ms. Läste:`,
    reply.seen,
    res.usage,
  );
  // Från bildpixlar (i utsnittet eller hela sidan) till sidans koordinater.
  const toPage = (t: TutorReply["notes"][number]["target"]) => ({
    x: t.x / scale + offset.x,
    y: t.y / scale + offset.y,
    w: t.w / scale,
    h: t.h / scale,
  });
  return { reply: { ...reply, notes: reply.notes.map((n) => ({ ...n, target: toPage(n.target) })) } };
}

/**
 * Explanogram: ber Claude föreslå en logisk uppspelningsordning för sidans
 * handskrift. Bara ordningen ändras, aldrig innehållet.
 */
export async function askExplainOrder(
  page: Page,
  opts: { apiKey?: string; comment?: string; effort?: Effort },
): Promise<ExplainStep[]> {
  const { main, scale } = await snapshot(page);
  const { regions, text: context } = explainContext(page, scale, { w: main.w, h: main.h }, opts.comment);
  const res = await ai.ask({ kind: "order", parts: [picture(main), text(context)], effort: opts.effort }, opts);
  if (res.stop === "refusal" || !res.output) throw new TutorError("Det gick inte att få ett förslag. Försök igen.");
  const reply = res.output as ExplainReply;
  const steps = stepsFromRegions(regions, reply.steps);
  if (!steps.length) throw new TutorError(reply.message.trim() || "Förslaget gick inte att använda. Försök igen.");
  return steps;
}

/** Text i sidans handstil. Webbappen använder Haiku och skriver inga lösningar. */
export async function askHandwriting(
  page: Page,
  opts: { apiKey?: string; lasso: Lasso; instruction: string },
): Promise<Handwriting> {
  const { images, text: instruction, groups } = await writeRequest(page, opts.lasso, opts.instruction);
  const res = await ai.ask(
    { kind: "handwriting", parts: [...images.flatMap(({ image, label }) => [text(label), picture(image)]), text(instruction)], effort: "medium" },
    opts,
  );
  if (res.stop === "refusal") throw new TutorError("Det gick inte att skriva det här. Försök formulera om.");
  if (res.stop === "max_tokens" || !res.output) throw new TutorError("Svaret blev ofullständigt. Försök igen, gärna med en kortare text.");
  const reply = res.output as WriteReply;
  if (!reply.text.trim()) throw new TutorError(reply.message.trim() || "Det blev ingen text. Försök formulera om.");
  return readReply(reply, groups);
}

/** En beskrivning av det markerade till explanogrammet. Beskriver bara det som redan står på sidan. */
export async function askDescription(
  page: Page,
  opts: { apiKey?: string; lasso: Lasso; effort?: Effort } & DescribeOptions,
): Promise<Phrase[]> {
  if (!opts.lasso.ids.length) throw new TutorError("Det finns inget skrivet i det markerade.");
  const { main, overview, scale, offset } = await snapshot(page, opts.lasso.areas, undefined, opts.lasso.ids);
  const { regions, text: context } = describeContext(page, opts.lasso, { scale, offset, w: main.w, h: main.h }, opts);
  if (!regions.length) throw new TutorError("Det finns inget skrivet i det markerade.");
  const parts = [
    ...(overview ? [text("Hela sidan, liten, bara för sammanhanget:"), picture(overview)] : []),
    text("Det markerade, ensamt (koordinaterna gäller den här bilden):"),
    picture(main),
    text(context),
  ];
  const res = await ai.ask({ kind: "description", parts, effort: opts.effort }, opts);
  if (res.stop === "refusal" || !res.output) throw new TutorError("Det gick inte att få en beskrivning. Försök igen.");
  const phrases = phrasesFromReply(res.output as DescribeReply, regions);
  if (!phrases.length) throw new TutorError("Det gick inte att få en beskrivning. Försök igen.");
  return phrases;
}

/** Översätter fel till begripliga meddelanden. */
export function describeError(e: unknown): string {
  return e instanceof TutorError ? e.message : ai.describeError(e);
}

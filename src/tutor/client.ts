import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { Lasso, Page } from "../types";
import { buildContext } from "./context";
import { EFFORT, MODEL, askInstruction, SYSTEM_PROMPT, type Effort, TutorReplySchema, type TutorReply } from "./prompt";
import { snapshot } from "./snapshot";
import { EXPLAIN_PROMPT, ExplainReplySchema, explainContext } from "../explain/prompt";
import { stepsFromRegions } from "../explain/order";
import type { ExplainStep, Phrase } from "../types";
import { DescribeReplySchema, describeContext, describePrompt, phrasesFromReply, type DescribeOptions } from "../explain/describePrompt";
import { WriteReplySchema, writePrompt } from "../handwriting/prompt";
import { readReply, writeRequest, type Handwriting } from "../handwriting/request";

export class TutorError extends Error {}

export interface TutorResult {
  /** Svaret, med target omräknat till sidans koordinater. */
  reply: TutorReply;
}

function dataUrlParts(dataUrl: string): { media: "image/jpeg" | "image/png" | "image/webp"; data: string } {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,(.*)$/.exec(dataUrl);
  if (!m) throw new TutorError("Okänt bildformat på uppgiftsbilden.");
  return { media: m[1] as "image/jpeg" | "image/png" | "image/webp", data: m[2] };
}

/**
 * Frågar handledaren om en sida. Skickar (1) en PNG av hela sidan, (2) varje
 * inklistrad uppgift i full upplösning och (3) JSON med elevens skrift, uppgifter
 * och tidigare AI-anteckningar åtskilda. Svaret är strukturerad JSON.
 *
 * Nyckeln skickas direkt från webbläsaren till api.anthropic.com. Det är okej
 * för en app som bara används i familjen, med en kostnadsgräns satt i Console.
 */
export async function askTutor(
  page: Page,
  opts: { apiKey: string; lastAskAt: number; lasso?: Lasso; question?: string; effort?: Effort },
): Promise<TutorResult> {
  const t0 = performance.now();
  const snap = await snapshot(page, opts.lasso?.areas);
  const { main, overview, scale, offset } = snap;
  const context = buildContext(page, scale, { w: main.w, h: main.h }, opts.lastAskAt, opts.lasso, offset);

  const content: Anthropic.ContentBlockParam[] = [];
  if (overview) {
    content.push({ type: "text", text: "Hela sidan, liten, bara för sammanhanget:" });
    content.push({ type: "image", source: { type: "base64", media_type: overview.media, data: overview.base64 } });
    content.push({ type: "text", text: "Utsnitt runt det eleven ringat in (koordinaterna gäller den här bilden):" });
  } else {
    content.push({ type: "text", text: "Elevens sida:" });
  }
  content.push({ type: "image", source: { type: "base64", media_type: main.media, data: main.base64 } });
  for (const img of page.elements.flatMap((e) => (e.type === "image" ? [e] : []))) {
    const { media, data } = dataUrlParts(img.src);
    content.push({ type: "text", text: `Uppgiftsbild ${img.id} i full upplösning (detta är uppgiften, inte elevens lösning):` });
    content.push({ type: "image", source: { type: "base64", media_type: media, data } });
  }
  content.push({
    type: "text",
    text:
      `Sidans innehåll (koordinater i pixlar i ${overview ? "utsnittet" : "sidbilden"}, ${main.w}×${main.h}):\n` +
      JSON.stringify(context) +
      "\n\n" + askInstruction(!!opts.lasso, opts.question),
  });
  const t1 = performance.now();

  const client = new Anthropic({ apiKey: opts.apiKey, dangerouslyAllowBrowser: true });
  const res = await client.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    // Låg ansträngning: korta ledtrådar behöver sällan lång eftertanke, och
    // tänkandet är det som tar mest tid. Modellen tänker ändå när det behövs.
    output_config: { effort: opts.effort ?? EFFORT, format: zodOutputFormat(TutorReplySchema) },
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content }],
  });

  if (res.stop_reason === "refusal") {
    throw new TutorError("Handledaren kunde inte svara på den här sidan. Försök formulera om eller sudda något.");
  }
  if (res.stop_reason === "max_tokens" || !res.parsed_output) {
    throw new TutorError("Svaret blev ofullständigt. Försök igen.");
  }
  const t2 = performance.now();
  console.info(
    `[handledare] bild ${Math.round(t1 - t0)} ms, Claude ${Math.round(t2 - t1)} ms. Läste:`,
    res.parsed_output.seen,
    res.usage,
  );
  // Från bildpixlar (i utsnittet eller hela sidan) till sidans koordinater.
  const toPage = (t: TutorReply["notes"][number]["target"]) => ({
    x: t.x / scale + offset.x,
    y: t.y / scale + offset.y,
    w: t.w / scale,
    h: t.h / scale,
  });
  return { reply: { ...res.parsed_output, notes: res.parsed_output.notes.map((n) => ({ ...n, target: toPage(n.target) })) } };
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
  const { regions, text } = explainContext(page, scale, { w: main.w, h: main.h }, opts.comment);
  const client = new Anthropic({ apiKey: opts.apiKey, dangerouslyAllowBrowser: true });
  const res = await client.messages.parse({
    model: MODEL,
    max_tokens: 8000,
    output_config: { effort: opts.effort ?? EFFORT, format: zodOutputFormat(ExplainReplySchema) },
    system: EXPLAIN_PROMPT,
    messages: [
      {
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: main.media, data: main.base64 } },
          { type: "text", text },
        ],
      },
    ],
  });
  if (res.stop_reason === "refusal" || !res.parsed_output) throw new TutorError("Det gick inte att få ett förslag. Försök igen.");
  const steps = stepsFromRegions(regions, res.parsed_output.steps);
  if (!steps.length) throw new TutorError(res.parsed_output.message.trim() || "Förslaget gick inte att använda. Försök igen.");
  return steps;
}

/** Text i sidans handstil. Webbappen använder Haiku och skriver inga lösningar. */
export async function askHandwriting(
  page: Page,
  opts: { apiKey?: string; lasso: Lasso; instruction: string },
): Promise<Handwriting> {
  const { images, text, groups } = await writeRequest(page, opts.lasso, opts.instruction);
  const client = new Anthropic({ apiKey: opts.apiKey, dangerouslyAllowBrowser: true });
  const res = await client.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    output_config: { effort: "medium", format: zodOutputFormat(WriteReplySchema) },
    system: writePrompt(false),
    messages: [
      {
        role: "user",
        content: [
          ...images.flatMap(({ image, label }): Anthropic.ContentBlockParam[] => [
            { type: "text", text: label },
            { type: "image", source: { type: "base64", media_type: image.media, data: image.base64 } },
          ]),
          { type: "text", text },
        ],
      },
    ],
  });
  if (res.stop_reason === "refusal") throw new TutorError("Det gick inte att skriva det här. Försök formulera om.");
  if (res.stop_reason === "max_tokens" || !res.parsed_output) throw new TutorError("Svaret blev ofullständigt. Försök igen, gärna med en kortare text.");
  const reply = res.parsed_output;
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
  const { regions, text } = describeContext(page, opts.lasso, { scale, offset, w: main.w, h: main.h }, opts);
  if (!regions.length) throw new TutorError("Det finns inget skrivet i det markerade.");
  const image = (i: typeof main): Anthropic.ContentBlockParam => ({
    type: "image",
    source: { type: "base64", media_type: i.media, data: i.base64 },
  });
  const client = new Anthropic({ apiKey: opts.apiKey, dangerouslyAllowBrowser: true });
  const res = await client.messages.parse({
    model: MODEL,
    max_tokens: 8000,
    output_config: { effort: opts.effort ?? EFFORT, format: zodOutputFormat(DescribeReplySchema) },
    system: describePrompt(false),
    messages: [
      {
        role: "user",
        content: [
          ...(overview ? [{ type: "text" as const, text: "Hela sidan, liten, bara för sammanhanget:" }, image(overview)] : []),
          { type: "text", text: "Det markerade, ensamt (koordinaterna gäller den här bilden):" },
          image(main),
          { type: "text", text },
        ],
      },
    ],
  });
  if (res.stop_reason === "refusal" || !res.parsed_output) throw new TutorError("Det gick inte att få en beskrivning. Försök igen.");
  const phrases = phrasesFromReply(res.parsed_output, regions);
  if (!phrases.length) throw new TutorError("Det gick inte att få en beskrivning. Försök igen.");
  return phrases;
}

/** Översätter SDK-fel till begripliga meddelanden. */
export function describeError(e: unknown): string {
  if (e instanceof TutorError) return e.message;
  if (e instanceof Anthropic.AuthenticationError) return "API-nyckeln fungerar inte. Kontrollera den under Inställningar.";
  if (e instanceof Anthropic.PermissionDeniedError) return "Nyckeln saknar behörighet till modellen.";
  if (e instanceof Anthropic.RateLimitError) return "För många frågor på kort tid, eller så är kostnadsgränsen nådd. Vänta en stund.";
  if (e instanceof Anthropic.BadRequestError) return `Claude kunde inte ta emot frågan: ${e.message}`;
  if (e instanceof Anthropic.APIConnectionError) return "Ingen kontakt med Claude (api.anthropic.com). Om annat på nätet fungerar kan skolans nätverk blockera adressen. Prova hemma eller via mobilens hotspot.";
  if (e instanceof Anthropic.APIError) return `Något gick fel hos Claude (${e.status ?? "okänt"}). Försök igen.`;
  return e instanceof Error ? e.message : String(e);
}

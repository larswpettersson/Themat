import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { Page } from "../types";
import { buildContext } from "./context";
import { MODEL, SYSTEM_PROMPT, TutorReplySchema, type TutorReply } from "./prompt";
import { renderPagePng } from "./snapshot";

export class TutorError extends Error {}

export interface TutorResult {
  reply: TutorReply;
  /** Bildens skala mot sidans koordinater (bildpixlar per sidpixel). */
  scale: number;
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
  opts: { apiKey: string; lastAskAt: number; lasso?: [number, number][] },
): Promise<TutorResult> {
  const snap = await renderPagePng(page, opts.lasso);
  const context = buildContext(page, snap.scale, { w: snap.w, h: snap.h }, opts.lastAskAt, opts.lasso);

  const taskImages = page.elements.flatMap((e) => (e.type === "image" ? [e] : []));
  const content: Anthropic.ContentBlockParam[] = [
    { type: "text", text: "Elevens sida:" },
    { type: "image", source: { type: "base64", media_type: "image/png", data: snap.base64 } },
  ];
  for (const img of taskImages) {
    const { media, data } = dataUrlParts(img.src);
    content.push({ type: "text", text: `Uppgiftsbild ${img.id} i full upplösning (detta är uppgiften, inte elevens lösning):` });
    content.push({ type: "image", source: { type: "base64", media_type: media, data } });
  }
  content.push({
    type: "text",
    text:
      `Sidans innehåll (koordinater i pixlar i sidbilden, ${snap.w}×${snap.h}):\n` +
      JSON.stringify(context) +
      (opts.lasso
        ? "\n\nEleven har ringat in ett område med orange streckad linje (focus) och frågar om just det. Svara bara om det som är innanför."
        : "\n\nTitta på sidan och skriv din anteckning."),
  });

  const client = new Anthropic({ apiKey: opts.apiKey, dangerouslyAllowBrowser: true });
  const res = await client.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    output_config: { effort: "medium", format: zodOutputFormat(TutorReplySchema) },
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content }],
  });

  if (res.stop_reason === "refusal") {
    throw new TutorError("Handledaren kunde inte svara på den här sidan. Försök formulera om eller sudda något.");
  }
  if (res.stop_reason === "max_tokens" || !res.parsed_output) {
    throw new TutorError("Svaret blev ofullständigt. Försök igen.");
  }
  console.info("[handledare] läste:", res.parsed_output.seen, res.usage);
  return { reply: res.parsed_output, scale: snap.scale };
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

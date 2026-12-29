import Anthropic from "@anthropic-ai/sdk";
import { askClaude } from "../../tutor/askClaude";
import type { AiAdapter, AiReply, AiRequest } from "../ports/ai";

/**
 * Frågar Claude direkt från webbläsaren med användarens egen nyckel. Det är okej
 * för en app som bara används i familjen, med en kostnadsgräns satt i Console.
 */
export class LocalAiAdapter implements AiAdapter {
  ask(req: AiRequest, { apiKey }: { apiKey?: string }): Promise<AiReply> {
    return askClaude(new Anthropic({ apiKey, dangerouslyAllowBrowser: true }), req);
  }

  describeError(e: unknown): string {
    if (e instanceof Anthropic.AuthenticationError) return "API-nyckeln fungerar inte. Kontrollera den under Inställningar.";
    if (e instanceof Anthropic.PermissionDeniedError) return "Nyckeln saknar behörighet till modellen.";
    if (e instanceof Anthropic.RateLimitError) return "För många frågor på kort tid, eller så är kostnadsgränsen nådd. Vänta en stund.";
    if (e instanceof Anthropic.BadRequestError) return `Claude kunde inte ta emot frågan: ${e.message}`;
    if (e instanceof Anthropic.APIConnectionError) return "Ingen kontakt med Claude (api.anthropic.com). Om annat på nätet fungerar kan skolans nätverk blockera adressen. Prova hemma eller via mobilens hotspot.";
    if (e instanceof Anthropic.APIError) return `Något gick fel hos Claude (${e.status ?? "okänt"}). Försök igen.`;
    return e instanceof Error ? e.message : String(e);
  }
}

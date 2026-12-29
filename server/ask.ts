import Anthropic from "@anthropic-ai/sdk";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import type { AiReply, AiRequest } from "../src/lib/ports/ai";

/**
 * Det klienten får bestämma: vilken sorts fråga, bilderna, texten och hur länge
 * Claude tänker. Prompten, modellen och svarets form ligger i askClaude, så att
 * nyckeln inte går att använda till annat. Handskrift ("handwriting") nekas:
 * elevens versioner skriver inte text i handstil med AI.
 */
const Ask = z.strictObject({
  kind: z.enum(["tutor", "order", "description"]),
  parts: z
    .array(
      z.discriminatedUnion("type", [
        z.strictObject({ type: z.literal("text"), text: z.string().min(1).max(500_000) }),
        z.strictObject({ type: z.literal("image"), media: z.enum(["image/jpeg", "image/png", "image/webp"]), data: z.base64().min(1) }),
      ]),
    )
    .min(1)
    .max(60),
  effort: z.enum(["low", "medium", "high"]).optional(),
});

export type AskFn = (req: AiRequest, signal: AbortSignal) => Promise<AiReply>;

/** Claude tar högst 32 MB per fråga. */
const ASK_MAX = 30 * 1024 * 1024;

/** Felet som en kod som appen har en text för. Felets egen text kan innehålla frågan och skickas inte vidare. */
function errorCode(e: unknown): { error: string; status: 400 | 413 | 429 | 502 | 503 } {
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return { error: "not_configured", status: 503 };
  if (e instanceof Anthropic.RateLimitError) return { error: "busy", status: 429 };
  if (e instanceof Anthropic.APIError && e.status === 413) return { error: "too_large", status: 413 };
  if (e instanceof Anthropic.BadRequestError) return { error: "invalid", status: 400 };
  return { error: "unreachable", status: 502 };
}

/** ask saknas när servern inte har någon nyckel. */
export function askRoutes(ask: AskFn | undefined, max = ASK_MAX) {
  const app = new Hono();
  app.post("/", bodyLimit({ maxSize: max, onError: (c) => c.json({ error: "too_large" }, 413) }), async (c) => {
    // Kravet gör att en annan webbplats inte kan ställa frågor genom besökarens webbläsare.
    if (!c.req.header("content-type")?.startsWith("application/json")) return c.json({ error: "invalid" }, 415);
    const req = Ask.safeParse(await c.req.json().catch(() => null));
    if (!req.success) return c.json({ error: "invalid" }, 400);
    if (!ask) return c.json({ error: "not_configured" }, 503);
    try {
      return c.json(await ask(req.data, c.req.raw.signal));
    } catch (e) {
      const { error, status } = errorCode(e);
      console.error(`ask: ${error} (${e instanceof Anthropic.APIError ? (e.status ?? "inget svar") : e instanceof Error ? e.name : "okänt"})`);
      return c.json({ error }, status);
    }
  });
  return app;
}

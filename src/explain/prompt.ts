import { z } from "zod";
import type { Page } from "../types";
import { regionsOf, resolve, stepsAsRegions, type Region } from "./order";

export const EXPLAIN_PROMPT = `Du hjälper en elev att göra ett explanogram: en uppspelning av hennes handskrivna sida som förklarar lösningen i ett naturligt, logiskt flöde.

Sidans handskrift är indelad i regioner (rutor i bildens pixlar, med id). Ordna regionerna i steg så att uppspelningen förklarar lösningen logiskt, till exempel: uppgiften och det som är givet först, sedan figur eller skiss, sedan uträkningen steg för steg, sist svaret och kontrollen. Det behöver inte vara den ordning hon skrev i.

Regler:
- Ändra inget innehåll och hitta inte på något. Du bestämmer bara ordningen.
- Använd varje region en gång. Regioner som hör ihop (t.ex. en rad i en uträkning) kan ligga i samma steg.
- Ge varje steg en kort rubrik på svenska, högst 5 ord, som beskriver vad steget visar (inte svaret).
- Om eleven har skrivit en kommentar om ordningen: följ den, och ändra så lite som möjligt i övrigt.
- Du kan bara ändra ordning och rubriker. Ber eleven om något annat, till exempel att skriva, lösa eller rita: svara med en tom lista steg, och säg det kort i "message". Annars är "message" tom.`;

export const ExplainReplySchema = z.object({
  steps: z
    .array(
      z.object({
        title: z.string().describe("Kort rubrik, högst 5 ord"),
        regions: z.array(z.string()).describe("Regionernas id i den ordning de ritas"),
      }),
    ),
  message: z.string().describe("Tom, utom när det eleven ber om inte går att göra genom att ändra ordningen"),
});
export type ExplainReply = z.infer<typeof ExplainReplySchema>;

/** Svarsformatet i text, för artefakten (där sample inte tar ett schema). */
export const EXPLAIN_FORMAT = `Svara med enbart ett JSON-objekt, utan annan text, i exakt den här formen:
{"steps": [{"title": "kort rubrik", "regions": ["r1", "r2"]}], "message": ""}`;

const LooseStep = z.object({ title: z.string().nullish(), regions: z.array(z.union([z.string(), z.number()])) });
const LooseReply = z.object({ steps: z.array(LooseStep).nullish(), message: z.string().nullish() });

/** Artefaktens svar följer inte alltid formatet: godta en lista utan "steps", saknade rubriker och id utan r. */
export function readExplainReply(raw: unknown): ExplainReply | null {
  const parsed = LooseReply.safeParse(Array.isArray(raw) ? { steps: raw } : raw);
  if (!parsed.success) return null;
  const steps = (parsed.data.steps ?? []).map((s) => ({
    title: s.title ?? "",
    regions: s.regions.map((r) => (/^\d+$/.test(String(r)) ? `r${r}` : String(r))),
  }));
  const message = parsed.data.message?.trim() ?? "";
  return steps.length || message ? { steps, message } : null;
}

/** Det som skickas tillsammans med sidbilden. Koordinater i bildens pixlar. */
export function explainContext(
  page: Page,
  scale: number,
  imageSize: { w: number; h: number },
  comment?: string,
): { regions: Region[]; text: string } {
  const regions = regionsOf(page);
  const sb = (b: Region["box"]) => ({
    x: Math.round(b.x * scale),
    y: Math.round(b.y * scale),
    w: Math.round(b.w * scale),
    h: Math.round(b.h * scale),
  });
  const ctx = {
    image_size: imageSize,
    regions: regions.map((r) => ({ id: r.id, bbox: sb(r.box), strokes: r.ids.length })),
    current_order: page.explain ? stepsAsRegions(regions, resolve(page)) : undefined,
    student_comment: comment?.trim() || undefined,
  };
  const text =
    `Regionerna på sidan och ${page.explain ? "nuvarande ordning" : "ingen ordning än"}:\n` +
    JSON.stringify(ctx) +
    (ctx.student_comment
      ? `\n\nEleven vill ändra ordningen så här: "${ctx.student_comment}". Utgå från nuvarande ordning.`
      : "\n\nFöreslå en logisk ordning.");
  return { regions, text };
}

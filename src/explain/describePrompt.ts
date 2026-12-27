import { z } from "zod";
import type { Lasso, Page, Phrase } from "../types";
import { regionsOf, type Region } from "./order";

/** Regeln om lösningar skiljer sig, precis som för Skriv på sidan. */
export function describePrompt(solutions: boolean): string {
  return `Du skriver en muntlig beskrivning till en elevs explanogram: en uppspelning av hennes handskrivna sida, där beskrivningen läses upp medan skriften växer fram.

Eleven har markerat en del av sidan (orange streckad linje). Regionerna i JSON:en är det markerade, med rutor i bildens pixlar. Skriv fraser som förklarar vad som händer, och ange vilka regioner som ritas medan varje fras läses.

Beskriv bara det markerade:
- Bilden av det markerade visar det ensamt, utan resten av sidan. Bara det som syns där får beskrivas. Översikten är till för att du ska förstå sammanhanget, inte för att återges.
- Återberätta inte rader före eller runt om, läs inte upp dem och gå inte händelserna i förväg. En kort koppling är tillåten när den behövs för att förstå, till exempel "nu delar jag båda sidor med tre".
- Står det under "Redan sagt" vad som berättats om andra delar: upprepa inget av det.

Regler:
- Fatta dig kort: helst en mening per fras och under 80 tecken, aldrig över 140. Säg det viktigaste och hoppa över utfyllnad ("Jag kontrollerar svaret genom att sätta in fyra" räcker). En fras för varje naturligt steg, och tillsammans ska fraserna täcka alla regioner. Använd varje region i högst en fras.
- Fraserna läses upp i en följd. Låt dem hänga ihop som när man förklarar för en kompis: bind ihop dem med ord som "först", "därför", "då" och "till sist" där de passar, och variera hur meningarna börjar. Bindeorden får inte påstå något som inte syns på sidan.
- Texten läses upp: skriv matematik med ord ("x i kvadrat", "tre fjärdedelar", "är lika med"). Inga symboler, ingen LaTeX och ingen markdown.
- Skriv i jag-form, som om eleven själv förklarar, på samma språk som eleven, annars svenska.
- ${
    solutions
      ? "Förklara gärna varför varje steg görs. Är något fel på sidan: säg det vänligt i beskrivningen i stället för att förklara felet som om det vore rätt."
      : "Beskriv bara det som redan står på sidan. Lös inget, lägg inte till steg som saknas och rätta inget: verkar något fel, beskriv bara vad som står."
  }
- Har eleven skrivit vad beskrivningen ska handla om: följ det${solutions ? "" : ", men lägg aldrig till en lösning"}. Är det en färdig text: behåll hennes ord och dela bara upp den i fraser.`;
}

export const DescribeReplySchema = z.object({
  phrases: z
    .array(
      z.object({
        text: z.string().describe("Det som läses upp"),
        regions: z.array(z.string()).describe("Id på regionerna som ritas under tiden"),
      }),
    )
    .min(1),
});
export type DescribeReply = z.infer<typeof DescribeReplySchema>;

export const DESCRIBE_FORMAT = `Svara med enbart ett JSON-objekt, utan annan text, i exakt den här formen:
{"phrases": [{"text": "det som läses upp", "regions": ["r1"]}]}`;

export interface DescribeOptions {
  instruction?: string;
  /** Det som redan berättats om andra delar. */
  told?: string[];
  /** En enda del: en enda kort fras. */
  brief?: boolean;
}

export function describeContext(
  page: Page,
  lasso: Lasso,
  snap: { scale: number; offset: { x: number; y: number }; w: number; h: number },
  opts: DescribeOptions = {},
): { regions: Region[]; text: string } {
  const regions = regionsOf(page, new Set(lasso.ids));
  const ctx = {
    image_size: { w: snap.w, h: snap.h },
    regions: regions.map((r) => ({
      id: r.id,
      bbox: {
        x: Math.round((r.box.x - snap.offset.x) * snap.scale),
        y: Math.round((r.box.y - snap.offset.y) * snap.scale),
        w: Math.round(r.box.w * snap.scale),
        h: Math.round(r.box.h * snap.scale),
      },
    })),
  };
  const wish = opts.instruction?.trim();
  const told = (opts.told ?? []).map((t) => t.trim()).filter(Boolean).join("\n");
  return {
    regions,
    text: `Det markerade:\n${JSON.stringify(ctx)}${told ? `\n\nRedan sagt om andra delar, upprepa inte: """${told.slice(-2000)}"""` : ""}${
      opts.brief ? "\n\nDet markerade är en enda del. Svara med en enda fras, kort och helst på en mening, som täcker alla regioner." : ""
    }${wish ? `\n\nEleven skriver: """${wish.slice(0, 1000)}"""` : ""}`,
  };
}

/** Regioner blir drag. En fras utan giltig region hör till det föregående. */
export function phrasesFromReply(reply: DescribeReply, regions: Region[]): Phrase[] {
  const byId = new Map(regions.map((r) => [r.id, r.ids]));
  let last = regions[0]?.ids.slice(0, 1) ?? [];
  return reply.phrases.flatMap((p) => {
    const text = p.text.trim();
    const ids = p.regions.flatMap((id) => byId.get(id) ?? []);
    if (ids.length) last = ids.slice(-1);
    return text && last.length ? [{ text, ids: ids.length ? ids : last }] : [];
  });
}

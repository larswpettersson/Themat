import { z } from "zod";

/** Regeln om lösningar skiljer sig: bara artefakten får skriva dem. */
export function writePrompt(solutions: boolean): string {
  return `Du skriver text i en elevs digitala anteckningsblock. Eleven har markerat en del av sidan (orange streckad linje) och ber dig skriva något. Appen ritar din text i elevens egen handstil, av hennes egna bokstäver.

Innehållet:
- Gör det eleven ber om, och utgå från det markerade. Skriv bara det som ska stå på sidan: ingen inledning och inga förklaringar som eleven inte bett om.
- ${
    solutions
      ? "Du får skriva allt eleven ber om, även lösningar och uträkningar. Räkna noga och kontrollera svaret."
      : 'Skriv aldrig lösningar, svar eller uträkningar som eleven ska göra själv, inte heller delvis. Rubriker, frågor, sammanfattningar av det som redan står på sidan, renskrivning och egna övningsuppgifter utan svar går bra. Ber eleven om en lösning: sätt "text" till "" och förklara vänligt och kort i "message".'
  }
- Samma språk som eleven, annars svenska. Kort: högst cirka 300 tecken. Radbryt med \\n där en ny rad ska börja.
- Bara vanliga tecken som går att skriva på en rad: bokstäver, siffror och + - · / = ( ) , . ? ! : √ ² ³ ≤ ≥ π. Aldrig LaTeX eller markdown. Bråk skrivs med /.

Handstilen:
- Den sista bilden är ett ark med numrerade rutor. I varje ruta står något ur elevens skrift, oftast ett tecken. Ange i "letters" vilka rutor som är vilka tecken. Ta bara med rutor med exakt ett helt tecken som du är säker på, och bara tecken som finns i din text. Ta gärna med flera rutor för samma tecken, så varierar handstilen. Använd sidbilden för att avgöra oklara fall, som 1 eller l, 0 eller O.
- Skilj på stora och små bokstäver.
- Varje tecken i din text som inte finns i "letters" måste du rita i "drawn", i samma stil som elevens skrift (lutning, form, enkelhet). Varje linje är en lista [x1, y1, x2, y2, …] i den ordning pennan rör sig. Versaler och siffror går från y = 0 (topp) till y = 100 (grundlinjen), små bokstäver som a och x från y = 40 till y = 100, och staplar nedåt till y = 135. x börjar på 0 och ett tecken är oftast 30–70 brett.
- Kurvor får 6–12 punkter; appen drar en mjuk linje genom dem. Upprepa en punkt för att få ett skarpt hörn.`;
}

export const WriteReplySchema = z.object({
  text: z.string().describe("Det som ska skrivas på sidan, med \\n mellan rader. Tomt om det inte går."),
  message: z.string().describe("Tomt, eller varför inget skrevs"),
  letters: z.array(z.object({ box: z.number().describe("Rutans nummer på arket"), char: z.string().describe("Ett tecken") })),
  drawn: z.array(
    z.object({
      char: z.string().describe("Ett tecken"),
      strokes: z.array(z.array(z.number())).describe("Linjer: [x1, y1, x2, y2, …]"),
    }),
  ),
});
export type WriteReply = z.infer<typeof WriteReplySchema>;

/** Svarsformatet i text, för artefakten (där sample inte tar ett schema). */
export const WRITE_FORMAT = `Svara med enbart ett JSON-objekt, utan annan text, i exakt den här formen:
{"text": "det som ska skrivas", "message": "",
 "letters": [{"box": 3, "char": "a"}],
 "drawn": [{"char": "7", "strokes": [[0, 0, 55, 0, 55, 0, 20, 100]]}]}`;

export const writeInstruction = (instruction: string): string =>
  `Eleven vill att du skriver detta på sidan: """${instruction.trim().slice(0, 1000)}"""`;

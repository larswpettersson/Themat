// Artefaktversionen av handledaren: frågan går till Claude via artefaktens
// sample-förmåga, på den vuxna handledarens eget Claude-konto. Ingen API-nyckel behövs.
//
// Samma innehåll som webbappen skickar (sidbild, uppgiftsbilder, JSON), men
// sample har ingen systemprompt och tar bilderna separat, så instruktionen,
// bildernas ordning och svarsformatet står i själva texten.

import type { Lasso, Page } from "../../src/types";
import { buildContext } from "../../src/tutor/context";
import { askInstruction, SYSTEM_PROMPT, type Effort, TutorReplySchema, type TutorReply } from "../../src/tutor/prompt";
import { snapshot } from "../../src/tutor/snapshot";
import { cap, errorCode } from "./claude";
import { EXPLAIN_FORMAT, EXPLAIN_PROMPT, explainContext, readExplainReply } from "../../src/explain/prompt";
import { stepsFromRegions } from "../../src/explain/order";
import type { ExplainStep, Phrase } from "../../src/types";
import { DESCRIBE_FORMAT, DescribeReplySchema, describeContext, describePrompt, phrasesFromReply, type DescribeOptions } from "../../src/explain/describePrompt";
import { WRITE_FORMAT, WriteReplySchema, writePrompt } from "../../src/handwriting/prompt";
import { readReply, writeRequest, type Handwriting } from "../../src/handwriting/request";

export class TutorError extends Error {}

export interface TutorResult {
  reply: TutorReply;
}

/** Claude-appen skalar ner bilder till ungefär 1,2 megapixel; håll bilderna under det så att koordinaterna stämmer. */
const BUDGET = { page: 1450, crop: 1450 };

/** Snabb = snabbaste modellen, Mellan = standard, Noggrann = den kraftfullaste. */
const TIER: Record<Effort, "quick" | "default" | "complex"> = { low: "quick", medium: "default", high: "complex" };

const FORMAT = `Svara med enbart ett JSON-objekt, utan annan text, i exakt den här formen:
{"seen": "kort: vad du läser på sidan",
 "notes": [{"text": "anteckningen, högst cirka 30 ord",
            "target": {"x": 0, "y": 0, "w": 0, "h": 0},
            "markup": "circle" | "underline" | "arrow" | "correct" | "none"}]}
"notes" har en eller två anteckningar. "target" är en ruta i bildens pixlar runt det anteckningen gäller.`;

/** data:-URL → Blob utan fetch: artefaktens säkerhetsregler stoppar fetch av data: i Safari ("Load failed"). */
async function blobFrom(dataUrl: string): Promise<Blob> {
  const comma = dataUrl.indexOf(",");
  const head = dataUrl.slice(5, comma); // t.ex. "image/jpeg;base64"
  const type = head.split(";")[0] || "application/octet-stream";
  const body = dataUrl.slice(comma + 1);
  if (!head.endsWith(";base64")) return new Blob([decodeURIComponent(body)], { type });
  const bin = atob(body);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}

export async function askTutor(
  page: Page,
  opts: { apiKey?: string; lastAskAt: number; lasso?: Lasso; question?: string; effort?: Effort },
): Promise<TutorResult> {
  const sample = await cap("sample");
  if (!sample) throw new TutorError("Handledaren finns bara när Themat är öppen i Claude (appen eller claude.ai).");
  const limits = await sample.limits().catch(() => null);
  if (!limits?.images)
    throw new TutorError(
      "Den här vyn kan inte skicka bilder till Claude. Öppna Themat i Claude-appen eller på claude.ai.",
    );

  const t0 = performance.now();
  const { main, overview, scale, offset } = await snapshot(page, opts.lasso?.areas, BUDGET);
  const context = buildContext(page, scale, { w: main.w, h: main.h }, opts.lastAskAt, opts.lasso, offset);

  // Bilderna i den ordning texten beskriver dem. Får inte alla plats tas uppgiftsbilderna bort sist först.
  const images: Blob[] = [];
  const order: string[] = [];
  images.push(await blobFrom(`data:${main.media};base64,${main.base64}`));
  order.push(overview ? "Utsnitt runt det eleven ringat in (koordinaterna gäller den här bilden)." : "Elevens sida.");
  if (overview) {
    images.push(await blobFrom(`data:${overview.media};base64,${overview.base64}`));
    order.push("Hela sidan, liten, bara för sammanhanget.");
  }
  for (const img of page.elements.flatMap((e) => (e.type === "image" ? [e] : []))) {
    if (images.length >= limits.images.maxCount) break;
    images.push(await blobFrom(img.src));
    order.push(`Uppgiftsbild ${img.id} (detta är uppgiften, inte elevens lösning).`);
  }

  const prompt =
    `${SYSTEM_PROMPT}\n\n---\n\nDu får ${images.length} bilder, i den här ordningen:\n` +
    order.map((o, i) => `${i + 1}. ${o}`).join("\n") +
    `\n\nSidans innehåll (koordinater i pixlar i ${overview ? "utsnittet" : "sidbilden"}, ${main.w}×${main.h}):\n` +
    JSON.stringify(context) +
    "\n\n" + askInstruction(!!opts.lasso, opts.question) +
    `\n\n${FORMAT}`;
  const t1 = performance.now();

  const raw = await sample.json(prompt, { images, modelTier: TIER[opts.effort ?? "low"], cache: false });
  const parsed = TutorReplySchema.safeParse(raw);
  if (!parsed.success) {
    console.warn("[handledare] oväntat svar", raw);
    throw new TutorError("Svaret gick inte att läsa. Försök igen.");
  }
  const t2 = performance.now();
  console.info(
    `[handledare] bild ${Math.round(t1 - t0)} ms, Claude ${Math.round(t2 - t1)} ms. Läste:`,
    parsed.data.seen,
  );

  const toPage = (t: TutorReply["notes"][number]["target"]) => ({
    x: t.x / scale + offset.x,
    y: t.y / scale + offset.y,
    w: t.w / scale,
    h: t.h / scale,
  });
  return { reply: { ...parsed.data, notes: parsed.data.notes.map((n) => ({ ...n, target: toPage(n.target) })) } };
}

/** Explanogram: logisk uppspelningsordning, via sample på den vuxna handledarens Claude-konto. */
export async function askExplainOrder(
  page: Page,
  opts: { apiKey?: string; comment?: string; effort?: Effort },
): Promise<ExplainStep[]> {
  const sample = await cap("sample");
  if (!sample) throw new TutorError("Förslag på ordning finns bara när Themat är öppen i Claude (appen eller claude.ai).");
  const { main, scale } = await snapshot(page, undefined, BUDGET);
  const { regions, text } = explainContext(page, scale, { w: main.w, h: main.h }, opts.comment);
  const prompt = `${EXPLAIN_PROMPT}\n\n---\n\nBilden är elevens sida.\n\n${text}\n\n${EXPLAIN_FORMAT}`;
  const images = [await blobFrom(`data:${main.media};base64,${main.base64}`)];
  // Ett svar som inte går att använda är oftast en tillfällighet: fråga en gång till.
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await sample.json(prompt, { images, modelTier: TIER[opts.effort ?? "low"], cache: false }).catch((e: unknown) => {
      if (errorCode(e) === "invalid_json" || errorCode(e) === "empty_completion") return e;
      throw e;
    });
    const reply = readExplainReply(raw);
    const steps = reply ? stepsFromRegions(regions, reply.steps) : [];
    if (steps.length) return steps;
    if (reply?.message) throw new TutorError(reply.message);
    console.warn("[ordning] oväntat svar", raw);
  }
  throw new TutorError("Förslaget gick inte att läsa. Försök igen.");
}

/** Text i sidans handstil. Opus, med den kraftfullaste nivån som reserv. Här får den även skriva lösningar. */
export async function askHandwriting(
  page: Page,
  opts: { apiKey?: string; lasso: Lasso; instruction: string },
): Promise<Handwriting> {
  const sample = await cap("sample");
  if (!sample) throw new TutorError("Infoga text finns bara när Themat är öppen i Claude (appen eller claude.ai).");
  const limits = await sample.limits().catch(() => null);
  if (!limits?.images) throw new TutorError("Den här vyn kan inte skicka bilder till Claude. Öppna Themat i Claude-appen eller på claude.ai.");
  const { images, text, groups } = await writeRequest(page, opts.lasso, opts.instruction, BUDGET);
  const prompt =
    `${writePrompt(true)}\n\n---\n\nDu får ${images.length} bilder, i den här ordningen:\n` +
    images.map((i, n) => `${n + 1}. ${i.label}`).join("\n") +
    `\n\n${text}\n\n${WRITE_FORMAT}`;
  const raw = await sample.json(prompt, {
    images: await Promise.all(images.map(({ image }) => blobFrom(`data:${image.media};base64,${image.base64}`))),
    model: "claude-opus-5-6",
    modelTier: "complex",
    effort: "medium",
    cache: false,
  });
  const parsed = WriteReplySchema.safeParse(raw);
  if (!parsed.success) {
    console.warn("[handstil] oväntat svar", raw);
    throw new TutorError("Svaret gick inte att läsa. Försök igen.");
  }
  if (!parsed.data.text.trim()) throw new TutorError(parsed.data.message.trim() || "Det blev ingen text. Försök formulera om.");
  return readReply(parsed.data, groups);
}

/** En beskrivning av det markerade till explanogrammet. Här får den även förklara lösningen. */
export async function askDescription(
  page: Page,
  opts: { apiKey?: string; lasso: Lasso; effort?: Effort } & DescribeOptions,
): Promise<Phrase[]> {
  const sample = await cap("sample");
  if (!sample) throw new TutorError("Förklara finns bara när Themat är öppen i Claude (appen eller claude.ai).");
  const { main, overview, scale, offset } = await snapshot(page, opts.lasso.areas, BUDGET, opts.lasso.ids);
  const { regions, text } = describeContext(page, opts.lasso, { scale, offset, w: main.w, h: main.h }, opts);
  if (!regions.length) throw new TutorError("Det finns inget skrivet i det markerade.");
  const pics = overview ? [main, overview] : [main];
  const prompt =
    `${describePrompt(true)}\n\n---\n\nBild 1 är det markerade, ensamt (koordinaterna gäller den).` +
    `${overview ? " Bild 2 är hela sidan, liten, bara för sammanhanget." : ""}\n\n${text}\n\n${DESCRIBE_FORMAT}`;
  const raw = await sample.json(prompt, {
    images: await Promise.all(pics.map((i) => blobFrom(`data:${i.media};base64,${i.base64}`))),
    // Den snabbaste nivån skriver för dåligt.
    modelTier: opts.effort === "high" ? "complex" : "default",
    cache: false,
  });
  const parsed = DescribeReplySchema.safeParse(raw);
  const phrases = parsed.success ? phrasesFromReply(parsed.data, regions) : [];
  if (!phrases.length) throw new TutorError("Beskrivningen gick inte att läsa. Försök igen.");
  return phrases;
}

/** Plattformens felkoder som begripliga meddelanden. */
export function describeError(e: unknown): string {
  if (e instanceof TutorError) return e.message;
  switch (errorCode(e)) {
    case "not_granted":
      return "Themat har inte fått lov att använda Claude. Ladda om sidan och välj Tillåt när Claude frågar.";
    case "sampling_disabled":
    case "capability_disabled":
    case "not_declared":
      return "Claude går inte att använda härifrån för det här kontot.";
    case "rate_limited":
      return "För många frågor just nu, eller så är kontots användning slut för stunden. Vänta en stund och fråga igen.";
    case "session_expired":
      return "Du behöver logga in i Claude igen.";
    case "refused":
      return "Handledaren kunde inte svara på den här sidan. Försök formulera om eller sudda något.";
    case "invalid_json":
    case "empty_completion":
      return "Svaret gick inte att läsa. Försök igen.";
    case "images_unavailable":
    case "image_rejected":
      return "Bilden av sidan kunde inte skickas till Claude. Försök igen, eller ta bort en stor uppgiftsbild.";
    case "prompt_too_large":
      return "Sidan är för stor att skicka. Ring in en del med lassot och fråga om den.";
    case "cancelled":
      return "Frågan avbröts.";
    case null:
      return e instanceof Error ? e.message : String(e);
    default:
      return "Något gick fel hos Claude. Försök igen.";
  }
}

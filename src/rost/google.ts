import { spokenText } from "../spoken";

/*
 * Google Cloud Text-to-Speech med rösten Kore. Anropas direkt från webbläsaren
 * med den vuxnas egen nyckel, i EU. MP3 från Google är 32 kbit/s.
 * https://docs.cloud.google.com/text-to-speech/docs/chirp3-hd
 */

const URL_EU = "https://eu-texttospeech.googleapis.com/v1/text:synthesize";
export const VOICE = "Google Kore";
/** 32 kbit/s = 4 byte per millisekund. */
const BYTES_PER_MS = 4;

const REASONS: Record<string, string> = {
  API_KEY_INVALID: "Nyckeln är inte giltig. Kontrollera att hela nyckeln är inklistrad.",
  SERVICE_DISABLED: "Cloud Text-to-Speech API är inte påslaget i Google-projektet.",
  BILLING_DISABLED: "Google-projektet saknar ett betalkonto.",
  API_KEY_HTTP_REFERRER_BLOCKED: "Nyckeln får inte användas från den här webbadressen. Lägg till adressen i nyckelns begränsningar.",
  API_KEY_SERVICE_BLOCKED: "Nyckeln får inte användas för Cloud Text-to-Speech API. Ändra nyckelns begränsningar.",
};

export async function synthesize(text: string, key: string): Promise<{ mp3: string; ms: number }> {
  let res: Response;
  try {
    res = await fetch(URL_EU, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        input: { text: spokenText(text) },
        voice: { languageCode: "sv-SE", name: "sv-SE-Chirp3-HD-Kore" },
        audioConfig: { audioEncoding: "MP3" },
      }),
    });
  } catch {
    throw new Error("Google gick inte att nå. Kontrollera internet och försök igen.");
  }
  const body = (await res.json().catch(() => null)) as { audioContent?: string; error?: { message?: string; details?: { reason?: string }[] } } | null;
  if (!res.ok) {
    const reason = body?.error?.details?.find((d) => d.reason)?.reason;
    if (reason && REASONS[reason]) throw new Error(REASONS[reason]);
    if (res.status === 429) throw new Error("Google tar inte emot fler anrop just nu. Vänta en minut och försök igen.");
    throw new Error(`Google svarade ${res.status}. ${body?.error?.message ?? ""}`.trim());
  }
  if (!body?.audioContent) throw new Error("Google skickade inget ljud. Försök igen.");
  return { mp3: body.audioContent, ms: Math.max(1, Math.round((body.audioContent.length * 0.75) / BYTES_PER_MS)) };
}

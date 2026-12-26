// Rösten i artefakten: Claudes diktering (dictation) och röst (tts) där de finns,
// alltså i Chrome och skrivbordsappen. I Claude-appen på iPad finns ingen av dem:
// då skriver man eller använder tangentbordets diktering, och webbläsarens röst läser.

import type { DictationHandlers } from "../../src/voice";
import { canSpeakAloud, onVoicesChanged, speakAloud, stopSpeaking, unlockSpeech, type Listening } from "../../src/speech";
import { cap, errorCode, type Dictation, type Tts } from "./claude";

let dictation: Dictation | null = null;
let tts: Tts | null = null;
/** Användaren har stängt av uppläsning för artefakten: läs då inte med någon annan röst heller. */
let muted = false;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((f) => f());

void cap("dictation").then((d) => {
  dictation = d;
  if (d) changed();
});
void cap("tts").then(async (t) => {
  if (!t) return;
  // Bara om rösten kan svenska. Annars är webbläsarens svenska röst bättre.
  const langs = await Promise.resolve(t.languages?.()).catch(() => undefined);
  if (langs?.some((l) => l.toLowerCase().startsWith("sv"))) {
    tts = t;
    changed();
  }
});

export const dictationMode = (): "speech" | "type" => (dictation ? "speech" : "type");

const ERRORS: Record<string, string> = {
  not_granted: "Mikrofonen är inte tillåten här. Skriv i stället.",
  dismissed: "Mikrofonen är inte tillåten än. Skriv, eller försök igen.",
  unavailable: "Diktering på svenska finns inte här. Skriv i stället.",
  rate_limited: "Dikteringen är upptagen just nu. Skriv, eller försök igen om en stund.",
};
const FINE = new Set(["stopped", "viewer_stopped", "time_limit"]);

export function startDictation(h: DictationHandlers): Listening | null {
  const d = dictation;
  if (!d) return null;
  let over = false;
  const end = (code?: string) => {
    if (over) return;
    over = true;
    off.forEach((f) => f());
    if (code === "unavailable" || code === "not_granted") {
      dictation = null;
      changed();
    }
    h.onEnd(!code || FINE.has(code) ? undefined : (ERRORS[code] ?? "Dikteringen avbröts. Skriv, eller försök igen."));
  };
  const off = [
    d.onPartial(({ text }) => h.onPartial(text)),
    d.onFinal(({ text }) => h.onFinal(text)),
    d.onState(({ state, reason }) => {
      if (state === "idle") end(reason);
    }),
  ];
  d.start({ language: "sv" }).catch((e: unknown) => end(errorCode(e) ?? "upstream_error"));
  return {
    stop: () =>
      void d.stop().then(
        () => end(),
        () => end(),
      ),
  };
}

export const canNarrate = (): boolean => !muted && (tts !== null || canSpeakAloud());

export async function say(text: string, rate: number): Promise<boolean> {
  if (muted) return false;
  if (tts) {
    try {
      await tts.speak(text.slice(0, 2000), { language: "sv", rate: Math.min(1.5, rate) });
      return true;
    } catch (e) {
      const code = errorCode(e);
      if (code === "not_granted") muted = true;
      if (code !== "unavailable" && code !== "upstream_error") return false;
      tts = null;
    }
  }
  return new Promise((resolve) => {
    if (!speakAloud(text, { rate, onEnd: resolve })) resolve(false);
  });
}

export function hush(): void {
  void tts?.stop().catch(() => undefined);
  stopSpeaking();
}

export const prepareVoice = (): void => {
  if (!tts) unlockSpeech();
};

export function onVoiceChange(f: () => void): () => void {
  listeners.add(f);
  const off = onVoicesChanged(f);
  return () => {
    listeners.delete(f);
    off();
  };
}

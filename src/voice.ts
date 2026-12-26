import { canSpeak, canSpeakAloud, listenOn, onVoicesChanged, speakAloud, stopSpeaking, unlockSpeech, type Listening } from "./speech";

/*
 * Rösten i explanogrammet: diktering in och uppläsning ut. Här används
 * webbläsarens. Artefakten byter ut filen mot claude-artefact/src/voice.ts.
 */

export interface DictationHandlers {
  /** Frasen som sägs just nu. Ersätter den förra gissningen. */
  onPartial(text: string): void;
  /** En färdig fras. */
  onFinal(text: string): void;
  onEnd(error?: string): void;
}

/** speech = mikrofon, type = bara skriven text (eller tangentbordets egen diktering). */
export const dictationMode = (): "speech" | "type" => (canSpeak() ? "speech" : "type");

/** Anropas direkt i ett klick. */
export const startDictation = (h: DictationHandlers): Listening | null => listenOn(h);

export const canNarrate = (): boolean => canSpeakAloud();

/** Läs upp. true = klart, false = gick inte. */
export function say(text: string, rate: number): Promise<boolean> {
  return new Promise((resolve) => {
    if (!speakAloud(text, { rate, onEnd: resolve })) resolve(false);
  });
}

export const hush = stopSpeaking;
/** Anropas direkt i ett klick, så att uppläsningen får starta senare. */
export const prepareVoice = unlockSpeech;
export const onVoiceChange = onVoicesChanged;

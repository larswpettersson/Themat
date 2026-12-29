import {
  browserVoices,
  canSpeak,
  canSpeakAloud,
  listenOn,
  onVoicesChanged,
  preferredVoice,
  speakAloud,
  stopSpeaking,
  unlockSpeech,
  type Listening,
  type SpeechResult,
  type VoiceChoice,
} from "./speech";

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

/** Hur långt rösten har kommit: tecken in i texten, eller ms ljud. */
export type Heard = { chars: number } | { ms: number };

export interface SayOptions {
  rate?: number;
  /** När rösten hörs. */
  onStart?: () => void;
  /** Bara från röster som talar om var de är. */
  onHeard?: (h: Heard) => void;
  /** En annan röst än den valda. */
  voice?: string;
}

/** Rösten som läser, för tempot i pace.ts. */
export const voiceKey = (): string => preferredVoice();

/** Röstens fart när uppspelningen går i den här hastigheten, 1 = normal. */
export const voiceRate = (speed: number): number => speed;

/** Byt fart på det som läses. false = rösten kan inte det, frasen måste läsas om. */
export const changeRate = (_rate: number): boolean => false;

/** Läs upp. Börja i ett klick, se speaker.ts. */
export function say(text: string, { rate = 1, onStart, onHeard, voice }: SayOptions = {}): Promise<SpeechResult> {
  return new Promise((resolve) => {
    const started = speakAloud(text, { rate, voice, onStart, onWord: (chars) => onHeard?.({ chars }), onEnd: resolve });
    if (!started) resolve("failed");
  });
}

/** Rösterna som går att välja i inställningarna. */
export const voiceChoices = (): VoiceChoice[] => browserVoices();

/** Vilken röst som läser, och varför. Bara i artefakten, som har mer än en sort. */
export const voiceStatus = (): string | null => null;
/** Platsen för Claudes ljudknapp. Bara i artefakten. */
export const hasSoundSlot = (): boolean => false;
export const soundSlot = (_el: Element | null): void => undefined;
export const needsSound = (): boolean => false;
/** Claude äger ljudet och det är av. Bara i artefakten. */
export const soundOff = (): boolean => false;

export const hush = stopSpeaking;
/** Anropas direkt i ett klick, så att uppläsningen får starta senare. */
export const prepareVoice = unlockSpeech;
export const onVoiceChange = onVoicesChanged;

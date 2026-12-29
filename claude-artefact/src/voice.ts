// Rösten i artefakten: Claudes diktering (dictation) och röst (tts) där de finns,
// annars webbläsarens. På vissa enheter måste användaren slå på ljudet med Claudes egen knapp. I Claude-appen
// på iPad och iPhone finns ingen mikrofon för artefakter: då används tangentbordets.

import type { DictationHandlers, Heard, SayOptions } from "../../src/voice";
import { spokenText } from "../../src/spoken";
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
} from "../../src/speech";
import { cap, capLate, errorCode, type Dictation, type Tts } from "./claude";

let dictation: Dictation | null = null;
let tts: Tts | null = null;
/** Den som följer läsningen som pågår. */
let heard: ((h: Heard) => void) | null = null;
/** Användaren har stängt av uppläsning för artefakten: läs då inte med någon annan röst heller. */
let muted = false;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((f) => f());

void cap("dictation").then((d) => {
  dictation = d;
  if (d) changed();
});
/** Väntar fortfarande på besked om Claudes röst. */
let waiting = true;
/** Claudes egen ljudknapp: om Claude äger ljudet här, och om användaren har slagit på det. */
let owned = false;
let soundOn = false;
/** Claude har svarat för en riktig plats i raden. */
let asked = false;
// Utan tidsgräns: rösten kan dröja över en minut och används då från nästa fras.
void capLate("tts").then((t) => {
  waiting = false;
  tts = t;
  if (t) {
    // Rösten används även när språklistan saknar svenska: då känner Claude själv igen språket.
    t.onPosition?.((e) => heard?.({ ms: e.ms }));
    t.onSound?.((e) => {
      owned ||= e.drawn;
      soundOn = e.on;
      changed();
    });
    void askForSound(null);
  }
  changed();
});

async function askForSound(slot: Element | null): Promise<void> {
  const mine = await Promise.resolve(tts?.soundButton?.(slot, { tone: "light" })).catch(() => undefined);
  if (mine === undefined) return;
  owned ||= mine;
  if (slot) asked = true;
  changed();
}

/** I Safari och andra webbläsare får sidan använda webbläsarens taligenkänning, i Claude-apparna aldrig. */
let browserMic = true;
void cap("permissions").then(async (p) => {
  const state = await Promise.resolve(p?.state("speech")).catch(() => undefined);
  if (state === "unavailable") {
    browserMic = false;
    changed();
  }
});
const inApp = (): boolean => /\bClaude\b/i.test(navigator.userAgent);

export const dictationMode = (): "speech" | "type" => (dictation || (browserMic && !inApp() && canSpeak()) ? "speech" : "type");

const ERRORS: Record<string, string> = {
  not_granted: "Mikrofonen är inte tillåten här. Skriv i stället.",
  dismissed: "Mikrofonen är inte tillåten än. Skriv, eller försök igen.",
  unavailable: "Diktering på svenska finns inte här. Skriv i stället.",
  rate_limited: "Dikteringen är upptagen just nu. Skriv, eller försök igen om en stund.",
};
const FINE = new Set(["stopped", "viewer_stopped", "time_limit"]);

export function startDictation(h: DictationHandlers): Listening | null {
  const d = dictation;
  if (!d)
    return listenOn({
      ...h,
      onEnd: (error) => {
        // Säger man ja första gången laddas sidan om. Annars finns tangentbordets mikrofon kvar.
        changed();
        h.onEnd(error);
      },
    });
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

const CLAUDE = "claude";
/** Rösten som lät bäst på svenska. */
const CLAUDE_VOICE = "buttery";
/** Claudes röst är lite långsam på svenska. */
const CLAUDE_RATE = 1.1;
/** Claudes röst klarar 0,7 till 1,5. */
const claudeRate = (rate: number): number => Math.round(Math.max(0.7, Math.min(1.5, rate * CLAUDE_RATE)) * 1000) / 1000;
/** Så länge vilar Claudes röst efter två fel i rad. Ett enda fel gäller bara den frasen. */
const REST_MS = 60_000;
let failures = 0;
let restUntil = 0;
/** Enhetens röst tog över den senaste frasen. */
let fellBack = false;
/** Claudes röst läser just nu. */
let claudeReads = false;

/** Får Claudes röst läsa om ingen annan är vald? */
const wanted = (id: string): boolean => id === "" || id === CLAUDE;
/** Claudes röst, om den kan läsa nu och ingen annan är vald. */
const withClaude = (id: string): Tts | null => (wanted(id) && (!owned || soundOn) && performance.now() >= restUntil ? tts : null);

/** Ska raden ha en plats för Claudes ljudknapp? */
export const hasSoundSlot = (): boolean => !!tts?.soundButton && !muted && wanted(preferredVoice()) && (owned || !asked);
export const soundSlot = (el: Element | null): void => void askForSound(el);
/** Claude äger ljudet, och användaren har inte slagit på det än. */
export const soundOff = (): boolean => owned && !soundOn;
/** Claudes röst väntar på att användaren slår på ljudet. */
export const needsSound = (): boolean => soundOff() && hasSoundSlot();

/** Vilken röst som läser, och varför. */
export function voiceStatus(): string | null {
  if (muted) return "Uppläsning är avstängd för Themat i Claudes behörigheter.";
  if (waiting) return "Väntar på Claudes röst. Så länge läser enhetens röst.";
  if (!tts) return "Claude erbjuder ingen egen röst här. Enhetens röst läser.";
  if (soundOff()) return "Claudes röst är avstängd tills du trycker på ljudknappen i raden under ▶ Spela upp. Så länge läser enhetens röst.";
  if (performance.now() < restUntil) return "Claudes röst svarar inte just nu. Enhetens röst läser, och appen försöker igen om en minut.";
  return "Automatisk är Claudes röst Buttery.";
}

/** Rösten som läser, för tempot i pace.ts. "" = enhetens automatiska. */
export const voiceKey = (): string => {
  const id = preferredVoice();
  return withClaude(id) && !fellBack ? CLAUDE : id === CLAUDE ? "" : id;
};

/** Röstens fart när uppspelningen går i den här hastigheten, 1 = normal. */
export const voiceRate = (speed: number): number => (withClaude(preferredVoice()) ? claudeRate(speed) / CLAUDE_RATE : speed);

/** Byt fart på det som läses. false = rösten kan inte det, frasen måste läsas om. */
export function changeRate(rate: number): boolean {
  if (!claudeReads || !tts?.setRate) return false;
  void tts.setRate(claudeRate(rate)).catch(() => undefined);
  return true;
}

export const voiceChoices = (): VoiceChoice[] => [...(tts ? [{ id: CLAUDE, name: "Claude (Buttery)" }] : []), ...browserVoices()];

export async function say(text: string, { rate = 1, onStart, onHeard, voice }: SayOptions = {}): Promise<SpeechResult> {
  if (muted) return "stopped";
  // Provar man just Claudes röst visar Claude själv sin ljudknapp om den behövs.
  const claude = voice === CLAUDE ? tts : withClaude(voice ?? preferredVoice());
  if (claude) {
    let started = false;
    const start = () => {
      if (!started) onStart?.();
      started = true;
    };
    const follow = (h: Heard) => {
      start();
      onHeard?.(h);
    };
    heard = follow;
    // En ny läsning med Claudes röst ersätter den förra, men enhetens röst måste tystas här.
    stopSpeaking();
    claudeReads = true;
    try {
      await claude.speak(spokenText(text).slice(0, 2000), { voice: CLAUDE_VOICE, language: "sv", rate: claudeRate(rate) });
      start();
      failures = 0;
      restUntil = 0;
      fellBack = false;
      return "ok";
    } catch (e) {
      const code = errorCode(e);
      if (code === "not_granted") {
        muted = true;
        changed();
      }
      if (code === "stopped" || code === "not_granted") return "stopped";
      // Tillfälligt: för många läsningar, mikrofonen är på eller ett tryck saknas. Säg till och låt användaren försöka igen.
      if (code !== "unavailable" && code !== "upstream_error") return "failed";
      // Bara den här frasen: nästa försöker med Claudes röst igen.
      fellBack = true;
      if (++failures >= 2) {
        restUntil = performance.now() + REST_MS;
        // Inställningar ska visa att vilan är slut.
        setTimeout(changed, REST_MS + 50);
      }
      changed();
    } finally {
      if (heard === follow) {
        heard = null;
        claudeReads = false;
      }
    }
  }
  // Direkt i trycket: iPhone och iPad tystar annars enhetens röst.
  void tts?.stop().catch(() => undefined);
  return new Promise((resolve) => {
    const started = speakAloud(text, { rate, voice, onStart, onWord: (chars) => onHeard?.({ chars }), onEnd: resolve });
    if (!started) resolve("failed");
  });
}

export function hush(): void {
  void tts?.stop().catch(() => undefined);
  stopSpeaking();
}

export const prepareVoice = (): void => {
  if (!withClaude(preferredVoice())) unlockSpeech();
};

export function onVoiceChange(f: () => void): () => void {
  listeners.add(f);
  const off = onVoicesChanged(f);
  return () => {
    listeners.delete(f);
    off();
  };
}

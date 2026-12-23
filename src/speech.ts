import { GOOGLE } from "./platform";

// Röstfråga med webbläsarens taligenkänning. Ljudet skickas till webbläsarens
// tjänst (Google i Chrome, Apple på iPad), därför finns den inte i versionen
// utan Google.

interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}
type RecognitionCtor = new () => Recognition;

function ctor(): RecognitionCtor | null {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

let blocked = false;

/** Finns röstinmatning här? */
export function canSpeak(): boolean {
  return GOOGLE && !blocked && ctor() !== null;
}

export interface Listening {
  stop(): void;
}

export interface Spoken {
  stop(): void;
}

export function canSpeakAloud(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.speechSynthesis?.speak === "function" &&
    typeof SpeechSynthesisUtterance !== "undefined"
  );
}

export function stopSpeaking(): void {
  if (!canSpeakAloud()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    return;
  }
}

export function speakAloud(text: string): Spoken | null {
  const message = text.trim();
  if (!message || !canSpeakAloud()) return null;
  try {
    const synthesis = window.speechSynthesis;
    synthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(message);
    utterance.lang = "sv-SE";
    synthesis.speak(utterance);
    return { stop: () => synthesis.cancel() };
  } catch {
    return null;
  }
}

/**
 * Lyssna på svenska. onText får hela texten hittills (även preliminär),
 * onEnd kallas när lyssnandet slutar, med ett felmeddelande om något gick fel.
 */
export function listen(onText: (text: string) => void, onEnd: (error?: string) => void): Listening | null {
  const C = ctor();
  if (!C) return null;
  const r = new C();
  r.lang = "sv-SE";
  r.interimResults = true;
  r.continuous = false;
  let error: string | undefined;
  r.onresult = (e) => {
    let text = "";
    for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript;
    onText(text);
  };
  r.onerror = (e) => {
    if (e.error === "not-allowed" || e.error === "service-not-allowed") {
      blocked = true;
      error = "Mikrofonen är inte tillåten här. Skriv frågan i stället.";
    } else if (e.error === "no-speech") {
      error = "Hörde inget. Försök igen.";
    } else if (e.error !== "aborted") {
      error = "Röstinmatningen fungerade inte. Skriv frågan i stället.";
    }
  };
  r.onend = () => onEnd(error);
  try {
    r.start();
  } catch {
    return null;
  }
  return { stop: () => r.stop() };
}

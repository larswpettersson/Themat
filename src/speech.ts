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

// Uppläsning av handledartips med webbläsarens talsyntes. Rösten kan vara en
// nätverksröst (till exempel "Google svenska" i Chrome), som skickar texten till
// röstens tjänst. I versionen utan Google används därför bara röster som körs på
// enheten (localService); finns ingen sådan svensk röst läses ingenting upp.

function synthesis(): SpeechSynthesis | null {
  if (typeof window === "undefined" || typeof SpeechSynthesisUtterance === "undefined") return null;
  const s = window.speechSynthesis;
  return s && typeof s.speak === "function" ? s : null;
}

/** Den röst som ska användas, undefined = webbläsarens svenska standardröst, null = ingen tillåten röst. */
function voice(s: SpeechSynthesis): SpeechSynthesisVoice | undefined | null {
  if (GOOGLE) return undefined;
  const voices = typeof s.getVoices === "function" ? s.getVoices() : [];
  const local = voices.filter((v) => v.localService && v.lang.toLowerCase().startsWith("sv"));
  return local.find((v) => v.default) ?? local[0] ?? null;
}

/** Kan tips läsas upp här? Röstlistan kan laddas sent: lyssna på onVoicesChanged. */
export function canSpeakAloud(): boolean {
  const s = synthesis();
  return s !== null && voice(s) !== null;
}

/** Anropa f när röstlistan ändras. Returnerar en avregistrering. */
export function onVoicesChanged(f: () => void): () => void {
  const s = synthesis();
  if (!s || typeof s.addEventListener !== "function") return () => undefined;
  s.addEventListener("voiceschanged", f);
  return () => s.removeEventListener("voiceschanged", f);
}

export function stopSpeaking(): void {
  try {
    synthesis()?.cancel();
  } catch {
    /* inget att avbryta */
  }
}

/**
 * Anropas direkt i ett klick (före await). Chrome och Safari på iPad läser bara
 * upp efter en användarhandling, och svaret från handledaren kommer flera
 * sekunder senare. Ett tomt yttrande i klicket låser upp talsyntesen.
 */
export function unlockSpeech(): void {
  const s = synthesis();
  if (!s) return;
  try {
    s.cancel();
    const v = voice(s);
    if (v === null) return;
    const u = new SpeechSynthesisUtterance("");
    if (v) u.voice = v;
    u.volume = 0;
    s.speak(u);
  } catch {
    /* uppläsning är ett tillägg: texten finns kvar i bubblan */
  }
}

export function speakAloud(text: string): Spoken | null {
  const message = text.trim();
  const s = synthesis();
  if (!message || !s) return null;
  try {
    const v = voice(s);
    if (v === null) return null;
    s.cancel();
    const utterance = new SpeechSynthesisUtterance(message);
    utterance.lang = "sv-SE";
    if (v) utterance.voice = v;
    s.speak(utterance);
    return { stop: () => s.cancel() };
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

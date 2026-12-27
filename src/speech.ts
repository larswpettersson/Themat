import { GOOGLE } from "./platform";
import { spokenText } from "./spoken";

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

/** Rösten som valts i inställningarna (voiceURI), "" = automatiskt. */
let preferred = "";
export const preferVoice = (id: string): void => {
  preferred = id;
};
export const preferredVoice = (): string => preferred;

/** Svenska röster som får användas. Utan Google bara de som körs på enheten. */
function swedish(s: SpeechSynthesis): SpeechSynthesisVoice[] {
  const voices = typeof s.getVoices === "function" ? s.getVoices() : [];
  return voices.filter((v) => (GOOGLE || v.localService) && v.lang.toLowerCase().startsWith("sv"));
}

export interface VoiceChoice {
  id: string;
  name: string;
}

export function browserVoices(): VoiceChoice[] {
  const s = synthesis();
  return s ? swedish(s).map((v) => ({ id: v.voiceURI, name: v.name })) : [];
}

/** Den röst som ska användas, undefined = webbläsarens svenska standardröst, null = ingen tillåten röst. */
function voice(s: SpeechSynthesis, id = preferred): SpeechSynthesisVoice | undefined | null {
  const allowed = swedish(s);
  const chosen = id ? allowed.find((v) => v.voiceURI === id) : undefined;
  if (chosen) return chosen;
  if (GOOGLE) return undefined;
  return allowed.find((v) => v.default) ?? allowed[0] ?? null;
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

/** Yttrandet som läses. Referensen behövs också för att webbläsaren inte ska städa bort det mitt i. */
let current: SpeechSynthesisUtterance | null = null;
/** När det tomma yttrandet i unlockSpeech lades i kön. */
let unlockedAt = -Infinity;

/** Avbryt bara om något läses: tal direkt efter cancel() kan bli tyst på iPhone och iPad. */
function clearQueue(s: SpeechSynthesis) {
  if (s.speaking || s.pending) s.cancel();
}

export function stopSpeaking(): void {
  current = null;
  try {
    const s = synthesis();
    if (s) clearQueue(s);
  } catch {
    /* inget att avbryta */
  }
}

/**
 * Anropas direkt i ett klick (före await), när det som ska läsas inte är klart
 * än. Ett tomt yttrande låser upp talsyntesen. Finns texten redan ska den läsas
 * direkt i klicket i stället: det tomma yttrandet räcker inte alltid på iPhone.
 */
export function unlockSpeech(): void {
  const s = synthesis();
  if (!s) return;
  try {
    clearQueue(s);
    const v = voice(s);
    if (v === null) return;
    const u = new SpeechSynthesisUtterance("");
    if (v) u.voice = v;
    u.volume = 0;
    unlockedAt = performance.now();
    s.speak(u);
  } catch {
    /* uppläsning är ett tillägg: texten finns kvar i bubblan */
  }
}

/** ok = uppläst, stopped = avbrutet av oss, failed = rösten kom aldrig igång. */
export type SpeechResult = "ok" | "stopped" | "failed";
/** Så länge får rösten på sig att börja. Nätverksröster kan behöva någon sekund. */
const START_MS = 3000;

export function speakAloud(
  text: string,
  opts: { rate?: number; voice?: string; onStart?: () => void; onWord?: (at: number) => void; onEnd?: (r: SpeechResult) => void } = {},
): Spoken | null {
  const message = spokenText(text);
  const s = synthesis();
  if (!message || !s) return null;
  try {
    const v = voice(s, opts.voice);
    if (v === null) return null;
    // Det tomma yttrandet från samma klick får ligga kvar i kön.
    if (performance.now() - unlockedAt > 500) clearQueue(s);
    const utterance = new SpeechSynthesisUtterance(message);
    utterance.lang = "sv-SE";
    if (v) utterance.voice = v;
    utterance.rate = opts.rate ?? 1;
    current = utterance;
    if (opts.onEnd) {
      const timer = setTimeout(() => opts.onEnd?.(current === utterance ? "failed" : "stopped"), START_MS);
      utterance.onstart = () => {
        clearTimeout(timer);
        opts.onStart?.();
      };
      utterance.onboundary = (e) => opts.onWord?.(e.charIndex);
      utterance.onend = () => {
        clearTimeout(timer);
        opts.onEnd?.(current === utterance ? "ok" : "stopped");
      };
      utterance.onerror = () => {
        clearTimeout(timer);
        opts.onEnd?.(current === utterance ? "failed" : "stopped");
      };
    }
    s.speak(utterance);
    return { stop: stopSpeaking };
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

/**
 * Lyssna på svenska tills stop() anropas. Fraserna kommer en och en, så att de
 * kan kopplas till det som ritas under tiden. Chrome slutar lyssna vid tystnad:
 * då börjar vi om.
 */
export function listenOn(h: {
  onPartial: (text: string) => void;
  onFinal: (text: string) => void;
  onEnd: (error?: string) => void;
}): Listening | null {
  const C = ctor();
  if (!C) return null;
  let stopped = false;
  let error: string | undefined;
  let r: Recognition;
  let startedAt = 0;
  let quick = 0;
  const begin = () => {
    r = new C();
    r.lang = "sv-SE";
    r.interimResults = true;
    r.continuous = true;
    let done = 0;
    r.onresult = (e) => {
      let partial = "";
      for (let i = done; i < e.results.length; i++) {
        const text = e.results[i][0].transcript;
        if (e.results[i].isFinal) {
          done = i + 1;
          h.onFinal(text);
        } else partial += text;
      }
      h.onPartial(partial);
    };
    r.onerror = (e) => {
      if (e.error === "no-speech" || e.error === "aborted") return;
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        blocked = true;
        error = "Mikrofonen är inte tillåten här. Skriv i stället.";
      } else error = "Taligenkänningen fungerade inte. Skriv i stället.";
    };
    r.onend = () => {
      // Slutar den direkt flera gånger i rad är det något som är fel.
      quick = Date.now() - startedAt < 500 ? quick + 1 : 0;
      if (!stopped && !error && quick > 3) error = "Taligenkänningen fungerade inte. Skriv i stället.";
      if (stopped || error) h.onEnd(error);
      else {
        try {
          begin();
        } catch {
          h.onEnd("Taligenkänningen fungerade inte. Skriv i stället.");
        }
      }
    };
    startedAt = Date.now();
    r.start();
  };
  try {
    begin();
  } catch {
    return null;
  }
  return {
    stop: () => {
      stopped = true;
      r.stop();
    },
  };
}

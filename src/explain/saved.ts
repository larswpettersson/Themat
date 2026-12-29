import { storage } from "../lib/storage";
import type { Explain, Notebook } from "../types";
import type { Heard, SayOptions } from "../voice";
import type { SpeechResult } from "../speech";
import { phraseMs } from "./order";
import { soundIds, type SoundFile } from "./soundFile";

/*
 * Ljud som är sparat i förväg, se soundFile.ts. Samma ljud spelas då i alla miljöer. Ändras en fras stämmer inte ljudet längre, och då
 * läser enhetens röst hela explanogrammet: två röster blandas aldrig.
 */

interface Loaded {
  voice: string;
  /** Skapad av en AI. Det ska synas för den som lyssnar. */
  ai: boolean;
  /** Hur lång tid rösten tar på sig jämfört med phraseMs. */
  pace: number;
  urls: Map<string, string>;
}

const loaded = new Map<string, Loaded>();
const loading = new Set<string>();

/** Adress till ett ljud som ligger i minnet. */
export const mp3Url = (mp3: string): string => URL.createObjectURL(new Blob([Uint8Array.from(atob(mp3), (c) => c.charCodeAt(0))], { type: "audio/mpeg" }));

/** Hämta ljudet i förväg: iPhone och iPad kräver att det finns när man trycker på Spela. */
export async function preloadSound(id: string): Promise<void> {
  if (loaded.has(id) || loading.has(id)) return;
  loading.add(id);
  try {
    const file = await storage.loadSound(id);
    if (!file?.parts.length) return;
    const urls = new Map(
      file.parts.map((p) => [p.text, mp3Url(p.mp3)]),
    );
    const sum = (f: (p: SoundFile["parts"][number]) => number) => file.parts.reduce((n, p) => n + f(p), 0);
    loaded.set(id, { voice: file.voice, ai: file.kind !== "recorded", pace: sum((p) => p.ms) / sum((p) => phraseMs(p.text)), urls });
  } catch (e) {
    console.warn("[ljud] kunde inte hämtas", e);
  } finally {
    loading.delete(id);
  }
}

/** Ta bort ljuden till ett block som raderas eller ersätts, utom dem som det nya blocket (keep) använder. */
export async function dropSounds(nb: Notebook, keep?: Notebook): Promise<void> {
  const kept = new Set(keep ? soundIds(keep) : []);
  for (const id of soundIds(nb)) {
    if (kept.has(id)) continue;
    loaded.get(id)?.urls.forEach((u) => URL.revokeObjectURL(u));
    loaded.delete(id);
    await storage.removeSound(id).catch((e) => console.warn("[ljud] kunde inte tas bort", e));
  }
}

/** Det sparade ljudet, om det är hämtat och finns för alla fraserna. */
export function soundFor(explain: Explain | undefined, texts: string[]): Loaded | null {
  const l = explain?.audio && loaded.get(explain.audio);
  return l && texts.length && texts.every((t) => l.urls.has(t)) ? l : null;
}

/** Varför det sparade ljudet inte spelas. null = explanogrammet har inget ljud, eller så går det att spela. */
export function whyNoSound(explain: Explain | undefined, texts: string[]): "missing" | "changed" | null {
  if (!explain?.audio || !texts.length || soundFor(explain, texts)) return null;
  return loaded.has(explain.audio) ? "changed" : "missing";
}

/** 0,05 s tystnad som WAV: låser upp ljudet i ett tryck när ingen fras ska läsas direkt. */
function silentUrl(): string {
  const n = 400;
  const v = new DataView(new ArrayBuffer(44 + n));
  const text = (at: number, t: string) => [...t].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  v.setUint32(4, 36 + n, true);
  text(8, "WAVEfmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true);
  v.setUint32(28, 8000, true);
  v.setUint16(32, 1, true);
  v.setUint16(34, 8, true);
  text(36, "data");
  v.setUint32(40, n, true);
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([v], { type: "audio/wav" }));
}
let silent = "";
let audio: HTMLAudioElement | null = null;
/** Avslutar läsningen som pågår. */
let end: ((r: SpeechResult) => void) | null = null;

export function stopSound(): void {
  end?.("stopped");
  audio?.pause();
}

/** Anropas direkt i ett tryck. Samma ljudelement används sedan för alla fraser. */
export function unlockSound(): void {
  stopSound();
  audio ??= new Audio();
  audio.src = silent ||= silentUrl();
  void audio.play().catch(() => undefined);
}

export function setSoundRate(rate: number): void {
  if (audio) audio.playbackRate = rate;
}

/** Spela en fras. Första gången i ett tryck, se speaker.ts. */
export function playSound(url: string, { rate = 1, onStart, onHeard }: SayOptions & { onHeard?: (h: Heard) => void }): Promise<SpeechResult> {
  stopSound();
  const a = (audio ??= new Audio());
  return new Promise((resolve) => {
    let ms = 0;
    let last = 0;
    const heard = () => {
      // Så mycket ljud som har hörts, i verklig tid.
      ms += ((a.currentTime - last) * 1000) / a.playbackRate;
      last = a.currentTime;
      onHeard?.({ ms });
    };
    const done = (r: SpeechResult) => {
      if (end !== done) return;
      end = null;
      a.onplaying = a.ontimeupdate = a.onended = a.onerror = null;
      resolve(r);
    };
    end = done;
    a.onplaying = () => onStart?.();
    a.ontimeupdate = heard;
    a.onended = () => done("ok");
    a.onerror = () => done("failed");
    a.defaultPlaybackRate = rate;
    a.src = url;
    a.playbackRate = rate;
    a.play().catch(() => done("failed"));
  });
}

import { encode, RATE } from "./mp3";

/*
 * Spela in en mening från mikrofonen. Allt sker på enheten: ljudet skickas inte
 * till någon tjänst. Mikrofonen stängs efter varje mening, eftersom iPhone och
 * iPad spelar upp ljud svagare så länge den är öppen (bugs.webkit.org 236219).
 */

export interface Recording {
  /** Sluta, och få meningen som MP3. */
  stop(): Promise<{ mp3: string; ms: number }>;
  /** Sluta utan att behålla något. */
  cancel(): void;
}

/** En mening är kort. Glömmer man att stoppa slutar inspelningen själv. */
export const MAX_MS = 60_000;

/** Den svagaste inspelning som godtas blir starkare än så här efter toPcm. */
const SILENT = 0.02;
/** Mikrofonens egen inspelning, innan den görs om till MP3. Hög, så att ljudet inte försämras två gånger. */
const MIC_BITS = 128_000;
/** Så länge får mikrofonen dröja innan den ger upp. */
const START_MS = 5_000;

/** Safari: säg till när ljudet ska spelas upp som vanligt igen. */
const session = (type: "play-and-record" | "playback") => {
  const s = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
  try {
    if (s) s.type = type;
  } catch {
    /* gäller bara volymen */
  }
};

/** Klar när mikrofonen är stängd efter förra inspelningen, även en som ångrades medan den startade. */
let free: Promise<void> = Promise.resolve();

function micError(e: unknown): Error {
  const name = e instanceof DOMException ? e.name : "";
  if (name === "NotAllowedError" || name === "SecurityError")
    return new Error("Mikrofonen är inte tillåten. Tillåt den för webbplatsen i webbläsarens inställningar och försök igen.");
  if (name === "NotFoundError") return new Error("Ingen mikrofon hittades.");
  return new Error("Mikrofonen gick inte att starta. Används den av en annan app?");
}

/**
 * Mikrofonen. calm: låt enheten dämpa bakgrundsljud. Då behandlas rösten som i ett
 * samtal och låter metallisk, så det är av annars. Ekodämpningen är på i
 * webbläsaren om man inte säger något.
 */
async function openMic(calm: boolean): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, noiseSuppression: calm, autoGainControl: calm, echoCancellation: calm },
    });
  } catch (e) {
    // En del headset klarar inte valen. Bara namnet jämförs: i en del webbläsare är felet ingen DOMException.
    if ((e as Error | undefined)?.name === "OverconstrainedError") return navigator.mediaDevices.getUserMedia({ audio: true });
    throw e;
  }
}

/** Anropas i ett tryck. calm: dämpa bakgrundsljud. onLost: inspelningen avbröts, till exempel av ett samtal eller ett byte av app. */
export async function record(calm: boolean, onLost: () => void): Promise<Recording> {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") throw new Error("Den här webbläsaren kan inte spela in ljud.");
  let stream: MediaStream;
  // Bara en mikrofon åt gången.
  const before = free;
  let release = () => {};
  free = new Promise((resolve) => (release = resolve));
  await before;
  const quiet = () => {
    session("playback");
    release();
  };
  session("play-and-record");
  try {
    stream = await openMic(calm);
  } catch (e) {
    quiet();
    throw micError(e);
  }
  let open = true;
  const close = () => {
    if (!open) return;
    open = false;
    document.removeEventListener("visibilitychange", hidden);
    stream.getTracks().forEach((t) => t.stop());
    quiet();
  };
  const lost = () => {
    if (!open) return;
    close();
    onLost();
  };
  const hidden = () => document.hidden && lost();
  try {
    const recorder = new MediaRecorder(stream, { audioBitsPerSecond: MIC_BITS });
    const data: Blob[] = [];
    recorder.ondataavailable = (e) => void data.push(e.data);
    recorder.onerror = lost;
    const stopped = new Promise<void>((resolve) => recorder.addEventListener("stop", () => resolve()));
    stream.getAudioTracks().forEach((t) => {
      t.onended = lost;
      t.onmute = lost;
    });
    document.addEventListener("visibilitychange", hidden);
    const started = new Promise<void>((resolve) => recorder.addEventListener("start", () => resolve()));
    recorder.start();
    let timer = 0;
    const late = new Promise<never>((_, reject) => (timer = window.setTimeout(() => reject(new Error("start")), START_MS)));
    await Promise.race([started, late]).finally(() => clearTimeout(timer));
    return {
      async stop() {
        if (recorder.state !== "inactive") recorder.stop();
        await stopped;
        close();
        const raw = await new Blob(data, { type: recorder.mimeType }).arrayBuffer();
        // Avkodaren räknar själv om till rätt takt.
        const audio = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(raw).catch(() => {
          throw new Error("Inspelningen gick inte att läsa. Försök igen.");
        });
        const part = await encode(audio.getChannelData(0));
        // Lyssna på resultatet: en tyst fil ska aldrig se ut som en lyckad inspelning.
        const back = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(Uint8Array.from(atob(part.mp3), (c) => c.charCodeAt(0)).buffer);
        if (back.getChannelData(0).reduce((m, s) => Math.max(m, Math.abs(s)), 0) < SILENT) throw new Error("Ljudet blev tyst när det gjordes om till MP3. Spela in meningen igen.");
        return part;
      },
      cancel: close,
    };
  } catch (e) {
    close();
    throw micError(e);
  }
}

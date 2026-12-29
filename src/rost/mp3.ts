/*
 * En inspelad mening: klipp bort tystnaden, jämna ut volymen och gör om till MP3
 * i 32 kbit/s, samma format som ljudet från Google. Ingen DOM här.
 */

export const RATE = 24_000;
const KBPS = 32;
/** En ram i 24 kHz. Får lamejs större bitar än så i 32 kbit/s blir ljudet tyst, utan något fel. */
const FRAME = 576;
const WINDOW = RATE / 50; // 20 ms
/** Så mycket luft lämnas före och efter talet. */
const PAD = RATE * 0.15;
/** Svagare än så är inget tal, bara brus. */
const FLOOR = 0.01;

/** Talet i inspelningen, utan tystnad i början och slutet. null = ingenting hördes. */
export function trimSpeech(samples: Float32Array): Float32Array | null {
  const levels: number[] = [];
  for (let i = 0; i < samples.length; i += WINDOW) {
    let sum = 0;
    const end = Math.min(samples.length, i + WINDOW);
    for (let j = i; j < end; j++) sum += samples[j] ** 2;
    levels.push(Math.sqrt(sum / (end - i)));
  }
  const loudest = levels.reduce((a, b) => Math.max(a, b), 0);
  if (loudest < FLOOR) return null;
  // En svag konsonant i början är mycket svagare än vokalerna.
  const limit = Math.max(FLOOR / 2, loudest * 0.05);
  const first = levels.findIndex((l) => l >= limit);
  const last = levels.findLastIndex((l) => l >= limit);
  return samples.slice(Math.max(0, first * WINDOW - PAD), Math.min(samples.length, (last + 1) * WINDOW + PAD));
}

/** Lika starkt i alla meningar: den starkaste punkten hamnar strax under taket. Höjer högst 8 gånger. */
export function toPcm(samples: Float32Array): Int16Array {
  const peak = samples.reduce((m, s) => Math.max(m, Math.abs(s)), 0);
  const gain = peak ? Math.min(8, 0.89 / peak) : 1;
  return Int16Array.from(samples, (s) => Math.round(s * gain * 32767));
}

function base64(chunks: Uint8Array[]): string {
  let s = "";
  for (const c of chunks) for (let i = 0; i < c.length; i += 8192) s += String.fromCharCode(...c.subarray(i, i + 8192));
  return btoa(s);
}

export async function encode(samples: Float32Array): Promise<{ mp3: string; ms: number }> {
  const speech = trimSpeech(samples);
  if (!speech) throw new Error("Inget hördes. Kontrollera mikrofonen och försök igen.");
  // Hämtas först när någon spelar in.
  const { Mp3Encoder } = await import("@breezystack/lamejs");
  const encoder = new Mp3Encoder(1, RATE, KBPS);
  const pcm = toPcm(speech);
  const chunks: Uint8Array[] = [];
  for (let i = 0; i < pcm.length; i += FRAME) chunks.push(Uint8Array.from(encoder.encodeBuffer(pcm.subarray(i, i + FRAME))));
  chunks.push(Uint8Array.from(encoder.flush()));
  return { mp3: base64(chunks), ms: Math.round((speech.length / RATE) * 1000) };
}

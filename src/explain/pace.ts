import { preferredVoice } from "../speech";

/*
 * Röstens tempo: hur lång tid den tar på sig jämfört med phraseMs. Mäts när den
 * läser, och sparas på enheten för varje röst, så att pennan stämmer nästa gång.
 */

const KEY = "themat.pace";
const clamp = (x: number) => Math.max(0.5, Math.min(2, x));

function load(): Record<string, number> {
  try {
    const all: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return all && typeof all === "object" ? (all as Record<string, number>) : {};
  } catch {
    return {};
  }
}

let cache: Record<string, number> | null = null;

/** 1 = som phraseMs, 2 = dubbelt så lång tid. */
export function paceOf(): number {
  const p = (cache ??= load())[preferredVoice()];
  return typeof p === "number" && Number.isFinite(p) ? clamp(p) : 1;
}

/** Nytt tempo efter en läsning: ett par läsningar räcker, men en enstaka konstig får inte styra. */
export const nextPace = (old: number, measured: number): number => clamp(old + (clamp(measured) - old) * 0.5);

/** ms: så lång tid läsningen tog i normal hastighet. expected: enligt phraseMs. */
export function learnPace(ms: number, expected: number): void {
  // För korta läsningar säger inget om tempot.
  if (ms < 800 || expected < 800) return;
  cache = { ...(cache ?? load()), [preferredVoice()]: nextPace(paceOf(), ms / expected) };
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    /* gäller då bara tills sidan stängs */
  }
}

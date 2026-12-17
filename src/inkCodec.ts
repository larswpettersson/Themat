import type { Pt } from "./types";

/*
 * Kompakt textkodning av penndrag. Varje tal delta-kodas mot förra punkten,
 * zigzag-kodas (så att små negativa tal också blir små) och skrivs i grupper om
 * 5 bitar. Ett tecken ur FINAL avslutar ett tal, tecken ur MORE betyder att fler
 * grupper följer. Inga tecken behöver escapas i JSON. Små steg tar ett eller två
 * tecken, mot ungefär 15–20 tecken för ett decimaltal i JSON.
 */
const FINAL = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdef";
const MORE = "ghijklmnopqrstuvwxyz0123456789-_";
const FINAL_OF = new Map([...FINAL].map((c, i) => [c, i]));
const MORE_OF = new Map([...MORE].map((c, i) => [c, i]));

export function encodeInts(nums: number[]): string {
  let out = "";
  for (const n of nums) {
    // Zigzag: 0, -1, 1, -2, 2 … → 0, 1, 2, 3, 4 … (utan 32-bitarsgräns).
    let z = n < 0 ? -2 * n - 1 : 2 * n;
    while (z >= 32) {
      out += MORE[z % 32];
      z = Math.floor(z / 32);
    }
    out += FINAL[z];
  }
  return out;
}

export function decodeInts(s: string): number[] {
  const out: number[] = [];
  let z = 0;
  let mul = 1;
  for (const c of s) {
    const more = MORE_OF.get(c);
    if (more !== undefined) {
      z += more * mul;
      mul *= 32;
      continue;
    }
    const fin = FINAL_OF.get(c);
    if (fin === undefined) throw new Error(`Okänt tecken i penndrag: ${c}`);
    z += fin * mul;
    out.push(z % 2 ? -(z + 1) / 2 : z / 2);
    z = 0;
    mul = 1;
  }
  return out;
}

/** Delta-koda kanaler som varvas: [a0, b0, a1, b1, …] → skillnader per kanal. */
function deltas(values: number[][]): number[] {
  const prev = values[0]?.map(() => 0) ?? [];
  const out: number[] = [];
  for (const v of values) {
    v.forEach((x, k) => {
      out.push(x - prev[k]);
      prev[k] = x;
    });
  }
  return out;
}

function undeltas(nums: number[], channels: number): number[][] {
  const prev = new Array<number>(channels).fill(0);
  const out: number[][] = [];
  for (let i = 0; i + channels <= nums.length; i += channels) {
    out.push(prev.map((p, k) => (prev[k] = p + nums[i + k])));
  }
  return out;
}

/** x och y i tiondels px; tryck 0–255 (bara när pekdonet hade riktigt tryck). */
export function encodePoints(points: Pt[], pressure: boolean): string {
  return encodeInts(
    deltas(
      points.map(([x, y, p]) =>
        pressure ? [Math.round(x * 10), Math.round(y * 10), Math.round(p * 255)] : [Math.round(x * 10), Math.round(y * 10)],
      ),
    ),
  );
}

export function decodePoints(s: string, pressure: boolean): Pt[] {
  return undeltas(decodeInts(s), pressure ? 3 : 2).map(([x, y, p]) => [x / 10, y / 10, pressure ? p / 255 : 0.5]);
}

/** Tider i hela ms, delta-kodade. */
export const encodeTimes = (times: number[]): string => encodeInts(deltas(times.map((t) => [Math.round(t)])));
export const decodeTimes = (s: string): number[] => undeltas(decodeInts(s), 1).map(([t]) => t);

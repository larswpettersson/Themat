import { describe as suite, expect, it } from "vitest";
import { encode, KBPS, RATE, toPcm, trimSpeech } from "./mp3";

/** Tystnad, en ton och tystnad, i sekunder. */
const tone = (before: number, length: number, after: number, level = 0.3) =>
  Float32Array.from({ length: Math.round((before + length + after) * RATE) }, (_, i) => {
    const t = i / RATE;
    return t >= before && t < before + length ? level * Math.sin(2 * Math.PI * 220 * t) : 0.0005 * Math.sin(i);
  });

suite("en inläst mening (K-LJUD-08)", () => {
  it("tystnaden före och efter klipps bort, men lite luft är kvar", () => {
    expect(trimSpeech(tone(1, 2, 1.5))!.length / RATE).toBeCloseTo(2.3, 1);
    expect(trimSpeech(tone(0, 1, 0))!.length / RATE).toBeCloseTo(1, 2);
  });

  it("en tyst inspelning sparas aldrig", async () => {
    expect(trimSpeech(new Float32Array(RATE))).toBeNull();
    expect(trimSpeech(new Float32Array(0))).toBeNull();
    await expect(encode(tone(2, 0, 0))).rejects.toThrow("Inget hördes");
  });

  it("en svag röst godtas och blir lika stark, eftersom mikrofonen inte förstärker själv", async () => {
    const weak = tone(0.5, 1, 0.5, 0.04);
    expect(trimSpeech(weak)).not.toBeNull();
    expect((await encode(weak)).ms).toBeGreaterThan(1000);
    expect(toPcm(weak).reduce((m, s) => Math.max(m, Math.abs(s)), 0)).toBeGreaterThan(28_000);
  });

  /** Jämnt brus, som en fläkt, med en ton eller tystnad i mitten. */
  const inNoise = (noise: number, level: number) => {
    let seed = 1;
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
    return tone(1, level ? 1 : 0, 1, level).map((s, i) => (level && i >= RATE && i < 2 * RATE ? s : 0) + noise * Math.sqrt(3) * random());
  };

  it("en svag röst klipps ut även när en fläkt låter", () => {
    expect(trimSpeech(inNoise(0.002, 0.05))!.length / RATE).toBeCloseTo(1.3, 1);
    expect(trimSpeech(inNoise(0.004, 0.08))!.length / RATE).toBeCloseTo(1.3, 1);
  });

  it("bara brus är inget tal", async () => {
    for (const noise of [0.002, 0.004, 0.008]) await expect(encode(inNoise(noise, 0))).rejects.toThrow("Inget hördes");
  });

  it("svaga ljud i början av en mening är kvar", () => {
    const quiet = tone(1, 0.4, 0, 0.02);
    const loud = tone(0, 1, 1, 0.3);
    expect(trimSpeech(Float32Array.from([...quiet, ...loud]))!.length / RATE).toBeGreaterThan(1.5);
  });

  it("svagt och starkt tal blir lika starkt, utan att slå i taket", () => {
    const peak = (level: number) => toPcm(tone(0, 0.5, 0, level)).reduce((m, s) => Math.max(m, Math.abs(s)), 0);
    expect(peak(0.2)).toBeCloseTo(peak(1), -2);
    expect(peak(1)).toBeLessThan(32767);
  });

  it("blir MP3 i 56 kbit/s", async () => {
    const { mp3, ms } = await encode(tone(0.5, 3, 0.5));
    const bytes = Uint8Array.from(atob(mp3), (c) => c.charCodeAt(0));
    expect([bytes[0], bytes[1] & 0xe0]).toEqual([0xff, 0xe0]);
    expect(ms).toBeGreaterThan(3200);
    expect(ms).toBeLessThan(3400);
    expect((bytes.length * 8) / ms).toBeGreaterThan(KBPS - 2);
    expect((bytes.length * 8) / ms).toBeLessThan(KBPS + 4);
  });
});

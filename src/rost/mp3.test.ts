import { describe as suite, expect, it } from "vitest";
import { encode, RATE, toPcm, trimSpeech } from "./mp3";

/** Tystnad, en ton och tystnad, i sekunder. */
const tone = (before: number, length: number, after: number, level = 0.3) =>
  Float32Array.from({ length: Math.round((before + length + after) * RATE) }, (_, i) => {
    const t = i / RATE;
    return t >= before && t < before + length ? level * Math.sin(2 * Math.PI * 220 * t) : 0.0005 * Math.sin(i);
  });

suite("en inläst mening (K-LJUD-06)", () => {
  it("tystnaden före och efter klipps bort, men lite luft är kvar", () => {
    expect(trimSpeech(tone(1, 2, 1.5))!.length / RATE).toBeCloseTo(2.3, 1);
    expect(trimSpeech(tone(0, 1, 0))!.length / RATE).toBeCloseTo(1, 2);
  });

  it("en tyst inspelning sparas aldrig", async () => {
    expect(trimSpeech(new Float32Array(RATE))).toBeNull();
    expect(trimSpeech(new Float32Array(0))).toBeNull();
    await expect(encode(tone(2, 0, 0))).rejects.toThrow("Inget hördes");
  });

  it("svagt och starkt tal blir lika starkt, utan att slå i taket", () => {
    const peak = (level: number) => toPcm(tone(0, 0.5, 0, level)).reduce((m, s) => Math.max(m, Math.abs(s)), 0);
    expect(peak(0.2)).toBeCloseTo(peak(1), -2);
    expect(peak(1)).toBeLessThan(32767);
  });

  it("blir MP3 i 32 kbit/s", async () => {
    const { mp3, ms } = await encode(tone(0.5, 3, 0.5));
    const bytes = Uint8Array.from(atob(mp3), (c) => c.charCodeAt(0));
    expect([bytes[0], bytes[1] & 0xe0]).toEqual([0xff, 0xe0]);
    expect(ms).toBeGreaterThan(3200);
    expect(ms).toBeLessThan(3400);
    expect((bytes.length * 8) / ms).toBeGreaterThan(30);
    expect((bytes.length * 8) / ms).toBeLessThan(36);
  });
});

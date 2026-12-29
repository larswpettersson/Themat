import type { Notebook, Pt, StrokeEl } from "../types";
import type { SoundFile } from "./saved";
import clips from "./soundTrialClips.json";

/*
 * Prov: ett litet explanogram med sparat ljud. Ljudet är Googles eget ljudprov
 * för rösten Kore (sv-SE-Chirp3-HD-Kore, CC BY 4.0), delat i två fraser.
 */

/** Ungefär så stor blir filen för ett explanogram på 1,5 minuter i 32 kbit/s. */
const TYPICAL = 490_000;

function stroke(points: Pt[], after: number): StrokeEl {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const x = Math.min(...xs) - 3;
  const y = Math.min(...ys) - 3;
  const now = Date.now() + after;
  return {
    id: crypto.randomUUID(),
    type: "stroke",
    meta: { author: "student", createdAt: now },
    points,
    color: "#1f2937",
    size: 3,
    pressure: false,
    bbox: { x, y, w: Math.max(...xs) + 3 - x, h: Math.max(...ys) + 3 - y },
    t0: now,
    times: points.map((_, i) => i * 25),
  };
}

const path = (n: number, at: (k: number) => [number, number]): Pt[] => Array.from({ length: n + 1 }, (_, i) => [...at(i / n), 0.5] as Pt);

export function soundTrial(): { notebook: Notebook; sound: SoundFile } {
  // Ett moln, och sedan en bild och tre textrader.
  const cloud = stroke(
    path(48, (k) => {
      const v = k * 2 * Math.PI;
      const r = 1 + 0.12 * Math.abs(Math.sin(v * 3));
      return [250 + 110 * r * Math.cos(v), 220 + 60 * r * Math.sin(v)];
    }),
    0,
  );
  const frame: [number, number][] = [[430, 160], [580, 160], [580, 280], [430, 280], [430, 160]];
  const picture = stroke(
    path(40, (k) => {
      const i = Math.min(3, Math.floor(k * 4));
      const f = k * 4 - i;
      return [frame[i][0] + (frame[i + 1][0] - frame[i][0]) * f, frame[i][1] + (frame[i + 1][1] - frame[i][1]) * f];
    }),
    2000,
  );
  const lines = [320, 345, 370].map((y, i) => stroke(path(16, (k) => [430 + 150 * k, y + 3 * Math.sin(k * 20)]), 4000 + i * 700));
  const strokes = [cloud, picture, ...lines];
  const sound: SoundFile = { id: `ljud-${crypto.randomUUID()}`, voice: "Google Kore", parts: clips.parts };
  sound.fill = "x".repeat(Math.max(0, TYPICAL - JSON.stringify(sound).length));
  const now = Date.now();
  return {
    sound,
    notebook: {
      id: crypto.randomUUID(),
      title: "Prov med sparat ljud",
      updatedAt: now,
      round: 0,
      lastAskAt: 0,
      pages: [
        {
          id: crypto.randomUUID(),
          elements: strokes,
          explain: {
            by: "time",
            updatedAt: now,
            steps: [{ title: "Molnet", ids: [cloud.id] }, { title: "Bilder och texter", ids: strokes.slice(1).map((s) => s.id) }],
            narration: [
              { text: clips.parts[0].text, ids: [cloud.id] },
              { text: clips.parts[1].text, ids: strokes.slice(1).map((s) => s.id) },
            ],
            audio: sound.id,
          },
        },
      ],
    },
  };
}

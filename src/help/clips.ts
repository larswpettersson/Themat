import { CirclePlay, CircleDot, LassoSelect, Shapes, ZoomIn } from "lucide-react";
import type { IconType } from "../components/icons";
import { schedule, type Timeline } from "../explain/order";
import { boundsOf } from "../geometry";
import type { Page, Pt, StrokeEl } from "../types";

/*
 * Explanogrammen i Hjälp. De går på samma tidslinje och med samma röst som
 * elevens egna, men visar också det som ett vanligt explanogram inte kan visa:
 * pennspetsen, fingret och vad appen gör. Det ritas i HelpClip.
 */

export const CLIP_W = 360;
export const CLIP_H = 200;

type XY = [number, number];

/** En rörelse med pennan eller fingret. */
export interface Act {
  id: string;
  path: XY[];
  /** Så lång tid tar själva rörelsen. */
  ms: number;
  /** Så länge hålls pennan still efteråt, innan den lyfts. */
  hold?: number;
  /** Fingret ligger kvar till nästa rörelse. */
  stay?: boolean;
  /** ink = ett streck, lasso = en inringning, none = bara rörelsen. */
  show?: "ink" | "lasso" | "none";
  by?: "pen" | "finger";
  color?: string;
}

export interface Clip {
  id: "raka" | "lasso" | "snabbmeny" | "zooma" | "explanogram";
  title: string;
  /** Det viktigaste, för den som inte vill titta. */
  line: string;
  icon: IconType;
  /** Det som är skrivet på papperet från början. */
  written?: Act[];
  /** En fras som läses upp, och det som händer under tiden. */
  steps: { say: string; acts: Act[] }[];
}

/** Mjuk kurva genom punkterna (Catmull-Rom). */
function curve(p: XY[], per = 10): XY[] {
  const out: XY[] = [];
  for (let i = 0; i + 1 < p.length; i++) {
    const [a, b, c, d] = [p[i - 1] ?? p[i], p[i], p[i + 1], p[i + 2] ?? p[i + 1]];
    for (let k = 0; k < per; k++) {
      const u = k / per;
      const at = (j: 0 | 1) =>
        0.5 * (2 * b[j] + (c[j] - a[j]) * u + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u * u + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * u ** 3);
      out.push([at(0), at(1)]);
    }
  }
  return [...out, p[p.length - 1]];
}

/** Raka bitar mellan punkterna. */
const straight = (p: XY[], per = 10): XY[] => [
  ...p.slice(1).flatMap((b, i) => Array.from({ length: per }, (_, k): XY => [p[i][0] + ((b[0] - p[i][0]) * k) / per, p[i][1] + ((b[1] - p[i][1]) * k) / per])),
  p[p.length - 1],
];

const ring = (cx: number, cy: number, rx: number, ry: number, wobble = 0): XY[] =>
  Array.from({ length: 49 }, (_, i) => {
    const a = (i / 48) * 2 * Math.PI - Math.PI / 2;
    const k = 1 + wobble * Math.sin(3 * a);
    return [cx + rx * k * Math.cos(a), cy + ry * k * Math.sin(a)];
  });

/** 3 + 4 = 7, skrivet för hand. Varje drag för sig. */
function sum(x: number, y: number, h: number): Act[] {
  const put = (dx: number, p: XY[]): XY[] => p.map(([u, v]) => [x + dx * h + u * h, y + v * h]);
  const strokes: [string, XY[]][] = [
    ["3", put(0, curve([[0.05, 0.12], [0.32, 0], [0.5, 0.2], [0.24, 0.45], [0.56, 0.7], [0.3, 1], [0, 0.88]]))],
    ["+1", put(0.95, straight([[0, 0.52], [0.5, 0.5]]))],
    ["+2", put(0.95, straight([[0.26, 0.26], [0.24, 0.78]]))],
    ["41", put(1.8, straight([[0.34, 0], [0, 0.64], [0.62, 0.62]]))],
    ["42", put(1.8, straight([[0.46, 0.36], [0.42, 1]]))],
    ["=1", put(2.8, straight([[0, 0.38], [0.5, 0.36]]))],
    ["=2", put(2.8, straight([[0.01, 0.64], [0.52, 0.62]]))],
    ["7", put(3.65, straight([[0, 0.05], [0.55, 0.03], [0.2, 1]]))],
  ];
  return strokes.map(([id, path]) => ({ id, path, ms: 260 }));
}

const arc = (y: number): XY[] => curve([[40, y], [110, y - 9], [180, y - 12], [250, y - 9], [320, y]]);
const box: XY[] = curve([[70, 118], [105, 116], [150, 119], [152, 145], [149, 178], [110, 180], [69, 177], [71, 150], [70, 119]], 8);

/** Snabbmenyns mitt, och hur långt ut valen ligger. */
export const PIE: XY = [180, 96];
export const PIE_R = 62;

export const CLIPS: Clip[] = [
  {
    id: "raka",
    title: "Raka figurer",
    line: "Håll kvar pennan innan du lyfter.",
    icon: Shapes,
    steps: [
      { say: "Lyfter du pennan direkt blir böjen kvar som du ritade den.", acts: [{ id: "kvar", path: arc(44), ms: 1300 }] },
      { say: "Håll kvar pennan en halv sekund innan du lyfter, så blir strecket rakt.", acts: [{ id: "rak", path: arc(90), ms: 1300, hold: 1300 }] },
      {
        say: "Fyrkanter och ringar rättas på samma sätt. Ångra ger tillbaka det du ritade.",
        acts: [
          { id: "ruta", path: box, ms: 1400, hold: 1100 },
          { id: "ring", path: ring(250, 148, 40, 34, 0.04), ms: 1300, hold: 1100 },
        ],
      },
    ],
  },
  {
    id: "lasso",
    title: "Välja och flytta",
    line: "Ringa in med lassot och dra.",
    icon: LassoSelect,
    written: sum(60, 54, 36),
    steps: [
      { say: "Välj lassot och ringa in det du vill ändra.", acts: [{ id: "lasso", path: ring(136, 72, 104, 36), ms: 1800, show: "lasso" }] },
      { say: "Under det valda kan du fråga, zooma, kopiera eller radera.", acts: [] },
      { say: "Dra i det valda för att flytta det, även till en annan sida.", acts: [{ id: "dra", path: curve([[130, 74], [150, 100], [190, 138]], 14), ms: 1500, hold: 300, show: "none" }] },
      { say: "Tryck bredvid när du är klar.", acts: [{ id: "slapp", path: [[40, 40], [40, 40]], ms: 200, show: "none" }] },
    ],
  },
  {
    id: "snabbmeny",
    title: "Snabbmenyn",
    line: "Håll fingret stilla och dra mot ett val.",
    icon: CircleDot,
    steps: [
      { say: "Håll fingret stilla på papperet, så kommer snabbmenyn.", acts: [{ id: "hall", path: [PIE, PIE], ms: 1500, stay: true, show: "none", by: "finger" }] },
      { say: "Dra mot ett val och släpp. Sudd ligger alltid nedåt.", acts: [{ id: "svep", path: straight([PIE, [PIE[0], PIE[1] + PIE_R]], 20), ms: 900, hold: 700, show: "none", by: "finger" }] },
      { say: "Valen byter aldrig plats, så snart hittar handen själv.", acts: [] },
    ],
  },
  {
    id: "zooma",
    title: "Zooma",
    line: "Med pennan framme: tryck två gånger och dra.",
    icon: ZoomIn,
    written: sum(110, 80, 34),
    steps: [
      {
        say: "Har du skrivit med pennan, så tryck två gånger med fingret och håll kvar.",
        acts: [
          { id: "tryck", path: [[180, 70], [180, 70]], ms: 160, show: "none", by: "finger" },
          { id: "hall", path: [[180, 70], [180, 70]], ms: 900, stay: true, show: "none", by: "finger" },
        ],
      },
      { say: "Dra nedåt för att zooma in, och uppåt för att zooma ut.", acts: [{ id: "zoom", path: straight([[180, 70], [180, 160], [180, 105]], 24), ms: 2800, show: "none", by: "finger" }] },
      { say: "Tryck på procenten i verktygsraden för att komma tillbaka till hundra.", acts: [{ id: "hundra", path: [[330, 15], [330, 15]], ms: 250, show: "none", by: "finger" }] },
    ],
  },
  {
    id: "explanogram",
    title: "Explanogram",
    line: "Spela upp, pausa och skriv till.",
    icon: CirclePlay,
    steps: [
      { say: "Ett explanogram ritar upp sidan igen, i din egen handstil.", acts: sum(70, 50, 48).slice(0, 5).map((a) => ({ ...a, ms: 420 })) },
      { say: "Sätt pennan på sidan för att pausa. Det som är kvar blir blekare, och det du skriver kommer med just här.", acts: [{ id: "ny", path: curve([[68, 116], [110, 122], [160, 117], [192, 120]]), ms: 1200, color: "#1d4ed8" }] },
      { say: "Tryck på Spela, så fortsätter det. Med Berätta lägger du till ord som läses upp.", acts: sum(70, 50, 48).slice(5).map((a) => ({ ...a, ms: 500 })) },
    ],
  },
];

const STILL_MS = 1800;

function toStroke(a: Act): StrokeEl {
  const points = a.path.map(([x, y]): Pt => [x, y, 0.5]);
  const times = points.map((_, i) => (a.ms * i) / (points.length - 1));
  if (a.hold) {
    points.push(points[points.length - 1]);
    times.push(a.ms + a.hold);
  }
  return { id: a.id, type: "stroke", meta: { author: "ai", createdAt: 0 }, points, times, color: a.color ?? "#1f2937", size: 3, pressure: true, bbox: boundsOf(points) };
}

export const writtenStrokes = (clip: Clip): StrokeEl[] => (clip.written ?? []).map(toStroke);

/** Rörelserna i filmen. En fras utan rörelse får en osynlig, så att den ändå läses på sin plats. */
export function actsOf(clip: Clip): Map<string, Act> {
  return new Map(clip.steps.flatMap((s, i) => stepActs(s, i).map((a) => [a.id, a] as const)));
}

const stepActs = (s: Clip["steps"][number], i: number): Act[] =>
  s.acts.length ? s.acts : [{ id: `still${i}`, path: [[-99, -99], [-99, -99]], ms: STILL_MS, show: "none" }];

/** Samma tidslinje som i elevens explanogram. pace: röstens tempo. */
export function clipTimeline(clip: Clip, pace = 1): Timeline {
  const steps = clip.steps.map((s, i) => ({ say: s.say, acts: stepActs(s, i) }));
  const page: Page = { id: clip.id, elements: steps.flatMap((s) => s.acts.map(toStroke)) };
  const ids = steps.map((s) => s.acts.map((a) => a.id));
  return schedule(page, ids.map((x) => ({ ids: x })), steps.map((s, i) => ({ text: s.say, ids: ids[i] })), pace);
}

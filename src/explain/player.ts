import { create } from "zustand";
import type { ExplainStep } from "../types";
import type { Timeline } from "./order";

/*
 * Uppspelningens läge. Egen liten store: tiden ändras vid varje bildruta, och
 * bara sidan som spelas och spelarraden ska ritas om då, inte verktygsraden.
 */
interface PlayerState {
  /** Sidan som spelas. null = spelaren är stängd. */
  page: number | null;
  tl: Timeline;
  t: number;
  playing: boolean;
  /** true: sidan visas som vid tiden t. false: hela sidan visas och går att rita på. */
  showing: boolean;
  speed: number;
  /** Ordningen visas vid sidan om. */
  panel: boolean;
  /** Steget som är valt i ordningen, som id på dess första drag. */
  selected: string | null;
  /** Inspelning av det markerade: delarna som ritas en i taget. Uppspelningen väntar efter varje del. */
  parts: ExplainStep[] | null;
  part: number;
  /** Beskrivningen läses upp. */
  voice: boolean;
  /** Rösten kom inte igång. */
  voiceFailed: boolean;
  /** Räknas upp när samma fras ska läsas en gång till. */
  attempt: number;
  open(page: number): void;
  close(): void;
  play(from?: number): void;
  pause(): void;
  /** Rita en del och stanna sedan. */
  playPart(i: number): void;
  /** Pausa och visa hela sidan, så att det går att rita, sudda och markera. */
  edit(): void;
  seek(t: number): void;
  select(id: string | null): void;
  /** Visa steget med det här draget i ordningen, med hela sidan synlig. */
  review(id: string): void;
}

/** Hastigheterna i den ordning knappen växlar. */
export const SPEEDS = [1, 1.25, 1.5, 2, 0.75];

export const EMPTY_TIMELINE: Timeline = { items: [], stepStarts: [], cues: [], total: 0 };

export const usePlayer = create<PlayerState>()((set, get) => ({
  page: null,
  tl: EMPTY_TIMELINE,
  t: 0,
  playing: false,
  showing: false,
  speed: 1,
  panel: false,
  selected: null,
  parts: null,
  part: 0,
  voice: true,
  voiceFailed: false,
  attempt: 0,
  open: (page) => set({ page, t: 0, playing: true, showing: true, panel: false, selected: null, speed: 1, voiceFailed: false, tl: EMPTY_TIMELINE }),
  close: () => set({ page: null, parts: null, playing: false, showing: false, selected: null, tl: EMPTY_TIMELINE }),
  play: (from) => set((s) => ({ t: from ?? s.t, playing: true, showing: true, selected: null })),
  playPart: (part) => set((s) => ({ part, t: s.tl.stepStarts[part] ?? 0, playing: true, showing: true })),
  pause: () => set({ playing: false }),
  edit: () => {
    if (get().showing) set({ playing: false, showing: false });
  },
  seek: (t) => set({ t, playing: false, showing: true, selected: null }),
  select: (selected) => set({ selected, playing: false, showing: false }),
  review: (selected) => set({ selected, panel: true, playing: false, showing: false }),
}));

/** Hit spelas det: till slutet, eller till slutet av delen som spelas in. */
export function playUntil(s: Pick<PlayerState, "tl" | "parts" | "part">): number {
  const next = s.parts ? s.tl.stepStarts[s.part + 1] : undefined;
  return next === undefined ? s.tl.total : next - 1;
}

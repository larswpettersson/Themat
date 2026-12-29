import { create } from "zustand";
import type { ExplainStep } from "../types";
import type { Land, Timeline } from "./order";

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
  /** Pausen kom från uppspelningen eller tidslinjen, och inget har ändrats sedan dess. Se isShowing. */
  showing: boolean;
  /** Hit flyttas tiden när tidslinjen har räknats om. */
  land: Land | null;
  /** Nästa tryck på sidan väljer var text ska infogas. */
  placing: boolean;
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
  /** Rösten i det sparade ljudet som spelas. null = en röst läser. */
  sound: { voice: string; ai: boolean } | null;
  /** Räknas upp när samma fras ska läsas en gång till. */
  attempt: number;
  open(page: number): void;
  /** Öppna pausad i slutet, med ordningen vid sidan om. */
  openPaused(page: number): void;
  close(): void;
  play(from?: number): void;
  pause(): void;
  /** Rita en del och stanna sedan. */
  playPart(i: number): void;
  /** Pausa, så att det går att rita, sudda och markera. Tiden står kvar. */
  edit(): void;
  seek(t: number): void;
  select(id: string | null): void;
  /** Visa steget med det här draget i ordningen, med hela sidan synlig. */
  review(id: string): void;
}

/** Hastigheterna i den ordning knappen växlar. */
export const SPEEDS = [1, 1.25, 1.5, 0.75];

export const EMPTY_TIMELINE: Timeline = { items: [], stepStarts: [], cues: [], total: 0 };

export const usePlayer = create<PlayerState>()((set, get) => ({
  page: null,
  tl: EMPTY_TIMELINE,
  t: 0,
  playing: false,
  showing: false,
  land: null,
  placing: false,
  speed: 1,
  panel: false,
  selected: null,
  parts: null,
  part: 0,
  voice: true,
  voiceFailed: false,
  sound: null,
  attempt: 0,
  open: (page) =>
    set({ page, t: 0, playing: true, showing: true, land: null, placing: false, panel: false, selected: null, speed: 1, voiceFailed: false, tl: EMPTY_TIMELINE }),
  openPaused: (page) => {
    get().open(page);
    // På en telefon täcker ordningen nästan hela sidan.
    set({ playing: false, showing: false, land: "end", panel: window.innerWidth > 600 });
  },
  close: () => set({ page: null, parts: null, playing: false, showing: false, land: null, placing: false, selected: null, tl: EMPTY_TIMELINE }),
  play: (from) => set((s) => ({ t: from ?? s.t, playing: true, showing: true, land: null, placing: false, selected: null })),
  playPart: (part) => set((s) => ({ part, t: s.tl.stepStarts[part] ?? 0, playing: true, showing: true })),
  pause: () => set({ playing: false }),
  edit: () => {
    if (get().showing || get().placing) set({ playing: false, showing: false, placing: false });
  },
  seek: (t) => set({ t, playing: false, showing: true, placing: false, land: null, selected: null }),
  // Sist i steget: det som skrivs hamnar efter det som redan finns där.
  select: (selected) => set({ selected, playing: false, showing: false, placing: false, land: selected === null ? null : { id: selected, step: true } }),
  review: (selected) => set({ selected, panel: true, playing: false, showing: false, placing: false, land: { id: selected, step: true } }),
}));

/** Hit spelas det: till slutet, eller till slutet av delen som spelas in. */
export function playUntil(s: Pick<PlayerState, "tl" | "parts" | "part">): number {
  const next = s.parts ? s.tl.stepStarts[s.part + 1] : undefined;
  return next === undefined ? s.tl.total : next - 1;
}

type At = Pick<PlayerState, "page" | "tl" | "t" | "playing" | "showing" | "parts">;

/** Sidan visas som vid tiden t: medan den spelas, i slutet och medan man berättar. */
export const isShowing = (s: At): boolean => s.showing && (s.playing || s.parts !== null || s.t >= s.tl.total);

/** Pausad mitt i: hela sidan visas, men det som inte är uppspelat är blekare. */
export const isPaused = (s: At): boolean => s.page !== null && s.parts === null && !s.playing && !isShowing(s);

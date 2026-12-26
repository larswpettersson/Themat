import { create } from "zustand";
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
  /** Bara de här dragen spelas (när man spelar in en beskrivning av dem). */
  only: string[] | null;
  /** Beskrivningen läses upp. */
  voice: boolean;
  open(page: number): void;
  close(): void;
  play(from?: number): void;
  pause(): void;
  /** Pausa och visa hela sidan, så att det går att rita, sudda och markera. */
  edit(): void;
  seek(t: number): void;
  select(id: string | null): void;
  /** Visa steget med det här draget i ordningen, med hela sidan synlig. */
  review(id: string): void;
}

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
  only: null,
  voice: true,
  open: (page) => set({ page, t: 0, playing: true, showing: true, panel: false, selected: null, tl: EMPTY_TIMELINE }),
  close: () => set({ page: null, only: null, playing: false, showing: false, selected: null, tl: EMPTY_TIMELINE }),
  play: (from) => set((s) => ({ t: from ?? s.t, playing: true, showing: true, selected: null })),
  pause: () => set({ playing: false }),
  edit: () => {
    if (get().showing) set({ playing: false, showing: false });
  },
  seek: (t) => set({ t, playing: false, showing: true, selected: null }),
  select: (selected) => set({ selected, playing: false, showing: false }),
  review: (selected) => set({ selected, panel: true, playing: false, showing: false }),
}));

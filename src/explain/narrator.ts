import { GAP_PHRASE_MS, GAP_TALK_MS, phraseMs, type Timeline } from "./order";
import { spokenText } from "../spoken";

/** En fras som läses. Tiderna är performance.now(). */
export interface Reading {
  /** När rösten började höras. */
  startedAt: number | null;
  /** Var rösten var senast den talade om det: tecken in i texten, eller ms ljud. */
  heard: (({ chars: number } | { ms: number }) & { at: number }) | null;
  /** true = uppläst. */
  done: Promise<boolean>;
}

/** Så mycket får pennans fart ändras för att följa rösten. */
export const SLOWEST = 0.7;
export const FASTEST = 2;

/**
 * Får rösten och ritandet att följas åt, en fras i taget. Pennans fart anpassas
 * så att den och rösten blir klara med frasen samtidigt. Räcker inte det väntar
 * den som är före.
 */
export class Narrator {
  private cue = -1;
  private reading: Reading | null = null;
  private state: "none" | "speaking" | "done" | "silent" = "none";
  private since = 0;
  private last: number | null = null;
  private say: (text: string, rate: number) => Reading;
  private pace: () => number;

  /** pace: röstens tempo, se pace.ts. */
  constructor(say: (text: string, rate: number) => Reading, pace: () => number) {
    this.say = say;
    this.pace = pace;
  }

  /** Något läses upp just nu. */
  get speaking(): boolean {
    return this.state === "speaking";
  }

  private start(i: number, text: string, rate: number, now: number) {
    this.cue = i;
    this.state = "speaking";
    this.since = now;
    this.reading = this.say(text, rate);
    const end = (state: "done" | "silent") => {
      if (this.cue === i && this.state === "speaking") this.state = state;
    };
    this.reading.done.then(
      (ok) => end(ok ? "done" : "silent"),
      () => end("silent"),
    );
  }

  /** Så många ms har rösten kvar. total: hela frasen. */
  private left(text: string, total: number, now: number): number {
    const { startedAt, heard } = this.reading!;
    if (startedAt === null) return total;
    if (!heard) return Math.max(0, total - (now - startedAt));
    const part = "chars" in heard ? heard.chars / spokenText(text).length : heard.ms / total;
    // Efter en bit av frasen visar orden röstens verkliga fart.
    const real = "chars" in heard && part > 0.2 ? (heard.at - startedAt) / part : total;
    return Math.max(0, real * (1 - part) - (now - heard.at));
  }

  /** Tiden efter nästa bildruta. dt är i tidslinjens ms, now i verkliga. */
  step(tl: Timeline, t: number, dt: number, opts: { voice: boolean; rate: number; now: number }): number {
    const real = this.last === null ? dt : opts.now - this.last;
    this.last = opts.now;
    const plain = Math.min(t + dt, tl.total);
    if (!opts.voice || !tl.cues.length) return plain;
    const at = tl.cues.findLastIndex((c) => c.start <= t);
    if (at < 0) return plain;
    const c = tl.cues[at];
    if (at !== this.cue) {
      if (t < c.end) this.start(at, c.text, opts.rate, opts.now);
      else {
        this.cue = at;
        this.state = "silent";
      }
    }
    if (this.state === "silent") return plain;

    const following = tl.cues[at + 1];
    const until = following?.start ?? tl.total;
    const drawing = tl.items.some((it) => it.start <= t && t < it.start + it.dur);
    if (this.state === "done") {
      // Rita klart lite fortare, och hoppa över väntan men inte pausen.
      if (drawing) return Math.min(t + dt * FASTEST, until);
      const gap = following?.step === c.step ? GAP_PHRASE_MS : GAP_TALK_MS;
      const wait = Math.min(until, tl.items.find((it) => it.start > t)?.start ?? until);
      return Math.max(plain, wait - gap);
    }

    const total = (phraseMs(c.text) * this.pace()) / opts.rate;
    // Webbläsare glömmer ibland att säga till när talet är klart.
    if (opts.now - this.since > 3 * total + 5000) {
      this.state = "silent";
      return plain;
    }
    // Bli klar med dragen samtidigt som rösten, men börja inte på nästa fras.
    const drawn = tl.items.reduce((m, it) => (it.start < until ? Math.max(m, it.start + it.dur) : m), 0);
    let step = dt;
    if (t < drawn) {
      const wanted = (real * (drawn - t)) / Math.max(1, this.left(c.text, total, opts.now));
      step = Math.max(dt * SLOWEST, Math.min(dt * FASTEST, wanted));
    }
    return t + step >= until ? Math.max(t, until - 1) : t + step;
  }
}

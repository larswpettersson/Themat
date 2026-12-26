import type { Timeline } from "./order";

/**
 * Får rösten och ritandet att följas åt. Tidslinjen räknar med ungefärliga
 * längder; här väntar tiden in rösten om den drar ut på tiden, och hoppar över
 * väntan om den blir klar tidigt.
 */
export class Narrator {
  private cue = -1;
  private state: "none" | "speaking" | "done" | "silent" = "none";
  private since = 0;
  private say: (text: string, rate: number) => Promise<boolean>;

  constructor(say: (text: string, rate: number) => Promise<boolean>) {
    this.say = say;
  }

  /** Något läses upp just nu. */
  get speaking(): boolean {
    return this.state === "speaking";
  }

  /** Efter paus eller hopp: frasen som pågår läses om från början. */
  reset() {
    this.cue = -1;
    this.state = "none";
  }

  private start(i: number, text: string, rate: number, now: number) {
    this.cue = i;
    this.state = "speaking";
    this.since = now;
    this.say(text, rate).then(
      (ok) => {
        if (this.cue === i && this.state === "speaking") this.state = ok ? "done" : "silent";
      },
      () => {
        if (this.cue === i && this.state === "speaking") this.state = "silent";
      },
    );
  }

  /** Tiden efter nästa bildruta. */
  step(tl: Timeline, t: number, dt: number, opts: { voice: boolean; rate: number; now: number }): number {
    let next = Math.min(t + dt, tl.total);
    if (!opts.voice || !tl.cues.length) return next;
    const at = tl.cues.findLastIndex((c) => c.start <= t);
    if (at >= 0 && at !== this.cue) {
      const c = tl.cues[at];
      if (t < c.end) this.start(at, c.text, opts.rate, opts.now);
      else {
        this.cue = at;
        this.state = "silent";
      }
    }
    if (at < 0) return next;
    const until = tl.cues[at + 1]?.start ?? tl.total;
    if (this.state === "speaking") {
      // Webbläsare glömmer ibland att säga till när talet är klart.
      if (opts.now - this.since > 3 * (tl.cues[at].end - tl.cues[at].start) + 5000) this.state = "silent";
      // Vänta in rösten före nästa fras och före slutet.
      else return next >= until ? Math.max(t, until - 1) : next;
    }
    if (this.state === "done") {
      const drawing = tl.items.some((it) => it.start <= t && t < it.start + it.dur);
      const wait = Math.min(until, tl.items.find((it) => it.start > t)?.start ?? until);
      if (!drawing && wait - next > 300) next = wait - 300;
    }
    return next;
  }
}

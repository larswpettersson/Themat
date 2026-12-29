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

/** En fras som avbröts innan den var uppläst, och tiden då. */
export interface Unread {
  t: number;
  text: string;
}

/** Så mycket får pennans fart ändras för att följa rösten. */
export const SLOWEST = 0.7;
export const FASTEST = 2;
/**
 * Längsta bildrutan som räknas, i verkliga ms. I en flik i bakgrunden ritas
 * inget, så den första bildrutan efteråt är lika lång som hela frånvaron.
 */
export const LONGEST_FRAME_MS = 100;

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
  private rate = 1;
  /** Så mycket var läst när farten ändrades. */
  private from = { part: 0, at: 0, ms: 0 };
  private last: number | null = null;
  private stopped: Unread | null = null;
  private say: (text: string, rate: number) => Reading;
  private pace: () => number;
  private isUnread: (t: number, text: string) => boolean;

  /** pace: röstens tempo, se pace.ts. isUnread: läsningen av text avbröts när tiden var t. */
  constructor(
    say: (text: string, rate: number) => Reading,
    pace: () => number,
    isUnread: (t: number, text: string) => boolean = () => false,
  ) {
    this.say = say;
    this.pace = pace;
    this.isUnread = isUnread;
  }

  /** Något läses upp just nu. */
  get speaking(): boolean {
    return this.state === "speaking";
  }

  /** Frasen som läses, om uppspelningen stannar nu. */
  get unread(): Unread | null {
    return this.speaking ? this.stopped : null;
  }

  private start(i: number, text: string, rate: number, now: number) {
    this.cue = i;
    this.state = "speaking";
    this.since = now;
    this.rate = rate;
    this.from = { part: 0, at: 0, ms: 0 };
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
    if (heard && "chars" in heard) {
      const part = heard.chars / spokenText(text).length;
      // Efter en bit av frasen visar orden röstens verkliga fart.
      const real = part > 0.2 ? (heard.at - startedAt) / part : total;
      return Math.max(0, real * (1 - part) - (now - heard.at));
    }
    const { part, at, ms } = this.from;
    const since = heard ? heard.ms - ms + (now - heard.at) : now - Math.max(startedAt, at);
    return Math.max(0, total * (1 - part) - since);
  }

  /** Tiden efter nästa bildruta. dt är i tidslinjens ms, now i verkliga. */
  step(tl: Timeline, t: number, dt: number, opts: { voice: boolean; rate: number; now: number }): number {
    const gap = this.last === null ? dt : opts.now - this.last;
    this.last = opts.now;
    const real = Math.min(gap, LONGEST_FRAME_MS);
    // Rösten kan också ha stått still under frånvaron, så den räknas inte som att rösten har tystnat.
    this.since += gap - real;
    const next = this.advance(tl, t, gap > real ? (dt * real) / gap : dt, real, opts);
    this.stopped = this.cue >= 0 ? { t: next, text: tl.cues[this.cue]?.text ?? "" } : null;
    return next;
  }

  private advance(tl: Timeline, t: number, dt: number, real: number, opts: { voice: boolean; rate: number; now: number }): number {
    const plain = Math.min(t + dt, tl.total);
    if (!opts.voice || !tl.cues.length) return plain;
    const at = tl.cues.findLastIndex((c) => c.start <= t);
    if (at < 0) return plain;
    const c = tl.cues[at];
    if (at !== this.cue) {
      // Pennan kan ha hunnit förbi frasens slut innan den var uppläst.
      if (t < c.end || this.isUnread(t, c.text)) this.start(at, c.text, opts.rate, opts.now);
      else {
        this.cue = at;
        this.state = "silent";
      }
    }
    if (this.state === "silent") return plain;

    const following = tl.cues[at + 1];
    const until = following?.start ?? tl.total;
    const pauseBefore = (step: number) => (step === c.step ? GAP_PHRASE_MS : GAP_TALK_MS);
    // Bara frasens egna drag följer rösten. Andra ritas i vanlig fart.
    const own = tl.items.filter((it) => it.start >= c.start && it.start < until && c.ids.includes(it.stroke.id));
    if (this.state === "done") {
      // Rita klart lite fortare, och hoppa över väntan men inte pausen.
      if (own.some((it) => it.start <= t && t < it.start + it.dur)) return Math.min(t + dt * FASTEST, until);
      if (tl.items.some((it) => it.start <= t && t < it.start + it.dur)) return plain;
      const item = tl.items.find((it) => it.start > t && it.start < until);
      if (item) return Math.max(plain, item.start - pauseBefore(item.step));
      return Math.max(plain, following ? until - pauseBefore(following.step) : until);
    }

    if (opts.rate !== this.rate) {
      // Ny fart mitt i frasen: det som är läst är läst, resten går i den nya.
      const old = (phraseMs(c.text) * this.pace()) / this.rate;
      const heard = this.reading!.heard;
      const ms = heard && "ms" in heard ? heard.ms + (opts.now - heard.at) : 0;
      this.from = { part: this.reading!.startedAt === null ? 0 : 1 - this.left(c.text, old, opts.now) / old, at: opts.now, ms };
      this.rate = opts.rate;
      this.since = opts.now;
    }
    // Tempot läses varje gång, fast tidslinjen har det som gällde när spelaren öppnades:
    // har rösten visat sig långsammare ska pennan gå lugnare redan i nästa fras.
    const base = phraseMs(c.text) / opts.rate;
    const total = base * this.pace();
    // Webbläsare glömmer ibland att säga till när talet är klart. En röst som är
    // mycket långsammare än gissat ska ändå hinna läsa klart.
    if (opts.now - this.since > Math.max(1.5 * total, 2.5 * base) + 3000) {
      this.state = "silent";
      return plain;
    }
    // Bli klar med dragen samtidigt som rösten, men börja inte på nästa fras.
    const endOf = (items: typeof own) => items.reduce((m, it) => Math.max(m, it.start + it.dur), 0);
    const drawn = endOf(own);
    let step = dt;
    if (t < drawn) {
      const wanted = (real * (drawn - t)) / Math.max(1, this.left(c.text, total, opts.now));
      step = Math.max(dt * SLOWEST, Math.min(dt * FASTEST, wanted));
    }
    // Vänta in rösten före pausen, så att pausen finns kvar när den är klar.
    const pause = following ? pauseBefore(following.step) : 0;
    const hold = Math.min(until - 1, Math.max(endOf(tl.items.filter((it) => it.start < until)), until - pause));
    return Math.max(t, Math.min(t + step, hold));
  }
}

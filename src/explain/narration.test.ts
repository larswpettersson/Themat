import { describe as suite, expect, it } from "vitest";
import type { Page, StrokeEl } from "../types";
import { onlyStrokes } from "../tutor/snapshot";
import { phrasesFromReply } from "./describePrompt";
import { activePhrases, describe, partAt, retold, tell, withoutOrder } from "./narration";
import { LONGEST_FRAME_MS, Narrator, SLOWEST, type Reading } from "./narrator";
import { nextPace } from "./pace";
import { cueAt, GAP_PHRASE_MS, GAP_STROKE_MS, hideSteps, phraseMs, resolve, schedule, showHidden, type Timeline } from "./order";

const s = (id: string, y: number, t0: number): StrokeEl => ({
  id, type: "stroke", meta: { author: "student", createdAt: t0 }, points: [[100, y, 0.5], [120, y, 0.5]],
  color: "#000", size: 2, pressure: false, bbox: { x: 100, y: y - 1, w: 20, h: 2 }, t0, times: [0, 100],
});
const page = (extra: Partial<Page> = {}): Page => ({ id: "p", elements: [s("a", 100, 0), s("b", 300, 10_000), s("c", 500, 20_000)], ...extra });

suite("beskrivning: fraser och drag (K-EXPL-05, K-EXPL-06)", () => {
  it("nya texter ersätter bara det som sagts om samma del", () => {
    const base = page({ explain: describe(page(), ["a"], [{ text: "A", ids: ["a"] }, { text: "B", ids: ["b"] }]) });
    const next = page({ explain: tell(base, [{ ids: ["b"], text: "Nytt om b. Och mer." }]) });
    expect(activePhrases(next).map((p) => [p.text, p.ids])).toEqual([["A", ["a"]], ["Nytt om b.", ["b"]], ["Och mer.", ["b"]]]);
    // Tömd text tar bort beskrivningen.
    expect(activePhrases(page({ explain: tell(next, [{ ids: ["b"], text: " " }]) })).map((p) => p.text)).toEqual(["A"]);
  });

  it("nästa fras och dess drag väntar tills den förra är uppläst", () => {
    const p = page();
    const phrases = [{ text: "Det här är uppgiften", ids: ["a"] }, { text: "Och svaret", ids: ["b"] }, { text: "Bra", ids: ["b"] }];
    const tl = schedule(p, resolve(p), phrases);
    expect(tl.cues.map((c) => c.text)).toEqual(["Det här är uppgiften", "Och svaret", "Bra"]);
    expect(tl.items[1].start).toBeGreaterThanOrEqual(phraseMs("Det här är uppgiften"));
    expect(tl.cues[1].start).toBe(tl.items[1].start);
    expect(tl.stepStarts[1]).toBe(tl.items[1].start);
    expect(tl.total).toBeGreaterThanOrEqual(tl.cues[2].end);
    expect(cueAt(tl, 10)?.text).toBe("Det här är uppgiften");
  });

  it("beskrivningen följer med när steg döljs och ordningen tas bort, och försvinner med dragen", () => {
    const p1 = page({ explain: describe(page(), ["a", "b"], [{ text: "A", ids: ["a"] }, { text: "B", ids: ["b"] }]) });
    const hidden = page({ explain: hideSteps(p1, [0]) });
    expect(activePhrases(hidden).map((p) => p.text)).toEqual(["B"]);
    expect(activePhrases(page({ explain: withoutOrder(p1) })).map((p) => p.text)).toEqual(["A", "B"]);
    expect(activePhrases({ ...p1, elements: p1.elements.slice(1) }).map((p) => p.text)).toEqual(["B"]);
    // En ny beskrivning av a ersätter bara den gamla av a.
    const p2 = page({ explain: describe(p1, ["a"], [{ text: "Ny", ids: ["a"] }]) });
    expect(activePhrases(p2).map((p) => p.text)).toEqual(["B", "Ny"]);
  });

  it("en egen beskrivning av ett borttaget steg läses först när steget visas igen", () => {
    const hidden = page({ explain: hideSteps(page(), [0]) });
    const told = page({ explain: describe(hidden, ["a"], [{ text: "Min text", ids: ["a"] }]) });
    expect(activePhrases(told)).toEqual([]);
    expect(activePhrases(page({ explain: showHidden(told) })).map((p) => p.text)).toEqual(["Min text"]);
  });

  it("märker om beskrivningen av just de här dragen har ändrats", () => {
    const before = page();
    const own = page({ explain: describe(before, ["a", "b"], [{ text: "Min text", ids: ["a", "b"] }]) });
    expect(retold(before, own, ["a"])).toBe(true);
    expect(retold(before, own, ["c"])).toBe(false);
    expect(retold(own, before, ["b"])).toBe(true);
    // En ny ordning är ingen ny beskrivning.
    expect(retold(own, page({ explain: hideSteps(own, [2]) }), ["a"])).toBe(false);
  });

  it("svaret från AI:n: okända regioner ger inga trasiga kopplingar", () => {
    const box = { x: 0, y: 0, w: 1, h: 1 };
    const regions = [{ id: "r1", box, ids: ["a", "b"] }, { id: "r2", box, ids: ["c"] }];
    expect(phrasesFromReply({ phrases: [{ text: "Ett", regions: ["r1"] }, { text: "Två", regions: ["r9"] }, { text: " ", regions: ["r2"] }] }, regions)).toEqual([
      { text: "Ett", ids: ["a", "b"] },
      { text: "Två", ids: ["b"] },
    ]);
  });
});

suite("berätta en del i taget (K-EXPL-05)", () => {
  it("en fras hör till delen där den började, även om Nästa trycks mitt i den", () => {
    const starts = [{ part: 0, at: 1000 }, { part: 1, at: 5000 }];
    expect([500, 1500, 4900, 5100].map((at) => partAt(starts, at))).toEqual([0, 0, 0, 1]);
  });
});

suite("rösten och pennan följs åt (K-EXPL-05, K-EXPL-12)", () => {
  const text = "En ganska lång fras om det som ritas här";
  const est = phraseMs(text);
  /** Ett steg som tar ungefär ms att rita, med korta drag, och sedan ett till. drawn: när det första är ritat. */
  const lineOf = (ms: number) => {
    const n = Math.max(1, Math.round(ms / 500));
    const dur = (ms - (n - 1) * GAP_STROKE_MS) / n;
    const first = Array.from({ length: n }, (_, i) => ({ ...s(`a${i}`, 100, i * 600), times: [0, dur] }));
    const ids = first.map((e) => e.id);
    const p = page({ elements: [...first, s("b", 300, 60_000)] });
    const tl = schedule(p, [{ ids }, { ids: ["b"] }], [{ text, ids }, { text: "Två", ids: ["b"] }]);
    expect(tl.items[n - 1].start + dur).toBeCloseTo(ms);
    return tl;
  };
  /** En röst som tar voiceMs. report: den talar om var den är. */
  const play = async (tl: Timeline, voiceMs: number, opts: { pace?: number; report?: boolean; from?: number; until?: number; unread?: boolean } = {}) => {
    const said: string[] = [];
    const log: { now: number; t: number }[] = [];
    let now = 0;
    let end = 0;
    let finish: (ok: boolean) => void = () => undefined;
    let reading: Reading;
    const n = new Narrator((phrase) => {
      said.push(phrase);
      end = now + (said.length === 1 ? voiceMs : 200);
      return (reading = { startedAt: now, heard: null, done: new Promise((r) => (finish = r)) });
    }, () => opts.pace ?? 1, () => opts.unread ?? false);
    let t = opts.from ?? 0;
    for (; now < (opts.until ?? 60_000) && t < tl.total; now += 50) {
      if (said.length && now >= end) finish(true);
      else if (opts.report && said.length === 1) reading!.heard = { chars: (text.length * now) / voiceMs, at: now };
      await Promise.resolve();
      await Promise.resolve();
      t = n.step(tl, t, 50, { voice: true, rate: 1, now });
      log.push({ now, t });
    }
    const when = (at: number) => log.find((x) => x.t >= at)?.now ?? Infinity;
    return { said, t, when, unread: n.unread };
  };

  it("läser en fras i taget, och nästa väntar in både rösten och pennan", async () => {
    const tl = lineOf(500);
    expect((await play(tl, 20_000, { until: 9000 })).said).toEqual([text]);
    const r = await play(tl, est);
    expect(r.said).toEqual([text, "Två"]);
    expect(r.t).toBe(tl.total);
    expect(r.when(tl.cues[1].start)).toBeGreaterThanOrEqual(est);
  });

  it("pennan går fortare när det ritas längre än frasen, men högst dubbelt så fort", async () => {
    const near = lineOf(est * 1.5);
    const a = await play(near, est);
    expect(Math.abs(a.when(est * 1.5) - est)).toBeLessThan(200);
    const far = lineOf(est * 4);
    expect((await play(far, est)).when(est * 4)).toBeGreaterThanOrEqual(est * 2 - 100);
  });

  it("pennan går lugnare när frasen är längre, men aldrig långsammare än 0,7", async () => {
    const short = est * 0.8;
    expect((await play(lineOf(short), est)).when(short - 1)).toBeGreaterThan(est * 0.9);
    const quick = est * 0.2;
    expect((await play(lineOf(quick), est)).when(quick - 1)).toBeLessThanOrEqual(quick / SLOWEST + 100);
  });

  it("följer röstens eget besked, och annars det inlärda tempot", async () => {
    // Rösten är dubbelt så långsam som gissat.
    const tl = lineOf(est * 1.9);
    for (const opts of [{ report: true }, { pace: 2 }]) {
      const r = await play(tl, est * 2, opts);
      expect(Math.abs(r.when(est * 1.9 - 1) - est * 2)).toBeLessThan(300);
    }
  });

  it("blir rösten klar tidigt hoppas väntan över, men pausen före nästa steg är kvar", async () => {
    const tl = lineOf(300);
    const r = await play(tl, 1000);
    const pause = r.when(tl.cues[1].start) - 1000;
    expect(pause).toBeGreaterThan(400);
    expect(pause).toBeLessThan(900);
  });

  it("pausen före nästa steg finns kvar när rösten är långsammare än beräknat", async () => {
    const tl = lineOf(500);
    for (const slower of [1.2, 1.4, 3]) {
      const r = await play(tl, est * slower);
      const pause = r.when(tl.cues[1].start) - est * slower;
      expect(pause).toBeGreaterThan(500);
      expect(pause).toBeLessThan(750);
    }
  });

  it("samma paus inom ett steg vare sig rösten eller pennan blir klar sist", () => {
    const long = { ...s("a", 100, 0), times: [0, 5000] };
    const p = page({ elements: [long, s("b", 300, 6000)] });
    const phrases = [{ text: "Kort", ids: ["a"] }, { text: "Två", ids: ["b"] }];
    const tl = schedule(p, [{ ids: ["a", "b"] }], phrases);
    expect(tl.cues[1].start - (tl.items[0].start + tl.items[0].dur)).toBe(GAP_PHRASE_MS);
  });

  it("paus när pennan hunnit förbi rösten: frasen läses om, men inte efter ett hopp", async () => {
    const tl = lineOf(est * 2);
    const stopped = await play(tl, est * 1.6, { until: est * 1.5 });
    expect(stopped.t).toBeGreaterThan(tl.cues[0].end);
    expect(stopped.unread).toEqual({ t: stopped.t, text });
    expect((await play(tl, est, { from: stopped.t, unread: true })).said).toEqual([text, "Två"]);
    expect((await play(tl, est, { from: stopped.t })).said).toEqual(["Två"]);
    // Är frasen uppläst finns inget att läsa om.
    expect((await play(tl, 500, { until: 1000 })).unread).toBeNull();
  });

  it("steg utan beskrivning ritas i vanlig fart", async () => {
    const plain = { ...s("b", 300, 10_000), times: [0, 4000] };
    const p = page({ elements: [s("a", 100, 0), plain] });
    const tl = schedule(p, [{ ids: ["a"] }, { ids: ["b"] }], [{ text, ids: ["a"] }]);
    const b = tl.items[1];
    for (const voiceMs of [500, est, est * 2]) {
      const r = await play(tl, voiceMs);
      expect(Math.abs(r.when(b.start + b.dur - 1) - r.when(b.start) - b.dur)).toBeLessThan(150);
    }
  });

  it("en röst som aldrig säger till släpps efter några sekunder, men en långsam hinner klart", async () => {
    const tl = lineOf(500);
    const stuck = await play(tl, Infinity);
    expect(stuck.t).toBe(tl.total);
    expect(stuck.when(tl.cues[1].start)).toBeLessThan(est * 2.5 + 3000 + 1500);
    // Dubbelt så långsam som gissat: nästa fras börjar inte förrän den är klar.
    const slow = await play(tl, est * 2);
    expect(slow.when(tl.cues[1].start)).toBeGreaterThanOrEqual(est * 2);
    const learned = await play(tl, est * 2.9, { pace: 2 });
    expect(learned.when(tl.cues[1].start)).toBeGreaterThanOrEqual(est * 2.9);
  });

  it("ny fart mitt i frasen: pennan blir ändå klar samtidigt som rösten", () => {
    for (const byMs of [false, true]) {
      const tl = lineOf(est);
      const reading: Reading = { startedAt: 0, heard: null, done: new Promise(() => undefined) };
      const n = new Narrator(() => reading, () => 1);
      // Halva frasen i normal fart, resten i 1,5.
      const half = est / 2;
      const end = half + half / 1.5;
      let t = 0;
      let done = Infinity;
      for (let now = 0; now < end + 2000; now += 20) {
        const fast = now >= half;
        if (byMs) reading.heard = { ms: now, at: now };
        t = n.step(tl, t, 20 * (fast ? 1.5 : 1), { voice: true, rate: fast ? 1.5 : 1, now });
        if (t >= est - 1) done = Math.min(done, now);
      }
      expect(Math.abs(done - end)).toBeLessThan(150);
    }
  });

  it("mitt i en fras läses den om från början, och efter den bara nästa", async () => {
    const tl = lineOf(500);
    expect((await play(tl, est, { from: est / 2 })).said).toEqual([text, "Två"]);
    expect((await play(tl, est, { from: tl.cues[0].end + 1 })).said).toEqual(["Två"]);
  });

  it("utan röst, eller när rösten inte fungerar, går tiden som vanligt", () => {
    return (async () => {
      const tl = lineOf(500);
      const run = async (n: Narrator, voice: boolean) => {
        let t = 0;
        for (let i = 0; i < 200; i++) {
          t = n.step(tl, t, 100, { voice, rate: 1, now: i * 100 });
          await Promise.resolve();
        }
        return t;
      };
      expect(await run(new Narrator(() => ({ startedAt: null, heard: null, done: Promise.resolve(false) }), () => 1), true)).toBe(tl.total);
      const silent = new Narrator(() => {
        throw new Error("ska inte anropas");
      }, () => 1);
      expect(await run(silent, false)).toBe(tl.total);
    })();
  });

  it("en lång bildruta efter att fliken varit i bakgrunden hoppar inte över några fraser (K-EXPL-19)", async () => {
    const ids = ["a", "b", "c"];
    const p = page({ elements: ids.map((id, i) => s(id, 100 + i * 100, i * 1000)) });
    const tl = schedule(p, ids.map((id) => ({ ids: [id] })), ids.map((id) => ({ text: `Fras ${id}`, ids: [id] })));
    const away = 30_000;
    // Rösten blir klar under frånvaron, eller står still och fortsätter efteråt.
    for (const stands of [false, true]) {
      const said: string[] = [];
      const cut: string[] = [];
      let finish: ((ok: boolean) => void) | null = null;
      let end = 0;
      let now = 0;
      const n = new Narrator((phrase) => {
        if (finish) cut.push(said.at(-1)!);
        said.push(phrase);
        end = now + 800;
        return { startedAt: now, heard: null, done: new Promise((r) => (finish = r)) };
      }, () => 1);
      let t = 0;
      for (let i = 0; i < 1000 && t < tl.total; i++) {
        const dt = i === 10 ? away : 16;
        now += dt;
        if (i === 10 && stands) end += away;
        if (finish && now >= end) {
          (finish as (ok: boolean) => void)(true);
          finish = null;
        }
        await Promise.resolve();
        await Promise.resolve();
        t = n.step(tl, t, dt, { voice: true, rate: 1, now });
      }
      expect(said).toEqual(["Fras a", "Fras b", "Fras c"]);
      expect(cut).toEqual([]);
      expect(t).toBe(tl.total);
    }
    // Utan röst går tidslinjen också vidare där den var, i den valda hastigheten.
    const mute = new Narrator(() => {
      throw new Error("ska inte anropas");
    }, () => 1);
    const t = mute.step(tl, 0, 24, { voice: false, rate: 1.5, now: 16 });
    expect(mute.step(tl, t, away * 1.5, { voice: false, rate: 1.5, now: 16 + away })).toBeCloseTo(24 + LONGEST_FRAME_MS * 1.5);
  });

  it("tempot lärs in stegvis och håller sig inom rimliga gränser", () => {
    expect(nextPace(1, 1.4)).toBeCloseTo(1.2);
    expect(nextPace(1, 50)).toBeCloseTo(1.5);
    expect([1, 2, 3, 4, 5, 6].reduce((p) => nextPace(p, 1.4), 1)).toBeCloseTo(1.4, 1);
    // Tidslinjen räknar med tempot.
    const p = page();
    const phrases = [{ text, ids: ["a"] }];
    expect(schedule(p, resolve(p), phrases, 1.5).cues[0].end).toBeCloseTo(est * 1.5);
  });
});

suite("förslag om bara det markerade (K-EXPL-07)", () => {
  it("utsnittet innehåller inget annat som är skrivet", () => {
    expect(onlyStrokes(page(), ["b"]).elements.map((e) => e.id)).toEqual(["b"]);
  });
});

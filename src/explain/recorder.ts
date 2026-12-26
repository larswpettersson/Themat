import { create } from "zustand";
import { useStore } from "../store";
import type { Listening } from "../speech";
import { dictationMode, hush, startDictation } from "../voice";
import type { Phrase } from "../types";
import { describe, linkPhrases, partAt, rowsOf, timedSentences, type TimedPhrase } from "./narration";
import { currentStep, pageStrokes, resolve, schedule } from "./order";
import { usePlayer } from "./player";

/*
 * Inspelning av en beskrivning. Med något markerat ritas det en rad i taget, och
 * uppspelningen väntar tills man går vidare: allt som sägs hör till raden som
 * visas. Utan markering kopplas orden till det som ritas under tiden, eller
 * annars till steget som visades. Bara texten sparas, aldrig ljudet.
 */

interface RecorderState {
  on: boolean;
  mode: "speech" | "type";
  /** Det som sägs just nu, eller texten i fältet. */
  text: string;
  /** Färdiga fraser hittills. */
  count: number;
  message: string | null;
  /** Anropas direkt i klicket. */
  start(pageIndex: number): void;
  type(text: string): void;
  /** Nästa del av det markerade. */
  next(): void;
  stop(): void;
}

/** Tal känns igen med lite fördröjning: frasen började före den första gissningen. */
const LATENCY_MS = 500;

interface Session {
  pageIndex: number;
  pageId: string;
  startedAt: number;
  /** Raderna i det markerade, eller null när man ritar under tiden. */
  parts: string[][] | null;
  /** När varje del började visas. */
  starts: { part: number; at: number }[];
  /** Det som skrivits om varje del. */
  typed: string[];
  /** Steget som visades när inspelningen började. */
  fallback: string[];
  phrases: TimedPhrase[];
  samples: { len: number; at: number }[];
  from: number | null;
  lastHeard: number;
  listening: Listening | null;
}
let session: Session | null = null;

export const useRecorder = create<RecorderState>()((set, get) => {
  const save = () => {
    const s = session;
    if (!s) return;
    session = null;
    const typed = get().text;
    const byHand = get().mode === "type";
    const phrases = byHand
      ? timedSentences(typed, s.samples)
      : typed.trim()
          ? [...s.phrases, { text: typed, from: s.from ?? s.lastHeard, to: s.lastHeard }] // sista frasen hann inte bli klar
          : s.phrases;
    set({ on: false, text: "", count: 0, message: null });
    usePlayer.setState({ parts: null });
    usePlayer.getState().edit();

    const store = useStore.getState();
    const page = store.notebook?.pages[s.pageIndex];
    if (!page || page.id !== s.pageId) return;
    const strokes = pageStrokes(page);
    const drawn = strokes.filter((e) => e.meta.author === "student" && (e.t0 ?? e.meta.createdAt) >= s.startedAt);
    let linked: Phrase[];
    if (s.parts) {
      const alive = new Set(strokes.map((e) => e.id));
      if (byHand) s.typed[partAt(s.starts, Date.now())] = typed;
      const said = byHand
        ? s.typed.flatMap((text, part) => timedSentences(text ?? "", []).map((x) => ({ text: x.text, part })))
        : phrases.map((x) => ({ text: x.text.trim(), part: partAt(s.starts, x.from) }));
      linked = said.flatMap((x) => {
        const ids = s.parts![x.part].filter((id) => alive.has(id));
        return ids.length ? [{ text: x.text, ids }] : [];
      });
    } else if (drawn.length) linked = linkPhrases(phrases, drawn.map((e) => ({ id: e.id, at: e.t0 ?? e.meta.createdAt })));
    else linked = s.fallback.length ? phrases.map((x) => ({ text: x.text.trim(), ids: s.fallback })) : [];
    if (!linked.length) {
      if (phrases.length)
        useStore.setState({ notice: { kind: "error", message: "Det finns inget på sidan att beskriva än. Skriv något först." } });
      return;
    }
    const explain = describe(page, linked.flatMap((x) => x.ids), linked);
    if (!s.parts && drawn.length) {
      // Det som ritades under inspelningen blir ett eget steg.
      const fresh = new Set(drawn.map((e) => e.id));
      explain.steps = [
        ...explain.steps.map((st) => ({ ...st, ids: st.ids.filter((id) => !fresh.has(id)) })).filter((st) => st.ids.length),
        { ids: [...fresh] },
      ];
    }
    store.setExplain(s.pageIndex, explain);
    usePlayer.getState().review(linked[0].ids[0]);
    const what = s.parts ? "det markerade" : drawn.length ? "det du ritade" : "steget som visades";
    useStore.setState({ notice: { kind: "info", message: `Beskrivningen är kopplad till ${what}. Tryck på ▶ för att lyssna.` } });
  };

  return {
    on: false,
    mode: "type",
    text: "",
    count: 0,
    message: null,

    start(pageIndex) {
      const store = useStore.getState();
      const page = store.notebook?.pages[pageIndex];
      if (session || !page) return;
      const alive = new Set(pageStrokes(page).map((e) => e.id));
      const picked = store.selection?.pageIndex === pageIndex ? store.selection.ids.filter((id) => alive.has(id)) : [];
      const parts = picked.length ? rowsOf(page, picked) : null;
      const p = usePlayer.getState();
      const steps = resolve(page);
      hush();
      const s: Session = {
        pageIndex,
        pageId: page.id,
        startedAt: Date.now(),
        parts,
        starts: [{ part: 0, at: Date.now() }],
        typed: [],
        fallback: steps[currentStep(p, steps)]?.ids ?? [],
        phrases: [],
        samples: [],
        from: null,
        lastHeard: 0,
        listening: null,
      };
      session = s;
      const mode = dictationMode();
      set({ on: true, mode, text: "", count: 0, message: null });
      if (mode === "speech") {
        s.listening = startDictation({
          onPartial(text) {
            if (session !== s) return;
            if (text.trim()) {
              s.from ??= Date.now() - LATENCY_MS;
              if (text !== get().text) s.lastHeard = Date.now() - LATENCY_MS;
            }
            set({ text });
          },
          onFinal(text) {
            if (session !== s || !text.trim()) return;
            const to = s.from === null ? Date.now() - LATENCY_MS : s.lastHeard;
            s.phrases.push({ text: text.trim(), from: s.from ?? to, to });
            s.from = null;
            set({ text: "", count: s.phrases.length });
          },
          onEnd(error) {
            if (session !== s) return;
            // Gick det inte att lyssna: skriv i stället. Annars sparas det som hann sägas.
            if (error && !s.phrases.length) set({ mode: "type", message: error, text: "" });
            else save();
          },
        });
        if (!s.listening) set({ mode: "type" });
      }

      if (parts) {
        const tl = schedule(page, parts.map((ids) => ({ ids })));
        usePlayer.setState({ parts, part: 0, tl, t: 0, playing: true, showing: true, selected: null, panel: false });
      } else {
        usePlayer.setState({ panel: false, selected: null });
        usePlayer.getState().edit();
        if (store.tool !== "pen") store.setTool("pen");
      }
    },

    next() {
      const s = session;
      const { parts, part } = usePlayer.getState();
      if (!s || !parts || part + 1 >= parts.length) return;
      if (get().mode === "type") {
        s.typed[part] = get().text;
        set({ text: s.typed[part + 1] ?? "" });
      }
      s.starts.push({ part: part + 1, at: Date.now() });
      usePlayer.getState().playPart(part + 1);
    },

    type(text) {
      session?.samples.push({ len: text.length, at: Date.now() });
      set({ text });
    },

    stop() {
      const s = session;
      if (!s) return;
      if (get().mode === "speech" && s.listening) {
        // De sista orden är på väg. Kommer inget besked sparas det som finns.
        s.listening.stop();
        setTimeout(() => {
          if (session === s) save();
        }, 2500);
      } else save();
    },
  };
});

import { create } from "zustand";
import { useStore } from "../store";
import type { Listening } from "../speech";
import { dictationMode, hush, startDictation } from "../voice";
import { describe, linkPhrases, timedSentences, type TimedPhrase } from "./narration";
import { pageStrokes, resolve, schedule } from "./order";
import { usePlayer } from "./player";

/*
 * Inspelning av en beskrivning. Med något markerat spelas det upp som stöd, och
 * fraserna kopplas till dragen som visas. Utan markering kopplas de till det som
 * ritas under tiden. Bara texten sparas, aldrig ljudet.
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
  stop(): void;
}

/** Tal känns igen med lite fördröjning: frasen började före den första gissningen. */
const LATENCY_MS = 500;

interface Session {
  pageIndex: number;
  pageId: string;
  startedAt: number;
  /** Det markerade, eller null när man ritar under tiden. */
  only: string[] | null;
  shown: { id: string; at: number }[];
  phrases: TimedPhrase[];
  samples: { len: number; at: number }[];
  from: number | null;
  lastHeard: number;
  listening: Listening | null;
  off: () => void;
}
let session: Session | null = null;

export const useRecorder = create<RecorderState>()((set, get) => {
  const save = () => {
    const s = session;
    if (!s) return;
    session = null;
    s.off();
    const typed = get().text;
    const phrases =
      get().mode === "type"
        ? timedSentences(typed, s.samples)
        : typed.trim()
          ? [...s.phrases, { text: typed, from: s.from ?? s.lastHeard, to: s.lastHeard }] // sista frasen hann inte bli klar
          : s.phrases;
    set({ on: false, text: "", count: 0, message: null });
    usePlayer.setState({ only: null });
    usePlayer.getState().edit();

    const store = useStore.getState();
    const page = store.notebook?.pages[s.pageIndex];
    if (!page || page.id !== s.pageId) return;
    const strokes = pageStrokes(page);
    const alive = new Set(strokes.map((e) => e.id));
    const drawn = strokes.filter((e) => e.meta.author === "student" && (e.t0 ?? e.meta.createdAt) >= s.startedAt);
    const shown = [...s.shown.filter((x) => alive.has(x.id)), ...drawn.map((e) => ({ id: e.id, at: e.t0 ?? e.meta.createdAt }))];
    if (!phrases.length) return;
    if (!shown.length) {
      useStore.setState({
        notice: { kind: "error", message: "Beskrivningen har inget att höra ihop med. Markera något först, eller rita medan du berättar." },
      });
      return;
    }
    const linked = linkPhrases(phrases, shown);
    const explain = describe(page, s.only ?? shown.map((x) => x.id), linked);
    if (!s.only) {
      // Det som ritades under inspelningen blir ett eget steg.
      const fresh = new Set(drawn.map((e) => e.id));
      explain.steps = [
        ...explain.steps.map((st) => ({ ...st, ids: st.ids.filter((id) => !fresh.has(id)) })).filter((st) => st.ids.length),
        { ids: [...fresh] },
      ];
    }
    store.setExplain(s.pageIndex, explain);
    usePlayer.getState().review(linked[0].ids[0]);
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
      const only = picked.length ? picked : null;
      hush();
      const s: Session = {
        pageIndex,
        pageId: page.id,
        startedAt: Date.now(),
        only,
        shown: [],
        phrases: [],
        samples: [],
        from: null,
        lastHeard: 0,
        listening: null,
        off: () => undefined,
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

      if (only) {
        const set_ = new Set(only);
        const steps = resolve(page)
          .map((st) => ({ ...st, ids: st.ids.filter((id) => set_.has(id)) }))
          .filter((st) => st.ids.length);
        const tl = schedule(page, steps);
        const log = () => {
          const p = usePlayer.getState();
          if (!p.showing) return;
          for (let i = s.shown.length; i < tl.items.length && tl.items[i].start <= p.t; i++) {
            s.shown.push({ id: tl.items[i].stroke.id, at: Date.now() });
          }
        };
        s.off = usePlayer.subscribe(log);
        usePlayer.setState({ only, tl, t: 0, playing: true, showing: true, selected: null, panel: false });
      } else {
        usePlayer.setState({ panel: false, selected: null });
        usePlayer.getState().edit();
        if (store.tool !== "pen") store.setTool("pen");
      }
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

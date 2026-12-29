import { create } from "zustand";
import { unionBox } from "../geometry";
import { boxArea } from "../selection";
import type { Listening } from "../speech";
import { useStore } from "../store";
import type { ExplainStep, Page } from "../types";
import { dictationMode, hush, startDictation } from "../voice";
import { activePhrases, partAt, stepOfPhrase, tell } from "./narration";
import { pageStrokes, resolve, schedule } from "./order";
import { usePlayer } from "./player";
import { speakInClick } from "./speaker";

/*
 * Berätta: explanogrammet gås igenom en del i taget, samma delar som stegen i
 * Ordningen. Delen ritas och väntar, och texten i rutan hör till den. Ritar man
 * under tiden blir det en ny del. Bara texten sparas, aldrig ljudet.
 */

interface RecorderState {
  on: boolean;
  /** Texten om delen som visas. */
  text: string;
  /** Det som hörs just nu, innan det är färdigt. */
  partial: string;
  listening: boolean;
  message: string | null;
  start(pageIndex: number): void;
  type(text: string): void;
  /** Nästa del (1) eller förra (-1). */
  go(by: 1 | -1): void;
  /** Mikrofonen av eller på. Anropas direkt i klicket. */
  toggleMic(): void;
  /** Be AI:n om en text till delen. */
  suggest(): Promise<void>;
  /** Spara. listen: spela upp allt med röst direkt efteråt, börjar i klicket. */
  stop(listen?: boolean): void;
}

/** Tal känns igen med lite fördröjning: frasen började före den första gissningen. */
const LATENCY_MS = 500;
/** Så lång paus mellan två drag börjar en ny del, om det redan finns en text om den förra. */
const NEW_PART_MS = 3000;

interface Session {
  pageIndex: number;
  pageId: string;
  /** Texterna när vi började, för att veta vad som ändrats. */
  before: string[];
  texts: string[];
  /** När varje del visades: tal hör till delen där frasen började. */
  starts: { part: number; at: number }[];
  known: Set<string>;
  /** Delar som ritats under tiden. */
  fresh: Set<number>;
  lastDrawn: number;
  heardFrom: number | null;
  mic: Listening | null;
  stopping: { listen: boolean } | null;
  off: () => void;
}
let session: Session | null = null;

const join = (a: string, b: string) => (a.trim() ? `${a.trimEnd()} ${b.trim()}` : b.trim());

export const useRecorder = create<RecorderState>()((set, get) => {
  const pageOf = (s: Session): Page | undefined => {
    const page = useStore.getState().notebook?.pages[s.pageIndex];
    return page?.id === s.pageId ? page : undefined;
  };

  /** Lägg till det som sagts om en del. */
  const add = (s: Session, part: number, text: string) => {
    if (!text.trim()) return;
    s.texts[part] = join(s.texts[part] ?? "", text);
    if (part === usePlayer.getState().part) set({ text: s.texts[part] });
  };

  const save = () => {
    const s = session;
    if (!s) return;
    add(s, partAt(s.starts, s.heardFrom ?? Date.now()), get().partial); // sista frasen hann inte bli klar
    session = null;
    s.off();
    const parts = usePlayer.getState().parts ?? [];
    set({ on: false, text: "", partial: "", listening: false, message: null });
    usePlayer.setState({ parts: null, part: 0 });

    const store = useStore.getState();
    const page = pageOf(s);
    const changed = parts.flatMap((p, i) =>
      p.ids.length && (s.texts[i] ?? "").trim() !== (s.before[i] ?? "").trim() ? [{ ids: p.ids, text: s.texts[i] ?? "" }] : [],
    );
    if (page && changed.length) {
      const explain = tell(page, changed);
      if (s.fresh.size) {
        // Det som ritats under tiden blir egna steg.
        const drawn = parts.filter((_, i) => s.fresh.has(i));
        const ids = new Set(drawn.flatMap((p) => p.ids));
        explain.steps = [
          ...explain.steps.map((st) => ({ ...st, ids: st.ids.filter((id) => !ids.has(id)) })).filter((st) => st.ids.length),
          ...drawn.map((p) => ({ ids: p.ids })),
        ];
      }
      store.setExplain(s.pageIndex, explain);
    }
    const after = pageOf(s);
    if (s.stopping?.listen && after) {
      const tl = schedule(after, resolve(after), activePhrases(after));
      usePlayer.setState({ tl });
      if (usePlayer.getState().voice) speakInClick(tl, 0, after.explain);
      usePlayer.getState().play(0);
    } else {
      usePlayer.getState().edit();
      if (changed.length) {
        usePlayer.getState().review(changed[0].ids[0]);
        useStore.setState({ notice: { kind: "info", message: "Beskrivningen är sparad. Tryck på ▶ för att lyssna." } });
      }
    }
  };

  /** Nya drag under tiden: de hör till en ny del. */
  const drawn = (s: Session) => {
    const page = pageOf(s);
    const { parts } = usePlayer.getState();
    if (!page || !parts) return;
    for (const e of pageStrokes(page)) {
      if (s.known.has(e.id)) continue;
      s.known.add(e.id);
      if (e.meta.author !== "student") continue;
      const at = e.t0 ?? e.meta.createdAt;
      const paused = at - s.lastDrawn > NEW_PART_MS;
      s.lastDrawn = at + (e.times?.at(-1) ?? 0);
      const now = usePlayer.getState();
      const list = now.parts ?? parts;
      const empty = list[now.part]?.ids.length === 0;
      const told = join(s.texts[now.part] ?? "", get().partial) !== "";
      if (empty || (s.fresh.has(now.part) && !(paused && told))) {
        s.fresh.add(now.part);
        usePlayer.setState({ parts: list.map((p, i) => (i === now.part ? { ...p, ids: [...p.ids, e.id] } : p)) });
      } else {
        const i = list.length;
        s.fresh.add(i);
        s.starts.push({ part: i, at });
        usePlayer.setState({ parts: [...list, { ids: [e.id] }], part: i });
        set({ text: "" });
      }
    }
  };

  return {
    on: false,
    text: "",
    partial: "",
    listening: false,
    message: null,

    start(pageIndex) {
      const store = useStore.getState();
      const page = store.notebook?.pages[pageIndex];
      if (session || !page) return;
      const all = resolve(page);
      const picked = new Set(store.selection?.pageIndex === pageIndex ? store.selection.ids : []);
      // Är ett steg valt i ordningen börjar vi där, men alla delar är med.
      const chosen = usePlayer.getState().selected;
      const touched = all.filter((st) => st.ids.some((id) => picked.has(id)));
      const some = touched.length === 1 && chosen && touched[0].ids.includes(chosen) ? [] : touched;
      const parts: ExplainStep[] = some.length ? some : all.length ? all : [{ ids: [] }];
      const phrases = activePhrases(page);
      const texts = parts.map((st) =>
        phrases
          .filter((p) => all[stepOfPhrase(all, p)] === st)
          .map((p) => p.text)
          .join(" "),
      );
      const part = some.length || !chosen ? 0 : Math.max(0, parts.findIndex((st) => st.ids.includes(chosen)));
      hush();
      const s: Session = {
        pageIndex,
        pageId: page.id,
        before: [...texts],
        texts,
        starts: [{ part, at: Date.now() }],
        known: new Set(pageStrokes(page).map((e) => e.id)),
        fresh: new Set(),
        lastDrawn: 0,
        heardFrom: null,
        mic: null,
        stopping: null,
        off: () => undefined,
      };
      session = s;
      s.off = useStore.subscribe((st, old) => {
        if (st.notebook !== old.notebook) drawn(s);
      });
      set({ on: true, text: texts[part], partial: "", listening: false, message: null });
      store.clearSelection();
      const tl = schedule(page, parts);
      usePlayer.setState({ parts, part, tl, selected: null, panel: false, placing: false });
      if (all.length) usePlayer.getState().playPart(part);
      else {
        usePlayer.getState().edit();
        if (store.tool !== "pen") store.setTool("pen");
      }
    },

    type(text) {
      if (session) session.texts[usePlayer.getState().part] = text;
      set({ text });
    },

    go(by) {
      const s = session;
      const { parts, part, playPart } = usePlayer.getState();
      const to = part + by;
      if (!s || !parts?.[to]) return;
      s.starts.push({ part: to, at: Date.now() });
      set({ text: s.texts[to] ?? "" });
      playPart(to);
    },

    toggleMic() {
      const s = session;
      if (!s) return;
      if (s.mic) {
        s.mic.stop();
        return;
      }
      set({ message: null });
      s.mic = startDictation({
        onPartial(text) {
          if (session !== s) return;
          if (text.trim()) s.heardFrom ??= Date.now() - LATENCY_MS;
          set({ partial: text });
        },
        onFinal(text) {
          if (session !== s) return;
          const from = s.heardFrom ?? Date.now() - LATENCY_MS;
          s.heardFrom = null;
          set({ partial: "" });
          add(s, partAt(s.starts, from), text);
        },
        onEnd(error) {
          if (session !== s) return;
          s.mic = null;
          if (s.stopping) return save();
          add(s, partAt(s.starts, s.heardFrom ?? Date.now()), get().partial);
          s.heardFrom = null;
          set({ listening: false, partial: "", message: error ?? null });
        },
      });
      set({ listening: s.mic !== null });
    },

    async suggest() {
      const s = session;
      const { parts, part } = usePlayer.getState();
      const page = s && pageOf(s);
      if (!s || !page || !parts?.[part]) return;
      const ids = new Set(parts[part].ids);
      const strokes = pageStrokes(page).filter((e) => ids.has(e.id));
      if (!strokes.length) return;
      const area = boxArea(strokes.map((e) => e.bbox).reduce(unionBox));
      const phrases = await useStore.getState().askDescription(
        { pageIndex: s.pageIndex, areas: [area], ids: [...ids] },
        { brief: true, told: s.texts.filter((_, i) => i !== part) },
      );
      // Hann hon skriva något själv får det stå kvar.
      if (session === s && phrases && !(s.texts[part] ?? "").trim()) add(s, part, phrases.map((p) => p.text).join(" "));
    },

    stop(listen = false) {
      const s = session;
      if (!s || s.stopping) return;
      const parts = usePlayer.getState().parts ?? [];
      const loose = parts.some((p, i) => !p.ids.length && (s.texts[i] ?? "").trim());
      if (loose && listen) {
        set({ message: "Rita något också, så hör texten till det." });
        return;
      }
      s.stopping = { listen };
      if (s.mic) {
        // De sista orden är på väg. Kommer inget besked sparas det som finns.
        s.mic.stop();
        setTimeout(() => {
          if (session === s) save();
        }, 2500);
      } else save();
    },
  };
});

/** Finns en egen mikrofonknapp här? Annars används tangentbordets. */
export const hasMic = (): boolean => dictationMode() === "speech";

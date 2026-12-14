import { del, get as idbGet, set as idbSet } from "idb-keyval";
import { create } from "zustand";
import { boundsOf, strokeHit } from "./geometry";
import { measureHintText } from "./measure";
import { layoutNotes } from "./tutor/layout";
import { DEFAULT_MODEL } from "./tutor/prompt";
import {
  PAGE_H,
  PAGE_W,
  type Box,
  type El,
  type HintEl,
  type ImageEl,
  type Notebook,
  type NotebookIndexEntry,
  type Page,
  type Pt,
  type StrokeEl,
  type Tool,
} from "./types";

export const uid = (): string =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);

const newPage = (): Page => ({ id: uid(), elements: [] });

function newNotebook(title: string): Notebook {
  return { id: uid(), title, pages: [newPage()], updatedAt: Date.now(), round: 0, lastAskAt: 0 };
}

const INDEX_KEY = "notebooks";
const nbKey = (id: string) => `nb:${id}`;
const SETTINGS_KEY = "themat.settings";

export interface Settings {
  apiKey: string;
  model: string;
}

function loadSettings(): Settings {
  try {
    const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}");
    return { apiKey: s.apiKey ?? "", model: s.model ?? DEFAULT_MODEL };
  } catch {
    return { apiKey: "", model: DEFAULT_MODEL };
  }
}

export type TutorStatus = { kind: "idle" } | { kind: "thinking" } | { kind: "error"; message: string };

export interface PendingImage {
  src: string;
  pageIndex: number;
}

interface State {
  ready: boolean;
  index: NotebookIndexEntry[];
  notebook: Notebook | null;
  history: Page[][];

  tool: Tool;
  penColor: string;
  penSize: number;
  /** Har en riktig penna använts? Då ignoreras fingrar/handflata vid ritning. */
  penSeen: boolean;
  hintsDimmed: boolean;
  selectedId: string | null;
  activePage: number;
  tutor: TutorStatus;
  settings: Settings;
  settingsOpen: boolean;
  pendingImage: PendingImage | null;

  init(): Promise<void>;
  openNotebook(id: string): Promise<void>;
  createNotebook(): void;
  renameNotebook(title: string): void;
  deleteNotebook(): Promise<void>;

  setTool(t: Tool): void;
  setPen(color: string): void;
  setPenSeen(): void;
  setActivePage(i: number): void;
  select(id: string | null): void;
  addPage(): void;

  /** Spara nuvarande läge i ångra-historiken. Anropas i början av en gest. */
  checkpoint(): void;
  undo(): void;

  addStroke(pageIndex: number, points: Pt[], pressure: boolean): void;
  eraseAt(pageIndex: number, x: number, y: number, r: number): void;
  addImage(pageIndex: number, src: string, w: number, h: number): void;
  updateBox(id: string, box: Box): void;
  removeElement(id: string): void;
  toggleHint(id: string): void;
  toggleDimAll(): void;

  setPendingImage(p: PendingImage | null): void;
  saveSettings(s: Settings): void;
  setSettingsOpen(open: boolean): void;
  clearTutorStatus(): void;
  askTutor(): Promise<void>;
}

/** Byt ut sidorna i aktuellt block (oföränderligt). */
function withPages(nb: Notebook, pages: Page[]): Notebook {
  return { ...nb, pages, updatedAt: Date.now() };
}

function mapPage(nb: Notebook, i: number, fn: (els: El[]) => El[]): Notebook {
  return withPages(
    nb,
    nb.pages.map((p, j) => (j === i ? { ...p, elements: fn(p.elements) } : p)),
  );
}

function mapAllElements(nb: Notebook, fn: (e: El) => El | null): Notebook {
  return withPages(
    nb,
    nb.pages.map((p) => ({ ...p, elements: p.elements.map(fn).filter((e): e is El => e !== null) })),
  );
}

export const useStore = create<State>()((set, get) => ({
  ready: false,
  index: [],
  notebook: null,
  history: [],
  tool: "pen",
  penColor: "#1f2937",
  penSize: 4,
  penSeen: false,
  hintsDimmed: false,
  selectedId: null,
  activePage: 0,
  tutor: { kind: "idle" },
  settings: loadSettings(),
  settingsOpen: false,
  pendingImage: null,

  async init() {
    const index = ((await idbGet(INDEX_KEY)) as NotebookIndexEntry[] | undefined) ?? [];
    if (index.length === 0) {
      const nb = newNotebook("Mitt block");
      set({ index: [{ id: nb.id, title: nb.title, updatedAt: nb.updatedAt }], notebook: nb, ready: true });
      return;
    }
    const latest = [...index].sort((a, b) => b.updatedAt - a.updatedAt)[0];
    set({ index });
    await get().openNotebook(latest.id);
    set({ ready: true });
  },

  async openNotebook(id) {
    const nb = (await idbGet(nbKey(id))) as Notebook | undefined;
    if (!nb) return;
    set({ notebook: nb, history: [], selectedId: null, activePage: 0, tutor: { kind: "idle" } });
  },

  createNotebook() {
    const date = new Date().toLocaleDateString("sv-SE", { day: "numeric", month: "short" });
    const nb = newNotebook(`Block ${date}`);
    set((s) => ({
      notebook: nb,
      index: [...s.index, { id: nb.id, title: nb.title, updatedAt: nb.updatedAt }],
      history: [],
      selectedId: null,
      activePage: 0,
    }));
  },

  renameNotebook(title) {
    const nb = get().notebook;
    if (!nb || !title.trim()) return;
    set({ notebook: { ...nb, title: title.trim(), updatedAt: Date.now() } });
  },

  async deleteNotebook() {
    const nb = get().notebook;
    if (!nb) return;
    await del(nbKey(nb.id));
    const index = get().index.filter((e) => e.id !== nb.id);
    await idbSet(INDEX_KEY, index);
    set({ index, notebook: null });
    if (index.length) await get().openNotebook(index[0].id);
    else get().createNotebook();
  },

  setTool: (tool) => set({ tool, selectedId: null }),
  setPen: (penColor) => set({ penColor, tool: "pen", selectedId: null }),
  setPenSeen: () => {
    if (!get().penSeen) set({ penSeen: true });
  },
  setActivePage: (activePage) => {
    if (get().activePage !== activePage) set({ activePage });
  },
  select: (selectedId) => set({ selectedId }),

  addPage() {
    const nb = get().notebook;
    if (!nb) return;
    get().checkpoint();
    set({ notebook: withPages(nb, [...nb.pages, newPage()]), activePage: nb.pages.length });
  },

  checkpoint() {
    const nb = get().notebook;
    if (!nb) return;
    set((s) => ({ history: [...s.history.slice(-49), nb.pages] }));
  },

  undo() {
    const { history, notebook } = get();
    if (!notebook || history.length === 0) return;
    const pages = history[history.length - 1];
    set({
      notebook: withPages(notebook, pages),
      history: history.slice(0, -1),
      selectedId: null,
      activePage: Math.min(get().activePage, pages.length - 1),
    });
  },

  // Motsvarar tldraws "beforeCreate"-krok: elevens drag kan bara skapas här,
  // och får alltid author "student".
  addStroke(pageIndex, points, pressure) {
    const { notebook, penColor, penSize } = get();
    if (!notebook || points.length === 0) return;
    const stroke: StrokeEl = {
      id: uid(),
      type: "stroke",
      meta: { author: "student", createdAt: Date.now() },
      points,
      color: penColor,
      size: penSize,
      pressure,
      bbox: boundsOf(points, penSize),
    };
    get().checkpoint();
    set({ notebook: mapPage(notebook, pageIndex, (els) => [...els, stroke]) });
  },

  // Suddet tar bara bort elevens egna drag, aldrig uppgifter eller tips.
  eraseAt(pageIndex, x, y, r) {
    const nb = get().notebook;
    if (!nb) return;
    const els = nb.pages[pageIndex]?.elements ?? [];
    const hit = (e: El) => e.type === "stroke" && e.meta.author === "student" && strokeHit(e.points, x, y, r + e.size / 2);
    if (!els.some(hit)) return;
    set({ notebook: mapPage(nb, pageIndex, (es) => es.filter((e) => !hit(e))) });
  },

  addImage(pageIndex, src, naturalW, naturalH) {
    const nb = get().notebook;
    if (!nb) return;
    const page = nb.pages[pageIndex];
    // Lägg bilden överst på sidan, eller under det som redan står där.
    const bottom = page.elements.reduce((m, e) => {
      const b = e.type === "stroke" ? e.bbox : e.box;
      return Math.max(m, b.y + b.h);
    }, 0);
    const w = Math.min(PAGE_W - 80, naturalW);
    const h = (w * naturalH) / naturalW;
    const y = bottom === 0 ? 40 : Math.min(bottom + 24, PAGE_H - Math.min(h, 200) - 20);
    const img: ImageEl = {
      id: uid(),
      type: "image",
      meta: { author: "task", createdAt: Date.now() },
      src,
      naturalW,
      naturalH,
      box: { x: 40, y, w, h },
    };
    get().checkpoint();
    set({ notebook: mapPage(nb, pageIndex, (els) => [img, ...els]), selectedId: null, activePage: pageIndex });
  },

  updateBox(id, box) {
    const nb = get().notebook;
    if (!nb) return;
    set({
      notebook: mapAllElements(nb, (e) => (e.id === id && e.type === "image" ? { ...e, box } : e)),
    });
  },

  removeElement(id) {
    const nb = get().notebook;
    if (!nb) return;
    get().checkpoint();
    set({ notebook: mapAllElements(nb, (e) => (e.id === id ? null : e)), selectedId: null });
  },

  toggleHint(id) {
    const nb = get().notebook;
    if (!nb) return;
    set({
      notebook: mapAllElements(nb, (e) => (e.id === id && e.type === "hint" ? { ...e, dimmed: !e.dimmed } : e)),
    });
  },

  toggleDimAll: () => set((s) => ({ hintsDimmed: !s.hintsDimmed })),

  setPendingImage: (pendingImage) => set({ pendingImage }),

  saveSettings(settings) {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    set({ settings, settingsOpen: false });
  },
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
  clearTutorStatus: () => set({ tutor: { kind: "idle" } }),

  async askTutor() {
    const { notebook, activePage, settings, tutor } = get();
    if (!notebook || tutor.kind === "thinking") return;
    if (!settings.apiKey) {
      set({ settingsOpen: true, tutor: { kind: "error", message: "Lägg in en API-nyckel först." } });
      return;
    }
    const pageIndex = Math.min(activePage, notebook.pages.length - 1);
    const page = notebook.pages[pageIndex];
    const askedAt = Date.now();
    set({ tutor: { kind: "thinking" } });
    // AI-delen (SDK + zod) laddas först när den behövs, så att appen startar snabbt.
    let tutorModule: typeof import("./tutor/client");
    try {
      tutorModule = await import("./tutor/client");
    } catch {
      set({ tutor: { kind: "error", message: "Kunde inte ladda handledaren. Är datorn uppkopplad?" } });
      return;
    }
    const { askTutor, describeError } = tutorModule;
    try {
      const { reply, scale } = await askTutor(page, {
        apiKey: settings.apiKey,
        model: settings.model,
        lastAskAt: notebook.lastAskAt,
      });
      const round = notebook.round + 1;
      // Hämta färskt läge: eleven kan ha fortsatt skriva medan handledaren tänkte.
      const nb = get().notebook;
      if (!nb || nb.id !== notebook.id) return;
      const freshPage = nb.pages[pageIndex];
      const hints = layoutNotes(reply.notes, freshPage, scale, round, measureHintText, uid);
      // Äldre tips dämpas när nya kommer.
      const dimmedOld = mapAllElements(nb, (e) => (e.type === "hint" ? { ...e, dimmed: true } : e));
      const next = mapPage(dimmedOld, pageIndex, (els) => [...els, ...hints]);
      set({
        notebook: { ...next, round, lastAskAt: askedAt },
        tutor: hints.length ? { kind: "idle" } : { kind: "error", message: "Handledaren hade inget att skriva den här gången." },
        hintsDimmed: false,
      });
    } catch (e) {
      console.error(e);
      set({ tutor: { kind: "error", message: describeError(e) } });
    }
  },
}));

export const hintsOf = (page: Page): HintEl[] => page.elements.filter((e): e is HintEl => e.type === "hint");

// --- Automatisk sparning till IndexedDB (fördröjd så att varje penndrag inte skriver till disk) ---
let saveTimer: ReturnType<typeof setTimeout> | undefined;
useStore.subscribe((s, prev) => {
  if (!s.notebook || s.notebook === prev.notebook) return;
  clearTimeout(saveTimer);
  const nb = s.notebook;
  saveTimer = setTimeout(async () => {
    await idbSet(nbKey(nb.id), nb);
    const entry = { id: nb.id, title: nb.title, updatedAt: nb.updatedAt };
    const index = useStore.getState().index;
    const next = index.some((e) => e.id === nb.id) ? index.map((e) => (e.id === nb.id ? entry : e)) : [...index, entry];
    await idbSet(INDEX_KEY, next);
    useStore.setState({ index: next });
  }, 400);
});

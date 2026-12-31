import { defaultPens, isHex, isTeal, PEN_SIZES, type Pens, type PenSetup } from "./penColors";
import { create } from "zustand";
import { boundsOf, boxesOverlap, clusterBoxes, strokeHit, unionBox } from "./geometry";
import { measureHintText } from "./measure";
import { fileName } from "./google/fileName";
import { blockLabel, entryOf, linkFor, rememberSubject, titleOf } from "./subjects";
import { composeText } from "./handwriting/compose";
import { bubbleBox, clampHint } from "./hints/bubble";
import { followTargets } from "./hints/link";
import { boundsOfIds, moveToPage, putBack, shiftOnPage, snapInside } from "./carry";
import { scaleArea, scaleEl } from "./resize";
import { asShape, moveStroke } from "./shapes";
import { placeHint } from "./hints/placement";
import { studentRegions } from "./tutor/context";
import { areaAround, areaOf, boxArea, boxOf, textSpot, placeCopy, frameOf, strokesIn, tidyArea, without } from "./selection";
import { activePhrases, describe, retold, sentences } from "./explain/narration";
import type { DescribeOptions } from "./explain/describePrompt";
import { usePlayer } from "./explain/player";
import { addToStep, insertAfter, pausedAt, currentStep, hideSteps, resolve, schedule, showHidden } from "./explain/order";
import { layoutNotes } from "./tutor/layout";
import { chooseSound, readingPace, speakInClick } from "./explain/speaker";
import type { NewSound } from "./explain/newSound";
import { dropSounds } from "./explain/saved";
import { preferVoice } from "./speech";
import { hush, prepareVoice, say } from "./voice";
import type { Effort } from "./tutor/prompt";
import * as folder from "./folder";
import { ARTEFACT, CLOUD } from "./platform";
import { UnreadableError } from "./lib/ports/storage";
import { storage } from "./lib/storage";
import { isInView, visiblePart } from "./zoom";
import { packNotebook, unpackNotebook, type SoundFile } from "./explain/soundFile";
import type { Ruler } from "./ruler";
import {
  type Phrase,
  type Area,
  PAGE_H,
  PAGE_W,
  type Box,
  type El,
  type HintEl,
  type ImageEl,
  type Lasso,
  type Notebook,
  type NotebookIndexEntry,
  type Page,
  type Pt,
  type Shape,
  type StrokeEl,
  type Explain,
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

/** Listan med blockets ämne och rubrik ifyllda. Ordningen och tiden ändras inte. */
const withEntry = (index: NotebookIndexEntry[], id: string, nb: Notebook) =>
  index.map((e) => (e.id === id ? { ...entryOf(nb), id, updatedAt: e.updatedAt } : e));

/**
 * Blocket och filnamnet när det sparas eller skrivs ut. Ämne och rubrik ändras
 * bara om eleven har ändrat dem i rutan.
 */
function savedAs(nb: Notebook, subject: string, name: string) {
  const drive = linkFor(nb, subject, name);
  const title = fileName(drive.subject, drive.date, drive.name);
  const now = blockLabel(nb);
  const changed = drive.subject !== now.subject || drive.name !== now.name.trim();
  return { title, changed, notebook: changed ? { ...nb, title, drive } : nb };
}

const SETTINGS_KEY = "themat.settings";
/** Artefakten använder Claude-kontot, och webbtjänsten serverns nyckel. */
const NEEDS_KEY = !ARTEFACT && !CLOUD;
/** Det som ringats in med lassot. ids kan vara tom (inringning runt något som inte är elevens drag). */
export interface Selection {
  pageIndex: number;
  ids: string[];
  /** Ett område för varje inringning. */
  areas: Area[];
  /** Elementet som varje område hör till när man tryckt på det, annars null (en inringning). Lika lång som areas. */
  owners: (string | null)[];
  /** Ny för varje ny markering (inte när den flyttas eller byggs på). */
  seq: number;
  /** Bara en plats: man tryckte med lassot utan att ringa in något. */
  point?: [number, number];
  /** Verktyget som kommer tillbaka när markeringen släpps. */
  back?: Tool;
}

/** Det valda medan det dras. Allt räknas från läget när man började, så att inget glider iväg. */
export interface Carry {
  notebookId: string;
  /** Sidan det dras från. */
  pageIndex: number;
  ids: string[];
  areas: Area[];
  before: Page[];
  future: Page[][];
  dx: number;
  dy: number;
  /** Sidan det hamnar på om man släpper nu. Lika med antalet sidor: en ny sida sist. */
  to: number;
}

/** Det som ligger på urklipp, när man kopierar. Bara så att en äldre bild där inte klistras in i stället. */
const CLIP_MARK = "Kopierat i Themat";

function markSystemClipboard() {
  // Händelsen copy går att skriva i även där sidan inte får lov att skriva till urklippet, som i artefakten.
  let marked = false;
  const mark = (e: ClipboardEvent) => {
    e.clipboardData?.setData("text/plain", CLIP_MARK);
    e.preventDefault();
    marked = true;
  };
  document.addEventListener("copy", mark);
  try {
    document.execCommand("copy");
  } catch {
    /* då prövas det andra sättet */
  }
  document.removeEventListener("copy", mark);
  // Går inget av dem klistras det kopierade ändå in, om inte en äldre bild ligger i enhetens urklipp.
  if (!marked) void navigator.clipboard?.writeText(CLIP_MARK).catch(() => {});
}

type Copyable = StrokeEl | ImageEl;

/** Det valda som går att kopiera. Handledarens tips hör till det de beskriver och kopieras inte. */
function copyable(page: Page, ids: string[]): Copyable[] {
  const picked = new Set(ids);
  return page.elements.filter((e): e is Copyable => picked.has(e.id) && e.type !== "hint");
}

/**
 * Lägg kopior av from på sidan, (dx, dy) från originalen. Står explanogrammet
 * öppet på sidan hamnar de där man pausade. Ger blocket, kopiornas id och vad
 * som ska göras när blocket är sparat i tillståndet.
 */
function addCopies(notebook: Notebook, pageIndex: number, from: Copyable[], dx: number, dy: number) {
  const page = notebook.pages[pageIndex];
  let t0 = Date.now();
  const newId = new Map(from.map((e) => [e.id, uid()]));
  const copies = from.map((e): Copyable => {
    const id = newId.get(e.id)!;
    if (e.type === "image") return { ...e, id, meta: { ...e.meta, createdAt: t0 }, box: { ...e.box, x: e.box.x + dx, y: e.box.y + dy } };
    const el: StrokeEl = {
      ...moveStroke(e, dx, dy),
      id,
      meta: { ...e.meta, createdAt: t0 },
      t0,
    };
    t0 += (e.times?.at(-1) ?? 200) + 100;
    return el;
  });
  const next = mapPage(notebook, pageIndex, (els) => [...els, ...copies]);
  const strokes = copies.flatMap((e) => (e.type === "stroke" ? [e.id] : []));
  const player = usePlayer.getState();
  const inPlayer = player.page === pageIndex && strokes.length > 0;
  if (inPlayer) {
    next.pages[pageIndex].explain = player.parts
      ? addToStep(page, currentStep(player, resolve(page)), ...strokes)
      : insertAfter(page, pausedAt(player.tl, player.t).after, ...strokes);
  }
  const land = () => {
    if (inPlayer && !player.parts) usePlayer.setState({ land: { id: strokes[strokes.length - 1] } });
  };
  return { next, newId, ids: copies.map((e) => e.id), land };
}

/** Sidan det dras från, om blocket och sidan finns kvar. */
const carried = (nb: Notebook | null, c: Carry): Page | undefined => (nb?.id === c.notebookId ? nb.pages[c.pageIndex] : undefined);

const shiftAreas = (areas: Area[], dx: number, dy: number): Area[] => areas.map((a) => a.map(([x, y]) => [x + dx, y + dy]));

let selectionSeq = 0;

function makeSelection(pageIndex: number, all: string[], areas: Area[], owners: (string | null)[], seq = ++selectionSeq): Selection {
  return { pageIndex, ids: [...new Set(all)], areas, owners, seq };
}

/** Störst tillåtna zoom (400 %). */
export const ZOOM_MAX = 4;

export interface Settings {
  apiKey: string;
  /** Hur länge handledaren tänker: snabb (low), mellan (medium) eller noggrann (high). */
  effort: Effort;
  /** OAuth-klient-ID från Google Cloud, för att spara i Google Drive. Inte hemligt. */
  googleClientId: string;
  /** Läs upp nya handledartips direkt. Högtalarknappen i bubblan fungerar alltid. */
  readAloud: boolean;
  /** Rösten som läser upp, "" = automatiskt. */
  voice: string;
}

function loadSettings(): Settings {
  try {
    const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}");
    const effort: Effort = ["low", "medium", "high"].includes(s.effort) ? s.effort : "low";
    return { apiKey: s.apiKey ?? "", effort, googleClientId: s.googleClientId ?? "", readAloud: s.readAloud === true, voice: typeof s.voice === "string" ? s.voice : "" };
  } catch {
    return { apiKey: "", effort: "low", googleClientId: "", readAloud: false, voice: "" };
  }
}

const initialSettings = loadSettings();

const PENS_KEY = "themat.pens";

function loadPens(): Pens {
  const d = defaultPens();
  try {
    const saved = JSON.parse(localStorage.getItem(PENS_KEY) ?? "{}") as Partial<Pens>;
    return {
      pens: d.pens.map((p, i) => {
        const q = saved.pens?.[i];
        return {
          color: q && isHex(q.color) && !isTeal(q.color) ? q.color : p.color,
          size: PEN_SIZES.some((s) => s.size === q?.size) ? q!.size : p.size,
        };
      }),
      custom: d.custom.map((_, i) => {
        const c = saved.custom?.[i];
        return isHex(c) && !isTeal(c) ? c : null;
      }),
    };
  } catch {
    return d;
  }
}

function savePens(pens: Pens) {
  try {
    localStorage.setItem(PENS_KEY, JSON.stringify(pens));
  } catch {
    /* utan localStorage gäller valet tills sidan laddas om */
  }
}

const initialPens = loadPens();
preferVoice(initialSettings.voice);

export type TutorStatus = { kind: "idle" } | { kind: "thinking"; doing?: "write" | "describe" } | { kind: "error"; message: string };

/** Kort meddelande högst upp (sparat, tips, fel). */
export type Notice = {
  kind: "info" | "error" | "busy";
  message: string;
  link?: { href: string; label: string };
  action?: { label: string; run: () => void };
} | null;

/** Mappen som blocken synkas till. ok=false: Chrome behöver fråga om lov igen. */
export type FolderState = { name: string; ok: boolean } | null;

export interface PendingImage {
  src: string;
  pageIndex: number;
}

interface State {
  ready: boolean;
  index: NotebookIndexEntry[];
  notebook: Notebook | null;
  history: Page[][];
  /** Det som ångrats, för Gör om. Töms så fort något nytt görs. */
  future: Page[][];
  /** Det som ringats in med lassot: markerade element och själva inringningen. */
  selection: Selection | null;
  /** Det valda dras just nu. Blocket sparas först när det har släppts. */
  carry: Carry | null;
  /** Det som klippts ut eller kopierats. Finns kvar när man byter block, men inte när sidan laddas om. */
  clipboard: Copyable[] | null;
  /** Platsen man tryckte på med lassot, där knappen Klistra in visas. */
  pasteAt: { pageIndex: number; x: number; y: number } | null;
  /** Snabbmenyn (cirkelmeny) vid långt tryck eller högerklick, i skärmkoordinater. */
  /** holdBy: fingret som håller knappen Snabbmeny. Menyn stängs när det släpps. */
  pie: { x: number; y: number; holdBy?: number } | null;
  /** Linjalen, om den ligger framme. */
  ruler: Ruler | null;

  tool: Tool;
  /** Verktyget som gäller igen när man är klar med lassot. */
  prevTool: Tool;
  /** Inringningen som handledaren tittar på just nu (visas medan den tänker). */
  lasso: Lasso | null;
  penColor: string;
  penSize: number;
  /** De tre pennorna och de egna färgerna. penColor och penSize är den valda pennans. */
  pens: Pens;
  penIndex: number;
  /** Zoomnivå för sidorna: 1 = anpassad efter bredden. Sparas inte. */
  zoom: number;
  /** Har en riktig penna använts? Då ignoreras fingrar/handflata vid ritning. */
  penSeen: boolean;
  hintsDimmed: boolean;
  selectedId: string | null;
  activePage: number;
  tutor: TutorStatus;
  notice: Notice;
  saveOpen: boolean;
  /** Rutan Ämne och rubrik: för ett nytt block, eller för det som är öppet. */
  subjectOpen: "new" | "edit" | null;
  driveOpen: boolean;
  settings: Settings;
  settingsOpen: boolean;
  helpOpen: boolean;
  /** Handledaren tar fram ett förslag på ordning. */
  explainBusy: boolean;
  pendingImage: PendingImage | null;
  cameraOpen: boolean;
  folder: FolderState;

  init(): Promise<void>;
  openNotebook(id: string): Promise<void>;
  createNotebook(subject?: string, name?: string): void;
  /** Ämne och rubrik på blocket som är öppet. */
  labelNotebook(subject: string, name: string): void;
  deleteNotebook(): Promise<void>;
  /** Ett nytt ljud har godkänts i en annan flik. */
  useNewSound(m: NewSound): void;
  /** Hämta nya och borttagna ljud från lagringen, när appen har legat vilande och inte kunnat höra om dem. */
  readNewSounds(): Promise<void>;

  setTool(t: Tool): void;
  /** Snabbmenyns genväg: penna i en viss färg. */
  /** Ta pennan på plats 0–2. */
  setPen(index: number): void;
  /** Byter bara färg; verktyget är kvar. */
  editPen(index: number, change: Partial<PenSetup>): void;
  setCustomColor(slot: number, color: string): void;
  resetPens(): void;
  setZoom(z: number): void;
  setPenSeen(): void;
  setActivePage(i: number): void;
  select(id: string | null): void;
  addPage(): void;
  /** Tar bort en sida (går att ångra). Den sista sidan töms i stället. */
  deletePage(i: number): void;

  /** Spara nuvarande läge i ångra-historiken. Anropas i början av en gest. */
  checkpoint(): void;
  undo(): void;
  redo(): void;

  /** Släpp markeringen och gå tillbaka till verktyget före lassot (oftast pennan). */
  doneWithLasso(): void;
  /** Markera skriften i en inringning. Läggs till det som redan är markerat på sidan. */
  selectInLasso(pageIndex: number, area: Area): void;
  /** Markera ett streck, en förklaringsruta eller en bild med ett tryck. Läggs till det som redan är markerat på sidan. Ett valt streck tas bort. */
  selectObject(pageIndex: number, el: El): void;
  /** Markera just de här elementen. one: en enda ruta runt allt. */
  selectIds(pageIndex: number, ids: string[], one?: boolean): void;
  /** Markera allt på sidan. */
  selectAll(): void;
  /** Börja dra det valda. Hela draget blir ett steg i Ångra. */
  beginCarry(): void;
  /** Det valda har dragits (dx, dy) sedan början, och är på väg till sidan to. */
  carryTo(dx: number, dy: number, to: number): void;
  /** Släpp det valda på sidan det är på väg till. origin: den sidans övre vänstra hörn, i koordinaterna på sidan det kom från. */
  dropCarry(origin: [number, number]): void;
  /** Ångra draget medan det pågår. */
  cancelCarry(): void;
  deleteSelection(): void;
  /** Kopiera den valda skriften och de valda bilderna. Kopian läggs bredvid och är markerad. */
  duplicateSelection(): void;
  copySelection(): void;
  /** Kopiera det valda och ta bort det. */
  cutSelection(): void;
  /**
   * Klistra in och välj det. at: platsen för knappen man tryckte på. Annars den
   * tryckta platsen om den syns, annars där originalet låg om det syns, annars
   * mitt i det som syns av sidan.
   */
  paste(at?: State["pasteAt"]): void;
  /** Ett tryck med lassot på en tom plats: släpp markeringen, och visa Klistra in vid (x, y) om det finns något att klistra in. */
  offerPaste(pageIndex: number, x: number, y: number): void;
  /** Välj en plats på sidan, för att infoga text eller fråga där. */
  selectPoint(pageIndex: number, x: number, y: number): void;
  clearSelection(): void;
  openPie(x: number, y: number, holdBy?: number): void;
  /** Lägg fram linjalen på sidan (mitt i det som syns), eller ta bort den. */
  toggleRuler(pageIndex: number, cy: number): void;
  moveRuler(r: Partial<Ruler>): void;
  closePie(): void;
  /** Menyn står kvar fast fingret släpps (ett kort tryck på knappen). */
  releasePieHold(): void;

  /** Lägger till ett drag och returnerar dess id. */
  /** time: när draget började (ms sedan 1970) och tiden för varje punkt i ms sedan dess. */
  addStroke(pageIndex: number, points: Pt[], pressure: boolean, time?: { t0: number; times?: number[] }): string | null;
  /** Byt strecket som just ritades mot en rättad figur. ms: hur länge det ritades, utan tiden då pennan hölls still. Ångra ger tillbaka det handritade. */
  straighten(pageIndex: number, id: string, shape: Shape, ms: number): void;
  /** Ändra en figur (när man drar i ett handtag). */
  setShape(pageIndex: number, id: string, shape: Shape): void;
  /** Ta bort ett drag som just lades till, utan spår i ångra-historiken (t.ex. pricken från ett långt tryck). */
  discardStroke(id: string): void;
  eraseAt(pageIndex: number, x: number, y: number, r: number): void;
  addImage(pageIndex: number, src: string, w: number, h: number): void;
  updateBox(id: string, box: Box): void;
  /** Skala elementen, så som de var när man började dra (orig, areas), från rutan from till to. */
  resizeElements(pageIndex: number, orig: El[], areas: Area[] | null, from: Box, to: Box): void;
  removeElement(id: string): void;
  toggleHint(id: string): void;
  /** Flytta en pratbubbla. Det den beskriver ligger kvar. */
  moveHint(id: string, x: number, y: number): void;
  toggleDimAll(): void;

  setPendingImage(p: PendingImage | null): void;
  setCameraOpen(open: boolean): void;
  saveSettings(s: Settings): void;
  setSettingsOpen(open: boolean): void;
  setHelpOpen(open: boolean): void;
  openExplain(pageIndex?: number): void;
  /** Öppna explanogrammet pausat, för att ändra det. */
  editExplain(): void;
  closeExplain(): void;
  /** Spara explanogrammets ordning för en sida (går att ångra). */
  /** undefined: tillbaka till skrivordningen. */
  setExplain(pageIndex: number, explain: Explain | undefined): void;
  /** Ta bort steg ur uppspelningen. Skriften finns kvar på sidan. */
  hideSteps(pageIndex: number, indexes: number[]): void;
  showHidden(pageIndex: number): void;
  /** Be handledaren föreslå en logisk ordning, ev. med elevens kommentar. */
  suggestExplain(pageIndex: number, comment?: string): Promise<void>;
  clearTutorStatus(): void;
  setNotice(n: Notice): void;
  setSaveOpen(open: boolean): void;
  setSubjectOpen(open: State["subjectOpen"]): void;
  setDriveOpen(open: boolean): void;
  /** Sparar i Google Drive som Google-dokument + JSON för att kunna öppnas igen. */
  saveToDrive(subject: string, name: string): Promise<void>;
  /** Öppnar utskriftsdialogen med filnamnet som förslag (t.ex. Spara på Google Drive som PDF). */
  printAs(subject: string, name: string): void;
  saveFile(subject: string, name: string): Promise<void>;
  importNotebook(json: string, source?: string): Promise<void>;
  /** Utan argument: hela sidan. Med lasso: bara det inringade. */
  askTutor(lasso?: Lasso, question?: string): Promise<void>;
  /** Skriv ny text på sidan i elevens handstil. Gäller det markerade. */
  writeOnPage(lasso: Lasso, instruction: string): Promise<void>;
  /** Skriv en beskrivning av det markerade till explanogrammet. */
  describeSelection(lasso: Lasso): Promise<void>;
  /** Spara en egen beskrivning av det inringade, ord för ord. */
  addDescription(lasso: Lasso, text: string): void;
  /** Be AI:n om en beskrivning av det markerade. null: det gick inte, och felet visas. */
  askDescription(lasso: Lasso, opts?: DescribeOptions): Promise<Phrase[] | null>;

  /** Välj en mapp där varje block sparas som en mapp och varje sida som en fil. */
  connectFolder(): Promise<void>;
  /** Be om lov igen (efter omstart), kräver ett klick. */
  reconnectFolder(): Promise<void>;
  disconnectFolder(): Promise<void>;
  /** Läs in nya/ändrade block från mappen och skriv lokala block dit. */
  syncFolder(): Promise<void>;
}

/** Infogad text markeras med lassot. När markeringen släpps är verktyget man hade tillbaka. */
const toolBack = (s: Pick<State, "selection" | "tool">): { tool?: Tool } =>
  s.selection?.back && s.tool === "lassoSelect" ? { tool: s.selection.back } : {};

/** Byt ut sidorna i aktuellt block (oföränderligt). */
function withPages(nb: Notebook, pages: Page[]): Notebook {
  return { ...nb, pages, updatedAt: Date.now() };
}

/**
 * Ta bort element från en sida. Elevens drag sparas i page.erased med en
 * tidpunkt, så att man senare kan spela upp hur sidan växte fram.
 */
function erasePage(nb: Notebook, i: number, gone: (e: El) => boolean): Notebook {
  const at = Date.now();
  return withPages(
    nb,
    nb.pages.map((p, j) => {
      if (j !== i) return p;
      const removed = p.elements.filter(gone);
      const strokes = removed.filter((e): e is StrokeEl => e.type === "stroke").map((e) => ({ ...e, erasedAt: at }));
      return {
        ...p,
        elements: p.elements.filter((e) => !gone(e)),
        ...(strokes.length ? { erased: [...(p.erased ?? []), ...strokes] } : {}),
      };
    }),
  );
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
  future: [],
  selection: null,
  carry: null,
  clipboard: null,
  pasteAt: null,
  pie: null,
  ruler: null,
  tool: "pen",
  prevTool: "pen",
  lasso: null,
  penColor: initialPens.pens[0].color,
  penSize: initialPens.pens[0].size,
  pens: initialPens,
  penIndex: 0,
  zoom: 1,
  penSeen: false,
  hintsDimmed: false,
  selectedId: null,
  activePage: 0,
  tutor: { kind: "idle" },
  settings: initialSettings,
  settingsOpen: false,
  helpOpen: false,
  explainBusy: false,
  notice: null,
  saveOpen: false,
  subjectOpen: null,
  driveOpen: false,
  pendingImage: null,
  cameraOpen: false,
  folder: null,

  async init() {
    // Mappen först, så att block som ändrats i mappen (t.ex. på en annan dator) läses in.
    if (!CLOUD && folder.folderSupported()) {
      try {
        const h = await folder.savedFolder();
        if (h) {
          const ok = await folder.hasPermission(h, false);
          folderHandle = ok ? h : null;
          pendingHandle = ok ? null : h;
          set({ folder: { name: h.name, ok } });
          if (ok) await get().syncFolder();
          else
            set({
              notice: {
                kind: "info",
                message: `Blocken synkas till mappen ${h.name}.`,
                action: { label: "Koppla mappen igen", run: () => void get().reconnectFolder() },
              },
            });
        }
      } catch (e) {
        console.error(e);
      }
    }
    const server = CLOUD ? await serverAnswers() : null;
    let index = server?.index ?? (await storage.list()) ?? [];
    if (index.length === 0) {
      const nb = newNotebook("Mitt block");
      set({ index: [entryOf(nb)], notebook: nb, ready: true });
      return;
    }
    // En lista som sparades före ämnena saknar dem. Här på enheten går blocken att läsa.
    if (!ARTEFACT && !server) {
      index = await Promise.all(
        index.map(async (e) => {
          if (e.subject !== undefined) return e;
          const nb = await storage.load(e.id).catch(() => undefined);
          return nb ? { ...entryOf(nb), id: e.id, updatedAt: e.updatedAt } : e;
        }),
      );
    }
    const latest = [...index].sort((a, b) => b.updatedAt - a.updatedAt)[0];
    set({ index });
    if (server) set({ notebook: server.notebook, index: server.notebook ? withEntry(index, server.notebook.id, server.notebook) : index });
    else await get().openNotebook(latest.id);
    // Gick blocket inte att läsa (t.ex. Drive svarar inte): börja med ett nytt.
    if (!get().notebook) get().createNotebook();
    set({ ready: true });
  },

  async openNotebook(id) {
    let nb: Notebook | undefined;
    try {
      nb = await storage.load(id);
    } catch (e) {
      // Vid start får felet gå vidare. Senare ligger det öppna blocket kvar.
      if (!get().ready) throw e;
      set({ notice: { kind: "error", message: "Blocket gick inte att öppna. Försök igen." } });
      return;
    }
    if (!nb) return;
    usePlayer.getState().close();
    set({
      notebook: nb,
      // Har listan bara namnet (artefakten, servern) vet vi ämne och rubrik först nu.
      index: withEntry(get().index, id, nb),
      history: [],
      future: [],
      carry: null,
      selection: null,
      ...toolBack(get()),
      selectedId: null,
      activePage: 0,
      ruler: null,
      tutor: { kind: "idle" },
    });
  },

  createNotebook(subject = "", name = "") {
    usePlayer.getState().close();
    const date = new Date().toLocaleDateString("sv-SE", { day: "numeric", month: "short" });
    let nb = newNotebook(`Block ${date}`);
    const drive = linkFor(nb, subject, name);
    if (drive.subject || drive.name) nb = { ...nb, title: titleOf(drive), drive };
    rememberSubject(drive.subject);
    set((s) => ({
      notebook: nb,
      index: [...s.index, entryOf(nb)],
      history: [],
      future: [],
      carry: null,
      selection: null,
      ...toolBack(get()),
      selectedId: null,
      activePage: 0,
      ruler: null,
    }));
  },

  labelNotebook(subject, name) {
    const nb = get().notebook;
    if (!nb) return;
    const drive = linkFor(nb, subject, name);
    // Inget att ändra. Ett gammalt eget namn går däremot att ta bort.
    if (!nb.drive && !drive.subject && !drive.name && !blockLabel(nb).name) return;
    rememberSubject(drive.subject);
    const notebook = { ...nb, title: titleOf(drive), drive, updatedAt: Date.now() };
    set((s) => ({ notebook, index: s.index.map((e) => (e.id === nb.id ? entryOf(notebook) : e)) }));
  },

  async deleteNotebook() {
    const nb = get().notebook;
    if (!nb) return;
    clearTimeout(saveTimer);
    deleting.add(nb.id);
    try {
      await storage.remove(nb.id);
    } catch (e) {
      deleting.delete(nb.id);
      // Det som ritades under tiden är inte sparat än.
      const cur = get().notebook;
      if (cur?.id === nb.id && cur !== nb) set({ notebook: { ...cur } });
      set({ notice: { kind: "error", message: `Blocket kunde inte raderas: ${e instanceof Error ? e.message : String(e)}` } });
      return;
    }
    // Blocket är raderat. Krånglar mappen eller listan ska det ändå försvinna ur appen.
    if (folderHandle) {
      const h = folderHandle;
      await queueFolder(() => folder.removeBlock(h, nb.id)).catch((e) => {
        folderFailed(e);
        set({ notice: { kind: "error", message: `${nb.title} är raderat här, men mappen ${h.name} gick inte att nå. Ta bort blocket i mappen också, annars kommer det tillbaka.` } });
      });
    }
    const left = get().index.filter((e) => e.id !== nb.id);
    await storage.saveList(left).catch((e) => {
      console.error(e);
      set({ notice: { kind: "error", message: "Blocket är raderat, men listan över blocken kunde inte sparas." } });
    });
    // Det som ritades medan raderingen pågick ska inte skapa blocket igen.
    clearTimeout(saveTimer);
    set({ index: left, notebook: null });
    deleting.delete(nb.id);
    void dropSounds(nb);
    const { index } = get();
    if (index.length) await get().openNotebook(index[0].id);
    if (!get().notebook) get().createNotebook();
    if (ARTEFACT) {
      set({
        notice: {
          kind: "info",
          message: `Blocket ${nb.title} ligger i papperskorgen i Google Drive i 30 dagar.`,
          link: { href: "https://drive.google.com/drive/trash", label: "Öppna papperskorgen" },
        },
      });
    }
  },

  useNewSound({ blockId, pageId, audio }) {
    const swap = (pages: Page[]) => pages.map((p) => (p.id === pageId && p.explain ? { ...p, explain: { ...p.explain, audio } } : p));
    const { notebook: nb, history, future } = get();
    if (nb?.id !== blockId) return;
    // Även i historiken: Ångra ska inte ta tillbaka ett ljud som är borttaget.
    set({ notebook: { ...nb, pages: swap(nb.pages), updatedAt: Date.now() }, history: history.map(swap), future: future.map(swap) });
  },

  async readNewSounds() {
    const id = get().notebook?.id;
    if (!id || CLOUD || ARTEFACT) return;
    const saved = await storage.load(id).catch(() => undefined);
    for (const p of saved?.pages ?? []) {
      const audio = p.explain?.audio;
      const mine = get().notebook?.pages.find((x) => x.id === p.id)?.explain;
      if (p.explain && mine && mine.audio !== audio) get().useNewSound({ blockId: id, pageId: p.id, audio });
    }
  },

  setTool: (tool) => {
    usePlayer.getState().edit();
    set((s) => ({
      tool,
      selectedId: null,
      selection: null,
      // Kom ihåg verktyget före lassot, så att det kommer tillbaka efteråt.
      prevTool: tool === "lassoSelect" && s.tool !== "lassoSelect" ? s.tool : s.prevTool,
    }));
  },
  setPen: (penIndex) => {
    usePlayer.getState().edit();
    const { color, size } = get().pens.pens[penIndex];
    set({ penIndex, penColor: color, penSize: size, tool: "pen", selectedId: null, selection: null });
  },
  editPen: (index, change) => {
    const { pens, penIndex } = get();
    const next = { ...pens, pens: pens.pens.map((p, i) => (i === index ? { ...p, ...change } : p)) };
    savePens(next);
    set({ pens: next, ...(index === penIndex && { penColor: next.pens[index].color, penSize: next.pens[index].size }) });
  },
  setCustomColor: (slot, color) => {
    const { pens } = get();
    const next = { ...pens, custom: pens.custom.map((c, i) => (i === slot ? color : c)) };
    savePens(next);
    set({ pens: next });
  },
  resetPens: () => {
    const next = defaultPens();
    savePens(next);
    const { color, size } = next.pens[get().penIndex];
    set({ pens: next, penColor: color, penSize: size });
  },
  setZoom: (z) => {
    const zoom = Math.round(Math.min(ZOOM_MAX, Math.max(1, z)) * 100) / 100;
    if (zoom !== get().zoom) set({ zoom });
  },
  setPenSeen: () => {
    if (!get().penSeen) set({ penSeen: true });
  },
  setActivePage: (activePage) => {
    if (get().activePage !== activePage) set({ activePage });
  },
  select: (selectedId) => set({ selectedId }),

  deletePage(i) {
    get().cancelCarry();
    const nb = get().notebook;
    if (!nb || !nb.pages[i]) return;
    if (usePlayer.getState().page !== null) usePlayer.getState().close();
    get().checkpoint();
    const pages = nb.pages.length === 1 ? [newPage()] : nb.pages.filter((_, j) => j !== i);
    const r = get().ruler;
    set({
      notebook: withPages(nb, pages),
      selectedId: null,
      activePage: Math.min(get().activePage, pages.length - 1),
      ruler: r && (r.pageIndex === i || r.pageIndex >= pages.length) ? null : r && r.pageIndex > i ? { ...r, pageIndex: r.pageIndex - 1 } : r,
    });
  },

  addPage() {
    const nb = get().notebook;
    if (!nb) return;
    get().checkpoint();
    set({ notebook: withPages(nb, [...nb.pages, newPage()]), activePage: nb.pages.length });
  },

  checkpoint() {
    const nb = get().notebook;
    if (!nb) return;
    set((s) => ({ history: [...s.history.slice(-49), nb.pages], future: [] }));
  },

  undo() {
    // Mitt i ett drag är det draget som ångras.
    if (get().carry) return get().cancelCarry();
    const { history, future, notebook } = get();
    if (!notebook || history.length === 0) return;
    const pages = history[history.length - 1];
    set({
      notebook: withPages(notebook, pages),
      history: history.slice(0, -1),
      future: [...future, notebook.pages],
      selectedId: null,
      selection: null,
      ...toolBack(get()),
      activePage: Math.min(get().activePage, pages.length - 1),
    });
  },

  redo() {
    get().cancelCarry();
    const { history, future, notebook } = get();
    if (!notebook || future.length === 0) return;
    const pages = future[future.length - 1];
    set({
      notebook: withPages(notebook, pages),
      history: [...history.slice(-49), notebook.pages],
      future: future.slice(0, -1),
      selectedId: null,
      selection: null,
      ...toolBack(get()),
      activePage: Math.min(get().activePage, pages.length - 1),
    });
  },

  selectInLasso(pageIndex, area) {
    const page = get().notebook?.pages[pageIndex];
    if (!page) return;
    const old = get().selection;
    const add = old?.pageIndex === pageIndex && !old.point ? old : null;
    const ids = strokesIn(page.elements, area);
    // Den rättade formen används bara när den väljer precis samma skrift som den ritade.
    const tidy = tidyArea(area);
    const frame = strokesIn(page.elements, tidy).join() === ids.join() ? tidy : area;
    // Även en inringning utan drag (t.ex. runt en tryckt uppgift) går att fråga om och zooma till.
    set({
      selection: makeSelection(pageIndex, [...(add?.ids ?? []), ...ids], [...(add?.areas ?? []), frame], [...(add?.owners ?? []), null], add?.seq),
      activePage: pageIndex,
    });
  },

  selectObject(pageIndex, el) {
    const old = get().selection;
    const add = old?.pageIndex === pageIndex && !old.point ? old : null;
    if (add?.ids.includes(el.id)) {
      const page = get().notebook?.pages[pageIndex];
      // Tryck igen på ett streck tar bort det, till exempel text som följde med i inringningen.
      if (el.type !== "stroke" || !page) return;
      const rest = without(page.elements, add, el);
      set({ selection: rest.ids.length ? { ...add, ...rest } : null });
      return;
    }
    set({
      selection: makeSelection(
        pageIndex,
        [...(add?.ids ?? []), el.id],
        [...(add?.areas ?? []), areaOf(el)],
        [...(add?.owners ?? []), el.id],
        add?.seq,
      ),
      activePage: pageIndex,
    });
  },

  selectIds(pageIndex, ids, one) {
    const page = get().notebook?.pages[pageIndex];
    if (!page) return;
    const set_ = new Set(ids);
    const boxes = page.elements.filter((e) => set_.has(e.id)).map((e) => ({ box: frameOf(e) }));
    if (!boxes.length) {
      set({ selection: null });
      return;
    }
    const areas = clusterBoxes(boxes, one ? Infinity : 18).map((c) => boxArea(c.box));
    set((s) => ({
      selection: makeSelection(pageIndex, ids, areas, areas.map(() => null), s.selection?.pageIndex === pageIndex ? s.selection.seq : undefined),
      tool: "lassoSelect",
      prevTool: s.tool === "lassoSelect" ? s.prevTool : s.tool,
      selectedId: null,
    }));
  },

  selectAll() {
    const { notebook, selection, activePage } = get();
    const i = selection?.pageIndex ?? activePage;
    usePlayer.getState().edit();
    get().selectIds(i, notebook?.pages[i]?.elements.map((e) => e.id) ?? [], true);
  },

  beginCarry() {
    const { notebook, selection, future } = get();
    if (!notebook || !selection?.ids.length || get().carry) return;
    get().checkpoint();
    const { pageIndex, ids, areas } = selection;
    set({ carry: { notebookId: notebook.id, pageIndex, ids, areas, before: notebook.pages, future, dx: 0, dy: 0, to: pageIndex } });
  },

  carryTo(dx, dy, to) {
    const { notebook, selection, carry } = get();
    const page = carry && carried(notebook, carry);
    if (!notebook || !page) return;
    const els = shiftOnPage(putBack(page.elements, carry.before[carry.pageIndex].elements), new Set(carry.ids), dx, dy);
    set({
      carry: { ...carry, dx, dy, to },
      notebook: mapPage(notebook, carry.pageIndex, () => els),
      selection: selection && { ...selection, areas: shiftAreas(carry.areas, dx, dy) },
    });
  },

  dropCarry([ox, oy]) {
    const { notebook, selection, carry } = get();
    const page = carry && carried(notebook, carry);
    if (!notebook || !page) {
      set({ carry: null });
      return;
    }
    const { pageIndex, to } = carry;
    const ids = new Set(carry.ids);
    const here = { ...page, elements: putBack(page.elements, carry.before[pageIndex].elements) };
    const box = boundsOfIds(here.elements, ids);
    const [dx, dy] = box ? snapInside(box, carry.dx - ox, carry.dy - oy) : [0, 0];
    let pages = notebook.pages;
    if (to === pageIndex) pages = pages.map((p, i) => (i === to ? { ...here, elements: shiftOnPage(here.elements, ids, dx, dy) } : p));
    else {
      const moved = moveToPage(here, pages[to] ?? newPage(), ids, dx, dy);
      pages = pages.map((p, i) => (i === pageIndex ? moved.from : i === to ? moved.to : p));
      if (to >= pages.length) pages = [...pages, moved.to];
    }
    set({
      carry: null,
      notebook: withPages(notebook, pages),
      activePage: to,
      selection: selection && { ...selection, pageIndex: to, areas: shiftAreas(carry.areas, dx, dy) },
    });
  },

  cancelCarry() {
    const { notebook, selection, carry, history } = get();
    if (!carry) return;
    const page = carried(notebook, carry);
    if (!notebook || !page) {
      set({ carry: null });
      return;
    }
    set({
      carry: null,
      notebook: mapPage(notebook, carry.pageIndex, (els) => putBack(els, carry.before[carry.pageIndex].elements)),
      selection: selection && { ...selection, areas: carry.areas },
      // Inget hände, så det blir inget steg i Ångra.
      ...(history.at(-1) === carry.before ? { history: history.slice(0, -1), future: carry.future } : {}),
    });
  },

  deleteSelection() {
    const { notebook, selection } = get();
    if (!notebook || !selection) return;
    get().checkpoint();
    const ids = new Set(selection.ids);
    // Lassot är kvar, så att man kan radera flera saker i rad.
    set({ notebook: erasePage(notebook, selection.pageIndex, (e) => ids.has(e.id)), selection: null });
  },

  duplicateSelection() {
    const { notebook, selection } = get();
    const page = selection && notebook?.pages[selection.pageIndex];
    if (!page) return;
    const { pageIndex } = selection;
    const from = copyable(page, selection.ids);
    if (!from.length) return;
    const [dx, dy] = placeCopy(page.elements, from);
    get().checkpoint();
    const { next, newId, ids, land } = addCopies(notebook, pageIndex, from, dx, dy);
    const areas = selection.areas.flatMap((area, i) => {
      const owner = selection.owners[i];
      if (owner !== null && !newId.has(owner)) return [];
      return [{ area: area.map(([x, y]) => [x + dx, y + dy] as [number, number]), owner: owner && newId.get(owner)! }];
    });
    set({ notebook: next, selection: { ...selection, ids, areas: areas.map((a) => a.area), owners: areas.map((a) => a.owner) } });
    land();
  },

  copySelection() {
    const { notebook, selection } = get();
    const page = selection && notebook?.pages[selection.pageIndex];
    const from = page ? copyable(page, selection.ids) : [];
    if (!from.length) return;
    markSystemClipboard();
    set({ clipboard: from });
  },

  cutSelection() {
    const { notebook, selection } = get();
    const page = selection && notebook?.pages[selection.pageIndex];
    const from = page ? copyable(page, selection.ids) : [];
    if (!from.length) return;
    get().copySelection();
    get().checkpoint();
    const gone = new Set(from.map((e) => e.id));
    // Lassot är kvar, så att ett tryck på platsen dit det ska visar Klistra in.
    set({ notebook: erasePage(notebook!, selection!.pageIndex, (e) => gone.has(e.id)), selection: null });
  },

  paste(at) {
    get().cancelCarry();
    const { notebook, clipboard, activePage, tool } = get();
    // Har man scrollat bort från den tryckta platsen gäller det man ser nu.
    const tapped = get().pasteAt;
    const seenAt = tapped && visiblePart(tapped.pageIndex);
    const pasteAt =
      at ??
      (tapped && seenAt && tapped.x >= seenAt.x && tapped.x <= seenAt.x + seenAt.w && tapped.y >= seenAt.y && tapped.y <= seenAt.y + seenAt.h
        ? tapped
        : null);
    const pageIndex = pasteAt?.pageIndex ?? activePage;
    const page = notebook?.pages[pageIndex];
    if (!page || !clipboard) return;
    usePlayer.getState().edit();
    const box = clipboard.map(boxOf).reduce(unionBox);
    let to: [number, number];
    if (pasteAt) to = snapInside(box, pasteAt.x - box.x - box.w / 2, pasteAt.y - box.y - box.h / 2);
    else {
      const view = visiblePart(pageIndex);
      const seen = !view || (box.x < view.x + view.w && box.x + box.w > view.x && box.y < view.y + view.h && box.y + box.h > view.y);
      const taken = page.elements.some((e) => e.type !== "hint" && boxesOverlap(boxOf(e), box));
      to = view && !seen
        ? snapInside(box, view.x + view.w / 2 - box.x - box.w / 2, view.y + view.h / 2 - box.y - box.h / 2)
        : taken
          ? placeCopy(page.elements, clipboard)
          : [0, 0];
    }
    get().checkpoint();
    const { next, ids, land } = addCopies(notebook, pageIndex, clipboard, ...to);
    set({ notebook: next, pasteAt: null, selection: null, activePage: pageIndex });
    get().selectIds(pageIndex, ids, true);
    // Kom man från pennan är den tillbaka när markeringen släpps.
    if (tool !== "lassoSelect") set((s) => ({ selection: s.selection && { ...s.selection, back: tool } }));
    land();
  },

  offerPaste(pageIndex, x, y) {
    const { clipboard, tool } = get();
    if (!clipboard || tool !== "lassoSelect") return get().clearSelection();
    // Lassot är kvar, även om man kom från pennan: ett penndrag får aldrig börja på knappen.
    set({ selection: null, pasteAt: { pageIndex, x, y } });
  },

  selectPoint(pageIndex, x, y) {
    usePlayer.getState().edit();
    set({ selection: { ...makeSelection(pageIndex, [], [areaAround([x, y])], [null]), point: [x, y] }, activePage: pageIndex });
  },

  clearSelection: () => {
    if (get().selection) set((s) => ({ selection: null, ...toolBack(s) }));
  },
  doneWithLasso: () =>
    set((s) => ({ selection: null, tool: s.tool === "lassoSelect" ? s.prevTool : s.tool })),
  openPie: (x, y, holdBy) => set({ pie: { x, y, holdBy } }),
  releasePieHold: () => {
    const p = get().pie;
    if (p?.holdBy !== undefined) set({ pie: { x: p.x, y: p.y } });
  },

  toggleRuler(pageIndex, cy) {
    const r = get().ruler;
    if (r && r.pageIndex === pageIndex) set({ ruler: null });
    else set({ ruler: { pageIndex, cx: PAGE_W / 2, cy, angle: 0 } });
  },
  moveRuler(patch) {
    const r = get().ruler;
    if (r) set({ ruler: { ...r, ...patch } });
  },
  closePie: () => set({ pie: null }),

  // Motsvarar tldraws "beforeCreate"-krok: elevens drag kan bara skapas här,
  // och får alltid author "student".
  addStroke(pageIndex, points, pressure, time) {
    const { notebook, penColor, penSize } = get();
    if (!notebook || points.length === 0) return null;
    const stroke: StrokeEl = {
      id: uid(),
      type: "stroke",
      meta: { author: "student", createdAt: Date.now() },
      points,
      color: penColor,
      size: penSize,
      pressure,
      bbox: boundsOf(points, penSize),
      t0: time?.t0 ?? Date.now(),
    };
    if (time?.times?.length === points.length) stroke.times = time.times;
    get().checkpoint();
    const nb = mapPage(notebook, pageIndex, (els) => [...els, stroke]);
    // Med spelaren öppen hamnar det nya precis där man pausade, eller i delen man berättar om.
    const player = usePlayer.getState();
    if (player.page === pageIndex) {
      const old = notebook.pages[pageIndex];
      nb.pages[pageIndex].explain = player.parts
        ? addToStep(old, currentStep(player, resolve(old)), stroke.id)
        : insertAfter(old, pausedAt(player.tl, player.t).after, stroke.id);
    }
    set({ notebook: nb });
    if (player.page === pageIndex && !player.parts) usePlayer.setState({ land: { id: stroke.id } });
    return stroke.id;
  },

  straighten(pageIndex, id, shape, ms) {
    const { notebook } = get();
    if (!notebook) return;
    get().checkpoint();
    set({
      notebook: mapPage(notebook, pageIndex, (els) =>
        els.map((e) => (e.id === id && e.type === "stroke" ? asShape(e, shape, Math.max(200, Math.round(ms))) : e)),
      ),
    });
  },

  setShape(pageIndex, id, shape) {
    const { notebook, selection } = get();
    const old = notebook?.pages[pageIndex]?.elements.find((e) => e.id === id);
    if (!notebook || old?.type !== "stroke") return;
    const el = asShape(old, shape);
    set({
      notebook: mapPage(notebook, pageIndex, (els) => followTargets(els, els.map((e) => (e.id === id ? el : e)))),
      ...(selection?.ids.includes(id) ? { selection: { ...selection, areas: [areaOf(el)], owners: [id] } } : {}),
    });
  },

  discardStroke(id) {
    const { notebook, history } = get();
    if (!notebook) return;
    const i = notebook.pages.findIndex((p) => p.elements.at(-1)?.id === id);
    if (i < 0) return;
    // Draget var det senaste: ångra-steget det lade till tas bort också.
    set({
      notebook: mapPage(notebook, i, (els) => els.slice(0, -1)),
      history: history.slice(0, -1),
    });
  },

  // Suddet tar bort penndrag och handledarens tips, aldrig uppgifter.
  eraseAt(pageIndex, x, y, r) {
    const nb = get().notebook;
    if (!nb) return;
    const els = nb.pages[pageIndex]?.elements ?? [];
    const hit = (e: El) =>
      e.type === "stroke"
        ? strokeHit(e.points, x, y, r + e.size / 2)
        : // Handledarens anteckning: suddet över texten tar bort den (inte över markeringen runt elevens arbete).
          e.type === "hint" &&
          x >= e.box.x - r &&
          x <= e.box.x + e.box.w + r &&
          y >= e.box.y - r &&
          y <= e.box.y + e.box.h + r;
    if (!els.some(hit)) return;
    set({ notebook: erasePage(nb, pageIndex, hit) });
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
    // Markerad direkt, så att handtagen för storleken syns.
    usePlayer.getState().edit();
    get().selectIds(pageIndex, [img.id], true);
  },

  updateBox(id, box) {
    const nb = get().notebook;
    const i = nb?.pages.findIndex((p) => p.elements.some((e) => e.id === id)) ?? -1;
    if (!nb || i < 0) return;
    set({
      notebook: mapPage(nb, i, (els) =>
        followTargets(els, els.map((e) => (e.id === id && e.type === "image" ? { ...e, box } : e))),
      ),
    });
  },

  resizeElements(pageIndex, orig, areas, from, to) {
    const { notebook: nb, selection } = get();
    if (!nb) return;
    const scaled = new Map(orig.map((e) => [e.id, scaleEl(e, from, to)]));
    set({
      notebook: mapPage(nb, pageIndex, (els) => followTargets(els, els.map((e) => scaled.get(e.id) ?? e))),
      ...(selection && areas ? { selection: { ...selection, areas: areas.map((a) => scaleArea(a, from, to)) } } : {}),
    });
  },

  removeElement(id) {
    const nb = get().notebook;
    if (!nb) return;
    get().checkpoint();
    hush();
    const { selection } = get();
    const ids = selection?.ids.filter((i) => i !== id) ?? [];
    set({
      notebook: mapAllElements(nb, (e) => (e.id === id ? null : e)),
      selectedId: null,
      ...(selection?.ids.includes(id) ? { selection: ids.length ? { ...selection, ids } : null } : {}),
    });
  },

  moveHint(id, x, y) {
    const nb = get().notebook;
    if (!nb) return;
    set({
      notebook: mapAllElements(nb, (e) =>
        e.id === id && e.type === "hint" ? { ...e, box: clampHint(e.box, x, y), moved: true } : e,
      ),
    });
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
  setCameraOpen: (cameraOpen) => set({ cameraOpen }),

  saveSettings(settings) {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      /* artefakten kan sakna localStorage: inställningen gäller tills sidan laddas om */
    }
    preferVoice(settings.voice);
    set({ settings, settingsOpen: false });
  },
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
  setHelpOpen: (helpOpen) => set({ helpOpen }),
  openExplain: (pageIndex) => {
    const nb = get().notebook;
    if (!nb) return;
    set((st) => ({ pie: null, selection: null, selectedId: null, ...toolBack(st) }));
    const i = Math.min(pageIndex ?? get().activePage, nb.pages.length - 1);
    usePlayer.getState().open(i);
    const page = nb.pages[i];
    const phrases = activePhrases(page);
    chooseSound(page.explain, phrases.map((p) => p.text));
    if (phrases.length && usePlayer.getState().voice) speakInClick(schedule(page, resolve(page), phrases, readingPace()), 0, page.explain);
  },
  editExplain: () => {
    const nb = get().notebook;
    if (!nb) return;
    set((st) => ({ pie: null, selection: null, selectedId: null, ...toolBack(st) }));
    const i = Math.min(get().activePage, nb.pages.length - 1);
    const page = nb.pages[i];
    chooseSound(page.explain, activePhrases(page).map((p) => p.text));
    usePlayer.getState().openPaused(i);
  },
  closeExplain: () => usePlayer.getState().close(),
  setExplain(pageIndex, explain) {
    const nb = get().notebook;
    if (!nb?.pages[pageIndex]) return;
    get().checkpoint();
    set({ notebook: withPages(nb, nb.pages.map((p, j) => (j === pageIndex ? { ...p, explain } : p))) });
  },
  hideSteps(pageIndex, indexes) {
    const page = get().notebook?.pages[pageIndex];
    if (page && indexes.length) get().setExplain(pageIndex, hideSteps(page, indexes));
    get().clearSelection();
  },
  showHidden(pageIndex) {
    const page = get().notebook?.pages[pageIndex];
    if (page) get().setExplain(pageIndex, showHidden(page));
  },
  async suggestExplain(pageIndex, comment) {
    const { notebook, settings, explainBusy } = get();
    const page = notebook?.pages[pageIndex];
    if (!page || explainBusy) return;
    if (NEEDS_KEY && !settings.apiKey) {
      set({ settingsOpen: true, notice: { kind: "error", message: "Lägg in en API-nyckel först." } });
      return;
    }
    set({ explainBusy: true });
    try {
      const { askExplainOrder, describeError } = await import("./tutor/client");
      try {
        const steps = await askExplainOrder(page, { apiKey: settings.apiKey, comment, effort: settings.effort });
        const old = get().notebook?.pages[pageIndex]?.explain;
        get().setExplain(pageIndex, { ...old, steps, by: comment ? "edited" : "ai", updatedAt: Date.now() });
        // Visa förslaget direkt, om spelaren fortfarande är öppen på sidan.
        if (usePlayer.getState().page === pageIndex) usePlayer.getState().play(0);
      } catch (e) {
        console.error(e);
        set({ notice: { kind: "error", message: describeError(e) } });
      }
    } catch {
      set({ notice: { kind: "error", message: "Appen har uppdaterats. Ladda om sidan med Ctrl + Shift + R och försök igen." } });
    } finally {
      set({ explainBusy: false });
    }
  },
  clearTutorStatus: () => set({ tutor: { kind: "idle" } }),
  setNotice: (notice) => set({ notice }),
  setSaveOpen: (saveOpen) => set({ saveOpen }),
  setSubjectOpen: (subjectOpen) => set({ subjectOpen }),
  setDriveOpen: (driveOpen) => set({ driveOpen }),

  async saveToDrive(subject, name) {
    const { notebook, settings } = get();
    if (!notebook) return;
    if (!ARTEFACT && !settings.googleClientId) {
      set({ settingsOpen: true, notice: { kind: "error", message: "Lägg in Googles klient-ID under Inställningar först." } });
      return;
    }
    const { title, changed, notebook: saved } = savedAs(notebook, subject, name);
    set({ saveOpen: false, notice: { kind: "busy", message: `Sparar ${title} i Google Drive…` } });
    try {
      const [{ buildDocx }, g] = await Promise.all([import("./google/docx"), import("./google/drive")]);
      const docx = await buildDocx(saved, title);
      const res = await g.saveToDrive({
        clientId: settings.googleClientId,
        name: title,
        docx,
        json: JSON.stringify(await packNotebook(saved, (id) => storage.loadSound(id))),
        previous: notebook.drive,
      });
      const cur = get().notebook;
      if (cur?.id === notebook.id) {
        // Har eleven bytt ämne eller rubrik under tiden gäller det.
        const kept = changed && cur.title === notebook.title && cur.drive === notebook.drive ? saved : cur;
        const link = kept.drive ?? { subject: "", name: "", date: linkFor(kept, "", "").date };
        const next = { ...kept, pages: cur.pages, updatedAt: cur.updatedAt, drive: { ...link, docId: res.docId, docUrl: res.docUrl, jsonId: res.jsonId } };
        set((s) => ({ notebook: next, index: s.index.map((e) => (e.id === next.id ? entryOf(next) : e)) }));
      }
      set({
        notice: {
          kind: "info",
          message: ARTEFACT ? `Sparat i Google Drive: ${title}` : `Sparat i Google Drive, mappen Themat: ${title}`,
          link: { href: res.docUrl, label: ARTEFACT ? "Öppna i Google Drive" : "Öppna i Google Docs" },
        },
      });
    } catch (e) {
      console.error(e);
      set({ notice: { kind: "error", message: e instanceof Error ? e.message : String(e) } });
    }
  },

  printAs(subject, name) {
    const nb = get().notebook;
    if (!nb) return;
    const { title, notebook } = savedAs(nb, subject, name);
    set((s) => ({ notebook, index: s.index.map((e) => (e.id === nb.id ? entryOf(notebook) : e)), saveOpen: false }));
    // Chrome föreslår dokumentets titel som filnamn i utskriftsdialogen.
    const old = document.title;
    document.title = title;
    window.addEventListener("afterprint", () => (document.title = old), { once: true });
    setTimeout(() => window.print(), 50);
  },

  async saveFile(subject, name) {
    const nb = get().notebook;
    if (!nb) return;
    const { title, notebook: next } = savedAs(nb, subject, name);
    set((s) => ({
      notebook: next,
      index: s.index.map((e) => (e.id === nb.id ? entryOf(next) : e)),
      saveOpen: false,
    }));
    try {
      const { saveNotebookFile } = await import("./localFile");
      if (await saveNotebookFile(next, title)) {
        set({ notice: { kind: "info", message: `Sparade ${title}. Öppna den igen med mappikonen.` } });
      }
    } catch (e) {
      set({ notice: { kind: "error", message: e instanceof Error ? e.message : String(e) } });
    }
  },

  async importNotebook(json, source = "filen") {
    let nb: Notebook;
    let sounds: SoundFile[];
    try {
      const raw = JSON.parse(json);
      if (!raw.id || !Array.isArray(raw.pages)) throw new Error();
      ({ nb, sounds } = unpackNotebook(raw));
    } catch {
      set({ notice: { kind: "error", message: "Filen är inte ett Themat-block." } });
      return;
    }
    try {
      for (const s of sounds) await storage.saveSound(s);
    } catch (e) {
      set({ notice: { kind: "error", message: `Ljudet i filen gick inte att spara. ${e instanceof Error ? e.message : String(e)}` } });
      return;
    }
    const replaced = get().index.some((e) => e.id === nb.id) ? await storage.load(nb.id).catch(() => undefined) : undefined;
    await storage.save(nb);
    if (replaced) await dropSounds(replaced, nb);
    set((s) => ({
      index: s.index.some((e) => e.id === nb.id)
        ? s.index.map((e) => (e.id === nb.id ? entryOf(nb) : e))
        : [...s.index, entryOf(nb)],
      driveOpen: false,
    }));
    await get().openNotebook(nb.id);
    set({ notice: { kind: "info", message: `Öppnade ${nb.title} från ${source}.` } });
  },

  async askTutor(lasso, question) {
    const { notebook, activePage, settings, tutor } = get();
    if (!notebook || tutor.kind === "thinking") return;
    if (settings.readAloud) prepareVoice();
    else hush();
    if (lasso) get().doneWithLasso();
    if (NEEDS_KEY && !settings.apiKey) {
      set({ settingsOpen: true, tutor: { kind: "error", message: "Lägg in en API-nyckel först." } });
      return;
    }
    const pageIndex = Math.min(lasso?.pageIndex ?? activePage, notebook.pages.length - 1);
    const page = notebook.pages[pageIndex];
    const askedAt = Date.now();
    set({ tutor: { kind: "thinking" }, lasso: lasso ?? null });
    // AI-delen (SDK + zod) laddas först när den behövs, så att appen startar snabbt.
    let tutorModule: typeof import("./tutor/client");
    try {
      tutorModule = await import("./tutor/client");
    } catch {
      set({ lasso: null, tutor: { kind: "error", message: "Appen har uppdaterats. Ladda om sidan med Ctrl + Shift + R och fråga igen." } });
      return;
    }
    const { askTutor, describeError } = tutorModule;
    try {
      const { reply } = await askTutor(page, {
        apiKey: settings.apiKey,
        lastAskAt: notebook.lastAskAt,
        lasso,
        question,
        effort: settings.effort,
      });
      const round = notebook.round + 1;
      // Hämta färskt läge: eleven kan ha fortsatt skriva medan handledaren tänkte.
      const nb = get().notebook;
      if (!nb || nb.id !== notebook.id) {
        set({ lasso: null, tutor: { kind: "idle" } });
        return;
      }
      const freshPage = nb.pages[pageIndex];
      const hints = layoutNotes(reply.notes, freshPage, 1, round, measureHintText, uid);
      // Äldre tips dämpas när nya kommer.
      const dimmedOld = mapAllElements(nb, (e) => (e.type === "hint" ? { ...e, dimmed: true } : e));
      const next = mapPage(dimmedOld, pageIndex, (els) => [...els, ...hints]);
      set({
        // En lasso-fråga gäller bara en del av sidan: resten räknas fortfarande som nytt.
        notebook: { ...next, round, lastAskAt: lasso ? nb.lastAskAt : askedAt },
        lasso: null,
        tutor: hints.length ? { kind: "idle" } : { kind: "error", message: "Handledaren hade inget att skriva den här gången." },
        hintsDimmed: false,
      });
      if (hints.length && get().settings.readAloud) void say(hints.map((hint) => hint.text).join(" "));
    } catch (e) {
      console.error(e);
      set({ lasso: null, tutor: { kind: "error", message: describeError(e) } });
    }
  },

  async writeOnPage(lasso, instruction) {
    const { notebook, settings, tutor } = get();
    // Eleven skriver själv: text i handstil finns bara i artefakten.
    if (!ARTEFACT || !notebook || tutor.kind === "thinking" || !instruction.trim()) return;
    get().clearSelection();
    const { pageIndex } = lasso;
    // Där man står när man ber om texten hamnar den, även om man skriver, spelar vidare eller stänger under tiden.
    const asked = usePlayer.getState();
    const inPlayer = asked.page === pageIndex;
    const from = pausedAt(asked.tl, asked.t).after;
    const passed = asked.tl.items.filter((it) => it.start < asked.t).map((it) => it.stroke.id);
    const pageId = notebook.pages[pageIndex]?.id;
    set({ tutor: { kind: "thinking", doing: "write" }, lasso });
    let mod: typeof import("./tutor/client");
    try {
      mod = await import("./tutor/client");
    } catch {
      set({ lasso: null, tutor: { kind: "error", message: "Appen har uppdaterats. Ladda om sidan med Ctrl + Shift + R och försök igen." } });
      return;
    }
    try {
      const { text, letters, drawn } = await mod.askHandwriting(notebook.pages[pageIndex], {
        apiKey: settings.apiKey,
        lasso,
        instruction,
      });
      // Hämta färskt läge: eleven kan ha fortsatt skriva under tiden.
      const nb = get().notebook;
      const i = nb?.pages.findIndex((p) => p.id === pageId) ?? -1;
      if (!nb || nb.id !== notebook.id || i < 0) {
        set({ lasso: null, tutor: { kind: "idle" } });
        return;
      }
      const page = nb.pages[i];
      const edge = 16;
      const made = composeText({
        text,
        letters,
        drawn,
        pen: { color: get().penColor, size: get().penSize },
        // Vid en vald plats ryms texten till höger om den, om det inte blir för smalt.
        maxWidth: PAGE_W - edge - (lasso.point ? Math.max(edge, Math.min(lasso.point[0], PAGE_W - edge - 200)) : edge),
      });
      if (made.missing.length) throw new mod.TutorError(`Några tecken gick inte att rita (${made.missing.join(" ")}). Försök igen.`);
      if (!made.strokes.length) throw new mod.TutorError("Det blev ingen text. Försök formulera om.");
      if (made.h > PAGE_H - 2 * edge) throw new mod.TutorError("Texten blev för lång för sidan. Be om en kortare text.");

      const obstacles = [
        ...studentRegions(page),
        ...page.elements.flatMap((e) => (e.type === "image" ? [e.box] : e.type === "hint" ? [bubbleBox(e.box)] : [])),
      ];
      const target = lasso.areas.map((a) => boundsOf(a.map(([x, y]) => [x, y, 0.5]))).reduce(unionBox);
      // Helst på raden under, som när man skriver vidare. Annars den närmaste lediga platsen.
      const below = { x: Math.max(edge, Math.min(target.x + 8, PAGE_W - edge - made.w)), y: target.y + target.h + 10, w: made.w, h: made.h };
      const free = below.y + below.h <= PAGE_H - edge && !obstacles.some((o) => boxesOverlap(o, below, 4));
      const at = lasso.point
        ? textSpot(lasso.point, made.w, made.h)
        : free ? below : placeHint({ w: made.w, h: made.h }, target, obstacles, { w: PAGE_W, h: PAGE_H }, { edge });
      let t0 = Date.now();
      const strokes = made.strokes.map((s): StrokeEl => {
        const points = s.points.map(([x, y, p]) => [x + at.x, y + at.y, p] as Pt);
        const el: StrokeEl = {
          ...s,
          id: uid(),
          type: "stroke",
          // Aldrig elevens arbete, även om det ser ut som hennes handstil.
          meta: { author: "ai", createdAt: t0 },
          points,
          bbox: boundsOf(points, s.size),
          t0,
        };
        if (!s.times) delete el.times;
        t0 += (s.times?.at(-1) ?? 200) + 100;
        return el;
      });
      const ids = strokes.map((s) => s.id);
      get().checkpoint();
      const next = mapPage(nb, i, (els) => [...els, ...strokes]);
      // Är draget man stod efter borta gäller det närmast före.
      const inOrder = new Set(resolve(page).flatMap((st) => st.ids));
      if (inPlayer) next.pages[i].explain = insertAfter(page, passed.findLast((id) => inOrder.has(id)) ?? null, ...ids);
      const p = usePlayer.getState();
      const waited =
        p.page === i && !p.playing && !p.parts && !p.placing && !get().selection &&
        pausedAt(p.tl, p.t).after === from && isInView(i, strokes.map((s) => s.bbox).reduce(unionBox));
      set({ notebook: next, lasso: null, tutor: { kind: "idle" } });
      // Har man gått vidare får man vara i fred: då läggs texten bara in.
      if (!waited) return;
      // Markerad direkt: går att dra till rätt plats eller radera.
      p.edit();
      usePlayer.setState({ land: { id: ids[ids.length - 1] } });
      const back = get().tool;
      get().selectIds(i, ids, true);
      set((s) => ({ selection: s.selection && { ...s.selection, back } }));
    } catch (e) {
      console.error(e);
      set({ lasso: null, tutor: { kind: "error", message: mod.describeError(e) } });
    }
  },

  addDescription(lasso, text) {
    const page = get().notebook?.pages[lasso.pageIndex];
    const picked = new Set(lasso.ids);
    const ids = page?.elements.flatMap((e) => (e.type === "stroke" && picked.has(e.id) ? [e.id] : [])) ?? [];
    const phrases = sentences(text).map((t) => ({ text: t, ids }));
    if (!page || !ids.length || !phrases.length) return;
    get().doneWithLasso();
    get().setExplain(lasso.pageIndex, describe(page, ids, phrases));
    if (usePlayer.getState().page !== lasso.pageIndex) usePlayer.getState().open(lasso.pageIndex);
    usePlayer.getState().review(ids[0]);
  },

  async describeSelection(lasso) {
    const before = get().notebook;
    const page = before?.pages[lasso.pageIndex];
    const phrases = await get().askDescription(lasso);
    const nb = get().notebook;
    const i = nb?.pages.findIndex((p) => p.id === page?.id) ?? -1;
    if (!phrases || !page || !nb || nb.id !== before?.id || i < 0) return;
    // Det eleven själv har skrivit under tiden går före förslaget.
    if (retold(page, nb.pages[i], lasso.ids)) {
      const picked = new Set(lasso.ids);
      const left = nb.pages[i].explain?.narration?.some((p) => p.ids.some((id) => picked.has(id)));
      const message = left ? "Din egen beskrivning är kvar." : "Beskrivningen togs bort medan handledaren tänkte. Förslaget lades inte till.";
      set({ notice: { kind: "info", message } });
      return;
    }
    get().setExplain(i, describe(nb.pages[i], lasso.ids, phrases));
    // Visa beskrivningen i ordningen, så att den går att läsa och ändra.
    if (usePlayer.getState().page !== i) usePlayer.getState().open(i);
    usePlayer.getState().review(phrases[0].ids[0]);
  },

  async askDescription(lasso, opts) {
    const { notebook, settings, tutor } = get();
    if (!notebook || tutor.kind === "thinking") return null;
    get().doneWithLasso();
    if (NEEDS_KEY && !settings.apiKey) {
      set({ settingsOpen: true, tutor: { kind: "error", message: "Lägg in en API-nyckel först." } });
      return null;
    }
    const { pageIndex } = lasso;
    const page = notebook.pages[pageIndex];
    set({ tutor: { kind: "thinking", doing: "describe" }, lasso });
    let mod: typeof import("./tutor/client");
    try {
      mod = await import("./tutor/client");
    } catch {
      set({ lasso: null, tutor: { kind: "error", message: "Appen har uppdaterats. Ladda om sidan med Ctrl + Shift + R och försök igen." } });
      return null;
    }
    try {
      const phrases = await mod.askDescription(page, { apiKey: settings.apiKey, lasso, ...opts, effort: settings.effort });
      set({ lasso: null, tutor: { kind: "idle" } });
      return phrases;
    } catch (e) {
      console.error(e);
      set({ lasso: null, tutor: { kind: "error", message: mod.describeError(e) } });
      return null;
    }
  },

  async connectFolder() {
    let h: folder.DirHandle | null;
    try {
      h = await folder.pickFolder();
    } catch (e) {
      console.error(e);
      set({ notice: { kind: "error", message: "Kunde inte använda mappen. Prova en annan, t.ex. i Google Drive eller Mina filer." } });
      return;
    }
    if (!h) return;
    folderHandle = h;
    pendingHandle = null;
    set({ folder: { name: h.name, ok: true } });
    // Spara aktuellt block först, så att inget går förlorat.
    const nb = get().notebook;
    if (nb) await storage.save(nb);
    await get().syncFolder();
    set({ notice: { kind: "info", message: `Klart. Blocken sparas nu i mappen ${h.name}, ett block per mapp och en fil per sida.` } });
  },

  async reconnectFolder() {
    const h = pendingHandle ?? folderHandle;
    if (!h) return;
    if (!(await folder.hasPermission(h, true))) {
      set({ notice: { kind: "error", message: "Appen fick inte använda mappen. Blocken sparas bara i webbläsaren tills vidare." } });
      return;
    }
    folderHandle = h;
    pendingHandle = null;
    set({ folder: { name: h.name, ok: true }, notice: null });
    await get().syncFolder();
  },

  async disconnectFolder() {
    folderHandle = null;
    pendingHandle = null;
    await folder.forgetFolder();
    set({ folder: null });
  },

  async syncFolder() {
    const h = folderHandle;
    if (!h) return;
    try {
      await queueFolder(async () => {
        const blocks = await folder.listBlocks(h);
        const synced = await folder.syncedIds();
        let index = [...((await storage.list()) ?? get().index)];
        const current = get().notebook;
        let reopen = false;

        // Från mappen: block som är nya eller nyare än det som finns här.
        for (const b of blocks) {
          const local = index.find((e) => e.id === b.meta.id);
          const localTime = current?.id === b.meta.id ? current.updatedAt : (local?.updatedAt ?? -1);
          if (localTime >= b.meta.updatedAt) continue;
          const nb = await folder.readBlock(h, b);
          await storage.save(nb);
          const entry = entryOf(nb);
          index = local ? index.map((e) => (e.id === nb.id ? entry : e)) : [...index, entry];
          if (current?.id === nb.id) reopen = true;
        }

        // Till mappen: lokala block som saknas där eller är nyare.
        const inFolder = new Map(blocks.map((b) => [b.meta.id, b]));
        for (const e of [...index]) {
          const b = inFolder.get(e.id);
          if (!b && synced.has(e.id)) {
            // Fanns i mappen förut men är borttaget där: radera här också.
            const gone = await storage.load(e.id);
            await storage.remove(e.id);
            if (gone) await dropSounds(gone);
            await folder.forgetBlock(e.id);
            index = index.filter((x) => x.id !== e.id);
            continue;
          }
          const nb = current?.id === e.id ? current : (await storage.load(e.id));
          if (nb && (!b || nb.updatedAt > b.meta.updatedAt)) await folder.writeBlock(h, nb);
        }

        await storage.saveList(index);
        set({ index });
        if (current && !index.some((e) => e.id === current.id)) {
          if (index.length) await get().openNotebook(index[0].id);
          else get().createNotebook();
        } else if (reopen && current) {
          await get().openNotebook(current.id);
        }
      });
    } catch (e) {
      console.error(e);
      folderFailed(e);
    }
  },
}));

// --- Mappen ---
let folderHandle: folder.DirHandle | null = null;
/** Sparad mapp som väntar på att Chrome ger lov igen. */
let pendingHandle: folder.DirHandle | null = null;
let folderChain: Promise<unknown> = Promise.resolve();

/** Mappåtgärder körs en i taget, så att två skrivningar aldrig krockar. */
function queueFolder<T>(fn: () => Promise<T>): Promise<T> {
  const next = folderChain.then(fn, fn);
  folderChain = next.catch(() => undefined);
  return next;
}

function folderFailed(e: unknown) {
  const h = folderHandle;
  if (!h) return;
  console.error(e);
  folderHandle = null;
  pendingHandle = h;
  useStore.setState({
    folder: { name: h.name, ok: false },
    notice: {
      kind: "error",
      message: `Kunde inte spara i mappen ${h.name}. Blocket finns kvar i webbläsaren.`,
      action: { label: "Försök igen", run: () => void useStore.getState().reconnectFolder() },
    },
  });
}

export const hintsOf = (page: Page): HintEl[] => page.elements.filter((e): e is HintEl => e.type === "hint");

/**
 * Väntar tills servern svarar. Annars skulle ett nytt, tomt block skapas när den
 * är nere. Ger listan och det senaste blocket som går att läsa: går ett block
 * inte att läsa ligger det kvar på servern, och nästa öppnas.
 */
async function serverAnswers(): Promise<{ index: NotebookIndexEntry[]; notebook: Notebook | null }> {
  for (;;) {
    try {
      const index = (await storage.list()) ?? [];
      const broken: string[] = [];
      let notebook: Notebook | null = null;
      for (const e of [...index].sort((a, b) => b.updatedAt - a.updatedAt)) {
        try {
          notebook = (await storage.load(e.id)) ?? null;
        } catch (err) {
          if (!(err instanceof UnreadableError)) throw err;
          broken.push(e.title);
        }
        if (notebook) break;
      }
      useStore.setState({
        notice: broken.length ? { kind: "error", message: `Gick inte att läsa: ${broken.join(", ")}. Det ligger kvar på servern.` } : null,
      });
      return { index, notebook };
    } catch {
      useStore.setState({ notice: { kind: "error", message: "Ingen kontakt med servern. Försöker igen…" } });
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

const SAVE_TROUBLE = {
  offline: "Det senaste är inte sparat än: servern svarar inte. Appen försöker igen, så låt fliken vara öppen.",
  rejected: "Servern tog inte emot blocket, så det senaste är inte sparat. Välj Spara som fil, så att inget går förlorat.",
};
storage.onTrouble?.((trouble) => {
  const shown = useStore.getState().notice?.message;
  if (trouble) useStore.setState({ notice: { kind: "error", message: SAVE_TROUBLE[trouble] } });
  else if (Object.values(SAVE_TROUBLE).some((m) => m === shown)) useStore.setState({ notice: null });
});

// --- Automatisk sparning (fördröjd så att varje penndrag inte sparas för sig) ---
/** Block som håller på att raderas: de sparas inte, och hamnar inte i listan eller mappen igen. */
const deleting = new Set<string>();
let saveTimer: ReturnType<typeof setTimeout> | undefined;
useStore.subscribe((s, prev) => {
  // Medan något dras kan det ligga utanför sidan. Det sparas först när det har släppts.
  if (!s.notebook || s.carry?.notebookId === s.notebook.id) return;
  if (s.notebook === prev.notebook && !prev.carry) return;
  clearTimeout(saveTimer);
  const nb = s.notebook;
  saveTimer = setTimeout(async () => {
    if (deleting.has(nb.id)) return;
    await storage.save(nb);
    if (deleting.has(nb.id)) return;
    const entry = entryOf(nb);
    const index = useStore.getState().index;
    const next = index.some((e) => e.id === nb.id) ? index.map((e) => (e.id === nb.id ? entry : e)) : [...index, entry];
    await storage.saveList(next);
    useStore.setState({ index: next });
    const h = folderHandle;
    if (h) {
      try {
        await queueFolder(() => folder.writeBlock(h, nb));
      } catch (e) {
        folderFailed(e);
      }
    }
  }, 400);
});

// Knappen Klistra in hör till trycket. Allt annat man gör tar bort den.
useStore.subscribe((s, prev) => {
  if (s.pasteAt && s.pasteAt === prev.pasteAt && (s.tool !== prev.tool || s.selection !== prev.selection || s.notebook !== prev.notebook))
    useStore.setState({ pasteAt: null });
});

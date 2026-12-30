// Datamodell för anteckningsblocket.
//
// Varje element bär `meta.author` som talar om vem som skapat det:
//   "student" – elevens egna penndrag (sätts alltid av store.addStroke)
//   "ai"      – handledarens anteckningar, och text som AI:n skrivit på sidan i
//               elevens handstil (penndrag, sätts alltid av store.writeOnPage)
//   "task"    – inklistrad uppgift (foto/skärmklipp), underlag men inte elevens arbete
// Det är den här uppdelningen som gör att AI:n aldrig tar sina egna tips för elevens lösning.

/** A4 i CSS-pixlar (96 dpi): 210 × 297 mm. */
export const PAGE_W = 794;
export const PAGE_H = 1123;

export type Author = "student" | "ai" | "task";

/** x, y, tryck (0–1). */
export type Pt = [number, number, number];

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** En rättad figur. angle i grader, medurs. En cirkel är en ellips med w = h, och en kvadrat en rektangel med w = h. */
export type Shape =
  | { kind: "line"; x1: number; y1: number; x2: number; y2: number }
  | { kind: "rect" | "ellipse"; cx: number; cy: number; w: number; h: number; angle: number };

export interface StrokeEl {
  id: string;
  type: "stroke";
  meta: { author: "student" | "ai"; createdAt: number };
  points: Pt[];
  color: string;
  size: number;
  /** true om pekdonet rapporterade riktigt tryck (penna), annars simuleras det. */
  pressure: boolean;
  bbox: Box;
  /** När draget började, i ms sedan 1970. Saknas i block från före tidsstämplarna. */
  t0?: number;
  /** Tid för varje punkt i ms sedan t0 (parallellt med points), för att kunna spela upp hur sidan skrevs. */
  times?: number[];
  /** Strecket är en rättad figur, och points räknas ut från den. */
  shape?: Shape;
  /** När draget suddades. Bara satt på drag i Page.erased. */
  erasedAt?: number;
}

export interface ImageEl {
  id: string;
  type: "image";
  meta: { author: "task"; createdAt: number };
  /** JPEG som data-URL, redan nedskalad till högst ~1500 px på längsta sidan. */
  src: string;
  naturalW: number;
  naturalH: number;
  box: Box;
}

/** correct: ett handskrivet R, som en svensk lärare sätter vid det som stämmer. En bock betyder fel. */
export type Markup = "circle" | "underline" | "arrow" | "correct" | "none";

/** Var R:et står i förhållande till det som stämmer. */
export type MarkSide = "right" | "left" | "above" | "below";

export interface HintEl {
  id: string;
  type: "hint";
  meta: { author: "ai"; hintGroupId: string; round: number; createdAt: number };
  text: string;
  lines: string[];
  /** Var texten står. */
  box: Box;
  /** Det i elevens arbete som anteckningen syftar på. */
  target: Box;
  /** Dragen eller bilden som target hör till. Saknas i äldre block; tom = bara en plats på papperet. */
  targetIds?: string[];
  markup: Markup;
  /** Platsen för R:et, vald när tipset kom så att det inte hamnar på elevens skrift. Saknas i äldre block. */
  markSide?: MarkSide;
  /** Flyttad från platsen appen valde: då ritas en linje till det den beskriver. */
  moved?: boolean;
  /** Dämpad till 30 % (äldre omgångar dämpas automatiskt). */
  dimmed: boolean;
}

export type El = StrokeEl | ImageEl | HintEl;

export interface Page {
  id: string;
  elements: El[];
  /**
   * Suddade drag, med erasedAt. De syns inte och skickas inte till handledaren,
   * men finns kvar så att man senare kan spela upp hur lösningen växte fram.
   */
  erased?: StrokeEl[];
  /** Explanogrammets ordning: dragen i steg, i den ordning de spelas upp. */
  explain?: Explain;
}

/** Ett steg i explanogrammet: en kort rubrik och dragen som ritas i det. */
export interface ExplainStep {
  title?: string;
  ids: string[];
}

/** En fras i beskrivningen, och dragen som ritas medan den läses upp. */
export interface Phrase {
  text: string;
  ids: string[];
}

export interface Explain {
  steps: ExplainStep[];
  /** Beskrivningen, som läses upp och visas som undertext. Elevens ljud sparas aldrig. */
  narration?: Phrase[];
  /** id på filen med sparat ljud för beskrivningen. Se explain/soundFile.ts. */
  audio?: string;
  /** Steg som tagits bort ur uppspelningen. Skriften finns kvar på sidan. at = platsen de hade. */
  hidden?: (ExplainStep & { at: number })[];
  /** time = skrivordningen, ai = handledarens förslag, edited = ändrad för hand. */
  by: "time" | "ai" | "edited";
  updatedAt: number;
}

// Planerat (inte byggt): inklistrad text och formler, t.ex.
//   { type: "text"; format: "text" | "latex"; text: string; box: Box; meta: { author: "student" | "task" } }
// Se DESIGNPRINCIPER.md.

export interface Notebook {
  id: string;
  title: string;
  pages: Page[];
  updatedAt: number;
  /** Antal gånger handledaren tillfrågats (för hintens `round`). */
  round: number;
  /** Tidpunkt för senaste frågan – drag efter den markeras som "nya" för AI:n. */
  lastAskAt: number;
  /** Ämne, namn och datum för filnamnet, och var blocket senast sparades i Google Drive. */
  drive?: DriveLink;
}

/** Ämne, rubrik och datum på blocket, och filerna i Google Drive om det är sparat där. */
export interface DriveLink {
  subject: string;
  name: string;
  /** ÅÅMMDD, sätts första gången blocket får ett ämne eller sparas, och behålls sedan. */
  date: string;
  docId?: string;
  docUrl?: string;
  jsonId?: string;
}

export interface NotebookIndexEntry {
  id: string;
  title: string;
  updatedAt: number;
  /** Saknas i äldre listor, i artefakten och på servern. Se labelOf. */
  subject?: string;
  name?: string;
  date?: string;
}

/** lassoSelect = ringa in för att markera, fråga, zooma eller radera. */
export type Tool = "pen" | "eraser" | "select" | "pan" | "lassoSelect";

/** En sluten linje på sidan, i sidpixlar. */
export type Area = [number, number][];

/** Det eleven frågar om: ett eller flera inringade områden och elementen i dem. */
export interface Lasso {
  pageIndex: number;
  areas: Area[];
  ids: string[];
  /** Platsen man tryckte på, när inget är markerat. areas är då sammanhanget runt den. */
  point?: [number, number];
}

export const LASSO_COLOR = "#ea580c";

/** Rutor på 7 mm (A4 = 210 mm = 794 px). */
export const GRID = (PAGE_W / 210) * 7;
/** Svagt blått. Rutnätet skickas inte med i bilden till Claude. */
export const GRID_COLOR = "#a8cdfa";
export const GRID_WIDTH = 0.6;

/** Raden överst på sidan: ämne, rubrik och datum. Den ryms i den första rutan. */
export const HEADER_Y = 18;
export const HEADER_FONT = "13px system-ui, sans-serif";
export const HEADER_COLOR = "#6b7280";

export const HINT_COLOR = "#0f766e";
export const HINT_FONT_SIZE = 24;
export const HINT_LINE_HEIGHT = 26;
export const HINT_MAX_WIDTH = 250;
export const HINT_BUBBLE_PAD = 6;
/** Plats i bubblans högra kant för högtalarknappen. */
export const HINT_SPEAK_W = 30;
export const HINT_FONT = `${HINT_FONT_SIZE}px Caveat`;

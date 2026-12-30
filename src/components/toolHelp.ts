import {
  MessageSquareText,
  BoxSelect,
  BookOpen,
  CircleDot,
  CircleHelp,
  CloudDownload,
  Copy,
  Ellipsis,
  Eraser,
  EyeOff,
  FilePlus,
  FolderOpen,
  Hand,
  ImagePlus,
  LassoSelect,
  Maximize,
  MousePointer2,
  MoveVertical,
  Palette,
  Pen,
  Play,
  PencilLine,
  Redo2,
  RotateCw,
  Ruler,
  Save,
  Settings,
  SlidersHorizontal,
  Trash2,
  Undo2,
  ZoomIn,
  Keyboard,
  ListVideo,
  Mic,
  ScanSearch,
} from "lucide-react";
import { ARTEFACT, GOOGLE } from "../platform";
import type { IconType } from "./icons";

/**
 * En enda källa för knapparnas namn, tips och hjälptexter. Verktygsraden,
 * Mer-menyn, tipsen och rutan Hjälp hämtar härifrån, så att de alltid stämmer.
 */
export interface ToolHelp {
  /** Knappens namn (aria-label). Knappar som visar ett val har namnet före kolon. */
  label: string;
  icon: IconType;
  /** Kort tips vid hovring. */
  tip: string;
  /** En kort mening i rutan Hjälp. Det som behöver visas ligger i src/help/clips.ts, och resten i README. */
  help: string;
  /** Visas bara i vissa versioner. */
  when?: boolean;
  /** Behöver AI: döljs när Använd AI är av. */
  ai?: boolean;
  /** Det som är annorlunda när AI är av. */
  plain?: Partial<Pick<ToolHelp, "label" | "tip" | "help">>;
}

/** Knappen som den är med eller utan AI. null: den visas inte. */
export function shownAs(t: ToolHelp, ai: boolean): ToolHelp | null {
  if (t.when === false || (t.ai && !ai)) return null;
  return !ai && t.plain ? { ...t, ...t.plain } : t;
}

export const TOOLS = {
  block: { label: "Välj block", icon: BookOpen, tip: "Välj block", help: "Byt mellan dina block." },
  pie: {
    label: "Snabbmeny",
    icon: CircleDot,
    tip: "Håll fingret här: snabbmenyn där pennan är",
    help: "Håll fingret här och välj med pennan.",
  },
  pen: { label: "Penna", icon: Pen, tip: "Penna", help: "Skriv och rita. Håll kvar innan du lyfter, så blir figuren rak." },
  color: {
    label: "Färg",
    icon: Palette,
    tip: "Färg på pennan",
    help: "Välj färg på pennan.",
  },
  size: {
    label: "Tjocklek",
    icon: SlidersHorizontal,
    tip: "Pennans tjocklek",
    help: "Välj tunn, mellan eller tjock penna.",
  },
  eraser: { label: "Sudd", icon: Eraser, tip: "Sudd", help: "Suddar penndrag och tips." },
  lassoSelect: {
    label: "Lasso",
    icon: LassoSelect,
    tip: "Välj: ring in, eller tryck på ett streck",
    help: "Ringa in, eller tryck på ett streck eller en bild. Tryck bredvid för att släppa.",
  },
  undo: { label: "Ångra", icon: Undo2, tip: "Ångra (Ctrl+Z)", help: "Tar bort det senaste du gjorde." },
  redo: { label: "Gör om", icon: Redo2, tip: "Gör om (Ctrl+Y)", help: "Tar tillbaka det du ångrade." },
  ruler: {
    label: "Linjal",
    icon: Ruler,
    tip: "Linjal",
    help: "Rita längs kanten. Flytta med ett finger, vrid med två.",
  },
  insert: {
    label: "Infoga uppgift",
    icon: ImagePlus,
    tip: "Infoga uppgift",
    help: ARTEFACT ? "Lägg in en bild av en uppgift." : "Ta ett foto eller välj en bild av en uppgift.",
  },
  ask: {
    label: "Fråga handledaren",
    icon: Hand,
    tip: "Räck upp handen: handledaren tittar på sidan",
    help: "En AI tittar på sidan och ger en ledtråd, aldrig svaret. Den kan ha fel.",
    ai: true,
  },
  dim: {
    label: "Dämpa tips",
    icon: EyeOff,
    tip: "Dämpa handledarens tips",
    help: "Gör tipsen svagare. Tryck igen för att visa dem.",
  },
  zoom: {
    label: "Zoom",
    icon: ZoomIn,
    tip: "Tryck för 100 %",
    help: "Visar zoomen. Tryck för 100\u00a0%.",
  },
  play: {
    label: "Spela upp",
    icon: Play,
    tip: "Spela upp sidan som ett explanogram",
    help: ARTEFACT
      ? "Visar sidan som ett explanogram. Pausa för att skriva till, berätta, ordna stegen eller infoga text."
      : "Visar sidan som ett explanogram. Pausa för att skriva till, berätta eller ordna stegen.",
    plain: { help: "Visar sidan som ett explanogram. Pausa för att skriva till, berätta eller ordna stegen." },
  },
  help: { label: "Hjälp", icon: CircleHelp, tip: "Hjälp", help: "Visar den här rutan." },
  more: { label: "Mer", icon: Ellipsis, tip: "Mer", help: "Det som används mer sällan." },
} satisfies Record<string, ToolHelp>;

/** Det som ligger under Mer, i den ordning det visas. */
export const MORE = {
  explain: {
    label: "Redigera explanogram",
    icon: ListVideo,
    tip: "Redigera explanogram",
    help: "Öppnar det pausat, med stegen bredvid.",
  },
  newNotebook: { label: "Nytt block", icon: FilePlus, tip: "Nytt block", help: "Välj ämne och börja på ett tomt block." },
  label: { label: "Ämne och rubrik", icon: PencilLine, tip: "Ämne och rubrik", help: "Står överst på första sidan. Blocken sorteras efter ämne." },
  delete: {
    label: "Radera block",
    icon: Trash2,
    tip: "Radera block",
    help: ARTEFACT ? "Blocket ligger i papperskorgen i Google Drive i 30 dagar." : "Tar bort hela blocket.",
  },
  save: {
    label: "Spara",
    icon: Save,
    tip: "Spara",
    help: GOOGLE ? "Som fil, i Google Docs eller som PDF. Skriv ut." : "Som fil eller PDF. Skriv ut.",
    when: !ARTEFACT,
  },
  open: {
    label: "Öppna fil",
    icon: FolderOpen,
    tip: "Öppna fil",
    help: "Öppna ett block du sparat som fil.",
    when: !ARTEFACT,
  },
  drive: {
    label: "Från Drive",
    icon: CloudDownload,
    tip: "Från Drive",
    help: "Öppna ett block från Google Drive.",
    when: !ARTEFACT && GOOGLE,
  },
  pan: {
    label: "Bläddra",
    icon: MoveVertical,
    tip: "Bläddra",
    help: "Scrolla med fingret i stället för att rita.",
  },
  select: {
    label: "Markera",
    icon: MousePointer2,
    tip: "Markera",
    help: "Flytta eller ta bort en uppgift eller ett tips.",
  },
  fullscreen: { label: "Helskärm", icon: Maximize, tip: "Helskärm", help: "Visar appen på hela skärmen. Tryck igen för att lämna." },
  rotate: {
    label: "Rotera",
    icon: RotateCw,
    tip: "Rotera",
    help: "Vrid skärmen ett kvarts varv.",
    when: !ARTEFACT,
  },
  settings: { label: "Inställningar", icon: Settings, tip: "Inställningar", help: "AI, röst och sparande." },
} satisfies Record<string, ToolHelp>;

export const GESTURES: { what: string; how: string }[] = [
  { what: "Scrolla", how: "Med fingret, när du har skrivit med pennan. Utan penna: välj Bläddra under Mer." },
  { what: "Ändra storlek", how: "Tryck på bilden eller figuren med lassot och dra i ett handtag." },
  { what: "Flytta ett tips", how: "Dra pratbubblan med fingret. Krysset tar bort den." },
  { what: "Zooma med mus", how: "Ctrl + hjul." },
  { what: "Smal skärm", how: "Knappar som inte får plats i raden ligger överst under Mer (⋯)." },
];

/** Raden under det man ringat in med lassot. */
export const SELECTION = {
  ask: {
    label: "Fråga om det inringade",
    icon: CircleHelp,
    tip: "Fråga handledaren om det inringade",
    help: "Ger en ledtråd om bara det valda.",
    ai: true,
  },
  write: {
    label: "Skriv en fråga eller beskrivning",
    icon: Keyboard,
    tip: "Skriv en fråga eller lägg till en beskrivning",
    help: "Skriv med tangentbordet eller pennan.",
    plain: { label: "Skriv en beskrivning", tip: "Lägg till en beskrivning" },
  },
  explain: {
    label: "Lägg till beskrivning",
    icon: MessageSquareText,
    tip: "Skriv en beskrivning av det markerade, som läses upp i ▶ Spela upp",
    help: "Texten läses upp i explanogrammet.",
  },
  speak: {
    label: "Säg en fråga",
    icon: Mic,
    tip: "Säg din fråga",
    help: "Ljudet går till webbläsarens taltjänst.",
    plain: { label: "Säg en beskrivning", tip: "Säg din beskrivning" },
    when: GOOGLE,
  },
  zoom: {
    label: "Zooma",
    icon: ScanSearch,
    tip: "Zooma till det inringade",
    help: "Förstorar det valda.",
  },
  all: {
    label: "Välj alla",
    icon: BoxSelect,
    tip: "Välj allt på sidan (Ctrl+A)",
    help: "Väljer allt på sidan.",
  },
  copy: {
    label: "Duplicera",
    icon: Copy,
    tip: "Duplicera det valda (Ctrl+D)",
    help: "Gör en kopia som du kan dra dit den ska.",
  },
  delete: {
    label: "Radera",
    icon: Trash2,
    tip: "Radera det inringade (Delete)",
    help: "Tar bort det valda.",
  },
} satisfies Record<string, ToolHelp>;

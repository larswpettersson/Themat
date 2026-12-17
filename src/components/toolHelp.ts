import {
  BookOpen,
  CircleHelp,
  CloudDownload,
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
} from "lucide-react";
import { ARTEFACT, GOOGLE } from "../platform";
import { LassoAsk, type IconType } from "./icons";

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
  /** En mening i rutan Hjälp. */
  help: string;
  /** Visas bara i vissa versioner. */
  when?: boolean;
}

export const TOOLS = {
  block: { label: "Välj block", icon: BookOpen, tip: "Välj block", help: "Byt mellan dina block (anteckningsböcker)." },
  pen: { label: "Penna", icon: Pen, tip: "Penna", help: "Skriv och rita med vald färg och tjocklek." },
  color: {
    label: "Färg",
    icon: Palette,
    tip: "Färg på pennan",
    help: "Välj färg på pennan. Knappen visar färgen som är vald, och verktyget byts inte.",
  },
  size: {
    label: "Tjocklek",
    icon: SlidersHorizontal,
    tip: "Pennans tjocklek",
    help: "Välj tunn, mellan eller tjock penna. Knappen visar tjockleken som är vald.",
  },
  eraser: { label: "Sudd", icon: Eraser, tip: "Sudd", help: "Sudda bort dina penndrag." },
  lassoSelect: {
    label: "Markera med lasso",
    icon: LassoSelect,
    tip: "Markera med lasso",
    help: "Ring in dina drag för att flytta, kopiera eller ta bort dem.",
  },
  undo: { label: "Ångra", icon: Undo2, tip: "Ångra (Ctrl+Z)", help: "Ångra det senaste du gjorde." },
  redo: { label: "Gör om", icon: Redo2, tip: "Gör om (Ctrl+Y)", help: "Gör om det du ångrade." },
  ruler: {
    label: "Linjal",
    icon: Ruler,
    tip: "Linjal",
    help: "Lägg fram en linjal. Rita längs kanten för raka streck. Flytta med ett finger, vrid med två.",
  },
  insert: {
    label: "Infoga uppgift",
    icon: ImagePlus,
    tip: "Infoga uppgift",
    help: ARTEFACT
      ? "Lägg in en bild av en uppgift. Du kan också klistra in eller dra in en bild."
      : "Lägg in en bild av en uppgift: ta ett foto eller välj en bild. Du kan också klistra in (Ctrl+V) eller dra in en bild.",
  },
  ask: {
    label: "Fråga handledaren",
    icon: Hand,
    tip: "Räck upp handen: handledaren tittar på sidan",
    help: "Räck upp handen. Handledaren tittar på sidan och skriver en ledtråd i marginalen, aldrig svaret.",
  },
  lassoAsk: {
    label: "Fråga om markering",
    icon: LassoAsk,
    tip: "Ring in det du vill fråga om",
    help: "Ring in en del av sidan, så tittar handledaren bara på den.",
  },
  dim: {
    label: "Dämpa tips",
    icon: EyeOff,
    tip: "Dämpa handledarens tips",
    help: "Gör handledarens tips svagare, så att de inte stör. Tryck igen för att visa dem.",
  },
  zoom: {
    label: "Zoom",
    icon: ZoomIn,
    tip: "Tryck för 100 %",
    help: "Visar hur mycket sidan är förstorad. Nyp med två fingrar (eller Ctrl + hjul) för att zooma. Tryck här för att gå tillbaka till 100 %.",
  },
  play: {
    label: "Spela upp",
    icon: Play,
    tip: "Spela upp sidan som ett explanogram",
    help: "Spelar upp sidan steg för steg, som en förklaring i din egen handstil. Det suddade kommer inte med. Föreslå ordning låter handledaren ordna stegen logiskt, och Ändra låter dig flytta steg eller be om ett nytt förslag.",
  },
  help: { label: "Hjälp", icon: CircleHelp, tip: "Hjälp", help: "Visar den här rutan." },
  more: { label: "Mer", icon: Ellipsis, tip: "Mer", help: "Det som används mer sällan." },
} satisfies Record<string, ToolHelp>;

/** Det som ligger under Mer, i den ordning det visas. */
export const MORE = {
  newNotebook: { label: "Nytt block", icon: FilePlus, tip: "Nytt block", help: "Börja på ett nytt, tomt block." },
  rename: { label: "Byt namn", icon: PencilLine, tip: "Byt namn", help: "Byt namn på blocket." },
  delete: {
    label: "Radera block",
    icon: Trash2,
    tip: "Radera block",
    help: ARTEFACT
      ? "Radera blocket. Det hamnar i papperskorgen i Google Drive i 30 dagar."
      : "Radera blocket.",
  },
  save: {
    label: "Spara",
    icon: Save,
    tip: "Spara",
    help: GOOGLE
      ? "Spara som fil, i Google Docs eller som PDF, eller skriv ut."
      : "Spara som fil eller som PDF, eller skriv ut.",
    when: !ARTEFACT,
  },
  open: {
    label: "Öppna fil",
    icon: FolderOpen,
    tip: "Öppna fil",
    help: "Öppna ett block som du sparat som fil.",
    when: !ARTEFACT,
  },
  drive: {
    label: "Från Drive",
    icon: CloudDownload,
    tip: "Från Drive",
    help: "Öppna ett block som sparats i Google Drive (när Google är inställt).",
    when: !ARTEFACT && GOOGLE,
  },
  pan: {
    label: "Bläddra",
    icon: MoveVertical,
    tip: "Bläddra",
    help: "Scrolla med fingret i stället för att rita. När du har använt pennan scrollar fingret ändå.",
  },
  select: {
    label: "Markera",
    icon: MousePointer2,
    tip: "Markera",
    help: "Tryck på en uppgift eller ett tips för att flytta, dämpa eller ta bort det.",
  },
  fullscreen: { label: "Helskärm", icon: Maximize, tip: "Helskärm", help: "Visa appen på hela skärmen. Tryck igen för att lämna." },
  rotate: {
    label: "Rotera",
    icon: RotateCw,
    tip: "Rotera",
    help: "Vrid skärmen ett kvarts varv (Chromebook).",
    when: !ARTEFACT,
  },
  settings: { label: "Inställningar", icon: Settings, tip: "Inställningar", help: "Nyckel, sparande och handledarens inställningar." },
} satisfies Record<string, ToolHelp>;

export const GESTURES: { what: string; how: string }[] = [
  { what: "Zooma", how: "Nyp med två fingrar på sidan, eller Ctrl + hjul. Tryck på procenten för 100 %." },
  { what: "Snabbmeny", how: "Håll ett finger still på sidan, högerklicka, eller tryck med pennans knapp. Pennorna ligger upptill, Ångra till vänster, Gör om till höger och Sudd nedåt." },
  { what: "Linjalen", how: "Flytta med ett finger, vrid med två. Med musen: hjulet vrider." },
  { what: "Scrolla", how: "När du har skrivit med pennan scrollar fingret sidan. Pennan skriver alltid." },
];

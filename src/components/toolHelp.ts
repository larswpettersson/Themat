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
  /** En mening i rutan Hjälp. */
  help: string;
  /** Visas bara i vissa versioner. */
  when?: boolean;
}

export const TOOLS = {
  block: { label: "Välj block", icon: BookOpen, tip: "Välj block", help: "Byt mellan dina block (anteckningsböcker)." },
  pie: {
    label: "Snabbmeny",
    icon: CircleDot,
    tip: "Håll fingret här: snabbmenyn där pennan är",
    help: "Håll fingret på knappen, så syns snabbmenyn där pennan är eller senast var. Välj med pennan; släpper du fingret försvinner menyn. Ett kort tryck låter menyn stå kvar.",
  },
  pen: { label: "Penna", icon: Pen, tip: "Penna", help: "Skriv och rita med vald färg och tjocklek. Håll pennan still en stund innan du lyfter, så blir en linje, fyrkant eller ring rak och jämn." },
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
  eraser: { label: "Sudd", icon: Eraser, tip: "Sudd", help: "Suddar penndrag och handledarens anteckningar (sudda över texten). Ångra tar tillbaka." },
  lassoSelect: {
    label: "Lasso",
    icon: LassoSelect,
    tip: "Välj: ring in, eller tryck på ett streck",
    help: "Ring in skrift, eller tryck på ett streck, en förklaringsruta eller en bild. Tryck på fler för att lägga till dem, och på ett valt streck för att ta bort det. Under kommer en rad där du kan fråga om det valda, zooma till det, duplicera det eller radera det. Dra i det valda för att flytta det, även till en annan sida. Tryck bredvid för att släppa det.",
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
    help: "Räck upp handen. Handledaren tittar på sidan och ritar en ledtråd i en pratbubbla, aldrig svaret. Högtalarknappen läser upp tipset.",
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
    help: "Visar hur mycket sidan är förstorad. Zooma genom att ringa in något med lassot och välja Zooma, eller med Ctrl + hjul. Tryck här för att gå tillbaka till 100 %.",
  },
  play: {
    label: "Spela upp",
    icon: Play,
    tip: "Spela upp sidan som ett explanogram",
    help:
      "Spelar upp sidan steg för steg, som en förklaring i din egen handstil. Det suddade kommer inte med. Pausa för att lägga till något: det som inte är uppspelat än blir blekare, och det du skriver kommer in precis där du pausade. Sätter du pennan på sidan pausas det direkt. När det är pausat finns också Berätta, där du skriver eller säger vad som händer i en del i taget, Ordningen, där du flyttar steg, byter rubrik och tar bort steg, och Föreslå ordning, där handledaren ordnar stegen logiskt." +
      (ARTEFACT ? " Med Infoga text skrivs det du ber om i sidans handstil: välj knappen och tryck sedan där texten ska stå. Avbryt med ✕, Esc eller knappen igen." : "") +
      " Klar stänger. Allt sparas hela tiden.",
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
    help: "Öppnar uppspelningen pausad i slutet, med stegen bredvid. Dra i tidslinjen eller tryck på ett steg för att komma till rätt plats, och skriv.",
  },
  newNotebook: { label: "Nytt block", icon: FilePlus, tip: "Nytt block", help: "Välj ämne och börja på ett nytt, tomt block." },
  label: { label: "Ämne och rubrik", icon: PencilLine, tip: "Ämne och rubrik", help: "Välj ämne och skriv en rubrik. De står överst på första sidan, och blocken sorteras efter ämne." },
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
  { what: "Zooma", how: "Ring in med lassot och välj Zooma. Eller tryck två gånger med fingret, håll kvar och dra nedåt (in) eller uppåt (ut). Ctrl + hjul fungerar också. Zoom 100 % finns i snabbmenyn och verktygsraden." },
  { what: "Snabbmeny", how: "Håll fingret på knappen längst till vänster i verktygsraden: menyn syns där pennan är, och försvinner när du släpper. Långt tryck med pennan, ett finger som hålls still på eller bredvid papperet, eller högerklick, ger en meny som står kvar. Svep åt ett håll för att välja direkt; det du valde visas en kort stund. Pennorna ligger upptill, Ångra till vänster, Gör om till höger, Sudd nedåt, Lasso snett nedåt vänster och Zoom 100 % snett nedåt höger." },
  { what: "Flytta ett tips", how: "Dra pratbubblan med fingret, eller med musen i Markera. En linje visar vad tipset handlar om, och följer med om du flyttar det." },
  { what: "Flytta till en annan sida", how: "Välj med lassot och dra det valda dit. Sidan som tar emot får en ram. Vid skärmens över- och underkant scrollar det av sig självt, och nedanför sista sidan blir det en ny sida. Esc avbryter, och Ångra lägger tillbaka allt." },
  { what: "Ta bort ett tips", how: "Tryck på krysset i bubblans hörn. Du kan också sudda över texten, eller trycka på bubblan med lassot och välja Radera. Ångra tar tillbaka tipset." },
  { what: "Ändra storlek på en bild", how: "Välj lassot, tryck på bilden med pennan eller fingret och dra i ett hörn. Ska skriften på bilden skalas med ringar du in den först och trycker sedan på bilden. Dra mitt på för att flytta." },
  { what: "Raka figurer", how: "Rita ett streck, en fyrkant eller en ring och håll kvar pennan en halv sekund innan du lyfter. Ångra ger tillbaka det du ritade. Tryck på figuren med lassot för att ändra den: dra i linjens ändar, i hörnen eller i sidorna. Det vita handtaget vrider." },
  { what: "Linjalen", how: "Flytta med ett finger, vrid med två. Med musen: hjulet vrider." },
  { what: "Scrolla", how: "När du har skrivit med pennan scrollar fingret sidan. Pennan skriver alltid." },
];

/** Raden under det man ringat in med lassot. */
export const SELECTION = {
  ask: {
    label: "Fråga om det inringade",
    icon: CircleHelp,
    tip: "Fråga handledaren om det inringade",
    help: "Handledaren tittar bara på det du ringat in och skriver en ledtråd.",
  },
  write: {
    label: "Skriv en fråga eller beskrivning",
    icon: Keyboard,
    tip: "Skriv en fråga eller lägg till en beskrivning",
    help: "Skriv med tangentbordet, eller för hand med pennan i rutan. Välj sedan Fråga eller Lägg till beskrivning.",
  },
  explain: {
    label: "Lägg till beskrivning",
    icon: MessageSquareText,
    tip: "Skriv en beskrivning av det markerade, som läses upp i ▶ Spela upp",
    help: "Din text läses upp ord för ord när det markerade ritas i ▶ Spela upp. Lämnar du fältet tomt föreslår handledaren en text. Den går att ändra i Ordningen.",
  },
  speak: {
    label: "Säg en fråga",
    icon: Mic,
    tip: "Säg din fråga",
    help: "Säg din fråga, så skrivs den in i rutan. Ljudet går till webbläsarens taltjänst.",
    when: GOOGLE,
  },
  zoom: {
    label: "Zooma",
    icon: ScanSearch,
    tip: "Zooma till det inringade",
    help: "Förstora det inringade så att det fyller skärmen, eller välj 150, 200 eller 300 %.",
  },
  all: {
    label: "Välj alla",
    icon: BoxSelect,
    tip: "Välj allt på sidan (Ctrl+A)",
    help: "Markerar allt på sidan. Vill du ta med en del till ringar du in den också. Tryck bredvid för att släppa markeringen.",
  },
  copy: {
    label: "Duplicera",
    icon: Copy,
    tip: "Duplicera det valda (Ctrl+D)",
    help: "Gör en kopia av din skrift och dina bilder. Kopian ligger bredvid och är vald, så att du kan dra den dit den ska.",
  },
  delete: {
    label: "Radera",
    icon: Trash2,
    tip: "Radera det inringade (Delete)",
    help: "Tar bort dina drag och bilder inuti inringningen.",
  },
} satisfies Record<string, ToolHelp>;

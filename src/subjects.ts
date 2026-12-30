import { fileName, slug, SUBJECTS, yymmdd } from "./google/fileName";
import type { DriveLink, Notebook, NotebookIndexEntry } from "./types";

// Ämne, rubrik och datum på ett block. De ligger i Notebook.drive, som också ger filnamnet.

export interface Label {
  subject: string;
  name: string;
  /** ÅÅMMDD, tom när blocket inte har fått något ämne eller någon rubrik. */
  date: string;
}

export const NO_SUBJECT = "Utan ämne";
const LAST_SUBJECT = "themat.lastSubject";

export const capital = (s: string) => s.charAt(0).toLocaleUpperCase("sv") + s.slice(1);

/** Samma ämne, hur det än är skrivet. I ett filnamn kan bindestreck ha varit mellanslag. */
export const subjectKey = (s: string) => slug(s).replace(/-+/g, "-");

/** Ämnet som det sparas: ett färdigt ämne om det finns, annars texten som den skrevs. */
export function cleanSubject(s: string): string {
  const text = s.replace(/\s+/g, " ").trim();
  const key = subjectKey(text);
  return key ? (SUBJECTS.find((x) => subjectKey(x) === key) ?? text) : "";
}

/** 261230 → "30 dec." eller "30 dec. 2026". */
export function dateText(date: string, year: boolean): string {
  const m = /^(\d\d)(\d\d)(\d\d)$/.exec(date);
  if (!m) return "";
  const d = new Date(2000 + +m[1], +m[2] - 1, +m[3]);
  if (yymmdd(d) !== date) return ""; // Ingen riktig dag.
  return d.toLocaleDateString("sv-SE", { day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}) });
}

/** Dagen då eleven började i blocket: elevens äldsta på sidorna, annars i dag. */
export function startedOn(nb: Notebook): string {
  let first = Date.now();
  for (const p of nb.pages) for (const e of p.elements) if (e.meta.author === "student" && e.meta.createdAt > 0) first = Math.min(first, e.meta.createdAt);
  return yymmdd(new Date(first));
}

/** Blockets namn, som också blir namnet på filen i Drive och på mappen. */
export function titleOf({ subject, name, date }: Label): string {
  if (subject && name) return fileName(subject, date, name);
  if (subject) return `${slug(subject)}_${date}`;
  return name || `Block ${dateText(date, false)}`;
}

/** matte_261230_ekvationer → ämne, datum och rubrik. */
function fromTitle(title: string): Label | null {
  const m = /^([^_]+)_(\d{6})(?:_(.+))?$/.exec(title);
  if (!m || !dateText(m[2], false)) return null;
  const words = (s: string) => s.replace(/-/g, " ");
  return { subject: cleanSubject(words(m[1])), date: m[2], name: capital(words(m[3] ?? "")) };
}

/** Namn som appen har hittat på själv är ingen rubrik. */
const AUTO = /^(Mitt block|Block \d{1,2} \p{L}+\.?)$/u;

/**
 * Ämne och rubrik för en post i listan eller ett block. Listan i artefakten och
 * på servern har bara namnet (inget subject), och bara då läses de ur det. Annars
 * gäller Notebook.drive, och ett namn som eleven har valt är rubriken.
 */
export function labelOf(title: string, link?: Partial<Label>): Label {
  if (link?.subject === undefined) return fromTitle(title) ?? { subject: "", name: AUTO.test(title) ? "" : title, date: "" };
  const { subject, name = "", date = "" } = link;
  if (date && (title === titleOf({ subject, name, date }) || title === fileName(subject, date, name))) return { subject, name, date };
  return { subject, name: AUTO.test(title) ? "" : title, date };
}

/**
 * Ämne och rubrik för ett helt block. Utan Notebook.drive är namnet ett filnamn
 * bara när det börjar med ett färdigt ämne, så att "prov_260115" förblir elevens namn.
 */
export function blockLabel(nb: Pick<Notebook, "title" | "drive">): Label {
  if (nb.drive) return labelOf(nb.title, nb.drive);
  const file = fromTitle(nb.title);
  return file && SUBJECTS.includes(file.subject) ? file : labelOf(nb.title, { subject: "" });
}

/** Raden överst på första sidan. Tom när varken ämne eller rubrik är valt. */
export function headerOf(nb: Notebook): string {
  const { subject, name, date } = blockLabel(nb);
  if (!date || (!subject && !name)) return "";
  const short = name.length > 70 ? `${name.slice(0, 69).trimEnd()}…` : name;
  return [capital(subject), short, dateText(date, true)].filter(Boolean).join(" · ");
}

export function entryOf(nb: Pick<Notebook, "id" | "title" | "updatedAt" | "drive">): NotebookIndexEntry {
  const label = nb.drive ?? blockLabel(nb);
  // Tomma fält säger att blocket saknar ämne, så att namnet inte tolkas i listan.
  const { subject, name, date } = label.date ? label : { subject: "", name: "", date: "" };
  return { id: nb.id, title: nb.title, updatedAt: nb.updatedAt, subject, name, date };
}

/** Blockets namn i listan. Ämnet står redan i gruppens rubrik. */
export function entryText(e: NotebookIndexEntry): string {
  const { name, subject, date } = labelOf(e.title, e);
  if (!date || (!name && !subject)) return e.title;
  const day = dateText(date, date.slice(0, 2) !== yymmdd(new Date()).slice(0, 2));
  return name ? `${name} · ${day}` : `Block ${day}`;
}

/** Blocken efter ämne i bokstavsordning, och utan ämne sist. Det senaste först i varje grupp. */
export function grouped(index: NotebookIndexEntry[]): { subject: string; entries: NotebookIndexEntry[] }[] {
  const groups = new Map<string, { subject: string; entries: NotebookIndexEntry[] }>();
  for (const e of [...index].sort((a, b) => b.updatedAt - a.updatedAt)) {
    const { subject } = labelOf(e.title, e);
    const g = groups.get(subjectKey(subject)) ?? { subject, entries: [] };
    // Ett eget ämne som har lästs ur filnamnet har tappat stora bokstäver och bindestreck.
    if (subject === e.subject) g.subject = subject;
    g.entries.push(e);
    groups.set(subjectKey(subject), g);
  }
  return [...groups.values()].sort((a, b) => +!a.subject - +!b.subject || a.subject.localeCompare(b.subject, "sv"));
}

/** De färdiga ämnena, och de egna som används i något block. */
export function subjectChoices(index: NotebookIndexEntry[], current = ""): string[] {
  const own = grouped(index).map((g) => g.subject);
  const all = [...SUBJECTS, ...own, current].filter(Boolean);
  return all.filter((s, i) => all.findIndex((x) => subjectKey(x) === subjectKey(s)) === i);
}

export function lastSubject(index: NotebookIndexEntry[]): string {
  let last: string | null = null;
  try {
    last = localStorage.getItem(LAST_SUBJECT);
  } catch {
    /* ingen localStorage i artefakten */
  }
  if (last) return last;
  const recent = [...index].sort((a, b) => b.updatedAt - a.updatedAt).map((e) => labelOf(e.title, e).subject);
  return recent.find(Boolean) ?? "";
}

export function rememberSubject(subject: string): void {
  if (!subject) return;
  try {
    localStorage.setItem(LAST_SUBJECT, subject);
  } catch {
    /* ingen localStorage i artefakten */
  }
}

/** Ämne och rubrik från en dialog. Datumet sätts första gången och behålls. */
export function linkFor(nb: Notebook, subject: string, name: string): DriveLink {
  return { ...nb.drive, subject: cleanSubject(subject), name: name.trim(), date: nb.drive?.date || blockLabel(nb).date || startedOn(nb) };
}

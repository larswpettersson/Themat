// Artefaktversionen: ersätter idb-keyval. All lagring sker i den vuxna handledarens Google
// Drive via Google Drive-kopplingen i Claude. Varje block är en fil,
// "<namn>.themat.json", i mappen "Themat" under Min enhet (skapas vid behov).
// Block som ligger någon annanstans i Drive syns också och flyttar in i mappen
// nästa gång de sparas. Listan över block är de filer som finns i Drive, inget
// annat. Kopplingen kan inte skriva om innehållet i en fil, så varje sparning
// skapar en ny fil och lägger den förra i papperskorgen. Papperskorgen blir
// därmed också blockets versionshistorik (30 dagar). Radera lägger filen där.
//
// Appens nycklar: "notebooks" (listan) och "nb:<id>" (ett block). Blockets id i
// appen är Drive-filens id när det lästes in; ett nytt block får ett eget id.

import type { SoundFile } from "../../src/explain/soundFile";
import type { Notebook, NotebookIndexEntry } from "../../src/types";
import { cap } from "./claude";
import { call, contentInput, describe, download, DriveError, findFile, firstId, listSaved, pick, schema, themaFolder } from "./drive";

const MIME = "application/json";
/** Spara när det varit stilla så här länge efter en ändring… */
const QUIET = 8_000;
/** …men aldrig senare än så här länge efter första osparade ändringen. */
const MAX_WAIT = 45_000;
/** Över så här många tecken går blocket inte att skicka direkt i anropet (gränsen är 1 MiB). */
const INLINE_MAX = 900_000;

export type SaveState =
  | { kind: "idle" }
  | { kind: "pending" }
  | { kind: "saving" }
  | { kind: "saved"; at: number }
  | { kind: "error"; message: string };
let saveState: SaveState = { kind: "idle" };
const listeners = new Set<(s: SaveState) => void>();
function setState(s: SaveState) {
  saveState = s;
  listeners.forEach((l) => l(s));
}
export function onSaveState(l: (s: SaveState) => void): () => void {
  listeners.add(l);
  l(saveState);
  return () => listeners.delete(l);
}

/** Appens id → Drive-filens id (för block som skapats i den här sessionen). */
const fileOf = new Map<string, string>();
/** Id:n som är Drive-filer (från listan i Drive eller skapade här). */
const driveIds = new Set<string>();
const fileIdOf = (id: string) => fileOf.get(id) ?? (driveIds.has(id) ? id : null);

const fileName = (title: string) =>
  (title
    .replace(/[\\/:*?"<>|\n\r\t]/g, "-")
    .trim()
    .slice(0, 80) || "Block") + ".themat.json";

let fileArgsPromise: Promise<boolean> | null = null;
function fileArgs(): Promise<boolean> {
  fileArgsPromise ??= cap("mcp").then(
    (m) =>
      m
        ?.listTools()
        .then((l) => !!l.fileArgs)
        .catch(() => false) ?? false,
  );
  return fileArgsPromise;
}

async function writeNotebook(id: string, nb: Notebook): Promise<void> {
  const json = JSON.stringify({ ...nb, id });
  const big = json.length > INLINE_MAX;
  const files = await fileArgs();
  if (big && !files) {
    throw new DriveError(
      "Blocket är för stort för att sparas via Google Drive-kopplingen. Ta bort en stor bild eller dela upp blocket.",
    );
  }
  const data = big ? new Blob([json], { type: MIME }) : json;
  const s = await schema("create_file");
  const input = await contentInput("create_file", s, fileName(nb.title), MIME, data, files);
  const parentKey = pick(s, ["parentId", "parent_id"]);
  const folder = parentKey ? await themaFolder() : null;
  if (parentKey && folder) input[parentKey] = folder;
  const r = await call("create_file", input);
  const created = firstId(r).id;
  if (!created) throw new DriveError("Google Drive sa inte vilken fil som skapades.");
  const previous = fileIdOf(id);
  fileOf.set(id, created);
  driveIds.add(created);
  // Den förra versionen till papperskorgen. Misslyckas det finns blocket bara två gånger i listan.
  if (previous && previous !== created) {
    await trashFile(previous).catch((e) => console.warn("[drive] förra versionen låg kvar", e));
  }
}

async function readNotebook(id: string): Promise<Notebook | undefined> {
  const fileId = fileIdOf(id);
  if (!fileId) return undefined;
  const nb = JSON.parse(await download(undefined, fileId)) as Notebook;
  return { ...nb, id };
}

// Ljudet till ett explanogram ligger i en egen fil, så att det inte skickas om varje gång blocket sparas.
const isSound = (key: string) => key.startsWith("ljud-");
const soundName = (id: string) => `${id}.themat-ljud.json`;
/** Ljudfiler som skapats i den här sessionen: Drive kan behöva en stund innan de går att söka fram. */
const soundIds = new Map<string, string>();

async function writeSound(sound: SoundFile): Promise<void> {
  const json = JSON.stringify(sound);
  const big = json.length > INLINE_MAX;
  const files = await fileArgs();
  if (big && !files) throw new DriveError("Ljudet är för långt för Google Drive-kopplingen. Dela upp explanogrammet på två sidor.");
  const s = await schema("create_file");
  const input = await contentInput("create_file", s, soundName(sound.id), MIME, big ? new Blob([json], { type: MIME }) : json, files);
  const parentKey = pick(s, ["parentId", "parent_id"]);
  const folder = parentKey ? await themaFolder() : null;
  if (parentKey && folder) input[parentKey] = folder;
  const created = firstId(await call("create_file", input)).id;
  if (!created) throw new DriveError("Google Drive sa inte vilken fil som skapades.");
  soundIds.set(sound.id, created);
}

async function readSound(id: string): Promise<SoundFile | undefined> {
  const fileId = soundIds.get(id) ?? (await findFile(soundName(id)));
  return fileId ? (JSON.parse(await download(undefined, fileId, (o) => o.id === id && Array.isArray(o.parts))) as SoundFile) : undefined;
}

async function trashSound(id: string): Promise<void> {
  const fileId = soundIds.get(id) ?? (await findFile(soundName(id)));
  if (fileId) await trashFile(fileId);
}

async function trashFile(fileId: string): Promise<void> {
  const s = await schema("trash_file");
  const key = pick(s, ["fileId", "file_id", "id", "documentId"]) ?? "fileId";
  await call("trash_file", { [key]: fileId });
}

async function trash(id: string): Promise<void> {
  const fileId = fileIdOf(id);
  if (fileId) await trashFile(fileId); // annars aldrig sparat
}

async function listIndex(): Promise<NotebookIndexEntry[]> {
  const files = await listSaved();
  files.forEach((f) => driveIds.add(f.id));
  return files.map((f) => ({
    id: f.id,
    title: f.name.replace(/\.themat\.json$/, ""),
    updatedAt: Date.parse(f.modifiedTime) || 0,
  }));
}

// --- Sparkö: en skrivning i taget per block, bara det senaste innehållet ---
// Varje sparning blir en ny fil, så det sparas när det varit stilla en stund
// (eller senast efter MAX_WAIT), och direkt när appen stängs eller göms.
const pending = new Map<string, Notebook>();
const running = new Set<string>();
const timers = new Map<string, { quiet: number; max: number }>();
/** Senaste innehållet per block, så att get() direkt efter set() ger det nya. */
const latest = new Map<string, Notebook | undefined>();

function schedule(id: string) {
  const t = timers.get(id);
  if (t) clearTimeout(t.quiet);
  const quiet = window.setTimeout(() => flush(id), QUIET);
  const max = t?.max ?? window.setTimeout(() => flush(id), MAX_WAIT);
  timers.set(id, { quiet, max });
}

function flush(id: string) {
  const t = timers.get(id);
  if (t) {
    clearTimeout(t.quiet);
    clearTimeout(t.max);
    timers.delete(id);
  }
  void pump(id);
}

function flushAll() {
  [...pending.keys()].forEach(flush);
}
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushAll();
  });
  window.addEventListener("pagehide", flushAll);
}

async function pump(id: string) {
  if (running.has(id)) return;
  running.add(id);
  try {
    while (pending.has(id)) {
      const nb = pending.get(id)!;
      pending.delete(id);
      setState({ kind: "saving" });
      try {
        await writeNotebook(id, nb);
        setState(pending.size ? { kind: "pending" } : { kind: "saved", at: Date.now() });
      } catch (e) {
        console.error("[drive] kunde inte spara", e);
        setState({ kind: "error", message: describe(e).message });
      }
    }
  } finally {
    running.delete(id);
  }
  // Ändringar som kom under skrivningen väntar på nästa stilla stund.
  if (pending.has(id) && !timers.has(id)) schedule(id);
}

const isNb = (key: string) => key.startsWith("nb:");
const idOf = (key: string) => key.slice(3);

export async function get<T = unknown>(key: string): Promise<T | undefined> {
  if (key === "notebooks") {
    try {
      return (await listIndex()) as T;
    } catch (e) {
      setState({ kind: "error", message: describe(e).message });
      return [] as T;
    }
  }
  if (isSound(key)) return (await readSound(key)) as T | undefined;
  if (!isNb(key)) return undefined;
  const id = idOf(key);
  if (latest.has(id)) return latest.get(id) as T | undefined;
  try {
    const nb = await readNotebook(id);
    latest.set(id, nb);
    return nb as T;
  } catch (e) {
    setState({ kind: "error", message: describe(e).message });
    return undefined;
  }
}

export async function set(key: string, value: unknown): Promise<void> {
  if (isSound(key)) return writeSound(value as SoundFile);
  if (!isNb(key)) return; // listan kommer från Drive, den sparas inte separat
  const id = idOf(key);
  latest.set(id, value as Notebook);
  pending.set(id, value as Notebook);
  if (saveState.kind !== "saving") setState({ kind: "pending" });
  schedule(id);
}

export async function del(key: string): Promise<void> {
  if (isSound(key)) return trashSound(key);
  if (!isNb(key)) return;
  const id = idOf(key);
  pending.delete(id);
  const t = timers.get(id);
  if (t) {
    clearTimeout(t.quiet);
    clearTimeout(t.max);
    timers.delete(id);
  }
  latest.set(id, undefined);
  // Vänta in en pågående sparning, så att en ny fil inte skapas efter raderingen.
  while (running.has(id)) await new Promise((r) => setTimeout(r, 100));
  try {
    await trash(id);
  } catch (e) {
    setState({ kind: "error", message: describe(e).message });
    throw e;
  }
}

// Artefaktversionen: ersätter idb-keyval. All lagring sker i elevens Google
// Drive via Google Drive-kopplingen i Claude. Varje block är en fil,
// "<namn>.themat.json". Listan över block är de filer som finns i Drive, inget
// annat. Radera lägger filen i Drives papperskorg (kvar i 30 dagar), och äldre
// versioner av en fil finns under "Hantera versioner" i Drive.
//
// Appens nycklar: "notebooks" (listan) och "nb:<id>" (ett block). Blockets id i
// appen är Drive-filens id; ett nytt block får ett eget id tills filen skapats.

import type { Notebook, NotebookIndexEntry } from "../../src/types";
import { cap } from "./claude";
import {
  call,
  contentInput,
  describe,
  DriveError,
  findNotebook,
  firstId,
  listSaved,
  pick,
  schema,
  texts,
} from "./drive";

const MIME = "application/json";
/** Minst så här lång tid mellan två sparningar av samma block. */
const MIN_INTERVAL = 3000;
/** Över så här många tecken går blocket inte att skicka direkt i anropet (gränsen är 1 MiB). */
const INLINE_MAX = 900_000;

export type SaveState =
  | { kind: "idle" }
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
/** Filnamnet som senast skrevs, så att namnbyten skickas bara när de behövs. */
const nameOf = new Map<string, string>();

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
  const name = fileName(nb.title);
  const big = json.length > INLINE_MAX;
  const files = await fileArgs();
  if (big && !files) {
    throw new DriveError(
      "Blocket är för stort för att sparas via Google Drive-kopplingen. Ta bort en stor bild eller dela upp blocket.",
    );
  }
  const data = big ? new Blob([json], { type: MIME }) : json;
  const fileId = fileIdOf(id); // null: nytt block utan fil än
  if (!fileId) {
    const r = await call(
      "create_file",
      await contentInput("create_file", await schema("create_file"), name, MIME, data, files),
    );
    const created = firstId(r).id;
    if (!created) throw new DriveError("Google Drive sa inte vilken fil som skapades.");
    fileOf.set(id, created);
    driveIds.add(created);
  } else {
    const s = await schema("update_file");
    const idKey = pick(s, ["fileId", "file_id", "id", "documentId"]) ?? "fileId";
    const input = await contentInput("update_file", s, nameOf.get(id) === name ? null : name, MIME, data, files);
    await call("update_file", { [idKey]: fileId, ...input });
  }
  nameOf.set(id, name);
}

async function readNotebook(id: string): Promise<Notebook | undefined> {
  const fileId = fileIdOf(id);
  if (!fileId) return undefined;
  const s = await schema("read_file_content");
  const key = pick(s, ["fileId", "file_id", "id", "documentId", "document_id"]) ?? "fileId";
  const r = await call("read_file_content", { [key]: fileId });
  const json = findNotebook(r.structuredContent) ?? findNotebook(texts(r)) ?? findNotebook(r.payload);
  if (!json) throw new DriveError("Filen i Drive innehåll inget block som gick att läsa.");
  const nb = JSON.parse(json) as Notebook;
  nameOf.set(id, fileName(nb.title));
  return { ...nb, id };
}

async function trash(id: string): Promise<void> {
  const fileId = fileIdOf(id);
  if (!fileId) return; // aldrig sparat
  const s = await schema("trash_file");
  const key = pick(s, ["fileId", "file_id", "id", "documentId"]) ?? "fileId";
  await call("trash_file", { [key]: fileId });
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
const pending = new Map<string, Notebook>();
const running = new Set<string>();
/** Senaste innehållet per block, så att get() direkt efter set() ger det nya. */
const latest = new Map<string, Notebook | undefined>();

async function pump(id: string) {
  if (running.has(id)) return;
  running.add(id);
  try {
    while (pending.has(id)) {
      const nb = pending.get(id)!;
      pending.delete(id);
      const started = Date.now();
      setState({ kind: "saving" });
      try {
        await writeNotebook(id, nb);
        if (!pending.size) setState({ kind: "saved", at: Date.now() });
      } catch (e) {
        console.error("[drive] kunde inte spara", e);
        setState({ kind: "error", message: describe(e).message });
      }
      const wait = MIN_INTERVAL - (Date.now() - started);
      if (pending.has(id) && wait > 0) await new Promise((r) => setTimeout(r, wait));
    }
  } finally {
    running.delete(id);
  }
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
  if (!isNb(key)) return; // listan kommer från Drive, den sparas inte separat
  const id = idOf(key);
  latest.set(id, value as Notebook);
  pending.set(id, value as Notebook);
  void pump(id);
}

export async function del(key: string): Promise<void> {
  if (!isNb(key)) return;
  const id = idOf(key);
  pending.delete(id);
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

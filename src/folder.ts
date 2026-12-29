import { get as idbGet, set as idbSet } from "idb-keyval";
import type { Notebook, Page } from "./types";
import { soundIds, type SoundFile } from "./explain/soundFile";
import { storage } from "./lib/storage";
import { decodePage, encodePage, type StoredPage } from "./notebookFormat";

// Synk mot en mapp på datorn (på en Chromebook kan det vara en mapp i Google
// Drive). Varje block blir en egen mapp och varje sida en egen fil:
//
//   Themat/
//     matte_261214_ekvationer/
//       block.json      titel, omgång m.m. och listan över sidfiler
//       sida-1.json     sidans drag, uppgiftsbilder och tips
//       sida-2.json
//       ljud-….json     ljudet till ett explanogram
//
// Bygger på File System Access API (Chrome). Mappens "handtag" sparas i
// IndexedDB; Chrome kan behöva fråga om lov igen efter en omstart.

const HANDLE_KEY = "folder";
const MAP_KEY = "folderMap";
const BLOCK_FILE = "block.json";
const pageFile = (i: number) => `sida-${i + 1}.json`;

type Mode = { mode: "readwrite" };
export interface DirHandle extends FileSystemDirectoryHandle {
  queryPermission(o: Mode): Promise<PermissionState>;
  requestPermission(o: Mode): Promise<PermissionState>;
}

interface BlockMeta {
  format: "themat-block";
  version: 1;
  id: string;
  title: string;
  updatedAt: number;
  round: number;
  lastAskAt: number;
  drive?: Notebook["drive"];
  pages: string[];
}

export interface FolderBlock {
  dir: string;
  meta: BlockMeta;
}

export const folderSupported = (): boolean => typeof window !== "undefined" && "showDirectoryPicker" in window;

export async function pickFolder(): Promise<DirHandle | null> {
  const picker = (window as unknown as { showDirectoryPicker(o: { id: string; mode: string }): Promise<DirHandle> })
    .showDirectoryPicker;
  try {
    const h = await picker({ id: "themat", mode: "readwrite" });
    await idbSet(HANDLE_KEY, h);
    await idbSet(MAP_KEY, {}); // ny mapp: inga block är synkade dit än
    return h;
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") return null;
    throw e;
  }
}

export async function savedFolder(): Promise<DirHandle | undefined> {
  return (await idbGet(HANDLE_KEY)) as DirHandle | undefined;
}

export async function forgetFolder(): Promise<void> {
  await idbSet(HANDLE_KEY, undefined);
  await idbSet(MAP_KEY, {});
  written.clear();
}

/** true om appen får skriva i mappen. Med ask=true frågar Chrome (kräver ett klick). */
export async function hasPermission(h: DirHandle, ask: boolean): Promise<boolean> {
  const mode: Mode = { mode: "readwrite" };
  if ((await h.queryPermission(mode)) === "granted") return true;
  return ask && (await h.requestPermission(mode)) === "granted";
}

/** Mappnamn av blockets titel. Tecken som inte får finnas i filnamn byts mot "-". */
export function dirName(title: string): string {
  const s = title
    .replace(/[\\/:*?"<>|]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "");
  return s.slice(0, 80) || "block";
}

/** Var varje block (id) ligger i mappen. Ett id här betyder "har synkats". */
async function loadMap(): Promise<Record<string, string>> {
  return ((await idbGet(MAP_KEY)) as Record<string, string> | undefined) ?? {};
}

export async function syncedIds(): Promise<Set<string>> {
  return new Set(Object.keys(await loadMap()));
}

async function readJson<T>(dir: FileSystemDirectoryHandle, name: string): Promise<T | null> {
  try {
    const file = await (await dir.getFileHandle(name)).getFile();
    return JSON.parse(await file.text()) as T;
  } catch {
    return null;
  }
}

async function writeJson(dir: FileSystemDirectoryHandle, name: string, data: unknown): Promise<void> {
  const fh = await dir.getFileHandle(name, { create: true });
  const w = await fh.createWritable();
  await w.write(JSON.stringify(data));
  await w.close();
}

async function removeQuiet(dir: FileSystemDirectoryHandle, name: string, recursive = false): Promise<void> {
  try {
    await dir.removeEntry(name, { recursive });
  } catch {
    // finns inte: inget att ta bort
  }
}

/** Alla block i mappen (undermappar med en giltig block.json). */
export async function listBlocks(root: DirHandle): Promise<FolderBlock[]> {
  const out: FolderBlock[] = [];
  for await (const entry of root.values()) {
    if (entry.kind !== "directory") continue;
    const meta = await readJson<BlockMeta>(entry as FileSystemDirectoryHandle, BLOCK_FILE);
    if (meta?.format === "themat-block" && meta.id && Array.isArray(meta.pages)) out.push({ dir: entry.name, meta });
  }
  return out;
}

export async function readBlock(root: DirHandle, b: FolderBlock): Promise<Notebook> {
  const dir = await root.getDirectoryHandle(b.dir);
  const pages: Page[] = [];
  for (const name of b.meta.pages) {
    const p = await readJson<StoredPage | Page>(dir, name);
    if (p && Array.isArray(p.elements)) pages.push(decodePage(p));
  }
  if (pages.length === 0) pages.push({ id: crypto.randomUUID(), elements: [] });
  const { id, title, updatedAt, round, lastAskAt, drive } = b.meta;
  const map = await loadMap();
  map[id] = b.dir;
  await idbSet(MAP_KEY, map);
  const nb: Notebook = { id, title, updatedAt, round: round ?? 0, lastAskAt: lastAskAt ?? 0, drive, pages };
  for (const s of soundIds(nb)) {
    if (await storage.loadSound(s)) continue;
    const sound = await readJson<SoundFile>(dir, `${s}.json`);
    if (sound) await storage.saveSound(sound);
  }
  return nb;
}

/** Senast skrivna sidor per block, så att bara ändrade sidor skrivs om. */
const written = new Map<string, { dir: string; pages: Page[] }>();

/** Skriver blocket till sin mapp. Byter mappnamn om titeln har ändrats. */
export async function writeBlock(root: DirHandle, nb: Notebook): Promise<void> {
  const map = await loadMap();
  const oldDir = map[nb.id];
  let name = dirName(nb.title);
  // Ett annat block kan redan heta så: lägg till (2), (3) …
  for (let n = 2; ; n++) {
    const taken = Object.entries(map).some(([id, d]) => d === name && id !== nb.id);
    let foreign = false;
    if (!taken && name !== oldDir) {
      try {
        const existing = await root.getDirectoryHandle(name);
        const meta = await readJson<BlockMeta>(existing, BLOCK_FILE);
        foreign = !!meta && meta.id !== nb.id;
      } catch {
        foreign = false;
      }
    }
    if (!taken && !foreign) break;
    name = `${dirName(nb.title)} (${n})`;
  }

  const dir = await root.getDirectoryHandle(name, { create: true });
  const prev = written.get(nb.id);
  const sameDir = prev?.dir === name;
  for (let i = 0; i < nb.pages.length; i++) {
    if (sameDir && prev.pages[i] === nb.pages[i]) continue; // oförändrad sida
    await writeJson(dir, pageFile(i), encodePage(nb.pages[i]));
  }
  if (sameDir) for (let i = nb.pages.length; i < prev.pages.length; i++) await removeQuiet(dir, pageFile(i));

  // Ett ljud ändras aldrig: ett nytt ljud får ett nytt id.
  const sounds = soundIds(nb);
  const before = sameDir ? prev.pages.flatMap((p) => p.explain?.audio ?? []) : [];
  for (const id of sounds) {
    if (before.includes(id)) continue;
    const sound = await storage.loadSound(id);
    if (sound) await writeJson(dir, `${id}.json`, sound);
  }
  for (const id of before) if (!sounds.includes(id)) await removeQuiet(dir, `${id}.json`);

  const meta: BlockMeta = {
    format: "themat-block",
    version: 1,
    id: nb.id,
    title: nb.title,
    updatedAt: nb.updatedAt,
    round: nb.round,
    lastAskAt: nb.lastAskAt,
    drive: nb.drive,
    pages: nb.pages.map((_, i) => pageFile(i)),
  };
  await writeJson(dir, BLOCK_FILE, meta);
  written.set(nb.id, { dir: name, pages: nb.pages });

  if (oldDir && oldDir !== name) await removeQuiet(root, oldDir, true);
  if (oldDir !== name) {
    map[nb.id] = name;
    await idbSet(MAP_KEY, map);
  }
}

export async function removeBlock(root: DirHandle, id: string): Promise<void> {
  const map = await loadMap();
  if (map[id]) await removeQuiet(root, map[id], true);
  delete map[id];
  written.delete(id);
  await idbSet(MAP_KEY, map);
}

/** Glöm att ett block har synkats (t.ex. när det raderats i mappen). */
export async function forgetBlock(id: string): Promise<void> {
  const map = await loadMap();
  delete map[id];
  written.delete(id);
  await idbSet(MAP_KEY, map);
}

import { decodeNotebook, encodeNotebook, type StoredNotebook } from "../notebookFormat";
import type { Notebook } from "../types";

/*
 * Ljudet till ett explanogram: en egen fil bredvid blocket, så att det inte
 * skickas om varje gång blocket sparas. När ett block sparas som fil följer
 * ljuden med inuti, i fältet "sounds". Ingen DOM här.
 */

/** Ljudfilen. id börjar alltid med "ljud-". */
export interface SoundFile {
  id: string;
  /** ai = skapad röst, som märks ut i spelaren. */
  kind: "ai" | "recorded";
  /** Rösten som visas för den som lyssnar. */
  voice: string;
  /** En fras per ljud, MP3 som base64. ms = längden. */
  parts: { text: string; mp3: string; ms: number }[];
}

/** Blocket som fil, med ljuden inuti. */
export type NotebookFile = StoredNotebook & { sounds?: SoundFile[] };

export const newSoundId = (): string => `ljud-${crypto.randomUUID()}`;

/** Blockets ljudfiler. Två sidor kan dela ett ljud, om drag har flyttats mellan dem. */
export const soundIds = (nb: Notebook): string[] => [...new Set(nb.pages.flatMap((p) => p.explain?.audio ?? []))];

/** Blocket som fil. Ett ljud som inte finns längre utelämnas. */
export async function packNotebook(nb: Notebook, load: (id: string) => Promise<SoundFile | undefined>): Promise<NotebookFile> {
  const sounds = (await Promise.all(soundIds(nb).map(load))).filter((s) => s !== undefined);
  return { ...encodeNotebook(nb), ...(sounds.length ? { sounds } : {}) };
}

/** Dela upp en fil i blocket och ljuden. Ljuden får nya id:n: två kopior av ett block delar aldrig ljudfil. */
export function unpackNotebook(raw: NotebookFile | Notebook): { nb: Notebook; sounds: SoundFile[] } {
  const { sounds = [], ...rest } = raw as NotebookFile;
  const nb = decodeNotebook(rest);
  const used = new Set(soundIds(nb));
  const ids = new Map(sounds.filter((s) => used.has(s.id) && Array.isArray(s.parts)).map((s) => [s.id, newSoundId()]));
  if (!ids.size) return { nb, sounds: [] };
  return {
    nb: {
      ...nb,
      pages: nb.pages.map((p) => (p.explain?.audio && ids.has(p.explain.audio) ? { ...p, explain: { ...p.explain, audio: ids.get(p.explain.audio) } } : p)),
    },
    sounds: sounds.flatMap((s) => (ids.has(s.id) ? { ...s, id: ids.get(s.id)! } : [])),
  };
}

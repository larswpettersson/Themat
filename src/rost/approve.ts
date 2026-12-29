import { del, set, update } from "idb-keyval";
import { tellNewSound } from "../explain/newSound";
import type { SoundFile } from "../explain/soundFile";
import { INDEX_KEY, nbKey } from "../lib/adapters/localStorage";
import type { StoredNotebook } from "../notebookFormat";
import type { Notebook, NotebookIndexEntry } from "../types";

/**
 * Koppla ett godkänt ljud till en sida i ett block som ligger i webbläsaren,
 * eller ta bort sidans ljud (null).
 * Bara hänvisningen till ljudet byts, i en och samma transaktion, så att det som
 * ritas i en annan flik samtidigt inte försvinner.
 */
export async function attachSound(blockId: string, pageId: string, sound: SoundFile | null): Promise<void> {
  if (sound) await set(sound.id, sound);
  const updatedAt = Date.now();
  let old: string | undefined;
  let used = false;
  let found = false;
  await update<StoredNotebook | Notebook>(nbKey(blockId), (nb) => {
    const pages = nb?.pages.map((p) => {
      if (p.id !== pageId || !p.explain) return p;
      found = true;
      old = p.explain.audio;
      return { ...p, explain: { ...p.explain, audio: sound?.id, updatedAt } };
    });
    used = !!pages?.some((p) => p.explain?.audio === old);
    return (found ? { ...nb, updatedAt, pages } : nb) as StoredNotebook;
  });
  if (!found) {
    if (sound) await del(sound.id);
    throw new Error("Sidan finns inte kvar i blocket.");
  }
  await update<NotebookIndexEntry[]>(INDEX_KEY, (list) => (list ?? []).map((e) => (e.id === blockId ? { ...e, updatedAt } : e)));
  tellNewSound({ blockId, pageId, audio: sound?.id });
  if (old && !used) await del(old).catch((e) => console.warn("[ljud] det gamla ljudet låg kvar", e));
}

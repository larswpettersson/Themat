import { del, get as idbGet, set as idbSet } from "idb-keyval";
import { decodeNotebook, encodeNotebook } from "../../notebookFormat";
import { unpackNotebook, type NotebookFile, type SoundFile } from "../../explain/soundFile";
import type { Notebook, NotebookIndexEntry } from "../../types";
import type { StorageAdapter } from "../ports/storage";

export const INDEX_KEY = "notebooks";
export const nbKey = (id: string) => `nb:${id}`;

/**
 * Blocken i webbläsaren (IndexedDB), i det kompakta filformatet. Artefakten och
 * versionen utan Google byter ut idb-keyval i sina byggen.
 */
export class LocalStorageAdapter implements StorageAdapter {
  private moving = new Map<string, Promise<Notebook>>();

  async list(): Promise<NotebookIndexEntry[] | undefined> {
    return (await idbGet(INDEX_KEY)) as NotebookIndexEntry[] | undefined;
  }
  saveList(index: NotebookIndexEntry[]): Promise<void> {
    return idbSet(INDEX_KEY, index);
  }
  async load(id: string): Promise<Notebook | undefined> {
    const raw = (await idbGet(nbKey(id))) as NotebookFile | Notebook | undefined;
    if (!raw) return undefined;
    if (!(raw as NotebookFile).sounds) return decodeNotebook(raw);
    // Läses blocket två gånger samtidigt får ljuden ändå bara flytta en gång.
    let move = this.moving.get(id);
    if (!move) this.moving.set(id, (move = this.moveSounds(raw).finally(() => this.moving.delete(id))));
    return move;
  }
  /** En fil med ljud som lagts direkt i Drive-mappen: ljuden flyttar till egna filer. */
  private async moveSounds(raw: NotebookFile | Notebook): Promise<Notebook> {
    const { nb, sounds } = unpackNotebook(raw);
    try {
      for (const s of sounds) await this.saveSound(s);
      await this.save(nb);
      return nb;
    } catch (e) {
      // Låt ljuden ligga kvar i blocket, så att inget går förlorat.
      console.warn("[ljud] kunde inte flyttas ut ur blocket", e);
      return decodeNotebook(raw);
    }
  }
  save(nb: Notebook): Promise<void> {
    return idbSet(nbKey(nb.id), encodeNotebook(nb));
  }
  remove(id: string): Promise<void> {
    return del(nbKey(id));
  }
  loadSound(id: string): Promise<SoundFile | undefined> {
    return idbGet(id);
  }
  saveSound(sound: SoundFile): Promise<void> {
    return idbSet(sound.id, sound);
  }
  removeSound(id: string): Promise<void> {
    return del(id);
  }
}

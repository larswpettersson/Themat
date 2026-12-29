import { del, get as idbGet, set as idbSet } from "idb-keyval";
import { decodeNotebook, encodeNotebook, type StoredNotebook } from "../../notebookFormat";
import type { Notebook, NotebookIndexEntry } from "../../types";
import type { StorageAdapter } from "../ports/storage";

const INDEX_KEY = "notebooks";
const nbKey = (id: string) => `nb:${id}`;

/**
 * Blocken i webbläsaren (IndexedDB), i det kompakta filformatet. Artefakten och
 * versionen utan Google byter ut idb-keyval i sina byggen.
 */
export class LocalStorageAdapter implements StorageAdapter {
  async list(): Promise<NotebookIndexEntry[] | undefined> {
    return (await idbGet(INDEX_KEY)) as NotebookIndexEntry[] | undefined;
  }
  saveList(index: NotebookIndexEntry[]): Promise<void> {
    return idbSet(INDEX_KEY, index);
  }
  async load(id: string): Promise<Notebook | undefined> {
    const raw = (await idbGet(nbKey(id))) as StoredNotebook | Notebook | undefined;
    return raw ? decodeNotebook(raw) : undefined;
  }
  save(nb: Notebook): Promise<void> {
    return idbSet(nbKey(nb.id), encodeNotebook(nb));
  }
  remove(id: string): Promise<void> {
    return del(nbKey(id));
  }
}

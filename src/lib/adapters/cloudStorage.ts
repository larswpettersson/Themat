import { decodeNotebook, encodeNotebook, type StoredNotebook } from "../../notebookFormat";
import type { SoundFile } from "../../explain/soundFile";
import type { Notebook, NotebookIndexEntry } from "../../types";
import { UnreadableError, type SaveTrouble, type StorageAdapter } from "../ports/storage";

const urlOf = (id: string) => `/api/notebooks/${encodeURIComponent(id)}`;
const soundUrl = (id: string) => `/api/sounds/${encodeURIComponent(id)}`;
const entryOf = (nb: StoredNotebook): NotebookIndexEntry => ({ id: nb.id, title: nb.title, updatedAt: nb.updatedAt });

/** Ett streck utan punkter skulle stoppa hela appen när sidan ritas. */
function drawable(nb: Notebook): Notebook {
  const strokes = nb.pages.flatMap((p) => [...p.elements.filter((e) => e.type === "stroke"), ...(p.erased ?? [])]);
  if (!nb.pages.length || strokes.some((s) => !s.points?.length || !s.bbox)) throw new Error("Trasigt innehåll");
  return nb;
}

/**
 * Blocken på servern. Det senaste läget av varje block väntar i en kö tills
 * servern har tagit emot det, så att ett avbrott på nätet inte tappar något
 * medan fliken är öppen.
 */
export class CloudStorageAdapter implements StorageAdapter {
  private waiting = new Map<string, StoredNotebook>();
  private sending = new Map<string, Promise<void>>();
  /** Block som håller på att raderas: inget skickas förrän servern har svarat. */
  private removing = new Set<string>();
  private retry: ReturnType<typeof setTimeout> | undefined;
  private trouble: SaveTrouble | null = null;
  private tell: (trouble: SaveTrouble | null) => void = () => {};
  private readonly retryMs: number;

  constructor(retryMs = 4000) {
    this.retryMs = retryMs;
    if (typeof window === "undefined") return;
    window.addEventListener("beforeunload", (e) => {
      if (!this.waiting.size) return;
      e.preventDefault();
      // Äldre webbläsare frågar bara om det här också är satt.
      e.returnValue = true;
    });
  }

  onTrouble(tell: (trouble: SaveTrouble | null) => void) {
    this.tell = tell;
  }

  async list(): Promise<NotebookIndexEntry[]> {
    const res = await fetch("/api/notebooks");
    if (!res.ok) throw new Error(`Servern svarade ${res.status}`);
    const saved = ((await res.json()) as { notebooks: NotebookIndexEntry[] }).notebooks;
    return [...saved.filter((e) => !this.waiting.has(e.id)), ...[...this.waiting.values()].map(entryOf)];
  }

  // Servern gör listan av blocken den har.
  async saveList(): Promise<void> {}

  async load(id: string): Promise<Notebook | undefined> {
    const newest = this.waiting.get(id);
    if (newest) return decodeNotebook(newest);
    const res = await fetch(urlOf(id));
    if (res.status === 404) return undefined;
    if (!res.ok) throw new Error(`Servern svarade ${res.status}`);
    // Bryts nätet mitt i är det ett vanligt fel. Bara innehållet räknas som oläsligt.
    const text = await res.text();
    try {
      return drawable(decodeNotebook(JSON.parse(text) as StoredNotebook));
    } catch (e) {
      throw new UnreadableError("Blocket gick inte att läsa", { cause: e });
    }
  }

  async save(nb: Notebook): Promise<void> {
    this.waiting.set(nb.id, encodeNotebook(nb));
    await this.send(nb.id);
  }

  async remove(id: string): Promise<void> {
    const unsaved = this.waiting.get(id);
    this.waiting.delete(id);
    this.removing.add(id);
    // En sparning som är på väg skulle annars skapa blocket igen.
    await this.sending.get(id);
    try {
      const res = await fetch(urlOf(id), { method: "DELETE" });
      if (!res.ok && res.status !== 404) throw new Error(`Servern svarade ${res.status}`);
      // Det som ritades medan raderingen pågick hör till det raderade blocket.
      this.waiting.delete(id);
    } catch (e) {
      // Blocket är kvar, och då även det som inte hann sparas.
      if (unsaved && !this.waiting.has(id)) this.waiting.set(id, unsaved);
      if (this.waiting.size) this.later();
      throw e;
    } finally {
      this.removing.delete(id);
    }
    if (!this.waiting.size) this.report(null);
  }

  async loadSound(id: string): Promise<SoundFile | undefined> {
    const res = await fetch(soundUrl(id));
    if (res.status === 404) return undefined;
    if (!res.ok) throw new Error(`Servern svarade ${res.status}`);
    return (await res.json()) as SoundFile;
  }

  async saveSound(sound: SoundFile): Promise<void> {
    const res = await fetch(soundUrl(sound.id), { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(sound) });
    if (!res.ok) throw new Error(`Servern svarade ${res.status}`);
  }

  async removeSound(id: string): Promise<void> {
    const res = await fetch(soundUrl(id), { method: "DELETE" });
    if (!res.ok && res.status !== 404) throw new Error(`Servern svarade ${res.status}`);
  }

  /** Ett anrop i taget för varje block, så att ett äldre läge aldrig skrivs sist. */
  private send(id: string): Promise<void> {
    if (this.removing.has(id)) return Promise.resolve();
    const running = this.sending.get(id);
    if (running) return running;
    const run = this.sendAll(id).finally(() => this.sending.delete(id));
    this.sending.set(id, run);
    return run;
  }

  private async sendAll(id: string): Promise<void> {
    for (let nb = this.waiting.get(id); nb; nb = this.waiting.get(id)) {
      let status = 0;
      try {
        const res = await fetch(urlOf(id), { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(nb) });
        status = res.status;
      } catch {
        /* inget nät */
      }
      if (status >= 200 && status < 300) {
        if (this.waiting.get(id) === nb) this.waiting.delete(id);
        if (!this.waiting.size) this.report(null);
        continue;
      }
      // Tar servern inte emot blocket hjälper det inte att försöka igen med samma innehåll.
      const rejected = status >= 400 && status < 500 && status !== 408 && status !== 429;
      this.report(rejected ? "rejected" : "offline");
      if (!rejected) this.later();
      return;
    }
  }

  private later() {
    clearTimeout(this.retry);
    this.retry = setTimeout(() => {
      for (const id of this.waiting.keys()) void this.send(id);
    }, this.retryMs);
  }

  private report(trouble: SaveTrouble | null) {
    if (trouble === this.trouble) return;
    this.trouble = trouble;
    this.tell(trouble);
  }
}

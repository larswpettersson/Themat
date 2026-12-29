import type { Notebook } from "./types";
import { packNotebook } from "./explain/soundFile";
import { storage } from "./lib/storage";

export const FILE_EXT = ".themat.json";

type SavePicker = (opts: {
  suggestedName: string;
  types: { description: string; accept: Record<string, string[]> }[];
}) => Promise<{ createWritable(): Promise<{ write(b: Blob): Promise<void>; close(): Promise<void> }> }>;

/**
 * Spara blocket som fil. I Chrome öppnas Filer-rutan, där man kan välja
 * Google Drive (på en Chromebook finns Drive med där). Annars hamnar filen
 * i Hämtade filer. Returnerar false om man avbröt.
 */
export async function saveNotebookFile(nb: Notebook, baseName: string, load = (id: string) => storage.loadSound(id)): Promise<boolean> {
  const blob = new Blob([JSON.stringify(await packNotebook(nb, load))], { type: "application/json" });
  const name = baseName + FILE_EXT;
  const picker = (window as unknown as { showSaveFilePicker?: SavePicker }).showSaveFilePicker;
  if (picker) {
    try {
      const handle = await picker({
        suggestedName: name,
        types: [{ description: "Themat-block", accept: { "application/json": [".json"] } }],
      });
      const w = await handle.createWritable();
      await w.write(blob);
      await w.close();
      return true;
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return false;
      // Andra fel (t.ex. spärrat av skolan): fall tillbaka på vanlig nedladdning.
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}

export function isNotebookFile(file: File): boolean {
  return file.name.endsWith(".json") || file.type === "application/json";
}

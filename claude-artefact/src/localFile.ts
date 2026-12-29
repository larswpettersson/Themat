// Artefaktversionen: filer sparas via Claudes nedladdningsruta (downloads).
import type { Notebook } from "../../src/types";
import { packNotebook } from "../../src/explain/soundFile";
import { storage } from "../../src/lib/storage";
import { cap, errorCode } from "./claude";

export const FILE_EXT = ".themat.json";

export async function saveNotebookFile(nb: Notebook, baseName: string): Promise<boolean> {
  const downloads = await cap("downloads");
  if (!downloads) throw new Error("Det går inte att spara filer härifrån. Blocket finns kvar i ditt Claude-konto.");
  try {
    await downloads.save({ filename: baseName + FILE_EXT, data: JSON.stringify(await packNotebook(nb, (id) => storage.loadSound(id))) });
    return true;
  } catch (e) {
    const code = errorCode(e);
    if (code === "declined") return false;
    if (code === "host_unavailable")
      throw new Error("Appen kan inte spara filer. Öppna Themat i en webbläsare för att spara som fil.");
    if (code === "rate_limited") throw new Error("En sparruta är redan öppen. Försök igen om en stund.");
    throw new Error("Filen kunde inte sparas.");
  }
}

export function isNotebookFile(file: File): boolean {
  return file.name.endsWith(".json") || file.type === "application/json";
}

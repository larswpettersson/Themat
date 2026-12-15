// Det som skiljer webbappen från artefaktversionen (claude-artefact/).
// Artefaktbygget byter ut den här filen mot claude-artefact/src/platform.ts.

/** true i artefaktversionen som körs inuti Claude. */
export const ARTEFACT: boolean = false;

/** Visar om blocket är sparat (bara i artefakten, där allt sparas i Google Drive). */
export function SaveStatus(): null {
  return null;
}

/** Ja/nej-fråga. I artefakten finns ingen confirm(), där visas en egen ruta. */
export async function confirmDialog(message: string): Promise<boolean> {
  return confirm(message);
}

/** Fråga efter en text. null om man avbryter. */
export async function promptDialog(message: string, value = ""): Promise<string | null> {
  return prompt(message, value);
}

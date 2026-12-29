// Versionen utan Google (vite.utan-google.config.ts) byter ut src/platform.ts mot den
// här filen. Allt annat är som i webbappen.

/** true i artefaktversionen som körs inuti Claude. */
export const ARTEFACT: boolean = false;

/** false i versionen utan Google: inget Spara i Google Docs, Från Drive eller klient-ID. */
export const GOOGLE: boolean = false;

/** Den här versionen har aldrig någon server. */
export const CLOUD: boolean = false;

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

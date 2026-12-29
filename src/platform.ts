// Det som skiljer webbappen från artefaktversionen (claude-artefact/) och från
// versionen utan Google (vite.utan-google.config.ts). De byggena byter ut den här
// filen mot claude-artefact/src/platform.ts respektive src/utanGoogle/platform.ts.

/** true i artefaktversionen som körs inuti Claude. */
export const ARTEFACT: boolean = false;

/** false i versionen utan Google: inget Spara i Google Docs, Från Drive eller klient-ID. */
export const GOOGLE: boolean = true;

/**
 * true i webbtjänsten (npm run build:cloud, VITE_APP_MODE=cloud): blocken sparas
 * på servern, och den frågar Claude. De andra versionerna har alltid false.
 */
export const CLOUD: boolean = import.meta.env.VITE_APP_MODE === "cloud";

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

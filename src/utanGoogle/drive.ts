// Versionen utan Google: ersätter src/google/drive.ts, så att ingen kod som når
// Google finns med i bygget. Funktionerna nås inte (knapparna är dolda).
import type { DriveNotebookFile, SaveResult } from "../google/drive";

export const FOLDER_NAME = "Themat";

export class DriveError extends Error {}

const missing = (): never => {
  throw new DriveError("Den här versionen av Themat har ingen Google-koppling.");
};

export async function getToken(_clientId: string): Promise<string> {
  return missing();
}
export async function saveToDrive(_opts: unknown): Promise<SaveResult> {
  return missing();
}
export async function listSaved(_clientId: string): Promise<DriveNotebookFile[]> {
  return missing();
}
export async function download(_clientId: string, _id: string): Promise<string> {
  return missing();
}

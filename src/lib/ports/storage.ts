import type { SoundFile } from "../../explain/soundFile";
import type { Notebook, NotebookIndexEntry } from "../../types";

/** Var blocken sparas. Appen vet inte om det är i webbläsaren eller på en server. */
export interface StorageAdapter {
  /** Listan över blocken. undefined: inget är sparat än. */
  list(): Promise<NotebookIndexEntry[] | undefined>;
  /** Sparar listan. En lagring som själv vet vilka block som finns gör inget här. */
  saveList(index: NotebookIndexEntry[]): Promise<void>;
  load(id: string): Promise<Notebook | undefined>;
  save(nb: Notebook): Promise<void>;
  remove(id: string): Promise<void>;
  /** Ljudet till ett explanogram, i en egen fil. */
  loadSound(id: string): Promise<SoundFile | undefined>;
  saveSound(sound: SoundFile): Promise<void>;
  removeSound(id: string): Promise<void>;
  /** Meddela när sparandet krånglar, och när det fungerar igen. Finns bara där det kan hända. */
  onTrouble?(tell: (trouble: SaveTrouble | null) => void): void;
}

/** Blocket kom fram men gick inte att läsa. Då hjälper det inte att försöka igen. */
export class UnreadableError extends Error {}

/** offline: försöker igen av sig själv. rejected: blocket togs inte emot. */
export type SaveTrouble = "offline" | "rejected";

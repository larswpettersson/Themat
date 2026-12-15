// Artefaktversionen: mappar på datorn går inte att använda inifrån Claude.
// Samma gränssnitt som src/folder.ts, men inget stöds.
import type { Notebook } from "../../src/types";

export type DirHandle = FileSystemDirectoryHandle;
export interface FolderBlock {
  dir: string;
  meta: { id: string; updatedAt: number };
}

const unsupported = () => Promise.reject(new Error("Mappar går inte att använda i artefaktversionen."));

export const folderSupported = (): boolean => false;
export const pickFolder = (): Promise<DirHandle | null> => Promise.resolve(null);
export const savedFolder = (): Promise<DirHandle | undefined> => Promise.resolve(undefined);
export const forgetFolder = (): Promise<void> => Promise.resolve();
export const hasPermission = (_h: DirHandle, _ask: boolean): Promise<boolean> => Promise.resolve(false);
export const dirName = (title: string): string => title;
export const syncedIds = (): Promise<Set<string>> => Promise.resolve(new Set());
export const listBlocks = (_root: DirHandle): Promise<FolderBlock[]> => Promise.resolve([]);
export const readBlock = (_root: DirHandle, _b: FolderBlock): Promise<Notebook> => unsupported();
export const writeBlock = (_root: DirHandle, _nb: Notebook): Promise<void> => Promise.resolve();
export const removeBlock = (_root: DirHandle, _id: string): Promise<void> => Promise.resolve();
export const forgetBlock = (_id: string): Promise<void> => Promise.resolve();

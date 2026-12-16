// Versionen utan Google sparar i en egen databas i webbläsaren, så att dess block
// inte blandas med webbappens när båda används på samma dator (samma webbadress).
import { createStore, del as idbDel, get as idbGet, set as idbSet } from "idb-keyval";

const store = createStore("themat-utan-google", "keyval");

export const get = <T = unknown>(key: IDBValidKey) => idbGet<T>(key, store);
export const set = (key: IDBValidKey, value: unknown) => idbSet(key, value, store);
export const del = (key: IDBValidKey) => idbDel(key, store);

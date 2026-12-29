import { CloudStorageAdapter } from "./adapters/cloudStorage";
import { LocalStorageAdapter } from "./adapters/localStorage";
import { CLOUD } from "../platform";
import type { StorageAdapter } from "./ports/storage";

export const storage: StorageAdapter = CLOUD ? new CloudStorageAdapter() : new LocalStorageAdapter();

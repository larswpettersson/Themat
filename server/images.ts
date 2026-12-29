import type { Config } from "./config";

/**
 * Bilder i S3 (Ceph, MinIO). Bara gränssnittet: i dag ligger uppgiftsbilderna
 * inne i blockets JSON, så inget anropar det här än.
 */
export interface ImageStore {
  put(user: string, id: string, media: string, data: Uint8Array): Promise<void>;
  get(user: string, id: string): Promise<{ media: string; data: Uint8Array } | undefined>;
}

/** Lagringen, eller undefined så länge miljövariablerna saknas. */
export function imageStore(config: Config): ImageStore | undefined {
  if (!config.S3_ENDPOINT || !config.S3_BUCKET) return undefined;
  const missing = () => Promise.reject(new Error("Bilder i S3 är inte byggt än"));
  return { put: missing, get: missing };
}

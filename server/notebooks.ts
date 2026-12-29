import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { currentUser } from "./user";

const Id = z.string().regex(/^[\w-]{1,100}$/);

/** Det servern behöver veta. Resten av blocket sparas precis som det kom. */
const Notebook = z.looseObject({
  id: Id,
  title: z.string().max(500),
  updatedAt: z.number().int().nonnegative(),
  formatVersion: z.number().int().positive(),
  pages: z.array(z.looseObject({ id: z.string(), elements: z.array(z.looseObject({ type: z.string() })) })).min(1),
});
export type SavedNotebook = z.infer<typeof Notebook>;

/** Ljudet till ett explanogram, se src/explain/soundFile.ts. */
const Sound = z.object({
  id: z.string().regex(/^ljud-[\w-]{1,90}$/),
  kind: z.enum(["ai", "recorded"]),
  voice: z.string().max(200),
  parts: z.array(z.object({ text: z.string().max(5000), mp3: z.base64(), ms: z.number().positive() })).min(1).max(500),
});
export type SavedSound = z.infer<typeof Sound>;

export interface NotebookStore {
  list(user: string): Promise<{ id: string; title: string; updatedAt: number }[]>;
  get(user: string, id: string): Promise<SavedNotebook | undefined>;
  put(user: string, nb: SavedNotebook): Promise<void>;
  /** false: blocket fanns inte. */
  remove(user: string, id: string): Promise<boolean>;
  getSound(user: string, id: string): Promise<SavedSound | undefined>;
  putSound(user: string, sound: SavedSound): Promise<void>;
  removeSound(user: string, id: string): Promise<boolean>;
  /** Kastar om databasen inte svarar. */
  check(): Promise<void>;
}

/** Uppgiftsbilderna ligger i blocket, så det kan bli stort. */
export const NOTEBOOK_MAX = 40 * 1024 * 1024;

/** Ungefär 30 minuter i 32 kbit/s. */
const SOUND_MAX = 10 * 1024 * 1024;

/** Tecken som JSONB inte kan spara (NUL, halva surrogatpar) är fel i innehållet, inte i databasen. */
function isBadContent(e: unknown): boolean {
  for (let x = e; x instanceof Error; x = x.cause) {
    const code = (x as { code?: unknown }).code;
    if (typeof code === "string" && code.startsWith("22")) return true;
  }
  return false;
}

export function notebookRoutes(store: NotebookStore, max = NOTEBOOK_MAX) {
  const app = new Hono();
  app.get("/", async (c) => c.json({ notebooks: await store.list(currentUser()) }));

  app.get("/:id", async (c) => {
    const nb = await store.get(currentUser(), c.req.param("id"));
    return nb ? c.json(nb) : c.json({ error: "not_found" }, 404);
  });

  app.put("/:id", bodyLimit({ maxSize: max, onError: (c) => c.json({ error: "too_large" }, 413) }), async (c) => {
    const nb = Notebook.safeParse(await c.req.json().catch(() => null));
    if (!nb.success || nb.data.id !== c.req.param("id")) return c.json({ error: "invalid" }, 400);
    try {
      await store.put(currentUser(), nb.data);
    } catch (e) {
      if (isBadContent(e)) return c.json({ error: "invalid" }, 400);
      throw e;
    }
    return c.body(null, 204);
  });

  app.delete("/:id", async (c) =>
    (await store.remove(currentUser(), c.req.param("id"))) ? c.body(null, 204) : c.json({ error: "not_found" }, 404),
  );
  return app;
}

export function soundRoutes(store: NotebookStore, max = SOUND_MAX) {
  const app = new Hono();
  app.get("/:id", async (c) => {
    const sound = await store.getSound(currentUser(), c.req.param("id"));
    return sound ? c.json(sound) : c.json({ error: "not_found" }, 404);
  });

  app.put("/:id", bodyLimit({ maxSize: max, onError: (c) => c.json({ error: "too_large" }, 413) }), async (c) => {
    const sound = Sound.safeParse(await c.req.json().catch(() => null));
    if (!sound.success || sound.data.id !== c.req.param("id")) return c.json({ error: "invalid" }, 400);
    try {
      await store.putSound(currentUser(), sound.data);
    } catch (e) {
      if (isBadContent(e)) return c.json({ error: "invalid" }, 400);
      throw e;
    }
    return c.body(null, 204);
  });

  app.delete("/:id", async (c) =>
    (await store.removeSound(currentUser(), c.req.param("id"))) ? c.body(null, 204) : c.json({ error: "not_found" }, 404),
  );
  return app;
}

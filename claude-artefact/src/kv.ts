// Artefaktversionen: ersätter idb-keyval. Blocken sparas i Claudes db, privat
// för varje användare (data/users/<id>/...), så att de finns kvar mellan besök
// och på andra enheter med samma Claude-konto. Ett block med bilder kan bli
// större än ett dokument får vara (256 KiB), så värdet delas upp i bitar.
//
// Utan db (t.ex. utloggad eller utanför Claude) sparas det i webbläsaren om det
// går, annars bara i minnet tills sidan stängs.

import * as idb from "idb-keyval";
import { cap, type Db } from "./claude";

/** Tecken per bit: under 256 KiB även om varje tecken blir två byte. */
const CHUNK = 120_000;
/** Minst så här lång tid mellan två skrivningar av samma nyckel. */
const MIN_INTERVAL = 1500;

interface Backend {
  kind: "konto" | "webbläsare" | "minne";
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
  del(key: string): Promise<void>;
}

const docId = (key: string) => "kv_" + key.replace(/[^A-Za-z0-9_.~:@+-]/g, "_");

function dbBackend(db: Db, uid: string): Backend {
  const base = `data/users/${uid}`;
  const ref = (key: string, part: number) => db.doc(`${base}/${docId(key)}${part ? `~${part}` : ""}`);
  /** Det som senast skrevs, bit för bit, så att oförändrade bitar inte skrivs om. */
  const written = new Map<string, string[]>();

  return {
    kind: "konto",
    async get(key) {
      const head = await ref(key, 0).get();
      if (!head.exists) return undefined;
      const d = head.data()!;
      const n = Number(d.n ?? 1);
      const parts = [String(d.v ?? "")];
      for (let i = 1; i < n; i++) {
        const s = await ref(key, i).get();
        parts.push(String(s.data()?.v ?? ""));
      }
      written.set(key, parts);
      return JSON.parse(parts.join(""));
    },
    async set(key, value) {
      const json = JSON.stringify(value);
      const parts: string[] = [];
      for (let i = 0; i < json.length || i === 0; i += CHUNK) parts.push(json.slice(i, i + CHUNK));
      const old = written.get(key) ?? [];
      // Bitarna först, huvudet sist: huvudet säger hur många bitar som gäller.
      for (let i = 1; i < parts.length; i++) {
        if (old[i] !== parts[i]) await ref(key, i).set({ v: parts[i] });
      }
      await ref(key, 0).set({ n: parts.length, v: parts[0], at: Date.now() });
      for (let i = parts.length; i < old.length; i++) await ref(key, i).delete();
      written.set(key, parts);
    },
    async del(key) {
      const old = written.get(key);
      const head = await ref(key, 0).get();
      const n = Math.max(old?.length ?? 0, Number(head.data()?.n ?? 1));
      await ref(key, 0).delete();
      for (let i = 1; i < n; i++) await ref(key, i).delete();
      written.delete(key);
    },
  };
}

async function browserBackend(): Promise<Backend> {
  try {
    await idb.set("themat.probe", 1);
    return { kind: "webbläsare", get: idb.get, set: idb.set, del: idb.del };
  } catch {
    const mem = new Map<string, unknown>();
    return {
      kind: "minne",
      get: async (k) => mem.get(k),
      set: async (k, v) => void mem.set(k, v),
      del: async (k) => void mem.delete(k),
    };
  }
}

let backendPromise: Promise<Backend> | null = null;
function backend(): Promise<Backend> {
  backendPromise ??= (async () => {
    const [db, user] = await Promise.all([cap("db"), cap("user")]);
    const uid = user ? await user.id().catch(() => null) : null;
    if (db && uid) {
      try {
        const b = dbBackend(db, uid);
        await b.get("notebooks"); // provläsning: kastar om db inte går att nå
        return b;
      } catch (e) {
        console.error("[lagring] db gick inte att använda", e);
      }
    }
    return browserBackend();
  })();
  return backendPromise;
}

/** Var blocken sparas just nu: "konto", "webbläsare" eller "minne". */
export async function storageKind(): Promise<Backend["kind"]> {
  return (await backend()).kind;
}

// --- Skrivningar: en i taget per nyckel, och bara det senaste värdet ---
interface Pending {
  value: unknown;
  waiters: { resolve: () => void; reject: (e: unknown) => void }[];
}
const pending = new Map<string, Pending>();
const running = new Set<string>();
/** Senast kända värde, så att get() direkt efter set() ger det nya. */
const latest = new Map<string, unknown>();

async function pump(key: string) {
  if (running.has(key)) return;
  running.add(key);
  try {
    while (pending.has(key)) {
      const job = pending.get(key)!;
      pending.delete(key);
      const started = Date.now();
      try {
        await (await backend()).set(key, job.value);
        job.waiters.forEach((w) => w.resolve());
      } catch (e) {
        console.error("[lagring] kunde inte spara", key, e);
        job.waiters.forEach((w) => w.reject(e));
      }
      const wait = MIN_INTERVAL - (Date.now() - started);
      if (pending.has(key) && wait > 0) await new Promise((r) => setTimeout(r, wait));
    }
  } finally {
    running.delete(key);
  }
}

export function set(key: string, value: unknown): Promise<void> {
  latest.set(key, value);
  return new Promise((resolve, reject) => {
    const job = pending.get(key);
    if (job) {
      job.value = value;
      job.waiters.push({ resolve, reject });
    } else {
      pending.set(key, { value, waiters: [{ resolve, reject }] });
    }
    void pump(key);
  });
}

export async function get<T = unknown>(key: string): Promise<T | undefined> {
  if (latest.has(key)) return latest.get(key) as T | undefined;
  const v = await (await backend()).get(key);
  if (!latest.has(key)) latest.set(key, v);
  return latest.get(key) as T | undefined;
}

export async function del(key: string): Promise<void> {
  pending.get(key)?.waiters.forEach((w) => w.resolve());
  pending.delete(key);
  latest.set(key, undefined);
  await (await backend()).del(key);
}

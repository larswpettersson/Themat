import { and, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { bigint, jsonb, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import pg from "pg";
import type { NotebookStore, SavedNotebook, SavedSound } from "./notebooks";

const notebooks = pgTable(
  "notebooks",
  {
    userId: text("user_id").notNull(),
    id: text("id").notNull(),
    title: text("title").notNull(),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
    data: jsonb("data").$type<SavedNotebook>().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.id] })],
);

/** Ljudet till explanogrammen, skilt från blocket så att det inte skrivs om varje gång blocket sparas. */
const sounds = pgTable(
  "sounds",
  {
    userId: text("user_id").notNull(),
    id: text("id").notNull(),
    data: jsonb("data").$type<SavedSound>().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.id] })],
);

/**
 * Samma tabeller som ovan. En tabell som redan finns ändras inte: ändras kolumnerna
 * behövs riktiga migreringar (drizzle-kit). Låset gör att flera poddar kan starta samtidigt.
 */
const SCHEMA = [
  sql`select pg_advisory_xact_lock(7436841)`,
  sql`create table if not exists notebooks (
    user_id text not null,
    id text not null,
    title text not null,
    updated_at bigint not null,
    data jsonb not null,
    primary key (user_id, id)
  )`,
  sql`create table if not exists sounds (
    user_id text not null,
    id text not null,
    data jsonb not null,
    primary key (user_id, id)
  )`,
];

export function postgresStore(url: string): NotebookStore & { close(): Promise<void> } {
  const pool = new pg.Pool({ connectionString: url, max: 10, connectionTimeoutMillis: 5000 });
  // En tappad anslutning ska inte stoppa servern: poolen öppnar en ny.
  pool.on("error", () => console.error("databasen: en anslutning bröts"));
  const db = drizzle(pool);

  let created: Promise<void> | undefined;
  /** Skapar tabellen första gången databasen svarar. */
  const ready = () =>
    (created ??= db
      .transaction(async (tx) => {
        for (const q of SCHEMA) await tx.execute(q);
      })
      .catch((e) => {
        created = undefined;
        throw e;
      }));
  const mine = (user: string, id: string) => and(eq(notebooks.userId, user), eq(notebooks.id, id));

  const mySound = (user: string, id: string) => and(eq(sounds.userId, user), eq(sounds.id, id));

  return {
    async list(user) {
      await ready();
      return db
        .select({ id: notebooks.id, title: notebooks.title, updatedAt: notebooks.updatedAt })
        .from(notebooks)
        .where(eq(notebooks.userId, user))
        .orderBy(notebooks.updatedAt);
    },
    async get(user, id) {
      await ready();
      return (await db.select({ data: notebooks.data }).from(notebooks).where(mine(user, id)))[0]?.data;
    },
    async put(user, nb) {
      await ready();
      const row = { title: nb.title, updatedAt: nb.updatedAt, data: nb };
      await db
        .insert(notebooks)
        .values({ userId: user, id: nb.id, ...row })
        .onConflictDoUpdate({ target: [notebooks.userId, notebooks.id], set: row });
    },
    async remove(user, id) {
      await ready();
      return ((await db.delete(notebooks).where(mine(user, id))).rowCount ?? 0) > 0;
    },
    async getSound(user, id) {
      await ready();
      return (await db.select({ data: sounds.data }).from(sounds).where(mySound(user, id)))[0]?.data;
    },
    async putSound(user, sound) {
      await ready();
      await db
        .insert(sounds)
        .values({ userId: user, id: sound.id, data: sound })
        .onConflictDoUpdate({ target: [sounds.userId, sounds.id], set: { data: sound } });
    },
    async removeSound(user, id) {
      await ready();
      return ((await db.delete(sounds).where(mySound(user, id))).rowCount ?? 0) > 0;
    },
    async check() {
      await ready();
      await db.execute(sql`select 1`);
    },
    close: () => pool.end(),
  };
}

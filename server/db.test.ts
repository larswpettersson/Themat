import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "./app";
import { postgresStore } from "./db";

// Mot en riktig Postgres: TEST_DATABASE_URL=postgres://… npm test
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("Postgres", () => {
  const stores = url ? [postgresStore(url), postgresStore(url)] : [];
  afterAll(() => Promise.all(stores.map((s) => s.close())));
  const id = `t-${crypto.randomUUID()}`;
  const book = (updatedAt: number, title = "Åäö 😀") => ({ id, title, updatedAt, formatVersion: 2, pages: [{ id: "p", elements: [{ type: "stroke", pts: "a+/b", w: 1.5 }] }] });

  it("två servrar kan starta samtidigt, och varje användare ser bara sitt", async () => {
    await Promise.all(stores.map((s) => s.check()));
    const [a, b] = stores;
    await a.put("ett", book(1));
    await b.put("ett", book(1_798_000_000_000, "Nytt"));
    await a.put("två", book(3));
    expect(await a.get("ett", id)).toEqual(book(1_798_000_000_000, "Nytt"));
    expect((await b.list("ett")).filter((e) => e.id === id)).toEqual([{ id, title: "Nytt", updatedAt: 1_798_000_000_000 }]);
    expect(await a.remove("ett", id)).toBe(true);
    expect(await a.remove("ett", id)).toBe(false);
    expect(await a.get("två", id)).toEqual(book(3));
    await a.remove("två", id);
  });

  it("ett tecken som JSONB inte kan spara är ett fel i blocket, inte i servern", async () => {
    const res = await createApp({ store: stores[0] }).request(`/api/notebooks/${id}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...book(1), pages: [{ id: "p", elements: [{ type: "hint", text: "a\u0000b" }] }] }),
    });
    expect(res.status).toBe(400);
  });
});

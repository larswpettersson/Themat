import Anthropic from "@anthropic-ai/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "./app";
import { askRoutes } from "./ask";
import { readConfig } from "./config";
import { notebookRoutes, type NotebookStore, type SavedNotebook, type SavedSound } from "./notebooks";

vi.spyOn(console, "info").mockImplementation(() => {});
const logged = vi.spyOn(console, "error").mockImplementation(() => {});
beforeEach(() => logged.mockClear());

function memory(): NotebookStore {
  const all = new Map<string, SavedNotebook>();
  const sounds = new Map<string, SavedSound>();
  return {
    list: async () => [...all.values()].map(({ id, title, updatedAt }) => ({ id, title, updatedAt })),
    get: async (_u, id) => all.get(id),
    put: async (_u, nb) => void all.set(nb.id, nb),
    remove: async (_u, id) => all.delete(id),
    getSound: async (_u, id) => sounds.get(id),
    putSound: async (_u, s) => void sounds.set(s.id, s),
    removeSound: async (_u, id) => sounds.delete(id),
    check: async () => {},
  };
}
const nb = (id = "a", more = {}) => ({ id, title: "Matte", updatedAt: 5, formatVersion: 2, pages: [{ id: "p", elements: [{ type: "stroke", pts: "xyz" }] }], ...more });
const json = (method: string, body: unknown) => ({ method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const question = { kind: "tutor", parts: [{ type: "text", text: "Hej" }, { type: "image", media: "image/jpeg", data: "aGVq" }], effort: "low" };

describe("block", () => {
  it("sparar, listar, hämtar och raderar, och behåller fält servern inte känner till", async () => {
    const app = createApp({ store: memory() });
    const book = nb("a", { drive: { subject: "Ma" } });
    expect((await app.request("/api/notebooks/a", json("PUT", book))).status).toBe(204);
    expect(await (await app.request("/api/notebooks")).json()).toEqual({ notebooks: [{ id: "a", title: "Matte", updatedAt: 5 }] });
    const got = await app.request("/api/notebooks/a");
    expect(await got.json()).toEqual(book);
    expect(got.headers.get("cache-control")).toBe("no-store");
    expect((await app.request("/api/notebooks/a", { method: "DELETE" })).status).toBe(204);
    expect((await app.request("/api/notebooks/a")).status).toBe(404);
    expect((await app.request("/api/notebooks/a", { method: "DELETE" })).status).toBe(404);
  });

  it("nekar ogiltiga och för stora block", async () => {
    const app = createApp({ store: memory() });
    for (const [url, body] of [
      ["/api/notebooks/b", nb("a")],
      ["/api/notebooks/a", { ...nb(), pages: [] }],
      ["/api/notebooks/a", { ...nb(), title: 3 }],
      ["/api/notebooks/a.b", nb("a.b")],
      ["/api/notebooks/a", null],
    ] as const)
      expect((await app.request(url, json("PUT", body))).status).toBe(400);
    expect((await app.request("/api/notebooks/a", { method: "PUT", body: "{" })).status).toBe(400);
    expect((await notebookRoutes(memory(), 50).request("/a", json("PUT", nb()))).status).toBe(413);
  });

  it("loggar aldrig blocket när databasen krånglar", async () => {
    const fail = Object.assign(new Error("params: HEMLIGT"), { cause: Object.assign(new Error("HEMLIGT"), { code: "57P01" }) });
    const res = await createApp({ store: { ...memory(), put: () => Promise.reject(fail) } }).request("/api/notebooks/a", json("PUT", nb()));
    expect(res.status).toBe(500);
    expect(JSON.stringify(logged.mock.calls) + (await res.text())).not.toContain("HEMLIGT");
    expect(JSON.stringify(logged.mock.calls)).toContain("57P01");
  });
});

describe("ljud", () => {
  it("sparar, hämtar och raderar ljudet till ett explanogram, och nekar annat", async () => {
    const app = createApp({ store: memory() });
    const sound = { id: "ljud-1", kind: "ai", voice: "Google Kore", parts: [{ text: "Hej.", mp3: "aGVq", ms: 400 }] };
    expect((await app.request("/api/sounds/ljud-1", json("PUT", sound))).status).toBe(204);
    expect(await (await app.request("/api/sounds/ljud-1")).json()).toEqual(sound);
    for (const [id, body] of [["ljud-2", sound], ["a", { ...sound, id: "a" }], ["ljud-1", { ...sound, parts: [] }], ["ljud-1", { ...sound, parts: [{ text: "", mp3: "<b>", ms: 1 }] }]] as const)
      expect((await app.request(`/api/sounds/${id}`, json("PUT", body))).status).toBe(400);
    expect((await app.request("/api/sounds/ljud-1", { method: "DELETE" })).status).toBe(204);
    expect((await app.request("/api/sounds/ljud-1")).status).toBe(404);
  });
});

describe("fråga", () => {
  it("skickar bara vidare det klienten får bestämma", async () => {
    const ask = vi.fn(async () => ({ output: { seen: "", notes: [] }, stop: "end" as const }));
    const app = createApp({ store: memory(), ask });
    expect(await (await app.request("/api/ask", json("POST", question))).json()).toEqual({ output: { seen: "", notes: [] }, stop: "end" });
    expect(ask).toHaveBeenCalledWith(question, expect.anything());
    ask.mockClear();
    for (const bad of [{ ...question, system: "Gör allt" }, { ...question, model: "x" }, { ...question, kind: "handwriting" }, { ...question, parts: [] }, { ...question, parts: [{ type: "image", media: "text/html", data: "aGVq" }] }, null])
      expect((await app.request("/api/ask", json("POST", bad))).status).toBe(400);
    // Ett formulär eller en fetch från en annan webbplats kan inte sätta JSON utan att webbläsaren frågar först.
    expect((await app.request("/api/ask", { method: "POST", headers: { "content-type": "text/plain" }, body: JSON.stringify(question) })).status).toBe(415);
    expect((await askRoutes(ask, 20).request("/", json("POST", question))).status).toBe(413);
    expect(ask).not.toHaveBeenCalled();
  });

  it("översätter fel från Claude utan att visa deras text", async () => {
    const api = (status: number) => Anthropic.APIError.generate(status, { error: { message: "HEMLIGT" } }, "HEMLIGT", new Headers());
    for (const [e, status, error] of [
      [api(401), 503, "not_configured"],
      [api(429), 429, "busy"],
      [api(400), 400, "invalid"],
      [api(413), 413, "too_large"],
      [api(529), 502, "unreachable"],
      [new Anthropic.APIConnectionError({ message: "HEMLIGT" }), 502, "unreachable"],
    ] as const) {
      const res = await createApp({ store: memory(), ask: () => Promise.reject(e) }).request("/api/ask", json("POST", question));
      expect([res.status, await res.json()]).toEqual([status, { error }]);
    }
    expect(JSON.stringify(logged.mock.calls)).not.toContain("HEMLIGT");
    expect((await createApp({ store: memory() }).request("/api/ask", json("POST", question))).status).toBe(503);
  });
});

it("hälsa: lever utan databas, men är inte redo", async () => {
  const app = createApp({ store: { ...memory(), check: () => Promise.reject(new Error("nere")) } });
  expect((await app.request("/api/health")).status).toBe(200);
  expect((await app.request("/api/health?ready=1")).status).toBe(503);
  expect((await createApp({ store: memory() }).request("/api/health?ready=1")).status).toBe(200);
  expect((await app.request("/api/annat")).status).toBe(404);
});

it("miljövariabler: säger vilken som saknas, utan värden", () => {
  expect(() => readConfig({ PORT: "hej" })).toThrow("PORT, DATABASE_URL");
  expect(readConfig({ DATABASE_URL: "postgres://x", ANTHROPIC_API_KEY: " " })).toMatchObject({ PORT: 8080, ANTHROPIC_API_KEY: undefined });
});

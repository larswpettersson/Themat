import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Notebook } from "../../types";
import { CloudStorageAdapter } from "./cloudStorage";

const nb = (updatedAt: number, id = "a"): Notebook => ({ id, title: "Matte", updatedAt, pages: [{ id: "p", elements: [] }], lastAskAt: 0, round: 1 });
let sent: { method: string; at?: number }[];
let answers: (number | "offline")[];
let gate: Promise<void> | undefined;

beforeEach(() => {
  vi.useFakeTimers();
  sent = [];
  answers = [];
  gate = undefined;
  vi.stubGlobal("fetch", async (_url: string, init?: RequestInit) => {
    sent.push({ method: init?.method ?? "GET", at: init?.body ? (JSON.parse(init.body as string) as Notebook).updatedAt : undefined });
    await gate;
    const a = answers.shift() ?? 204;
    if (a === "offline") throw new TypeError("Failed to fetch");
    return new Response(null, { status: a });
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("försöker igen tills servern svarar, och säger till under tiden", async () => {
  const s = new CloudStorageAdapter(1000);
  const told: unknown[] = [];
  s.onTrouble((t) => told.push(t));
  answers = ["offline", 503];
  await s.save(nb(1));
  expect(told).toEqual(["offline"]);
  // Det osparade läget är det som öppnas.
  expect((await s.load("a"))?.updatedAt).toBe(1);
  await vi.advanceTimersByTimeAsync(2100);
  expect(sent.map((x) => x.method)).toEqual(["PUT", "PUT", "PUT"]);
  expect(told).toEqual(["offline", null]);
});

it("skickar ett läge i taget, och det senaste sist", async () => {
  const s = new CloudStorageAdapter();
  let open = () => {};
  gate = new Promise((r) => (open = r));
  const saves = [s.save(nb(1)), s.save(nb(2)), s.save(nb(3))];
  open();
  await Promise.all(saves);
  expect(sent.map((x) => x.at)).toEqual([1, 3]);
});

it("ett nekat block skickas inte om av sig självt", async () => {
  const s = new CloudStorageAdapter(1000);
  const told: unknown[] = [];
  s.onTrouble((t) => told.push(t));
  answers = [413];
  await s.save(nb(1));
  await vi.advanceTimersByTimeAsync(5000);
  expect(sent).toHaveLength(1);
  expect(told).toEqual(["rejected"]);
});

it("radera väntar in en sparning på väg, och behåller det osparade om det misslyckas", async () => {
  const s = new CloudStorageAdapter(1000);
  let open = () => {};
  gate = new Promise((r) => (open = r));
  const saving = s.save(nb(1));
  const removing = s.remove("a");
  open();
  await Promise.all([saving, removing]);
  expect(sent.map((x) => x.method)).toEqual(["PUT", "DELETE"]);

  answers = ["offline", "offline"];
  await s.save(nb(2));
  await expect(s.remove("a")).rejects.toThrow();
  expect((await s.load("a"))?.updatedAt).toBe(2);
});

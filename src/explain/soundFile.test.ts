import { describe, expect, it } from "vitest";
import type { Notebook } from "../types";
import { decodeNotebook, encodeNotebook } from "../notebookFormat";
import { packNotebook, soundIds, unpackNotebook, type SoundFile } from "./soundFile";

const sound = (id: string): SoundFile => ({ id, kind: "ai", voice: "Google Kore", parts: [{ text: "Hej.", mp3: "aGVq", ms: 400 }] });
const page = (id: string, audio?: string) => ({ id, elements: [], explain: { steps: [], by: "time" as const, updatedAt: 1, audio } });
const nb: Notebook = { id: "n", title: "T", updatedAt: 1, round: 0, lastAskAt: 0, pages: [page("1", "ljud-a"), page("2"), page("3", "ljud-b")] };

describe("K-LJUD-04: ljudet i blockets fil", () => {
  it("följer med, och varje kopia får egna id:n", async () => {
    const file = JSON.parse(JSON.stringify(await packNotebook(nb, async (id) => sound(id))));
    const one = unpackNotebook(file);
    const two = unpackNotebook(file);
    expect(one.sounds.map((s) => s.id)).toEqual(soundIds(one.nb));
    expect(one.sounds.map((s) => s.parts)).toEqual([sound("").parts, sound("").parts]);
    expect(new Set([...soundIds(nb), ...soundIds(one.nb), ...soundIds(two.nb)]).size).toBe(6);
    expect("sounds" in one.nb).toBe(false);
  });

  it("ett ljud som saknas utelämnas, och hänvisningen är kvar", async () => {
    const file = await packNotebook(nb, async (id) => (id === "ljud-a" ? sound(id) : undefined));
    expect(file.sounds).toHaveLength(1);
    const { nb: back, sounds } = unpackNotebook(file);
    expect(soundIds(back)).toEqual([sounds[0].id, "ljud-b"]);
    expect("sounds" in (await packNotebook(nb, async () => undefined))).toBe(false);
  });

  it("ett ljud som två sidor delar ligger en gång i filen, och båda sidorna hittar det", async () => {
    const file = await packNotebook({ ...nb, pages: [page("1", "ljud-a"), page("2", "ljud-a")] }, async (id) => sound(id));
    expect(file.sounds).toHaveLength(1);
    const { nb: back, sounds } = unpackNotebook(file);
    expect(back.pages.map((p) => p.explain?.audio)).toEqual([sounds[0].id, sounds[0].id]);
  });

  it("ljud som inte gick att flytta ut ligger kvar i blocket när det sparas igen", async () => {
    const file = await packNotebook(nb, async (id) => sound(id));
    expect(encodeNotebook(decodeNotebook(file))).toHaveProperty("sounds", file.sounds);
  });
});

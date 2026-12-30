import { describe, expect, it } from "vitest";
import { cleanSubject, dateText, entryOf, entryText, grouped, headerOf, labelOf, linkFor, subjectChoices, titleOf } from "./subjects";
import type { Notebook, NotebookIndexEntry } from "./types";

const block = (title: string, drive?: Notebook["drive"], createdAt = 0): Notebook => ({
  id: title,
  title,
  updatedAt: 1,
  round: 0,
  lastAskAt: 0,
  drive,
  pages: [{ id: "p", elements: createdAt ? [{ id: "s", type: "stroke", meta: { author: "student", createdAt }, points: [[0, 0, 1]], color: "#000", size: 3, pressure: true, bbox: { x: 0, y: 0, w: 1, h: 1 } }] : [] }],
});
const entry = (title: string, updatedAt = 1, more: Partial<NotebookIndexEntry> = {}): NotebookIndexEntry => ({ id: title, title, updatedAt, ...more });

describe("K-AMNE-01 ämne och rubrik på ett block", () => {
  it("raden överst har ämne, rubrik och datum, och är tom när inget är valt", () => {
    const of = (subject: string, name: string) => {
      const drive = { subject, name, date: "261230" };
      return headerOf(block(titleOf(drive), drive));
    };
    expect(of("matte", "Ekvationer")).toBe("Matte · Ekvationer · 30 dec. 2026");
    expect(of("matte", "")).toBe("Matte · 30 dec. 2026");
    expect(of("", "Ekvationer")).toBe("Ekvationer · 30 dec. 2026");
    expect(of("", "")).toBe("");
    expect(headerOf(block("Mitt block"))).toBe("");
    expect(headerOf(block("Block 30 dec."))).toBe("");
    expect(of("matte", "x".repeat(300)).length).toBeLessThan(110);
  });

  it("ett block som bara har filnamnet får ämne och rubrik ur det", () => {
    expect(labelOf("matte_261230_andragradsekvationer-del-2")).toEqual({ subject: "matte", name: "Andragradsekvationer del 2", date: "261230" });
    expect(labelOf("moderna-språk_261230")).toEqual({ subject: "moderna språk", name: "", date: "261230" });
    expect(labelOf("matte_269930_x").subject).toBe("");
    expect(labelOf("Mitt block")).toEqual({ subject: "", name: "", date: "" });
    expect(labelOf("Mina ord")).toEqual({ subject: "", name: "Mina ord", date: "" });
  });

  it("rubriken behålls som den skrevs, och ett block som har bytt namn heter så", () => {
    const drive = { subject: "kemi", name: "pH-värden", date: "261230" };
    expect(labelOf("kemi_261230_ph-värden", drive).name).toBe("pH-värden");
    expect(labelOf("Min kemibok", drive)).toEqual({ subject: "kemi", name: "Min kemibok", date: "261230" });
    expect(labelOf("matte_261215_bråk", drive)).toEqual({ subject: "kemi", name: "matte_261215_bråk", date: "261230" });
  });

  it("datumet är dagen då blocket började, och ändras inte sedan", () => {
    const old = block("Mitt block", undefined, new Date(2026, 10, 3, 12).getTime());
    const drive = linkFor(old, " Matte ", " Bråk ");
    expect(drive).toEqual({ subject: "matte", name: "Bråk", date: "261103" });
    expect(linkFor({ ...old, drive: { ...drive, docId: "d" } }, "fysik", "")).toEqual({ subject: "fysik", name: "", date: "261103", docId: "d" });
  });

  it("ett block utan drive med ett färdigt ämne i filnamnet räknas som filnamn", () => {
    expect(linkFor(block("fysik_261201_lab"), "fysik", "Lab").date).toBe("261201");
    expect(entryText(entryOf(block("fysik_201201_lab")))).toBe("Lab · 1 dec. 2020");
  });

  it("ett helt block utan ämne tolkas inte som ett filnamn, inte heller i listan", () => {
    const own = block("prov_260115");
    expect(headerOf(own)).toBe("");
    expect(entryText(entryOf(own))).toBe("prov_260115");
    expect(grouped([entryOf(own)]).map((g) => g.subject)).toEqual([""]);
  });

  it("datumet räknar bara elevens eget, inte tips, uppgifter eller infogad text", () => {
    const nb = block("Mitt block", undefined, new Date(2026, 10, 10, 12).getTime());
    const at = new Date(2026, 10, 5, 12).getTime();
    const bbox = { x: 0, y: 0, w: 1, h: 1 };
    nb.pages[0].elements.push(
      { id: "i", type: "image", meta: { author: "task", createdAt: at }, src: "", naturalW: 1, naturalH: 1, box: bbox },
      { id: "a", type: "stroke", meta: { author: "ai", createdAt: at }, points: [[0, 0, 1]], color: "#000", size: 3, pressure: true, bbox },
    );
    expect(linkFor(nb, "matte", "").date).toBe("261110");
  });

  it("egna ämnen: ett som redan finns återanvänds, och bara tecken blir inget ämne", () => {
    expect(cleanSubject("  Moderna   Språk ")).toBe("moderna språk");
    expect(cleanSubject("Hem- och konsumentkunskap")).toBe("Hem- och konsumentkunskap");
    expect(cleanSubject("???")).toBe("");
    const list = [entry("a", 1, { subject: "Slöjd", name: "A", date: "261230" }), entry("matte_261230")];
    const all = subjectChoices(list);
    expect(all.filter((s) => s === "matte")).toHaveLength(1);
    expect(all.at(-1)).toBe("Slöjd");
  });
});

describe("K-AMNE-02 listan över block", () => {
  it("grupperas efter ämne med det senaste först, och utan ämne sist", () => {
    const list = [entry("Mitt block", 9), entry("matte_261201_bråk", 1), entry("matte_261230_ekvationer", 5), entry("fysik_261212", 3)];
    expect(grouped(list).map((g) => [g.subject, g.entries.map((e) => e.updatedAt)])).toEqual([["fysik", [3]], ["matte", [5, 1]], ["", [9]]]);
  });

  it("ett eget ämne är en grupp även när en del av blocken bara har filnamnet", () => {
    const drive = { subject: "Hem- och konsumentkunskap", name: "Bröd", date: "261230" };
    const full = entryOf({ ...block(titleOf(drive), drive), id: "1" });
    const bare = { id: "2", title: full.title, updatedAt: 9 };
    expect(grouped([bare, full]).map((g) => [g.subject, g.entries.length])).toEqual([["Hem- och konsumentkunskap", 2]]);
  });

  it("visar rubrik och dag, och gamla namn som de är", () => {
    const year = String(new Date().getFullYear() % 100).padStart(2, "0");
    expect(entryText(entry(`matte_${year}1230_bråk`))).toBe("Bråk · 30 dec.");
    expect(entryText(entry("matte_201230_bråk"))).toBe("Bråk · 30 dec. 2020");
    expect(entryText(entry(`matte_${year}1230`))).toBe("Block 30 dec.");
    expect(entryText(entry("Block med ljud"))).toBe("Block med ljud");
    expect(dateText("skräp", true)).toBe("");
  });
});

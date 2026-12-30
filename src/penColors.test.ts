import { describe, expect, it } from "vitest";
import { contrast, darken, fromHsv, isTeal, PEN_COLORS, toHsv, tooLight } from "./penColors";

describe("K-PEN-02: pennornas färger", () => {
  it("de färdiga färgerna syns bra på vitt och är inte turkosa", () => {
    for (const p of PEN_COLORS) {
      expect(contrast(p.color), p.label).toBeGreaterThanOrEqual(5);
      expect(isTeal(p.color), p.label).toBe(false);
    }
  });
  it("varnar för ljus färg, gör den mörkare och spärrar turkos", () => {
    expect(tooLight("#facc15")).toBe(true);
    expect(tooLight(darken("#facc15"))).toBe(false);
    expect(isTeal("#0f766e")).toBe(true);
    expect(isTeal("#2dd4bf")).toBe(true);
    for (const c of ["#06b6d4", "#0ea5e9", "#0e7490"]) expect(isTeal(c), c).toBe(false);
  });
  it("HSV går fram och tillbaka", () => {
    for (const c of ["#000000", "#ffffff", "#ff0000", "#00ff00", "#0000ff"]) expect(fromHsv(toHsv(c))).toBe(c);
  });
});

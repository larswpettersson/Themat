import { afterEach, describe, expect, it, vi } from "vitest";
import { hasAi, loadSettings } from "./settings";

const stored = (value: string | null) => vi.stubGlobal("localStorage", { getItem: () => value });
afterEach(() => vi.unstubAllGlobals());

describe("Använd AI (K-SET-03)", () => {
  it("äldre inställningar utan valet: på med nyckel, av utan", () => {
    stored(JSON.stringify({ apiKey: "sk-ant-x", effort: "high" }));
    expect(loadSettings()).toMatchObject({ ai: true, apiKey: "sk-ant-x", effort: "high" });
    expect(hasAi(loadSettings(), true)).toBe(true);
    stored(JSON.stringify({ effort: "high" }));
    expect(hasAi(loadSettings(), true)).toBe(false);
  });

  it("ett eget val gäller, och nyckeln är kvar", () => {
    stored(JSON.stringify({ ai: false, apiKey: "sk-ant-x" }));
    expect(loadSettings()).toMatchObject({ ai: false, apiKey: "sk-ant-x" });
    expect(hasAi(loadSettings(), true)).toBe(false);
    expect(hasAi(loadSettings(), false)).toBe(false);
  });

  it("inget sparat, trasigt eller ingen localStorage: av i webbappen, på där ingen nyckel behövs", () => {
    for (const value of [null, "{trasigt", "null"]) {
      stored(value);
      expect(hasAi(loadSettings(), true)).toBe(false);
      expect(hasAi(loadSettings(), false)).toBe(true);
    }
    vi.stubGlobal("localStorage", undefined);
    expect(hasAi(loadSettings(), false)).toBe(true);
  });
});

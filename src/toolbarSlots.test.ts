import { describe, expect, it } from "vitest";
import { parseSlots, touchSlot } from "./toolbarSlots";

describe("K-TOOLBAR-05: knapparna efter avdelaren", () => {
  const start = parseSlots(null);

  it("börjar med Spela upp och Hjälp, och tål trasig lagring", () => {
    expect(start.order.slice(0, 2)).toEqual(["play", "help"]);
    expect(parseSlots("{trasig").order).toEqual(start.order);
    expect(parseSlots('{"order":["ask","nyss","ask"]}').order.slice(0, 2)).toEqual(["ask", "play"]);
  });

  it("släpper tider som inte är tal", () => {
    expect(parseSlots('{"used":{"play":"x","help":null,"ask":3}}').used).toEqual({ ask: 3 });
  });

  it("en knapp under Mer byter plats med den som använts längst sedan", () => {
    const hidden = start.order.slice(2);
    const a = touchSlot(start, "play", hidden, 1);
    expect(a.order).toEqual(start.order);
    const b = touchSlot(a, "ruler", hidden, 2);
    expect(b.order.slice(0, 2)).toEqual(["play", "ruler"]);
    const c = touchSlot(b, "pan", b.order.slice(2), 3);
    expect(c.order.slice(0, 2)).toEqual(["pan", "ruler"]);
  });

  it("flyttar inget när allt får plats eller ingen plats finns", () => {
    expect(touchSlot(start, "ask", [], 1).order).toEqual(start.order);
    expect(touchSlot(start, "ask", start.order, 1).order).toEqual(start.order);
  });
});

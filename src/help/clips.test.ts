import { describe, expect, it } from "vitest";
import { findShape } from "../shapes";
import { actsOf, CLIP_H, CLIPS, CLIP_W, clipTimeline } from "./clips";

describe("K-HELP-03 explanogrammen i Hjälp", () => {
  it("figurerna som rättas i filmen rättas också på sidan", () => {
    const clip = CLIPS.find((c) => c.id === "raka")!;
    const shape = (id: string) => findShape(clipTimeline(clip).items.find((i) => i.stroke.id === id)!.stroke.points);
    // Samma båge två gånger: bara dröjandet skiljer.
    expect(shape("kvar")?.kind).toBe("line");
    expect(actsOf(clip).get("kvar")!.hold).toBeUndefined();
    expect(shape("rak")?.kind).toBe("line");
    expect(shape("ruta")?.kind).toBe("rect");
    expect(shape("ring")?.kind).toBe("ellipse");
  });

  it.each(CLIPS)("$title: alla fraser läses i ordning och allt syns", (clip) => {
    const tl = clipTimeline(clip);
    expect(tl.cues.map((c) => c.text)).toEqual(clip.steps.map((s) => s.say));
    // Kort nog att titta på medan man undrar.
    expect(tl.total).toBeLessThan(25_000);
    const ids = tl.items.map((i) => i.stroke.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const i of tl.items.filter((x) => !x.stroke.id.startsWith("still")))
      for (const [x, y] of i.stroke.points) expect(x > 0 && x < CLIP_W && y > 0 && y < CLIP_H).toBe(true);
  });
});

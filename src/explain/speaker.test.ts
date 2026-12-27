import { afterEach, beforeEach, describe as suite, expect, it, vi } from "vitest";

const voice = vi.hoisted(() => ({ key: "claude", say: (() => undefined) as (o: { onStart?: () => void }) => void }));
vi.mock("../voice", () => ({
  canNarrate: () => true,
  hush: () => undefined,
  prepareVoice: () => undefined,
  voiceKey: () => voice.key,
  voiceRate: (speed: number) => speed,
  changeRate: () => false,
  say: async (_: string, o: { onStart?: () => void }) => {
    o.onStart?.();
    await new Promise((r) => setTimeout(r, 6000));
    voice.say(o);
    return "ok";
  },
}));

import { paceOf } from "./pace";
import { narrate } from "./speaker";

suite("röstens tempo sparas för rösten som läste (K-EXPL-12)", () => {
  beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "performance"] }));
  afterEach(() => void vi.useRealTimers());
  const read = async () => {
    const r = narrate("En ganska lång fras om det som ritas här", 1);
    await vi.advanceTimersByTimeAsync(6000);
    expect(await r.done).toBe(true);
  };

  it("varje röst har sitt eget tempo, och tar en annan röst över lärs inget in", async () => {
    voice.say = () => (voice.key = "");
    await read();
    expect(paceOf()).toBe(1);
    voice.key = "claude";
    expect(paceOf()).toBe(1);

    voice.say = () => undefined;
    await read();
    expect(paceOf()).toBeGreaterThan(1.2);
    voice.key = "";
    expect(paceOf()).toBe(1);
  });
});

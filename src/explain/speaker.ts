import { canNarrate, hush, prepareVoice, say } from "../voice";
import { cueAt, type Timeline } from "./order";
import { usePlayer } from "./player";

/*
 * Rösten i uppspelningen. iPhone och iPad tystar tal som inte startar i ett
 * tryck. Därför börjar frasen läsas redan i klicket, och Narrator tar över den.
 */

let ahead: { text: string; done: Promise<boolean> } | null = null;

function speak(text: string, rate: number): Promise<boolean> {
  return say(text, rate, () => usePlayer.setState({ voiceFailed: false })).then((r) => {
    if (r === "failed") usePlayer.setState({ voiceFailed: true });
    return r === "ok";
  });
}

export const rateOf = (speed: number): number => (speed === 1 ? 1 : 1.5);

/** Anropas direkt i klicket som startar uppspelningen vid tiden t. */
export function speakInClick(tl: Timeline, t: number): void {
  ahead = null;
  if (!canNarrate()) return;
  usePlayer.setState({ voiceFailed: false });
  const cue = cueAt(tl, t);
  if (cue && t < cue.end) ahead = { text: cue.text, done: speak(cue.text, rateOf(usePlayer.getState().speed)) };
  else prepareVoice();
}

/** Läs en fras, eller ta över den som redan börjat i klicket. */
export function narrate(text: string, rate: number): Promise<boolean> {
  const started = ahead;
  ahead = null;
  return started?.text === text ? started.done : speak(text, rate);
}

export function silence(): void {
  ahead = null;
  hush();
}

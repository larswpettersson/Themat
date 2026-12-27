import { canNarrate, hush, prepareVoice, say, type Heard } from "../voice";
import type { Reading } from "./narrator";
import { cueAt, phraseMs, type Timeline } from "./order";
import { learnPace } from "./pace";
import { usePlayer } from "./player";

/*
 * Rösten i uppspelningen. iPhone och iPad tystar tal som inte startar i ett
 * tryck. Därför börjar frasen läsas redan i klicket, och Narrator tar över den.
 */

let ahead: { text: string; reading: Reading } | null = null;

function speak(text: string, rate: number): Reading {
  const reading: Reading = { startedAt: null, heard: null, done: Promise.resolve(false) };
  reading.done = say(text, {
    rate,
    onStart: () => {
      reading.startedAt = performance.now();
      usePlayer.setState({ voiceFailed: false });
    },
    onHeard: (h: Heard) => (reading.heard = { ...h, at: performance.now() }),
  }).then((r) => {
    if (r === "failed") usePlayer.setState({ voiceFailed: true });
    if (r === "ok" && reading.startedAt !== null) learnPace((performance.now() - reading.startedAt) * rate, phraseMs(text));
    return r === "ok";
  });
  return reading;
}

export const rateOf = (speed: number): number => (speed === 1 ? 1 : 1.5);

/** Anropas direkt i klicket som startar uppspelningen vid tiden t. */
export function speakInClick(tl: Timeline, t: number): void {
  ahead = null;
  if (!canNarrate()) return;
  usePlayer.setState({ voiceFailed: false });
  const cue = cueAt(tl, t);
  if (cue && t < cue.end) ahead = { text: cue.text, reading: speak(cue.text, rateOf(usePlayer.getState().speed)) };
  else prepareVoice();
}

/** Läs en fras, eller ta över den som redan börjat i klicket. */
export function narrate(text: string, rate: number): Reading {
  const started = ahead;
  ahead = null;
  return started?.text === text ? started.reading : speak(text, rate);
}

export function silence(): void {
  ahead = null;
  hush();
}

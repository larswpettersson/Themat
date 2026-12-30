import { canNarrate, changeRate, hush, prepareVoice, say, voiceKey, voiceRate, type Heard } from "../voice";
import type { Reading, Unread } from "./narrator";
import { cueAt, phraseMs, type Timeline } from "./order";
import { learnPace, paceOf } from "./pace";
import { usePlayer } from "./player";
import { playSound, setSoundRate, soundFor, stopSound, unlockSound } from "./saved";
import type { Explain } from "../types";

/*
 * Rösten i uppspelningen. iPhone och iPad tystar tal som inte startar i ett
 * tryck. Därför börjar frasen läsas redan i klicket, och Narrator tar över den.
 */

let ahead: { text: string; reading: Reading } | null = null;
/** Frasen som avbröts sist. Gäller bara om uppspelningen fortsätter från samma tid. */
let unread: Unread | null = null;

export const isUnread = (t: number, text: string): boolean => unread?.t === t && unread.text === text;

/** Läsningen som pågår. */
let active: { rate: number; setRate(rate: number): void; cancel(): void } | null = null;
/** Så länge väntar en omläsning, så att man hinner trycka fram rätt hastighet. */
const RESTART_MS = 400;

/** Det sparade ljudet som spelas. Väljs i trycket och gäller tills nästa tryck, så att rösten aldrig byts mitt i. */
let sound: ReturnType<typeof soundFor> = null;

export function chooseSound(explain: Explain | undefined, texts: string[]): void {
  sound = soundFor(explain, texts);
  usePlayer.setState({ sound: sound && { voice: sound.voice, ai: sound.ai } });
}

export const canRead = (): boolean => sound !== null || canNarrate();
export const readingPace = (): number => (sound ? sound.pace : paceOf());
export const readingRate = (speed: number): number => (sound ? speed : voiceRate(speed));

function speak(text: string, rate: number): Reading {
  if (sound && !sound.urls.has(text)) {
    // Texten ändrades medan den spelades: enhetens röst tar över resten, så att rösterna inte växlar.
    sound = null;
    stopSound();
    usePlayer.setState({ sound: null });
    rate = readingRate(usePlayer.getState().speed);
  }
  const reading: Reading = { startedAt: null, heard: null, done: Promise.resolve(false) };
  let timer = 0;
  /** Räknas upp när frasen läses om, så att den avbrutna läsningen inte räknas. */
  let round = 0;
  let changed = false;
  reading.done = new Promise((resolve) => {
    const begin = () => {
      const mine = ++round;
      const voice = voiceKey();
      const url = sound?.urls.get(text);
      const saved = url !== undefined;
      void (saved ? playSound.bind(null, url) : say.bind(null, text))({
        rate: me.rate,
        onStart: () => {
          if (mine !== round) return;
          reading.startedAt = performance.now();
          usePlayer.setState({ voiceFailed: false });
        },
        onHeard: (h: Heard) => {
          if (mine === round) reading.heard = { ...h, at: performance.now() };
        },
      }).then((r) => {
        if (mine !== round) return;
        if (active === me) active = null;
        if (r === "failed") usePlayer.setState({ voiceFailed: true });
        // Bara normal fart hela vägen säger något om tempot, och bara om ingen annan röst tog över.
        const normal = rate === 1 && !changed && !saved;
        if (r === "ok" && reading.startedAt !== null && normal && voiceKey() === voice) learnPace(performance.now() - reading.startedAt, phraseMs(text));
        resolve(r === "ok");
      });
    };
    const me = {
      rate,
      setRate(next: number) {
        if (next === me.rate) return;
        me.rate = next;
        changed = true;
        if (sound) return setSoundRate(next);
        if (changeRate(next)) return;
        // Enhetens röst kan inte byta fart mitt i: läs om frasen. Pausen behövs också för
        // att iPhone och iPad inte ska tysta tal direkt efter ett avbrott.
        round++;
        reading.startedAt = null;
        reading.heard = null;
        hush();
        clearTimeout(timer);
        timer = window.setTimeout(begin, RESTART_MS);
      },
      cancel() {
        clearTimeout(timer);
      },
    };
    active = me;
    begin();
  });
  return reading;
}

/** Hastigheten har ändrats: låt rösten följa med direkt. */
export function speedChanged(speed: number): void {
  active?.setRate(readingRate(speed));
}

/** Anropas direkt i klicket som startar uppspelningen vid tiden t. */
export function speakInClick(tl: Timeline, t: number, explain?: Explain, speed = usePlayer.getState().speed): void {
  ahead = null;
  active?.cancel();
  stopSound();
  chooseSound(explain, tl.cues.map((c) => c.text));
  if (sound) hush();
  if (!canRead()) return;
  usePlayer.setState({ voiceFailed: false });
  const cue = cueAt(tl, t);
  if (cue && (t < cue.end || isUnread(t, cue.text))) ahead = { text: cue.text, reading: speak(cue.text, readingRate(speed)) };
  else if (sound) unlockSound();
  else prepareVoice();
}

/** Läs en fras, eller ta över den som redan börjat i klicket. */
export function narrate(text: string, rate: number): Reading {
  const started = ahead;
  ahead = null;
  return started?.text === text ? started.reading : speak(text, rate);
}

/** stopped: frasen som inte hann läsas klart. */
export function silence(stopped: Unread | null = null): void {
  ahead = null;
  active?.cancel();
  active = null;
  unread = stopped;
  stopSound();
  hush();
}

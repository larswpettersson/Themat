/*
 * Verktyget som skapar ljud (src/rost) säger till appen i andra flikar. Annars
 * skulle appens nästa sparning skriva över hänvisningen till det nya ljudet.
 */
export interface NewSound {
  blockId: string;
  pageId: string;
  /** undefined = ljudet är borttaget. */
  audio: string | undefined;
}

const NAME = "themat-ljud";

export function tellNewSound(m: NewSound): void {
  if (typeof BroadcastChannel === "undefined") return;
  const c = new BroadcastChannel(NAME);
  c.postMessage(m);
  c.close();
}

/** Lyssna på nya ljud. Ger en funktion som slutar lyssna. */
export function onNewSound(f: (m: NewSound) => void): () => void {
  if (typeof BroadcastChannel === "undefined") return () => {};
  const c = new BroadcastChannel(NAME);
  c.onmessage = (e: MessageEvent<NewSound>) => f(e.data);
  return () => c.close();
}

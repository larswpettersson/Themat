/**
 * Knapparna efter avdelaren i verktygsraden. Ordningen är fast: det enda som
 * flyttar något är att man väljer en knapp som ligger under Mer. Den byter då
 * plats med den synliga knapp som använts längst sedan.
 */
export const SLOT_NAMES = ["play", "help", "ruler", "insert", "pie", "zoom", "dim", "ask", "pan", "select"] as const;
export type SlotName = (typeof SLOT_NAMES)[number];
/** Bläddra och Markera ligger under Mer och kommer in i raden först när man valt dem. */
const DEFAULT: SlotName[] = SLOT_NAMES.filter((n) => n !== "pan" && n !== "select");

export type Slots = { order: SlotName[]; used: Partial<Record<SlotName, number>> };

export function parseSlots(json: string | null): Slots {
  let saved: Partial<Slots> = {};
  try {
    saved = JSON.parse(json ?? "{}") ?? {};
  } catch {
    /* trasigt: börja om */
  }
  const order = [...new Set((Array.isArray(saved.order) ? saved.order : []).filter((n) => SLOT_NAMES.includes(n)))];
  return { order: [...order, ...DEFAULT.filter((n) => !order.includes(n))], used: Object.fromEntries(Object.entries(saved.used ?? {}).filter(([, t]) => Number.isFinite(t))) };
}

/** hidden: det som just nu inte får plats i raden. */
export function touchSlot({ order, used }: Slots, name: SlotName, hidden: SlotName[], now: number): Slots {
  const next = order.includes(name) ? [...order] : [...order, name];
  const at = next.indexOf(name);
  if (hidden.length && (hidden.includes(name) || !order.includes(name))) {
    let victim = -1;
    next.forEach((n, i) => {
      if (n === name || hidden.includes(n)) return;
      if (victim < 0 || (used[n] ?? 0) <= (used[next[victim]] ?? 0)) victim = i;
    });
    if (victim >= 0) [next[victim], next[at]] = [next[at], next[victim]];
  }
  return { order: next, used: { ...used, [name]: now } };
}

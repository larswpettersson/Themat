// Var pennspetsen är, eller var den senast var, på sidorna. Pennor som kan
// hovra (t.ex. Apple Pencil på nyare iPad) ger läget även utan att nudda skärmen.

let last: { x: number; y: number } | null = null;

function track(e: PointerEvent) {
  if (e.pointerType !== "pen") return;
  if (!(e.target as Element | null)?.closest?.("main.pages")) return;
  last = { x: e.clientX, y: e.clientY };
}

if (typeof window !== "undefined") {
  for (const type of ["pointermove", "pointerdown", "pointerup"] as const)
    window.addEventListener(type, track, { capture: true, passive: true });
}

/** Pennans läge på skärmen, annars mitten av det som syns av sidorna. */
export function penPosition(): { x: number; y: number } {
  if (last) return last;
  const r = document.querySelector("main.pages")?.getBoundingClientRect();
  const left = Math.max(r?.left ?? 0, 0);
  const right = Math.min(r?.right ?? window.innerWidth, window.innerWidth);
  const top = Math.max(r?.top ?? 0, 0);
  return { x: (left + right) / 2, y: (top + window.innerHeight) / 2 };
}

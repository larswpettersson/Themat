import { useStore } from "../store";
import { PAGE_H, PAGE_W } from "../types";

/** Lägg fram linjalen mitt i den del av aktiv sida som syns (eller ta bort den). */
export function toggleRulerOnActivePage() {
  const s = useStore.getState();
  const page = s.activePage;
  const el = document.querySelector(`[data-testid="page"][data-page-index="${page}"]`);
  let cy = PAGE_H / 2;
  if (el) {
    const r = el.getBoundingClientRect();
    const top = Math.max(r.top, 0);
    const bottom = Math.min(r.bottom, window.innerHeight);
    if (bottom > top) cy = (((top + bottom) / 2 - r.top) * PAGE_W) / r.width;
  }
  s.toggleRuler(page, Math.min(Math.max(cy, 60), PAGE_H - 140));
}

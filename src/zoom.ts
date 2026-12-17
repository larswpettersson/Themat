import { flushSync } from "react-dom";
import { useStore } from "./store";

/** Delat läge mellan sidorna och zoomgesten. */
export const gestures = {
  /** Två fingrar nyper just nu: sidorna ska inte rita eller scrolla. */
  pinching: false,
  /** Antal fingrar på linjalen: då är två fingrar en linjalgest, inte zoom. */
  rulerFingers: 0,
};

/** Händelse som sidorna lyssnar på: avbryt det som första fingret påbörjade. */
export const PINCH_EVENT = "themat:pinch";

export const pagesEl = (): HTMLElement | null => document.querySelector<HTMLElement>("main.pages");

/** En punkt på en viss sida, i andelar av sidans bredd och höjd. */
export interface Anchor {
  page: Element;
  fx: number;
  fy: number;
}

/** Sidan under (eller närmast) en skärmpunkt, och var på den punkten ligger. */
export function anchorAt(x: number, y: number): Anchor | null {
  const pages = [...document.querySelectorAll("svg.page")];
  let best: Element | null = null;
  let bestD = Infinity;
  for (const p of pages) {
    const r = p.getBoundingClientRect();
    const dx = Math.max(r.left - x, 0, x - r.right);
    const dy = Math.max(r.top - y, 0, y - r.bottom);
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      best = p;
      bestD = d;
    }
  }
  if (!best) return null;
  const r = best.getBoundingClientRect();
  return { page: best, fx: (x - r.left) / r.width, fy: (y - r.top) / r.height };
}

/** Zooma och scrolla så att ankarpunkten hamnar på skärmpunkten (x, y). */
export function zoomAnchored(z: number, anchor: Anchor | null, x: number, y: number) {
  flushSync(() => useStore.getState().setZoom(z));
  const main = pagesEl();
  if (!anchor || !main || !anchor.page.isConnected) return;
  const r = anchor.page.getBoundingClientRect();
  main.scrollLeft += r.left + anchor.fx * r.width - x;
  window.scrollBy(0, r.top + anchor.fy * r.height - y);
}

/** Zooma kring en skärmpunkt (standard: mitten av det som syns av sidorna). */
export function zoomAt(z: number, x?: number, y?: number) {
  const main = pagesEl();
  const mr = main?.getBoundingClientRect();
  const top = Math.max(mr?.top ?? 0, 0);
  const px = x ?? (mr ? (Math.max(mr.left, 0) + Math.min(mr.right, window.innerWidth)) / 2 : window.innerWidth / 2);
  const py = y ?? (top + window.innerHeight) / 2;
  zoomAnchored(z, anchorAt(px, py), px, py);
}

import { useEffect, type RefObject } from "react";
import { flushSync } from "react-dom";
import { useStore, ZOOM_MAX } from "./store";
import { PAGE_H, PAGE_W, type Box } from "./types";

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

/** Så här långt nedanför sista sidan, i skärmpixlar, börjar en ny sida. */
const BELOW_LAST = 16;

/** Sidan som är närmast höjden y på skärmen. Lika med antalet sidor: nedanför den sista. */
export function pageAtHeight(y: number): number {
  const rects = [...document.querySelectorAll("svg.page")].map((p) => p.getBoundingClientRect());
  if (rects.length && y > rects[rects.length - 1].bottom + BELOW_LAST) return rects.length;
  const away = rects.map((r) => Math.max(r.top - y, 0, y - r.bottom));
  return Math.max(0, away.indexOf(Math.min(...away)));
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

/** Dubbeltryck och dra (som i kartappar): nedåt zoomar in, uppåt ut. dy i skärmpixlar. */
export function dragZoom(start: number, dy: number): number {
  return Math.min(ZOOM_MAX, Math.max(1, start * 2 ** (dy / 200)));
}

/** Zoom som får rutan (i sidpixlar) att fylla den synliga ytan, med lite marginal. */
export function fitZoom(box: Box, view: { w: number; h: number }, pageW1: number): number {
  // pageW1: sidans bredd på skärmen vid zoom 1.
  const s1 = pageW1 / PAGE_W;
  const margin = 0.85;
  const z = Math.min((view.w * margin) / Math.max(box.w * s1, 1), (view.h * margin) / Math.max(box.h * s1, 1));
  return Math.min(ZOOM_MAX, Math.max(1, z));
}

/** Zooma till en ruta på sidan pageIndex och lägg rutans mitt mitt i det synliga. Utan z: anpassa. */
/** Mjuk zoom runt en skärmpunkt: ankarpunkten står still under (x, y) hela tiden. */
export function animateZoom(z: number, anchor: Anchor | null, x: number, y: number, ms = 200) {
  const z0 = useStore.getState().zoom;
  const t0 = performance.now();
  const step = (now: number) => {
    const t = Math.min(1, (now - t0) / ms);
    const e = 1 - (1 - t) ** 3; // mjukt in mot slutet
    // Geometrisk interpolation, så att förstoringen känns jämn.
    zoomAnchored(z0 * (z / z0) ** e, anchor, x, y);
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/** Det synliga området för sidorna på skärmen (under verktygsraden). */
export function viewRect() {
  const mr = pagesEl()?.getBoundingClientRect();
  const bar = document.querySelector(".toolbar")?.getBoundingClientRect();
  // Spelaren: raden längst ned, och ordningen till höger eller (smal skärm) som en låda ovanför raden.
  const player = document.querySelector(".explain-bar")?.getBoundingClientRect();
  const panel = document.querySelector(".explain-edit")?.getBoundingClientRect();
  // Skrivfältet under en inspelning ligger överst på smala skärmar, annars ovanför raden.
  const rec = document.querySelector(".explain-recorder")?.getBoundingClientRect();
  const recTop = !!rec && rec.top < window.innerHeight / 2;
  const drawer = !!panel && panel.width > window.innerWidth / 2;
  return {
    left: Math.max(mr?.left ?? 0, 0),
    right: Math.min(mr?.right ?? window.innerWidth, panel && !drawer ? panel.left : window.innerWidth),
    top: Math.max(mr?.top ?? 0, bar?.bottom ?? 0, recTop ? rec.bottom : 0, 0),
    // Ligger rutan överst tar tangentbordet den nedre delen av skärmen.
    bottom: recTop
      ? Math.max(rec.bottom + 80, window.innerHeight * 0.6)
      : ((rec ?? (drawer ? panel : player))?.top ?? window.innerHeight),
  };
}

/** Zooma så att ankarpunkten hamnar mitt i det synliga området. */
export function zoomCentered(z: number, anchor: Anchor | null) {
  const v = viewRect();
  zoomAnchored(z, anchor, (v.left + v.right) / 2, (v.top + v.bottom) / 2);
}

export function zoomToBox(pageIndex: number, box: Box, z?: number) {
  const page = document.querySelector(`svg.page[data-page-index="${pageIndex}"]`);
  if (!pagesEl() || !page) return;
  const view = viewRect();
  const w = view.right - view.left;
  const h = view.bottom - view.top;
  const pageW1 = page.getBoundingClientRect().width / useStore.getState().zoom;
  const target = z ?? fitZoom(box, { w, h }, pageW1);
  zoomCentered(target, { page, fx: (box.x + box.w / 2) / PAGE_W, fy: (box.y + box.h / 2) / PAGE_H });
}

/** Scrolla mjukt så att rutan på sidan syns, om den inte redan gör det. */
export function showBox(pageIndex: number, box: Box) {
  const main = pagesEl();
  const page = document.querySelector(`svg.page[data-page-index="${pageIndex}"]`);
  if (!main || !page) return;
  const v = viewRect();
  const r = page.getBoundingClientRect();
  const k = r.width / PAGE_W;
  const b = { x: r.left + box.x * k, y: r.top + box.y * k, w: box.w * k, h: box.h * k };
  const pad = 12;
  const outY = b.y < v.top + pad || Math.min(b.y + b.h, b.y + v.bottom - v.top - 2 * pad) > v.bottom - pad;
  const outX = b.x < v.left || Math.min(b.x + b.w, b.x + v.right - v.left) > v.right;
  // Dragets början lite under mitten uppåt, så att det som kommer sedan får plats.
  if (outY) window.scrollBy({ top: b.y - (v.top + (v.bottom - v.top) * 0.35), behavior: "smooth" });
  if (outX) main.scrollBy({ left: b.x - (v.left + (v.right - v.left) * 0.25), behavior: "smooth" });
}

/** Syns någon del av rutan på skärmen? */
export function isInView(pageIndex: number, box: Box): boolean {
  const page = document.querySelector(`svg.page[data-page-index="${pageIndex}"]`);
  if (!page) return false;
  const v = viewRect();
  const r = page.getBoundingClientRect();
  const k = r.width / PAGE_W;
  const x = r.left + box.x * k;
  const y = r.top + box.y * k;
  return x < v.right && x + box.w * k > v.left && y < v.bottom && y + box.h * k > v.top;
}

/** Den del av sidan som syns, i sidpixlar. null om inget av den gör det. */
export function visiblePart(pageIndex: number): Box | null {
  const page = document.querySelector(`svg.page[data-page-index="${pageIndex}"]`);
  if (!page) return null;
  const v = viewRect();
  const r = page.getBoundingClientRect();
  const k = r.width / PAGE_W;
  const left = Math.max(v.left, r.left);
  const top = Math.max(v.top, r.top);
  const w = Math.min(v.right, r.right) - left;
  const h = Math.min(v.bottom, r.bottom) - top;
  return w > 0 && h > 0 ? { x: (left - r.left) / k, y: (top - r.top) / k, w: w / k, h: h / k } : null;
}

/** Ctrl + hjul (och nyp på Chromebookens styrplatta) zoomar kring muspekaren. */
export function useWheelZoom(ref: RefObject<HTMLElement | null>, enabled: boolean) {
  useEffect(() => {
    const main = ref.current;
    if (!main || !enabled) return;
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const z = useStore.getState().zoom * Math.exp(-e.deltaY * 0.01);
      zoomAnchored(z, anchorAt(e.clientX, e.clientY), e.clientX, e.clientY);
    };
    main.addEventListener("wheel", wheel, { passive: false });
    return () => main.removeEventListener("wheel", wheel);
  }, [ref, enabled]);
}

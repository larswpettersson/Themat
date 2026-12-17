import { useEffect, type RefObject } from "react";
import { useStore } from "./store";
import { anchorAt, gestures, PINCH_EVENT, zoomAnchored, type Anchor } from "./zoom";

/**
 * Nyp med två fingrar på sidorna för att zooma, och Ctrl + hjul (nyp på
 * Chromebookens styrplatta) gör samma sak. Punkten mellan fingrarna står still.
 * Pennan påverkas aldrig, och två fingrar på linjalen vrider linjalen i stället.
 */
export function usePinchZoom(ref: RefObject<HTMLElement | null>, enabled: boolean) {
  useEffect(() => {
    const main = ref.current;
    if (!main || !enabled) return;
    const touches = new Map<number, { x: number; y: number }>();
    let pinch: { dist: number; zoom: number; anchor: Anchor | null } | null = null;

    const pair = () => {
      const [a, b] = [...touches.values()];
      return { dist: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    };

    const down = (e: PointerEvent) => {
      if (e.pointerType !== "touch") return;
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size !== 2 || pinch || gestures.rulerFingers > 0) return;
      const p = pair();
      if (p.dist < 10) return;
      pinch = { dist: p.dist, zoom: useStore.getState().zoom, anchor: anchorAt(p.x, p.y) };
      gestures.pinching = true;
      window.dispatchEvent(new Event(PINCH_EVENT));
    };
    const move = (e: PointerEvent) => {
      const t = touches.get(e.pointerId);
      if (!t) return;
      t.x = e.clientX;
      t.y = e.clientY;
      if (!pinch || touches.size < 2) return;
      const p = pair();
      zoomAnchored((pinch.zoom * p.dist) / pinch.dist, pinch.anchor, p.x, p.y);
    };
    const up = (e: PointerEvent) => {
      if (!touches.delete(e.pointerId)) return;
      if (touches.size === 0) {
        pinch = null;
        gestures.pinching = false;
      } else if (pinch && touches.size < 2) {
        // Ett finger kvar: zoomen är klar, men fingret ska inte börja rita.
        pinch = null;
      }
    };
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const z = useStore.getState().zoom * Math.exp(-e.deltaY * 0.01);
      zoomAnchored(z, anchorAt(e.clientX, e.clientY), e.clientX, e.clientY);
    };

    main.addEventListener("pointerdown", down);
    main.addEventListener("pointermove", move);
    main.addEventListener("pointerup", up);
    main.addEventListener("pointercancel", up);
    main.addEventListener("wheel", wheel, { passive: false });
    return () => {
      main.removeEventListener("pointerdown", down);
      main.removeEventListener("pointermove", move);
      main.removeEventListener("pointerup", up);
      main.removeEventListener("pointercancel", up);
      main.removeEventListener("wheel", wheel);
      gestures.pinching = false;
    };
  }, [ref, enabled]);
}

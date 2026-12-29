import { useEffect } from "react";
import { LONG_PRESS_MS, LONG_PRESS_SLOP } from "../longPress";
import { useStore } from "../store";

/** Den grå ytan runt papperet, men inte knappar, rutor eller papperet självt. */
const GREY = "html, body, #root, main.pages, .page-slot, .page-wrap";
const isGrey = (t: EventTarget | null) => t instanceof Element && t.matches(GREY);
/** En hand som vilar bredvid papperet medan man skriver ska inte öppna menyn. */
const PEN_MS = 500;

/**
 * Snabbmenyn på den grå ytan: ett stilla finger, en stilla penna (där går det
 * inte att skriva, så den kapar inget streck) eller högerklick.
 */
export function useGreyPress() {
  useEffect(() => {
    let press: { id: number; x: number; y: number; timer: number } | null = null;
    /** Pekdonet som öppnade menyn, tills det lyfts. */
    let opener: number | null = null;
    let openedAt = -Infinity;
    let penAt = -Infinity;
    const touches = new Set<number>();
    const cancel = () => {
      if (press) clearTimeout(press.timer);
      press = null;
    };
    const open = (x: number, y: number) => useStore.getState().openPie(x, y);

    const onDown = (e: PointerEvent) => {
      cancel();
      if (e.pointerType === "touch") {
        // Första fingret: ett lyft som aldrig kom fram (appen i bakgrunden) ska inte räknas.
        if (e.isPrimary) touches.clear();
        touches.add(e.pointerId);
      }
      const writing = e.timeStamp - penAt < PEN_MS;
      if (e.pointerType === "pen") penAt = e.timeStamp;
      if (e.pointerType === "mouse" || !isGrey(e.target) || useStore.getState().pie) return;
      if (e.pointerType === "touch" && (writing || touches.size > 1)) return;
      const { pointerId: id, clientX: x, clientY: y } = e;
      press = {
        id,
        x,
        y,
        timer: window.setTimeout(() => {
          press = null;
          opener = id;
          openedAt = performance.now();
          open(x, y);
        }, LONG_PRESS_MS),
      };
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "pen") {
        penAt = e.timeStamp;
        if (press && press.id !== e.pointerId) cancel();
      }
      if (press?.id === e.pointerId && Math.hypot(e.clientX - press.x, e.clientY - press.y) > LONG_PRESS_SLOP) cancel();
    };
    const onEnd = (e: PointerEvent) => {
      touches.delete(e.pointerId);
      if (opener === e.pointerId) opener = null;
      if (e.pointerType === "pen") penAt = e.timeStamp;
      if (press?.id === e.pointerId) cancel();
    };
    // Svajpen mot ett val, utan att lyfta, ska inte scrolla sidan.
    const onTouchMove = (e: TouchEvent) => {
      if (opener !== null && e.cancelable) e.preventDefault();
    };
    const onContextMenu = (e: MouseEvent) => {
      if (!isGrey(e.target)) return;
      e.preventDefault();
      // Chromebook: systemets långa tryck kommer efter appens egen mätning. Menyn är redan öppnad, kanske redan använd.
      if (opener !== null || performance.now() - openedAt < 1000) return;
      cancel();
      open(e.clientX, e.clientY);
    };
    const passive = { capture: true, passive: true };
    window.addEventListener("pointerdown", onDown, passive);
    window.addEventListener("pointermove", onMove, passive);
    window.addEventListener("pointerup", onEnd, passive);
    window.addEventListener("pointercancel", onEnd, passive);
    document.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("contextmenu", onContextMenu);
    return () => {
      cancel();
      window.removeEventListener("pointerdown", onDown, passive);
      window.removeEventListener("pointermove", onMove, passive);
      window.removeEventListener("pointerup", onEnd, passive);
      window.removeEventListener("pointercancel", onEnd, passive);
      document.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("contextmenu", onContextMenu);
    };
  }, []);
}

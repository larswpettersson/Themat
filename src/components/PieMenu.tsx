import { Eraser, LassoSelect, Redo2, Undo2 } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useStore } from "../store";
import { colorLabel } from "../penColors";
import { PenMark } from "./icons";
import { zoomAt } from "../zoom";
import { useGreyPress } from "./useGreyPress";

// Snabbmeny i en cirkel. Öppnas med knappen Snabbmeny (håll fingret på den),
// långt tryck med pennan eller ett finger, eller högerklick. Välj genom att dra
// mot ett val och lyfta pennan (en gest), eller genom att trycka på valet.
// En svajp som passerar ett val och släpps längre ut väljer också det.

const R = 88; // radie till mitten av valen
const ITEM = 48;
/** Alltid åtta platser, även om ett val saknas. */
const SLOTS = 8;
const DEAD = 28; // inom den radien väljs inget
const SWIPE = 6; // så långt måste pekdonet röra sig för att räknas som en svajp
const OUTER = R + ITEM; // utanför: stäng utan val
const EDGE = R + ITEM / 2 + 2; // så nära skärmens kant får mitten ligga: alla val syns

interface Item {
  key: string;
  label: string;
  content: ReactNode;
  active: boolean;
  disabled?: boolean;
  run: () => void;
}

/** Så länge visas det valda efter att menyn stängts. */
const DONE_MS = 700;

interface Done {
  n: number;
  /** Uppe eller nere vid skärmens kant, i skärmpixlar från den. */
  edge: { top: number } | { bottom: number };
  label: string;
  content: ReactNode;
}

/**
 * Kvittot ligger vid kanten, aldrig där man tryckte: då är platsen fri för nästa
 * svajp, till exempel Ångra två gånger. Överst under verktygsraden, eller
 * nederst om man tryckte där uppe.
 */
function doneEdge(y: number): Done["edge"] {
  const top = Math.max(0, document.querySelector(".toolbar")?.getBoundingClientRect().bottom ?? 0) + 12;
  return y > top + 180 ? { top } : { bottom: 24 };
}

export function PieMenu() {
  useGreyPress();
  const pie = useStore((s) => s.pie);
  const [done, setDone] = useState<Done | null>(null);
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => setDone(null), DONE_MS);
    return () => clearTimeout(t);
  }, [done]);
  if (pie) {
    return (
      <Pie
        x={pie.x}
        y={pie.y}
        holdBy={pie.holdBy}
        onChosen={(d) => setDone((old) => ({ ...d, n: (old?.n ?? 0) + 1 }))}
      />
    );
  }
  // Kvitto: visar vad man svajpade på. Tar inte emot tryck, så man kan skriva direkt.
  return done ? (
    <div key={done.n} className="pie-done no-print" role="status" data-testid="pie-done" style={done.edge}>
      <span className="pie-done-icon">{done.content}</span>
      {done.label}
    </div>
  ) : null;
}

function Pie({ x, y, holdBy, onChosen }: { x: number; y: number; holdBy?: number; onChosen: (d: Omit<Done, "n">) => void }) {
  const s = useStore();
  const [hot, setHot] = useState<number | null>(null);
  /** Pekdon som är nedtryckta: var de började och vilket val de senast passerade. */
  const swipes = useRef(new Map<number, { x: number; y: number; down: boolean; far: boolean; passed: number | null }>());
  const backdrop = useRef<HTMLDivElement>(null);
  // iPad: beröringar på menyn ska inte bli webbläsarens gester (nyp, lupp).
  useEffect(() => {
    const el = backdrop.current;
    if (!el) return;
    const block = (e: TouchEvent) => e.cancelable && e.preventDefault();
    el.addEventListener("touchstart", block, { passive: false });
    el.addEventListener("touchmove", block, { passive: false });
    return () => {
      el.removeEventListener("touchstart", block);
      el.removeEventListener("touchmove", block);
    };
  }, []);
  // Håll menyn på skärmen.
  const cx = Math.min(Math.max(x, EDGE), window.innerWidth - EDGE);
  const cy = Math.min(Math.max(y, EDGE), window.innerHeight - EDGE);
  /** Nära skärmens kant ligger menyn en bit från fingret. */
  const moved = Math.hypot(cx - x, cy - y) > DEAD / 2;

  // Samma pennor på samma platser som i raden, med den färg eleven valt.
  const pen = (index: number): Item => {
    const { color, size } = s.pens.pens[index];
    return {
      key: `pen${index}`,
      label: `Penna ${colorLabel(color)}`,
      content: <PenMark size={size} color={color} />,
      active: s.tool === "pen" && s.penIndex === index,
      run: () => s.setPen(index),
    };
  };
  // Åtta fasta platser som väderstreck, medurs från norr (designprincip 6):
  // pennorna upptill, Ångra till vänster (bakåt), Gör om till höger (framåt),
  // Sudd nedåt, lasso och zoom 100 % snett nedåt. En plats betyder alltid samma sak.
  const items: Item[] = [
    pen(0), // N
    pen(2), // NO
    { key: "redo", label: "Gör om", content: <Redo2 size={22} />, active: false, disabled: s.future.length === 0, run: s.redo }, // O
    {
      key: "zoom",
      label: "Zoom 100 %",
      content: <span className="pie-zoom">100 %</span>,
      active: false,
      disabled: s.zoom === 1,
      run: () => zoomAt(1),
    }, // SO
    { key: "eraser", label: "Sudd", content: <Eraser size={22} />, active: s.tool === "eraser", run: () => s.setTool("eraser") }, // S
    {
      key: "lassoSelect",
      label: "Lasso",
      content: <LassoSelect size={22} />,
      active: s.tool === "lassoSelect",
      run: () => s.setTool("lassoSelect"),
    }, // SV
    { key: "undo", label: "Ångra", content: <Undo2 size={22} />, active: false, disabled: s.history.length === 0, run: s.undo }, // V
    pen(1), // NV
  ];
  const n = SLOTS;
  const angleOf = (i: number) => (i / n) * Math.PI * 2; // 0 = rakt upp, medurs

  const sectorAt = (px: number, py: number): number | null | "outside" => {
    const dx = px - cx;
    const dy = py - cy;
    const d = Math.hypot(dx, dy);
    if (d < DEAD) return null;
    if (d > OUTER + 20) return "outside";
    const a = (Math.atan2(dx, -dy) + Math.PI * 2) % (Math.PI * 2);
    return Math.round(a / ((Math.PI * 2) / n)) % n;
  };

  /**
   * Vad svajpen som öppnade menyn pekar på. Har menyn flyttats in från kanten
   * ligger fingret redan över ett val: då räknas bara val som svajpen når fram
   * till, och en liten rörelse väljer aldrig något.
   */
  const swipeAt = (px: number, py: number): number | null | "outside" | "between" => {
    if (Math.hypot(px - x, py - y) < DEAD) return null;
    if (!moved) return sectorAt(px, py);
    const d = Math.hypot(px - cx, py - cy);
    if (d < DEAD) return null;
    const i = items.findIndex((_, k) => Math.hypot(px - cx - Math.sin(angleOf(k)) * R, py - cy + Math.cos(angleOf(k)) * R) <= ITEM / 2 + 6);
    return i >= 0 ? i : d > OUTER + 20 ? "outside" : "between";
  };

  useEffect(() => {
    const close = useStore.getState().closePie;
    const choose = (i: number) => {
      const it = items[i];
      close();
      if (!it || it.disabled) return;
      it.run();
      onChosen({ edge: doneEdge(y), label: it.label, content: it.content });
    };
    /** Följ svajpen från förra punkten till den här, även när den är så snabb att den hoppar över ringen. */
    const track = (e: PointerEvent) => {
      const w = swipes.current.get(e.pointerId) ?? { x, y, down: false, far: false, passed: null };
      const d = Math.hypot(e.clientX - w.x, e.clientY - w.y);
      const n = Math.max(1, Math.ceil(d / 6));
      const at = w.down ? sectorAt : swipeAt;
      if (d > SWIPE || w.far) {
        for (let i = 1; i <= n; i++) {
          const sec = at(w.x + ((e.clientX - w.x) * i) / n, w.y + ((e.clientY - w.y) * i) / n);
          if (typeof sec === "number") w.passed = sec;
          else if (sec === null) w.passed = null;
        }
        w.far = true;
        w.x = e.clientX;
        w.y = e.clientY;
      }
      swipes.current.set(e.pointerId, w);
      return w;
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerId === holdBy) return;
      const w = e.buttons ? track(e) : null;
      const sec = (w && !w.down ? swipeAt : sectorAt)(e.clientX, e.clientY);
      setHot(typeof sec === "number" ? sec : sec === null ? null : (w?.passed ?? null));
    };
    const onUp = (e: PointerEvent) => {
      // Fingret på knappen Snabbmeny sköts av knappen själv.
      if (e.pointerId === holdBy) return;
      const w = track(e);
      swipes.current.delete(e.pointerId);
      // Trycket som öppnade menyn släpps utan att ha rört sig: menyn står kvar.
      if (!w.far && !w.down) return;
      const sec = (w.down ? sectorAt : swipeAt)(e.clientX, e.clientY);
      if (sec === "outside" || sec === "between") {
        if (w.passed !== null) choose(w.passed);
        else if (sec === "outside") close();
      } else if (sec !== null) choose(sec);
      // I mitten (t.ex. när pennan lyfts efter det långa trycket): menyn står kvar.
    };
    // Medan tummen håller knappen Snabbmeny väljer pennan redan när den nuddar
    // ett val: iPad kan annars avbryta lyftet när två beröringar pågår samtidigt.
    const onDown = (e: PointerEvent) => {
      swipes.current.set(e.pointerId, { x: e.clientX, y: e.clientY, down: true, far: false, passed: null });
      if (holdBy === undefined || e.pointerId === holdBy) return;
      const sec = sectorAt(e.clientX, e.clientY);
      if (typeof sec === "number") {
        e.preventDefault();
        choose(sec);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("keydown", onKey);
    };
  });

  return (
    <div ref={backdrop} className="pie-backdrop no-print" onContextMenu={(e) => e.preventDefault()}>
      <div className="pie" role="menu" aria-label="Snabbmeny" style={{ left: cx, top: cy }}>
        <div className="pie-ring" style={{ width: OUTER * 2, height: OUTER * 2, left: -OUTER, top: -OUTER }} />
        <div className="pie-center" aria-hidden>
          ×
        </div>
        {items.map((it, i) => {
          const a = angleOf(i);
          return (
            <button
              key={it.key}
              role="menuitem"
              aria-label={it.label}
              title={it.label}
              disabled={it.disabled}
              className={`pie-item${it.active ? " active" : ""}${hot === i ? " hot" : ""}`}
              style={{ left: Math.sin(a) * R - ITEM / 2, top: -Math.cos(a) * R - ITEM / 2, width: ITEM, height: ITEM }}
            >
              {it.content}
            </button>
          );
        })}
      </div>
    </div>
  );
}

import { Eraser, LassoSelect, Redo2, Undo2 } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { useStore } from "../store";
import { PEN_COLORS } from "../penColors";
import { zoomAt } from "../zoom";

// Snabbmeny i en cirkel. Öppnas med långt tryck med pennan, pennans knapp
// eller högerklick. Välj genom att dra mot ett val och lyfta pennan (en gest),
// eller genom att trycka på valet.

const R = 88; // radie till mitten av valen
const ITEM = 48;
/** Alltid åtta platser, även om ett val saknas. */
const SLOTS = 8;
const DEAD = 28; // inom den radien väljs inget
const OUTER = R + ITEM; // utanför: stäng utan val

interface Item {
  key: string;
  label: string;
  content: ReactNode;
  active: boolean;
  disabled?: boolean;
  run: () => void;
}

export function PieMenu() {
  const pie = useStore((s) => s.pie);
  // Pennans knapp hålls inne (även när pennan bara hovrar): menyn där pennan är.
  useEffect(() => {
    const onPen = (e: PointerEvent) => {
      if (e.pointerType !== "pen" || !(e.buttons & 2) || useStore.getState().pie) return;
      useStore.getState().openPie(e.clientX, e.clientY, true);
    };
    window.addEventListener("pointerdown", onPen, true);
    window.addEventListener("pointermove", onPen, true);
    return () => {
      window.removeEventListener("pointerdown", onPen, true);
      window.removeEventListener("pointermove", onPen, true);
    };
  }, []);
  if (!pie) return null;
  return <Pie x={pie.x} y={pie.y} hold={!!pie.hold} />;
}

function Pie({ x, y, hold }: { x: number; y: number; hold: boolean }) {
  const s = useStore();
  const [hot, setHot] = useState<number | null>(null);
  // Håll menyn på skärmen.
  const cx = Math.min(Math.max(x, OUTER), window.innerWidth - OUTER);
  const cy = Math.min(Math.max(y, OUTER), window.innerHeight - OUTER);

  const pen = (label: string): Item => {
    const p = PEN_COLORS.find((c) => c.label === label)!;
    return {
      key: p.color,
      label: `Penna ${p.label}`,
      content: <span className="pie-swatch" style={{ background: p.color }} />,
      active: s.tool === "pen" && s.penColor === p.color,
      run: () => s.setPen(p.color),
    };
  };
  // Åtta fasta platser som väderstreck, medurs från norr (designprincip 6):
  // pennorna upptill, Ångra till vänster (bakåt), Gör om till höger (framåt),
  // Sudd nedåt, lasso och zoom 100 % snett nedåt. En plats betyder alltid samma sak.
  const items: Item[] = [
    pen("Svart"), // N
    pen("Röd"), // NO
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
    pen("Blå"), // NV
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

  useEffect(() => {
    const close = useStore.getState().closePie;
    const choose = (i: number) => {
      const it = items[i];
      close();
      if (it && !it.disabled) it.run();
    };
    /** Pennans knapp släpps: välj det pennan pekar på, annars stäng. */
    const release = (e: PointerEvent) => {
      const sec = sectorAt(e.clientX, e.clientY);
      if (typeof sec === "number") choose(sec);
      else close();
    };
    const onMove = (e: PointerEvent) => {
      const sec = sectorAt(e.clientX, e.clientY);
      setHot(typeof sec === "number" ? sec : null);
      if (hold && e.pointerType === "pen" && !(e.buttons & 2)) release(e);
      // Pennans spets mot skärmen medan knappen hålls: välj det den pekar på.
      else if (hold && e.pointerType === "pen" && e.buttons & 1 && typeof sec === "number") choose(sec);
    };
    const onUp = (e: PointerEvent) => {
      if (hold && e.pointerType === "pen") return release(e);
      const sec = sectorAt(e.clientX, e.clientY);
      if (sec === "outside") close();
      else if (sec !== null) choose(sec);
      // I mitten (t.ex. när pennan lyfts efter det långa trycket): menyn står kvar.
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("keydown", onKey);
    };
  });

  return (
    <div className="pie-backdrop no-print" onContextMenu={(e) => e.preventDefault()}>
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

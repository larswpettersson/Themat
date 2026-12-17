import { useEffect } from "react";
import { useStore } from "../store";
import { GESTURES, MORE, SELECTION, TOOLS, type ToolHelp } from "./toolHelp";

function Rows({ items }: { items: ToolHelp[] }) {
  return (
    <ul className="help-list">
      {items
        .filter((t) => t.when !== false)
        .map((t) => (
          <li key={t.label}>
            <span className="help-icon">
              <t.icon size={20} strokeWidth={1.8} aria-hidden />
            </span>
            <span>
              <strong>{t.label}</strong> {t.help}
            </span>
          </li>
        ))}
    </ul>
  );
}

/** Rutan Hjälp: alla knappar med ikon, namn och en mening, och gesterna. */
export function HelpDialog() {
  const open = useStore((s) => s.helpOpen);
  const close = useStore((s) => s.setHelpOpen);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && close(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open, close]);
  if (!open) return null;
  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-label="Hjälp"
      onPointerDown={(e) => e.target === e.currentTarget && close(false)}
    >
      <div className="modal help">
        <h2>Hjälp</h2>
        <h3>Verktygsraden</h3>
        <Rows items={Object.values(TOOLS)} />
        <h3>Under Mer (⋯)</h3>
        <Rows items={Object.values(MORE)} />
        <h3>När du har ringat in något med lassot</h3>
        <Rows items={Object.values(SELECTION)} />
        <h3>Med fingrar och penna</h3>
        <ul className="help-list gestures">
          {GESTURES.map((g) => (
            <li key={g.what}>
              <span>
                <strong>{g.what}</strong> {g.how}
              </span>
            </li>
          ))}
        </ul>
        <div className="modal-actions">
          <button className="primary" autoFocus onClick={() => close(false)}>
            Stäng
          </button>
        </div>
      </div>
    </div>
  );
}

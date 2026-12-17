import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

/**
 * En knapp i verktygsraden som fäller ut en liten meny under sig. Menyn lägger
 * sig över sidan och flyttar aldrig något i raden. Den stängs vid ett val, vid
 * tryck utanför och med Esc.
 */
export function Popover({
  label,
  tip,
  trigger,
  menuLabel,
  align = "start",
  className = "icon",
  children,
}: {
  label: string;
  tip: string;
  trigger: ReactNode;
  menuLabel: string;
  align?: "start" | "end";
  className?: string;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        root.current?.querySelector("button")?.focus();
      }
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const menu = useRef<HTMLDivElement>(null);
  // Håll menyn inne på skärmen (t.ex. när verktygsraden radbryter och Mer hamnar till vänster).
  useLayoutEffect(() => {
    if (!open) return;
    const fit = () => {
      const el = menu.current;
      if (!el) return;
      el.style.translate = "";
      const r = el.getBoundingClientRect();
      const m = 8;
      let dx = 0;
      if (r.right > window.innerWidth - m) dx = window.innerWidth - m - r.right;
      if (r.left + dx < m) dx = m - r.left;
      if (dx) el.style.translate = `${Math.round(dx)}px 0`;
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [open]);

  // Fokus till det valda (eller första) alternativet när menyn öppnas.
  useEffect(() => {
    if (!open) return;
    const items = root.current?.querySelectorAll<HTMLElement>("[role^=menuitem]");
    const checked = root.current?.querySelector<HTMLElement>('[aria-checked="true"]');
    (checked ?? items?.[0])?.focus({ preventScroll: true });
  }, [open]);

  const onMenuKey = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const items = [...(root.current?.querySelectorAll<HTMLElement>("[role^=menuitem]") ?? [])];
    const i = items.indexOf(document.activeElement as HTMLElement);
    const next = items[(i + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length];
    next?.focus();
  };

  return (
    <span className="popover-root" ref={root}>
      <button
        className={`${className}${open ? " open" : ""}`}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        data-tip={open ? undefined : tip}
        onClick={() => setOpen((o) => !o)}
      >
        {trigger}
      </button>
      {open && (
        <div ref={menu} className={`popover ${align}`} role="menu" aria-label={menuLabel} onKeyDown={onMenuKey}>
          {children(() => setOpen(false))}
        </div>
      )}
    </span>
  );
}

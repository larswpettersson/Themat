import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * En knapp i verktygsraden som fäller ut en liten meny under sig. Menyn lägger
 * sig över sidan och flyttar aldrig något i raden. Den stängs vid ett val, vid
 * tryck utanför och med Esc. Den ligger sist i sidan, inte i raden: på iPhone
 * klipps annars menyn bort av raden som scrollar.
 */
export function Popover({
  label,
  tip,
  trigger,
  menuLabel,
  align = "start",
  className = "icon",
  inline = false,
  dialog = false,
  pressed,
  onTrigger,
  children,
}: {
  label: string;
  tip: string;
  trigger: ReactNode;
  menuLabel: string;
  align?: "start" | "end";
  className?: string;
  /** Menyn ligger kvar bredvid knappen, för rader som själva följer med sidan. */
  inline?: boolean;
  /** Rutan har fält att tabba mellan och är ingen meny. */
  dialog?: boolean;
  pressed?: boolean;
  /** false: trycket gjorde något annat, öppna inte. */
  onTrigger?: () => boolean;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node) && !menu.current?.contains(e.target as Node)) setOpen(false);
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

  // Lägg menyn under knappen, eller ovanför när den inte får plats där. Alltid inne på skärmen.
  useLayoutEffect(() => {
    if (!open) return;
    const fit = () => {
      const el = menu.current;
      const b = root.current?.getBoundingClientRect();
      if (!el || !b) return;
      el.style.translate = "";
      const r = el.getBoundingClientRect();
      const m = 8;
      const wanted = align === "end" ? b.right - r.width : b.left;
      const left = Math.max(m, Math.min(wanted, window.innerWidth - m - r.width));
      const lowest = window.innerHeight - m - r.height;
      const below = b.bottom + 6;
      const above = b.top - 6 - r.height;
      const top = below <= lowest ? below : above >= m ? above : Math.max(m, lowest);
      el.style.translate = `${Math.round(left - r.left)}px ${Math.round(top - r.top)}px`;
    };
    fit();
    window.addEventListener("resize", fit);
    window.addEventListener("scroll", fit, true);
    return () => {
      window.removeEventListener("resize", fit);
      window.removeEventListener("scroll", fit, true);
    };
  }, [open, align]);

  // Fokus till det valda (eller första) alternativet när menyn öppnas.
  useEffect(() => {
    if (!open) return;
    const items = menu.current?.querySelectorAll<HTMLElement>("[role^=menuitem]:not(:disabled), button:not(:disabled)");
    const checked = menu.current?.querySelector<HTMLElement>('[aria-checked="true"]');
    (checked ?? items?.[0])?.focus({ preventScroll: true });
  }, [open]);

  const onMenuKey = (e: React.KeyboardEvent) => {
    if (dialog) return;
    if (e.key === "Tab") {
      // Menyn ligger sist i sidan, så Tab ska utgå från knappen: bakåt stannar på den, framåt går till nästa.
      if (e.shiftKey) e.preventDefault();
      root.current?.querySelector("button")?.focus();
      setOpen(false);
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const items = [...(menu.current?.querySelectorAll<HTMLElement>("[role^=menuitem]:not(:disabled)") ?? [])];
    const i = items.indexOf(document.activeElement as HTMLElement);
    const next = items[(i + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length];
    next?.focus();
  };

  const list = open && (
    <div ref={menu} className="popover no-print" role={dialog ? "dialog" : "menu"} aria-label={menuLabel} onKeyDown={onMenuKey}>
      {children(() => setOpen(false))}
    </div>
  );

  return (
    <span className={`popover-root ${align}`} ref={root}>
      <button
        className={`${className}${open ? " open" : ""}`}
        aria-label={label}
        aria-haspopup={dialog ? "dialog" : "menu"}
        aria-pressed={pressed}
        aria-expanded={open}
        data-tip={open ? undefined : tip}
        onClick={() => (open || !onTrigger || onTrigger()) && setOpen(!open)}
      >
        {trigger}
      </button>
      {list && (inline ? list : createPortal(list, document.body))}
    </span>
  );
}

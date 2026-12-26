import { useEffect, useState } from "react";

const DELAY_MS = 300;

/**
 * Egna verktygstips för knappar med data-tip. De visas när musen eller pennan
 * (Pencil-hovring på iPad) vilar över knappen, aldrig vid beröring med fingret,
 * och försvinner så fort man trycker, flyttar bort eller scrollar.
 */
export function Tooltip() {
  const [tip, setTip] = useState<{ text: string; x: number; y: number; above: boolean } | null>(null);

  useEffect(() => {
    let timer = 0;
    let current: Element | null = null;
    const hide = () => {
      clearTimeout(timer);
      current = null;
      setTip(null);
    };
    const over = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const el = (e.target as Element | null)?.closest?.("[data-tip]") ?? null;
      if (el === current) return;
      hide();
      if (!el) return;
      current = el;
      timer = window.setTimeout(() => {
        const text = el.getAttribute("data-tip");
        if (!text || !el.isConnected) return;
        const r = el.getBoundingClientRect();
        // Knappar längst ned på skärmen (spelarraden) får tipset ovanför sig.
        const above = r.bottom + 70 > window.innerHeight;
        setTip({ text, x: r.left + r.width / 2, y: above ? window.innerHeight - r.top + 6 : r.bottom + 6, above });
      }, DELAY_MS);
    };
    const out = (e: PointerEvent) => {
      if (!current) return;
      const to = e.relatedTarget as Node | null;
      if (!to || !current.contains(to)) hide();
    };
    document.addEventListener("pointerover", over);
    document.addEventListener("pointerout", out);
    document.addEventListener("pointerdown", hide, true);
    document.addEventListener("keydown", hide, true);
    window.addEventListener("scroll", hide, true);
    return () => {
      hide();
      document.removeEventListener("pointerover", over);
      document.removeEventListener("pointerout", out);
      document.removeEventListener("pointerdown", hide, true);
      document.removeEventListener("keydown", hide, true);
      window.removeEventListener("scroll", hide, true);
    };
  }, []);

  if (!tip) return null;
  // Håll tipset inom skärmen även för knappar längst ut till höger.
  const left = Math.min(Math.max(tip.x, 90), window.innerWidth - 90);
  return (
    <div className="tooltip no-print" role="tooltip" style={tip.above ? { left, bottom: tip.y } : { left, top: tip.y }}>
      {tip.text}
    </div>
  );
}

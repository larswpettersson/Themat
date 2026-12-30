import { Play } from "lucide-react";
import { useEffect, useState } from "react";
import { usePlayer } from "../explain/player";
import { readingPace, speakInClick } from "../explain/speaker";
import type { Timeline } from "../explain/order";
import { CLIPS, clipTimeline, type Clip } from "../help/clips";
import { HelpClip } from "../help/HelpClip";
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

/** Rutan Hjälp: korta explanogram som visar hur man gör, och alla knappar med ikon, namn och en mening. */
export function HelpDialog() {
  const open = useStore((s) => s.helpOpen);
  return open ? <Help /> : null;
}

function Help() {
  const close = useStore((s) => s.setHelpOpen);
  const [tab, setTab] = useState<"clips" | "buttons">("clips");
  const [shown, setShown] = useState<{ clip: Clip; tl: Timeline } | null>(null);
  useEffect(() => {
    // Sidans eget explanogram ska inte tala samtidigt.
    usePlayer.getState().pause();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && close(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [close]);

  const show = (clip: Clip) => {
    const tl = clipTimeline(clip, readingPace());
    if (usePlayer.getState().voice) speakInClick(tl, 0, undefined, 1);
    setShown({ clip, tl });
  };
  const pick = (next: typeof tab) => {
    setTab(next);
    setShown(null);
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-label="Hjälp"
      onPointerDown={(e) => e.target === e.currentTarget && close(false)}
    >
      <div className="modal help">
        <div className="help-head">
          <h2>{shown?.clip.title ?? "Hjälp"}</h2>
          <button autoFocus onClick={() => close(false)}>
            Stäng
          </button>
        </div>
        {!shown && (
          <div className="help-tabs" role="group" aria-label="Visa">
            <button className={tab === "clips" ? "active" : ""} aria-pressed={tab === "clips"} onClick={() => pick("clips")}>
              Se hur man gör
            </button>
            <button className={tab === "buttons" ? "active" : ""} aria-pressed={tab === "buttons"} onClick={() => pick("buttons")}>
              Alla knappar
            </button>
          </div>
        )}
        {/* Rubriken och Stäng ligger still, bara det här scrollar. */}
        <div className="help-body" key={tab}>
          {tab === "buttons" ? (
            <>
              <h3>Verktygsraden</h3>
              <Rows items={Object.values(TOOLS)} />
              <h3>Under Mer (⋯)</h3>
              <Rows items={Object.values(MORE)} />
              <h3>När något är valt med lassot</h3>
              <Rows items={Object.values(SELECTION)} />
              <h3>Bra att veta</h3>
              <ul className="help-list">
                {GESTURES.map((g) => (
                  <li key={g.what}>
                    <span>
                      <strong>{g.what}</strong> {g.how}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : shown ? (
            <HelpClip clip={shown.clip} tl={shown.tl} onBack={() => setShown(null)} />
          ) : (
            <ul className="help-clips">
              {CLIPS.map((c) => (
                <li key={c.id}>
                  <button onClick={() => show(c)}>
                    <c.icon size={24} strokeWidth={1.8} aria-hidden />
                    <span>
                      <strong>{c.title}</strong>
                      {c.line}
                    </span>
                    <Play size={18} aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

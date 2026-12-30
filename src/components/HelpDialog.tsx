import { ChevronDown, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { usePlayer } from "../explain/player";
import { useRecorder } from "../explain/recorder";
import { readingPace, speakInClick } from "../explain/speaker";
import type { Timeline } from "../explain/order";
import { CLIPS, clipTimeline, type Clip } from "../help/clips";
import { HelpClip } from "../help/HelpClip";
import { hasAi } from "../settings";
import { useStore } from "../store";
import { entryOf, entryText } from "../subjects";
import { canDim } from "./canDim";
import { SizeLine } from "./icons";
import { GESTURES, MORE, SELECTION, shownAs, TOOLS, type ToolHelp } from "./toolHelp";

/** Knappar som inte visar sin ikon i raden ritas här som de ser ut där, så att man känner igen dem. */
function Look({ t }: { t: ToolHelp }) {
  const color = useStore((s) => s.penColor);
  const size = useStore((s) => s.penSize);
  const title = useStore((s) => s.notebook && entryText(entryOf(s.notebook)));
  const zoom = useStore((s) => Math.round(s.zoom * 100));
  if (t === TOOLS.color) return <span className="color-dot" style={{ background: color }} />;
  if (t === TOOLS.size) return <SizeLine size={size} color={color} />;
  if (t === TOOLS.zoom) return <small>{zoom} %</small>;
  if (t === TOOLS.block)
    return (
      <>
        <small>{title}</small>
        <ChevronDown size={12} aria-hidden />
      </>
    );
  return <t.icon size={20} strokeWidth={1.8} aria-hidden />;
}

function Rows({ items }: { items: ToolHelp[] }) {
  const ai = useStore((s) => hasAi(s.settings));
  const dim = useStore(canDim);
  return (
    <ul className="help-list">
      {items
        .flatMap((t) => (t === TOOLS.dim && !dim ? [] : (shownAs(t, ai) ?? [])))
        .map((t) => (
          <li key={t.label}>
            <span className="help-icon" aria-hidden>
              <Look t={t} />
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
  const box = useRef<HTMLDivElement>(null);
  const [opener] = useState(() => document.activeElement);
  useEffect(() => {
    // Sidans eget explanogram ska inte tala samtidigt, och mikrofonen ska inte höra filmens röst.
    usePlayer.getState().pause();
    if (useRecorder.getState().listening) useRecorder.getState().toggleMic();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return close(false);
      if (e.key !== "Tab") return;
      // Tab går runt i rutan, inte vidare till knapparna bakom.
      const all = [...box.current!.querySelectorAll<HTMLElement>("button:not(:disabled), [tabindex='0']")];
      const at = all.indexOf(document.activeElement as HTMLElement);
      e.preventDefault();
      all[at < 0 ? 0 : (at + (e.shiftKey ? all.length - 1 : 1)) % all.length]?.focus();
    };
    window.addEventListener("keydown", onKey);
    box.current!.querySelector<HTMLElement>("[data-close]")?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      // Öppnades Hjälp under Mer, eller har knappen flyttat dit, går fokus till Mer.
      const back =
        opener instanceof HTMLElement && opener.getClientRects().length
          ? opener
          : document.querySelector<HTMLElement>(".toolbar .popover-root.end > button");
      back?.focus({ preventScroll: true });
    };
  }, [close, opener]);
  /** Filmen som visades sist, så att Alla ger tillbaka fokus till dess knapp. */
  const last = useRef<Clip["id"] | null>(null);
  useEffect(() => {
    const find = (q: string) => box.current?.querySelector<HTMLElement>(q)?.focus({ preventScroll: true });
    if (shown) find(".help-controls .primary");
    else if (last.current) find(`[data-clip="${last.current}"]`);
    last.current = shown?.clip.id ?? null;
  }, [shown]);

  const show = (clip: Clip) => {
    const tl = clipTimeline(clip, readingPace());
    if (usePlayer.getState().voice) speakInClick(tl, 0, undefined, 1);
    setShown({ clip, tl });
  };
  const pick = (next: typeof tab) => {
    last.current = null;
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
      <div className="modal help" ref={box}>
        <div className="help-head">
          <h2>{shown?.clip.title ?? "Hjälp"}</h2>
          <button data-close onClick={() => close(false)}>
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
        <div className="help-body" key={tab} tabIndex={tab === "buttons" ? 0 : undefined}>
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
                  <button data-clip={c.id} onClick={() => show(c)}>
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

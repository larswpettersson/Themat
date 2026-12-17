import { ArrowDown, ArrowUp, Pause, Play, RotateCcw, Sparkles, X } from "lucide-react";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { stepAt, resolve, schedule, visiblePoints, type Timeline } from "../explain/order";
import { strokePath } from "../ink";
import { useStore } from "../store";
import { GRID, GRID_COLOR, GRID_WIDTH, PAGE_H, PAGE_W, type ExplainStep, type ImageEl, type Page } from "../types";

/**
 * Explanogram: sidan spelas upp i en logisk ordning, steg för steg, med hennes
 * egen handstil i rörelse. Bara det som står kvar spelas upp; det suddade och
 * handledarens tips kommer inte med. Ordningen är skrivordningen tills
 * handledaren föreslagit en annan eller den ändrats för hand.
 */
export function ExplainPlayer() {
  const index = useStore((s) => s.explainPage);
  const page = useStore((s) => (s.explainPage === null ? undefined : s.notebook?.pages[s.explainPage]));
  if (index === null || !page) return null;
  return <Player index={index} page={page} />;
}

function Player({ index, page }: { index: number; page: Page }) {
  const close = useStore((s) => s.closeExplain);
  const busy = useStore((s) => s.explainBusy);
  const suggest = useStore((s) => s.suggestExplain);
  const steps = useMemo(() => resolve(page), [page]);
  const tl = useMemo(() => schedule(page, steps), [page, steps]);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [editing, setEditing] = useState(false);

  // Ny ordning: börja om från början.
  const order = steps.map((s) => s.ids.join(",")).join("|");
  const prevOrder = useRef(order);
  useEffect(() => {
    if (prevOrder.current === order) return;
    prevOrder.current = order;
    setT(0);
    setPlaying(true);
  }, [order]);

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      let done = false;
      setT((x) => {
        const next = x + dt * speed;
        if (next >= tl.total) done = true;
        return Math.min(next, tl.total);
      });
      if (done) setPlaying(false);
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, tl.total]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  const step = stepAt(tl, t);
  const title = steps[step]?.title;
  const atEnd = t >= tl.total;
  const togglePlay = () => {
    if (atEnd) setT(0);
    setPlaying((p) => !p || atEnd);
  };
  const jump = (i: number) => {
    setT(tl.stepStarts[i] ?? 0);
    setPlaying(true);
  };

  return (
    <div className="explain-backdrop no-print" role="dialog" aria-label="Spela upp" data-ended={atEnd}>
      <div className="explain-stage">
        <ExplainPage page={page} tl={tl} t={t} />
        {editing && <EditPanel index={index} steps={steps} current={step} onJump={jump} />}
      </div>
      <div className="explain-bar">
        <button className="icon" aria-label={playing && !atEnd ? "Pausa" : "Spela"} onClick={togglePlay}>
          {playing && !atEnd ? <Pause size={20} aria-hidden /> : atEnd ? <RotateCcw size={20} aria-hidden /> : <Play size={20} aria-hidden />}
        </button>
        <div className="explain-timeline">
          <input
            type="range"
            aria-label="Tidslinje"
            min={0}
            max={Math.max(1, Math.round(tl.total))}
            value={Math.round(t)}
            onChange={(e) => {
              setT(Number(e.target.value));
              setPlaying(false);
            }}
          />
          <div className="explain-dots" aria-hidden>
            {tl.stepStarts.map((s, i) => (
              <span
                key={i}
                className={i <= step ? "on" : ""}
                style={{ left: `${(100 * s) / Math.max(1, tl.total)}%` }}
              />
            ))}
          </div>
        </div>
        <span className="explain-title" data-testid="explain-title">
          {title ?? `Steg ${step + 1} av ${steps.length}`}
        </span>
        <button
          className="explain-speed"
          aria-label="Hastighet"
          data-tip="Hastighet"
          onClick={() => setSpeed((s) => (s === 1 ? 2 : 1))}
        >
          {speed}×
        </button>
        <button className="ask" disabled={busy} onClick={() => void suggest(index)} data-tip="Handledaren föreslår en logisk ordning">
          <Sparkles size={18} aria-hidden />
          {busy ? "Tänker…" : "Föreslå ordning"}
        </button>
        <button className={editing ? "active" : ""} aria-expanded={editing} onClick={() => setEditing((e) => !e)}>
          Ändra
        </button>
        <button className="icon" aria-label="Stäng" data-tip="Stäng (Esc)" onClick={close}>
          <X size={20} aria-hidden />
        </button>
      </div>
    </div>
  );
}

/** Sidan som den ser ut vid tiden t: uppgiftsbilderna, och dragen så långt de hunnit ritas. */
const ExplainPage = memo(function ExplainPage({ page, tl, t }: { page: Page; tl: Timeline; t: number }) {
  const images = page.elements.filter((e): e is ImageEl => e.type === "image");
  return (
    <svg className="explain-page" viewBox={`0 0 ${PAGE_W} ${PAGE_H}`} data-testid="explain-page">
      <defs>
        <pattern id="explain-grid" width={GRID} height={GRID} patternUnits="userSpaceOnUse">
          <path d={`M${GRID} 0 L0 0 0 ${GRID}`} fill="none" stroke={GRID_COLOR} strokeWidth={GRID_WIDTH} />
        </pattern>
      </defs>
      <rect width={PAGE_W} height={PAGE_H} fill="#fff" />
      <rect width={PAGE_W} height={PAGE_H} fill="url(#explain-grid)" />
      {images.map((img) => (
        <image key={img.id} href={img.src} x={img.box.x} y={img.box.y} width={img.box.w} height={img.box.h} />
      ))}
      {tl.items.map((it) => {
        const n = visiblePoints(it, t);
        if (n === 0) return null;
        const s = it.stroke;
        const done = n >= s.points.length;
        return (
          <path
            key={s.id}
            data-id={s.id}
            data-done={done}
            d={strokePath(done ? s.points : s.points.slice(0, n), s.size, s.pressure, done)}
            fill={s.color}
          />
        );
      })}
    </svg>
  );
});

/** Ändra ordningen: flytta steg, eller be handledaren om ett nytt förslag med en kommentar. */
function EditPanel({
  index,
  steps,
  current,
  onJump,
}: {
  index: number;
  steps: ExplainStep[];
  current: number;
  onJump: (i: number) => void;
}) {
  const setExplain = useStore((s) => s.setExplain);
  const suggest = useStore((s) => s.suggestExplain);
  const busy = useStore((s) => s.explainBusy);
  const [comment, setComment] = useState("");
  const move = (i: number, d: -1 | 1) => {
    const next = [...steps];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    setExplain(index, { steps: next, by: "edited", updatedAt: Date.now() });
  };
  return (
    <aside className="explain-edit" aria-label="Ändra ordningen">
      <h3>Ordningen</h3>
      <ol>
        {steps.map((st, i) => (
          <li key={st.ids[0]} className={i === current ? "current" : ""}>
            <button className="link-button" onClick={() => onJump(i)}>
              {st.title ?? `Steg ${i + 1}`}
            </button>
            <span className="explain-count">{st.ids.length} drag</span>
            <button className="icon small" aria-label={`Flytta steg ${i + 1} upp`} disabled={i === 0} onClick={() => move(i, -1)}>
              <ArrowUp size={16} aria-hidden />
            </button>
            <button
              className="icon small"
              aria-label={`Flytta steg ${i + 1} ned`}
              disabled={i === steps.length - 1}
              onClick={() => move(i, 1)}
            >
              <ArrowDown size={16} aria-hidden />
            </button>
          </li>
        ))}
      </ol>
      <label>
        Säg till handledaren hur ordningen ska ändras
        <textarea
          aria-label="Kommentar till förslaget"
          rows={3}
          value={comment}
          placeholder="T.ex. visa figuren före ekvationen"
          onChange={(e) => setComment(e.target.value)}
          onKeyDown={(e) => e.stopPropagation()}
        />
      </label>
      <button
        className="primary"
        disabled={busy || !comment.trim()}
        onClick={() => {
          void suggest(index, comment).then(() => setComment(""));
        }}
      >
        {busy ? "Tänker…" : "Nytt förslag"}
      </button>
    </aside>
  );
}

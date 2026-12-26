import { ArrowDown, ArrowUp, GripVertical, ListOrdered, Pause, Play, RotateCcw, Sparkles, Trash2, X } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { currentStep, resolve, schedule } from "../explain/order";
import { usePlayer } from "../explain/player";
import { unionBox } from "../geometry";
import { boxOf } from "../selection";
import { useStore } from "../store";
import type { ExplainStep, Page } from "../types";
import { showBox } from "../zoom";

/**
 * Explanogram: sidan spelas upp där den ligger, steg för steg, med hennes egen
 * handstil i rörelse. Här finns bara raden längst ned och ordningen vid sidan
 * om; själva sidan ritas av PageView, så allt som går att göra på sidan går att
 * göra här också. Bara det som står kvar spelas upp.
 */
export function ExplainPlayer() {
  const index = usePlayer((s) => s.page);
  const page = useStore((s) => (index === null ? undefined : s.notebook?.pages[index]));
  if (index === null || !page) return null;
  return <Player index={index} page={page} />;
}

function Player({ index, page }: { index: number; page: Page }) {
  const { close, play, pause, seek } = usePlayer.getState();
  const { t, playing, showing, speed, panel, selected } = usePlayer();
  const busy = useStore((s) => s.explainBusy);
  const suggest = useStore((s) => s.suggestExplain);
  const steps = useMemo(() => resolve(page), [page]);
  const tl = useMemo(() => schedule(page, steps), [page, steps]);

  useLayoutEffect(() => {
    usePlayer.setState((s) => ({ tl, t: Math.min(s.t, tl.total) }));
  }, [tl]);

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const s = usePlayer.getState();
      const next = Math.min(s.t + (now - last) * s.speed, s.tl.total);
      last = now;
      if (next >= s.tl.total) {
        usePlayer.setState({ t: next, playing: false });
        return;
      }
      usePlayer.setState({ t: next });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  // Följ med när nästa drag ritas utanför det som syns.
  const drawing = playing ? tl.items.findLast((it) => it.start <= t)?.stroke : undefined;
  useEffect(() => {
    if (drawing) showBox(index, drawing.bbox);
  }, [index, drawing]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Esc stänger det översta först: menyer, rutor och markeringen.
      const s = useStore.getState();
      const typing = (e.target as Element | null)?.closest?.("input, textarea");
      if (s.pie || s.selection || s.tool === "lassoSelect" || typing || document.querySelector("[role=menu], [role=dialog]")) return;
      close();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [close]);

  const step = currentStep({ tl, t, selected }, steps);
  const atEnd = showing && !playing && t >= tl.total;
  const togglePlay = () => {
    if (playing) return pause();
    useStore.getState().clearSelection();
    if (selected !== null) play(tl.stepStarts[step] ?? 0);
    else play(t >= tl.total ? 0 : t);
  };

  return (
    <>
      {panel && <OrderPanel index={index} page={page} steps={steps} current={step} starts={tl.stepStarts} />}
      <div className="explain-bar no-print" role="region" aria-label="Spela upp" data-ended={atEnd}>
        <button className="icon" aria-label={playing ? "Pausa" : "Spela"} onClick={togglePlay}>
          {playing ? <Pause size={20} aria-hidden /> : atEnd ? <RotateCcw size={20} aria-hidden /> : <Play size={20} aria-hidden />}
        </button>
        <div className="explain-timeline">
          <input
            type="range"
            aria-label="Tidslinje"
            min={0}
            max={Math.max(1, Math.round(tl.total))}
            value={Math.round(t)}
            onChange={(e) => {
              useStore.getState().clearSelection();
              seek(Number(e.target.value));
            }}
          />
          <div className="explain-dots" aria-hidden>
            {tl.stepStarts.map((s, i) => (
              <span key={i} className={i <= step ? "on" : ""} style={{ left: `${(100 * s) / Math.max(1, tl.total)}%` }} />
            ))}
          </div>
        </div>
        <span className="explain-title" data-testid="explain-title">
          {steps.length ? (steps[step]?.title ?? `Steg ${step + 1} av ${steps.length}`) : "Inget att spela"}
        </span>
        <button
          className="explain-speed"
          aria-label="Hastighet"
          data-tip="Hastighet"
          onClick={() => usePlayer.setState({ speed: speed === 1 ? 2 : 1 })}
        >
          {speed}×
        </button>
        <button className="ask" disabled={busy} onClick={() => void suggest(index)} aria-label="Föreslå ordning" data-tip="Handledaren föreslår en logisk ordning">
          <Sparkles size={18} aria-hidden />
          <span className="explain-text">{busy ? "Tänker…" : "Föreslå ordning"}</span>
        </button>
        <button
          className={`icon${panel ? " active" : ""}`}
          aria-label="Ordningen"
          data-tip="Ordningen: flytta, ändra och ta bort steg"
          aria-expanded={panel}
          onClick={() => usePlayer.setState({ panel: !panel })}
        >
          <ListOrdered size={20} aria-hidden />
        </button>
        <button className="icon" aria-label="Stäng uppspelningen" data-tip="Stäng (Esc)" onClick={close}>
          <X size={20} aria-hidden />
        </button>
      </div>
    </>
  );
}

/** Ordningen: välj steg, flytta, byt rubrik, ta bort, eller be handledaren om ett nytt förslag. */
function OrderPanel({
  index,
  page,
  steps,
  current,
  starts,
}: {
  index: number;
  page: Page;
  steps: ExplainStep[];
  current: number;
  starts: number[];
}) {
  const s = useStore.getState();
  const suggest = useStore((st) => st.suggestExplain);
  const busy = useStore((st) => st.explainBusy);
  const selection = useStore((st) => (st.selection?.pageIndex === index ? st.selection : null));
  const selected = usePlayer((p) => p.selected);
  const [comment, setComment] = useState("");
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null);
  const list = useRef<HTMLOListElement>(null);
  const panel = useRef<HTMLElement>(null);

  // Panelen ligger under verktygsraden, som kan vara en eller två rader hög.
  useLayoutEffect(() => {
    const place = () => {
      const bottom = document.querySelector(".toolbar")?.getBoundingClientRect().bottom ?? 0;
      panel.current?.style.setProperty("--top", `${Math.max(0, bottom)}px`);
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, []);

  const picked = new Set(selection?.ids);
  const isPicked = (st: ExplainStep) => st.ids.every((id) => picked.has(id));
  const checked = steps.flatMap((st, i) => (isPicked(st) ? [i] : []));
  const hidden = page.explain?.hidden?.length ?? 0;

  const pick = (indexes: number[]) => {
    s.selectIds(index, indexes.flatMap((i) => steps[i].ids));
  };
  const choose = (i: number) => {
    usePlayer.setState({ t: starts[i] ?? 0 });
    usePlayer.getState().select(steps[i].ids[0]);
    pick([i]);
    const ids = new Set(steps[i].ids);
    showBox(index, page.elements.filter((e) => ids.has(e.id)).map(boxOf).reduce(unionBox));
  };
  const toggle = (i: number) => {
    usePlayer.getState().edit();
    pick(checked.includes(i) ? checked.filter((c) => c !== i) : [...checked, i]);
  };
  const save = (next: ExplainStep[]) =>
    s.setExplain(index, { steps: next, hidden: page.explain?.hidden, by: "edited", updatedAt: Date.now() });
  const move = (from: number, to: number) => {
    if (from === to || to < 0 || to >= steps.length) return;
    const next = [...steps];
    next.splice(to, 0, ...next.splice(from, 1));
    save(next);
  };
  const rename = (i: number, title: string) => {
    const clean = title.trim() || undefined;
    if (clean !== steps[i].title) save(steps.map((st, j) => (j === i ? { ...st, title: clean } : st)));
  };
  const hide = (indexes: number[]) => {
    usePlayer.setState({ selected: null });
    s.hideSteps(index, indexes);
  };
  /** Platsen i listan som fingret är vid. */
  const rowAt = (y: number) => {
    const rows = [...(list.current?.children ?? [])];
    const i = rows.findIndex((r) => y < r.getBoundingClientRect().bottom);
    return i < 0 ? rows.length - 1 : i;
  };

  return (
    <aside ref={panel} className="explain-edit no-print" aria-label="Ordningen">
      <div className="explain-head">
        <label className="explain-all">
          <input
            type="checkbox"
            checked={steps.length > 0 && checked.length === steps.length}
            onChange={() => {
              usePlayer.getState().edit();
              pick(checked.length === steps.length ? [] : steps.map((_, i) => i));
            }}
          />
          Välj alla
        </label>
        {checked.length > 1 && (
          <button onClick={() => hide(checked)}>
            <Trash2 size={16} aria-hidden /> Ta bort {checked.length} steg
          </button>
        )}
      </div>
      <ol ref={list}>
        {steps.map((st, i) => {
          const open = selected !== null && i === current;
          const name = st.title ?? `Steg ${i + 1}`;
          return (
            <li
              key={st.ids[0]}
              data-testid="explain-step"
              className={`${i === current ? "current" : ""}${open ? " open" : ""}${drag?.from === i ? " dragging" : ""}${drag && drag.to === i && drag.from !== i ? (drag.to > drag.from ? " drop-after" : " drop-before") : ""}`}
            >
              <div className="explain-row">
                <span
                  className="explain-grip"
                  title="Dra för att flytta"
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setDrag({ from: i, to: i });
                  }}
                  onPointerMove={(e) => drag && setDrag({ from: drag.from, to: rowAt(e.clientY) })}
                  onPointerUp={() => {
                    if (drag) move(drag.from, drag.to);
                    setDrag(null);
                  }}
                  onPointerCancel={() => setDrag(null)}
                >
                  <GripVertical size={16} aria-hidden />
                </span>
                <input type="checkbox" aria-label={`Markera ${name}`} checked={isPicked(st)} onChange={() => toggle(i)} />
                <button className="link-button" aria-expanded={open} onClick={() => choose(i)}>
                  {name}
                </button>
              </div>
              {open && (
                <div className="explain-tools">
                  <input
                    aria-label="Rubrik"
                    placeholder={`Steg ${i + 1}`}
                    maxLength={60}
                    defaultValue={st.title ?? ""}
                    onBlur={(e) => rename(i, e.target.value)}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur();
                    }}
                  />
                  <button className="icon small" aria-label="Flytta upp" disabled={i === 0} onClick={() => move(i, i - 1)}>
                    <ArrowUp size={16} aria-hidden />
                  </button>
                  <button className="icon small" aria-label="Flytta ned" disabled={i === steps.length - 1} onClick={() => move(i, i + 1)}>
                    <ArrowDown size={16} aria-hidden />
                  </button>
                  <button
                    className="icon small"
                    aria-label="Ta bort steget"
                    title="Ta bort ur uppspelningen. Skriften finns kvar på sidan."
                    onClick={() => hide([i])}
                  >
                    <Trash2 size={16} aria-hidden />
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {hidden > 0 && (
        <button className="link-button" onClick={() => s.showHidden(index)}>
          Borttagna steg ({hidden}): visa igen
        </button>
      )}
      {page.explain && (
        <button
          onClick={() => {
            usePlayer.setState({ selected: null });
            s.clearSelection();
            s.setExplain(index, undefined);
          }}
        >
          Ta bort förslaget
        </button>
      )}
      <label className="explain-comment">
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

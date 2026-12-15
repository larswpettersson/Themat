import { memo, useEffect, useRef, useState } from "react";
import { unionBox } from "../geometry";
import { markupPath } from "../hints/markup";
import { strokePath } from "../ink";
import { useStore } from "../store";
import {
  GRID,
  GRID_COLOR,
  GRID_WIDTH,
  HINT_COLOR,
  HINT_FONT_SIZE,
  HINT_LINE_HEIGHT,
  LASSO_COLOR,
  PAGE_H,
  PAGE_W,
  type Box,
  type El,
  type HintEl,
  type ImageEl,
  type Pt,
  type StrokeEl,
} from "../types";

const ERASER_RADIUS = 10;


/** Elevens färdiga drag. Memoiserad så att den inte ritas om vid varje pennrörelse. */
const StrokeLayer = memo(function StrokeLayer({ elements }: { elements: El[] }) {
  return (
    <g>
      {elements
        .filter((e): e is StrokeEl => e.type === "stroke")
        .map((s) => (
          <path
            key={s.id}
            d={strokePath(s.points, s.size, s.pressure)}
            fill={s.color}
            data-author={s.meta.author}
            data-id={s.id}
          />
        ))}
    </g>
  );
});

function HintView({ hint, dimAll, interactive }: { hint: HintEl; dimAll: boolean; interactive: boolean }) {
  const toggleHint = useStore((s) => s.toggleHint);
  const removeElement = useStore((s) => s.removeElement);
  const d = markupPath(hint.markup, hint.box, hint.target, hint.id);
  const opacity = dimAll || hint.dimmed ? 0.3 : 1;
  return (
    <g
      className={`hint${interactive ? " interactive" : ""}`}
      data-author={hint.meta.author}
      data-hint-group={hint.meta.hintGroupId}
      data-testid="hint"
      opacity={opacity}
      onClick={interactive ? () => toggleHint(hint.id) : undefined}
    >
      <title>{interactive ? "Klicka för att dämpa eller visa" : hint.text}</title>
      {d && <path d={d} fill="none" stroke={HINT_COLOR} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />}
      <rect className="hint-hit" x={hint.box.x - 4} y={hint.box.y - 4} width={hint.box.w + 8} height={hint.box.h + 8} />
      <text fill={HINT_COLOR} fontFamily="Caveat, cursive" fontSize={HINT_FONT_SIZE}>
        {hint.lines.map((line, i) => (
          <tspan key={i} x={hint.box.x} y={hint.box.y + (i + 1) * HINT_LINE_HEIGHT - 6}>
            {line}
          </tspan>
        ))}
      </text>
      {interactive && (
        <g
          className="hint-close no-print"
          onClick={(e) => {
            e.stopPropagation();
            removeElement(hint.id);
          }}
        >
          <title>Ta bort anteckningen</title>
          <circle cx={hint.box.x + hint.box.w + 10} cy={hint.box.y - 2} r={10} />
          <path
            d={`M${hint.box.x + hint.box.w + 6} ${hint.box.y - 6} l8 8 m0 -8 l-8 8`}
            stroke="#fff"
            strokeWidth={2}
          />
        </g>
      )}
    </g>
  );
}

function ImageView({
  img,
  selected,
  interactive,
  toPage,
}: {
  img: ImageEl;
  selected: boolean;
  interactive: boolean;
  toPage: (e: React.PointerEvent) => [number, number];
}) {
  const { select, updateBox, removeElement, checkpoint } = useStore.getState();
  const drag = useRef<{ mode: "move" | "resize"; start: [number, number]; orig: Box } | null>(null);

  const begin = (mode: "move" | "resize") => (e: React.PointerEvent) => {
    if (!interactive) return;
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    select(img.id);
    checkpoint();
    drag.current = { mode, start: toPage(e), orig: img.box };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const [x, y] = toPage(e);
    const dx = x - d.start[0];
    const dy = y - d.start[1];
    if (d.mode === "move") {
      updateBox(img.id, { ...d.orig, x: d.orig.x + dx, y: d.orig.y + dy });
    } else {
      const w = Math.max(60, d.orig.w + dx);
      updateBox(img.id, { ...d.orig, w, h: (w * d.orig.h) / d.orig.w });
    }
  };
  const end = () => {
    drag.current = null;
  };

  const { x, y, w, h } = img.box;
  return (
    <g data-author={img.meta.author} data-testid="task-image" className={interactive ? "task interactive" : "task"}>
      <image
        href={img.src}
        x={x}
        y={y}
        width={w}
        height={h}
        preserveAspectRatio="none"
        onPointerDown={begin("move")}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
      />
      {selected && interactive && (
        <g className="no-print">
          <rect x={x - 2} y={y - 2} width={w + 4} height={h + 4} fill="none" stroke="#2563eb" strokeDasharray="6 4" />
          <rect
            className="resize-handle"
            x={x + w - 8}
            y={y + h - 8}
            width={16}
            height={16}
            onPointerDown={begin("resize")}
            onPointerMove={move}
            onPointerUp={end}
          >
            <title>Dra för att ändra storlek</title>
          </rect>
          <g className="image-delete" onClick={() => removeElement(img.id)}>
            <title>Ta bort uppgiften</title>
            <circle cx={x + w} cy={y} r={12} />
            <path d={`M${x + w - 5} ${y - 5} l10 10 m0 -10 l-10 10`} stroke="#fff" strokeWidth={2} />
          </g>
        </g>
      )}
    </g>
  );
}

/** Pågående penndrag: egen komponent så att bara den ritas om under ritandet. */
function LiveStroke({ points, color, size, pressure }: { points: Pt[]; color: string; size: number; pressure: boolean }) {
  return <path d={strokePath(points, size, pressure, false)} fill={color} />;
}

/** Lasso: streckad orange linje. Stängd och svagt fylld när frågan är skickad. */
function LassoPath({ points, closed, color = LASSO_COLOR }: { points: [number, number][]; closed: boolean; color?: string }) {
  const d = points.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ") + (closed ? " Z" : "");
  return (
    <path
      d={d}
      fill={closed ? color : "none"}
      fillOpacity={0.06}
      stroke={color}
      strokeWidth={2.5}
      strokeDasharray="9 6"
      strokeLinejoin="round"
      className="no-print"
      data-testid="lasso"
      pointerEvents="none"
    />
  );
}

/** Ruta runt markerade element. */
function selectionBox(elements: El[], ids: string[]): Box | null {
  const set = new Set(ids);
  let box: Box | null = null;
  for (const e of elements) {
    if (!set.has(e.id)) continue;
    const b = e.type === "stroke" ? e.bbox : e.box;
    box = box ? unionBox(box, b) : b;
  }
  return box;
}

/** Minsta storlek på en inringning, i sidpixlar. */
const MIN_LASSO = 20;

export const PageView = memo(function PageView({ index, elements }: { index: number; elements: El[] }) {
  const tool = useStore((s) => s.tool);
  const penColor = useStore((s) => s.penColor);
  const penSize = useStore((s) => s.penSize);
  const hintsDimmed = useStore((s) => s.hintsDimmed);
  const selectedId = useStore((s) => s.selectedId);
  const pendingLasso = useStore((s) => (s.lasso?.pageIndex === index ? s.lasso : null));
  const [liveLasso, setLiveLasso] = useState<[number, number][] | null>(null);
  const lassoPoints = useRef<[number, number][]>([]);
  const selection = useStore((s) => (s.selection?.pageIndex === index ? s.selection : null));
  const moveDrag = useRef<{ x: number; y: number } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [live, setLive] = useState<{ points: Pt[]; pressure: boolean } | null>(null);
  const activePointer = useRef<number | null>(null);
  const livePoints = useRef<Pt[]>([]);
  const livePressure = useRef(false);
  const raf = useRef(0);
  const fingerScroll = useRef<{ id: number; y: number } | null>(null);

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const toPage = (e: { clientX: number; clientY: number }): [number, number] => {
    const r = svgRef.current!.getBoundingClientRect();
    return [((e.clientX - r.left) * PAGE_W) / r.width, ((e.clientY - r.top) * PAGE_H) / r.height];
  };

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const s = useStore.getState();
    if (tool === "pan") return;
    if (e.pointerType === "pen") s.setPenSeen();
    // När en penna har använts ritar fingrar inte längre (handflatsskydd),
    // i stället scrollar ett finger sidan. Pennan skriver, fingret bläddrar.
    if (e.pointerType === "touch" && s.penSeen) {
      svgRef.current!.setPointerCapture(e.pointerId);
      fingerScroll.current = { id: e.pointerId, y: e.clientY };
      return;
    }
    if (e.pointerType === "mouse" && e.button !== 0) return;
    // Pennans knapp (eller högerknapp med penna): öppna snabbmenyn direkt.
    if (e.pointerType === "pen" && e.buttons & 2) {
      e.preventDefault();
      s.openPie(e.clientX, e.clientY);
      return;
    }
    s.setActivePage(index);
    if (tool === "select") {
      s.select(null);
      return;
    }
    svgRef.current!.setPointerCapture(e.pointerId);
    activePointer.current = e.pointerId;
    const [x, y] = toPage(e);
    if (tool === "lassoSelect") {
      const box = selection ? selectionBox(elements, selection.ids) : null;
      if (box && x >= box.x - 6 && x <= box.x + box.w + 6 && y >= box.y - 6 && y <= box.y + box.h + 6) {
        s.checkpoint();
        moveDrag.current = { x, y };
        return;
      }
      s.clearSelection();
    }
    if (tool === "lasso" || tool === "lassoSelect") {
      lassoPoints.current = [[x, y]];
      setLiveLasso(lassoPoints.current);
    } else if (tool === "pen") {
      livePressure.current = e.pointerType === "pen" && e.pressure > 0;
      livePoints.current = [[x, y, livePressure.current ? e.pressure : 0.5]];
      setLive({ points: livePoints.current, pressure: livePressure.current });
    } else if (tool === "eraser") {
      s.checkpoint();
      s.eraseAt(index, x, y, ERASER_RADIUS);
    }
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const fs = fingerScroll.current;
    if (fs && fs.id === e.pointerId) {
      window.scrollBy(0, fs.y - e.clientY);
      fs.y = e.clientY;
      return;
    }
    if (activePointer.current !== e.pointerId) return;
    const events = e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent];
    if (moveDrag.current) {
      const [x, y] = toPage(e);
      useStore.getState().moveSelection(x - moveDrag.current.x, y - moveDrag.current.y);
      moveDrag.current = { x, y };
      return;
    }
    if (tool === "lasso" || tool === "lassoSelect") {
      lassoPoints.current.push(toPage(e));
      if (!raf.current) {
        raf.current = requestAnimationFrame(() => {
          raf.current = 0;
          setLiveLasso(lassoPoints.current.slice());
        });
      }
    } else if (tool === "pen") {
      for (const ev of events.length ? events : [e.nativeEvent]) {
        const [x, y] = toPage(ev);
        livePoints.current.push([x, y, livePressure.current ? ev.pressure : 0.5]);
      }
      // Rita om högst en gång per bildruta.
      if (!raf.current) {
        raf.current = requestAnimationFrame(() => {
          raf.current = 0;
          setLive({ points: livePoints.current.slice(), pressure: livePressure.current });
        });
      }
    } else if (tool === "eraser") {
      const [x, y] = toPage(e);
      useStore.getState().eraseAt(index, x, y, ERASER_RADIUS);
    }
  };

  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (fingerScroll.current?.id === e.pointerId) {
      fingerScroll.current = null;
      return;
    }
    if (activePointer.current !== e.pointerId) return;
    activePointer.current = null;
    if (tool === "pen" && livePoints.current.length) {
      useStore.getState().addStroke(index, livePoints.current, livePressure.current);
    }
    if (moveDrag.current) {
      moveDrag.current = null;
      return;
    }
    if (tool === "lasso" || tool === "lassoSelect") {
      const pts = lassoPoints.current;
      lassoPoints.current = [];
      setLiveLasso(null);
      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      const big = Math.max(...xs) - Math.min(...xs) >= MIN_LASSO && Math.max(...ys) - Math.min(...ys) >= MIN_LASSO;
      if (e.type === "pointerup" && pts.length >= 3 && big) {
        if (tool === "lasso") void useStore.getState().askTutor({ pageIndex: index, points: pts });
        else useStore.getState().selectInLasso(index, pts);
      }
    }
    livePoints.current = [];
    cancelAnimationFrame(raf.current);
    raf.current = 0;
    setLive(null);
  };

  const drawing = tool === "pen" || tool === "eraser" || tool === "lasso" || tool === "lassoSelect";

  // Långt tryck med pennan, pennans knapp eller högerklick: snabbmenyn i stället för webbläsarens meny.
  const onContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    activePointer.current = null;
    livePoints.current = [];
    lassoPoints.current = [];
    moveDrag.current = null;
    cancelAnimationFrame(raf.current);
    raf.current = 0;
    setLive(null);
    setLiveLasso(null);
    useStore.getState().openPie(e.clientX, e.clientY);
  };
  const selBox = selection ? selectionBox(elements, selection.ids) : null;
  const images = elements.filter((e): e is ImageEl => e.type === "image");
  const hints = elements.filter((e): e is HintEl => e.type === "hint");

  return (
    <div className="page-wrap">
      <svg
        ref={svgRef}
        className={`page tool-${tool}`}
        data-testid="page"
        data-page-index={index}
        viewBox={`0 0 ${PAGE_W} ${PAGE_H}`}
        // Penna och sudd: "none" så att webbläsaren inte scrollar mitt i ett drag.
        // Använd verktyget Bläddra, mushjulet eller styrplattan för att scrolla.
        style={{ touchAction: drawing ? "none" : "pan-x pan-y" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onContextMenu={onContextMenu}
      >
        <defs>
          <pattern id={`grid-${index}`} width={GRID} height={GRID} patternUnits="userSpaceOnUse">
            <path d={`M${GRID} 0 L0 0 0 ${GRID}`} fill="none" stroke={GRID_COLOR} strokeWidth={GRID_WIDTH} />
          </pattern>
        </defs>
        <rect width={PAGE_W} height={PAGE_H} fill="#fff" />
        <rect width={PAGE_W} height={PAGE_H} fill={`url(#grid-${index})`} data-testid="grid" />
        {images.map((img) => (
          <ImageView key={img.id} img={img} selected={selectedId === img.id} interactive={tool === "select"} toPage={toPage} />
        ))}
        <StrokeLayer elements={elements} />
        {hints.map((h) => (
          <HintView key={h.id} hint={h} dimAll={hintsDimmed} interactive={tool === "select"} />
        ))}
        {selBox && (
          <g className="no-print" data-testid="selection">
            <rect
              x={selBox.x - 6}
              y={selBox.y - 6}
              width={selBox.w + 12}
              height={selBox.h + 12}
              fill="rgb(37 99 235 / 0.05)"
              stroke="#2563eb"
              strokeDasharray="6 4"
              className={tool === "lassoSelect" ? "selection-move" : undefined}
              pointerEvents="none"
            />
            <g
              className="image-delete"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => useStore.getState().deleteSelection()}
              role="button"
              aria-label="Ta bort markerat"
            >
              <title>Ta bort det markerade</title>
              <circle cx={selBox.x + selBox.w + 6} cy={selBox.y - 6} r={12} />
              <path
                d={`M${selBox.x + selBox.w + 1} ${selBox.y - 11} l10 10 m0 -10 l-10 10`}
                stroke="#fff"
                strokeWidth={2}
              />
            </g>
          </g>
        )}
        {pendingLasso && <LassoPath points={pendingLasso.points} closed />}
        {liveLasso && <LassoPath points={liveLasso} closed={false} color={tool === "lassoSelect" ? "#2563eb" : LASSO_COLOR} />}
        {live && <LiveStroke points={live.points} color={penColor} size={penSize} pressure={live.pressure} />}
      </svg>
      <button
        className="page-delete no-print"
        aria-label={`Radera sida ${index + 1}`}
        title="Radera sidan (Ångra tar tillbaka den)"
        onClick={() => {
          const s = useStore.getState();
          const many = (s.notebook?.pages.length ?? 1) > 1;
          const msg = many ? `Radera sida ${index + 1}?` : "Det här är enda sidan. Tömma den?";
          if (elements.length === 0 || confirm(`${msg} Du kan ångra med Ångra-knappen.`)) s.deletePage(index);
        }}
      >
        ×
      </button>
      <div className="page-number no-print">{index + 1}</div>
    </div>
  );
});

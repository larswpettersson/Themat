import { memo, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Volume2, X } from "lucide-react";
import { markupPath } from "../hints/markup";
import { canNarrate, onVoiceChange, say } from "../voice";
import { bubbleBox, bubbleTail, leaderLine, speakButtonCenter } from "../hints/bubble";
import { isLoose } from "../hints/link";
import { CORNERS, cornerOf, resizeBox, scalableBox, type Corner } from "../resize";
import { unionBox } from "../geometry";
import { strokePath } from "../ink";
import { cueAt, visiblePoints } from "../explain/order";
import { isPaused, isShowing, usePlayer } from "../explain/player";
import { useStore } from "../store";
import { headerOf } from "../subjects";
import {
  clampCenter,
  edgeOffset,
  edgeStroke,
  onBand,
  snapAngle,
  snapsToEdge,
  SNAP_INSIDE,
  toLocal,
  RULER_UI,
  type Ruler,
} from "../ruler";
import { beforeHold, dragHandle, findShape, frameCorners, handlesOf, HOLD_MS, resting, shapePoints, type Handle, type Rest } from "../shapes";
import { RulerView } from "./RulerView";
import { MORE } from "./toolHelp";
import { confirmDialog } from "../platform";
import { LONG_PRESS_MS, LONG_PRESS_SLOP } from "../longPress";
import { anchorAt, dragZoom, pageAtHeight, pagesEl, animateZoom, showBox, viewRect, zoomAnchored, type Anchor } from "../zoom";
import { boundsOfIds } from "../carry";
import { CARET_H, textSpot, inSelection, insideChosen, objectAt, strokeAt } from "../selection";
import {
  GRID,
  GRID_COLOR,
  GRID_WIDTH,
  HEADER_Y,
  HINT_COLOR,
  HINT_FONT_SIZE,
  HINT_LINE_HEIGHT,
  LASSO_COLOR,
  PAGE_H,
  PAGE_W,
  type Area,
  type Box,
  type El,
  type HintEl,
  type ImageEl,
  type Pt,
  type Shape,
  type StrokeEl,
} from "../types";

const ERASER_RADIUS = 10;

/** Elevens färdiga drag. Memoiserad så att den inte ritas om vid varje pennrörelse. */
const StrokeLayer = memo(function StrokeLayer({ elements, picked, played }: { elements: El[]; picked?: string[]; played: Set<string> | null }) {
  const chosen = new Set(picked);
  const look = (id: string) => [chosen.has(id) && "picked", played && !played.has(id) && "unplayed"].filter(Boolean).join(" ") || undefined;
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
            className={look(s.id)}
          />
        ))}
    </g>
  );
});

/** Sidan mitt i uppspelningen: dragen så långt de har hunnit ritas. */
function PlaybackLayer() {
  const tl = usePlayer((s) => s.tl);
  const t = usePlayer((s) => s.t);
  const about = usePlayer((s) => (s.parts ? undefined : cueAt(s.tl, s.t)?.ids));
  return (
    <g data-testid="explain-page">
      {about && <About strokes={tl.items.map((it) => it.stroke)} ids={about} />}
      {tl.items.map((it) => {
        const n = visiblePoints(it, t);
        return n === 0 ? null : <PlayedStroke key={it.stroke.id} stroke={it.stroke} n={Math.min(n, it.stroke.points.length)} />;
      })}
    </g>
  );
}

/** Det som beskrivningen handlar om just nu. */
function About({ strokes, ids }: { strokes: El[]; ids: string[] }) {
  const set = new Set(ids);
  const boxes = strokes.flatMap((e) => (e.type === "stroke" && set.has(e.id) ? [e.bbox] : []));
  if (!boxes.length) return null;
  const box = boxes.reduce(unionBox);
  return (
    <rect
      data-testid="explain-about"
      x={box.x - 10}
      y={box.y - 10}
      width={box.w + 20}
      height={box.h + 20}
      rx={10}
      fill="rgb(250 204 21 / 0.18)"
      pointerEvents="none"
    />
  );
}

/** Memoiserad: färdiga drag ritas inte om vid varje bildruta. */
const PlayedStroke = memo(function PlayedStroke({ stroke: s, n }: { stroke: StrokeEl; n: number }) {
  const done = n >= s.points.length;
  return (
    <path
      data-id={s.id}
      data-done={done}
      d={strokePath(done ? s.points : s.points.slice(0, n), s.size, s.pressure, done)}
      fill={s.color}
    />
  );
});

/** Bubblan ritas under penndragen, så att det eleven skriver ovanpå syns. */
function HintBubble({ hint, dimAll, loose }: { hint: HintEl; dimAll: boolean; loose: boolean }) {
  const bubble = bubbleBox(hint.box);
  // Flyttad bubbla: en linje visar vad den beskriver. Pilen gör redan det.
  const line = !loose && hint.moved && hint.markup !== "arrow" ? leaderLine(hint.target, bubble) : null;
  return (
    <g className="hint-bubble-layer" pointerEvents="none" opacity={dimAll || hint.dimmed ? 0.3 : 1}>
      {line && <path data-testid="hint-line" d={line} fill="none" stroke={HINT_COLOR} strokeWidth={1.5} strokeLinecap="round" />}
      {!loose && (
        <path className="hint-bubble-tail" d={bubbleTail(hint.target, bubble)} fill="#f0fdfa" stroke={HINT_COLOR} strokeWidth={1.5} />
      )}
      <rect
        className="hint-bubble"
        data-testid="hint-bubble"
        data-hint-id={hint.id}
        x={bubble.x}
        y={bubble.y}
        width={bubble.w}
        height={bubble.h}
        rx={12}
        fill="#f0fdfa"
        stroke={HINT_COLOR}
        strokeWidth={1.5}
      />
    </g>
  );
}

/** Webbläsarens röster laddas ibland efter sidan, därför följer knapparna röstlistan. */
function useCanSpeakAloud(): boolean {
  const [can, setCan] = useState(canNarrate);
  useEffect(() => onVoiceChange(() => setCan(canNarrate())), []);
  return can;
}

function HintView({ hint, dimAll, loose, interactive }: { hint: HintEl; dimAll: boolean; loose: boolean; interactive: boolean }) {
  const toggleHint = useStore((s) => s.toggleHint);
  const d = loose ? null : markupPath(hint.markup, hint.box, hint.target, hint.id, hint.markSide);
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
      {d && (
        <path
          className="hint-markup"
          data-testid="hint-markup"
          d={d}
          pathLength={1}
          fill="none"
          stroke={HINT_COLOR}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      <rect className="hint-hit" x={hint.box.x - 4} y={hint.box.y - 4} width={hint.box.w + 8} height={hint.box.h + 8} />
      <text fill={HINT_COLOR} fontFamily="Caveat, cursive" fontSize={HINT_FONT_SIZE}>
        {hint.lines.map((line, i) => (
          <tspan key={i} x={hint.box.x} y={hint.box.y + (i + 1) * HINT_LINE_HEIGHT - 6}>
            {line}
          </tspan>
        ))}
      </text>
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
  const drag = useRef<{ start: [number, number]; orig: Box; moved: boolean } | null>(null);

  const begin = (e: React.PointerEvent) => {
    if (!interactive) return;
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    select(img.id);
    drag.current = { start: toPage(e), orig: img.box, moved: false };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const [x, y] = toPage(e);
    const dx = x - d.start[0];
    const dy = y - d.start[1];
    if (!d.moved) {
      if (Math.hypot(dx, dy) < 3) return;
      d.moved = true;
      checkpoint();
    }
    updateBox(img.id, { ...d.orig, x: d.orig.x + dx, y: d.orig.y + dy });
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
        onPointerDown={begin}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
      />
      {selected && interactive && (
        <g className="no-print">
          <rect x={x - 2} y={y - 2} width={w + 4} height={h + 4} fill="none" stroke="#2563eb" strokeDasharray="6 4" />
          <g className="image-delete" onClick={() => removeElement(img.id)}>
            <title>Ta bort uppgiften</title>
            {/* Mitt på överkanten: hörnen har handtagen för storleken. */}
            <circle cx={x + w / 2} cy={Math.max(14, y)} r={12} />
            <path d={`M${x + w / 2 - 5} ${Math.max(14, y) - 5} l10 10 m0 -10 l-10 10`} stroke="#fff" strokeWidth={2} />
          </g>
        </g>
      )}
    </g>
  );
}

const CORNER_NAMES: Record<Corner, string> = {
  nw: "övre vänstra hörnet",
  ne: "övre högra hörnet",
  sw: "nedre vänstra hörnet",
  se: "nedre högra hörnet",
};

/**
 * Handtag i hörnen på en bild, eller på allt det markerade när en bild är med. HTML och inte SVG, så att de är lika stora för fingret
 * oavsett skärm och zoom.
 */
function ImageHandles({
  index,
  els,
  box,
  areas,
  toPage,
}: {
  index: number;
  els: El[];
  box: Box;
  areas: Area[] | null;
  toPage: (e: React.PointerEvent) => [number, number];
}) {
  const drag = useRef<{
    pointer: number;
    corner: Corner;
    start: [number, number];
    /** Läget när man började dra: allt räknas därifrån, så att inget glider iväg. */
    orig: { els: El[]; box: Box; areas: Area[] | null };
    moved: boolean;
  } | null>(null);
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (d?.pointer !== e.pointerId) return;
    const [x, y] = toPage(e);
    const dx = x - d.start[0];
    const dy = y - d.start[1];
    const s = useStore.getState();
    if (!d.moved) {
      if (Math.hypot(dx, dy) < 2) return;
      d.moved = true;
      s.checkpoint();
    }
    s.resizeElements(index, d.orig.els, d.orig.areas, d.orig.box, resizeBox(d.orig.box, d.corner, dx, dy));
  };
  const end = (e: React.PointerEvent) => {
    if (drag.current?.pointer === e.pointerId) drag.current = null;
  };
  return CORNERS.map((c) => {
    const [x, y] = cornerOf(box, c);
    return (
      <div
        key={c}
        className={`image-handle ${c} no-print`}
        data-testid={`image-handle-${c}`}
        title={`Dra i ${CORNER_NAMES[c]} för att ändra storlek`}
        style={{ left: `${(x / PAGE_W) * 100}%`, top: `${(y / PAGE_H) * 100}%` }}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          if (drag.current || (e.pointerType === "mouse" && e.button !== 0)) return;
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { pointer: e.pointerId, corner: c, start: toPage(e), orig: { els, box, areas }, moved: false };
        }}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
      />
    );
  });
}

const HANDLE_NAMES: Record<Handle, string> = {
  start: "Dra för att ändra linjens längd och riktning",
  end: "Dra för att ändra linjens längd och riktning",
  rotate: "Dra för att vrida",
  nw: "Dra för att ändra storlek",
  ne: "Dra för att ändra storlek",
  sw: "Dra för att ändra storlek",
  se: "Dra för att ändra storlek",
  n: "Dra för att ändra höjden",
  s: "Dra för att ändra höjden",
  w: "Dra för att ändra bredden",
  e: "Dra för att ändra bredden",
};

/** Handtagen på en rättad figur, när den är ensam vald. */
function ShapeHandles({ index, id, shape, toPage }: { index: number; id: string; shape: Shape; toPage: (e: React.PointerEvent) => [number, number] }) {
  /** Allt räknas från läget när man började dra, så att inget glider iväg. */
  const drag = useRef<{ pointer: number; handle: Handle; from: [number, number]; orig: Shape; moved: boolean } | null>(null);
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (d?.pointer !== e.pointerId) return;
    const [x, y] = toPage(e);
    const to: [number, number] = [Math.max(0, Math.min(x, PAGE_W)), Math.max(0, Math.min(y, PAGE_H))];
    const s = useStore.getState();
    if (!d.moved) {
      if (Math.hypot(to[0] - d.from[0], to[1] - d.from[1]) < 2) return;
      d.moved = true;
      s.checkpoint();
    }
    s.setShape(index, id, dragHandle(d.orig, d.handle, d.from, to));
  };
  const end = (e: React.PointerEvent) => {
    if (drag.current?.pointer === e.pointerId) drag.current = null;
  };
  return handlesOf(shape).map(({ id: h, at: [x, y] }) => (
    <div
      key={h}
      className={`image-handle shape-handle ${h} no-print`}
      data-testid={`shape-handle-${h}`}
      title={HANDLE_NAMES[h]}
      style={{ left: `${(x / PAGE_W) * 100}%`, top: `${(y / PAGE_H) * 100}%` }}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if (drag.current || (e.pointerType === "mouse" && e.button !== 0)) return;
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { pointer: e.pointerId, handle: h, from: toPage(e), orig: shape, moved: false };
      }}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
    />
  ));
}

/** Pågående penndrag: egen komponent så att bara den ritas om under ritandet. */
function LiveStroke({
  points,
  color,
  size,
  pressure,
  done = false,
}: {
  points: Pt[];
  color: string;
  size: number;
  pressure: boolean;
  done?: boolean;
}) {
  return <path d={strokePath(points, size, pressure, done)} fill={color} data-testid={done ? "live-shape" : undefined} />;
}

/** Knappen Klistra in, strax under platsen man tryckte på, eller över den nära sidans nederkant. */
function PasteButton({ at: { pageIndex, x, y } }: { at: { pageIndex: number; x: number; y: number } }) {
  const t = MORE.paste;
  return (
    <>
      <span className="paste-spot no-print" style={{ left: `${(x / PAGE_W) * 100}%`, top: `${(y / PAGE_H) * 100}%` }} aria-hidden />
      <button
        type="button"
        className={`paste-button primary no-print${y > PAGE_H - PASTE_BELOW ? " above" : ""}`}
        data-testid="paste-button"
        style={{ left: `clamp(72px, ${(x / PAGE_W) * 100}%, 100% - 72px)`, top: `${(y / PAGE_H) * 100}%` }}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => useStore.getState().paste({ pageIndex, x, y })}
      >
        <t.icon size={20} strokeWidth={1.8} aria-hidden /> {t.label}
      </button>
    </>
  );
}

/** Så nära nederkanten får knappen inte plats under trycket, i sidpixlar. */
const PASTE_BELOW = 140;

/** Markören där text ska infogas. */
function Caret({ at: [x, y], color }: { at: [number, number]; color: string }) {
  const h = CARET_H / 2;
  return (
    <path
      className="caret no-print"
      data-testid="caret"
      d={`M${x - 5} ${y - h} h10 M${x} ${y - h} v${CARET_H} M${x - 5} ${y + h} h10`}
      fill="none"
      stroke={color}
      strokeWidth={2.5}
      strokeLinecap="round"
      pointerEvents="none"
    />
  );
}

/** Streckad ram som följer musen eller pennan och visar var infogad text hamnar. Fingret hovrar inte. */
function PlaceGhost({ svg, toPage }: { svg: RefObject<SVGSVGElement | null>; toPage: (e: PointerEvent) => [number, number] }) {
  const [at, setAt] = useState<[number, number] | null>(null);
  const page = useRef(toPage);
  useEffect(() => {
    page.current = toPage;
  });
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const move = (e: PointerEvent) => setAt(e.pointerType === "touch" ? null : page.current(e));
    const leave = () => setAt(null);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
    };
  }, [svg]);
  if (!at) return null;
  return (
    <rect
      className="place-ghost no-print"
      data-testid="place-ghost"
      {...textSpot(at, GHOST_W, CARET_H)}
      width={GHOST_W}
      height={CARET_H}
      rx={4}
      pointerEvents="none"
    />
  );
}

/** Ungefär ett par ord. Hur lång texten blir vet man inte än. */
const GHOST_W = 140;

/** Lasso: streckad orange linje. Stängd och svagt fylld när frågan är skickad. */
function LassoPath({
  points,
  closed,
  color = LASSO_COLOR,
}: {
  points: [number, number][];
  closed: boolean;
  color?: string;
}) {
  const d =
    points.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ") + (closed ? " Z" : "");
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

type RulerDrag =
  | { kind: "gesture"; raw: number }
  | { kind: "knob" };

/** Vad på linjalen träffas vid (lx, ly)? null: inget (då ritar man som vanligt). */
function rulerHit(r: Ruler, lx: number, ly: number, isPen: boolean): RulerDrag | null {
  const k = RULER_UI.knob;
  if (Math.hypot(lx - k.x, ly - k.y) <= k.r) return { kind: "knob" };
  // Pennan nära kanten ritar (låst till kanten); längre in på bandet flyttar den linjalen.
  if (onBand(lx, ly) && !(isPen && ly <= SNAP_INSIDE)) return { kind: "gesture", raw: r.angle };
  return null;
}

const KNOB_BASE = (Math.atan2(RULER_UI.knob.y, RULER_UI.knob.x) * 180) / Math.PI;

/** Delar av sidan som tas emot med klick, så beröring där lämnas åt webbläsaren. */
const TAPPABLE = ".ruler-close, .hint.interactive, .image-delete";
/** Dubbeltryck med fingret: andra trycket inom så här lång tid och nära det första. */
const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_SLOP = 30;

/** Så nära ett streck räcker det att trycka med lassot, i skärmpixlar. Fingret är mindre exakt än pennan. */
const TAP_REACH = { pen: 10, touch: 18 };
/** På en ruta eller bild måste man träffa strecket nästan precis, annars går den inte att välja. */
const TAP_REACH_ON_OBJECT = 3;

/** Så länge efter pennan räknas ett kort fingertryck som handen som vilar, inte som ett tryck. */
const PALM_MS = 500;
/** Pennan ligger an mot papperet, på någon av sidorna, och när den senast gjorde det. */
let penDown = false;
let penAt = -Infinity;
function trackPen(e: React.PointerEvent, down: boolean) {
  if (e.pointerType !== "pen") return;
  penDown = down;
  penAt = performance.now();
}
const isPalm = (pointer: string) => pointer === "touch" && (penDown || performance.now() - penAt < PALM_MS);

/** Ritar man vidare så här långt från en rättad figur var det bara en paus: då är strecket kvar som det ritas. */
const HOLD_LEAVE = 24;

/** Så nära skärmens kant scrollar sidan när man drar något dit, i skärmpixlar, och så fort som mest, i pixlar per sekund. */
const SCROLL_ZONE = 56;
const SCROLL_SPEED = 900;
/** Mellanrummet mellan sidorna, i skärmpixlar (.pages i index.css). */
const PAGE_GAP = 24;

/** Minsta storlek på en inringning, i sidpixlar. */
const MIN_LASSO = 20;

export const PageView = memo(function PageView({ index, elements }: { index: number; elements: El[] }) {
  const tool = useStore((s) => s.tool);
  const penColor = useStore((s) => s.penColor);
  const penSize = useStore((s) => s.penSize);
  const hintsDimmed = useStore((s) => s.hintsDimmed);
  // Raden står bara överst på första sidan, som titeln på ett papper.
  const header = useStore((s) => (index === 0 && s.notebook ? headerOf(s.notebook) : ""));
  const selectedId = useStore((s) => s.selectedId);
  const pasteAt = useStore((s) => (s.pasteAt?.pageIndex === index ? s.pasteAt : null));
  const pendingLasso = useStore((s) => (s.lasso?.pageIndex === index ? s.lasso : null));
  /** Pekaren är över något som går att välja eller dra. */
  const [canGrab, setCanGrab] = useState(false);
  const [liveLasso, setLiveLasso] = useState<[number, number][] | null>(null);
  const lassoPoints = useRef<[number, number][]>([]);
  const selection = useStore((s) => (s.selection?.pageIndex === index ? s.selection : null));
  /** Sidan spelas upp just nu: då visas den som vid den tidpunkten. */
  const showing = usePlayer((s) => s.page === index && isShowing(s));
  // Pausad: det som inte är uppspelat är blekare. Antalet ändras bara när ett drag passeras.
  const pausedTl = usePlayer((s) => (s.page === index && isPaused(s) ? s.tl : null));
  const passed = usePlayer((s) => (s.page === index && isPaused(s) ? s.tl.items.filter((it) => it.start < s.t).length : 0));
  // Steg som är borttagna ur uppspelningen är inte på väg, och visas som vanligt.
  const hidden = useStore((s) => s.notebook?.pages[index]?.explain?.hidden);
  const played = useMemo(
    () => (pausedTl ? new Set([...pausedTl.items.slice(0, passed).map((it) => it.stroke.id), ...(hidden ?? []).flatMap((h) => h.ids)]) : null),
    [pausedTl, passed, hidden],
  );
  const placing = usePlayer((s) => s.placing && s.page === index);
  // Delen man berättar om, även när hela sidan visas för att rita.
  const telling = usePlayer((s) => (s.page === index ? s.parts?.[s.part]?.ids : undefined));
  const moveDrag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  /** Det valda dras. from: platsen på sidan där man tog tag. x, y: pekaren på skärmen, och y0 där draget började. mid: mitten av det valda, i höjdled. */
  const carry = useRef<{ from: [number, number]; x: number; y: number; y0: number; mid: number; raf: number } | null>(null);
  const carrying = useStore((s) => s.carry?.pageIndex === index);
  /** Trycket som väljer var text ska infogas. */
  const placeDown = useRef<{ id: number; touch: boolean; x: number; y: number; x0: number; y0: number; moved: boolean } | null>(null);
  /** Suddet väntar tills fingret rör sig eller lyfts, så att ett långt tryck kan öppna snabbmenyn. */
  const eraseFrom = useRef<{ x: number; y: number; clientX: number; clientY: number } | null>(null);
  /** En pratbubbla som flyttas med fingret (eller musen i Markera). */
  const hintDrag = useRef<{ pointer: number; id: string; x: number; y: number; box: Box; moved: boolean; carried?: boolean } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [live, setLive] = useState<{ points: Pt[]; pressure: boolean; done?: boolean } | null>(null);
  /** Var pennan nyss var (n: antal punkter dittills), tidtagningen, och figuren när strecket har rättats. */
  const hold = useRef<{ trail: Rest[]; timer: number; shape: Shape | null } | null>(null);
  const activePointer = useRef<number | null>(null);
  const livePoints = useRef<Pt[]>([]);
  /** Händelsernas tid (event.timeStamp) för varje punkt i livePoints. */
  const liveTimes = useRef<number[]>([]);
  const livePressure = useRef(false);
  const raf = useRef(0);
  const fingerScroll = useRef<{ id: number; x: number; y: number; x0: number; y0: number; t: number; moved: boolean } | null>(null);
  /** Senaste korta fingertryck (för dubbeltryck och dra = zoom). */
  const lastTap = useRef<{ x: number; y: number; at: number } | null>(null);
  /** Pågående zoom med dubbeltryck och dra. */
  const dragZoomRef = useRef<{ id: number; y0: number; z0: number; x: number; y: number; anchor: Anchor | null; moved: boolean } | null>(null);
  const ruler = useStore((s) => (s.ruler?.pageIndex === index ? s.ruler : null));
  const rulerPtrs = useRef(new Map<number, [number, number]>());
  const rulerDrag = useRef<RulerDrag | null>(null);
  /** Pågående drag längs linjalens kant: start och slut längs kanten. */
  const edgeLine = useRef<{ a: number; b: number } | null>(null);
  /** Senaste lilla prick som ritades, ifall den egentligen var ett långt tryck för snabbmenyn. */
  const lastDot = useRef<{ id: string; at: number } | null>(null);
  const longPress = useRef<{ id: number; x: number; y: number; timer: number } | null>(null);

  useEffect(
    () => () => {
      cancelAnimationFrame(raf.current);
      if (hold.current) clearTimeout(hold.current.timer);
      if (longPress.current) clearTimeout(longPress.current.timer);
      if (carry.current) {
        cancelAnimationFrame(carry.current.raf);
        carry.current = null;
        useStore.getState().cancelCarry();
      }
    },
    [],
  );

  const toPage = (e: { clientX: number; clientY: number }): [number, number] => {
    const r = svgRef.current!.getBoundingClientRect();
    return [((e.clientX - r.left) * PAGE_W) / r.width, ((e.clientY - r.top) * PAGE_H) / r.height];
  };

  // Mushjulet över linjalen roterar den (1° per steg, 15° med Shift).
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      const s = useStore.getState();
      const r = s.ruler;
      if (!r || r.pageIndex !== index) return;
      const [lx, ly] = toLocal(r, ...toPage(e));
      if (!onBand(lx, ly)) return;
      e.preventDefault();
      const step = (e.shiftKey ? 15 : 1) * Math.sign(e.deltaY || e.deltaX);
      s.moveRuler({ angle: (((r.angle + step) % 360) + 360) % 360 });
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  });

  // iPad: iOS egna gester (Scribble, långt tryck, markering) fångar annars snabba
  // pennstreck och fingrar innan de når appen, så streck tappas och menyn uteblir.
  // Sidan tar själv hand om beröringen, utom på knappar inne i sidan (som behöver klick)
  // och med verktyget Bläddra (då scrollar webbläsaren).
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const claim = (e: TouchEvent) => {
      if (tool === "pan") return;
      if ((e.target as Element | null)?.closest?.(TAPPABLE)) return;
      if (e.cancelable) e.preventDefault();
    };
    svg.addEventListener("touchstart", claim, { passive: false });
    svg.addEventListener("touchmove", claim, { passive: false });
    return () => {
      svg.removeEventListener("touchstart", claim);
      svg.removeEventListener("touchmove", claim);
    };
  }, [tool]);

  /** Pennan har rört sig till (x, y) på skärmen. Hålls den still där en stund rättas figuren. true = den är rättad. */
  const holdAt = (x: number, y: number, at: number): boolean => {
    const h = hold.current;
    const last = h?.trail.at(-1);
    if (h?.shape && last && Math.hypot(x - last.x, y - last.y) <= HOLD_LEAVE) return true;
    const trail = resting(h?.shape ? [] : (h?.trail ?? []), { x, y, at, n: livePoints.current.length });
    // Stilla sedan samma ögonblick som förut: tidtagningen går vidare.
    if (h && !h.shape && trail[0] === h.trail[0]) {
      h.trail = trail;
      return false;
    }
    if (h) clearTimeout(h.timer);
    hold.current = {
      trail,
      shape: null,
      timer: window.setTimeout(() => {
        const shape = findShape(beforeHold(livePoints.current, trail[0].n));
        if (!shape || !hold.current) return;
        hold.current.shape = shape;
        cancelAnimationFrame(raf.current);
        raf.current = 0;
        setLive({ points: shapePoints(shape), pressure: true, done: true });
      }, HOLD_MS - (at - trail[0].at)),
    };
    return false;
  };

  /** Sluta mäta, och ge tillbaka figuren om strecket rättades, och när pennan började hållas still. */
  const endHold = (): { shape: Shape; at: number } | null => {
    if (hold.current) clearTimeout(hold.current.timer);
    const h = hold.current;
    hold.current = null;
    return h?.shape ? { shape: h.shape, at: h.trail[0].at } : null;
  };

  /** Flytta det valda dit pekaren är, och se vilken sida det är på väg till. */
  const carryOn = () => {
    const c = carry.current;
    const svg = svgRef.current;
    if (!c || !svg) return;
    const [x, y] = toPage({ clientX: c.x, clientY: c.y });
    const [dx, dy] = [x - c.from[0], y - c.from[1]];
    const r = svg.getBoundingClientRect();
    // Pekaren bestämmer. Är den kvar på sidan räcker det att mer än hälften av det valda har lämnat den.
    const under = pageAtHeight(c.y);
    const to = under === index ? pageAtHeight(r.top + ((c.mid + dy) * r.height) / PAGE_H) : under;
    useStore.getState().carryTo(dx, dy, to);
  };

  /** Nära skärmens över- och underkant scrollar det, även när pennan är still. */
  const carryScroll = (last: number) => {
    const c = carry.current;
    if (!c) return;
    c.raf = requestAnimationFrame((now) => {
      // Esc kan ha avbrutit draget.
      if (!useStore.getState().carry) return;
      const v = viewRect();
      const down = c.y > c.y0 ? c.y - (v.bottom - SCROLL_ZONE) : 0;
      const up = c.y < c.y0 ? v.top + SCROLL_ZONE - c.y : 0;
      const depth = Math.min(1, Math.max(down, up, 0) / SCROLL_ZONE);
      if (depth > 0) {
        const at = window.scrollY;
        window.scrollBy(0, (Math.sign(down - up) * depth * SCROLL_SPEED * Math.min(50, now - last)) / 1000);
        if (window.scrollY !== at) carryOn();
      }
      carryScroll(now);
    });
  };

  const startCarry = (from: [number, number], e: React.PointerEvent) => {
    const s = useStore.getState();
    const box = boundsOfIds(elements, new Set(s.selection?.ids));
    if (!box) return;
    s.beginCarry();
    carry.current = { from, x: e.clientX, y: e.clientY, y0: e.clientY, mid: box.y + box.h / 2, raf: 0 };
    carryScroll(performance.now());
  };

  const moveCarry = (e: React.PointerEvent) => {
    if (!carry.current) return;
    carry.current.x = e.clientX;
    carry.current.y = e.clientY;
    carryOn();
  };

  /** Släpp det valda på sidan det är på väg till. */
  const endCarry = () => {
    if (!carry.current) return;
    cancelAnimationFrame(carry.current.raf);
    carry.current = null;
    const s = useStore.getState();
    // Esc kan ha avbrutit draget.
    if (!s.carry) return;
    const { to } = s.carry;
    const pages = document.querySelectorAll("svg.page");
    const r = pages[Math.min(to, pages.length - 1)].getBoundingClientRect();
    s.dropCarry(toPage({ clientX: r.left, clientY: to < pages.length ? r.top : r.bottom + PAGE_GAP }));
    if (to === index) return;
    // Snäppte det in utanför skärmen scrollar det dit, när sidan har ritats.
    requestAnimationFrame(() => {
      const { notebook, selection: sel } = useStore.getState();
      const box = sel?.pageIndex === to && boundsOfIds(notebook?.pages[to]?.elements ?? [], new Set(sel.ids));
      if (box) showBox(to, box);
    });
  };

  /** Avbryt det som pågår (drag, lasso, flytt) utan att spara något. */
  const abortGesture = () => {
    activePointer.current = null;
    fingerScroll.current = null;
    dragZoomRef.current = null;
    livePoints.current = [];
    liveTimes.current = [];
    lassoPoints.current = [];
    moveDrag.current = null;
    if (carry.current) {
      cancelAnimationFrame(carry.current.raf);
      carry.current = null;
      useStore.getState().cancelCarry();
    }
    eraseFrom.current = null;
    hintDrag.current = null;
    placeDown.current = null;
    edgeLine.current = null;
    endHold();
    cancelAnimationFrame(raf.current);
    raf.current = 0;
    setLive(null);
    setLiveLasso(null);
  };

  const cancelLongPress = () => {
    if (longPress.current) clearTimeout(longPress.current.timer);
    longPress.current = null;
  };

  const startLongPress = (e: React.PointerEvent) => {
    cancelLongPress();
    // Bara fingrar: en penna står ofta still mitt i skrivandet (iPad). Pennans
    // långa tryck på Chromebook kommer i stället som contextmenu från systemet.
    if (e.pointerType !== "touch") return;
    const { pointerId, clientX, clientY } = e;
    longPress.current = {
      id: pointerId,
      x: clientX,
      y: clientY,
      timer: window.setTimeout(() => {
        longPress.current = null;
        abortGesture();
        useStore.getState().openPie(clientX, clientY);
      }, LONG_PRESS_MS),
    };
  };

  /** Linjalen tar emot fingrar (och musen) som landar på den. true = hanterat. */
  const rulerDown = (e: React.PointerEvent<SVGSVGElement>): boolean => {
    const r = useStore.getState().ruler;
    if (!r || r.pageIndex !== index) return false;
    if (e.pointerType === "mouse" && e.button !== 0) return false;
    const p = toPage(e);
    // Ett andra finger under en pågående gest får landa var som helst.
    if (e.pointerType !== "pen" && rulerDrag.current?.kind === "gesture" && rulerPtrs.current.size > 0) {
      svgRef.current!.setPointerCapture(e.pointerId);
      rulerPtrs.current.set(e.pointerId, p);
      return true;
    }
    // Pennan ritar medan den skriver: handflatan ska inte flytta linjalen.
    if (activePointer.current !== null) return false;
    const [lx, ly] = toLocal(r, p[0], p[1]);
    const hit = rulerHit(r, lx, ly, e.pointerType === "pen");
    if (!hit) return false;
    svgRef.current!.setPointerCapture(e.pointerId);
    rulerPtrs.current.clear();
    rulerPtrs.current.set(e.pointerId, p);
    rulerDrag.current = hit;
    return true;
  };

  const rulerMove = (e: React.PointerEvent<SVGSVGElement>): boolean => {
    const drag = rulerDrag.current;
    const prev = rulerPtrs.current.get(e.pointerId);
    if (!drag || !prev) return false;
    const s = useStore.getState();
    const r = s.ruler;
    if (!r) return true;
    const p = toPage(e);
    if (drag.kind === "knob") {
      const deg = (Math.atan2(p[1] - r.cy, p[0] - r.cx) * 180) / Math.PI - KNOB_BASE;
      s.moveRuler({ angle: snapAngle(deg) });
    } else {
      const ids = [...rulerPtrs.current.keys()];
      if (ids.length === 1) {
        const [cx, cy] = clampCenter(r.cx + p[0] - prev[0], r.cy + p[1] - prev[1]);
        s.moveRuler({ cx, cy });
      } else {
        // Två fingrar: flytta med mittpunkten och rotera med vinkeln mellan dem.
        const other = rulerPtrs.current.get(ids.find((id) => id !== e.pointerId)!)!;
        const a0 = Math.atan2(prev[1] - other[1], prev[0] - other[0]);
        const a1 = Math.atan2(p[1] - other[1], p[0] - other[0]);
        let dt = a1 - a0;
        if (dt > Math.PI) dt -= 2 * Math.PI;
        if (dt < -Math.PI) dt += 2 * Math.PI;
        const m0 = [(prev[0] + other[0]) / 2, (prev[1] + other[1]) / 2];
        const m1 = [(p[0] + other[0]) / 2, (p[1] + other[1]) / 2];
        const vx = r.cx - m0[0];
        const vy = r.cy - m0[1];
        const c = Math.cos(dt);
        const sn = Math.sin(dt);
        const [cx, cy] = clampCenter(m1[0] + vx * c - vy * sn, m1[1] + vx * sn + vy * c);
        drag.raw += (dt * 180) / Math.PI;
        s.moveRuler({ cx, cy, angle: snapAngle(drag.raw) });
      }
    }
    rulerPtrs.current.set(e.pointerId, p);
    return true;
  };

  const rulerUp = (e: React.PointerEvent<SVGSVGElement>): boolean => {
    if (!rulerPtrs.current.has(e.pointerId)) return false;
    rulerPtrs.current.delete(e.pointerId);
    if (rulerPtrs.current.size === 0) rulerDrag.current = null;
    else if (rulerDrag.current?.kind === "gesture") rulerDrag.current.raw = useStore.getState().ruler?.angle ?? 0;
    return true;
  };

  /** Fingret på en pratbubbla flyttar den; med musen görs det i Markera. true = hanterat. */
  const hintDown = (e: React.PointerEvent<SVGSVGElement>): boolean => {
    if (hintDrag.current || activePointer.current !== null || fingerScroll.current) return false;
    if (e.pointerType !== "touch" && !(tool === "select" && e.button === 0)) return false;
    const [x, y] = toPage(e);
    // Vald skrift ovanpå rutan: fingret drar skriften.
    if (tool === "lassoSelect" && !useStore.getState().penSeen && inSelection(selection, x, y)) return false;
    const hint = elements.findLast((h): h is HintEl => {
      if (h.type !== "hint") return false;
      const b = bubbleBox(h.box);
      return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
    });
    if (!hint) return false;
    hintDrag.current = { pointer: e.pointerId, id: hint.id, x, y, box: hint.box, moved: false };
    return true;
  };

  const hintMove = (e: React.PointerEvent<SVGSVGElement>): boolean => {
    const d = hintDrag.current;
    if (d?.pointer !== e.pointerId) return false;
    const [x, y] = toPage(e);
    if (!d.moved) {
      if (Math.hypot(x - d.x, y - d.y) < 5) return true;
      d.moved = true;
      // Först nu: ett tryck utan rörelse ska fortfarande bli ett klick på tipset.
      svgRef.current!.setPointerCapture(e.pointerId);
      // Det valda, med sin ram, följer med.
      if (tool === "lassoSelect" && selection?.ids.includes(d.id)) {
        d.carried = true;
        startCarry([d.x, d.y], e);
      } else useStore.getState().checkpoint();
    }
    if (d.carried) moveCarry(e);
    else useStore.getState().moveHint(d.id, d.box.x + x - d.x, d.box.y + y - d.y);
    return true;
  };

  /** Nästa tryck väljer var text ska stå. Fingret får scrolla dit först. */
  const placeStart = (e: React.PointerEvent<SVGSVGElement>) => {
    const touch = e.pointerType === "touch";
    if (e.pointerType === "mouse" && e.button !== 0) return;
    // Pennan går före en hand som redan vilar på sidan.
    if (placeDown.current && (touch || !placeDown.current.touch)) return;
    if (e.pointerType === "pen") useStore.getState().setPenSeen();
    svgRef.current!.setPointerCapture(e.pointerId);
    placeDown.current = { id: e.pointerId, touch, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moved: false };
  };

  const placeMove = (e: React.PointerEvent<SVGSVGElement>): boolean => {
    const d = placeDown.current;
    if (d?.id !== e.pointerId) return false;
    if (!d.touch) return true;
    if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) <= LONG_PRESS_SLOP) return true;
    d.moved = true;
    const main = pagesEl();
    if (main) main.scrollLeft += d.x - e.clientX;
    window.scrollBy(0, d.y - e.clientY);
    d.x = e.clientX;
    d.y = e.clientY;
    return true;
  };

  const placeEnd = (e: React.PointerEvent<SVGSVGElement>): boolean => {
    const d = placeDown.current;
    if (d?.id !== e.pointerId) return false;
    placeDown.current = null;
    // Esc kan ha ångrat valet medan trycket pågick.
    if (e.type === "pointerup" && !d.moved && usePlayer.getState().placing) useStore.getState().selectPoint(index, ...toPage(e));
    return true;
  };

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    trackPen(e, true);
    // En hand som landar medan pennan skriver gör ingenting: strecket får inte kapas.
    if (e.pointerType === "touch" && penDown) return;
    if (e.pointerType === "pen") {
      // Handen låg redan där när pennan kom.
      cancelLongPress();
      fingerScroll.current = null;
    }
    const s = useStore.getState();
    if (s.pasteAt) useStore.setState({ pasteAt: null });
    if (s.carry) {
      // Ett andra finger medan något dras gör ingenting.
      if (!e.isPrimary) return;
      // En ny första pekare: den förra lyftes utan att det märktes. Det som drogs läggs tillbaka, så att blocket sparas igen.
      abortGesture();
      s.cancelCarry();
    }
    if (placing) return placeStart(e);
    if (rulerDown(e)) return;
    if (tool === "pan") return;
    if (hintDown(e)) return;
    if (e.pointerType === "pen") s.setPenSeen();
    // När en penna har använts ritar fingrar inte längre (handflatsskydd),
    // i stället scrollar ett finger sidan. Pennan skriver, fingret bläddrar.
    if (e.pointerType === "touch" && s.penSeen) {
      svgRef.current!.setPointerCapture(e.pointerId);
      // Dubbeltryck och håll kvar: dra nedåt för att zooma in, uppåt för att zooma ut.
      const tap = lastTap.current;
      lastTap.current = null;
      if (
        tap &&
        !fingerScroll.current &&
        e.timeStamp - tap.at < DOUBLE_TAP_MS &&
        Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < DOUBLE_TAP_SLOP
      ) {
        cancelLongPress();
        dragZoomRef.current = {
          id: e.pointerId,
          y0: e.clientY,
          z0: s.zoom,
          x: e.clientX,
          y: e.clientY,
          anchor: anchorAt(e.clientX, e.clientY),
          moved: false,
        };
        return;
      }
      if (fingerScroll.current) return; // ett andra finger: låt det första scrolla
      fingerScroll.current = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: e.timeStamp, moved: false };
      startLongPress(e);
      return;
    }
    if (e.pointerType === "mouse" && e.button !== 0) return;
    // Att börja skriva mitt i uppspelningen pausar den och visar hela sidan.
    usePlayer.getState().edit();
    s.setActivePage(index);
    if (tool === "select") {
      s.select(null);
      return;
    }
    svgRef.current!.setPointerCapture(e.pointerId);
    activePointer.current = e.pointerId;
    const [x, y] = toPage(e);
    if (tool === "lassoSelect") {
      const onChosen = selection?.pageIndex === index && selection.ids.includes(tappedAt(x, y, e.pointerType)?.id ?? "");
      if (onChosen || inSelection(selection, x, y)) {
        moveDrag.current = { x, y, moved: false };
        return;
      }
    }
    startLongPress(e);
    if (tool === "lassoSelect") {
      lassoPoints.current = [[x, y]];
      setLiveLasso(lassoPoints.current);
    } else if (tool === "pen" && ruler && snapsToEdge(toLocal(ruler, x, y)[1], e.pointerType === "pen")) {
      // Börjar nära linjalens kant: strecket låses till kanten.
      const lx = toLocal(ruler, x, y)[0];
      edgeLine.current = { a: lx, b: lx };
      livePressure.current = true;
      livePoints.current = edgeStroke(ruler, lx, lx, edgeOffset(s.penSize));
      setLive({ points: livePoints.current, pressure: true });
    } else if (tool === "pen") {
      livePressure.current = e.pointerType === "pen" && e.pressure > 0;
      livePoints.current = [[x, y, livePressure.current ? e.pressure : 0.5]];
      liveTimes.current = [e.timeStamp];
      setLive({ points: livePoints.current, pressure: livePressure.current });
    } else if (tool === "eraser") {
      if (e.pointerType === "touch") eraseFrom.current = { x, y, clientX: e.clientX, clientY: e.clientY };
      else {
        s.checkpoint();
        s.eraseAt(index, x, y, ERASER_RADIUS);
      }
    }
  };

  /** Börja sudda där fingret sattes ned. */
  const startErasing = () => {
    const from = eraseFrom.current;
    eraseFrom.current = null;
    if (!from) return;
    const s = useStore.getState();
    s.checkpoint();
    s.eraseAt(index, from.x, from.y, ERASER_RADIUS);
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    // Lyftet kan ha gått förlorat, om sidan byttes under pennan.
    if (e.pointerType === "pen" && !e.buttons) penDown = false;
    const lp = longPress.current;
    if (lp && lp.id === e.pointerId && Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > LONG_PRESS_SLOP) cancelLongPress();
    if (placeMove(e)) return;
    if (rulerMove(e)) return;
    if (hintMove(e)) return;
    if (tool === "lassoSelect" && e.pointerType !== "touch" && e.buttons === 0) {
      const [x, y] = toPage(e);
      setCanGrab(inSelection(selection, x, y) || tappedAt(x, y, e.pointerType) !== null);
    }
    const dz = dragZoomRef.current;
    if (dz && dz.id === e.pointerId) {
      if (Math.abs(e.clientY - dz.y0) > 4) dz.moved = true;
      zoomAnchored(dragZoom(dz.z0, e.clientY - dz.y0), dz.anchor, dz.x, dz.y);
      return;
    }
    const fs = fingerScroll.current;
    if (fs && fs.id === e.pointerId) {
      if (Math.hypot(fs.x - e.clientX, fs.y - e.clientY) > 2) fs.moved = true;
      // Inzoomad sida: fingret scrollar också i sidled.
      const main = pagesEl();
      if (main) main.scrollLeft += fs.x - e.clientX;
      window.scrollBy(0, fs.y - e.clientY);
      fs.x = e.clientX;
      fs.y = e.clientY;
      return;
    }
    if (activePointer.current !== e.pointerId) return;
    const events = e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent];
    if (moveDrag.current) {
      const [x, y] = toPage(e);
      const d = moveDrag.current;
      if (!d.moved) {
        if (Math.hypot(x - d.x, y - d.y) < 3) return;
        d.moved = true;
        startCarry([d.x, d.y], e);
      }
      moveCarry(e);
      return;
    }
    if (tool === "lassoSelect") {
      lassoPoints.current.push(toPage(e));
      if (!raf.current) {
        raf.current = requestAnimationFrame(() => {
          raf.current = 0;
          setLiveLasso(lassoPoints.current.slice());
        });
      }
    } else if (tool === "pen" && edgeLine.current) {
      const r = useStore.getState().ruler;
      if (r) {
        const [x, y] = toPage(e);
        edgeLine.current.b = toLocal(r, x, y)[0];
        livePoints.current = edgeStroke(r, edgeLine.current.a, edgeLine.current.b, edgeOffset(penSize));
      }
      if (!raf.current) {
        raf.current = requestAnimationFrame(() => {
          raf.current = 0;
          setLive({ points: livePoints.current.slice(), pressure: true });
        });
      }
    } else if (tool === "pen") {
      for (const ev of events.length ? events : [e.nativeEvent]) {
        const [x, y] = toPage(ev);
        livePoints.current.push([x, y, livePressure.current ? ev.pressure : 0.5]);
        liveTimes.current.push(ev.timeStamp);
      }
      const straight = holdAt(e.clientX, e.clientY, e.timeStamp);
      // Rita om högst en gång per bildruta.
      if (!raf.current && !straight) {
        raf.current = requestAnimationFrame(() => {
          raf.current = 0;
          setLive({ points: livePoints.current.slice(), pressure: livePressure.current });
        });
      }
    } else if (tool === "eraser") {
      const from = eraseFrom.current;
      if (from && Math.hypot(e.clientX - from.clientX, e.clientY - from.clientY) <= LONG_PRESS_SLOP) return;
      startErasing();
      const [x, y] = toPage(e);
      useStore.getState().eraseAt(index, x, y, ERASER_RADIUS);
    }
  };

  /** Det man trycker på med lassot: strecket närmast, annars förklaringsrutan eller bilden. */
  const tappedAt = (x: number, y: number, pointer: string): El | null => {
    const object = objectAt(elements, x, y);
    const reach = object ? TAP_REACH_ON_OBJECT : pointer === "touch" ? TAP_REACH.touch : TAP_REACH.pen;
    const scale = (svgRef.current?.getBoundingClientRect().width ?? PAGE_W) / PAGE_W;
    return strokeAt(elements, x, y, reach / scale) ?? object;
  };

  /** Ett tryck med lassot på ett streck, en förklaringsruta eller en bild väljer det. Ett valt streck tas bort ur markeringen. */
  const selectObjectAt = (x: number, y: number, pointer: string): boolean => {
    const el = tappedAt(x, y, pointer);
    if (!el) return false;
    useStore.getState().selectObject(index, el);
    return true;
  };

  /** Ett tryck med lassot väljer det man trycker på. Bredvid släpps markeringen, men inte mitt i en vald ring. Det skapar aldrig något. */
  const tapWithLasso = (x: number, y: number, pointer: string) => {
    if (isPalm(pointer)) return;
    if (selectObjectAt(x, y, pointer) || insideChosen(elements, selection, x, y)) return;
    useStore.getState().clearSelection();
    // Tryck på en tom plats: där går det att klistra in.
    useStore.getState().offerPaste(index, x, y);
  };

  // Tar även emot pointercancel: avbryter systemet ett penndrag sparas det som hann
  // skrivas (inget får kapa ett streck). Sudd och lasso görs däremot bara klart vid lyft.
  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    trackPen(e, false);
    if (longPress.current?.id === e.pointerId) cancelLongPress();
    if (placeEnd(e)) return;
    if (rulerUp(e)) return;
    if (hintDrag.current?.pointer === e.pointerId) {
      const d = hintDrag.current;
      hintDrag.current = null;
      endCarry();
      if (tool === "lassoSelect" && !d.moved && e.type === "pointerup") tapWithLasso(d.x, d.y, e.pointerType);
      return;
    }
    if (dragZoomRef.current?.id === e.pointerId) {
      const dz = dragZoomRef.current;
      dragZoomRef.current = null;
      // Dubbeltryck utan att dra: växla mellan 100 % och 200 %. Platsen man
      // tryckte på står still under fingret och papperet förstoras runt den.
      if (!dz.moved && e.type === "pointerup") animateZoom(dz.z0 > 1 ? 1 : 2, dz.anchor, dz.x, dz.y);
      return;
    }
    const fs = fingerScroll.current;
    if (fs?.id === e.pointerId) {
      fingerScroll.current = null;
      // När pennan har använts scrollar fingret, men ett kort tryck gör samma sak som pennans.
      const still = Math.hypot(e.clientX - fs.x0, e.clientY - fs.y0) <= LONG_PRESS_SLOP;
      if (tool === "lassoSelect" && still && e.type === "pointerup" && e.timeStamp - fs.t < DOUBLE_TAP_MS) tapWithLasso(...toPage(e), e.pointerType);
      // Ett kort tryck utan att röra fingret kan vara första halvan av ett dubbeltryck.
      lastTap.current =
        !fs.moved && e.type === "pointerup" && e.timeStamp - fs.t < DOUBLE_TAP_MS
          ? { x: e.clientX, y: e.clientY, at: e.timeStamp }
          : null;
      return;
    }
    if (activePointer.current !== e.pointerId) return;
    activePointer.current = null;
    if (e.type === "pointerup") startErasing();
    eraseFrom.current = null;
    const straight = endHold();
    const edge = edgeLine.current;
    edgeLine.current = null;
    if (tool === "pen" && edge) {
      if (Math.abs(edge.b - edge.a) >= 2) useStore.getState().addStroke(index, livePoints.current, true);
    } else if (tool === "pen" && livePoints.current.length) {
      const pts = livePoints.current;
      const ts = liveTimes.current;
      const time =
        ts.length === pts.length
          ? { t0: Math.round(performance.timeOrigin + ts[0]), times: ts.map((t) => Math.max(0, Math.round(t - ts[0]))) }
          : undefined;
      const id = useStore.getState().addStroke(index, pts, livePressure.current, time);
      // Det handritade läggs in först, så att Ångra ger tillbaka det.
      if (id && straight) useStore.getState().straighten(index, id, straight.shape, straight.at - ts[0]);
      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      const small = Math.max(...xs) - Math.min(...xs) < 10 && Math.max(...ys) - Math.min(...ys) < 10;
      lastDot.current = id && small && e.pointerType !== "mouse" ? { id, at: Date.now() } : null;
    }
    if (moveDrag.current) {
      const d = moveDrag.current;
      moveDrag.current = null;
      endCarry();
      if (!d.moved && e.type === "pointerup") selectObjectAt(d.x, d.y, e.pointerType);
      return;
    }
    if (tool === "lassoSelect") {
      const pts = lassoPoints.current;
      lassoPoints.current = [];
      setLiveLasso(null);
      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      const big = Math.max(...xs) - Math.min(...xs) >= MIN_LASSO && Math.max(...ys) - Math.min(...ys) >= MIN_LASSO;
      if (e.type === "pointerup") {
        // En ny inringning läggs till.
        if (pts.length >= 3 && big) useStore.getState().selectInLasso(index, pts);
        else if (big) useStore.getState().clearSelection();
        else tapWithLasso(...pts[0], e.pointerType);
      }
    }
    livePoints.current = [];
    cancelAnimationFrame(raf.current);
    raf.current = 0;
    setLive(null);
  };

  const drawing = tool === "pen" || tool === "eraser" || tool === "lassoSelect";

  // Långt tryck med pennan eller högerklick: snabbmenyn i stället för webbläsarens meny.
  const onContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    // Långt tryck med fingret på linjalen ska inte öppna menyn.
    if (rulerDrag.current) return;
    // Inte heller en penna som hålls still mitt i ett drag, till exempel medan det scrollar.
    if (carry.current) return;
    // Handens långa tryck medan pennan skriver (Chromebook), eller ett streck som redan är på väg.
    const xs = livePoints.current.map((p) => p[0]);
    const ys = livePoints.current.map((p) => p[1]);
    const drawn = Math.max(...xs) - Math.min(...xs) > 10 || Math.max(...ys) - Math.min(...ys) > 10;
    const hand = penDown && (e.nativeEvent as PointerEvent).pointerType === "touch";
    if (hand || (activePointer.current !== null && tool === "pen" && drawn)) return;
    // På Chromebook kommer menyn ibland först när pennan lyfts: då har trycket
    // redan blivit en prick. Ta bort den.
    const dot = lastDot.current;
    lastDot.current = null;
    if (dot && Date.now() - dot.at < 1500) useStore.getState().discardStroke(dot.id);
    cancelLongPress();
    abortGesture();
    useStore.getState().openPie(e.clientX, e.clientY);
  };
  const selAreas = selection && !showing && !selection.point ? selection.areas.filter((a) => a.length > 2) : [];
  const images = elements.filter((e): e is ImageEl => e.type === "image");
  // Handledarens tips hör inte till uppspelningen.
  const hints = showing ? [] : elements.filter((e): e is HintEl => e.type === "hint");
  const speakable = useCanSpeakAloud();
  // Handtag när en bild är markerad. Är skriften på bilden också markerad skalas allt tillsammans.
  const chosen = showing
    ? []
    : tool === "select"
      ? images.filter((i) => i.id === selectedId)
      : tool === "lassoSelect" && selection
        ? elements.filter((e) => selection.ids.includes(e.id))
        : [];
  // En rättad figur som är ensam vald går att ändra. Vanlig skrift får aldrig handtag.
  const only = tool === "lassoSelect" && chosen.length === 1 && chosen[0].type === "stroke" ? chosen[0] : null;
  const sizing = chosen.some((e) => e.type === "image") ? scalableBox(chosen) : null;

  return (
    <div className={`page-wrap${carrying ? " carrying" : ""}`}>
      <svg
        ref={svgRef}
        className={`page tool-${tool}${canGrab && tool === "lassoSelect" ? " can-grab" : ""}${placing ? " placing" : ""}`}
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
        {header && (
          <text x={GRID} y={HEADER_Y} className="page-header" data-testid="page-header">
            {header}
          </text>
        )}
        {images.map((img) => (
          <ImageView
            key={img.id}
            img={img}
            selected={selectedId === img.id}
            interactive={tool === "select" && !placing}
            toPage={toPage}
          />
        ))}
        {hints.map((h) => (
          <HintBubble key={`bubble-${h.id}`} hint={h} dimAll={hintsDimmed} loose={isLoose(h, elements)} />
        ))}
        {telling && <About strokes={elements} ids={telling} />}
        {showing ? <PlaybackLayer /> : <StrokeLayer elements={elements} picked={selection?.ids} played={played} />}
        {hints.map((h) => (
          <HintView key={h.id} hint={h} dimAll={hintsDimmed} loose={isLoose(h, elements)} interactive={tool === "select" && !placing} />
        ))}
        {/* En rättad figur visar handtagen i stället för linjen runt om. */}
        {selAreas.length > 0 && !only?.shape && (
          <g className="no-print" data-testid="selection">
            {selAreas.map((a, i) => (
              <path
                key={i}
                data-testid="selection-area"
                d={`M${a.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}Z`}
                fill="rgb(37 99 235 / 0.05)"
                stroke="#2563eb"
                strokeDasharray="6 4"
                strokeLinejoin="round"
                pointerEvents="none"
              />
            ))}
          </g>
        )}
        {only?.shape?.kind === "ellipse" && (
          <polygon
            className="no-print"
            points={frameCorners(only.shape).map((p) => p.map((n) => n.toFixed(1)).join(",")).join(" ")}
            fill="none"
            stroke="#2563eb"
            strokeOpacity={0.5}
            strokeDasharray="2 4"
            pointerEvents="none"
          />
        )}
        {selection?.point && !showing && <Caret at={selection.point} color="#2563eb" />}
        {pendingLasso?.point ? (
          <Caret at={pendingLasso.point} color={LASSO_COLOR} />
        ) : (
          pendingLasso?.areas.map((a, i) => <LassoPath key={i} points={a} closed />)
        )}
        {liveLasso && (
          <LassoPath points={liveLasso} closed={false} color="#2563eb" />
        )}
        {placing && <PlaceGhost svg={svgRef} toPage={toPage} />}
        {ruler && <RulerView ruler={ruler} />}
        {live && <LiveStroke points={live.points} color={penColor} size={penSize} pressure={live.pressure} done={live.done} />}
      </svg>
      {sizing && !placing && (
        <ImageHandles index={index} els={chosen} box={sizing} areas={tool === "lassoSelect" ? (selection?.areas ?? null) : null} toPage={toPage} />
      )}
      {pasteAt && !showing && <PasteButton at={pasteAt} />}
      {only?.shape && !placing && <ShapeHandles index={index} id={only.id} shape={only.shape} toPage={toPage} />}
      {hints.map((hint) => {
        const b = bubbleBox(hint.box);
        return (
          <button
            key={`remove-${hint.id}`}
            type="button"
            className="hint-remove no-print"
            data-testid="hint-remove"
            aria-label={`Ta bort tipset: ${hint.text}`}
            title="Ta bort tipset (Ångra tar tillbaka det)"
            style={{
              // I hörnet, strax utanför bubblan, men alltid inne på sidan.
              left: `clamp(12px, ${((b.x + b.w) / PAGE_W) * 100}% + 10px, 100% - 12px)`,
              top: `max(12px, ${(b.y / PAGE_H) * 100}% - 10px)`,
              opacity: hintsDimmed || hint.dimmed ? 0.5 : 1,
            }}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => useStore.getState().removeElement(hint.id)}
          >
            <X size={14} strokeWidth={2.5} aria-hidden />
          </button>
        );
      })}
      {speakable &&
        hints.map((hint) => {
          const c = speakButtonCenter(hint.box);
          return (
          <button
            key={`speak-${hint.id}`}
            type="button"
            className="hint-speak-button no-print"
            data-testid="hint-speak"
            aria-label={`Läs upp tipset: ${hint.text}`}
            title="Läs upp tipset"
            style={{
              left: `${(c.x / PAGE_W) * 100}%`,
              top: `${(c.y / PAGE_H) * 100}%`,
              opacity: hintsDimmed || hint.dimmed ? 0.3 : 1,
            }}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              void say(hint.text);
            }}
          >
            <Volume2 size={16} aria-hidden />
          </button>
          );
        })}
      <button
        className="page-delete no-print"
        aria-label={`Radera sida ${index + 1}`}
        title="Radera sidan (Ångra tar tillbaka den)"
        onClick={() => {
          const s = useStore.getState();
          const many = (s.notebook?.pages.length ?? 1) > 1;
          const msg = many ? `Radera sida ${index + 1}?` : "Det här är enda sidan. Tömma den?";
          if (elements.length === 0) s.deletePage(index);
          else void confirmDialog(`${msg} Du kan ångra med Ångra-knappen.`).then((ok) => ok && s.deletePage(index));
        }}
      >
        ×
      </button>
      <div className="page-number no-print">{index + 1}</div>
    </div>
  );
});

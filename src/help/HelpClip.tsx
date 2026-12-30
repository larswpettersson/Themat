import { ArrowLeft, CircleHelp, Copy, Eraser, LassoSelect, Pause, Pen, Play, Redo2, RotateCcw, ScanSearch, Trash2, Undo2, Volume2, VolumeX } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Narrator } from "../explain/narrator";
import { cueAt, visiblePoints, type Scheduled, type Timeline } from "../explain/order";
import { usePlayer } from "../explain/player";
import { canRead, isUnread, narrate, readingPace, readingRate, silence, speakInClick } from "../explain/speaker";
import { strokePath } from "../ink";
import { PEN_COLORS } from "../penColors";
import { findShape, HOLD_MS, shapePoints } from "../shapes";
import { GRID_COLOR, LASSO_COLOR, type Pt, type StrokeEl } from "../types";
import { actsOf, CLIP_H, CLIP_W, PIE, PIE_R, writtenStrokes, type Clip } from "./clips";

/** Så lång tid tar det att föra pennan till nästa ställe. */
const TRAVEL_MS = 450;

/** En film i Hjälp. Den har redan startat i trycket som öppnade den, så att rösten hörs på iPhone och iPad. */
export function HelpClip({ clip, tl, onBack }: { clip: Clip; tl: Timeline; onBack: () => void }) {
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(true);
  const voice = usePlayer((s) => s.voice);
  const failed = usePlayer((s) => s.voiceFailed);
  const [attempt, setAttempt] = useState(0);
  const ended = t >= tl.total;

  useEffect(() => {
    if (!playing) return;
    const narrator = new Narrator(narrate, readingPace, isUnread);
    let at = t;
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const s = usePlayer.getState();
      at = narrator.step(tl, at, now - last, { voice: s.voice && !s.voiceFailed && canRead(), rate: readingRate(1), now });
      last = now;
      setT(at);
      if (at >= tl.total) return setPlaying(false);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      if (narrator.speaking) silence(narrator.unread);
    };
    // t läses bara när uppspelningen startar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, voice, attempt, tl]);

  const start = (from: number) => {
    if (usePlayer.getState().voice) speakInClick(tl, from, undefined, 1);
    setT(from);
    setPlaying(true);
    setAttempt((n) => n + 1);
  };
  const toggleVoice = () => {
    const on = !voice || failed;
    usePlayer.setState({ voice: on });
    if (on && playing) start(cueAt(tl, t)?.start ?? t);
  };

  return (
    <div className="help-clip" data-testid="help-clip" data-ended={ended}>
      <svg viewBox={`0 0 ${CLIP_W} ${CLIP_H}`} role="img" aria-label={clip.title}>
        <Scene clip={clip} tl={tl} t={t} playing={playing} />
      </svg>
      {/* Med rösten på läses texten redan upp. */}
      <p className="help-say" data-testid="help-say" aria-live={voice && !failed ? "off" : "polite"}>
        {cueAt(tl, t)?.text}
      </p>
      <div className="help-controls">
        <button onClick={onBack}>
          <ArrowLeft size={18} aria-hidden /> Alla
        </button>
        <button className="primary" onClick={() => (playing ? setPlaying(false) : start(ended ? 0 : t))}>
          {playing ? <Pause size={18} aria-hidden /> : ended ? <RotateCcw size={18} aria-hidden /> : <Play size={18} aria-hidden />}
          {playing ? "Pausa" : ended ? "Visa igen" : "Spela"}
        </button>
        <button className="icon" aria-label={voice && !failed ? "Stäng av rösten" : "Sätt på rösten"} disabled={!canRead()} onClick={toggleVoice}>
          {voice && !failed ? <Volume2 size={20} aria-hidden /> : <VolumeX size={20} aria-hidden />}
        </button>
      </div>
    </div>
  );
}

const Ink = ({ points, color, opacity, id }: { points: Pt[]; color: string; opacity?: number; id?: string }) => (
  <path d={strokePath(points, 3, true)} fill={color} opacity={opacity} data-id={id} />
);

function Scene({ clip, tl, t, playing }: { clip: Clip; tl: Timeline; t: number; playing: boolean }) {
  const acts = useMemo(() => actsOf(clip), [clip]);
  const written = useMemo(() => writtenStrokes(clip), [clip]);
  /** Figurerna som det ritade blir, med samma tolkning som på sidan. */
  const shapes = useMemo(() => {
    const held = tl.items.filter((it) => acts.get(it.stroke.id)?.hold && (acts.get(it.stroke.id)!.show ?? "ink") === "ink");
    return new Map(held.map((it) => [it.stroke.id, findShape(it.stroke.points)]));
  }, [acts, tl]);

  const item = (id: string) => tl.items.find((it) => it.stroke.id === id)!;
  const begun = (id: string) => t >= item(id).start;
  const done = (id: string) => t >= item(id).start + item(id).dur;
  /** Där pennan eller fingret är i rörelsen. */
  const at = (it: Scheduled): Pt => it.stroke.points[Math.max(0, visiblePoints(it, t) - 1)];
  const heldFor = (it: Scheduled) => t - it.start - acts.get(it.stroke.id)!.ms;

  const drawn = tl.items.flatMap((it) => {
    const { id, points, color } = it.stroke;
    const show = acts.get(id)!.show ?? "ink";
    const n = visiblePoints(it, t);
    if (show === "none" || n < 2) return [];
    if (show === "lasso") {
      const d = `M${points.slice(0, n).map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join("L")}`;
      return done("slapp") ? [] : [<path key={id} d={d} fill="none" stroke={LASSO_COLOR} strokeWidth={2} strokeDasharray="6 4" />];
    }
    const shape = shapes.get(id);
    const snapped = shape && heldFor(it) >= HOLD_MS;
    return [<Ink key={id} id={snapped ? `${id}-rak` : id} points={snapped ? shapePoints(shape) : points.slice(0, n)} color={color} />];
  });

  let paper: ReactNode = (
    <>
      {written.map((s) => (
        <Ink key={s.id} points={s.points} color={s.color} />
      ))}
      {drawn}
    </>
  );
  let over: ReactNode = null;

  if (clip.id === "lasso") {
    const move = item("dra");
    const [x, y] = begun("dra") ? at(move) : move.stroke.points[0];
    const picked = done("lasso") && !done("slapp");
    paper = (
      <g transform={`translate(${x - move.stroke.points[0][0]} ${y - move.stroke.points[0][1]})`}>
        {picked && written.map((s) => <Halo key={s.id} stroke={s} />)}
        {paper}
        {picked && !begun("dra") && <Bar x={136} y={130} />}
      </g>
    );
  } else if (clip.id === "snabbmeny") {
    const open = begun("hall") && t - item("hall").start > 500 && !done("svep");
    const hot = begun("svep") && at(item("svep"))[1] - PIE[1] > 24;
    over = open ? <Pie hot={hot} /> : done("svep") ? <Chosen /> : null;
  } else if (clip.id === "zooma") {
    const k = begun("zoom") && !done("hundra") ? 1 + (at(item("zoom"))[1] - 70) / 90 : 1;
    paper = <g transform={`translate(180 70) scale(${k}) translate(-180 -70)`}>{paper}</g>;
    over = (
      <text x={CLIP_W - 10} y={20} textAnchor="end" className="help-zoom">
        {Math.round(k * 100)} %
      </text>
    );
  } else if (clip.id === "explanogram") {
    // Pausat: det som inte är uppspelat syns, men blekare.
    const paused = begun("ny") && !begun("=1");
    over = (
      <>
        {paused && ["=1", "=2", "7"].map((id) => <Ink key={id} points={item(id).stroke.points} color="#1f2937" opacity={0.3} />)}
        <PlayerBar part={t / tl.total} paused={paused} />
      </>
    );
  }

  return (
    <>
      <defs>
        <pattern id="help-grid" width={20} height={20} patternUnits="userSpaceOnUse">
          <path d="M20 0H0V20" fill="none" stroke={GRID_COLOR} strokeWidth={0.6} />
        </pattern>
      </defs>
      <rect width={CLIP_W} height={CLIP_H} fill="url(#help-grid)" />
      {paper}
      {over}
      {(playing || t < tl.total) && <Pointer tl={tl} t={t} acts={acts} />}
    </>
  );
}

/** Pennan eller fingret: nere medan något görs, annars lyft och på väg till nästa ställe. */
function Pointer({ tl, t, acts }: { tl: Timeline; t: number; acts: ReturnType<typeof actsOf> }) {
  // Osynliga rörelser hör till fraser utan handling.
  const items = tl.items.filter((it) => !it.stroke.id.startsWith("still"));
  const i = items.findLastIndex((it) => it.start <= t);
  const now = items[i];
  const next = items[i + 1];
  // I explanogrammet är det bara det nya som ritas med pennan. Resten spelas upp.
  const replayed = (it: Scheduled | undefined) => acts.has("ny") && it?.stroke.id !== "ny";
  const down = !!now && t < now.start + now.dur;
  let p: Pt | undefined = down ? now.stroke.points[Math.max(0, visiblePoints(now, t) - 1)] : now?.stroke.points.at(-1);
  if (down ? replayed(now) : replayed(now) && replayed(next)) return null;
  if (!down && next && !replayed(next)) {
    const to = next.stroke.points[0];
    const from = !p || replayed(now) ? to : p;
    const u = Math.max(0, Math.min(1, 1 - (next.start - t) / TRAVEL_MS));
    p = [from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u, 0];
  }
  if (!p || (replayed(now) && next.start - t > TRAVEL_MS)) return null;
  const act = acts.get((now ?? next).stroke.id)!;
  if (act.by === "finger") {
    const touching = down || act.stay;
    return <circle cx={p[0]} cy={p[1]} r={touching ? 13 : 17} fill="#0f766e" fillOpacity={touching ? 0.35 : 0.08} stroke="#0f766e" strokeWidth={1.5} strokeOpacity={touching ? 1 : 0.4} />;
  }
  const held = down && act.hold && (act.show ?? "ink") === "ink" ? (t - now.start - act.ms) / HOLD_MS : 0;
  return (
    <>
      {held > 0 && (
        <circle
          cx={p[0]}
          cy={p[1]}
          r={14}
          fill="none"
          stroke="#0f766e"
          strokeWidth={3}
          pathLength={1}
          strokeDasharray={`${Math.min(1, held)} 1`}
          transform={`rotate(-90 ${p[0]} ${p[1]})`}
          data-testid="help-hold"
        />
      )}
      <g transform={`translate(${p[0] + (down ? 0 : 9)} ${p[1] - (down ? 0 : 13)})`} opacity={down ? 1 : 0.55}>
        <path d="M0 0 3-10 24-38 32-32 10-4Z" fill="#fff" stroke="#1f2937" strokeWidth={1.5} strokeLinejoin="round" />
        <path d="M0 0 1.5-5 5-2Z" fill="#1f2937" />
      </g>
    </>
  );
}

const Halo = ({ stroke }: { stroke: StrokeEl }) => <path d={strokePath(stroke.points, 9, true)} fill="#93c5fd" opacity={0.6} />;

function Bar({ x, y }: { x: number; y: number }) {
  const icons = [CircleHelp, ScanSearch, Copy, Trash2];
  return (
    <g transform={`translate(${x - 62} ${y - 14})`}>
      <rect width={124} height={30} rx={8} fill="#fff" stroke="#d6d3d1" />
      {icons.map((Icon, i) => (
        <Icon key={i} x={10 + i * 29} y={6} size={18} strokeWidth={1.8} />
      ))}
    </g>
  );
}

/** Samma platser som i den riktiga snabbmenyn (designprincip 6). */
function Pie({ hot }: { hot: boolean }) {
  const pen = (c: string) => (
    <g>
      <Pen x={-7} y={-11} size={14} strokeWidth={1.8} />
      <rect x={-8} y={6} width={16} height={4} rx={2} fill={c} />
    </g>
  );
  const icon = (Icon: typeof Eraser) => <Icon x={-9} y={-9} size={18} strokeWidth={1.8} />;
  const [black, blue, red] = PEN_COLORS.map((p) => p.color);
  const slots = [pen(black), pen(red), icon(Redo2), <text key="z" className="help-pie-text" textAnchor="middle" y={3}>100 %</text>, icon(Eraser), icon(LassoSelect), icon(Undo2), pen(blue)];
  return (
    <g transform={`translate(${PIE[0]} ${PIE[1]})`} data-testid="help-pie">
      <circle r={PIE_R + 24} fill="#fff" fillOpacity={0.92} stroke="#d6d3d1" />
      {slots.map((content, i) => {
        const a = (i * Math.PI) / 4;
        return (
          <g key={i} transform={`translate(${PIE_R * Math.sin(a)} ${-PIE_R * Math.cos(a)})`}>
            <circle r={17} fill={hot && i === 4 ? "#ccfbf1" : "#fff"} stroke={hot && i === 4 ? "#0f766e" : "#d6d3d1"} />
            {content}
          </g>
        );
      })}
    </g>
  );
}

const Chosen = () => (
  <g transform="translate(180 30)">
    <rect x={-42} y={-16} width={84} height={32} rx={16} fill="#fff" stroke="#0f766e" />
    <Eraser x={-32} y={-9} size={18} strokeWidth={1.8} />
    <text x={-6} y={5} className="help-zoom">Sudd</text>
  </g>
);

const PlayerBar = ({ part, paused }: { part: number; paused: boolean }) => (
  <g transform="translate(60 160)">
    <rect width={240} height={30} rx={8} fill="#fff" stroke="#d6d3d1" />
    {paused ? <Play x={8} y={6} size={18} strokeWidth={1.8} /> : <Pause x={8} y={6} size={18} strokeWidth={1.8} />}
    <path d="M38 15H226" stroke="#d6d3d1" strokeWidth={4} strokeLinecap="round" />
    <path d={`M38 15H${38 + 188 * Math.min(1, part)}`} stroke="#0f766e" strokeWidth={4} strokeLinecap="round" />
  </g>
);

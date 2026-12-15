import { useStore } from "../store";
import { MM, RULER_H, RULER_LEN, RULER_UI, shownAngle, type Ruler } from "../ruler";

// Linjalen ritas i sidans SVG. Den flyttas och roteras i PageView (där alla
// pekhändelser för sidan tas emot); här finns bara utseendet och knapparna.

const TICKS = (() => {
  const out: { x: number; len: number; label?: number }[] = [];
  const n = Math.ceil(RULER_LEN / MM);
  for (let i = -n; i <= n; i++) {
    const cm = i % 10 === 0;
    const half = i % 5 === 0;
    out.push({ x: i * MM, len: cm ? 18 : half ? 12 : 7, label: cm ? Math.abs(i / 10) : undefined });
  }
  return out;
})();

/** Bara mm-strecken som en sökväg: tusentals små <line> blir sega på en Chromebook. */
const TICK_PATH = TICKS.map((t) => `M${t.x.toFixed(2)} 0V${t.len}`).join("");

function Button({
  x,
  w,
  label,
  title,
  primary,
  onClick,
}: {
  x: number;
  w: number;
  label: string;
  title: string;
  primary?: boolean;
  onClick: () => void;
}) {
  const y = RULER_UI.buttonsY;
  return (
    <g
      className={`ruler-button${primary ? " primary" : ""}`}
      role="button"
      aria-label={title}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      <title>{title}</title>
      <rect x={x} y={y} width={w} height={26} rx={13} />
      <text x={x + w / 2} y={y + 17.5} textAnchor="middle">
        {label}
      </text>
    </g>
  );
}

export function RulerView({ ruler, penColor, penSize }: { ruler: Ruler; penColor: string; penSize: number }) {
  const { moveRuler, toggleRuler, rulerFullLine, rulerStartSeg, rulerCommitSeg } = useStore.getState();
  const a = ((ruler.angle % 360) + 360) % 360;
  // Håll texten rättvänd när linjalen vänds upp och ner.
  const flipped = a > 90 && a < 270;
  const midY = RULER_UI.buttonsY + 13;
  const seg = ruler.seg;
  const k = RULER_UI.knob;

  return (
    <g
      className="ruler no-print"
      data-testid="ruler"
      data-angle={shownAngle(ruler.angle)}
      transform={`translate(${ruler.cx} ${ruler.cy}) rotate(${ruler.angle})`}
    >
      <rect
        className="ruler-band"
        x={-RULER_LEN}
        y={0}
        width={RULER_LEN * 2}
        height={RULER_H}
        style={{ touchAction: "none" }}
      />
      <line x1={-RULER_LEN} x2={RULER_LEN} y1={0} y2={0} className="ruler-edge" />
      <path d={TICK_PATH} className="ruler-ticks" />
      {TICKS.filter((t) => t.label !== undefined).map((t) => (
        <text
          key={t.x}
          x={t.x}
          y={31}
          className="ruler-label"
          textAnchor="middle"
          transform={flipped ? `rotate(180 ${t.x} 27)` : undefined}
        >
          {t.label}
        </text>
      ))}

      {seg && (
        <g className="ruler-seg" data-testid="ruler-seg">
          {/* Förhandsvisning av strecket, där det kommer att hamna. */}
          <line
            x1={seg.a}
            x2={seg.b}
            y1={-(penSize / 2 + 1)}
            y2={-(penSize / 2 + 1)}
            stroke={penColor}
            strokeWidth={penSize}
            strokeLinecap="round"
            opacity={0.6}
          />
          <rect
            x={Math.min(seg.a, seg.b)}
            y={RULER_UI.grip.y - 6}
            width={Math.abs(seg.b - seg.a)}
            height={12}
            rx={6}
            className="ruler-seg-bar"
          />
          <circle cx={seg.a} cy={RULER_UI.grip.y} r={11} className="ruler-grip" />
          <circle cx={seg.b} cy={RULER_UI.grip.y} r={11} className="ruler-grip" />
        </g>
      )}

      <g transform={flipped ? `rotate(180 0 ${midY})` : undefined}>
        <Button x={-175} w={100} label="Hel linje" title="Rita ett streck längs hela linjalen" onClick={rulerFullLine} />
        <text x={0} y={midY + 5} textAnchor="middle" className="ruler-angle" data-testid="ruler-angle">
          {shownAngle(ruler.angle)}°
        </text>
        {seg ? (
          <Button x={75} w={100} label="Rita" title="Rita det korta strecket" primary onClick={rulerCommitSeg} />
        ) : (
          <Button
            x={75}
            w={100}
            label="Kort linje"
            title="Lägg ett kort streck med handtag som du kan flytta och dra ut"
            onClick={rulerStartSeg}
          />
        )}
        <g
          className="ruler-close"
          role="button"
          aria-label={seg ? "Avbryt kort linje" : "Stäng linjalen"}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            if (seg) moveRuler({ seg: null });
            else toggleRuler(ruler.pageIndex, ruler.cy);
          }}
        >
          <title>{seg ? "Avbryt det korta strecket" : "Stäng linjalen"}</title>
          <circle cx={200} cy={midY} r={13} />
          <path d={`M${195} ${midY - 5} l10 10 m0 -10 l-10 10`} />
        </g>
      </g>

      {/* Vred för att rotera med mus eller penna. */}
      <g className="ruler-knob">
        <title>Dra för att rotera linjalen</title>
        <circle cx={k.x} cy={k.y} r={14} />
        <path d={`M${k.x - 6} ${k.y - 3} a7 7 0 1 1 1 7`} fill="none" />
        <path d={`M${k.x - 9} ${k.y - 7} l3 5 l4 -4`} fill="none" />
      </g>
    </g>
  );
}

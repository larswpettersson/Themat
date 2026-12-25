import { useStore } from "../store";
import { MM, RULER_H, RULER_LEN, RULER_UI, shownAngle, type Ruler } from "../ruler";

// Linjalen ritas i sidans SVG. Den flyttas och roteras i PageView (där alla
// pekhändelser för sidan tas emot); här finns bara utseendet.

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

export function RulerView({ ruler }: { ruler: Ruler }) {
  const { toggleRuler } = useStore.getState();
  const a = ((ruler.angle % 360) + 360) % 360;
  // Håll texten rättvänd när linjalen vänds upp och ner.
  const flipped = a > 90 && a < 270;
  const midY = RULER_UI.buttonsY + 13;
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

      <g transform={flipped ? `rotate(180 0 ${midY})` : undefined}>
        <text x={0} y={midY + 5} textAnchor="middle" className="ruler-angle" data-testid="ruler-angle">
          {shownAngle(ruler.angle)}°
        </text>
        <g
          className="ruler-close"
          role="button"
          aria-label="Stäng linjalen"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            toggleRuler(ruler.pageIndex, ruler.cy);
          }}
        >
          <title>Stäng linjalen</title>
          <circle cx={215} cy={midY} r={13} />
          <path d={`M210 ${midY - 5} l10 10 m0 -10 l-10 10`} />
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

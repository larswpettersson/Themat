import { useState } from "react";
import { colorLabel, darken, fromHsv, isTeal, PEN_COLORS, PEN_SIZES, tooLight, toHex, toHsv, toRgb, type Rgb } from "../penColors";
import { useStore } from "../store";
import { SizeLine } from "./icons";

/** Färg och tjocklek för en av pennorna. Öppnas från paletten eller med ett tryck på den valda pennan. */
export function PenPanel({ index }: { index: number }) {
  const { pens, custom } = useStore((s) => s.pens);
  const editPen = useStore((s) => s.editPen);
  const setCustom = useStore((s) => s.setCustomColor);
  const reset = useStore((s) => s.resetPens);
  const pen = pens[index];
  const [edit, setEdit] = useState<{ slot: number; color: string } | null>(null);

  const swatch = (color: string | null, label: string, onClick: () => void, key: string) => (
    <button
      key={key}
      className={`swatch${color ? "" : " empty"}`}
      aria-label={label}
      aria-pressed={color === pen.color}
      style={color ? { background: color } : undefined}
      onClick={onClick}
    >
      {color ? null : "+"}
    </button>
  );
  const save = (color: string) => {
    setCustom(edit!.slot, color);
    editPen(index, { color });
    setEdit(null);
  };

  return (
    <div className="pen-panel">
      <strong>Penna {index + 1}</strong>
      <div className="swatches" role="group" aria-label="Färg">
        {PEN_COLORS.map((p) => swatch(p.color, p.label, () => { editPen(index, { color: p.color }); setEdit(null); }, p.color))}
      </div>
      <div className="swatches" role="group" aria-label="Egna färger">
        {custom.map((c, i) =>
          swatch(
            c,
            c ? `Egen färg ${i + 1}` : `Lägg till egen färg ${i + 1}`,
            // En tom plats, eller den redan valda, öppnar färgväljaren.
            () => (c && c !== pen.color ? editPen(index, { color: c }) : setEdit({ slot: i, color: c ?? pen.color })),
            `egen${i}`,
          ),
        )}
      </div>
      {edit && <CustomColor color={edit.color} onChange={(color) => setEdit({ ...edit, color })} onUse={save} />}
      <div className="sizes" role="group" aria-label="Tjocklek">
        {PEN_SIZES.map((p) => (
          <button key={p.size} aria-label={p.label} aria-pressed={p.size === pen.size} onClick={() => editPen(index, { size: p.size })}>
            <SizeLine size={p.size} color={pen.color} />
          </button>
        ))}
      </div>
      <span className="pen-now">{colorLabel(pen.color)}</span>
      <button onClick={() => { reset(); setEdit(null); }}>Återställ</button>
    </div>
  );
}

/** Ett sifferfält som går att tömma och skriva i: det inskrivna står kvar tills man lämnar fältet. */
function Value({ value, max, onChange }: { value: number; max: number; onChange: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      type="number"
      min={0}
      max={max}
      value={draft ?? value}
      onChange={(e) => {
        setDraft(e.target.value);
        if (e.target.value !== "") onChange(Math.min(max, Math.max(0, Number(e.target.value))));
      }}
      onBlur={() => setDraft(null)}
    />
  );
}

/** Fri färg. Appen ändrar den aldrig själv: är den ljus får man välja. */
function CustomColor({ color, onChange, onUse }: { color: string; onChange: (c: string) => void; onUse: (c: string) => void }) {
  const teal = isTeal(color);
  const light = !teal && tooLight(color);
  // HSV sparas för sig: räknas det fram ur färgen varje gång rundas det inskrivna bort.
  const [typed, setTyped] = useState<Rgb>(() => toHsv(color));
  const hsv = fromHsv(typed) === color ? typed : toHsv(color);
  const fields = (names: string[], values: Rgb, max: number[], set: (v: Rgb) => void) => (
    <div className="values">
      {names.map((n, i) => (
        <label key={n}>
          {n}
          <Value value={values[i]} max={max[i]} onChange={(x) => set(values.map((v, j) => (j === i ? x : v)) as Rgb)} />
        </label>
      ))}
    </div>
  );
  return (
    <div className="custom-color">
      <label>
        Egen färg <input type="color" value={color} onChange={(e) => onChange(e.target.value)} />
      </label>
      <details>
        <summary>Värden</summary>
        {fields(["R", "G", "B"], toRgb(color), [255, 255, 255], (v) => onChange(toHex(v)))}
        {fields(["H", "S", "V"], hsv, [360, 100, 100], (v) => {
          setTyped(v);
          onChange(fromHsv(v));
        })}
      </details>
      {teal && <p role="alert">Turkos är handledarens färg. Välj en annan.</p>}
      {light && <p role="alert">Färgen är ljus och kan bli svår att läsa.</p>}
      <div className="row">
        <button disabled={teal} onClick={() => onUse(color)}>
          {light ? "Använd ändå" : "Använd"}
        </button>
        {light && <button onClick={() => onChange(darken(color))}>Gör mörkare</button>}
      </div>
    </div>
  );
}

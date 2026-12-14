import { useRef } from "react";
import { readAsDataUrl } from "../images";
import { toggleFullscreen, useIsFullscreen } from "../fullscreen";
import { rotateScreen } from "../rotate";
import { CameraDialog } from "./CameraDialog";
import { useStore } from "../store";
import type { Tool } from "../types";

const PEN_COLORS = [
  { color: "#1f2937", label: "Svart" },
  { color: "#1d4ed8", label: "Blå" },
  { color: "#b91c1c", label: "Röd" },
];

function ToolButton({ tool, label, title }: { tool: Tool; label: string; title: string }) {
  const active = useStore((s) => s.tool === tool);
  const setTool = useStore((s) => s.setTool);
  return (
    <button className={active ? "active" : ""} aria-pressed={active} title={title} onClick={() => setTool(tool)}>
      {label}
    </button>
  );
}

export function Toolbar() {
  const s = useStore();
  const fileInput = useRef<HTMLInputElement>(null);
  const nb = s.notebook;
  const fullscreen = useIsFullscreen();

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    s.setPendingImage({ src: await readAsDataUrl(file), pageIndex: s.activePage });
  };

  return (
    <header className="toolbar no-print">
      <div className="group">
        <select
          aria-label="Välj block"
          value={nb?.id ?? ""}
          onChange={(e) => void s.openNotebook(e.target.value)}
        >
          {[...s.index]
            .sort((a, b) => b.updatedAt - a.updatedAt)
            .map((e) => (
              <option key={e.id} value={e.id}>
                {e.id === nb?.id ? nb.title : e.title}
              </option>
            ))}
        </select>
        <button title="Nytt block" onClick={s.createNotebook}>
          + Nytt
        </button>
        <button
          title="Byt namn på blocket"
          onClick={() => {
            const t = prompt("Nytt namn på blocket:", nb?.title);
            if (t) s.renameNotebook(t);
          }}
        >
          Byt namn
        </button>
        {s.settings.googleClientId && (
          <button title="Öppna ett block som sparats i Google Drive" onClick={() => s.setDriveOpen(true)}>
            Från Drive
          </button>
        )}
      </div>

      <div className="group">
        {PEN_COLORS.map((p) => (
          <button
            key={p.color}
            className={`swatch ${s.tool === "pen" && s.penColor === p.color ? "active" : ""}`}
            title={`Penna, ${p.label.toLowerCase()}`}
            aria-label={`Penna ${p.label}`}
            onClick={() => s.setPen(p.color)}
          >
            <span style={{ background: p.color }} />
          </button>
        ))}
        <ToolButton tool="eraser" label="Sudd" title="Sudda bort dina penndrag" />
        <ToolButton tool="select" label="Markera" title="Flytta uppgiftsbilder, dämpa eller ta bort anteckningar" />
        <ToolButton tool="pan" label="Bläddra" title="Scrolla med fingret" />
        <button title="Ångra (Ctrl+Z)" onClick={s.undo} disabled={s.history.length === 0}>
          Ångra
        </button>
      </div>

      <div className="group">
        <button title="Klistra in med Ctrl+V, dra in en bild eller välj en fil" onClick={() => fileInput.current?.click()}>
          Infoga uppgift
        </button>
        <button
          title="Fota uppgiften"
          onClick={() =>
            "mediaDevices" in navigator ? s.setCameraOpen(true) : fileInput.current?.click()
          }
        >
          Kamera
        </button>
        <input ref={fileInput} type="file" accept="image/*" hidden onChange={onFile} data-testid="file-input" />
        <CameraDialog onFallback={() => fileInput.current?.click()} />
      </div>

      <div className="group">
        <button
          className="ask"
          onClick={() => void s.askTutor()}
          disabled={s.tutor.kind === "thinking"}
          title={`Handledaren tittar på sida ${s.activePage + 1}`}
        >
          {s.tutor.kind === "thinking" ? "Tänker…" : "Fråga handledaren"}
        </button>
        <button className={s.hintsDimmed ? "active" : ""} aria-pressed={s.hintsDimmed} onClick={s.toggleDimAll}>
          Dämpa tips
        </button>
        <button onClick={() => s.setSaveOpen(true)} title="Spara i Google Docs, som PDF eller skriv ut">
          Spara
        </button>
        <button
          className={fullscreen ? "active" : ""}
          aria-pressed={fullscreen}
          onClick={() => void toggleFullscreen()}
          title="Helskärm av/på (tangenten ovanför 5, eller F11)"
        >
          {fullscreen ? "Lämna helskärm" : "Helskärm"}
        </button>
        <button onClick={() => void rotateScreen()} title="Vrid skärmen (Ctrl + Shift + ⟳)">
          Rotera
        </button>
        <button onClick={() => s.setSettingsOpen(true)} title="Inställningar" aria-label="Inställningar">
          ⚙
        </button>
      </div>
    </header>
  );
}

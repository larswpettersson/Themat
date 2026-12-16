import {
  Camera,
  CloudDownload,
  Eraser,
  EyeOff,
  FilePlus,
  FolderOpen,
  Trash2,
  Hand,
  LassoSelect,
  ImagePlus,
  Maximize,
  Minimize,
  MousePointer2,
  MoveVertical,
  PencilLine,
  RotateCw,
  Save,
  Settings,
  Redo2,
  Ruler,
  Undo2,
} from "lucide-react";
import { toggleRulerOnActivePage } from "./rulerToggle";
import { ARTEFACT, confirmDialog, GOOGLE, promptDialog, SaveStatus } from "../platform";
import { useRef, type ReactNode } from "react";
import { readAsDataUrl } from "../images";
import { toggleFullscreen, useIsFullscreen } from "../fullscreen";
import { rotateScreen } from "../rotate";
import { CameraDialog } from "./CameraDialog";
import { PEN_COLORS } from "../penColors";
import { LassoAsk, type IconType } from "./icons";
import { useStore } from "../store";
import type { Tool } from "../types";

/** Ikonknapp: aria-label ger namnet för skärmläsare och tester, title visar ett tips. */
function IconButton({
  icon: Icon,
  label,
  title,
  onClick,
  active,
  disabled,
}: {
  icon: IconType;
  label: string;
  title?: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      className={`icon${active ? " active" : ""}`}
      aria-label={label}
      aria-pressed={active}
      title={title ?? label}
      onClick={onClick}
      disabled={disabled}
    >
      <Icon size={20} strokeWidth={1.8} aria-hidden />
    </button>
  );
}

function ToolButton({ tool, icon, label, title }: { tool: Tool; icon: IconType; label: string; title: string }) {
  const active = useStore((s) => s.tool === tool);
  const setTool = useStore((s) => s.setTool);
  return <IconButton icon={icon} label={label} title={title} active={active} onClick={() => setTool(tool)} />;
}

const Sep = (): ReactNode => <span className="sep" aria-hidden />;

export function Toolbar() {
  const s = useStore();
  const fileInput = useRef<HTMLInputElement>(null);
  const nbInput = useRef<HTMLInputElement>(null);
  const nb = s.notebook;
  const fullscreen = useIsFullscreen();

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    s.setPendingImage({ src: await readAsDataUrl(file), pageIndex: s.activePage });
  };

  const onNotebookFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) await s.importNotebook(await file.text(), "filen");
  };

  return (
    <header className="toolbar no-print">
      <select aria-label="Välj block" value={nb?.id ?? ""} onChange={(e) => void s.openNotebook(e.target.value)}>
        {[...s.index]
          .sort((a, b) => b.updatedAt - a.updatedAt)
          .map((e) => (
            <option key={e.id} value={e.id}>
              {e.id === nb?.id ? nb.title : e.title}
            </option>
          ))}
      </select>
      <IconButton icon={FilePlus} label="Nytt block" onClick={s.createNotebook} />
      <IconButton
        icon={Trash2}
        label="Radera block"
        title="Radera blocket"
        onClick={() => {
          const where = s.folder?.ok ? ` Det tas också bort ur mappen ${s.folder.name}.` : "";
          const msg = ARTEFACT
            ? `Radera blocket "${nb?.title}"? Det läggs i papperskorgen i Google Drive och kan hämtas tillbaka därifrån i 30 dagar.`
            : `Radera blocket "${nb?.title}"?${where} Det går inte att ångra.`;
          void confirmDialog(msg).then((ok) => ok && void s.deleteNotebook());
        }}
      />
      <IconButton
        icon={PencilLine}
        label="Byt namn"
        title="Byt namn på blocket"
        onClick={() => {
          void promptDialog("Nytt namn på blocket:", nb?.title).then((t) => t && s.renameNotebook(t));
        }}
      />
      {!ARTEFACT && (
        <IconButton
          icon={FolderOpen}
          label="Öppna fil"
          title="Öppna ett block som du sparat som fil"
          onClick={() => nbInput.current?.click()}
        />
      )}
      <input
        ref={nbInput}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={onNotebookFile}
        data-testid="notebook-input"
      />
      {!ARTEFACT && GOOGLE && s.settings.googleClientId && (
        <IconButton
          icon={CloudDownload}
          label="Från Drive"
          title="Öppna ett block som sparats i Google Drive"
          onClick={() => s.setDriveOpen(true)}
        />
      )}
      <Sep />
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
      <ToolButton tool="eraser" icon={Eraser} label="Sudd" title="Sudd: tar bort dina penndrag" />
      <ToolButton
        tool="select"
        icon={MousePointer2}
        label="Markera"
        title="Markera: flytta uppgifter, dämpa eller ta bort tips"
      />
      <ToolButton tool="pan" icon={MoveVertical} label="Bläddra" title="Bläddra: scrolla med fingret" />
      <ToolButton
        tool="lassoSelect"
        icon={LassoSelect}
        label="Markera med lasso"
        title="Ring in dina drag för att flytta eller ta bort dem"
      />
      <IconButton
        icon={Ruler}
        label="Linjal"
        title="Linjal: flytta med ett finger, rotera med två. Rita längs kanten för raka streck."
        active={!!s.ruler}
        onClick={toggleRulerOnActivePage}
      />
      <IconButton
        icon={Undo2}
        label="Ångra"
        title="Ångra (Ctrl+Z)"
        onClick={s.undo}
        disabled={s.history.length === 0}
      />
      <IconButton
        icon={Redo2}
        label="Gör om"
        title="Gör om (Ctrl+Shift+Z eller Ctrl+Y)"
        onClick={s.redo}
        disabled={s.future.length === 0}
      />
      <Sep />
      <IconButton
        icon={ImagePlus}
        label="Infoga uppgift"
        title="Infoga uppgift (eller Ctrl+V, eller dra in en bild)"
        onClick={() => fileInput.current?.click()}
      />
      {!ARTEFACT && (
        <IconButton
          icon={Camera}
          label="Kamera"
          title="Fota uppgiften"
          onClick={() => ("mediaDevices" in navigator ? s.setCameraOpen(true) : fileInput.current?.click())}
        />
      )}
      <input ref={fileInput} type="file" accept="image/*" hidden onChange={onFile} data-testid="file-input" />
      {!ARTEFACT && <CameraDialog onFallback={() => fileInput.current?.click()} />}
      <Sep />
      <button
        className="ask"
        aria-label="Fråga handledaren"
        onClick={() => void s.askTutor()}
        disabled={s.tutor.kind === "thinking"}
        title={`Räck upp handen: handledaren tittar på sida ${s.activePage + 1}`}
      >
        <Hand size={18} strokeWidth={2} aria-hidden />
        {s.tutor.kind === "thinking" ? "Tänker…" : "Fråga"}
      </button>
      <IconButton
        icon={LassoAsk}
        label="Fråga om markering"
        title="Ring in det du vill fråga om, så tittar handledaren bara på det"
        active={s.tool === "lasso"}
        disabled={s.tutor.kind === "thinking"}
        onClick={() => s.setTool(s.tool === "lasso" ? s.prevTool : "lasso")}
      />
      <IconButton icon={EyeOff} label="Dämpa tips" active={s.hintsDimmed} onClick={s.toggleDimAll} />
      <span className="grow" />
      <SaveStatus />
      {!ARTEFACT && (
        <IconButton
          icon={Save}
          label="Spara"
          title={GOOGLE ? "Spara som fil, i Google Docs, som PDF eller skriv ut" : "Spara som fil, som PDF eller skriv ut"}
          onClick={() => s.setSaveOpen(true)}
        />
      )}
      {/* Saknas t.ex. i Claude-appen på iPad: visa då ingen knapp som inte gör något. */}
      {document.fullscreenEnabled !== false && (
        <IconButton
          icon={fullscreen ? Minimize : Maximize}
          label={fullscreen ? "Lämna helskärm" : "Helskärm"}
          title={fullscreen ? "Lämna helskärm" : "Helskärm (tangenten ovanför 5, eller F11)"}
          active={fullscreen}
          onClick={() => void toggleFullscreen()}
        />
      )}
      {!ARTEFACT && (
        <IconButton
          icon={RotateCw}
          label="Rotera"
          title="Rotera skärmen (Ctrl + Shift + ⟳)"
          onClick={() => void rotateScreen()}
        />
      )}
      <IconButton icon={Settings} label="Inställningar" onClick={() => s.setSettingsOpen(true)} />
    </header>
  );
}

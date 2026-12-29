import { Camera, Check, Image, Minimize } from "lucide-react";
import { toggleRulerOnActivePage } from "./rulerToggle";
import { ARTEFACT, confirmDialog, GOOGLE, promptDialog, SaveStatus } from "../platform";
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { readAsDataUrl } from "../images";
import { toggleFullscreen, useIsFullscreen } from "../fullscreen";
import { rotateScreen } from "../rotate";
import { CameraDialog } from "./CameraDialog";
import { colorLabel, PEN_COLORS, PEN_SIZES, sizeLabel } from "../penColors";
import { type IconType } from "./icons";
import { Popover } from "./Popover";
import { MORE, TOOLS, type ToolHelp } from "./toolHelp";
import { usePlayer } from "../explain/player";
import { useStore } from "../store";
import { zoomAt } from "../zoom";
import { penPosition } from "../penPosition";
import type { Tool } from "../types";

/**
 * Ikonknapp: aria-label ger namnet för skärmläsare och tester, data-tip visar
 * ett eget tips vid hovring (se Tooltip).
 */
/** Snabbmenyn så länge fingret hålls på knappen, där pennan är eller senast var. Ett kort tryck: menyn står kvar. */
function PieButton() {
  const open = useStore((s) => s.pie !== null);
  const ref = useRef<HTMLButtonElement>(null);
  // iPad: tummen här och pennan på menyn får inte bli en nypgest för
  // webbläsaren (då avbryts båda och menyn stängs).
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const block = (e: TouchEvent) => e.cancelable && e.preventDefault();
    el.addEventListener("touchstart", block, { passive: false });
    el.addEventListener("touchmove", block, { passive: false });
    return () => {
      el.removeEventListener("touchstart", block);
      el.removeEventListener("touchmove", block);
    };
  }, []);
  const onDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    const s = useStore.getState();
    if (s.pie) {
      s.closePie();
      return;
    }
    const id = e.pointerId;
    const at = performance.now();
    const p = penPosition();
    s.openPie(p.x, p.y, id);
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
      const st = useStore.getState();
      if (st.pie?.holdBy !== id) return;
      // Efter att menyn själv sett händelsen, så att den inte tar fingret för ett val.
      if (ev.type === "pointerup" && performance.now() - at < 300) setTimeout(() => useStore.getState().releasePieHold());
      else st.closePie();
    };
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
  };
  return (
    <button
      ref={ref}
      className={`icon pie-button${open ? " active" : ""}`}
      aria-label={TOOLS.pie.label}
      aria-pressed={open}
      data-tip={TOOLS.pie.tip}
      onPointerDown={onDown}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        const s = useStore.getState();
        if (s.pie) s.closePie();
        else {
          const p = penPosition();
          s.openPie(p.x, p.y);
        }
      }}
    >
      <TOOLS.pie.icon size={20} strokeWidth={1.8} aria-hidden />
    </button>
  );
}

function IconButton({
  t,
  icon,
  label,
  onClick,
  active,
  disabled,
}: {
  t: ToolHelp;
  icon?: IconType;
  label?: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
}) {
  const Icon = icon ?? t.icon;
  return (
    <button
      className={`icon${active ? " active" : ""}`}
      aria-label={label ?? t.label}
      aria-pressed={active}
      data-tip={t.tip}
      onClick={onClick}
      disabled={disabled}
    >
      <Icon size={20} strokeWidth={1.8} aria-hidden />
    </button>
  );
}

function ToolButton({ tool, t }: { tool: Tool; t: ToolHelp }) {
  const placing = usePlayer((p) => p.placing);
  // Infoga text är också ett verktyg: bara ett är valt i taget.
  const active = useStore((s) => s.tool === tool) && !placing;
  const setTool = useStore((s) => s.setTool);
  return <IconButton t={t} active={active} onClick={() => setTool(tool)} />;
}

/** Ett alternativ i en utfälld meny. */
function MenuItem({
  t,
  icon,
  label,
  onClick,
  checked,
  close,
}: {
  t?: ToolHelp;
  icon?: IconType;
  label?: string;
  onClick: () => void;
  checked?: boolean;
  close: () => void;
}) {
  const Icon = icon ?? t?.icon;
  return (
    <button
      role="menuitem"
      className="menu-item"
      onClick={() => {
        close();
        onClick();
      }}
    >
      {Icon && <Icon size={18} strokeWidth={1.8} aria-hidden />}
      <span>{label ?? t?.label}</span>
      {checked && <Check className="menu-check" size={16} strokeWidth={2.2} aria-hidden />}
    </button>
  );
}

/** Streck i pennans tjocklek, i pennans färg. Visas på knappen och i menyn. */
const SizeLine = ({ size, color }: { size: number; color: string }) => (
  <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden>
    <path d="M4 15 C8 6, 14 18, 18 8" fill="none" stroke={color} strokeWidth={size * 1.6} strokeLinecap="round" />
  </svg>
);

function ColorButton() {
  const penColor = useStore((s) => s.penColor);
  const setPenColor = useStore((s) => s.setPenColor);
  return (
    <Popover
      label={`${TOOLS.color.label}: ${colorLabel(penColor)}`}
      tip={TOOLS.color.tip}
      menuLabel="Färg"
      trigger={<span className="color-dot" style={{ background: penColor }} />}
    >
      {(close) =>
        PEN_COLORS.map((p) => (
          <button
            key={p.color}
            role="menuitemradio"
            aria-checked={p.color === penColor}
            className="menu-item"
            onClick={() => {
              setPenColor(p.color);
              close();
            }}
          >
            <span className="color-dot" style={{ background: p.color }} />
            <span>{p.label}</span>
            {p.color === penColor && <Check className="menu-check" size={16} strokeWidth={2.2} aria-hidden />}
          </button>
        ))
      }
    </Popover>
  );
}

function SizeButton() {
  const penColor = useStore((s) => s.penColor);
  const penSize = useStore((s) => s.penSize);
  const setPenSize = useStore((s) => s.setPenSize);
  return (
    <Popover
      label={`${TOOLS.size.label}: ${sizeLabel(penSize)}`}
      tip={TOOLS.size.tip}
      menuLabel="Tjocklek"
      trigger={<SizeLine size={penSize} color={penColor} />}
    >
      {(close) =>
        PEN_SIZES.map((p) => (
          <button
            key={p.size}
            role="menuitemradio"
            aria-checked={p.size === penSize}
            className="menu-item"
            onClick={() => {
              setPenSize(p.size);
              close();
            }}
          >
            <SizeLine size={p.size} color={penColor} />
            <span>{p.label}</span>
            {p.size === penSize && <Check className="menu-check" size={16} strokeWidth={2.2} aria-hidden />}
          </button>
        ))
      }
    </Popover>
  );
}

const Sep = (): ReactNode => <span className="sep" aria-hidden />;

export function Toolbar() {
  const s = useStore();
  const playing = usePlayer((p) => p.page !== null);
  const placing = usePlayer((p) => p.placing);
  const fileInput = useRef<HTMLInputElement>(null);
  const nbInput = useRef<HTMLInputElement>(null);
  const nb = s.notebook;
  const fullscreen = useIsFullscreen();
  const pickImage = () => fileInput.current?.click();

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

  const deleteNotebook = () => {
    const where = s.folder?.ok ? ` Det tas också bort ur mappen ${s.folder.name}.` : "";
    const msg = ARTEFACT
      ? `Radera blocket "${nb?.title}"? Det läggs i papperskorgen i Google Drive och kan hämtas tillbaka därifrån i 30 dagar.`
      : `Radera blocket "${nb?.title}"?${where} Det går inte att ångra.`;
    void confirmDialog(msg).then((ok) => ok && void s.deleteNotebook());
  };

  // Statusrutorna fäster precis under raden, hur hög den än är.
  const bar = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = bar.current;
    if (!el) return;
    const measure = () => document.documentElement.style.setProperty("--toolbar-height", `${el.offsetHeight}px`);
    measure();
    const seen = new ResizeObserver(measure);
    seen.observe(el);
    return () => seen.disconnect();
  }, []);

  return (
    <header ref={bar} className="toolbar no-print">
      <select
        aria-label={TOOLS.block.label}
        data-tip={TOOLS.block.tip}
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
      <Sep />
      <PieButton />
      <ToolButton tool="pen" t={TOOLS.pen} />
      <ColorButton />
      <SizeButton />
      <ToolButton tool="eraser" t={TOOLS.eraser} />
      <ToolButton tool="lassoSelect" t={TOOLS.lassoSelect} />
      <Sep />
      <IconButton t={TOOLS.undo} onClick={s.undo} disabled={s.history.length === 0} />
      <IconButton t={TOOLS.redo} onClick={s.redo} disabled={s.future.length === 0} />
      <Sep />
      <IconButton t={TOOLS.ruler} active={!!s.ruler} onClick={toggleRulerOnActivePage} />
      {ARTEFACT ? (
        <IconButton t={TOOLS.insert} onClick={pickImage} />
      ) : (
        <Popover
          label={TOOLS.insert.label}
          tip={TOOLS.insert.tip}
          menuLabel="Infoga uppgift"
          trigger={<TOOLS.insert.icon size={20} strokeWidth={1.8} aria-hidden />}
        >
          {(close) => (
            <>
              <MenuItem
                icon={Camera}
                label="Ta foto"
                close={close}
                onClick={() => ("mediaDevices" in navigator ? s.setCameraOpen(true) : pickImage())}
              />
              <MenuItem icon={Image} label="Välj bild" close={close} onClick={pickImage} />
            </>
          )}
        </Popover>
      )}
      <input ref={fileInput} type="file" accept="image/*" hidden onChange={onFile} data-testid="file-input" />
      {!ARTEFACT && <CameraDialog onFallback={pickImage} />}
      <Sep />
      <button
        className="ask"
        aria-label={TOOLS.ask.label}
        onClick={() => void s.askTutor()}
        disabled={s.tutor.kind === "thinking"}
        data-tip={TOOLS.ask.tip}
      >
        <TOOLS.ask.icon size={18} strokeWidth={2} aria-hidden />
        <span className="ask-text">{s.tutor.kind === "thinking" ? "Tänker…" : "Fråga"}</span>
      </button>
      <IconButton t={TOOLS.dim} active={s.hintsDimmed} onClick={s.toggleDimAll} />
      <span className="grow" />
      {ARTEFACT && (
        <span className="save-slot">
          <SaveStatus />
        </span>
      )}
      <button
        className={`zoom${s.zoom > 1 ? " active" : ""}`}
        aria-label={TOOLS.zoom.label}
        data-tip={TOOLS.zoom.tip}
        onClick={() => zoomAt(1)}
      >
        {Math.round(s.zoom * 100)} %
      </button>
      <IconButton
        t={TOOLS.play}
        disabled={!nb}
        active={playing}
        onClick={() => (playing ? s.closeExplain() : s.openExplain())}
      />
      <IconButton t={TOOLS.help} onClick={() => s.setHelpOpen(true)} />
      <Popover
        label={TOOLS.more.label}
        tip={TOOLS.more.tip}
        menuLabel="Mer"
        align="end"
        // Bläddra och Markera ligger under Mer: syns ändå på knappen när de är valda.
        className={`icon${!placing && (s.tool === "pan" || s.tool === "select") ? " active" : ""}`}
        trigger={<TOOLS.more.icon size={20} strokeWidth={1.8} aria-hidden />}
      >
        {(close) => (
          <>
            <MenuItem t={MORE.newNotebook} close={close} onClick={s.createNotebook} />
            <MenuItem
              t={MORE.rename}
              close={close}
              onClick={() => void promptDialog("Nytt namn på blocket:", nb?.title).then((t) => t && s.renameNotebook(t))}
            />
            <MenuItem t={MORE.delete} close={close} onClick={deleteNotebook} />
            <hr />
            <MenuItem t={MORE.explain} close={close} onClick={s.editExplain} />
            <hr />
            {!ARTEFACT && <MenuItem t={MORE.save} close={close} onClick={() => s.setSaveOpen(true)} />}
            {!ARTEFACT && <MenuItem t={MORE.open} close={close} onClick={() => nbInput.current?.click()} />}
            {!ARTEFACT && GOOGLE && s.settings.googleClientId && (
              <MenuItem t={MORE.drive} close={close} onClick={() => s.setDriveOpen(true)} />
            )}
            {!ARTEFACT && <hr />}
            <MenuItem t={MORE.pan} close={close} checked={s.tool === "pan"} onClick={() => s.setTool("pan")} />
            <MenuItem t={MORE.select} close={close} checked={s.tool === "select"} onClick={() => s.setTool("select")} />
            <hr />
            {/* Saknas t.ex. i Claude-appen på iPad: visa då inget val som inte gör något. */}
            {document.fullscreenEnabled !== false && (
              <MenuItem
                t={MORE.fullscreen}
                icon={fullscreen ? Minimize : undefined}
                label={fullscreen ? "Lämna helskärm" : undefined}
                close={close}
                onClick={() => void toggleFullscreen()}
              />
            )}
            {!ARTEFACT && <MenuItem t={MORE.rotate} close={close} onClick={() => void rotateScreen()} />}
            <MenuItem t={MORE.settings} close={close} onClick={() => s.setSettingsOpen(true)} />
          </>
        )}
      </Popover>
      <input
        ref={nbInput}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={onNotebookFile}
        data-testid="notebook-input"
      />
    </header>
  );
}

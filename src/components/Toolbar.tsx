import { Camera, Check, Image, Minimize } from "lucide-react";
import { toggleRulerOnActivePage } from "./rulerToggle";
import { ARTEFACT, confirmDialog, GOOGLE, SaveStatus, useSaveError } from "../platform";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { readAsDataUrl } from "../images";
import { toggleFullscreen, useIsFullscreen } from "../fullscreen";
import { rotateScreen } from "../rotate";
import { CameraDialog } from "./CameraDialog";
import { entryOf } from "../subjects";
import { BlockOptions } from "./BlockOptions";
import { colorLabel } from "../penColors";
import { parseSlots, touchSlot, type SlotName } from "../toolbarSlots";
import { type IconType } from "./icons";
import { PenPanel } from "./PenPanel";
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
  disabled,
  close,
}: {
  t?: ToolHelp;
  icon?: IconType;
  label?: string;
  onClick: () => void;
  checked?: boolean;
  disabled?: boolean;
  close: () => void;
}) {
  const Icon = icon ?? t?.icon;
  return (
    <button
      role="menuitem"
      className="menu-item"
      disabled={disabled}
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

/** Ett tryck tar pennan. Ett tryck på den redan valda öppnar färg och tjocklek. */
function PenButton({ index }: { index: number }) {
  const pen = useStore((s) => s.pens.pens[index]);
  const placing = usePlayer((p) => p.placing);
  const active = useStore((s) => s.tool === "pen" && s.penIndex === index) && !placing;
  const setPen = useStore((s) => s.setPen);
  return (
    <Popover
      label={`${TOOLS.pen.label} ${index + 1}: ${colorLabel(pen.color)}`}
      tip={TOOLS.pen.tip}
      menuLabel="Färg och tjocklek"
      className={`icon pen-button${active ? " active" : ""}`}
      dialog
      pressed={active}
      onTrigger={() => {
        if (active) return true;
        setPen(index);
        return false;
      }}
      trigger={
        <>
          <TOOLS.pen.icon size={16} strokeWidth={1.8} aria-hidden />
          <i style={{ background: pen.color, height: Math.max(3, pen.size * 1.6) }} />
        </>
      }
    >
      {() => <PenPanel index={index} />}
    </Popover>
  );
}

function PaletteButton() {
  const index = useStore((s) => s.penIndex);
  return (
    <Popover
      label={TOOLS.palette.label}
      tip={TOOLS.palette.tip}
      menuLabel="Färg och tjocklek"
      dialog
      trigger={<TOOLS.palette.icon size={20} strokeWidth={1.8} aria-hidden />}
    >
      {() => <PenPanel index={index} />}
    </Popover>
  );
}

const SLOTS_KEY = "themat.toolbar";

function loadSlots() {
  try {
    return parseSlots(localStorage.getItem(SLOTS_KEY));
  } catch {
    return parseSlots(null);
  }
}

const Sep = (): ReactNode => <span className="sep" aria-hidden />;

/** Plats i raden för en knapp som kan flytta in under Mer. */
const Slot = ({ name, onUse, children }: { name: string; onUse?: () => void; children: ReactNode }) => (
  <span className="slot" data-over={name} onClickCapture={onUse}>
    {children}
  </span>
);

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

  const bar = useRef<HTMLElement>(null);
  const [slots, setSlots] = useState(loadSlots);
  const [over, setOver] = useState<SlotName[]>([]);
  const touch = (name: SlotName) => {
    const next = touchSlot(slots, name, over, 1 + Math.max(0, ...Object.values(slots.used)));
    setSlots(next);
    try {
      localStorage.setItem(SLOTS_KEY, JSON.stringify(next));
    } catch {
      /* utan localStorage gäller ordningen tills sidan laddas om */
    }
  };
  const saveError = useSaveError();
  // Flytta knappar till Mer, bakifrån, tills raden får plats. Sist får paletten ge plats:
  // den nås också med ett tryck på den valda pennan. Mäts om när raden ändrar storlek.
  const thinking = s.tutor.kind === "thinking";
  const order = slots.order.join();
  useLayoutEffect(() => {
    const el = bar.current;
    if (!el) return;
    const fit = () => {
      const all = [...el.querySelectorAll<HTMLElement>("[data-over]")];
      const slash = el.querySelector<HTMLElement>(".slash")!;
      all.forEach((slot) => (slot.hidden = false));
      slash.hidden = false;
      const movable = all.filter((slot) => slot.dataset.over !== "palette");
      const out: SlotName[] = [];
      for (let i = movable.length - 1; i >= 0 && el.scrollWidth > el.clientWidth; i--) {
        movable[i].hidden = true;
        out.unshift(movable[i].dataset.over as SlotName);
        if (i === 0) slash.hidden = true;
      }
      if (el.scrollWidth > el.clientWidth) all.find((slot) => slot.dataset.over === "palette")!.hidden = true;
      setOver((old) => (old.join() === out.join() ? old : out));
    };
    fit();
    const seen = new ResizeObserver(fit);
    seen.observe(el);
    return () => seen.disconnect();
  }, [thinking, order]);

  // Statusrutorna fäster precis under raden, hur hög den än är.
  useLayoutEffect(() => {
    const el = bar.current;
    if (!el) return;
    const measure = () => document.documentElement.style.setProperty("--toolbar-height", `${el.offsetHeight}px`);
    measure();
    const seen = new ResizeObserver(measure);
    seen.observe(el);
    return () => seen.disconnect();
  }, []);

  const togglePlayer = () => (playing ? s.closeExplain() : s.openExplain());

  /** En knapp som flyttat in under Mer. */
  const moved = (name: SlotName, close: () => void): ReactNode[] => {
    const item = (label: string, icon: ReactNode, run: () => void, more: { active?: boolean; disabled?: boolean } = {}) => (
      <button
        key={label}
        role="menuitem"
        className={`icon${more.active ? " active" : ""}`}
        aria-label={label}
        data-tip={label}
        disabled={more.disabled}
        onClick={() => {
          close();
          touch(name);
          run();
        }}
      >
        {icon}
      </button>
    );
    const icon = (Icon: IconType) => <Icon size={20} strokeWidth={1.8} aria-hidden />;
    const tool = (t: ToolHelp, run: () => void, more?: Parameters<typeof item>[3]) => item(t.label, icon(t.icon), run, more);
    switch (name) {
      case "ruler":
        return [tool(TOOLS.ruler, toggleRulerOnActivePage, { active: !!s.ruler })];
      case "insert":
        return ARTEFACT
          ? [tool(TOOLS.insert, pickImage)]
          : [
              item("Ta foto", icon(Camera), () => ("mediaDevices" in navigator ? s.setCameraOpen(true) : pickImage())),
              item("Välj bild", icon(Image), pickImage),
            ];
      case "ask":
        return [tool(TOOLS.ask, () => void s.askTutor(), { disabled: thinking })];
      case "dim":
        return [tool(TOOLS.dim, s.toggleDimAll, { active: s.hintsDimmed })];
      case "zoom":
        return [item(TOOLS.zoom.label, <small>{Math.round(s.zoom * 100)} %</small>, () => zoomAt(1), { active: s.zoom > 1 })];
      case "play":
        return [tool(TOOLS.play, togglePlayer, { active: playing, disabled: !nb })];
      case "pie":
        return [
          tool(TOOLS.pie, () => {
            const p = penPosition();
            s.openPie(p.x, p.y);
          }),
        ];
      // Bläddra och Markera finns redan som egna val i Mer.
      case "pan":
      case "select":
        return [];
      case "help":
        return [tool(TOOLS.help, () => s.setHelpOpen(true))];
    }
  };

  /** Knappen i raden. */
  const inBar = (name: SlotName): ReactNode => {
    switch (name) {
      case "ruler":
        return <IconButton t={TOOLS.ruler} active={!!s.ruler} onClick={toggleRulerOnActivePage} />;
      case "insert":
        return ARTEFACT ? (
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
        );
      case "pie":
        return <PieButton />;
      case "ask":
        return (
          <button className="ask" aria-label={TOOLS.ask.label} onClick={() => void s.askTutor()} disabled={thinking} data-tip={TOOLS.ask.tip}>
            <TOOLS.ask.icon size={18} strokeWidth={2} aria-hidden />
            <span className="ask-text">{thinking ? "Tänker…" : "Fråga"}</span>
          </button>
        );
      case "dim":
        return <IconButton t={TOOLS.dim} active={s.hintsDimmed} onClick={s.toggleDimAll} />;
      case "zoom":
        return (
          <button className={`zoom${s.zoom > 1 ? " active" : ""}`} aria-label={TOOLS.zoom.label} data-tip={TOOLS.zoom.tip} onClick={() => zoomAt(1)}>
            {Math.round(s.zoom * 100)} %
          </button>
        );
      case "play":
        return <IconButton t={TOOLS.play} disabled={!nb} active={playing} onClick={togglePlayer} />;
      case "help":
        return <IconButton t={TOOLS.help} onClick={() => s.setHelpOpen(true)} />;
      case "pan":
        return <ToolButton tool="pan" t={MORE.pan} />;
      case "select":
        return <ToolButton tool="select" t={MORE.select} />;
    }
  };

  return (
    <header ref={bar} className="toolbar no-print">
      <select
        aria-label={TOOLS.block.label}
        data-tip={TOOLS.block.tip}
        value={nb?.id ?? ""}
        onChange={(e) => void s.openNotebook(e.target.value)}
      >
        <BlockOptions index={s.index.map((e) => (e.id === nb?.id ? { ...entryOf(nb), updatedAt: e.updatedAt } : e))} />
      </select>
      <Sep />
      <PenButton index={0} />
      <PenButton index={1} />
      <PenButton index={2} />
      <Slot name="palette">
        <PaletteButton />
      </Slot>
      <ToolButton tool="eraser" t={TOOLS.eraser} />
      <ToolButton tool="lassoSelect" t={TOOLS.lassoSelect} />
      <IconButton t={TOOLS.undo} onClick={s.undo} disabled={s.history.length === 0} />
      <IconButton t={TOOLS.redo} onClick={s.redo} disabled={s.future.length === 0} />
      <span className="slash" aria-hidden />
      {slots.order.map((name) => (
        <Slot key={name} name={name} onUse={() => touch(name)}>
          {inBar(name)}
        </Slot>
      ))}
      <input ref={fileInput} type="file" accept="image/*" hidden onChange={onFile} data-testid="file-input" />
      {!ARTEFACT && <CameraDialog onFallback={pickImage} />}
      <span className="grow" />
      {/* Sparstatusen syns under Mer. Här finns den för skärmläsare. */}
      {ARTEFACT && (
        <span className="sr-only">
          <SaveStatus testId="save-status" />
        </span>
      )}
      <Popover
        label={TOOLS.more.label}
        tip={saveError ? "Inte sparat" : TOOLS.more.tip}
        menuLabel="Mer"
        align="end"
        // Bläddra och Markera ligger under Mer: syns ändå på knappen när de är valda.
        className={`icon more${!placing && (s.tool === "pan" || s.tool === "select") && over.includes(s.tool) ? " active" : ""}`}
        trigger={
          <>
            <TOOLS.more.icon size={20} strokeWidth={1.8} aria-hidden />
            {saveError && <span className="alert-dot" aria-hidden />}
          </>
        }
      >
        {(close) => (
          <>
            {ARTEFACT && (
              <div className="menu-save">
                <SaveStatus />
              </div>
            )}
            {over.some((n) => n !== "pan" && n !== "select") && (
              <>
                <div className="menu-overflow" role="group" aria-label="Får inte plats i raden">
                  {over.flatMap((name) => moved(name, close))}
                </div>
                <hr />
              </>
            )}
            <MenuItem t={MORE.newNotebook} close={close} onClick={() => s.setSubjectOpen("new")} />
            <MenuItem t={MORE.label} close={close} onClick={() => s.setSubjectOpen("edit")} />
            <MenuItem t={MORE.delete} close={close} onClick={deleteNotebook} />
            <hr />
            <MenuItem t={MORE.paste} close={close} disabled={!s.clipboard} onClick={s.paste} />
            <MenuItem t={MORE.explain} close={close} onClick={s.editExplain} />
            <hr />
            {!ARTEFACT && <MenuItem t={MORE.save} close={close} onClick={() => s.setSaveOpen(true)} />}
            {!ARTEFACT && <MenuItem t={MORE.open} close={close} onClick={() => nbInput.current?.click()} />}
            {!ARTEFACT && GOOGLE && s.settings.googleClientId && (
              <MenuItem t={MORE.drive} close={close} onClick={() => s.setDriveOpen(true)} />
            )}
            {!ARTEFACT && <hr />}
            <MenuItem t={MORE.pan} close={close} checked={s.tool === "pan"} onClick={() => { touch("pan"); s.setTool("pan"); }} />
            <MenuItem t={MORE.select} close={close} checked={s.tool === "select"} onClick={() => { touch("select"); s.setTool("select"); }} />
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

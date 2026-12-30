import { useEffect, useRef } from "react";
import { CropDialog } from "./components/CropDialog";
import { DriveOpenDialog } from "./components/DriveOpenDialog";
import { CLOUD, GOOGLE } from "./platform";
import { SaveDialog } from "./components/SaveDialog";
import { SubjectDialog } from "./components/SubjectDialog";
import { PageView } from "./components/PageView";
import { PieMenu } from "./components/PieMenu";
import { SettingsDialog } from "./components/SettingsDialog";
import { Toolbar } from "./components/Toolbar";
import { imageFromDataTransfer, readAsDataUrl } from "./images";
import { isNotebookFile } from "./localFile";
import { onNewSound } from "./explain/newSound";
import { preloadSound } from "./explain/saved";
import { isShowing, usePlayer } from "./explain/player";
import { useStore } from "./store";
import { useWheelZoom } from "./zoom";
import { SelectionBar } from "./components/SelectionBar";
import { HelpDialog } from "./components/HelpDialog";
import { Tooltip } from "./components/Tooltip";
import { ExplainPlayer } from "./components/ExplainPlayer";

/** En dialog ligger framför sidan: då ska tangenterna inte ändra det som är bakom. */
const dialogOpen = () => document.querySelector(".modal-backdrop") !== null;

function NoticeBanner() {
  const notice = useStore((s) => s.notice);
  const setNotice = useStore((s) => s.setNotice);
  if (!notice) return null;
  return (
    <div
      className={`status ${notice.kind === "error" ? "error" : notice.kind === "busy" ? "thinking" : "info"} no-print`}
      role={notice.kind === "error" ? "alert" : "status"}
    >
      <span>
        {notice.message}
        {notice.link && (
          <>
            {" "}
            <a href={notice.link.href} target="_blank" rel="noreferrer">
              {notice.link.label}
            </a>
          </>
        )}
        {notice.action && (
          <>
            {" "}
            <button
              className="link-button"
              onClick={() => {
                notice.action!.run();
              }}
            >
              {notice.action.label}
            </button>
          </>
        )}
      </span>
      {notice.kind !== "busy" && (
        <button onClick={() => setNotice(null)} aria-label="Stäng">
          ×
        </button>
      )}
    </div>
  );
}

function StatusBanner() {
  const tutor = useStore((s) => s.tutor);
  const clear = useStore((s) => s.clearTutorStatus);
  const lassoAsk = useStore((s) => !!s.lasso);
  if (tutor.kind === "idle") return null;
  if (tutor.kind === "thinking") {
    return (
      <div className="status thinking no-print" role="status">
        {tutor.doing === "write"
          ? "Skriver på sidan. Det kan ta en stund…"
          : tutor.doing === "describe"
          ? "Skriver en beskrivning av det markerade…"
          : lassoAsk
          ? "Handledaren tittar på det du ringat in…"
          : "Handledaren tittar på din sida…"}
      </div>
    );
  }
  return (
    <div className="status error no-print" role="alert">
      {tutor.message}
      <button onClick={clear} aria-label="Stäng">
        ×
      </button>
    </div>
  );
}

export default function App() {
  const ready = useStore((s) => s.ready);
  const noticeText = useStore((s) => s.notice?.message);
  const pages = useStore((s) => s.notebook?.pages);
  const activePage = useStore((s) => s.activePage);
  const addPage = useStore((s) => s.addPage);
  /** Sidan som tar emot det som dras, om det är en annan än den det kom från. */
  const receiving = useStore((s) => (s.carry && s.carry.to !== s.carry.pageIndex ? s.carry.to : null));
  const mainRef = useRef<HTMLElement>(null);
  const zoom = useStore((s) => s.zoom);
  const playing = usePlayer((s) => s.page !== null);
  const panel = usePlayer((s) => s.page !== null && s.panel);
  useWheelZoom(mainRef, ready && !!pages);

  // Sparat ljud hämtas när blocket öppnas, så att det finns när man trycker på Spela.
  const sounds = pages?.flatMap((p) => p.explain?.audio ?? []).join(" ");
  useEffect(() => sounds?.split(" ").filter(Boolean).forEach((id) => void preloadSound(id)), [sounds]);
  useEffect(() => {
    void useStore.getState().init();
  }, []);
  // En vuxen har skapat ljud i en annan flik, eller på sidan man gick tillbaka från.
  useEffect(() => {
    const stop = onNewSound((m) => useStore.getState().useNewSound(m));
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) void useStore.getState().readNewSounds();
    };
    window.addEventListener("pageshow", onShow);
    return () => {
      stop();
      window.removeEventListener("pageshow", onShow);
    };
  }, []);

  // Ctrl+V med en bild, Ctrl+Z för ångra.
  useEffect(() => {
    const onPaste = async (e: ClipboardEvent) => {
      const file = imageFromDataTransfer(e.clipboardData);
      const s = useStore.getState();
      if (!file) {
        // Ingen bild utifrån: då gäller det som kopierats i appen.
        if ((e.target as Element).closest?.("input, textarea, select, [role=dialog]") || dialogOpen() || !s.clipboard) return;
        e.preventDefault();
        if (!isShowing(usePlayer.getState())) s.paste();
        return;
      }
      e.preventDefault();
      s.setPendingImage({
        src: await readAsDataUrl(file),
        pageIndex: s.activePage,
      });
    };
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest("input, textarea, select")) return;
      const s = useStore.getState();
      const k = e.key.toLowerCase();
      if (
        (e.ctrlKey || e.metaKey) &&
        ((k === "z" && e.shiftKey) || k === "y")
      ) {
        e.preventDefault();
        s.redo();
      } else if ((e.ctrlKey || e.metaKey) && k === "z") {
        e.preventDefault();
        s.undo();
      }
      if ((e.ctrlKey || e.metaKey) && k === "a") {
        e.preventDefault();
        s.selectAll();
      }
      if ((e.ctrlKey || e.metaKey) && k === "d" && s.selection && !dialogOpen()) {
        // Annars sparar webbläsaren ett bokmärke.
        e.preventDefault();
        if (!isShowing(usePlayer.getState())) s.duplicateSelection();
      }
      if ((e.ctrlKey || e.metaKey) && (k === "c" || k === "x") && s.selection && !dialogOpen() && !window.getSelection()?.toString()) {
        e.preventDefault();
        if (!isShowing(usePlayer.getState())) (k === "c" ? s.copySelection : s.cutSelection)();
      }
      if (e.key === "Escape" && s.pasteAt) useStore.setState({ pasteAt: null });
      if (e.key === "Escape" && s.carry) s.cancelCarry();
      else if (e.key === "Escape" && s.tool === "lassoSelect") s.doneWithLasso();
      else if (e.key === "Escape") s.clearSelection();
      if ((e.key === "Delete" || e.key === "Backspace") && s.selection && !dialogOpen()) {
        e.preventDefault();
        s.deleteSelection();
      }
    };
    window.addEventListener("paste", onPaste);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("paste", onPaste);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  // Aktiv sida = den som syns mest. Det är den handledaren tittar på.
  useEffect(() => {
    const root = mainRef.current;
    if (!root || !pages) return;
    const ratios = new Map<number, number>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const en of entries)
          ratios.set(
            Number((en.target as HTMLElement).dataset.pageIndex),
            en.intersectionRatio,
          );
        let best = 0;
        let bestRatio = -1;
        ratios.forEach((r, i) => {
          if (r > bestRatio) {
            best = i;
            bestRatio = r;
          }
        });
        useStore.getState().setActivePage(best);
      },
      { threshold: [0, 0.25, 0.5, 0.75, 1] },
    );
    root
      .querySelectorAll<SVGSVGElement>("svg.page")
      .forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [pages?.length, pages]);

  const onDrop = async (e: React.DragEvent) => {
    const nbFile = Array.from(e.dataTransfer.files).find(isNotebookFile);
    if (nbFile) {
      e.preventDefault();
      await useStore.getState().importNotebook(await nbFile.text(), "filen");
      return;
    }
    const file = imageFromDataTransfer(e.dataTransfer);
    if (!file) return;
    e.preventDefault();
    const target = (e.target as Element).closest<SVGSVGElement>("svg.page");
    const pageIndex = target
      ? Number(target.dataset.pageIndex)
      : useStore.getState().activePage;
    useStore
      .getState()
      .setPendingImage({ src: await readAsDataUrl(file), pageIndex });
  };

  if (!ready || !pages) return <div className="loading">{(CLOUD && noticeText) || "Laddar…"}</div>;

  return (
    <>
      <Toolbar />
      <StatusBanner />
      <NoticeBanner />
      <main
        ref={mainRef}
        className={`pages${playing ? " with-player" : ""}${panel ? " with-panel" : ""}`}
        style={{ "--zoom": zoom } as React.CSSProperties}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => void onDrop(e)}
      >
        {pages.map((p, i) => (
          <div
            key={p.id}
            className={`page-slot${i === activePage ? " active" : ""}${i === receiving ? " receiving" : ""}`}
          >
            <PageView index={i} elements={p.elements} />
          </div>
        ))}
        <button className={`add-page no-print${receiving === pages.length ? " receiving" : ""}`} onClick={addPage}>
          + Ny sida
        </button>
      </main>
      <CropDialog />
      <SettingsDialog />
      <PieMenu />
      <SelectionBar />
      <HelpDialog />
      <ExplainPlayer />
      <Tooltip />
      <SaveDialog />
      <SubjectDialog />
      {GOOGLE && <DriveOpenDialog />}
    </>
  );
}

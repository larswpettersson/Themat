import { Copy, CopyPlus, Scissors } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { placeBar, selectionBounds } from "../selection";
import { canSpeak, listen, type Listening } from "../speech";
import { unionBox } from "../geometry";
import { handleBounds } from "../shapes";
import { isShowing, usePlayer } from "../explain/player";
import { ARTEFACT } from "../platform";
import { useStore } from "../store";
import { PAGE_H, PAGE_W } from "../types";
import { viewRect, zoomToBox } from "../zoom";
import { Popover } from "./Popover";
import { SELECTION, type ToolHelp } from "./toolHelp";

const PAD = 6; // markeringsrutan ritas 6 sidpixlar utanför det markerade

function BarButton({ t, onClick, disabled, active }: { t: ToolHelp; onClick: () => void; disabled?: boolean; active?: boolean }) {
  return (
    <button
      className={`icon${active ? " active" : ""}`}
      aria-label={t.label}
      data-tip={t.tip}
      disabled={disabled}
      onClick={onClick}
    >
      <t.icon size={20} strokeWidth={1.8} aria-hidden />
    </button>
  );
}

/**
 * Raden under det man ringat in med lassot: fråga (?), skriv eller säg en
 * fråga, zooma och radera. Den ligger alltid inne på skärmen.
 */
export function SelectionBar() {
  const seq = useStore((s) => s.selection?.seq);
  const point = useStore((s) => !!s.selection?.point);
  // Ny inringning: ny rad, med tom fråga.
  return seq === undefined ? null : ARTEFACT && point ? <InsertText key={seq} /> : <Bar key={seq} />;
}

/** Placerar raden vid det markerade och flyttar med den när sidan scrollas eller zoomas. */
function usePlaced() {
  const selection = useStore((s) => s.selection);
  const elements = useStore((s) => (s.selection ? s.notebook?.pages[s.selection.pageIndex]?.elements : undefined));
  // Zoomen flyttar markeringen på skärmen: rita om raden då.
  useStore((s) => s.zoom);
  // Ordningen tar plats på skärmen när den öppnas.
  usePlayer((p) => p.panel);
  const ref = useRef<HTMLDivElement>(null);
  const [, setTick] = useState(0);
  const ink = selection && elements ? selectionBounds(elements, selection) : null;
  // Raden ska inte täcka handtagen på en rättad figur.
  const only = selection?.ids.length === 1 ? elements?.find((e) => e.id === selection.ids[0]) : undefined;
  const box = ink && only?.type === "stroke" && only.shape ? unionBox(ink, handleBounds(only.shape)) : ink;

  // Följ med när sidan scrollas eller fönstret ändrar storlek.
  useEffect(() => {
    if (!selection) return;
    const bump = () => setTick((t) => t + 1);
    window.addEventListener("scroll", bump, true);
    window.addEventListener("resize", bump);
    return () => {
      window.removeEventListener("scroll", bump, true);
      window.removeEventListener("resize", bump);
    };
  }, [selection]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !selection || !box) return;
    const svg = document.querySelector(`svg.page[data-page-index="${selection.pageIndex}"]`);
    if (!svg) return;
    const r = svg.getBoundingClientRect();
    const sx = r.width / PAGE_W;
    const sy = r.height / PAGE_H;
    const screenBox = {
      left: r.left + (box.x - PAD) * sx,
      right: r.left + (box.x + box.w + PAD) * sx,
      top: r.top + (box.y - PAD) * sy,
      bottom: r.top + (box.y + box.h + PAD) * sy,
    };
    const { left, top } = placeBar(screenBox, { w: el.offsetWidth, h: el.offsetHeight }, viewRect());
    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(top)}px`;
  });

  return { selection, elements, box, ref };
}

/** Text i sidans handstil, på platsen man tryckte på. Finns bara i artefakten, när explanogrammet är pausat. */
function InsertText() {
  const { selection, ref } = usePlaced();
  const thinking = useStore((s) => s.tutor.kind === "thinking");
  const [text, setText] = useState("");
  if (!selection?.point) return null;
  const { pageIndex, areas, ids, point } = selection;
  const s = useStore.getState();
  const send = () => {
    if (text.trim() && !thinking) void s.writeOnPage({ pageIndex, areas, ids, point }, text);
  };
  return (
    <div ref={ref} className="selbar no-print" role="dialog" aria-label="Infoga text" onPointerDown={(e) => e.stopPropagation()}>
      <form
        className="selbar-ask"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <textarea
          aria-label="Vad ska stå här?"
          placeholder="Vad ska stå här? T.ex. x = 4, eller: lös ekvationen"
          rows={2}
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
            if (e.key === "Escape") s.clearSelection();
          }}
        />
        <div className="selbar-actions">
          <button type="button" onClick={() => s.clearSelection()}>
            Avbryt
          </button>
          <button type="submit" className="primary" disabled={thinking || !text.trim()}>
            Infoga
          </button>
        </div>
      </form>
    </div>
  );
}

function Bar() {
  const { selection, elements, box, ref } = usePlaced();
  const thinking = useStore((s) => s.tutor.kind === "thinking");
  const [asking, setAsking] = useState(false);
  const [question, setQuestion] = useState("");
  const [speechError, setSpeechError] = useState<string | null>(null);
  const listening = useRef<Listening | null>(null);
  const [isListening, setIsListening] = useState(false);

  useEffect(() => () => listening.current?.stop(), []);
  // Hjälpen har en egen röst, som mikrofonen inte ska höra.
  const helpOpen = useStore((s) => s.helpOpen);
  useEffect(() => {
    if (helpOpen) listening.current?.stop();
  }, [helpOpen]);

  // Under uppspelningen visas sidan som den växer fram, utan markering.
  const showing = usePlayer(isShowing);
  // Medan det valda dras ska raden inte ligga över platsen man är på väg till.
  const carrying = useStore((st) => st.carry !== null);
  if (!selection || !box || showing || carrying) return null;
  const s = useStore.getState;
  const lasso = { pageIndex: selection.pageIndex, areas: selection.areas, ids: selection.ids };
  // Bara skrift går att beskriva i uppspelningen.
  const written = elements?.some((e) => e.type === "stroke" && selection.ids.includes(e.id)) ?? false;

  // Handledarens tips kopieras inte.
  const copyable = elements?.some((e) => e.type !== "hint" && selection.ids.includes(e.id)) ?? false;

  const send = () => {
    listening.current?.stop();
    void s().askTutor(lasso, question.trim() || undefined);
  };
  /** Egen text sparas ord för ord. Är rutan tom föreslår handledaren en text. */
  const explain = () => {
    listening.current?.stop();
    if (question.trim()) s().addDescription(lasso, question);
    else void s().describeSelection(lasso);
  };
  const zoomTo = (z?: number) => {
    const { pageIndex } = selection;
    s().doneWithLasso();
    zoomToBox(pageIndex, box, z);
  };
  const speak = () => {
    setAsking(true);
    setSpeechError(null);
    if (isListening) {
      listening.current?.stop();
      return;
    }
    const before = question ? question.trim() + " " : "";
    const l = listen(
      (text) => setQuestion(before + text),
      (err) => {
        listening.current = null;
        setIsListening(false);
        if (err) setSpeechError(err);
      },
    );
    if (!l) {
      setSpeechError("Röstinmatning finns inte här. Skriv frågan i stället.");
      return;
    }
    listening.current = l;
    setIsListening(true);
  };

  return (
    <div
      ref={ref}
      className="selbar no-print"
      role="toolbar"
      aria-label="Det inringade"
      data-testid="selection-bar"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="selbar-row">
        <BarButton t={SELECTION.ask} disabled={thinking} onClick={() => void s().askTutor(lasso)} />
        <BarButton t={SELECTION.write} active={asking} onClick={() => setAsking((a) => !a)} />
        {canSpeak() && <BarButton t={SELECTION.speak} active={isListening} disabled={thinking} onClick={speak} />}
        <Popover label={SELECTION.zoom.label} tip={SELECTION.zoom.tip} trigger={<SELECTION.zoom.icon size={20} strokeWidth={1.8} aria-hidden />} menuLabel="Zooma" inline>
          {(close) => (
            <>
              {[
                { label: "Anpassa till området", z: undefined },
                { label: "150 %", z: 1.5 },
                { label: "200 %", z: 2 },
                { label: "300 %", z: 3 },
              ].map((o) => (
                <button
                  key={o.label}
                  role="menuitem"
                  className="menu-item"
                  onClick={() => {
                    close();
                    zoomTo(o.z);
                  }}
                >
                  {o.label}
                </button>
              ))}
            </>
          )}
        </Popover>
        <BarButton t={SELECTION.all} onClick={() => s().selectAll()} />
        <span className="sep" />
        {copyable && (
          <Popover label={SELECTION.copy.label} tip={SELECTION.copy.tip} trigger={<SELECTION.copy.icon size={20} strokeWidth={1.8} aria-hidden />} menuLabel="Klipp ut och kopiera" inline>
            {(close) =>
              [
                { label: "Klipp ut", icon: Scissors, key: "Ctrl+X", run: () => s().cutSelection() },
                { label: "Kopiera", icon: Copy, key: "Ctrl+C", run: () => s().copySelection() },
                { label: "Duplicera", icon: CopyPlus, key: "Ctrl+D", run: () => s().duplicateSelection() },
              ].map((o) => (
                <button
                  key={o.label}
                  role="menuitem"
                  className="menu-item"
                  onClick={() => {
                    close();
                    o.run();
                  }}
                >
                  <o.icon size={18} strokeWidth={1.8} aria-hidden />
                  <span>{o.label}</span>
                  <kbd className="menu-key" aria-hidden>
                    {o.key}
                  </kbd>
                </button>
              ))
            }
          </Popover>
        )}
        <BarButton
          t={SELECTION.delete}
          disabled={selection.ids.length === 0}
          // Lassot är kvar, så att man kan radera flera saker i rad.
          onClick={() => s().deleteSelection()}
        />
      </div>
      {asking && (
        <form
          className="selbar-ask"
          onSubmit={(e) => {
            e.preventDefault();
            if (question.trim() && !thinking) send();
          }}
        >
          <textarea
            aria-label="Din fråga eller beskrivning"
            placeholder="Skriv en fråga eller en beskrivning"
            rows={2}
            autoFocus
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                if (question.trim() && !thinking) send();
              }
              if (e.key === "Escape") {
                e.stopPropagation();
                setAsking(false);
              }
            }}
          />
          {speechError && (
            <p className="selbar-error" role="alert">
              {speechError}
            </p>
          )}
          <div className="selbar-actions">
            <button type="button" onClick={() => setAsking(false)}>
              Avbryt
            </button>
            <button type="button" className="selbar-write" disabled={(thinking && !question.trim()) || !written} data-tip={SELECTION.explain.tip} onClick={explain}>
              <SELECTION.explain.icon size={18} strokeWidth={1.8} aria-hidden /> {SELECTION.explain.label}
            </button>
            <button type="submit" className="primary" disabled={thinking || !question.trim()}>
              Fråga
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

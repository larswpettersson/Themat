import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { placeBar, selectionBounds } from "../selection";
import { canSpeak, listen, type Listening } from "../speech";
import { useStore } from "../store";
import { PAGE_H, PAGE_W } from "../types";
import { zoomToBox } from "../zoom";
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
  // Ny inringning: ny rad, med tom fråga.
  return seq === undefined ? null : <Bar key={seq} />;
}

function Bar() {
  const selection = useStore((s) => s.selection);
  const elements = useStore((s) => (s.selection ? s.notebook?.pages[s.selection.pageIndex]?.elements : undefined));
  // Zoomen flyttar markeringen på skärmen: rita om raden då.
  useStore((s) => s.zoom);
  const thinking = useStore((s) => s.tutor.kind === "thinking");
  const ref = useRef<HTMLDivElement>(null);
  const [asking, setAsking] = useState(false);
  const [question, setQuestion] = useState("");
  const [speechError, setSpeechError] = useState<string | null>(null);
  const listening = useRef<Listening | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [, setTick] = useState(0);

  const box = selection && elements ? selectionBounds(elements, selection) : null;

  useEffect(() => () => listening.current?.stop(), []);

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
    const main = document.querySelector("main.pages")?.getBoundingClientRect();
    const toolbar = document.querySelector(".toolbar")?.getBoundingClientRect();
    const view = {
      left: Math.max(0, main?.left ?? 0),
      right: Math.min(window.innerWidth, main?.right ?? window.innerWidth),
      top: Math.max(0, toolbar?.bottom ?? 0),
      bottom: window.innerHeight,
    };
    const { left, top } = placeBar(screenBox, { w: el.offsetWidth, h: el.offsetHeight }, view);
    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(top)}px`;
  });

  if (!selection || !box) return null;
  const s = useStore.getState;
  const lasso = { pageIndex: selection.pageIndex, points: selection.points };

  const send = () => {
    listening.current?.stop();
    void s().askTutor(lasso, question.trim() || undefined);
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
        <Popover label={SELECTION.zoom.label} tip={SELECTION.zoom.tip} trigger={<SELECTION.zoom.icon size={20} strokeWidth={1.8} aria-hidden />} menuLabel="Zooma">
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
        <span className="sep" />
        <BarButton
          t={SELECTION.delete}
          disabled={selection.ids.length === 0}
          onClick={() => {
            s().deleteSelection();
            s().doneWithLasso();
          }}
        />
      </div>
      {asking && (
        <form
          className="selbar-ask"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <textarea
            aria-label="Din fråga"
            placeholder={canSpeak() ? "Skriv, skriv för hand eller säg din fråga" : "Skriv din fråga (med tangentbord eller penna)"}
            rows={2}
            autoFocus
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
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
            <button type="submit" className="primary" disabled={thinking || !question.trim()}>
              Skicka
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

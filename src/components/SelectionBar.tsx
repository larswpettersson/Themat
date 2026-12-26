import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { placeBar, selectionBounds } from "../selection";
import { boundsOf } from "../geometry";
import { canSpeak, listen, type Listening } from "../speech";
import { usePlayer } from "../explain/player";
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
  // Ny inringning: ny rad, med tom fråga.
  return seq === undefined ? null : <Bar key={seq} />;
}

function Bar() {
  const selection = useStore((s) => s.selection);
  const elements = useStore((s) => (s.selection ? s.notebook?.pages[s.selection.pageIndex]?.elements : undefined));
  // Zoomen flyttar markeringen på skärmen: rita om raden då.
  useStore((s) => s.zoom);
  // Ordningen tar plats på skärmen när den öppnas.
  usePlayer((p) => p.panel);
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
    const { left, top } = placeBar(screenBox, { w: el.offsetWidth, h: el.offsetHeight }, viewRect());
    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(top)}px`;
  });

  // Under uppspelningen visas sidan som den växer fram, utan markering.
  const showing = usePlayer((p) => p.showing);
  if (!selection || !box || showing) return null;
  const s = useStore.getState;
  const { point } = selection;
  const lasso = { pageIndex: selection.pageIndex, areas: selection.areas, ids: selection.ids, ...(point ? { point } : {}) };

  const send = () => {
    listening.current?.stop();
    void s().askTutor(lasso, question.trim() || undefined);
  };
  const write = () => {
    listening.current?.stop();
    void s().writeOnPage(lasso, question);
  };
  // På en vald plats är text det vanliga, annars en fråga.
  const submit = () => (point ? question.trim() && !thinking && write() : send());
  const explain = () => {
    listening.current?.stop();
    void s().describeSelection(lasso, question.trim() || undefined);
  };
  const zoomTo = (z?: number) => {
    const { pageIndex } = selection;
    s().doneWithLasso();
    zoomToBox(pageIndex, point ? boundsOf(selection.areas[0].map(([x, y]) => [x, y, 0.5])) : box, z);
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
        <BarButton t={point ? { ...SELECTION.write, label: "Skriv text här", tip: "Infoga text på den här platsen, eller skriv en fråga" } : SELECTION.write} active={asking} onClick={() => setAsking((a) => !a)} />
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
        <BarButton t={SELECTION.all} onClick={() => s().selectAll()} />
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
            submit();
          }}
        >
          <textarea
            aria-label={point ? "Text på sidan" : "Din fråga"}
            placeholder={point ? "Vad ska stå här?" : "Fråga om det markerade, eller säg vad som ska skrivas eller förklaras"}
            rows={2}
            autoFocus
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submit();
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
            {!point && <button
              type="button"
              className="selbar-write"
              disabled={thinking || selection.ids.length === 0}
              data-tip={SELECTION.explain.tip}
              onClick={explain}
            >
              <SELECTION.explain.icon size={18} strokeWidth={1.8} aria-hidden /> {SELECTION.explain.label}
            </button>}
            {point && (
              <button type="button" disabled={thinking || !question.trim()} onClick={send}>
                Fråga
              </button>
            )}
            <button
              type="button"
              className={point ? "selbar-write primary" : "selbar-write"}
              disabled={thinking || !question.trim()}
              data-tip={SELECTION.handwrite.tip}
              onClick={write}
            >
              <SELECTION.handwrite.icon size={18} strokeWidth={1.8} aria-hidden /> {SELECTION.handwrite.label}
            </button>
            {!point && (
              <button type="submit" className="primary" disabled={thinking || !question.trim()}>
                Fråga
              </button>
            )}
          </div>
        </form>
      )}
    </div>
  );
}

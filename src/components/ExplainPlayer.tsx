import {
  ArrowDown,
  ArrowUp,
  GripVertical,
  Link2,
  ListOrdered,
  Mic,
  MessageSquareText,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Square,
  Trash2,
  Type,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { activePhrases, stepOfPhrase, withNarration, withoutOrder } from "../explain/narration";
import { Narrator } from "../explain/narrator";
import { canRead, isUnread, narrate, readingPace, readingRate, silence, speakInClick, speedChanged } from "../explain/speaker";
import { cueAt, currentStep, keepPlaying, moveTime, pausedAt, resolve, schedule } from "../explain/order";
import { playUntil, SPEEDS, usePlayer } from "../explain/player";
import { hasMic, useRecorder } from "../explain/recorder";
import { whyNoSound } from "../explain/saved";
import { unionBox } from "../geometry";
import { boxOf } from "../selection";
import { ARTEFACT } from "../platform";
import { hasAi } from "../settings";
import { useStore } from "../store";
import type { ExplainStep, Page, Phrase } from "../types";
import { hasSoundSlot, needsSound, onVoiceChange, soundSlot } from "../voice";
import { showBox } from "../zoom";

/**
 * Explanogram: sidan spelas upp där den ligger, steg för steg, med hennes egen
 * handstil i rörelse. Här finns bara raden längst ned och ordningen vid sidan
 * om; själva sidan ritas av PageView, så allt som går att göra på sidan går att
 * göra här också. Bara det som står kvar spelas upp.
 */
export function ExplainPlayer() {
  const index = usePlayer((s) => s.page);
  const page = useStore((s) => (index === null ? undefined : s.notebook?.pages[index]));
  if (index === null || !page) return null;
  return <Player index={index} page={page} />;
}

function Player({ index, page }: { index: number; page: Page }) {
  const { close, play, pause, seek } = usePlayer.getState();
  const { t, playing, showing, land, placing, speed, panel, selected, parts, part, voice, voiceFailed, attempt } = usePlayer();
  const recording = useRecorder((s) => s.on);
  const [, refresh] = useState(0);
  // Mikrofonen och rösterna kan dyka upp en stund efter start.
  useEffect(() => onVoiceChange(() => refresh((n) => n + 1)), []);
  // Slår användaren på Claudes ljud får rösten försöka igen, även om enhetens röst inte hördes.
  const sound = usePlayer((s) => s.sound);
  const waitsForSound = !sound && needsSound();
  const waited = useRef(waitsForSound);
  useEffect(() => {
    if (waited.current && !waitsForSound) usePlayer.setState({ voiceFailed: false });
    waited.current = waitsForSound;
  }, [waitsForSound]);
  const busy = useStore((s) => s.explainBusy);
  const suggest = useStore((s) => s.suggestExplain);
  const ai = useStore((s) => hasAi(s.settings));
  const steps = useMemo(() => {
    return parts ?? resolve(page);
  }, [page, parts]);
  // Under inspelningen är det hon som talar: då läses och visas inget annat.
  const phrases = useMemo(() => (parts ? [] : activePhrases(page)), [page, parts]);
  // Tempot som gällde när spelaren öppnades: tidslinjen får inte flytta sig medan den spelas.
  const [pace] = useState(readingPace);
  const tl = useMemo(() => schedule(page, steps, phrases, pace), [page, steps, phrases, pace]);
  const narrated = phrases.length > 0;
  const noSound = whyNoSound(page.explain, tl.cues.map((c) => c.text));

  useLayoutEffect(() => {
    usePlayer.setState((s) => ({
      tl,
      t: s.parts ? Math.min(s.t, tl.total) : s.playing ? keepPlaying(s.tl, s.t, tl) : moveTime(s.tl, s.t, tl, s.land),
      land: null,
    }));
  }, [tl, land]);

  useEffect(() => {
    if (!playing) return;
    const narrator = new Narrator(narrate, readingPace, isUnread);
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const s = usePlayer.getState();
      const next = narrator.step(s.tl, s.t, (now - last) * (s.parts ? 1 : s.speed), {
        voice: s.voice && !s.voiceFailed && !useRecorder.getState().on && canRead(),
        rate: readingRate(s.speed),
        now,
      });
      last = now;
      const until = playUntil(s);
      if (next >= until) {
        usePlayer.setState({ t: until, playing: false });
        return;
      }
      usePlayer.setState({ t: next });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      if (narrator.speaking) silence(narrator.unread);
    };
    // Rösten av eller på: börja om med frasen som pågår.
  }, [playing, voice, attempt]);

  // Stängs spelaren mitt i en inspelning sparas det som hann sägas.
  useEffect(() => () => useRecorder.getState().stop(), []);

  // Följ med när nästa drag ritas utanför det som syns.
  const drawing = playing ? tl.items.findLast((it) => it.start <= t)?.stroke : undefined;
  useEffect(() => {
    if (drawing) showBox(index, drawing.bbox);
  }, [index, drawing]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (usePlayer.getState().placing) return usePlayer.setState({ placing: false });
      // Esc stänger det översta först: menyer, rutor och markeringen.
      const s = useStore.getState();
      const typing = (e.target as Element | null)?.closest?.("input, textarea");
      if (s.pie || s.selection || s.tool === "lassoSelect" || typing || document.querySelector("[role=menu], [role=dialog]")) return;
      close();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [close]);

  const paused = !playing && !recording;
  const step = paused && selected === null ? pausedAt(tl, t).step : currentStep({ tl, t, selected }, steps);
  const atEnd = !playing && t >= tl.total;
  const where = !steps.length
    ? "Det du skriver läggs in här."
    : atEnd
      ? "I slutet. Det du skriver läggs in sist."
      : `Pausad i steg ${step + 1} av ${steps.length}. Det du skriver läggs in här.`;
  const cue = showing && narrated ? cueAt(tl, t) : undefined;
  const togglePlay = () => {
    if (playing) return pause();
    const store = useStore.getState();
    store.clearSelection();
    if (store.notice?.kind === "info") store.setNotice(null);
    // Telefon: ordningen täcker nästan hela sidan, så den stängs när man lyssnar.
    if (window.innerWidth <= 600) usePlayer.setState({ panel: false });
    const from = selected !== null ? (tl.stepStarts[step] ?? 0) : t >= tl.total ? 0 : t;
    if (narrated && voice) speakInClick(tl, from, page.explain);
    play(from);
  };

  const toggleVoice = () => {
    if (voice && !voiceFailed) return usePlayer.setState({ voice: false });
    // Försök igen från början av frasen, direkt i trycket.
    if (voiceFailed || playing) {
      const from = cueAt(tl, t)?.start ?? t;
      speakInClick(tl, from, page.explain);
      usePlayer.setState({ t: from, playing: true, showing: true, placing: false, selected: null, attempt: attempt + 1 });
    }
    usePlayer.setState({ voice: true });
  };
  const voiceLabel = voiceFailed ? "Försök med rösten igen" : voice ? "Stäng av rösten" : "Sätt på rösten";

  return (
    <>
      {recording && <RecorderBox />}
      {panel && !recording && <OrderPanel index={index} page={page} steps={steps} current={step} />}
      {cue && !recording && (
        <p className="explain-subtitle no-print" data-testid="explain-subtitle">
          {cue.text}
          {voiceFailed && !waitsForSound && (
            <small role="alert">Rösten hörs inte. Kontrollera ljudlöst läge och volymen, och tryck på högtalaren.</small>
          )}
          {voice && !sound && noSound && (
            <small>{noSound === "changed" ? "Texten har ändrats sedan ljudet skapades." : "Det sparade ljudet är inte hämtat."} Enhetens röst läser.</small>
          )}
          {voice && sound?.ai && !voiceFailed && <small>Rösten är AI-genererad ({sound.voice}).</small>}
          {voice && waitsForSound && <small>Tryck på ljudknappen i raden för att höra Claudes röst.</small>}
        </p>
      )}
      <div className="explain-bar no-print" role="region" aria-label="Spela upp" data-ended={atEnd}>
        <button className="icon" aria-label={playing ? "Pausa" : "Spela"} disabled={recording} onClick={togglePlay}>
          {playing ? <Pause size={20} aria-hidden /> : atEnd ? <RotateCcw size={20} aria-hidden /> : <Play size={20} aria-hidden />}
        </button>
        <div className="explain-timeline">
          <input
            type="range"
            aria-label="Tidslinje"
            disabled={recording}
            min={0}
            max={Math.max(1, Math.round(tl.total))}
            value={Math.round(t)}
            onChange={(e) => {
              useStore.getState().clearSelection();
              seek(Number(e.target.value));
            }}
          />
          <div className="explain-dots" aria-hidden>
            {tl.stepStarts.map((s, i) => (
              <span key={i} className={i <= step ? "on" : ""} style={{ left: `${(100 * s) / Math.max(1, tl.total)}%` }} />
            ))}
          </div>
        </div>
        <div className={`explain-where${paused ? " paused" : ""}`}>
          <span className="explain-title" data-testid="explain-title">
            {parts ? `Del ${part + 1} av ${parts.length}` : steps.length ? (steps[step]?.title ?? `Steg ${step + 1} av ${steps.length}`) : "Inget att spela"}
          </span>
          {paused && <small data-testid="explain-where">{where}</small>}
        </div>
        {(!playing || recording) && (
          <button
            className={`explain-rec${recording ? " active" : ""}`}
            aria-label={recording ? "Klar med berättandet" : "Berätta"}
            data-tip={recording ? "Spara det du har berättat" : "Berätta om en del i taget"}
            onClick={() => (recording ? useRecorder.getState().stop() : useRecorder.getState().start(index))}
          >
            {recording ? <Square size={16} fill="currentColor" aria-hidden /> : <MessageSquareText size={18} aria-hidden />}
            {recording ? "Klar" : <span className="explain-tell">Berätta</span>}
          </button>
        )}
        {!playing && !recording && (
          <>
            <button
              className={`icon${panel ? " active" : ""}`}
              aria-label="Ordningen"
              data-tip="Ordningen: flytta, ändra och ta bort steg"
              aria-expanded={panel}
              disabled={recording}
              onClick={() => usePlayer.setState({ panel: !panel, placing: false })}
            >
              <ListOrdered size={20} aria-hidden />
            </button>
            {ai && (
              <button className="ask" disabled={busy || recording} onClick={() => void suggest(index)} aria-label="Föreslå ordning" data-tip="Handledaren föreslår en logisk ordning">
                <Sparkles size={18} aria-hidden />
                <span className="explain-text">{busy ? "Tänker…" : "Föreslå ordning"}</span>
              </button>
            )}
            {/* Eleven skriver själv: text i handstil finns bara i artefakten. */}
            {ARTEFACT && ai && (
              <button
                className={`explain-insert${placing ? " active" : ""}`}
                aria-label="Infoga text"
                aria-pressed={placing}
                data-tip="Infoga text i handstil där du pausade"
                onClick={() => {
                  useStore.getState().clearSelection();
                  usePlayer.getState().edit();
                  usePlayer.setState({ placing: !placing });
                }}
              >
                <Type size={18} aria-hidden />
                <span className="explain-text">Infoga text</span>
              </button>
            )}
          </>
        )}
        <button
          className="icon"
          aria-label={voiceLabel}
          data-tip={voiceLabel}
          disabled={recording || !narrated || !canRead()}
          onClick={toggleVoice}
        >
          {voice && !voiceFailed ? <Volume2 size={20} aria-hidden /> : <VolumeX size={20} aria-hidden />}
        </button>
        {narrated && !recording && !sound && hasSoundSlot() && <SoundSlot />}
        <button
          className="explain-speed"
          aria-label="Hastighet"
          data-tip="Hastighet"
          disabled={recording}
          onClick={() => {
            const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
            usePlayer.setState({ speed: next });
            speedChanged(next);
          }}
        >
          {String(speed).replace(".", ",")}×
        </button>
        {recording ? (
          <button className="icon" aria-label="Stäng uppspelningen" data-tip="Stäng (Esc)" onClick={close}>
            <X size={20} aria-hidden />
          </button>
        ) : (
          <button className="explain-done" data-tip="Klar (Esc). Allt är sparat." onClick={close}>
            Klar
          </button>
        )}
        {/* Ligger ovanför raden, hur hög den än är, så att inget i raden flyttas eller byter text. */}
        {placing && (
          <div className="explain-place" role="status" data-testid="explain-place">
            Tryck där texten ska stå
            <button className="icon" aria-label="Avbryt" data-tip="Avbryt (Esc)" onClick={() => usePlayer.setState({ placing: false })}>
              <X size={20} aria-hidden />
            </button>
          </div>
        )}
      </div>
    </>
  );
}

/** Claude ritar sin ljudknapp över den här platsen, där det är Claude som slår på ljudet. */
function SoundSlot() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    soundSlot(ref.current);
    return () => soundSlot(null);
  }, []);
  return <span ref={ref} className="sound-slot" data-testid="sound-slot" />;
}

/** Ordningen: välj steg, flytta, byt rubrik, ta bort, eller be handledaren om ett nytt förslag. */
function OrderPanel({
  index,
  page,
  steps,
  current,
}: {
  index: number;
  page: Page;
  steps: ExplainStep[];
  current: number;
}) {
  const s = useStore.getState();
  const suggest = useStore((st) => st.suggestExplain);
  const ai = useStore((st) => hasAi(st.settings));
  const busy = useStore((st) => st.explainBusy);
  const selection = useStore((st) => (st.selection?.pageIndex === index ? st.selection : null));
  const selected = usePlayer((p) => p.selected);
  const [comment, setComment] = useState("");
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null);
  const list = useRef<HTMLOListElement>(null);
  const panel = useRef<HTMLElement>(null);

  // Panelen ligger under verktygsraden.
  useLayoutEffect(() => {
    const place = () => {
      const bottom = document.querySelector(".toolbar")?.getBoundingClientRect().bottom ?? 0;
      panel.current?.style.setProperty("--top", `${Math.max(0, bottom)}px`);
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, []);

  const picked = new Set(selection?.ids);
  const isPicked = (st: ExplainStep) => st.ids.every((id) => picked.has(id));
  const checked = steps.flatMap((st, i) => (isPicked(st) ? [i] : []));
  const hidden = page.explain?.hidden?.length ?? 0;

  const pick = (indexes: number[]) => {
    s.selectIds(index, indexes.flatMap((i) => steps[i].ids));
  };
  const choose = (i: number) => {
    usePlayer.getState().select(steps[i].ids[0]);
    pick([i]);
    const ids = new Set(steps[i].ids);
    showBox(index, page.elements.filter((e) => ids.has(e.id)).map(boxOf).reduce(unionBox));
  };
  const toggle = (i: number) => {
    usePlayer.getState().edit();
    pick(checked.includes(i) ? checked.filter((c) => c !== i) : [...checked, i]);
  };
  const save = (next: ExplainStep[]) =>
    s.setExplain(index, { ...page.explain, steps: next, by: "edited", updatedAt: Date.now() });
  const phrases = activePhrases(page).map((p) => ({ ...p, step: stepOfPhrase(steps, p) }));
  const saveNarration = (f: (all: Phrase[]) => Phrase[]) => s.setExplain(index, withNarration(page, f(page.explain?.narration ?? [])));
  const move = (from: number, to: number) => {
    if (from === to || to < 0 || to >= steps.length) return;
    const next = [...steps];
    next.splice(to, 0, ...next.splice(from, 1));
    save(next);
  };
  const rename = (i: number, title: string) => {
    const clean = title.trim() || undefined;
    if (clean !== steps[i].title) save(steps.map((st, j) => (j === i ? { ...st, title: clean } : st)));
  };
  const hide = (indexes: number[]) => {
    usePlayer.setState({ selected: null });
    s.hideSteps(index, indexes);
  };
  /** Platsen i listan som fingret är vid. */
  const rowAt = (y: number) => {
    const rows = [...(list.current?.children ?? [])];
    const i = rows.findIndex((r) => y < r.getBoundingClientRect().bottom);
    return i < 0 ? rows.length - 1 : i;
  };

  return (
    <aside ref={panel} className="explain-edit no-print" aria-label="Ordningen">
      <div className="explain-head">
        <label className="explain-all">
          <input
            type="checkbox"
            checked={steps.length > 0 && checked.length === steps.length}
            onChange={() => {
              usePlayer.getState().edit();
              pick(checked.length === steps.length ? [] : steps.map((_, i) => i));
            }}
          />
          Välj alla
        </label>
        {checked.length > 1 && (
          <button onClick={() => hide(checked)}>
            <Trash2 size={16} aria-hidden /> Ta bort {checked.length} steg
          </button>
        )}
      </div>
      <ol ref={list}>
        {steps.map((st, i) => {
          const open = selected !== null && i === current;
          const name = st.title ?? `Steg ${i + 1}`;
          return (
            <li
              key={st.ids[0]}
              data-testid="explain-step"
              className={`${i === current ? "current" : ""}${open ? " open" : ""}${drag?.from === i ? " dragging" : ""}${drag && drag.to === i && drag.from !== i ? (drag.to > drag.from ? " drop-after" : " drop-before") : ""}`}
            >
              <div className="explain-row">
                <span
                  className="explain-grip"
                  title="Dra för att flytta"
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setDrag({ from: i, to: i });
                  }}
                  onPointerMove={(e) => drag && setDrag({ from: drag.from, to: rowAt(e.clientY) })}
                  onPointerUp={() => {
                    if (drag) move(drag.from, drag.to);
                    setDrag(null);
                  }}
                  onPointerCancel={() => setDrag(null)}
                >
                  <GripVertical size={16} aria-hidden />
                </span>
                <input type="checkbox" aria-label={`Markera ${name}`} checked={isPicked(st)} onChange={() => toggle(i)} />
                <button className="link-button" aria-expanded={open} onClick={() => choose(i)}>
                  {name}
                </button>
                {phrases.some((p) => p.step === i) && <MessageSquareText className="explain-has" size={16} aria-label="Har beskrivning" />}
              </div>
              {open && (
                <div className="explain-tools">
                  <input
                    aria-label="Rubrik"
                    placeholder={`Steg ${i + 1}`}
                    maxLength={60}
                    defaultValue={st.title ?? ""}
                    onBlur={(e) => rename(i, e.target.value)}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur();
                    }}
                  />
                  <button className="icon small" aria-label="Flytta upp" disabled={i === 0} onClick={() => move(i, i - 1)}>
                    <ArrowUp size={16} aria-hidden />
                  </button>
                  <button className="icon small" aria-label="Flytta ned" disabled={i === steps.length - 1} onClick={() => move(i, i + 1)}>
                    <ArrowDown size={16} aria-hidden />
                  </button>
                  <button
                    className="icon small"
                    aria-label="Ta bort steget"
                    title="Ta bort ur uppspelningen. Skriften finns kvar på sidan."
                    onClick={() => hide([i])}
                  >
                    <Trash2 size={16} aria-hidden />
                  </button>
                </div>
              )}
              {open && (
                <div className="explain-phrases">
                  {phrases
                    .filter((p) => p.step === i)
                    .map((p) => (
                      <PhraseEditor
                        key={`${p.index}:${p.text}`}
                        phrase={p}
                        linkable={!!selection?.ids.length}
                        onFocus={() => s.selectIds(index, p.ids)}
                        onText={(text) =>
                          saveNarration((all) =>
                            text ? all.map((x, j) => (j === p.index ? { ...x, text } : x)) : all.filter((_, j) => j !== p.index),
                          )
                        }
                        onLink={() => {
                          const strokes = new Set(steps.flatMap((x) => x.ids));
                          const ids = selection?.ids.filter((id) => strokes.has(id)) ?? [];
                          if (ids.length) saveNarration((all) => all.map((x, j) => (j === p.index ? { ...x, ids } : x)));
                        }}
                      />
                    ))}
                  <button className="explain-add" onClick={() => saveNarration((all) => [...all, { text: "Ny beskrivning", ids: st.ids }])}>
                    <Plus size={16} aria-hidden /> Beskrivning
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {hidden > 0 && (
        <button className="link-button" onClick={() => s.showHidden(index)}>
          Borttagna steg ({hidden}): visa igen
        </button>
      )}
      {page.explain && page.explain.by !== "time" && (
        <button
          onClick={() => {
            usePlayer.setState({ selected: null });
            s.clearSelection();
            s.setExplain(index, withoutOrder(page));
          }}
        >
          Ta bort förslaget
        </button>
      )}
      {ai && (
        <>
          <label className="explain-comment">
            Säg till handledaren hur ordningen ska ändras
            <textarea
              aria-label="Kommentar till förslaget"
              rows={3}
              value={comment}
              placeholder="T.ex. visa figuren före ekvationen"
              onChange={(e) => setComment(e.target.value)}
              onKeyDown={(e) => e.stopPropagation()}
            />
          </label>
          <button
            className="primary"
            disabled={busy || !comment.trim()}
            onClick={() => {
              void suggest(index, comment).then(() => setComment(""));
            }}
          >
            {busy ? "Tänker…" : "Nytt förslag"}
          </button>
        </>
      )}
    </aside>
  );
}

/** En fras i beskrivningen: texten går att ändra, och vilka drag den hör till. */
function PhraseEditor({
  phrase,
  linkable,
  onFocus,
  onText,
  onLink,
}: {
  phrase: Phrase;
  linkable: boolean;
  onFocus: () => void;
  onText: (text: string) => void;
  onLink: () => void;
}) {
  return (
    <div className="explain-phrase">
      <textarea
        aria-label="Beskrivning"
        rows={Math.min(5, Math.ceil(phrase.text.length / 18) || 1)}
        defaultValue={phrase.text}
        onFocus={onFocus}
        onBlur={(e) => {
          const text = e.target.value.trim();
          if (text !== phrase.text) onText(text);
        }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Escape" || (e.key === "Enter" && !e.shiftKey)) {
            e.preventDefault();
            e.currentTarget.blur();
          }
        }}
      />
      <button
        className="icon small"
        aria-label="Koppla till det markerade"
        title="Läs upp frasen när det markerade ritas. Markera med lassot först."
        disabled={!linkable}
        onClick={onLink}
      >
        <Link2 size={16} aria-hidden />
      </button>
      <button className="icon small" aria-label="Ta bort beskrivningen" onClick={() => onText("")}>
        <Trash2 size={16} aria-hidden />
      </button>
    </div>
  );
}

/** Finns ett tangentbord på skärmen, med egen mikrofon? */
const touch = (): boolean => window.matchMedia("(pointer: coarse)").matches;

/** Rutan för delen som visas: skriv, diktera eller be om ett förslag. */
function RecorderBox() {
  const { text, partial, listening, message, type, go, toggleMic, suggest, stop } = useRecorder();
  const { parts, part, playing } = usePlayer();
  const busy = useStore((s) => s.tutor.kind === "thinking");
  const ai = useStore((s) => hasAi(s.settings));
  const box = useRef<HTMLDivElement>(null);
  // Smal skärm: rutan ligger under verktygsraden.
  useLayoutEffect(() => {
    const bottom = document.querySelector(".toolbar")?.getBoundingClientRect().bottom ?? 0;
    box.current?.style.setProperty("--toolbar", `${Math.max(0, bottom)}px`);
  }, []);
  if (!parts) return null;
  const now = parts[part];
  const empty = !now?.ids.length;
  const mic = hasMic();
  return (
    <div ref={box} className="explain-recorder no-print" role="group" aria-label="Berätta" data-testid="recorder">
      <p className="explain-part-title">
        {empty ? "Rita och berätta" : `Del ${part + 1} av ${parts.length}${now.title ? `: ${now.title}` : ""}`}
      </p>
      <p className="hint-text">
        {mic || touch() ? (
          <>
            Tryck på <Mic size={15} aria-label="mikrofonen" /> {mic ? "" : "på tangentbordet "}och berätta om {empty ? "det du ritar" : "det gula"}.
          </>
        ) : (
          `Skriv vad som händer i ${empty ? "det du ritar" : "det gula"}.`
        )}
      </p>
      {message && (
        <p className="selbar-error" role="alert">
          {message}
        </p>
      )}
      {/* key: ett nytt fält för varje del, så att pågående diktering inte följer med till nästa. */}
      <textarea
        key={part}
        aria-label="Beskrivning"
        rows={3}
        autoFocus={!empty}
        value={text}
        onChange={(e) => type(e.target.value)}
        onKeyDown={(e) => e.stopPropagation()}
      />
      {listening && (
        <p className="explain-heard" role="status">
          <span className="rec-dot" aria-hidden /> {partial || "Lyssnar…"}
        </p>
      )}
      <div className="explain-part">
        {mic && (
          <button
            type="button"
            className={`icon${listening ? " active" : ""}`}
            aria-label={listening ? "Stäng av mikrofonen" : "Tala in"}
            aria-pressed={listening}
            onClick={toggleMic}
          >
            <Mic size={18} aria-hidden />
          </button>
        )}
        {ai && (
          <button type="button" disabled={busy || empty || !!text.trim()} onClick={() => void suggest()} title="AI:n skriver ett förslag som du kan ändra">
            <Sparkles size={16} aria-hidden /> {busy ? "Tänker…" : "Förslag"}
          </button>
        )}
        <button type="button" className="icon" aria-label="Rita om" title="Rita delen en gång till" disabled={playing || empty} onClick={() => usePlayer.getState().playPart(part)}>
          <RotateCcw size={18} aria-hidden />
        </button>
        <span className="spacer" />
        {part > 0 && (
          <button type="button" onClick={() => go(-1)}>
            Förra
          </button>
        )}
        {part < parts.length - 1 ? (
          <button type="button" className="primary" onClick={() => go(1)}>
            Nästa
          </button>
        ) : (
          <button type="button" className="primary" onClick={() => stop(true)}>
            Klar och lyssna
          </button>
        )}
      </div>
    </div>
  );
}

import { useEffect, useRef, useState, type ReactNode } from "react";
import { activePhrases } from "../explain/narration";
import { mp3Url } from "../explain/saved";
import { newSoundId, soundIds, unpackNotebook, type SoundFile } from "../explain/soundFile";
import { storage } from "../lib/storage";
import { saveNotebookFile } from "../localFile";
import type { Notebook, NotebookIndexEntry, Page } from "../types";
import { attachSound } from "./approve";
import { synthesize, VOICE } from "./google";
import { MAX_MS, record, type Recording } from "./record";

/*
 * Verktyget där en vuxen skapar ljud till ett explanogram, eller läser in det
 * själv, lyssnar och godkänner. En egen sida, skild från appen som eleven använder: Googles
 * villkor tillåter inte att appar för barn skapar rösten.
 */

const KEY = "themat.rost.google";
/** Så stor ljudfil klarar Google Drive-kopplingen i artefakten säkert (se claude-artefact/src/kv.ts). */
const DRIVE_MAX = 900_000;

type Part = { mp3: string; ms: number };
type Kind = SoundFile["kind"];
const VOICES: { kind: Kind; name: string; voice: string }[] = [
  { kind: "ai", name: "Google Kore", voice: VOICE },
  { kind: "recorded", name: "Min egen röst", voice: "Inspelad röst" },
];
/** Blocket som är öppet. onDevice: det ligger i webbläsaren, annars kom det från en fil. */
interface Open {
  nb: Notebook;
  sounds: Map<string, SoundFile>;
  onDevice: boolean;
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const readKey = () => {
  try {
    return localStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
};
const textsOf = (page: Page) => [...new Set(activePhrases(page).map((p) => p.text))];

/** Webbplatsen som nyckeln ska begränsas till. */
const SITE = "https://larswpettersson.github.io/*";
const Out = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noreferrer">
    {children}
  </a>
);

export function Rost() {
  const [key, setKey] = useState(readKey);
  /** Sidan som spelar in just nu. */
  const [mic, setMic] = useState<string | null>(null);
  const [index, setIndex] = useState<NotebookIndexEntry[]>([]);
  const [open, setOpen] = useState<Open | null>(null);
  const [status, setStatus] = useState<{ text: string; error?: boolean } | null>(null);
  const fail = (e: unknown) => setStatus({ text: message(e), error: true });

  useEffect(() => {
    storage.list().then((l) => setIndex(l ?? []), fail);
  }, []);

  const openDevice = async (id: string) => {
    setStatus(null);
    setOpen(null);
    if (!id) return;
    try {
      const nb = await storage.load(id);
      if (!nb) throw new Error("Blocket finns inte kvar.");
      const sounds = (await Promise.all(soundIds(nb).map((s) => storage.loadSound(s)))).filter((s) => s !== undefined);
      setOpen({ nb, sounds: new Map(sounds.map((s) => [s.id, s])), onDevice: true });
    } catch (e) {
      fail(e);
    }
  };

  const openFile = async (file: File | undefined) => {
    if (!file) return;
    setStatus(null);
    setOpen(null);
    try {
      const raw = JSON.parse(await file.text());
      if (!raw.id || !Array.isArray(raw.pages)) throw new Error();
      const { nb, sounds } = unpackNotebook(raw);
      setOpen({ nb, sounds: new Map(sounds.map((s) => [s.id, s])), onDevice: false });
    } catch {
      setStatus({ text: "Filen är inte ett Themat-block.", error: true });
    }
  };

  /** Spara det godkända ljudet till en sida, eller ta bort det (null). */
  const approve = async (pageId: string, sound: SoundFile | null) => {
    if (!open) return;
    // Blocket kan ha ändrats i appen sedan det öppnades här, se attachSound.
    const now = open.onDevice ? await storage.load(open.nb.id) : open.nb;
    const page = now?.pages.find((p) => p.id === pageId);
    if (!now || !page?.explain) throw new Error("Sidan finns inte kvar i blocket.");
    const old = page.explain.audio;
    const explain = { ...page.explain, audio: sound?.id, updatedAt: Date.now() };
    const nb = { ...now, updatedAt: Date.now(), pages: now.pages.map((p) => (p === page ? { ...p, explain } : p)) };
    const sounds = new Map(open.sounds);
    if (sound) sounds.set(sound.id, sound);
    // Drag som har flyttats till en annan sida kan ha tagit med sig samma ljud dit.
    const unused = old && !soundIds(nb).includes(old) ? old : null;
    if (unused) sounds.delete(unused);
    if (open.onDevice) await attachSound(nb.id, pageId, sound);
    setOpen({ ...open, nb, sounds });
  };

  const saveFile = async () => {
    if (!open) return;
    try {
      if (await saveNotebookFile(open.nb, open.nb.title, async (id) => open.sounds.get(id))) setStatus({ text: "Filen är sparad." });
    } catch (e) {
      fail(e);
    }
  };

  const pages = open?.nb.pages.flatMap((page, i) => (textsOf(page).length ? [{ page, number: i + 1 }] : [])) ?? [];
  return (
    <main className="rost">
      <a href="./">← Till Themat</a>
      <h1>Röst till explanogram</h1>
      <p>
        För dig som är vuxen. Skapa ljudet med rösten {VOICE} eller läs in det själv, lyssna och godkänn. Sedan låter explanogrammet likadant på alla enheter. Med {VOICE} skickas texten i beskrivningen
        till Google, så ta bort namn och annat privat först. Din egen inspelning görs på enheten och skickas inte till någon rösttjänst, men den följer med blocket när det sparas i Drive eller delas.
      </p>
      <section>
        <h2>1. Googles nyckel (bara för {VOICE})</h2>
        <label>
          Nyckel till Cloud Text-to-Speech
          <input
            type="password"
            autoComplete="off"
            value={key}
            onChange={(e) => {
              const next = e.target.value.trim();
              setKey(next);
              try {
                localStorage.setItem(KEY, next);
              } catch {
                /* nyckeln gäller tills sidan stängs */
              }
            }}
          />
        </label>
        <p className="hint-text">Sparas bara i den här webbläsaren. Din egen röst behöver ingen nyckel.</p>
        <details>
          <summary>Så skaffar du nyckeln</summary>
          <ol>
            <li>
              Välj eller skapa ett projekt hos Google och <Out href="https://console.cloud.google.com/billing">koppla ett betalkonto</Out>. Sätt gärna en budgetvarning där.
            </li>
            <li>
              <Out href="https://console.cloud.google.com/apis/library/texttospeech.googleapis.com">Slå på Cloud Text-to-Speech API</Out>.
            </li>
            <li>
              <Out href="https://console.cloud.google.com/apis/credentials">Öppna Credentials</Out> och välj Create credentials → API key.
            </li>
            <li>
              Begränsa nyckeln: under API restrictions bara Cloud Text-to-Speech API, och under Websites <code>{SITE}</code>.
            </li>
            <li>Klistra in nyckeln här ovanför.</li>
          </ol>
        </details>
      </section>
      <section>
        <h2>2. Välj block</h2>
        <label>
          Block i webbappen på den här enheten
          <select value={open?.onDevice ? open.nb.id : ""} onChange={(e) => void openDevice(e.target.value)}>
            <option value="">Välj…</option>
            {index.map((e) => (
              <option key={e.id} value={e.id}>
                {e.title}
              </option>
            ))}
          </select>
        </label>
        <p>
          <label>
            Eller öppna en fil, till exempel från mappen Themat i Google Drive
            <input
              type="file"
              accept=".json,application/json"
              onChange={(e) => {
                void openFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
        </p>
        {status && <p role={status.error ? "alert" : "status"}>{status.text}</p>}
      </section>
      {open && !pages.length && <p>Blocket {open.nb.title} har ingen beskrivning än. Lägg till en med Berätta i Themat.</p>}
      {pages.map(({ page, number }) => (
        <PageSound key={`${open!.nb.id} ${page.id}`} page={page} number={number} apiKey={key} saved={open!.sounds.get(page.explain?.audio ?? "")} approve={approve} micElsewhere={mic !== null && mic !== page.id} onMic={setMic} />
      ))}
      {open && pages.length > 0 && (
        <section>
          <h2>4. Ta med till en annan enhet</h2>
          <p>
            {open.onDevice ? "Det du godkänt finns redan i webbappen här. " : "Det du godkänt finns bara här tills du sparar filen. "}
            I webbappen på en annan enhet öppnar du filen med Öppna fil. För Themat i Claude sparar du filen i mappen Themat i Google Drive. Blocket finns då två gånger i listan, så radera det gamla.
          </p>
          <button type="button" className={open.onDevice ? "" : "primary"} disabled={!open.sounds.size} onClick={() => void saveFile()}>
            Spara som fil
          </button>
        </section>
      )}
    </main>
  );
}

interface PageProps {
  page: Page;
  number: number;
  apiKey: string;
  saved: SoundFile | undefined;
  approve(pageId: string, sound: SoundFile | null): Promise<void>;
  /** En annan sida spelar in: då är den här sidan tyst och låst. */
  micElsewhere: boolean;
  onMic(pageId: string | null): void;
}

function PageSound({ page, number, apiKey, saved, approve, micElsewhere, onMic }: PageProps) {
  const texts = textsOf(page);
  const [kind, setKind] = useState<Kind>(saved?.kind ?? "ai");
  // Rösterna hålls isär, så att de aldrig blandas i samma explanogram.
  const [made, setMade] = useState<Record<Kind, Map<string, Part>>>(() => {
    const own = new Map<string, Part>(saved?.parts.map((p) => [p.text, p]));
    return { ai: new Map(), recorded: new Map(), ...(saved ? { [saved.kind]: own } : {}) };
  });
  const parts = made[kind];
  const setPart = (of: Kind, text: string, part: Part) => {
    setMade((old) => ({ ...old, [of]: new Map(old[of]).set(text, part) }));
    setChanged((old) => ({ ...old, [of]: true }));
  };
  const [changed, setChanged] = useState<Record<Kind, boolean>>({ ai: false, recorded: false });
  /** Meningen som läses in. since = null tills mikrofonen är igång. */
  const [reading, setReading] = useState<{ text: string; since: number | null } | null>(null);
  const [seconds, setSeconds] = useState(0);
  const recording = useRef<{ text: string; mic: Recording | null } | null>(null);
  /** Dämpa bakgrundsljud i nästa inspelning. */
  const [calm, setCalm] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [playing, setPlaying] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(
    () => () => {
      audio.current?.pause();
      recording.current?.mic?.cancel();
      recording.current = null;
    },
    [],
  );
  const locked = reading !== null || micElsewhere;
  const pageId = page.id;
  const isReading = reading !== null;
  useEffect(() => {
    if (!isReading) return;
    onMic(pageId);
    return () => onMic(null);
  }, [isReading, pageId, onMic]);
  // Det som spelas här ska inte höras i inspelningen på en annan sida.
  useEffect(() => {
    if (micElsewhere) audio.current?.pause();
  }, [micElsewhere]);
  // Inget sparas förrän det är godkänt: varna innan sidan stängs.
  const unsaved = changed.ai || changed.recorded || reading !== null;
  useEffect(() => {
    if (!unsaved) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  const own = kind === "recorded";
  const missing = texts.filter((t) => !parts.has(t));
  const ready = !missing.length;
  /** Ljudet som visas är inte det som är sparat. */
  const unsavedHere = changed[kind] || saved?.kind !== kind;

  /** Spela en fras i taget, med samma ljudelement: iPad tillåter bara ljud som startats i ett tryck. */
  const play = (queue: string[]) => {
    const a = (audio.current ??= new Audio());
    const next = (i: number) => {
      const part = parts.get(queue[i] ?? "");
      if (!part) return setPlaying(null);
      setPlaying(queue[i]);
      // Samma sorts adress som i spelaren, där den är provad på iPad.
      URL.revokeObjectURL(a.src);
      a.src = mp3Url(part.mp3);
      a.onended = () => next(i + 1);
      a.onpause = () => !a.ended && setPlaying(null);
      a.play().catch((e) => {
        if (e instanceof DOMException && e.name === "AbortError") return;
        setPlaying(null);
        setError("Ljudet gick inte att spela.");
      });
    };
    next(0);
  };
  const stop = () => {
    audio.current?.pause();
    setPlaying(null);
  };

  const create = async (wanted: string[]) => {
    stop();
    setError("");
    try {
      for (const [i, text] of wanted.entries()) {
        setBusy(`Skapar ljud ${i + 1} av ${wanted.length}…`);
        const part = await synthesize(text, apiKey);
        setPart("ai", text, part);
      }
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy("");
    }
  };

  /** Sluta läsa in. Den gamla inspelningen är kvar tills den nya är klar. */
  const finish = async () => {
    const now = recording.current;
    if (!now?.mic) return;
    recording.current = null;
    setReading(null);
    setBusy("Gör klart ljudet…");
    try {
      setPart("recorded", now.text, await now.mic.stop());
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy("");
    }
  };

  /** Den röda pricken: börja läsa in meningen, eller sluta. */
  const toggleReading = async (text: string) => {
    if (recording.current) {
      if (recording.current.text !== text) return;
      if (recording.current.mic) return finish();
      // Ångrat innan mikrofonen är igång: den stängs så fort den svarar.
      recording.current = null;
      setReading(null);
      return;
    }
    stop();
    setError("");
    const mine: { text: string; mic: Recording | null } = { text, mic: null };
    recording.current = mine;
    setReading({ text, since: null });
    const end = (why: string) => {
      if (recording.current !== mine) return;
      recording.current = null;
      setReading(null);
      setError(why);
    };
    try {
      const mic = await record(calm, () => end("Inspelningen avbröts. Läs in meningen igen."));
      if (recording.current !== mine) return mic.cancel();
      mine.mic = mic;
      setSeconds(0);
      setReading({ text, since: Date.now() });
    } catch (e) {
      end(message(e));
    }
  };
  const since = reading?.since ?? null;
  useEffect(() => {
    if (since === null) return;
    const timer = setInterval(() => {
      setSeconds(Math.floor((Date.now() - since) / 1000));
      if (Date.now() - since >= MAX_MS) void finish();
    }, 250);
    return () => clearInterval(timer);
    // finish läser bara det som pågår just nu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [since]);

  const remove = async () => {
    if (!saved) return;
    const lost = changed[saved.kind] ? " Det nya ljudet som du inte har sparat försvinner också." : "";
    if (!confirm(`Ta bort ljudet till den här sidan? Texten är kvar.${lost}`)) return;
    stop();
    setError("");
    try {
      await approve(page.id, null);
      // Den andra rösten kan ha ljud som inte är sparat än. Det är kvar.
      setMade((old) => ({ ...old, [saved.kind]: new Map() }));
      setChanged((old) => ({ ...old, [saved.kind]: false }));
    } catch (e) {
      setError(`Ljudet gick inte att ta bort. ${message(e)}`);
    }
  };

  const save = async () => {
    stop();
    setError("");
    setBusy("Sparar…");
    try {
      await approve(page.id, { id: newSoundId(), kind, voice: VOICES.find((v) => v.kind === kind)!.voice, parts: texts.map((text) => ({ text, ...parts.get(text)! })) });
      setChanged((old) => ({ ...old, [kind]: false }));
    } catch (e) {
      setError(`Ljudet gick inte att spara. ${message(e)}`);
    } finally {
      setBusy("");
    }
  };

  const size = texts.reduce((n, t) => n + (parts.get(t)?.mp3.length ?? 0), 0);
  return (
    <section aria-label={`Sida ${number}`}>
      <h2>3. Sida {number}</h2>
      <fieldset className="voice" disabled={!!busy || locked}>
        <legend>Röst</legend>
        {VOICES.map((v) => (
          <label key={v.kind}>
            <input
              type="radio"
              name={`rost-${page.id}`}
              checked={kind === v.kind}
              onChange={() => {
                stop();
                setError("");
                setKind(v.kind);
              }}
            />{" "}
            {v.name}
          </label>
        ))}
      </fieldset>
      {own && <p className="hint-text">Tryck på Spela in, läs meningen och tryck en gång till. Tystnaden före och efter klipps bort. Blir det fel spelar du in meningen igen. Ljudet görs om till MP3 med <Out href="https://lame.sourceforge.net">LAME</Out> genom lamejs (<Out href="licenser/lamejs.txt">LGPL-3.0</Out>).</p>}
      {own && (
        <label className="calm">
          <input type="checkbox" checked={calm} disabled={!!busy || locked} onChange={(e) => setCalm(e.target.checked)} /> Dämpa bakgrundsljud
          <span className="hint-text"> Bra i ett stökigt rum, men rösten låter mer som i ett telefonsamtal.</span>
        </label>
      )}
      <ol>
        {texts.map((t) => {
          const part = parts.get(t);
          const mine = reading?.text === t;
          return (
            <li key={t} className={playing === t ? "playing" : ""}>
              {t}
              {own && (
                <button type="button" className={`rec${mine ? " active" : ""}`} aria-label={`Spela in ${t}`} aria-pressed={mine} disabled={!!busy || (locked && !mine)} onClick={() => void toggleReading(t)}>
                  <span className="rec-mark" aria-hidden />
                  Spela in
                </button>
              )}
              {(own || part) && (
                <button type="button" aria-label={`Lyssna på ${t}`} disabled={!part || locked} onClick={() => play([t])}>
                  Lyssna
                </button>
              )}
              {!own && part && (
                <button type="button" aria-label={`Gör om ${t}`} disabled={!!busy || !apiKey} onClick={() => void create([t])}>
                  Gör om
                </button>
              )}
              {own && (
                <small role={mine ? "status" : undefined} className={mine ? "now" : ""}>
                  {mine ? (since === null ? "Startar mikrofonen…" : `Läs nu. ${seconds} s`) : part ? `Inspelad, ${Math.max(1, Math.round(part.ms / 1000))} s` : "Inte inspelad"}
                </small>
              )}
            </li>
          );
        })}
      </ol>
      <div className="row">
        {!own && !ready && (
          <button type="button" className="primary" disabled={!!busy || !apiKey} onClick={() => void create(missing)}>
            Skapa ljud ({missing.reduce((n, t) => n + t.length, 0)} tecken)
          </button>
        )}
        {ready &&
          (playing ? (
            <button type="button" onClick={stop}>
              Stoppa
            </button>
          ) : (
            <button type="button" disabled={locked} onClick={() => play(texts)}>
              Spela allt
            </button>
          ))}
        {ready && unsavedHere && (
          <button type="button" className="primary" disabled={!!busy || locked} onClick={() => void save()}>
            Godkänn och spara
          </button>
        )}
        {saved && (
          <button type="button" disabled={!!busy || locked} onClick={() => void remove()}>
            Ta bort ljudet
          </button>
        )}
        {busy && <span role="status">{busy}</span>}
        {own && !ready && <span>{`${texts.length - missing.length} av ${texts.length} meningar inspelade`}</span>}
        {ready && !unsavedHere && !busy && <span role="status">Ljudet är godkänt och sparat.</span>}
      </div>
      {ready && saved && saved.kind !== kind && <p className="hint-text">Ljudet med {saved.voice === VOICE ? VOICE : "din egen röst"} ersätts när du godkänner.</p>}
      {!own && !apiKey && !ready && <p className="hint-text">Lägg in nyckeln först.</p>}
      {ready && size > DRIVE_MAX && <p className="hint-text">Ljudet är längre än ungefär {own ? "en och en halv minut" : "två och en halv minuter"}. Då kan det vara för stort för Google Drive-kopplingen i Claude. Dela gärna upp explanogrammet på två sidor.</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

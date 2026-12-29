import { useEffect, useRef, useState } from "react";
import { activePhrases } from "../explain/narration";
import { newSoundId, soundIds, unpackNotebook, type SoundFile } from "../explain/soundFile";
import { storage } from "../lib/storage";
import { saveNotebookFile } from "../localFile";
import type { Notebook, NotebookIndexEntry, Page } from "../types";
import { synthesize, VOICE } from "./google";

/*
 * Verktyget där en vuxen skapar ljud till ett explanogram, lyssnar och
 * godkänner. En egen sida, skild från appen som eleven använder: Googles
 * villkor tillåter inte att appar för barn skapar rösten.
 */

const KEY = "themat.rost.google";
/** Så stor ljudfil klarar Google Drive-kopplingen i artefakten säkert (se claude-artefact/src/kv.ts). */
const DRIVE_MAX = 900_000;

type Part = { mp3: string; ms: number };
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

export function Rost() {
  const [key, setKey] = useState(readKey);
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

  /** Spara det godkända ljudet till en sida. */
  const approve = async (pageId: string, sound: SoundFile) => {
    if (!open) return;
    // Blocket kan ha ändrats i appen sedan det öppnades här: bara ljudet byts.
    const now = open.onDevice ? await storage.load(open.nb.id) : open.nb;
    const page = now?.pages.find((p) => p.id === pageId);
    if (!now || !page?.explain) throw new Error("Sidan finns inte kvar i blocket.");
    const old = page.explain.audio;
    const explain = { ...page.explain, audio: sound.id, updatedAt: Date.now() };
    const nb = { ...now, updatedAt: Date.now(), pages: now.pages.map((p) => (p === page ? { ...p, explain } : p)) };
    const sounds = new Map(open.sounds).set(sound.id, sound);
    if (old) sounds.delete(old);
    if (open.onDevice) {
      await storage.saveSound(sound);
      await storage.save(nb);
      const list = (await storage.list()) ?? [];
      await storage.saveList(list.map((e) => (e.id === nb.id ? { ...e, updatedAt: nb.updatedAt } : e)));
      if (old) await storage.removeSound(old).catch((e) => console.warn("[ljud] det gamla ljudet låg kvar", e));
    }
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
        För dig som är vuxen. Skapa ljudet med rösten {VOICE}, lyssna och godkänn. Sedan låter explanogrammet likadant på alla enheter. Texten i beskrivningen skickas till Google, så ta bort namn och
        annat privat först.
      </p>
      <section>
        <h2>1. Googles nyckel</h2>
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
        <p className="hint-text">
          Sparas bara i den här webbläsaren.{" "}
          <a href="https://github.com/larswpettersson/Themat#röst-till-explanogram" target="_blank" rel="noreferrer">
            Så skaffar du nyckeln
          </a>
        </p>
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
        <PageSound key={`${open!.nb.id} ${page.id}`} page={page} number={number} apiKey={key} saved={open!.sounds.get(page.explain?.audio ?? "")} approve={approve} />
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
  approve(pageId: string, sound: SoundFile): Promise<void>;
}

function PageSound({ page, number, apiKey, saved, approve }: PageProps) {
  const texts = textsOf(page);
  const [parts, setParts] = useState(() => new Map<string, Part>(saved?.parts.map((p) => [p.text, p])));
  const [changed, setChanged] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [playing, setPlaying] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(() => () => audio.current?.pause(), []);

  const missing = texts.filter((t) => !parts.has(t));
  const ready = !missing.length;

  /** Spela en fras i taget, med samma ljudelement: iPad tillåter bara ljud som startats i ett tryck. */
  const play = (queue: string[]) => {
    const a = (audio.current ??= new Audio());
    const next = (i: number) => {
      const part = parts.get(queue[i] ?? "");
      if (!part) return setPlaying(null);
      setPlaying(queue[i]);
      a.src = `data:audio/mpeg;base64,${part.mp3}`;
      a.onended = () => next(i + 1);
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
        setParts((old) => new Map(old).set(text, part));
        setChanged(true);
      }
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy("");
    }
  };

  const save = async () => {
    stop();
    setError("");
    setBusy("Sparar…");
    try {
      await approve(page.id, { id: newSoundId(), kind: "ai", voice: VOICE, parts: texts.map((text) => ({ text, ...parts.get(text)! })) });
      setChanged(false);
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
      <ol>
        {texts.map((t) => (
          <li key={t} className={playing === t ? "playing" : ""}>
            {t}
            {parts.has(t) && (
              <>
                <button type="button" aria-label={`Lyssna på ${t}`} onClick={() => play([t])}>
                  Lyssna
                </button>
                <button type="button" aria-label={`Gör om ${t}`} disabled={!!busy || !apiKey} onClick={() => void create([t])}>
                  Gör om
                </button>
              </>
            )}
          </li>
        ))}
      </ol>
      <div className="row">
        {!ready && (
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
            <button type="button" onClick={() => play(texts)}>
              Spela allt
            </button>
          ))}
        {ready && changed && (
          <button type="button" className="primary" disabled={!!busy} onClick={() => void save()}>
            Godkänn och spara
          </button>
        )}
        {busy && <span role="status">{busy}</span>}
        {ready && !changed && !busy && <span role="status">Ljudet är godkänt och sparat.</span>}
      </div>
      {!apiKey && !ready && <p className="hint-text">Lägg in nyckeln först.</p>}
      {ready && size > DRIVE_MAX && <p className="hint-text">Ljudet är längre än ungefär två och en halv minuter. Då kan det vara för stort för Google Drive-kopplingen i Claude. Dela gärna upp explanogrammet på två sidor.</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

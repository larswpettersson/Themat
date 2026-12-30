import { Volume2 } from "lucide-react";
import { useEffect, useState } from "react";
import { folderSupported } from "../folder";
import { hasAi, NEEDS_KEY } from "../settings";
import { useStore } from "../store";
import { EFFORT_OPTIONS, MODEL_LABEL } from "../tutor/prompt";
import { ARTEFACT, CLOUD, GOOGLE } from "../platform";
import { onVoiceChange, say, soundOff, voiceChoices, voiceStatus } from "../voice";
import { DriveDiagnostics } from "./DriveDiagnostics";

export function SettingsDialog() {
  const open = useStore((s) => s.settingsOpen);
  if (!open) return null;
  return <SettingsForm />;
}

function SettingsForm() {
  const settings = useStore((s) => s.settings);
  const save = useStore((s) => s.saveSettings);
  const close = useStore((s) => s.setSettingsOpen);
  const folder = useStore((s) => s.folder);
  const { connectFolder, reconnectFolder, disconnectFolder } =
    useStore.getState();
  const [ai, setAi] = useState(hasAi(settings));
  const [apiKey, setApiKey] = useState(settings.apiKey);
  const [forget, setForget] = useState(false);
  /** Bara den här knappen tar bort nyckeln, aldrig ett tomt fält. */
  const forgetKey = (
    <button
      type="button"
      className="link-button"
      onClick={() => {
        setForget(true);
        setApiKey("");
        setAi(false);
      }}
    >
      Ta bort nyckeln
    </button>
  );
  const [effort, setEffort] = useState(settings.effort);
  const [googleClientId, setGoogleClientId] = useState(settings.googleClientId);
  const [readAloud, setReadAloud] = useState(settings.readAloud);
  const [voice, setVoice] = useState(settings.voice);

  return (
    <div className="modal-backdrop" role="dialog" aria-label="Inställningar">
      <form
        className="modal"
        onSubmit={(e) => {
          e.preventDefault();
          save({
            ai,
            apiKey: apiKey.trim(),
            effort,
            googleClientId: googleClientId.trim(),
            readAloud,
            voice,
          });
        }}
      >
        <h2>Inställningar</h2>
        <label className="switch">
          <input
            type="checkbox"
            role="switch"
            checked={ai}
            onChange={(e) => {
              setAi(e.target.checked);
              if (!e.target.checked && !apiKey.trim() && !forget) setApiKey(settings.apiKey);
            }}
          />
          <strong>Använd AI</strong>
        </label>
        {ai ? (
          <div className="ai-settings">
            {NEEDS_KEY && (
              <>
                <label>
                  Claude API-nyckel
                  <input
                    type="password"
                    value={apiKey}
                    onChange={(e) => {
                      e.target.setCustomValidity("");
                      setApiKey(e.target.value);
                    }}
                    onInvalid={(e) => e.currentTarget.setCustomValidity("AI behöver en nyckel. Slå annars av Använd AI.")}
                    placeholder="sk-ant-…"
                    autoComplete="off"
                    required
                    pattern=".*\S.*"
                    // Fältet visas tomt bara när AI just har slagits på.
                    autoFocus={!apiKey}
                  />
                </label>
                <p className="hint-text">
                  Nyckeln sparas bara i den här webbläsaren och skickas direkt till Anthropic. Sätt en månadsgräns för
                  kostnaden i Anthropic Console.{" "}
                  {settings.apiKey && !forget && forgetKey}
                </p>
              </>
            )}
            <fieldset className="effort">
              <legend>Hur länge handledaren tänker</legend>
              {EFFORT_OPTIONS.map((o) => (
                <label key={o.value} className="radio">
                  <input type="radio" name="effort" value={o.value} checked={effort === o.value} onChange={() => setEffort(o.value)} />
                  <strong>{o.label}</strong> <span className="hint-text">{o.help}</span>
                </label>
              ))}
            </fieldset>
            <p className="hint-text">
              {ARTEFACT
                ? "Handledaren körs på ditt Claude-konto. Snabb använder den snabbaste modellen; Mellan och Noggrann en större som tänker längre. Frågorna räknas mot kontots användning."
                : `Modell: ${MODEL_LABEL}, den billigaste. Varje fråga kostar ungefär ett par öre, lite mer om den tänker länge.`}
            </p>
            <label className="radio">
              <input type="checkbox" checked={readAloud} onChange={(e) => setReadAloud(e.target.checked)} />
              <strong>Läs upp tips automatiskt</strong>{" "}
              <span className="hint-text">
                {ARTEFACT
                  ? "Med rösten nedan. Högtalarknappen i bubblan läser upp tipset igen."
                  : GOOGLE
                    ? "Med webbläsarens röst. Högtalarknappen i bubblan läser upp tipset igen."
                    : "Bara med en röst som finns på enheten; inget skickas iväg. Högtalarknappen i bubblan läser upp tipset igen."}
              </span>
            </label>
          </div>
        ) : (
          <p className="hint-text">
            Handledaren och AI-förslagen är dolda. Allt annat fungerar som vanligt.
            {NEEDS_KEY &&
              settings.apiKey &&
              (apiKey.trim() ? <> Nyckeln finns kvar till nästa gång. {forgetKey}</> : " Nyckeln tas bort när du sparar.")}
          </p>
        )}
        <VoicePicker value={voice} onChange={setVoice} />
        {ARTEFACT ? (
          <DriveDiagnostics />
        ) : (
          GOOGLE && (
            <>
              <label>
                Google klient-ID (för att spara i Google Docs)
                <input
                  value={googleClientId}
                  onChange={(e) => setGoogleClientId(e.target.value)}
                  placeholder="123…apps.googleusercontent.com"
                  autoComplete="off"
                />
              </label>
              <p className="hint-text">
                Skapas en gång i Google Cloud Console, se README. Appen får bara
                se filer som den själv har sparat. Skolkonton kan vara spärrade
                av skolan; ett privat Google-konto fungerar.
              </p>
            </>
          )
        )}
        {!ARTEFACT && !CLOUD && folderSupported() && (
          <>
            <div className="folder-row">
              <span>
                Mapp för blocken:{" "}
                <strong data-testid="folder-name">
                  {folder ? folder.name : "ingen"}
                </strong>
                {folder && !folder.ok && " (behöver kopplas igen)"}
              </span>
              <span className="spacer" />
              {folder && !folder.ok && (
                <button type="button" onClick={() => void reconnectFolder()}>
                  Koppla igen
                </button>
              )}
              <button type="button" onClick={() => void connectFolder()}>
                {folder ? "Byt mapp…" : "Välj mapp…"}
              </button>
              {folder && (
                <button type="button" onClick={() => void disconnectFolder()}>
                  Koppla från
                </button>
              )}
            </div>
            <p className="hint-text">
              Varje block sparas som en mapp och varje sida som en fil.{" "}
              {GOOGLE
                ? "Välj gärna en mapp i Google Drive, så finns blocken kvar och kan öppnas på en annan dator. "
                : "Välj en mapp på datorn, till exempel för säkerhetskopior. "}
              Raderar du en blockmapp försvinner blocket ur appen.
            </p>
          </>
        )}
        {!GOOGLE && location.protocol !== "file:" && (
          <p className="hint-text">
            <strong>Utan internet:</strong>{" "}
            <a href="./Themat.html" download="Themat.html">
              ladda ner Themat.html
            </a>{" "}
            och öppna filen i webbläsaren. Allt utom handledaren fungerar då utan internet. Filen har egna block, skilda
            från den här webbsidans; flytta ett block med Spara som fil och Öppna fil.
          </p>
        )}
        <div className="modal-actions">
          <span className="spacer" />
          <button type="button" onClick={() => close(false)}>
            Avbryt
          </button>
          <button type="submit" className="primary">
            Spara
          </button>
        </div>
      </form>
    </div>
  );
}

const SAMPLE = "Hej! Så här låter jag när jag läser upp en beskrivning.";

/** Välj röst, och prova om den hörs på den här enheten. */
function VoicePicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const [, refresh] = useState(0);
  const [result, setResult] = useState<{ id: string; text: string } | null>(null);
  useEffect(() => onVoiceChange(() => refresh((n) => n + 1)), []);
  const voices = voiceChoices();
  // En vald röst som inte finns på den här enheten: då används den automatiska.
  const current = voices.some((v) => v.id === value) ? value : "";
  const listen = (id: string) => {
    setResult({ id, text: "Startar…" });
    void say(SAMPLE, { onStart: () => setResult({ id, text: "Läser…" }), voice: id }).then((r) =>
      setResult((old) =>
        old?.id !== id
          ? old
          : {
              id,
              text:
                r === "ok"
                  ? "Klar. Hördes inget? Kontrollera ljudlöst läge och volymen."
                  : r === "failed"
                    ? "Rösten kom inte igång på den här enheten."
                    : id === "claude" && soundOff()
                      ? "Välj rösten och slå på Claudes ljud med ljudknappen under ▶ Spela upp."
                      : "",
            },
      ),
    );
  };
  return (
    <fieldset className="effort voices">
      <legend>Röst för uppläsning</legend>
      {voiceStatus() && (
        <p className="hint-text" data-testid="voice-status">
          {voiceStatus()}
        </p>
      )}
      {[{ id: "", name: "Automatisk" }, ...voices].map((v) => (
        <div className="voice-row" key={v.id}>
          <label className="radio">
            <input type="radio" name="voice" checked={current === v.id} onChange={() => onChange(v.id)} /> <strong>{v.name}</strong>
          </label>
          <button type="button" className="icon small" aria-label={`Lyssna på ${v.name}`} title="Lyssna" onClick={() => listen(v.id)}>
            <Volume2 size={16} aria-hidden />
          </button>
          {result?.id === v.id && (
            <span className="hint-text" role="status">
              {result.text}
            </span>
          )}
        </div>
      ))}
      {!CLOUD && GOOGLE && (
        <p className="hint-text">
          Samma röst på alla enheter: en vuxen kan skapa eller läsa in färdigt ljud till ett explanogram.{" "}
          <a href={ARTEFACT ? "https://larswpettersson.github.io/Themat/rost.html" : "rost.html"} target={ARTEFACT ? "_blank" : undefined} rel="noreferrer">
            Skapa röst
          </a>
          {ARTEFACT && ". Öppna blockets fil från mappen Themat i Google Drive där."}
        </p>
      )}
      {!voices.length && <p className="hint-text">Enheten visar inga svenska röster för appen. Prova den automatiska.</p>}
    </fieldset>
  );
}
